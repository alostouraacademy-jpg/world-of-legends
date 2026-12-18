import type { ClassroomId } from './authGuard';

export const YOUNG_LEARNERS_CLASSROOMS: ReadonlySet<ClassroomId> = new Set([
  'honey',
  'ocean',
]);

export function isYoungLearnersClassroom(classroomId: string): boolean {
  return classroomId === 'honey' || classroomId === 'ocean';
}

export function isYoungLearnersNoorDay1(
  classroomId: string,
  day: number
): boolean {
  return day === 1 && isYoungLearnersClassroom(classroomId);
}

export function getYoungLearnersNoorDay1TitleAr(classroomId: string): string {
  if (classroomId === 'ocean') {
    return 'حرف الألف وحرف الباء مع العشرين حركة';
  }
  return 'حرف الألف مع العشرين حركة';
}

export function isThreeWayReviewTarget(
  subjectId: string,
  classroomId: string,
  day: number
): boolean {
  if (subjectId === 'spelling') return true;
  if (subjectId === 'noor') return isYoungLearnersNoorDay1(classroomId, day);
  return false;
}
