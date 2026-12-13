import assert from 'node:assert/strict';
import test from 'node:test';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { AuthGuardError } from '../netlify/functions/_shared/authGuard.ts';
import {
  generateRandomStudentPin,
  verifyStudentPin,
} from '../netlify/functions/_shared/studentPin.ts';
import { createSupervisorStudentsHandler } from '../netlify/functions/supervisor-students.ts';
import { CLASSROOMS, generateInitialStudents } from '../src/data/academyData.ts';
import { createApiClient } from '../src/services/apiClient.ts';

type StoredDoc = Record<string, unknown>;

interface FakeAuthUser {
  uid: string;
  displayName?: string;
  disabled?: boolean;
  customClaims?: Record<string, unknown>;
}

function createFakeAuth(initialUsers: FakeAuthUser[] = []) {
  const users = new Map<string, FakeAuthUser>();
  for (const u of initialUsers) {
    users.set(u.uid, structuredClone(u));
  }

  let failOnSetClaims = false;
  const deletedUids: string[] = [];

  return {
    users,
    deletedUids,
    setFailOnSetClaims(val: boolean) {
      failOnSetClaims = val;
    },
    auth: {
      async getUser(uid: string) {
        const user = users.get(uid);
        if (!user) {
          const err = new Error('User not found') as Error & { code?: string };
          err.code = 'auth/user-not-found';
          throw err;
        }
        return structuredClone(user);
      },
      async createUser(props: {
        uid: string;
        displayName?: string;
        disabled?: boolean;
      }) {
        if (users.has(props.uid)) {
          const err = new Error('UID exists') as Error & { code?: string };
          err.code = 'auth/uid-already-exists';
          throw err;
        }
        const created: FakeAuthUser = {
          uid: props.uid,
          displayName: props.displayName,
          disabled: Boolean(props.disabled),
        };
        users.set(props.uid, created);
        return structuredClone(created);
      },
      async setCustomUserClaims(uid: string, claims: Record<string, unknown>) {
        if (failOnSetClaims) {
          throw new Error('Simulated claims failure');
        }
        const existing = users.get(uid);
        if (!existing) {
          const err = new Error('User not found') as Error & { code?: string };
          err.code = 'auth/user-not-found';
          throw err;
        }
        existing.customClaims = structuredClone(claims);
      },
      async deleteUser(uid: string) {
        deletedUids.push(uid);
        users.delete(uid);
      },
    },
  };
}

function createFakeDb(initial: {
  users?: Record<string, StoredDoc>;
  students?: Record<string, StoredDoc>;
  authSecrets?: Record<string, StoredDoc>;
  auditLogs?: Record<string, StoredDoc>;
} = {}) {
  let autoId = 1;
  let failBatchCommit = false;

  const store = new Map<string, Map<string, StoredDoc>>([
    ['users', new Map(Object.entries(structuredClone(initial.users ?? {})))],
    ['students', new Map(Object.entries(structuredClone(initial.students ?? {})))],
    [
      'authSecrets',
      new Map(Object.entries(structuredClone(initial.authSecrets ?? {}))),
    ],
    [
      'auditLogs',
      new Map(Object.entries(structuredClone(initial.auditLogs ?? {}))),
    ],
  ]);

  const makeDocRef = (colName: string, docId: string) => ({
    __colName: colName,
    __docId: docId,
    async get() {
      const data = store.get(colName)?.get(docId);
      return {
        exists: data !== undefined,
        id: docId,
        data: () => (data ? structuredClone(data) : undefined),
      };
    },
  });

  const db = {
    collection(colName: string) {
      return {
        doc(docId?: string) {
          return makeDocRef(colName, docId ?? `auto_${autoId++}`);
        },
      };
    },
    batch() {
      const ops: Array<{ colName: string; docId: string; data: StoredDoc }> = [];
      return {
        create(ref: { __colName: string; __docId: string }, data: StoredDoc) {
          ops.push({
            colName: ref.__colName,
            docId: ref.__docId,
            data: structuredClone(data),
          });
        },
        async commit() {
          if (failBatchCommit) {
            throw new Error('Simulated Firestore batch commit failure');
          }
          for (const op of ops) {
            if (store.get(op.colName)?.has(op.docId)) {
              const err = new Error('ALREADY_EXISTS') as Error & { code?: number };
              err.code = 6;
              throw err;
            }
          }
          for (const op of ops) {
            if (!store.has(op.colName)) {
              store.set(op.colName, new Map());
            }
            store.get(op.colName)!.set(op.docId, structuredClone(op.data));
          }
        },
      };
    },
  };

  return {
    store,
    db,
    setFailBatchCommit(val: boolean) {
      failBatchCommit = val;
    },
  };
}

function makeSupervisorToken(overrides: Partial<Record<string, unknown>> = {}): DecodedIdToken {
  return {
    uid: 'sup_1',
    role: 'supervisor',
    staffId: 'sup_main',
    claimsVersion: 1,
    ...overrides,
  } as unknown as DecodedIdToken;
}

function makeRequest(body: unknown, token: string | null = 'valid-token'): Request {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return new Request('https://example.test/api/supervisor-students', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

const VALID_SUPERVISOR_USER_DOC = {
  role: 'supervisor',
  active: true,
  staffId: 'sup_main',
  name: 'أ. نورة المشرفة',
  claimsVersion: 1,
};

test('1. rejects unauthenticated requests with 401 and performs zero writes', async () => {
  const fakeAuth = createFakeAuth();
  const fakeDb = createFakeDb({ users: { sup_1: VALID_SUPERVISOR_USER_DOC } });
  const handler = createSupervisorStudentsHandler({
    verifyBearerToken: async () => {
      throw new AuthGuardError(401, 'مصادقة مفقودة أو غير صالحة.');
    },
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
  });

  const res = await handler(
    makeRequest(
      { action: 'create', name: 'سارة أحمد', studentId: '1050', classroomId: 'honey', gender: 'girl' },
      null
    )
  );
  assert.equal(res.status, 401);
  assert.equal(fakeAuth.users.size, 0);
  assert.equal(fakeDb.store.get('students')!.size, 0);
});

test('2. rejects non-supervisor roles (student & teacher) with 403', async () => {
  for (const role of ['student', 'teacher'] as const) {
    const fakeAuth = createFakeAuth();
    const fakeDb = createFakeDb({
      users: {
        actor_1: {
          role,
          active: true,
          staffId: 't_1',
          claimsVersion: 1,
        },
      },
    });
    const handler = createSupervisorStudentsHandler({
      verifyBearerToken: async () =>
        ({
          uid: 'actor_1',
          role,
          staffId: 't_1',
          claimsVersion: 1,
          studentId: '1001',
          classroomId: 'honey',
        }) as unknown as DecodedIdToken,
      getAdminAuth: () => fakeAuth.auth as never,
      getAdminDb: () => fakeDb.db as never,
    });

    const res = await handler(
      makeRequest({
        action: 'create',
        name: 'ليان عمر',
        studentId: '1051',
        classroomId: 'honey',
        gender: 'girl',
      })
    );
    assert.equal(res.status, 403);
    assert.equal(fakeAuth.users.size, 0);
    assert.equal(fakeDb.store.get('students')!.size, 0);
  }
});

test('3. rejects inactive supervisor or mismatched claimsVersion with 403', async () => {
  for (const userDoc of [
    { ...VALID_SUPERVISOR_USER_DOC, active: false },
    { ...VALID_SUPERVISOR_USER_DOC, claimsVersion: 2 },
    undefined,
  ]) {
    const fakeAuth = createFakeAuth();
    const fakeDb = createFakeDb({
      users: userDoc ? { sup_1: userDoc } : {},
    });
    const handler = createSupervisorStudentsHandler({
      verifyBearerToken: async () => makeSupervisorToken(),
      getAdminAuth: () => fakeAuth.auth as never,
      getAdminDb: () => fakeDb.db as never,
    });

    const res = await handler(
      makeRequest({
        action: 'create',
        name: 'ليان عمر',
        studentId: '1052',
        classroomId: 'honey',
        gender: 'girl',
      })
    );
    assert.equal(res.status, 403);
    assert.equal(fakeAuth.users.size, 0);
  }
});

test('4. rejects duplicate studentId across Firestore collections or Auth UID with 409', async () => {
  const scenarios: Array<{
    name: string;
    authUsers: FakeAuthUser[];
    dbInit: {
      users?: Record<string, StoredDoc>;
      students?: Record<string, StoredDoc>;
      authSecrets?: Record<string, StoredDoc>;
    };
  }> = [
    {
      name: 'duplicate students doc',
      authUsers: [] as FakeAuthUser[],
      dbInit: {
        users: { sup_1: VALID_SUPERVISOR_USER_DOC },
        students: { '1055': { id: '1055' } },
      },
    },
    {
      name: 'duplicate users doc',
      authUsers: [] as FakeAuthUser[],
      dbInit: {
        users: {
          sup_1: VALID_SUPERVISOR_USER_DOC,
          stu_1055: { role: 'student', active: true },
        },
      },
    },
    {
      name: 'duplicate authSecrets doc',
      authUsers: [] as FakeAuthUser[],
      dbInit: {
        users: { sup_1: VALID_SUPERVISOR_USER_DOC },
        authSecrets: { stu_1055: { salt: 'abc', pinHash: 'def' } },
      },
    },
    {
      name: 'duplicate Auth uid',
      authUsers: [{ uid: 'stu_1055', displayName: 'موجود' }],
      dbInit: {
        users: { sup_1: VALID_SUPERVISOR_USER_DOC },
      },
    },
  ];

  for (const sc of scenarios) {
    const fakeAuth = createFakeAuth(sc.authUsers);
    const fakeDb = createFakeDb(sc.dbInit);
    const handler = createSupervisorStudentsHandler({
      verifyBearerToken: async () => makeSupervisorToken(),
      getAdminAuth: () => fakeAuth.auth as never,
      getAdminDb: () => fakeDb.db as never,
    });

    const res = await handler(
      makeRequest({
        action: 'create',
        name: 'طالب مكرر',
        studentId: '1055',
        classroomId: 'ocean',
        gender: 'boy',
      })
    );
    assert.equal(res.status, 409, `Expected 409 for ${sc.name}`);
  }
});

test('5. rejects invalid fields, unsupported action, and forbidden security fields with 400', async () => {
  const fakeAuth = createFakeAuth();
  const fakeDb = createFakeDb({ users: { sup_1: VALID_SUPERVISOR_USER_DOC } });
  const handler = createSupervisorStudentsHandler({
    verifyBearerToken: async () => makeSupervisorToken(),
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
  });

  const invalidPayloads: Record<string, unknown>[] = [
    { action: 'update', name: 'آمنة', studentId: '1060', classroomId: 'honey', gender: 'girl' },
    { action: 'create', name: '', studentId: '1060', classroomId: 'honey', gender: 'girl' },
    { action: 'create', name: '1234', studentId: '1060', classroomId: 'honey', gender: 'girl' },
    { action: 'create', name: 'آمنة علي', studentId: '123', classroomId: 'honey', gender: 'girl' },
    { action: 'create', name: 'آمنة علي', studentId: '123456789', classroomId: 'honey', gender: 'girl' },
    { action: 'create', name: 'آمنة علي', studentId: '1060abc', classroomId: 'honey', gender: 'girl' },
    { action: 'create', name: 'آمنة علي', studentId: '1060', classroomId: 'garden', gender: 'girl' },
    { action: 'create', name: 'آمنة علي', studentId: '1060', classroomId: 'honey', gender: 'other' },
    { action: 'create', name: 'آمنة علي', studentId: '1060', classroomId: 'honey', gender: 'girl', pin: '1234' },
    { action: 'create', name: 'آمنة علي', studentId: '1060', classroomId: 'honey', gender: 'girl', pinHash: 'deadbeef' },
    { action: 'create', name: 'آمنة علي', studentId: '1060', classroomId: 'honey', gender: 'girl', salt: 'salt123' },
    { action: 'create', name: 'آمنة علي', studentId: '1060', classroomId: 'honey', gender: 'girl', customClaims: { role: 'supervisor' } },
    { action: 'create', name: 'آمنة علي', studentId: '1060', classroomId: 'honey', gender: 'girl', stars: 99 },
    { action: 'create', name: 'آمنة علي', studentId: '1060', classroomId: 'honey', gender: 'girl', role: 'supervisor' },
  ];

  for (const payload of invalidPayloads) {
    const res = await handler(makeRequest(payload));
    assert.equal(res.status, 400, `Expected 400 for ${JSON.stringify(payload)}`);
  }
  assert.equal(fakeAuth.users.size, 0);
  assert.equal(fakeDb.store.get('students')!.size, 0);
});

test('6. creates isolated student account with scrypt PIN hash, 8-key schema, no-store headers, and clean auditLog', async () => {
  const fakeAuth = createFakeAuth();
  const fakeDb = createFakeDb({ users: { sup_1: VALID_SUPERVISOR_USER_DOC } });
  const handler = createSupervisorStudentsHandler({
    verifyBearerToken: async () => makeSupervisorToken(),
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
    generatePin: generateRandomStudentPin,
  });

  const res = await handler(
    makeRequest({
      action: 'create',
      name: '  طفل تجريبي   مؤقت  ',
      studentId: '991234',
      classroomId: 'honey',
      gender: 'boy',
    })
  );

  assert.equal(res.status, 201);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.equal(res.headers.get('Pragma'), 'no-cache');

  const body = (await res.json()) as {
    created: boolean;
    oneTimePin: string;
    student: Record<string, unknown>;
  };

  assert.equal(body.created, true);
  assert.match(body.oneTimePin, /^\d{4}$/);
  assert.equal(body.student.id, '991234');
  assert.equal(body.student.name, 'طفل تجريبي مؤقت');
  assert.equal(body.student.classroomId, 'honey');

  const authUser = fakeAuth.users.get('stu_991234');
  assert.ok(authUser);
  assert.equal(authUser.displayName, 'طفل تجريبي مؤقت');
  assert.equal(authUser.disabled, false);
  assert.deepEqual(authUser.customClaims, {
    role: 'student',
    studentId: '991234',
    classroomId: 'honey',
  });

  const studentDoc = fakeDb.store.get('students')!.get('991234')!;
  assert.ok(studentDoc);
  assert.deepEqual(Object.keys(studentDoc).sort(), [
    'authUid',
    'avatar',
    'badges',
    'classroomId',
    'currentDay',
    'id',
    'name',
    'stars',
  ]);
  assert.equal(studentDoc.stars, 0);
  assert.deepEqual(studentDoc.badges, []);
  assert.equal(studentDoc.currentDay, 1);
  assert.equal((studentDoc as { pin?: unknown }).pin, undefined);

  const userDoc = fakeDb.store.get('users')!.get('stu_991234')!;
  assert.deepEqual(userDoc, {
    role: 'student',
    active: true,
    studentId: '991234',
    classroomId: 'honey',
  });

  const secretDoc = fakeDb.store.get('authSecrets')!.get('stu_991234')!;
  assert.equal(secretDoc.algorithm, 'scrypt-v1');
  assert.equal((secretDoc as { pin?: unknown }).pin, undefined);
  assert.equal(
    verifyStudentPin(body.oneTimePin, secretDoc.salt, secretDoc.pinHash),
    true
  );

  const auditEntries = Array.from(fakeDb.store.get('auditLogs')!.values());
  assert.equal(auditEntries.length, 1);
  const auditSerialized = JSON.stringify(auditEntries[0]);
  assert.equal(auditEntries[0].action, 'student_created');
  assert.equal(auditEntries[0].actorStaffId, 'sup_main');
  assert.equal(auditEntries[0].studentId, '991234');
  assert.equal(auditSerialized.includes(body.oneTimePin), false);
  assert.equal(auditSerialized.includes(String(secretDoc.pinHash)), false);
  assert.equal(auditSerialized.includes(String(secretDoc.salt)), false);
});

test('7. rolls back Firebase Auth user and leaks no secrets when Firestore batch or claims fail', async () => {
  // Case A: batch.commit fails
  const fakeAuthA = createFakeAuth();
  const fakeDbA = createFakeDb({ users: { sup_1: VALID_SUPERVISOR_USER_DOC } });
  fakeDbA.setFailBatchCommit(true);

  const handlerA = createSupervisorStudentsHandler({
    verifyBearerToken: async () => makeSupervisorToken(),
    getAdminAuth: () => fakeAuthA.auth as never,
    getAdminDb: () => fakeDbA.db as never,
    generatePin: () => '7391',
  });

  const resA = await handlerA(
    makeRequest({
      action: 'create',
      name: 'اختبار تراجع',
      studentId: '995500',
      classroomId: 'train',
      gender: 'girl',
    })
  );
  const textA = await resA.text();
  assert.equal(resA.status, 500);
  assert.deepEqual(fakeAuthA.deletedUids, ['stu_995500']);
  assert.equal(fakeAuthA.users.has('stu_995500'), false);
  assert.equal(fakeDbA.store.get('students')!.has('995500'), false);
  assert.equal(textA.includes('7391'), false);
  assert.equal(textA.includes('Simulated Firestore'), false);

  // Case B: setCustomUserClaims fails
  const fakeAuthB = createFakeAuth();
  fakeAuthB.setFailOnSetClaims(true);
  const fakeDbB = createFakeDb({ users: { sup_1: VALID_SUPERVISOR_USER_DOC } });
  const handlerB = createSupervisorStudentsHandler({
    verifyBearerToken: async () => makeSupervisorToken(),
    getAdminAuth: () => fakeAuthB.auth as never,
    getAdminDb: () => fakeDbB.db as never,
    generatePin: () => '8462',
  });

  const resB = await handlerB(
    makeRequest({
      action: 'create',
      name: 'اختبار صلاحيات',
      studentId: '995501',
      classroomId: 'fun',
      gender: 'boy',
    })
  );
  const textB = await resB.text();
  assert.equal(resB.status, 500);
  assert.deepEqual(fakeAuthB.deletedUids, ['stu_995501']);
  assert.equal(fakeAuthB.users.has('stu_995501'), false);
  assert.equal(fakeDbB.store.get('students')!.size, 0);
  assert.equal(textB.includes('8462'), false);
});

test('8. apiClient.createStudentBySupervisor sends bearer token and create action', async () => {
  let capturedUrl = '';
  let capturedAuth = '';
  let capturedBody = '';

  const client = createApiClient({
    baseUrl: '/api',
    getToken: async () => 'supervisor-jwt-token',
    fetchImpl: async (input, init) => {
      capturedUrl = String(input);
      const headers = new Headers(init?.headers);
      capturedAuth = headers.get('Authorization') ?? '';
      capturedBody = String(init?.body ?? '');
      return new Response(
        JSON.stringify({
          created: true,
          oneTimePin: '5824',
          student: {
            id: '1030',
            authUid: 'stu_1030',
            name: 'طالب اختبار',
            classroomId: 'honey',
            avatar: {
              gender: 'girl',
              outfitColor: '#2563EB',
              hairColor: '#27272A',
              headwearColor: '#F472B6',
              backpackColor: '#F97316',
            },
            stars: 0,
            badges: [],
            currentDay: 1,
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });

  const result = await client.createStudentBySupervisor({
    name: '  طالب اختبار  ',
    studentId: ' 1030 ',
    classroomId: 'honey',
    gender: 'girl',
  });

  assert.equal(capturedUrl, '/api/supervisor-students');
  assert.equal(capturedAuth, 'Bearer supervisor-jwt-token');
  assert.deepEqual(JSON.parse(capturedBody), {
    action: 'create',
    name: 'طالب اختبار',
    studentId: '1030',
    classroomId: 'honey',
    gender: 'girl',
  });
  assert.equal(result.created, true);
  assert.equal(result.oneTimePin, '5824');
});

test('9. approved display classroom counts match 30+30+29+33 = 122 without Zahra demo/live account', () => {
  assert.equal(CLASSROOMS.honey.count, 30);
  assert.equal(CLASSROOMS.ocean.count, 30);
  assert.equal(CLASSROOMS.fun.count, 29);
  assert.equal(CLASSROOMS.train.count, 33);

  const totalDisplay =
    CLASSROOMS.honey.count +
    CLASSROOMS.ocean.count +
    CLASSROOMS.fun.count +
    CLASSROOMS.train.count;
  assert.equal(totalDisplay, 122);

  const initialRoster = generateInitialStudents();
  assert.equal(initialRoster.length, 122);
  assert.equal(initialRoster.filter((s) => s.classroomId === 'honey').length, 30);
  assert.equal(initialRoster.filter((s) => s.classroomId === 'ocean').length, 30);
  assert.equal(initialRoster.filter((s) => s.classroomId === 'fun').length, 29);
  assert.equal(initialRoster.filter((s) => s.classroomId === 'train').length, 33);
  assert.equal(
    initialRoster.some((s) => s.name.includes('زهرة')),
    false
  );
});
