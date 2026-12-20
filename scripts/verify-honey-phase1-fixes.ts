import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DailyTasksModal } from '../src/components/DailyTasksModal.tsx';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import { SpellingLessonView } from '../src/components/SpellingLessonView.tsx';
import { YoungLearnersMathLessonView } from '../src/components/YoungLearnersMathLessonView.tsx';
import { createSpellingVideoHandler } from '../netlify/functions/spelling-video.ts';
import { SECURE_SPELLING_VIDEOS } from '../netlify/functions/_shared/spellingVideos.ts';
import { createTasksSubmitHandler } from '../netlify/functions/tasks-submit.ts';
import type { BuildingId, ClassroomId, StudentRecord } from '../src/types/academy.ts';

function makeStudent(classroomId: ClassroomId, currentDay = 1): StudentRecord {
  const days: StudentRecord['days'] = {};
  for (let d = 1; d <= 10; d++) {
    days[d] = {
      quran: { status: 'not_started' },
      noor: { status: 'not_started' },
      english: { status: 'not_started' },
      math: { status: 'not_started' },
      spelling: { status: 'not_started' },
    };
  }
  return {
    id: classroomId === 'honey' ? '1001' : '3001',
    name: 'طالبة اختبار',
    classroomId,
    stars: 0,
    badges: [],
    currentDay,
    avatar: {
      gender: 'girl',
      outfitColor: '#F59E0B',
      hairColor: '#3B2820',
      headwearColor: '#FDE68A',
      backpackColor: '#B45309',
    },
    days,
  };
}

function collectElements(node: React.ReactNode, out: React.ReactElement[] = []): React.ReactElement[] {
  if (Array.isArray(node)) {
    for (const child of node) collectElements(child, out);
  } else if (React.isValidElement(node)) {
    out.push(node);
    const props = node.props as { children?: React.ReactNode };
    if (props?.children) collectElements(props.children, out);
  }
  return out;
}

function createFakeAdminDb(initialDocs: Record<string, Record<string, unknown>>) {
  const docs = new Map<string, Record<string, unknown>>();
  for (const [k, v] of Object.entries(initialDocs)) {
    docs.set(k, { ...v });
  }
  const makeRef = (collectionName: string, docId: string) => {
    const key = `${collectionName}/${docId}`;
    return {
      key,
      async get() {
        const data = docs.get(key);
        return {
          exists: Boolean(data),
          data: () => (data ? { ...data } : undefined),
        };
      },
    };
  };
  const db = {
    collection(collectionName: string) {
      return {
        doc(docId: string) {
          return makeRef(collectionName, docId);
        },
      };
    },
    async runTransaction<T>(
      fn: (tx: {
        get: (ref: ReturnType<typeof makeRef>) => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }>;
        set: (ref: ReturnType<typeof makeRef>, value: Record<string, unknown>, options?: { merge?: boolean }) => void;
        update: (ref: ReturnType<typeof makeRef>, patch: Record<string, unknown>) => void;
      }) => Promise<T>
    ): Promise<T> {
      const tx = {
        get: (ref: ReturnType<typeof makeRef>) => ref.get(),
        set: (ref: ReturnType<typeof makeRef>, value: Record<string, unknown>, options?: { merge?: boolean }) => {
          const prev = options?.merge ? docs.get(ref.key) ?? {} : {};
          docs.set(ref.key, { ...prev, ...value });
        },
        update: (ref: ReturnType<typeof makeRef>, patch: Record<string, unknown>) => {
          const prev = docs.get(ref.key);
          if (!prev) throw new Error(`Missing doc ${ref.key}`);
          docs.set(ref.key, { ...prev, ...patch });
        },
      };
      return fn(tx);
    },
  };
  return { db, docs };
}

const openAllDaysSettings = {
  openedDays: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  updatedAt: '2026-12-20T00:00:00.000Z',
  updatedByName: 'الإدارة',
};

test('Fix 1: Spelling routing across Honey, Ocean, Fun & Train via ClassroomHomeView and DailyTasksModal while keeping Noor intact', () => {
  for (const classroomId of ['honey', 'ocean', 'fun', 'train'] as const) {
    const teleportCalls: BuildingId[] = [];
    let spellingOpenCount = 0;
    let closeCount = 0;

    const tree = DailyTasksModal({
      student: makeStudent(classroomId, 1),
      academySettings: openAllDaysSettings,
      academySettingsLoaded: true,
      academySettingsError: null,
      onSelectDay: () => undefined,
      onTeleportToBuilding: (bId) => teleportCalls.push(bId),
      onOpenSpelling: () => {
        spellingOpenCount++;
      },
      onClose: () => {
        closeCount++;
      },
    });

    const elements = collectElements(tree as React.ReactNode);
    const spellingBtn = elements.find(
      (el) => (el.props as Record<string, unknown>)['data-daily-subject-button'] === 'spelling'
    );
    const noorBtn = elements.find(
      (el) => (el.props as Record<string, unknown>)['data-daily-subject-button'] === 'noor'
    );
    assert.ok(spellingBtn, `${classroomId}: spelling button must exist in DailyTasksModal`);
    assert.ok(noorBtn, `${classroomId}: noor button must exist in DailyTasksModal`);

    (spellingBtn.props as { onClick: () => void }).onClick();
    assert.equal(spellingOpenCount, 1, `${classroomId}: spelling must invoke onOpenSpelling`);
    assert.deepEqual(teleportCalls, [], `${classroomId}: spelling must NOT teleport to reading_house`);

    (noorBtn.props as { onClick: () => void }).onClick();
    assert.deepEqual(teleportCalls, ['reading_house'], `${classroomId}: noor must teleport to reading_house`);
    assert.equal(closeCount, 2);

    const homeHtml = renderToStaticMarkup(
      React.createElement(ClassroomHomeView, {
        student: makeStudent(classroomId, 1),
        academySettings: openAllDaysSettings,
        academySettingsLoaded: true,
        academySettingsError: null,
        onUpdateAvatar: () => undefined,
        onSelectDay: () => undefined,
        onSubmitAutoTask: async () => ({
          approved: false,
          score: 0,
          starsAwarded: 0,
          totalStars: 0,
          feedback: '',
        }),
        onSubmitManualTask: async () => ({
          submitted: false,
          status: 'pending_review' as const,
          starsAwarded: 0,
          totalStars: 0,
          awardedTier: 0,
          masteryVerified: false,
          alreadySubmitted: false,
          rewardMeaning: '',
          feedback: '',
        }),
        onUploadRecording: async () => ({
          uploaded: false,
          deduplicated: false,
          replacedPrevious: false,
          starsAwarded: 0,
          submissionId: '',
          recording: {
            bucket: '',
            mimeType: '',
            sizeBytes: 0,
            durationSec: 0,
            sha256: '',
            uploadedAt: '',
            hasRecording: false,
          },
        }),
        onLogout: () => undefined,
      })
    );
    assert.ok(homeHtml.includes('data-subject-button="spelling"'));
    assert.ok(homeHtml.includes('data-subject-button="noor"'));
  }

  // Confirm ClassroomHomeView passes onOpenSpelling unconditionally for all 4 classrooms
  const homeSrc = fs.readFileSync('src/components/ClassroomHomeView.tsx', 'utf8');
  assert.match(homeSrc, /onOpenSpelling=\{\(\)\s*=>\s*\{[\s\S]*?setShowSpellingLesson\(true\)/);
  assert.equal(
    /onOpenSpelling=\{\s*student\.classroomId\s*===/.test(homeSrc),
    false,
    'ClassroomHomeView must not restrict onOpenSpelling to only specific classrooms'
  );
  // Confirm DailyTasksModal keeps fallback behavior if rendered directly without onOpenSpelling
  const fallbackTeleportCalls: BuildingId[] = [];
  const fallbackTree = DailyTasksModal({
    student: makeStudent('train', 1),
    academySettings: openAllDaysSettings,
    academySettingsLoaded: true,
    academySettingsError: null,
    onSelectDay: () => undefined,
    onTeleportToBuilding: (bId) => fallbackTeleportCalls.push(bId),
    onClose: () => undefined,
  });
  const fallbackSpellingBtn = collectElements(fallbackTree as React.ReactNode).find(
    (el) => (el.props as Record<string, unknown>)['data-daily-subject-button'] === 'spelling'
  );
  assert.ok(fallbackSpellingBtn);
  (fallbackSpellingBtn.props as { onClick: () => void }).onClick();
  assert.deepEqual(fallbackTeleportCalls, ['reading_house']);
});

test('Fix 2: Spelling videos follow approved mapping (Days 1–5 clip 1, Days 6–9 clip 2, Day 10 no video/iframe)', async () => {
  const clip1 = 'https://drive.google.com/file/d/15FCqo2RkFh-bdzV-vo5iscbOTMsrRyc7/view';
  const clip2 = 'https://drive.google.com/file/d/1HJ_qaECG7sCkuGBpHDPfqYWY96jKywua/view';
  assert.equal(SECURE_SPELLING_VIDEOS[1], clip1);
  assert.equal(SECURE_SPELLING_VIDEOS[6], clip2);
  assert.equal(SECURE_SPELLING_VIDEOS[10], '');

  const { db } = createFakeAdminDb({
    'academySettings/academy': { openedDays: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
    'users/uid_honey': { role: 'student', active: true, studentId: '1001', classroomId: 'honey' },
  });
  const handler = createSpellingVideoHandler({
    verifyBearerToken: (async () => ({
      uid: 'uid_honey',
      role: 'student',
      studentId: '1001',
      classroomId: 'honey',
    })) as never,
    getAdminDb: () => db as never,
  });

  for (let d = 1; d <= 10; d++) {
    const res = await handler(
      new Request('https://example.test/api/spelling-video', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ day: d }),
      })
    );
    assert.equal(res.status, 200);
    const json = (await res.json()) as { day: number; googleDriveVideoUrl: string };
    assert.equal(json.day, d);
    assert.equal(json.googleDriveVideoUrl.includes('SPELLING_DAY_'), false);
    if (d <= 5) {
      assert.equal(json.googleDriveVideoUrl, clip1, `Day ${d} must use clip 1`);
    } else if (d <= 9) {
      assert.equal(json.googleDriveVideoUrl, clip2, `Day ${d} must use clip 2`);
    } else {
      assert.equal(json.googleDriveVideoUrl, '', 'Day 10 must have empty video URL');
      const html = renderToStaticMarkup(
        React.createElement(SpellingLessonView, {
          student: makeStudent('honey', 10),
          initialDay: 10,
          academySettings: openAllDaysSettings,
          academySettingsLoaded: true,
          academySettingsError: null,
          onClose: () => undefined,
        })
      );
      assert.equal(html.includes('<iframe'), false, 'Day 10 must NOT render video iframe');
      assert.ok(html.includes('data-spelling-recorder="true"'), 'Day 10 must open directly on recorder');
    }
  }
});

test('Fixes 3, 4, 5, 6: Math dayOverride, authoritative stars gate, visible 10-day selector inside modal, and typo fix', async () => {
  const mathSrc = fs.readFileSync('src/components/YoungLearnersMathLessonView.tsx', 'utf8');

  // Fix 3: dayOverride passed to onSubmitAutoTask
  assert.match(mathSrc, /dayOverride\?:\s*number/);
  assert.match(
    mathSrc,
    /await onSubmitAutoTask\(\s*'math',\s*\{\s*mode:\s*'young_math_v1',\s*exercises,\s*\},\s*(?:activeDay|dayIndex)\s*\)/
  );

  // Fix 4: authoritative approval guard + no premature stars banner
  assert.match(
    mathSrc,
    /const isAuthoritativelyApproved =\s*res\.approved === true &&\s*\(res\.status === 'auto_approved' \|\| res\.status === 'teacher_approved'\);/
  );
  assert.equal(
    mathSrc.includes('!isSubmitting && !submitResult && !submitError && (\n                  <div className="flex items-center justify-center gap-2 bg-amber-50'),
    false
  );
  assert.ok(mathSrc.includes('لم تُحفظ النجوم بعد — سيتم اعتمادها فور تأكيد الخادم.'));

  // Fix 6: typo fixed globally in YoungLearnersMathLessonView
  assert.equal(mathSrc.includes('أسرارية'), false);
  assert.ok(mathSrc.includes('نجوم أسطورية أُضيفت لرصيدك!'));

  // Fix 5: 10-day selector strip renders INSIDE SlideLessonContainer (fixed inset-0 z-50)
  const html = renderToStaticMarkup(
    React.createElement(YoungLearnersMathLessonView, {
      student: makeStudent('honey', 2),
      dayIndex: 2,
      academySettings: openAllDaysSettings,
      academySettingsLoaded: true,
      academySettingsError: null,
      onSelectDay: () => undefined,
      onSubmitAutoTask: async () => ({
        approved: false,
        score: 0,
        starsAwarded: 0,
        totalStars: 0,
        feedback: 'لم تكتمل الإجابة',
      }),
      onClose: () => undefined,
    })
  );
  const modalIdx = html.indexOf('fixed inset-0 z-50');
  const selectorIdx = html.indexOf('data-testid="young-math-day-selector"');
  assert.ok(modalIdx >= 0, 'SlideLessonContainer modal must render');
  assert.ok(selectorIdx > modalIdx, '10-day selector strip must render inside SlideLessonContainer');
  for (let d = 1; d <= 10; d++) {
    assert.ok(html.includes(`data-math-day="${d}"`), `Day ${d} button must exist inside selector`);
  }

  // Server rejection leaves math day not_started and 0 stars
  const { db, docs } = createFakeAdminDb({
    'academySettings/academy': { openedDays: [1, 2] },
    'users/uid_honey_math': { role: 'student', active: true, studentId: '1001', classroomId: 'honey' },
    'students/1001': { id: '1001', authUid: 'uid_honey_math', name: 'سارة', classroomId: 'honey', stars: 0, badges: [], currentDay: 1 },
  });
  const submitHandler = createTasksSubmitHandler({
    verifyBearerToken: (async () => ({
      uid: 'uid_honey_math',
      role: 'student',
      studentId: '1001',
      classroomId: 'honey',
    })) as never,
    getAdminDb: () => db as never,
  });
  // Empty payload is rejected (400) with no submission and 0 stars
  const emptyRejectRes = await submitHandler(
    new Request('https://example.test/api/tasks-submit', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        day: 2,
        subjectId: 'math',
        answer: { mode: 'young_math_v1', exercises: [] },
      }),
    })
  );
  assert.equal(emptyRejectRes.status, 400);
  assert.equal(docs.has('submissions/1001_2_math'), false);
  assert.equal(docs.get('students/1001')?.stars, 0);

  // Wrong Honey Math Day 2 answer returns 200 approved=false with no submission and 0 stars
  const rejectRes = await submitHandler(
    new Request('https://example.test/api/tasks-submit', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        day: 2,
        subjectId: 'math',
        answer: {
          mode: 'young_math_v1',
          exercises: [
            { id: 'day2_count', kind: 'count_and_choose', selectedNumber: 1 },
            { id: 'day2_choose_prev', kind: 'choose_target_number', selectedNumber: 2 },
            { id: 'day2_count_prev', kind: 'count_and_choose', selectedNumber: 2 },
          ],
        },
      }),
    })
  );
  assert.equal(rejectRes.status, 200);
  const rejectJson = (await rejectRes.json()) as Record<string, unknown>;
  assert.equal(rejectJson.approved, false);
  assert.equal(rejectJson.starsAwarded, 0);
  assert.equal(docs.has('submissions/1001_2_math'), false);
  assert.equal(docs.get('students/1001')?.stars, 0);
});
