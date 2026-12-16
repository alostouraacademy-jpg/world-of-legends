import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LoginScreen } from '../src/components/LoginScreen.tsx';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import { DailyTasksModal } from '../src/components/DailyTasksModal.tsx';
import { BuildingActivityModal } from '../src/components/BuildingActivityModal.tsx';
import { HoneyEnglishLessonView } from '../src/components/HoneyEnglishLessonView.tsx';
import { YoungLearnersMathLessonView } from '../src/components/YoungLearnersMathLessonView.tsx';
import { KG3MathLessonView } from '../src/components/KG3MathLessonView.tsx';
import { SpellingLessonView } from '../src/components/SpellingLessonView.tsx';
import { CaseDragMatchExercise } from '../src/components/CaseDragMatchExercise.tsx';
import { NumberOrderDragExercise } from '../src/components/NumberOrderDragExercise.tsx';
import type {
  BuildingId,
  ClassroomId,
  DailyTasksMap,
  StudentRecord,
} from '../src/types/academy.ts';

function makeStudent(classroomId: ClassroomId, currentDay = 1): StudentRecord {
  const days: Record<number, DailyTasksMap> = {};
  for (let d = 1; d <= 10; d++) {
    days[d] = {
      english: { status: 'not_started' },
      noor: { status: 'not_started' },
      quran: { status: 'not_started' },
      math: { status: 'not_started' },
      spelling: { status: 'not_started' },
    };
  }
  return {
    id: `phase2_${classroomId}`,
    name: `بطل ${classroomId}`,
    classroomId,
    avatar: {
      gender: 'boy',
      outfitColor: '#2563EB',
      hairColor: '#27272A',
      headwearColor: '#F59E0B',
      backpackColor: '#F97316',
    },
    stars: 10,
    badges: ['نجم القراءة'],
    currentDay,
    days,
  };
}

const noopAsync = async () => undefined;
const noopAuto = async () => ({
  approved: true,
  status: 'auto_approved' as const,
  score: 100,
  starsAwarded: 2,
  totalStars: 12,
  badges: ['نجم القراءة'],
  feedback: 'أحسنت',
});
const noopManual = async () => ({
  submitted: true,
  status: 'pending_review' as const,
  starsAwarded: 1,
  totalStars: 11,
  awardedTier: 1,
  masteryVerified: false,
  alreadySubmitted: false,
  rewardMeaning: 'نجمة إرسال',
  feedback: 'تم الإرسال',
});
const noopUpload = async () => ({
  uploaded: true,
  deduplicated: false,
  replacedPrevious: false,
  starsAwarded: 0,
  submissionId: 'sub_1',
  recording: {
    bucket: 'b',
    mimeType: 'audio/mp4',
    sizeBytes: 100,
    durationSec: 5,
    sha256: 'abc',
    uploadedAt: '2026-12-16T00:00:00Z',
    hasRecording: true,
  },
});

test('1. All 27 directive-phrase playback buttons are completely removed across all 4 classrooms and child screens', () => {
  const forbiddenDirectiveUiStrings = [
    'استمع للترحيب بالأكاديمية',
    'ترحيب الفصل',
    'الاستعداد للتعلم',
    'مبارك إكمال الدرس!',
    'استمع لتهنئة إكمال الدرس',
    'استمع لإشعار الاعتماد',
    'صوت الاعتماد',
    'إرشاد الإرسال',
    'رسالة الأسطورة',
    'استمع لرسالة الأسطورة',
    'استمع لشعار الأسطورة',
    'مدخل الإنجليزية',
    'استكشاف الحروف',
    'هيّا نكتشف حروفنا',
    'مقدمة القرآن الكريم',
    'استمع لمقدمة القرآن',
    'مقدمة الرياضيات',
    'استمع لاعتماد المعلمة',
    'تشجيع المحاولة من جديد',
    'btn-english-intro-voice',
    'btn-english-explore-voice',
    'btn-math-intro-voice',
    'btn-kg3-math-intro-voice',
    'data-spelling-approval-voice',
    'data-spelling-retry-voice',
    'data-spelling-submit-guide-voice',
  ];

  const loginHtml = renderToStaticMarkup(React.createElement(LoginScreen, {}));
  for (const s of forbiddenDirectiveUiStrings) {
    assert.equal(loginHtml.includes(s), false, `LoginScreen leaked "${s}"`);
  }
  assert.equal(loginHtml.includes('اختبار أصوات المنصة'), false);

  const classrooms: ClassroomId[] = ['honey', 'ocean', 'fun', 'train'];
  const buildings: BuildingId[] = [
    'languages_tower',
    'reading_house',
    'dome_of_light',
    'numbers_city',
    'castle',
    'heroes_arena',
  ];

  for (const cid of classrooms) {
    const s = makeStudent(cid, 1);
    s.days[1].english = { status: 'auto_approved', score: 100 };
    s.days[1].noor = { status: 'teacher_approved', awardedTier: 2 };
    s.days[1].quran = { status: 'teacher_approved', awardedTier: 2 };
    s.days[1].math = { status: 'auto_approved', score: 100 };
    s.days[1].spelling = {
      status: 're_record_requested',
      spellingEvaluation: 're_record',
      teacherNote: 'أعد القراءة بهدوء',
    };

    const homeHtml = renderToStaticMarkup(
      React.createElement(ClassroomHomeView, {
        student: s,
        onUpdateAvatar: noopAsync,
        onSelectDay: noopAsync,
        onSubmitAutoTask: noopAuto,
        onSubmitManualTask: noopManual,
        onUploadRecording: noopUpload,
        onLogout: () => undefined,
      })
    );
    for (const bad of forbiddenDirectiveUiStrings) {
      assert.equal(homeHtml.includes(bad), false, `${cid} ClassroomHomeView leaked "${bad}"`);
    }
    assert.equal(homeHtml.includes('أصوات المنصة'), false);

    const modalHtml = renderToStaticMarkup(
      React.createElement(DailyTasksModal, {
        student: s,
        onSelectDay: () => undefined,
        onTeleportToBuilding: () => undefined,
        onClose: () => undefined,
      })
    );
    for (const bad of forbiddenDirectiveUiStrings) {
      assert.equal(modalHtml.includes(bad), false, `${cid} DailyTasksModal leaked "${bad}"`);
    }

    for (const bid of buildings) {
      const bHtml = renderToStaticMarkup(
        React.createElement(BuildingActivityModal, {
          buildingId: bid,
          student: s,
          onUpdateAvatar: noopAsync,
          onSubmitAutoTask: noopAuto,
          onSubmitManualTask: noopManual,
          onUploadRecording: noopUpload,
          onTeleportToDistrict: () => undefined,
          onTeleportToBuilding: () => undefined,
          onSelectDay: noopAsync,
          onClose: () => undefined,
        })
      );
      for (const bad of forbiddenDirectiveUiStrings) {
        assert.equal(bHtml.includes(bad), false, `${cid}/${bid} BuildingActivityModal leaked "${bad}"`);
      }
      if (bid === 'languages_tower') {
        assert.ok(bHtml.includes('نطق الحرف والكلمة'));
      }
      if (bid === 'dome_of_light') {
        assert.ok(bHtml.includes('الشيخ محمد صديق المنشاوي'));
      }
    }

    const spellingHtml = renderToStaticMarkup(
      React.createElement(SpellingLessonView, {
        student: s,
        initialDay: 1,
        unlockedDays: [1],
        onClose: () => undefined,
      })
    );
    for (const bad of forbiddenDirectiveUiStrings) {
      assert.equal(spellingHtml.includes(bad), false, `${cid} SpellingLessonView leaked "${bad}"`);
    }
  }

  const honeyEngHtml = renderToStaticMarkup(
    React.createElement(HoneyEnglishLessonView, {
      student: makeStudent('honey', 1),
      onSelectDay: noopAsync,
      onSubmitAutoTask: noopAuto,
      onClose: () => undefined,
    })
  );
  for (const bad of forbiddenDirectiveUiStrings) {
    assert.equal(honeyEngHtml.includes(bad), false, `HoneyEnglishLessonView leaked "${bad}"`);
  }
  assert.ok(honeyEngHtml.includes('data-testid="btn-letter-audio"'));
  assert.ok(honeyEngHtml.includes('data-testid="btn-word-audio"'));

  for (const cid of ['honey', 'ocean'] as const) {
    const mathHtml = renderToStaticMarkup(
      React.createElement(YoungLearnersMathLessonView, {
        student: makeStudent(cid, 1),
        classroomId: cid,
        dayIndex: 1,
        onSelectDay: noopAsync,
        onClose: () => undefined,
      })
    );
    for (const bad of forbiddenDirectiveUiStrings) {
      assert.equal(mathHtml.includes(bad), false, `${cid} YoungLearnersMathLessonView leaked "${bad}"`);
    }
  }

  for (const cid of ['fun', 'train'] as const) {
    const mathHtml = renderToStaticMarkup(
      React.createElement(KG3MathLessonView, {
        student: makeStudent(cid, 1),
        classroomId: cid,
        dayIndex: 1,
        onSelectDay: noopAsync,
        onClose: () => undefined,
      })
    );
    for (const bad of forbiddenDirectiveUiStrings) {
      assert.equal(mathHtml.includes(bad), false, `${cid} KG3MathLessonView leaked "${bad}"`);
    }
  }
});

test('2. audioService blocks automatic phrase playback & chimes while child is recording or playing own recording', async () => {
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
    public onended: (() => void) | null = null;
    public onerror: (() => void) | null = null;
    constructor(url: string) {
      this.src = url;
      audios.push(this);
    }
    setAttribute() {}
    removeAttribute(name: string) {
      if (name === 'src') this.src = '';
    }
    play() {
      this.paused = false;
      this.playCalls++;
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
      this.pauseCalls++;
    }
    load() {}
  }

  const audios: MockHtmlAudio[] = [];
  const g = globalThis as Record<string, unknown>;
  const prevAudio = g.Audio;
  const prevWindow = g.window;

  g.Audio = MockHtmlAudio;
  g.window = {
    speechSynthesis: {
      speaking: false,
      pending: false,
      paused: false,
      getVoices: () => [],
      cancel: () => {},
      speak: () => {},
      resume: () => {},
    },
  };

  try {
    const { audioService } = await import('../src/services/audioService.ts');
    audioService.resetForTesting();
    audioService.setMuted(false);
    audioService.unlockAudio({ fromUserGesture: true });

    // A) Recording active -> automatic queue events suppressed
    audioService.setChildRecordingActive(true);
    assert.equal(audioService.isChildAudioCaptureOrReviewActive(), true);
    const blocked1 = audioService.playCatalogClip('teacher_approval');
    assert.equal(blocked1.played, false);
    assert.equal(blocked1.reason, 'child_recording_or_playback_active');
    assert.equal(audioService.getQueueState().queuedKeys.length, 0);

    // Chimes also suppressed during child recording
    let sfxStarted = false;
    (audioService as unknown as { sfxTimerId: unknown }).sfxTimerId = null;
    audioService.playSuccess();
    assert.equal(audioService.getQueueState().sfxPendingDelay, false);
    assert.equal(sfxStarted, false);

    // Explicit replace still allowed (manual testing drawer)
    const manualDuringRec = audioService.playCatalogClip('academy_welcome', {
      mode: 'replace',
      dedupeWindowMs: 0,
    });
    assert.equal(manualDuringRec.played, true);
    audioService.stopAll();

    // B) Child self playback (cloud or local preview) active -> automatic events suppressed
    audioService.setChildRecordingActive(false);
    audioService.setChildSelfPlaybackActive(true);
    assert.equal(audioService.isChildAudioCaptureOrReviewActive(), true);
    const blocked2 = audioService.playCatalogClip('legend_progress');
    assert.equal(blocked2.played, false);
    assert.equal(blocked2.reason, 'child_recording_or_playback_active');

    // C) Released -> automatic queue works cleanly again
    audioService.setChildSelfPlaybackActive(false);
    assert.equal(audioService.isChildAudioCaptureOrReviewActive(), false);
    const resumed = audioService.playCatalogClip('submit_homework');
    assert.equal(resumed.played, true);
    assert.equal(audios[0].src, '/assets/audio_review/13_submit_homework.mp3');

    audioService.stopAll();
  } finally {
    if (prevAudio === undefined) delete g.Audio;
    else g.Audio = prevAudio;
    if (prevWindow === undefined) delete g.window;
    else g.window = prevWindow;
  }
});

test('3. Automatic event wiring audit: sequential queues, visible-only approval, milestone badges, post-submit homework, and zero robotic Arabic in Reading House/Castle', () => {
  const read = (rel: string) =>
    fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

  // HoneyEnglishLessonView must keep ZERO speechSynthesis / speakEnglish / speakArabic
  const honeyEngSrc = read('src/components/HoneyEnglishLessonView.tsx');
  assert.equal(honeyEngSrc.includes('speechSynthesis'), false);
  assert.equal(honeyEngSrc.includes('speakEnglish'), false);
  assert.equal(honeyEngSrc.includes('speakArabic'), false);
  assert.ok(honeyEngSrc.includes("playCatalogClip('english_intro'"));
  assert.ok(honeyEngSrc.includes("playCatalogClip('english_explore'"));
  assert.ok(honeyEngSrc.includes('onMatchError'));
  assert.ok(honeyEngSrc.includes("playCatalogClip('try_again'"));

  // ClassroomHomeView: visible-only teacher_approval, milestone legend_progress, sequential classroom_welcome
  const homeSrc = read('src/components/ClassroomHomeView.tsx');
  assert.ok(homeSrc.includes('isHomeScreenVisible'));
  assert.ok(homeSrc.includes("playCatalogClip('classroom_welcome'"));
  assert.ok(homeSrc.includes("playCatalogClip('readiness_check'"));
  assert.ok(homeSrc.includes("playCatalogClip('complete_lesson'"));
  assert.ok(homeSrc.includes("playCatalogClip('legend_progress'"));
  assert.ok(homeSrc.includes("playCatalogClip('teacher_approval'"));

  // BuildingActivityModal: queued english intro->explore, post-submit homework, no robotic Arabic on building enter (keeps educational speakArabic(syl) on syllables)
  const modalSrc = read('src/components/BuildingActivityModal.tsx');
  assert.ok(modalSrc.includes("enqueueCatalogSequence(['english_intro', 'english_explore']"));
  assert.ok(modalSrc.includes("playCatalogClip('quran_intro'"));
  assert.ok(modalSrc.includes("playCatalogClip('math_intro'"));
  assert.ok(modalSrc.includes("playCatalogClip('submit_homework'"));
  const modalEnterEffect = modalSrc.slice(
    modalSrc.indexOf("if (building.id === 'languages_tower')"),
    modalSrc.indexOf('}, [building.id]);')
  );
  assert.equal(modalEnterEffect.includes('speakArabic'), false);
  assert.ok(modalSrc.includes('audioService.speakArabic(syl)'));

  // SpellingLessonView: submit_homework must NOT run inside mr.onstop; must run in handleSubmitRecordingToTeacher
  const spellingSrc = read('src/components/SpellingLessonView.tsx');
  const mrOnStopSection = spellingSrc.slice(
    spellingSrc.indexOf('mr.onstop = () => {'),
    spellingSrc.indexOf('mediaRecorderRef.current = mr;')
  );
  assert.equal(
    mrOnStopSection.includes('playCatalogClip'),
    false,
    'mr.onstop must NEVER play submit_homework before child previews or submits'
  );
  const submitSection = spellingSrc.slice(
    spellingSrc.indexOf('const handleSubmitRecordingToTeacher'),
    spellingSrc.indexOf('const handleToggleCloudPlayback')
  );
  assert.ok(submitSection.includes("playCatalogClip('submit_homework')"));
  assert.ok(spellingSrc.includes('setChildRecordingActive'));
  assert.ok(spellingSrc.includes('setChildSelfPlaybackActive'));

  // YoungLearnersMathLessonView wires drag ordering error/success callbacks
  const youngMathSrc = read('src/components/YoungLearnersMathLessonView.tsx');
  assert.ok(youngMathSrc.includes('onOrderError'));
  assert.ok(youngMathSrc.includes('onTrackComplete'));

  // CaseDragMatchExercise & NumberOrderDragExercise compile cleanly with optional callbacks
  const caseDragHtml = renderToStaticMarkup(
    React.createElement(CaseDragMatchExercise, {
      pairs: [{ uppercase: 'A', lowercase: 'a' }],
      matchedPairs: {},
      onMatchSuccess: () => undefined,
      onMatchError: () => undefined,
      onResetMatches: () => undefined,
    })
  );
  assert.ok(caseDragHtml.includes('data-drag-capital="A"'));

  const numOrderHtml = renderToStaticMarkup(
    React.createElement(NumberOrderDragExercise, {
      promptAscAr: 'تصاعدي',
      promptDescAr: 'تنازلي',
      ascendingItems: [2, 1],
      descendingItems: [1, 2],
      correctAscending: [1, 2],
      correctDescending: [2, 1],
      ascendingValue: [],
      descendingValue: [],
      classroomTheme: 'honey',
      onChangeAscending: () => undefined,
      onChangeDescending: () => undefined,
      onOrderError: () => undefined,
      onTrackComplete: () => undefined,
    })
  );
  assert.ok(numOrderHtml.includes('تصاعدي'));
});
