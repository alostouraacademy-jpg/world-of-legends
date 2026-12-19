import type { Context } from '@netlify/functions';
import { FieldValue } from 'firebase-admin/firestore';
import {
  AuthGuardError,
  buildCorsHeaders,
  getAdminDb,
  jsonResponse,
  VALID_CLASSROOMS,
  verifyBearerToken,
  type ClassroomId,
} from './_shared/authGuard';
import {
  createSignedPlaybackUrl,
  sanitizeStoragePath,
  SupabaseStorageError,
  type RecordingSubjectId,
} from './_shared/supabaseStorage';
import { isEnglishKubraDay } from './_shared/englishKubra';

const MIN_PLAYBACK_TTL_SECONDS = 60;
const MAX_PLAYBACK_TTL_SECONDS = 120;
const DEFAULT_PLAYBACK_TTL_SECONDS = 120;

const FORBIDDEN_CLIENT_FIELDS = [
  'storagePath',
  'objectPath',
  'bucket',
  'signedUrl',
  'signedURL',
  'serviceRoleKey',
  'supabaseUrl',
  'recordingDataUrl',
  'recordingUrl',
  'authUid',
] as const;

function resolvePlaybackTtl(rawTtl: unknown): number {
  if (rawTtl === undefined || rawTtl === null) {
    return DEFAULT_PLAYBACK_TTL_SECONDS;
  }
  if (
    typeof rawTtl !== 'number' ||
    !Number.isFinite(rawTtl) ||
    rawTtl <= 0
  ) {
    throw new AuthGuardError(
      400,
      'مدة صلاحية رابط الاستماع يجب أن تكون رقمًا موجبًا.'
    );
  }
  const whole = Math.floor(rawTtl);
  return Math.max(
    MIN_PLAYBACK_TTL_SECONDS,
    Math.min(MAX_PLAYBACK_TTL_SECONDS, whole)
  );
}

export interface RecordingsSignedUrlDeps {
  verifyBearerToken?: typeof verifyBearerToken;
  getAdminDb?: typeof getAdminDb;
  createSignedPlaybackUrl?: typeof createSignedPlaybackUrl;
}

export function createRecordingsSignedUrlHandler(
  deps: RecordingsSignedUrlDeps = {}
) {
  const verifyTokenFn = deps.verifyBearerToken ?? verifyBearerToken;
  const resolveDbFn = deps.getAdminDb ?? getAdminDb;
  const createSignedUrlFn = deps.createSignedPlaybackUrl ?? createSignedPlaybackUrl;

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

  let decoded;
  try {
    decoded = await verifyTokenFn(req);
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return jsonResponse(req, err.status, { error: err.message });
    }
    return jsonResponse(req, 401, { error: 'فشل التحقق من الهوية.' });
  }

  const tokenRole = decoded.role;
  if (
    tokenRole !== 'student' &&
    tokenRole !== 'teacher' &&
    tokenRole !== 'supervisor'
  ) {
    return jsonResponse(req, 403, {
      error: 'صلاحية الحساب غير معتمدة لطلب رابط الاستماع.',
    });
  }

  if (tokenRole === 'student') {
    if (
      typeof decoded.studentId !== 'string' ||
      !/^[0-9]{4,8}$/.test(decoded.studentId) ||
      typeof decoded.classroomId !== 'string' ||
      !VALID_CLASSROOMS.has(decoded.classroomId)
    ) {
      return jsonResponse(req, 403, {
        error: 'بيانات الطالب في رمز الهوية غير مكتملة.',
      });
    }
  } else {
    if (
      typeof decoded.staffId !== 'string' ||
      !decoded.staffId.trim() ||
      typeof decoded.claimsVersion !== 'number' ||
      !Number.isInteger(decoded.claimsVersion)
    ) {
      return jsonResponse(req, 403, {
        error: 'بيانات صلاحية الكادر التعليمي غير مكتملة.',
      });
    }
    if (
      tokenRole === 'teacher' &&
      (!Array.isArray(decoded.classrooms) ||
        decoded.classrooms.length === 0 ||
        !Array.isArray(decoded.subjects) ||
        decoded.subjects.length === 0)
    ) {
      return jsonResponse(req, 403, {
        error: 'حساب المعلمة لا يحتوي على فصول أو مواد مسندة.',
      });
    }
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
        error: 'لا يُسمح بإرسال مسارات التخزين أو الروابط المباشرة من المتصفح.',
      });
    }
  }

  const day = body.day;
  if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 10) {
    return jsonResponse(req, 400, {
      error: 'رقم اليوم يجب أن يكون عددًا صحيحًا بين 1 و10.',
    });
  }

  const subjectId = body.subjectId;
  if (
    subjectId !== 'quran' &&
    subjectId !== 'noor' &&
    subjectId !== 'spelling' &&
    subjectId !== 'english'
  ) {
    return jsonResponse(req, 400, {
      error:
        'التسجيل الصوتي متاح لمواد القرآن الكريم ونور البيان والتهجي ومنهج English كبرى فقط.',
    });
  }
  const typedSubjectId = subjectId as RecordingSubjectId;

  let requestedAttemptNumber: number | undefined;
  if (body.attemptNumber !== undefined) {
    if (
      typeof body.attemptNumber !== 'number' ||
      !Number.isInteger(body.attemptNumber) ||
      body.attemptNumber < 1
    ) {
      return jsonResponse(req, 400, {
        error: 'رقم المحاولة المطلوب غير صالح.',
      });
    }
    requestedAttemptNumber = body.attemptNumber;
  }

  let ttlSeconds: number;
  try {
    ttlSeconds = resolvePlaybackTtl(body.expiresInSeconds);
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return jsonResponse(req, err.status, { error: err.message });
    }
    return jsonResponse(req, 400, { error: 'مدة الصلاحية غير صالحة.' });
  }

  let targetStudentId: string;
  if (tokenRole === 'student') {
    targetStudentId = decoded.studentId as string;
    if (
      body.studentId !== undefined &&
      body.studentId !== targetStudentId
    ) {
      return jsonResponse(req, 403, {
        error: 'غير مصرح للطالب بالاستماع إلى تسجيل طالب آخر.',
      });
    }
  } else {
    if (
      typeof body.studentId !== 'string' ||
      !/^[0-9]{4,8}$/.test(body.studentId.trim())
    ) {
      return jsonResponse(req, 400, {
        error: 'رقم الطالب غير صالح.',
      });
    }
    targetStudentId = body.studentId.trim();

    if (tokenRole === 'teacher') {
      const tokenSubjects = decoded.subjects as unknown[];
      if (!tokenSubjects.includes(typedSubjectId)) {
        return jsonResponse(req, 403, {
          error: 'غير مصرح: هذه المادة غير مسندة إلى المعلمة.',
        });
      }
    }
  }

  const uid = decoded.uid;
  const db = resolveDbFn();
  const userRef = db.collection('users').doc(uid);
  const studentRef = db.collection('students').doc(targetStudentId);
  const submissionId = `${targetStudentId}_${day}_${typedSubjectId}`;
  const subRef = db.collection('submissions').doc(submissionId);

  const [userSnap, studentSnap] = await Promise.all([
    userRef.get(),
    studentRef.get(),
  ]);

  const userData = userSnap.exists ? userSnap.data() : undefined;
  if (!userData || userData.active !== true || userData.role !== tokenRole) {
    return jsonResponse(req, 403, {
      error: 'الحساب غير مفعل أو لا يطابق سجل الصلاحيات.',
    });
  }

  if (tokenRole === 'student') {
    if (
      userData.studentId !== targetStudentId ||
      userData.classroomId !== decoded.classroomId
    ) {
      return jsonResponse(req, 403, {
        error: 'بيانات حساب الطالب غير مطابقة لسجل الصلاحيات.',
      });
    }
  } else {
    if (
      userData.staffId !== decoded.staffId ||
      userData.claimsVersion !== decoded.claimsVersion
    ) {
      return jsonResponse(req, 403, {
        error: 'انتهت صلاحية جلسة الكادر التعليمي أو تغيرت صلاحياته، يرجى إعادة الدخول.',
      });
    }
    if (tokenRole === 'teacher') {
      const docSubjects = Array.isArray(userData.subjects)
        ? (userData.subjects as unknown[])
        : [];
      if (!docSubjects.includes(typedSubjectId)) {
        return jsonResponse(req, 403, {
          error: 'غير مصرح: هذه المادة غير مسندة إلى المعلمة.',
        });
      }
    }
  }

  if (!studentSnap.exists) {
    return jsonResponse(req, 404, {
      error: 'ملف الطالب غير موجود.',
    });
  }

  const studentData = studentSnap.data()!;
  const classroomId = studentData.classroomId;
  if (
    studentData.id !== targetStudentId ||
    typeof classroomId !== 'string' ||
    !VALID_CLASSROOMS.has(classroomId)
  ) {
    return jsonResponse(req, 409, {
      error: 'بيانات ملف الطالب غير صالحة.',
    });
  }

  if (tokenRole === 'student') {
    if (
      studentData.authUid !== uid ||
      classroomId !== decoded.classroomId
    ) {
      return jsonResponse(req, 403, {
        error: 'غير مصرح بالاستماع إلى تسجيل هذا الطالب.',
      });
    }
  } else if (tokenRole === 'teacher') {
    const tokenClassrooms = decoded.classrooms as unknown[];
    const docClassrooms = Array.isArray(userData.classrooms)
      ? (userData.classrooms as unknown[])
      : [];
    if (
      !tokenClassrooms.includes(classroomId) ||
      !docClassrooms.includes(classroomId)
    ) {
      return jsonResponse(req, 403, {
        error: 'غير مصرح: هذا الفصل غير مسند إلى المعلمة.',
      });
    }
  }

  if (typedSubjectId === 'english' && !isEnglishKubraDay(classroomId, day)) {
    return jsonResponse(req, 400, {
      error:
        'الاستماع إلى التسجيلات الصوتية في الإنجليزية متاح فقط لمنهج English كبرى في صفّي القطار ومملكة المرح.',
    });
  }

  const subSnap = await subRef.get();
  if (!subSnap.exists) {
    return jsonResponse(req, 404, {
      error: 'لا يوجد تسجيل صوتي محفوظ لهذا الواجب.',
    });
  }

  const subData = subSnap.data()!;
  if (
    subData.studentId !== targetStudentId ||
    subData.day !== day ||
    subData.subjectId !== typedSubjectId ||
    subData.classroomId !== classroomId
  ) {
    return jsonResponse(req, 409, {
      error: 'تعارض في بيانات سجل الواجب.',
    });
  }

  if (tokenRole === 'student' && subData.authUid !== uid) {
    return jsonResponse(req, 403, {
      error: 'غير مصرح للطالب بالاستماع إلى تسجيل غير مملوك له.',
    });
  }

  let selectedMeta: Record<string, unknown> | undefined = subData.recordingMeta as
    | Record<string, unknown>
    | undefined;

  if (requestedAttemptNumber !== undefined) {
    const attempts = Array.isArray(subData.attempts)
      ? (subData.attempts as Record<string, unknown>[])
      : [];
    const matched = attempts.find(
      (item) => item && item.attemptNumber === requestedAttemptNumber
    );
    if (!matched) {
      return jsonResponse(req, 404, {
        error: 'المحاولة المطلوبة غير موجودة في سجل التسجيلات.',
      });
    }
    selectedMeta = matched;
  }

  const rawStoragePath =
    selectedMeta && typeof selectedMeta.storagePath === 'string'
      ? selectedMeta.storagePath.trim()
      : '';

  if (!rawStoragePath) {
    return jsonResponse(req, 404, {
      error: 'لا يوجد تسجيل صوتي مرفق لهذا الواجب.',
    });
  }

  let cleanStoragePath: string;
  try {
    cleanStoragePath = sanitizeStoragePath(rawStoragePath);
  } catch {
    return jsonResponse(req, 500, {
      error: 'بيانات مسار التسجيل المحفوظ غير صالحة.',
    });
  }

  const expectedPrefix = `classrooms/${classroomId as ClassroomId}/students/${targetStudentId}/days/day_${day}/subjects/${typedSubjectId}/`;
  if (!cleanStoragePath.startsWith(expectedPrefix)) {
    return jsonResponse(req, 403, {
      error: 'تعارض في ملكية مسار التسجيل الصوتي.',
    });
  }

  let signedResult;
  try {
    signedResult = await createSignedUrlFn({
      objectPath: cleanStoragePath,
      expiresInSeconds: ttlSeconds,
    });
  } catch (err) {
    if (err instanceof SupabaseStorageError) {
      return jsonResponse(req, err.status, { error: err.message });
    }
    return jsonResponse(req, 502, {
      error: 'تعذر إنشاء رابط استماع مؤقت للتسجيل.',
    });
  }

  if (tokenRole !== 'student') {
    await db
      .collection('auditLogs')
      .doc()
      .set({
        eventType: 'recording_signed_url_issued',
        submissionId,
        studentId: targetStudentId,
        classroomId,
        day,
        subjectId: typedSubjectId,
        actorUid: uid,
        actorStaffId: decoded.staffId,
        actorRole: tokenRole,
        expiresInSeconds: signedResult.expiresInSeconds,
        createdAt: FieldValue.serverTimestamp(),
      })
      .catch(() => undefined);
  }

  return jsonResponse(req, 200, {
    signedUrl: signedResult.signedUrl,
    expiresInSeconds: signedResult.expiresInSeconds,
    attemptNumber: requestedAttemptNumber,
    mimeType:
      typeof selectedMeta?.mimeType === 'string' ? selectedMeta.mimeType : undefined,
    sizeBytes:
      typeof selectedMeta?.sizeBytes === 'number' ? selectedMeta.sizeBytes : undefined,
    durationSec:
      typeof selectedMeta?.durationSec === 'number'
        ? selectedMeta.durationSec
        : undefined,
  });
  };
}

export default createRecordingsSignedUrlHandler();
