import type { Context } from '@netlify/functions';
import {
  AuthGuardError,
  buildCorsHeaders,
  getAdminDb,
  jsonResponse,
  verifyActiveSupervisor,
  verifyBearerToken,
} from './_shared/authGuard';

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

    try {
      await verifyActiveSupervisor(req, {
        verifyBearerToken: verifyTokenFn,
        getAdminDb: resolveDbFn,
      });
    } catch (err) {
      if (err instanceof AuthGuardError) {
        return jsonResponse(req, err.status, { error: err.message });
      }
      return jsonResponse(req, 401, { error: 'فشل التحقق من الهوية.' });
    }

    return jsonResponse(req, 410, {
      error:
        'تم إيقاف نقطة التحكم القديمة بأيام التهجي نهائيًا. أصبحت إدارة فتح وإغلاق أيام الدراسة مركزية لجميع المواد والفصول عبر /api/supervisor-academy-days.',
      code: 'LEGACY_ENDPOINT_GONE',
      replacementEndpoint: '/api/supervisor-academy-days',
    });
  };
}

export default createSupervisorSpellingDaysHandler();
