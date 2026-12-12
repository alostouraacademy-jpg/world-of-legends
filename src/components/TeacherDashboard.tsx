import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  LogOut,
  RotateCcw,
  Search,
  Volume2,
} from 'lucide-react';
import {
  CLASSROOMS,
  SUBJECTS,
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

interface TeacherDashboardProps {
  teacher: StaffAccount;
  students: StudentRecord[];
  onApproveTask: (
    studentId: string,
    day: number,
    subjectId: SubjectId,
    status: TaskStatus,
    note?: string
  ) => void;
  onLogout: () => void;
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  teacher,
  students,
  onApproveTask,
  onLogout,
}) => {
  const [selectedDay, setSelectedDay] = useState(1);
  const [classroomFilter, setClassroomFilter] = useState<ClassroomId | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});

  // Strictly scope students to classrooms assigned to this teacher
  const scopedStudents = useMemo(() => {
    return students.filter((s) => teacher.classrooms.includes(s.classroomId));
  }, [students, teacher.classrooms]);

  const primarySubject = teacher.subjects[0];

  const filteredStudents = useMemo(() => {
    return scopedStudents.filter((s) => {
      if (classroomFilter !== 'all' && s.classroomId !== classroomFilter) return false;
      if (
        searchQuery.trim() &&
        !s.name.includes(searchQuery.trim()) &&
        !s.id.includes(searchQuery.trim())
      ) {
        return false;
      }
      const task = s.days[selectedDay]?.[primarySubject];
      if (statusFilter !== 'all' && task?.status !== statusFilter) return false;
      return true;
    });
  }, [scopedStudents, classroomFilter, searchQuery, selectedDay, primarySubject, statusFilter]);

  const stats = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let notStarted = 0;
    for (const s of scopedStudents) {
      const st = s.days[selectedDay]?.[primarySubject]?.status || 'not_started';
      if (st === 'pending_review') pending++;
      else if (st === 'teacher_approved' || st === 'auto_approved') approved++;
      else notStarted++;
    }
    return { total: scopedStudents.length, pending, approved, notStarted };
  }, [scopedStudents, selectedDay, primarySubject]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 font-display">
            لوحة المعلمة: {teacher.name}
          </h1>
          <p className="text-sm text-slate-500">
            المادة: {SUBJECTS[primarySubject].name} · الفصول المسندة:{' '}
            {teacher.classrooms.map((c) => CLASSROOMS[c].name).join('، ')}
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold flex items-center gap-2 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          تسجيل الخروج
        </button>
      </header>

      <main className="max-w-6xl mx-auto p-6 space-y-6">
        {/* KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl bg-white border border-slate-200">
            <div className="text-xs font-semibold text-slate-500">الطلاب المسندون</div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">
              {toArabicDigits(stats.total)}
            </div>
          </div>
          <div className="p-5 rounded-2xl bg-white border border-slate-200">
            <div className="text-xs font-semibold text-amber-700">بانتظار المراجعة</div>
            <div className="text-3xl font-extrabold text-amber-600 mt-1 tabular-nums">
              {toArabicDigits(stats.pending)}
            </div>
          </div>
          <div className="p-5 rounded-2xl bg-white border border-slate-200">
            <div className="text-xs font-semibold text-emerald-700">تم الاعتماد</div>
            <div className="text-3xl font-extrabold text-emerald-600 mt-1 tabular-nums">
              {toArabicDigits(stats.approved)}
            </div>
          </div>
          <div className="p-5 rounded-2xl bg-white border border-slate-200">
            <div className="text-xs font-semibold text-slate-500">لم يبدأ بعد</div>
            <div className="text-3xl font-extrabold text-slate-700 mt-1 tabular-nums">
              {toArabicDigits(stats.notStarted)}
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 flex flex-wrap items-center gap-3">
          <select
            value={selectedDay}
            onChange={(e) => setSelectedDay(Number(e.target.value))}
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold bg-white"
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
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold bg-white"
          >
            <option value="all">جميع فصولي ({teacher.classrooms.length})</option>
            {teacher.classrooms.map((cid) => (
              <option key={cid} value={cid}>
                {CLASSROOMS[cid].name} ({CLASSROOMS[cid].grade})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as TaskStatus | 'all')}
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold bg-white"
          >
            <option value="all">كل الحالات</option>
            <option value="pending_review">بانتظار المراجعة</option>
            <option value="teacher_approved">تمت مراجعته واعتماده</option>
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
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3.5 px-4 font-bold">رقم الطالب</th>
                  <th className="py-3.5 px-4 font-bold">اسم الطفل</th>
                  <th className="py-3.5 px-4 font-bold">الفصل</th>
                  <th className="py-3.5 px-4 font-bold">حالة الواجب</th>
                  <th className="py-3.5 px-4 font-bold">التسجيل / الملاحظة</th>
                  <th className="py-3.5 px-4 font-bold">الإجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((s) => {
                  const task = s.days[selectedDay]?.[primarySubject] || {
                    status: 'not_started' as TaskStatus,
                  };
                  const noteKey = `${s.id}_${selectedDay}`;
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 font-mono-num text-slate-600">
                        #{s.id}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        {s.name}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        {CLASSROOMS[s.classroomId].name}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold ${
                            task.status === 'teacher_approved' ||
                            task.status === 'auto_approved'
                              ? 'text-emerald-700'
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
                          {getStatusLabel(task.status)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 space-y-1.5">
                        {task.recordingDataUrl && (
                          <div className="flex items-center gap-2">
                            <Volume2 className="w-4 h-4 text-teal-600 shrink-0" />
                            <audio
                              controls
                              src={task.recordingDataUrl}
                              className="h-8 max-w-[200px]"
                            />
                          </div>
                        )}
                        <input
                          type="text"
                          value={notesMap[noteKey] ?? task.teacherNote ?? ''}
                          onChange={(e) =>
                            setNotesMap({ ...notesMap, [noteKey]: e.target.value })
                          }
                          placeholder="أضف كلمة تشجيعية..."
                          className="w-full max-w-[220px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onApproveTask(
                                s.id,
                                selectedDay,
                                primarySubject,
                                'teacher_approved',
                                notesMap[noteKey] || 'أحسنت يا بطل! عمل رائع'
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                          >
                            اعتماد الإنجاز
                          </button>
                          {task.status !== 'not_started' && (
                            <button
                              type="button"
                              onClick={() =>
                                onApproveTask(
                                  s.id,
                                  selectedDay,
                                  primarySubject,
                                  'pending_review',
                                  notesMap[noteKey]
                                )
                              }
                              title="إعادة للمراجعة"
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
};
