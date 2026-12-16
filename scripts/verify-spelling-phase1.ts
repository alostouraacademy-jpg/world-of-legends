import {
  HONEY_KG1_SPELLING_CURRICULUM,
  OCEAN_KG2_SPELLING_CURRICULUM,
  FUN_KG3_SPELLING_CURRICULUM,
  TRAIN_KG3_SPELLING_CURRICULUM,
  getSpellingCurriculumForClassroom,
  getSpellingDayLesson,
} from '../src/data/spellingCurriculum';
import type { ClassroomId } from '../src/types/academy';

function runSpellingPhase1Verification() {
  console.log('=== Starting Spelling Phase 1 Verification ===');

  const classrooms: ClassroomId[] = ['honey', 'ocean', 'fun', 'train'];

  for (const cid of classrooms) {
    const curriculum = getSpellingCurriculumForClassroom(cid);
    if (!curriculum) {
      throw new Error(`Curriculum missing for classroom: ${cid}`);
    }
    console.log(`- Classroom [${cid}] grade: ${curriculum.grade}, days count: ${curriculum.days.length}`);

    if (curriculum.days.length !== 10) {
      throw new Error(`Expected exactly 10 days for classroom ${cid}, got ${curriculum.days.length}`);
    }

    for (let day = 1; day <= 10; day++) {
      const lesson = getSpellingDayLesson(cid, day);
      if (!lesson) {
        throw new Error(`Missing lesson for classroom ${cid} day ${day}`);
      }
      if (lesson.googleDriveVideoUrl !== '') {
        throw new Error(`Expected empty Google Drive video URL for classroom ${cid} day ${day}`);
      }
      if (lesson.day !== day) {
        throw new Error(`Day mismatch: expected ${day}, got ${lesson.day}`);
      }
    }
  }

  // Verify independence (honey vs ocean vs fun vs train titles/letters differ or are distinct)
  const honeyDay1 = getSpellingDayLesson('honey', 1);
  const oceanDay1 = getSpellingDayLesson('ocean', 1);
  const funDay1 = getSpellingDayLesson('fun', 1);
  const trainDay1 = getSpellingDayLesson('train', 1);

  if (honeyDay1?.classroomId !== 'honey' || oceanDay1?.classroomId !== 'ocean' || funDay1?.classroomId !== 'fun' || trainDay1?.classroomId !== 'train') {
    throw new Error('Classroom ID binding test failed in spelling lessons.');
  }

  console.log('=== Spelling Phase 1 Verification Passed Successfully! ===');
}

runSpellingPhase1Verification();
