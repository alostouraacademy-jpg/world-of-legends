import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  SPELLING_DAY5_BASMALAH_AR,
  SPELLING_DAY10_ALHAMDULILLAH_AR,
  getSpellingCurriculumForClassroom,
  getSpellingDayPlan,
  isSpellingWatchOnlyDay,
  requiresSpellingRecording,
  requiresSpellingVideo,
} from '../src/data/spellingCurriculum.ts';
import { SpellingLessonView } from '../src/components/SpellingLessonView.tsx';
import { CLIENT_MAX_RECORDING_DURATION_SECONDS } from '../src/services/recordingService.ts';
import { SECURE_SPELLING_VIDEOS } from '../netlify/functions/_shared/spellingVideos.ts';
import { createSpellingVideoHandler } from '../netlify/functions/spelling-video.ts';
import { createTasksSubmitManualHandler } from '../netlify/functions/tasks-submit-manual.ts';
import type { ClassroomId, StudentRecord } from '../src/types/academy.ts';

const CLASSROOMS: ClassroomId[] = ['honey', 'ocean', 'fun', 'train'];
const CLASSROOM_STUDENT_IDS: Record<ClassroomId, string> = {
  honey: '1001',
  ocean: '2001',
  fun: '3001',
  train: '4001',
};
const CLIP_1 = 'https://drive.google.com/file/d/15FCqo2RkFh-bdzV-vo5iscbOTMsrRyc7/view';
const CLIP_2 = 'https://drive.google.com/file/d/1HJ_qaECG7sCkuGBpHDPfqYWY96jKywua/view';
const EXACT_BASMALAH = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ';
const EXACT_ALHAMDULILLAH = 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ';

const openAllDaysSettings = {
  openedDays: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  updatedAt: '2026-12-20T00:00:00.000Z',
  updatedByName: 'الإدارة',
};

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
    id: `std_${classroomId}`,
    name: `طالبة ${classroomId}`,
    classroomId,
    stars: 5,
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

function createFakeAdminDb(initialDocs: Record<string, Record<string, unknown>>) {
  const docs = new Map<string, Record<string, unknown>>();
  for (const [k, v] of Object.entries(initialDocs)) {
    docs.set(k, structuredClone(v));
  }
  const makeRef = (collectionName: string, docId: string) => {
    const key = `${collectionName}/${docId}`;
    return {
      key,
      async get() {
        const data = docs.get(key);
        return {
          exists: Boolean(data),
          data: () => (data ? structuredClone(data) : undefined),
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
          docs.set(ref.key, { ...prev, ...structuredClone(value) });
        },
        update: (ref: ReturnType<typeof makeRef>, patch: Record<string, unknown>) => {
          const prev = docs.get(ref.key);
          if (!prev) throw new Error(`Missing doc ${ref.key}`);
          docs.set(ref.key, { ...prev, ...structuredClone(patch) });
        },
      };
      return fn(tx);
    },
  };
  return { db, docs };
}

test('1. Curriculum plan & exact Uthmanic phrases & 180s recording limits across all 4 classrooms', () => {
  assert.equal(SPELLING_DAY5_BASMALAH_AR, EXACT_BASMALAH);
  assert.equal(SPELLING_DAY10_ALHAMDULILLAH_AR, EXACT_ALHAMDULILLAH);

  // Real 180-second limit enforced end-to-end
  assert.equal(CLIENT_MAX_RECORDING_DURATION_SECONDS, 180);
  const curriculumKeySrc = fs.readFileSync('netlify/functions/_shared/curriculumKey.ts', 'utf8');
  assert.match(curriculumKeySrc, /MAX_SAVED_RECORDING_SECONDS\s*=\s*180/);
  const uploadSrc = fs.readFileSync('netlify/functions/recordings-upload.ts', 'utf8');
  assert.match(uploadSrc, /MAX_DURATION_SECONDS\s*=\s*180/);

  for (const cid of CLASSROOMS) {
    const cur = getSpellingCurriculumForClassroom(cid);
    assert.equal(cur.classroomId, cid);
    assert.equal(cur.days.length, 10);
    assert.equal(cur.curriculumVersion, '3.0.0-unified');

    for (const d of [1, 2, 3, 4]) {
      const plan = getSpellingDayPlan(d);
      assert.equal(plan.mode, 'watch_only');
      assert.equal(isSpellingWatchOnlyDay(d), true);
      assert.equal(requiresSpellingVideo(d), true);
      assert.equal(requiresSpellingRecording(d), false);
      assert.equal(SECURE_SPELLING_VIDEOS[d], CLIP_1);
    }

    const p5 = getSpellingDayPlan(5);
    assert.equal(p5.mode, 'video_and_record');
    assert.equal(isSpellingWatchOnlyDay(5), false);
    assert.equal(requiresSpellingVideo(5), true);
    assert.equal(requiresSpellingRecording(5), true);
    assert.equal(p5.phraseAr, EXACT_BASMALAH);
    assert.equal(SECURE_SPELLING_VIDEOS[5], CLIP_1);

    for (const d of [6, 7, 8, 9]) {
      const plan = getSpellingDayPlan(d);
      assert.equal(plan.mode, 'watch_only');
      assert.equal(isSpellingWatchOnlyDay(d), true);
      assert.equal(requiresSpellingVideo(d), true);
      assert.equal(requiresSpellingRecording(d), false);
      assert.equal(SECURE_SPELLING_VIDEOS[d], CLIP_2);
    }

    const p10 = getSpellingDayPlan(10);
    assert.equal(p10.mode, 'phrase_and_record');
    assert.equal(isSpellingWatchOnlyDay(10), false);
    assert.equal(requiresSpellingVideo(10), false);
    assert.equal(requiresSpellingRecording(10), true);
    assert.equal(p10.phraseAr, EXACT_ALHAMDULILLAH);
    assert.equal(SECURE_SPELLING_VIDEOS[10], '');
  }
});

test('2. Watch-only Days 1–4 and 6–9 across all 4 classrooms: no recorder, watch-complete saves auto_approved idempotently', async () => {
  for (const cid of CLASSROOMS) {
    const uid = `uid_${cid}`;
    const studentId = CLASSROOM_STUDENT_IDS[cid];
    const { db, docs } = createFakeAdminDb({
      'academySettings/academy': { openedDays: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
      [`users/${uid}`]: { role: 'student', active: true, studentId, classroomId: cid },
      [`students/${studentId}`]: { id: studentId, authUid: uid, name: `طالبة ${cid}`, classroomId: cid, stars: 5, badges: [], currentDay: 1 },
    });

    const videoHandler = createSpellingVideoHandler({
      verifyBearerToken: (async () => ({ uid, role: 'student', studentId, classroomId: cid })) as never,
      getAdminDb: () => db as never,
    });
    const submitHandler = createTasksSubmitManualHandler({
      verifyBearerToken: (async () => ({ uid, role: 'student', studentId, classroomId: cid })) as never,
      getAdminDb: () => db as never,
    });

    for (const day of [1, 2, 3, 4, 6, 7, 8, 9]) {
      const expectedUrl = day <= 4 ? CLIP_1 : CLIP_2;
      const vidRes = await videoHandler(
        new Request('https://example.test/api/spelling-video', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ day }),
        })
      );
      assert.equal(vidRes.status, 200);
      const vidJson = (await vidRes.json()) as { day: number; googleDriveVideoUrl: string };
      assert.equal(vidJson.googleDriveVideoUrl, expectedUrl);

      // UI check: watch-complete button present, NO recording button or recorder panel
      const html = renderToStaticMarkup(
        React.createElement(SpellingLessonView, {
          student: makeStudent(cid, day),
          initialDay: day,
          academySettings: openAllDaysSettings,
          academySettingsLoaded: true,
          onClose: () => undefined,
        })
      );
      assert.ok(html.includes('data-spelling-watch-complete="true"'), `${cid} day ${day}: watch-complete button missing`);
      assert.ok(html.includes('تم إكمال المشاهدة'), `${cid} day ${day}: button text missing`);
      assert.equal(html.includes('data-spelling-recorder="true"'), false, `${cid} day ${day}: recorder must NOT appear`);
      assert.equal(html.includes('data-spelling-record-start="true"'), false, `${cid} day ${day}: record button must NOT appear`);

      // Backend submit: watch_only succeeds without recording, 0 stars delta, spellingLocked=false
      const subRes = await submitHandler(
        new Request('https://example.test/api/tasks-submit-manual', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ day, subjectId: 'spelling', submission: { confirmedComplete: true, mode: 'watch_only' } }),
        })
      );
      assert.equal(subRes.status, 200);
      const subJson = (await subRes.json()) as Record<string, unknown>;
      assert.equal(subJson.submitted, true);
      assert.equal(subJson.status, 'auto_approved');
      assert.equal(subJson.spellingLocked, false);
      assert.equal(subJson.starsAwarded, 0);
      assert.equal(subJson.totalStars, 5);
      assert.equal(subJson.alreadySubmitted, false);

      const savedDoc = docs.get(`submissions/${studentId}_${day}_spelling`);
      assert.ok(savedDoc);
      assert.equal(savedDoc.status, 'auto_approved');
      assert.deepEqual(savedDoc.submissionMeta, { kind: 'spelling', recitationMode: 'watch_only' });

      // Idempotent duplicate submit
      const dupRes = await submitHandler(
        new Request('https://example.test/api/tasks-submit-manual', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ day, subjectId: 'spelling', submission: { confirmedComplete: true, mode: 'watch_only' } }),
        })
      );
      assert.equal(dupRes.status, 200);
      const dupJson = (await dupRes.json()) as Record<string, unknown>;
      assert.equal(dupJson.alreadySubmitted, true);
      assert.equal(dupJson.status, 'auto_approved');
      assert.equal(dupJson.starsAwarded, 0);
    }
  }
});

test('3. Day 5: video + transition to Basmalah + 180s recorder + rejects watch_only bypass', async () => {
  const viewSrc = fs.readFileSync('src/components/SpellingLessonView.tsx', 'utf8');
  assert.ok(viewSrc.includes('data-spelling-elapsed-timer="true"'));
  assert.ok(viewSrc.includes('data-spelling-remaining-timer="true"'));
  assert.ok(viewSrc.includes('data-spelling-max-duration={CLIENT_MAX_RECORDING_DURATION_SECONDS}'));
  assert.ok(viewSrc.includes('activeDayPlan?.phraseAr'));

  for (const cid of CLASSROOMS) {
    const html = renderToStaticMarkup(
      React.createElement(SpellingLessonView, {
        student: makeStudent(cid, 5),
        initialDay: 5,
        academySettings: openAllDaysSettings,
        academySettingsLoaded: true,
        onClose: () => undefined,
      })
    );
    assert.ok(html.includes('data-spelling-slide="video"'));
    assert.ok(html.includes('تم إكمال المشاهدة — الانتقال للتسجيل'));
    assert.ok(html.includes('data-spelling-watch-complete="true"'));
  }

  const uid = 'uid_honey_d5';
  const studentId = CLASSROOM_STUDENT_IDS.honey;
  const { db } = createFakeAdminDb({
    'academySettings/academy': { openedDays: [5] },
    [`users/${uid}`]: { role: 'student', active: true, studentId, classroomId: 'honey' },
    [`students/${studentId}`]: { id: studentId, authUid: uid, name: 'سارة', classroomId: 'honey', stars: 5, badges: [], currentDay: 5 },
  });
  const submitHandler = createTasksSubmitManualHandler({
    verifyBearerToken: (async () => ({ uid, role: 'student', studentId, classroomId: 'honey' })) as never,
    getAdminDb: () => db as never,
  });

  // Cannot bypass recording via watch_only
  const bypassRes = await submitHandler(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ day: 5, subjectId: 'spelling', submission: { confirmedComplete: true, mode: 'watch_only' } }),
    })
  );
  assert.equal(bypassRes.status, 400);

  // Cannot submit without recording
  const noRecRes = await submitHandler(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ day: 5, subjectId: 'spelling', submission: { confirmedComplete: true } }),
    })
  );
  assert.equal(noRecRes.status, 400);
});

test('4. Day 10: no video iframe, opens directly on exact Alhamdulillah phrase + 180s recorder with elapsed & remaining timers', async () => {
  for (const cid of CLASSROOMS) {
    const html = renderToStaticMarkup(
      React.createElement(SpellingLessonView, {
        student: makeStudent(cid, 10),
        initialDay: 10,
        academySettings: openAllDaysSettings,
        academySettingsLoaded: true,
        onClose: () => undefined,
      })
    );
    assert.equal(html.includes('<iframe'), false, `${cid} Day 10 must NOT render video iframe`);
    assert.ok(html.includes('data-spelling-slide="content"'), `${cid} Day 10 must open on content/recorder slide`);
    assert.ok(html.includes('data-spelling-recorder="true"'));
    assert.ok(html.includes('data-spelling-max-duration="180"'));
    assert.ok(html.includes('data-spelling-record-start="true"'));
    assert.ok(html.includes('data-spelling-elapsed-timer="true"'));
    assert.ok(html.includes('data-spelling-remaining-timer="true"'));
    assert.ok(html.includes(EXACT_ALHAMDULILLAH), `${cid} Day 10 must render exact Uthmanic Alhamdulillah`);
  }
});

test('5. Teacher review submission on Days 5 & 10: valid ownership-bound recordingMeta submits as pending_review + locked + preserved attempts', async () => {
  for (const day of [5, 10]) {
    const uid = `uid_train_${day}`;
    const studentId = CLASSROOM_STUDENT_IDS.train;
    const subId = `${studentId}_${day}_spelling`;
    const storagePath = `classrooms/train/students/${studentId}/days/day_${day}/subjects/spelling/attempt_1.webm`;
    const durationSec = day === 10 ? 180 : 175;
    const { db, docs } = createFakeAdminDb({
      'academySettings/academy': { openedDays: [5, 10] },
      [`users/${uid}`]: { role: 'student', active: true, studentId, classroomId: 'train' },
      [`students/${studentId}`]: { id: studentId, authUid: uid, name: 'عمر', classroomId: 'train', stars: 10, badges: [], currentDay: day },
      [`submissions/${subId}`]: {
        studentId,
        authUid: uid,
        classroomId: 'train',
        day,
        subjectId: 'spelling',
        status: 'not_started',
        recordingMeta: {
          bucket: 'student-recordings',
          storagePath,
          mimeType: 'audio/webm',
          sizeBytes: 42000,
          durationSec,
          sha256: 'a'.repeat(64),
          uploadedAt: '2026-12-20T07:00:00.000Z',
          uploadedByUid: uid,
          uploadedByRole: 'student',
          hasRecording: true,
        },
        attempts: [
          {
            attemptNumber: 1,
            storagePath,
            mimeType: 'audio/webm',
            sizeBytes: 42000,
            durationSec,
            sha256: 'a'.repeat(64),
            uploadedAt: '2026-12-20T07:00:00.000Z',
          },
        ],
      },
    });
    const submitHandler = createTasksSubmitManualHandler({
      verifyBearerToken: (async () => ({ uid, role: 'student', studentId, classroomId: 'train' })) as never,
      getAdminDb: () => db as never,
    });

    // Reject watch_only on Day 10 too
    const bypassRes = await submitHandler(
      new Request('https://example.test/api/tasks-submit-manual', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ day, subjectId: 'spelling', submission: { confirmedComplete: true, mode: 'watch_only' } }),
      })
    );
    assert.equal(bypassRes.status, 400);

    // Valid submit reaches teacher as pending_review, locked, attempts preserved
    const okRes = await submitHandler(
      new Request('https://example.test/api/tasks-submit-manual', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ day, subjectId: 'spelling', submission: { confirmedComplete: true } }),
      })
    );
    assert.equal(okRes.status, 200);
    const okJson = (await okRes.json()) as Record<string, unknown>;
    assert.equal(okJson.submitted, true);
    assert.equal(okJson.status, 'pending_review');
    assert.equal(okJson.spellingLocked, true);
    assert.equal(okJson.starsAwarded, 0);
    assert.equal(okJson.totalStars, 10);

    const saved = docs.get(`submissions/${subId}`);
    assert.ok(saved);
    assert.equal(saved.status, 'pending_review');
    assert.equal(saved.spellingLocked, true);
    assert.equal((saved.attempts as Array<Record<string, unknown>>).length, 1);
    assert.ok((saved.attempts as Array<Record<string, unknown>>)[0].submittedAt);
    assert.deepEqual(saved.submissionMeta, { kind: 'spelling', recitationMode: 'recorded' });

    // Resubmitting while locked returns 409
    const lockRes = await submitHandler(
      new Request('https://example.test/api/tasks-submit-manual', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ day, subjectId: 'spelling', submission: { confirmedComplete: true } }),
      })
    );
    assert.equal(lockRes.status, 409);
  }
});
