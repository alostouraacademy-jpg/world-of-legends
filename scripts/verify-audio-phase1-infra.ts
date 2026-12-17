import assert from 'node:assert/strict';
import test from 'node:test';

interface MockAudioEnvOptions {
  rejectPlayWith?: (audio: MockHtmlAudio) => Error | null;
  playPromiseFactory?: (audio: MockHtmlAudio) => Promise<void> | null;
  onToneStart?: (freq: number) => void;
}

interface MockHtmlAudio {
  src: string;
  preload: string;
  volume: number;
  muted: boolean;
  loop: boolean;
  currentTime: number;
  paused: boolean;
  playCalls: number;
  pauseCalls: number;
  loadCalls: number;
  attributes: Record<string, string>;
  onended: (() => void) | null;
  onerror: (() => void) | null;
}

function createMockAudioEnv(opts: MockAudioEnvOptions = {}) {
  const createdAudios: MockHtmlAudioImpl[] = [];
  const playedUrls: string[] = [];
  const spokenUtterances: Array<{ text: string; lang: string; rate: number }> = [];
  const toneCalls: Array<{ freq: number; at: number }> = [];
  const eventListeners = new Map<string, Set<() => void>>();

  class MockHtmlAudioImpl implements MockHtmlAudio {
    public src: string;
    public preload = '';
    public volume = 1;
    public muted = false;
    public loop = false;
    public currentTime = 0;
    public paused = true;
    public playCalls = 0;
    public pauseCalls = 0;
    public loadCalls = 0;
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
      const customPromise = opts.playPromiseFactory?.(this);
      if (customPromise) {
        return customPromise;
      }
      const rejectionErr = opts.rejectPlayWith?.(this);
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

    load() {
      this.loadCalls++;
    }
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

  g.Audio = MockHtmlAudioImpl;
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

test('9. Independent honey_kg1_* and ocean_kg2_* clips complete cleanly via onended, dispose Audio, and update unlock state', async () => {
  const env = createMockAudioEnv();
  try {
    const { audioService } = await import('../src/services/audioService.ts');
    audioService.resetForTesting();
    audioService.setMuted(false);

    let honeyCompleted = 0;
    let honeyErrors = 0;
    const res1 = audioService.playCatalogClip('honey_kg1_letter_a', {
      mode: 'replace',
      onComplete: () => honeyCompleted++,
      onError: () => honeyErrors++,
    });

    assert.equal(res1.played, true);
    assert.equal(env.createdAudios.length, 1);
    const honeyAudio = env.createdAudios[0];
    assert.equal(honeyAudio.src, '/assets/audio/english/honey/letter_a_sound.mp3');
    assert.equal(audioService.getQueueState().activeKey, 'honey_kg1_letter_a');

    await flushMicrotasks();
    assert.equal(audioService.getQueueState().htmlAudioUnlocked, true);

    honeyAudio.onended?.();
    assert.equal(honeyCompleted, 1);
    assert.equal(honeyErrors, 0);
    assert.equal(audioService.getQueueState().activeKey, null);
    assert.equal(honeyAudio.src, '');
    assert.equal(honeyAudio.onended, null);
    assert.equal(honeyAudio.onerror, null);
    assert.equal(honeyAudio.paused, true);
    assert.ok(honeyAudio.loadCalls >= 1);

    let oceanCompleted = 0;
    let oceanErrors = 0;
    const res2 = audioService.playCatalogClip('ocean_kg2_letter_a', {
      mode: 'replace',
      onComplete: () => oceanCompleted++,
      onError: () => oceanErrors++,
    });

    assert.equal(res2.played, true);
    assert.equal(env.createdAudios.length, 2);
    const oceanAudio = env.createdAudios[1];
    assert.equal(oceanAudio.src, '/assets/audio/english/ocean/letter_a_sound.mp3');
    assert.equal(audioService.getQueueState().activeKey, 'ocean_kg2_letter_a');

    oceanAudio.onended?.();
    assert.equal(oceanCompleted, 1);
    assert.equal(oceanErrors, 0);
    assert.equal(audioService.getQueueState().activeKey, null);
    assert.equal(oceanAudio.src, '');
    assert.equal(oceanAudio.onended, null);
    assert.equal(oceanAudio.onerror, null);
  } finally {
    env.restore();
  }
});

test('10. Independent clips fire onError exactly once when both onerror and NotSupportedError occur', async () => {
  const rejectResolvers: Array<(err: Error) => void> = [];
  const env = createMockAudioEnv({
    playPromiseFactory: () =>
      new Promise<void>((_resolve, reject) => {
        rejectResolvers.push((err) => reject(err));
      }),
  });

  try {
    const { audioService } = await import('../src/services/audioService.ts');
    audioService.resetForTesting();
    audioService.setMuted(false);

    // Case A: onerror fires first, then play() rejects with NotSupportedError
    const errorsA: string[] = [];
    audioService.playCatalogClip('honey_kg1_word_apple', {
      mode: 'replace',
      onError: (msg) => errorsA.push(msg),
    });

    const audioA = env.createdAudios[0];
    audioA.onerror?.();
    assert.equal(errorsA.length, 1);
    assert.equal(audioService.getQueueState().activeKey, null);
    assert.equal(audioA.src, '');
    assert.equal(env.spokenUtterances.length, 0);

    const notSupportedA = new Error('The element has no supported sources.');
    notSupportedA.name = 'NotSupportedError';
    rejectResolvers[0](notSupportedA);
    await flushMicrotasks();

    assert.equal(errorsA.length, 1, 'onError must not fire twice when NotSupportedError follows onerror');
    assert.equal(env.spokenUtterances.length, 0);

    // Case B: NotSupportedError rejects first, and a captured stale onerror ref runs afterwards
    const errorsB: string[] = [];
    audioService.playCatalogClip('ocean_kg2_word_apple', {
      mode: 'replace',
      onError: (msg) => errorsB.push(msg),
    });

    const audioB = env.createdAudios[1];
    const staleOnError = audioB.onerror;
    const notSupportedB = new Error('Failed to load because no supported source was found.');
    notSupportedB.name = 'NotSupportedError';
    rejectResolvers[1](notSupportedB);
    await flushMicrotasks();

    assert.equal(errorsB.length, 1);
    assert.equal(audioService.getQueueState().activeKey, null);
    assert.equal(audioB.src, '');
    assert.equal(audioB.onerror, null);

    staleOnError?.();
    assert.equal(errorsB.length, 1, 'Stale onerror reference must not fire onError a second time');
    assert.equal(env.spokenUtterances.length, 0);
  } finally {
    env.restore();
  }
});

test('11. Independent clips handle NotAllowedError by requeuing without onError or speechSynthesis fallback', async () => {
  let blocked = true;
  const env = createMockAudioEnv({
    rejectPlayWith: () => {
      if (!blocked) return null;
      const err = new Error("play() failed because the user didn't interact with the document first.");
      err.name = 'NotAllowedError';
      return err;
    },
  });

  try {
    const { audioService } = await import('../src/services/audioService.ts');
    audioService.resetForTesting();
    audioService.setMuted(false);

    let errors = 0;
    let completed = 0;
    audioService.playCatalogClip('ocean_kg2_letter_a_name', {
      mode: 'replace',
      onError: () => errors++,
      onComplete: () => completed++,
    });
    await flushMicrotasks();

    assert.equal(errors, 0);
    assert.equal(completed, 0);
    assert.equal(env.spokenUtterances.length, 0);
    assert.equal(audioService.getQueueState().activeKey, null);
    assert.equal(audioService.getQueueState().awaitingInteractionUnlock, true);
    assert.deepEqual(audioService.getQueueState().queuedKeys, ['ocean_kg2_letter_a_name']);
    assert.equal(env.createdAudios[0].src, '');

    audioService.installInteractionUnlock();
    blocked = false;
    env.dispatchInteraction('pointerdown');
    await flushMicrotasks();

    assert.equal(audioService.getQueueState().awaitingInteractionUnlock, false);
    assert.equal(audioService.getQueueState().activeKey, 'ocean_kg2_letter_a_name');
    const retryAudio = env.createdAudios[env.createdAudios.length - 1];
    assert.equal(retryAudio.src, '/assets/audio/english/ocean/letter_a_name.mp3');

    retryAudio.onended?.();
    assert.equal(completed, 1);
    assert.equal(errors, 0);
    assert.equal(audioService.getQueueState().activeKey, null);
  } finally {
    env.restore();
  }
});

test('12. Rapid replacement prevents late callbacks from older independent Audio from corrupting newer clip', async () => {
  const deferredControls: Array<{ resolve: () => void; reject: (err: Error) => void }> = [];
  const env = createMockAudioEnv({
    playPromiseFactory: () =>
      new Promise<void>((resolve, reject) => {
        deferredControls.push({ resolve, reject });
      }),
  });

  try {
    const { audioService } = await import('../src/services/audioService.ts');
    audioService.resetForTesting();
    audioService.setMuted(false);

    let clip1Errors = 0;
    let clip1Completed = 0;
    let clip2Errors = 0;
    let clip2Completed = 0;

    audioService.playCatalogClip('honey_kg1_letter_a', {
      mode: 'replace',
      onError: () => clip1Errors++,
      onComplete: () => clip1Completed++,
    });
    const audio1 = env.createdAudios[0];
    const staleAudio1OnEnded = audio1.onended;
    const staleAudio1OnError = audio1.onerror;

    // Rapid second tap before clip1 play() settles
    audioService.playCatalogClip('ocean_kg2_letter_a', {
      mode: 'replace',
      onError: () => clip2Errors++,
      onComplete: () => clip2Completed++,
    });
    const audio2 = env.createdAudios[1];

    // Verify audio1 was cleanly disposed and detached while audio2 is active
    assert.equal(audio1.paused, true);
    assert.equal(audio1.src, '');
    assert.equal(audio1.onended, null);
    assert.equal(audio1.onerror, null);
    assert.equal(audioService.getQueueState().activeKey, 'ocean_kg2_letter_a');
    assert.equal(audio2.src, '/assets/audio/english/ocean/letter_a_sound.mp3');

    // Late rejection/callbacks on audio1 must NOT disturb audio2
    const lateErr = new Error('Late decode failure');
    lateErr.name = 'NotSupportedError';
    deferredControls[0].reject(lateErr);
    staleAudio1OnError?.();
    staleAudio1OnEnded?.();
    await flushMicrotasks();

    assert.equal(clip1Errors, 0);
    assert.equal(clip1Completed, 0);
    assert.equal(clip2Errors, 0);
    assert.equal(audioService.getQueueState().activeKey, 'ocean_kg2_letter_a');
    assert.equal(audio2.src, '/assets/audio/english/ocean/letter_a_sound.mp3');

    // Now audio2 settles and completes normally
    deferredControls[1].resolve();
    await flushMicrotasks();
    assert.equal(audioService.getQueueState().htmlAudioUnlocked, true);

    audio2.onended?.();
    assert.equal(clip2Completed, 1);
    assert.equal(clip2Errors, 0);
    assert.equal(audioService.getQueueState().activeKey, null);
    assert.equal(audio2.src, '');
  } finally {
    env.restore();
  }
});

test('13. Queue mode continues cleanly through independent honey/ocean clips and shared guide clips', async () => {
  const env = createMockAudioEnv();
  try {
    const { audioService } = await import('../src/services/audioService.ts');
    audioService.resetForTesting();
    audioService.setMuted(false);

    const finished: string[] = [];
    audioService.playCatalogClip('honey_kg1_letter_a', {
      mode: 'queue',
      onComplete: () => finished.push('honey_a'),
    });
    audioService.playCatalogClip('ocean_kg2_letter_a', {
      mode: 'queue',
      onComplete: () => finished.push('ocean_a'),
    });
    audioService.playCatalogClip('complete_lesson', {
      mode: 'queue',
      onComplete: () => finished.push('complete_lesson'),
    });

    assert.equal(audioService.getQueueState().activeKey, 'honey_kg1_letter_a');
    assert.deepEqual(audioService.getQueueState().queuedKeys, [
      'ocean_kg2_letter_a',
      'complete_lesson',
    ]);

    // Finish honey_a -> starts ocean_a without wiping complete_lesson
    env.createdAudios[0].onended?.();
    assert.equal(audioService.getQueueState().activeKey, 'ocean_kg2_letter_a');
    assert.deepEqual(audioService.getQueueState().queuedKeys, ['complete_lesson']);

    // Finish ocean_a -> starts complete_lesson on sharedVoiceAudio
    env.createdAudios[1].onended?.();
    assert.equal(audioService.getQueueState().activeKey, 'complete_lesson');
    assert.deepEqual(audioService.getQueueState().queuedKeys, []);

    const shared = env.createdAudios[2];
    assert.equal(shared.src, '/assets/audio_review/15_complete_lesson.mp3');
    shared.onended?.();

    assert.deepEqual(finished, ['honey_a', 'ocean_a', 'complete_lesson']);
    assert.equal(audioService.getQueueState().activeKey, null);
    // sharedVoiceAudio preserves src instead of stripping it on pauseSharedVoiceAudio
    assert.equal(shared.src, '/assets/audio_review/15_complete_lesson.mp3');
  } finally {
    env.restore();
  }
});

test('14. Quran playback and sharedVoiceAudio remain unaffected by independent clip fixes', async () => {
  const env = createMockAudioEnv();
  try {
    const { audioService } = await import('../src/services/audioService.ts');
    audioService.resetForTesting();
    audioService.setMuted(false);

    let quranCompleted = 0;
    const qStatus = audioService.playCalmQuran(
      'minshawi_baqarah_285',
      ['آية ٢٨٥'],
      undefined,
      () => quranCompleted++
    );
    assert.equal(qStatus.state, 'playing');
    const quranAudio = env.createdAudios[0];
    assert.equal(quranAudio.src, '/assets/aistudio/______________eaef6305.m4a');

    // Playing an independent honey clip stops Quran cleanly and plays honey clip
    let honeyCompleted = 0;
    audioService.playCatalogClip('honey_kg1_letter_a', {
      mode: 'replace',
      onComplete: () => honeyCompleted++,
    });
    assert.equal(audioService.getQuranStatus().state, 'idle');
    assert.equal(quranAudio.src, '');
    assert.equal(quranCompleted, 0);

    const honeyAudio = env.createdAudios[1];
    honeyAudio.onended?.();
    assert.equal(honeyCompleted, 1);

    // Replacing honey clip or playing shared guide clips keeps sharedVoiceAudio reusable
    audioService.playCatalogClip('academy_welcome');
    const shared = env.createdAudios[2];
    assert.equal(shared.src, '/assets/audio_review/01_academy_welcome.mp3');
    audioService.playCatalogClip('classroom_welcome');
    shared.onended?.();
    assert.equal(shared.src, '/assets/audio_review/02_classroom_welcome.mp3');
    shared.onended?.();

    // Playing Quran again works normally and fires onComplete at end
    const qStatus2 = audioService.playCalmQuran(
      'minshawi_baqarah_285',
      ['آية ٢٨٥'],
      undefined,
      () => quranCompleted++
    );
    assert.equal(qStatus2.state, 'playing');
    const quranAudio2 = env.createdAudios[3];
    quranAudio2.onended?.();
    assert.equal(quranCompleted, 1);
    assert.equal(audioService.getQuranStatus().state, 'idle');
  } finally {
    env.restore();
  }
});
