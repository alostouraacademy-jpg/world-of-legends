import crypto from 'node:crypto';
import type { Context } from '@netlify/functions';
import {
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth, type Auth, type DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

export type ClassroomId = 'honey' | 'ocean' | 'fun' | 'train';
export type SubjectId = 'english' | 'noor' | 'quran' | 'math' | 'spelling';
export type UserRole = 'student' | 'teacher' | 'supervisor';

export interface StudentCustomClaims {
  role: 'student';
  studentId: string;
  classroomId: ClassroomId;
}

export interface StaffCustomClaims {
  role: 'teacher' | 'supervisor';
  staffId: string;
  classrooms: ClassroomId[];
  subjects: SubjectId[];
  claimsVersion: number;
}

export const VALID_CLASSROOMS: ReadonlySet<string> = new Set([
  'honey',
  'ocean',
  'fun',
  'train',
]);

function isEmulatorMode(): boolean {
  return Boolean(
    process.env.FIREBASE_AUTH_EMULATOR_HOST ||
      process.env.FIRESTORE_EMULATOR_HOST
  );
}

export function getAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();

  if (isEmulatorMode()) {
    return initializeApp({
      projectId: projectId || 'demo-world-of-legends',
    });
  }

  const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!rawServiceAccount) {
    throw new Error(
      'Missing FIREBASE_SERVICE_ACCOUNT_JSON on server and no Firebase Emulator host is active.'
    );
  }

  let parsed: ServiceAccount;
  try {
    parsed = JSON.parse(rawServiceAccount) as ServiceAccount;
  } catch {
    throw new Error('Invalid FIREBASE_SERVICE_ACCOUNT_JSON format.');
  }

  return initializeApp({
    credential: cert(parsed),
    ...(projectId ? { projectId } : {}),
  });
}

export function getAdminAuth(): Auth {
  return getAuth(getAdminApp());
}

export function getAdminDb(): Firestore {
  return getFirestore(getAdminApp());
}

/**
 * Extracts client IP exclusively from Netlify's trusted runtime context or edge header.
 * Never trusts client-provided body fields or arbitrary proxy headers.
 */
export function extractTrustedClientIp(req: Request, context?: Context): string {
  const ctxIp = typeof context?.ip === 'string' ? context.ip.trim() : '';
  if (ctxIp) return ctxIp;

  const nfHeaderIp = req.headers.get('x-nf-client-connection-ip')?.trim();
  if (nfHeaderIp) return nfHeaderIp;

  if (isEmulatorMode()) {
    return '127.0.0.1';
  }

  return 'unknown';
}

export function hashClientIp(ip: string): string {
  return crypto.createHash('sha256').update(ip).digest('hex').slice(0, 32);
}

function resolveAllowedOrigin(req: Request): string | null {
  const origin = req.headers.get('origin')?.trim();
  if (!origin) return null;

  const configured = [
    process.env.ALLOWED_ORIGIN?.trim(),
    process.env.URL?.trim(),
    process.env.DEPLOY_PRIME_URL?.trim(),
  ].filter((v): v is string => Boolean(v));

  if (configured.includes(origin)) {
    return origin;
  }

  if (isEmulatorMode()) {
    try {
      const parsed = new URL(origin);
      if (
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
        (parsed.protocol === 'http:' || parsed.protocol === 'https:')
      ) {
        return origin;
      }
    } catch {
      return null;
    }
  }

  return null;
}

export function buildCorsHeaders(req: Request): Record<string, string> {
  const allowedOrigin = resolveAllowedOrigin(req);
  if (!allowedOrigin) {
    return {
      Vary: 'Origin',
    };
  }
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    Vary: 'Origin',
  };
}

export function jsonResponse(
  req: Request,
  status: number,
  body: Record<string, unknown>,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      Pragma: 'no-cache',
      ...buildCorsHeaders(req),
      ...extraHeaders,
    },
  });
}

export async function verifyBearerToken(req: Request): Promise<DecodedIdToken> {
  const authHeader = req.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match || !match[1]) {
    throw new AuthGuardError(401, 'مصادقة مفقودة أو غير صالحة.');
  }
  try {
    return await getAdminAuth().verifyIdToken(match[1].trim(), true);
  } catch {
    throw new AuthGuardError(401, 'انتهت صلاحية الجلسة أو تم إبطالها.');
  }
}

export class AuthGuardError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface VerifiedSupervisorContext {
  decoded: DecodedIdToken;
  uid: string;
  staffId: string;
  name: string;
  claimsVersion: number;
}

export async function verifyActiveSupervisor(
  req: Request,
  deps?: {
    verifyBearerToken?: typeof verifyBearerToken;
    getAdminDb?: typeof getAdminDb;
  }
): Promise<VerifiedSupervisorContext> {
  const verifyTokenFn = deps?.verifyBearerToken ?? verifyBearerToken;
  const resolveDbFn = deps?.getAdminDb ?? getAdminDb;

  const decoded = await verifyTokenFn(req);

  if (decoded.role !== 'supervisor') {
    throw new AuthGuardError(
      403,
      'غير مصرح: هذه الخدمة مخصصة للمشرفة العامة فقط.'
    );
  }

  const staffId = decoded.staffId;
  const claimsVersion = decoded.claimsVersion;
  if (
    typeof staffId !== 'string' ||
    !staffId.trim() ||
    typeof claimsVersion !== 'number' ||
    !Number.isInteger(claimsVersion)
  ) {
    throw new AuthGuardError(403, 'بيانات صلاحية الحساب الإشرافي غير مكتملة.');
  }

  const db = resolveDbFn();
  const userSnap = await db.collection('users').doc(decoded.uid).get();
  const userData = userSnap.exists ? userSnap.data() : undefined;

  if (
    !userData ||
    userData.active !== true ||
    userData.role !== 'supervisor' ||
    userData.staffId !== staffId ||
    userData.claimsVersion !== claimsVersion
  ) {
    throw new AuthGuardError(
      403,
      'حساب المشرفة غير مفعل أو تغيرت صلاحياته، يرجى إعادة تسجيل الدخول.'
    );
  }

  const name =
    typeof userData.name === 'string' && userData.name.trim()
      ? userData.name.trim()
      : 'المشرفة العامة';

  return {
    decoded,
    uid: decoded.uid,
    staffId: staffId.trim(),
    name,
    claimsVersion,
  };
}

