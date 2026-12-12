import React from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Loader2,
  Square,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import {
  CLASSROOMS,
  SUBJECTS,
  getStatusLabel,
  toArabicDigits,
} from '../data/academyData';
import {
  type CloudPlaybackState,
  formatRecordingSizeMb,
  recordingService,
} from '../services/recordingService';
import { extractSubmissionReviewHistory } from '../services/staffFirestoreService';
import { StudentRecord, SubjectId } from '../types/academy';

interface StudentDetailModalProps {
  student: StudentRecord;
  visibleSubjects: SubjectId[];
  playbackState: CloudPlaybackState;
  onClose: () => void;
}

function formatArabicDateTime(iso?: string): string {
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

export const StudentDetailModal: React.FC<StudentDetailModalProps> = ({
  student,
  visibleSubjects,
  playbackState,
  onClose,
}) => {
  const allowedSubjectSet = new Set<SubjectId>(visibleSubjects);
  const reviewHistory = extractSubmissionReviewHistory({
    students: [student],
    allowedSubjects: allowedSubjectSet,
  });

  const handleTogglePlay = async (day: number, subjectId: 'quran' | 'noor') => {
    const key = `${student.id}_${day}_${subjectId}`;
    if (playbackState.status === 'playing' && playbackState.key === key) {
      recordingService.stopPlayback();
      return;
    }
    try {
      await recordingService.playCloudRecording({
        studentId: student.id,
        day,
        subjectId,
      });
    } catch {
      // playbackState subscription surfaces error cleanly
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-detail-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="student-detail-title"
              className="text-lg font-extrabold text-slate-900 font-display truncate"
            >
              ملف الطفل: {student.name}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1 tabular-nums">
              <span>#{toArabicDigits(student.id)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {CLASSROOMS[student.classroomId].name} (
                {CLASSROOMS[student.classroomId].grade})
              </span>
              <span aria-hidden="true">·</span>
              <span>اليوم الحالي: {toArabicDigits(student.currentDay)}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                <Star className="w-3.5 h-3.5" />
                {toArabicDigits(student.stars)} نجمة
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                <Award className="w-3.5 h-3.5" />
                {toArabicDigits(student.badges.length)} وسام
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق تفاصيل الطالب"
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Earned Badges */}
          {student.badges.length > 0 && (
            <div className="pb-4 border-b border-slate-100">
              <div className="text-xs font-bold text-slate-500 mb-1.5">
                الأوسمة المكتسبة
              </div>
              <p className="text-sm font-semibold text-slate-800">
                {student.badges.join(' · ')}
              </p>
            </div>
          )}

          {/* Reward policy notice */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
            <strong>ملاحظة نظام النجوم:</strong> واجبات الإنجليزية والحساب تُعتمد
            تلقائيًا (+٢ نجمة عند الإجابة الصحيحة). أما القرآن الكريم ونور البيان
            فيمنح الإرسال الأول (+١ نجمة تسليم) دون إثبات إتقان، وتُمنح (+١ نجمة
            اعتماد) مرة واحدة فقط عند اعتماد المعلمة أو المشرفة.
          </div>

          {/* 10-Day Grid */}
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 mb-3">
              تقدم الأيام العشرة ({visibleSubjects.map((s) => SUBJECTS[s].name).join(' · ')})
            </h3>
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-bold">اليوم</th>
                    {visibleSubjects.map((subj) => (
                      <th key={subj} className="py-2.5 px-3 font-bold">
                        {SUBJECTS[subj].name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {Array.from({ length: 10 }, (_, idx) => idx + 1).map((day) => (
                    <tr key={day} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-bold text-slate-700 tabular-nums whitespace-nowrap">
                        اليوم {toArabicDigits(day)}
                      </td>
                      {visibleSubjects.map((subj) => {
                        const task = student.days[day]?.[subj];
                        const status = task?.status ?? 'not_started';
                        const isManualSubj = subj === 'quran' || subj === 'noor';
                        const playKey = `${student.id}_${day}_${subj}`;
                        const isPlaying =
                          playbackState.status === 'playing' &&
                          playbackState.key === playKey;
                        const isLoading =
                          playbackState.status === 'loading' &&
                          playbackState.key === playKey;

                        return (
                          <td key={subj} className="py-2.5 px-3 align-top space-y-1">
                            <div
                              className={`font-semibold flex items-center gap-1 ${
                                status === 'teacher_approved' ||
                                status === 'auto_approved'
                                  ? 'text-emerald-700'
                                  : status === 'pending_review'
                                  ? 'text-amber-700'
                                  : 'text-slate-400'
                              }`}
                            >
                              {(status === 'teacher_approved' ||
                                status === 'auto_approved') && (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              )}
                              {status === 'pending_review' && (
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>{getStatusLabel(status)}</span>
                            </div>

                            {isManualSubj &&
                              typeof task?.awardedTier === 'number' &&
                              task.awardedTier > 0 && (
                                <div className="text-[11px] text-slate-500 tabular-nums">
                                  {task.awardedTier >= 2
                                    ? 'نجمة تسليم + نجمة اعتماد'
                                    : 'نجمة تسليم فقط'}
                                </div>
                              )}

                            {!isManualSubj && typeof task?.score === 'number' && (
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                الدرجة: {toArabicDigits(task.score)}٪
                              </div>
                            )}

                            {isManualSubj && task?.recording?.hasRecording && (
                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={() => void handleTogglePlay(day, subj)}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-700 hover:text-teal-900 cursor-pointer whitespace-nowrap"
                              >
                                {isLoading ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : isPlaying ? (
                                  <Square className="w-3 h-3" />
                                ) : (
                                  <Volume2 className="w-3 h-3" />
                                )}
                                {isPlaying
                                  ? 'إيقاف التسجيل'
                                  : `استماع (${toArabicDigits(
                                      Math.round(task.recording.durationSec)
                                    )}ث · ${formatRecordingSizeMb(
                                      task.recording.sizeBytes
                                    )})`}
                              </button>
                            )}

                            {task?.teacherNote && (
                              <div className="text-[11px] text-slate-600">
                                ملاحظة: {task.teacherNote}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Review & Submission Log for this child */}
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 mb-3">
              سجل المراجعات والاعتمادات ({toArabicDigits(reviewHistory.length)})
            </h3>
            {reviewHistory.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 border border-slate-200 rounded-xl text-center">
                لا توجد تسليمات أو مراجعات مسجلة لهذا الطالب في المواد المعروضة بعد.
              </p>
            ) : (
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                {reviewHistory.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <div className="font-bold text-slate-900">
                        اليوم {toArabicDigits(item.day)} · {SUBJECTS[item.subjectId].name} ·{' '}
                        <span
                          className={
                            item.status === 'teacher_approved' ||
                            item.status === 'auto_approved'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }
                        >
                          {getStatusLabel(item.status)}
                        </span>
                      </div>
                      <div className="text-slate-500 flex flex-wrap items-center gap-2">
                        {item.reviewedBy && (
                          <>
                            <span>
                              المراجع: {item.reviewedBy} (
                              {item.reviewedByRole === 'supervisor'
                                ? 'المشرفة'
                                : 'معلمة'}
                              )
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        {item.reviewDecision && (
                          <>
                            <span>
                              القرار:{' '}
                              {item.reviewDecision === 'approve'
                                ? 'اعتماد'
                                : 'إعادة للمراجعة'}
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>
                          الوقت:{' '}
                          {formatArabicDateTime(
                            item.reviewedAt || item.updatedAt || item.lastSubmittedAt
                          )}
                        </span>
                      </div>
                      {item.teacherNote && (
                        <div className="text-slate-700">
                          الملاحظة: {item.teacherNote}
                        </div>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums shrink-0">
                      مستوى المكافأة: {toArabicDigits(item.awardedTier)} / ٢
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
