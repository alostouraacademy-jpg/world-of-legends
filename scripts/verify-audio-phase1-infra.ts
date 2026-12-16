import assert from 'node:assert/strict';
import test from 'node:test';

interface MockAudioEnvOptions {
  rejectPlayWith?: () => Error | null;
  onToneStart?: (freq: number) => void;
}

function createMockAudioEnv(opts: MockAudioEnvOptions = {}) {
  const createdAudios: MockHtmlAudio[] = [];
  const playedUrls: string[] = [];
  const spokenUtterances: Array<{ text: string; lang: string; rate: number }> = [];
  const toneCalls: Array<{ freq: number; at: number }> = [];
  const eventListeners = new Map<string, Set<() => void>>();

  class MockHtmlAudio {
    public src: string;
    public preload = '';
    public volume = 1;
    public muted = false;
    public loop = false;
    public currentTime = 0;
    public paused = true;
    public playCalls = 0;
    public pauseCalls = 0;
    public attributes: Record<string, string> = {};
    public onended: (() => void) | null = null;
    public onerror: (() => void) | null = null;

    constructor(url: string) {
      this.src = url;
      createdAudios.push(this);
    }

    setAttribute(name: string, val: string) {
      this.attributes[name] = val;
    }

    removeAttribute(name: string) {
      delete this.attributes[name];
      if (name === 'src') this.src = '';
    }

    play() {
      this.playCalls++;
      const rejectionErr = opts.rejectPlayWith?.();
      if (rejectionErr) {
        this.paused = true;
        return Promise.reject(rejectionErr);
      }
      this.paused = false;
      if (!this.muted && this.volume > 0) {
        playedUrls.push(this.src);
      }
      return Promise.resolve();
    }

    pause() {
      this.paused = true;
      this.pauseCalls++;
    }

    load() {}
  }

  class MockSpeechUtterance {
    public text: string;
    public lang = '';
    public rate = 1;
    public pitch = 1;
    public volume = 1;
    public voice: unknown = null;
    public onend: (() => void) | null = null;
    public onerror: (() => void) | null = null;

    constructor(text: string) {
      this.text = text;
    }
  }

  class MockAudioContext {
    public state = 'running';
    public currentTime = 0;
    public destination = {};

    resume() {
      this.state = 'running';
      return Promise.resolve();
    }

    createBuffer() {
      return {};
    }

    createBufferSource() {
      return {
        buffer: null as unknown,
        connect: () => undefined,
        start: () => undefined,
      };
    }

    createOscillator() {
      const osc = {
        type: 'sine',
        frequency: {
          value: 440,
          setValueAtTime: (freq: number) => {
            osc.frequency.value = freq;
          },
        },
        connect: () => undefined,
        start: () => {
          toneCalls.push({ freq: osc.frequency.value, at: Date.now() });
          opts.onToneStart?.(osc.frequency.value);
        },
        stop: () => undefined,
      };
      return osc;
    }

    createGain() {
      return {
        gain: {
          setValueAtTime: () => undefined,
          exponentialRampToValueAtTime: () => undefined,
        },
        connect: () => undefined,
      };
    }
  }

  const g = globalThis as Record<string, unknown>;
  const prevAudio = g.Audio;
  const prevWindow = g.window;
  const prevUtterance = g.SpeechSynthesisUtterance;

  g.Audio = MockHtmlAudio;
  g.SpeechSynthesisUtterance = MockSpeechUtterance;
  g.window = {
    AudioContext: MockAudioContext,
    addEventListener: (event: string, fn: () => void) => {
      if (!eventListeners.has(event)) eventListeners.set(event, new Set());
      eventListeners.get(event)!.add(fn);
    },
    speechSynthesis: {
      speaking: false,
      pending: false,
      paused: false,
      getVoices: () => [],
      cancel: () => {},
      speak: (u: MockSpeechUtterance) => {
        spokenUtterances.push({ text: u.text, lang: u.lang, rate: u.rate });
      },
      resume: () => {},
    },
  };

  return {
    createdAudios,
    playedUrls,
    spokenUtterances,
    toneCalls,
    dispatchInteraction: (eventName: 'pointerdown' | 'click' | 'keydown' = 'pointerdown') => {
      eventListeners.get(eventName)?.forEach((fn) => fn());
    },
    restore: () => {
      if (prevAudio === undefined) delete g.Audio;
      else g.Audio = prevAudio;
      if (prevWindow === undefined) delete g.window;
      else g.window = prevWindow;
      if (prevUtterance === undefined) delete g.SpeechSynthesisUtterance;
      else g.SpeechSynthesisUtterance = prevUtterance;
    },
  };
}

const flushMicrotasks = () => new Promise<void>((r) => setTimeout(r, 15));

test('1. Sequential playback without interruption using a shared HTMLAudioElement', async () => {
  const env = createMockAudioEnv();
  try {
    const { audioService } = await import('../src/services/audioService.ts');
    audioService.resetForTesting();
    audioService.setMuted(false);

    const events: string[] = [];
    const r1 = audioService.playCatalogClip('academy_welcome', {
      onComplete: () => events.push('academy_welcome_done'),
    });
    const r2 = audioService.playCatalogClip('classroom_welcome', {
      onComplete: () => events.push('classroom_welcome_done'),
    });

    assert.equal(r1.played, true);
    assert.equal(r2.played, true);
    assert.equal(r2.queued, true);
    assert.equal(env.createdAudios.length, 1);

    const shared = env.createdAudios[0];
    assert.equal(shared.src, '/assets/audio_review/01_academy_welcome.mp3');
    assert.equal(shared.attributes.playsinline, 'true');
    assert.equal(shared.attributes['webkit-playsinline'], 'true');
    assert.deepEqual(audioService.getQueueState().queuedKeys, ['classroom_welcome']);

    // Finish first clip -> second plays cleanly on same shared element
    shared.onended?.();
    assert.equal(shared.src, '/assets/audio_review/02_classroom_welcome.mp3');
    assert.deepEqual(audioService.getQueueState().queuedKeys, []);

    shared.onended?.();
    assert.deepEqual(events, ['academy_welcome_done', 'classroom_welcome_done']);
    assert.deepEqual(env.playedUrls, [
      '/assets/audio_review/01_academy_welcome.mp3',
      '/assets/audio_review/02_classroom_welcome.mp3',
    ]);
  } finally {
    env.restore();
  }
});

test('2. Semantic ordering of phrases: activity -> lesson, academy -> classroom, english_intro -> english_explore', async () => {
  let blocked = true;
  const env = createMockAudioEnv({
    rejectPlayWith: () => {
      if (!blocked) return null;
      const err = new Error('User gesture required');
      err.name = 'NotAllowedError';
      return err;
    },
  });

  try {
    const { audioService } = await import('../src/services/audioService.ts');
    audioService.resetForTesting();
    audioService.setMuted(false);

    // Case A: normal sequential arrival (complete_activity then complete_lesson)
    audioService.playCatalogClip('complete_activity');
    audioService.playCatalogClip('complete_lesson');
    await flushMicrotasks();

    assert.deepEqual(audioService.getQueueState().queuedKeys, [
      'complete_activity',
      'complete_lesson',
    ]);

    // Allow playback and verify execution order
    blocked = false;
    audioService.unlockAudio({ fromUserGesture: true });
    const shared = env.createdAudios[0];
    assert.equal(shared.src, '/assets/audio_review/12_complete_activity.mp3');
    shared.onended?.();
    assert.equal(shared.src, '/assets/audio_review/15_complete_lesson.mp3');
    shared.onended?.();

    // Case B: reverse arrival inside pending queue reorders complete_activity ahead of complete_lesson
    // and english_intro ahead of english_explore
    audioService.resetForTesting();
    blocked = true;
    audioService.playCatalogClip('complete_lesson');
    await flushMicrotasks();
    audioService.playCatalogClip('complete_activity');
    assert.deepEqual(audioService.getQueueState().queuedKeys, [
      'complete_activity',
      'complete_lesson',
    ]);

    audioService.playCatalogClip('english_explore');
    audioService.playCatalogClip('english_intro');
    assert.deepEqual(audioService.getQueueState().queuedKeys, [
      'complete_activity',
      'complete_lesson',
      'english_intro',
      'english_explore',
    ]);

    audioService.stopAll();
    assert.deepEqual(audioService.getQueueState().queuedKeys, []);
    assert.equal(audioService.getQueueState().activeKey, null);
  } finally {
    env.restore();
  }
});

test('3. Deduplication prevents repeating the same phrase in the same event or queue', async () => {
  const env = createMockAudioEnv();
  try {
    const { audioService } = await import('../src/services/audioService.ts');
    audioService.resetForTesting();
    audioService.setMuted(false);

    const first = audioService.playCatalogClip('english_intro');
    const second = audioService.playCatalogClip('english_intro');
    const explore1 = audioService.playCatalogClip('english_explore');
    const explore2 = audioService.playCatalogClip('english_explore');

    assert.equal(first.deduplicated, undefined);
    assert.equal(second.deduplicated, true);
    assert.equal(explore1.deduplicated, undefined);
    assert.equal(explore2.deduplicated, true);
    assert.deepEqual(audioService.getQueueState().queuedKeys, ['english_explore']);
    assert.equal(env.playedUrls.length, 1);

    // Immediately after finishing, duplicate trigger within dedupe window is also ignored
    env.createdAudios[0].onended?.(); // finishes english_intro -> starts english_explore
    env.createdAudios[0].onended?.(); // finishes english_explore
    const immediateDup = audioService.playCatalogClip('english_explore');
    assert.equal(immediateDup.deduplicated, true);
    assert.equal(env.playedUrls.length, 2);
  } finally {
    env.restore();
  }
});

test('4 & 5. NotAllowedError defers without speechSynthesis fallback and retries cleanly on first allowed interaction', async () => {
  let safariLocked = true;
  const env = createMockAudioEnv({
    rejectPlayWith: () => {
      if (!safariLocked) return null;
      const err = new Error(
        'play() failed because the user didn\'t interact with the document first.'
      );
      err.name = 'NotAllowedError';
      return err;
    },
  });

  try {
    const { audioService } = await import('../src/services/audioService.ts');
    audioService.resetForTesting();
    audioService.setMuted(false);

    let errorCallbackCount = 0;
    audioService.playCatalogClip('academy_welcome', {
      onError: () => {
        errorCallbackCount++;
      },
    });
    audioService.playCatalogClip('classroom_welcome');
    await flushMicrotasks();

    // Must NOT fall back to speechSynthesis, must NOT fire onError, must keep both clips in queue
    assert.equal(env.spokenUtterances.length, 0);
    assert.equal(errorCallbackCount, 0);
    assert.equal(audioService.getQueueState().awaitingInteractionUnlock, true);
    assert.deepEqual(audioService.getQueueState().queuedKeys, [
      'academy_welcome',
      'classroom_welcome',
    ]);
    assert.equal(env.playedUrls.length, 0);

    // User taps anywhere (global interaction listener on saved session) -> Safari unlocks -> deferred queue plays in order automatically!
    audioService.installInteractionUnlock();
    safariLocked = false;
    env.dispatchInteraction('pointerdown');
    await flushMicrotasks();

    assert.equal(audioService.getQueueState().awaitingInteractionUnlock, false);
    assert.equal(env.createdAudios[0].src, '/assets/audio_review/01_academy_welcome.mp3');
    assert.equal(env.playedUrls.length, 1);

    env.createdAudios[0].onended?.();
    assert.equal(env.createdAudios[0].src, '/assets/audio_review/02_classroom_welcome.mp3');
    assert.equal(env.playedUrls.length, 2);
    env.createdAudios[0].onended?.();

    // Distinguish REAL media error (onerror) -> falls back to Arabic speechSynthesis and continues queue
    audioService.playCatalogClip('readiness_check');
    audioService.playCatalogClip('math_intro');
    env.createdAudios[0].onerror?.();
    assert.equal(env.spokenUtterances.length, 1);
    assert.equal(env.spokenUtterances[0].lang, 'ar-SA');
  } finally {
    env.restore();
  }
});

test('6. Respects global mute by stopping active clips, clearing queue, and blocking new queued phrases', async () => {
  const env = createMockAudioEnv();
  try {
    const { audioService } = await import('../src/services/audioService.ts');
    audioService.resetForTesting();
    audioService.setMuted(false);

    audioService.playCatalogClip('complete_activity');
    audioService.playCatalogClip('complete_lesson');
    assert.deepEqual(audioService.getQueueState().queuedKeys, ['complete_lesson']);

    audioService.setMuted(true);
    assert.equal(audioService.getQueueState().isMuted, true);
    assert.equal(audioService.getQueueState().activeKey, null);
    assert.deepEqual(audioService.getQueueState().queuedKeys, []);
    assert.equal(env.createdAudios[0].paused, true);

    const mutedRes = audioService.playCatalogClip('academy_welcome');
    assert.equal(mutedRes.played, false);
    assert.equal(mutedRes.mode, 'muted');
    assert.deepEqual(audioService.getQueueState().queuedKeys, []);
  } finally {
    env.restore();
  }
});

test('7. Sound effects (playSuccess / playCelebration) do not overlap or cut off recorded phrases', async () => {
  const env = createMockAudioEnv();
  try {
    const { audioService } = await import('../src/services/audioService.ts');
    audioService.resetForTesting();
    audioService.setMuted(false);

    // Case A: playSuccess() right before playCatalogClip() -> phrase waits until short chime finishes
    audioService.playSuccess();
    const delayedRes = audioService.playCatalogClip('academy_welcome');
    assert.equal(delayedRes.played, true);
    assert.equal(delayedRes.queued, true);
    assert.equal(env.playedUrls.length, 0);
    assert.equal(audioService.getQueueState().sfxPendingDelay, true);

    await new Promise<void>((r) => setTimeout(r, 560));
    assert.equal(audioService.getQueueState().sfxPendingDelay, false);
    assert.deepEqual(env.playedUrls, ['/assets/audio_review/01_academy_welcome.mp3']);

    // Case B: playCelebration() while recorded phrase is actively playing -> does NOT cut voice
    // and defers chime until voice completes
    audioService.playCelebration();
    assert.equal(env.createdAudios[0].paused, false);
    assert.equal(audioService.getQueueState().pendingPostVoiceSfx, 'celebration');

    const tonesBeforeEnd = env.toneCalls.length;
    env.createdAudios[0].onended?.();
    await new Promise<void>((r) => setTimeout(r, 150));
    assert.ok(
      env.toneCalls.length > tonesBeforeEnd,
      'Deferred celebration chime should play after active recorded phrase completes'
    );

    audioService.stopAll();
  } finally {
    env.restore();
  }
});

test('8. Educational pronunciation functions (speakEnglish & speakArabic) remain intact and unaffected', async () => {
  const env = createMockAudioEnv();
  try {
    const { audioService } = await import('../src/services/audioService.ts');
    audioService.resetForTesting();
    audioService.setMuted(false);

    // Start a guide phrase then tap English pronunciation -> stops guide cleanly and speaks English
    audioService.playCatalogClip('english_intro');
    audioService.speakEnglish('A. Apple');

    assert.equal(env.createdAudios[0].paused, true);
    assert.equal(audioService.getQueueState().activeKey, null);
    assert.equal(env.spokenUtterances.length, 1);
    assert.equal(env.spokenUtterances[0].text, 'A. Apple');
    assert.equal(env.spokenUtterances[0].lang, 'en-US');
    assert.equal(env.spokenUtterances[0].rate, 0.85);

    // Tap Noor Al-Bayan syllable -> speaks Arabic syllable cleanly
    audioService.speakArabic('بَ');
    assert.equal(env.spokenUtterances.length, 2);
    assert.equal(env.spokenUtterances[1].text, 'بَ');
    assert.equal(env.spokenUtterances[1].lang, 'ar-SA');
  } finally {
    env.restore();
  }
});
