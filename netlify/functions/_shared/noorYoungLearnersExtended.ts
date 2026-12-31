const HONEY_TITLES_AR: Record<number, string> = {
  2: 'حرف الباء مع العشرين حركة',
  3: 'حرف التاء مع العشرين حركة',
  4: 'حرف الثاء مع العشرين حركة',
  5: 'حرف الجيم مع العشرين حركة',
  6: 'حرف الحاء مع العشرين حركة',
  7: 'حرف الخاء مع العشرين حركة',
  8: 'حرف الدال مع العشرين حركة',
  9: 'حرف الذال مع العشرين حركة',
  10: 'حرف الراء مع العشرين حركة',
};

const OCEAN_TITLES_AR: Record<number, string> = {
  2: 'حرف التاء وحرف الثاء مع العشرين حركة',
  3: 'حرف الجيم وحرف الحاء مع العشرين حركة',
  4: 'حرف الخاء وحرف الدال مع العشرين حركة',
  5: 'حرف الذال وحرف الراء مع العشرين حركة',
  6: 'حرف الزاي وحرف السين مع العشرين حركة',
  7: 'حرف الشين وحرف الصاد مع العشرين حركة',
  8: 'حرف الضاد وحرف الطاء مع العشرين حركة',
  9: 'حرف الظاء وحرف العين مع العشرين حركة',
  10: 'حرف الغين وحرف الفاء مع العشرين حركة',
};

export function isYoungLearnersNoorExtendedDay(
  classroomId: string,
  day: number
): boolean {
  if (!Number.isInteger(day)) return false;
  if (classroomId === 'honey') return day >= 2 && day <= 10;
  if (classroomId === 'ocean') return day >= 2 && day <= 10;
  return false;
}

export function getYoungLearnersNoorExtendedTitleAr(
  classroomId: string,
  day: number
): string | null {
  if (classroomId === 'honey') return HONEY_TITLES_AR[day] ?? null;
  if (classroomId === 'ocean') return OCEAN_TITLES_AR[day] ?? null;
  return null;
}
