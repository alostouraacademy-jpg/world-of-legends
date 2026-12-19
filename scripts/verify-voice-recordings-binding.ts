import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  NEW_VOICE_RECORDINGS_CATALOG,
  getAudioCatalogEntry,
} from '../src/data/audioCatalog.ts';
import { LoginScreen } from '../src/components/LoginScreen.tsx';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import { SupervisorDashboard } from '../src/components/SupervisorDashboard.tsx';
import { VoiceTestingDrawer } from '../src/components/VoiceTestingDrawer.tsx';
import { DailyTasksModal } from '../src/components/DailyTasksModal.tsx';
import { BuildingActivityModal } from '../src/components/BuildingActivityModal.tsx';
import { HoneyEnglishLessonView } from '../src/components/HoneyEnglishLessonView.tsx';
import { YoungLearnersMathLessonView } from '../src/components/YoungLearnersMathLessonView.tsx';
import { KG3MathLessonView } from '../src/components/KG3MathLessonView.tsx';
import { SpellingLessonView } from '../src/components/SpellingLessonView.tsx';
import type {
  ClassroomId,
  DailyTasksMap,
  StudentRecord,
} from '../src/types/academy.ts';

const EXPECTED_FOURTEEN: ReadonlyArray<{ key: string; mp3: string; wav: string }> = [
  { key: 'academy_welcome', mp3: '01_academy_welcome.mp3', wav: '01_academy_welcome.wav' },
  { key: 'classroom_welcome', mp3: '02_classroom_welcome.mp3', wav: '02_classroom_welcome.wav' },
  { key: 'readiness_check', mp3: '03_readiness_check.mp3', wav: '03_readiness_check.wav' },
  { key: 'english_intro', mp3: '04_english_intro.mp3', wav: '04_english_intro.wav' },
  { key: 'english_explore', mp3: '05_english_explore.mp3', wav: '05_english_explore.wav' },
  { key: 'quran_intro', mp3: '06_quran_intro.mp3', wav: '06_quran_intro.wav' },
  { key: 'math_intro', mp3: '07_math_intro.mp3', wav: '07_math_intro.wav' },
  { key: 'activity_success', mp3: '08_activity_success.mp3', wav: '08_activity_success.wav' },
  { key: 'try_again', mp3: '09_try_again.mp3', wav: '09_try_again.wav' },
  { key: 'complete_activity', mp3: '12_complete_activity.mp3', wav: '12_complete_activity.wav' },
  { key: 'submit_homework', mp3: '13_submit_homework.mp3', wav: '13_submit_homework.wav' },
  { key: 'teacher_approval', mp3: '14_teacher_approval.mp3', wav: '14_teacher_approval.wav' },
  { key: 'complete_lesson', mp3: '15_complete_lesson.mp3', wav: '15_complete_lesson.wav' },
  { key: 'legend_progress', mp3: '16_legend_progress.mp3', wav: '16_legend_progress.wav' },
];

function makeStudent(classroomId: ClassroomId = 'honey', currentDay = 1): StudentRecord {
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
    id: `voice_test_${classroomId}`,
    name: 'بطل التجربة',
    classroomId,
    avatar: {
      gender: 'boy',
      outfitColor: '#2563EB',
      hairColor: '#27272A',
      headwearColor: '#F59E0B',
      backpackColor: '#F97316',
    },
    stars: 8,
    badges: [],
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
  totalStars: 10,
  badges: [],
  feedback: 'أحسنت',
});
const noopManual = async () => ({
  submitted: true,
  status: 'pending_review' as const,
  starsAwarded: 1,
  totalStars: 9,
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

test('1. All 14 approved phrases exist in NEW_VOICE_RECORDINGS_CATALOG and match existing non-empty MP3 & WAV files', () => {
  assert.equal(NEW_VOICE_RECORDINGS_CATALOG.length, 14);

  for (const item of EXPECTED_FOURTEEN) {
    const entry = getAudioCatalogEntry(item.key);
    assert.ok(entry, `Missing catalog entry for ${item.key}`);
    assert.equal(entry.channel, 'guide');
    assert.equal(entry.availability, 'available');
    assert.equal(entry.format, 'mp3');
    assert.equal(entry.runtimeFallback, 'speech_synthesis_ar');
    assert.equal(entry.expectedPath, `assets/audio_review/${item.mp3}`);

    const mp3DiskPath = path.resolve(process.cwd(), 'public/assets/audio_review', item.mp3);
    const wavDiskPath = path.resolve(process.cwd(), 'public/assets/audio_review', item.wav);
    assert.equal(fs.existsSync(mp3DiskPath), true, `Missing MP3 file: ${mp3DiskPath}`);
    assert.equal(fs.existsSync(wavDiskPath), true, `Missing WAV file: ${wavDiskPath}`);
    assert.ok(fs.statSync(mp3DiskPath).size > 5_000, `Empty/corrupt MP3: ${mp3DiskPath}`);
    assert.ok(fs.statSync(wavDiskPath).size > 10_000, `Empty/corrupt WAV: ${wavDiskPath}`);
  }
});

test('2. Excluded extra recordings (10_thank_you_extra & 11_goodbye_extra) are NOT referenced anywhere in src/', () => {
  const srcRoot = path.resolve(process.cwd(), 'src');
  const forbiddenSubstrings = [
    '10_thank_you_extra',
    '11_goodbye_extra',
    'thank_you_extra',
    'goodbye_extra',
  ];

  const stack = [srcRoot];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
      const fullPath = path.join(cur, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
        const content = fs.readFileSync(fullPath, 'utf8');
        for (const bad of forbiddenSubstrings) {
          assert.equal(
            content.includes(bad),
            false,
            `Forbidden extra clip reference "${bad}" found in ${fullPath}`
          );
        }
      }
    }
  }
});

test('3. Sheikh Al-Minshawi Quran recitation catalog & files remain completely untouched', () => {
  const w1 = getAudioCatalogEntry('minshawi_baqarah_285');
  const w2 = getAudioCatalogEntry('minshawi_baqarah_286');
  assert.ok(w1 && w2);
  assert.equal(w1.expectedPath, 'assets/aistudio/______________eaef6305.m4a');
  assert.equal(w2.expectedPath, 'assets/aistudio/quran_week2_compressed_7263fd2b.m4a');
  assert.equal(w1.runtimeFallback, 'none');
  assert.equal(w2.runtimeFallback, 'none');
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'public', w1.expectedPath)),
    true
  );
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'public', w2.expectedPath)),
    true
  );
});

test('4. audioService reuses a single shared HTMLAudioElement for all 14 approved MP3 paths, prevents overlapping voices, and falls back gracefully on real error', async () => {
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
      createdAudios.push(this);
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

  const createdAudios: MockHtmlAudio[] = [];
  const spokenTexts: string[] = [];

  const g = globalThis as Record<string, unknown>;
  const prevAudio = g.Audio;
  const prevWindow = g.window;
  const prevUtterance = g.SpeechSynthesisUtterance;

  g.Audio = MockHtmlAudio;
  g.SpeechSynthesisUtterance = MockSpeechUtterance;
  g.window = {
    speechSynthesis: {
      speaking: false,
      pending: false,
      paused: false,
      getVoices: () => [],
      cancel: () => {},
      speak: (u: { text: string }) => {
        spokenTexts.push(u.text);
      },
      resume: () => {},
    },
  };

  try {
    const { audioService } = await import('../src/services/audioService.ts');
    audioService.resetForTesting();
    audioService.setMuted(false);

    for (let i = 0; i < EXPECTED_FOURTEEN.length; i++) {
      const item = EXPECTED_FOURTEEN[i];
      const res = audioService.playCatalogClip(item.key, {
        mode: 'replace',
        dedupeWindowMs: 0,
      });
      assert.equal(res.played, true, `Failed to play ${item.key}`);
      assert.equal(res.mode, 'audio_file');
      assert.equal(
        createdAudios.length,
        1,
        'Must reuse a single shared HTMLAudioElement instead of creating a new one per phrase'
      );
      const sharedAudio = createdAudios[0];
      assert.equal(sharedAudio.src, `/assets/audio_review/${item.mp3}`);
      assert.equal(sharedAudio.playCalls, i + 1);
      assert.ok(
        sharedAudio.pauseCalls >= i + 1,
        `Shared element must pause before switching to ${item.key}`
      );
    }

    // Trigger playback error on the shared audio -> must fall back to speechSynthesis cleanly
    const sharedAudio = createdAudios[0];
    sharedAudio.onerror?.();
    assert.equal(spokenTexts.length, 1);
    assert.ok(spokenTexts[0].includes('تَتَقَدَّمُ'));

    audioService.stopAll();
  } finally {
    if (prevAudio === undefined) delete g.Audio;
    else g.Audio = prevAudio;
    if (prevWindow === undefined) delete g.window;
    else g.window = prevWindow;
    if (prevUtterance === undefined) delete g.SpeechSynthesisUtterance;
    else g.SpeechSynthesisUtterance = prevUtterance;
  }
});

test('5. Directive phrase buttons and voice testing drawer are removed from child/guest UIs while supervisor drawer, educational audio, recording, and Minshawi controls remain intact', () => {
  const loginHtml = renderToStaticMarkup(
    React.createElement(LoginScreen, {})
  );
  assert.ok(!loginHtml.includes('استمع للترحيب بالأكاديمية'));
  assert.ok(!loginHtml.includes('اختبار أصوات المنصة'));

  const supervisorActor = {
    id: 'supervisor_ruqayyah',
    name: 'رقية المشرفة',
    title: 'المشرفة العامة',
    role: 'supervisor' as const,
    subjects: ['english', 'noor', 'quran', 'math', 'spelling'] as const,
    classrooms: ['honey', 'ocean', 'fun', 'train'] as const,
  };

  const supervisorHtml = renderToStaticMarkup(
    React.createElement(SupervisorDashboard, {
      supervisor: {
        ...supervisorActor,
        subjects: [...supervisorActor.subjects],
        classrooms: [...supervisorActor.classrooms],
      },
      students: [],
      teachers: [],
      syncReady: true,
      sessionReviewEvents: [],
      onReviewTask: noopAsync,
      onLogout: () => undefined,
    })
  );
  assert.ok(supervisorHtml.includes('data-testid="btn-supervisor-voice-testing"'));
  assert.ok(supervisorHtml.includes('اختبار أصوات المنصة'));

  const drawerHtml = renderToStaticMarkup(
    React.createElement(VoiceTestingDrawer, {
      isOpen: true,
      actor: supervisorActor,
      onClose: () => undefined,
    })
  );
  for (const item of EXPECTED_FOURTEEN) {
    assert.ok(
      drawerHtml.includes(`>${item.key}<`),
      `VoiceTestingDrawer missing ${item.key}`
    );
  }
  assert.ok(!drawerHtml.includes('10_thank_you_extra'));
  assert.ok(!drawerHtml.includes('11_goodbye_extra'));

  const studentCompleted = makeStudent('honey', 1);
  studentCompleted.days[1].english = { status: 'auto_approved', score: 100 };
  studentCompleted.days[1].noor = { status: 'teacher_approved', awardedTier: 2 };
  studentCompleted.days[1].quran = { status: 'teacher_approved', awardedTier: 2 };
  studentCompleted.days[1].math = { status: 'auto_approved', score: 100 };
  studentCompleted.days[1].spelling = {
    status: 'teacher_approved',
    spellingEvaluation: 'mastered',
    teacherNote: 'ممتازة',
  };

  const homeHtml = renderToStaticMarkup(
    React.createElement(ClassroomHomeView, {
      student: studentCompleted,
      onUpdateAvatar: noopAsync,
      onSelectDay: noopAsync,
      onSubmitAutoTask: noopAuto,
      onSubmitManualTask: noopManual,
      onUploadRecording: noopUpload,
      onLogout: () => undefined,
    })
  );
  assert.ok(!homeHtml.includes('أصوات المنصة'));
  assert.ok(!homeHtml.includes('تجربة أصوات الموقع'));
  for (const removedHomeLabel of [
    'ترحيب الفصل',
    'الاستعداد للتعلم',
    'مبارك إكمال الدرس!',
    'رسالة الأسطورة',
    'استمع لرسالة الأسطورة',
    'صوت الاعتماد',
    'استمع لإشعار الاعتماد',
    'إرشاد الإرسال',
  ]) {
    assert.ok(
      !homeHtml.includes(removedHomeLabel),
      `ClassroomHomeView still renders removed directive button "${removedHomeLabel}"`
    );
  }

  const tasksModalHtml = renderToStaticMarkup(
    React.createElement(DailyTasksModal, {
      student: studentCompleted,
      onSelectDay: () => undefined,
      onTeleportToBuilding: () => undefined,
      onClose: () => undefined,
    })
  );
  assert.ok(!tasksModalHtml.includes('الاستعداد للتعلم'));
  assert.ok(!tasksModalHtml.includes('استمع لتهنئة إكمال الدرس'));

  const openDay1Settings = {
    openedDays: [1],
    updatedAt: '2026-12-18T00:00:00.000Z',
    updatedByName: 'أ. رقية أحمد',
  };

  const honeyHtml = renderToStaticMarkup(
    React.createElement(HoneyEnglishLessonView, {
      student: makeStudent('honey', 1),
      academySettings: openDay1Settings,
      academySettingsLoaded: true,
      onSelectDay: noopAsync,
      onSubmitAutoTask: noopAuto,
      onClose: () => undefined,
    })
  );
  assert.ok(!honeyHtml.includes('data-testid="btn-english-intro-voice"'));
  assert.ok(!honeyHtml.includes('data-testid="btn-english-explore-voice"'));
  assert.ok(honeyHtml.includes('data-testid="btn-letter-audio"'));
  assert.ok(honeyHtml.includes('data-testid="btn-word-audio"'));

  const youngMathHtml = renderToStaticMarkup(
    React.createElement(YoungLearnersMathLessonView, {
      student: makeStudent('honey', 1),
      classroomId: 'honey',
      dayIndex: 1,
      academySettings: openDay1Settings,
      academySettingsLoaded: true,
      onSelectDay: noopAsync,
      onClose: () => undefined,
    })
  );
  assert.ok(!youngMathHtml.includes('data-testid="btn-math-intro-voice"'));

  const kg3MathHtml = renderToStaticMarkup(
    React.createElement(KG3MathLessonView, {
      student: makeStudent('fun', 1),
      classroomId: 'fun',
      dayIndex: 1,
      academySettings: openDay1Settings,
      academySettingsLoaded: true,
      onSelectDay: noopAsync,
      onClose: () => undefined,
    })
  );
  assert.ok(!kg3MathHtml.includes('data-testid="btn-kg3-math-intro-voice"'));

  const quranBuildingHtml = renderToStaticMarkup(
    React.createElement(BuildingActivityModal, {
      buildingId: 'dome_of_light',
      student: makeStudent('honey', 1),
      academySettings: openDay1Settings,
      academySettingsLoaded: true,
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
  assert.ok(!quranBuildingHtml.includes('استمع لمقدمة القرآن'));
  assert.ok(!quranBuildingHtml.includes('مقدمة القرآن الكريم'));
  assert.ok(!quranBuildingHtml.includes('إرشاد الإرسال'));
  assert.ok(!quranBuildingHtml.includes('صوت الاعتماد'));
  assert.ok(quranBuildingHtml.includes('الشيخ محمد صديق المنشاوي'));

  const spellingSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/SpellingLessonView.tsx'),
    'utf8'
  );
  assert.ok(!spellingSrc.includes('data-spelling-approval-voice'));
  assert.ok(!spellingSrc.includes('data-spelling-retry-voice'));
  assert.ok(!spellingSrc.includes('data-spelling-submit-guide-voice'));
  assert.ok(spellingSrc.includes("audioService.playCatalogClip('submit_homework')"));
  assert.ok(spellingSrc.includes("audioService.playCatalogClip('teacher_approval'"));
  assert.ok(spellingSrc.includes("audioService.playCatalogClip('try_again'"));

  const spellingHtml = renderToStaticMarkup(
    React.createElement(SpellingLessonView, {
      student: studentCompleted,
      initialDay: 1,
      academySettings: openDay1Settings,
      academySettingsLoaded: true,
      onClose: () => undefined,
    })
  );
  assert.ok(spellingHtml.includes('مادة التهجي'));
  assert.ok(!spellingHtml.includes('استمع لاعتماد المعلمة'));
  assert.ok(!spellingHtml.includes('تشجيع المحاولة من جديد'));
  assert.ok(!spellingHtml.includes('إرشاد الإرسال'));
});
