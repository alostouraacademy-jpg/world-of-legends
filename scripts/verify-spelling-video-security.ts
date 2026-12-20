import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createSpellingVideoHandler } from '../netlify/functions/spelling-video.ts';
import { SECURE_SPELLING_VIDEOS } from '../netlify/functions/_shared/spellingVideos.ts';
import { SpellingLessonView } from '../src/components/SpellingLessonView.tsx';
import type { StudentRecord } from '../src/types/academy.ts';

function makeStudent(classroomId = 'honey', currentDay = 1): StudentRecord {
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
    id: 'sec_test_student',
    name: 'طالب الأمان',
    classroomId: classroomId as any,
    avatar: {
      gender: 'boy',
      outfitColor: '#2563EB',
      hairColor: '#27272A',
      headwearColor: '#F59E0B',
      backpackColor: '#F97316',
    },
    stars: 5,
    badges: [],
    currentDay,
    days,
  };
}

test('1. SECURE_SPELLING_VIDEOS contains exactly 10 video entries matching the approved plan', () => {
  assert.equal(Object.keys(SECURE_SPELLING_VIDEOS).length, 10);
  for (let d = 1; d <= 5; d++) {
    assert.equal(
      SECURE_SPELLING_VIDEOS[d],
      'https://drive.google.com/file/d/15FCqo2RkFh-bdzV-vo5iscbOTMsrRyc7/view'
    );
  }
  for (let d = 6; d <= 9; d++) {
    assert.equal(
      SECURE_SPELLING_VIDEOS[d],
      'https://drive.google.com/file/d/1HJ_qaECG7sCkuGBpHDPfqYWY96jKywua/view'
    );
  }
  assert.equal(SECURE_SPELLING_VIDEOS[10], '');
});

test('2. spelling-video Netlify function authoritatively enforces day access and role permissions', async () => {
  const fakeUsersStore = new Map<string, Record<string, unknown>>([
    ['student_uid_1', { active: true, role: 'student', studentId: '1001', classroomId: 'honey' }],
    ['sup_uid_1', { active: true, role: 'supervisor', staffId: 'sup_main' }],
  ]);

  const fakeSettingsStore = new Map<string, Record<string, unknown>>([
    ['academy', { openedDays: [1, 2], updatedAt: '2026-12-18T00:00:00.000Z', updatedByName: 'أ. رقية أحمد' }],
  ]);

  const makeRef = (col: string, id: string) => ({
    col,
    id,
    async get() {
      if (col === 'users') {
        const data = fakeUsersStore.get(id);
        return { exists: data !== undefined, data: () => (data ? structuredClone(data) : undefined) };
      }
      if (col === 'academySettings') {
        const data = fakeSettingsStore.get(id);
        return { exists: data !== undefined, data: () => (data ? structuredClone(data) : undefined) };
      }
      throw new Error(`Unexpected collection ${col}`);
    },
  });

  const fakeDb = {
    collection(col: string) {
      return {
        doc(id: string) {
          return makeRef(col, id);
        },
      };
    },
    async runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
      const stagedSets: Array<{ col: string; id: string; data: Record<string, unknown> }> = [];
      const tx = {
        async get(ref: { col: string; id: string; get: () => Promise<unknown> }) {
          return ref.get();
        },
        set(ref: { col: string; id: string }, data: Record<string, unknown>) {
          stagedSets.push({ col: ref.col, id: ref.id, data: structuredClone(data) });
        },
      };
      const result = await fn(tx);
      for (const item of stagedSets) {
        if (item.col === 'academySettings') {
          fakeSettingsStore.set(item.id, item.data);
        }
      }
      return result;
    },
  };

  const handler = createSpellingVideoHandler({
    verifyBearerToken: async (req: Request) => {
      const auth = req.headers.get('authorization') || '';
      if (auth.includes('student_token')) {
        return { uid: 'student_uid_1', role: 'student', studentId: '1001', classroomId: 'honey' } as any;
      }
      if (auth.includes('supervisor_token')) {
        return { uid: 'sup_uid_1', role: 'supervisor', staffId: 'sup_main' } as any;
      }
      throw new Error('Unauthorized');
    },
    getAdminDb: () => fakeDb as any,
  });

  const makeReq = (token: string, body: unknown) =>
    new Request('https://example.test/api/spelling-video', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });

  // A) Student requesting open day (Day 2 in openedDays [1, 2]) -> success & returns ONLY requested day URL
  const resOpen = await handler(makeReq('student_token', { day: 2 }));
  assert.equal(resOpen.status, 200);
  const dataOpen = await resOpen.json() as any;
  assert.equal(dataOpen.day, 2);
  assert.equal(dataOpen.googleDriveVideoUrl, SECURE_SPELLING_VIDEOS[2]);
  assert.equal(Object.keys(dataOpen).length, 2, 'Response must contain ONLY day and googleDriveVideoUrl');

  // B) Student requesting locked day (Day 5 not in openedDays [1, 2]) -> 403 Forbidden
  const resLocked = await handler(makeReq('student_token', { day: 5 }));
  assert.equal(resLocked.status, 403);
  const dataLocked = await resLocked.json() as any;
  assert.ok(dataLocked.error);

  // C) Supervisor requesting locked day (Day 5 not in openedDays [1, 2]) -> success (preview allowed)
  const resSup = await handler(makeReq('supervisor_token', { day: 5 }));
  assert.equal(resSup.status, 200);
  const dataSup = await resSup.json() as any;
  assert.equal(dataSup.day, 5);
  assert.equal(dataSup.googleDriveVideoUrl, SECURE_SPELLING_VIDEOS[5]);

  // D) Lazy migration works if only legacy academySettings/spelling exists
  fakeSettingsStore.clear();
  fakeSettingsStore.set('spelling', { maxOpenDay: 1, openedDays: [1] });
  const resMigOpen = await handler(makeReq('student_token', { day: 1 }));
  assert.equal(resMigOpen.status, 200);
  assert.deepEqual(fakeSettingsStore.get('academy')?.openedDays, [1]);
  assert.equal((await handler(makeReq('student_token', { day: 2 }))).status, 403);
});

test('3. SpellingLessonView fetches secure video URL via apiClientService and renders successfully', async () => {
  const student = makeStudent('honey', 2);
  const mockApiClient = {
    async getSpellingVideoUrl(day: number) {
      return {
        day,
        googleDriveVideoUrl: SECURE_SPELLING_VIDEOS[day],
      };
    },
  };

  const html = renderToStaticMarkup(
    React.createElement(SpellingLessonView, {
      student,
      initialDay: 2,
      academySettings: { openedDays: [1, 2], updatedAt: null, updatedByName: null },
      academySettingsLoaded: true,
      apiClientService: mockApiClient as any,
      onClose: () => undefined,
    })
  );

  assert.ok(html.includes('مادة التهجي'));
});
