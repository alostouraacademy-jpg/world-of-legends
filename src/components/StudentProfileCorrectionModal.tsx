import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { CLASSROOMS } from '../data/academyData';
import type {
  UpdateStudentProfileRequest,
  UpdateStudentProfileResponse,
} from '../services/apiClient';
import type {
  ClassroomId,
  Gender,
  StaffAccount,
  StudentRecord,
} from '../types/academy';

export const DEFAULT_CORRECTION_TARGET = {
  studentId: '4011',
  expectedClassroomId: 'train' as ClassroomId,
  allowedCurrentNames: ['بندر بوعيران', 'بندر بو عيران'] as const,
  newName: 'رغد بوعيران',
  newGender: 'girl' as Gender,
  reason: 'تصحيح خطأ إدخال اسم الطالبة ونوع الشخصية بعد تأكيد المشرفة',
};

export interface ProfileCorrectionActor {
  role?: string;
  active?: boolean;
}

export function isSupervisorProfileCorrectionAuthorized(
  actor: ProfileCorrectionActor | null | undefined
): boolean {
  return Boolean(actor && actor.role === 'supervisor' && actor.active !== false);
}

export interface ProfileCorrectionValidationResult {
  ok: boolean;
  error?: string;
  student?: StudentRecord;
  exactCurrentName?: string;
  classroomId?: ClassroomId;
  newName?: string;
  newGender?: Gender;
  reason?: string;
}

export function validateProfileCorrectionTarget(params: {
  actor: ProfileCorrectionActor | null | undefined;
  students: StudentRecord[];
  studentId?: string;
  expectedClassroomId?: ClassroomId;
  allowedCurrentNames?: readonly string[];
  newName?: string;
  newGender?: Gender;
  reason?: string;
}): ProfileCorrectionValidationResult {
  const {
    actor,
    students,
    studentId = DEFAULT_CORRECTION_TARGET.studentId,
    expectedClassroomId = DEFAULT_CORRECTION_TARGET.expectedClassroomId,
    allowedCurrentNames = DEFAULT_CORRECTION_TARGET.allowedCurrentNames,
    newName = DEFAULT_CORRECTION_TARGET.newName,
    newGender = DEFAULT_CORRECTION_TARGET.newGender,
    reason = DEFAULT_CORRECTION_TARGET.reason,
  } = params;

  if (!isSupervisorProfileCorrectionAuthorized(actor)) {
    return {
      ok: false,
      error: 'هذه العملية متاحة للمشرفة النشطة فقط.',
    };
  }

  const targetId = studentId.trim();
  const student = students.find((s) => s.id === targetId);
  if (!student) {
    return {
      ok: false,
      error: `لم يتم العثور على الحساب رقم (${targetId}) في قائمة الطلاب الحالية.`,
    };
  }

  if (student.classroomId !== expectedClassroomId) {
    const actualClassLabel = CLASSROOMS[student.classroomId]?.name ?? student.classroomId;
    const expectedClassLabel =
      CLASSROOMS[expectedClassroomId]?.name ?? expectedClassroomId;
    return {
      ok: false,
      error: `تم إيقاف التصحيح: الحساب (${targetId}) موجود في "${actualClassLabel}" وليس في الفصل المتوقع "${expectedClassLabel}".`,
    };
  }

  // Exact literal check against Firestore name — never silently strip/alter spaces
  const literalCurrentName = typeof student.name === 'string' ? student.name : '';
  if (!allowedCurrentNames.includes(literalCurrentName)) {
    return {
      ok: false,
      error: `تم إيقاف التصحيح: الاسم الحالي المسجل هو "${literalCurrentName}" ولا يطابق أحد الشكلين المتوقعين (${allowedCurrentNames.join(' أو ')}).`,
    };
  }

  return {
    ok: true,
    student,
    exactCurrentName: literalCurrentName,
    classroomId: student.classroomId,
    newName,
    newGender,
    reason,
  };
}

export interface StudentProfileCorrectionModalProps {
  isOpen: boolean;
  actor: StaffAccount;
  students: StudentRecord[];
  syncReady: boolean;
  onConfirmUpdate: (
    payload: UpdateStudentProfileRequest
  ) => Promise<UpdateStudentProfileResponse>;
  onClose: () => void;
}

export const StudentProfileCorrectionModal: React.FC<
  StudentProfileCorrectionModalProps
> = ({ isOpen, actor, students, syncReady, onConfirmUpdate, onClose }) => {
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    type: 'success' | 'error';
    message: string;
    auditLogId?: string;
    avatarUpdated?: boolean;
    authDisplayNameUpdated?: boolean;
  } | null>(null);
  const submitLockRef = useRef(false);

  const validation = useMemo(
    () =>
      validateProfileCorrectionTarget({
        actor,
        students,
      }),
    [actor, students]
  );

  if (!isOpen || !isSupervisorProfileCorrectionAuthorized(actor)) {
    return null;
  }

  const handleConfirm = async () => {
    if (
      submitLockRef.current ||
      submitting ||
      !syncReady ||
      !validation.ok ||
      !validation.student ||
      !validation.exactCurrentName ||
      result?.type === 'success'
    ) {
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    setResult(null);

    try {
      const response = await onConfirmUpdate({
        studentId: validation.student.id,
        expectedCurrentName: validation.exactCurrentName,
        name: validation.newName ?? DEFAULT_CORRECTION_TARGET.newName,
        gender: validation.newGender ?? DEFAULT_CORRECTION_TARGET.newGender,
        reason: validation.reason ?? DEFAULT_CORRECTION_TARGET.reason,
      });
      setResult({
        type: 'success',
        message: `تم تصحيح اسم الحساب (${response.student.id}) إلى "${response.student.name}" بنجاح مع الحفاظ على جميع بياناته الأخرى.`,
        auditLogId: response.auditLogId,
        avatarUpdated: response.avatarUpdated,
        authDisplayNameUpdated: response.authDisplayNameUpdated,
      });
    } catch (err) {
      setResult({
        type: 'error',
        message:
          err instanceof Error && err.message
            ? err.message
            : 'تعذر حفظ تصحيح الاسم، لم يتم تأكيد أي تغيير.',
      });
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleSafeClose = () => {
    if (submitting) return;
    setResult(null);
    onClose();
  };

  const currentGender = validation.student?.avatar?.gender;
  const classroomLabel = validation.classroomId
    ? `${CLASSROOMS[validation.classroomId].name} (${validation.classroomId})`
    : `${CLASSROOMS[DEFAULT_CORRECTION_TARGET.expectedClassroomId].name} (${DEFAULT_CORRECTION_TARGET.expectedClassroomId})`;

  const confirmDisabled =
    !syncReady || !validation.ok || submitting || result?.type === 'success';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="تصحيح اسم وشخصية طالب"
      data-testid="modal-profile-correction"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-indigo-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 font-display">
                تصحيح اسم/شخصية طالب
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                إجراء آمن للمشرفة فقط — لا يتم أي تعديل تلقائي قبل الضغط على زر التأكيد.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={handleSafeClose}
            aria-label="إغلاق نافذة تصحيح الاسم"
            className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-50 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 text-slate-600" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!syncReady && (
            <div
              role="status"
              className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-xs font-bold flex items-center gap-2"
            >
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>جارٍ مزامنة بيانات الطلاب من Firestore قبل التحقق...</span>
            </div>
          )}

          {syncReady && !validation.ok && result?.type !== 'success' && (
            <div
              role="alert"
              data-testid="profile-correction-validation-error"
              className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs font-bold flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{validation.error}</span>
            </div>
          )}

          {validation.ok && validation.student && (
            <div
              data-testid="profile-correction-preview"
              className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5 text-xs sm:text-sm"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <span className="text-slate-600 font-semibold">رقم الطالب</span>
                <span className="font-extrabold text-slate-900 tabular-nums">
                  {validation.student.id}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <span className="text-slate-600 font-semibold">الفصل</span>
                <span className="font-extrabold text-slate-900">
                  {classroomLabel}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <span className="text-slate-600 font-semibold">
                  الاسم الحالي (حرفيًا)
                </span>
                <span className="font-extrabold text-rose-700">
                  {validation.exactCurrentName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <span className="text-slate-600 font-semibold">الاسم الجديد</span>
                <span className="font-extrabold text-emerald-700">
                  {DEFAULT_CORRECTION_TARGET.newName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <span className="text-slate-600 font-semibold">الشخصية</span>
                <span className="font-extrabold text-slate-900">
                  {currentGender === 'boy' ? 'ولد (boy)' : 'بنت (girl)'} ← بنت (girl)
                </span>
              </div>
              <div className="text-xs text-slate-600 leading-relaxed pt-1">
                <strong className="text-slate-800">سبب التصحيح:</strong>{' '}
                {DEFAULT_CORRECTION_TARGET.reason}
              </div>
            </div>
          )}

          <div className="p-3 rounded-xl border border-indigo-100 bg-indigo-50/50 text-[11px] text-indigo-950 flex items-start gap-2 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
            <span>
              تُستخدم جلسة المشرفة الموثّقة تلقائيًا دون طلب رمز PIN أو Bearer
              Token. تبقى جميع بيانات الحساب الأخرى (UID، رقم الدخول، PIN، النجوم،
              الأوسمة، التسجيلات، التقييمات، وسجل الإنشاء القديم) كما هي دون تغيير.
            </span>
          </div>

          {result && (
            <div
              role={result.type === 'error' ? 'alert' : 'status'}
              data-testid={`profile-correction-result-${result.type}`}
              className={`p-3.5 rounded-xl border text-xs font-bold space-y-1 ${
                result.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <div className="flex items-start gap-2">
                {result.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{result.message}</span>
              </div>
              {result.type === 'success' && (
                <div className="text-[11px] font-semibold text-emerald-700 pr-6 space-y-0.5">
                  <div>
                    تحديث Firebase Auth displayName:{' '}
                    {result.authDisplayNameUpdated ? 'تم' : 'مطابق مسبقًا'}
                  </div>
                  <div>
                    تصحيح الشخصية واللون:{' '}
                    {result.avatarUpdated ? 'تم إلى girl (#F472B6)' : 'لم يتطلب تغييرًا'}
                  </div>
                  {result.auditLogId && (
                    <div className="tabular-nums">
                      مرجع سجل التدقيق: {result.auditLogId}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={submitting}
              onClick={handleSafeClose}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs sm:text-sm font-bold cursor-pointer"
            >
              {result?.type === 'success' ? 'إغلاق' : 'إلغاء'}
            </button>
            <button
              type="button"
              data-testid="btn-confirm-profile-correction"
              disabled={confirmDisabled}
              onClick={() => void handleConfirm()}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserCheck className="w-4 h-4" />
              )}
              {submitting
                ? 'جارٍ حفظ التصحيح...'
                : result?.type === 'success'
                ? 'تم حفظ التصحيح'
                : 'تأكيد تصحيح الاسم وحفظه'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
