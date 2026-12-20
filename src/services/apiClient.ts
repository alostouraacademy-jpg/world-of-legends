import type {
  AvatarConfig,
  ClassroomId,
  EnglishAutoAnswerPayload,
  Gender,
  MathAutoAnswerPayload,
  SpellingEvaluation,
  SpellingReviewDecision,
  SupervisorAcademyDaysResponse,
  TaskStatus,
} from '../types/academy';
import {
  FirebaseClientAuthError,
  FirebaseClientConfigError,
  getCurrentIdToken,
} from './firebaseClient';

export const DEFAULT_API_BASE_URL = '/api';
export const CLIENT_MAX_RECORDING_SIZE_BYTES = 4_500_000;
const DEFAULT_JSON_TIMEOUT_MS = 15_000;
const DEFAULT_UPLOAD_TIMEOUT_MS = 35_000;

export type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'SERVER_ERROR'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'FIREBASE_CLIENT_NOT_CONFIGURED';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: ApiErrorCode;
  public readonly retryAfterSec?: number;
  public readonly details?: Record<string, unknown>;

  constructor(params: {
    status: number;
    code: ApiErrorCode;
    message: string;
    retryAfterSec?: number;
    details?: Record<string, unknown>;
  }) {
    super(params.message);
    this.name = 'ApiClientError';
    this.status = params.status;
    this.code = params.code;
    this.retryAfterSec = params.retryAfterSec;
    this.details = params.details;
  }
}

export interface StudentLoginRequest {
  studentId: string;
  pin: string;
}

export interface StudentLoginResponse {
  customToken: string;
  student: {
    id: string;
    name: string;
    classroomId: ClassroomId;
  };
}

export type AutoTaskSubmitRequest =
  | {
      day: number;
      subjectId: 'english';
      answer: EnglishAutoAnswerPayload;
    }
  | {
      day: number;
      subjectId: 'math';
      answer: MathAutoAnswerPayload;
    };

export interface AutoTaskSubmitResponse {
  approved: boolean;
  status?: 'auto_approved' | 'teacher_approved';
  score: number;
  starsAwarded: number;
  totalStars?: number;
  badges?: string[];
  alreadyCompleted?: boolean;
  feedback: string;
}

export type ManualTaskSubmitRequest =
  | {
      day: number;
      subjectId: 'noor';
      submission:
        | {
            confirmedComplete: true;
            tappedSyllables: number[];
          }
        | {
            confirmedComplete: true;
            mode: 'young_learners_day1_v1';
          }
        | {
            confirmedComplete: true;
            mode: 'young_learners_letters_v1';
          }
        | {
            confirmedComplete: true;
            mode: 'kubra_v1';
          };
    }
  | {
      day: number;
      subjectId: 'quran';
      submission: {
        confirmedComplete: true;
        surahId: '2';
        ayahNumber: 285 | 286;
        ayahRange?: string;
        recitationMode: 'recorded';
      };
    }
  | {
      day: number;
      subjectId: 'spelling';
      submission: {
        confirmedComplete: true;
        mode?: 'watch_only';
      };
    }
  | {
      day: number;
      subjectId: 'english';
      submission: {
        confirmedComplete: true;
        mode: 'kubra_v1';
      };
    };

export interface ManualTaskSubmitResponse {
  submitted: boolean;
  status: 'pending_review' | 'auto_approved' | 'teacher_approved';
  spellingLocked?: boolean;
  masteryVerified: boolean;
  awardedTier: number;
  starsAwarded: number;
  totalStars: number;
  alreadySubmitted: boolean;
  rewardMeaning: string;
  feedback: string;
}

export type TaskReviewRequest =
  | {
      studentId: string;
      day: number;
      subjectId: 'quran';
      decision: 'approve' | 'return_for_review' | 'save_note';
      teacherNote?: string;
      attemptNumber?: number;
    }
  | {
      studentId: string;
      day: number;
      subjectId: 'noor';
      decision:
        | 'approve'
        | 'return_for_review'
        | 'save_note'
        | SpellingReviewDecision;
      teacherNote?: string;
      attemptNumber?: number;
    }
  | {
      studentId: string;
      day: number;
      subjectId: 'spelling';
      decision: SpellingReviewDecision | 'save_note';
      teacherNote?: string;
      attemptNumber?: number;
    }
  | {
      studentId: string;
      day: number;
      subjectId: 'english';
      decision: 'approve' | 'return_for_review' | 'save_note';
      teacherNote?: string;
      attemptNumber?: number;
    };

export interface TaskReviewResponse {
  reviewed: boolean;
  decision:
    | 'approve'
    | 'return_for_review'
    | 'save_note'
    | SpellingReviewDecision;
  status: TaskStatus;
  spellingEvaluation?: SpellingEvaluation;
  spellingLocked?: boolean;
  masteryVerified: boolean;
  awardedTier: number;
  starsAwarded: number;
  totalStars: number;
  badges: string[];
  reviewedBy: string;
  teacherNote: string;
  noteUpdatedAt?: string;
  noteUpdatedBy?: string;
  noteAttemptNumber?: number;
  alreadyApproved: boolean;
}

export interface RecordingUploadRequest {
  file: Blob;
  day: number;
  subjectId: 'quran' | 'noor' | 'spelling' | 'english';
  durationSec: number;
  studentId?: string;
  classroomId?: ClassroomId;
  surahId?: '2';
  ayahNumber?: 285 | 286;
  mimeType?: string;
  fileName?: string;
}

export interface UploadedRecordingSummary {
  bucket: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  sha256: string;
  uploadedAt: string;
  hasRecording: boolean;
}

export interface RecordingUploadResponse {
  uploaded: boolean;
  deduplicated: boolean;
  replacedPrevious: boolean;
  starsAwarded: number;
  submissionId: string;
  attemptNumber?: number;
  recording: UploadedRecordingSummary;
}

export interface RecordingSignedUrlRequest {
  studentId?: string;
  day: number;
  subjectId: 'quran' | 'noor' | 'spelling' | 'english';
  attemptNumber?: number;
  expiresInSeconds?: number;
}

export interface RecordingSignedUrlResponse {
  signedUrl: string;
  expiresInSeconds: number;
  attemptNumber?: number;
  mimeType?: string;
  sizeBytes?: number;
  durationSec?: number;
}

export interface CreateStudentRequest {
  name: string;
  studentId: string;
  classroomId: ClassroomId;
  gender: Gender;
}

export interface CreateStudentResponse {
  created: boolean;
  student: {
    id: string;
    authUid: string;
    name: string;
    classroomId: ClassroomId;
    avatar: AvatarConfig;
    stars: number;
    badges: string[];
    currentDay: number;
  };
  oneTimePin: string;
}

export interface UpdateStudentProfileRequest {
  studentId: string;
  expectedCurrentName: string;
  name: string;
  gender?: Gender;
  reason: string;
}

export interface UpdateStudentProfileResponse {
  updated: boolean;
  student: CreateStudentResponse['student'];
  previousName: string;
  previousGender: Gender | null;
  avatarUpdated: boolean;
  authDisplayNameUpdated: boolean;
  auditLogId: string;
}

export interface BootstrapSupervisorRequest {
  name: string;
  email: string;
  password: string;
  bootstrapSecret: string;
}

export interface SyncTeacherClaimsResponse {
  synced: boolean;
  staffId: string;
  name: string;
  title: string;
  subjects: string[];
  classrooms: string[];
  claimsVersion: number;
}

export interface BootstrapSupervisorResponse {
  created: boolean;
  supervisor: {
    uid: string;
    email: string;
    name: string;
    role: 'supervisor';
    staffId: string;
    claimsVersion: number;
  };
}

export interface ApiClientDeps {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  getToken?: (forceRefresh?: boolean) => Promise<string>;
  timeoutMs?: number;
}

function mapStatusToErrorCode(status: number): ApiErrorCode {
  switch (status) {
    case 400:
      return 'BAD_REQUEST';
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 413:
      return 'PAYLOAD_TOO_LARGE';
    case 429:
      return 'RATE_LIMITED';
    default:
      return status >= 500 ? 'SERVER_ERROR' : 'BAD_REQUEST';
  }
}

function defaultArabicErrorMessage(status: number): string {
  switch (status) {
    case 400:
      return 'البيانات المرسلة غير صالحة.';
    case 401:
      return 'انتهت الجلسة أو يجب تسجيل الدخول للمتابعة.';
    case 403:
      return 'ليس لديك صلاحية لتنفيذ هذه العملية.';
    case 404:
      return 'خدمة الخادم غير متاحة في معاينة Google AI Studio حاليًا. يرجى استخدام الموقع المنشور للدخول.';
    case 409:
      return 'لا يمكن تعديل هذا السجل في حالته الحالية.';
    case 413:
      return 'حجم الملف يتجاوز الحد الأقصى المسموح به (4.5 ميجابايت).';
    case 429:
      return 'تم تجاوز عدد المحاولات المسموح به مؤقتًا. يرجى الانتظار ثم المحاولة.';
    default:
      return 'حدث خطأ في الخادم أثناء معالجة الطلب، يرجى المحاولة لاحقًا.';
  }
}

function parseRetryAfterSeconds(
  res: Response,
  parsedBody: Record<string, unknown> | null
): number | undefined {
  if (
    parsedBody &&
    typeof parsedBody.retryAfterSec === 'number' &&
    Number.isFinite(parsedBody.retryAfterSec) &&
    parsedBody.retryAfterSec > 0
  ) {
    return Math.ceil(parsedBody.retryAfterSec);
  }
  const headerVal = res.headers.get('Retry-After')?.trim();
  if (headerVal && /^\d+$/.test(headerVal)) {
    const secs = Number(headerVal);
    if (Number.isFinite(secs) && secs > 0) {
      return secs;
    }
  }
  return undefined;
}

async function readResponsePayload(
  res: Response
): Promise<{ json: Record<string, unknown> | null; text: string }> {
  try {
    const text = await res.text();
    if (!text) {
      return { json: null, text: '' };
    }
    try {
      const parsed = JSON.parse(text) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { json: parsed as Record<string, unknown>, text };
      }
      return { json: null, text };
    } catch {
      return { json: null, text };
    }
  } catch {
    return { json: null, text: '' };
  }
}

function buildEndpointUrl(baseUrl: string, path: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
}

function inferAudioFilename(mimeType: string, customName?: string): string {
  if (customName && customName.trim()) {
    return customName.trim();
  }
  const baseMime = mimeType.split(';')[0].trim().toLowerCase();
  if (baseMime === 'audio/webm') return 'recording.webm';
  if (baseMime === 'audio/ogg') return 'recording.ogg';
  if (baseMime === 'audio/aac') return 'recording.aac';
  return 'recording.m4a';
}

export function createApiClient(deps: ApiClientDeps = {}) {
  const baseUrl = deps.baseUrl ?? DEFAULT_API_BASE_URL;
  const fetchFn = deps.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const getTokenFn = deps.getToken ?? getCurrentIdToken;

  async function request<TResponse>(options: {
    path: string;
    requiresAuth: boolean;
    jsonBody?: unknown;
    formData?: FormData;
    timeoutMs?: number;
  }): Promise<TResponse> {
    const url = buildEndpointUrl(baseUrl, options.path);
    const timeoutMs =
      options.timeoutMs ??
      deps.timeoutMs ??
      (options.formData ? DEFAULT_UPLOAD_TIMEOUT_MS : DEFAULT_JSON_TIMEOUT_MS);

    let currentToken: string | null = null;
    if (options.requiresAuth) {
      try {
        currentToken = await getTokenFn(false);
      } catch (err) {
        if (err instanceof FirebaseClientConfigError) {
          throw new ApiClientError({
            status: 500,
            code: 'FIREBASE_CLIENT_NOT_CONFIGURED',
            message: err.message,
          });
        }
        if (err instanceof FirebaseClientAuthError) {
          throw new ApiClientError({
            status: 401,
            code: 'UNAUTHORIZED',
            message: err.message,
          });
        }
        throw new ApiClientError({
          status: 401,
          code: 'UNAUTHORIZED',
          message: 'تعذر التحقق من جلسة المستخدم.',
        });
      }
    }

    const executeFetch = async (bearerToken: string | null): Promise<Response> => {
      const headers = new Headers();
      if (bearerToken) {
        headers.set('Authorization', `Bearer ${bearerToken}`);
      }

      let body: BodyInit | undefined;
      if (options.formData) {
        // NEVER set Content-Type manually for FormData so Fetch appends the exact multipart boundary.
        headers.delete('Content-Type');
        body = options.formData;
      } else if (options.jsonBody !== undefined) {
        headers.set('Content-Type', 'application/json; charset=utf-8');
        body = JSON.stringify(options.jsonBody);
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        return await fetchFn(url, {
          method: 'POST',
          headers,
          body,
          signal: controller.signal,
        });
      } catch (err) {
        const isAbort = err instanceof Error && err.name === 'AbortError';
        throw new ApiClientError({
          status: isAbort ? 504 : 0,
          code: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
          message: isAbort
            ? 'انتهت مهلة الاتصال بالخادم، يرجى المحاولة مرة أخرى.'
            : 'تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت ثم أعد المحاولة.',
        });
      } finally {
        clearTimeout(timer);
      }
    };

    let res = await executeFetch(currentToken);

    // Retry once on 401 only if force-refreshing yields a newer token.
    if (res.status === 401 && options.requiresAuth) {
      try {
        const refreshedToken = await getTokenFn(true);
        if (refreshedToken && refreshedToken !== currentToken) {
          res = await executeFetch(refreshedToken);
        }
      } catch {
        // Preserve original 401 response handling below
      }
    }

    const { json } = await readResponsePayload(res);

    if (!res.ok) {
      const serverMsg =
        json && typeof json.error === 'string' && json.error.trim()
          ? json.error.trim()
          : defaultArabicErrorMessage(res.status);
      const retryAfterSec =
        res.status === 429 ? parseRetryAfterSeconds(res, json) : undefined;

      throw new ApiClientError({
        status: res.status,
        code: mapStatusToErrorCode(res.status),
        message: serverMsg,
        retryAfterSec,
        details: json ?? undefined,
      });
    }

    if (!json) {
      throw new ApiClientError({
        status: 502,
        code: 'SERVER_ERROR',
        message: 'استجابة الخادم غير مكتملة أو غير صالحة.',
      });
    }

    return json as unknown as TResponse;
  }

  return {
    loginStudentWithPin(
      payload: StudentLoginRequest
    ): Promise<StudentLoginResponse> {
      return request<StudentLoginResponse>({
        path: '/student-login',
        requiresAuth: false,
        jsonBody: {
          studentId: payload.studentId.trim(),
          pin: payload.pin.trim(),
        },
      });
    },

    submitAutoGradedTask(
      payload: AutoTaskSubmitRequest
    ): Promise<AutoTaskSubmitResponse> {
      return request<AutoTaskSubmitResponse>({
        path: '/tasks-submit',
        requiresAuth: true,
        jsonBody: payload,
      });
    },

    submitManualTask(
      payload: ManualTaskSubmitRequest
    ): Promise<ManualTaskSubmitResponse> {
      return request<ManualTaskSubmitResponse>({
        path: '/tasks-submit-manual',
        requiresAuth: true,
        jsonBody: payload,
      });
    },

    reviewStudentTask(
      payload: TaskReviewRequest
    ): Promise<TaskReviewResponse> {
      return request<TaskReviewResponse>({
        path: '/tasks-review',
        requiresAuth: true,
        jsonBody: payload,
      });
    },

    uploadStudentRecording(
      payload: RecordingUploadRequest
    ): Promise<RecordingUploadResponse> {
      if (payload.file.size <= 0) {
        return Promise.reject(
          new ApiClientError({
            status: 400,
            code: 'BAD_REQUEST',
            message: 'الملف الصوتي فارغ.',
          })
        );
      }

      if (payload.file.size > CLIENT_MAX_RECORDING_SIZE_BYTES) {
        return Promise.reject(
          new ApiClientError({
            status: 413,
            code: 'PAYLOAD_TOO_LARGE',
            message: 'حجم التسجيل الصوتي يتجاوز الحد الأقصى المسموح به (4.5 ميجابايت).',
          })
        );
      }

      const formData = new FormData();
      const mimeType = payload.mimeType || payload.file.type || 'audio/mp4';
      const fileName = inferAudioFilename(mimeType, payload.fileName);

      formData.append('file', payload.file, fileName);
      formData.append('day', String(payload.day));
      formData.append('subjectId', payload.subjectId);
      formData.append('durationSec', String(payload.durationSec));
      if (payload.mimeType) {
        formData.append('mimeType', payload.mimeType);
      }
      if (payload.studentId) {
        formData.append('studentId', payload.studentId);
      }
      if (payload.classroomId) {
        formData.append('classroomId', payload.classroomId);
      }
      if (payload.surahId) {
        formData.append('surahId', payload.surahId);
      }
      if (payload.ayahNumber !== undefined) {
        formData.append('ayahNumber', String(payload.ayahNumber));
      }

      return request<RecordingUploadResponse>({
        path: '/recordings-upload',
        requiresAuth: true,
        formData,
      });
    },

    getRecordingSignedUrl(
      payload: RecordingSignedUrlRequest
    ): Promise<RecordingSignedUrlResponse> {
      return request<RecordingSignedUrlResponse>({
        path: '/recordings-signed-url',
        requiresAuth: true,
        jsonBody: payload,
      });
    },

    /**
     * Provisions a new student account via the protected supervisor endpoint
     * (`POST /api/supervisor-students`) with server-side PIN generation and hashing.
     */
    createStudentBySupervisor(
      payload: CreateStudentRequest
    ): Promise<CreateStudentResponse> {
      return request<CreateStudentResponse>({
        path: '/supervisor-students',
        requiresAuth: true,
        jsonBody: {
          action: 'create',
          name: payload.name.trim(),
          studentId: payload.studentId.trim(),
          classroomId: payload.classroomId,
          gender: payload.gender,
        },
      });
    },

    /**
     * Corrects an existing student's name (and optionally avatar gender/headwearColor)
     * via the protected supervisor-only endpoint (`POST /api/supervisor-students`)
     * while preserving studentId, UID, PIN, classroom, stars, badges, and recordings.
     */
    updateStudentProfileBySupervisor(
      payload: UpdateStudentProfileRequest
    ): Promise<UpdateStudentProfileResponse> {
      return request<UpdateStudentProfileResponse>({
        path: '/supervisor-students',
        requiresAuth: true,
        jsonBody: {
          action: 'update_profile',
          studentId: payload.studentId.trim(),
          expectedCurrentName: payload.expectedCurrentName.trim(),
          name: payload.name.trim(),
          ...(payload.gender ? { gender: payload.gender } : {}),
          reason: payload.reason.trim(),
        },
      });
    },

    /**
     * Executes the temporary one-time first-supervisor bootstrap request
     * (`POST /api/bootstrap-supervisor`) protected by server env flags and atomic lock.
     */
    bootstrapFirstSupervisor(
      payload: BootstrapSupervisorRequest
    ): Promise<BootstrapSupervisorResponse> {
      return request<BootstrapSupervisorResponse>({
        path: '/bootstrap-supervisor',
        requiresAuth: false,
        jsonBody: {
          name: payload.name.trim(),
          email: payload.email.trim(),
          password: payload.password,
          bootstrapSecret: payload.bootstrapSecret.trim(),
        },
      });
    },

    createTeacherAccount(payload: {
      staffId: string;
      email: string;
    }): Promise<{ created: boolean; staffId: string; email: string; name: string; temporaryPassword: string }> {
      return request({
        path: '/supervisor-teachers',
        requiresAuth: true,
        jsonBody: {
          action: 'create',
          staffId: payload.staffId,
          email: payload.email.trim(),
        },
      });
    },

    resetTeacherPassword(payload: {
      staffId: string;
    }): Promise<{ reset: boolean; staffId: string; name: string; temporaryPassword: string }> {
      return request({
        path: '/supervisor-teachers',
        requiresAuth: true,
        jsonBody: {
          action: 'reset_password',
          staffId: payload.staffId,
        },
      });
    },

    setTeacherActive(payload: {
      staffId: string;
      active: boolean;
    }): Promise<{ success: boolean; staffId: string; active: boolean }> {
      return request({
        path: '/supervisor-teachers',
        requiresAuth: true,
        jsonBody: {
          action: 'set_active',
          staffId: payload.staffId,
          active: payload.active,
        },
      });
    },

    syncTeacherClaims(payload: {
      staffId: string;
    }): Promise<SyncTeacherClaimsResponse> {
      return request<SyncTeacherClaimsResponse>({
        path: '/supervisor-teachers',
        requiresAuth: true,
        jsonBody: {
          action: 'sync_claims',
          staffId: payload.staffId,
        },
      });
    },

    openAcademyDay(payload: {
      day: number;
    }): Promise<SupervisorAcademyDaysResponse> {
      return request<SupervisorAcademyDaysResponse>({
        path: '/supervisor-academy-days',
        requiresAuth: true,
        jsonBody: {
          action: 'open_day',
          day: payload.day,
        },
      });
    },

    closeAcademyDay(payload: {
      day: number;
    }): Promise<SupervisorAcademyDaysResponse> {
      return request<SupervisorAcademyDaysResponse>({
        path: '/supervisor-academy-days',
        requiresAuth: true,
        jsonBody: {
          action: 'close_day',
          day: payload.day,
        },
      });
    },

    getAcademyDays(): Promise<SupervisorAcademyDaysResponse> {
      return request<SupervisorAcademyDaysResponse>({
        path: '/supervisor-academy-days',
        requiresAuth: true,
        jsonBody: {
          action: 'get_status',
        },
      });
    },


    getSpellingVideoUrl(day: number): Promise<{ day: number; googleDriveVideoUrl: string }> {
      return request<{ day: number; googleDriveVideoUrl: string }>({
        path: '/spelling-video',
        requiresAuth: true,
        jsonBody: { day },
      });
    },
  };
}

export const apiClient = createApiClient();
