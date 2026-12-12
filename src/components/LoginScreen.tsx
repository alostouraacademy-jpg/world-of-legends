import React, { useState } from 'react';
import {
  BookOpen,
  Compass,
  GraduationCap,
  KeyRound,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  ACADEMY_TAGLINE,
  CLASSROOMS,
  CLASSROOM_LIST,
  STAFF_ACCOUNTS,
} from '../data/academyData';
import { audioService } from '../services/audioService';
import { authenticateStaff, authenticateStudent } from '../services/storageService';
import { ClassroomId, StaffAccount, StudentRecord } from '../types/academy';

interface LoginScreenProps {
  students: StudentRecord[];
  onStudentLogin: (student: StudentRecord) => void;
  onStaffLogin: (staff: StaffAccount) => void;
}

type LoginTab = 'student' | 'teacher' | 'supervisor';

export const LoginScreen: React.FC<LoginScreenProps> = ({
  students,
  onStudentLogin,
  onStaffLogin,
}) => {
  const [tab, setTab] = useState<LoginTab>('student');
  const [studentId, setStudentId] = useState('1001');
  const [studentPin, setStudentPin] = useState('1234');
  const [selectedTeacherId, setSelectedTeacherId] = useState(STAFF_ACCOUNTS[0].id);
  const [staffPin, setStaffPin] = useState('1111');
  const [supervisorPin, setSupervisorPin] = useState('9999');
  const [error, setError] = useState('');

  const teachers = STAFF_ACCOUNTS.filter((s) => s.role === 'teacher');
  const supervisor = STAFF_ACCOUNTS.find((s) => s.role === 'supervisor')!;

  const quickDemoStudents: { classroomId: ClassroomId; student: StudentRecord }[] =
    CLASSROOM_LIST.map((c) => ({
      classroomId: c.id,
      student: students.find((s) => s.classroomId === c.id)!,
    }));

  const handleStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const found = authenticateStudent(students, studentId, studentPin);
    if (!found) {
      setError('رقم الطالب أو الرمز السري غير صحيح. جرب مثلًا رقم 1001 والرمز 1234.');
      return;
    }
    audioService.playSuccess();
    audioService.speakArabic(`أهلًا بك يا ${found.name} في أكاديمية الأسطورة العالمية`);
    onStudentLogin(found);
  };

  const handleQuickDemo = (student: StudentRecord) => {
    audioService.playSuccess();
    audioService.speakArabic(`مرحبًا يا ${student.name}، هيا نستكشف المدينة!`);
    onStudentLogin(student);
  };

  const handleTeacherSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const found = authenticateStaff(selectedTeacherId, staffPin);
    if (!found) {
      setError('الرمز السري للمعلمة غير صحيح (الرمز التجريبي: 1111).');
      return;
    }
    audioService.playClick();
    onStaffLogin(found);
  };

  const handleSupervisorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const found = authenticateStaff(supervisor.id, supervisorPin);
    if (!found) {
      setError('الرمز السري للمشرفة غير صحيح (الرمز التجريبي: 9999).');
      return;
    }
    audioService.playClick();
    onStaffLogin(found);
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
          <span className="whitespace-nowrap shrink-0 tabular-nums">١٢٢ طفلًا</span>
        </nav>

        <button
          type="button"
          onClick={() => handleQuickDemo(quickDemoStudents[0].student)}
          className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          دخول سريع للتجربة
        </button>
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
                      {cls.grade} · {cls.count} طفلًا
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
                onClick={() => {
                  setTab('student');
                  setError('');
                }}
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
                onClick={() => {
                  setTab('teacher');
                  setError('');
                }}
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
                onClick={() => {
                  setTab('supervisor');
                  setError('');
                }}
                className={`py-2.5 px-3 rounded-lg text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'supervisor'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                المشرفة
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium">
                {error}
              </div>
            )}

            {/* TAB 1: STUDENT LOGIN */}
            {tab === 'student' && (
              <div>
                <h2 className="text-xl font-bold text-slate-900 mb-1 font-display">
                  بوابة البطل الصغير
                </h2>
                <p className="text-sm text-slate-500 mb-5">
                  أدخل رقم الطالب والرمز السري المكوّن من ٤ أرقام (بيانات تجريبية افتراضية)
                </p>

                <form onSubmit={handleStudentSubmit} className="space-y-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      رقم الطالب
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      placeholder="مثال: 1001"
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 text-slate-900 font-mono-num text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      الرمز السري (٤ أرقام)
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={studentPin}
                      onChange={(e) => setStudentPin(e.target.value)}
                      placeholder="1234"
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 text-slate-900 font-mono-num text-base tracking-widest focus:outline-none focus:ring-2 focus:ring-amber-500"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3.5 px-5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-base transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-5 h-5" />
                    دخول المدينة ثلاثية الأبعاد
                  </button>
                </form>

                {/* Quick Demo Child Pickers */}
                <div className="mt-6 pt-5 border-t border-slate-200">
                  <p className="text-xs font-semibold text-slate-500 mb-3">
                    تجربة فورية لحساب طفل افتراضي من كل فصل (الرمز السري للجميع: 1234):
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {quickDemoStudents.map(({ classroomId, student }) => (
                      <button
                        key={student.id}
                        type="button"
                        onClick={() => handleQuickDemo(student)}
                        className="p-2.5 rounded-xl border border-slate-200 hover:border-amber-400 hover:bg-amber-50/50 text-right transition-colors cursor-pointer"
                      >
                        <div className="text-sm font-bold text-slate-900 truncate">
                          {student.name}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {CLASSROOMS[classroomId].districtName} · #{student.id}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: TEACHER LOGIN */}
            {tab === 'teacher' && (
              <div>
                <h2 className="text-xl font-bold text-slate-900 mb-1 font-display">
                  بوابة المعلمات
                </h2>
                <p className="text-sm text-slate-500 mb-5">
                  اختر اسم المعلمة لمتابعة الفصول والمواد المسندة إليها فقط (الرمز: 1111)
                </p>

                <form onSubmit={handleTeacherSubmit} className="space-y-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      المعلمة
                    </label>
                    <select
                      value={selectedTeacherId}
                      onChange={(e) => setSelectedTeacherId(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 text-slate-900 text-sm font-medium bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    >
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} — {t.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      الرمز السري
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={staffPin}
                      onChange={(e) => setStaffPin(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 font-mono-num text-base tracking-widest focus:outline-none focus:ring-2 focus:ring-sky-500"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3.5 px-5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-base transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <BookOpen className="w-5 h-5" />
                    دخول لوحة المعلمة
                  </button>
                </form>
              </div>
            )}

            {/* TAB 3: SUPERVISOR LOGIN */}
            {tab === 'supervisor' && (
              <div>
                <h2 className="text-xl font-bold text-slate-900 mb-1 font-display">
                  بوابة المشرفة العامة
                </h2>
                <p className="text-sm text-slate-500 mb-5">
                  دخول {supervisor.name} بصلاحيات كاملة على جميع الفصول والمعلمات والواجبات والتقارير
                </p>

                <form onSubmit={handleSupervisorSubmit} className="space-y-4">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-sm">
                        {supervisor.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {supervisor.title}
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      رمز المشرفة السري (التجريبي: 9999)
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={supervisorPin}
                      onChange={(e) => setSupervisorPin(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 font-mono-num text-base tracking-widest focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-base transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <UserCheck className="w-5 h-5" />
                    دخول لوحة الإشراف العام
                  </button>
                </form>
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" />
              بيانات تجريبية آمنة بدون أسماء حقيقية
            </span>
            <span className="flex items-center gap-1.5 tabular-nums">
              <Users className="w-3.5 h-3.5" />
              ١٢٢ حسابًا تجريبيًا
            </span>
          </div>
        </section>
      </main>
    </div>
  );
};
