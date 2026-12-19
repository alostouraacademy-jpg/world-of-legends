/**
 * Server-side mirror of English Kubra gating rules.
 * Strictly isolates the English Kubra CVC voice-recording curriculum
 * to KG3 classrooms (`train` and `fun`), Days 1..10.
 */

export const ENGLISH_KUBRA_CLASSROOMS: ReadonlySet<string> = new Set([
  'train',
  'fun',
]);

export const ENGLISH_KUBRA_DAY_TITLES_AR: Readonly<Record<number, string>> = {
  1: 'English كبرى – اليوم 1 (Short A)',
  2: 'English كبرى – اليوم 2 (Short E)',
  3: 'English كبرى – اليوم 3 (Short I)',
  4: 'English كبرى – اليوم 4 (Short O)',
  5: 'English كبرى – اليوم 5 (Short U)',
  6: 'English كبرى – اليوم 6 (Mixed Vowels)',
  7: 'English كبرى – اليوم 7 (Mixed Vowels)',
  8: 'English كبرى – اليوم 8 (Mixed Vowels)',
  9: 'English كبرى – اليوم 9 (Mixed Vowels)',
  10: 'English كبرى – اليوم 10 (Mixed Vowels)',
};

export function isEnglishKubraClassroom(classroomId: string): boolean {
  return ENGLISH_KUBRA_CLASSROOMS.has(classroomId);
}

export function isEnglishKubraDay(classroomId: string, day: number): boolean {
  return (
    isEnglishKubraClassroom(classroomId) &&
    Number.isInteger(day) &&
    day >= 1 &&
    day <= 10
  );
}

export function getEnglishKubraDayTitleAr(day: number): string | null {
  return ENGLISH_KUBRA_DAY_TITLES_AR[day] ?? null;
}
