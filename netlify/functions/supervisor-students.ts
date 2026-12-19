import type { Context } from '@netlify/functions';
import { FieldValue } from 'firebase-admin/firestore';
import {
  AuthGuardError,
  buildCorsHeaders,
  getAdminAuth,
  getAdminDb,
  jsonResponse,
  VALID_CLASSROOMS,
  verifyActiveSupervisor,
  verifyBearerToken,
  type ClassroomId,
} from './_shared/authGuard';
import {
  generateRandomStudentPin,
  hashStudentPin,
} from './_shared/studentPin';

const FORBIDDEN_CLIENT_FIELDS = [
  'pin',
  'pinHash',
  'salt',
  'algorithm',
  'customClaims',
  'role',
  'active',
  'stars',
  'badges',
  'currentDay',
  'authUid',
  'uid',
  'claimsVersion',
  'staffId',
  'avatar',
  'days',
  'createdAt',
  'createdBy',
] as const;

export interface SupervisorStudentsDeps {
  verifyBearerToken?: typeof verifyBearerToken;
  getAdminAuth?: typeof getAdminAuth;
  getAdminDb?: typeof getAdminDb;
  generatePin?: typeof generateRandomStudentPin;
  hashPin?: typeof hashStudentPin;
}

function sanitizeStudentName(rawName: unknown): {
  valid: boolean;
  value: string;
  error?: string;
} {
  if (typeof rawName !== 'string') {
    return { valid: false, value: '', error: 'اسم الطالب مطلوب.' };
  }
  const cleaned = rawName
    .replace(/[\x00-\x1F\x7F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length < 2 || cleaned.length > 80 || !/\p{L}/u.test(cleaned)) {
    return {
      valid: false,
      value: '',
      error: 'يجب إدخال اسم طالب صحيح (من ٢ إلى ٨٠ حرفًا).',
    };
  }

  return { valid: true, value: cleaned };
}

function sanitizeCorrectionReason(rawReason: unknown): {
  valid: boolean;
  value: string;
  error?: string;
} {
  if (typeof rawReason !== 'string') {
    return { valid: false, value: '', error: 'سبب التصحيح مطلوب لتوثيق العملية.' };
  }
  const cleaned = rawReason
    .replace(/[\x00-\x1F\x7F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length < 3 || cleaned.length > 240) {
    return {
      valid: false,
      value: '',
      error: 'سبب التصحيح يجب أن يكون بين ٣ و٢٤٠ حرفًا.',
    };
  }

  return { valid: true, value: cleaned };
}

function normalizeNameForComparison(raw: string): string {
  return raw
    .replace(/[\x00-\x1F\x7F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isAuthUserNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  return code === 'auth/user-not-found';
}

function isAlreadyExistsError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  const message = (err as { message?: unknown }).message;
  return (
    code === 'auth/uid-already-exists' ||
    code === 6 ||
    code === 'already-exists' ||
    code === 'ALREADY_EXISTS' ||
    (typeof message === 'string' && message.includes('ALREADY_EXISTS'))
  );
}

export function createSupervisorStudentsHandler(
  deps: SupervisorStudentsDeps = {}
) {
  const verifyTokenFn = deps.verifyBearerToken ?? verifyBearerToken;
  const resolveAuthFn = deps.getAdminAuth ?? getAdminAuth;
  const resolveDbFn = deps.getAdminDb ?? getAdminDb;
  const generatePinFn = deps.generatePin ?? generateRandomStudentPin;
  const hashPinFn = deps.hashPin ?? hashStudentPin;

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

    if (body.action === 'update_profile') {
      for (const field of [...FORBIDDEN_CLIENT_FIELDS, 'classroomId'] as const) {
        if (body[field] !== undefined) {
          return jsonResponse(req, 400, {
            error:
              'لا يُسمح بتعديل الفصل أو الرمز السري أو الصلاحيات أو النجوم أو الحقول المحمية أثناء تصحيح الاسم.',
          });
        }
      }

      const rawStudentId =
        typeof body.studentId === 'string' ? body.studentId.trim() : '';
      if (!/^[0-9]{4,8}$/.test(rawStudentId)) {
        return jsonResponse(req, 400, {
          error: 'رقم الطالب يجب أن يتكوّن من ٤ إلى ٨ أرقام إنجليزية فقط.',
        });
      }

      const expectedNameResult = sanitizeStudentName(body.expectedCurrentName);
      if (!expectedNameResult.valid) {
        return jsonResponse(req, 400, {
          error: 'الاسم الحالي المتوقع مطلوب للتحقق قبل التعديل.',
        });
      }

      const newNameResult = sanitizeStudentName(body.name);
      if (!newNameResult.valid) {
        return jsonResponse(req, 400, { error: newNameResult.error });
      }

      const reasonResult = sanitizeCorrectionReason(body.reason);
      if (!reasonResult.valid) {
        return jsonResponse(req, 400, { error: reasonResult.error });
      }

      let requestedGender: 'boy' | 'girl' | undefined;
      if (body.gender !== undefined) {
        if (body.gender !== 'boy' && body.gender !== 'girl') {
          return jsonResponse(req, 400, {
            error: 'قيمة نوع الشخصية غير صالحة (boy أو girl فقط).',
          });
        }
        requestedGender = body.gender;
      }

      const studentId = rawStudentId;
      const authUid = `stu_${studentId}`;
      const expectedCurrentName = expectedNameResult.value;
      const newName = newNameResult.value;
      const reason = reasonResult.value;

      const auth = resolveAuthFn();
      const db = resolveDbFn();
      const studentRef = db.collection('students').doc(studentId);
      const userRef = db.collection('users').doc(authUid);
      const auditRef = db.collection('auditLogs').doc();

      let existingAuthUser: Awaited<ReturnType<typeof auth.getUser>>;
      let existingStudentData: Record<string, unknown>;
      try {
        const [studentSnap, userSnap] = await Promise.all([
          studentRef.get(),
          userRef.get(),
        ]);

        if (!studentSnap.exists || !userSnap.exists) {
          return jsonResponse(req, 404, {
            error: 'لم يتم العثور على حساب الطالب المطلوب.',
          });
        }

        const studentData = (studentSnap.data() ?? {}) as Record<string, unknown>;
        const userData = (userSnap.data() ?? {}) as Record<string, unknown>;
        if (
          userData.role !== 'student' ||
          studentData.authUid !== authUid ||
          studentData.id !== studentId
        ) {
          return jsonResponse(req, 409, {
            error: 'بيانات ربط حساب الطالب غير متطابقة، تم إيقاف التعديل.',
          });
        }

        const currentStoredName =
          typeof studentData.name === 'string'
            ? normalizeNameForComparison(studentData.name)
            : '';
        if (currentStoredName !== expectedCurrentName) {
          return jsonResponse(req, 409, {
            error:
              'الاسم الحالي المسجل لا يطابق الاسم المتوقع. تم إيقاف التعديل لحماية الحساب.',
          });
        }

        existingStudentData = studentData;

        try {
          existingAuthUser = await auth.getUser(authUid);
        } catch (err) {
          if (isAuthUserNotFoundError(err)) {
            return jsonResponse(req, 404, {
              error: 'حساب المصادقة غير موجود في Firebase Auth.',
            });
          }
          throw err;
        }
      } catch {
        return jsonResponse(req, 500, {
          error: 'تعذر التحقق من بيانات الطالب قبل التعديل.',
        });
      }

      const previousAuthDisplayName = existingAuthUser.displayName;
      const shouldUpdateAuthDisplayName = previousAuthDisplayName !== newName;

      if (shouldUpdateAuthDisplayName) {
        try {
          await auth.updateUser(authUid, { displayName: newName });
        } catch {
          return jsonResponse(req, 500, {
            error: 'تعذر تحديث الاسم داخل Firebase Auth، لم تُعدَّل أي بيانات.',
          });
        }
      }

      try {
        const txResult = await db.runTransaction(async (tx) => {
          const [txStudentSnap, txUserSnap] = await Promise.all([
            tx.get(studentRef),
            tx.get(userRef),
          ]);

          if (!txStudentSnap.exists || !txUserSnap.exists) {
            throw new AuthGuardError(404, 'لم يتم العثور على حساب الطالب المطلوب.');
          }

          const sData = (txStudentSnap.data() ?? {}) as Record<string, unknown>;
          const uData = (txUserSnap.data() ?? {}) as Record<string, unknown>;
          if (
            uData.role !== 'student' ||
            sData.authUid !== authUid ||
            sData.id !== studentId
          ) {
            throw new AuthGuardError(
              409,
              'بيانات ربط حساب الطالب غير متطابقة، تم إيقاف التعديل.'
            );
          }

          const txCurrentName =
            typeof sData.name === 'string'
              ? normalizeNameForComparison(sData.name)
              : '';
          if (txCurrentName !== expectedCurrentName) {
            throw new AuthGuardError(
              409,
              'الاسم الحالي المسجل تغيّر قبل إتمام التعديل. أعد الفحص أولًا.'
            );
          }

          const existingAvatar =
            sData.avatar &&
            typeof sData.avatar === 'object' &&
            !Array.isArray(sData.avatar)
              ? (sData.avatar as Record<string, unknown>)
              : null;
          const previousGender =
            existingAvatar?.gender === 'girl' || existingAvatar?.gender === 'boy'
              ? existingAvatar.gender
              : undefined;
          let avatarUpdated = false;
          let nextAvatar: Record<string, unknown> | undefined;

          if (
            requestedGender &&
            existingAvatar &&
            previousGender !== requestedGender
          ) {
            nextAvatar = {
              gender: requestedGender,
              outfitColor:
                typeof existingAvatar.outfitColor === 'string'
                  ? existingAvatar.outfitColor
                  : '#2563EB',
              hairColor:
                typeof existingAvatar.hairColor === 'string'
                  ? existingAvatar.hairColor
                  : '#27272A',
              headwearColor:
                requestedGender === 'girl' ? '#F472B6' : '#F59E0B',
              backpackColor:
                typeof existingAvatar.backpackColor === 'string'
                  ? existingAvatar.backpackColor
                  : '#F97316',
            };
            avatarUpdated = true;
          }

          const updatePayload: Record<string, unknown> = { name: newName };
          if (avatarUpdated && nextAvatar) {
            updatePayload.avatar = nextAvatar;
          }

          tx.update(studentRef, updatePayload);
          tx.create(auditRef, {
            action: 'student_profile_corrected',
            actorUid: supervisorCtx.uid,
            actorStaffId: supervisorCtx.staffId,
            actorName: supervisorCtx.name,
            actorRole: 'supervisor',
            studentId,
            authUid,
            classroomId: sData.classroomId,
            previousName: txCurrentName,
            newName,
            previousGender: previousGender ?? null,
            newGender: avatarUpdated ? requestedGender : previousGender ?? null,
            avatarUpdated,
            authDisplayNameUpdated: shouldUpdateAuthDisplayName,
            reason,
            createdAt: FieldValue.serverTimestamp(),
          });

          const updatedStudent = {
            ...sData,
            name: newName,
            ...(avatarUpdated && nextAvatar ? { avatar: nextAvatar } : {}),
          };

          return {
            updatedStudent,
            previousName: txCurrentName,
            previousGender: previousGender ?? null,
            avatarUpdated,
          };
        });

        return jsonResponse(req, 200, {
          updated: true,
          student: txResult.updatedStudent,
          previousName: txResult.previousName,
          previousGender: txResult.previousGender,
          avatarUpdated: txResult.avatarUpdated,
          authDisplayNameUpdated: shouldUpdateAuthDisplayName,
          auditLogId: auditRef.id,
        });
      } catch (err) {
        if (shouldUpdateAuthDisplayName) {
          await auth
            .updateUser(authUid, { displayName: previousAuthDisplayName })
            .catch(() => undefined);
        }

        if (err instanceof AuthGuardError) {
          return jsonResponse(req, err.status, { error: err.message });
        }

        void existingStudentData;
        return jsonResponse(req, 500, {
          error: 'تعذر حفظ تعديل الاسم في Firestore. تم التراجع عن تعديل Auth.',
        });
      }
    }

    if (body.action !== 'create') {
      return jsonResponse(req, 400, {
        error: 'الإجراء المطلوب غير مدعوم في هذه المرحلة.',
      });
    }

    for (const field of FORBIDDEN_CLIENT_FIELDS) {
      if (body[field] !== undefined) {
        return jsonResponse(req, 400, {
          error:
            'لا يُسمح بإرسال الرمز السري أو حقول التشفير أو الصلاحيات أو النجوم من المتصفح.',
        });
      }
    }

    const nameResult = sanitizeStudentName(body.name);
    if (!nameResult.valid) {
      return jsonResponse(req, 400, { error: nameResult.error });
    }

    const rawStudentId =
      typeof body.studentId === 'string' ? body.studentId.trim() : '';
    if (!/^[0-9]{4,8}$/.test(rawStudentId)) {
      return jsonResponse(req, 400, {
        error: 'رقم الطالب يجب أن يتكوّن من ٤ إلى ٨ أرقام إنجليزية فقط.',
      });
    }

    const rawClassroomId = body.classroomId;
    if (
      typeof rawClassroomId !== 'string' ||
      !VALID_CLASSROOMS.has(rawClassroomId)
    ) {
      return jsonResponse(req, 400, {
        error: 'الفصل المختار غير صالح.',
      });
    }

    const rawGender = body.gender;
    if (rawGender !== 'boy' && rawGender !== 'girl') {
      return jsonResponse(req, 400, {
        error: 'يرجى اختيار نوع الشخصية (ولد أو بنت).',
      });
    }

    const studentId = rawStudentId;
    const classroomId = rawClassroomId as ClassroomId;
    const gender = rawGender;
    const studentName = nameResult.value;
    const authUid = `stu_${studentId}`;

    const auth = resolveAuthFn();
    const db = resolveDbFn();

    const studentRef = db.collection('students').doc(studentId);
    const userRef = db.collection('users').doc(authUid);
    const secretRef = db.collection('authSecrets').doc(authUid);
    const auditRef = db.collection('auditLogs').doc();

    try {
      const [studentSnap, userSnap, secretSnap] = await Promise.all([
        studentRef.get(),
        userRef.get(),
        secretRef.get(),
      ]);

      if (studentSnap.exists || userSnap.exists || secretSnap.exists) {
        return jsonResponse(req, 409, {
          error: 'يوجد حساب طالب مسجل مسبقًا بهذا الرقم.',
        });
      }

      let authAlreadyExists = false;
      try {
        await auth.getUser(authUid);
        authAlreadyExists = true;
      } catch (err) {
        if (!isAuthUserNotFoundError(err)) {
          return jsonResponse(req, 500, {
            error: 'تعذر التحقق من سجل الحسابات الآن، يرجى المحاولة لاحقًا.',
          });
        }
      }

      if (authAlreadyExists) {
        return jsonResponse(req, 409, {
          error: 'يوجد حساب مصادقة مسجل مسبقًا برقم الطالب هذا.',
        });
      }
    } catch {
      return jsonResponse(req, 500, {
        error: 'تعذر التحقق من توفر رقم الطالب حاليًا.',
      });
    }

    const oneTimePin = generatePinFn();
    if (!/^\d{4}$/.test(oneTimePin)) {
      return jsonResponse(req, 500, {
        error: 'تعذر توليد الرمز السري للحساب.',
      });
    }
    const pinRecord = hashPinFn(oneTimePin);

    const avatar = {
      gender,
      outfitColor: '#2563EB',
      hairColor: '#27272A',
      headwearColor: gender === 'girl' ? '#F472B6' : '#F59E0B',
      backpackColor: '#F97316',
    };

    // Keep exact 8 keys required by firestore.rules isValidStudentSafeUpdate
    const studentDoc = {
      id: studentId,
      authUid,
      name: studentName,
      classroomId,
      avatar,
      stars: 0,
      badges: [] as string[],
      currentDay: 1,
    };

    const userDoc = {
      role: 'student',
      active: true,
      studentId,
      classroomId,
    };

    const secretDoc = {
      salt: pinRecord.salt,
      pinHash: pinRecord.pinHash,
      algorithm: pinRecord.algorithm,
    };

    const auditDoc = {
      action: 'student_created',
      actorUid: supervisorCtx.uid,
      actorStaffId: supervisorCtx.staffId,
      actorName: supervisorCtx.name,
      actorRole: 'supervisor',
      studentId,
      studentName,
      classroomId,
      gender,
      createdAt: FieldValue.serverTimestamp(),
    };

    try {
      await auth.createUser({
        uid: authUid,
        displayName: studentName,
        disabled: false,
      });
    } catch (err) {
      if (isAlreadyExistsError(err)) {
        return jsonResponse(req, 409, {
          error: 'يوجد حساب طالب مسجل مسبقًا بهذا الرقم.',
        });
      }
      return jsonResponse(req, 500, {
        error: 'تعذر إنشاء حساب المصادقة للطالب الآن.',
      });
    }

    try {
      await auth.setCustomUserClaims(authUid, {
        role: 'student',
        studentId,
        classroomId,
      });

      const batch = db.batch();
      batch.create(studentRef, studentDoc);
      batch.create(userRef, userDoc);
      batch.create(secretRef, secretDoc);
      batch.create(auditRef, auditDoc);
      await batch.commit();
    } catch (err) {
      await auth.deleteUser(authUid).catch(() => undefined);

      if (isAlreadyExistsError(err)) {
        return jsonResponse(req, 409, {
          error: 'يوجد حساب طالب مسجل مسبقًا بهذا الرقم.',
        });
      }

      return jsonResponse(req, 500, {
        error: 'تعذر حفظ ملف الطالب في قاعدة البيانات. لم يتم إنشاء حساب جزئي.',
      });
    }

    return jsonResponse(req, 201, {
      created: true,
      student: studentDoc,
      oneTimePin,
    });
  };
}

export default createSupervisorStudentsHandler();
