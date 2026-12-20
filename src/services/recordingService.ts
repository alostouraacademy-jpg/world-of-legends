import type { ClassroomId } from '../types/academy';
import {
  apiClient,
  CLIENT_MAX_RECORDING_SIZE_BYTES,
  type RecordingSignedUrlRequest,
  type RecordingSignedUrlResponse,
  type RecordingUploadRequest,
  type RecordingUploadResponse,
} from './apiClient';
import { audioService } from './audioService';

export const CLIENT_MIN_RECORDING_DURATION_SECONDS = 1;
export const CLIENT_MAX_RECORDING_DURATION_SECONDS = 180;

export const ALLOWED_CLIENT_RECORDING_MIME_TYPES = new Set<string>([
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/webm',
  'audio/ogg',
]);

export const RECORDING_MIME_CANDIDATES: readonly string[] = [
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
  'audio/aac',
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
];

export type RecordingSubjectId = 'quran' | 'noor' | 'spelling' | 'english';

export type RecordingUploadStatus = 'ready' | 'uploading' | 'failed';

export interface PendingLocalRecording {
  key: string;
  studentId: string;
  day: number;
  subjectId: RecordingSubjectId;
  blob: Blob;
  previewUrl: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  uploadStatus: RecordingUploadStatus;
  errorMessage?: string;
}

export type CloudPlaybackStatus = 'idle' | 'loading' | 'playing' | 'error';

export interface CloudPlaybackState {
  status: CloudPlaybackStatus;
  key?: string;
  error?: string;
}

export class RecordingServiceError extends Error {
  public readonly code: string;
  public readonly status?: number;

  constructor(code: string, message: string, status?: number) {
    super(message);
    this.name = 'RecordingServiceError';
    this.code = code;
    this.status = status;
  }
}

export function normalizeRecordingMimeType(rawMime: string): string {
  return rawMime.split(';')[0].trim().toLowerCase();
}

export function isSupportedRecordingMimeType(rawMime: string): boolean {
  if (!rawMime || typeof rawMime !== 'string') return false;
  return ALLOWED_CLIENT_RECORDING_MIME_TYPES.has(
    normalizeRecordingMimeType(rawMime)
  );
}

export function pickSupportedRecordingMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  if (typeof MediaRecorder.isTypeSupported !== 'function') return undefined;

  return RECORDING_MIME_CANDIDATES.find((candidate) => {
    try {
      return MediaRecorder.isTypeSupported(candidate);
    } catch {
      return false;
    }
  });
}

export function formatRecordingDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatRecordingSizeMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateLocalRecordingBeforeUpload(params: {
  blob: Blob;
  durationSec: number;
  mimeType?: string;
}):
  | { valid: true; normalizedMime: string; durationSec: number }
  | { valid: false; code: string; message: string } {
  const { blob, durationSec, mimeType } = params;

  if (!blob || blob.size <= 0) {
    return {
      valid: false,
      code: 'EMPTY_RECORDING',
      message: 'التسجيل الصوتي فارغ، يرجى إعادة التسجيل.',
    };
  }

  if (blob.size > CLIENT_MAX_RECORDING_SIZE_BYTES) {
    return {
      valid: false,
      code: 'PAYLOAD_TOO_LARGE',
      message:
        'حجم التسجيل الصوتي يتجاوز الحد الأقصى المسموح به (4.5 ميجابايت). يرجى تسجيل مقطع أقصر.',
    };
  }

  if (
    typeof durationSec !== 'number' ||
    !Number.isFinite(durationSec) ||
    durationSec <= 0
  ) {
    return {
      valid: false,
      code: 'INVALID_DURATION',
      message: 'مدة التسجيل غير صالحة، يرجى إعادة المحاولة.',
    };
  }

  if (durationSec < CLIENT_MIN_RECORDING_DURATION_SECONDS) {
    return {
      valid: false,
      code: 'DURATION_TOO_SHORT',
      message:
        'مدة التسجيل قصيرة جدًا (أقل من ثانية واحدة)؛ يرجى قراءة العبارة كاملة وإعادة التسجيل.',
    };
  }

  if (durationSec > CLIENT_MAX_RECORDING_DURATION_SECONDS) {
    return {
      valid: false,
      code: 'DURATION_TOO_LONG',
      message: `مدة التسجيل تتجاوز الحد الأقصى المسموح (${CLIENT_MAX_RECORDING_DURATION_SECONDS} ثانية / ٣ دقائق).`,
    };
  }

  const rawMime = (mimeType || blob.type || '').trim();
  const normalizedMime = normalizeRecordingMimeType(rawMime);
  if (!normalizedMime || !ALLOWED_CLIENT_RECORDING_MIME_TYPES.has(normalizedMime)) {
    return {
      valid: false,
      code: 'UNSUPPORTED_AUDIO_TYPE',
      message:
        'صيغة الصوت المسجلة غير مدعومة على هذا المتصفح. الصيغ المعتمدة: MP4/M4A، AAC، WebM، OGG.',
    };
  }

  return {
    valid: true,
    normalizedMime,
    durationSec: Math.max(0.1, Math.round(durationSec * 100) / 100),
  };
}

export interface RecordingServiceDeps {
  uploadStudentRecording?: (
    payload: RecordingUploadRequest
  ) => Promise<RecordingUploadResponse>;
  getRecordingSignedUrl?: (
    payload: RecordingSignedUrlRequest
  ) => Promise<RecordingSignedUrlResponse>;
  confirmMetadataSaved?: (params: {
    studentId: string;
    day: number;
    subjectId: RecordingSubjectId;
    sha256: string;
  }) => Promise<boolean>;
  stopForegroundAudio?: () => void;
  createAudioElement?: (url: string) => HTMLAudioElement;
  createObjectUrl?: (blob: Blob) => string;
  revokeObjectUrl?: (url: string) => void;
  now?: () => number;
}

interface CachedSignedUrlEntry {
  signedUrl: string;
  expiresInSeconds: number;
  expiresAtMs: number;
  mimeType?: string;
  sizeBytes?: number;
  durationSec?: number;
}

export function makeRecordingKey(
  studentId: string,
  day: number,
  subjectId: RecordingSubjectId
): string {
  return `${studentId}_${day}_${subjectId}`;
}

export function createRecordingService(deps: RecordingServiceDeps = {}) {
  const doUpload =
    deps.uploadStudentRecording ??
    ((payload: RecordingUploadRequest) => apiClient.uploadStudentRecording(payload));
  const doGetSignedUrl =
    deps.getRecordingSignedUrl ??
    ((payload: RecordingSignedUrlRequest) =>
      apiClient.getRecordingSignedUrl(payload));
  const doStopForegroundAudio =
    deps.stopForegroundAudio ??
    (() => {
      audioService.stopQuran();
      audioService.stopAllSpeech();
    });
  const doCreateAudio =
    deps.createAudioElement ??
    ((url: string) => {
      const audio = new Audio(url);
      audio.preload = 'auto';
      if (typeof audio.setAttribute === 'function') {
        audio.setAttribute('playsinline', 'true');
        audio.setAttribute('webkit-playsinline', 'true');
      }
      return audio;
    });
  const doCreateObjectUrl =
    deps.createObjectUrl ??
    ((blob: Blob) => URL.createObjectURL(blob));
  const doRevokeObjectUrl =
    deps.revokeObjectUrl ??
    ((url: string) => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke errors safely
      }
    });
  const nowFn = deps.now ?? (() => Date.now());

  // Strictly in-memory session stores (never localStorage, never Base64)
  const pendingRecordings = new Map<string, PendingLocalRecording>();
  const signedUrlCache = new Map<string, CachedSignedUrlEntry>();

  let activeAudio: HTMLAudioElement | null = null;
  let settleActivePlayback: (() => void) | null = null;
  let activePlaybackToken = 0;
  let playbackState: CloudPlaybackState = { status: 'idle' };
  const playbackListeners = new Set<(state: CloudPlaybackState) => void>();

  function emitPlaybackState(next: CloudPlaybackState) {
    playbackState = next;
    playbackListeners.forEach((listener) => {
      try {
        listener(next);
      } catch {
        // Isolate subscriber errors
      }
    });
  }

  function disposeActiveAudio() {
    const settle = settleActivePlayback;
    settleActivePlayback = null;
    if (activeAudio) {
      try {
        activeAudio.onended = null;
        activeAudio.onerror = null;
        activeAudio.pause();
        activeAudio.currentTime = 0;
        activeAudio.removeAttribute('src');
        activeAudio.load?.();
      } catch {
        // Ignore cleanup errors cleanly
      }
      activeAudio = null;
    }
    settle?.();
  }

  function buildPlaybackCacheKey(params: {
    studentId?: string;
    day: number;
    subjectId: RecordingSubjectId;
    attemptNumber?: number;
  }): string {
    const attemptSuffix =
      typeof params.attemptNumber === 'number' && Number.isInteger(params.attemptNumber)
        ? `_att${params.attemptNumber}`
        : '';
    return `${params.studentId ?? 'self'}_${params.day}_${params.subjectId}${attemptSuffix}`;
  }

  return {
    savePendingRecording(params: {
      studentId: string;
      day: number;
      subjectId: RecordingSubjectId;
      blob: Blob;
      durationSec: number;
      mimeType?: string;
      uploadStatus?: RecordingUploadStatus;
      errorMessage?: string;
    }): PendingLocalRecording {
      const key = makeRecordingKey(params.studentId, params.day, params.subjectId);
      const prev = pendingRecordings.get(key);
      if (prev) {
        doRevokeObjectUrl(prev.previewUrl);
      }

      const rawMime = params.mimeType || params.blob.type || 'audio/mp4';
      const entry: PendingLocalRecording = {
        key,
        studentId: params.studentId,
        day: params.day,
        subjectId: params.subjectId,
        blob: params.blob,
        previewUrl: doCreateObjectUrl(params.blob),
        mimeType: rawMime,
        sizeBytes: params.blob.size,
        durationSec: Math.max(0.1, Math.round(params.durationSec * 100) / 100),
        uploadStatus: params.uploadStatus ?? 'ready',
        errorMessage: params.errorMessage,
      };
      pendingRecordings.set(key, entry);
      return { ...entry };
    },

    getPendingRecording(
      studentId: string,
      day: number,
      subjectId: RecordingSubjectId
    ): PendingLocalRecording | null {
      const entry = pendingRecordings.get(
        makeRecordingKey(studentId, day, subjectId)
      );
      return entry ? { ...entry } : null;
    },

    updatePendingRecordingStatus(
      studentId: string,
      day: number,
      subjectId: RecordingSubjectId,
      uploadStatus: RecordingUploadStatus,
      errorMessage?: string
    ): PendingLocalRecording | null {
      const key = makeRecordingKey(studentId, day, subjectId);
      const existing = pendingRecordings.get(key);
      if (!existing) return null;
      const updated: PendingLocalRecording = {
        ...existing,
        uploadStatus,
        errorMessage,
      };
      pendingRecordings.set(key, updated);
      return { ...updated };
    },

    clearPendingRecording(
      studentId: string,
      day: number,
      subjectId: RecordingSubjectId
    ): void {
      const key = makeRecordingKey(studentId, day, subjectId);
      const existing = pendingRecordings.get(key);
      if (existing) {
        doRevokeObjectUrl(existing.previewUrl);
        pendingRecordings.delete(key);
      }
    },

    /**
     * Uploads a local temporary Blob via multipart/form-data.
     * NEVER deletes the local Blob on failure; keeps it ready for retry until server + Firestore confirm save.
     */
    async uploadPendingRecording(params: {
      studentId: string;
      classroomId: ClassroomId;
      day: number;
      subjectId: RecordingSubjectId;
      pending?: PendingLocalRecording;
      confirmMetadataSaved?: (sha256: string) => Promise<boolean>;
    }): Promise<RecordingUploadResponse> {
      const key = makeRecordingKey(params.studentId, params.day, params.subjectId);
      const activePending = params.pending ?? pendingRecordings.get(key);
      if (!activePending) {
        throw new RecordingServiceError(
          'NO_PENDING_RECORDING',
          'لا يوجد تسجيل صوتي مؤقت لرفعه.'
        );
      }

      const validation = validateLocalRecordingBeforeUpload({
        blob: activePending.blob,
        durationSec: activePending.durationSec,
        mimeType: activePending.mimeType,
      });
      if (!validation.valid) {
        this.updatePendingRecordingStatus(
          params.studentId,
          params.day,
          params.subjectId,
          'failed',
          validation.message
        );
        throw new RecordingServiceError(validation.code, validation.message);
      }

      this.updatePendingRecordingStatus(
        params.studentId,
        params.day,
        params.subjectId,
        'uploading'
      );

      try {
        const res = await doUpload({
          file: activePending.blob,
          day: params.day,
          subjectId: params.subjectId,
          durationSec: validation.durationSec,
          studentId: params.studentId,
          classroomId: params.classroomId,
          surahId: params.subjectId === 'quran' ? '2' : undefined,
          ayahNumber:
            params.subjectId === 'quran'
              ? params.day <= 5
                ? 285
                : 286
              : undefined,
          mimeType: validation.normalizedMime,
        });

        if (!res.uploaded || !res.recording?.hasRecording) {
          throw new RecordingServiceError(
            'INCOMPLETE_UPLOAD_RESPONSE',
            'لم يؤكد الخادم حفظ التسجيل الصوتي، يمكنك إعادة المحاولة.'
          );
        }

        if (params.confirmMetadataSaved || deps.confirmMetadataSaved) {
          const confirmed = await (
            params.confirmMetadataSaved
              ? params.confirmMetadataSaved(res.recording.sha256)
              : deps.confirmMetadataSaved!({
                  studentId: params.studentId,
                  day: params.day,
                  subjectId: params.subjectId,
                  sha256: res.recording.sha256,
                })
          ).catch(() => false);
          if (!confirmed) {
            throw new RecordingServiceError(
              'FIRESTORE_CONFIRMATION_FAILED',
              'رُفع الملف لكن تعذر تأكيد حفظ بياناته في Firestore بعد. احتفظنا بالتسجيل لإعادة المحاولة.'
            );
          }
        }

        // Invalidate any stale signed playback URLs for this submission
        const prefixWithId = `${params.studentId}_${params.day}_${params.subjectId}`;
        const prefixSelf = `self_${params.day}_${params.subjectId}`;
        for (const cachedKey of Array.from(signedUrlCache.keys())) {
          if (
            cachedKey.startsWith(prefixWithId) ||
            cachedKey.startsWith(prefixSelf)
          ) {
            signedUrlCache.delete(cachedKey);
          }
        }

        // Local Blob is released ONLY after upload AND Firestore confirmation succeed
        this.clearPendingRecording(
          params.studentId,
          params.day,
          params.subjectId
        );
        return res;
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'فشل رفع التسجيل الصوتي. تم الاحتفاظ بالتسجيل لإعادة المحاولة.';
        this.updatePendingRecordingStatus(
          params.studentId,
          params.day,
          params.subjectId,
          'failed',
          msg
        );
        throw err;
      }
    },

    /**
     * Fetches a short-lived signed playback URL in memory.
     * Automatically refreshes if expired or when forceRefresh is true.
     */
    async getFreshSignedUrl(params: {
      studentId?: string;
      day: number;
      subjectId: RecordingSubjectId;
      attemptNumber?: number;
      expiresInSeconds?: number;
      forceRefresh?: boolean;
    }): Promise<RecordingSignedUrlResponse> {
      const cacheKey = buildPlaybackCacheKey(params);
      const cached = signedUrlCache.get(cacheKey);
      const currentNow = nowFn();

      if (!params.forceRefresh && cached && currentNow < cached.expiresAtMs) {
        return {
          signedUrl: cached.signedUrl,
          expiresInSeconds: cached.expiresInSeconds,
          attemptNumber: params.attemptNumber,
          mimeType: cached.mimeType,
          sizeBytes: cached.sizeBytes,
          durationSec: cached.durationSec,
        };
      }

      const res = await doGetSignedUrl({
        studentId: params.studentId,
        day: params.day,
        subjectId: params.subjectId,
        attemptNumber: params.attemptNumber,
        expiresInSeconds: params.expiresInSeconds,
      });

      const safetyBufferMs = 10_000;
      const ttlMs = Math.max(5_000, res.expiresInSeconds * 1000 - safetyBufferMs);
      signedUrlCache.set(cacheKey, {
        signedUrl: res.signedUrl,
        expiresInSeconds: res.expiresInSeconds,
        expiresAtMs: nowFn() + ttlMs,
        mimeType: res.mimeType,
        sizeBytes: res.sizeBytes,
        durationSec: res.durationSec,
      });

      return res;
    },

    getPlaybackState(): CloudPlaybackState {
      return { ...playbackState };
    },

    subscribePlaybackState(
      listener: (state: CloudPlaybackState) => void
    ): () => void {
      playbackListeners.add(listener);
      return () => {
        playbackListeners.delete(listener);
      };
    },

    async playCloudRecording(params: {
      studentId?: string;
      day: number;
      subjectId: RecordingSubjectId;
      attemptNumber?: number;
    }): Promise<void> {
      const playbackKey = buildPlaybackCacheKey(params);
      const token = ++activePlaybackToken;

      doStopForegroundAudio();
      disposeActiveAudio();
      emitPlaybackState({ status: 'loading', key: playbackKey });

      const attemptPlay = async (forceRefresh: boolean): Promise<void> => {
        const res = await this.getFreshSignedUrl({
          studentId: params.studentId,
          day: params.day,
          subjectId: params.subjectId,
          attemptNumber: params.attemptNumber,
          forceRefresh,
        });

        if (token !== activePlaybackToken) {
          return;
        }

        if (typeof Audio === 'undefined' && !deps.createAudioElement) {
          throw new RecordingServiceError(
            'AUDIO_UNSUPPORTED',
            'تشغيل الصوت غير مدعوم في هذا المتصفح.'
          );
        }

        const audio = doCreateAudio(res.signedUrl);
        activeAudio = audio;

        await new Promise<void>((resolve, reject) => {
          let settled = false;
          let retried = forceRefresh;
          settleActivePlayback = () => {
            if (settled) return;
            settled = true;
            resolve();
          };

          audio.onended = () => {
            if (settled) return;
            settled = true;
            settleActivePlayback = null;
            if (token === activePlaybackToken) {
              disposeActiveAudio();
              emitPlaybackState({ status: 'idle', key: playbackKey });
            }
            resolve();
          };

          audio.onerror = async () => {
            if (settled) return;
            if (!retried && token === activePlaybackToken) {
              retried = true;
              settled = true;
              settleActivePlayback = null;
              disposeActiveAudio();
              signedUrlCache.delete(playbackKey);
              try {
                await attemptPlay(true);
                resolve();
              } catch (retryErr) {
                reject(retryErr);
              }
              return;
            }
            settled = true;
            settleActivePlayback = null;
            if (token === activePlaybackToken) {
              disposeActiveAudio();
              emitPlaybackState({
                status: 'error',
                key: playbackKey,
                error: 'تعذّر تشغيل التسجيل الصوتي السحابي.',
              });
            }
            reject(
              new RecordingServiceError(
                'PLAYBACK_ERROR',
                'تعذّر تشغيل التسجيل الصوتي السحابي.'
              )
            );
          };

          try {
            emitPlaybackState({ status: 'playing', key: playbackKey });
            const p = audio.play();
            if (p && typeof p.then === 'function') {
              p.then(() => {
                // playback started cleanly
              }).catch((playErr) => {
                if (settled) return;
                settled = true;
                settleActivePlayback = null;
                if (token === activePlaybackToken) {
                  disposeActiveAudio();
                  const msg =
                    playErr instanceof Error && playErr.name === 'NotAllowedError'
                      ? 'يرجى الضغط مجددًا لتشغيل التسجيل الصوتي.'
                      : 'تعذّر بدء تشغيل التسجيل الصوتي.';
                  emitPlaybackState({
                    status: 'error',
                    key: playbackKey,
                    error: msg,
                  });
                }
                reject(
                  new RecordingServiceError(
                    'PLAYBACK_START_ERROR',
                    'تعذّر بدء تشغيل التسجيل الصوتي.'
                  )
                );
              });
            }
          } catch (syncErr) {
            settled = true;
            settleActivePlayback = null;
            disposeActiveAudio();
            reject(syncErr);
          }
        });
      };

      try {
        await attemptPlay(false);
      } catch (err) {
        if (token === activePlaybackToken && playbackState.status !== 'error') {
          emitPlaybackState({
            status: 'error',
            key: playbackKey,
            error:
              err instanceof Error && err.message
                ? err.message
                : 'تعذر تحميل رابط الاستماع للتسجيل.',
          });
        }
        throw err;
      }
    },

    stopPlayback(): void {
      activePlaybackToken++;
      disposeActiveAudio();
      if (playbackState.status !== 'idle') {
        emitPlaybackState({ status: 'idle', key: playbackState.key });
      }
    },

    clearSessionResources(): void {
      this.stopPlayback();
      signedUrlCache.clear();
      pendingRecordings.forEach((entry) => {
        doRevokeObjectUrl(entry.previewUrl);
      });
      pendingRecordings.clear();
    },
  };
}

export const recordingService = createRecordingService();
