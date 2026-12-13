// Unified Audio Service — HTMLAudioElement playback + AudioCatalog integration + non-overlapping channels + Safari/iOS unlock
// Note: Quran recitation uses Sheikh Al-Minshawi recordings ONLY and NEVER falls back to robotic speechSynthesis.

import {
  AUDIO_CATALOG_MAP,
  type AudioCatalogEntry,
  type AudioChannel,
  getAudioCatalogEntry,
} from '../data/audioCatalog';

export const QURAN_AUDIO_SLOTS: Record<string, string | null> = {
  minshawi_baqarah_285: '/assets/aistudio/______________eaef6305.m4a',
  minshawi_baqarah_286: '/assets/aistudio/quran_week2_compressed_7263fd2b.m4a',
};

export type QuranPlaybackState = 'idle' | 'playing' | 'unavailable' | 'error';

export interface QuranPlaybackStatus {
  state: QuranPlaybackState;
  slotKey?: string;
  message?: string;
  loop?: boolean;
}

export interface ClipPlayOptions {
  onComplete?: () => void;
  onError?: (reason: string) => void;
}

export interface ClipPlayResult {
  played: boolean;
  mode: 'audio_file' | 'speech_fallback' | 'web_audio_sfx' | 'muted' | 'unavailable';
  key: string;
  reason?: string;
}

type ChannelVolumes = Record<AudioChannel, number>;

type LastPlaybackRecord =
  | { kind: 'catalog'; key: string; options?: ClipPlayOptions }
  | {
      kind: 'quran';
      slotKey: string;
      verses: string[];
      onVerseIndex?: (idx: number) => void;
      onComplete?: () => void;
      onStatusChange?: (status: QuranPlaybackStatus) => void;
      loop?: boolean;
    }
  | { kind: 'speech_ar'; text: string }
  | { kind: 'speech_en'; text: string };

const AUDIO_PREFS_STORAGE_KEY = 'wol_audio_prefs_v1';

const DEFAULT_CHANNEL_VOLUMES: ChannelVolumes = {
  quran: 0.9,
  guide: 1.0,
  arabic_lesson: 1.0,
  sfx: 0.7,
};

function clampVolume(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1;
  return Math.max(0, Math.min(1, value));
}

class AcademyAudioService {
  private ctx: AudioContext | null = null;
  private audioUnlocked = false;

  private isMuted = false;
  private masterVolume = 1.0;
  private channelVolumes: ChannelVolumes = { ...DEFAULT_CHANNEL_VOLUMES };

  // Exclusive foreground playback state (Quran + Guide + Arabic Lessons + Speech)
  private activeVoiceAudio: HTMLAudioElement | null = null;
  private activeClipKey: string | null = null;
  private voiceToken = 0;
  private speechQueueTimer: number | null = null;
  private isBrowserSpeechActive = false;
  private lastSpeechCancelAt = 0;

  // Dedicated Quran player tracking (shares foreground exclusivity)
  private quranHtmlAudio: HTMLAudioElement | null = null;
  private quranStepTimer: number | null = null;
  private quranFallbackTimer: number | null = null;
  private quranPlaybackToken = 0;
  private quranLoop = false;
  private quranStatus: QuranPlaybackStatus = { state: 'idle', loop: false };
  private quranStatusListeners = new Set<(status: QuranPlaybackStatus) => void>();

  // Independent SFX timer and element tracking so rapid chimes never pile up and stopAll stops them cleanly
  private sfxTimers = new Set<number>();
  private activeSfxAudios = new Set<HTMLAudioElement>();

  // Registered runtime URLs (e.g. from signed storage URLs or bundled overrides)
  private registeredSources = new Map<string, string>();

  // Replay tracking
  private lastPlayback: LastPlaybackRecord | null = null;

  constructor() {
    this.loadPreferences();
  }

  private loadPreferences() {
    if (typeof window === 'undefined' || !('localStorage' in window)) return;
    try {
      const raw = window.localStorage.getItem(AUDIO_PREFS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<{
        muted: boolean;
        masterVolume: number;
        channelVolumes: Partial<ChannelVolumes>;
      }>;
      if (typeof parsed.muted === 'boolean') {
        this.isMuted = parsed.muted;
      }
      if (typeof parsed.masterVolume === 'number') {
        this.masterVolume = clampVolume(parsed.masterVolume);
      }
      if (parsed.channelVolumes && typeof parsed.channelVolumes === 'object') {
        (['quran', 'guide', 'arabic_lesson', 'sfx'] as AudioChannel[]).forEach(
          (ch) => {
            const val = parsed.channelVolumes?.[ch];
            if (typeof val === 'number') {
              this.channelVolumes[ch] = clampVolume(val);
            }
          }
        );
      }
    } catch {
      // Ignore storage read errors safely
    }
  }

  private savePreferences() {
    if (typeof window === 'undefined' || !('localStorage' in window)) return;
    try {
      window.localStorage.setItem(
        AUDIO_PREFS_STORAGE_KEY,
        JSON.stringify({
          muted: this.isMuted,
          masterVolume: this.masterVolume,
          channelVolumes: this.channelVolumes,
        })
      );
    } catch {
      // Ignore storage quota/security errors safely
    }
  }

  private isResumableContextState(state: string): boolean {
    return state === 'suspended' || state === 'interrupted';
  }

  private isSafariWebKit(): boolean {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isAppleMobile =
      /iPad|iPhone|iPod/i.test(ua) ||
      (navigator.platform === 'MacIntel' &&
        typeof navigator.maxTouchPoints === 'number' &&
        navigator.maxTouchPoints > 1);
    const isSafari =
      /Safari/i.test(ua) && !/Chrome|CriOS|Edg|EdgiOS|OPR|Firefox|FxiOS/i.test(ua);
    return isAppleMobile || isSafari;
  }

  private playSilentUnlockBuffer(ctx: AudioContext) {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  }

  private tryResumeContext(ctx: AudioContext): boolean {
    const state = ctx.state as string;
    if (state === 'running') {
      return true;
    }
    if (this.isResumableContextState(state)) {
      this.audioUnlocked = false;
      try {
        const resumePromise = ctx.resume();
        if ((ctx.state as string) === 'running') {
          this.playSilentUnlockBuffer(ctx);
          this.audioUnlocked = true;
          return true;
        }
        if (resumePromise && typeof resumePromise.then === 'function') {
          resumePromise
            .then(() => {
              if ((ctx.state as string) === 'running') {
                try {
                  this.playSilentUnlockBuffer(ctx);
                } catch {
                  // Ignore buffer errors after resume
                }
                this.audioUnlocked = true;
              } else {
                this.audioUnlocked = false;
              }
            })
            .catch(() => {
              this.audioUnlocked = false;
            });
        }
      } catch {
        this.audioUnlocked = false;
      }
      return false;
    }
    return false;
  }

  private ensureContext(): AudioContext | null {
    if (this.isMuted) return null;
    if (typeof window === 'undefined') return null;

    if (this.ctx && (this.ctx.state as string) === 'closed') {
      this.ctx = null;
      this.audioUnlocked = false;
    }

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        try {
          this.ctx = new AudioCtx();
        } catch {
          return null;
        }
      }
    }

    if (this.ctx && this.isResumableContextState(this.ctx.state as string)) {
      this.tryResumeContext(this.ctx);
    }

    return this.ctx;
  }

  /**
   * Unlocks Web Audio on iOS/Safari upon user interaction.
   * Marks audioUnlocked = true ONLY after the context actually reaches 'running'.
   */
  public unlockAudio(): boolean {
    if (typeof window === 'undefined' || this.isMuted) return false;
    try {
      const ctx = this.ensureContext();
      if (!ctx) return false;

      if ((ctx.state as string) === 'running') {
        if (!this.audioUnlocked) {
          this.playSilentUnlockBuffer(ctx);
          this.audioUnlocked = true;
        }
        return true;
      }

      if (this.isResumableContextState(ctx.state as string)) {
        return this.tryResumeContext(ctx);
      }

      this.audioUnlocked = false;
      return false;
    } catch {
      this.audioUnlocked = false;
      return false;
    }
  }

  public isAudioUnlocked(): boolean {
    if (this.ctx && this.isResumableContextState(this.ctx.state as string)) {
      return false;
    }
    return this.audioUnlocked;
  }

  public registerAudioSource(key: string, url: string) {
    if (!key || !url) return;
    this.registeredSources.set(key, url);
    if (key in QURAN_AUDIO_SLOTS) {
      QURAN_AUDIO_SLOTS[key] = url;
    }
  }

  public clearAudioSource(key: string) {
    this.registeredSources.delete(key);
    if (key in QURAN_AUDIO_SLOTS) {
      QURAN_AUDIO_SLOTS[key] = null;
    }
  }

  public setMuted(muted: boolean) {
    this.isMuted = Boolean(muted);
    this.savePreferences();
    if (this.isMuted) {
      this.stopAll();
    } else {
      this.unlockAudio();
    }
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public setVolume(level: number, channel?: AudioChannel) {
    const safeLevel = clampVolume(level);
    if (channel) {
      this.channelVolumes[channel] = safeLevel;
    } else {
      this.masterVolume = safeLevel;
    }
    this.savePreferences();

    if (this.quranHtmlAudio) {
      this.quranHtmlAudio.volume = this.getEffectiveVolume('quran');
    }
    if (this.activeVoiceAudio && this.activeClipKey) {
      const entry = getAudioCatalogEntry(this.activeClipKey);
      const activeChannel = entry?.channel ?? 'guide';
      this.activeVoiceAudio.volume = this.getEffectiveVolume(activeChannel);
    }
  }

  public getVolume(channel?: AudioChannel): number {
    if (channel) {
      return this.channelVolumes[channel];
    }
    return this.masterVolume;
  }

  public getEffectiveVolume(channel: AudioChannel): number {
    if (this.isMuted) return 0;
    return clampVolume(this.masterVolume * this.channelVolumes[channel]);
  }

  public getQuranLoop(): boolean {
    return this.quranLoop;
  }

  public setQuranLoop(loop: boolean) {
    const nextLoop = Boolean(loop);
    this.quranLoop = nextLoop;
    if (this.quranHtmlAudio) {
      this.quranHtmlAudio.loop = nextLoop;
    }
    if (this.lastPlayback?.kind === 'quran') {
      this.lastPlayback = { ...this.lastPlayback, loop: nextLoop };
    }
    if (this.quranStatus.state === 'playing') {
      this.updateQuranStatus({
        ...this.quranStatus,
        loop: nextLoop,
        message: nextLoop
          ? 'جارٍ تشغيل تلاوة الشيخ محمد صديق المنشاوي (وضع التكرار مفعّل).'
          : 'جارٍ تشغيل تلاوة الشيخ محمد صديق المنشاوي.',
      });
    } else {
      this.updateQuranStatus({
        ...this.quranStatus,
        loop: nextLoop,
      });
    }
  }

  public getQuranStatus(): QuranPlaybackStatus {
    return { ...this.quranStatus, loop: this.quranLoop };
  }

  public subscribeQuranStatus(
    listener: (status: QuranPlaybackStatus) => void
  ): () => void {
    this.quranStatusListeners.add(listener);
    return () => {
      this.quranStatusListeners.delete(listener);
    };
  }

  private updateQuranStatus(
    status: QuranPlaybackStatus,
    onStatusChange?: (status: QuranPlaybackStatus) => void
  ) {
    this.quranStatus = status;
    onStatusChange?.(status);
    this.quranStatusListeners.forEach((listener) => {
      try {
        listener(status);
      } catch {
        // Isolate listener errors
      }
    });
  }

  private clearQuranTimers() {
    if (this.quranStepTimer !== null) {
      clearTimeout(this.quranStepTimer);
      this.quranStepTimer = null;
    }
    if (this.quranFallbackTimer !== null) {
      clearTimeout(this.quranFallbackTimer);
      this.quranFallbackTimer = null;
    }
  }

  private clearSpeechQueueTimer() {
    if (this.speechQueueTimer !== null) {
      clearTimeout(this.speechQueueTimer);
      this.speechQueueTimer = null;
    }
  }

  private clearSfxTimers() {
    this.sfxTimers.forEach((timerId) => clearTimeout(timerId));
    this.sfxTimers.clear();
  }

  private disposeHtmlAudio(audio: HTMLAudioElement | null) {
    if (!audio) return;
    try {
      audio.loop = false;
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.currentTime = 0;
      audio.removeAttribute('src');
      audio.load?.();
    } catch {
      // Ignore cleanup errors cleanly
    }
  }

  /**
   * Stops any active foreground speech, lesson clip, or Quran recitation
   * without interrupting independent short WebAudio SFX.
   * Returns true if browser speechSynthesis had active/pending speech that was cancelled.
   */
  private stopForegroundAudio(): boolean {
    this.voiceToken++;
    this.quranPlaybackToken++;
    this.clearQuranTimers();
    this.clearSpeechQueueTimer();

    if (this.activeVoiceAudio) {
      this.disposeHtmlAudio(this.activeVoiceAudio);
      this.activeVoiceAudio = null;
    }
    this.activeClipKey = null;

    if (this.quranHtmlAudio) {
      this.disposeHtmlAudio(this.quranHtmlAudio);
      this.quranHtmlAudio = null;
    }

    if (this.quranStatus.state === 'playing') {
      this.updateQuranStatus({
        state: 'idle',
        slotKey: this.quranStatus.slotKey,
        loop: this.quranLoop,
      });
    }

    return this.cancelBrowserSpeech();
  }

  private cancelBrowserSpeech(): boolean {
    this.clearSpeechQueueTimer();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const synth = window.speechSynthesis;
      const hadActiveSpeech = Boolean(
        this.isBrowserSpeechActive || synth.speaking || synth.pending
      );
      this.isBrowserSpeechActive = false;
      if (hadActiveSpeech) {
        try {
          synth.cancel();
          this.lastSpeechCancelAt = Date.now();
          return true;
        } catch {
          // Ignore speech synthesis errors cleanly
        }
      }
    }
    this.isBrowserSpeechActive = false;
    return false;
  }

  public stopAllSpeech() {
    this.voiceToken++;
    this.clearSpeechQueueTimer();
    if (this.activeVoiceAudio) {
      this.disposeHtmlAudio(this.activeVoiceAudio);
      this.activeVoiceAudio = null;
    }
    this.activeClipKey = null;
    this.cancelBrowserSpeech();
  }

  public stopQuran() {
    this.quranPlaybackToken++;
    this.clearQuranTimers();
    if (this.quranHtmlAudio) {
      this.disposeHtmlAudio(this.quranHtmlAudio);
      this.quranHtmlAudio = null;
    }
    if (this.quranStatus.state !== 'idle') {
      this.updateQuranStatus({
        state: 'idle',
        slotKey: this.quranStatus.slotKey,
        loop: this.quranLoop,
      });
    }
  }

  /**
   * Stops every active audio channel including SFX timers/elements, lessons, speech, and Quran.
   */
  public stopAll() {
    this.clearSfxTimers();
    this.activeSfxAudios.forEach((audio) => this.disposeHtmlAudio(audio));
    this.activeSfxAudios.clear();
    this.stopForegroundAudio();
  }

  private resolveAudioUrl(key: string, entry?: AudioCatalogEntry): string | null {
    const registered = this.registeredSources.get(key);
    if (registered) return registered;

    if (key in QURAN_AUDIO_SLOTS && QURAN_AUDIO_SLOTS[key]) {
      return QURAN_AUDIO_SLOTS[key];
    }

    if (entry && entry.availability === 'available') {
      return `/${entry.expectedPath.replace(/^\/+/, '')}`;
    }

    return null;
  }

  private createManagedHtmlAudio(url: string, channel: AudioChannel): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.volume = this.getEffectiveVolume(channel);
    if (typeof audio.setAttribute === 'function') {
      audio.setAttribute('playsinline', 'true');
      audio.setAttribute('webkit-playsinline', 'true');
    }
    return audio;
  }

  /**
   * Plays a recorded catalog clip via HTMLAudioElement using audioCatalog.ts keys.
   * Stops any prior foreground clip/speech/Quran to prevent overlapping voices.
   */
  public playCatalogClip(
    key: string,
    options?: ClipPlayOptions
  ): ClipPlayResult {
    this.unlockAudio();

    const entry = getAudioCatalogEntry(key);
    if (!entry) {
      this.stopForegroundAudio();
      options?.onError?.('مفتاح الصوت غير موجود في الكتالوج.');
      return {
        played: false,
        mode: 'unavailable',
        key,
        reason: 'unknown_key',
      };
    }

    if (entry.channel === 'sfx') {
      return this.playSfxByKey(key, entry, options);
    }

    if (entry.channel === 'quran') {
      const qStatus = this.playCalmQuran(key, [], undefined, options?.onComplete);
      if (qStatus.state !== 'playing' && !this.isMuted) {
        options?.onError?.(
          qStatus.message ?? 'تسجيل تلاوة الشيخ المنشاوي غير متوفر حاليًا.'
        );
      }
      return {
        played: qStatus.state === 'playing',
        mode:
          qStatus.state === 'playing'
            ? 'audio_file'
            : this.isMuted
            ? 'muted'
            : 'unavailable',
        key,
        reason: qStatus.state === 'playing' ? undefined : qStatus.message,
      };
    }

    this.lastPlayback = { kind: 'catalog', key, options };
    const cancelledPreviousSpeech = this.stopForegroundAudio();

    if (this.isMuted) {
      return { played: false, mode: 'muted', key };
    }

    const token = this.voiceToken;
    const url = this.resolveAudioUrl(key, entry);

    if (url) {
      const audio = this.createManagedHtmlAudio(url, entry.channel);
      if (audio) {
        this.activeVoiceAudio = audio;
        this.activeClipKey = key;

        audio.onended = () => {
          if (this.voiceToken !== token) return;
          this.disposeHtmlAudio(audio);
          if (this.activeVoiceAudio === audio) {
            this.activeVoiceAudio = null;
            this.activeClipKey = null;
          }
          options?.onComplete?.();
        };

        const handlePlaybackFailure = () => {
          if (this.voiceToken !== token) return;
          this.disposeHtmlAudio(audio);
          if (this.activeVoiceAudio === audio) {
            this.activeVoiceAudio = null;
            this.activeClipKey = null;
          }
          if (entry.scriptText && entry.runtimeFallback === 'speech_synthesis_ar') {
            this.runArabicSpeechSynthesis(
              entry.scriptText,
              token,
              options?.onComplete,
              false
            );
          } else {
            options?.onError?.('تعذّر تحميل الملف الصوتي.');
          }
        };

        audio.onerror = handlePlaybackFailure;

        try {
          const playPromise = audio.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(handlePlaybackFailure);
          }
          return { played: true, mode: 'audio_file', key };
        } catch {
          handlePlaybackFailure();
          return {
            played: Boolean(entry.scriptText),
            mode: entry.scriptText ? 'speech_fallback' : 'unavailable',
            key,
          };
        }
      }
    }

    // Missing recorded Arabic clip -> temporary speechSynthesis fallback ONLY for non-Quran entries
    if (entry.scriptText && entry.runtimeFallback === 'speech_synthesis_ar') {
      this.runArabicSpeechSynthesis(
        entry.scriptText,
        token,
        options?.onComplete,
        cancelledPreviousSpeech
      );
      return {
        played: true,
        mode: 'speech_fallback',
        key,
        reason: 'missing_recorded_file',
      };
    }

    options?.onError?.('الملف الصوتي غير متوفر حاليًا.');
    return {
      played: false,
      mode: 'unavailable',
      key,
      reason: 'missing_recorded_file',
    };
  }

  private playSfxByKey(
    key: string,
    entry: AudioCatalogEntry,
    options?: ClipPlayOptions
  ): ClipPlayResult {
    if (this.isMuted) {
      return { played: false, mode: 'muted', key };
    }
    const url = this.resolveAudioUrl(key, entry);
    if (url && typeof Audio !== 'undefined') {
      const audio = this.createManagedHtmlAudio(url, 'sfx');
      if (audio) {
        this.activeSfxAudios.add(audio);
        audio.onended = () => {
          this.activeSfxAudios.delete(audio);
          this.disposeHtmlAudio(audio);
          options?.onComplete?.();
        };
        audio.onerror = () => {
          this.activeSfxAudios.delete(audio);
          this.disposeHtmlAudio(audio);
          this.triggerProceduralSfx(key);
        };
        try {
          const p = audio.play();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {
              this.activeSfxAudios.delete(audio);
              this.disposeHtmlAudio(audio);
              this.triggerProceduralSfx(key);
            });
          }
          return { played: true, mode: 'audio_file', key };
        } catch {
          this.activeSfxAudios.delete(audio);
          this.disposeHtmlAudio(audio);
        }
      }
    }

    this.triggerProceduralSfx(key);
    return { played: true, mode: 'web_audio_sfx', key };
  }

  private triggerProceduralSfx(key: string) {
    if (key === 'sfx_success') this.playSuccess();
    else if (key === 'sfx_celebration') this.playCelebration();
    else if (key === 'sfx_quran_chime') this.playTone(293.66, 0.9, 'sine', 0.045);
    else this.playClick();
  }

  public playTone(
    freq: number,
    duration = 0.14,
    type: OscillatorType = 'sine',
    volume = 0.08
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const effective = clampVolume(volume * this.getEffectiveVolume('sfx'));
    if (effective <= 0) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0011, effective), now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore tone synthesis errors safely
    }
  }

  public playClick() {
    this.unlockAudio();
    this.playTone(540, 0.07, 'triangle', 0.06);
  }

  public playSuccess() {
    this.unlockAudio();
    this.clearSfxTimers();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const id = setTimeout(() => {
        this.sfxTimers.delete(id);
        if (!this.isMuted) {
          this.playTone(f, 0.22, 'triangle', 0.09);
        }
      }, i * 85) as unknown as number;
      this.sfxTimers.add(id);
    });
  }

  public playCelebration() {
    this.unlockAudio();
    this.clearSfxTimers();
    const fanfare = [523.25, 659.25, 783.99, 659.25, 1046.5];
    fanfare.forEach((f, i) => {
      const id = setTimeout(() => {
        this.sfxTimers.delete(id);
        if (!this.isMuted) {
          this.playTone(f, 0.28, 'sine', 0.11);
        }
      }, i * 110) as unknown as number;
      this.sfxTimers.add(id);
    });
  }

  private speakUtteranceSafely(
    buildUtterance: () => SpeechSynthesisUtterance,
    token: number,
    cancelledPreviousSpeech: boolean,
    onDone?: () => void
  ) {
    if (
      this.isMuted ||
      this.voiceToken !== token ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      return;
    }

    const dispatchSpeak = () => {
      if (this.isMuted || this.voiceToken !== token) return;
      try {
        const synth = window.speechSynthesis;
        if (synth.paused && typeof synth.resume === 'function') {
          synth.resume();
        }
        const utter = buildUtterance();
        utter.onend = () => {
          if (this.voiceToken !== token) return;
          this.isBrowserSpeechActive = false;
          onDone?.();
        };
        utter.onerror = () => {
          if (this.voiceToken !== token) return;
          this.isBrowserSpeechActive = false;
          onDone?.();
        };
        this.isBrowserSpeechActive = true;
        synth.speak(utter);
      } catch {
        this.isBrowserSpeechActive = false;
      }
    };

    // On Safari/WebKit, cancel() tears down asynchronously and can drop an utterance spoken in the exact same tick.
    // Deferring briefly ONLY when interrupting active speech avoids losing sentences without slowing normal first-tap speech.
    const withinWebKitCancelWindow =
      this.isSafariWebKit() &&
      (cancelledPreviousSpeech || Date.now() - this.lastSpeechCancelAt < 60);

    if (withinWebKitCancelWindow) {
      this.clearSpeechQueueTimer();
      this.speechQueueTimer = setTimeout(() => {
        this.speechQueueTimer = null;
        dispatchSpeak();
      }, 45) as unknown as number;
      return;
    }

    dispatchSpeak();
  }

  private runArabicSpeechSynthesis(
    text: string,
    token: number,
    onComplete?: () => void,
    cancelledPreviousSpeech = false
  ) {
    this.speakUtteranceSafely(
      () => {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'ar-SA';
        utter.rate = 0.92;
        utter.pitch = 1.1;
        utter.volume = this.getEffectiveVolume('guide');
        const voices = window.speechSynthesis.getVoices?.() ?? [];
        const arVoice = voices.find((v) => v.lang.startsWith('ar'));
        if (arVoice) utter.voice = arVoice;
        return utter;
      },
      token,
      cancelledPreviousSpeech,
      onComplete
    );
  }

  private findCatalogEntryByScriptText(text: string): AudioCatalogEntry | undefined {
    const normalized = text.trim();
    if (!normalized) return undefined;
    for (const entry of Object.values(AUDIO_CATALOG_MAP)) {
      if (
        (entry.channel === 'guide' || entry.channel === 'arabic_lesson') &&
        entry.scriptText?.trim() === normalized
      ) {
        return entry;
      }
    }
    return undefined;
  }

  public speakArabic(text: string) {
    this.unlockAudio();
    this.lastPlayback = { kind: 'speech_ar', text };

    if (this.isMuted) {
      this.stopForegroundAudio();
      return;
    }

    // If a recorded catalog audio exists for this Arabic text, prefer it seamlessly
    const matchedEntry = this.findCatalogEntryByScriptText(text);
    if (matchedEntry && this.resolveAudioUrl(matchedEntry.key, matchedEntry)) {
      this.playCatalogClip(matchedEntry.key);
      return;
    }

    const cancelledPreviousSpeech = this.stopForegroundAudio();
    const token = this.voiceToken;
    this.runArabicSpeechSynthesis(text, token, undefined, cancelledPreviousSpeech);
  }

  /**
   * Keeps English pronunciation identical (en-US, rate 0.85, pitch 1.08)
   * while ensuring previous foreground Arabic/Quran playback stops cleanly.
   */
  public speakEnglish(text: string) {
    this.unlockAudio();
    this.lastPlayback = { kind: 'speech_en', text };

    const cancelledPreviousSpeech = this.stopForegroundAudio();
    const token = this.voiceToken;

    if (
      this.isMuted ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      return;
    }

    this.speakUtteranceSafely(
      () => {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'en-US';
        utter.rate = 0.85;
        utter.pitch = 1.08;
        utter.volume = this.getEffectiveVolume('guide');
        const voices = window.speechSynthesis.getVoices?.() ?? [];
        const enVoice = voices.find((v) => v.lang.startsWith('en'));
        if (enVoice) utter.voice = enVoice;
        return utter;
      },
      token,
      cancelledPreviousSpeech
    );
  }

  /**
   * Plays Sheikh Al-Minshawi Quran recitation ONLY from approved audio files.
   * NEVER uses speechSynthesis as a substitute for Quran recitation.
   */
  public playCalmQuran(
    slotKey: string,
    verses: string[],
    onVerseIndex?: (idx: number) => void,
    onComplete?: () => void,
    onStatusChange?: (status: QuranPlaybackStatus) => void,
    options?: { loop?: boolean }
  ): QuranPlaybackStatus {
    this.unlockAudio();
    if (typeof options?.loop === 'boolean') {
      this.quranLoop = options.loop;
    }
    const shouldLoop = this.quranLoop;

    this.lastPlayback = {
      kind: 'quran',
      slotKey,
      verses,
      onVerseIndex,
      onComplete,
      onStatusChange,
      loop: shouldLoop,
    };

    this.stopForegroundAudio();
    const token = this.quranPlaybackToken;

    if (this.isMuted) {
      const mutedStatus: QuranPlaybackStatus = {
        state: 'idle',
        slotKey,
        message: 'الصوت مكتوم حاليًا.',
        loop: shouldLoop,
      };
      this.updateQuranStatus(mutedStatus, onStatusChange);
      this.quranFallbackTimer = setTimeout(() => {
        this.quranFallbackTimer = null;
        if (this.quranPlaybackToken !== token) return;
        onVerseIndex?.(-1);
        onComplete?.();
      }, 0) as unknown as number;
      return mutedStatus;
    }

    const catalogEntry = getAudioCatalogEntry(slotKey);
    const isApprovedQuranSlot = catalogEntry?.channel === 'quran';
    const audioUrl = isApprovedQuranSlot
      ? this.resolveAudioUrl(slotKey, catalogEntry)
      : null;

    if (!audioUrl) {
      const unavailableStatus: QuranPlaybackStatus = {
        state: 'unavailable',
        slotKey,
        message:
          'تسجيل تلاوة الشيخ محمد صديق المنشاوي غير متوفر حاليًا لهذا الورد.',
        loop: shouldLoop,
      };
      this.updateQuranStatus(unavailableStatus, onStatusChange);

      // Reset UI playback indicator cleanly on next tick without invoking speechSynthesis
      this.quranFallbackTimer = setTimeout(() => {
        this.quranFallbackTimer = null;
        if (this.quranPlaybackToken !== token) return;
        onVerseIndex?.(-1);
        onComplete?.();
      }, 0) as unknown as number;

      return unavailableStatus;
    }

    const audio = this.createManagedHtmlAudio(audioUrl, 'quran');
    if (!audio) {
      const errorStatus: QuranPlaybackStatus = {
        state: 'unavailable',
        slotKey,
        message: 'مشغّل الصوت غير مدعوم في هذا المتصفح لتشغيل التلاوة.',
        loop: shouldLoop,
      };
      this.updateQuranStatus(errorStatus, onStatusChange);
      this.quranFallbackTimer = setTimeout(() => {
        this.quranFallbackTimer = null;
        if (this.quranPlaybackToken !== token) return;
        onVerseIndex?.(-1);
        onComplete?.();
      }, 0) as unknown as number;
      return errorStatus;
    }

    audio.loop = shouldLoop;
    this.quranHtmlAudio = audio;
    const playingStatus: QuranPlaybackStatus = {
      state: 'playing',
      slotKey,
      message: shouldLoop
        ? 'جارٍ تشغيل تلاوة الشيخ محمد صديق المنشاوي (وضع التكرار مفعّل).'
        : 'جارٍ تشغيل تلاوة الشيخ محمد صديق المنشاوي.',
      loop: shouldLoop,
    };
    this.updateQuranStatus(playingStatus, onStatusChange);
    if (verses.length > 0) {
      onVerseIndex?.(0);
    }

    const handleQuranLoadOrPlayError = (deferComplete = false) => {
      if (this.quranPlaybackToken !== token) return;
      this.disposeHtmlAudio(audio);
      if (this.quranHtmlAudio === audio) {
        this.quranHtmlAudio = null;
      }
      this.updateQuranStatus(
        {
          state: 'error',
          slotKey,
          message: 'تعذّر تشغيل ملف تلاوة الشيخ المنشاوي حاليًا.',
          loop: this.quranLoop,
        },
        onStatusChange
      );
      if (deferComplete) {
        this.quranFallbackTimer = setTimeout(() => {
          this.quranFallbackTimer = null;
          if (this.quranPlaybackToken !== token) return;
          onVerseIndex?.(-1);
          onComplete?.();
        }, 0) as unknown as number;
      } else {
        onVerseIndex?.(-1);
        onComplete?.();
      }
    };

    audio.onended = () => {
      if (this.quranPlaybackToken !== token) return;
      // Fallback loop replay in case a browser/WebView dispatches `ended` despite `audio.loop = true`
      if (this.quranLoop && !this.isMuted && this.quranHtmlAudio === audio) {
        try {
          audio.currentTime = 0;
          const replayPromise = audio.play();
          if (replayPromise && typeof replayPromise.catch === 'function') {
            replayPromise.catch(() => handleQuranLoadOrPlayError(false));
          }
          return;
        } catch {
          // Fall through to normal completion cleanup
        }
      }
      this.disposeHtmlAudio(audio);
      if (this.quranHtmlAudio === audio) {
        this.quranHtmlAudio = null;
      }
      this.updateQuranStatus(
        { state: 'idle', slotKey, loop: this.quranLoop },
        onStatusChange
      );
      onVerseIndex?.(-1);
      onComplete?.();
    };

    audio.onerror = () => handleQuranLoadOrPlayError(false);

    try {
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => handleQuranLoadOrPlayError(false));
      }
    } catch {
      handleQuranLoadOrPlayError(true);
    }

    return { ...this.quranStatus };
  }

  /**
   * Replays the last played catalog clip, Quran recitation, or speech prompt from the beginning.
   */
  public replay(): boolean {
    if (this.isMuted || !this.lastPlayback) return false;
    const snapshot = this.lastPlayback;

    switch (snapshot.kind) {
      case 'catalog': {
        const res = this.playCatalogClip(snapshot.key, snapshot.options);
        return res.played;
      }
      case 'quran': {
        const st = this.playCalmQuran(
          snapshot.slotKey,
          snapshot.verses,
          snapshot.onVerseIndex,
          snapshot.onComplete,
          snapshot.onStatusChange,
          { loop: snapshot.loop ?? this.quranLoop }
        );
        return st.state === 'playing';
      }
      case 'speech_ar': {
        this.speakArabic(snapshot.text);
        return true;
      }
      case 'speech_en': {
        this.speakEnglish(snapshot.text);
        return true;
      }
    }
  }
}

export const audioService = new AcademyAudioService();
