import {
  generateInitialStudents,
  STAFF_ACCOUNTS,
  SUBJECTS,
} from '../data/academyData';
import {
  AvatarConfig,
  StaffAccount,
  StudentRecord,
  SubjectId,
  TaskStatus,
  UserSession,
} from '../types/academy';

const STORAGE_KEY_STUDENTS = 'wol_academy_students_v1';
const STORAGE_KEY_SESSION = 'wol_academy_session_v1';

export interface StorageWriteResult {
  ok: boolean;
  error?: string;
}

export interface StudentMutationResult {
  students: StudentRecord[];
  saved: boolean;
  error?: string;
}

function getStorageErrorMessage(err: unknown): string {
  const isQuotaError =
    err instanceof DOMException &&
    (err.name === 'QuotaExceededError' ||
      err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err.code === 22 ||
      err.code === 1014);

  if (isQuotaError) {
    return 'مساحة التخزين المحلية في المتصفح ممتلئة؛ تعذر حفظ التعديل أو التسجيل الصوتي الأخير. يرجى تقليل التسجيلات الصوتية أو تفريغ مساحة المتصفح.';
  }
  return 'تعذر حفظ البيانات في التخزين المحلي للمتصفح. قد لا تُحفظ التغييرات بعد تحديث الصفحة.';
}

export function loadStudents(): StudentRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_STUDENTS);
    if (raw) {
      const parsed = JSON.parse(raw) as StudentRecord[];
      if (Array.isArray(parsed) && parsed.length === 122) {
        return parsed;
      }
    }
  } catch {
    // Fallback to initial deterministic roster if stored JSON is corrupted
  }
  const initial = generateInitialStudents();
  saveStudents(initial);
  return initial;
}

export function saveStudents(students: StudentRecord[]): StorageWriteResult {
  try {
    localStorage.setItem(STORAGE_KEY_STUDENTS, JSON.stringify(students));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: getStorageErrorMessage(err),
    };
  }
}

export function resetAllDemoData(): StudentMutationResult {
  const initial = generateInitialStudents();
  const res = saveStudents(initial);
  return {
    students: initial,
    saved: res.ok,
    error: res.error,
  };
}

export function loadSession(): UserSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SESSION);
    if (!raw) return null;
    return JSON.parse(raw) as UserSession;
  } catch {
    return null;
  }
}

export function saveSession(session: UserSession | null): StorageWriteResult {
  try {
    if (!session) {
      localStorage.removeItem(STORAGE_KEY_SESSION);
    } else {
      localStorage.setItem(STORAGE_KEY_SESSION, JSON.stringify(session));
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: getStorageErrorMessage(err),
    };
  }
}

export function authenticateStudent(
  students: StudentRecord[],
  studentId: string,
  pin: string
): StudentRecord | null {
  const cleanId = studentId.trim();
  const cleanPin = pin.trim();
  const found = students.find((s) => s.id === cleanId);
  if (!found) return null;
  if (found.pin !== cleanPin) return null;
  return found;
}

export function authenticateStaff(
  staffId: string,
  pin: string
): StaffAccount | null {
  const found = STAFF_ACCOUNTS.find((s) => s.id === staffId);
  if (!found) return null;
  if (found.pin !== pin.trim()) return null;
  return found;
}

export function updateStudentAvatar(
  students: StudentRecord[],
  studentId: string,
  avatar: AvatarConfig
): StudentMutationResult {
  const updated = students.map((s) =>
    s.id === studentId ? { ...s, avatar } : s
  );
  const res = saveStudents(updated);
  return {
    students: updated,
    saved: res.ok,
    error: res.error,
  };
}

export function updateStudentDay(
  students: StudentRecord[],
  studentId: string,
  day: number
): StudentMutationResult {
  const clamped = Math.max(1, Math.min(10, day));
  const updated = students.map((s) =>
    s.id === studentId ? { ...s, currentDay: clamped } : s
  );
  const res = saveStudents(updated);
  return {
    students: updated,
    saved: res.ok,
    error: res.error,
  };
}

export function updateStudentTask(
  students: StudentRecord[],
  studentId: string,
  day: number,
  subjectId: SubjectId,
  status: TaskStatus,
  extras?: {
    teacherNote?: string;
    reviewedBy?: string;
    recordingDataUrl?: string;
    score?: number;
  }
): StudentMutationResult {
  const updated = students.map((student) => {
    if (student.id !== studentId) return student;

    const currentDayTasks = student.days[day] || {
      english: { status: 'not_started' },
      noor: { status: 'not_started' },
      quran: { status: 'not_started' },
      math: { status: 'not_started' },
    };

    const prevTask = currentDayTasks[subjectId];
    const wasApproved =
      prevTask.status === 'auto_approved' ||
      prevTask.status === 'teacher_approved';
    const nowApproved =
      status === 'auto_approved' || status === 'teacher_approved';

    let starsDelta = 0;
    if (!wasApproved && nowApproved) {
      starsDelta = 2;
    } else if (!wasApproved && status === 'pending_review' && prevTask.status === 'not_started') {
      starsDelta = 1;
    }

    const nextBadges = [...student.badges];
    const subjectName = SUBJECTS[subjectId].name;
    if (nowApproved && subjectId === 'english' && !nextBadges.includes('نجم الإنجليزية')) {
      nextBadges.push('نجم الإنجليزية');
    }
    if (nowApproved && subjectId === 'math' && !nextBadges.includes('عبقري الأرقام')) {
      nextBadges.push('عبقري الأرقام');
    }
    if (nowApproved && subjectId === 'noor' && !nextBadges.includes('قارئ نور البيان')) {
      nextBadges.push('قارئ نور البيان');
    }
    if (nowApproved && subjectId === 'quran' && !nextBadges.includes('حافظ النور')) {
      nextBadges.push('حافظ النور');
    }
    void subjectName;

    return {
      ...student,
      stars: student.stars + starsDelta,
      badges: nextBadges,
      days: {
        ...student.days,
        [day]: {
          ...currentDayTasks,
          [subjectId]: {
            ...prevTask,
            status,
            updatedAt: new Date().toISOString(),
            ...extras,
          },
        },
      },
    };
  });

  const res = saveStudents(updated);
  return {
    students: updated,
    saved: res.ok,
    error: res.error,
  };
}
