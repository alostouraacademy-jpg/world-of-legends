import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { Firestore } from 'firebase-admin/firestore';
import { createSupervisorSpellingDaysHandler } from '../netlify/functions/supervisor-spelling-days.ts';
import { AuthGuardError } from '../netlify/functions/_shared/authGuard.ts';

function createTrackingMockDb(initialDocs: Record<string, Record<string, unknown>> = {}) {
  const store = new Map<string, Record<string, unknown>>();
  for (const [k, v] of Object.entries(initialDocs)) {
    store.set(k, structuredClone(v));
  }
  let writeCount = 0;

  const makeDocRef = (docPath: string) => ({
    path: docPath,
    async get() {
      const data = store.get(docPath);
      return {
        exists: data !== undefined,
        data: () => (data ? structuredClone(data) : undefined),
      };
    },
    async set(data: Record<string, unknown>) {
      writeCount += 1;
      store.set(docPath, structuredClone(data));
    },
    async update(data: Record<string, unknown>) {
      writeCount += 1;
      store.set(docPath, { ...(store.get(docPath) ?? {}), ...structuredClone(data) });
    },
    async delete() {
      writeCount += 1;
      store.delete(docPath);
    },
  });

  const db = {
    collection(colName: string) {
      return {
        doc(docId?: string) {
          return makeDocRef(`${colName}/${docId ?? 'auto'}`);
        },
      };
    },
    async runTransaction() {
      writeCount += 1;
      throw new Error('runTransaction must NOT be called by disabled supervisor-spelling-days handler');
    },
  } as unknown as Firestore;

  return {
    db,
    store,
    getWriteCount: () => writeCount,
  };
}

test('supervisor-spelling-days returns 405 for non-POST and 204 for OPTIONS without writes', async () => {
  const { db, getWriteCount } = createTrackingMockDb();
  const handler = createSupervisorSpellingDaysHandler({
    getAdminDb: () => db,
    verifyBearerToken: async () => {
      throw new Error('should not be called');
    },
  });

  const optRes = await handler(
    new Request('https://example.test/api/supervisor-spelling-days', { method: 'OPTIONS' })
  );
  assert.equal(optRes.status, 204);

  const getRes = await handler(
    new Request('https://example.test/api/supervisor-spelling-days', { method: 'GET' })
  );
  assert.equal(getRes.status, 405);
  assert.equal(getWriteCount(), 0);
});

test('supervisor-spelling-days enforces auth (401/403) before returning 410 Gone', async () => {
  const { db, getWriteCount } = createTrackingMockDb({
    'users/teacher_uid': { role: 'teacher', active: true, staffId: 't1', name: 'معلمة' },
    'users/student_uid': { role: 'student', active: true, studentId: 's1', name: 'طالب' },
    'academySettings/spelling': { maxOpenDay: 2, openedDays: [1, 2] },
  });

  const unauthHandler = createSupervisorSpellingDaysHandler({
    getAdminDb: () => db,
    verifyBearerToken: async () => {
      throw new AuthGuardError(401, 'رمز الدخول مفقود');
    },
  });
  const unauthRes = await unauthHandler(
    new Request('https://example.test/api/supervisor-spelling-days', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 3 }),
    })
  );
  assert.equal(unauthRes.status, 401);
  assert.equal(getWriteCount(), 0);

  const teacherHandler = createSupervisorSpellingDaysHandler({
    getAdminDb: () => db,
    verifyBearerToken: async () => ({
      uid: 'teacher_uid',
      role: 'teacher',
      staffId: 't1',
      name: 'معلمة',
    } as never),
  });
  const teacherRes = await teacherHandler(
    new Request('https://example.test/api/supervisor-spelling-days', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 3 }),
    })
  );
  assert.equal(teacherRes.status, 403);
  assert.equal(getWriteCount(), 0);
});

test('supervisor-spelling-days returns HTTP 410 Gone for active supervisor and never mutates academySettings/spelling', async () => {
  const initialLegacyDoc = { maxOpenDay: 2, openedDays: [1, 2], updatedAt: '2026-01-01T00:00:00.000Z' };
  const { db, store, getWriteCount } = createTrackingMockDb({
    'users/sup_uid': {
      role: 'supervisor',
      active: true,
      staffId: 'supervisor_ruqayyah',
      name: 'أ. رقية أحمد',
      claimsVersion: 1,
    },
    'academySettings/spelling': initialLegacyDoc,
  });

  const handler = createSupervisorSpellingDaysHandler({
    getAdminDb: () => db,
    verifyBearerToken: async () => ({
      uid: 'sup_uid',
      role: 'supervisor',
      staffId: 'supervisor_ruqayyah',
      claimsVersion: 1,
      active: true,
    } as never),
  });

  const res = await handler(
    new Request('https://example.test/api/supervisor-spelling-days', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 5 }),
    })
  );

  assert.equal(res.status, 410);
  const body = (await res.json()) as {
    error: string;
    code: string;
    replacementEndpoint: string;
  };
  assert.equal(body.code, 'LEGACY_ENDPOINT_GONE');
  assert.equal(body.replacementEndpoint, '/api/supervisor-academy-days');
  assert.match(body.error, /مركزية/);
  assert.equal(getWriteCount(), 0);
  assert.deepEqual(store.get('academySettings/spelling'), initialLegacyDoc);
});

test('src/ has zero references to removed legacy spelling-day controls while preserved migration/legacy files remain intact', () => {
  const root = process.cwd();
  const checkedFiles = [
    'src/App.tsx',
    'src/components/SupervisorDashboard.tsx',
    'src/services/apiClient.ts',
  ];

  for (const rel of checkedFiles) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.doesNotMatch(
      src,
      /openSpellingDayBySupervisor|handleSupervisorOpenSpellingDay|onOpenSpellingDay|supervisor-spelling-days|spellingSettingsService|localSpellingSettings|handleConfirmOpenSpellingDay/,
      `Unexpected legacy spelling control reference in ${rel}`
    );
  }

  // Preserved legacy/migration files must still exist
  for (const keep of [
    'src/services/spellingSettingsService.ts',
    'netlify/functions/_shared/spellingAccess.ts',
    'netlify/functions/supervisor-spelling-days.ts',
    'netlify/functions/_shared/academyAccess.ts',
  ]) {
    assert.equal(fs.existsSync(path.join(root, keep)), true, `Expected ${keep} to be preserved`);
  }

  // Migration logic must remain intact
  const academyAccessSrc = fs.readFileSync(
    path.join(root, 'netlify/functions/_shared/academyAccess.ts'),
    'utf8'
  );
  assert.match(academyAccessSrc, /export async function migrateLegacySpellingToAcademy/);

  // Supervisor preview & teacher review must remain intact
  const studentDetailSrc = fs.readFileSync(
    path.join(root, 'src/components/StudentDetailModal.tsx'),
    'utf8'
  );
  const previewMatches = studentDetailSrc.match(/isSupervisorPreview=\{true\}/g) ?? [];
  assert.ok(previewMatches.length >= 6, 'Expected all previewed views to keep isSupervisorPreview={true}');

  const rulesSrc = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  assert.match(rulesSrc, /match \/academySettings\/spelling/);
  assert.match(rulesSrc, /match \/academySettings\/academy/);
});
