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
  validateSavedQuranRecordingMeta,
  validateSavedRecordingMeta,
  verifyManualTaskSubmission,
  type ManualSubjectId,
} from './_shared/curriculumKey';
import { assertAcademyDayOpen } from './_shared/academyAccess';
import {
  getYoungLearnersNoorDay1TitleAr,
  isYoungLearnersNoorDay1,
} from './_shared/noorDay1YoungLearners';
import {
  getYoungLearnersNoorExtendedTitleAr,
  isYoungLearnersNoorExtendedDay,
} from './_shared/noorYoungLearnersExtended';
import {
  getNoorKubraDayTitleAr,
  isNoorKubraDay,
} from './_shared/noorKubra';
import {
  getEnglishKubraDayTitleAr,
  isEnglishKubraDay,
} from './_shared/englishKubra';

const FORBIDDEN_CLIENT_FIELDS = [
  'score',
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
  'recordingMeta',
  'recording',
  'storagePath',
  'objectPath',
  'bucket',
  'sha256',
  'mimeType',
  'sizeBytes',
  'durationSec',
  'uploadedAt',
  'uploadedByUid',
  'uploadedByRole',
  'approved',
  'decision',
] as const;

const SUBMISSION_REWARD_MEANING =
  'مكافأة إرسال الواجب — ليست إثبات إتقان وتنتظر اعتماد المعلمة';

export interface TasksSubmitManualDeps {
  verifyBearerToken?: typeof verifyBearerToken;
  getAdminDb?: typeof getAdminDb;
}

export function createTasksSubmitManualHandler(
  deps: TasksSubmitManualDeps = {}
) {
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

    if (body.studentId !== undefined && body.studentId !== studentId) {
      return jsonResponse(req, 403, {
        error: 'غير مصرح بتسليم واجب لطالب آخر.',
      });
    }
    if (body.classroomId !== undefined && body.classroomId !== classroomId) {
      return jsonResponse(req, 403, {
        error: 'بيانات الفصل غير مطابقة لهوية الطالب.',
      });
    }

    for (const field of FORBIDDEN_CLIENT_FIELDS) {
      if (body[field] !== undefined) {
        return jsonResponse(req, 400, {
          submitted: false,
          starsAwarded: 0,
          error:
            'لا يُسمح بإرسال النجوم أو الاعتماد أو بيانات المعلمة أو بيانات التسجيل من المتصفح في هذه المرحلة.',
        });
      }
    }

    const day = body.day;
    if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 10) {
      return jsonResponse(req, 400, {
        submitted: false,
        starsAwarded: 0,
        error: 'رقم اليوم يجب أن يكون عددًا صحيحًا بين 1 و10.',
      });
    }

    const subjectId = body.subjectId;
    if (
      subjectId !== 'noor' &&
      subjectId !== 'quran' &&
      subjectId !== 'spelling' &&
      subjectId !== 'english'
    ) {
      return jsonResponse(req, 400, {
        submitted: false,
        starsAwarded: 0,
        error: 'المادة غير مدعومة في مسار التسليم اليدوي للمراجعة.',
      });
    }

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
        submitted: false,
        starsAwarded: 0,
        error: 'حساب الطالب غير مفعل أو غير مطابق لسجل الصلاحيات.',
      });
    }

    try {
      await assertAcademyDayOpen(db, day);
    } catch (err) {
      if (err instanceof AuthGuardError) {
        return jsonResponse(req, err.status, {
          submitted: false,
          starsAwarded: 0,
          error: err.message,
        });
      }
      return jsonResponse(req, 403, {
        submitted: false,
        starsAwarded: 0,
        error: `اليوم ${day} مغلق حاليًا في الأكاديمية.`,
      });
    }

    let verification:
      | ReturnType<typeof verifyManualTaskSubmission>
      | {
          valid: true;
          feedback: string;
          submissionMeta: Record<string, unknown>;
        };

    const rawSubObj =
      body.submission &&
      typeof body.submission === 'object' &&
      !Array.isArray(body.submission)
        ? (body.submission as Record<string, unknown>)
        : null;
    const isNoorKubraModeRequest =
      subjectId === 'noor' &&
      rawSubObj !== null &&
      rawSubObj.mode === 'kubra_v1';
    const isNoorYoungLettersModeRequest =
      subjectId === 'noor' &&
      rawSubObj !== null &&
      rawSubObj.mode === 'young_learners_letters_v1';
    const isEnglishKubraModeRequest =
      subjectId === 'english' &&
      rawSubObj !== null &&
      rawSubObj.mode === 'kubra_v1';
    const isNoorYoungLearnersModeRequest =
      subjectId === 'noor' &&
      rawSubObj !== null &&
      !isNoorKubraModeRequest &&
      !isNoorYoungLettersModeRequest &&
      (rawSubObj.mode === 'young_learners_day1_v1' ||
        rawSubObj.tappedSyllables === undefined);

    const isSpellingWatchOnlyRequest =
      subjectId === 'spelling' &&
      rawSubObj !== null &&
      rawSubObj.mode === 'watch_only';

    if (subjectId === 'spelling') {
      if (!rawSubObj || rawSubObj.confirmedComplete !== true) {
        return jsonResponse(req, 400, {
          submitted: false,
          starsAwarded: 0,
          error: isSpellingWatchOnlyRequest
            ? 'يجب تأكيد إكمال مشاهدة فيديو درس التهجي.'
            : 'يجب تأكيد إتمام تسجيل قراءة درس التهجي قبل الإرسال للمعلمة.',
        });
      }
      if (
        rawSubObj.mode !== undefined &&
        rawSubObj.mode !== 'watch_only' &&
        rawSubObj.mode !== 'recorded'
      ) {
        return jsonResponse(req, 400, {
          submitted: false,
          starsAwarded: 0,
          error: 'نمط تسليم درس التهجي غير صالح.',
        });
      }
      if (isSpellingWatchOnlyRequest && (day === 5 || day === 10)) {
        return jsonResponse(req, 400, {
          submitted: false,
          starsAwarded: 0,
          error:
            'يتطلب هذا اليوم في مادة التهجي تسجيل قراءة الطالب ورفعه قبل الإرسال للمعلمة.',
        });
      }
      if (!isSpellingWatchOnlyRequest && day !== 5 && day !== 10) {
        return jsonResponse(req, 400, {
          submitted: false,
          starsAwarded: 0,
          error:
            'هذا اليوم في مادة التهجي للمشاهدة فقط ولا يقبل تسليم تسجيل صوتي؛ يرجى استخدام زر إكمال المشاهدة.',
        });
      }
      verification = {
        valid: true,
        feedback: isSpellingWatchOnlyRequest
          ? 'أحسنت يا بطل! تم تسجيل إكمال مشاهدة درس التهجي بنجاح.'
          : 'أحسنت يا بطل! تم إرسال تسجيل التهجي إلى المعلمة للمراجعة',
        submissionMeta: isSpellingWatchOnlyRequest
          ? {
              kind: 'spelling',
              recitationMode: 'watch_only',
            }
          : {
              kind: 'spelling',
              recitationMode: 'recorded',
            },
      };
    } else if (isNoorKubraModeRequest) {
      if (!isNoorKubraDay(classroomId, day)) {
        return jsonResponse(req, 400, {
          submitted: false,
          starsAwarded: 0,
          error:
            'منهج نور البيان كبرى متاح حاليًا للأيام من ١ إلى ٥ في صفّي القطار ومملكة المرح فقط.',
        });
      }
      if (rawSubObj.confirmedComplete !== true) {
        return jsonResponse(req, 400, {
          submitted: false,
          starsAwarded: 0,
          error: 'يجب تأكيد إتمام تسجيل قراءة كلمات اليوم قبل الإرسال للمعلمة.',
        });
      }
      const kubraTitle = getNoorKubraDayTitleAr(day) ?? `نور البيان كبرى – اليوم ${day}`;
      verification = {
        valid: true,
        feedback: `أحسنتِ يا بطلة! تم إرسال تسجيل ${kubraTitle} إلى المعلمة للمراجعة`,
        submissionMeta: {
          kind: 'noor',
          curriculumTrack: 'noor_kubra',
          lessonMode: 'kubra_v1',
          lessonTitle: kubraTitle,
          recitationMode: 'recorded',
        },
      };
    } else if (isNoorYoungLettersModeRequest) {
      if (!isYoungLearnersNoorExtendedDay(classroomId, day)) {
        return jsonResponse(req, 400, {
          submitted: false,
          starsAwarded: 0,
          error:
            'مسار نور البيان للصغرى متاح للأيام 2–10 في فصل العسل والأيام 2–5 في فصل المحيط فقط.',
        });
      }
      if (rawSubObj.confirmedComplete !== true) {
        return jsonResponse(req, 400, {
          submitted: false,
          starsAwarded: 0,
          error: 'يجب تأكيد إتمام تسجيل قراءة الدرس قبل الإرسال للمعلمة.',
        });
      }
      const lettersTitle =
        getYoungLearnersNoorExtendedTitleAr(classroomId, day) ??
        `نور البيان – اليوم ${day}`;
      verification = {
        valid: true,
        feedback: `أحسنت يا بطل! تم إرسال تسجيل ${lettersTitle} إلى المعلمة للمراجعة`,
        submissionMeta: {
          kind: 'noor',
          curriculumTrack: 'noor_young_learners',
          lessonMode: 'young_learners_letters_v1',
          lessonTitle: lettersTitle,
          recitationMode: 'recorded',
        },
      };
    } else if (subjectId === 'english') {
      if (!isEnglishKubraModeRequest || !isEnglishKubraDay(classroomId, day)) {
        return jsonResponse(req, 400, {
          submitted: false,
          starsAwarded: 0,
          error:
            'مسار تسليم التسجيل الصوتي للإنجليزية متاح فقط لمنهج English كبرى في صفّي القطار ومملكة المرح (الأيام 1 إلى 10).',
        });
      }
      if (rawSubObj.confirmedComplete !== true) {
        return jsonResponse(req, 400, {
          submitted: false,
          starsAwarded: 0,
          error: 'يجب تأكيد إتمام تسجيل قراءة كلمات اليوم قبل الإرسال للمعلمة.',
        });
      }
      const engKubraTitle =
        getEnglishKubraDayTitleAr(day) ?? `English كبرى – اليوم ${day}`;
      verification = {
        valid: true,
        feedback: `أحسنت يا بطل! تم إرسال تسجيل ${engKubraTitle} إلى المعلمة للمراجعة`,
        submissionMeta: {
          kind: 'english',
          curriculumTrack: 'english_kubra',
          lessonMode: 'kubra_v1',
          lessonTitle: engKubraTitle,
          recitationMode: 'recorded',
        },
      };
    } else if (isNoorYoungLearnersModeRequest) {
      if (!isYoungLearnersNoorDay1(classroomId, day)) {
        return jsonResponse(req, 400, {
          submitted: false,
          starsAwarded: 0,
          error:
            'مسار نور البيان الصوتي المحدّث متاح حاليًا لليوم الأول في فصلي العسل والمحيط فقط.',
        });
      }
      if (
        rawSubObj.mode !== undefined &&
        rawSubObj.mode !== 'young_learners_day1_v1'
      ) {
        return jsonResponse(req, 400, {
          submitted: false,
          starsAwarded: 0,
          error: 'نمط تسليم درس نور البيان غير صالح.',
        });
      }
      const isOceanClassroom = classroomId === 'ocean';
      if (rawSubObj.confirmedComplete !== true) {
        return jsonResponse(req, 400, {
          submitted: false,
          starsAwarded: 0,
          error: isOceanClassroom
            ? 'يجب تأكيد إتمام تسجيل قراءة حرفي الألف والباء قبل الإرسال للمعلمة.'
            : 'يجب تأكيد إتمام تسجيل قراءة حرف الألف قبل الإرسال للمعلمة.',
        });
      }
      verification = {
        valid: true,
        feedback: isOceanClassroom
          ? 'أحسنت يا بطل! تم إرسال قراءة حرفي الألف والباء إلى المعلمة للمراجعة'
          : 'أحسنت يا بطل! تم إرسال قراءة حرف الألف إلى المعلمة للمراجعة',
        submissionMeta: {
          kind: 'noor',
          lessonMode: 'young_learners_day1_v1',
          lessonTitle: getYoungLearnersNoorDay1TitleAr(classroomId),
          recitationMode: 'recorded',
        },
      };
    } else {
      verification = verifyManualTaskSubmission(
        day,
        subjectId as ManualSubjectId,
        body.submission
      );

      if (!verification.valid) {
        return jsonResponse(req, 400, {
          submitted: false,
          starsAwarded: 0,
          error: verification.error,
        });
      }
    }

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
            subData.subjectId !== subjectId ||
            (typeof subData.classroomId === 'string' &&
              subData.classroomId !== classroomId) ||
            (typeof subData.authUid === 'string' && subData.authUid !== uid))
        ) {
          throw new AuthGuardError(409, 'تعارض في بيانات سجل التسليم.');
        }

        const prevStatus =
          typeof subData?.status === 'string' ? subData.status : 'not_started';

        const hasYoungLearnersNoorDay1Progress =
          subjectId === 'noor' &&
          isYoungLearnersNoorDay1(classroomId, day) &&
          (isNoorYoungLearnersModeRequest ||
            subData?.spellingLocked === true ||
            prevStatus === 'needs_practice' ||
            prevStatus === 're_record_requested' ||
            (Array.isArray(subData?.attempts) && subData.attempts.length > 0));

        if (subjectId === 'spelling' && isSpellingWatchOnlyRequest) {
          const prevRecMeta =
            subData?.recordingMeta &&
            typeof subData.recordingMeta === 'object' &&
            !Array.isArray(subData.recordingMeta)
              ? (subData.recordingMeta as Record<string, unknown>)
              : undefined;
          const hasPriorRecordingOrReviewState =
            subData?.spellingLocked === true ||
            prevStatus === 'pending_review' ||
            prevStatus === 'needs_practice' ||
            prevStatus === 're_record_requested' ||
            prevStatus === 'teacher_approved' ||
            Boolean(prevRecMeta?.hasRecording) ||
            (typeof prevRecMeta?.storagePath === 'string' &&
              prevRecMeta.storagePath.trim().length > 0) ||
            (Array.isArray(subData?.attempts) && subData.attempts.length > 0);

          if (hasPriorRecordingOrReviewState) {
            throw new AuthGuardError(
              409,
              'يوجد تسجيل صوتي أو حالة مراجعة سابقة محفوظة لهذا اليوم؛ لا يمكن استبدالها بحالة المشاهدة فقط.'
            );
          }

          const currentStars =
            typeof studentData.stars === 'number' && Number.isInteger(studentData.stars)
              ? studentData.stars
              : 0;
          if (prevStatus === 'auto_approved') {
            return {
              submitted: true,
              status: 'auto_approved' as const,
              spellingLocked: false,
              masteryVerified: false,
              awardedTier:
                typeof subData?.awardedTier === 'number' ? subData.awardedTier : 0,
              starsAwarded: 0,
              totalStars: currentStars,
              alreadySubmitted: true,
              rewardMeaning: 'تم حفظ إكمال مشاهدة هذا الدرس مسبقًا.',
            };
          }
          const payload: Record<string, unknown> = {
            studentId,
            authUid: uid,
            classroomId,
            day,
            subjectId,
            status: 'auto_approved',
            masteryVerified: false,
            submissionMeta: verification.submissionMeta,
            lastSubmittedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          };
          if (!subData?.submittedAt) {
            payload.submittedAt = FieldValue.serverTimestamp();
          }
          tx.set(subRef, payload, { merge: true });
          return {
            submitted: true,
            status: 'auto_approved' as const,
            spellingLocked: false,
            masteryVerified: false,
            awardedTier: 0,
            starsAwarded: 0,
            totalStars: currentStars,
            alreadySubmitted: false,
            rewardMeaning: 'تم حفظ إكمال مشاهدة درس التهجي بنجاح.',
          };
        }

        if (subjectId === 'spelling' || hasYoungLearnersNoorDay1Progress) {
          if (
            subData?.spellingLocked === true ||
            prevStatus === 'pending_review' ||
            prevStatus === 'teacher_approved' ||
            prevStatus === 'needs_practice'
          ) {
            throw new AuthGuardError(
              409,
              'تم إرسال تسجيل هذا اليوم بالفعل ولا يمكن استبداله إلا بعد طلب المعلمة لإعادة التسجيل.'
            );
          }

          const recCheck = validateSavedRecordingMeta({
            submissionDocExists: subSnap.exists,
            submissionData: subData as Record<string, unknown> | undefined,
            expectedStudentId: studentId,
            expectedAuthUid: uid,
            expectedClassroomId: classroomId,
            expectedDay: day,
            expectedSubjectId: subjectId === 'spelling' ? 'spelling' : 'noor',
          });
          if (!recCheck.valid) {
            throw new AuthGuardError(
              400,
              recCheck.error ||
                (subjectId === 'spelling'
                  ? 'يجب تسجيل قراءة درس التهجي ورفعها قبل إرسالها للمعلمة.'
                  : 'يجب تسجيل قراءة درس نور البيان ورفعها قبل إرسالها للمعلمة.')
            );
          }

          const existingAttempts = Array.isArray(subData?.attempts)
            ? [...(subData.attempts as Record<string, unknown>[])]
            : [];
          const latestAttempt =
            existingAttempts.length > 0
              ? existingAttempts[existingAttempts.length - 1]
              : undefined;

          if (
            prevStatus === 're_record_requested' &&
            latestAttempt &&
            typeof latestAttempt.evaluation === 'string'
          ) {
            throw new AuthGuardError(
              400,
              'يجب تسجيل قراءة جديدة ورفعها قبل إعادة الإرسال للمعلمة.'
            );
          }

          const submittedAtIso = new Date().toISOString();
          if (latestAttempt) {
            existingAttempts[existingAttempts.length - 1] = {
              ...latestAttempt,
              submittedAt: submittedAtIso,
            };
          }

          const currentStars =
            typeof studentData.stars === 'number' && Number.isInteger(studentData.stars)
              ? studentData.stars
              : 0;

          if (subjectId === 'spelling') {
            const submissionPayload: Record<string, unknown> = {
              studentId,
              authUid: uid,
              classroomId,
              day,
              subjectId,
              status: 'pending_review',
              spellingLocked: true,
              spellingEvaluation: FieldValue.delete(),
              reviewDecision: FieldValue.delete(),
              teacherNote: '',
              awardedTier: 0,
              masteryVerified: false,
              submissionMeta: verification.submissionMeta,
              attempts: existingAttempts,
              lastSubmittedAt: FieldValue.serverTimestamp(),
              updatedAt: FieldValue.serverTimestamp(),
            };

            if (!subData?.submittedAt) {
              submissionPayload.submittedAt = FieldValue.serverTimestamp();
            }

            tx.set(subRef, submissionPayload, { merge: true });

            return {
              submitted: true,
              status: 'pending_review' as const,
              spellingLocked: true,
              masteryVerified: false,
              awardedTier: 0,
              starsAwarded: 0,
              totalStars: currentStars,
              alreadySubmitted: false,
              rewardMeaning: 'تم إرسال تسجيل قراءة التهجي للمعلمة للمراجعة.',
            };
          }

          // Noor Al-Bayan Day 1 (Young Learners): preserve Noor's +1 submission star on first submit only.
          let prevTier = 0;
          if (typeof subData?.awardedTier === 'number') {
            prevTier = Math.max(0, Math.min(2, Math.floor(subData.awardedTier)));
          } else if (prevStatus === 'pending_review') {
            prevTier = 1;
          }
          const starsDelta = Math.max(0, 1 - prevTier);
          const nextTier = Math.max(prevTier, 1);
          const nextStars = currentStars + starsDelta;

          const submissionPayload: Record<string, unknown> = {
            studentId,
            authUid: uid,
            classroomId,
            day,
            subjectId,
            status: 'pending_review',
            spellingLocked: true,
            spellingEvaluation: FieldValue.delete(),
            reviewDecision: FieldValue.delete(),
            teacherNote: '',
            awardedTier: nextTier,
            masteryVerified: false,
            submissionRewardNote: SUBMISSION_REWARD_MEANING,
            submissionMeta: verification.submissionMeta,
            attempts: existingAttempts,
            lastSubmittedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          };

          if (!subData?.submittedAt) {
            submissionPayload.submittedAt = FieldValue.serverTimestamp();
          }

          tx.set(subRef, submissionPayload, { merge: true });

          if (starsDelta > 0) {
            tx.update(studentRef, {
              stars: nextStars,
            });
          }

          return {
            submitted: true,
            status: 'pending_review' as const,
            spellingLocked: true,
            masteryVerified: false,
            awardedTier: nextTier,
            starsAwarded: starsDelta,
            totalStars: nextStars,
            alreadySubmitted: starsDelta === 0,
            rewardMeaning: SUBMISSION_REWARD_MEANING,
          };
        }

        if (prevStatus === 'teacher_approved') {
          throw new AuthGuardError(
            409,
            'تم اعتماد هذا الواجب مسبقًا من المعلمة ولا يمكن خفض حالته.'
          );
        }

        // Noor Al-Bayan Kubra (train/fun Days 1..5), Young Learners extended (honey 2..10, ocean 2..5),
        // and English Kubra (train/fun Days 1..10) REQUIRE a valid saved recording bound to student + classroom + day + subject.
        if (
          isNoorKubraModeRequest ||
          isNoorYoungLettersModeRequest ||
          isEnglishKubraModeRequest
        ) {
          const expectedSubj = isEnglishKubraModeRequest ? 'english' : 'noor';
          const recordingCheck = validateSavedRecordingMeta({
            submissionDocExists: subSnap.exists,
            submissionData: subData as Record<string, unknown> | undefined,
            expectedStudentId: studentId,
            expectedAuthUid: uid,
            expectedClassroomId: classroomId,
            expectedDay: day,
            expectedSubjectId: expectedSubj,
          });
          if (!recordingCheck.valid) {
            throw new AuthGuardError(
              400,
              recordingCheck.error ||
                'يجب تسجيل قراءة كلمات اليوم ورفعها وحفظها في السحابة قبل الإرسال للمعلمة.'
            );
          }
        }

        // Quran submissions REQUIRE a valid, ownership-bound recordingMeta already
        // persisted in Firestore by recordings-upload.ts BEFORE any stars are awarded.
        if (subjectId === 'quran') {
          const recordingCheck = validateSavedQuranRecordingMeta({
            submissionDocExists: subSnap.exists,
            submissionData: subData as Record<string, unknown> | undefined,
            expectedStudentId: studentId,
            expectedAuthUid: uid,
            expectedClassroomId: classroomId,
            expectedDay: day,
          });
          if (!recordingCheck.valid) {
            throw new AuthGuardError(
              400,
              recordingCheck.error ||
                'يجب تسجيل تلاوة الآية ورفعها وحفظها في السحابة قبل إرسال واجب القرآن.'
            );
          }
        }

        let prevTier = 0;
        if (typeof subData?.awardedTier === 'number') {
          prevTier = Math.max(0, Math.min(2, Math.floor(subData.awardedTier)));
        } else if (prevStatus === 'pending_review') {
          prevTier = 1;
        }

        // First manual submission grants +1 star ONLY (awardedTier: 1).
        // Resubmissions (even after teacher return_for_review) grant 0 additional stars.
        const starsDelta = Math.max(0, 1 - prevTier);
        const nextTier = Math.max(prevTier, 1);

        const currentStars =
          typeof studentData.stars === 'number' && Number.isInteger(studentData.stars)
            ? studentData.stars
            : 0;
        const nextStars = currentStars + starsDelta;

        const submissionPayload: Record<string, unknown> = {
          studentId,
          authUid: uid,
          classroomId,
          day,
          subjectId,
          status: 'pending_review',
          awardedTier: nextTier,
          masteryVerified: false,
          submissionRewardNote: SUBMISSION_REWARD_MEANING,
          submissionMeta: verification.submissionMeta,
          lastSubmittedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        };

        if (!subData?.submittedAt) {
          submissionPayload.submittedAt = FieldValue.serverTimestamp();
        }

        tx.set(subRef, submissionPayload, { merge: true });

        if (starsDelta > 0) {
          tx.update(studentRef, {
            stars: nextStars,
          });
        }

        return {
          submitted: true,
          status: 'pending_review' as const,
          masteryVerified: false,
          awardedTier: nextTier,
          starsAwarded: starsDelta,
          totalStars: nextStars,
          alreadySubmitted: starsDelta === 0,
          rewardMeaning: SUBMISSION_REWARD_MEANING,
        };
      });

      return jsonResponse(req, 200, {
        ...txResult,
        feedback: verification.feedback,
      });
    } catch (err) {
      if (err instanceof AuthGuardError) {
        return jsonResponse(req, err.status, {
          submitted: false,
          starsAwarded: 0,
          error: err.message,
        });
      }
      return jsonResponse(req, 500, {
        submitted: false,
        starsAwarded: 0,
        error: 'تعذر حفظ تسليم الواجب، يرجى المحاولة مرة أخرى.',
      });
    }
  };
}

const defaultHandler = createTasksSubmitManualHandler();

export default async function handler(
  req: Request,
  context: Context
): Promise<Response> {
  return defaultHandler(req, context);
}
