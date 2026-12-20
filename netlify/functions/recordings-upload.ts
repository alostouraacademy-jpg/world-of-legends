import crypto from 'node:crypto';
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
  buildStudentRecordingPath,
  deleteRecordingObject,
  MAX_RECORDING_SIZE_BYTES,
  normalizeAudioMimeType,
  SupabaseStorageError,
  uploadRecordingObject,
  validateAudioBuffer,
  type RecordingSubjectId,
} from './_shared/supabaseStorage';
import { assertAcademyDayOpen } from './_shared/academyAccess';
import { isYoungLearnersNoorDay1 } from './_shared/noorDay1YoungLearners';
import { isEnglishKubraDay } from './_shared/englishKubra';

const MIN_DURATION_SECONDS = 1;
const MAX_DURATION_SECONDS = 180;
const MULTIPART_ENVELOPE_OVERHEAD_BYTES = 128_000;

const FORBIDDEN_CLIENT_FIELDS = [
  'stars',
  'starsDelta',
  'status',
  'awardedTier',
  'badges',
  'teacherNote',
  'reviewedBy',
  'reviewedByUid',
  'reviewedByStaffId',
  'reviewedByRole',
  'reviewedAt',
  'reviewDecision',
  'submissionId',
  'taskId',
  'authUid',
  'masteryVerified',
  'submissionRewardNote',
  'approvalStatusMeaning',
  'recordingDataUrl',
  'recordingUrl',
  'storagePath',
  'objectPath',
  'bucket',
  'base64',
  'dataUrl',
  'sha256',
  'approved',
  'decision',
] as const;

interface UploadedRecordingMeta {
  bucket: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  sha256: string;
  uploadedAt: string;
  uploadedByUid: string;
  uploadedByRole: 'student' | 'teacher' | 'supervisor';
}

function getFormString(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  if (value === null) return undefined;
  if (typeof value !== 'string') {
    throw new AuthGuardError(400, `صيغة الحقل (${key}) غير صالحة.`);
  }
  return value.trim();
}

function parseDayField(raw: string | undefined): number {
  if (!raw || !/^[0-9]{1,2}$/.test(raw)) {
    throw new AuthGuardError(400, 'رقم اليوم يجب أن يكون عددًا صحيحًا بين 1 و10.');
  }
  const day = Number(raw);
  if (!Number.isInteger(day) || day < 1 || day > 10) {
    throw new AuthGuardError(400, 'رقم اليوم يجب أن يكون عددًا صحيحًا بين 1 و10.');
  }
  return day;
}

function parseSubjectField(
  raw: string | undefined
): RecordingSubjectId {
  if (
    raw !== 'quran' &&
    raw !== 'noor' &&
    raw !== 'spelling' &&
    raw !== 'english'
  ) {
    throw new AuthGuardError(
      400,
      'التسجيل الصوتي متاح لمواد القرآن الكريم ونور البيان والتهجي ومنهج English كبرى فقط.'
    );
  }
  return raw;
}

function parseDurationField(raw: string | undefined): number {
  if (!raw || raw.length > 16) {
    throw new AuthGuardError(400, 'مدة التسجيل الصوتي مطلوبة.');
  }
  const parsed = Number(raw);
  if (
    !Number.isFinite(parsed) ||
    parsed < MIN_DURATION_SECONDS ||
    parsed > MAX_DURATION_SECONDS
  ) {
    throw new AuthGuardError(
      400,
      `مدة التسجيل الصوتي يجب أن تكون ${MIN_DURATION_SECONDS} ثانية على الأقل ولا تتجاوز ${MAX_DURATION_SECONDS} ثانية.`
    );
  }
  return Math.round(parsed * 100) / 100;
}

function formatPublicRecordingSummary(meta: UploadedRecordingMeta) {
  return {
    bucket: meta.bucket,
    mimeType: meta.mimeType,
    sizeBytes: meta.sizeBytes,
    durationSec: meta.durationSec,
    sha256: meta.sha256,
    uploadedAt: meta.uploadedAt,
    hasRecording: true,
  };
}

function isSpellingSubmissionLocked(subData: Record<string, unknown> | undefined): boolean {
  if (!subData) return false;
  if (subData.spellingLocked === true) return true;
  return (
    subData.status === 'pending_review' ||
    subData.status === 'teacher_approved' ||
    subData.status === 'needs_practice'
  );
}

export interface RecordingsUploadDeps {
  verifyBearerToken?: typeof verifyBearerToken;
  getAdminDb?: typeof getAdminDb;
  uploadRecordingObject?: typeof uploadRecordingObject;
  deleteRecordingObject?: typeof deleteRecordingObject;
}

export function createRecordingsUploadHandler(
  deps: RecordingsUploadDeps = {}
) {
  const verifyTokenFn = deps.verifyBearerToken ?? verifyBearerToken;
  const resolveDbFn = deps.getAdminDb ?? getAdminDb;
  const uploadObjectFn = deps.uploadRecordingObject ?? uploadRecordingObject;
  const deleteObjectFn = deps.deleteRecordingObject ?? deleteRecordingObject;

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
        uploaded: false,
        error: 'طريقة الطلب غير مدعومة.',
      });
    }

    let decoded;
    try {
      decoded = await verifyTokenFn(req);
    } catch (err) {
      if (err instanceof AuthGuardError) {
        return jsonResponse(req, err.status, {
          uploaded: false,
          error: err.message,
        });
      }
    return jsonResponse(req, 401, {
      uploaded: false,
      error: 'فشل التحقق من الهوية.',
    });
  }

  const tokenRole = decoded.role;
  if (
    tokenRole !== 'student' &&
    tokenRole !== 'teacher' &&
    tokenRole !== 'supervisor'
  ) {
    return jsonResponse(req, 403, {
      uploaded: false,
      error: 'صلاحية الحساب غير معتمدة لرفع التسجيلات الصوتية.',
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
        uploaded: false,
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
        uploaded: false,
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
        uploaded: false,
        error: 'حساب المعلمة لا يحتوي على فصول أو مواد مسندة.',
      });
    }
  }

  const contentType = req.headers.get('content-type') || '';
  if (!/^multipart\/form-data\b/i.test(contentType)) {
    return jsonResponse(req, 400, {
      uploaded: false,
      error: 'يجب إرسال التسجيل بصيغة multipart/form-data بدون ترميز Base64.',
    });
  }

  const rawContentLength = req.headers.get('content-length');
  if (rawContentLength) {
    const contentLength = Number(rawContentLength);
    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_RECORDING_SIZE_BYTES + MULTIPART_ENVELOPE_OVERHEAD_BYTES
    ) {
      return jsonResponse(req, 413, {
        uploaded: false,
        error: 'حجم الطلب يتجاوز الحد الأقصى المسموح به للتسجيل (4.5 ميجابايت).',
      });
    }
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return jsonResponse(req, 400, {
      uploaded: false,
      error: 'تعذر قراءة بيانات الملف الصوتي المرسلة.',
    });
  }

  for (const field of FORBIDDEN_CLIENT_FIELDS) {
    if (formData.has(field)) {
      return jsonResponse(req, 400, {
        uploaded: false,
        error:
          'لا يُسمح بإرسال الحقول المحمية أو مسارات التخزين أو النجوم أو Base64 من المتصفح.',
      });
    }
  }

  let day: number;
  let subjectId: RecordingSubjectId;
  let durationSec: number;
  let requestedStudentId: string | undefined;
  let requestedClassroomId: string | undefined;
  let requestedSurahId: string | undefined;
  let requestedAyahRaw: string | undefined;
  let formMimeType: string | undefined;

  try {
    day = parseDayField(getFormString(formData, 'day'));
    subjectId = parseSubjectField(getFormString(formData, 'subjectId'));
    durationSec = parseDurationField(getFormString(formData, 'durationSec'));
    requestedStudentId = getFormString(formData, 'studentId');
    requestedClassroomId = getFormString(formData, 'classroomId');
    requestedSurahId = getFormString(formData, 'surahId');
    requestedAyahRaw = getFormString(formData, 'ayahNumber');
    formMimeType = getFormString(formData, 'mimeType');
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return jsonResponse(req, err.status, {
        uploaded: false,
        error: err.message,
      });
    }
    return jsonResponse(req, 400, {
      uploaded: false,
      error: 'بيانات التسجيل غير صالحة.',
    });
  }

  const dbForAcademy = resolveDbFn();
  const academyUserSnap = await dbForAcademy
    .collection('users')
    .doc(decoded.uid)
    .get();
  const academyUserData = academyUserSnap.exists
    ? academyUserSnap.data()
    : undefined;
  if (
    !academyUserData ||
    academyUserData.active !== true ||
    academyUserData.role !== tokenRole
  ) {
    return jsonResponse(req, 403, {
      uploaded: false,
      error: 'الحساب غير مفعل أو لا يطابق سجل الصلاحيات.',
    });
  }

  try {
    await assertAcademyDayOpen(dbForAcademy, day);
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return jsonResponse(req, err.status, {
        uploaded: false,
        error: err.message,
      });
    }
    return jsonResponse(req, 403, {
      uploaded: false,
      error: `اليوم ${day} مغلق حاليًا في الأكاديمية.`,
    });
  }

  if (subjectId === 'quran') {
    if (requestedSurahId !== undefined && requestedSurahId !== '2') {
      return jsonResponse(req, 400, {
        uploaded: false,
        error: 'السورة المحددة غير مطابقة لورد القرآن المعتمد (سورة البقرة فقط).',
      });
    }
    if (requestedAyahRaw !== undefined) {
      const expectedAyah = day <= 5 ? 285 : 286;
      const parsedAyah = Number(requestedAyahRaw);
      if (!Number.isInteger(parsedAyah) || parsedAyah !== expectedAyah) {
        return jsonResponse(req, 400, {
          uploaded: false,
          error: 'رقم الآية المرسل غير مطابق لورد هذا اليوم من سورة البقرة.',
        });
      }
    }
  }

  let targetStudentId: string;
  if (tokenRole === 'student') {
    targetStudentId = decoded.studentId as string;
    if (
      requestedStudentId !== undefined &&
      requestedStudentId !== targetStudentId
    ) {
      return jsonResponse(req, 403, {
        uploaded: false,
        error: 'غير مصرح للطالب برفع تسجيل نيابةً عن طالب آخر.',
      });
    }
    if (
      requestedClassroomId !== undefined &&
      requestedClassroomId !== decoded.classroomId
    ) {
      return jsonResponse(req, 403, {
        uploaded: false,
        error: 'بيانات الفصل غير مطابقة لهوية الطالب.',
      });
    }
  } else {
    if (!requestedStudentId || !/^[0-9]{4,8}$/.test(requestedStudentId)) {
      return jsonResponse(req, 400, {
        uploaded: false,
        error: 'رقم الطالب مطلوب بصيغة صحيحة.',
      });
    }
    targetStudentId = requestedStudentId;

    if (
      requestedClassroomId !== undefined &&
      !VALID_CLASSROOMS.has(requestedClassroomId)
    ) {
      return jsonResponse(req, 400, {
        uploaded: false,
        error: 'معرّف الفصل غير صالح.',
      });
    }

    if (tokenRole === 'teacher') {
      const tokenSubjects = decoded.subjects as unknown[];
      if (!tokenSubjects.includes(subjectId)) {
        return jsonResponse(req, 403, {
          uploaded: false,
          error: 'غير مصرح: هذه المادة غير مسندة إلى المعلمة.',
        });
      }
    }
  }

  const rawFile = formData.get('file');
  if (
    !rawFile ||
    typeof rawFile === 'string' ||
    typeof (rawFile as Blob).arrayBuffer !== 'function'
  ) {
    return jsonResponse(req, 400, {
      uploaded: false,
      error: 'يجب إرفاق ملف صوتي صالح في الحقل (file).',
    });
  }

  const audioFile = rawFile as Blob;
  if (audioFile.size <= 0) {
    return jsonResponse(req, 400, {
      uploaded: false,
      error: 'الملف الصوتي فارغ.',
    });
  }

  if (audioFile.size > MAX_RECORDING_SIZE_BYTES) {
    return jsonResponse(req, 413, {
      uploaded: false,
      error: 'حجم التسجيل الصوتي يتجاوز الحد الأقصى المسموح به (4.5 ميجابايت).',
    });
  }

  const fileMime = typeof audioFile.type === 'string' ? audioFile.type.trim() : '';
  if (fileMime && formMimeType) {
    if (
      normalizeAudioMimeType(fileMime) !== normalizeAudioMimeType(formMimeType)
    ) {
      return jsonResponse(req, 400, {
        uploaded: false,
        error: 'نوع الملف الصوتي المعلن غير متطابق مع نوع الملف المرفق.',
      });
    }
  }

  const declaredMime = fileMime || formMimeType || '';
  if (!declaredMime) {
    return jsonResponse(req, 400, {
      uploaded: false,
      error: 'نوع الملف الصوتي (MIME type) غير محدد.',
    });
  }

  const bytes = new Uint8Array(await audioFile.arrayBuffer());
  const audioValidation = validateAudioBuffer({
    bytes,
    mimeType: declaredMime,
    maxBytes: MAX_RECORDING_SIZE_BYTES,
  });

  if (!audioValidation.valid) {
    const isTooLarge = bytes.byteLength > MAX_RECORDING_SIZE_BYTES;
    return jsonResponse(req, isTooLarge ? 413 : 400, {
      uploaded: false,
      error: audioValidation.error,
    });
  }

  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');

  const uid = decoded.uid;
  const db = resolveDbFn();
  const userRef = db.collection('users').doc(uid);
  const studentRef = db.collection('students').doc(targetStudentId);
  const submissionId = `${targetStudentId}_${day}_${subjectId}`;
  const subRef = db.collection('submissions').doc(submissionId);
  const auditRef = db.collection('auditLogs').doc();

  // Pre-upload Firestore verification so unauthorized/approved/duplicate requests never upload to Supabase.
  let classroomId: ClassroomId;
  let existingDuplicateMeta: UploadedRecordingMeta | null = null;
  let existingDuplicateAttemptNumber: number | undefined;
  let nextAttemptNumber: number | undefined;

  try {
    const [userSnap, studentSnap, subSnap] = await Promise.all([
      userRef.get(),
      studentRef.get(),
      subRef.get(),
    ]);

    const userData = userSnap.exists ? userSnap.data() : undefined;
    if (!userData || userData.active !== true || userData.role !== tokenRole) {
      return jsonResponse(req, 403, {
        uploaded: false,
        error: 'الحساب غير مفعل أو لا يطابق سجل الصلاحيات.',
      });
    }

    if (tokenRole === 'student') {
      if (
        userData.studentId !== targetStudentId ||
        userData.classroomId !== decoded.classroomId
      ) {
        return jsonResponse(req, 403, {
          uploaded: false,
          error: 'بيانات حساب الطالب غير مطابقة لسجل الصلاحيات.',
        });
      }
    } else {
      if (
        userData.staffId !== decoded.staffId ||
        userData.claimsVersion !== decoded.claimsVersion
      ) {
        return jsonResponse(req, 403, {
          uploaded: false,
          error: 'انتهت صلاحية جلسة الكادر التعليمي أو تغيرت صلاحياته، يرجى إعادة الدخول.',
        });
      }
      if (tokenRole === 'teacher') {
        const docSubjects = Array.isArray(userData.subjects)
          ? (userData.subjects as unknown[])
          : [];
        if (!docSubjects.includes(subjectId)) {
          return jsonResponse(req, 403, {
            uploaded: false,
            error: 'غير مصرح: هذه المادة غير مسندة إلى المعلمة.',
          });
        }
      }
    }

    if (!studentSnap.exists) {
      return jsonResponse(req, 404, {
        uploaded: false,
        error: 'ملف الطالب غير موجود.',
      });
    }

    const studentData = studentSnap.data()!;
    const studentClassroom = studentData.classroomId;
    if (
      studentData.id !== targetStudentId ||
      typeof studentClassroom !== 'string' ||
      !VALID_CLASSROOMS.has(studentClassroom) ||
      typeof studentData.authUid !== 'string' ||
      !studentData.authUid.trim()
    ) {
      return jsonResponse(req, 409, {
        uploaded: false,
        error: 'بيانات ملف الطالب غير صالحة.',
      });
    }

    if (tokenRole === 'student') {
      if (
        studentData.authUid !== uid ||
        studentClassroom !== decoded.classroomId
      ) {
        return jsonResponse(req, 403, {
          uploaded: false,
          error: 'غير مصرح برفع تسجيل لهذا الطالب.',
        });
      }
    } else {
      if (
        requestedClassroomId !== undefined &&
        requestedClassroomId !== studentClassroom
      ) {
        return jsonResponse(req, 409, {
          uploaded: false,
          error: 'الفصل المحدد لا يطابق فصل الطالب.',
        });
      }
      if (tokenRole === 'teacher') {
        const tokenClassrooms = decoded.classrooms as unknown[];
        const docClassrooms = Array.isArray(userData.classrooms)
          ? (userData.classrooms as unknown[])
          : [];
        if (
          !tokenClassrooms.includes(studentClassroom) ||
          !docClassrooms.includes(studentClassroom)
        ) {
          return jsonResponse(req, 403, {
            uploaded: false,
            error: 'غير مصرح: هذا الفصل غير مسند إلى المعلمة.',
          });
        }
      }
    }

    classroomId = studentClassroom as ClassroomId;
    if (subjectId === 'english' && !isEnglishKubraDay(classroomId, day)) {
      return jsonResponse(req, 400, {
        uploaded: false,
        error:
          'التسجيل الصوتي في مادة الإنجليزية متاح فقط لمنهج English كبرى في صفّي القطار ومملكة المرح.',
      });
    }
    if (subjectId === 'spelling' && day !== 5 && day !== 10) {
      return jsonResponse(req, 400, {
        uploaded: false,
        error:
          'التسجيل الصوتي في مادة التهجي متاح لليومين الخامس والعاشر فقط؛ الأيام ١–٤ و٦–٩ للمشاهدة فقط.',
      });
    }
    const isAttemptTrackedNoorDay1 =
      subjectId === 'noor' && isYoungLearnersNoorDay1(classroomId, day);
    const usesAttemptTracking =
      subjectId === 'spelling' || isAttemptTrackedNoorDay1;

    const subData = subSnap.exists ? subSnap.data() : undefined;
    if (subData) {
      if (
        subData.studentId !== targetStudentId ||
        subData.day !== day ||
        subData.subjectId !== subjectId ||
        subData.classroomId !== classroomId
      ) {
        return jsonResponse(req, 409, {
          uploaded: false,
          error: 'تعارض في بيانات سجل الواجب.',
        });
      }

      if (usesAttemptTracking) {
        if (isSpellingSubmissionLocked(subData as Record<string, unknown>)) {
          return jsonResponse(req, 409, {
            uploaded: false,
            error:
              'تم إرسال تسجيل هذا اليوم بالفعل وهو مقفل ولا يمكن استبداله إلا إذا طلبت المعلمة إعادة التسجيل.',
          });
        }
        const existingAttempts = Array.isArray(subData.attempts)
          ? subData.attempts
          : [];
        nextAttemptNumber = existingAttempts.length + 1;
      } else if (subData.status === 'teacher_approved') {
        return jsonResponse(req, 409, {
          uploaded: false,
          error: 'تم اعتماد هذا الواجب مسبقًا من المعلمة ولا يمكن استبدال تسجيله.',
        });
      }

      const prevMeta = subData.recordingMeta as
        | Partial<UploadedRecordingMeta>
        | undefined;
      const allowSameHashDedupe =
        !usesAttemptTracking || subData.status !== 're_record_requested';
      if (
        allowSameHashDedupe &&
        prevMeta &&
        typeof prevMeta.sha256 === 'string' &&
        prevMeta.sha256 === sha256 &&
        typeof prevMeta.storagePath === 'string' &&
        prevMeta.storagePath.trim()
      ) {
        existingDuplicateAttemptNumber =
          typeof subData.lastAttemptNumber === 'number'
            ? subData.lastAttemptNumber
            : undefined;
        existingDuplicateMeta = {
          bucket:
            typeof prevMeta.bucket === 'string'
              ? prevMeta.bucket
              : 'student-recordings',
          storagePath: prevMeta.storagePath,
          mimeType:
            typeof prevMeta.mimeType === 'string'
              ? prevMeta.mimeType
              : audioValidation.normalizedMime,
          sizeBytes:
            typeof prevMeta.sizeBytes === 'number'
              ? prevMeta.sizeBytes
              : bytes.byteLength,
          durationSec:
            typeof prevMeta.durationSec === 'number'
              ? prevMeta.durationSec
              : durationSec,
          sha256: prevMeta.sha256,
          uploadedAt:
            typeof prevMeta.uploadedAt === 'string'
              ? prevMeta.uploadedAt
              : new Date().toISOString(),
          uploadedByUid:
            typeof prevMeta.uploadedByUid === 'string'
              ? prevMeta.uploadedByUid
              : uid,
          uploadedByRole:
            prevMeta.uploadedByRole === 'teacher' ||
            prevMeta.uploadedByRole === 'supervisor' ||
            prevMeta.uploadedByRole === 'student'
              ? prevMeta.uploadedByRole
              : tokenRole,
        };
      }
    } else if (usesAttemptTracking) {
      nextAttemptNumber = 1;
    }
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return jsonResponse(req, err.status, {
        uploaded: false,
        error: err.message,
      });
    }
    return jsonResponse(req, 500, {
      uploaded: false,
      error: 'تعذر التحقق من صلاحيات سجل الواجب.',
    });
  }

  if (existingDuplicateMeta) {
    return jsonResponse(req, 200, {
      uploaded: true,
      deduplicated: true,
      replacedPrevious: false,
      starsAwarded: 0,
      submissionId,
      ...(typeof existingDuplicateAttemptNumber === 'number'
        ? { attemptNumber: existingDuplicateAttemptNumber }
        : {}),
      recording: formatPublicRecordingSummary(existingDuplicateMeta),
    });
  }

  let objectPath: string;
  let uploadResult;
  try {
    objectPath = buildStudentRecordingPath({
      classroomId,
      studentId: targetStudentId,
      day,
      subjectId,
      mimeType: audioValidation.normalizedMime,
      attemptNumber: nextAttemptNumber,
    });

    uploadResult = await uploadObjectFn({
      objectPath,
      data: bytes,
      contentType: audioValidation.normalizedMime,
      upsert: false,
    });
  } catch (err) {
    if (err instanceof SupabaseStorageError) {
      return jsonResponse(req, err.status, {
        uploaded: false,
        error: err.message,
      });
    }
    return jsonResponse(req, 502, {
      uploaded: false,
      error: 'تعذر رفع التسجيل الصوتي إلى التخزين الآمن.',
    });
  }

  const newRecordingMeta: UploadedRecordingMeta = {
    bucket: uploadResult.bucket,
    storagePath: uploadResult.objectPath,
    mimeType: uploadResult.contentType,
    sizeBytes: uploadResult.sizeBytes,
    durationSec,
    sha256,
    uploadedAt: new Date().toISOString(),
    uploadedByUid: uid,
    uploadedByRole: tokenRole,
  };

  let previousStoragePath: string | null = null;
  let deduplicatedInTxMeta: UploadedRecordingMeta | null = null;
  let deduplicatedInTxAttemptNumber: number | undefined;
  let savedAttemptNumber: number | undefined = nextAttemptNumber;

  try {
    await db.runTransaction(async (tx) => {
      const [userSnap, studentSnap, subSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(studentRef),
        tx.get(subRef),
      ]);

      const userData = userSnap.exists ? userSnap.data() : undefined;
      if (!userData || userData.active !== true || userData.role !== tokenRole) {
        throw new AuthGuardError(403, 'الحساب غير مفعل أو لا يطابق سجل الصلاحيات.');
      }

      if (tokenRole === 'student') {
        if (
          userData.studentId !== targetStudentId ||
          userData.classroomId !== decoded.classroomId
        ) {
          throw new AuthGuardError(403, 'بيانات حساب الطالب غير مطابقة لسجل الصلاحيات.');
        }
      } else {
        if (
          userData.staffId !== decoded.staffId ||
          userData.claimsVersion !== decoded.claimsVersion
        ) {
          throw new AuthGuardError(
            403,
            'تغيرت صلاحيات الحساب أثناء العملية، يرجى إعادة تسجيل الدخول.'
          );
        }
        if (tokenRole === 'teacher') {
          const docSubjects = Array.isArray(userData.subjects)
            ? (userData.subjects as unknown[])
            : [];
          if (!docSubjects.includes(subjectId)) {
            throw new AuthGuardError(403, 'غير مصرح: هذه المادة غير مسندة إلى المعلمة.');
          }
        }
      }

      if (!studentSnap.exists) {
        throw new AuthGuardError(404, 'ملف الطالب غير موجود.');
      }

      const studentData = studentSnap.data()!;
      const txClassroom = studentData.classroomId;
      if (
        studentData.id !== targetStudentId ||
        txClassroom !== classroomId ||
        typeof studentData.authUid !== 'string' ||
        !studentData.authUid.trim()
      ) {
        throw new AuthGuardError(409, 'تغيرت بيانات ملف الطالب أثناء الحفظ.');
      }

      if (tokenRole === 'student' && studentData.authUid !== uid) {
        throw new AuthGuardError(403, 'غير مصرح برفع تسجيل لهذا الطالب.');
      }

      if (tokenRole === 'teacher') {
        const docClassrooms = Array.isArray(userData.classrooms)
          ? (userData.classrooms as unknown[])
          : [];
        if (!docClassrooms.includes(txClassroom)) {
          throw new AuthGuardError(403, 'غير مصرح: هذا الفصل غير مسند إلى المعلمة.');
        }
      }

      const usesAttemptTrackingInTx =
        subjectId === 'spelling' ||
        (subjectId === 'noor' && isYoungLearnersNoorDay1(classroomId, day));

      const subData = subSnap.exists ? subSnap.data() : undefined;
      if (subData) {
        if (
          subData.studentId !== targetStudentId ||
          subData.day !== day ||
          subData.subjectId !== subjectId ||
          subData.classroomId !== classroomId
        ) {
          throw new AuthGuardError(409, 'تعارض في بيانات سجل الواجب.');
        }

        if (usesAttemptTrackingInTx) {
          if (isSpellingSubmissionLocked(subData as Record<string, unknown>)) {
            throw new AuthGuardError(
              409,
              'تم إرسال تسجيل هذا اليوم بالفعل وهو مقفل ولا يمكن استبداله إلا إذا طلبت المعلمة إعادة التسجيل.'
            );
          }
        } else if (subData.status === 'teacher_approved') {
          throw new AuthGuardError(
            409,
            'تم اعتماد هذا الواجب مسبقًا من المعلمة ولا يمكن استبدال تسجيله.'
          );
        }

        const prevMeta = subData.recordingMeta as
          | Partial<UploadedRecordingMeta>
          | undefined;
        const allowSameHashDedupeInTx =
          !usesAttemptTrackingInTx || subData.status !== 're_record_requested';
        if (
          allowSameHashDedupeInTx &&
          prevMeta &&
          typeof prevMeta.sha256 === 'string' &&
          prevMeta.sha256 === sha256 &&
          typeof prevMeta.storagePath === 'string' &&
          prevMeta.storagePath.trim()
        ) {
          deduplicatedInTxAttemptNumber =
            typeof subData.lastAttemptNumber === 'number'
              ? subData.lastAttemptNumber
              : undefined;
          deduplicatedInTxMeta = {
            bucket:
              typeof prevMeta.bucket === 'string'
                ? prevMeta.bucket
                : uploadResult.bucket,
            storagePath: prevMeta.storagePath,
            mimeType:
              typeof prevMeta.mimeType === 'string'
                ? prevMeta.mimeType
                : audioValidation.normalizedMime,
            sizeBytes:
              typeof prevMeta.sizeBytes === 'number'
                ? prevMeta.sizeBytes
                : bytes.byteLength,
            durationSec:
              typeof prevMeta.durationSec === 'number'
                ? prevMeta.durationSec
                : durationSec,
            sha256: prevMeta.sha256,
            uploadedAt:
              typeof prevMeta.uploadedAt === 'string'
                ? prevMeta.uploadedAt
                : new Date().toISOString(),
            uploadedByUid:
              typeof prevMeta.uploadedByUid === 'string'
                ? prevMeta.uploadedByUid
                : uid,
            uploadedByRole:
              prevMeta.uploadedByRole === 'teacher' ||
              prevMeta.uploadedByRole === 'supervisor' ||
              prevMeta.uploadedByRole === 'student'
                ? prevMeta.uploadedByRole
                : tokenRole,
          };
          return;
        }

        if (
          !usesAttemptTrackingInTx &&
          prevMeta &&
          typeof prevMeta.storagePath === 'string' &&
          prevMeta.storagePath.trim() &&
          prevMeta.storagePath.trim() !== uploadResult.objectPath
        ) {
          previousStoragePath = prevMeta.storagePath.trim();
        }
      }

      const prevStatus =
        typeof subData?.status === 'string' ? subData.status : 'not_started';
      const prevTier =
        typeof subData?.awardedTier === 'number'
          ? Math.max(0, Math.min(2, Math.floor(subData.awardedTier)))
          : prevStatus === 'pending_review'
          ? 1
          : 0;

      const subWritePayload: Record<string, unknown> = {
        studentId: targetStudentId,
        authUid: studentData.authUid,
        classroomId,
        day,
        subjectId,
        status: prevStatus,
        awardedTier: prevTier,
        recordingMeta: newRecordingMeta,
        updatedAt: FieldValue.serverTimestamp(),
      };

      if (usesAttemptTrackingInTx) {
        const existingAttempts = Array.isArray(subData?.attempts)
          ? [...(subData.attempts as Record<string, unknown>[])]
          : [];
        const attemptNumber = existingAttempts.length + 1;
        existingAttempts.push({
          attemptNumber,
          bucket: newRecordingMeta.bucket,
          storagePath: newRecordingMeta.storagePath,
          mimeType: newRecordingMeta.mimeType,
          sizeBytes: newRecordingMeta.sizeBytes,
          durationSec: newRecordingMeta.durationSec,
          sha256: newRecordingMeta.sha256,
          uploadedAt: newRecordingMeta.uploadedAt,
          uploadedByUid: uid,
          uploadedByRole: tokenRole,
        });
        subWritePayload.attempts = existingAttempts;
        subWritePayload.lastAttemptNumber = attemptNumber;
        subWritePayload.spellingLocked = false;
        savedAttemptNumber = attemptNumber;
      }

      // Never alter stars or badges here; preserve existing submission tier and status.
      tx.set(subRef, subWritePayload, { merge: true });

      tx.set(auditRef, {
        eventType:
          subjectId === 'spelling'
            ? 'spelling_recording_uploaded'
            : usesAttemptTrackingInTx
            ? 'noor_day1_recording_uploaded'
            : previousStoragePath
            ? 'recording_replaced'
            : 'recording_uploaded',
        submissionId,
        studentId: targetStudentId,
        classroomId,
        day,
        subjectId,
        actorUid: uid,
        actorRole: tokenRole,
        bucket: newRecordingMeta.bucket,
        sizeBytes: newRecordingMeta.sizeBytes,
        durationSec: newRecordingMeta.durationSec,
        sha256: newRecordingMeta.sha256,
        createdAt: FieldValue.serverTimestamp(),
      });
    });
  } catch (err) {
    // Cleanup newly uploaded Supabase object so failed metadata writes leave zero orphans.
    await deleteObjectFn({ objectPath: uploadResult.objectPath }).catch(
      () => undefined
    );

    if (err instanceof AuthGuardError) {
      return jsonResponse(req, err.status, {
        uploaded: false,
        error: err.message,
      });
    }
    return jsonResponse(req, 500, {
      uploaded: false,
      error: 'تعذر حفظ بيانات التسجيل الصوتي في قاعدة البيانات، وتم إلغاء الملف المرفوع.',
    });
  }

  if (deduplicatedInTxMeta) {
    await deleteObjectFn({ objectPath: uploadResult.objectPath }).catch(
      () => undefined
    );
    return jsonResponse(req, 200, {
      uploaded: true,
      deduplicated: true,
      replacedPrevious: false,
      starsAwarded: 0,
      submissionId,
      ...(typeof deduplicatedInTxAttemptNumber === 'number'
        ? { attemptNumber: deduplicatedInTxAttemptNumber }
        : {}),
      recording: formatPublicRecordingSummary(deduplicatedInTxMeta),
    });
  }

  let replacedPrevious = false;
  const preserveAllAttempts =
    subjectId === 'spelling' ||
    (subjectId === 'noor' && isYoungLearnersNoorDay1(classroomId, day));
  if (!preserveAllAttempts && previousStoragePath) {
    const deleteResult = await deleteObjectFn({
      objectPath: previousStoragePath,
    }).catch(() => null);
    replacedPrevious = Boolean(deleteResult?.deleted);
  }

  return jsonResponse(req, 200, {
    uploaded: true,
    deduplicated: false,
    replacedPrevious,
    starsAwarded: 0,
    submissionId,
    ...(typeof savedAttemptNumber === 'number'
      ? { attemptNumber: savedAttemptNumber }
      : {}),
    recording: formatPublicRecordingSummary(newRecordingMeta),
  });
  };
}

export default createRecordingsUploadHandler();

