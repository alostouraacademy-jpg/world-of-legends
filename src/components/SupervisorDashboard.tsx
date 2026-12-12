import React, { useMemo, useState } from 'react';
import {
  Download,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  CLASSROOMS,
  CLASSROOM_LIST,
  STAFF_ACCOUNTS,
  SUBJECT_LIST,
  getStatusLabel,
  toArabicDigits,
} from '../data/academyData';
import {
  ClassroomId,
  StaffAccount,
  StudentRecord,
  SubjectId,
  TaskStatus,
} from '../types/academy';

interface SupervisorDashboardProps {
  supervisor: StaffAccount;
  students: StudentRecord[];
  onApproveTask: (
    studentId: string,
    day: number,
    subjectId: SubjectId,
    status: TaskStatus,
    note?: string
  ) => void;
  onResetDemoData: () => void;
  onLogout: () => void;
}

export const SupervisorDashboard: React.FC<SupervisorDashboardProps> = ({
  supervisor,
  students,
  onApproveTask,
  onResetDemoData,
  onLogout,
}) => {
  const [selectedDay, setSelectedDay] = useState(1);
  const [classroomFilter, setClassroomFilter] = useState<ClassroomId | 'all'>('all');
  const [subjectFilter, setSubjectFilter] = useState<SubjectId>('english');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'students' | 'teachers' | 'reports'>('students');

  const teachers = STAFF_ACCOUNTS.filter((s) => s.role === 'teacher');

  const summary = useMemo(() => {
    let totalTasks = 0;
    let completed = 0;
    let pending = 0;
    for (const st of students) {
      const dayTasks = st.days[selectedDay];
      if (!dayTasks) continue;
      for (const subj of SUBJECT_LIST) {
        totalTasks++;
        const status = dayTasks[subj.id].status;
        if (status === 'auto_approved' || status === 'teacher_approved') completed++;
        else if (status === 'pending_review') pending++;
      }
    }
    return {
      totalStudents: students.length,
      totalTasks,
      completed,
      pending,
    };
  }, [students, selectedDay]);

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (classroomFilter !== 'all' && s.classroomId !== classroomFilter) return false;
      if (
        searchQuery.trim() &&
        !s.name.includes(searchQuery.trim()) &&
        !s.id.includes(searchQuery.trim())
      ) {
        return false;
      }
      return true;
    });
  }, [students, classroomFilter, searchQuery]);

  const handleExportCsv = () => {
    const rows = [
      ['رقم الطالب', 'اسم الطفل', 'الفصل', 'النجوم', 'اليوم', 'الإنجليزية', 'نور البيان', 'القرآن', 'الحساب'].join(','),
    ];
    for (const s of filteredStudents) {
      const d = s.days[selectedDay];
      rows.push(
        [
          s.id,
          s.name,
          CLASSROOMS[s.classroomId].name,
          s.stars,
          selectedDay,
          getStatusLabel(d.english.status),
          getStatusLabel(d.noor.status),
          getStatusLabel(d.quran.status),
          getStatusLabel(d.math.status),
        ].join(',')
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
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 font-display">
              لوحة الإشراف العام: {supervisor.name}
            </h1>
            <p className="text-xs text-slate-500">
              صلاحيات كاملة · ١٢٢ طفلًا · ٤ فصول · ٥ معلمات · رحلة ١٠ أيام
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            تصدير تقرير CSV
          </button>
          <button
            type="button"
            onClick={onResetDemoData}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            إعادة ضبط التجربة
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            خروج
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6 space-y-6">
        {/* Global KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl bg-white border border-slate-200">
            <div className="text-xs font-semibold text-slate-500">إجمالي الأطفال</div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">
              {toArabicDigits(summary.totalStudents)}
            </div>
            <div className="text-xs text-slate-400 mt-1">عبر ٤ فصول دراسية</div>
          </div>
          <div className="p-5 rounded-2xl bg-white border border-slate-200">
            <div className="text-xs font-semibold text-emerald-700">واجبات معتمدة (اليوم {toArabicDigits(selectedDay)})</div>
            <div className="text-3xl font-extrabold text-emerald-600 mt-1 tabular-nums">
              {toArabicDigits(summary.completed)} / {toArabicDigits(summary.totalTasks)}
            </div>
          </div>
          <div className="p-5 rounded-2xl bg-white border border-slate-200">
            <div className="text-xs font-semibold text-amber-700">تنتظر مراجعة المعلمة</div>
            <div className="text-3xl font-extrabold text-amber-600 mt-1 tabular-nums">
              {toArabicDigits(summary.pending)}
            </div>
          </div>
          <div className="p-5 rounded-2xl bg-white border border-slate-200">
            <div className="text-xs font-semibold text-slate-500">الكادر التعليمي</div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">
              {toArabicDigits(teachers.length)}
            </div>
            <div className="text-xs text-slate-400 mt-1">معلمات متخصصات</div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('students')}
            className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
              activeTab === 'students'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            سجل الطلاب والواجبات ({toArabicDigits(students.length)})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('teachers')}
            className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
              activeTab === 'teachers'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            المعلمات والصلاحيات ({toArabicDigits(teachers.length)})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
              activeTab === 'reports'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            تقارير الفصول الأربعة
          </button>
        </div>

        {/* TAB 1: ALL STUDENTS */}
        {activeTab === 'students' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-wrap items-center gap-3">
              <select
                value={selectedDay}
                onChange={(e) => setSelectedDay(Number(e.target.value))}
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
                onChange={(e) => setClassroomFilter(e.target.value as ClassroomId | 'all')}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
              >
                <option value="all">كل الفصول (١٢٢)</option>
                {CLASSROOM_LIST.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.grade} · {toArabicDigits(c.count)})
                  </option>
                ))}
              </select>

              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value as SubjectId)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
              >
                {SUBJECT_LIST.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    مادة: {sub.name}
                  </option>
                ))}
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

            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
                <table className="w-full text-right text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 text-slate-600">
                    <tr>
                      <th className="py-3 px-4 font-bold">الرقم</th>
                      <th className="py-3 px-4 font-bold">الاسم</th>
                      <th className="py-3 px-4 font-bold">الفصل</th>
                      <th className="py-3 px-4 font-bold">النجوم</th>
                      <th className="py-3 px-4 font-bold">حالة المادة المحددة</th>
                      <th className="py-3 px-4 font-bold">إجراء إشرافي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStudents.map((s) => {
                      const task = s.days[selectedDay]?.[subjectFilter];
                      return (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono-num text-slate-500">
                            #{s.id}
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900">
                            {s.name}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {CLASSROOMS[s.classroomId].name} ({CLASSROOMS[s.classroomId].grade})
                          </td>
                          <td className="py-3 px-4 font-bold text-amber-600 tabular-nums">
                            {toArabicDigits(s.stars)}
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            {getStatusLabel(task?.status || 'not_started')}
                          </td>
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() =>
                                onApproveTask(
                                  s.id,
                                  selectedDay,
                                  subjectFilter,
                                  'teacher_approved',
                                  'اعتماد إشرافي من أ. رقية أحمد'
                                )
                              }
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                            >
                              اعتماد فوري
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: TEACHERS */}
        {activeTab === 'teachers' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {teachers.map((t) => (
              <div
                key={t.id}
                className="p-5 rounded-2xl bg-white border border-slate-200 space-y-2"
              >
                <div className="font-bold text-lg text-slate-900 font-display">
                  {t.name}
                </div>
                <div className="text-sm text-slate-600">{t.title}</div>
                <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 space-y-1">
                  <div>
                    المواد: {t.subjects.map((sub) => SUBJECT_LIST.find((x) => x.id === sub)?.name).join('، ')}
                  </div>
                  <div>
                    الفصول: {t.classrooms.map((c) => CLASSROOMS[c].name).join('، ')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 3: CLASSROOM REPORTS */}
        {activeTab === 'reports' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {CLASSROOM_LIST.map((cls) => {
              const classStudents = students.filter((s) => s.classroomId === cls.id);
              const totalStars = classStudents.reduce((acc, s) => acc + s.stars, 0);
              const dayDone = classStudents.reduce((acc, s) => {
                const tasks = s.days[selectedDay];
                return (
                  acc +
                  Object.values(tasks).filter(
                    (t) => t.status === 'auto_approved' || t.status === 'teacher_approved'
                  ).length
                );
              }, 0);
              const maxDayTasks = classStudents.length * 4;
              const pct = maxDayTasks > 0 ? Math.round((dayDone / maxDayTasks) * 100) : 0;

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
                      <p className="text-xs text-slate-500">{cls.districtName}</p>
                    </div>
                    <span className="text-sm font-bold text-slate-700 tabular-nums">
                      {toArabicDigits(classStudents.length)} طفلًا
                    </span>
                  </div>

                  <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      style={{ width: `${pct}%`, backgroundColor: cls.primaryColor }}
                      className="h-full rounded-full transition-all"
                    />
                  </div>

                  <div className="flex items-center justify-between text-sm text-slate-600 tabular-nums">
                    <span>إنجاز اليوم {toArabicDigits(selectedDay)}: {toArabicDigits(pct)}%</span>
                    <span>مجموع النجوم: {toArabicDigits(totalStars)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};
