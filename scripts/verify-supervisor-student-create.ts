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
      async updateUser(uid: string, props: { displayName?: string }) {
        const existing = users.get(uid);
        if (!existing) {
          const err = new Error('User not found') as Error & { code?: string };
          err.code = 'auth/user-not-found';
          throw err;
        }
        if (props.displayName !== undefined) {
          existing.displayName = props.displayName;
        }
        return structuredClone(existing);
      },
    },
  };
}

function createFakeDb(initial: {
  users?: Record<string, StoredDoc>;
  students?: Record<string, StoredDoc>;
  authSecrets?: Record<string, StoredDoc>;
  auditLogs?: Record<string, StoredDoc>;
  submissions?: Record<string, StoredDoc>;
} = {}) {
  let autoId = 1;
  let failBatchCommit = false;
  let failTransaction = false;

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
    [
      'submissions',
      new Map(Object.entries(structuredClone(initial.submissions ?? {}))),
    ],
  ]);

  const makeDocRef = (colName: string, docId: string) => ({
    __colName: colName,
    __docId: docId,
    id: docId,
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
    async runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
      const stagedUpdates: Array<{
        colName: string;
        docId: string;
        data: StoredDoc;
      }> = [];
      const stagedCreates: Array<{
        colName: string;
        docId: string;
        data: StoredDoc;
      }> = [];
      const tx = {
        async get(ref: { __colName: string; __docId: string }) {
          const data = store.get(ref.__colName)?.get(ref.__docId);
          return {
            exists: data !== undefined,
            id: ref.__docId,
            data: () => (data ? structuredClone(data) : undefined),
          };
        },
        update(ref: { __colName: string; __docId: string }, data: StoredDoc) {
          stagedUpdates.push({
            colName: ref.__colName,
            docId: ref.__docId,
            data: structuredClone(data),
          });
        },
        create(ref: { __colName: string; __docId: string }, data: StoredDoc) {
          stagedCreates.push({
            colName: ref.__colName,
            docId: ref.__docId,
            data: structuredClone(data),
          });
        },
      };
      const result = await fn(tx);
      if (failTransaction) {
        throw new Error('Simulated Firestore transaction failure');
      }
      for (const op of stagedUpdates) {
        const cur = store.get(op.colName)?.get(op.docId) ?? {};
        store.get(op.colName)!.set(op.docId, { ...cur, ...op.data });
      }
      for (const op of stagedCreates) {
        if (!store.has(op.colName)) store.set(op.colName, new Map());
        store.get(op.colName)!.set(op.docId, op.data);
      }
      return result;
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
    setFailTransaction(val: boolean) {
      failTransaction = val;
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

const SAMPLE_BANDAR_STUDENT: StoredDoc = {
  id: '4099',
  authUid: 'stu_4099',
  name: 'بندر بو عيران',
  classroomId: 'train',
  avatar: {
    gender: 'boy',
    outfitColor: '#1D4ED8',
    hairColor: '#27272A',
    headwearColor: '#F59E0B',
    backpackColor: '#0EA5E9',
  },
  stars: 3,
  badges: ['قارئ نور البيان'],
  currentDay: 2,
};

test('10. update_profile rejects non-supervisors (401/403), forbidden fields (400), and missing reason (400)', async () => {
  const fakeAuth = createFakeAuth([
    {
      uid: 'stu_4099',
      displayName: 'بندر بو عيران',
      disabled: false,
      customClaims: { role: 'student', studentId: '4099', classroomId: 'train' },
    },
  ]);
  const fakeDb = createFakeDb({
    users: {
      sup_1: VALID_SUPERVISOR_USER_DOC,
      stu_4099: { role: 'student', active: true, studentId: '4099', classroomId: 'train' },
      teacher_1: { role: 'teacher', active: true, staffId: 't1', claimsVersion: 1 },
    },
    students: { '4099': SAMPLE_BANDAR_STUDENT },
  });

  // Unauthenticated -> 401
  const unauthHandler = createSupervisorStudentsHandler({
    verifyBearerToken: async () => {
      throw new AuthGuardError(401, 'مفقود');
    },
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
  });
  assert.equal(
    (
      await unauthHandler(
        makeRequest(
          {
            action: 'update_profile',
            studentId: '4099',
            expectedCurrentName: 'بندر بو عيران',
            name: 'رغد بوعيران',
            gender: 'girl',
            reason: 'تصحيح خطأ إدخال الاسم',
          },
          null
        )
      )
    ).status,
    401
  );

  // Teacher -> 403
  const teacherHandler = createSupervisorStudentsHandler({
    verifyBearerToken: async () =>
      ({
        uid: 'teacher_1',
        role: 'teacher',
        staffId: 't1',
        claimsVersion: 1,
      }) as unknown as DecodedIdToken,
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
  });
  assert.equal(
    (
      await teacherHandler(
        makeRequest({
          action: 'update_profile',
          studentId: '4099',
          expectedCurrentName: 'بندر بو عيران',
          name: 'رغد بوعيران',
          reason: 'تصحيح خطأ إدخال الاسم',
        })
      )
    ).status,
    403
  );

  // Forbidden fields and missing reason -> 400
  const supHandler = createSupervisorStudentsHandler({
    verifyBearerToken: async () => makeSupervisorToken(),
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
  });
  for (const bad of [
    { action: 'update_profile', studentId: '4099', expectedCurrentName: 'بندر بو عيران', name: 'رغد بوعيران', reason: 'تصحيح', classroomId: 'honey' },
    { action: 'update_profile', studentId: '4099', expectedCurrentName: 'بندر بو عيران', name: 'رغد بوعيران', reason: 'تصحيح', stars: 10 },
    { action: 'update_profile', studentId: '4099', expectedCurrentName: 'بندر بو عيران', name: 'رغد بوعيران', reason: 'تصحيح', pin: '1234' },
    { action: 'update_profile', studentId: '4099', expectedCurrentName: 'بندر بو عيران', name: 'رغد بوعيران', reason: 'تصحيح', avatar: { gender: 'girl' } },
    { action: 'update_profile', studentId: '4099', expectedCurrentName: 'بندر بو عيران', name: 'رغد بوعيران', reason: 'لا' },
  ]) {
    assert.equal((await supHandler(makeRequest(bad))).status, 400);
  }

  // Zero writes happened
  assert.equal(fakeAuth.users.get('stu_4099')!.displayName, 'بندر بو عيران');
  assert.equal(fakeDb.store.get('students')!.get('4099')!.name, 'بندر بو عيران');
  assert.equal(fakeDb.store.get('auditLogs')!.size, 0);
});

test('11. update_profile rejects mismatched expectedCurrentName (409) with zero writes', async () => {
  const fakeAuth = createFakeAuth([
    { uid: 'stu_4099', displayName: 'بندر بو عيران', disabled: false },
  ]);
  const fakeDb = createFakeDb({
    users: {
      sup_1: VALID_SUPERVISOR_USER_DOC,
      stu_4099: { role: 'student', active: true, studentId: '4099', classroomId: 'train' },
    },
    students: { '4099': SAMPLE_BANDAR_STUDENT },
  });
  const handler = createSupervisorStudentsHandler({
    verifyBearerToken: async () => makeSupervisorToken(),
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
  });

  const res = await handler(
    makeRequest({
      action: 'update_profile',
      studentId: '4099',
      expectedCurrentName: 'اسم مختلف',
      name: 'رغد بوعيران',
      gender: 'girl',
      reason: 'تصحيح خطأ إدخال الاسم عند التسجيل',
    })
  );
  assert.equal(res.status, 409);
  assert.equal(fakeAuth.users.get('stu_4099')!.displayName, 'بندر بو عيران');
  assert.equal(fakeDb.store.get('students')!.get('4099')!.name, 'بندر بو عيران');
  assert.equal(fakeDb.store.get('auditLogs')!.size, 0);
});

test('12. update_profile corrects name & avatar gender/headwearColor while keeping UID, PIN, classroom, stars, badges, recordings, and old auditLogs intact', async () => {
  const fakeAuth = createFakeAuth([
    {
      uid: 'stu_4099',
      displayName: 'بندر بو عيران',
      disabled: false,
      customClaims: { role: 'student', studentId: '4099', classroomId: 'train' },
    },
  ]);
  const originalSecret = { salt: 'salt_abc', pinHash: 'hash_xyz', algorithm: 'scrypt-v1' };
  const originalSub = {
    studentId: '4099',
    classroomId: 'train',
    day: 1,
    subjectId: 'quran',
    status: 'teacher_approved',
    recordingMeta: { sha256: 'a'.repeat(64) },
  };
  const originalCreateAudit = {
    action: 'student_created',
    studentId: '4099',
    studentName: 'بندر بو عيران',
    classroomId: 'train',
    gender: 'boy',
  };
  const fakeDb = createFakeDb({
    users: {
      sup_1: VALID_SUPERVISOR_USER_DOC,
      stu_4099: { role: 'student', active: true, studentId: '4099', classroomId: 'train' },
    },
    students: { '4099': SAMPLE_BANDAR_STUDENT },
    authSecrets: { stu_4099: originalSecret },
    submissions: { '4099_1_quran': originalSub },
    auditLogs: { old_create_log: originalCreateAudit },
  });

  const handler = createSupervisorStudentsHandler({
    verifyBearerToken: async () => makeSupervisorToken(),
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
  });

  const res = await handler(
    makeRequest({
      action: 'update_profile',
      studentId: '4099',
      expectedCurrentName: 'بندر بو عيران',
      name: '  رغد   بوعيران  ',
      gender: 'girl',
      reason: 'تصحيح اسم الطالبة ونوع الشخصية بعد تأكيد المشرفة',
    })
  );
  assert.equal(res.status, 200);
  const body = (await res.json()) as {
    updated: boolean;
    previousName: string;
    previousGender: string;
    avatarUpdated: boolean;
    authDisplayNameUpdated: boolean;
    auditLogId: string;
    student: StoredDoc;
  };
  assert.equal(body.updated, true);
  assert.equal(body.previousName, 'بندر بو عيران');
  assert.equal(body.previousGender, 'boy');
  assert.equal(body.avatarUpdated, true);
  assert.equal(body.authDisplayNameUpdated, true);
  assert.ok(body.auditLogId);

  // Student doc preserves exact 8 keys & all non-name/non-avatar fields
  const updatedDoc = fakeDb.store.get('students')!.get('4099')!;
  assert.deepEqual(Object.keys(updatedDoc).sort(), [
    'authUid',
    'avatar',
    'badges',
    'classroomId',
    'currentDay',
    'id',
    'name',
    'stars',
  ]);
  assert.equal(updatedDoc.id, '4099');
  assert.equal(updatedDoc.authUid, 'stu_4099');
  assert.equal(updatedDoc.name, 'رغد بوعيران');
  assert.equal(updatedDoc.classroomId, 'train');
  assert.equal(updatedDoc.stars, 3);
  assert.deepEqual(updatedDoc.badges, ['قارئ نور البيان']);
  assert.equal(updatedDoc.currentDay, 2);
  assert.deepEqual(updatedDoc.avatar, {
    gender: 'girl',
    outfitColor: '#1D4ED8',
    hairColor: '#27272A',
    headwearColor: '#F472B6',
    backpackColor: '#0EA5E9',
  });

  // Auth displayName updated, UID & claims untouched
  const authUser = fakeAuth.users.get('stu_4099')!;
  assert.equal(authUser.displayName, 'رغد بوعيران');
  assert.equal(authUser.disabled, false);
  assert.deepEqual(authUser.customClaims, {
    role: 'student',
    studentId: '4099',
    classroomId: 'train',
  });

  // PIN secret & submissions completely untouched
  assert.deepEqual(fakeDb.store.get('authSecrets')!.get('stu_4099'), originalSecret);
  assert.deepEqual(fakeDb.store.get('submissions')!.get('4099_1_quran'), originalSub);

  // Old creation audit log untouched + new correction audit log appended
  assert.deepEqual(fakeDb.store.get('auditLogs')!.get('old_create_log'), originalCreateAudit);
  const newAudit = fakeDb.store.get('auditLogs')!.get(body.auditLogId)!;
  assert.equal(newAudit.action, 'student_profile_corrected');
  assert.equal(newAudit.previousName, 'بندر بو عيران');
  assert.equal(newAudit.newName, 'رغد بوعيران');
  assert.equal(newAudit.previousGender, 'boy');
  assert.equal(newAudit.newGender, 'girl');
  assert.equal(newAudit.avatarUpdated, true);
  assert.equal(newAudit.reason, 'تصحيح اسم الطالبة ونوع الشخصية بعد تأكيد المشرفة');
  assert.equal(fakeAuth.deletedUids.length, 0);
});

test('13. update_profile rolls back Auth displayName if Firestore transaction fails, and keeps existing girl headwearColor untouched', async () => {
  const fakeAuth = createFakeAuth([
    { uid: 'stu_4099', displayName: 'بندر بو عيران', disabled: false },
  ]);
  const fakeDb = createFakeDb({
    users: {
      sup_1: VALID_SUPERVISOR_USER_DOC,
      stu_4099: { role: 'student', active: true, studentId: '4099', classroomId: 'train' },
    },
    students: { '4099': SAMPLE_BANDAR_STUDENT },
  });
  fakeDb.setFailTransaction(true);

  const handler = createSupervisorStudentsHandler({
    verifyBearerToken: async () => makeSupervisorToken(),
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
  });
  const failRes = await handler(
    makeRequest({
      action: 'update_profile',
      studentId: '4099',
      expectedCurrentName: 'بندر بو عيران',
      name: 'رغد بوعيران',
      gender: 'girl',
      reason: 'اختبار تراجع',
    })
  );
  assert.equal(failRes.status, 500);
  assert.equal(fakeAuth.users.get('stu_4099')!.displayName, 'بندر بو عيران');
  assert.equal(fakeDb.store.get('students')!.get('4099')!.name, 'بندر بو عيران');

  // If already girl with custom headwearColor, do not overwrite it
  fakeDb.setFailTransaction(false);
  fakeDb.store.get('students')!.set('4099', {
    ...SAMPLE_BANDAR_STUDENT,
    avatar: {
      gender: 'girl',
      outfitColor: '#1D4ED8',
      hairColor: '#27272A',
      headwearColor: '#A855F7',
      backpackColor: '#0EA5E9',
    },
  });
  const okRes = await handler(
    makeRequest({
      action: 'update_profile',
      studentId: '4099',
      expectedCurrentName: 'بندر بو عيران',
      name: 'رغد بوعيران',
      gender: 'girl',
      reason: 'تصحيح الاسم فقط',
    })
  );
  assert.equal(okRes.status, 200);
  const body = (await okRes.json()) as { avatarUpdated: boolean; student: { avatar: { headwearColor: string } } };
  assert.equal(body.avatarUpdated, false);
  assert.equal(body.student.avatar.headwearColor, '#A855F7');
});

test('14. apiClient.updateStudentProfileBySupervisor sends bearer token and update_profile payload', async () => {
  let capturedBody = '';
  let capturedAuth = '';
  const client = createApiClient({
    baseUrl: '/api',
    getToken: async () => 'sup-token',
    fetchImpl: async (_input, init) => {
      capturedAuth = new Headers(init?.headers).get('Authorization') ?? '';
      capturedBody = String(init?.body ?? '');
      return new Response(
        JSON.stringify({
          updated: true,
          previousName: 'بندر بو عيران',
          previousGender: 'boy',
          avatarUpdated: true,
          authDisplayNameUpdated: true,
          auditLogId: 'audit_1',
          student: SAMPLE_BANDAR_STUDENT,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });

  const out = await client.updateStudentProfileBySupervisor({
    studentId: ' 4099 ',
    expectedCurrentName: ' بندر بو عيران ',
    name: ' رغد بوعيران ',
    gender: 'girl',
    reason: ' تصحيح الاسم ',
  });
  assert.equal(capturedAuth, 'Bearer sup-token');
  assert.deepEqual(JSON.parse(capturedBody), {
    action: 'update_profile',
    studentId: '4099',
    expectedCurrentName: 'بندر بو عيران',
    name: 'رغد بوعيران',
    gender: 'girl',
    reason: 'تصحيح الاسم',
  });
  assert.equal(out.updated, true);
});
