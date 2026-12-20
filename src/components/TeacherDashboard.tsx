import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  History,
  Loader2,
  LogOut,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
  Search,
  Square,
  Volume2,
} from 'lucide-react';
import {
  CLASSROOMS,
  SUBJECTS,
  getStatusLabel,
  toArabicDigits,
} from '../data/academyData';
import { usesThreeWayEvaluation } from '../data/noorYoungLearnersDay1';
import { isEnglishKubraClassroom } from '../data/englishKubraCurriculum';
import {
  type CloudPlaybackState,
  formatRecordingSizeMb,
  recordingService,
  type RecordingSubjectId,
} from '../services/recordingService';
import { extractSubmissionReviewHistory } from '../services/staffFirestoreService';
import {
  ClassroomId,
  SpellingReviewDecision,
  StaffAccount,
  StaffSessionReviewEvent,
  StudentRecord,
  SubjectId,
  TaskStatus,
} from '../types/academy';
import { StudentDetailModal } from './StudentDetailModal';
import { getSpellingEvaluationLabel } from './SpellingLessonView';

interface TeacherDashboardProps {
  teacher: StaffAccount;
  students: StudentRecord[];
  syncReady: boolean;
  syncError?: string | null;
  sessionReviewEvents: StaffSessionReviewEvent[];
  onReviewTask: (
    student: StudentRecord,
    day: number,
    subjectId: SubjectId,
    decision:
      | 'approve'
      | 'return_for_review'
      | 'save_note'
      | SpellingReviewDecision,
    note?: string,
    attemptNumber?: number
  ) => Promise<void>;
  onLogout: () => void;
}

const TEACHER_NOTE_PRESETS = [
  'أحسنتِ يا بطلة',
  'عمل رائع',
  'حاولي مرة أخرى، أنتِ قادرة',
] as const;

function getReviewDecisionArabicLabel(
  decision:
    | 'approve'
    | 'return_for_review'
    | 'save_note'
    | SpellingReviewDecision
): string {
  switch (decision) {
    case 'approve':
      return 'اعتماد';
    case 'return_for_review':
      return 'إعادة للمراجعة';
    case 'save_note':
      return 'حفظ ملاحظة';
    case 'mastered':
      return 'متقن';
    case 'needs_practice':
      return 'يحتاج تدريبًا';
    case 're_record':
      return 'إعادة التسجيل';
  }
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

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  teacher,
  students,
  syncReady,
  syncError,
  sessionReviewEvents,
  onReviewTask,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<'students' | 'history'>('students');
  const [selectedDay, setSelectedDay] = useState(1);
  const [selectedSubject, setSelectedSubject] = useState<SubjectId>(
    teacher.subjects[0]
  );
  const [classroomFilter, setClassroomFilter] = useState<ClassroomId | 'all'>(
    'all'
  );
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [noteAttemptMap, setNoteAttemptMap] = useState<Record<string, number>>(
    {}
  );
  const [submittingKey, setSubmittingKey] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [rowFeedbackMap, setRowFeedbackMap] = useState<
    Record<string, { type: 'success' | 'error'; message: string }>
  >({});
  const [detailStudentId, setDetailStudentId] = useState<string | null>(null);
  const [playbackState, setPlaybackState] = useState<CloudPlaybackState>(() =>
    recordingService.getPlaybackState()
  );

  // Keep selectedSubject within teacher's assigned subjects
  const activeSubject = teacher.subjects.includes(selectedSubject)
    ? selectedSubject
    : teacher.subjects[0];
  const isSpellingSubject = activeSubject === 'spelling';
  const isManualReviewSubject =
    activeSubject === 'quran' ||
    activeSubject === 'noor' ||
    activeSubject === 'spelling';
  const isEnglishKubraTeacherView =
    activeSubject === 'english' &&
    teacher.classrooms.some((c) => isEnglishKubraClassroom(c));
  const showManualReviewHeader =
    isManualReviewSubject || isEnglishKubraTeacherView;

  useEffect(() => {
    const unsubscribe = recordingService.subscribePlaybackState((next) => {
      setPlaybackState(next);
    });
    return () => {
      unsubscribe();
      recordingService.stopPlayback();
    };
  }, []);

  // Strictly scope students to classrooms assigned to this teacher
  const scopedStudents = useMemo(() => {
    return students.filter((s) => teacher.classrooms.includes(s.classroomId));
  }, [students, teacher.classrooms]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim();
    return scopedStudents.filter((s) => {
      if (classroomFilter !== 'all' && s.classroomId !== classroomFilter) {
        return false;
      }
      if (q && !s.name.includes(q) && !s.id.includes(q)) {
        return false;
      }
      const task = s.days[selectedDay]?.[activeSubject];
      const status = task?.status ?? 'not_started';
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      return true;
    });
  }, [
    scopedStudents,
    classroomFilter,
    searchQuery,
    selectedDay,
    activeSubject,
    statusFilter,
  ]);

  const stats = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let needsAttention = 0;
    let notStarted = 0;
    let recordingsCount = 0;
    for (const s of scopedStudents) {
      const task = s.days[selectedDay]?.[activeSubject];
      const st = task?.status || 'not_started';
      if (st === 'pending_review') pending++;
      else if (st === 'teacher_approved' || st === 'auto_approved') approved++;
      else if (st === 'needs_practice' || st === 're_record_requested')
        needsAttention++;
      else notStarted++;
      if (task?.recording?.hasRecording) recordingsCount++;
    }
    return {
      total: scopedStudents.length,
      pending,
      approved,
      needsAttention,
      notStarted,
      recordingsCount,
    };
  }, [scopedStudents, selectedDay, activeSubject]);

  const reviewHistory = useMemo(() => {
    return extractSubmissionReviewHistory({
      students: scopedStudents,
      allowedClassrooms: new Set(teacher.classrooms),
      allowedSubjects: new Set(teacher.subjects),
    });
  }, [scopedStudents, teacher.classrooms, teacher.subjects]);

  const detailStudent = useMemo(
    () => scopedStudents.find((s) => s.id === detailStudentId) ?? null,
    [scopedStudents, detailStudentId]
  );

  const handleTogglePlay = async (studentId: string, attemptNumber?: number) => {
    const suffix =
      typeof attemptNumber === 'number' ? `_att${attemptNumber}` : '';
    const playKey = `${studentId}_${selectedDay}_${activeSubject}${suffix}`;
    if (playbackState.status === 'playing' && playbackState.key === playKey) {
      recordingService.stopPlayback();
      return;
    }
    setActionFeedback(null);
    try {
      await recordingService.playCloudRecording({
        studentId,
        day: selectedDay,
        subjectId: activeSubject as RecordingSubjectId,
        attemptNumber,
      });
    } catch {
      // playbackState subscription displays error inline cleanly
    }
  };

  const handleDecision = async (
    student: StudentRecord,
    decision:
      | 'approve'
      | 'return_for_review'
      | 'save_note'
      | SpellingReviewDecision
  ) => {
    const noteKey = `${student.id}_${selectedDay}_${activeSubject}`;
    const existingNote =
      student.days[selectedDay]?.[activeSubject]?.teacherNote ?? '';
    const noteToSend = (notesMap[noteKey] ?? existingNote).trim();
    if (decision === 'save_note' && !noteToSend) {
      const msg = 'يرجى كتابة ملاحظة المعلمة قبل الحفظ.';
      setActionFeedback({ type: 'error', message: msg });
      setRowFeedbackMap((prev) => ({
        ...prev,
        [noteKey]: { type: 'error', message: msg },
      }));
      return;
    }
    const targetAttempt =
      decision === 'save_note' ? noteAttemptMap[noteKey] : undefined;
    const rowKey = `${student.id}_${selectedDay}_${activeSubject}_${decision}`;

    setActionFeedback(null);
    setRowFeedbackMap((prev) => {
      if (!(noteKey in prev)) return prev;
      const next = { ...prev };
      delete next[noteKey];
      return next;
    });
    setSubmittingKey(rowKey);
    try {
      await onReviewTask(
        student,
        selectedDay,
        activeSubject,
        decision,
        noteToSend || undefined,
        targetAttempt
      );
      const successMessage =
        decision === 'save_note'
          ? `تم حفظ وإرسال ملاحظة المعلمة للطالب ${student.name} في ${SUBJECTS[activeSubject].name} (اليوم ${toArabicDigits(selectedDay)}).`
          : decision === 'approve'
          ? `تم اعتماد واجب ${student.name} في ${SUBJECTS[activeSubject].name} (اليوم ${toArabicDigits(selectedDay)}).`
          : decision === 'return_for_review'
          ? `تمت إعادة واجب ${student.name} للمراجعة مع حفظ الملاحظة.`
          : `تم حفظ تقييم (${getReviewDecisionArabicLabel(decision)}) للطالب ${student.name} في ${SUBJECTS[activeSubject].name} (اليوم ${toArabicDigits(selectedDay)}).`;
      setActionFeedback({
        type: 'success',
        message: successMessage,
      });
      setRowFeedbackMap((prev) => ({
        ...prev,
        [noteKey]: {
          type: 'success',
          message:
            decision === 'save_note'
              ? 'تم حفظ وإرسال الملاحظة بنجاح.'
              : decision === 'approve'
              ? 'تم حفظ الاعتماد بنجاح.'
              : decision === 'return_for_review'
              ? 'تمت إعادة الواجب للمراجعة بنجاح.'
              : `تم حفظ (${getReviewDecisionArabicLabel(decision)}) بنجاح.`,
        },
      }));
    } catch (err) {
      const errorMessage =
        err instanceof Error && err.message
          ? err.message
          : 'تعذر حفظ قرار المراجعة، يرجى المحاولة مرة أخرى.';
      setActionFeedback({
        type: 'error',
        message: errorMessage,
      });
      setRowFeedbackMap((prev) => ({
        ...prev,
        [noteKey]: {
          type: 'error',
          message: errorMessage,
        },
      }));
    } finally {
      setSubmittingKey(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display truncate">
            لوحة المعلمة: {teacher.name}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-500 mt-0.5">
            <span>
              المواد: {teacher.subjects.map((s) => SUBJECTS[s].name).join(' · ')}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              الفصول المسندة:{' '}
              {teacher.classrooms.map((c) => CLASSROOMS[c].name).join(' · ')}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <LogOut className="w-4 h-4" />
          تسجيل الخروج
        </button>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {/* Sync / Connection Error State */}
        {syncError && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-bold flex items-start gap-2.5"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{syncError}</span>
          </div>
        )}

        {/* Action Feedback */}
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

        {/* Loading State */}
        {!syncReady ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 flex items-center justify-center gap-3 text-slate-700 font-bold">
            <Loader2 className="w-5 h-5 animate-spin text-amber-600" />
            <span>جارٍ تحميل بيانات الطلاب والواجبات من Firestore...</span>
          </div>
        ) : (
          <>
            {/* KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 rounded-2xl bg-white border border-slate-200">
                <div className="text-xs font-semibold text-slate-500">
                  الطلاب المسندون
                </div>
                <div className="text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">
                  {toArabicDigits(stats.total)}
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  في الفصول المصرح بها فقط
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-white border border-slate-200">
                <div className="text-xs font-semibold text-amber-700">
                  بانتظار المراجعة (اليوم {toArabicDigits(selectedDay)})
                </div>
                <div className="text-3xl font-extrabold text-amber-600 mt-1 tabular-nums">
                  {toArabicDigits(stats.pending)}
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-white border border-slate-200">
                <div className="text-xs font-semibold text-emerald-700">
                  {isSpellingSubject
                    ? `متقن (اليوم ${toArabicDigits(selectedDay)})`
                    : `تم الاعتماد (اليوم ${toArabicDigits(selectedDay)})`}
                </div>
                <div className="text-3xl font-extrabold text-emerald-600 mt-1 tabular-nums">
                  {toArabicDigits(stats.approved)}
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-white border border-slate-200">
                <div className="text-xs font-semibold text-slate-500">
                  {isSpellingSubject
                    ? 'تدريب / إعادة تسجيل'
                    : showManualReviewHeader
                    ? 'تسجيلات صوتية مرفوعة'
                    : 'لم يبدأ بعد'}
                </div>
                <div className="text-3xl font-extrabold text-slate-800 mt-1 tabular-nums">
                  {toArabicDigits(
                    isSpellingSubject
                      ? stats.needsAttention
                      : showManualReviewHeader
                      ? stats.recordingsCount
                      : stats.notStarted
                  )}
                </div>
              </div>
            </div>

            {/* Subject Scope Notice */}
            {!showManualReviewHeader ? (
              <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs sm:text-sm font-medium">
                مادة <strong>{SUBJECTS[activeSubject].name}</strong> تُصحح وتُعتمد
                تلقائيًا عبر الخادم عند إجابة الطالب؛ تُعرض هنا للمتابعة فقط ولا
                يُسمح بالاعتماد اليدوي لها.
              </div>
            ) : isSpellingSubject ? (
              <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200 text-rose-950 text-xs leading-relaxed">
                <strong>تقييم مادة التهجي:</strong> استمعي لتسجيل قراءة الطفل واكتبي ملاحظة اختيارية (بحد أقصى ٣٠٠ حرف) ثم اختاري التقييم المناسب: <strong>متقن</strong>، أو <strong>يحتاج تدريبًا</strong>، أو <strong>إعادة التسجيل</strong> (تفتح تسجيلًا جديدًا مع بقاء التسجيلات السابقة محفوظة دائمًا). مادة التهجي بدون احتساب نجوم.
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-xs leading-relaxed space-y-1">
                <div>
                  <strong>ضوابط المراجعة والنجوم:</strong> الإرسال الأول يمنح (+١
                  نجمة تسليم) دون إثبات إتقان، والاعتماد يمنح (+١ نجمة اعتماد)
                  مرة واحدة فقط دون تكرار عند التعديل أو الإعادة. الملاحظات
                  الكتابية فقط مدعومة حاليًا (بحد أقصى ٣٠٠ حرف).
                </div>
                {activeSubject === 'noor' && selectedDay === 1 && (
                  <div className="text-amber-900 font-semibold">
                    ملاحظة اليوم الأول (نور البيان): يدعم فصلا العسل (KG1) والمحيط (KG2) التقييم الثلاثي (متقن / يحتاج تدريبًا / إعادة التسجيل) مع حفظ جميع التسجيلات السابقة وتطبيق نظام نجوم نور البيان (+١ تسليم و+١ اعتماد).
                  </div>
                )}
                {isEnglishKubraTeacherView && (
                  <div className="text-indigo-900 font-semibold">
                    منهج English كبرى (القطار ومملكة المرح): يعتمد على التسجيل الصوتي ومراجعة المعلمة اليدوية (+١ نجمة تسليم، +١ نجمة اعتماد ووسام «نجم الإنجليزية»).
                  </div>
                )}
              </div>
            )}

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
                متابعة الطلاب والواجبات ({toArabicDigits(scopedStudents.length)})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'history'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                سجل المراجعات والاعتمادات ({toArabicDigits(reviewHistory.length)})
              </button>
            </div>

            {activeTab === 'students' ? (
              <>
                {/* Filters */}
                <div className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-wrap items-center gap-3">
                  <select
                    value={selectedDay}
                    onChange={(e) => setSelectedDay(Number(e.target.value))}
                    aria-label="اختيار اليوم"
                    className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        اليوم {toArabicDigits(d)}
                      </option>
                    ))}
                  </select>

                  {teacher.subjects.length > 1 && (
                    <select
                      value={activeSubject}
                      onChange={(e) =>
                        setSelectedSubject(e.target.value as SubjectId)
                      }
                      aria-label="اختيار المادة المسندة"
                      className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                    >
                      {teacher.subjects.map((subId) => (
                        <option key={subId} value={subId}>
                          {SUBJECTS[subId].name}
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    value={classroomFilter}
                    onChange={(e) =>
                      setClassroomFilter(e.target.value as ClassroomId | 'all')
                    }
                    aria-label="تصفية حسب الفصل"
                    className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    <option value="all">
                      جميع فصولي ({toArabicDigits(teacher.classrooms.length)})
                    </option>
                    {teacher.classrooms.map((cid) => (
                      <option key={cid} value={cid}>
                        {CLASSROOMS[cid].name} ({CLASSROOMS[cid].grade})
                      </option>
                    ))}
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as TaskStatus | 'all')
                    }
                    aria-label="تصفية حسب الحالة"
                    className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    <option value="all">كل الحالات</option>
                    <option value="pending_review">بانتظار المراجعة</option>
                    <option value="teacher_approved">معتمد / متقن</option>
                    <option value="needs_practice">يحتاج تدريبًا</option>
                    <option value="re_record_requested">مطلوب إعادة التسجيل</option>
                    <option value="auto_approved">معتمد تلقائيًا</option>
                    <option value="not_started">لم يبدأ</option>
                  </select>

                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="ابحث باسم الطفل أو رقمه..."
                      className="w-full pr-10 pl-4 py-2.5 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                {/* Students Table */}
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  {filteredStudents.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      لا توجد نتائج مطابقة للبحث أو الفلاتر المحددة في الفصول
                      المسندة.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-right text-sm">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <tr>
                            <th className="py-3.5 px-4 font-bold">الطالب</th>
                            <th className="py-3.5 px-4 font-bold">الفصل</th>
                            <th className="py-3.5 px-4 font-bold">التقدم</th>
                            <th className="py-3.5 px-4 font-bold">حالة الواجب</th>
                            <th className="py-3.5 px-4 font-bold">
                              التسجيل والملاحظة
                            </th>
                            <th className="py-3.5 px-4 font-bold">المراجعة</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredStudents.map((s) => {
                            const task = s.days[selectedDay]?.[activeSubject] || {
                              status: 'not_started' as TaskStatus,
                            };
                            const noteKey = `${s.id}_${selectedDay}_${activeSubject}`;
                            const playKey = `${s.id}_${selectedDay}_${activeSubject}`;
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
                              `${s.id}_${selectedDay}_${activeSubject}_approve`;
                            const returnBusy =
                              submittingKey ===
                              `${s.id}_${selectedDay}_${activeSubject}_return_for_review`;
                            const masteredBusy =
                              submittingKey ===
                              `${s.id}_${selectedDay}_${activeSubject}_mastered`;
                            const needsPracticeBusy =
                              submittingKey ===
                              `${s.id}_${selectedDay}_${activeSubject}_needs_practice`;
                            const reRecordBusy =
                              submittingKey ===
                              `${s.id}_${selectedDay}_${activeSubject}_re_record`;
                            const saveNoteBusy =
                              submittingKey ===
                              `${s.id}_${selectedDay}_${activeSubject}_save_note`;
                            const rowBusy =
                              approveBusy ||
                              returnBusy ||
                              masteredBusy ||
                              needsPracticeBusy ||
                              reRecordBusy ||
                              saveNoteBusy;
                            const rowIsManualReview =
                              isManualReviewSubject ||
                              (activeSubject === 'english' &&
                                isEnglishKubraClassroom(s.classroomId));
                            const rowSupportsTeacherNote =
                              rowIsManualReview || activeSubject === 'english';
                            const rowUsesThreeWay = usesThreeWayEvaluation(
                              activeSubject,
                              s.classroomId,
                              selectedDay
                            );
                            const rowAttempts = rowUsesThreeWay
                              ? task.attempts ?? []
                              : [];

                            return (
                              <tr key={s.id} className="hover:bg-slate-50/70">
                                <td className="py-3.5 px-4 align-top">
                                  <div className="font-bold text-slate-900">
                                    {s.name}
                                  </div>
                                  <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                                    #{s.id}
                                  </div>
                                </td>
                                <td className="py-3.5 px-4 align-top text-slate-600 whitespace-nowrap">
                                  {CLASSROOMS[s.classroomId].name}
                                </td>
                                <td className="py-3.5 px-4 align-top text-xs text-slate-600 tabular-nums space-y-1 whitespace-nowrap">
                                  <div className="font-bold text-amber-700">
                                    {toArabicDigits(s.stars)} نجمة ·{' '}
                                    {toArabicDigits(s.badges.length)} وسام
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setDetailStudentId(s.id)}
                                    className="inline-flex items-center gap-1 text-sky-700 hover:text-sky-900 font-bold cursor-pointer"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    سجل ١٠ أيام
                                  </button>
                                </td>
                                <td className="py-3.5 px-4 align-top space-y-1">
                                  <span
                                    className={`inline-flex items-center gap-1.5 font-semibold ${
                                      task.status === 'teacher_approved' ||
                                      task.status === 'auto_approved'
                                        ? 'text-emerald-700'
                                        : task.status === 'needs_practice'
                                        ? 'text-sky-700'
                                        : task.status === 're_record_requested'
                                        ? 'text-rose-700'
                                        : task.status === 'pending_review'
                                        ? 'text-amber-700'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {task.status === 'pending_review' && (
                                      <Clock className="w-4 h-4 shrink-0" />
                                    )}
                                    {(task.status === 'teacher_approved' ||
                                      task.status === 'auto_approved') && (
                                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                                    )}
                                    {task.status === 'needs_practice' && (
                                      <MessageSquareText className="w-4 h-4 shrink-0" />
                                    )}
                                    {task.status === 're_record_requested' && (
                                      <RefreshCw className="w-4 h-4 shrink-0" />
                                    )}
                                    {rowUsesThreeWay && task.spellingEvaluation
                                      ? getSpellingEvaluationLabel(task.spellingEvaluation)
                                      : getStatusLabel(task.status)}
                                  </span>
                                  {rowUsesThreeWay && rowAttempts.length > 0 && (
                                    <div className="text-xs text-slate-500 tabular-nums">
                                      عدد المحاولات: {toArabicDigits(rowAttempts.length)}
                                    </div>
                                  )}
                                  {rowIsManualReview &&
                                    !isSpellingSubject &&
                                    typeof task.awardedTier === 'number' &&
                                    task.awardedTier > 0 && (
                                      <div className="text-xs text-slate-500">
                                        {task.awardedTier >= 2
                                          ? 'نجمة تسليم + نجمة اعتماد'
                                          : 'نجمة تسليم بانتظار الاعتماد'}
                                      </div>
                                    )}
                                  {!rowIsManualReview &&
                                    typeof task.score === 'number' && (
                                      <div className="text-xs text-slate-500 tabular-nums">
                                        النتيجة: {toArabicDigits(task.score)}٪
                                      </div>
                                    )}
                                  {task.reviewedBy && (
                                    <div className="text-[11px] text-slate-400">
                                      بواسطة {task.reviewedBy} ·{' '}
                                      {formatShortTime(task.reviewedAt)}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3.5 px-4 align-top space-y-2 min-w-[250px]">
                                  {rowIsManualReview &&
                                    !isSpellingSubject &&
                                    task.submissionMeta?.recitationMode && (
                                      <div className="text-xs text-slate-600">
                                        النمط:{' '}
                                        {task.submissionMeta.recitationMode ===
                                        'recorded'
                                          ? 'تلاوة مسجلة'
                                          : 'تسميع مباشر'}
                                        {task.submissionMeta.ayahNumber
                                          ? ` · الآية ${toArabicDigits(
                                              task.submissionMeta.ayahNumber
                                            )}`
                                          : ''}
                                      </div>
                                    )}

                                  {rowIsManualReview &&
                                    task.recording?.hasRecording && (
                                      <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <button
                                            type="button"
                                            disabled={isAudioLoading}
                                            onClick={() =>
                                              void handleTogglePlay(s.id)
                                            }
                                            className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                          >
                                            {isAudioLoading ? (
                                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            ) : isPlaying ? (
                                              <Square className="w-3.5 h-3.5" />
                                            ) : (
                                              <Volume2 className="w-3.5 h-3.5" />
                                            )}
                                            {isPlaying
                                              ? 'إيقاف التشغيل'
                                              : rowUsesThreeWay
                                              ? 'استمع لأحدث تسجيل'
                                              : 'استمع للتسجيل'}
                                          </button>
                                          <span className="text-xs text-slate-500 tabular-nums">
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
                                          <div className="text-xs text-rose-700 font-semibold">
                                            {audioError}
                                          </div>
                                        )}
                                      </div>
                                    )}

                                  {rowUsesThreeWay &&
                                    rowAttempts.length > 0 && (
                                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                                        <div className="text-[11px] font-bold text-slate-600 flex items-center gap-1">
                                          <History className="w-3 h-3" />
                                          <span>سجل المحاولات ({toArabicDigits(rowAttempts.length)})</span>
                                        </div>
                                        {rowAttempts.map((att) => {
                                          const attKey = `${s.id}_${selectedDay}_${activeSubject}_att${att.attemptNumber}`;
                                          const attPlaying =
                                            playbackState.status === 'playing' &&
                                            playbackState.key === attKey;
                                          const attLoading =
                                            playbackState.status === 'loading' &&
                                            playbackState.key === attKey;
                                          return (
                                            <div
                                              key={att.attemptNumber}
                                              className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-slate-700"
                                            >
                                              <button
                                                type="button"
                                                disabled={attLoading}
                                                onClick={() =>
                                                  void handleTogglePlay(
                                                    s.id,
                                                    att.attemptNumber
                                                  )
                                                }
                                                className="inline-flex items-center gap-1 font-bold text-teal-800 hover:text-teal-950 cursor-pointer"
                                              >
                                                {attLoading ? (
                                                  <Loader2 className="w-3 h-3 animate-spin" />
                                                ) : attPlaying ? (
                                                  <Square className="w-3 h-3" />
                                                ) : (
                                                  <Volume2 className="w-3 h-3" />
                                                )}
                                                <span>
                                                  محاولة {toArabicDigits(att.attemptNumber)} (
                                                  {toArabicDigits(Math.round(att.durationSec))}ث)
                                                </span>
                                              </button>
                                              {att.evaluation && (
                                                <span className="font-bold text-slate-500">
                                                  {getSpellingEvaluationLabel(att.evaluation)}
                                                </span>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}

                                  {rowSupportsTeacherNote ? (
                                    task.status === 'not_started' ? (
                                      <span className="text-xs text-slate-400">
                                        بانتظار حل الطالب لإضافة الملاحظة
                                      </span>
                                    ) : (
                                      <div className="space-y-2 max-w-[300px]">
                                        <label
                                          htmlFor={`teacher-note-${noteKey}`}
                                          className="block text-[11px] font-bold text-slate-700"
                                        >
                                          ملاحظة المعلمة
                                        </label>
                                        {rowUsesThreeWay &&
                                          rowAttempts.length > 1 && (
                                            <select
                                              aria-label="المحاولة المرتبطة بالملاحظة"
                                              value={
                                                noteAttemptMap[noteKey] ??
                                                task.noteAttemptNumber ??
                                                task.lastAttemptNumber ??
                                                rowAttempts[
                                                  rowAttempts.length - 1
                                                ].attemptNumber
                                              }
                                              onChange={(e) =>
                                                setNoteAttemptMap((prev) => ({
                                                  ...prev,
                                                  [noteKey]: Number(
                                                    e.target.value
                                                  ),
                                                }))
                                              }
                                              className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700"
                                            >
                                              {rowAttempts.map((att) => (
                                                <option
                                                  key={att.attemptNumber}
                                                  value={att.attemptNumber}
                                                >
                                                  ربط بالمحاولة{' '}
                                                  {toArabicDigits(
                                                    att.attemptNumber
                                                  )}
                                                </option>
                                              ))}
                                            </select>
                                          )}
                                        <input
                                          id={`teacher-note-${noteKey}`}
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
                                          placeholder="اكتب ملاحظة تشجيعية أو تصحيحية..."
                                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                                        />
                                        <div className="flex flex-wrap gap-1">
                                          {TEACHER_NOTE_PRESETS.map((preset) => (
                                            <button
                                              key={preset}
                                              type="button"
                                              disabled={rowBusy}
                                              onClick={() =>
                                                setNotesMap((prev) => ({
                                                  ...prev,
                                                  [noteKey]: preset,
                                                }))
                                              }
                                              className="px-2 py-1 rounded-md border border-amber-200 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 text-[11px] font-bold text-amber-900 cursor-pointer"
                                            >
                                              {preset}
                                            </button>
                                          ))}
                                        </div>
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <button
                                            type="button"
                                            data-save-note-btn="true"
                                            disabled={
                                              rowBusy ||
                                              !(
                                                notesMap[noteKey] ??
                                                task.teacherNote ??
                                                ''
                                              ).trim()
                                            }
                                            onClick={() =>
                                              void handleDecision(s, 'save_note')
                                            }
                                            className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
                                          >
                                            {saveNoteBusy && (
                                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            )}
                                            <span>حفظ وإرسال الملاحظة</span>
                                          </button>
                                          {task.teacherNote && (
                                            <span className="text-[11px] text-slate-500">
                                              {task.noteUpdatedBy ||
                                                task.reviewedBy ||
                                                teacher.name}
                                              {(task.noteUpdatedAt ||
                                                task.reviewedAt) &&
                                                ` · ${formatShortTime(
                                                  task.noteUpdatedAt ||
                                                    task.reviewedAt
                                                )}`}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    )
                                  ) : (
                                    <span className="text-xs text-slate-400">
                                      لا يتطلب تسجيلًا أو ملاحظة معلمة
                                    </span>
                                  )}
                                </td>
                                <td className="py-3.5 px-4 align-top">
                                  {!rowIsManualReview ? (
                                    <span className="text-xs font-semibold text-slate-500">
                                      تصحيح تلقائي
                                    </span>
                                  ) : task.status === 'not_started' ? (
                                    <span className="text-xs text-slate-400">
                                      بانتظار إرسال الطالب
                                    </span>
                                  ) : rowUsesThreeWay ? (
                                    <div className="flex flex-col items-stretch gap-1.5 min-w-[140px]">
                                      <button
                                        type="button"
                                        data-spelling-eval-btn="mastered"
                                        disabled={rowBusy}
                                        onClick={() =>
                                          void handleDecision(s, 'mastered')
                                        }
                                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1"
                                      >
                                        {masteredBusy && (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        )}
                                        متقن
                                      </button>
                                      <button
                                        type="button"
                                        data-spelling-eval-btn="needs_practice"
                                        disabled={rowBusy}
                                        onClick={() =>
                                          void handleDecision(s, 'needs_practice')
                                        }
                                        className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1"
                                      >
                                        {needsPracticeBusy && (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        )}
                                        يحتاج تدريبًا
                                      </button>
                                      <button
                                        type="button"
                                        data-spelling-eval-btn="re_record"
                                        disabled={rowBusy}
                                        onClick={() =>
                                          void handleDecision(s, 're_record')
                                        }
                                        className="px-3 py-1.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 disabled:opacity-60 text-rose-800 text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1"
                                      >
                                        {reRecordBusy ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          <RefreshCw className="w-3.5 h-3.5" />
                                        )}
                                        إعادة التسجيل
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={rowBusy}
                                        onClick={() =>
                                          void handleDecision(s, 'approve')
                                        }
                                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
                                      >
                                        {approveBusy && (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        )}
                                        {task.status === 'teacher_approved'
                                          ? 'تحديث الاعتماد والملاحظة'
                                          : 'اعتماد الإنجاز'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={rowBusy}
                                        onClick={() =>
                                          void handleDecision(
                                            s,
                                            'return_for_review'
                                          )
                                        }
                                        title="إعادة للمراجعة"
                                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 disabled:opacity-60 text-slate-700 text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
                                      >
                                        {returnBusy ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          <RotateCcw className="w-3.5 h-3.5" />
                                        )}
                                        إعادة للمراجعة
                                      </button>
                                    </div>
                                  )}
                                  {rowFeedbackMap[noteKey] && (
                                    <div
                                      role={
                                        rowFeedbackMap[noteKey].type === 'error'
                                          ? 'alert'
                                          : 'status'
                                      }
                                      data-row-feedback={rowFeedbackMap[noteKey].type}
                                      className={`mt-2 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-start gap-1.5 max-w-[220px] ${
                                        rowFeedbackMap[noteKey].type === 'error'
                                          ? 'bg-rose-50 border-rose-200 text-rose-800'
                                          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                      }`}
                                    >
                                      {rowFeedbackMap[noteKey].type === 'error' ? (
                                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                      ) : (
                                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                      )}
                                      <span>{rowFeedbackMap[noteKey].message}</span>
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
              </>
            ) : (
              /* TAB 2: REVIEW & AUDIT HISTORY */
              <div className="space-y-4">
                {sessionReviewEvents.length > 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                    <h2 className="text-sm font-extrabold text-slate-900">
                      مراجعات هذه الجلسة المؤكدة من الخادم (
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
                            <span>
                              {SUBJECTS[ev.subjectId].name} · اليوم{' '}
                              {toArabicDigits(ev.day)}
                            </span>
                            {' · '}
                            <span
                              className={
                                ev.decision === 'approve' ||
                                ev.decision === 'mastered'
                                  ? 'text-emerald-700 font-bold'
                                  : ev.decision === 'needs_practice'
                                  ? 'text-sky-700 font-bold'
                                  : ev.decision === 're_record'
                                  ? 'text-rose-700 font-bold'
                                  : 'text-amber-700 font-bold'
                              }
                            >
                              {getReviewDecisionArabicLabel(ev.decision)}
                            </span>
                            {ev.teacherNote ? ` · ملاحظة: ${ev.teacherNote}` : ''}
                          </div>
                          <div className="text-slate-500 tabular-nums">
                            {ev.subjectId === 'spelling'
                              ? 'تقييم التهجي'
                              : ev.starsAwarded > 0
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

                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-sm font-extrabold text-slate-900">
                      سجل التسليمات والمراجعات المحفوظة في Firestore
                    </h2>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {toArabicDigits(reviewHistory.length)} سجل
                    </span>
                  </div>
                  {reviewHistory.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      لا توجد سجلات تسليم أو مراجعة في الفصول والمواد المسندة
                      بعد.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {reviewHistory.map((item) => (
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
                                    : item.status === 'needs_practice'
                                    ? 'text-sky-700 font-bold'
                                    : item.status === 're_record_requested'
                                    ? 'text-rose-700 font-bold'
                                    : 'text-amber-700 font-bold'
                                }
                              >
                                {getStatusLabel(item.status)}
                              </span>
                              {item.reviewedBy && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>المراجع: {item.reviewedBy}</span>
                                </>
                              )}
                              {item.hasRecording && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>مرفق تسجيل صوتي</span>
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
                            {item.subjectId === 'spelling'
                              ? `المحاولات: ${toArabicDigits(item.attemptCount ?? 0)}`
                              : `المستوى: ${toArabicDigits(item.awardedTier)} / ٢`}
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
          visibleSubjects={teacher.subjects}
          playbackState={playbackState}
          onClose={() => setDetailStudentId(null)}
        />
      )}
    </div>
  );
};
