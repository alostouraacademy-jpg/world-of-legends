import type { Context } from '@netlify/functions';
import {
  AuthGuardError,
  buildCorsHeaders,
  getAdminDb,
  jsonResponse,
  verifyBearerToken,
} from './_shared/authGuard';
import { assertAcademyDayOpen, MAX_ACADEMY_DAYS } from './_shared/academyAccess';
import { SECURE_SPELLING_VIDEOS } from './_shared/spellingVideos';

export interface SpellingVideoDeps {
  verifyBearerToken?: typeof verifyBearerToken;
  getAdminDb?: typeof getAdminDb;
}

export function createSpellingVideoHandler(deps: SpellingVideoDeps = {}) {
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

    let rawBody: unknown;
    try {
      const rawText = await req.text();
      if (!rawText || rawText.length > 2048) {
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
    const targetDay = body.day;

    if (
      typeof targetDay !== 'number' ||
      !Number.isInteger(targetDay) ||
      targetDay < 1 ||
      targetDay > MAX_ACADEMY_DAYS
    ) {
      return jsonResponse(req, 400, {
        error: 'رقم اليوم يجب أن يكون عددًا صحيحًا بين 1 و10.',
      });
    }

    const db = resolveDbFn();
    const uid = decoded.uid;
    const role = decoded.role;

    // Verify user is active in Firestore
    try {
      const userSnap = await db.collection('users').doc(uid).get();
      const userData = userSnap.exists ? userSnap.data() : undefined;
      if (!userData || userData.active !== true) {
        return jsonResponse(req, 403, {
          error: 'حساب المستخدم غير مفعل أو معطل.',
        });
      }
    } catch {
      return jsonResponse(req, 500, { error: 'تعذر التحقق من صلاحيات المستخدم.' });
    }

    try {
      if (role === 'supervisor') {
        // Supervisor is authorized to preview all 10 days
      } else {
        // Students and teachers must respect central open day limits
        await assertAcademyDayOpen(db, targetDay);
      }
    } catch (err) {
      if (err instanceof AuthGuardError) {
        return jsonResponse(req, err.status, { error: err.message });
      }
      return jsonResponse(req, 403, {
        error: `اليوم ${targetDay} مغلق حاليًا في الأكاديمية.`,
      });
    }

    const videoUrl = SECURE_SPELLING_VIDEOS[targetDay] ?? '';

    return jsonResponse(req, 200, {
      day: targetDay,
      googleDriveVideoUrl: videoUrl,
    });
  };
}

export default createSpellingVideoHandler();
