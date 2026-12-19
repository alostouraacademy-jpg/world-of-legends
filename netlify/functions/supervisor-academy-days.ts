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
  ACADEMY_SETTINGS_COLLECTION,
  ACADEMY_SETTINGS_DOC_ID,
  MAX_ACADEMY_DAYS,
  migrateLegacySpellingToAcademy,
  normalizeAcademySettings,
  type AcademySettings,
} from './_shared/academyAccess';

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

export interface SupervisorAcademyDaysDeps {
  verifyBearerToken?: typeof verifyBearerToken;
  getAdminDb?: typeof getAdminDb;
  nowIso?: () => string;
}

export function createSupervisorAcademyDaysHandler(
  deps: SupervisorAcademyDaysDeps = {}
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

    if (req.method !== 'POST' && req.method !== 'GET') {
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

    const db = resolveDbFn();
    const academyRef = db
      .collection(ACADEMY_SETTINGS_COLLECTION)
      .doc(ACADEMY_SETTINGS_DOC_ID);
    const auditRef = db.collection('auditLogs').doc();

    if (req.method === 'GET') {
      const settings = await migrateLegacySpellingToAcademy(db);
      return jsonResponse(req, 200, {
        success: true,
        action: 'get_status',
        openedDays: settings.openedDays,
        updatedAt: settings.updatedAt,
        updatedByName: settings.updatedByName,
      });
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

    const action = body.action;
    if (action === 'get_status') {
      const settings = await migrateLegacySpellingToAcademy(db);
      return jsonResponse(req, 200, {
        success: true,
        action: 'get_status',
        openedDays: settings.openedDays,
        updatedAt: settings.updatedAt,
        updatedByName: settings.updatedByName,
      });
    }

    if (action !== 'open_day' && action !== 'close_day') {
      return jsonResponse(req, 400, {
        error: 'الإجراء المطلوب غير مدعوم. الإجراءات المدعومة: open_day أو close_day.',
      });
    }

    const targetDay = body.day;
    if (
      typeof targetDay !== 'number' ||
      !Number.isInteger(targetDay) ||
      targetDay < 1 ||
      targetDay > MAX_ACADEMY_DAYS
    ) {
      return jsonResponse(req, 400, {
        error: `رقم اليوم يجب أن يكون عددًا صحيحًا بين 1 و${MAX_ACADEMY_DAYS}.`,
      });
    }

    try {
      // Ensure central document is initialized from legacy if not present
      await migrateLegacySpellingToAcademy(db);

      const txResult = await db.runTransaction(async (tx) => {
        // Read inside transaction
        const snap = await tx.get(academyRef);
        const existingData = snap.exists ? snap.data() : undefined;
        const currentSettings = normalizeAcademySettings(existingData);
        const currentOpened = currentSettings.openedDays;

        let newOpenedDays: number[];
        if (action === 'open_day') {
          // Cumulative opening: open all days 1..targetDay, plus keep any existing open days
          const cumulative = Array.from({ length: targetDay }, (_, i) => i + 1);
          newOpenedDays = Array.from(
            new Set([...currentOpened, ...cumulative])
          ).sort((a, b) => a - b);
        } else {
          // Individual closing: remove only targetDay
          newOpenedDays = currentOpened.filter((d) => d !== targetDay);
        }

        const updatedAt = nowIsoFn();

        const updatedSettings: AcademySettings = {
          openedDays: newOpenedDays,
          updatedAt,
          updatedByUid: supervisorCtx.uid,
          updatedByStaffId: supervisorCtx.staffId,
          updatedByName: supervisorCtx.name,
        };

        // Write inside transaction
        tx.set(academyRef, {
          ...updatedSettings,
          updatedAtServer: FieldValue.serverTimestamp(),
        });

        tx.set(auditRef, {
          action:
            action === 'open_day'
              ? 'academy_day_opened'
              : 'academy_day_closed',
          day: targetDay,
          previousOpenedDays: currentOpened,
          newOpenedDays,
          actorUid: supervisorCtx.uid,
          actorStaffId: supervisorCtx.staffId,
          actorName: supervisorCtx.name,
          actorRole: 'supervisor',
          createdAt: FieldValue.serverTimestamp(),
        });

        return {
          success: true,
          action,
          day: targetDay,
          openedDays: newOpenedDays,
          updatedAt,
          updatedByName: supervisorCtx.name,
        };
      });

      return jsonResponse(req, 200, txResult);
    } catch (err: unknown) {
      if (err instanceof AuthGuardError) {
        return jsonResponse(req, err.status, { error: err.message });
      }
      return jsonResponse(req, 500, {
        error: 'تعذر تحديث أيام الأكاديمية في قاعدة البيانات.',
      });
    }
  };
}

export default createSupervisorAcademyDaysHandler();
