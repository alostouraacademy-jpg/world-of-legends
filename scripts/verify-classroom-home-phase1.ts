import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  CLASSROOM_SUBJECT_BUTTONS,
  CLASSROOM_THEMES,
  ClassroomHomeView,
  getClassroomThemeConfig,
} from '../src/components/ClassroomHomeView.tsx';
import type { ClassroomId, DailyTasksMap, StudentRecord } from '../src/types/academy.ts';

function buildSyntheticStudent(classroomId: ClassroomId, name: string): StudentRecord {
  const days: Record<number, DailyTasksMap> = {};
  for (let d = 1; d <= 10; d++) {
    days[d] = {
      english: { status: d === 1 ? 'auto_approved' : 'not_started', score: d === 1 ? 100 : undefined },
      noor: {
        status: d === 1 ? 'pending_review' : 'not_started',
        recording:
          d === 1
            ? {
                bucket: 'student-recordings',
                mimeType: 'audio/mp4',
                sizeBytes: 12000,
                durationSec: 8,
                sha256: 'abc123',
                uploadedAt: '2026-12-14T00:00:00Z',
                hasRecording: true,
              }
            : undefined,
      },
      quran: { status: 'not_started' },
      math: { status: 'not_started' },
      spelling: { status: 'not_started' },
    };
  }

  return {
    id: `999_${classroomId}`,
    name,
    classroomId,
    avatar: {
      gender: 'boy',
      outfitColor: '#2563EB',
      hairColor: '#27272A',
      headwearColor: '#F59E0B',
      backpackColor: '#F97316',
    },
    stars: 3,
    badges: ['وسام الانطلاقة'],
    currentDay: 1,
    days,
  };
}

const noopAsync = async () => undefined;
const noopAuto = async () => ({
  approved: true,
  status: 'auto_approved' as const,
  score: 100,
  starsAwarded: 0,
  totalStars: 3,
  badges: ['وسام الانطلاقة'],
  feedback: 'ممتاز',
});
const noopManual = async () => ({
  submitted: true,
  status: 'pending_review' as const,
  starsAwarded: 1,
  totalStars: 4,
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
  submissionId: 'test_sub_1',
  recording: {
    bucket: 'student-recordings',
    mimeType: 'audio/mp4',
    sizeBytes: 1000,
    durationSec: 4,
    sha256: 'hash',
    uploadedAt: '2026-12-14T00:00:00Z',
    hasRecording: true,
  },
});

test('Classroom theme resolver returns exact 4 classroom identities with requested colors and grades', () => {
  const honey = getClassroomThemeConfig('honey');
  assert.equal(honey.name, 'فصل العسل');
  assert.equal(honey.grade, 'KG1');
  assert.equal(honey.paletteLabel, 'بني وذهبي');

  const ocean = getClassroomThemeConfig('ocean');
  assert.equal(ocean.name, 'فصل المحيط');
  assert.equal(ocean.grade, 'KG2');
  assert.equal(ocean.paletteLabel, 'أزرق وتركواز');

  const fun = getClassroomThemeConfig('fun');
  assert.equal(fun.name, 'فصل مملكة المرح');
  assert.equal(fun.grade, 'KG3');
  assert.equal(fun.paletteLabel, 'وردي وأزرق');

  const train = getClassroomThemeConfig('train');
  assert.equal(train.name, 'فصل القطار');
  assert.equal(train.grade, 'KG3');
  assert.equal(train.paletteLabel, 'أزرق وأبيض');

  assert.equal(Object.keys(CLASSROOM_THEMES).length, 4);
});

test('Each classroom renders exclusive home page, student info, 4 subjects, homework/recordings, and certificate without cross-classroom switching', () => {
  const cases: Array<{ id: ClassroomId; studentName: string; excludedNames: string[] }> = [
    {
      id: 'honey',
      studentName: 'بطل اختبار العسل',
      excludedNames: ['فصل المحيط', 'فصل مملكة المرح', 'فصل القطار'],
    },
    {
      id: 'ocean',
      studentName: 'بطل اختبار المحيط',
      excludedNames: ['فصل العسل', 'فصل مملكة المرح', 'فصل القطار'],
    },
    {
      id: 'fun',
      studentName: 'بطل اختبار المرح',
      excludedNames: ['فصل العسل', 'فصل المحيط', 'فصل القطار'],
    },
    {
      id: 'train',
      studentName: 'بطل اختبار القطار',
      excludedNames: ['فصل العسل', 'فصل المحيط', 'فصل مملكة المرح'],
    },
  ];

  for (const c of cases) {
    const student = buildSyntheticStudent(c.id, c.studentName);
    const html = renderToStaticMarkup(
      React.createElement(ClassroomHomeView, {
        student,
        onUpdateAvatar: noopAsync,
        onSelectDay: noopAsync,
        onSubmitAutoTask: noopAuto,
        onSubmitManualTask: noopManual,
        onUploadRecording: noopUpload,
        onLogout: () => undefined,
      })
    );

    const expectedTheme = getClassroomThemeConfig(c.id);
    assert.ok(html.includes(`data-classroom-theme="${c.id}"`), `${c.id} data attribute missing`);
    assert.ok(html.includes('أكاديمية الأسطورة العالمية'), `${c.id} missing academy name`);
    assert.ok(html.includes(expectedTheme.name), `${c.id} missing classroom name`);
    assert.ok(html.includes(expectedTheme.grade), `${c.id} missing classroom grade`);
    assert.ok(html.includes(c.studentName), `${c.id} missing student name`);
    assert.ok(html.includes('٣ نجمة'), `${c.id} missing stars count`);
    assert.ok(html.includes('اليوم ١ من ١٠'), `${c.id} missing current day`);
    assert.ok(html.includes('اللغة الإنجليزية'), `${c.id} missing English button`);
    assert.ok(html.includes('نور البيان'), `${c.id} missing Noor button`);
    assert.ok(html.includes('القرآن الكريم'), `${c.id} missing Quran button`);
    assert.ok(html.includes('الرياضيات'), `${c.id} missing Math button`);
    assert.ok(html.includes('قسم الواجبات والتسجيلات'), `${c.id} missing homework/recordings section`);
    assert.ok(html.includes('تم حفظ التسجيل الصوتي'), `${c.id} missing saved recording status`);
    assert.ok(html.includes('الإنجازات والأوسمة والشهادة'), `${c.id} missing achievements section`);
    assert.ok(html.includes('وسام الانطلاقة'), `${c.id} missing badge`);
    assert.ok(!html.includes('انتقال سريع للأحياء الأربعة'), `${c.id} should not expose 4-district switcher`);
    assert.ok(!html.includes('عصا التحكم'), `${c.id} should not expose 3D joystick`);

    for (const otherName of c.excludedNames) {
      assert.ok(!html.includes(otherName), `${c.id} leaked another classroom name: ${otherName}`);
    }
  }
});

test('Four subject buttons map strictly to their corresponding existing activity views', () => {
  const map = Object.fromEntries(
    CLASSROOM_SUBJECT_BUTTONS.map((b) => [b.subjectId, b.buildingId])
  );
  assert.deepEqual(map, {
    english: 'languages_tower',
    noor: 'reading_house',
    quran: 'dome_of_light',
    math: 'numbers_city',
  });
});

test('App.tsx preserves student auth, Firestore sync, and connects ClassroomHomeView without removing old 3D files yet', () => {
  const appPath = path.resolve(process.cwd(), 'src/App.tsx');
  const appSource = fs.readFileSync(appPath, 'utf8');

  assert.ok(appSource.includes("import { ClassroomHomeView } from './components/ClassroomHomeView';"));
  assert.ok(appSource.includes('<ClassroomHomeView'));
  assert.ok(appSource.includes('student={studentToRender}'));
  assert.ok(appSource.includes('onSelectDay={handleStudentSelectDay}'));
  assert.ok(appSource.includes('onSubmitAutoTask={handleStudentSubmitAutoTask}'));
  assert.ok(appSource.includes('onSubmitManualTask={handleStudentSubmitManualTask}'));
  assert.ok(appSource.includes('onUploadRecording={handleStudentUploadRecording}'));
  assert.ok(appSource.includes('onLogout={handleLogout}'));
  assert.ok(appSource.includes('<SupervisorDashboard'));
  assert.ok(appSource.includes('<TeacherDashboard'));

  // Phase 1 rule: old 3D files remain untouched for now
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'src/three/CityEngine.ts')));
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'src/components/StudentWorldView.tsx')));
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'src/components/VirtualJoystick.tsx')));
});
