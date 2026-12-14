import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Eye,
  GraduationCap,
  KeyRound,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  ACADEMY_TAGLINE,
  CLASSROOM_LIST,
  toArabicDigits,
} from '../data/academyData';
import {
  apiClient,
  type BootstrapSupervisorRequest,
  type BootstrapSupervisorResponse,
} from '../services/apiClient';
import { audioService } from '../services/audioService';
import {
  AuthSessionError,
  authSessionService,
  type AuthenticatedSession,
} from '../services/authSessionService';

interface LoginScreenProps {
  externalError?: string | null;
  configError?: string | null;
  onAuthenticated?: (session: AuthenticatedSession) => void;
  onOpenDesignPreview?: () => void;
  onBootstrapSupervisor?: (
    payload: BootstrapSupervisorRequest
  ) => Promise<BootstrapSupervisorResponse>;
  sessionService?: {
    signInStudent: (studentId: string, pin: string) => Promise<AuthenticatedSession>;
    signInStaff: (
      portalRole: 'teacher' | 'supervisor',
      email: string,
      password: string
    ) => Promise<AuthenticatedSession>;
  };
}

type LoginTab = 'student' | 'teacher' | 'supervisor';

function hasSupervisorBootstrapQueryFlag(): boolean {
  if (typeof window === 'undefined' || !window.location) {
    return false;
  }
  try {
    return (
      new URLSearchParams(window.location.search).get('setup') === 'supervisor'
    );
  } catch {
    return false;
  }
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  externalError,
  configError,
  onAuthenticated,
  onOpenDesignPreview,
  onBootstrapSupervisor = (payload) =>
    apiClient.bootstrapFirstSupervisor(payload),
  sessionService = authSessionService,
}) => {
  const initialSetupRequested = hasSupervisorBootstrapQueryFlag();
  const [tab, setTab] = useState<LoginTab>(
    initialSetupRequested ? 'supervisor' : 'student'
  );
  const [studentId, setStudentId] = useState('');
  const [studentPin, setStudentPin] = useState('');
  const [teacherEmail, setTeacherEmail] = useState('');
  const [teacherPassword, setTeacherPassword] = useState('');
  const [supervisorEmail, setSupervisorEmail] = useState('');
  const [supervisorPassword, setSupervisorPassword] = useState('');
  const [showBootstrapSetup, setShowBootstrapSetup] = useState(
    initialSetupRequested
  );
  const [bootstrapName, setBootstrapName] = useState('');
  const [bootstrapEmail, setBootstrapEmail] = useState('');
  const [bootstrapPassword, setBootstrapPassword] = useState('');
  const [bootstrapConfirmPassword, setBootstrapConfirmPassword] = useState('');
  const [bootstrapSecret, setBootstrapSecret] = useState('');
  const [bootstrapSuccessMessage, setBootstrapSuccessMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const activeError = error || externalError || '';
  const isBlockedByConfig = Boolean(configError);

  const wipeBootstrapSecrets = () => {
    setBootstrapPassword('');
    setBootstrapConfirmPassword('');
    setBootstrapSecret('');
  };

  const switchTab = (nextTab: LoginTab) => {
    setTab(nextTab);
    setError('');
    setBootstrapSuccessMessage('');
    setStudentPin('');
    setTeacherPassword('');
    setSupervisorPassword('');
    setShowBootstrapSetup(false);
    wipeBootstrapSecrets();
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isBlockedByConfig) return;
    setError('');
    setIsSubmitting(true);

    try {
      const session = await sessionService.signInStudent(studentId, studentPin);
      setStudentPin('');
      if (session.role === 'student') {
        audioService.playSuccess();
        audioService.speakArabic(
          `أَهْلًا وَمَرْحَبًا، يَا ${session.student.name}! فِي أَكَادِيمِيَّةِ الْأُسْطُورَةِ الْعَالَمِيَّةِ.`
        );
      }
      onAuthenticated?.(session);
    } catch (err) {
      setStudentPin('');
      if (err instanceof AuthSessionError) {
        if (err.retryAfterSec) {
          setError(`${err.message} (الانتظار: ${err.retryAfterSec} ثانية)`);
        } else {
          setError(err.message);
        }
      } else {
        setError('تعذر تسجيل دخول الطالب. يرجى التحقق من البيانات والمحاولة مجددًا.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTeacherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isBlockedByConfig) return;
    setError('');
    setIsSubmitting(true);

    try {
      const session = await sessionService.signInStaff(
        'teacher',
        teacherEmail,
        teacherPassword
      );
      setTeacherPassword('');
      audioService.playClick();
      onAuthenticated?.(session);
    } catch (err) {
      setTeacherPassword('');
      if (err instanceof AuthSessionError) {
        setError(err.message);
      } else {
        setError('تعذر تسجيل دخول المعلمة. يرجى التحقق من البريد الإلكتروني وكلمة المرور.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSupervisorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isBlockedByConfig) return;
    setError('');
    setBootstrapSuccessMessage('');
    setIsSubmitting(true);

    try {
      const session = await sessionService.signInStaff(
        'supervisor',
        supervisorEmail,
        supervisorPassword
      );
      setSupervisorPassword('');
      audioService.playClick();
      onAuthenticated?.(session);
    } catch (err) {
      setSupervisorPassword('');
      if (err instanceof AuthSessionError) {
        setError(err.message);
      } else {
        setError('تعذر تسجيل دخول المشرفة. يرجى التحقق من البريد الإلكتروني وكلمة المرور.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSupervisorBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const cleanName = bootstrapName.replace(/\s+/g, ' ').trim();
    const cleanEmail = bootstrapEmail.trim().toLowerCase();
    const cleanSecret = bootstrapSecret.trim();

    if (cleanName.length < 2 || cleanName.length > 80) {
      setError('يرجى إدخال اسم المشرفة العامة (من حرفين إلى ٨٠ حرفًا).');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    if (bootstrapPassword.length < 10) {
      setError('كلمة المرور يجب أن تتكوّن من ١٠ خانات على الأقل.');
      return;
    }
    if (bootstrapPassword !== bootstrapConfirmPassword) {
      setError('كلمتا المرور غير متطابقتين.');
      return;
    }
    if (cleanSecret.length < 16) {
      setError('رمز التهيئة السري يجب أن يطابق القيمة المضبوطة في Netlify (١٦ خانة فأكثر).');
      return;
    }

    setError('');
    setBootstrapSuccessMessage('');
    setIsSubmitting(true);

    try {
      const res = await onBootstrapSupervisor({
        name: cleanName,
        email: cleanEmail,
        password: bootstrapPassword,
        bootstrapSecret: cleanSecret,
      });

      wipeBootstrapSecrets();
      setBootstrapName('');
      setBootstrapEmail('');
      setSupervisorEmail(res.supervisor.email);
      setShowBootstrapSetup(false);
      setBootstrapSuccessMessage(
        `تم إنشاء أول حساب للمشرفة العامة (${res.supervisor.email}) بنجاح. تذكري الآن تعطيل متغيري التهيئة في Netlify ثم سجلي الدخول أدناه.`
      );
    } catch (err) {
      wipeBootstrapSecrets();
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'تعذر إتمام تهيئة حساب المشرفة. تحققي من إعدادات الخادم ورمز التهيئة.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-100 via-white to-amber-50 text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-8 border-b border-slate-200/80">
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-sm">
            <Compass className="w-6 h-6" />
          </div>
          <span className="text-xl font-extrabold text-slate-900 font-display">
            أكاديمية الأسطورة العالمية
          </span>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <span className="whitespace-nowrap shrink-0">World of Legends</span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="whitespace-nowrap shrink-0">رحلة ١٠ أيام</span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="whitespace-nowrap shrink-0">٤ أحياء تعليمية</span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="whitespace-nowrap shrink-0 tabular-nums">
            {toArabicDigits(
              CLASSROOM_LIST.reduce((total, cls) => total + cls.count, 0)
            )}{' '}
            طفلًا
          </span>
        </nav>

        <div className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          دخول آمن معتمد
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-8 md:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Right Column (RTL first): Hero Story & 4 Neighborhoods */}
        <section className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-2xl p-6 md:p-8 shadow-sm">
          <div>
            <p className="text-sm font-semibold text-amber-700 mb-3">
              مدينة تعليمية تفاعلية ثلاثية الأبعاد لمرحلة الروضة
            </p>
            <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 leading-tight mb-4 text-balance font-display">
              {ACADEMY_TAGLINE}
            </h1>
            <p className="text-base text-slate-600 leading-relaxed mb-6 max-w-2xl">
              يتجول الطفل بحرية بشخصيته الثلاثية الأبعاد داخل مدينة الأسطورة، يزور الأحياء الأربعة،
              يدخل المباني التعليمية الستة، وينجز واجباته اليومية في رحلة ممتعة تمتد لعشرة أيام.
            </p>

            {/* 4 Neighborhoods Overview */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
              {CLASSROOM_LIST.map((cls) => (
                <div
                  key={cls.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/70"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <h3 className="font-bold text-slate-900 text-base font-display">
                      {cls.districtName}
                    </h3>
                    <span className="text-xs font-semibold text-slate-500 tabular-nums">
                      {cls.grade} · {toArabicDigits(cls.count)} طفلًا
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {cls.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* 6 Buildings Summary Row */}
          <div className="pt-5 border-t border-slate-200 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-600">
            <span className="flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4 text-amber-600" />
              قلعة الأسطورة
            </span>
            <span>برج اللغات (الإنجليزية)</span>
            <span aria-hidden="true">·</span>
            <span>بيت القراءة (نور البيان)</span>
            <span aria-hidden="true">·</span>
            <span>قبة النور (القرآن الكريم)</span>
            <span aria-hidden="true">·</span>
            <span>مدينة الأرقام (الحساب)</span>
            <span aria-hidden="true">·</span>
            <span>ساحة الأبطال</span>
          </div>
        </section>

        {/* Left Column (RTL second): Role-Separated Login Card */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 md:p-8 shadow-sm flex flex-col justify-between">
          <div>
            {/* Role Tabs */}
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl mb-6">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => switchTab('student')}
                className={`py-2.5 px-3 rounded-lg text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'student'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                دخول الطفل
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => switchTab('teacher')}
                className={`py-2.5 px-3 rounded-lg text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'teacher'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                المعلمة
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => switchTab('supervisor')}
                className={`py-2.5 px-3 rounded-lg text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'supervisor'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                المشرفة
              </button>
            </div>

            {configError && (
              <div
                role="alert"
                className="mb-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-start gap-2 leading-relaxed"
              >
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{configError}</span>
              </div>
            )}

            {activeError && (
              <div
                role="alert"
                className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium"
              >
                {activeError}
              </div>
            )}

            {/* TAB 1: STUDENT LOGIN */}
            {tab === 'student' && (
              <div>
                <h2 className="text-xl font-bold text-slate-900 mb-1 font-display">
                  بوابة البطل الصغير
                </h2>
                <p className="text-sm text-slate-500 mb-5">
                  أدخل رقم الطالب والرمز السري المكوّن من ٤ أرقام للدخول إلى حسابك.
                </p>

                <form onSubmit={handleStudentSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-student-id"
                      className="block text-sm font-semibold text-slate-700 mb-1.5"
                    >
                      رقم الطالب
                    </label>
                    <input
                      id="login-student-id"
                      type="text"
                      inputMode="numeric"
                      maxLength={8}
                      autoComplete="off"
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      placeholder="أدخل رقم الطالب"
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 text-slate-900 font-mono-num text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                      required
                      disabled={isSubmitting || isBlockedByConfig}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="login-student-pin"
                      className="block text-sm font-semibold text-slate-700 mb-1.5"
                    >
                      الرمز السري (٤ أرقام)
                    </label>
                    <input
                      id="login-student-pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      autoComplete="off"
                      value={studentPin}
                      onChange={(e) => setStudentPin(e.target.value)}
                      placeholder="••••"
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 text-slate-900 font-mono-num text-base tracking-widest focus:outline-none focus:ring-2 focus:ring-amber-500"
                      required
                      disabled={isSubmitting || isBlockedByConfig}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmitting || isBlockedByConfig}
                    className="w-full py-3.5 px-5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-base transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Sparkles className="w-5 h-5" />
                    )}
                    {isSubmitting ? 'جارٍ التحقق من الحساب...' : 'دخول المدينة ثلاثية الأبعاد'}
                  </button>
                </form>

                {onOpenDesignPreview && (
                  <div className="mt-4 pt-4 border-t border-slate-200 space-y-2">
                    <button
                      type="button"
                      onClick={onOpenDesignPreview}
                      className="w-full py-2.5 px-4 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Eye className="w-4 h-4 shrink-0" />
                      <span>معاينة تجريبية لتصميم واجهة الطالب</span>
                    </button>
                    <p className="text-xs text-slate-500 text-center">
                      وضع معاينة ببيانات وهمية للمراجعة التصميمية على الهاتف دون تسجيل دخول
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: TEACHER LOGIN */}
            {tab === 'teacher' && (
              <div>
                <h2 className="text-xl font-bold text-slate-900 mb-1 font-display">
                  بوابة المعلمات
                </h2>
                <p className="text-sm text-slate-500 mb-5">
                  سجّلي الدخول بالبريد الإلكتروني وكلمة المرور لمتابعة الفصول والمواد المسندة إليك فقط.
                </p>

                <form onSubmit={handleTeacherSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-teacher-email"
                      className="block text-sm font-semibold text-slate-700 mb-1.5"
                    >
                      البريد الإلكتروني للمعلمة
                    </label>
                    <input
                      id="login-teacher-email"
                      type="email"
                      autoComplete="username"
                      value={teacherEmail}
                      onChange={(e) => setTeacherEmail(e.target.value)}
                      placeholder="teacher@academy.example"
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                      required
                      disabled={isSubmitting || isBlockedByConfig}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="login-teacher-password"
                      className="block text-sm font-semibold text-slate-700 mb-1.5"
                    >
                      كلمة المرور
                    </label>
                    <input
                      id="login-teacher-password"
                      type="password"
                      autoComplete="current-password"
                      value={teacherPassword}
                      onChange={(e) => setTeacherPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-sky-500"
                      required
                      disabled={isSubmitting || isBlockedByConfig}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmitting || isBlockedByConfig}
                    className="w-full py-3.5 px-5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-base transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <BookOpen className="w-5 h-5" />
                    )}
                    {isSubmitting ? 'جارٍ التحقق...' : 'دخول لوحة المعلمة'}
                  </button>
                </form>
              </div>
            )}

            {/* TAB 3: SUPERVISOR LOGIN & ONE-TIME BOOTSTRAP */}
            {tab === 'supervisor' && !showBootstrapSetup && (
              <div>
                <h2 className="text-xl font-bold text-slate-900 mb-1 font-display">
                  بوابة المشرفة العامة
                </h2>
                <p className="text-sm text-slate-500 mb-5">
                  دخول المشرفة العامة بالبريد الإلكتروني وكلمة المرور المعتمدة لمتابعة جميع الفصول والمعلمات.
                </p>

                {bootstrapSuccessMessage && (
                  <div
                    role="status"
                    className="mb-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-bold flex items-start gap-2 leading-relaxed"
                  >
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{bootstrapSuccessMessage}</span>
                  </div>
                )}

                <form onSubmit={handleSupervisorSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-supervisor-email"
                      className="block text-sm font-semibold text-slate-700 mb-1.5"
                    >
                      البريد الإلكتروني للمشرفة
                    </label>
                    <input
                      id="login-supervisor-email"
                      type="email"
                      autoComplete="username"
                      value={supervisorEmail}
                      onChange={(e) => setSupervisorEmail(e.target.value)}
                      placeholder="supervisor@academy.example"
                      className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-slate-300 text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                      disabled={isSubmitting || isBlockedByConfig}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="login-supervisor-password"
                      className="block text-sm font-semibold text-slate-700 mb-1.5"
                    >
                      كلمة المرور
                    </label>
                    <input
                      id="login-supervisor-password"
                      type="password"
                      autoComplete="current-password"
                      value={supervisorPassword}
                      onChange={(e) => setSupervisorPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-slate-300 text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                      disabled={isSubmitting || isBlockedByConfig}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmitting || isBlockedByConfig}
                    className="w-full min-h-[48px] py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-base transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <UserCheck className="w-5 h-5" />
                    )}
                    {isSubmitting ? 'جارٍ التحقق...' : 'دخول لوحة الإشراف العام'}
                  </button>
                </form>

                <div className="mt-4 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      setError('');
                      setBootstrapSuccessMessage('');
                      setShowBootstrapSetup(true);
                    }}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4 text-emerald-700" />
                    تهيئة أول حساب مشرفة (استخدام مؤقت لمرة واحدة)
                  </button>
                </div>
              </div>
            )}

            {tab === 'supervisor' && showBootstrapSetup && (
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 font-display">
                    تهيئة أول حساب للمشرفة
                  </h2>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      setError('');
                      setShowBootstrapSetup(false);
                      wipeBootstrapSecrets();
                    }}
                    className="min-h-[44px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <ArrowRight className="w-4 h-4" />
                    رجوع
                  </button>
                </div>

                <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    واجهة مؤقتة لمرة واحدة فقط. يشترط تفعيل متغيرات التهيئة في Netlify، ويُغلق المسار تلقائيًا فور إنشاء أول حساب.
                  </span>
                </div>

                <form onSubmit={handleSupervisorBootstrapSubmit} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="bootstrap-sup-name"
                      className="block text-sm font-semibold text-slate-700 mb-1"
                    >
                      اسم المشرفة العامة
                    </label>
                    <input
                      id="bootstrap-sup-name"
                      type="text"
                      maxLength={80}
                      autoComplete="name"
                      value={bootstrapName}
                      onChange={(e) => setBootstrapName(e.target.value)}
                      placeholder="مثال: أ. رقية أحمد"
                      className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                      disabled={isSubmitting}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bootstrap-sup-email"
                      className="block text-sm font-semibold text-slate-700 mb-1"
                    >
                      البريد الإلكتروني المعتمد للمشرفة
                    </label>
                    <input
                      id="bootstrap-sup-email"
                      type="email"
                      autoComplete="email"
                      value={bootstrapEmail}
                      onChange={(e) => setBootstrapEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                      disabled={isSubmitting}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bootstrap-sup-password"
                      className="block text-sm font-semibold text-slate-700 mb-1"
                    >
                      كلمة المرور الجديدة (١٠ خانات فأكثر، أحرف وأرقام/رموز)
                    </label>
                    <input
                      id="bootstrap-sup-password"
                      type="password"
                      minLength={10}
                      autoComplete="new-password"
                      value={bootstrapPassword}
                      onChange={(e) => setBootstrapPassword(e.target.value)}
                      placeholder="••••••••••"
                      className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                      disabled={isSubmitting}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bootstrap-sup-confirm"
                      className="block text-sm font-semibold text-slate-700 mb-1"
                    >
                      تأكيد كلمة المرور
                    </label>
                    <input
                      id="bootstrap-sup-confirm"
                      type="password"
                      minLength={10}
                      autoComplete="new-password"
                      value={bootstrapConfirmPassword}
                      onChange={(e) =>
                        setBootstrapConfirmPassword(e.target.value)
                      }
                      placeholder="••••••••••"
                      className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                      disabled={isSubmitting}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bootstrap-sup-secret"
                      className="block text-sm font-semibold text-slate-700 mb-1"
                    >
                      رمز التهيئة السري (من إعدادات Netlify)
                    </label>
                    <input
                      id="bootstrap-sup-secret"
                      type="password"
                      autoComplete="off"
                      value={bootstrapSecret}
                      onChange={(e) => setBootstrapSecret(e.target.value)}
                      placeholder="أدخلي رمز التهيئة المؤقت"
                      className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                      disabled={isSubmitting}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full min-h-[48px] py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-base transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-5 h-5" />
                    )}
                    {isSubmitting
                      ? 'جارٍ إنشاء الحساب وتأمينه...'
                      : 'إنشاء حساب المشرفة العامة'}
                  </button>
                </form>
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" />
              مصادقة موثقة عبر Firebase
            </span>
            <span className="flex items-center gap-1.5 tabular-nums">
              <Users className="w-3.5 h-3.5" />
              ٤ فصول تعليمية
            </span>
          </div>
        </section>
      </main>
    </div>
  );
};
