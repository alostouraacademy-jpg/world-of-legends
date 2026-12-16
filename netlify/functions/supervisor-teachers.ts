import type { Context } from '@netlify/functions';
import { FieldValue } from 'firebase-admin/firestore';
import {
  AuthGuardError,
  buildCorsHeaders,
  getAdminAuth,
  getAdminDb,
  jsonResponse,
  verifyActiveSupervisor,
  verifyBearerToken,
  type ClassroomId,
  type SubjectId,
} from './_shared/authGuard';

export interface StaffAccountSpec {
  id: string;
  name: string;
  title: string;
  role: 'teacher';
  subjects: SubjectId[];
  classrooms: ClassroomId[];
}

export const APPROVED_TEACHERS: StaffAccountSpec[] = [
  {
    id: 'teacher_bushra',
    name: 'أ. بشرى الخلاقي',
    title: 'معلمة اللغة الإنجليزية (العسل والمحيط)',
    role: 'teacher',
    subjects: ['english'],
    classrooms: ['honey', 'ocean'],
  },
  {
    id: 'teacher_sara_k',
    name: 'أ. سارة الخلاقي',
    title: 'معلمة اللغة الإنجليزية (القطار ومملكة المرح)',
    role: 'teacher',
    subjects: ['english'],
    classrooms: ['train', 'fun'],
  },
  {
    id: 'teacher_yasmin',
    name: 'أ. ياسمين بادبيان',
    title: 'معلمة نور البيان والتهجي (القطار والعسل)',
    role: 'teacher',
    subjects: ['noor', 'spelling'],
    classrooms: ['train', 'honey'],
  },
  {
    id: 'teacher_majida',
    name: 'أ. مجيدة باجمعان',
    title: 'معلمة نور البيان والتهجي (مملكة المرح والمحيط)',
    role: 'teacher',
    subjects: ['noor', 'spelling'],
    classrooms: ['fun', 'ocean'],
  },
  {
    id: 'teacher_sara_h',
    name: 'أ. سارة الحامد',
    title: 'معلمة القرآن الكريم (الفصول الأربعة)',
    role: 'teacher',
    subjects: ['quran'],
    classrooms: ['honey', 'ocean', 'fun', 'train'],
  },
];

const FORBIDDEN_CLIENT_FIELDS = [
  'role',
  'classrooms',
  'subjects',
  'claimsVersion',
  'uid',
  'authUid',
  'password',
  'salt',
  'pinHash',
  'algorithm',
] as const;

export interface SupervisorTeachersDeps {
  verifyBearerToken?: typeof verifyBearerToken;
  getAdminAuth?: typeof getAdminAuth;
  getAdminDb?: typeof getAdminDb;
  generateTempPassword?: () => string;
}

function generateRandomTemporaryPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%^&*';
  let pwd = '';
  for (let i = 0; i < 14; i++) {
    const idx = Math.floor(Math.random() * chars.length);
    pwd += chars[idx];
  }
  return pwd;
}

function isAuthUserNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  return (err as { code?: unknown }).code === 'auth/user-not-found';
}

export function createSupervisorTeachersHandler(
  deps: SupervisorTeachersDeps = {}
) {
  const verifyTokenFn = deps.verifyBearerToken ?? verifyBearerToken;
  const resolveAuthFn = deps.getAdminAuth ?? getAdminAuth;
  const resolveDbFn = deps.getAdminDb ?? getAdminDb;
  const generatePasswordFn =
    deps.generateTempPassword ?? generateRandomTemporaryPassword;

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

    let supervisorCtx;
    try {
      supervisorCtx = await verifyActiveSupervisor(req, {
        verifyBearerToken: verifyTokenFn,
        getAdminDb: resolveDbFn,
      });
    } catch (err) {
      if (err instanceof AuthGuardError) {
        return jsonResponse(req, err.status, { error: err.message });
      }
      return jsonResponse(req, 401, { error: 'فشل التحقق من الهوية.' });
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
    const action = body.action;

    if (
      action !== 'create' &&
      action !== 'reset_password' &&
      action !== 'set_active' &&
      action !== 'sync_claims'
    ) {
      return jsonResponse(req, 400, { error: 'الإجراء المطلوب غير مدعوم.' });
    }

    for (const field of FORBIDDEN_CLIENT_FIELDS) {
      if (body[field] !== undefined) {
        return jsonResponse(req, 400, {
          error: 'لا يُسمح بإرسال حقول الصلاحيات أو الحالة أو كلمات المرور من المتصفح.',
        });
      }
    }

    const rawStaffId =
      typeof body.staffId === 'string' ? body.staffId.trim() : '';
    if (!rawStaffId) {
      return jsonResponse(req, 400, { error: 'معرّف المعلمة (staffId) مطلوب.' });
    }

    const teacherSpec = APPROVED_TEACHERS.find(
      (s: StaffAccountSpec) => s.id === rawStaffId && s.role === 'teacher'
    );
    if (!teacherSpec) {
      return jsonResponse(req, 400, {
        error: 'معرّف المعلمة غير معتمد أو غير موجود في قائمة الكادر التعليمي الثابتة.',
      });
    }

    const staffId = teacherSpec.id;
    const name = teacherSpec.name;
    const title = teacherSpec.title;
    const classrooms = teacherSpec.classrooms;
    const subjects = teacherSpec.subjects;

    const auth = resolveAuthFn();
    const db = resolveDbFn();

    const existingUsersQuery = await db
      .collection('users')
      .where('staffId', '==', staffId)
      .limit(1)
      .get();

    let existingUid: string | null = null;
    let existingUserData: Record<string, unknown> | null = null;
    if (!existingUsersQuery.empty) {
      const doc = existingUsersQuery.docs[0];
      existingUid = doc.id;
      existingUserData = doc.data();
    }

    if (action === 'create') {
      if (existingUid) {
        return jsonResponse(req, 409, {
          error: 'حساب هذه المعلمة منشأ بالفعل في النظام.',
        });
      }

      const rawEmail =
        typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
        return jsonResponse(req, 400, { error: 'يرجى إدخال بريد إلكتروني صحيح للمعلمة.' });
      }

      let emailExists = false;
      try {
        await auth.getUserByEmail(rawEmail);
        emailExists = true;
      } catch (err) {
        if (!isAuthUserNotFoundError(err)) {
          return jsonResponse(req, 500, { error: 'تعذر التحقق من البريد الإلكتروني في نظام المصادقة.' });
        }
      }

      if (emailExists) {
        return jsonResponse(req, 409, {
          error: 'البريد الإلكتروني مسجل مسبقًا لحساب آخر.',
        });
      }

      const tempPassword = generatePasswordFn();
      if (tempPassword.length < 10) {
        return jsonResponse(req, 500, { error: 'تعذر توليد كلمة مرور آمنة.' });
      }

      const claimsVersion = 1;
      let createdAuthUid: string | null = null;

      try {
        const authUser = await auth.createUser({
          email: rawEmail,
          password: tempPassword,
          displayName: name,
          emailVerified: true,
          disabled: false,
        });
        createdAuthUid = authUser.uid;

        await auth.setCustomUserClaims(createdAuthUid, {
          role: 'teacher',
          staffId,
          classrooms,
          subjects,
          claimsVersion,
        });

        const userRef = db.collection('users').doc(createdAuthUid);
        const auditRef = db.collection('auditLogs').doc();
        const batch = db.batch();

        batch.create(userRef, {
          role: 'teacher',
          active: true,
          staffId,
          claimsVersion,
          name,
          title,
          email: rawEmail,
          classrooms,
          subjects,
          createdAt: FieldValue.serverTimestamp(),
          createdBy: supervisorCtx.uid,
        });

        batch.create(auditRef, {
          action: 'teacher_account_created',
          actorUid: supervisorCtx.uid,
          actorStaffId: supervisorCtx.staffId,
          actorName: supervisorCtx.name,
          actorRole: 'supervisor',
          targetStaffId: staffId,
          targetEmail: rawEmail,
          createdAt: FieldValue.serverTimestamp(),
        });

        await batch.commit();

        return jsonResponse(req, 201, {
          created: true,
          staffId,
          email: rawEmail,
          name,
          temporaryPassword: tempPassword,
        });
      } catch {
        if (createdAuthUid) {
          await auth.deleteUser(createdAuthUid).catch(() => undefined);
        }
        return jsonResponse(req, 500, {
          error: 'تعذر إتمام إنشاء حساب المعلمة. لم يتم حفظ أي بيانات ناقصة.',
        });
      }
    }

    if (action === 'reset_password') {
      if (!existingUid) {
        return jsonResponse(req, 404, {
          error: 'حساب المعلمة غير منشأ بعد.',
        });
      }

      const tempPassword = generatePasswordFn();
      try {
        await auth.updateUser(existingUid, { password: tempPassword });

        const auditRef = db.collection('auditLogs').doc();
        await auditRef.set({
          action: 'teacher_password_reset',
          actorUid: supervisorCtx.uid,
          actorStaffId: supervisorCtx.staffId,
          actorName: supervisorCtx.name,
          actorRole: 'supervisor',
          targetStaffId: staffId,
          createdAt: FieldValue.serverTimestamp(),
        });

        return jsonResponse(req, 200, {
          reset: true,
          staffId,
          name,
          temporaryPassword: tempPassword,
        });
      } catch {
        return jsonResponse(req, 500, {
          error: 'تعذر إعادة ضبط كلمة المرور للحساب.',
        });
      }
    }

    if (action === 'set_active') {
      const activeParam = body.active;
      if (typeof activeParam !== 'boolean') {
        return jsonResponse(req, 400, { error: 'حالة الحساب غير صالحة.' });
      }

      if (!existingUid) {
        return jsonResponse(req, 404, {
          error: 'حساب المعلمة غير منشأ بعد.',
        });
      }

      const newActiveState = activeParam;
      const currentClaimsVersion =
        typeof existingUserData?.claimsVersion === 'number'
          ? existingUserData.claimsVersion
          : 1;
      const newClaimsVersion = currentClaimsVersion + 1;

      try {
        await auth.updateUser(existingUid, { disabled: !newActiveState });
        await auth.setCustomUserClaims(existingUid, {
          role: 'teacher',
          staffId,
          classrooms,
          subjects,
          claimsVersion: newClaimsVersion,
        });

        const userRef = db.collection('users').doc(existingUid);
        const auditRef = db.collection('auditLogs').doc();
        const batch = db.batch();

        batch.update(userRef, {
          active: newActiveState,
          claimsVersion: newClaimsVersion,
          updatedAt: FieldValue.serverTimestamp(),
        });

        batch.create(auditRef, {
          action: newActiveState ? 'teacher_account_activated' : 'teacher_account_suspended',
          actorUid: supervisorCtx.uid,
          actorStaffId: supervisorCtx.staffId,
          actorName: supervisorCtx.name,
          actorRole: 'supervisor',
          targetStaffId: staffId,
          createdAt: FieldValue.serverTimestamp(),
        });

        await batch.commit();

        return jsonResponse(req, 200, {
          success: true,
          staffId,
          active: newActiveState,
        });
      } catch {
        return jsonResponse(req, 500, {
          error: 'تعذر تحديث حالة حساب المعلمة.',
        });
      }
    }

    if (action === 'sync_claims') {
      if (!existingUid) {
        return jsonResponse(req, 404, {
          error: 'حساب المعلمة غير منشأ بعد في النظام.',
        });
      }

      const currentClaimsVersion =
        typeof existingUserData?.claimsVersion === 'number'
          ? existingUserData.claimsVersion
          : 1;
      const newClaimsVersion = currentClaimsVersion + 1;

      try {
        await auth.setCustomUserClaims(existingUid, {
          role: 'teacher',
          staffId,
          classrooms,
          subjects,
          claimsVersion: newClaimsVersion,
        });

        const userRef = db.collection('users').doc(existingUid);
        const auditRef = db.collection('auditLogs').doc();
        const batch = db.batch();

        batch.update(userRef, {
          name,
          title,
          classrooms,
          subjects,
          claimsVersion: newClaimsVersion,
          updatedAt: FieldValue.serverTimestamp(),
        });

        batch.create(auditRef, {
          action: 'teacher_claims_synced',
          actorUid: supervisorCtx.uid,
          actorStaffId: supervisorCtx.staffId,
          actorName: supervisorCtx.name,
          actorRole: 'supervisor',
          targetStaffId: staffId,
          subjects,
          classrooms,
          claimsVersion: newClaimsVersion,
          createdAt: FieldValue.serverTimestamp(),
        });

        await batch.commit();

        return jsonResponse(req, 200, {
          synced: true,
          staffId,
          name,
          title,
          subjects,
          classrooms,
          claimsVersion: newClaimsVersion,
        });
      } catch {
        return jsonResponse(req, 500, {
          error: 'تعذر مزامنة صلاحيات حساب المعلمة.',
        });
      }
    }

    return jsonResponse(req, 400, { error: 'إجراء غير معروف.' });
  };
}

export default createSupervisorTeachersHandler();
