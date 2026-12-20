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
  getBadgeNameForSubject,
  type ManualSubjectId,
} from './_shared/curriculumKey';
import { isYoungLearnersNoorDay1 } from './_shared/noorDay1YoungLearners';
import { isEnglishKubraClassroom } from './_shared/englishKubra';

const VALID_SUBJECTS: ReadonlySet<string> = new Set([
  'english',
  'noor',
  'quran',
  'math',
  'spelling',
]);

const FORBIDDEN_CLIENT_FIELDS = [
  'stars',
  'starsDelta',
  'awardedTier',
  'badges',
  'score',
  'status',
  'reviewedBy',
  'reviewedByUid',
  'reviewedByStaffId',
  'reviewedByRole',
  'reviewedAt',
  'noteUpdatedAt',
  'noteUpdatedBy',
  'noteUpdatedByUid',
  'noteUpdatedByStaffId',
  'noteUpdatedByRole',
  'noteAttemptNumber',
  'submissionId',
  'taskId',
  'authUid',
  'classroomId',
  'masteryVerified',
  'submissionRewardNote',
  'approvalStatusMeaning',
  'approved',
] as const;

const SUBMISSION_REWARD_MEANING =
  'مكافأة إرسال الواجب — ليست إثبات إتقان وتنتظر اعتماد المعلمة';

const APPROVAL_STATUS_MEANING =
  'تم التحقق من الإتقان واعتماد المعلمة (+1 نجمة اعتماد عند الاعتماد الأول)';

const RETURNED_STATUS_MEANING =
  'أُعيد الواجب للمراجعة — تبقى نجمة الإرسال كمكافأة تسليم دون خصم أو تكرار للنجوم';

function sanitizeTeacherNote(rawNote: unknown): {
  valid: boolean;
  value: string;
  error?: string;
} {
  if (rawNote === undefined || rawNote === null) {
    return { valid: true, value: '' };
  }
  if (typeof rawNote !== 'string') {
    return {
      valid: false,
      value: '',
      error: 'ملاحظة المعلمة يجب أن تكون نصًا صالحًا.',
    };
  }
  const cleaned = rawNote.replace(/[\x00-\x1F\x7F]/g, ' ').trim();
  if (cleaned.length > 300) {
    return {
      valid: false,
      value: '',
      error: 'ملاحظة المعلمة يجب ألا تتجاوز 300 حرف.',
    };
  }
  return { valid: true, value: cleaned };
}

export interface TasksReviewDeps {
  verifyBearerToken?: typeof verifyBearerToken;
  getAdminDb?: typeof getAdminDb;
}

export function createTasksReviewHandler(deps: TasksReviewDeps = {}) {
  const verifyTokenFn = deps.verifyBearerToken ?? verifyBearerToken;
  const resolveDbFn = deps.getAdminDb ?? getAdminDb;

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
  if (tokenRole !== 'teacher' && tokenRole !== 'supervisor') {
    return jsonResponse(req, 403, {
      error: 'غير مصرح: هذه الخدمة مخصصة للمعلمات والمشرفة فقط.',
    });
  }

  const tokenStaffId = decoded.staffId;
  const tokenClaimsVersion = decoded.claimsVersion;
  if (
    typeof tokenStaffId !== 'string' ||
    !tokenStaffId.trim() ||
    typeof tokenClaimsVersion !== 'number' ||
    !Number.isInteger(tokenClaimsVersion)
  ) {
    return jsonResponse(req, 403, {
      error: 'بيانات صلاحية الحساب غير مكتملة.',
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
        reviewed: false,
        starsAwarded: 0,
        error:
          'لا يُسمح بإرسال النجوم أو الحالة أو اسم المراجع أو معرف السجل من المتصفح.',
      });
    }
  }

  const studentId = body.studentId;
  if (typeof studentId !== 'string' || !/^[0-9]{4,8}$/.test(studentId)) {
    return jsonResponse(req, 400, {
      reviewed: false,
      starsAwarded: 0,
      error: 'رقم الطالب غير صالح.',
    });
  }

  const day = body.day;
  if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 10) {
    return jsonResponse(req, 400, {
      reviewed: false,
      starsAwarded: 0,
      error: 'رقم اليوم يجب أن يكون عددًا صحيحًا بين 1 و10.',
    });
  }

  const subjectId = body.subjectId;
  if (typeof subjectId !== 'string' || !VALID_SUBJECTS.has(subjectId)) {
    return jsonResponse(req, 400, {
      reviewed: false,
      starsAwarded: 0,
      error: 'المادة المحددة غير صالحة.',
    });
  }

  const decision = body.decision;
  const isSaveNoteDecision = decision === 'save_note';
  if (subjectId === 'spelling') {
    if (
      decision !== 'mastered' &&
      decision !== 'needs_practice' &&
      decision !== 're_record' &&
      !isSaveNoteDecision
    ) {
      return jsonResponse(req, 400, {
        reviewed: false,
        starsAwarded: 0,
        error:
          'قرار التقييم المسموح لمادة التهجي هو: متقن (mastered)، يحتاج تدريبًا (needs_practice)، إعادة التسجيل (re_record)، أو حفظ ملاحظة (save_note).',
      });
    }
  } else if (subjectId === 'noor' && day === 1) {
    if (
      decision !== 'mastered' &&
      decision !== 'needs_practice' &&
      decision !== 're_record' &&
      decision !== 'approve' &&
      decision !== 'return_for_review' &&
      !isSaveNoteDecision
    ) {
      return jsonResponse(req, 400, {
        reviewed: false,
        starsAwarded: 0,
        error:
          'قرار التقييم غير صالح لدرس اليوم الأول في نور البيان.',
      });
    }
  } else if (
    decision !== 'approve' &&
    decision !== 'return_for_review' &&
    !isSaveNoteDecision
  ) {
    return jsonResponse(req, 400, {
      reviewed: false,
      starsAwarded: 0,
      error:
        'القرار المسموح هو الاعتماد (approve) أو الإعادة للمراجعة (return_for_review) أو حفظ ملاحظة (save_note) فقط.',
    });
  }

  let requestedAttemptNumber: number | undefined;
  if (body.attemptNumber !== undefined) {
    if (
      typeof body.attemptNumber !== 'number' ||
      !Number.isInteger(body.attemptNumber) ||
      body.attemptNumber < 1 ||
      body.attemptNumber > 100
    ) {
      return jsonResponse(req, 400, {
        reviewed: false,
        starsAwarded: 0,
        error: 'رقم المحاولة يجب أن يكون عددًا صحيحًا بين 1 و100.',
      });
    }
    if (!isSaveNoteDecision) {
      return jsonResponse(req, 400, {
        reviewed: false,
        starsAwarded: 0,
        error: 'تحديد رقم المحاولة مسموح عند حفظ ملاحظة المعلمة فقط.',
      });
    }
    requestedAttemptNumber = body.attemptNumber;
  }

  const noteResult = sanitizeTeacherNote(body.teacherNote);
  if (!noteResult.valid) {
    return jsonResponse(req, 400, {
      reviewed: false,
      starsAwarded: 0,
      error: noteResult.error,
    });
  }
  if (isSaveNoteDecision && !noteResult.value) {
    return jsonResponse(req, 400, {
      reviewed: false,
      starsAwarded: 0,
      error: 'يرجى كتابة ملاحظة المعلمة قبل الحفظ.',
    });
  }

  const uid = decoded.uid;
  const db = resolveDbFn();
  const userRef = db.collection('users').doc(uid);
  const studentRef = db.collection('students').doc(studentId);
  const submissionId = `${studentId}_${day}_${subjectId}`;
  const subRef = db.collection('submissions').doc(submissionId);
  const auditRef = db.collection('auditLogs').doc();

  try {
    const txResult = await db.runTransaction(async (tx) => {
      const [userSnap, studentSnap, subSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(studentRef),
        tx.get(subRef),
      ]);

      const userData = userSnap.exists ? userSnap.data() : undefined;
      if (
        !userData ||
        userData.active !== true ||
        userData.role !== tokenRole ||
        userData.staffId !== tokenStaffId ||
        userData.claimsVersion !== tokenClaimsVersion
      ) {
        throw new AuthGuardError(
          403,
          'حساب المراجعة غير مفعل أو تغيرت صلاحياته، يرجى إعادة تسجيل الدخول.'
        );
      }

      if (tokenRole === 'teacher') {
        const tokenSubjects = decoded.subjects as unknown[];
        const docSubjects = Array.isArray(userData.subjects)
          ? (userData.subjects as unknown[])
          : [];
        if (
          !tokenSubjects.includes(subjectId) ||
          !docSubjects.includes(subjectId)
        ) {
          throw new AuthGuardError(
            403,
            'غير مصرح: هذه المادة غير مسندة إلى المعلمة.'
          );
        }
      }

      if (!studentSnap.exists) {
        throw new AuthGuardError(404, 'ملف الطالب غير موجود.');
      }

      const studentData = studentSnap.data()!;
      const classroomId = studentData.classroomId;
      if (
        studentData.id !== studentId ||
        typeof classroomId !== 'string' ||
        !VALID_CLASSROOMS.has(classroomId)
      ) {
        throw new AuthGuardError(409, 'بيانات ملف الطالب غير صالحة.');
      }

      if (tokenRole === 'teacher') {
        const tokenClassrooms = decoded.classrooms as unknown[];
        const docClassrooms = Array.isArray(userData.classrooms)
          ? (userData.classrooms as unknown[])
          : [];
        if (
          !tokenClassrooms.includes(classroomId) ||
          !docClassrooms.includes(classroomId)
        ) {
          throw new AuthGuardError(
            403,
            'غير مصرح: هذا الفصل غير مسند إلى المعلمة.'
          );
        }
      }

      const isEnglishKubraTarget =
        subjectId === 'english' && isEnglishKubraClassroom(classroomId);
      const isAutoGradedEnglishNoteTarget =
        subjectId === 'english' && !isEnglishKubraTarget && isSaveNoteDecision;
      if (
        subjectId !== 'noor' &&
        subjectId !== 'quran' &&
        subjectId !== 'spelling' &&
        !isEnglishKubraTarget &&
        !isAutoGradedEnglishNoteTarget
      ) {
        throw new AuthGuardError(
          400,
          'هذه الخدمة مخصصة لمراجعة واجبات القرآن الكريم ونور البيان والتهجي ومنهج English كبرى (القطار ومملكة المرح) أو حفظ ملاحظات الإنجليزية للصغرى فقط.'
        );
      }

      const subData = subSnap.exists ? subSnap.data() : undefined;
      const prevStatus =
        typeof subData?.status === 'string' ? subData.status : 'not_started';

      if (!subSnap.exists || !subData || prevStatus === 'not_started') {
        throw new AuthGuardError(
          409,
          'لم يرسل الطالب هذا الواجب بعد، لا يمكن مراجعته أو إضافة ملاحظة قبل التسليم.'
        );
      }

      if (
        subData.studentId !== studentId ||
        subData.day !== day ||
        subData.subjectId !== subjectId ||
        subData.classroomId !== classroomId
      ) {
        throw new AuthGuardError(409, 'تعارض في بيانات سجل التسليم.');
      }

      let prevTier = 0;
      if (typeof subData.awardedTier === 'number') {
        prevTier = Math.max(0, Math.min(2, Math.floor(subData.awardedTier)));
      } else if (
        prevStatus === 'auto_approved' ||
        prevStatus === 'teacher_approved'
      ) {
        prevTier = 2;
      } else if (prevStatus === 'pending_review') {
        prevTier = 1;
      }

      const reviewerName =
        typeof userData.name === 'string' && userData.name.trim()
          ? userData.name.trim()
          : tokenStaffId;

      const currentStars =
        typeof studentData.stars === 'number' && Number.isInteger(studentData.stars)
          ? studentData.stars
          : 0;

      const existingBadges = Array.isArray(studentData.badges)
        ? studentData.badges.filter((b): b is string => typeof b === 'string')
        : [];

      const existingRewardNote =
        typeof subData.submissionRewardNote === 'string' &&
        subData.submissionRewardNote.trim()
          ? subData.submissionRewardNote
          : SUBMISSION_REWARD_MEANING;

      if (isSaveNoteDecision) {
        const noteUpdatedAtIso = new Date().toISOString();
        const existingAttempts = Array.isArray(subData.attempts)
          ? [...(subData.attempts as Record<string, unknown>[])]
          : [];
        let resolvedAttemptNumber =
          requestedAttemptNumber ??
          (typeof subData.lastAttemptNumber === 'number' &&
          Number.isInteger(subData.lastAttemptNumber)
            ? subData.lastAttemptNumber
            : existingAttempts.length > 0
            ? Number(
                existingAttempts[existingAttempts.length - 1]?.attemptNumber ??
                  existingAttempts.length
              )
            : 1);

        if (existingAttempts.length > 0) {
          let matchIdx = existingAttempts.findIndex(
            (att) => Number(att?.attemptNumber) === resolvedAttemptNumber
          );
          if (matchIdx === -1) {
            if (requestedAttemptNumber !== undefined) {
              throw new AuthGuardError(
                400,
                'رقم المحاولة المحدد غير موجود لهذا التسليم.'
              );
            }
            matchIdx = existingAttempts.length - 1;
            resolvedAttemptNumber = Number(
              existingAttempts[matchIdx]?.attemptNumber ?? existingAttempts.length
            );
          }
          existingAttempts[matchIdx] = {
            ...existingAttempts[matchIdx],
            teacherNote: noteResult.value,
            noteUpdatedAt: noteUpdatedAtIso,
            noteUpdatedBy: reviewerName,
          };
        }

        const noteUpdateFields: Record<string, unknown> = {
          teacherNote: noteResult.value,
          noteUpdatedAt: FieldValue.serverTimestamp(),
          noteUpdatedBy: reviewerName,
          noteUpdatedByUid: uid,
          noteUpdatedByStaffId: tokenStaffId,
          noteUpdatedByRole: tokenRole,
          noteAttemptNumber: resolvedAttemptNumber,
          updatedAt: FieldValue.serverTimestamp(),
        };
        if (existingAttempts.length > 0) {
          noteUpdateFields.attempts = existingAttempts;
        }

        tx.set(subRef, noteUpdateFields, { merge: true });

        // Deterministic audit doc id prevents duplicate note log accumulation across edits
        const noteAuditRef = db.collection('auditLogs').doc(`note_${submissionId}`);
        tx.set(noteAuditRef, {
          eventType: 'teacher_note_saved',
          submissionId,
          studentId,
          classroomId,
          day,
          subjectId,
          actorUid: uid,
          actorStaffId: tokenStaffId,
          actorRole: tokenRole,
          actorName: reviewerName,
          statusPreserved: prevStatus,
          attemptNumber: resolvedAttemptNumber,
          teacherNote: noteResult.value,
          updatedAt: FieldValue.serverTimestamp(),
        });

        const preservedReviewer =
          typeof subData.reviewedBy === 'string' && subData.reviewedBy.trim()
            ? subData.reviewedBy.trim()
            : reviewerName;
        const preservedEvaluation =
          subData.spellingEvaluation === 'mastered' ||
          subData.spellingEvaluation === 'needs_practice' ||
          subData.spellingEvaluation === 're_record'
            ? subData.spellingEvaluation
            : undefined;

        return {
          reviewed: true,
          decision: 'save_note' as const,
          status: prevStatus,
          ...(preservedEvaluation
            ? { spellingEvaluation: preservedEvaluation }
            : {}),
          ...(typeof subData.spellingLocked === 'boolean'
            ? { spellingLocked: subData.spellingLocked }
            : {}),
          masteryVerified: Boolean(subData.masteryVerified),
          awardedTier: prevTier,
          starsAwarded: 0,
          totalStars: currentStars,
          badges: existingBadges,
          reviewedBy: preservedReviewer,
          teacherNote: noteResult.value,
          noteUpdatedAt: noteUpdatedAtIso,
          noteUpdatedBy: reviewerName,
          noteAttemptNumber: resolvedAttemptNumber,
          alreadyApproved:
            prevStatus === 'auto_approved' || prevStatus === 'teacher_approved',
        };
      }

      const isYoungLearnersNoorDay1Target =
        subjectId === 'noor' && isYoungLearnersNoorDay1(classroomId, day);

      if (isYoungLearnersNoorDay1Target) {
        if (
          decision !== 'mastered' &&
          decision !== 'needs_practice' &&
          decision !== 're_record'
        ) {
          throw new AuthGuardError(
            400,
            'قرار التقييم المسموح لليوم الأول في نور البيان للصغرى هو: متقن (mastered)، يحتاج تدريبًا (needs_practice)، أو إعادة التسجيل (re_record).'
          );
        }
      } else if (isEnglishKubraTarget) {
        if (decision !== 'approve' && decision !== 'return_for_review') {
          throw new AuthGuardError(
            400,
            'القرار المسموح لمنهج English كبرى هو الاعتماد (approve) أو الإعادة للمراجعة (return_for_review) فقط.'
          );
        }
      } else if (subjectId === 'noor' && day === 1) {
        if (decision !== 'approve' && decision !== 'return_for_review') {
          throw new AuthGuardError(
            400,
            'القرار المسموح لبقية الفصول في نور البيان هو الاعتماد (approve) أو الإعادة للمراجعة (return_for_review) فقط.'
          );
        }
      }

      if (subjectId === 'spelling' || isYoungLearnersNoorDay1Target) {
        const threeWayDecision = decision as
          | 'mastered'
          | 'needs_practice'
          | 're_record';
        const nextStatus =
          threeWayDecision === 'mastered'
            ? ('teacher_approved' as const)
            : threeWayDecision === 'needs_practice'
            ? ('needs_practice' as const)
            : ('re_record_requested' as const);
        const spellingLocked = threeWayDecision !== 're_record';
        const masteryVerified = threeWayDecision === 'mastered';
        const finalNote =
          noteResult.value ||
          (threeWayDecision === 'mastered'
            ? 'أحسنت يا بطل! قراءة متقنة ورائعة'
            : threeWayDecision === 'needs_practice'
            ? 'قراءة جميلة، يحتاج البطل إلى مزيد من التدريب'
            : 'يرجى إعادة تسجيل قراءة الدرس وإرسالها للمعلمة');
        const reviewedAtIso = new Date().toISOString();

        const existingAttempts = Array.isArray(subData.attempts)
          ? [...(subData.attempts as Record<string, unknown>[])]
          : [];
        const activeAttemptNumber =
          typeof subData.lastAttemptNumber === 'number'
            ? subData.lastAttemptNumber
            : existingAttempts.length > 0
            ? Number(
                existingAttempts[existingAttempts.length - 1]?.attemptNumber ??
                  existingAttempts.length
              )
            : 1;

        const existingHistory = Array.isArray(subData.reviewHistory)
          ? [...(subData.reviewHistory as Record<string, unknown>[])]
          : [];
        const lastHistoryEntry =
          existingHistory.length > 0
            ? existingHistory[existingHistory.length - 1]
            : undefined;
        const lastHistoryNote =
          typeof lastHistoryEntry?.teacherNote === 'string'
            ? lastHistoryEntry.teacherNote
            : '';
        const existingTeacherNote =
          typeof subData.teacherNote === 'string' ? subData.teacherNote : '';

        const isDuplicateIdenticalReview =
          prevStatus === nextStatus &&
          subData.spellingEvaluation === threeWayDecision &&
          existingTeacherNote === finalNote &&
          Boolean(lastHistoryEntry) &&
          lastHistoryEntry?.attemptNumber === activeAttemptNumber &&
          lastHistoryEntry?.decision === threeWayDecision &&
          lastHistoryNote === finalNote;

        if (isDuplicateIdenticalReview) {
          const preservedBadges =
            isYoungLearnersNoorDay1Target && threeWayDecision === 'mastered'
              ? Array.from(
                  new Set([...existingBadges, getBadgeNameForSubject('noor')])
                )
              : existingBadges;
          const preservedReviewer =
            typeof subData.reviewedBy === 'string' && subData.reviewedBy.trim()
              ? subData.reviewedBy.trim()
              : reviewerName;
          return {
            reviewed: true,
            decision: threeWayDecision,
            status: nextStatus,
            spellingEvaluation: threeWayDecision,
            spellingLocked,
            masteryVerified,
            awardedTier: isYoungLearnersNoorDay1Target ? prevTier : 0,
            starsAwarded: 0,
            totalStars: currentStars,
            badges: preservedBadges,
            reviewedBy: preservedReviewer,
            teacherNote: finalNote,
            alreadyApproved: threeWayDecision === 'mastered',
          };
        }

        if (existingAttempts.length > 0) {
          const lastIdx = existingAttempts.length - 1;
          existingAttempts[lastIdx] = {
            ...existingAttempts[lastIdx],
            evaluation: threeWayDecision,
            teacherNote: finalNote,
            noteUpdatedAt: reviewedAtIso,
            noteUpdatedBy: reviewerName,
            reviewedBy: reviewerName,
            reviewedByStaffId: tokenStaffId,
            reviewedByRole: tokenRole,
            reviewedAt: reviewedAtIso,
          };
        }

        existingHistory.push({
          attemptNumber: activeAttemptNumber,
          decision: threeWayDecision,
          status: nextStatus,
          teacherNote: finalNote,
          reviewedBy: reviewerName,
          reviewedByStaffId: tokenStaffId,
          reviewedByRole: tokenRole,
          reviewedAt: reviewedAtIso,
        });

        // Noor Day 1 keeps Noor's +1 submission star + +1 mastery star + badge on mastered.
        // Spelling remains 0 stars.
        let starsDelta = 0;
        let nextTier = prevTier;
        let nextStars = currentStars;
        let nextBadges = existingBadges;
        let alreadyApproved = false;

        if (isYoungLearnersNoorDay1Target) {
          if (threeWayDecision === 'mastered') {
            starsDelta = Math.max(0, 2 - prevTier);
            nextTier = Math.max(prevTier, 2);
            nextStars = currentStars + starsDelta;
            const badgeName = getBadgeNameForSubject('noor');
            const badgeSet = new Set<string>(existingBadges);
            const hadBadge = badgeSet.has(badgeName);
            badgeSet.add(badgeName);
            nextBadges = Array.from(badgeSet);
            alreadyApproved = starsDelta === 0;

            if (starsDelta > 0 || !hadBadge) {
              tx.update(studentRef, {
                stars: nextStars,
                badges: nextBadges,
              });
            }
          } else {
            nextTier = prevTier;
            starsDelta = 0;
          }
        } else {
          nextTier = 0;
          alreadyApproved =
            threeWayDecision === 'mastered' && prevStatus === 'teacher_approved';
        }

        tx.set(
          subRef,
          {
            status: nextStatus,
            spellingEvaluation: threeWayDecision,
            spellingLocked,
            masteryVerified,
            reviewDecision: threeWayDecision,
            reviewedBy: reviewerName,
            reviewedByUid: uid,
            reviewedByStaffId: tokenStaffId,
            reviewedByRole: tokenRole,
            reviewedAt: FieldValue.serverTimestamp(),
            teacherNote: finalNote,
            noteUpdatedAt: FieldValue.serverTimestamp(),
            noteUpdatedBy: reviewerName,
            noteAttemptNumber: activeAttemptNumber,
            ...(isYoungLearnersNoorDay1Target
              ? {
                  awardedTier: nextTier,
                  submissionRewardNote: existingRewardNote,
                  approvalStatusMeaning:
                    threeWayDecision === 'mastered'
                      ? APPROVAL_STATUS_MEANING
                      : RETURNED_STATUS_MEANING,
                }
              : {}),
            attempts: existingAttempts,
            reviewHistory: existingHistory,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        tx.set(auditRef, {
          eventType: isYoungLearnersNoorDay1Target
            ? 'noor_day1_submission_reviewed'
            : 'spelling_submission_reviewed',
          submissionId,
          studentId,
          classroomId,
          day,
          subjectId,
          actorUid: uid,
          actorStaffId: tokenStaffId,
          actorRole: tokenRole,
          actorName: reviewerName,
          previousStatus: prevStatus,
          newStatus: nextStatus,
          spellingEvaluation: threeWayDecision,
          spellingLocked,
          attemptNumber: activeAttemptNumber,
          ...(isYoungLearnersNoorDay1Target
            ? {
                previousAwardedTier: prevTier,
                newAwardedTier: nextTier,
              }
            : {}),
          starsDelta,
          masteryVerified,
          teacherNote: finalNote,
          createdAt: FieldValue.serverTimestamp(),
        });

        return {
          reviewed: true,
          decision: threeWayDecision,
          status: nextStatus,
          spellingEvaluation: threeWayDecision,
          spellingLocked,
          masteryVerified,
          awardedTier: nextTier,
          starsAwarded: starsDelta,
          totalStars: nextStars,
          badges: nextBadges,
          reviewedBy: reviewerName,
          teacherNote: finalNote,
          noteUpdatedAt: reviewedAtIso,
          noteUpdatedBy: reviewerName,
          noteAttemptNumber: activeAttemptNumber,
          alreadyApproved,
        };
      }

      if (decision === 'approve') {
        const starsDelta = Math.max(0, 2 - prevTier);
        const nextTier = Math.max(prevTier, 2);
        const nextStars = currentStars + starsDelta;
        const badgeName = getBadgeNameForSubject(subjectId as ManualSubjectId);
        const badgeSet = new Set<string>(existingBadges);
        const hadBadge = badgeSet.has(badgeName);
        badgeSet.add(badgeName);
        const nextBadges = Array.from(badgeSet);
        const finalNote = noteResult.value || 'أحسنت يا بطل! عمل رائع';
        const noteUpdatedAtIso = new Date().toISOString();

        tx.set(
          subRef,
          {
            status: 'teacher_approved',
            awardedTier: nextTier,
            masteryVerified: true,
            reviewDecision: 'approve',
            reviewedBy: reviewerName,
            reviewedByUid: uid,
            reviewedByStaffId: tokenStaffId,
            reviewedByRole: tokenRole,
            reviewedAt: FieldValue.serverTimestamp(),
            teacherNote: finalNote,
            noteUpdatedAt: FieldValue.serverTimestamp(),
            noteUpdatedBy: reviewerName,
            submissionRewardNote: existingRewardNote,
            approvalStatusMeaning: APPROVAL_STATUS_MEANING,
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

        tx.set(auditRef, {
          eventType: 'submission_approved',
          submissionId,
          studentId,
          classroomId,
          day,
          subjectId,
          actorUid: uid,
          actorStaffId: tokenStaffId,
          actorRole: tokenRole,
          actorName: reviewerName,
          previousStatus: prevStatus,
          newStatus: 'teacher_approved',
          previousAwardedTier: prevTier,
          newAwardedTier: nextTier,
          starsDelta,
          masteryVerified: true,
          teacherNote: finalNote,
          rewardMeaning: APPROVAL_STATUS_MEANING,
          createdAt: FieldValue.serverTimestamp(),
        });

        return {
          reviewed: true,
          decision: 'approve' as const,
          status: 'teacher_approved' as const,
          masteryVerified: true,
          awardedTier: nextTier,
          starsAwarded: starsDelta,
          totalStars: nextStars,
          badges: nextBadges,
          reviewedBy: reviewerName,
          teacherNote: finalNote,
          noteUpdatedAt: noteUpdatedAtIso,
          noteUpdatedBy: reviewerName,
          alreadyApproved: starsDelta === 0,
        };
      }

      // decision === 'return_for_review'
      // Never deduct previous submission star, and never lower awardedTier so re-approval cannot duplicate stars.
      const finalNote =
        noteResult.value || 'يرجى إعادة المراجعة والتسميع ثم الإرسال للمعلمة';
      const noteUpdatedAtIso = new Date().toISOString();

      tx.set(
        subRef,
        {
          status: 'pending_review',
          awardedTier: prevTier,
          masteryVerified: false,
          reviewDecision: 'return_for_review',
          reviewedBy: reviewerName,
          reviewedByUid: uid,
          reviewedByStaffId: tokenStaffId,
          reviewedByRole: tokenRole,
          reviewedAt: FieldValue.serverTimestamp(),
          teacherNote: finalNote,
          noteUpdatedAt: FieldValue.serverTimestamp(),
          noteUpdatedBy: reviewerName,
          submissionRewardNote: existingRewardNote,
          approvalStatusMeaning: RETURNED_STATUS_MEANING,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      tx.set(auditRef, {
        eventType: 'submission_returned_for_review',
        submissionId,
        studentId,
        classroomId,
        day,
        subjectId,
        actorUid: uid,
        actorStaffId: tokenStaffId,
        actorRole: tokenRole,
        actorName: reviewerName,
        previousStatus: prevStatus,
        newStatus: 'pending_review',
        previousAwardedTier: prevTier,
        newAwardedTier: prevTier,
        starsDelta: 0,
        masteryVerified: false,
        teacherNote: finalNote,
        rewardMeaning: RETURNED_STATUS_MEANING,
        createdAt: FieldValue.serverTimestamp(),
      });

      return {
        reviewed: true,
        decision: 'return_for_review' as const,
        status: 'pending_review' as const,
        masteryVerified: false,
        awardedTier: prevTier,
        starsAwarded: 0,
        totalStars: currentStars,
        badges: existingBadges,
        reviewedBy: reviewerName,
        teacherNote: finalNote,
        noteUpdatedAt: noteUpdatedAtIso,
        noteUpdatedBy: reviewerName,
        alreadyApproved: false,
      };
    });

    return jsonResponse(req, 200, txResult);
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return jsonResponse(req, err.status, {
        reviewed: false,
        starsAwarded: 0,
        error: err.message,
      });
    }
    return jsonResponse(req, 500, {
      reviewed: false,
      starsAwarded: 0,
      error: 'تعذر حفظ قرار المراجعة، يرجى المحاولة مرة أخرى.',
    });
  }
  };
}

export default createTasksReviewHandler();
