import type { Context } from '@netlify/functions';
import { FieldValue } from 'firebase-admin/firestore';
import {
  AuthGuardError,
  buildCorsHeaders,
  getAdminDb,
  jsonResponse,
  verifyActiveSupervisor,
  verifyBearerToken,
} from './_shared/authGuard';
import {
  buildOpenedDaysList,
  MAX_SPELLING_DAYS,
  normalizeMaxOpenDay,
  SPELLING_SETTINGS_COLLECTION,
  SPELLING_SETTINGS_DOC_ID,
} from './_shared/spellingAccess';

const FORBIDDEN_CLIENT_FIELDS = [
  'openedDays',
  'maxOpenDay',
  'updatedAt',
  'updatedByUid',
  'updatedByStaffId',
  'updatedByName',
  'uid',
  'role',
  'staffId',
  'claimsVersion',
] as const;

export interface SupervisorSpellingDaysDeps {
  verifyBearerToken?: typeof verifyBearerToken;
  getAdminDb?: typeof getAdminDb;
  nowIso?: () => string;
}

export function createSupervisorSpellingDaysHandler(
  deps: SupervisorSpellingDaysDeps = {}
) {
  const verifyTokenFn = deps.verifyBearerToken ?? verifyBearerToken;
  const resolveDbFn = deps.getAdminDb ?? getAdminDb;
  const nowIsoFn = deps.nowIso ?? (() => new Date().toISOString());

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

    for (const field of FORBIDDEN_CLIENT_FIELDS) {
      if (body[field] !== undefined) {
        return jsonResponse(req, 400, {
          error: 'لا يُسمح بإرسال حقول الإعدادات أو الصلاحيات المحمية من المتصفح.',
        });
      }
    }

    if (body.action !== 'open_day') {
      return jsonResponse(req, 400, {
        error: 'الإجراء المطلوب غير مدعوم.',
      });
    }

    const targetDay = body.day;
    if (
      typeof targetDay !== 'number' ||
      !Number.isInteger(targetDay) ||
      targetDay < 1 ||
      targetDay > MAX_SPELLING_DAYS
    ) {
      return jsonResponse(req, 400, {
        error: 'رقم اليوم يجب أن يكون عددًا صحيحًا بين ١ و١٠.',
      });
    }

    const db = resolveDbFn();
    const settingsRef = db
      .collection(SPELLING_SETTINGS_COLLECTION)
      .doc(SPELLING_SETTINGS_DOC_ID);
    const auditRef = db.collection('auditLogs').doc();

    try {
      const txResult = await db.runTransaction(async (tx) => {
        const snap = await tx.get(settingsRef);
        const existingData = snap.exists ? snap.data() : undefined;
        const currentMaxOpenDay = normalizeMaxOpenDay(existingData?.maxOpenDay);

        // Strict sequential opening: cannot open day N if day N-1 is still closed
        if (targetDay > currentMaxOpenDay + 1) {
          throw new AuthGuardError(
            409,
            `لا يمكن فتح اليوم ${targetDay} قبل فتح اليوم ${currentMaxOpenDay + 1} بالترتيب.`
          );
        }

        // Concurrency protection: if a concurrent request already opened this day,
        // return idempotently WITHOUT advancing to the following day.
        if (targetDay <= currentMaxOpenDay) {
          return {
            opened: true,
            alreadyOpen: true,
            maxOpenDay: currentMaxOpenDay,
            openedDays: buildOpenedDaysList(currentMaxOpenDay),
            updatedAt:
              typeof existingData?.updatedAt === 'string'
                ? existingData.updatedAt
                : null,
            updatedByName:
              typeof existingData?.updatedByName === 'string'
                ? existingData.updatedByName
                : null,
          };
        }

        const updatedAt = nowIsoFn();
        const openedDays = buildOpenedDaysList(targetDay);

        tx.set(settingsRef, {
          maxOpenDay: targetDay,
          openedDays,
          updatedAt,
          updatedByUid: supervisorCtx.uid,
          updatedByStaffId: supervisorCtx.staffId,
          updatedByName: supervisorCtx.name,
          updatedAtServer: FieldValue.serverTimestamp(),
        });

        tx.set(auditRef, {
          action: 'spelling_day_opened',
          day: targetDay,
          previousMaxOpenDay: currentMaxOpenDay,
          newMaxOpenDay: targetDay,
          actorUid: supervisorCtx.uid,
          actorStaffId: supervisorCtx.staffId,
          actorName: supervisorCtx.name,
          actorRole: 'supervisor',
          createdAt: FieldValue.serverTimestamp(),
        });

        return {
          opened: true,
          alreadyOpen: false,
          maxOpenDay: targetDay,
          openedDays,
          updatedAt,
          updatedByName: supervisorCtx.name,
        };
      });

      return jsonResponse(req, 200, txResult);
    } catch (err) {
      if (err instanceof AuthGuardError) {
        return jsonResponse(req, err.status, { error: err.message });
      }
      return jsonResponse(req, 500, {
        error: 'تعذر تحديث إعدادات أيام التهجي في قاعدة البيانات الآن.',
      });
    }
  };
}

export default createSupervisorSpellingDaysHandler();
