import type { ClassroomId } from './authGuard';

export const NOOR_KUBRA_CLASSROOMS: ReadonlySet<ClassroomId> = new Set([
  'train',
  'fun',
]);

const NOOR_KUBRA_TITLES_AR: Readonly<Record<number, string>> = {
  1: 'نور البيان كبرى – اليوم الأول',
  2: 'نور البيان كبرى – اليوم الثاني',
  3: 'نور البيان كبرى – اليوم الثالث',
  4: 'نور البيان كبرى – اليوم الرابع',
  5: 'نور البيان كبرى – اليوم الخامس',
  6: 'نور البيان كبرى – اليوم السادس',
  7: 'نور البيان كبرى – اليوم السابع',
  8: 'نور البيان كبرى – اليوم الثامن',
  9: 'نور البيان كبرى – اليوم التاسع',
  10: 'نور البيان كبرى – اليوم العاشر',
};

export function isNoorKubraClassroom(classroomId: string): boolean {
  return classroomId === 'train' || classroomId === 'fun';
}

export function isNoorKubraDay(classroomId: string, day: number): boolean {
  return (
    isNoorKubraClassroom(classroomId) &&
    Number.isInteger(day) &&
    Object.prototype.hasOwnProperty.call(NOOR_KUBRA_TITLES_AR, day)
  );
}

export function getNoorKubraDayTitleAr(day: number): string | null {
  return NOOR_KUBRA_TITLES_AR[day] ?? null;
}
