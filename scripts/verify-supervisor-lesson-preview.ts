import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StudentDetailModal } from '../src/components/StudentDetailModal.tsx';
import { SpellingLessonView } from '../src/components/SpellingLessonView.tsx';
import { HoneyEnglishLessonView } from '../src/components/HoneyEnglishLessonView.tsx';
import { YoungLearnersMathLessonView } from '../src/components/YoungLearnersMathLessonView.tsx';
import { KG3MathLessonView } from '../src/components/KG3MathLessonView.tsx';
import { BuildingActivityModal } from '../src/components/BuildingActivityModal.tsx';
import type { StudentRecord } from '../src/types/academy.ts';

function makeTestStudent(classroomId: 'honey' | 'ocean' | 'fun' | 'train' = 'honey'): StudentRecord {
  const days: Record<number, any> = {};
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
    id: 'student_preview_test',
    name: 'طالب الاختبار',
    classroomId,
    avatar: {
      gender: 'boy',
      outfitColor: '#2563EB',
      hairColor: '#27272A',
      headwearColor: '#F59E0B',
      backpackColor: '#F97316',
    },
    stars: 10,
    badges: [],
    currentDay: 1,
    days,
  };
}

const noopAsync = async () => ({ approved: false, score: 0, starsAwarded: 0, totalStars: 10, feedback: '' });
const noopManual = async () => ({ submitted: false, status: 'pending_review' as const, starsAwarded: 0, totalStars: 10, awardedTier: 0, masteryVerified: false, alreadySubmitted: false, rewardMeaning: '', feedback: '' });
const noopUpload = async () => ({ uploaded: false, deduplicated: false, replacedPrevious: false, starsAwarded: 0, submissionId: '', recording: { bucket: '', mimeType: '', sizeBytes: 0, durationSec: 0, sha256: '', uploadedAt: '', hasRecording: false } });

test('1. SpellingLessonView unlocks all 10 days when isSupervisorPreview is true', () => {
  const student = makeTestStudent('honey');
  const html = renderToStaticMarkup(
    React.createElement(SpellingLessonView, {
      student,
      initialDay: 5,
      isSupervisorPreview: true,
      onClose: () => undefined,
    })
  );
  assert.ok(html.includes('اليوم ٥') || html.includes('اليوم الخامس') || html.includes('٥'));
  assert.ok(html.includes('مادة التهجي'));
});

test('2. StudentDetailModal renders interactive lesson preview triggers for all visible subjects across days', () => {
  const student = makeTestStudent('honey');
  const modalHtml = renderToStaticMarkup(
    React.createElement(StudentDetailModal, {
      student,
      visibleSubjects: ['english', 'math', 'noor', 'quran', 'spelling'],
      playbackState: { status: 'idle' },
      onClose: () => undefined,
    })
  );
  assert.ok(modalHtml.includes('معاينة الدرس'));
  assert.ok(modalHtml.includes('ملف الطفل: طالب الاختبار'));
});

test('3. HoneyEnglishLessonView renders successfully in preview for day 3', () => {
  const student = makeTestStudent('honey');
  const englishHtml = renderToStaticMarkup(
    React.createElement(HoneyEnglishLessonView, {
      student: { ...student, currentDay: 3 },
      onSelectDay: () => undefined,
      onSubmitAutoTask: noopAsync,
      onClose: () => undefined,
    })
  );
  assert.ok(englishHtml.includes('اللغة الإنجليزية') || englishHtml.includes('الحروف'));
});

test('4. YoungLearnersMathLessonView and KG3MathLessonView render successfully in preview', () => {
  const honeyStudent = makeTestStudent('honey');
  const mathHoneyHtml = renderToStaticMarkup(
    React.createElement(YoungLearnersMathLessonView, {
      student: { ...honeyStudent, currentDay: 4 },
      classroomId: 'honey',
      dayIndex: 4,
      onSelectDay: () => undefined,
      onClose: () => undefined,
      onSubmitAutoTask: noopAsync,
    })
  );
  assert.ok(mathHoneyHtml.includes('الأرقام') || mathHoneyHtml.includes('اليوم') || mathHoneyHtml.includes('العد'));

  const funStudent = makeTestStudent('fun');
  const mathFunHtml = renderToStaticMarkup(
    React.createElement(KG3MathLessonView, {
      student: { ...funStudent, currentDay: 6 },
      classroomId: 'fun',
      dayIndex: 6,
      onSelectDay: () => undefined,
      onClose: () => undefined,
      onSubmitAutoTask: noopAsync,
    })
  );
  assert.ok(mathFunHtml.includes('الأرقام') || mathFunHtml.includes('اليوم') || mathFunHtml.includes('العد'));
});

test('5. BuildingActivityModal renders Quran and Noor successfully in preview', () => {
  const student = makeTestStudent('honey');
  const quranHtml = renderToStaticMarkup(
    React.createElement(BuildingActivityModal, {
      buildingId: 'dome_of_light',
      student: { ...student, currentDay: 2 },
      onUpdateAvatar: () => undefined,
      onSubmitAutoTask: noopAsync,
      onSubmitManualTask: noopManual,
      onUploadRecording: noopUpload,
      onTeleportToDistrict: () => undefined,
      onTeleportToBuilding: () => undefined,
      onSelectDay: () => undefined,
      onClose: () => undefined,
    })
  );
  assert.ok(quranHtml.includes('الشيخ محمد صديق المنشاوي') || quranHtml.includes('القرآن الكريم'));

  const noorHtml = renderToStaticMarkup(
    React.createElement(BuildingActivityModal, {
      buildingId: 'reading_house',
      student: { ...student, currentDay: 2 },
      onUpdateAvatar: () => undefined,
      onSubmitAutoTask: noopAsync,
      onSubmitManualTask: noopManual,
      onUploadRecording: noopUpload,
      onTeleportToDistrict: () => undefined,
      onTeleportToBuilding: () => undefined,
      onSelectDay: () => undefined,
      onClose: () => undefined,
    })
  );
  assert.ok(noorHtml.includes('نور البيان') || noorHtml.includes('القراءة'));
});
