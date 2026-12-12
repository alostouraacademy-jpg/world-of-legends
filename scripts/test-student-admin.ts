/**
 * Local Admin Script: Provision & Clean Up ONE Isolated Test Student Account
 *
 * SAFETY & ISOLATION GUARANTEES:
 * - Default mode is DRY RUN (zero writes, zero deletes).
 * - Strictly locked to studentId="990001", authUid="stu_990001", classroomId="honey".
 * - Refuses any other identifier or classroom before reading or modifying anything.
 * - Reuses server-side hashStudentPin (scrypt-v1), authGuard, and supabaseStorage helpers.
 * - Never embeds a hardcoded PIN and never logs PINs, salts, hashes, or service keys.
 *
 * Usage (from project root, ONLY when explicitly authorized by the operator):
 *   npx tsx scripts/test-student-admin.ts create                  # DRY RUN
 *   npx tsx scripts/test-student-admin.ts create --execute        # LIVE WRITE (prompts for PIN or reads TEST_STUDENT_PIN)
 *   npx tsx scripts/test-student-admin.ts cleanup                 # DRY RUN
 *   npx tsx scripts/test-student-admin.ts cleanup --execute       # LIVE DELETE (strictly scoped to 990001 / stu_990001)
 */

import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminDb } from '../netlify/functions/_shared/authGuard';
import { hashStudentPin, type PinHashRecord } from '../netlify/functions/_shared/studentPin';
import {
  deleteRecordingObject,
  isSupabaseStorageConfigured,
} from '../netlify/functions/_shared/supabaseStorage';
import type { AvatarConfig } from '../src/types/academy';

export const TEST_STUDENT_ID = '990001' as const;
export const TEST_AUTH_UID = 'stu_990001' as const;
export const TEST_CLASSROOM_ID = 'honey' as const;
export const TEST_STUDENT_NAME = 'طالب اختبار تجريبي' as const;
export const TEST_RECORDING_PREFIX =
  `classrooms/${TEST_CLASSROOM_ID}/students/${TEST_STUDENT_ID}/` as const;

export const EXPECTED_STUDENT_DOC_KEYS = [
  'id',
  'authUid',
  'name',
  'classroomId',
  'avatar',
  'stars',
  'badges',
  'currentDay',
] as const;

export class TestStudentAdminError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'TestStudentAdminError';
    this.code = code;
  }
}

export interface TargetScopeInput {
  studentId?: string;
  authUid?: string;
  classroomId?: string;
}

export interface TestStudentProfileDoc {
  id: typeof TEST_STUDENT_ID;
  authUid: typeof TEST_AUTH_UID;
  name: typeof TEST_STUDENT_NAME;
  classroomId: typeof TEST_CLASSROOM_ID;
  avatar: AvatarConfig;
  stars: number;
  badges: string[];
  currentDay: number;
}

export interface TestStudentUserDoc {
  role: 'student';
  active: true;
  studentId: typeof TEST_STUDENT_ID;
  classroomId: typeof TEST_CLASSROOM_ID;
}

export interface PreparedTestStudentBundle {
  authUser: {
    uid: typeof TEST_AUTH_UID;
    displayName: typeof TEST_STUDENT_NAME;
    disabled: false;
    customClaims: {
      role: 'student';
      studentId: typeof TEST_STUDENT_ID;
      classroomId: typeof TEST_CLASSROOM_ID;
    };
  };
  studentDoc: TestStudentProfileDoc;
  userDoc: TestStudentUserDoc;
  secretDoc: PinHashRecord;
}

export interface AdminScriptDeps {
  getDb?: () => Firestore;
  getAuth?: () => Auth;
  hashPin?: (pin: string) => PinHashRecord;
  isSupabaseConfigured?: () => boolean;
  deleteSupabaseObject?: (params: {
    objectPath: string;
  }) => Promise<{ bucket: string; objectPath: string; deleted: boolean }>;
  promptPin?: () => Promise<string>;
}

export interface CreateTestStudentOptions {
  execute?: boolean;
  pin?: string;
  target?: TargetScopeInput;
}

export interface CreateTestStudentResult {
  mode: 'DRY_RUN' | 'EXECUTED';
  studentId: typeof TEST_STUDENT_ID;
  authUid: typeof TEST_AUTH_UID;
  classroomId: typeof TEST_CLASSROOM_ID;
  conflictsFound: string[];
  plannedDocuments: string[];
  createdAuthUser: boolean;
  writtenDocuments: string[];
}

export interface CleanupTestStudentOptions {
  execute?: boolean;
  target?: TargetScopeInput;
}

export interface CleanupTestStudentResult {
  mode: 'DRY_RUN' | 'EXECUTED';
  studentId: typeof TEST_STUDENT_ID;
  authUid: typeof TEST_AUTH_UID;
  matchedDocuments: string[];
  matchedRecordings: string[];
  matchedAuthUser: boolean;
  deletedDocuments: string[];
  deletedRecordings: string[];
  deletedAuthUser: boolean;
  skippedItems: string[];
}

export function assertAllowedTestTarget(target?: TargetScopeInput): void {
  if (!target) return;

  if (
    target.studentId !== undefined &&
    target.studentId !== TEST_STUDENT_ID
  ) {
    throw new TestStudentAdminError(
      'FORBIDDEN_STUDENT_ID',
      `مرفوض: السكربت مقصور حصريًا على studentId="${TEST_STUDENT_ID}" فقط.`
    );
  }

  if (target.authUid !== undefined && target.authUid !== TEST_AUTH_UID) {
    throw new TestStudentAdminError(
      'FORBIDDEN_AUTH_UID',
      `مرفوض: السكربت مقصور حصريًا على authUid="${TEST_AUTH_UID}" فقط.`
    );
  }

  if (
    target.classroomId !== undefined &&
    target.classroomId !== TEST_CLASSROOM_ID
  ) {
    throw new TestStudentAdminError(
      'FORBIDDEN_CLASSROOM_ID',
      `مرفوض: السكربت مقصور حصريًا على classroomId="${TEST_CLASSROOM_ID}" فقط.`
    );
  }
}

export function assertValidTestPin(rawPin: unknown): string {
  if (typeof rawPin !== 'string') {
    throw new TestStudentAdminError(
      'MISSING_PIN',
      'يجب تمرير رمز سري مكوّن من 4 أرقام عبر الإدخال التفاعلي الآمن أو المتغير TEST_STUDENT_PIN.'
    );
  }
  const cleanPin = rawPin.trim();
  if (!/^\d{4}$/.test(cleanPin)) {
    throw new TestStudentAdminError(
      'INVALID_PIN',
      'الرمز السري يجب أن يتكوّن من 4 أرقام فقط.'
    );
  }
  return cleanPin;
}

export function isAllowedTestRecordingPath(rawPath: unknown): rawPath is string {
  if (typeof rawPath !== 'string') return false;
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.includes('..') || trimmed.includes('\\')) {
    return false;
  }
  return trimmed.startsWith(TEST_RECORDING_PREFIX);
}

export function buildTestStudentDocuments(
  pin: string,
  hashPinFn: (pin: string) => PinHashRecord = hashStudentPin
): PreparedTestStudentBundle {
  const cleanPin = assertValidTestPin(pin);
  const secretDoc = hashPinFn(cleanPin);

  if (secretDoc.algorithm !== 'scrypt-v1' || !secretDoc.salt || !secretDoc.pinHash) {
    throw new TestStudentAdminError(
      'INVALID_PIN_HASH',
      'فشل توليد تجزئة scrypt-v1 صالحة للرمز السري.'
    );
  }

  const studentDoc: TestStudentProfileDoc = {
    id: TEST_STUDENT_ID,
    authUid: TEST_AUTH_UID,
    name: TEST_STUDENT_NAME,
    classroomId: TEST_CLASSROOM_ID,
    avatar: {
      gender: 'boy',
      outfitColor: '#2563EB',
      hairColor: '#27272A',
      headwearColor: '#F59E0B',
      backpackColor: '#F97316',
    },
    stars: 0,
    badges: [],
    currentDay: 1,
  };

  // Enforce exact 8-key schema compatibility with firestore.rules isValidStudentSafeUpdate
  const actualKeys = Object.keys(studentDoc).sort();
  const expectedKeys = [...EXPECTED_STUDENT_DOC_KEYS].sort();
  if (JSON.stringify(actualKeys) !== JSON.stringify(expectedKeys)) {
    throw new TestStudentAdminError(
      'SCHEMA_MISMATCH',
      'هيكل وثيقة الطالب لا يطابق الحقول الثمانية المعتمدة في firestore.rules.'
    );
  }

  const userDoc: TestStudentUserDoc = {
    role: 'student',
    active: true,
    studentId: TEST_STUDENT_ID,
    classroomId: TEST_CLASSROOM_ID,
  };

  return {
    authUser: {
      uid: TEST_AUTH_UID,
      displayName: TEST_STUDENT_NAME,
      disabled: false,
      customClaims: {
        role: 'student',
        studentId: TEST_STUDENT_ID,
        classroomId: TEST_CLASSROOM_ID,
      },
    },
    studentDoc,
    userDoc,
    secretDoc,
  };
}

function isAuthUserNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  return code === 'auth/user-not-found';
}

export async function provisionTestStudent(
  options: CreateTestStudentOptions = {},
  deps: AdminScriptDeps = {}
): Promise<CreateTestStudentResult> {
  assertAllowedTestTarget(options.target);
  const execute = options.execute === true;

  const db = (deps.getDb ?? getAdminDb)();
  const auth = (deps.getAuth ?? getAdminAuth)();
  const hashPinFn = deps.hashPin ?? hashStudentPin;

  const studentRef = db.collection('students').doc(TEST_STUDENT_ID);
  const userRef = db.collection('users').doc(TEST_AUTH_UID);
  const secretRef = db.collection('authSecrets').doc(TEST_AUTH_UID);
  const existingSubmissionsQuery = db
    .collection('submissions')
    .where('studentId', '==', TEST_STUDENT_ID)
    .limit(1);

  const [studentSnap, userSnap, secretSnap, subSnap, authCheck] = await Promise.all([
    studentRef.get(),
    userRef.get(),
    secretRef.get(),
    existingSubmissionsQuery.get(),
    auth
      .getUser(TEST_AUTH_UID)
      .then((u) => ({ exists: true as const, uid: u.uid }))
      .catch((err) => {
        if (isAuthUserNotFoundError(err)) {
          return { exists: false as const };
        }
        throw err;
      }),
  ]);

  const conflictsFound: string[] = [];
  if (authCheck.exists) conflictsFound.push(`auth:${TEST_AUTH_UID}`);
  if (studentSnap.exists) conflictsFound.push(`students/${TEST_STUDENT_ID}`);
  if (userSnap.exists) conflictsFound.push(`users/${TEST_AUTH_UID}`);
  if (secretSnap.exists) conflictsFound.push(`authSecrets/${TEST_AUTH_UID}`);
  if (!subSnap.empty) conflictsFound.push(`submissions:${TEST_STUDENT_ID}_*`);

  if (conflictsFound.length > 0) {
    throw new TestStudentAdminError(
      'CONFLICT_EXISTS',
      `توقّف آمن: توجد سجلات قائمة مسبقًا لمعرّف الاختبار (${conflictsFound.join(', ')})، ولم يتم إجراء أي تعديل.`
    );
  }

  const plannedDocuments = [
    `students/${TEST_STUDENT_ID}`,
    `users/${TEST_AUTH_UID}`,
    `authSecrets/${TEST_AUTH_UID}`,
  ];

  if (!execute) {
    // In DRY RUN mode, validate PIN format only if provided, without any writes.
    if (options.pin !== undefined) {
      assertValidTestPin(options.pin);
    }
    return {
      mode: 'DRY_RUN',
      studentId: TEST_STUDENT_ID,
      authUid: TEST_AUTH_UID,
      classroomId: TEST_CLASSROOM_ID,
      conflictsFound: [],
      plannedDocuments,
      createdAuthUser: false,
      writtenDocuments: [],
    };
  }

  const rawPin =
    options.pin !== undefined
      ? options.pin
      : deps.promptPin
      ? await deps.promptPin()
      : undefined;

  const bundle = buildTestStudentDocuments(
    assertValidTestPin(rawPin),
    hashPinFn
  );

  // Create Firebase Auth user first; roll back immediately if Firestore batch fails.
  await auth.createUser({
    uid: bundle.authUser.uid,
    displayName: bundle.authUser.displayName,
    disabled: bundle.authUser.disabled,
  });

  try {
    await auth.setCustomUserClaims(
      bundle.authUser.uid,
      bundle.authUser.customClaims
    );

    const batch = db.batch();
    batch.create(studentRef, bundle.studentDoc);
    batch.create(userRef, bundle.userDoc);
    batch.create(secretRef, bundle.secretDoc);
    await batch.commit();
  } catch (err) {
    await auth.deleteUser(bundle.authUser.uid).catch(() => undefined);
    throw err;
  }

  return {
    mode: 'EXECUTED',
    studentId: TEST_STUDENT_ID,
    authUid: TEST_AUTH_UID,
    classroomId: TEST_CLASSROOM_ID,
    conflictsFound: [],
    plannedDocuments,
    createdAuthUser: true,
    writtenDocuments: plannedDocuments,
  };
}

export async function cleanupTestStudent(
  options: CleanupTestStudentOptions = {},
  deps: AdminScriptDeps = {}
): Promise<CleanupTestStudentResult> {
  assertAllowedTestTarget(options.target);
  const execute = options.execute === true;

  const db = (deps.getDb ?? getAdminDb)();
  const auth = (deps.getAuth ?? getAdminAuth)();
  const checkSupabase = deps.isSupabaseConfigured ?? isSupabaseStorageConfigured;
  const deleteSupabase = deps.deleteSupabaseObject ?? deleteRecordingObject;

  const studentRef = db.collection('students').doc(TEST_STUDENT_ID);
  const userRef = db.collection('users').doc(TEST_AUTH_UID);
  const secretRef = db.collection('authSecrets').doc(TEST_AUTH_UID);
  const attemptRef = db.collection('authAttempts').doc(TEST_AUTH_UID);

  const [
    studentSnap,
    userSnap,
    secretSnap,
    attemptSnap,
    submissionsSnap,
    auditSnap,
    authUser,
  ] = await Promise.all([
    studentRef.get(),
    userRef.get(),
    secretRef.get(),
    attemptRef.get(),
    db.collection('submissions').where('studentId', '==', TEST_STUDENT_ID).get(),
    db.collection('auditLogs').where('studentId', '==', TEST_STUDENT_ID).get(),
    auth
      .getUser(TEST_AUTH_UID)
      .catch((err) => {
        if (isAuthUserNotFoundError(err)) return null;
        throw err;
      }),
  ]);

  const matchedDocuments: string[] = [];
  const matchedRecordings: string[] = [];
  const skippedItems: string[] = [];
  const refsToDelete: Array<{ label: string; ref: FirebaseFirestore.DocumentReference }> = [];

  if (studentSnap.exists) {
    const data = studentSnap.data();
    if (
      studentSnap.id === TEST_STUDENT_ID &&
      data?.id === TEST_STUDENT_ID &&
      data?.authUid === TEST_AUTH_UID &&
      data?.classroomId === TEST_CLASSROOM_ID
    ) {
      matchedDocuments.push(`students/${TEST_STUDENT_ID}`);
      refsToDelete.push({ label: `students/${TEST_STUDENT_ID}`, ref: studentRef });
    } else {
      skippedItems.push(`students/${studentSnap.id}:ownership_mismatch`);
    }
  }

  if (userSnap.exists) {
    const data = userSnap.data();
    if (
      userSnap.id === TEST_AUTH_UID &&
      data?.role === 'student' &&
      data?.studentId === TEST_STUDENT_ID &&
      data?.classroomId === TEST_CLASSROOM_ID
    ) {
      matchedDocuments.push(`users/${TEST_AUTH_UID}`);
      refsToDelete.push({ label: `users/${TEST_AUTH_UID}`, ref: userRef });
    } else {
      skippedItems.push(`users/${userSnap.id}:ownership_mismatch`);
    }
  }

  if (secretSnap.exists) {
    if (secretSnap.id === TEST_AUTH_UID) {
      matchedDocuments.push(`authSecrets/${TEST_AUTH_UID}`);
      refsToDelete.push({ label: `authSecrets/${TEST_AUTH_UID}`, ref: secretRef });
    } else {
      skippedItems.push(`authSecrets/${secretSnap.id}:id_mismatch`);
    }
  }

  if (attemptSnap.exists) {
    if (attemptSnap.id === TEST_AUTH_UID) {
      matchedDocuments.push(`authAttempts/${TEST_AUTH_UID}`);
      refsToDelete.push({ label: `authAttempts/${TEST_AUTH_UID}`, ref: attemptRef });
    } else {
      skippedItems.push(`authAttempts/${attemptSnap.id}:id_mismatch`);
    }
  }

  for (const docSnap of submissionsSnap.docs) {
    const data = docSnap.data();
    if (
      docSnap.id.startsWith(`${TEST_STUDENT_ID}_`) &&
      data?.studentId === TEST_STUDENT_ID &&
      data?.authUid === TEST_AUTH_UID &&
      data?.classroomId === TEST_CLASSROOM_ID
    ) {
      const label = `submissions/${docSnap.id}`;
      matchedDocuments.push(label);
      refsToDelete.push({ label, ref: docSnap.ref });

      const meta = data?.recordingMeta as { storagePath?: unknown } | undefined;
      if (meta?.storagePath !== undefined) {
        if (isAllowedTestRecordingPath(meta.storagePath)) {
          matchedRecordings.push(meta.storagePath.trim());
        } else {
          skippedItems.push(`recording:${docSnap.id}:unexpected_path_prefix`);
        }
      }
    } else {
      skippedItems.push(`submissions/${docSnap.id}:ownership_mismatch`);
    }
  }

  for (const docSnap of auditSnap.docs) {
    const data = docSnap.data();
    if (data?.studentId === TEST_STUDENT_ID) {
      const label = `auditLogs/${docSnap.id}`;
      matchedDocuments.push(label);
      refsToDelete.push({ label, ref: docSnap.ref });
    } else {
      skippedItems.push(`auditLogs/${docSnap.id}:student_mismatch`);
    }
  }

  let matchedAuthUser = false;
  if (authUser) {
    const claimStudentId = authUser.customClaims?.studentId;
    const claimsOk =
      claimStudentId === undefined || claimStudentId === TEST_STUDENT_ID;
    if (authUser.uid === TEST_AUTH_UID && claimsOk) {
      matchedAuthUser = true;
    } else {
      skippedItems.push(`auth:${authUser.uid}:claims_mismatch`);
    }
  }

  if (!execute) {
    return {
      mode: 'DRY_RUN',
      studentId: TEST_STUDENT_ID,
      authUid: TEST_AUTH_UID,
      matchedDocuments,
      matchedRecordings,
      matchedAuthUser,
      deletedDocuments: [],
      deletedRecordings: [],
      deletedAuthUser: false,
      skippedItems,
    };
  }

  const deletedRecordings: string[] = [];
  if (matchedRecordings.length > 0) {
    if (!checkSupabase()) {
      throw new TestStudentAdminError(
        'SUPABASE_NOT_CONFIGURED',
        'توجد تسجيلات صوتية مرتبطة بالطالب التجريبي لكن إعدادات Supabase غير متوفرة لحذفها.'
      );
    }
    for (const objectPath of matchedRecordings) {
      if (!isAllowedTestRecordingPath(objectPath)) {
        skippedItems.push(`recording:${objectPath}:blocked_prefix`);
        continue;
      }
      await deleteSupabase({ objectPath });
      deletedRecordings.push(objectPath);
    }
  }

  const deletedDocuments: string[] = [];
  for (let i = 0; i < refsToDelete.length; i += 400) {
    const chunk = refsToDelete.slice(i, i + 400);
    const batch = db.batch();
    for (const item of chunk) {
      batch.delete(item.ref);
    }
    await batch.commit();
    for (const item of chunk) {
      deletedDocuments.push(item.label);
    }
  }

  let deletedAuthUser = false;
  if (matchedAuthUser) {
    await auth.deleteUser(TEST_AUTH_UID);
    deletedAuthUser = true;
  }

  return {
    mode: 'EXECUTED',
    studentId: TEST_STUDENT_ID,
    authUid: TEST_AUTH_UID,
    matchedDocuments,
    matchedRecordings,
    matchedAuthUser,
    deletedDocuments,
    deletedRecordings,
    deletedAuthUser,
    skippedItems,
  };
}

export interface ParsedCliArgs {
  command: 'create' | 'cleanup';
  execute: boolean;
  target: TargetScopeInput;
}

export function parseCliArgs(argv: string[]): ParsedCliArgs {
  if (argv.length === 0) {
    throw new TestStudentAdminError(
      'MISSING_COMMAND',
      'يجب تحديد الأمر: create أو cleanup.'
    );
  }

  const command = argv[0];
  if (command !== 'create' && command !== 'cleanup') {
    throw new TestStudentAdminError(
      'INVALID_COMMAND',
      'الأمر المسموح هو create أو cleanup فقط.'
    );
  }

  let execute = false;
  const target: TargetScopeInput = {};

  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--execute') {
      execute = true;
    } else if (arg === '--dry-run') {
      execute = false;
    } else if (arg === '--pin' || arg.startsWith('--pin=')) {
      throw new TestStudentAdminError(
        'UNSAFE_PIN_ARG',
        'ممنوع تمرير الرمز السري عبر سطر الأوامر؛ استخدم الإدخال التفاعلي المخفي أو المتغير البيئي المؤقت TEST_STUDENT_PIN.'
      );
    } else if (arg.startsWith('--student-id=')) {
      target.studentId = arg.slice('--student-id='.length).trim();
    } else if (arg.startsWith('--auth-uid=')) {
      target.authUid = arg.slice('--auth-uid='.length).trim();
    } else if (arg.startsWith('--classroom=')) {
      target.classroomId = arg.slice('--classroom='.length).trim();
    } else {
      throw new TestStudentAdminError(
        'UNKNOWN_FLAG',
        `خيار غير مدعوم: ${arg}`
      );
    }
  }

  assertAllowedTestTarget(target);

  return { command, execute, target };
}

async function promptHiddenPin(): Promise<string> {
  const envPin = process.env.TEST_STUDENT_PIN;
  if (envPin !== undefined) {
    delete process.env.TEST_STUDENT_PIN;
    return assertValidTestPin(envPin);
  }

  if (!process.stdin.isTTY) {
    throw new TestStudentAdminError(
      'NO_TTY_FOR_PIN',
      'لا تتوفر طرفية تفاعلية لإدخال الرمز السري؛ مرّر TEST_STUDENT_PIN مؤقتًا في البيئة فقط عند --execute.'
    );
  }

  return await new Promise<string>((resolve, reject) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });

    const mutableRl = rl as readline.Interface & {
      stdoutMuted?: boolean;
      _writeToOutput?: (str: string) => void;
    };
    const originalWrite = mutableRl._writeToOutput;
    mutableRl.stdoutMuted = true;
    mutableRl._writeToOutput = function (str: string) {
      if (!mutableRl.stdoutMuted && originalWrite) {
        originalWrite.call(this, str);
      }
    };

    process.stdout.write(
      `أدخل الرمز السري المكون من 4 أرقام للطالب التجريبي (${TEST_STUDENT_ID}): `
    );
    rl.question('', (answer) => {
      mutableRl.stdoutMuted = false;
      process.stdout.write('\n');
      rl.close();
      try {
        resolve(assertValidTestPin(answer));
      } catch (err) {
        reject(err);
      }
    });
  });
}

async function runCli(): Promise<void> {
  const parsed = parseCliArgs(process.argv.slice(2));

  if (parsed.command === 'create') {
    const result = await provisionTestStudent(
      {
        execute: parsed.execute,
        target: parsed.target,
      },
      {
        promptPin: promptHiddenPin,
      }
    );
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  const result = await cleanupTestStudent({
    execute: parsed.execute,
    target: parsed.target,
  });
  console.log(JSON.stringify(result, null, 2));
}

function isDirectCliExecution(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return path.resolve(entry) === path.resolve(fileURLToPath(import.meta.url));
}

if (isDirectCliExecution()) {
  runCli().catch((err) => {
    const message =
      err instanceof Error ? err.message : 'تعذر تنفيذ السكربت الإداري.';
    console.error(`[ERROR] ${message}`);
    process.exit(1);
  });
}
