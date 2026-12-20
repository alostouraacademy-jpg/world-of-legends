import React from 'react';
import {
  CheckCircle2,
  Clock,
  CircleDashed,
  Lock,
  MapPin,
  MessageSquareText,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BUILDINGS,
  SUBJECT_LIST,
  TEN_DAY_CURRICULUM,
  formatArabicNoteDateTime,
  getStaffForAssignment,
  getStatusLabel,
  getTeacherNoteAuthorLabel,
  toArabicDigits,
} from '../data/academyData';
import { BuildingId, StudentRecord, TaskStatus } from '../types/academy';
import {
  AcademyDayGateNotice,
  getAcademyDayAccessMode,
  isAcademyDayAccessAllowed,
  type AcademyDayGateProps,
} from './AcademyDayGate';

interface DailyTasksModalProps extends AcademyDayGateProps {
  student: StudentRecord;
  onSelectDay: (day: number) => void;
  onTeleportToBuilding: (buildingId: BuildingId) => void;
  onOpenSpelling?: () => void;
  onClose: () => void;
}

export const DailyTasksModal: React.FC<DailyTasksModalProps> = ({
  student,
  academySettings,
  academySettingsLoaded,
  academySettingsError,
  onRetryAcademySettings,
  isSupervisorPreview,
  onSelectDay,
  onTeleportToBuilding,
  onOpenSpelling,
  onClose,
}) => {
  const gateProps: AcademyDayGateProps = {
    academySettings,
    academySettingsLoaded,
    academySettingsError,
    onRetryAcademySettings,
    isSupervisorPreview,
  };
  const gateMode = getAcademyDayAccessMode(gateProps);
  const dayIndex = student.currentDay;
  const isDayAllowed = isAcademyDayAccessAllowed(dayIndex, gateProps);
  const curriculum = TEN_DAY_CURRICULUM.find((d) => d.day === dayIndex) || TEN_DAY_CURRICULUM[0];
  const dayTasks = student.days[dayIndex];

  const renderStatusIcon = (status: TaskStatus) => {
    if (status === 'auto_approved' || status === 'teacher_approved') {
      return <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />;
    }
    if (status === 'pending_review') {
      return <Clock className="w-5 h-5 text-amber-600 shrink-0" />;
    }
    return <CircleDashed className="w-5 h-5 text-slate-400 shrink-0" />;
  };

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/70 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-6 py-5 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold font-display">
              لوحة الواجبات اليومية — اليوم {toArabicDigits(dayIndex)}
            </h2>
            <p className="text-sm text-slate-300 mt-0.5">
              {curriculum.themeTitle} · أنجز واجباتك الأربعة واستكشف المدينة بحرية
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 10-Day Selector Strip */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2 overflow-x-auto">
          {TEN_DAY_CURRICULUM.map((d) => {
            const isLocked = !isAcademyDayAccessAllowed(d.day, gateProps);
            const isSelected = !isLocked && d.day === dayIndex;
            const tasks = student.days[d.day];
            const doneCount = Object.values(tasks).filter(
              (t) => t.status === 'auto_approved' || t.status === 'teacher_approved'
            ).length;
            return (
              <button
                key={d.day}
                type="button"
                disabled={isLocked}
                aria-disabled={isLocked}
                data-day-locked={isLocked ? 'true' : 'false'}
                onClick={() => {
                  if (isLocked) return;
                  onSelectDay(d.day);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors tabular-nums inline-flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-amber-500 text-white cursor-pointer'
                    : isLocked
                    ? 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed opacity-75'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer'
                }`}
              >
                {isLocked && <Lock className="w-3 h-3 shrink-0" />}
                <span>
                  اليوم {toArabicDigits(d.day)} ({toArabicDigits(doneCount)}/٤)
                </span>
              </button>
            );
          })}
        </div>

        {!isDayAllowed && (
          <div className="px-6 pt-5">
            <AcademyDayGateNotice
              mode={gateMode}
              day={dayIndex}
              errorMessage={academySettingsError}
              onRetry={onRetryAcademySettings}
            />
          </div>
        )}

        {/* 4 Daily Subjects Grid */}
        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {SUBJECT_LIST.map((subj) => {
            const progress = dayTasks[subj.id];
            const building = BUILDINGS[subj.buildingId];
            const teacher = getStaffForAssignment(student.classroomId, subj.id);

            return (
              <div
                key={subj.id}
                className="p-5 rounded-xl border border-slate-200 bg-white flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900 font-display">
                        {subj.name}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {building.name}
                        {teacher ? ` · ${teacher.name}` : ' · اعتماد تلقائي'}
                      </p>
                    </div>
                    {renderStatusIcon(progress.status)}
                  </div>

                  <p className="text-sm font-medium text-slate-700 mt-2">
                    الحالة: {getStatusLabel(progress.status)}
                  </p>

                  {progress.teacherNote && (
                    <div className="mt-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1 font-extrabold text-emerald-800">
                        <span className="inline-flex items-center gap-1">
                          <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            ملاحظة المعلمة ({getTeacherNoteAuthorLabel(progress, student.classroomId, subj.id)})
                          </span>
                        </span>
                        {(progress.noteUpdatedAt ||
                          progress.reviewedAt ||
                          progress.updatedAt) && (
                          <span className="text-[11px] font-bold text-emerald-700/80">
                            {formatArabicNoteDateTime(
                              progress.noteUpdatedAt ||
                                progress.reviewedAt ||
                                progress.updatedAt
                            )}
                          </span>
                        )}
                      </div>
                      <p className="font-semibold text-slate-800 leading-relaxed">
                        {progress.teacherNote}
                      </p>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  data-daily-subject-button={subj.id}
                  disabled={!isDayAllowed}
                  aria-disabled={!isDayAllowed}
                  onClick={() => {
                    if (!isDayAllowed) return;
                    onClose();
                    if (subj.id === 'spelling' && onOpenSpelling) {
                      onOpenSpelling();
                      return;
                    }
                    onTeleportToBuilding(subj.buildingId);
                  }}
                  className={`w-full py-2.5 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                    isDayAllowed
                      ? 'bg-slate-900 hover:bg-slate-800 text-white cursor-pointer'
                      : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {isDayAllowed ? (
                    <MapPin className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Lock className="w-4 h-4" />
                  )}
                  {isDayAllowed
                    ? subj.id === 'spelling' && onOpenSpelling
                      ? 'افتح درس التهجي'
                      : `انتقل إلى ${building.name}`
                    : 'مغلق حاليًا'}
                </button>
              </div>
            );
          })}
          {SUBJECT_LIST.every((s) => {
            const st = dayTasks[s.id]?.status;
            return st === 'auto_approved' || st === 'teacher_approved';
          }) && (
            <div className="md:col-span-2 p-4 rounded-xl border border-emerald-200 bg-emerald-50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-900">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>مبارك! أكملت واجبات اليوم الأربعة بنجاح.</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer tip */}
        <div className="px-6 py-4 bg-amber-50 border-t border-amber-100 flex items-center justify-between gap-4 text-sm text-amber-900">
          <span className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
            يمكنك المشي بحرية في المدينة والدخول إلى أي مبنى عند الاقتراب من حلقته المضيئة أو بالضغط عليه.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white border border-amber-200 font-bold text-xs hover:bg-amber-100 shrink-0 cursor-pointer"
          >
            متابعة الاستكشاف
          </button>
        </div>
      </div>
    </div>
  );
};
