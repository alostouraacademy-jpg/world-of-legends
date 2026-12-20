/**
 * Server-only Supabase Storage REST helper for Netlify Functions.
 *
 * SECURITY BOUNDARY:
 * - Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY strictly from server process.env.
 * - NEVER import this module inside `src/` or any browser bundle.
 * - Uses direct fetch() with zero third-party SDK dependencies.
 * - Never exposes service keys or raw auth headers in errors or logs.
 */

import crypto from 'node:crypto';
import type { ClassroomId } from './authGuard';

export const DEFAULT_RECORDINGS_BUCKET = 'student-recordings';
export const MAX_RECORDING_SIZE_BYTES = 4_500_000; // 4.5 MB (supports full 180s audio safely below Netlify 6 MB & Supabase 50 MB limits)
export const MIN_SIGNED_URL_TTL_SECONDS = 30;
export const MAX_SIGNED_URL_TTL_SECONDS = 300;
export const DEFAULT_SIGNED_URL_TTL_SECONDS = 120;
const DEFAULT_REQUEST_TIMEOUT_MS = 12_000;

export const ALLOWED_AUDIO_MIME_TYPES = new Set<string>([
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/webm',
  'audio/ogg',
]);

export type RecordingSubjectId = 'quran' | 'noor' | 'spelling' | 'english';

export interface SupabaseStorageConfig {
  supabaseUrl: string;
  serviceRoleKey: string;
  bucket: string;
}

export interface UploadRecordingParams {
  objectPath: string;
  data: Uint8Array;
  contentType: string;
  upsert?: boolean;
  cacheControlSeconds?: number;
}

export interface UploadRecordingResult {
  bucket: string;
  objectPath: string;
  fullKey: string;
  sizeBytes: number;
  contentType: string;
}

export interface DeleteRecordingParams {
  objectPath: string;
}

export interface CreateSignedPlaybackUrlParams {
  objectPath: string;
  expiresInSeconds?: number;
}

export interface CreateSignedPlaybackUrlResult {
  bucket: string;
  objectPath: string;
  signedUrl: string;
  expiresInSeconds: number;
}

export class SupabaseStorageError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'SupabaseStorageError';
    this.status = status;
    this.code = code;
  }
}

function assertServerExecutionEnvironment(): void {
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    throw new SupabaseStorageError(
      500,
      'SERVER_ONLY_VIOLATION',
      'وحدة التخزين السحابي مخصصة للتشغيل الخادمي فقط.'
    );
  }
}

function isPlaceholderValue(value: string): boolean {
  return /^(MY_|YOUR_|CHANGE_ME|REPLACE_|PLACEHOLDER|EXAMPLE)/i.test(value);
}

function scrubSensitiveTokens(text: string, secret?: string): string {
  let clean = text;
  if (secret && secret.length >= 6) {
    clean = clean.split(secret).join('[REDACTED]');
  }
  clean = clean.replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]');
  clean = clean.replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g, '[REDACTED_JWT]');
  clean = clean.replace(/sb_secret_[A-Za-z0-9_-]+/gi, '[REDACTED_KEY]');
  return clean;
}

function validateSupabaseUrl(rawUrl: string | undefined): string {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed || isPlaceholderValue(trimmed)) {
    throw new SupabaseStorageError(
      503,
      'SUPABASE_NOT_CONFIGURED',
      'إعدادات التخزين السحابي (SUPABASE_URL) غير متوفرة على الخادم.'
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new SupabaseStorageError(
      500,
      'SUPABASE_INVALID_URL',
      'صيغة رابط التخزين السحابي (SUPABASE_URL) غير صالحة.'
    );
  }

  const isLocalHost =
    parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  const validProtocol =
    parsed.protocol === 'https:' ||
    (parsed.protocol === 'http:' && isLocalHost);

  if (
    !validProtocol ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    (parsed.pathname && parsed.pathname !== '/')
  ) {
    throw new SupabaseStorageError(
      500,
      'SUPABASE_UNSAFE_URL',
      'يجب أن يكون رابط التخزين السحابي (SUPABASE_URL) رابط HTTPS أساسيًا صالحًا.'
    );
  }

  return parsed.origin;
}

function validateServiceRoleKey(rawKey: string | undefined): string {
  const trimmed = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!trimmed || isPlaceholderValue(trimmed)) {
    throw new SupabaseStorageError(
      503,
      'SUPABASE_NOT_CONFIGURED',
      'مفتاح الخدمة الخادمي للتخزين السحابي غير مهيأ.'
    );
  }

  if (/\s/.test(trimmed) || trimmed.length < 20) {
    throw new SupabaseStorageError(
      500,
      'SUPABASE_INVALID_KEY',
      'صيغة مفتاح الخدمة الخادمي للتخزين السحابي غير صالحة.'
    );
  }

  return trimmed;
}

function validateBucketName(rawBucket: string | undefined): string {
  const trimmed = typeof rawBucket === 'string' ? rawBucket.trim() : '';
  if (!trimmed || isPlaceholderValue(trimmed)) {
    return DEFAULT_RECORDINGS_BUCKET;
  }

  if (!/^[a-z0-9][a-z0-9_-]{1,61}[a-z0-9]$/.test(trimmed)) {
    throw new SupabaseStorageError(
      500,
      'SUPABASE_INVALID_BUCKET',
      'اسم حاوية التخزين السحابي غير صالح.'
    );
  }

  return trimmed;
}

/**
 * Validates and returns server-only Supabase Storage configuration.
 * Throws SupabaseStorageError before any network request can be attempted.
 */
export function getSupabaseStorageConfig(): SupabaseStorageConfig {
  assertServerExecutionEnvironment();

  const supabaseUrl = validateSupabaseUrl(process.env.SUPABASE_URL);
  const serviceRoleKey = validateServiceRoleKey(
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );
  const bucket = validateBucketName(process.env.SUPABASE_STORAGE_BUCKET);

  return {
    supabaseUrl,
    serviceRoleKey,
    bucket,
  };
}

export function isSupabaseStorageConfigured(): boolean {
  try {
    getSupabaseStorageConfig();
    return true;
  } catch {
    return false;
  }
}

export function normalizeAudioMimeType(rawMime: string): string {
  return rawMime.split(';')[0].trim().toLowerCase();
}

export function getExtensionForAudioMime(mimeType: string): string {
  const normalized = normalizeAudioMimeType(mimeType);
  switch (normalized) {
    case 'audio/mp4':
    case 'audio/m4a':
    case 'audio/x-m4a':
      return 'm4a';
    case 'audio/aac':
      return 'aac';
    case 'audio/webm':
      return 'webm';
    case 'audio/ogg':
      return 'ogg';
    default:
      return 'bin';
  }
}

export function hasMatchingAudioMagicBytes(
  bytes: Uint8Array,
  normalizedMime: string
): boolean {
  if (bytes.length < 4) return false;

  if (
    normalizedMime === 'audio/mp4' ||
    normalizedMime === 'audio/m4a' ||
    normalizedMime === 'audio/x-m4a'
  ) {
    // ISO Base Media File Format box header: bytes[4..7] === 'ftyp'
    return (
      bytes.length >= 8 &&
      bytes[4] === 0x66 &&
      bytes[5] === 0x74 &&
      bytes[6] === 0x79 &&
      bytes[7] === 0x70
    );
  }

  if (normalizedMime === 'audio/webm') {
    // EBML header: 0x1A 0x45 0xDF 0xA3
    return (
      bytes[0] === 0x1a &&
      bytes[1] === 0x45 &&
      bytes[2] === 0xdf &&
      bytes[3] === 0xa3
    );
  }

  if (normalizedMime === 'audio/ogg') {
    // 'OggS'
    return (
      bytes[0] === 0x4f &&
      bytes[1] === 0x67 &&
      bytes[2] === 0x67 &&
      bytes[3] === 0x53
    );
  }

  if (normalizedMime === 'audio/aac') {
    // ADTS syncword 0xFFF_ or ID3 tag header ('ID3') or MP4 AAC container ('ftyp')
    const isAdts = bytes[0] === 0xff && (bytes[1] & 0xf0) === 0xf0;
    const isId3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
    const isMp4Box =
      bytes.length >= 8 &&
      bytes[4] === 0x66 &&
      bytes[5] === 0x74 &&
      bytes[6] === 0x79 &&
      bytes[7] === 0x70;
    return isAdts || isId3 || isMp4Box;
  }

  return false;
}

export function validateAudioBuffer(params: {
  bytes: Uint8Array;
  mimeType: string;
  maxBytes?: number;
}): { valid: true; normalizedMime: string } | { valid: false; error: string } {
  const { bytes, mimeType, maxBytes = MAX_RECORDING_SIZE_BYTES } = params;
  const normalizedMime = normalizeAudioMimeType(mimeType);

  if (!ALLOWED_AUDIO_MIME_TYPES.has(normalizedMime)) {
    return {
      valid: false,
      error: 'صيغة الملف الصوتي غير مدعومة.',
    };
  }

  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) {
    return {
      valid: false,
      error: 'الملف الصوتي فارغ.',
    };
  }

  if (bytes.byteLength > maxBytes) {
    return {
      valid: false,
      error: 'حجم التسجيل الصوتي يتجاوز الحد الأقصى المسموح به.',
    };
  }

  if (!hasMatchingAudioMagicBytes(bytes, normalizedMime)) {
    return {
      valid: false,
      error: 'محتوى الملف لا يطابق صيغة صوتية صالحة.',
    };
  }

  return { valid: true, normalizedMime };
}

export function sanitizeStoragePath(rawPath: string): string {
  const trimmed = typeof rawPath === 'string' ? rawPath.trim() : '';
  if (
    !trimmed ||
    trimmed.length > 512 ||
    trimmed.startsWith('/') ||
    trimmed.endsWith('/') ||
    trimmed.includes('..') ||
    trimmed.includes('\\') ||
    trimmed.includes('//') ||
    /[\x00-\x1f\x7f?#%]/.test(trimmed) ||
    !/^[a-zA-Z0-9/_\-.]+$/.test(trimmed)
  ) {
    throw new SupabaseStorageError(
      400,
      'INVALID_STORAGE_PATH',
      'مسار حفظ الملف الصوتي غير صالح.'
    );
  }
  return trimmed;
}

function encodeStoragePath(objectPath: string): string {
  const clean = sanitizeStoragePath(objectPath);
  return clean
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

/**
 * Generates pseudonymous object path organized by classroom / studentId / day / subject.
 * Never stores real child names or PII in file paths.
 */
export function buildStudentRecordingPath(params: {
  classroomId: ClassroomId;
  studentId: string;
  day: number;
  subjectId: RecordingSubjectId;
  mimeType: string;
  attemptNumber?: number;
}): string {
  const { classroomId, studentId, day, subjectId, mimeType, attemptNumber } = params;
  if (!/^[0-9]{4,8}$/.test(studentId)) {
    throw new SupabaseStorageError(400, 'INVALID_STUDENT_ID', 'رقم الطالب غير صالح.');
  }
  if (!Number.isInteger(day) || day < 1 || day > 10) {
    throw new SupabaseStorageError(400, 'INVALID_DAY', 'رقم اليوم غير صالح.');
  }
  const ext = getExtensionForAudioMime(mimeType);
  const stamp = Date.now();
  const rand = crypto.randomBytes(6).toString('hex');
  const fileName =
    typeof attemptNumber === 'number' && Number.isInteger(attemptNumber) && attemptNumber >= 1
      ? `attempt_${attemptNumber}_${stamp}_${rand}.${ext}`
      : `rec_${stamp}_${rand}.${ext}`;
  return sanitizeStoragePath(
    `classrooms/${classroomId}/students/${studentId}/days/day_${day}/subjects/${subjectId}/${fileName}`
  );
}

async function parseErrorSummary(
  res: Response,
  secret: string
): Promise<string> {
  try {
    const rawText = await res.text();
    if (!rawText) return `HTTP ${res.status}`;
    try {
      const parsed = JSON.parse(rawText) as {
        message?: unknown;
        error?: unknown;
      };
      const candidate =
        typeof parsed.message === 'string'
          ? parsed.message
          : typeof parsed.error === 'string'
          ? parsed.error
          : rawText;
      return scrubSensitiveTokens(candidate, secret).slice(0, 180);
    } catch {
      return scrubSensitiveTokens(rawText, secret).slice(0, 180);
    }
  } catch {
    return `HTTP ${res.status}`;
  }
}

async function supabaseStorageFetch(
  url: string,
  init: RequestInit,
  serviceRoleKey: string
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_REQUEST_TIMEOUT_MS);

  try {
    const headers = new Headers(init.headers);
    headers.set('apikey', serviceRoleKey);
    headers.set('Authorization', `Bearer ${serviceRoleKey}`);

    return await fetch(url, {
      ...init,
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    const isAbort =
      err instanceof Error && err.name === 'AbortError';
    throw new SupabaseStorageError(
      isAbort ? 504 : 502,
      isAbort ? 'SUPABASE_TIMEOUT' : 'SUPABASE_NETWORK_ERROR',
      isAbort
        ? 'انتهت مهلة الاتصال بخدمة التخزين الصوتي.'
        : 'تعذر الاتصال بخدمة التخزين الصوتي.'
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function uploadRecordingObject(
  params: UploadRecordingParams
): Promise<UploadRecordingResult> {
  const config = getSupabaseStorageConfig();
  const cleanPath = sanitizeStoragePath(params.objectPath);
  const normalizedMime = normalizeAudioMimeType(params.contentType);

  if (!ALLOWED_AUDIO_MIME_TYPES.has(normalizedMime)) {
    throw new SupabaseStorageError(
      400,
      'UNSUPPORTED_AUDIO_TYPE',
      'صيغة الملف الصوتي غير مدعومة.'
    );
  }

  if (
    !(params.data instanceof Uint8Array) ||
    params.data.byteLength === 0 ||
    params.data.byteLength > MAX_RECORDING_SIZE_BYTES
  ) {
    throw new SupabaseStorageError(
      400,
      'INVALID_AUDIO_SIZE',
      'حجم الملف الصوتي غير صالح أو يتجاوز الحد المسموح.'
    );
  }

  const encodedPath = encodeStoragePath(cleanPath);
  const endpoint = `${config.supabaseUrl}/storage/v1/object/${encodeURIComponent(
    config.bucket
  )}/${encodedPath}`;

  // Copy to strict ArrayBuffer so fetch BodyInit is clean across Node/DOM TS libs
  const bodyBuffer = new Uint8Array(params.data).buffer;
  const cacheMaxAge = Math.max(0, Math.floor(params.cacheControlSeconds ?? 0));

  const res = await supabaseStorageFetch(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': normalizedMime,
        'x-upsert': params.upsert ? 'true' : 'false',
        'cache-control': `max-age=${cacheMaxAge}`,
      },
      body: bodyBuffer,
    },
    config.serviceRoleKey
  );

  if (!res.ok) {
    const detail = await parseErrorSummary(res, config.serviceRoleKey);
    throw new SupabaseStorageError(
      res.status >= 400 && res.status < 500 ? res.status : 502,
      'SUPABASE_UPLOAD_FAILED',
      `تعذر رفع التسجيل الصوتي إلى التخزين (${detail}).`
    );
  }

  let fullKey = `${config.bucket}/${cleanPath}`;
  try {
    const json = (await res.json()) as { Key?: unknown };
    if (typeof json.Key === 'string' && json.Key.trim()) {
      fullKey = scrubSensitiveTokens(json.Key.trim(), config.serviceRoleKey);
    }
  } catch {
    // Fallback fullKey already constructed cleanly
  }

  return {
    bucket: config.bucket,
    objectPath: cleanPath,
    fullKey,
    sizeBytes: params.data.byteLength,
    contentType: normalizedMime,
  };
}

export async function deleteRecordingObject(
  params: DeleteRecordingParams
): Promise<{ bucket: string; objectPath: string; deleted: boolean }> {
  const config = getSupabaseStorageConfig();
  const cleanPath = sanitizeStoragePath(params.objectPath);

  const endpoint = `${config.supabaseUrl}/storage/v1/object/${encodeURIComponent(
    config.bucket
  )}`;

  const res = await supabaseStorageFetch(
    endpoint,
    {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prefixes: [cleanPath] }),
    },
    config.serviceRoleKey
  );

  if (!res.ok) {
    const detail = await parseErrorSummary(res, config.serviceRoleKey);
    throw new SupabaseStorageError(
      res.status >= 400 && res.status < 500 ? res.status : 502,
      'SUPABASE_DELETE_FAILED',
      `تعذر حذف التسجيل الصوتي (${detail}).`
    );
  }

  return {
    bucket: config.bucket,
    objectPath: cleanPath,
    deleted: true,
  };
}

export async function createSignedPlaybackUrl(
  params: CreateSignedPlaybackUrlParams
): Promise<CreateSignedPlaybackUrlResult> {
  const config = getSupabaseStorageConfig();
  const cleanPath = sanitizeStoragePath(params.objectPath);

  const rawTtl =
    typeof params.expiresInSeconds === 'number' &&
    Number.isFinite(params.expiresInSeconds)
      ? Math.floor(params.expiresInSeconds)
      : DEFAULT_SIGNED_URL_TTL_SECONDS;
  const expiresInSeconds = Math.max(
    MIN_SIGNED_URL_TTL_SECONDS,
    Math.min(MAX_SIGNED_URL_TTL_SECONDS, rawTtl)
  );

  const encodedPath = encodeStoragePath(cleanPath);
  const endpoint = `${config.supabaseUrl}/storage/v1/object/sign/${encodeURIComponent(
    config.bucket
  )}/${encodedPath}`;

  const res = await supabaseStorageFetch(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiresIn: expiresInSeconds }),
    },
    config.serviceRoleKey
  );

  if (!res.ok) {
    const detail = await parseErrorSummary(res, config.serviceRoleKey);
    throw new SupabaseStorageError(
      res.status >= 400 && res.status < 500 ? res.status : 502,
      'SUPABASE_SIGN_FAILED',
      `تعذر إنشاء رابط استماع مؤقت للتسجيل (${detail}).`
    );
  }

  const payload = (await res.json()) as {
    signedURL?: unknown;
    signedUrl?: unknown;
  };
  const rawSigned =
    typeof payload.signedURL === 'string'
      ? payload.signedURL
      : typeof payload.signedUrl === 'string'
      ? payload.signedUrl
      : '';

  if (!rawSigned.trim()) {
    throw new SupabaseStorageError(
      502,
      'SUPABASE_SIGN_INVALID_RESPONSE',
      'استجابة غير مكتملة عند إنشاء رابط الاستماع المؤقت.'
    );
  }

  const normalizedRelative = rawSigned.trim();
  const signedUrl = normalizedRelative.startsWith('https://') ||
    normalizedRelative.startsWith('http://')
    ? normalizedRelative
    : normalizedRelative.startsWith('/storage/v1/')
    ? `${config.supabaseUrl}${normalizedRelative}`
    : normalizedRelative.startsWith('/')
    ? `${config.supabaseUrl}/storage/v1${normalizedRelative}`
    : `${config.supabaseUrl}/storage/v1/${normalizedRelative}`;

  return {
    bucket: config.bucket,
    objectPath: cleanPath,
    signedUrl,
    expiresInSeconds,
  };
}
