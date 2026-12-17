// Unified Audio Service — Shared reusable HTMLAudioElement channel + Sequential Phrase Queue + Safari/iOS unlock + Non-overlapping channels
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

export type ClipPlaybackMode = 'queue' | 'replace';

export interface ClipPlayOptions {
  onComplete?: () => void;
  onError?: (reason: string) => void;
  /**
   * 'queue' (default): waits for active phrase to end and respects semantic sequence order.
   * 'replace': interrupts active phrase and clears queued phrases immediately (e.g. manual testing / replay).
   */
  mode?: ClipPlaybackMode;
  /** Minimum window (ms) to suppress duplicate triggers of the exact same key. Defaults to 600ms in queue mode. */
  dedupeWindowMs?: number;
}

export interface ClipPlayResult {
  played: boolean;
  mode: 'audio_file' | 'speech_fallback' | 'web_audio_sfx' | 'muted' | 'unavailable';
  key: string;
  reason?: string;
  queued?: boolean;
  deduplicated?: boolean;
}

export interface AudioUnlockOptions {
  fromUserGesture?: boolean;
  skipVoicePrime?: boolean;
}

export interface PhraseQueueSnapshot {
  activeKey: string | null;
  queuedKeys: string[];
  awaitingInteractionUnlock: boolean;
  htmlAudioUnlocked: boolean;
  isMuted: boolean;
  sfxPendingDelay: boolean;
  pendingPostVoiceSfx: 'success' | 'celebration' | null;
}

interface QueuedPhraseItem {
  key: string;
  entry: AudioCatalogEntry;
  options?: ClipPlayOptions;
  enqueuedAt: number;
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

// Valid 46-byte silent 16-bit PCM WAV used strictly to prime/unlock the shared HTMLAudioElement on iOS Safari gestures
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAIlYAAESsAAACABAAZGF0YQIAAAAAAA==';

const DEFAULT_DEDUPE_WINDOW_MS = 600;
const MAX_PHRASE_QUEUE_LENGTH = 8;
const SFX_SUCCESS_DURATION_MS = 480;
const SFX_CELEBRATION_DURATION_MS = 720;

// Semantic ordering guarantees: if the second phrase is already waiting in the queue when the first arrives,
// the first is placed immediately ahead of it rather than after it.
const PRECEDENCE_BEFORE_MAP: Readonly<Record<string, readonly string[]>> = {
  academy_welcome: ['classroom_welcome'],
  english_intro: ['english_explore'],
  complete_activity: ['complete_lesson'],
};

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

  // Shared reusable HTMLAudioElement for recorded guide/lesson phrases (critical for iOS Safari)
  private sharedVoiceAudio: HTMLAudioElement | null = null;
  private sharedVoiceAudioCtor: typeof Audio | null = null;
  private htmlAudioUnlocked = false;
  private htmlAudioUnlockInFlight = false;
  private sharedVoicePrimeToken = 0;
  private awaitingInteractionUnlock = false;
  private interactionListenersInstalled = false;

  private isMuted = false;
  private masterVolume = 1.0;
  private channelVolumes: ChannelVolumes = { ...DEFAULT_CHANNEL_VOLUMES };

  // Exclusive foreground playback state (Quran + Guide + Arabic Lessons + Speech)
  private activeVoiceAudio: HTMLAudioElement | null = null;
  private activeClipKey: string | null = null;
  private activeQueueItem: QueuedPhraseItem | null = null;
  private phraseQueue: QueuedPhraseItem[] = [];
  private lastFinishedClip: { key: string; at: number } | null = null;
  private recentTriggerTimestamps = new Map<string, number>();

  private voiceToken = 0;
  private speechQueueTimer: number | null = null;
  private isBrowserSpeechActive = false;
  private lastSpeechCancelAt = 0;

  // Dedicated Quran player tracking (shares foreground exclusivity; Sheikh Al-Minshawi ONLY)
  private quranHtmlAudio: HTMLAudioElement | null = null;
  private quranStepTimer: number | null = null;
  private quranFallbackTimer: number | null = null;
  private quranPlaybackToken = 0;
  private quranLoop = false;
  private quranStatus: QuranPlaybackStatus = { state: 'idle', loop: false };
  private quranStatusListeners = new Set<(status: QuranPlaybackStatus) => void>();

  // Independent SFX timer, element tracking, and anti-overlap coordination
  private sfxTimers = new Set<number>();
  private activeSfxAudios = new Set<HTMLAudioElement>();
  private sfxEndsAt = 0;
  private sfxDelayTimer: number | null = null;
  private pendingPostVoiceSfx: 'success' | 'celebration' | null = null;

  // Registered runtime URLs (e.g. from signed storage URLs or bundled overrides)
  private registeredSources = new Map<string, string>();

  // Child voice capture / self-recording playback suppression flags
  private childRecordingActive = false;
  private childSelfPlaybackActive = false;

  // Replay tracking
  private lastPlayback: LastPlaybackRecord | null = null;

  constructor() {
    this.loadPreferences();
    this.installInteractionUnlock();
  }

  private handleGlobalUserInteraction = () => {
    if (this.isMuted) return;
    const needsCtxResume =
      !this.audioUnlocked ||
      Boolean(this.ctx && this.isResumableContextState(this.ctx.state as string));
    const needsHtmlUnlock =
      !this.htmlAudioUnlocked || this.awaitingInteractionUnlock;

    if (needsCtxResume || needsHtmlUnlock) {
      this.unlockAudio({ fromUserGesture: true });
    }
  };

  /**
   * Registers passive first-interaction listeners so even auto-restored saved sessions
   * unlock WebAudio & the shared HTMLAudioElement on the child's very first tap/key press.
   */
  public installInteractionUnlock(): void {
    if (this.interactionListenersInstalled) return;
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return;
    }
    const opts: AddEventListenerOptions = { capture: true, passive: true };
    window.addEventListener('pointerdown', this.handleGlobalUserInteraction, opts);
    window.addEventListener('touchstart', this.handleGlobalUserInteraction, opts);
    window.addEventListener('click', this.handleGlobalUserInteraction, opts);
    window.addEventListener('keydown', this.handleGlobalUserInteraction, opts);
    this.interactionListenersInstalled = true;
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

  private ensureSharedVoiceAudio(): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    if (!this.sharedVoiceAudio || this.sharedVoiceAudioCtor !== Audio) {
      const audio = new Audio('');
      audio.preload = 'auto';
      if (typeof audio.setAttribute === 'function') {
        audio.setAttribute('playsinline', 'true');
        audio.setAttribute('webkit-playsinline', 'true');
      }
      this.sharedVoiceAudio = audio;
      this.sharedVoiceAudioCtor = Audio;
      this.htmlAudioUnlocked = false;
      this.htmlAudioUnlockInFlight = false;
    }
    return this.sharedVoiceAudio;
  }

  private primeSharedVoiceAudio(): void {
    if (
      this.isMuted ||
      this.htmlAudioUnlocked ||
      this.htmlAudioUnlockInFlight ||
      this.activeVoiceAudio ||
      this.activeClipKey ||
      this.sfxDelayTimer !== null
    ) {
      return;
    }

    const audio = this.ensureSharedVoiceAudio();
    if (!audio) return;

    this.htmlAudioUnlockInFlight = true;
    const primeToken = ++this.sharedVoicePrimeToken;
    const prevMuted = Boolean(audio.muted);

    try {
      audio.onended = null;
      audio.onerror = null;
      audio.loop = false;
      audio.muted = true;
      audio.volume = 0;
      audio.src = SILENT_WAV_DATA_URI;

      const playResult = audio.play();
      if (playResult && typeof playResult.then === 'function') {
        playResult
          .then(() => {
            this.htmlAudioUnlockInFlight = false;
            this.htmlAudioUnlocked = true;
            if (
              primeToken === this.sharedVoicePrimeToken &&
              !this.activeVoiceAudio &&
              !this.activeClipKey
            ) {
              try {
                audio.pause();
                audio.currentTime = 0;
                audio.muted = prevMuted;
              } catch {
                // Ignore cleanup errors cleanly
              }
            }
          })
          .catch(() => {
            this.htmlAudioUnlockInFlight = false;
            if (
              primeToken === this.sharedVoicePrimeToken &&
              !this.activeVoiceAudio &&
              !this.activeClipKey
            ) {
              try {
                audio.muted = prevMuted;
              } catch {
                // Ignore cleanup errors cleanly
              }
            }
          });
      } else {
        this.htmlAudioUnlockInFlight = false;
        this.htmlAudioUnlocked = true;
        audio.muted = prevMuted;
      }
    } catch {
      this.htmlAudioUnlockInFlight = false;
      try {
        audio.muted = prevMuted;
      } catch {
        // Ignore cleanup errors cleanly
      }
    }
  }

  /**
   * Unlocks Web Audio and the shared HTMLAudioElement channel on iOS/Safari upon user interaction.
   * Should be called synchronously inside UI gestures before any `await` or network request.
   * Also retries any phrase previously deferred due to Safari `NotAllowedError`.
   */
  public unlockAudio(options?: AudioUnlockOptions): boolean {
    if (this.isMuted) return false;

    const fromGesture = options?.fromUserGesture ?? true;

    // 1. If a recorded phrase was deferred by NotAllowedError and we are now in a genuine user gesture,
    //    resume it synchronously inside the gesture before priming with silent audio.
    if (
      fromGesture &&
      this.awaitingInteractionUnlock &&
      !this.activeVoiceAudio &&
      !this.activeClipKey &&
      this.phraseQueue.length > 0 &&
      !options?.skipVoicePrime
    ) {
      this.awaitingInteractionUnlock = false;
      this.htmlAudioUnlocked = true;
      this.processPhraseQueue();
    } else if (fromGesture && !options?.skipVoicePrime) {
      this.primeSharedVoiceAudio();
    }

    if (typeof window === 'undefined') {
      return this.htmlAudioUnlocked;
    }

    try {
      const ctx = this.ensureContext();
      if (!ctx) return this.htmlAudioUnlocked;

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
      return this.htmlAudioUnlocked;
    } catch {
      this.audioUnlocked = false;
      return this.htmlAudioUnlocked;
    }
  }

  public isAudioUnlocked(): boolean {
    if (this.ctx && this.isResumableContextState(this.ctx.state as string)) {
      return false;
    }
    return this.audioUnlocked || this.htmlAudioUnlocked;
  }

  public isHtmlAudioUnlocked(): boolean {
    return this.htmlAudioUnlocked;
  }

  public getQueueState(): PhraseQueueSnapshot {
    return {
      activeKey: this.activeClipKey,
      queuedKeys: this.phraseQueue.map((item) => item.key),
      awaitingInteractionUnlock: this.awaitingInteractionUnlock,
      htmlAudioUnlocked: this.htmlAudioUnlocked,
      isMuted: this.isMuted,
      sfxPendingDelay: this.sfxDelayTimer !== null,
      pendingPostVoiceSfx: this.pendingPostVoiceSfx,
    };
  }

  /**
   * Resets internal lock/queue state strictly for isolated automated tests.
   */
  public resetForTesting(): void {
    this.stopAll();
    this.ctx = null;
    this.interactionListenersInstalled = false;
    this.sharedVoiceAudio = null;
    this.sharedVoiceAudioCtor = null;
    this.htmlAudioUnlocked = false;
    this.htmlAudioUnlockInFlight = false;
    this.audioUnlocked = false;
    this.awaitingInteractionUnlock = false;
    this.lastFinishedClip = null;
    this.recentTriggerTimestamps.clear();
    this.sfxEndsAt = 0;
    this.pendingPostVoiceSfx = null;
    this.childRecordingActive = false;
    this.childSelfPlaybackActive = false;
  }

  public setChildRecordingActive(active: boolean): void {
    const next = Boolean(active);
    this.childRecordingActive = next;
    if (next) {
      this.stopAllSpeech();
    }
  }

  public setChildSelfPlaybackActive(active: boolean): void {
    const next = Boolean(active);
    this.childSelfPlaybackActive = next;
    if (next) {
      this.stopAllSpeech();
    }
  }

  public isChildAudioCaptureOrReviewActive(): boolean {
    return this.childRecordingActive || this.childSelfPlaybackActive;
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
      this.unlockAudio({ fromUserGesture: false, skipVoicePrime: true });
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

  private clearSfxDelayTimer() {
    if (this.sfxDelayTimer !== null) {
      clearTimeout(this.sfxDelayTimer);
      this.sfxDelayTimer = null;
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
   * Pauses and detaches listeners from the shared reusable voice element WITHOUT
   * stripping `src` permanently or discarding Safari's unlocked element identity.
   */
  private pauseSharedVoiceAudio() {
    const audio = this.activeVoiceAudio ?? this.sharedVoiceAudio;
    if (audio) {
      if (audio !== this.sharedVoiceAudio) {
        this.disposeHtmlAudio(audio);
      } else {
        try {
          audio.loop = false;
          audio.onended = null;
          audio.onerror = null;
          audio.pause();
          audio.currentTime = 0;
        } catch {
          // Ignore cleanup errors cleanly
        }
      }
    }
    this.activeVoiceAudio = null;
    this.activeClipKey = null;
    this.activeQueueItem = null;
  }

  public clearPhraseQueue(): void {
    this.phraseQueue = [];
    this.awaitingInteractionUnlock = false;
    this.clearSfxDelayTimer();
  }

  /**
   * Stops any active foreground speech, lesson clip, queued phrases, or Quran recitation
   * without interrupting independent short WebAudio SFX.
   * Returns true if browser speechSynthesis had active/pending speech that was cancelled.
   */
  private stopForegroundAudio(): boolean {
    this.voiceToken++;
    this.quranPlaybackToken++;
    this.clearQuranTimers();
    this.clearSpeechQueueTimer();
    this.clearPhraseQueue();
    this.pendingPostVoiceSfx = null;

    this.pauseSharedVoiceAudio();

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
    this.clearPhraseQueue();
    this.pendingPostVoiceSfx = null;
    this.pauseSharedVoiceAudio();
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
   * Stops every active audio channel including SFX timers/elements, queued phrases, lessons, speech, and Quran.
   */
  public stopAll() {
    this.clearSfxTimers();
    this.sfxEndsAt = 0;
    this.pendingPostVoiceSfx = null;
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

  private isAutoplayBlockedError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const maybeErr = err as { name?: unknown; message?: unknown };
    const name = typeof maybeErr.name === 'string' ? maybeErr.name : '';
    const message = typeof maybeErr.message === 'string' ? maybeErr.message : '';
    if (name === 'NotAllowedError') return true;
    return /notallowederror|user didn't interact|not allowed by the user agent|play\(\) failed because/i.test(
      `${name} ${message}`
    );
  }

  private isForegroundVoiceOrQuranBusy(): boolean {
    return Boolean(
      this.activeVoiceAudio ||
        this.activeClipKey ||
        this.isBrowserSpeechActive ||
        this.quranHtmlAudio ||
        this.sfxDelayTimer !== null ||
        this.phraseQueue.length > 0
    );
  }

  private flushPendingPostVoiceSfx(): void {
    const pending = this.pendingPostVoiceSfx;
    this.pendingPostVoiceSfx = null;
    if (!pending || this.isMuted || this.isForegroundVoiceOrQuranBusy()) {
      return;
    }
    if (pending === 'celebration') {
      this.playCelebration();
    } else {
      this.playSuccess();
    }
  }

  private insertItemWithSemanticOrder(item: QueuedPhraseItem): void {
    const successors = PRECEDENCE_BEFORE_MAP[item.key];
    if (successors && successors.length > 0) {
      const targetIndex = this.phraseQueue.findIndex((queued) =>
        successors.includes(queued.key)
      );
      if (targetIndex !== -1) {
        this.phraseQueue.splice(targetIndex, 0, item);
        return;
      }
    }
    if (this.phraseQueue.length >= MAX_PHRASE_QUEUE_LENGTH) {
      this.phraseQueue.shift();
    }
    this.phraseQueue.push(item);
  }

  private requeueDeferredItem(item: QueuedPhraseItem): void {
    if (this.isMuted) return;
    if (!this.phraseQueue.some((q) => q.key === item.key)) {
      this.phraseQueue.unshift(item);
    }
    this.awaitingInteractionUnlock = true;
    this.htmlAudioUnlocked = false;
  }

  private isDuplicateTrigger(key: string, dedupeWindowMs: number): boolean {
    if (this.activeClipKey === key) return true;
    if (this.phraseQueue.some((q) => q.key === key)) return true;
    if (dedupeWindowMs > 0) {
      const now = Date.now();
      if (
        this.lastFinishedClip &&
        this.lastFinishedClip.key === key &&
        now - this.lastFinishedClip.at < dedupeWindowMs
      ) {
        return true;
      }
      const lastTriggerAt = this.recentTriggerTimestamps.get(key);
      if (typeof lastTriggerAt === 'number' && now - lastTriggerAt < dedupeWindowMs) {
        return true;
      }
    }
    return false;
  }

  /**
   * Explicitly queues a phrase to play sequentially after the active clip (if any).
   */
  public enqueueCatalogClip(
    key: string,
    options?: ClipPlayOptions
  ): ClipPlayResult {
    return this.playCatalogClip(key, { ...options, mode: 'queue' });
  }

  /**
   * Queues an ordered list of catalog phrase keys to play sequentially without cuts.
   */
  public enqueueCatalogSequence(
    keys: readonly string[],
    options?: Pick<ClipPlayOptions, 'dedupeWindowMs'>
  ): ClipPlayResult[] {
    return keys.map((key) =>
      this.playCatalogClip(key, {
        mode: 'queue',
        dedupeWindowMs: options?.dedupeWindowMs,
      })
    );
  }

  /**
   * Plays a recorded catalog clip via the shared reusable HTMLAudioElement channel using audioCatalog.ts keys.
   * Defaults to sequential queue mode so automatic phrases do not cut off each other.
   * Pass `{ mode: 'replace' }` for immediate manual override (e.g. tester drawer or replay).
   */
  public playCatalogClip(
    key: string,
    options?: ClipPlayOptions
  ): ClipPlayResult {
    const playMode: ClipPlaybackMode = options?.mode ?? 'queue';
    const dedupeWindowMs =
      options?.dedupeWindowMs ??
      (playMode === 'replace' ? 0 : DEFAULT_DEDUPE_WINDOW_MS);

    const entry = getAudioCatalogEntry(key);
    if (!entry) {
      if (playMode === 'replace') {
        this.stopForegroundAudio();
      }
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

    if (playMode !== 'replace' && this.isChildAudioCaptureOrReviewActive()) {
      return {
        played: false,
        mode: 'unavailable',
        key,
        reason: 'child_recording_or_playback_active',
      };
    }

    this.lastPlayback = { kind: 'catalog', key, options };

    if (this.isMuted) {
      this.unlockAudio({ fromUserGesture: false, skipVoicePrime: true });
      return { played: false, mode: 'muted', key };
    }

    if (playMode === 'queue' && this.isDuplicateTrigger(key, dedupeWindowMs)) {
      return {
        played: true,
        mode: 'audio_file',
        key,
        queued: Boolean(this.activeClipKey),
        deduplicated: true,
      };
    }

    this.recentTriggerTimestamps.set(key, Date.now());

    if (playMode === 'replace') {
      const cancelledPreviousSpeech = this.stopForegroundAudio();
      this.unlockAudio({ fromUserGesture: true, skipVoicePrime: true });
      this.phraseQueue.push({
        key,
        entry,
        options,
        enqueuedAt: Date.now(),
      });
      return this.processPhraseQueue(cancelledPreviousSpeech);
    }

    // Queue mode (sequential): do not cut an active guide/lesson phrase or pending queue.
    // Stop Quran ONLY if Quran is currently playing and a lesson/guide phrase takes foreground.
    if (this.quranHtmlAudio) {
      this.stopQuran();
    }

    const url = this.resolveAudioUrl(key, entry);
    if (!url && !(entry.scriptText && entry.runtimeFallback === 'speech_synthesis_ar')) {
      options?.onError?.('الملف الصوتي غير متوفر حاليًا.');
      return {
        played: false,
        mode: 'unavailable',
        key,
        reason: 'missing_recorded_file',
      };
    }

    const item: QueuedPhraseItem = {
      key,
      entry,
      options,
      enqueuedAt: Date.now(),
    };
    this.insertItemWithSemanticOrder(item);

    const hasActiveVoice = Boolean(
      this.activeVoiceAudio || this.activeClipKey || this.isBrowserSpeechActive
    );

    if (hasActiveVoice || this.sfxDelayTimer !== null) {
      // If a phrase is already playing or queued behind an active SFX delay, wait sequentially.
      this.unlockAudio({ fromUserGesture: true, skipVoicePrime: true });
      return {
        played: true,
        mode: url ? 'audio_file' : 'speech_fallback',
        key,
        queued: true,
      };
    }

    // If Safari blocked an earlier clip and we have not yet had a user interaction, keep the ordered queue
    // ready instead of jumping ahead out of order unless this call itself unlocked it.
    if (this.awaitingInteractionUnlock && !this.htmlAudioUnlocked) {
      return {
        played: true,
        mode: url ? 'audio_file' : 'speech_fallback',
        key,
        queued: true,
      };
    }

    return this.processPhraseQueue(false);
  }

  private processPhraseQueue(cancelledPreviousSpeech = false): ClipPlayResult {
    if (this.isMuted) {
      this.clearPhraseQueue();
      return { played: false, mode: 'muted', key: '' };
    }

    if (
      this.activeVoiceAudio ||
      this.activeClipKey ||
      this.isBrowserSpeechActive ||
      this.sfxDelayTimer !== null
    ) {
      const next = this.phraseQueue[0];
      return {
        played: Boolean(next),
        mode: 'audio_file',
        key: next?.key ?? this.activeClipKey ?? '',
        queued: true,
      };
    }

    const nextItem = this.phraseQueue[0];
    if (!nextItem) {
      this.flushPendingPostVoiceSfx();
      return { played: false, mode: 'unavailable', key: '', reason: 'empty_queue' };
    }

    // Prevent WebAudio SFX chimes (e.g. playSuccess / playCelebration called 1ms earlier)
    // from ringing on top of the opening syllables of a recorded human voice phrase.
    const remainingSfxMs = this.sfxEndsAt - Date.now();
    if (remainingSfxMs > 0) {
      this.unlockAudio({ fromUserGesture: true, skipVoicePrime: false });
      const scheduledToken = this.voiceToken;
      this.sfxDelayTimer = setTimeout(() => {
        this.sfxDelayTimer = null;
        if (this.voiceToken !== scheduledToken || this.isMuted) return;
        this.processPhraseQueue(false);
      }, remainingSfxMs + 25) as unknown as number;

      return {
        played: true,
        mode: 'audio_file',
        key: nextItem.key,
        queued: true,
      };
    }

    const item = this.phraseQueue.shift()!;
    return this.startQueuedItem(item, cancelledPreviousSpeech);
  }

  private startQueuedItem(
    item: QueuedPhraseItem,
    cancelledPreviousSpeech: boolean
  ): ClipPlayResult {
    const { key, entry, options } = item;
    const token = this.voiceToken;
    const url = this.resolveAudioUrl(key, entry);

    if (url) {
      if (key.startsWith('honey_kg1_') || key.startsWith('ocean_kg2_')) {
        this.pauseSharedVoiceAudio();
        if (this.quranHtmlAudio || this.quranStatus.state === 'playing') {
          this.stopQuran();
        }
        this.cancelBrowserSpeech();
        const clipToken = ++this.voiceToken;

        const audio = this.createManagedHtmlAudio(url, entry.channel);
        if (audio) {
          this.activeVoiceAudio = audio;
          this.activeClipKey = key;
          this.activeQueueItem = item;

          audio.onended = () => {
            if (this.voiceToken !== clipToken || this.activeVoiceAudio !== audio) return;
            this.disposeHtmlAudio(audio);
            this.activeVoiceAudio = null;
            this.activeClipKey = null;
            this.activeQueueItem = null;
            this.lastFinishedClip = { key, at: Date.now() };
            this.htmlAudioUnlocked = true;
            this.awaitingInteractionUnlock = false;
            options?.onComplete?.();
            this.processPhraseQueue(false);
          };

          const handleRealPlaybackFailure = () => {
            if (this.voiceToken !== clipToken || this.activeVoiceAudio !== audio) return;
            this.disposeHtmlAudio(audio);
            this.activeVoiceAudio = null;
            this.activeClipKey = null;
            this.activeQueueItem = null;
            options?.onError?.('تعذّر تحميل الملف الصوتي.');
            this.processPhraseQueue(false);
          };

          const handlePlayRejection = (err: unknown) => {
            if (this.voiceToken !== clipToken || this.activeVoiceAudio !== audio) return;
            if (this.isAutoplayBlockedError(err)) {
              this.disposeHtmlAudio(audio);
              this.activeVoiceAudio = null;
              this.activeClipKey = null;
              this.activeQueueItem = null;
              this.requeueDeferredItem(item);
              return;
            }
            handleRealPlaybackFailure();
          };

          audio.onerror = handleRealPlaybackFailure;

          try {
            const playPromise = audio.play();
            if (playPromise && typeof playPromise.then === 'function') {
              playPromise
                .then(() => {
                  if (this.voiceToken !== clipToken || this.activeVoiceAudio !== audio) return;
                  this.htmlAudioUnlocked = true;
                  this.awaitingInteractionUnlock = false;
                })
                .catch(handlePlayRejection);
            } else {
              this.htmlAudioUnlocked = true;
              this.awaitingInteractionUnlock = false;
            }
            return { played: true, mode: 'audio_file', key };
          } catch (err) {
            handlePlayRejection(err);
            if (this.isAutoplayBlockedError(err)) {
              return { played: true, mode: 'audio_file', key, queued: true };
            }
            return { played: false, mode: 'unavailable', key };
          }
        }
      }

      const audio = this.ensureSharedVoiceAudio();
      if (audio) {
        this.sharedVoicePrimeToken++;
        this.htmlAudioUnlockInFlight = false;
        this.activeVoiceAudio = audio;
        this.activeClipKey = key;
        this.activeQueueItem = item;

        try {
          audio.onended = null;
          audio.onerror = null;
          audio.pause();
          audio.currentTime = 0;
        } catch {
          // Ignore reset errors cleanly
        }

        audio.loop = false;
        audio.muted = false;
        audio.volume = this.getEffectiveVolume(entry.channel);
        audio.src = url;

        audio.onended = () => {
          if (this.voiceToken !== token) return;
          this.pauseSharedVoiceAudio();
          this.lastFinishedClip = { key, at: Date.now() };
          this.htmlAudioUnlocked = true;
          this.awaitingInteractionUnlock = false;
          options?.onComplete?.();
          this.processPhraseQueue(false);
        };

        const handleRealPlaybackFailure = () => {
          if (this.voiceToken !== token) return;
          this.pauseSharedVoiceAudio();

          if (entry.scriptText && entry.runtimeFallback === 'speech_synthesis_ar') {
            this.runArabicSpeechSynthesis(
              entry.scriptText,
              token,
              () => {
                if (this.voiceToken !== token) return;
                this.lastFinishedClip = { key, at: Date.now() };
                options?.onComplete?.();
                this.processPhraseQueue(false);
              },
              false
            );
          } else {
            options?.onError?.('تعذّر تحميل الملف الصوتي.');
            this.processPhraseQueue(false);
          }
        };

        const handlePlayRejection = (err: unknown) => {
          if (this.voiceToken !== token) return;
          if (this.isAutoplayBlockedError(err)) {
            // Safari / iOS autoplay policy block (NotAllowedError):
            // NEVER fall back to robotic speechSynthesis and NEVER mark MP3 failed.
            // Keep the item at the front of the queue to retry on the next user gesture.
            this.pauseSharedVoiceAudio();
            this.requeueDeferredItem(item);
            return;
          }
          handleRealPlaybackFailure();
        };

        audio.onerror = handleRealPlaybackFailure;

        try {
          const playPromise = audio.play();
          if (playPromise && typeof playPromise.then === 'function') {
            playPromise
              .then(() => {
                if (this.voiceToken !== token) return;
                this.htmlAudioUnlocked = true;
                this.awaitingInteractionUnlock = false;
              })
              .catch(handlePlayRejection);
          } else {
            this.htmlAudioUnlocked = true;
            this.awaitingInteractionUnlock = false;
          }
          return { played: true, mode: 'audio_file', key };
        } catch (err) {
          handlePlayRejection(err);
          if (this.isAutoplayBlockedError(err)) {
            return { played: true, mode: 'audio_file', key, queued: true };
          }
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
      this.activeClipKey = key;
      this.activeQueueItem = item;
      this.runArabicSpeechSynthesis(
        entry.scriptText,
        token,
        () => {
          if (this.voiceToken !== token) return;
          if (this.activeClipKey === key) {
            this.activeClipKey = null;
            this.activeQueueItem = null;
          }
          this.lastFinishedClip = { key, at: Date.now() };
          options?.onComplete?.();
          this.processPhraseQueue(false);
        },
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
    this.processPhraseQueue(false);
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
    this.unlockAudio({ fromUserGesture: true });
    this.playTone(540, 0.07, 'triangle', 0.06);
  }

  public playSuccess() {
    this.unlockAudio({ fromUserGesture: true });
    if (this.isMuted || this.isChildAudioCaptureOrReviewActive()) return;

    // Never cut off or play over an active human recording or calm Quran recitation
    if (this.quranHtmlAudio) return;
    if (this.isForegroundVoiceOrQuranBusy()) {
      if (!this.pendingPostVoiceSfx) {
        this.pendingPostVoiceSfx = 'success';
      }
      return;
    }

    this.clearSfxTimers();
    this.sfxEndsAt = Date.now() + SFX_SUCCESS_DURATION_MS;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const id = setTimeout(() => {
        this.sfxTimers.delete(id);
        if (!this.isMuted && !this.activeVoiceAudio && !this.quranHtmlAudio) {
          this.playTone(f, 0.22, 'triangle', 0.09);
        }
      }, i * 85) as unknown as number;
      this.sfxTimers.add(id);
    });
  }

  public playCelebration() {
    this.unlockAudio({ fromUserGesture: true });
    if (this.isMuted || this.isChildAudioCaptureOrReviewActive()) return;

    // Never cut off or play over an active human recording or calm Quran recitation
    if (this.quranHtmlAudio) return;
    if (this.isForegroundVoiceOrQuranBusy()) {
      this.pendingPostVoiceSfx = 'celebration';
      return;
    }

    this.clearSfxTimers();
    this.sfxEndsAt = Date.now() + SFX_CELEBRATION_DURATION_MS;
    const fanfare = [523.25, 659.25, 783.99, 659.25, 1046.5];
    fanfare.forEach((f, i) => {
      const id = setTimeout(() => {
        this.sfxTimers.delete(id);
        if (!this.isMuted && !this.activeVoiceAudio && !this.quranHtmlAudio) {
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
    this.unlockAudio({ fromUserGesture: true, skipVoicePrime: true });
    this.lastPlayback = { kind: 'speech_ar', text };

    if (this.isMuted) {
      this.stopForegroundAudio();
      return;
    }

    // If a recorded catalog audio exists for this Arabic text, prefer it seamlessly
    const matchedEntry = this.findCatalogEntryByScriptText(text);
    if (matchedEntry && this.resolveAudioUrl(matchedEntry.key, matchedEntry)) {
      this.playCatalogClip(matchedEntry.key, { mode: 'replace' });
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
    this.unlockAudio({ fromUserGesture: true, skipVoicePrime: true });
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
    this.unlockAudio({ fromUserGesture: true, skipVoicePrime: true });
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
        const res = this.playCatalogClip(snapshot.key, {
          ...snapshot.options,
          mode: 'replace',
          dedupeWindowMs: 0,
        });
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
