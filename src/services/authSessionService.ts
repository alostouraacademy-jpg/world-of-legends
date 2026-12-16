import {
  onAuthStateChanged,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
  type IdTokenResult,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import { doc, getDoc, type Firestore } from 'firebase/firestore';
import {
  AvatarConfig,
  ClassroomId,
  DailyTasksMap,
  StaffAccount,
  StudentRecord,
  SubjectId,
} from '../types/academy';
import { apiClient, ApiClientError } from './apiClient';
import {
  FirebaseClientConfigError,
  getFirebaseAuth,
  getFirebaseClientConfigStatus,
  getFirebaseDb,
} from './firebaseClient';

export type LoginPortalRole = 'student' | 'teacher' | 'supervisor';

export type AuthenticatedSession =
  | { role: 'student'; uid: string; student: StudentRecord }
  | { role: 'teacher'; uid: string; staff: StaffAccount }
  | { role: 'supervisor'; uid: string; staff: StaffAccount };

export type AuthSessionState =
  | { status: 'loading' }
  | { status: 'authenticated'; session: AuthenticatedSession }
  | { status: 'unauthenticated'; error?: string }
  | { status: 'config_error'; error: string };

export class AuthSessionError extends Error {
  public readonly code: string;
  public readonly retryAfterSec?: number;

  constructor(code: string, message: string, retryAfterSec?: number) {
    super(message);
    this.name = 'AuthSessionError';
    this.code = code;
    this.retryAfterSec = retryAfterSec;
  }
}

const VALID_CLASSROOMS: ReadonlySet<ClassroomId> = new Set([
  'honey',
  'ocean',
  'fun',
  'train',
]);

const VALID_SUBJECTS: ReadonlySet<SubjectId> = new Set([
  'english',
  'noor',
  'quran',
  'math',
  'spelling',
]);

const ALL_CLASSROOMS: ClassroomId[] = ['honey', 'ocean', 'fun', 'train'];
const ALL_SUBJECTS: SubjectId[] = ['english', 'noor', 'quran', 'math', 'spelling'];
const LEGACY_SESSION_STORAGE_KEY = 'wol_academy_session_v1';

const DEFAULT_AVATAR: AvatarConfig = {
  gender: 'boy',
  outfitColor: '#2563EB',
  hairColor: '#27272A',
  headwearColor: '#F59E0B',
  backpackColor: '#F97316',
};

export function createEmptyDaysMap(): Record<number, DailyTasksMap> {
  const days: Record<number, DailyTasksMap> = {};
  for (let day = 1; day <= 10; day++) {
    days[day] = {
      english: { status: 'not_started' },
      noor: { status: 'not_started' },
      quran: { status: 'not_started' },
      math: { status: 'not_started' },
      spelling: { status: 'not_started' },
    };
  }
  return days;
}

function sanitizeAvatar(raw: unknown): AvatarConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_AVATAR };
  }
  const av = raw as Record<string, unknown>;
  const isHex = (v: unknown): v is string =>
    typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v);

  return {
    gender: av.gender === 'girl' ? 'girl' : 'boy',
    outfitColor: isHex(av.outfitColor) ? av.outfitColor : DEFAULT_AVATAR.outfitColor,
    hairColor: isHex(av.hairColor) ? av.hairColor : DEFAULT_AVATAR.hairColor,
    headwearColor: isHex(av.headwearColor)
      ? av.headwearColor
      : DEFAULT_AVATAR.headwearColor,
    backpackColor: isHex(av.backpackColor)
      ? av.backpackColor
      : DEFAULT_AVATAR.backpackColor,
  };
}

function filterValidClassrooms(raw: unknown): ClassroomId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<ClassroomId>();
  for (const item of raw) {
    if (typeof item === 'string' && VALID_CLASSROOMS.has(item as ClassroomId)) {
      seen.add(item as ClassroomId);
    }
  }
  return Array.from(seen);
}

function filterValidSubjects(raw: unknown): SubjectId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<SubjectId>();
  for (const item of raw) {
    if (typeof item === 'string' && VALID_SUBJECTS.has(item as SubjectId)) {
      seen.add(item as SubjectId);
    }
  }
  return Array.from(seen);
}

function clearLegacySessionMarkerOnly(): void {
  if (typeof window === 'undefined' || !('localStorage' in window)) return;
  try {
    window.localStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage access errors cleanly
  }
}

function mapFirebaseAuthErrorMessage(err: unknown): AuthSessionError {
  if (err instanceof AuthSessionError) return err;
  if (err instanceof FirebaseClientConfigError) {
    return new AuthSessionError('CONFIG_ERROR', err.message);
  }
  if (
    err instanceof ApiClientError ||
    (err instanceof Error && err.name === 'ApiClientError' && 'code' in err)
  ) {
    const apiErr = err as ApiClientError;
    return new AuthSessionError(
      apiErr.code,
      apiErr.message,
      apiErr.retryAfterSec
    );
  }

  const fbCode =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';

  switch (fbCode) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return new AuthSessionError(
        'INVALID_CREDENTIALS',
        'البريد الإلكتروني أو كلمة المرور غير صحيحة.'
      );
    case 'auth/user-disabled':
      return new AuthSessionError(
        'ACCOUNT_DISABLED',
        'تم تعطيل هذا الحساب. يرجى التواصل مع المشرفة العامة.'
      );
    case 'auth/too-many-requests':
      return new AuthSessionError(
        'RATE_LIMITED',
        'تم إيقاف المحاولات مؤقتًا بسبب كثرة الإدخالات الخاطئة. يرجى المحاولة لاحقًا.'
      );
    case 'auth/network-request-failed':
      return new AuthSessionError(
        'NETWORK_ERROR',
        'تعذر الاتصال بخدمة المصادقة. تحقق من اتصال الإنترنت ثم أعد المحاولة.'
      );
    case 'permission-denied':
      return new AuthSessionError(
        'PERMISSION_DENIED',
        'ليس لديك صلاحية للوصول إلى بيانات هذا الحساب.'
      );
    default:
      return new AuthSessionError(
        'AUTH_FAILED',
        'تعذر إتمام تسجيل الدخول. يرجى التحقق من البيانات والمحاولة مرة أخرى.'
      );
  }
}

export interface AuthSessionDeps {
  getAuth?: () => Auth;
  getDb?: () => Firestore;
  loginStudentWithPin?: (payload: { studentId: string; pin: string }) => Promise<{
    customToken: string;
    student: { id: string; name: string; classroomId: ClassroomId };
  }>;
  signInWithCustomToken?: typeof signInWithCustomToken;
  signInWithEmailAndPassword?: typeof signInWithEmailAndPassword;
  signOut?: typeof signOut;
  onAuthStateChanged?: typeof onAuthStateChanged;
  getDoc?: typeof getDoc;
  doc?: typeof doc;
  isConfigured?: () => { configured: boolean; error?: string };
}

export function createAuthSessionService(deps: AuthSessionDeps = {}) {
  const resolveAuth = deps.getAuth ?? getFirebaseAuth;
  const resolveDb = deps.getDb ?? getFirebaseDb;
  const loginStudentApi =
    deps.loginStudentWithPin ?? ((payload) => apiClient.loginStudentWithPin(payload));
  const doSignInCustomToken = deps.signInWithCustomToken ?? signInWithCustomToken;
  const doSignInEmailPassword =
    deps.signInWithEmailAndPassword ?? signInWithEmailAndPassword;
  const doSignOut = deps.signOut ?? signOut;
  const doOnAuthStateChanged = deps.onAuthStateChanged ?? onAuthStateChanged;
  const doGetDoc = deps.getDoc ?? getDoc;
  const doDoc = deps.doc ?? doc;
  const checkConfigured =
    deps.isConfigured ??
    (() => {
      const status = getFirebaseClientConfigStatus();
      if (status.configured) return { configured: true };
      return {
        configured: false,
        error: `إعدادات Firebase للواجهة غير مكتملة (${status.missingKeys.join(', ')}).`,
      };
    });

  async function safeForceSignOut(auth: Auth): Promise<void> {
    try {
      await doSignOut(auth);
    } catch {
      // Ignore signOut errors during cleanup
    }
    clearLegacySessionMarkerOnly();
  }

  async function resolveAuthenticatedUser(
    user: User,
    options?: { expectedRole?: LoginPortalRole; forceTokenRefresh?: boolean }
  ): Promise<AuthenticatedSession> {
    const db = resolveDb();
    const tokenResult: IdTokenResult = await user.getIdTokenResult(
      Boolean(options?.forceTokenRefresh)
    );
    const claims = tokenResult.claims as Record<string, unknown>;
    const claimRole = claims.role;

    if (
      claimRole !== 'student' &&
      claimRole !== 'teacher' &&
      claimRole !== 'supervisor'
    ) {
      throw new AuthSessionError(
        'INVALID_ROLE',
        'حساب المستخدم لا يملك صلاحية معتمدة في الأكاديمية.'
      );
    }

    if (options?.expectedRole && claimRole !== options.expectedRole) {
      const portalNames: Record<LoginPortalRole, string> = {
        student: 'بوابة الطفل',
        teacher: 'بوابة المعلمات',
        supervisor: 'بوابة المشرفة العامة',
      };
      throw new AuthSessionError(
        'ROLE_PORTAL_MISMATCH',
        `هذا الحساب غير مخصص للدخول عبر ${portalNames[options.expectedRole]}.`
      );
    }

    const userRef = doDoc(db, 'users', user.uid);
    const userSnap = await doGetDoc(userRef);
    const userData = userSnap.exists()
      ? (userSnap.data() as Record<string, unknown>)
      : undefined;

    if (!userData || userData.active !== true) {
      throw new AuthSessionError(
        'ACCOUNT_INACTIVE',
        'هذا الحساب غير مفعل حاليًا. يرجى مراجعة المشرفة العامة.'
      );
    }

    if (userData.role !== claimRole) {
      throw new AuthSessionError(
        'ROLE_MISMATCH',
        'تعارض في صلاحيات الحساب بين التوكن وسجل المستخدم.'
      );
    }

    if (claimRole === 'student') {
      const claimStudentId =
        typeof claims.studentId === 'string' ? claims.studentId.trim() : '';
      const claimClassroomId =
        typeof claims.classroomId === 'string' ? claims.classroomId.trim() : '';

      if (
        !/^[0-9]{4,8}$/.test(claimStudentId) ||
        !VALID_CLASSROOMS.has(claimClassroomId as ClassroomId)
      ) {
        throw new AuthSessionError(
          'INVALID_STUDENT_CLAIMS',
          'بيانات الطالب في رمز الدخول غير مكتملة.'
        );
      }

      if (
        userData.studentId !== claimStudentId ||
        userData.classroomId !== claimClassroomId
      ) {
        throw new AuthSessionError(
          'STUDENT_RECORD_MISMATCH',
          'بيانات حساب الطالب غير مطابقة لسجل الصلاحيات.'
        );
      }

      // Strictly read ONLY the authenticated student's own document.
      const studentRef = doDoc(db, 'students', claimStudentId);
      const studentSnap = await doGetDoc(studentRef);
      if (!studentSnap.exists()) {
        throw new AuthSessionError(
          'STUDENT_NOT_FOUND',
          'لم يتم العثور على ملف الطالب.'
        );
      }

      const studentData = studentSnap.data() as Record<string, unknown>;
      if (
        studentData.id !== claimStudentId ||
        studentData.authUid !== user.uid ||
        studentData.classroomId !== claimClassroomId
      ) {
        throw new AuthSessionError(
          'STUDENT_OWNERSHIP_MISMATCH',
          'بيانات ملف الطالب غير مطابقة لهوية الجلسة الحالية.'
        );
      }

      const stars =
        typeof studentData.stars === 'number' &&
        Number.isInteger(studentData.stars) &&
        studentData.stars >= 0
          ? studentData.stars
          : 0;
      const badges = Array.isArray(studentData.badges)
        ? studentData.badges.filter((b): b is string => typeof b === 'string')
        : [];
      const currentDay =
        typeof studentData.currentDay === 'number' &&
        Number.isInteger(studentData.currentDay) &&
        studentData.currentDay >= 1 &&
        studentData.currentDay <= 10
          ? studentData.currentDay
          : 1;

      const studentRecord: StudentRecord = {
        id: claimStudentId,
        authUid: user.uid,
        name:
          typeof studentData.name === 'string' && studentData.name.trim()
            ? studentData.name.trim()
            : `طالب #${claimStudentId}`,
        classroomId: claimClassroomId as ClassroomId,
        avatar: sanitizeAvatar(studentData.avatar),
        stars,
        badges,
        currentDay,
        days: createEmptyDaysMap(),
      };

      return {
        role: 'student',
        uid: user.uid,
        student: studentRecord,
      };
    }

    // Teacher or Supervisor verification aligned with authGuard.ts & firestore.rules
    const claimStaffId =
      typeof claims.staffId === 'string' ? claims.staffId.trim() : '';
    const claimVersion = claims.claimsVersion;

    if (
      !claimStaffId ||
      typeof claimVersion !== 'number' ||
      !Number.isInteger(claimVersion)
    ) {
      throw new AuthSessionError(
        'INVALID_STAFF_CLAIMS',
        'بيانات صلاحية الكادر التعليمي غير مكتملة.'
      );
    }

    if (
      userData.staffId !== claimStaffId ||
      userData.claimsVersion !== claimVersion
    ) {
      throw new AuthSessionError(
        'CLAIMS_VERSION_MISMATCH',
        'تم تحديث صلاحيات الحساب أو انتهت الجلسة، يرجى إعادة تسجيل الدخول.'
      );
    }

    const displayName =
      typeof userData.name === 'string' && userData.name.trim()
        ? userData.name.trim()
        : typeof user.displayName === 'string' && user.displayName.trim()
        ? user.displayName.trim()
        : claimStaffId;

    if (claimRole === 'teacher') {
      const claimClassrooms = filterValidClassrooms(claims.classrooms);
      const docClassrooms = filterValidClassrooms(userData.classrooms);
      const allowedClassrooms = claimClassrooms.filter((c) =>
        docClassrooms.includes(c)
      );

      const claimSubjects = filterValidSubjects(claims.subjects);
      const docSubjects = filterValidSubjects(userData.subjects);
      const allowedSubjects = claimSubjects.filter((s) =>
        docSubjects.includes(s)
      );

      if (allowedClassrooms.length === 0 || allowedSubjects.length === 0) {
        throw new AuthSessionError(
          'TEACHER_SCOPE_EMPTY',
          'لا توجد فصول أو مواد صالحة مسندة إلى هذا الحساب.'
        );
      }

      const staff: StaffAccount = {
        id: claimStaffId,
        uid: user.uid,
        email: user.email ?? undefined,
        name: displayName,
        title:
          typeof userData.title === 'string' && userData.title.trim()
            ? userData.title.trim()
            : 'معلمة معتمدة',
        role: 'teacher',
        subjects: allowedSubjects,
        classrooms: allowedClassrooms,
        claimsVersion: claimVersion,
      };

      return {
        role: 'teacher',
        uid: user.uid,
        staff,
      };
    }

    // Supervisor retains full access across all 4 classrooms and 4 subjects
    const supervisorStaff: StaffAccount = {
      id: claimStaffId,
      uid: user.uid,
      email: user.email ?? undefined,
      name: displayName,
      title:
        typeof userData.title === 'string' && userData.title.trim()
          ? userData.title.trim()
          : 'المشرفة العامة — صلاحيات كاملة',
      role: 'supervisor',
      subjects: [...ALL_SUBJECTS],
      classrooms: [...ALL_CLASSROOMS],
      claimsVersion: claimVersion,
    };

    return {
      role: 'supervisor',
      uid: user.uid,
      staff: supervisorStaff,
    };
  }

  let activeSignInPromise: Promise<unknown> | null = null;

  async function runSerializedSignIn<T>(fn: () => Promise<T>): Promise<T> {
    const promise = fn();
    activeSignInPromise = promise;
    try {
      return await promise;
    } finally {
      if (activeSignInPromise === promise) {
        activeSignInPromise = null;
      }
    }
  }

  return {
    async signInStudent(
      studentId: string,
      pin: string
    ): Promise<AuthenticatedSession> {
      const cleanId = studentId.trim();
      const cleanPin = pin.trim();

      if (!/^[0-9]{4,8}$/.test(cleanId)) {
        throw new AuthSessionError(
          'INVALID_INPUT',
          'يرجى إدخال رقم طالب صحيح (من ٤ إلى ٨ أرقام).'
        );
      }
      if (!/^\d{4}$/.test(cleanPin)) {
        throw new AuthSessionError(
          'INVALID_INPUT',
          'الرمز السري يجب أن يتكوّن من ٤ أرقام.'
        );
      }

      return runSerializedSignIn(async () => {
        const auth = resolveAuth();
        try {
          const loginRes = await loginStudentApi({
            studentId: cleanId,
            pin: cleanPin,
          });
          const credential = await doSignInCustomToken(auth, loginRes.customToken);
          const session = await resolveAuthenticatedUser(credential.user, {
            expectedRole: 'student',
            forceTokenRefresh: true,
          });
          clearLegacySessionMarkerOnly();
          return session;
        } catch (err) {
          if (auth.currentUser) {
            await safeForceSignOut(auth);
          }
          throw mapFirebaseAuthErrorMessage(err);
        }
      });
    },

    async signInStaff(
      portalRole: 'teacher' | 'supervisor',
      email: string,
      password: string
    ): Promise<AuthenticatedSession> {
      const cleanEmail = email.trim();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        throw new AuthSessionError(
          'INVALID_INPUT',
          'يرجى إدخال بريد إلكتروني صحيح.'
        );
      }
      if (!password) {
        throw new AuthSessionError(
          'INVALID_INPUT',
          'يرجى إدخال كلمة المرور.'
        );
      }

      return runSerializedSignIn(async () => {
        const auth = resolveAuth();
        try {
          const credential = await doSignInEmailPassword(
            auth,
            cleanEmail,
            password
          );
          const session = await resolveAuthenticatedUser(credential.user, {
            expectedRole: portalRole,
            forceTokenRefresh: true,
          });
          clearLegacySessionMarkerOnly();
          return session;
        } catch (err) {
          if (auth.currentUser) {
            await safeForceSignOut(auth);
          }
          throw mapFirebaseAuthErrorMessage(err);
        }
      });
    },

    async logoutSession(): Promise<void> {
      clearLegacySessionMarkerOnly();
      const cfg = checkConfigured();
      if (!cfg.configured) {
        return;
      }
      const auth = resolveAuth();
      await doSignOut(auth);
    },

    subscribeToAuthSession(
      onStateChange: (state: AuthSessionState) => void
    ): Unsubscribe {
      const cfg = checkConfigured();
      if (!cfg.configured) {
        onStateChange({
          status: 'config_error',
          error:
            cfg.error ||
            'إعدادات Firebase غير مهيأة بعد لتشغيل تسجيل الدخول الحقيقي.',
        });
        return () => undefined;
      }

      let auth: Auth;
      try {
        auth = resolveAuth();
      } catch (err) {
        const mapped = mapFirebaseAuthErrorMessage(err);
        onStateChange({
          status: 'config_error',
          error: mapped.message,
        });
        return () => undefined;
      }

      let seq = 0;
      let disposed = false;

      const unsubscribe = doOnAuthStateChanged(auth, async (user) => {
        const currentSeq = ++seq;
        if (activeSignInPromise) {
          await activeSignInPromise.catch(() => undefined);
          if (disposed || seq !== currentSeq) {
            return;
          }
          user = auth.currentUser;
        }

        if (!user) {
          if (!disposed && seq === currentSeq) {
            onStateChange({ status: 'unauthenticated' });
          }
          return;
        }

        try {
          const session = await resolveAuthenticatedUser(user, {
            forceTokenRefresh: false,
          });
          if (!disposed && seq === currentSeq) {
            onStateChange({ status: 'authenticated', session });
          }
        } catch (err) {
          await safeForceSignOut(auth);
          if (!disposed && seq === currentSeq) {
            const mapped = mapFirebaseAuthErrorMessage(err);
            onStateChange({
              status: 'unauthenticated',
              error: mapped.message,
            });
          }
        }
      });

      return () => {
        disposed = true;
        unsubscribe();
      };
    },

    resolveAuthenticatedUser,
  };
}

export const authSessionService = createAuthSessionService();
