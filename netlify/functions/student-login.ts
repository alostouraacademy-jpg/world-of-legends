import type { Context } from '@netlify/functions';
import {
  buildCorsHeaders,
  extractTrustedClientIp,
  getAdminAuth,
  getAdminDb,
  hashClientIp,
  jsonResponse,
  VALID_CLASSROOMS,
  type ClassroomId,
  type StudentCustomClaims,
} from './_shared/authGuard';
import {
  checkLockout,
  clearStudentFailures,
  recordFailedAttempt,
  runDummyPinWork,
  validateStudentLoginInput,
  verifyStudentPin,
} from './_shared/studentPin';

const GENERIC_LOGIN_ERROR = 'رقم الطالب أو الرمز السري غير صحيح.';
const LOCKOUT_ERROR =
  'تم إيقاف المحاولات مؤقتًا بسبب تكرار الإدخال الخاطئ. يرجى المحاولة لاحقًا.';

export default async function handler(
  req: Request,
  context: Context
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

  let parsedBody: unknown;
  try {
    const rawText = await req.text();
    if (!rawText || rawText.length > 2048) {
      return jsonResponse(req, 400, { error: 'بيانات الطلب غير صالحة.' });
    }
    parsedBody = JSON.parse(rawText);
  } catch {
    return jsonResponse(req, 400, { error: 'بيانات JSON غير صالحة.' });
  }

  const validated = validateStudentLoginInput(parsedBody);
  if (!validated.ok) {
    return jsonResponse(req, 400, { error: validated.error });
  }

  const { studentId, pin } = validated.data;
  const uid = `stu_${studentId}`;

  const db = getAdminDb();
  const auth = getAdminAuth();
  const trustedIp = extractTrustedClientIp(req, context);
  const ipHash = hashClientIp(trustedIp);

  const lockStatus = await checkLockout(db, studentId, ipHash);
  if (lockStatus.locked) {
    return jsonResponse(
      req,
      429,
      {
        error: LOCKOUT_ERROR,
        retryAfterSec: lockStatus.retryAfterSec,
      },
      {
        'Retry-After': String(lockStatus.retryAfterSec),
      }
    );
  }

  const secretRef = db.collection('authSecrets').doc(uid);
  const userRef = db.collection('users').doc(uid);
  const studentRef = db.collection('students').doc(studentId);

  const [secretSnap, userSnap, studentSnap, authUser] = await Promise.all([
    secretRef.get(),
    userRef.get(),
    studentRef.get(),
    auth.getUser(uid).catch(() => null),
  ]);

  let pinMatches = false;
  if (secretSnap.exists) {
    const secretData = secretSnap.data();
    pinMatches = verifyStudentPin(pin, secretData?.salt, secretData?.pinHash);
  } else {
    // Keep timing uniform even when the student ID does not exist
    runDummyPinWork(pin);
  }

  const userData = userSnap.exists ? userSnap.data() : undefined;
  const studentData = studentSnap.exists ? studentSnap.data() : undefined;

  const userActive =
    Boolean(userData) &&
    userData?.role === 'student' &&
    userData?.active === true &&
    userData?.studentId === studentId &&
    typeof userData?.classroomId === 'string' &&
    VALID_CLASSROOMS.has(userData.classroomId);

  const studentValid =
    Boolean(studentData) &&
    studentData?.id === studentId &&
    studentData?.authUid === uid &&
    typeof studentData?.classroomId === 'string' &&
    studentData.classroomId === userData?.classroomId;

  const authNotDisabled = authUser === null || authUser.disabled !== true;

  if (!pinMatches || !userActive || !studentValid || !authNotDisabled) {
    const afterFailure = await recordFailedAttempt(db, studentId, ipHash);
    if (afterFailure.locked) {
      return jsonResponse(
        req,
        429,
        {
          error: LOCKOUT_ERROR,
          retryAfterSec: afterFailure.retryAfterSec,
        },
        {
          'Retry-After': String(afterFailure.retryAfterSec),
        }
      );
    }
    return jsonResponse(req, 401, { error: GENERIC_LOGIN_ERROR });
  }

  await clearStudentFailures(db, studentId);

  const classroomId = studentData!.classroomId as ClassroomId;
  const claims: StudentCustomClaims = {
    role: 'student',
    studentId,
    classroomId,
  };

  const customToken = await auth.createCustomToken(uid, claims);

  return jsonResponse(req, 200, {
    customToken,
    student: {
      id: studentId,
      name: typeof studentData?.name === 'string' ? studentData.name : '',
      classroomId,
    },
  });
}
