import assert from 'node:assert/strict';
import test from 'node:test';
import { createBootstrapSupervisorHandler } from '../netlify/functions/bootstrap-supervisor.ts';
import { createApiClient } from '../src/services/apiClient.ts';

type StoredDoc = Record<string, unknown>;

interface FakeAuthUser {
  uid: string;
  email: string;
  displayName?: string;
  disabled?: boolean;
  emailVerified?: boolean;
  customClaims?: Record<string, unknown>;
}

function createFakeAuth(initialUsers: FakeAuthUser[] = []) {
  let seq = 1;
  let failSetClaims = false;
  let onBeforeCreateUser: ((email: string) => Promise<void>) | undefined;
  let onBeforeSetClaims: ((uid: string) => Promise<void>) | undefined;
  const usersByUid = new Map<string, FakeAuthUser>();
  const deletedUids: string[] = [];

  for (const u of initialUsers) {
    usersByUid.set(u.uid, structuredClone(u));
  }

  return {
    usersByUid,
    deletedUids,
    setFailSetClaims(val: boolean) {
      failSetClaims = val;
    },
    setOnBeforeCreateUser(fn: ((email: string) => Promise<void>) | undefined) {
      onBeforeCreateUser = fn;
    },
    setOnBeforeSetClaims(fn: ((uid: string) => Promise<void>) | undefined) {
      onBeforeSetClaims = fn;
    },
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
      async createUser(props: {
        email: string;
        password: string;
        displayName?: string;
        emailVerified?: boolean;
        disabled?: boolean;
      }) {
        if (onBeforeCreateUser) {
          await onBeforeCreateUser(props.email);
        }
        const clean = props.email.trim().toLowerCase();
        for (const u of usersByUid.values()) {
          if (u.email.toLowerCase() === clean) {
            const err = new Error('Email exists') as Error & { code?: string };
            err.code = 'auth/email-already-exists';
            throw err;
          }
        }
        const uid = `sup_uid_${seq++}`;
        const user: FakeAuthUser = {
          uid,
          email: clean,
          displayName: props.displayName,
          emailVerified: props.emailVerified,
          disabled: props.disabled,
        };
        usersByUid.set(uid, user);
        return structuredClone(user);
      },
      async setCustomUserClaims(uid: string, claims: Record<string, unknown>) {
        if (onBeforeSetClaims) {
          await onBeforeSetClaims(uid);
        }
        if (failSetClaims) {
          throw new Error('Simulated claims failure');
        }
        const user = usersByUid.get(uid);
        if (!user) {
          const err = new Error('User not found') as Error & { code?: string };
          err.code = 'auth/user-not-found';
          throw err;
        }
        user.customClaims = structuredClone(claims);
      },
      async deleteUser(uid: string) {
        deletedUids.push(uid);
        usersByUid.delete(uid);
      },
    },
  };
}

/**
 * Isolated in-memory Firestore simulator with optimistic version tracking,
 * transaction conflict detection & retries, and delete-call telemetry.
 * Note: This is an isolated simulation for local testing and does NOT prove
 * live production Firestore behavior.
 */
function createFakeDb(
  initial: {
    users?: Record<string, StoredDoc>;
    systemBootstrap?: Record<string, StoredDoc>;
    auditLogs?: Record<string, StoredDoc>;
  } = {},
  options: {
    yieldInsideTransaction?: boolean;
    maxTxAttempts?: number;
  } = {}
) {
  let autoId = 1;
  let failBatchCommit = false;
  let transactionConflicts = 0;
  const txDeleteCalls: Array<{ colName: string; docId: string }> = [];

  const store = new Map<string, Map<string, StoredDoc>>([
    ['users', new Map(Object.entries(structuredClone(initial.users ?? {})))],
    [
      'systemBootstrap',
      new Map(Object.entries(structuredClone(initial.systemBootstrap ?? {}))),
    ],
    [
      'auditLogs',
      new Map(Object.entries(structuredClone(initial.auditLogs ?? {}))),
    ],
  ]);

  const docVersions = new Map<string, number>();
  const colVersions = new Map<string, number>();

  const docKey = (colName: string, docId: string) => `${colName}/${docId}`;
  const getDocVer = (colName: string, docId: string) =>
    docVersions.get(docKey(colName, docId)) ?? 0;
  const getColVer = (colName: string) => colVersions.get(colName) ?? 0;

  const bumpDocAndColVersion = (colName: string, docId: string) => {
    docVersions.set(docKey(colName, docId), getDocVer(colName, docId) + 1);
    colVersions.set(colName, getColVer(colName) + 1);
  };

  for (const [colName, docs] of store.entries()) {
    if (docs.size > 0) {
      colVersions.set(colName, 1);
      for (const docId of docs.keys()) {
        docVersions.set(docKey(colName, docId), 1);
      }
    }
  }

  const makeDocRef = (colName: string, docId: string) => ({
    __kind: 'doc' as const,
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
    async delete() {
      store.get(colName)?.delete(docId);
      bumpDocAndColVersion(colName, docId);
    },
  });

  const makeQuery = (colName: string, field: string, val: unknown, lim: number) => ({
    __kind: 'query' as const,
    __colName: colName,
    async get() {
      const col = store.get(colName) ?? new Map<string, StoredDoc>();
      const matches: Array<{ id: string; data: () => StoredDoc }> = [];
      for (const [id, data] of col.entries()) {
        if (data[field] === val) {
          matches.push({ id, data: () => structuredClone(data) });
          if (matches.length >= lim) break;
        }
      }
      return {
        empty: matches.length === 0,
        docs: matches,
      };
    },
  });

  const maxAttempts = options.maxTxAttempts ?? 5;

  const db = {
    collection(colName: string) {
      return {
        doc(docId?: string) {
          return makeDocRef(colName, docId ?? `auto_${autoId++}`);
        },
        where(field: string, _op: string, val: unknown) {
          return {
            limit(lim: number) {
              return makeQuery(colName, field, val, lim);
            },
          };
        },
      };
    },
    async runTransaction<T>(
      fn: (tx: {
        get: (
          target: ReturnType<typeof makeDocRef> | ReturnType<typeof makeQuery>
        ) => Promise<unknown>;
        set: (target: ReturnType<typeof makeDocRef>, data: StoredDoc) => void;
        delete: (target: ReturnType<typeof makeDocRef>) => void;
      }) => Promise<T>
    ): Promise<T> {
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const readDocVersions = new Map<string, number>();
        const readColVersions = new Map<string, number>();
        const writes: Array<() => void> = [];

        const tx = {
          async get(
            target: ReturnType<typeof makeDocRef> | ReturnType<typeof makeQuery>
          ) {
            if (target.__kind === 'doc') {
              const key = docKey(target.__colName, target.__docId);
              if (!readDocVersions.has(key)) {
                readDocVersions.set(
                  key,
                  getDocVer(target.__colName, target.__docId)
                );
              }
            } else {
              if (!readColVersions.has(target.__colName)) {
                readColVersions.set(
                  target.__colName,
                  getColVer(target.__colName)
                );
              }
            }
            if (options.yieldInsideTransaction) {
              await Promise.resolve();
            }
            return target.get();
          },
          set(target: ReturnType<typeof makeDocRef>, data: StoredDoc) {
            writes.push(() => {
              if (!store.has(target.__colName)) {
                store.set(target.__colName, new Map());
              }
              store
                .get(target.__colName)!
                .set(target.__docId, structuredClone(data));
              bumpDocAndColVersion(target.__colName, target.__docId);
            });
          },
          delete(target: ReturnType<typeof makeDocRef>) {
            writes.push(() => {
              txDeleteCalls.push({
                colName: target.__colName,
                docId: target.__docId,
              });
              store.get(target.__colName)?.delete(target.__docId);
              bumpDocAndColVersion(target.__colName, target.__docId);
            });
          },
        };

        const result = await fn(tx);

        if (options.yieldInsideTransaction) {
          await Promise.resolve();
        }

        let hasConflict = false;
        for (const [key, expectedVer] of readDocVersions.entries()) {
          if ((docVersions.get(key) ?? 0) !== expectedVer) {
            hasConflict = true;
            break;
          }
        }
        if (!hasConflict) {
          for (const [colName, expectedVer] of readColVersions.entries()) {
            if (getColVer(colName) !== expectedVer) {
              hasConflict = true;
              break;
            }
          }
        }

        if (hasConflict) {
          transactionConflicts++;
          if (attempt === maxAttempts) {
            const abortErr = new Error('Transaction aborted due to conflict') as Error & {
              code?: number;
            };
            abortErr.code = 10;
            throw abortErr;
          }
          continue;
        }

        for (const w of writes) w();
        return result;
      }

      throw new Error('Unreachable transaction loop exit');
    },
    batch() {
      const ops: Array<{
        type: 'create' | 'set';
        colName: string;
        docId: string;
        data: StoredDoc;
      }> = [];
      return {
        create(ref: ReturnType<typeof makeDocRef>, data: StoredDoc) {
          ops.push({
            type: 'create',
            colName: ref.__colName,
            docId: ref.__docId,
            data: structuredClone(data),
          });
        },
        set(ref: ReturnType<typeof makeDocRef>, data: StoredDoc) {
          ops.push({
            type: 'set',
            colName: ref.__colName,
            docId: ref.__docId,
            data: structuredClone(data),
          });
        },
        async commit() {
          if (failBatchCommit) {
            throw new Error('Simulated Firestore batch failure');
          }
          for (const op of ops) {
            if (op.type === 'create' && store.get(op.colName)?.has(op.docId)) {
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
            bumpDocAndColVersion(op.colName, op.docId);
          }
        },
      };
    },
  };

  return {
    store,
    db,
    txDeleteCalls,
    getTransactionConflicts: () => transactionConflicts,
    setLockUnsafeForTest(doc: StoredDoc) {
      if (!store.has('systemBootstrap')) {
        store.set('systemBootstrap', new Map());
      }
      store.get('systemBootstrap')!.set('supervisor', structuredClone(doc));
      bumpDocAndColVersion('systemBootstrap', 'supervisor');
    },
    setFailBatchCommit(val: boolean) {
      failBatchCommit = val;
    },
  };
}

function makeRequest(body: unknown): Request {
  return new Request('https://example.test/api/bootstrap-supervisor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const VALID_BOOTSTRAP_SECRET = 'SupBootstrap_TestSecret_987654321';
const VALID_PASSWORD = 'StrongTestPassword!2026';

test('1. rejects bootstrap with 403 when ENABLE_SUPERVISOR_BOOTSTRAP is disabled or missing', async () => {
  for (const flag of [undefined, '', 'false', '0']) {
    const fakeAuth = createFakeAuth();
    const fakeDb = createFakeDb();
    const handler = createBootstrapSupervisorHandler({
      getAdminAuth: () => fakeAuth.auth as never,
      getAdminDb: () => fakeDb.db as never,
      getEnv: () => ({
        ENABLE_SUPERVISOR_BOOTSTRAP: flag,
        SUPERVISOR_BOOTSTRAP_SECRET: VALID_BOOTSTRAP_SECRET,
      }),
    });

    const res = await handler(
      makeRequest({
        name: 'المشرفة العامة',
        email: 'owner@academy.test',
        password: VALID_PASSWORD,
        bootstrapSecret: VALID_BOOTSTRAP_SECRET,
      })
    );
    assert.equal(res.status, 403);
    assert.equal(fakeAuth.usersByUid.size, 0);
  }
});

test('2. rejects with 503 when server SUPERVISOR_BOOTSTRAP_SECRET is missing or < 16 chars', async () => {
  for (const secret of [undefined, '', 'short-secret']) {
    const fakeAuth = createFakeAuth();
    const fakeDb = createFakeDb();
    const handler = createBootstrapSupervisorHandler({
      getAdminAuth: () => fakeAuth.auth as never,
      getAdminDb: () => fakeDb.db as never,
      getEnv: () => ({
        ENABLE_SUPERVISOR_BOOTSTRAP: 'true',
        SUPERVISOR_BOOTSTRAP_SECRET: secret,
      }),
    });

    const res = await handler(
      makeRequest({
        name: 'المشرفة العامة',
        email: 'owner@academy.test',
        password: VALID_PASSWORD,
        bootstrapSecret: VALID_BOOTSTRAP_SECRET,
      })
    );
    assert.equal(res.status, 503);
    assert.equal(fakeAuth.usersByUid.size, 0);
  }
});

test('3. rejects wrong bootstrapSecret and unauthorized email with 403', async () => {
  const fakeAuth = createFakeAuth();
  const fakeDb = createFakeDb();
  const handler = createBootstrapSupervisorHandler({
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
    getEnv: () => ({
      ENABLE_SUPERVISOR_BOOTSTRAP: 'true',
      SUPERVISOR_BOOTSTRAP_SECRET: VALID_BOOTSTRAP_SECRET,
      SUPERVISOR_BOOTSTRAP_EMAIL: 'owner@academy.test',
    }),
  });

  const wrongSecretRes = await handler(
    makeRequest({
      name: 'المشرفة العامة',
      email: 'owner@academy.test',
      password: VALID_PASSWORD,
      bootstrapSecret: 'WrongSecretValue_123456789',
    })
  );
  assert.equal(wrongSecretRes.status, 403);

  const wrongEmailRes = await handler(
    makeRequest({
      name: 'شخص غير مخول',
      email: 'attacker@academy.test',
      password: VALID_PASSWORD,
      bootstrapSecret: VALID_BOOTSTRAP_SECRET,
    })
  );
  assert.equal(wrongEmailRes.status, 403);
  assert.equal(fakeAuth.usersByUid.size, 0);
});

test('4. rejects forbidden client fields and weak/invalid inputs with 400', async () => {
  const fakeAuth = createFakeAuth();
  const fakeDb = createFakeDb();
  const handler = createBootstrapSupervisorHandler({
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
    getEnv: () => ({
      ENABLE_SUPERVISOR_BOOTSTRAP: 'true',
      SUPERVISOR_BOOTSTRAP_SECRET: VALID_BOOTSTRAP_SECRET,
    }),
  });

  const invalidPayloads: Record<string, unknown>[] = [
    { name: 'المشرفة', email: 'owner@academy.test', password: VALID_PASSWORD, bootstrapSecret: VALID_BOOTSTRAP_SECRET, role: 'supervisor' },
    { name: 'المشرفة', email: 'owner@academy.test', password: VALID_PASSWORD, bootstrapSecret: VALID_BOOTSTRAP_SECRET, staffId: 'custom' },
    { name: 'المشرفة', email: 'owner@academy.test', password: VALID_PASSWORD, bootstrapSecret: VALID_BOOTSTRAP_SECRET, claimsVersion: 9 },
    { name: 'المشرفة', email: 'owner@academy.test', password: VALID_PASSWORD, bootstrapSecret: VALID_BOOTSTRAP_SECRET, active: true },
    { name: '', email: 'owner@academy.test', password: VALID_PASSWORD, bootstrapSecret: VALID_BOOTSTRAP_SECRET },
    { name: 'المشرفة', email: 'not-an-email', password: VALID_PASSWORD, bootstrapSecret: VALID_BOOTSTRAP_SECRET },
    { name: 'المشرفة', email: 'owner@academy.test', password: 'short', bootstrapSecret: VALID_BOOTSTRAP_SECRET },
    { name: 'المشرفة', email: 'owner@academy.test', password: 'onlyletterslongpassword', bootstrapSecret: VALID_BOOTSTRAP_SECRET },
  ];

  for (const payload of invalidPayloads) {
    const res = await handler(makeRequest(payload));
    assert.equal(res.status, 400, `Expected 400 for ${JSON.stringify(payload)}`);
  }
  assert.equal(fakeAuth.usersByUid.size, 0);
});

test('5. provisions first supervisor cleanly with customClaims, users/{uid}, atomic lock, and zero leaked secrets', async () => {
  const fakeAuth = createFakeAuth();
  const fakeDb = createFakeDb();
  const handler = createBootstrapSupervisorHandler({
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
    getEnv: () => ({
      ENABLE_SUPERVISOR_BOOTSTRAP: 'true',
      SUPERVISOR_BOOTSTRAP_SECRET: VALID_BOOTSTRAP_SECRET,
      SUPERVISOR_BOOTSTRAP_EMAIL: 'Owner@Academy.Test',
    }),
  });

  const res = await handler(
    makeRequest({
      name: '  أ. رقية المشرفة  ',
      email: '  owner@academy.test ',
      password: VALID_PASSWORD,
      bootstrapSecret: VALID_BOOTSTRAP_SECRET,
    })
  );

  assert.equal(res.status, 201);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.equal(res.headers.get('Pragma'), 'no-cache');

  const rawText = await res.text();
  assert.equal(rawText.includes(VALID_PASSWORD), false);
  assert.equal(rawText.includes(VALID_BOOTSTRAP_SECRET), false);

  const json = JSON.parse(rawText) as {
    created: boolean;
    supervisor: {
      uid: string;
      email: string;
      name: string;
      role: string;
      staffId: string;
      claimsVersion: number;
    };
  };

  assert.equal(json.created, true);
  assert.equal(json.supervisor.email, 'owner@academy.test');
  assert.equal(json.supervisor.name, 'أ. رقية المشرفة');
  assert.equal(json.supervisor.role, 'supervisor');
  assert.equal(json.supervisor.staffId, 'supervisor_main');
  assert.equal(json.supervisor.claimsVersion, 1);

  const authUser = fakeAuth.usersByUid.get(json.supervisor.uid)!;
  assert.ok(authUser);
  assert.equal(authUser.emailVerified, true);
  assert.equal(authUser.disabled, false);
  assert.deepEqual(authUser.customClaims, {
    role: 'supervisor',
    staffId: 'supervisor_main',
    claimsVersion: 1,
  });

  const userDoc = fakeDb.store.get('users')!.get(json.supervisor.uid)!;
  assert.equal(userDoc.role, 'supervisor');
  assert.equal(userDoc.active, true);
  assert.equal(userDoc.staffId, 'supervisor_main');
  assert.equal(userDoc.claimsVersion, 1);

  const lockDoc = fakeDb.store.get('systemBootstrap')!.get('supervisor')!;
  assert.equal(lockDoc.status, 'completed');
  assert.equal(lockDoc.bootstrapped, true);
  assert.equal(lockDoc.supervisorUid, json.supervisor.uid);

  const audits = Array.from(fakeDb.store.get('auditLogs')!.values());
  assert.equal(audits.length, 1);
  const auditText = JSON.stringify(audits[0]);
  assert.equal(audits[0].action, 'supervisor_bootstrapped');
  assert.equal(auditText.includes(VALID_PASSWORD), false);
  assert.equal(auditText.includes(VALID_BOOTSTRAP_SECRET), false);

  // Second attempt MUST be rejected with 409 (one-time lock)
  const secondRes = await handler(
    makeRequest({
      name: 'محاولة ثانية',
      email: 'owner@academy.test',
      password: VALID_PASSWORD,
      bootstrapSecret: VALID_BOOTSTRAP_SECRET,
    })
  );
  assert.equal(secondRes.status, 409);
  assert.equal(fakeAuth.usersByUid.size, 1);
});

test('6. blocks bootstrap with 409 if an existing supervisor doc exists in Firestore even without lock doc', async () => {
  const fakeAuth = createFakeAuth();
  const fakeDb = createFakeDb({
    users: {
      existing_sup: {
        role: 'supervisor',
        active: true,
        staffId: 'supervisor_legacy',
        claimsVersion: 1,
      },
    },
  });

  const handler = createBootstrapSupervisorHandler({
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
    getEnv: () => ({
      ENABLE_SUPERVISOR_BOOTSTRAP: 'true',
      SUPERVISOR_BOOTSTRAP_SECRET: VALID_BOOTSTRAP_SECRET,
    }),
  });

  const res = await handler(
    makeRequest({
      name: 'مشرفة جديدة',
      email: 'new@academy.test',
      password: VALID_PASSWORD,
      bootstrapSecret: VALID_BOOTSTRAP_SECRET,
    })
  );
  assert.equal(res.status, 409);
  assert.equal(fakeAuth.usersByUid.size, 0);
});

test('7. rolls back Auth user and clears in_progress lock when batch commit or claims fail', async () => {
  // Case A: batch commit failure
  const fakeAuthA = createFakeAuth();
  const fakeDbA = createFakeDb();
  fakeDbA.setFailBatchCommit(true);

  const handlerA = createBootstrapSupervisorHandler({
    getAdminAuth: () => fakeAuthA.auth as never,
    getAdminDb: () => fakeDbA.db as never,
    getEnv: () => ({
      ENABLE_SUPERVISOR_BOOTSTRAP: 'true',
      SUPERVISOR_BOOTSTRAP_SECRET: VALID_BOOTSTRAP_SECRET,
    }),
  });

  const resA = await handlerA(
    makeRequest({
      name: 'اختبار تراجع',
      email: 'rollback@academy.test',
      password: VALID_PASSWORD,
      bootstrapSecret: VALID_BOOTSTRAP_SECRET,
    })
  );
  const textA = await resA.text();
  assert.equal(resA.status, 500);
  assert.equal(fakeAuthA.deletedUids.length, 1);
  assert.equal(fakeAuthA.usersByUid.size, 0);
  assert.equal(fakeDbA.store.get('systemBootstrap')!.has('supervisor'), false);
  assert.equal(textA.includes(VALID_PASSWORD), false);
  assert.equal(textA.includes(VALID_BOOTSTRAP_SECRET), false);

  // Case B: claims failure
  const fakeAuthB = createFakeAuth();
  fakeAuthB.setFailSetClaims(true);
  const fakeDbB = createFakeDb();

  const handlerB = createBootstrapSupervisorHandler({
    getAdminAuth: () => fakeAuthB.auth as never,
    getAdminDb: () => fakeDbB.db as never,
    getEnv: () => ({
      ENABLE_SUPERVISOR_BOOTSTRAP: 'true',
      SUPERVISOR_BOOTSTRAP_SECRET: VALID_BOOTSTRAP_SECRET,
    }),
  });

  const resB = await handlerB(
    makeRequest({
      name: 'اختبار صلاحيات',
      email: 'rollback2@academy.test',
      password: VALID_PASSWORD,
      bootstrapSecret: VALID_BOOTSTRAP_SECRET,
    })
  );
  assert.equal(resB.status, 500);
  assert.equal(fakeAuthB.deletedUids.length, 1);
  assert.equal(fakeAuthB.usersByUid.size, 0);
  assert.equal(fakeDbB.store.get('systemBootstrap')!.has('supervisor'), false);
});

test('8. apiClient.bootstrapFirstSupervisor posts cleanly to /api/bootstrap-supervisor without auth header', async () => {
  let capturedUrl = '';
  let capturedAuthHeader: string | null = null;
  let capturedBody = '';

  const client = createApiClient({
    baseUrl: '/api',
    fetchImpl: async (input, init) => {
      capturedUrl = String(input);
      const headers = new Headers(init?.headers);
      capturedAuthHeader = headers.get('Authorization');
      capturedBody = String(init?.body ?? '');
      return new Response(
        JSON.stringify({
          created: true,
          supervisor: {
            uid: 'sup_1',
            email: 'owner@academy.test',
            name: 'أ. رقية',
            role: 'supervisor',
            staffId: 'supervisor_main',
            claimsVersion: 1,
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });

  const res = await client.bootstrapFirstSupervisor({
    name: '  أ. رقية  ',
    email: ' owner@academy.test ',
    password: VALID_PASSWORD,
    bootstrapSecret: ` ${VALID_BOOTSTRAP_SECRET} `,
  });

  assert.equal(capturedUrl, '/api/bootstrap-supervisor');
  assert.equal(capturedAuthHeader, null);
  assert.deepEqual(JSON.parse(capturedBody), {
    name: 'أ. رقية',
    email: 'owner@academy.test',
    password: VALID_PASSWORD,
    bootstrapSecret: VALID_BOOTSTRAP_SECRET,
  });
  assert.equal(res.created, true);
  assert.equal(res.supervisor.role, 'supervisor');
});

test('9. [isolated simulation] Promise.all concurrent bootstrap requests allow only one lock reservation & creation and reject the second with 409', async () => {
  const fakeAuth = createFakeAuth();
  fakeAuth.setOnBeforeCreateUser(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  const fakeDb = createFakeDb({}, { yieldInsideTransaction: true, maxTxAttempts: 5 });
  let attemptSeq = 1;

  const handler = createBootstrapSupervisorHandler({
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
    generateAttemptId: () => `attempt_${attemptSeq++}`,
    getEnv: () => ({
      ENABLE_SUPERVISOR_BOOTSTRAP: 'true',
      SUPERVISOR_BOOTSTRAP_SECRET: VALID_BOOTSTRAP_SECRET,
      SUPERVISOR_BOOTSTRAP_EMAIL: 'owner@academy.test',
    }),
  });

  const [res1, res2] = await Promise.all([
    handler(
      makeRequest({
        name: 'المشرفة الأولى',
        email: 'owner@academy.test',
        password: VALID_PASSWORD,
        bootstrapSecret: VALID_BOOTSTRAP_SECRET,
      })
    ),
    handler(
      makeRequest({
        name: 'المشرفة الثانية المتزامنة',
        email: 'owner@academy.test',
        password: VALID_PASSWORD,
        bootstrapSecret: VALID_BOOTSTRAP_SECRET,
      })
    ),
  ]);

  const statuses = [res1.status, res2.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [201, 409]);

  // Optimistic transaction conflict occurred and retried before rejecting loser
  assert.ok(fakeDb.getTransactionConflicts() >= 1);

  // Only a single Auth user and single supervisor doc exist
  assert.equal(fakeAuth.usersByUid.size, 1);
  assert.equal(fakeAuth.deletedUids.length, 0);
  assert.equal(fakeDb.store.get('users')!.size, 1);

  // Lock remained intact and ended completed (never deleted by the losing request)
  assert.equal(fakeDb.txDeleteCalls.length, 0);
  const finalLock = fakeDb.store.get('systemBootstrap')!.get('supervisor')!;
  assert.equal(finalLock.status, 'completed');
  assert.equal(finalLock.bootstrapped, true);
});

test('10. [isolated simulation] failed attempt cannot delete another attempt lock or a completed/bootstrapped lock', async () => {
  // Case A: lock overwritten by another attempt's in_progress attemptId before rollback
  const fakeAuthA = createFakeAuth();
  fakeAuthA.setFailSetClaims(true);
  const fakeDbA = createFakeDb();
  fakeAuthA.setOnBeforeSetClaims(async () => {
    fakeDbA.setLockUnsafeForTest({
      status: 'in_progress',
      bootstrapped: false,
      attemptId: 'attempt_foreign_B',
    });
  });

  const handlerA = createBootstrapSupervisorHandler({
    getAdminAuth: () => fakeAuthA.auth as never,
    getAdminDb: () => fakeDbA.db as never,
    generateAttemptId: () => 'attempt_A',
    getEnv: () => ({
      ENABLE_SUPERVISOR_BOOTSTRAP: 'true',
      SUPERVISOR_BOOTSTRAP_SECRET: VALID_BOOTSTRAP_SECRET,
    }),
  });

  const resA = await handlerA(
    makeRequest({
      name: 'اختبار قفل آخر',
      email: 'a@academy.test',
      password: VALID_PASSWORD,
      bootstrapSecret: VALID_BOOTSTRAP_SECRET,
    })
  );

  assert.equal(resA.status, 500);
  assert.equal(fakeAuthA.deletedUids.length, 1);
  assert.equal(fakeDbA.txDeleteCalls.length, 0);
  const preservedForeignLock = fakeDbA.store.get('systemBootstrap')!.get('supervisor')!;
  assert.equal(preservedForeignLock.attemptId, 'attempt_foreign_B');
  assert.equal(preservedForeignLock.status, 'in_progress');

  // Case B: lock is already completed/bootstrapped before rollback runs
  const fakeAuthB = createFakeAuth();
  fakeAuthB.setFailSetClaims(true);
  const fakeDbB = createFakeDb();
  fakeAuthB.setOnBeforeSetClaims(async () => {
    fakeDbB.setLockUnsafeForTest({
      status: 'completed',
      bootstrapped: true,
      attemptId: 'attempt_same_or_completed',
      supervisorUid: 'existing_sup_uid',
    });
  });

  const handlerB = createBootstrapSupervisorHandler({
    getAdminAuth: () => fakeAuthB.auth as never,
    getAdminDb: () => fakeDbB.db as never,
    generateAttemptId: () => 'attempt_same_or_completed',
    getEnv: () => ({
      ENABLE_SUPERVISOR_BOOTSTRAP: 'true',
      SUPERVISOR_BOOTSTRAP_SECRET: VALID_BOOTSTRAP_SECRET,
    }),
  });

  const resB = await handlerB(
    makeRequest({
      name: 'اختبار قفل مكتمل',
      email: 'b@academy.test',
      password: VALID_PASSWORD,
      bootstrapSecret: VALID_BOOTSTRAP_SECRET,
    })
  );

  assert.equal(resB.status, 500);
  assert.equal(fakeAuthB.deletedUids.length, 1);
  assert.equal(fakeDbB.txDeleteCalls.length, 0);
  const preservedCompletedLock = fakeDbB.store.get('systemBootstrap')!.get('supervisor')!;
  assert.equal(preservedCompletedLock.status, 'completed');
  assert.equal(preservedCompletedLock.bootstrapped, true);
  assert.equal(preservedCompletedLock.supervisorUid, 'existing_sup_uid');
});

test('11. [isolated simulation] post-batch.commit() error never deletes Auth user or completed bootstrap lock', async () => {
  const fakeAuth = createFakeAuth();
  const fakeDb = createFakeDb();

  const handler = createBootstrapSupervisorHandler({
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => fakeDb.db as never,
    generateAttemptId: () => 'attempt_committed',
    getEnv: () => ({
      ENABLE_SUPERVISOR_BOOTSTRAP: 'true',
      SUPERVISOR_BOOTSTRAP_SECRET: VALID_BOOTSTRAP_SECRET,
    }),
  });

  // Simulate an unexpected error thrown right after batch.commit() while building the 201 response
  const baseReq = makeRequest({
    name: 'المشرفة المكتملة',
    email: 'committed@academy.test',
    password: VALID_PASSWORD,
    bootstrapSecret: VALID_BOOTSTRAP_SECRET,
  });

  let originCalls = 0;
  const wrappedReq = {
    method: baseReq.method,
    text: () => baseReq.text(),
    headers: {
      get(name: string) {
        if (name.toLowerCase() === 'origin') {
          originCalls++;
          if (originCalls === 1) {
            throw new Error('Simulated post-commit response error');
          }
        }
        return baseReq.headers.get(name);
      },
    },
  } as unknown as Request;

  const res = await handler(wrappedReq);
  assert.equal(res.status, 500);

  // Because batchCommitted === true, neither Auth rollback nor lock deletion runs
  assert.equal(fakeAuth.deletedUids.length, 0);
  assert.equal(fakeAuth.usersByUid.size, 1);
  assert.equal(fakeDb.txDeleteCalls.length, 0);
  assert.equal(fakeDb.store.get('users')!.size, 1);

  const lockDoc = fakeDb.store.get('systemBootstrap')!.get('supervisor')!;
  assert.equal(lockDoc.status, 'completed');
  assert.equal(lockDoc.bootstrapped, true);
  assert.equal(lockDoc.attemptId, 'attempt_committed');
});
