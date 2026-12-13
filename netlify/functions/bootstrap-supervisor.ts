import crypto from 'node:crypto';
import type { Context } from '@netlify/functions';
import { FieldValue } from 'firebase-admin/firestore';
import {
  buildCorsHeaders,
  getAdminAuth,
  getAdminDb,
  jsonResponse,
} from './_shared/authGuard';

const MIN_BOOTSTRAP_SECRET_LEN = 16;
const MIN_PASSWORD_LEN = 10;
const MAX_PASSWORD_LEN = 128;

const FORBIDDEN_CLIENT_FIELDS = [
  'role',
  'staffId',
  'claimsVersion',
  'active',
  'customClaims',
  'uid',
  'authUid',
  'classrooms',
  'subjects',
  'stars',
  'badges',
  'bootstrapped',
  'status',
  'title',
] as const;

export interface BootstrapSupervisorDeps {
  getAdminAuth?: typeof getAdminAuth;
  getAdminDb?: typeof getAdminDb;
  getEnv?: () => NodeJS.ProcessEnv;
  generateAttemptId?: () => string;
}

class BootstrapError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function timingSafeSecretMatch(provided: string, expected: string): boolean {
  const providedDigest = crypto.createHash('sha256').update(provided).digest();
  const expectedDigest = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(providedDigest, expectedDigest);
}

function sanitizeSupervisorName(rawName: unknown): {
  valid: boolean;
  value: string;
  error?: string;
} {
  if (typeof rawName !== 'string') {
    return { valid: false, value: '', error: 'اسم المشرفة مطلوب.' };
  }
  const cleaned = rawName
    .replace(/[\x00-\x1F\x7F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length < 2 || cleaned.length > 80 || !/\p{L}/u.test(cleaned)) {
    return {
      valid: false,
      value: '',
      error: 'يجب إدخال اسم صحيح للمشرفة (من ٢ إلى ٨٠ حرفًا).',
    };
  }
  return { valid: true, value: cleaned };
}

function validateEmail(rawEmail: unknown): {
  valid: boolean;
  value: string;
  error?: string;
} {
  if (typeof rawEmail !== 'string') {
    return { valid: false, value: '', error: 'البريد الإلكتروني مطلوب.' };
  }
  const normalized = rawEmail.trim().toLowerCase();
  if (
    !normalized ||
    normalized.length > 160 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)
  ) {
    return {
      valid: false,
      value: '',
      error: 'يرجى إدخال بريد إلكتروني صحيح.',
    };
  }
  return { valid: true, value: normalized };
}

function validatePassword(rawPassword: unknown): {
  valid: boolean;
  value: string;
  error?: string;
} {
  if (typeof rawPassword !== 'string') {
    return { valid: false, value: '', error: 'كلمة المرور مطلوبة.' };
  }
  if (
    rawPassword.length < MIN_PASSWORD_LEN ||
    rawPassword.length > MAX_PASSWORD_LEN
  ) {
    return {
      valid: false,
      value: '',
      error: `كلمة المرور يجب أن تتكوّن من ${MIN_PASSWORD_LEN} إلى ${MAX_PASSWORD_LEN} خانة.`,
    };
  }
  if (!/\p{L}/u.test(rawPassword) || !/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/u.test(rawPassword)) {
    return {
      valid: false,
      value: '',
      error: 'كلمة المرور يجب أن تحتوي على أحرف وأرقام أو رموز لزيادة الأمان.',
    };
  }
  return { valid: true, value: rawPassword };
}

function isAuthUserNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  return (err as { code?: unknown }).code === 'auth/user-not-found';
}

function isAlreadyExistsError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  const message = (err as { message?: unknown }).message;
  return (
    code === 'auth/email-already-exists' ||
    code === 'auth/uid-already-exists' ||
    code === 6 ||
    code === 'already-exists' ||
    code === 'ALREADY_EXISTS' ||
    (typeof message === 'string' && message.includes('ALREADY_EXISTS'))
  );
}

export function createBootstrapSupervisorHandler(
  deps: BootstrapSupervisorDeps = {}
) {
  const resolveAuthFn = deps.getAdminAuth ?? getAdminAuth;
  const resolveDbFn = deps.getAdminDb ?? getAdminDb;
  const resolveEnvFn = deps.getEnv ?? (() => process.env);
  const generateAttemptIdFn =
    deps.generateAttemptId ?? (() => crypto.randomUUID());

  return async function handler(
    req: Request,
    _context?: Context
  ): Promise<Response> {
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: buildCorsHeaders(req),
      });
    }

    if (req.method !== 'POST') {
      return jsonResponse(req, 405, {
        error: 'طريقة الطلب غير مدعومة.',
      });
    }

    const env = resolveEnvFn();
    const bootstrapEnabled =
      String(env.ENABLE_SUPERVISOR_BOOTSTRAP ?? '')
        .trim()
        .toLowerCase() === 'true';

    if (!bootstrapEnabled) {
      return jsonResponse(req, 403, {
        error: 'تم تعطيل مسار تهيئة المشرفة على الخادم.',
      });
    }

    const expectedSecret = String(env.SUPERVISOR_BOOTSTRAP_SECRET ?? '').trim();
    if (expectedSecret.length < MIN_BOOTSTRAP_SECRET_LEN) {
      return jsonResponse(req, 503, {
        error:
          'إعدادات رمز التهيئة غير مكتملة على الخادم (يلزم ١٦ خانة فأكثر).',
      });
    }

    let rawBody: unknown;
    try {
      const rawText = await req.text();
      if (!rawText || rawText.length > 4096) {
        return jsonResponse(req, 400, { error: 'بيانات الطلب غير صالحة.' });
      }
      rawBody = JSON.parse(rawText);
    } catch {
      return jsonResponse(req, 400, { error: 'بيانات JSON غير صالحة.' });
    }

    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      return jsonResponse(req, 400, { error: 'صيغة الطلب غير صالحة.' });
    }

    const body = rawBody as Record<string, unknown>;

    for (const field of FORBIDDEN_CLIENT_FIELDS) {
      if (body[field] !== undefined) {
        return jsonResponse(req, 400, {
          error: 'لا يُسمح بإرسال حقول الصلاحيات أو الحالة من المتصفح.',
        });
      }
    }

    const providedSecret =
      typeof body.bootstrapSecret === 'string'
        ? body.bootstrapSecret.trim()
        : '';
    if (
      !providedSecret ||
      providedSecret.length > 256 ||
      !timingSafeSecretMatch(providedSecret, expectedSecret)
    ) {
      return jsonResponse(req, 403, {
        error: 'رمز التهيئة السري غير صحيح.',
      });
    }

    const nameRes = sanitizeSupervisorName(body.name);
    if (!nameRes.valid) {
      return jsonResponse(req, 400, { error: nameRes.error });
    }

    const emailRes = validateEmail(body.email);
    if (!emailRes.valid) {
      return jsonResponse(req, 400, { error: emailRes.error });
    }

    const allowedEmail = String(env.SUPERVISOR_BOOTSTRAP_EMAIL ?? '')
      .trim()
      .toLowerCase();
    if (allowedEmail && emailRes.value !== allowedEmail) {
      return jsonResponse(req, 403, {
        error: 'البريد الإلكتروني غير مطابق للبريد المصرّح به للتهيئة.',
      });
    }

    const passwordRes = validatePassword(body.password);
    if (!passwordRes.valid) {
      return jsonResponse(req, 400, { error: passwordRes.error });
    }

    const auth = resolveAuthFn();
    const db = resolveDbFn();
    const lockRef = db.collection('systemBootstrap').doc('supervisor');
    const existingSupQuery = db
      .collection('users')
      .where('role', '==', 'supervisor')
      .limit(1);

    const attemptId = generateAttemptIdFn();
    let lockReservedByThisAttempt = false;
    let batchCommitted = false;

    // Reserve single-use lock atomically before creating Auth user
    try {
      await db.runTransaction(async (tx) => {
        const [lockSnap, existingSupSnap] = await Promise.all([
          tx.get(lockRef),
          tx.get(existingSupQuery),
        ]);

        const lockData = lockSnap.exists ? lockSnap.data() : undefined;
        if (
          lockData &&
          (lockData.bootstrapped === true ||
            lockData.status === 'completed' ||
            lockData.status === 'in_progress')
        ) {
          throw new BootstrapError(
            409,
            'تمت تهيئة حساب المشرفة العامة مسبقًا. هذا المسار مخصص لمرة واحدة فقط.'
          );
        }

        if (!existingSupSnap.empty) {
          throw new BootstrapError(
            409,
            'يوجد حساب مشرفة مسجّل بالفعل في النظام. التهيئة مقفلة.'
          );
        }

        tx.set(lockRef, {
          status: 'in_progress',
          bootstrapped: false,
          attemptId,
          targetEmail: emailRes.value,
          startedAt: FieldValue.serverTimestamp(),
        });
      });
      lockReservedByThisAttempt = true;
    } catch (err) {
      if (err instanceof BootstrapError) {
        return jsonResponse(req, err.status, { error: err.message });
      }
      return jsonResponse(req, 500, {
        error: 'تعذر التحقق من حالة التهيئة في قاعدة البيانات.',
      });
    }

    let createdAuthUid: string | null = null;

    try {
      // Ensure no existing Firebase Auth user already owns this email
      let emailExists = false;
      try {
        await auth.getUserByEmail(emailRes.value);
        emailExists = true;
      } catch (err) {
        if (!isAuthUserNotFoundError(err)) {
          throw new BootstrapError(
            500,
            'تعذر التحقق من البريد الإلكتروني في نظام المصادقة.'
          );
        }
      }

      if (emailExists) {
        throw new BootstrapError(
          409,
          'يوجد مستخدم مسجّل مسبقًا بهذا البريد الإلكتروني في Firebase Auth.'
        );
      }

      const authUser = await auth.createUser({
        email: emailRes.value,
        password: passwordRes.value,
        displayName: nameRes.value,
        emailVerified: true,
        disabled: false,
      });
      createdAuthUid = authUser.uid;

      const staffId = 'supervisor_main';
      const claimsVersion = 1;

      await auth.setCustomUserClaims(createdAuthUid, {
        role: 'supervisor',
        staffId,
        claimsVersion,
      });

      const userRef = db.collection('users').doc(createdAuthUid);
      const auditRef = db.collection('auditLogs').doc();
      const batch = db.batch();

      batch.create(userRef, {
        role: 'supervisor',
        active: true,
        staffId,
        claimsVersion,
        name: nameRes.value,
        title: 'المشرفة العامة — صلاحيات كاملة',
        email: emailRes.value,
        createdAt: FieldValue.serverTimestamp(),
      });

      batch.set(lockRef, {
        status: 'completed',
        bootstrapped: true,
        attemptId,
        supervisorUid: createdAuthUid,
        staffId,
        claimsVersion,
        completedAt: FieldValue.serverTimestamp(),
      });

      batch.create(auditRef, {
        action: 'supervisor_bootstrapped',
        actorUid: createdAuthUid,
        actorStaffId: staffId,
        actorName: nameRes.value,
        actorRole: 'supervisor',
        targetEmail: emailRes.value,
        createdAt: FieldValue.serverTimestamp(),
      });

      await batch.commit();
      batchCommitted = true;

      return jsonResponse(req, 201, {
        created: true,
        supervisor: {
          uid: createdAuthUid,
          email: emailRes.value,
          name: nameRes.value,
          role: 'supervisor',
          staffId,
          claimsVersion,
        },
      });
    } catch (err) {
      if (createdAuthUid && !batchCommitted) {
        await auth.deleteUser(createdAuthUid).catch(() => undefined);
      }

      if (lockReservedByThisAttempt && !batchCommitted) {
        await db
          .runTransaction(async (tx) => {
            const currentLockSnap = await tx.get(lockRef);
            if (!currentLockSnap.exists) {
              return;
            }
            const currentLock = currentLockSnap.data();
            if (
              currentLock &&
              currentLock.status === 'in_progress' &&
              currentLock.bootstrapped !== true &&
              currentLock.attemptId === attemptId
            ) {
              tx.delete(lockRef);
            }
          })
          .catch(() => undefined);
      }

      if (err instanceof BootstrapError) {
        return jsonResponse(req, err.status, { error: err.message });
      }
      if (isAlreadyExistsError(err)) {
        return jsonResponse(req, 409, {
          error: 'الحساب موجود مسبقًا ولا يمكن تكراره.',
        });
      }
      return jsonResponse(req, 500, {
        error: 'تعذر إتمام إنشاء حساب المشرفة. لم يتم حفظ أي بيانات ناقصة.',
      });
    }
  };
}

export default createBootstrapSupervisorHandler();
