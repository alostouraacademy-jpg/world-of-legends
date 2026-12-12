import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Loader2,
  LogOut,
  RotateCcw,
  Search,
  ShieldCheck,
  Square,
  Volume2,
} from 'lucide-react';
import {
  CLASSROOMS,
  CLASSROOM_LIST,
  SUBJECTS,
  SUBJECT_LIST,
  getStatusLabel,
  toArabicDigits,
} from '../data/academyData';
import {
  type CloudPlaybackState,
  formatRecordingSizeMb,
  recordingService,
} from '../services/recordingService';
import {
  computeClassroomReportSummary,
  computeTeacherPerformanceSummary,
  extractSubmissionReviewHistory,
} from '../services/staffFirestoreService';
import {
  ClassroomId,
  StaffAccount,
  StaffSessionReviewEvent,
  StudentRecord,
  SubjectId,
  TaskStatus,
  TeacherUserSummary,
} from '../types/academy';
import { StudentDetailModal } from './StudentDetailModal';

interface SupervisorDashboardProps {
  supervisor: StaffAccount;
  students: StudentRecord[];
  teachers: TeacherUserSummary[];
  syncReady: boolean;
  syncError?: string | null;
  sessionReviewEvents: StaffSessionReviewEvent[];
  onReviewTask: (
    student: StudentRecord,
    day: number,
    subjectId: SubjectId,
    decision: 'approve' | 'return_for_review',
    note?: string
  ) => Promise<void>;
  onLogout: () => void;
}

function escapeCsvCell(raw: string | number): string {
  const str = String(raw ?? '');
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

function formatShortTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('ar-SA', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

const ALL_SUBJECT_IDS: SubjectId[] = ['english', 'noor', 'quran', 'math'];

export const SupervisorDashboard: React.FC<SupervisorDashboardProps> = ({
  supervisor,
  students,
  teachers,
  syncReady,
  syncError,
  sessionReviewEvents,
  onReviewTask,
  onLogout,
}) => {
  const [selectedDay, setSelectedDay] = useState(1);
  const [classroomFilter, setClassroomFilter] = useState<ClassroomId | 'all'>(
    'all'
  );
  const [subjectFilter, setSubjectFilter] = useState<SubjectId>('quran');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<
    'students' | 'teachers' | 'reports' | 'audit'
  >('students');
  const [auditClassroomFilter, setAuditClassroomFilter] = useState<
    ClassroomId | 'all'
  >('all');
  const [auditSubjectFilter, setAuditSubjectFilter] = useState<
    SubjectId | 'all'
  >('all');
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [submittingKey, setSubmittingKey] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [detailStudentId, setDetailStudentId] = useState<string | null>(null);
  const [playbackState, setPlaybackState] = useState<CloudPlaybackState>(() =>
    recordingService.getPlaybackState()
  );

  useEffect(() => {
    const unsubscribe = recordingService.subscribePlaybackState((next) => {
      setPlaybackState(next);
    });
    return () => {
      unsubscribe();
      recordingService.stopPlayback();
    };
  }, []);

  const isManualReviewSubject =
    subjectFilter === 'quran' || subjectFilter === 'noor';

  const summary = useMemo(() => {
    let totalTasks = 0;
    let completed = 0;
    let pending = 0;
    let recordingsCount = 0;
    for (const st of students) {
      const dayTasks = st.days[selectedDay];
      if (!dayTasks) continue;
      for (const subj of SUBJECT_LIST) {
        totalTasks++;
        const task = dayTasks[subj.id];
        const status = task?.status ?? 'not_started';
        if (status === 'auto_approved' || status === 'teacher_approved') {
          completed++;
        } else if (status === 'pending_review') {
          pending++;
        }
        if (task?.recording?.hasRecording) {
          recordingsCount++;
        }
      }
    }
    return {
      totalStudents: students.length,
      totalTasks,
      completed,
      pending,
      recordingsCount,
    };
  }, [students, selectedDay]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim();
    return students.filter((s) => {
      if (classroomFilter !== 'all' && s.classroomId !== classroomFilter) {
        return false;
      }
      if (q && !s.name.includes(q) && !s.id.includes(q)) {
        return false;
      }
      const status = s.days[selectedDay]?.[subjectFilter]?.status ?? 'not_started';
      if (statusFilter !== 'all' && status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [students, classroomFilter, searchQuery, selectedDay, subjectFilter, statusFilter]);

  const classroomReports = useMemo(
    () =>
      CLASSROOM_LIST.map((cls) =>
        computeClassroomReportSummary(cls.id, students, selectedDay)
      ),
    [students, selectedDay]
  );

  const teacherSummaries = useMemo(
    () =>
      teachers.map((t) =>
        computeTeacherPerformanceSummary(t, students, selectedDay)
      ),
    [teachers, students, selectedDay]
  );

  const auditHistory = useMemo(
    () =>
      extractSubmissionReviewHistory({
        students,
        allowedClassrooms:
          auditClassroomFilter === 'all'
            ? undefined
            : new Set([auditClassroomFilter]),
        allowedSubjects:
          auditSubjectFilter === 'all'
            ? undefined
            : new Set([auditSubjectFilter]),
      }),
    [students, auditClassroomFilter, auditSubjectFilter]
  );

  const detailStudent = useMemo(
    () => students.find((s) => s.id === detailStudentId) ?? null,
    [students, detailStudentId]
  );

  const handleTogglePlay = async (studentId: string) => {
    const playKey = `${studentId}_${selectedDay}_${subjectFilter}`;
    if (playbackState.status === 'playing' && playbackState.key === playKey) {
      recordingService.stopPlayback();
      return;
    }
    setActionFeedback(null);
    try {
      await recordingService.playCloudRecording({
        studentId,
        day: selectedDay,
        subjectId: subjectFilter as 'quran' | 'noor',
      });
    } catch {
      // playbackState listener displays error cleanly
    }
  };

  const handleSupervisorDecision = async (
    student: StudentRecord,
    decision: 'approve' | 'return_for_review'
  ) => {
    const noteKey = `${student.id}_${selectedDay}_${subjectFilter}`;
    const existingNote =
      student.days[selectedDay]?.[subjectFilter]?.teacherNote ?? '';
    const noteToSend = (notesMap[noteKey] ?? existingNote).trim();
    const rowKey = `${student.id}_${selectedDay}_${subjectFilter}_${decision}`;

    setActionFeedback(null);
    setSubmittingKey(rowKey);
    try {
      await onReviewTask(
        student,
        selectedDay,
        subjectFilter,
        decision,
        noteToSend || undefined
      );
      setActionFeedback({
        type: 'success',
        message:
          decision === 'approve'
            ? `تم الاعتماد الإشرافي لواجب ${student.name} في ${SUBJECTS[subjectFilter].name} (اليوم ${toArabicDigits(selectedDay)}).`
            : `تمت إعادة واجب ${student.name} للمراجعة مع حفظ الملاحظة.`,
      });
    } catch (err) {
      setActionFeedback({
        type: 'error',
        message:
          err instanceof Error && err.message
            ? err.message
            : 'تعذر تنفيذ المراجعة الإشرافية.',
      });
    } finally {
      setSubmittingKey(null);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'رقم الطالب',
      'اسم الطفل',
      'الفصل',
      'النجوم',
      'الأوسمة',
      'اليوم',
      'الإنجليزية',
      'نور البيان',
      'القرآن الكريم',
      'الحساب',
    ]
      .map(escapeCsvCell)
      .join(',');

    const rows = [header];
    for (const s of filteredStudents) {
      const d = s.days[selectedDay];
      rows.push(
        [
          s.id,
          s.name,
          CLASSROOMS[s.classroomId].name,
          s.stars,
          s.badges.length,
          selectedDay,
          getStatusLabel(d?.english?.status || 'not_started'),
          getStatusLabel(d?.noor?.status || 'not_started'),
          getStatusLabel(d?.quran?.status || 'not_started'),
          getStatusLabel(d?.math?.status || 'not_started'),
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    const blob = new Blob(['\uFEFF' + rows.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `world-of-legends-day-${selectedDay}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display truncate">
              لوحة الإشراف العام: {supervisor.name}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5 tabular-nums">
              <span>صلاحيات إشرافية كاملة</span>
              <span aria-hidden="true">·</span>
              <span>{toArabicDigits(students.length)} طفلًا</span>
              <span aria-hidden="true">·</span>
              <span>٤ فصول</span>
              <span aria-hidden="true">·</span>
              <span>{toArabicDigits(teachers.length)} معلمة</span>
              <span aria-hidden="true">·</span>
              <span>رحلة ١٠ أيام</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={!syncReady || filteredStudents.length === 0}
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            تصدير تقرير CSV
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            تسجيل الخروج
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {syncError && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-bold flex items-start gap-2.5"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{syncError}</span>
          </div>
        )}

        {actionFeedback && (
          <div
            role={actionFeedback.type === 'error' ? 'alert' : 'status'}
            className={`p-3.5 rounded-xl border text-sm font-bold flex items-start gap-2.5 ${
              actionFeedback.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            {actionFeedback.type === 'error' ? (
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <span>{actionFeedback.message}</span>
          </div>
        )}

        {!syncReady ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 flex items-center justify-center gap-3 text-slate-700 font-bold">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
            <span>
              جارٍ تحميل السجل السحابي للأكاديمية (الأطفال والمعلمات
              والواجبات)...
            </span>
          </div>
        ) : (
          <>
            {/* Global KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 rounded-2xl bg-white border border-slate-200">
                <div className="text-xs font-semibold text-slate-500">
                  إجمالي الأطفال في Firestore
                </div>
                <div className="text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">
                  {toArabicDigits(summary.totalStudents)}
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  عبر الفصول الأربعة
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-white border border-slate-200">
                <div className="text-xs font-semibold text-emerald-700">
                  واجبات معتمدة (اليوم {toArabicDigits(selectedDay)})
                </div>
                <div className="text-3xl font-extrabold text-emerald-600 mt-1 tabular-nums">
                  {toArabicDigits(summary.completed)} /{' '}
                  {toArabicDigits(summary.totalTasks)}
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-white border border-slate-200">
                <div className="text-xs font-semibold text-amber-700">
                  تنتظر المراجعة (اليوم {toArabicDigits(selectedDay)})
                </div>
                <div className="text-3xl font-extrabold text-amber-600 mt-1 tabular-nums">
                  {toArabicDigits(summary.pending)}
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-white border border-slate-200">
                <div className="text-xs font-semibold text-slate-500">
                  المعلمات المسجلات
                </div>
                <div className="text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">
                  {toArabicDigits(teachers.filter((t) => t.active).length)} /{' '}
                  {toArabicDigits(teachers.length)}
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  تسجيلات صوتية اليوم: {toArabicDigits(summary.recordingsCount)}
                </div>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
              <button
                type="button"
                onClick={() => setActiveTab('students')}
                className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'students'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                سجل الطلاب والواجبات ({toArabicDigits(students.length)})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('teachers')}
                className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'teachers'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                المعلمات وتوزيع المواد ({toArabicDigits(teachers.length)})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'reports'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                تقارير الفصول والأداء
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('audit')}
                className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'audit'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                سجل المراجعات والاعتمادات ({toArabicDigits(auditHistory.length)})
              </button>
            </div>

            {/* TAB 1: ALL STUDENTS */}
            {activeTab === 'students' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-wrap items-center gap-3">
                  <select
                    value={selectedDay}
                    onChange={(e) => setSelectedDay(Number(e.target.value))}
                    aria-label="اختيار اليوم"
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        اليوم {toArabicDigits(d)}
                      </option>
                    ))}
                  </select>

                  <select
                    value={classroomFilter}
                    onChange={(e) =>
                      setClassroomFilter(e.target.value as ClassroomId | 'all')
                    }
                    aria-label="تصفية حسب الفصل"
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    <option value="all">
                      كل الفصول ({toArabicDigits(students.length)})
                    </option>
                    {CLASSROOM_LIST.map((c) => {
                      const liveCount = students.filter(
                        (st) => st.classroomId === c.id
                      ).length;
                      return (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.grade} · {toArabicDigits(liveCount)})
                        </option>
                      );
                    })}
                  </select>

                  <select
                    value={subjectFilter}
                    onChange={(e) =>
                      setSubjectFilter(e.target.value as SubjectId)
                    }
                    aria-label="اختيار المادة"
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    {SUBJECT_LIST.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        مادة: {sub.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as TaskStatus | 'all')
                    }
                    aria-label="تصفية حسب الحالة"
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    <option value="all">كل الحالات</option>
                    <option value="pending_review">بانتظار المراجعة</option>
                    <option value="teacher_approved">معتمد من المعلمة</option>
                    <option value="auto_approved">معتمد تلقائيًا</option>
                    <option value="not_started">لم يبدأ</option>
                  </select>

                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="ابحث بالاسم أو الرقم..."
                      className="w-full pr-10 pl-4 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                {!isManualReviewSubject && (
                  <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs font-medium">
                    مادة <strong>{SUBJECTS[subjectFilter].name}</strong> تُصحح
                    تلقائيًا عبر الخادم ولا تقبل المراجعة أو الاعتماد اليدوي.
                    للاعتماد الإشرافي، اختر مادة القرآن الكريم أو نور البيان.
                  </div>
                )}

                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  {filteredStudents.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      لا توجد سجلات طلاب مطابقة للتصفية الحالية في Firestore.
                    </div>
                  ) : (
                    <div className="overflow-x-auto max-h-[580px] overflow-y-auto">
                      <table className="w-full text-right text-sm">
                        <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 text-slate-600 z-10">
                          <tr>
                            <th className="py-3 px-4 font-bold">الطفل</th>
                            <th className="py-3 px-4 font-bold">الفصل</th>
                            <th className="py-3 px-4 font-bold">النجوم</th>
                            <th className="py-3 px-4 font-bold">حالة المادة</th>
                            <th className="py-3 px-4 font-bold">
                              التسجيل والملاحظة
                            </th>
                            <th className="py-3 px-4 font-bold">
                              الإجراء الإشرافي
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredStudents.map((s) => {
                            const task = s.days[selectedDay]?.[subjectFilter] || {
                              status: 'not_started' as TaskStatus,
                            };
                            const noteKey = `${s.id}_${selectedDay}_${subjectFilter}`;
                            const playKey = `${s.id}_${selectedDay}_${subjectFilter}`;
                            const isPlaying =
                              playbackState.status === 'playing' &&
                              playbackState.key === playKey;
                            const isAudioLoading =
                              playbackState.status === 'loading' &&
                              playbackState.key === playKey;
                            const audioError =
                              playbackState.status === 'error' &&
                              playbackState.key === playKey
                                ? playbackState.error
                                : undefined;
                            const approveBusy =
                              submittingKey ===
                              `${s.id}_${selectedDay}_${subjectFilter}_approve`;
                            const returnBusy =
                              submittingKey ===
                              `${s.id}_${selectedDay}_${subjectFilter}_return_for_review`;
                            const rowBusy = approveBusy || returnBusy;

                            return (
                              <tr key={s.id} className="hover:bg-slate-50">
                                <td className="py-3 px-4 align-top">
                                  <div className="font-bold text-slate-900">
                                    {s.name}
                                  </div>
                                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                                    #{s.id}
                                  </div>
                                </td>
                                <td className="py-3 px-4 align-top text-slate-600 whitespace-nowrap">
                                  {CLASSROOMS[s.classroomId].name} (
                                  {CLASSROOMS[s.classroomId].grade})
                                </td>
                                <td className="py-3 px-4 align-top tabular-nums space-y-1 whitespace-nowrap">
                                  <div className="font-bold text-amber-600">
                                    {toArabicDigits(s.stars)} نجمة ·{' '}
                                    {toArabicDigits(s.badges.length)} وسام
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setDetailStudentId(s.id)}
                                    className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:text-sky-900 cursor-pointer"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    سجل ١٠ أيام
                                  </button>
                                </td>
                                <td className="py-3 px-4 align-top space-y-1">
                                  <span
                                    className={`inline-flex items-center gap-1 font-semibold ${
                                      task.status === 'teacher_approved' ||
                                      task.status === 'auto_approved'
                                        ? 'text-emerald-700'
                                        : task.status === 'pending_review'
                                        ? 'text-amber-700'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {task.status === 'pending_review' && (
                                      <Clock className="w-3.5 h-3.5 shrink-0" />
                                    )}
                                    {(task.status === 'teacher_approved' ||
                                      task.status === 'auto_approved') && (
                                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                    )}
                                    {getStatusLabel(task.status)}
                                  </span>
                                  {isManualReviewSubject &&
                                    typeof task.awardedTier === 'number' &&
                                    task.awardedTier > 0 && (
                                      <div className="text-[11px] text-slate-500">
                                        {task.awardedTier >= 2
                                          ? 'نجمة تسليم + نجمة اعتماد'
                                          : 'نجمة تسليم فقط'}
                                      </div>
                                    )}
                                  {!isManualReviewSubject &&
                                    typeof task.score === 'number' && (
                                      <div className="text-[11px] text-slate-500 tabular-nums">
                                        الدرجة: {toArabicDigits(task.score)}٪
                                      </div>
                                    )}
                                  {task.reviewedBy && (
                                    <div className="text-[11px] text-slate-400">
                                      {task.reviewedBy} ·{' '}
                                      {formatShortTime(task.reviewedAt)}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-4 align-top space-y-1.5 min-w-[210px]">
                                  {isManualReviewSubject &&
                                    task.recording?.hasRecording && (
                                      <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <button
                                            type="button"
                                            disabled={isAudioLoading}
                                            onClick={() =>
                                              void handleTogglePlay(s.id)
                                            }
                                            className="px-2.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                          >
                                            {isAudioLoading ? (
                                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            ) : isPlaying ? (
                                              <Square className="w-3.5 h-3.5" />
                                            ) : (
                                              <Volume2 className="w-3.5 h-3.5" />
                                            )}
                                            {isPlaying
                                              ? 'إيقاف'
                                              : 'استماع للتسجيل'}
                                          </button>
                                          <span className="text-[11px] text-slate-500 tabular-nums">
                                            {toArabicDigits(
                                              Math.round(
                                                task.recording.durationSec
                                              )
                                            )}
                                            ث ·{' '}
                                            {formatRecordingSizeMb(
                                              task.recording.sizeBytes
                                            )}
                                          </span>
                                        </div>
                                        {audioError && (
                                          <div className="text-[11px] text-rose-700 font-semibold">
                                            {audioError}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  {isManualReviewSubject ? (
                                    <input
                                      type="text"
                                      maxLength={300}
                                      value={
                                        notesMap[noteKey] ??
                                        task.teacherNote ??
                                        ''
                                      }
                                      onChange={(e) =>
                                        setNotesMap((prev) => ({
                                          ...prev,
                                          [noteKey]: e.target.value,
                                        }))
                                      }
                                      placeholder="ملاحظة إشرافية..."
                                      className="w-full max-w-[230px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                                    />
                                  ) : (
                                    <span className="text-xs text-slate-400">
                                      —
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4 align-top">
                                  {!isManualReviewSubject ? (
                                    <span className="text-xs font-semibold text-slate-500">
                                      تصحيح تلقائي
                                    </span>
                                  ) : task.status === 'not_started' ? (
                                    <span className="text-xs text-slate-400">
                                      لم يرسل الطالب بعد
                                    </span>
                                  ) : (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={rowBusy}
                                        onClick={() =>
                                          void handleSupervisorDecision(
                                            s,
                                            'approve'
                                          )
                                        }
                                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
                                      >
                                        {approveBusy && (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        )}
                                        {task.status === 'teacher_approved'
                                          ? 'تحديث الملاحظة'
                                          : 'اعتماد إشرافي'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={rowBusy}
                                        onClick={() =>
                                          void handleSupervisorDecision(
                                            s,
                                            'return_for_review'
                                          )
                                        }
                                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 disabled:opacity-60 text-slate-700 text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
                                      >
                                        {returnBusy ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <RotateCcw className="w-3 h-3" />
                                        )}
                                        إعادة
                                      </button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: TEACHERS & PERFORMANCE */}
            {activeTab === 'teachers' && (
              <div className="space-y-4">
                {teacherSummaries.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                    لم يتم العثور على حسابات معلمات في مجموعة{' '}
                    <span className="font-mono">users</span> في Firestore بعد.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {teacherSummaries.map(
                      ({
                        teacher: t,
                        assignedStudentCount,
                        dayApprovedCount,
                        dayPendingCount,
                        tenDayCompletionPct,
                        reviewedNotesCount,
                      }) => (
                        <div
                          key={t.uid}
                          className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-bold text-lg text-slate-900 font-display">
                                {t.name}
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5">
                                {t.title}
                              </div>
                            </div>
                            <span
                              className={`text-xs font-bold ${
                                t.active ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {t.active ? 'حساب مفعل' : 'معطل'}
                            </span>
                          </div>

                          <div className="pt-2 border-t border-slate-100 text-xs text-slate-600 space-y-1">
                            <div>
                              المواد:{' '}
                              {t.subjects
                                .map((sub) => SUBJECTS[sub].name)
                                .join(' · ') || '—'}
                            </div>
                            <div>
                              الفصول:{' '}
                              {t.classrooms
                                .map((c) => CLASSROOMS[c].name)
                                .join(' · ') || '—'}
                            </div>
                          </div>

                          <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs tabular-nums">
                            <div>
                              <span className="text-slate-500">الطلاب: </span>
                              <strong className="text-slate-900">
                                {toArabicDigits(assignedStudentCount)}
                              </strong>
                            </div>
                            <div>
                              <span className="text-slate-500">
                                إنجاز ١٠ أيام:{' '}
                              </span>
                              <strong className="text-emerald-700">
                                {toArabicDigits(tenDayCompletionPct)}٪
                              </strong>
                            </div>
                            <div>
                              <span className="text-slate-500">
                                معتمد اليوم {toArabicDigits(selectedDay)}:{' '}
                              </span>
                              <strong className="text-slate-900">
                                {toArabicDigits(dayApprovedCount)}
                              </strong>
                            </div>
                            <div>
                              <span className="text-slate-500">
                                بانتظار المراجعة:{' '}
                              </span>
                              <strong className="text-amber-700">
                                {toArabicDigits(dayPendingCount)}
                              </strong>
                            </div>
                            <div className="col-span-2 text-slate-500">
                              الملاحظات المسجلة:{' '}
                              <strong className="text-slate-800">
                                {toArabicDigits(reviewedNotesCount)}
                              </strong>
                            </div>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: CLASSROOM REPORTS */}
            {activeTab === 'reports' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 leading-relaxed">
                  <strong>توضيح احتساب النجوم في التقارير:</strong> تُحسب{' '}
                  <strong>نجمة التسليم (+١)</strong> عند إرسال الطالب واجب
                  القرآن أو نور البيان لأول مرة، ولا تُعد اعتمادًا للإتقان. أما{' '}
                  <strong>نجمة الاعتماد (+١ إضافية)</strong> فتُمنح مرة واحدة
                  فقط عند اعتماد المعلمة أو المشرفة. بينما واجبات الإنجليزية
                  والحساب تُمنح <strong>(+٢ نجمة)</strong> تلقائيًا عند الإجابة
                  الصحيحة.
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {classroomReports.map((rep) => {
                    const cls = CLASSROOMS[rep.classroomId];
                    return (
                      <div
                        key={cls.id}
                        className="p-6 rounded-2xl bg-white border border-slate-200 space-y-4"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="text-lg font-extrabold text-slate-900 font-display">
                              {cls.name} ({cls.grade})
                            </h3>
                            <p className="text-xs text-slate-500">
                              {cls.districtName} · إجمالي النجوم:{' '}
                              {toArabicDigits(rep.totalStars)}
                            </p>
                          </div>
                          <span className="text-sm font-bold text-slate-700 tabular-nums">
                            {toArabicDigits(rep.studentCount)} طفلًا
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
                            <span>
                              إنجاز اليوم {toArabicDigits(selectedDay)}:{' '}
                              {toArabicDigits(rep.dayCompletionPct)}٪
                            </span>
                            <span>
                              إجمالي ١٠ أيام:{' '}
                              {toArabicDigits(rep.tenDayCompletionPct)}٪
                            </span>
                          </div>
                          <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              style={{
                                width: `${rep.dayCompletionPct}%`,
                                backgroundColor: cls.primaryColor,
                              }}
                              className="h-full rounded-full transition-all"
                            />
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs tabular-nums">
                          <div>
                            <div className="text-slate-500">نجوم تسليم يدوي</div>
                            <div className="font-bold text-amber-700 mt-0.5">
                              {toArabicDigits(rep.manualSubmissionStarsCount)}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">نجوم اعتماد يدوي</div>
                            <div className="font-bold text-emerald-700 mt-0.5">
                              {toArabicDigits(rep.manualApprovalStarsCount)}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">إنجاز تلقائي</div>
                            <div className="font-bold text-sky-700 mt-0.5">
                              {toArabicDigits(rep.autoApprovedCount)}
                            </div>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs tabular-nums text-slate-600">
                          {ALL_SUBJECT_IDS.map((subId) => (
                            <div key={subId}>
                              {SUBJECTS[subId].name}: معتمد{' '}
                              <strong className="text-slate-900">
                                {toArabicDigits(rep.subjectApprovedCounts[subId])}
                              </strong>{' '}
                              · معلق{' '}
                              <strong className="text-amber-700">
                                {toArabicDigits(rep.subjectPendingCounts[subId])}
                              </strong>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 4: AUDIT & REVIEW LOG */}
            {activeTab === 'audit' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                  تعرض هذه القائمة سجل المراجعات والاعتمادات المخزن على مستندات{' '}
                  <span className="font-mono">submissions</span> في Firestore
                  مباشرة، بالإضافة إلى قرارات الخادم المؤكدة في هذه الجلسة. (تبقى
                  مجموعة <span className="font-mono">auditLogs</span> الخادمية
                  مقفلة للقراءة من المتصفح وفق <span className="font-mono">firestore.rules</span>).
                </div>

                {sessionReviewEvents.length > 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                    <h2 className="text-sm font-extrabold text-slate-900">
                      قرارات الخادم المؤكدة في هذه الجلسة (
                      {toArabicDigits(sessionReviewEvents.length)})
                    </h2>
                    <div className="divide-y divide-slate-100 text-xs">
                      {sessionReviewEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className="py-2 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <span className="font-bold text-slate-900">
                              {ev.studentName} (#{ev.studentId})
                            </span>
                            {' · '}
                            <span>{CLASSROOMS[ev.classroomId].name}</span>
                            {' · '}
                            <span>
                              {SUBJECTS[ev.subjectId].name} · اليوم{' '}
                              {toArabicDigits(ev.day)}
                            </span>
                            {' · '}
                            <span
                              className={
                                ev.decision === 'approve'
                                  ? 'text-emerald-700 font-bold'
                                  : 'text-amber-700 font-bold'
                              }
                            >
                              {ev.decision === 'approve'
                                ? 'اعتماد'
                                : 'إعادة للمراجعة'}
                            </span>
                            {ev.teacherNote ? ` · ${ev.teacherNote}` : ''}
                          </div>
                          <div className="text-slate-500 tabular-nums">
                            {ev.reviewedBy} ·{' '}
                            {ev.starsAwarded > 0
                              ? `+${toArabicDigits(ev.starsAwarded)} نجمة اعتماد`
                              : 'دون تكرار نجوم'}
                            {' · '}
                            {formatShortTime(ev.timestamp)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-wrap items-center gap-3">
                  <select
                    value={auditClassroomFilter}
                    onChange={(e) =>
                      setAuditClassroomFilter(
                        e.target.value as ClassroomId | 'all'
                      )
                    }
                    aria-label="تصفية السجل حسب الفصل"
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    <option value="all">كل الفصول</option>
                    {CLASSROOM_LIST.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={auditSubjectFilter}
                    onChange={(e) =>
                      setAuditSubjectFilter(e.target.value as SubjectId | 'all')
                    }
                    aria-label="تصفية السجل حسب المادة"
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    <option value="all">كل المواد</option>
                    {SUBJECT_LIST.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  {auditHistory.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      لا توجد تسليمات أو مراجعات مطابقة للتصفية الحالية.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                      {auditHistory.map((item) => (
                        <div
                          key={item.id}
                          className="p-4 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="space-y-1">
                            <div className="font-bold text-slate-900">
                              {item.studentName} (#{item.studentId}) ·{' '}
                              {CLASSROOMS[item.classroomId].name} ·{' '}
                              {SUBJECTS[item.subjectId].name} · اليوم{' '}
                              {toArabicDigits(item.day)}
                            </div>
                            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
                              <span
                                className={
                                  item.status === 'teacher_approved' ||
                                  item.status === 'auto_approved'
                                    ? 'text-emerald-700 font-bold'
                                    : 'text-amber-700 font-bold'
                                }
                              >
                                {getStatusLabel(item.status)}
                              </span>
                              {item.reviewedBy && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    المراجع: {item.reviewedBy} (
                                    {item.reviewedByRole === 'supervisor'
                                      ? 'المشرفة'
                                      : 'معلمة'}
                                    )
                                  </span>
                                </>
                              )}
                              {item.hasRecording && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>تسجيل صوتي مرفق</span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span>
                                {formatShortTime(
                                  item.reviewedAt ||
                                    item.updatedAt ||
                                    item.lastSubmittedAt
                                )}
                              </span>
                            </div>
                            {item.teacherNote && (
                              <div className="text-xs text-slate-700">
                                الملاحظة: {item.teacherNote}
                              </div>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums shrink-0">
                            المستوى: {toArabicDigits(item.awardedTier)} / ٢
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {detailStudent && (
        <StudentDetailModal
          student={detailStudent}
          visibleSubjects={ALL_SUBJECT_IDS}
          playbackState={playbackState}
          onClose={() => setDetailStudentId(null)}
        />
      )}
    </div>
  );
};
