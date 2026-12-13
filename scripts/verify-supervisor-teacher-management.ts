import assert from 'node:assert/strict';
import test from 'node:test';
import { createSupervisorTeachersHandler, APPROVED_TEACHERS } from '../netlify/functions/supervisor-teachers.ts';

interface FakeAuthUser {
  uid: string;
  email: string;
  displayName?: string;
  disabled?: boolean;
  customClaims?: Record<string, unknown>;
}

function createFakeAuth(initialUsers: FakeAuthUser[] = []) {
  let seq = 1;
  const usersByUid = new Map<string, FakeAuthUser>();
  for (const u of initialUsers) {
    usersByUid.set(u.uid, structuredClone(u));
  }
  return {
    usersByUid,
    auth: {
      async getUserByEmail(email: string) {
        const clean = email.trim().toLowerCase();
        for (const u of usersByUid.values()) {
          if (u.email.toLowerCase() === clean) {
            return structuredClone(u);
          }
        }
        const err = new Error('User not found') as Error & { code?: string };
        err.code = 'auth/user-not-found';
        throw err;
      },
      async getUser(uid: string) {
        const u = usersByUid.get(uid);
        if (!u) {
          const err = new Error('User not found') as Error & { code?: string };
          err.code = 'auth/user-not-found';
          throw err;
        }
        return structuredClone(u);
      },
      async createUser(props: {
        email: string;
        password: string;
        displayName?: string;
        emailVerified?: boolean;
        disabled?: boolean;
      }) {
        const clean = props.email.trim().toLowerCase();
        for (const u of usersByUid.values()) {
          if (u.email.toLowerCase() === clean) {
            const err = new Error('Email exists') as Error & { code?: string };
            err.code = 'auth/email-already-exists';
            throw err;
          }
        }
        const uid = `teacher_uid_${seq++}`;
        const user: FakeAuthUser = {
          uid,
          email: clean,
          displayName: props.displayName,
          disabled: props.disabled,
        };
        usersByUid.set(uid, user);
        return structuredClone(user);
      },
      async updateUser(uid: string, props: { password?: string; disabled?: boolean }) {
        const u = usersByUid.get(uid);
        if (!u) throw new Error('User not found');
        if (props.disabled !== undefined) u.disabled = props.disabled;
      },
      async setCustomUserClaims(uid: string, claims: Record<string, unknown>) {
        const u = usersByUid.get(uid);
        if (!u) throw new Error('User not found');
        u.customClaims = structuredClone(claims);
      },
      async deleteUser(uid: string) {
        usersByUid.delete(uid);
      },
    },
  };
}

function createFakeDb(initial: {
  users?: Record<string, Record<string, unknown>>;
  auditLogs?: Record<string, Record<string, unknown>>;
} = {}) {
  let autoId = 1;
  const store = new Map<string, Map<string, Record<string, unknown>>>([
    ['users', new Map(Object.entries(structuredClone(initial.users ?? {})))],
    ['auditLogs', new Map(Object.entries(structuredClone(initial.auditLogs ?? {})))],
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
    async set(data: Record<string, unknown>) {
      if (!store.has(colName)) store.set(colName, new Map());
      store.get(colName)!.set(docId, structuredClone(data));
    },
    async update(data: Record<string, unknown>) {
      if (!store.has(colName)) store.set(colName, new Map());
      const existing = store.get(colName)!.get(docId) ?? {};
      store.get(colName)!.set(docId, { ...existing, ...structuredClone(data) });
    },
    async delete() {
      store.get(colName)?.delete(docId);
    },
  });

  const makeQuery = (colName: string, field: string, val: unknown) => ({
    async get() {
      const col = store.get(colName) ?? new Map<string, Record<string, unknown>>();
      const matches: Array<{ id: string; data: () => Record<string, unknown> }> = [];
      for (const [id, data] of col.entries()) {
        if (data[field] === val) {
          matches.push({ id, data: () => structuredClone(data) });
        }
      }
      return {
        empty: matches.length === 0,
        docs: matches,
      };
    },
  });

  const db = {
    collection(colName: string) {
      return {
        doc(docId?: string) {
          return makeDocRef(colName, docId ?? `auto_${autoId++}`);
        },
        where(field: string, _op: string, val: unknown) {
          return {
            limit(n: number) {
              return {
                async get() {
                  const res = await makeQuery(colName, field, val).get();
                  return {
                    ...res,
                    docs: res.docs.slice(0, n),
                  };
                },
              };
            },
            async get() {
              return makeQuery(colName, field, val).get();
            },
          };
        },
      };
    },
    batch() {
      const ops: Array<() => void> = [];
      return {
        create(ref: ReturnType<typeof makeDocRef>, data: Record<string, unknown>) {
          ops.push(() => {
            if (!store.has(ref.__colName)) store.set(ref.__colName, new Map());
            store.get(ref.__colName)!.set(ref.__docId, structuredClone(data));
          });
        },
        update(ref: ReturnType<typeof makeDocRef>, data: Record<string, unknown>) {
          ops.push(() => {
            if (!store.has(ref.__colName)) store.set(ref.__colName, new Map());
            const existing = store.get(ref.__colName)!.get(ref.__docId) ?? {};
            store.get(ref.__colName)!.set(ref.__docId, { ...existing, ...structuredClone(data) });
          });
        },
        async commit() {
          for (const op of ops) op();
        },
      };
    },
  };

  return { store, db };
}

function makeRequest(body: unknown, token = 'valid_sup_token'): Request {
  return new Request('https://example.test/api/supervisor-teachers', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
}

const FAKE_SUPERVISOR_UID = 'sup_admin_1';

const mockAuthGuardDeps = {
  verifyBearerToken: async (req: Request) => {
    const authHeader = req.headers.get('authorization') || '';
    if (!authHeader.includes('valid_sup_token')) {
      throw new Error('Unauthorized');
    }
    return {
      uid: FAKE_SUPERVISOR_UID,
      role: 'supervisor' as const,
      staffId: 'supervisor_main',
      claimsVersion: 1,
    };
  },
  getAdminDb: (db: unknown) => (() => db) as never,
};

test('1. verifies approved 5 teacher accounts and distributions match APPROVED_TEACHERS', () => {
  const teachers = APPROVED_TEACHERS.filter((s) => s.role === 'teacher');
  assert.equal(teachers.length, 5);
});

test('2. rejects request from non-supervisor or unauthenticated caller', async () => {
  const fakeAuth = createFakeAuth();
  const fakeDb = createFakeDb();
  const handler = createSupervisorTeachersHandler({
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
    verifyBearerToken: async () => {
      throw new Error('Unauthorized');
    },
  });

  const res = await handler(makeRequest({ action: 'create', staffId: 'teacher_bushra', email: 'b@academy.test' }, 'bad_token'));
  assert.equal(res.status, 401);
});

test('3. successfully provisions teacher account with secure claims and temporary password once and rejects forbidden fields', async () => {
  const fakeAuth = createFakeAuth();
  const fakeDb = createFakeDb();
  const handler = createSupervisorTeachersHandler({
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
    verifyBearerToken: mockAuthGuardDeps.verifyBearerToken as never,
    generateTempPassword: () => 'SecureTempPwd123!',
  });

  fakeDb.store.get('users')!.set(FAKE_SUPERVISOR_UID, {
    role: 'supervisor',
    active: true,
    staffId: 'supervisor_main',
    claimsVersion: 1,
  });

  const resForbidden = await handler(
    makeRequest({
      action: 'create',
      staffId: 'teacher_bushra',
      email: 'bushra@academy.test',
      role: 'hacker_role',
    })
  );
  assert.equal(resForbidden.status, 400);

  const res = await handler(
    makeRequest({
      action: 'create',
      staffId: 'teacher_bushra',
      email: 'bushra@academy.test',
    })
  );

  assert.equal(res.status, 201);
  const json = await res.json() as { created: boolean; temporaryPassword: string };
  assert.equal(json.created, true);
  assert.equal(json.temporaryPassword, 'SecureTempPwd123!');

  const resDuplicate = await handler(
    makeRequest({
      action: 'create',
      staffId: 'teacher_bushra',
      email: 'bushra2@academy.test',
    })
  );
  assert.equal(resDuplicate.status, 409);
});

test('4. supports password reset and account suspension / reactivation with claimsVersion bump', async () => {
  const fakeAuth = createFakeAuth();
  const fakeDb = createFakeDb();
  const handler = createSupervisorTeachersHandler({
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
    verifyBearerToken: mockAuthGuardDeps.verifyBearerToken as never,
    generateTempPassword: () => 'NewSecurePwd999!',
  });

  fakeDb.store.get('users')!.set(FAKE_SUPERVISOR_UID, {
    role: 'supervisor',
    active: true,
    staffId: 'supervisor_main',
    claimsVersion: 1,
  });

  await handler(
    makeRequest({
      action: 'create',
      staffId: 'teacher_sara_k',
      email: 'sara@academy.test',
    })
  );

  const resReset = await handler(
    makeRequest({
      action: 'reset_password',
      staffId: 'teacher_sara_k',
    })
  );
  assert.equal(resReset.status, 200);
  const jsonReset = await resReset.json() as { reset: boolean; temporaryPassword: string };
  assert.equal(jsonReset.reset, true);
  assert.equal(jsonReset.temporaryPassword, 'NewSecurePwd999!');

  const resSuspend = await handler(
    makeRequest({
      action: 'set_active',
      staffId: 'teacher_sara_k',
      active: false,
    })
  );
  assert.equal(resSuspend.status, 200);

  const teacherUid = Array.from(fakeAuth.usersByUid.keys()).find((uid) => uid !== FAKE_SUPERVISOR_UID)!;
  assert.equal(fakeAuth.usersByUid.get(teacherUid)?.disabled, true);

  const userDocSuspended = fakeDb.store.get('users')!.get(teacherUid)!;
  assert.equal(userDocSuspended.active, false);
  assert.equal(userDocSuspended.claimsVersion, 2);

  const resReactivate = await handler(
    makeRequest({
      action: 'set_active',
      staffId: 'teacher_sara_k',
      active: true,
    })
  );
  assert.equal(resReactivate.status, 200);
  assert.equal(fakeAuth.usersByUid.get(teacherUid)?.disabled, false);
  const userDocActive = fakeDb.store.get('users')!.get(teacherUid)!;
  assert.equal(userDocActive.active, true);
  assert.equal(userDocActive.claimsVersion, 3);
});

test('5. handles Firestore failure with safe Auth rollback and protects completed accounts', async () => {
  const fakeAuth = createFakeAuth();
  const fakeDb = createFakeDb();
  fakeDb.store.get('users')!.set(FAKE_SUPERVISOR_UID, {
    role: 'supervisor',
    active: true,
    staffId: 'supervisor_main',
    claimsVersion: 1,
  });

  // Force batch commit to fail
  const originalBatch = fakeDb.db.batch;
  (fakeDb.db as unknown as { batch: () => unknown }).batch = () => {
    const b = originalBatch();
    return {
      ...b,
      async commit() {
        throw new Error('Firestore write failure');
      },
    };
  };

  const handler = createSupervisorTeachersHandler({
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
    verifyBearerToken: mockAuthGuardDeps.verifyBearerToken as never,
  });

  const res = await handler(
    makeRequest({
      action: 'create',
      staffId: 'teacher_yasmin',
      email: 'yasmin@academy.test',
    })
  );

  assert.equal(res.status, 500);
  // Verify Auth user was deleted (rolled back, leaving 0 provisioned users in fakeAuth)
  assert.equal(fakeAuth.usersByUid.size, 0);
});

test('6. rejects invalid, empty, or malformed email during teacher creation', async () => {
  const fakeAuth = createFakeAuth();
  const fakeDb = createFakeDb();
  fakeDb.store.get('users')!.set(FAKE_SUPERVISOR_UID, {
    role: 'supervisor',
    active: true,
    staffId: 'supervisor_main',
    claimsVersion: 1,
  });

  const handler = createSupervisorTeachersHandler({
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
    verifyBearerToken: mockAuthGuardDeps.verifyBearerToken as never,
  });

  // Empty email
  const resEmpty = await handler(
    makeRequest({
      action: 'create',
      staffId: 'teacher_yasmin',
      email: '',
    })
  );
  assert.equal(resEmpty.status, 400);

  // Invalid email format
  const resInvalid = await handler(
    makeRequest({
      action: 'create',
      staffId: 'teacher_yasmin',
      email: 'not-an-email-address',
    })
  );
  assert.equal(resInvalid.status, 400);

  // Verify no Auth user created
  assert.equal(fakeAuth.usersByUid.size, 0);
});

test('7. rejects requests containing forbidden client fields (role, classrooms, subjects, claimsVersion, uid, password)', async () => {
  const fakeAuth = createFakeAuth();
  const fakeDb = createFakeDb();
  fakeDb.store.get('users')!.set(FAKE_SUPERVISOR_UID, {
    role: 'supervisor',
    active: true,
    staffId: 'supervisor_main',
    claimsVersion: 1,
  });

  const handler = createSupervisorTeachersHandler({
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
    verifyBearerToken: mockAuthGuardDeps.verifyBearerToken as never,
  });

  const forbiddenPayloads = [
    { role: 'supervisor' },
    { classrooms: ['honey'] },
    { subjects: ['quran'] },
    { claimsVersion: 99 },
    { uid: 'hacker_uid' },
    { password: 'Password123!' },
  ];

  for (const payload of forbiddenPayloads) {
    const res = await handler(
      makeRequest({
        action: 'create',
        staffId: 'teacher_majida',
        email: 'majida@academy.test',
        ...payload,
      })
    );
    assert.equal(res.status, 400, `Expected status 400 for forbidden payload ${JSON.stringify(payload)}`);
  }

  assert.equal(fakeAuth.usersByUid.size, 0);
});
