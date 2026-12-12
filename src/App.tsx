/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { LoginScreen } from './components/LoginScreen';
import { StudentWorldView } from './components/StudentWorldView';
import { SupervisorDashboard } from './components/SupervisorDashboard';
import { TeacherDashboard } from './components/TeacherDashboard';
import { STAFF_ACCOUNTS } from './data/academyData';
import {
  loadSession,
  loadStudents,
  resetAllDemoData,
  saveSession,
  updateStudentAvatar,
  updateStudentDay,
  updateStudentTask,
} from './services/storageService';
import {
  AvatarConfig,
  StaffAccount,
  StudentRecord,
  SubjectId,
  TaskStatus,
  UserSession,
} from './types/academy';

export default function App() {
  const [students, setStudents] = useState<StudentRecord[]>(() => loadStudents());
  const [session, setSession] = useState<UserSession | null>(() => loadSession());
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  const handleStudentLogin = (student: StudentRecord) => {
    const nextSession: UserSession = { role: 'student', studentId: student.id };
    setSession(nextSession);
    const res = saveSession(nextSession);
    if (!res.ok && res.error) setStorageWarning(res.error);
  };

  const handleStaffLogin = (staff: StaffAccount) => {
    const nextSession: UserSession = { role: 'staff', staffId: staff.id };
    setSession(nextSession);
    const res = saveSession(nextSession);
    if (!res.ok && res.error) setStorageWarning(res.error);
  };

  const handleLogout = () => {
    setSession(null);
    saveSession(null);
  };

  const handleUpdateAvatar = (studentId: string, avatar: AvatarConfig) => {
    const res = updateStudentAvatar(students, studentId, avatar);
    setStudents(res.students);
    setStorageWarning(!res.saved && res.error ? res.error : null);
  };

  const handleSelectDay = (studentId: string, day: number) => {
    const res = updateStudentDay(students, studentId, day);
    setStudents(res.students);
    setStorageWarning(!res.saved && res.error ? res.error : null);
  };

  const handleCompleteTask = (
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
  ) => {
    const res = updateStudentTask(
      students,
      studentId,
      day,
      subjectId,
      status,
      extras
    );
    setStudents(res.students);
    setStorageWarning(!res.saved && res.error ? res.error : null);
  };

  const handleResetDemo = () => {
    const res = resetAllDemoData();
    setStudents(res.students);
    if (!res.saved && res.error) {
      setStorageWarning(res.error);
    } else {
      setStorageWarning(null);
    }
  };

  const warningBanner = storageWarning ? (
    <div
      role="alert"
      className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[92vw] max-w-xl bg-rose-700 text-white border-2 border-rose-200 rounded-2xl px-4 py-3 shadow-2xl flex items-start justify-between gap-3"
    >
      <div className="flex items-start gap-2.5 text-sm font-bold leading-relaxed">
        <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
        <span>{storageWarning}</span>
      </div>
      <button
        type="button"
        onClick={() => setStorageWarning(null)}
        aria-label="إغلاق التنبيه"
        className="p-1 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  ) : null;

  if (!session) {
    return (
      <>
        {warningBanner}
        <LoginScreen
          students={students}
          onStudentLogin={handleStudentLogin}
          onStaffLogin={handleStaffLogin}
        />
      </>
    );
  }

  if (session.role === 'student') {
    const activeStudent = students.find((s) => s.id === session.studentId);
    if (!activeStudent) {
      handleLogout();
      return null;
    }
    return (
      <>
        {warningBanner}
        <StudentWorldView
          student={activeStudent}
          onUpdateAvatar={(avatar) => handleUpdateAvatar(activeStudent.id, avatar)}
          onSelectDay={(day) => handleSelectDay(activeStudent.id, day)}
          onCompleteTask={(subjectId, status, extras) =>
            handleCompleteTask(
              activeStudent.id,
              activeStudent.currentDay,
              subjectId,
              status,
              extras
            )
          }
          onLogout={handleLogout}
        />
      </>
    );
  }

  const activeStaff = STAFF_ACCOUNTS.find((s) => s.id === session.staffId);
  if (!activeStaff) {
    handleLogout();
    return null;
  }

  if (activeStaff.role === 'supervisor') {
    return (
      <>
        {warningBanner}
        <SupervisorDashboard
          supervisor={activeStaff}
          students={students}
          onApproveTask={(studentId, day, subjectId, status, note) =>
            handleCompleteTask(studentId, day, subjectId, status, {
              teacherNote: note,
              reviewedBy: activeStaff.name,
            })
          }
          onResetDemoData={handleResetDemo}
          onLogout={handleLogout}
        />
      </>
    );
  }

  return (
    <>
      {warningBanner}
      <TeacherDashboard
        teacher={activeStaff}
        students={students}
        onApproveTask={(studentId, day, subjectId, status, note) =>
          handleCompleteTask(studentId, day, subjectId, status, {
            teacherNote: note,
            reviewedBy: activeStaff.name,
          })
        }
        onLogout={handleLogout}
      />
    </>
  );
}
