import type { Context } from '@netlify/functions';
import { FieldValue } from 'firebase-admin/firestore';
import {
  AuthGuardError,
  buildCorsHeaders,
  getAdminDb,
  jsonResponse,
  VALID_CLASSROOMS,
  verifyBearerToken,
} from './_shared/authGuard';
import {
  verifyAutoGradedAnswer,
  type AutoGradedSubjectId,
} from './_shared/curriculumKey';
import { assertAcademyDayOpen } from './_shared/academyAccess';
import { isEnglishKubraClassroom } from './_shared/englishKubra';

const FORBIDDEN_CLIENT_FIELDS = [
  'score',
  'stars',
  'starsDelta',
  'status',
  'awardedTier',
  'badges',
  'teacherNote',
  'reviewedBy',
  'submissionId',
  'taskId',
  'authUid',
  'approved',
  'correct',
  'valid',
] as const;

export interface TasksSubmitDeps {
  verifyBearerToken?: typeof verifyBearerToken;
  getAdminDb?: typeof getAdminDb;
}

export function createTasksSubmitHandler(deps: TasksSubmitDeps = {}) {
  const verifyToken = deps.verifyBearerToken ?? verifyBearerToken;
  const resolveDb = deps.getAdminDb ?? getAdminDb;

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
      decoded = await verifyToken(req);
    } catch (err) {
      if (err instanceof AuthGuardError) {
        return jsonResponse(req, err.status, { error: err.message });
      }
      return jsonResponse(req, 401, { error: 'فشل التحقق من الهوية.' });
    }

    if (
      decoded.role !== 'student' ||
      typeof decoded.studentId !== 'string' ||
    !/^[0-9]{4,8}$/.test(decoded.studentId) ||
    typeof decoded.classroomId !== 'string' ||
    !VALID_CLASSROOMS.has(decoded.classroomId)
  ) {
    return jsonResponse(req, 403, {
      error: 'هذه الخدمة مخصصة لحسابات الطلاب الموثقة فقط.',
    });
  }

  const uid = decoded.uid;
  const studentId = decoded.studentId;
  const classroomId = decoded.classroomId;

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

  // Reject any attempt to target another student or classroom
  if (body.studentId !== undefined && body.studentId !== studentId) {
    return jsonResponse(req, 403, {
      error: 'غير مصرح بإرسال واجب لطالب آخر.',
    });
  }
  if (body.classroomId !== undefined && body.classroomId !== classroomId) {
    return jsonResponse(req, 403, {
      error: 'بيانات الفصل غير مطابقة لهوية الطالب.',
    });
  }

  // Reject any client attempt to dictate score, stars, status, badges, or document IDs
  for (const field of FORBIDDEN_CLIENT_FIELDS) {
    if (body[field] !== undefined) {
      return jsonResponse(req, 400, {
        error: 'لا يُسمح بإرسال الدرجة أو النجوم أو حالة الاعتماد أو معرف المهمة من المتصفح.',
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
  if (subjectId !== 'english' && subjectId !== 'math' && subjectId !== 'spelling') {
    return jsonResponse(req, 400, {
      error: 'المادة غير مدعومة في مسار التحقق التلقائي.',
    });
  }

  // Verify authoritative active student status in Firestore (Admin SDK bypasses rules)
  const db = resolveDb();
  const userSnap = await db.collection('users').doc(uid).get();
  const userData = userSnap.exists ? userSnap.data() : undefined;
  if (
    !userData ||
    userData.role !== 'student' ||
    userData.active !== true ||
    userData.studentId !== studentId ||
    userData.classroomId !== classroomId
  ) {
    return jsonResponse(req, 403, {
      error: 'حساب الطالب غير مفعل أو غير مطابق لسجل الصلاحيات.',
    });
  }

  try {
    await assertAcademyDayOpen(db, day);
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return jsonResponse(req, err.status, { error: err.message });
    }
    return jsonResponse(req, 403, {
      error: `اليوم ${day} مغلق حاليًا في الأكاديمية.`,
    });
  }

  if (subjectId === 'spelling') {
    return jsonResponse(req, 400, {
      error: 'مهام التهجي التفاعلية غير مفعلة في هذه المرحلة.',
    });
  }

  if (subjectId === 'english' && isEnglishKubraClassroom(classroomId)) {
    return jsonResponse(req, 400, {
      approved: false,
      starsAwarded: 0,
      error:
        'مادة الإنجليزية في صفّي القطار ومملكة المرح (منهج English كبرى) تتطلب التسجيل الصوتي والمراجعة اليدوية ولا تقبل التصحيح التلقائي.',
    });
  }

  // Server-side curriculum verification scoped by trusted session classroomId BEFORE any database write
  const verification = verifyAutoGradedAnswer(
    day,
    subjectId as AutoGradedSubjectId,
    body.answer,
    { classroomId }
  );

  if (!verification.valid) {
    return jsonResponse(req, 400, {
      approved: false,
      starsAwarded: 0,
      error: verification.error,
    });
  }

  if (!verification.correct) {
    // Do NOT grant stars, do NOT deduct existing stars, and do NOT approve task
    return jsonResponse(req, 200, {
      approved: false,
      starsAwarded: 0,
      score: 0,
      feedback: verification.feedback,
    });
  }

  // Server constructs deterministic submission ID — never client-supplied
  const submissionId = `${studentId}_${day}_${subjectId}`;
  const studentRef = db.collection('students').doc(studentId);
  const subRef = db.collection('submissions').doc(submissionId);

  try {
    const txResult = await db.runTransaction(async (tx) => {
      const [studentSnap, subSnap] = await Promise.all([
        tx.get(studentRef),
        tx.get(subRef),
      ]);

      if (!studentSnap.exists) {
        throw new AuthGuardError(404, 'ملف الطالب غير موجود.');
      }

      const studentData = studentSnap.data()!;
      if (
        studentData.id !== studentId ||
        studentData.authUid !== uid ||
        studentData.classroomId !== classroomId
      ) {
        throw new AuthGuardError(403, 'بيانات ملف الطالب غير متطابقة مع الهوية.');
      }

      const subData = subSnap.exists ? subSnap.data() : undefined;
      if (
        subData &&
        (subData.studentId !== studentId ||
          subData.day !== day ||
          subData.subjectId !== subjectId)
      ) {
        throw new AuthGuardError(409, 'تعارض في بيانات سجل التسليم.');
      }

      const prevStatus =
        typeof subData?.status === 'string' ? subData.status : 'not_started';

      let prevTier = 0;
      if (typeof subData?.awardedTier === 'number') {
        prevTier = Math.max(0, Math.min(2, Math.floor(subData.awardedTier)));
      } else if (
        prevStatus === 'auto_approved' ||
        prevStatus === 'teacher_approved'
      ) {
        prevTier = 2;
      } else if (prevStatus === 'pending_review') {
        prevTier = 1;
      }

      const starsDelta = Math.max(0, 2 - prevTier);
      const currentStars =
        typeof studentData.stars === 'number' && Number.isInteger(studentData.stars)
          ? studentData.stars
          : 0;
      const nextStars = currentStars + starsDelta;

      const existingBadges = Array.isArray(studentData.badges)
        ? studentData.badges.filter((b): b is string => typeof b === 'string')
        : [];
      const badgeSet = new Set<string>(existingBadges);
      const hadBadge = badgeSet.has(verification.badgeName);
      badgeSet.add(verification.badgeName);
      const nextBadges = Array.from(badgeSet);

      const finalStatus =
        prevStatus === 'teacher_approved' ? 'teacher_approved' : 'auto_approved';

      tx.set(
        subRef,
        {
          studentId,
          authUid: uid,
          classroomId,
          day,
          subjectId,
          status: finalStatus,
          score: 100,
          awardedTier: 2,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      if (starsDelta > 0 || !hadBadge) {
        tx.update(studentRef, {
          stars: nextStars,
          badges: nextBadges,
        });
      }

      return {
        approved: true,
        status: finalStatus,
        score: 100,
        starsAwarded: starsDelta,
        totalStars: nextStars,
        badges: nextBadges,
        alreadyCompleted: starsDelta === 0,
      };
    });

    return jsonResponse(req, 200, {
      ...txResult,
      feedback: verification.feedback,
    });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return jsonResponse(req, err.status, { error: err.message });
    }
    return jsonResponse(req, 500, {
      error: 'تعذر حفظ نتيجة التسليم، يرجى المحاولة مرة أخرى.',
    });
  }
  };
}

export default createTasksSubmitHandler();
