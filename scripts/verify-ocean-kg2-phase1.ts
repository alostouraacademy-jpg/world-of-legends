import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  AUDIO_CATALOG,
  HONEY_KG1_ENGLISH_CATALOG,
  OCEAN_KG2_ENGLISH_CATALOG,
  getAudioCatalogEntry,
} from '../src/data/audioCatalog.ts';
import {
  CUSTOM_ENGLISH_CURRICULA,
  HONEY_KG1_ENGLISH_CURRICULUM,
  OCEAN_KG2_ENGLISH_CURRICULUM,
  OCEAN_KG2_ENGLISH_ITEMS,
} from '../src/data/englishCurriculum.ts';
import {
  TEN_DAY_CURRICULUM,
  getEnglishCurriculumForClassroom,
  getEnglishDayLesson,
} from '../src/data/academyData.ts';
import {
  getHoneyEnglishServerKey,
  getOceanEnglishServerKey,
  verifyAutoGradedAnswer,
} from '../netlify/functions/_shared/curriculumKey.ts';
import type { OceanEnglishStructuredAnswer } from '../src/types/academy.ts';

const ROOT = process.cwd();

const EXPECTED_WORDS_BY_LETTER: ReadonlyArray<{
  letter: string;
  words: readonly string[];
}> = [
  { letter: 'A', words: ['Apple', 'Ant'] },
  { letter: 'B', words: ['Back', 'Bag'] },
  { letter: 'C', words: ['Cat', 'Car'] },
  { letter: 'D', words: ['Dog', 'Dad'] },
  { letter: 'E', words: ['Egg'] },
  { letter: 'F', words: ['Fish'] },
  { letter: 'G', words: ['Goat'] },
  { letter: 'H', words: ['Hat'] },
  { letter: 'I', words: ['Ice'] },
  { letter: 'J', words: ['Jellyfish'] },
  { letter: 'K', words: ['King'] },
  { letter: 'L', words: ['Lap'] },
  { letter: 'M', words: ['Man'] },
  { letter: 'N', words: ['Nose'] },
  { letter: 'O', words: ['Orange'] },
];

const UNAPPROVED_LEGACY_WORDS = [
  'ball',
  'banana',
  'duck',
  'ear',
  'elephant',
  'fan',
  'giraffe',
  'horse',
  'house',
  'igloo',
  'joy',
  'juice',
];

function buildValidOceanAnswerForDay(day: number): OceanEnglishStructuredAnswer {
  const lesson = getEnglishDayLesson('ocean', day);
  return {
    mode: 'ocean_kg2_v1',
    exercises: lesson.exercises.map((ex) => {
      if (ex.kind === 'match_uppercase_lowercase') {
        return {
          id: ex.id,
          kind: 'match_uppercase_lowercase',
          pairs: (ex.matchPairs ?? []).map((p) => ({
            uppercase: p.uppercase,
            lowercase: p.lowercase,
          })),
        };
      }
      if (ex.kind === 'pick_word_by_letter') {
        return {
          id: ex.id,
          kind: 'pick_word_by_letter',
          targetLetter: ex.targetLetter,
          selectedWord: ex.correctWord ?? '',
        };
      }
      return {
        id: ex.id,
        kind: 'distinguish_case',
        targetLetter: ex.targetLetter,
        expectedCase: ex.expectedCase ?? 'small',
        selectedChar: ex.correctChar ?? '',
      };
    }),
  };
}

test('1. OCEAN_KG2_ENGLISH_CATALOG has exact 52 valid MP3 entries and excludes the 12 extra legacy words', () => {
  assert.equal(OCEAN_KG2_ENGLISH_CATALOG.length, 52);

  const letterNames = OCEAN_KG2_ENGLISH_CATALOG.filter((e) =>
    /^ocean_kg2_letter_[a-o]_name$/.test(e.key)
  );
  const letterSounds = OCEAN_KG2_ENGLISH_CATALOG.filter((e) =>
    /^ocean_kg2_letter_[a-o]$/.test(e.key)
  );
  const words = OCEAN_KG2_ENGLISH_CATALOG.filter((e) =>
    e.key.startsWith('ocean_kg2_word_')
  );
  const phrases = OCEAN_KG2_ENGLISH_CATALOG.filter((e) =>
    ['ocean_kg2_lets_review', 'ocean_kg2_wonderful_work', 'ocean_kg2_keep_learning'].includes(
      e.key
    )
  );

  assert.equal(letterNames.length, 15);
  assert.equal(letterSounds.length, 15);
  assert.equal(words.length, 19);
  assert.equal(phrases.length, 3);

  for (const entry of OCEAN_KG2_ENGLISH_CATALOG) {
    assert.ok(entry.key.startsWith('ocean_kg2_'));
    assert.equal(entry.channel, 'guide');
    assert.equal(entry.format, 'mp3');
    assert.equal(entry.availability, 'available');
    assert.equal(entry.runtimeFallback, 'none');
    assert.equal(getAudioCatalogEntry(entry.key), entry);

    const diskPath = path.join(ROOT, 'public', entry.expectedPath);
    assert.ok(fs.existsSync(diskPath), `Missing MP3 on disk: ${diskPath}`);
    const stats = fs.statSync(diskPath);
    assert.ok(stats.size > 5000, `MP3 file suspiciously small: ${diskPath}`);

    const probe = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', diskPath],
      { encoding: 'utf8' }
    ).trim();
    assert.equal(probe, 'mp3', `Expected valid mp3 stream for ${diskPath}`);
  }

  for (const legacyWord of UNAPPROVED_LEGACY_WORDS) {
    assert.equal(
      getAudioCatalogEntry(`ocean_kg2_word_${legacyWord}`),
      undefined,
      `Unapproved word must not be registered: ${legacyWord}`
    );
    const legacyPath = path.join(
      ROOT,
      'public',
      'assets',
      'audio',
      'english',
      'ocean',
      `word_${legacyWord}.mp3`
    );
    assert.ok(
      fs.existsSync(legacyPath),
      `Existing legacy MP3 should remain untouched on disk: ${legacyPath}`
    );
  }
});

test('2. No key overlap between Ocean KG2 and Honey KG1 catalogs, and audioService supports ocean_kg2_', () => {
  const honeyKeys = new Set(HONEY_KG1_ENGLISH_CATALOG.map((e) => e.key));
  const oceanKeys = new Set(OCEAN_KG2_ENGLISH_CATALOG.map((e) => e.key));

  for (const k of oceanKeys) {
    assert.equal(honeyKeys.has(k), false, `Key overlap detected: ${k}`);
  }

  const allKeys = AUDIO_CATALOG.map((e) => e.key);
  assert.equal(new Set(allKeys).size, allKeys.length, 'AUDIO_CATALOG keys must be unique');

  const audioServiceSrc = fs.readFileSync(
    path.join(ROOT, 'src', 'services', 'audioService.ts'),
    'utf8'
  );
  assert.match(
    audioServiceSrc,
    /key\.startsWith\('honey_kg1_'\)\s*\|\|\s*key\.startsWith\('ocean_kg2_'\)/
  );
});

test('3. OCEAN_KG2_ENGLISH_CURRICULUM matches approved A-O (19 words) and 10-day schedule cleanly', () => {
  assert.equal(CUSTOM_ENGLISH_CURRICULA.ocean, OCEAN_KG2_ENGLISH_CURRICULUM);
  assert.equal(getEnglishCurriculumForClassroom('ocean'), OCEAN_KG2_ENGLISH_CURRICULUM);
  assert.equal(OCEAN_KG2_ENGLISH_CURRICULUM.isCustomClassroomCurriculum, true);
  assert.equal(OCEAN_KG2_ENGLISH_CURRICULUM.curriculumVersion, 'ocean_kg2_v1');
  assert.equal(OCEAN_KG2_ENGLISH_CURRICULUM.totalNewLetters, 15);
  assert.equal(OCEAN_KG2_ENGLISH_CURRICULUM.totalDays, 10);
  assert.deepEqual(OCEAN_KG2_ENGLISH_CURRICULUM.reviewDays, [9, 10]);
  assert.equal(OCEAN_KG2_ENGLISH_ITEMS.length, 19);

  // Verify exact order and completeness of letters & words
  const actualByLetter = new Map<string, string[]>();
  for (const item of OCEAN_KG2_ENGLISH_ITEMS) {
    const arr = actualByLetter.get(item.letter) ?? [];
    arr.push(item.word);
    actualByLetter.set(item.letter, arr);
  }
  assert.equal(actualByLetter.size, 15);
  for (const expected of EXPECTED_WORDS_BY_LETTER) {
    assert.deepEqual(actualByLetter.get(expected.letter), [...expected.words]);
  }

  // Verify 10-day distribution
  const expectedDays: ReadonlyArray<{
    day: number;
    isReview: boolean;
    targetLetters: readonly string[];
    expectedWords: readonly string[];
  }> = [
    { day: 1, isReview: false, targetLetters: ['A', 'B'], expectedWords: ['Apple', 'Ant', 'Back', 'Bag'] },
    { day: 2, isReview: false, targetLetters: ['C', 'D'], expectedWords: ['Cat', 'Car', 'Dog', 'Dad'] },
    { day: 3, isReview: false, targetLetters: ['E', 'F'], expectedWords: ['Egg', 'Fish'] },
    { day: 4, isReview: false, targetLetters: ['G', 'H'], expectedWords: ['Goat', 'Hat'] },
    { day: 5, isReview: false, targetLetters: ['I', 'J'], expectedWords: ['Ice', 'Jellyfish'] },
    { day: 6, isReview: false, targetLetters: ['K', 'L'], expectedWords: ['King', 'Lap'] },
    { day: 7, isReview: false, targetLetters: ['M', 'N'], expectedWords: ['Man', 'Nose'] },
    { day: 8, isReview: false, targetLetters: ['O'], expectedWords: ['Orange'] },
    {
      day: 9,
      isReview: true,
      targetLetters: [],
      expectedWords: ['Apple', 'Ant', 'Back', 'Bag', 'Cat', 'Car', 'Dog', 'Dad', 'Egg', 'Fish', 'Goat'],
    },
    {
      day: 10,
      isReview: true,
      targetLetters: [],
      expectedWords: [
        'Apple', 'Ant', 'Back', 'Bag', 'Cat', 'Car', 'Dog', 'Dad',
        'Egg', 'Fish', 'Goat', 'Hat', 'Ice', 'Jellyfish', 'King', 'Lap', 'Man', 'Nose', 'Orange',
      ],
    },
  ];

  for (const exp of expectedDays) {
    const lesson = getEnglishDayLesson('ocean', exp.day);
    assert.equal(lesson.isReviewDay, exp.isReview);
    assert.deepEqual(lesson.targetLetters ?? [], [...exp.targetLetters]);
    const dayWords = (exp.isReview ? lesson.activeItems : lesson.targetItems ?? []).map(
      (i) => i.word
    );
    assert.deepEqual(dayWords, [...exp.expectedWords]);

    for (const key of [
      lesson.audioKeys.letterAudioKey,
      lesson.audioKeys.wordAudioKey,
      ...(lesson.audioKeys.letterAudioKeys ?? []),
      ...(lesson.audioKeys.letterNameAudioKeys ?? []),
      ...(lesson.audioKeys.wordAudioKeys ?? []),
    ]) {
      const entry = getAudioCatalogEntry(key);
      assert.ok(entry, `Missing audio key in catalog: ${key}`);
      assert.equal(entry.availability, 'available');
    }
  }
});

test('4. Ocean client-server curriculum parity & isolation from honey and fun/train', () => {
  for (let day = 1; day <= 10; day++) {
    const clientLesson = getEnglishDayLesson('ocean', day);
    const serverKey = getOceanEnglishServerKey(day);
    assert.ok(serverKey, `Missing server key for ocean day ${day}`);
    assert.equal(serverKey.isReviewDay, clientLesson.isReviewDay);
    assert.equal(serverKey.exercises.length, clientLesson.exercises.length);

    const payload = buildValidOceanAnswerForDay(day);
    const res = verifyAutoGradedAnswer(day, 'english', payload, { classroomId: 'ocean' });
    assert.equal(res.valid, true);
    if (res.valid) {
      assert.equal(res.correct, true);
      assert.equal(res.badgeName, 'نجم الإنجليزية');
    }

    // Honey must reject ocean payload
    const honeyReject = verifyAutoGradedAnswer(day, 'english', payload, {
      classroomId: 'honey',
    });
    assert.equal(honeyReject.valid, false);
  }

  // Reject unapproved/legacy word on ocean Day 1 ('Ball') and Day 2 ('Bee')
  const tamperedDay1 = buildValidOceanAnswerForDay(1);
  const pickEx = tamperedDay1.exercises.find((e) => e.kind === 'pick_word_by_letter')!;
  if (pickEx.kind === 'pick_word_by_letter') {
    pickEx.selectedWord = 'Ball';
  }
  assert.equal(
    verifyAutoGradedAnswer(1, 'english', tamperedDay1, { classroomId: 'ocean' }).valid,
    false
  );

  // Day 9 (review A-G) must reject H
  const day9LegacyH = verifyAutoGradedAnswer(9, 'english', { letter: 'H' }, {
    classroomId: 'ocean',
  });
  assert.equal(day9LegacyH.valid, false);

  // Day 8 (target O) must mark legacy H incorrect
  const day8LegacyH = verifyAutoGradedAnswer(8, 'english', { letter: 'H' }, {
    classroomId: 'ocean',
  });
  assert.equal(day8LegacyH.valid, true);
  if (day8LegacyH.valid) assert.equal(day8LegacyH.correct, false);

  // Regression: Honey and Fun/Train remain untouched
  assert.equal(HONEY_KG1_ENGLISH_CURRICULUM.items.length, 7);
  assert.ok(getHoneyEnglishServerKey(1));
  assert.equal(TEN_DAY_CURRICULUM[1].english.word, 'Bee');
  for (const clsId of ['fun', 'train'] as const) {
    const cur = getEnglishCurriculumForClassroom(clsId);
    assert.equal(cur.isCustomClassroomCurriculum, false);
    assert.equal(cur.totalNewLetters, 10);
    const funDay8 = verifyAutoGradedAnswer(8, 'english', { letter: 'H' }, {
      classroomId: clsId,
    });
    assert.equal(funDay8.valid, true);
    if (funDay8.valid) assert.equal(funDay8.correct, true);
  }
});
