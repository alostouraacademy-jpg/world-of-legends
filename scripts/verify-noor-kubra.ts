import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { createTasksSubmitManualHandler } from '../netlify/functions/tasks-submit-manual.ts';
import {
  getNoorKubraDayTitleAr as getServerKubraTitle,
  isNoorKubraDay as isServerNoorKubraDay,
} from '../netlify/functions/_shared/noorKubra.ts';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import { NoorKubraLessonView } from '../src/components/NoorKubraLessonView.tsx';
import { TeacherDashboard } from '../src/components/TeacherDashboard.tsx';
import { STAFF_ACCOUNTS } from '../src/data/academyData.ts';
import {
  NOOR_KUBRA_DAYS,
  NOOR_KUBRA_IMPLEMENTED_DAYS,
  NOOR_KUBRA_SINGLE_AUDIO,
  NOOR_KUBRA_COMBINED_AUDIO_URL,
  NOOR_KUBRA_DAY2_AUDIO_URL,
  NOOR_KUBRA_DAY3_AUDIO_URL,
  NOOR_KUBRA_DAY4_AUDIO_URL,
  NOOR_KUBRA_DAY5_AUDIO_URL,
  NOOR_KUBRA_DAY6_AUDIO_URL,
  NOOR_KUBRA_DAY7_AUDIO_URL,
  NOOR_KUBRA_DAY8_AUDIO_URL,
  NOOR_KUBRA_DAY9_AUDIO_URL,
  NOOR_KUBRA_DAY10_AUDIO_URL,
  getNoorKubraDayLesson,
  getNoorKubraWordCount,
  isNoorKubraClassroom,
  isNoorKubraDay,
  resolveNoorKubraDayAudioSegment,
} from '../src/data/noorKubraCurriculum.ts';
import { isYoungLearnersNoorDay1 } from '../src/data/noorYoungLearnersDay1.ts';
import { createEmptyDaysMap } from '../src/services/authSessionService.ts';
import type { AcademyAccessSettings } from '../src/services/academySettingsService.ts';
import type { ClassroomId, StudentRecord } from '../src/types/academy.ts';

function makeStudent(
  classroomId: ClassroomId,
  day = 1,
  overrides: Partial<StudentRecord> = {}
): StudentRecord {
  return {
    id: classroomId === 'train' ? '4001' : classroomId === 'fun' ? '3001' : '1001',
    authUid: `stu_${classroomId}`,
    name: classroomId === 'train' ? 'طالبة القطار' : 'طالبة مملكة المرح',
    classroomId,
    avatar: {
      gender: 'girl',
      outfitColor: '#2563EB',
      hairColor: '#27272A',
      headwearColor: '#F472B6',
      backpackColor: '#0EA5E9',
    },
    stars: 0,
    badges: [],
    currentDay: day,
    days: createEmptyDaysMap(),
    ...overrides,
  };
}

function makeAcademySettings(openedDays: number[]): AcademyAccessSettings {
  return {
    openedDays,
    updatedAt: '2026-12-19T00:00:00.000Z',
    updatedByName: 'أ. رقية',
  };
}

test('1. Noor Kubra curriculum defines Days 1..10 with verbatim words, diacritics, and counts', () => {
  assert.deepEqual([...NOOR_KUBRA_IMPLEMENTED_DAYS], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(NOOR_KUBRA_DAYS.length, 10);
  assert.ok(getNoorKubraDayLesson(6));
  assert.ok(getNoorKubraDayLesson(7));
  assert.ok(getNoorKubraDayLesson(8));
  assert.ok(getNoorKubraDayLesson(9));
  assert.ok(getNoorKubraDayLesson(10));
  assert.equal(getNoorKubraDayLesson(11), null);

  assert.deepEqual(getNoorKubraWordCount(getNoorKubraDayLesson(1)!), {
    wordsCount: 5,
    phrasesCount: 0,
    totalItems: 5,
  });
  assert.deepEqual(getNoorKubraWordCount(getNoorKubraDayLesson(2)!), {
    wordsCount: 5,
    phrasesCount: 0,
    totalItems: 5,
  });
  assert.deepEqual(getNoorKubraWordCount(getNoorKubraDayLesson(3)!), {
    wordsCount: 5,
    phrasesCount: 0,
    totalItems: 5,
  });
  assert.deepEqual(getNoorKubraWordCount(getNoorKubraDayLesson(4)!), {
    wordsCount: 5,
    phrasesCount: 0,
    totalItems: 5,
  });
  assert.deepEqual(getNoorKubraWordCount(getNoorKubraDayLesson(5)!), {
    wordsCount: 5,
    phrasesCount: 0,
    totalItems: 5,
  });
  assert.deepEqual(getNoorKubraWordCount(getNoorKubraDayLesson(6)!), {
    wordsCount: 0,
    phrasesCount: 5,
    totalItems: 5,
  });
  assert.deepEqual(getNoorKubraWordCount(getNoorKubraDayLesson(7)!), {
    wordsCount: 5,
    phrasesCount: 0,
    totalItems: 5,
  });
  assert.deepEqual(getNoorKubraWordCount(getNoorKubraDayLesson(8)!), {
    wordsCount: 5,
    phrasesCount: 0,
    totalItems: 5,
  });
  assert.deepEqual(getNoorKubraWordCount(getNoorKubraDayLesson(9)!), {
    wordsCount: 0,
    phrasesCount: 5,
    totalItems: 5,
  });
  assert.deepEqual(getNoorKubraWordCount(getNoorKubraDayLesson(10)!), {
    wordsCount: 0,
    phrasesCount: 4,
    totalItems: 4,
  });

  // Verify exact verbatim strings for the 5 words per day
  const d1 = JSON.stringify(getNoorKubraDayLesson(1));
  const d2 = JSON.stringify(getNoorKubraDayLesson(2));
  const d3 = JSON.stringify(getNoorKubraDayLesson(3));
  const d4 = JSON.stringify(getNoorKubraDayLesson(4));
  const d5 = JSON.stringify(getNoorKubraDayLesson(5));
  const d6 = JSON.stringify(getNoorKubraDayLesson(6));
  const d7 = JSON.stringify(getNoorKubraDayLesson(7));
  const d8 = JSON.stringify(getNoorKubraDayLesson(8));
  const d9 = JSON.stringify(getNoorKubraDayLesson(9));
  const d10 = JSON.stringify(getNoorKubraDayLesson(10));

  // Day 1: strictly 5 words ['شَفَعَ', 'زَجَرَ', 'ذَبَحَ', 'بَحَثَ', 'أَسَدَ']
  assert.ok(
    d1.includes('شَفَعَ') &&
      d1.includes('زَجَرَ') &&
      d1.includes('ذَبَحَ') &&
      d1.includes('بَحَثَ') &&
      d1.includes('أَسَدَ')
  );
  assert.equal(d1.includes('أَصَلَ'), false, 'Deleted words must not appear in Day 1');
  assert.equal(d1.includes('جَهَرَ'), false, 'Deleted words must not appear in Day 1');
  assert.equal(d1.includes('أَفَلَ'), false, 'Deleted words must not appear in Day 1');
  assert.equal(d1.includes('حَرَثَ'), false, 'Deleted words must not appear in Day 1');

  // Day 2: strictly 5 words ['قَعَدَ', 'عَكَسَ', 'سَطَحَ', 'بَسَطَ', 'نَبَذَ']
  assert.ok(
    d2.includes('قَعَدَ') &&
      d2.includes('عَكَسَ') &&
      d2.includes('سَطَحَ') &&
      d2.includes('بَسَطَ') &&
      d2.includes('نَبَذَ')
  );
  assert.equal(d2.includes('بَلَغَ'), false, 'Deleted words must not appear in Day 2');
  assert.equal(d2.includes('وَبَلَعَ'), false, 'Deleted words must not appear in Day 2');
  assert.equal(d2.includes('يَذَرَكَ'), false, 'Deleted words must not appear in Day 2');

  // Day 3: strictly 5 words ['فَقَدَ', 'كَسَدَ', 'رَجَزَ', 'يَنَعَ', 'نَشَأَ']
  assert.ok(
    d3.includes('فَقَدَ') &&
      d3.includes('كَسَدَ') &&
      d3.includes('رَجَزَ') &&
      d3.includes('يَنَعَ') &&
      d3.includes('نَشَأَ')
  );
  assert.equal(d3.includes('وَكَزَ'), false, 'Deleted words must not appear in Day 3');
  assert.equal(d3.includes('غَرَفَ وَأَكَلَ'), false, 'Deleted phrases must not appear in Day 3');

  // Day 4: strictly 5 words ['بَغَتَ', 'حَدَثَ', 'وَعَدَ', 'سَقَفَ', 'قَرَصَ']
  assert.ok(
    d4.includes('بَغَتَ') &&
      d4.includes('حَدَثَ') &&
      d4.includes('وَعَدَ') &&
      d4.includes('سَقَفَ') &&
      d4.includes('قَرَصَ')
  );
  assert.equal(d4.includes('كَرَمَكَ'), false, 'Deleted words must not appear in Day 4');
  assert.equal(d4.includes('فَصَرَفَكَ'), false, 'Deleted words must not appear in Day 4');

  // Day 5: strictly 5 words ['شَفَعَ', 'لَفَحَ', 'شَغَلَ', 'مَرَحَ', 'وَصَلَ']
  assert.ok(
    d5.includes('شَفَعَ') &&
      d5.includes('لَفَحَ') &&
      d5.includes('شَغَلَ') &&
      d5.includes('مَرَحَ') &&
      d5.includes('وَصَلَ')
  );
  assert.equal(d5.includes('فَصَدَقَكَ'), false, 'Deleted words must not appear in Day 5');
  assert.equal(d5.includes('وَبَلَغَكَ'), false, 'Deleted words must not appear in Day 5');

  // Day 6: strictly 5 new phrases in order (no duplication with Day 3)
  assert.deepEqual(getNoorKubraDayLesson(6)!.groups[0].wordRows, []);
  assert.deepEqual(
    [...(getNoorKubraDayLesson(6)!.groups[0].phrases ?? [])],
    [
      'حَكَمَ وَعَدَلَ',
      'قَرَأَ وَرَكَعَ',
      'سَجَدَ وَخَشَعَ',
      'زَرَعَ وَحَصَدَ',
      'قَرَأَ وَكَتَبَ',
    ]
  );
  assert.ok(
    d6.includes('حَكَمَ وَعَدَلَ') &&
      d6.includes('قَرَأَ وَرَكَعَ') &&
      d6.includes('سَجَدَ وَخَشَعَ') &&
      d6.includes('زَرَعَ وَحَصَدَ') &&
      d6.includes('قَرَأَ وَكَتَبَ')
  );
  for (const oldDay3Word of ['فَقَدَ', 'كَسَدَ', 'رَجَزَ', 'يَنَعَ', 'نَشَأَ']) {
    assert.equal(d6.includes(oldDay3Word), false, `Old Day 3 word ${oldDay3Word} must not remain in Day 6`);
  }

  // Day 7: strictly 5 words in exact order with full diacritics
  assert.deepEqual(
    [...getNoorKubraDayLesson(7)!.groups[0].wordRows[0]],
    ['فَكَذَبَ', 'فَعَطَفَ', 'فَرَجَمَ', 'فَمَسَكَ', 'فَتَرَكَ']
  );
  assert.ok(
    d7.includes('فَكَذَبَ') &&
      d7.includes('فَعَطَفَ') &&
      d7.includes('فَرَجَمَ') &&
      d7.includes('فَمَسَكَ') &&
      d7.includes('فَتَرَكَ')
  );

  // Day 8: strictly 5 words in exact order with full diacritics
  assert.deepEqual(
    [...getNoorKubraDayLesson(8)!.groups[0].wordRows[0]],
    ['أَصَلَ', 'جَهَرَ', 'أَفَلَ', 'حَرَثَ', 'بَلَغَ']
  );
  assert.ok(
    d8.includes('أَصَلَ') &&
      d8.includes('جَهَرَ') &&
      d8.includes('أَفَلَ') &&
      d8.includes('حَرَثَ') &&
      d8.includes('بَلَغَ')
  );

  // Day 9: strictly 5 new phrases in order
  assert.deepEqual(getNoorKubraDayLesson(9)!.groups[0].wordRows, []);
  assert.deepEqual(
    [...(getNoorKubraDayLesson(9)!.groups[0].phrases ?? [])],
    [
      'عَطَفَ وَ حَمَدَ',
      'كَذَبَ فَسَقَطَ',
      'كَتَمَ وَ كَذَبَ',
      'وَقَفَ وَ قَفَزَ',
      'ذَكَرَ فَفَلَحَ',
    ]
  );
  assert.ok(
    d9.includes('عَطَفَ وَ حَمَدَ') &&
      d9.includes('كَذَبَ فَسَقَطَ') &&
      d9.includes('كَتَمَ وَ كَذَبَ') &&
      d9.includes('وَقَفَ وَ قَفَزَ') &&
      d9.includes('ذَكَرَ فَفَلَحَ')
  );

  // Day 10: strictly 4 new phrases in order with exact diacritics
  assert.deepEqual(getNoorKubraDayLesson(10)!.groups[0].wordRows, []);
  assert.deepEqual(
    [...(getNoorKubraDayLesson(10)!.groups[0].phrases ?? [])],
    [
      'ذَكَرَ فَفَلَحَ',
      'شَعَرَ فَرَجَعَ',
      'دَفَعَ وَصَرَفَ',
      'صَدَقَ وَصَمَدَ',
    ]
  );
  assert.ok(
    d10.includes('ذَكَرَ فَفَلَحَ') &&
      d10.includes('شَعَرَ فَرَجَعَ') &&
      d10.includes('دَفَعَ وَصَرَفَ') &&
      d10.includes('صَدَقَ وَصَمَدَ')
  );
});

test('2. Classroom and day gating isolates train/fun Days 1..10 on both client and server', () => {
  assert.equal(isNoorKubraClassroom('train'), true);
  assert.equal(isNoorKubraClassroom('fun'), true);
  assert.equal(isNoorKubraClassroom('honey'), false);
  assert.equal(isNoorKubraClassroom('ocean'), false);

  for (const day of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    assert.equal(isNoorKubraDay('train', day), true);
    assert.equal(isNoorKubraDay('fun', day), true);
    assert.equal(isServerNoorKubraDay('train', day), true);
    assert.equal(isServerNoorKubraDay('fun', day), true);
    assert.ok(getServerKubraTitle(day)?.includes('نور البيان كبرى'));

    assert.equal(isNoorKubraDay('honey', day), false);
    assert.equal(isNoorKubraDay('ocean', day), false);
    assert.equal(isServerNoorKubraDay('honey', day), false);
    assert.equal(isServerNoorKubraDay('ocean', day), false);
  }

  for (const outOfRange of [0, -1, 11, 12]) {
    assert.equal(isNoorKubraDay('train', outOfRange), false);
    assert.equal(isNoorKubraDay('fun', outOfRange), false);
    assert.equal(isServerNoorKubraDay('train', outOfRange), false);
    assert.equal(isServerNoorKubraDay('fun', outOfRange), false);
  }

  // Young Learners Day 1 untouched
  assert.equal(isYoungLearnersNoorDay1('honey', 1), true);
  assert.equal(isYoungLearnersNoorDay1('ocean', 1), true);
  assert.equal(isYoungLearnersNoorDay1('train', 1), false);
  assert.equal(isYoungLearnersNoorDay1('fun', 1), false);
});

test('3. Day 2 standalone WAV and Days 1, 3, 4, 5 combined WAV exist and resolve correctly for train & fun, while non-Kubra classrooms and missing-audio fallbacks stay safe', () => {
  const combinedUrl = NOOR_KUBRA_COMBINED_AUDIO_URL;
  const day2Url = NOOR_KUBRA_DAY2_AUDIO_URL;
  assert.equal(NOOR_KUBRA_SINGLE_AUDIO.audioUrl, combinedUrl);
  assert.equal(NOOR_KUBRA_SINGLE_AUDIO.segmentsByDay[2]?.audioUrl, day2Url);

  const combinedWavPath = path.resolve(process.cwd(), 'public', combinedUrl.replace(/^\/+/, ''));
  assert.equal(fs.existsSync(combinedWavPath), true, 'Combined WAV file must exist under public/');

  const day2WavPath = path.resolve(process.cwd(), 'public', day2Url.replace(/^\/+/, ''));
  assert.equal(fs.existsSync(day2WavPath), true, 'Day 2 WAV file must exist under public/');

  // Parse combined WAV RIFF header
  const wavBuf = fs.readFileSync(combinedWavPath);
  assert.equal(wavBuf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wavBuf.toString('ascii', 8, 12), 'WAVE');

  // Parse Day 2 standalone WAV RIFF header
  const day2Buf = fs.readFileSync(day2WavPath);
  assert.equal(day2Buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(day2Buf.toString('ascii', 8, 12), 'WAVE');
  let d2SampleRate = 0;
  let d2BlockAlign = 0;
  let d2DataSize = 0;
  let d2Offset = 12;
  while (d2Offset + 8 <= day2Buf.length) {
    const chunkId = day2Buf.toString('ascii', d2Offset, d2Offset + 4);
    const chunkSize = day2Buf.readUInt32LE(d2Offset + 4);
    if (chunkId === 'fmt ') {
      d2SampleRate = day2Buf.readUInt32LE(d2Offset + 12);
      d2BlockAlign = day2Buf.readUInt16LE(d2Offset + 20);
    } else if (chunkId === 'data') {
      d2DataSize = chunkSize;
      break;
    }
    d2Offset += 8 + chunkSize;
  }
  assert.equal(d2SampleRate, 24000);
  assert.equal(d2BlockAlign, 2);
  const day2ActualDuration = d2DataSize / (d2SampleRate * d2BlockAlign);
  assert.ok(Math.abs(day2ActualDuration - 6.15) < 0.01, `Expected ~6.15s, got ${day2ActualDuration}`);

  // Day 2 uses full recording from 0 to 6.15s
  const seg2 = resolveNoorKubraDayAudioSegment(2);
  assert.equal(seg2.ready, true);
  if (seg2.ready) {
    assert.equal(seg2.audioUrl, day2Url);
    assert.equal(seg2.startSec, 0);
    assert.equal(seg2.endSec, 6.15);
    assert.equal(seg2.durationSec, 6.15);
  }

  // Both train and fun get the new Day 2 audio
  const trainSeg2 = resolveNoorKubraDayAudioSegment(2, undefined, 'train');
  const funSeg2 = resolveNoorKubraDayAudioSegment(2, undefined, 'fun');
  assert.equal(trainSeg2.ready, true);
  assert.equal(funSeg2.ready, true);
  if (trainSeg2.ready && funSeg2.ready) {
    assert.equal(trainSeg2.audioUrl, day2Url);
    assert.equal(funSeg2.audioUrl, day2Url);
    assert.equal(trainSeg2.startSec, 0);
    assert.equal(trainSeg2.endSec, 6.15);
    assert.equal(funSeg2.startSec, 0);
    assert.equal(funSeg2.endSec, 6.15);
  }

  // Verify Day 3 standalone WAV exists and has exact RIFF/PCM duration (~7.46s)
  const day3Url = NOOR_KUBRA_DAY3_AUDIO_URL;
  assert.equal(NOOR_KUBRA_SINGLE_AUDIO.segmentsByDay[3]?.audioUrl, day3Url);
  assert.notEqual(day3Url, day2Url);
  assert.notEqual(day3Url, combinedUrl);
  assert.equal(day3Url.includes('english'), false, 'Noor Day 3 URL must not point to English audio');
  const day3WavPath = path.resolve(process.cwd(), 'public', day3Url.replace(/^\/+/, ''));
  assert.equal(fs.existsSync(day3WavPath), true, 'Noor Day 3 WAV file must exist under public/');
  const day3Buf = fs.readFileSync(day3WavPath);
  assert.equal(day3Buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(day3Buf.toString('ascii', 8, 12), 'WAVE');
  let d3SampleRate = 0;
  let d3ByteRate = 0;
  let d3BlockAlign = 0;
  let d3DataSize = 0;
  let d3Offset = 12;
  while (d3Offset + 8 <= day3Buf.length) {
    const chunkId = day3Buf.toString('ascii', d3Offset, d3Offset + 4);
    const chunkSize = day3Buf.readUInt32LE(d3Offset + 4);
    if (chunkId === 'fmt ') {
      d3SampleRate = day3Buf.readUInt32LE(d3Offset + 12);
      d3ByteRate = day3Buf.readUInt32LE(d3Offset + 16);
      d3BlockAlign = day3Buf.readUInt16LE(d3Offset + 20);
    } else if (chunkId === 'data') {
      d3DataSize = chunkSize;
      break;
    }
    d3Offset += 8 + chunkSize;
  }
  assert.equal(d3SampleRate, 24000);
  assert.equal(d3BlockAlign, 2);
  assert.equal(d3ByteRate, 48000, 'Copied Day 3 WAV byteRate must equal sampleRate * blockAlign (48000)');
  const day3ActualDuration = d3DataSize / (d3SampleRate * d3BlockAlign);
  assert.ok(Math.abs(day3ActualDuration - 7.46) < 0.01, `Expected ~7.46s, got ${day3ActualDuration}`);

  // Both train and fun get the new Day 3 standalone file in FULL (0s to natural EOF, no hardcoded endSec)
  for (const cls of ['train', 'fun'] as const) {
    const seg3 = resolveNoorKubraDayAudioSegment(3, undefined, cls);
    assert.equal(seg3.ready, true, `${cls} must receive Noor Day 3 audio`);
    if (seg3.ready) {
      assert.equal(seg3.audioUrl, day3Url);
      assert.equal(seg3.startSec, 0);
      assert.equal(seg3.endSec, null);
      assert.equal(seg3.durationSec, null);
      assert.equal(seg3.playFullFile, true);
    }
  }

  // Dedicated per-day audioUrl resolves ready: true even when startSec/endSec are omitted
  const standaloneNoTimes = resolveNoorKubraDayAudioSegment(
    3,
    {
      audioUrl: combinedUrl,
      segmentsByDay: {
        3: { audioUrl: day3Url },
      },
    },
    'train'
  );
  assert.equal(standaloneNoTimes.ready, true);
  if (standaloneNoTimes.ready) {
    assert.equal(standaloneNoTimes.playFullFile, true);
    assert.equal(standaloneNoTimes.startSec, 0);
    assert.equal(standaloneNoTimes.endSec, null);
  }

  // Verify Day 4 standalone WAV exists and has exact RIFF/PCM duration (~5.35s)
  const day4Url = NOOR_KUBRA_DAY4_AUDIO_URL;
  assert.equal(NOOR_KUBRA_SINGLE_AUDIO.segmentsByDay[4]?.audioUrl, day4Url);
  assert.notEqual(day4Url, day3Url);
  assert.notEqual(day4Url, day2Url);
  assert.notEqual(day4Url, combinedUrl);
  assert.equal(day4Url.includes('english'), false, 'Noor Day 4 URL must not point to English audio');
  const day4WavPath = path.resolve(process.cwd(), 'public', day4Url.replace(/^\/+/, ''));
  assert.equal(fs.existsSync(day4WavPath), true, 'Noor Day 4 WAV file must exist under public/');
  const day4Buf = fs.readFileSync(day4WavPath);
  assert.equal(day4Buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(day4Buf.toString('ascii', 8, 12), 'WAVE');
  let d4SampleRate = 0;
  let d4ByteRate = 0;
  let d4BlockAlign = 0;
  let d4DataSize = 0;
  let d4Offset = 12;
  while (d4Offset + 8 <= day4Buf.length) {
    const chunkId = day4Buf.toString('ascii', d4Offset, d4Offset + 4);
    const chunkSize = day4Buf.readUInt32LE(d4Offset + 4);
    if (chunkId === 'fmt ') {
      d4SampleRate = day4Buf.readUInt32LE(d4Offset + 12);
      d4ByteRate = day4Buf.readUInt32LE(d4Offset + 16);
      d4BlockAlign = day4Buf.readUInt16LE(d4Offset + 20);
    } else if (chunkId === 'data') {
      d4DataSize = chunkSize;
      break;
    }
    d4Offset += 8 + chunkSize;
  }
  assert.equal(d4SampleRate, 24000);
  assert.equal(d4BlockAlign, 2);
  assert.equal(d4ByteRate, 48000, 'Copied Day 4 WAV byteRate must equal sampleRate * blockAlign (48000)');
  const day4ActualDuration = d4DataSize / (d4SampleRate * d4BlockAlign);
  assert.ok(Math.abs(day4ActualDuration - 5.35) < 0.01, `Expected ~5.35s, got ${day4ActualDuration}`);

  // Both train and fun get the new Day 4 standalone file in FULL (0s to natural EOF, no manual slice)
  for (const cls of ['train', 'fun'] as const) {
    const seg4 = resolveNoorKubraDayAudioSegment(4, undefined, cls);
    assert.equal(seg4.ready, true, `${cls} must receive Noor Day 4 audio`);
    if (seg4.ready) {
      assert.equal(seg4.audioUrl, day4Url);
      assert.equal(seg4.startSec, 0);
      assert.equal(seg4.endSec, null);
      assert.equal(seg4.durationSec, null);
      assert.equal(seg4.playFullFile, true);
    }
  }

  // Verify Day 5 standalone WAV exists and has exact RIFF/PCM duration (~7.62s)
  const day5Url = NOOR_KUBRA_DAY5_AUDIO_URL;
  assert.equal(NOOR_KUBRA_SINGLE_AUDIO.segmentsByDay[5]?.audioUrl, day5Url);
  assert.notEqual(day5Url, day4Url);
  assert.notEqual(day5Url, day3Url);
  assert.notEqual(day5Url, day2Url);
  assert.notEqual(day5Url, combinedUrl);
  assert.equal(day5Url.includes('english'), false, 'Noor Day 5 URL must not point to English audio');
  const day5WavPath = path.resolve(process.cwd(), 'public', day5Url.replace(/^\/+/, ''));
  assert.equal(fs.existsSync(day5WavPath), true, 'Noor Day 5 WAV file must exist under public/');
  const day5Buf = fs.readFileSync(day5WavPath);
  assert.equal(day5Buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(day5Buf.toString('ascii', 8, 12), 'WAVE');
  let d5SampleRate = 0;
  let d5ByteRate = 0;
  let d5BlockAlign = 0;
  let d5DataSize = 0;
  let d5Offset = 12;
  while (d5Offset + 8 <= day5Buf.length) {
    const chunkId = day5Buf.toString('ascii', d5Offset, d5Offset + 4);
    const chunkSize = day5Buf.readUInt32LE(d5Offset + 4);
    if (chunkId === 'fmt ') {
      d5SampleRate = day5Buf.readUInt32LE(d5Offset + 12);
      d5ByteRate = day5Buf.readUInt32LE(d5Offset + 16);
      d5BlockAlign = day5Buf.readUInt16LE(d5Offset + 20);
    } else if (chunkId === 'data') {
      d5DataSize = chunkSize;
      break;
    }
    d5Offset += 8 + chunkSize;
  }
  assert.equal(d5SampleRate, 24000);
  assert.equal(d5BlockAlign, 2);
  assert.equal(d5ByteRate, 48000, 'Copied Day 5 WAV byteRate must equal sampleRate * blockAlign (48000)');
  const day5ActualDuration = d5DataSize / (d5SampleRate * d5BlockAlign);
  assert.ok(Math.abs(day5ActualDuration - 7.62) < 0.01, `Expected ~7.62s, got ${day5ActualDuration}`);

  // Both train and fun get the new Day 5 standalone file in FULL (0s to natural EOF, no manual slice)
  for (const cls of ['train', 'fun'] as const) {
    const seg5 = resolveNoorKubraDayAudioSegment(5, undefined, cls);
    assert.equal(seg5.ready, true, `${cls} must receive Noor Day 5 audio`);
    if (seg5.ready) {
      assert.equal(seg5.audioUrl, day5Url);
      assert.equal(seg5.startSec, 0);
      assert.equal(seg5.endSec, null);
      assert.equal(seg5.durationSec, null);
      assert.equal(seg5.playFullFile, true);
    }
  }

  // Verify Day 6 standalone WAV exists, old Day 6 file is preserved, and header/duration (~11.24s) are valid
  const day6Url = NOOR_KUBRA_DAY6_AUDIO_URL;
  assert.equal(day6Url, '/assets/audio/noor_kubra_day6_phrases.wav');
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'public/assets/audio/noor_kubra_day6.wav')),
    true,
    'Previous Day 6 WAV file must remain preserved on disk'
  );
  assert.equal(NOOR_KUBRA_SINGLE_AUDIO.segmentsByDay[6]?.audioUrl, day6Url);
  assert.equal(NOOR_KUBRA_SINGLE_AUDIO.dayAudioUrls?.[6], day6Url);
  assert.notEqual(day6Url, day5Url);
  assert.notEqual(day6Url, day4Url);
  assert.notEqual(day6Url, day3Url);
  assert.notEqual(day6Url, day2Url);
  assert.notEqual(day6Url, combinedUrl);
  assert.equal(day6Url.includes('english'), false, 'Noor Day 6 URL must not point to English audio');
  const day6WavPath = path.resolve(process.cwd(), 'public', day6Url.replace(/^\/+/, ''));
  assert.equal(fs.existsSync(day6WavPath), true, 'Noor Day 6 WAV file must exist under public/');
  const day6Buf = fs.readFileSync(day6WavPath);
  assert.equal(day6Buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(day6Buf.toString('ascii', 8, 12), 'WAVE');
  let d6AudioFormat = 0;
  let d6Channels = 0;
  let d6SampleRate = 0;
  let d6ByteRate = 0;
  let d6BlockAlign = 0;
  let d6BitsPerSample = 0;
  let d6DataSize = 0;
  let d6Offset = 12;
  while (d6Offset + 8 <= day6Buf.length) {
    const chunkId = day6Buf.toString('ascii', d6Offset, d6Offset + 4);
    const chunkSize = day6Buf.readUInt32LE(d6Offset + 4);
    if (chunkId === 'fmt ') {
      d6AudioFormat = day6Buf.readUInt16LE(d6Offset + 8);
      d6Channels = day6Buf.readUInt16LE(d6Offset + 10);
      d6SampleRate = day6Buf.readUInt32LE(d6Offset + 12);
      d6ByteRate = day6Buf.readUInt32LE(d6Offset + 16);
      d6BlockAlign = day6Buf.readUInt16LE(d6Offset + 20);
      d6BitsPerSample = day6Buf.readUInt16LE(d6Offset + 22);
    } else if (chunkId === 'data') {
      d6DataSize = chunkSize;
      break;
    }
    d6Offset += 8 + chunkSize;
  }
  assert.equal(d6AudioFormat, 1);
  assert.equal(d6Channels, 1);
  assert.equal(d6SampleRate, 24000);
  assert.equal(d6BlockAlign, 2);
  assert.equal(d6BitsPerSample, 16);
  assert.equal(d6ByteRate, 48000, 'Copied Day 6 WAV byteRate must equal sampleRate * blockAlign (48000)');
  const day6ActualDuration = d6DataSize / (d6SampleRate * d6BlockAlign);
  assert.ok(Math.abs(day6ActualDuration - 11.24) < 0.01, `Expected ~11.24s, got ${day6ActualDuration}`);

  // Both train and fun get the new Day 6 standalone file in FULL (0s to natural EOF, no manual slice)
  for (const cls of ['train', 'fun'] as const) {
    const seg6 = resolveNoorKubraDayAudioSegment(6, undefined, cls);
    assert.equal(seg6.ready, true, `${cls} must receive Noor Day 6 audio`);
    if (seg6.ready) {
      assert.equal(seg6.audioUrl, day6Url);
      assert.equal(seg6.startSec, 0);
      assert.equal(seg6.endSec, null);
      assert.equal(seg6.durationSec, null);
      assert.equal(seg6.playFullFile, true);
    }
  }

  // Verify Day 7 standalone WAV exists and header/duration (~8.83s) are valid
  const day7Url = NOOR_KUBRA_DAY7_AUDIO_URL;
  assert.equal(day7Url, '/assets/audio/noor_kubra_day7.wav');
  assert.equal(NOOR_KUBRA_SINGLE_AUDIO.segmentsByDay[7]?.audioUrl, day7Url);
  assert.equal(NOOR_KUBRA_SINGLE_AUDIO.dayAudioUrls?.[7], day7Url);
  for (const prevUrl of [day6Url, day5Url, day4Url, day3Url, day2Url, combinedUrl]) {
    assert.notEqual(day7Url, prevUrl);
  }
  assert.equal(day7Url.includes('english'), false, 'Noor Day 7 URL must not point to English audio');
  const day7WavPath = path.resolve(process.cwd(), 'public', day7Url.replace(/^\/+/, ''));
  assert.equal(fs.existsSync(day7WavPath), true, 'Noor Day 7 WAV file must exist under public/');
  const day7Buf = fs.readFileSync(day7WavPath);
  assert.equal(day7Buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(day7Buf.toString('ascii', 8, 12), 'WAVE');
  let d7AudioFormat = 0;
  let d7Channels = 0;
  let d7SampleRate = 0;
  let d7ByteRate = 0;
  let d7BlockAlign = 0;
  let d7BitsPerSample = 0;
  let d7DataSize = 0;
  let d7Offset = 12;
  while (d7Offset + 8 <= day7Buf.length) {
    const chunkId = day7Buf.toString('ascii', d7Offset, d7Offset + 4);
    const chunkSize = day7Buf.readUInt32LE(d7Offset + 4);
    if (chunkId === 'fmt ') {
      d7AudioFormat = day7Buf.readUInt16LE(d7Offset + 8);
      d7Channels = day7Buf.readUInt16LE(d7Offset + 10);
      d7SampleRate = day7Buf.readUInt32LE(d7Offset + 12);
      d7ByteRate = day7Buf.readUInt32LE(d7Offset + 16);
      d7BlockAlign = day7Buf.readUInt16LE(d7Offset + 20);
      d7BitsPerSample = day7Buf.readUInt16LE(d7Offset + 22);
    } else if (chunkId === 'data') {
      d7DataSize = chunkSize;
      break;
    }
    d7Offset += 8 + chunkSize;
  }
  assert.equal(d7AudioFormat, 1);
  assert.equal(d7Channels, 1);
  assert.equal(d7SampleRate, 24000);
  assert.equal(d7BlockAlign, 2);
  assert.equal(d7BitsPerSample, 16);
  assert.equal(d7ByteRate, 48000, 'Copied Day 7 WAV byteRate must equal sampleRate * blockAlign (48000)');
  const day7ActualDuration = d7DataSize / (d7SampleRate * d7BlockAlign);
  assert.ok(Math.abs(day7ActualDuration - 8.83) < 0.01, `Expected ~8.83s, got ${day7ActualDuration}`);

  // Both train and fun get the new Day 7 standalone file in FULL (0s to natural EOF, no manual slice)
  for (const cls of ['train', 'fun'] as const) {
    const seg7 = resolveNoorKubraDayAudioSegment(7, undefined, cls);
    assert.equal(seg7.ready, true, `${cls} must receive Noor Day 7 audio`);
    if (seg7.ready) {
      assert.equal(seg7.audioUrl, day7Url);
      assert.equal(seg7.startSec, 0);
      assert.equal(seg7.endSec, null);
      assert.equal(seg7.durationSec, null);
      assert.equal(seg7.playFullFile, true);
    }
  }

  // Verify Day 8 standalone WAV exists, raw upload is preserved, and header/duration (~5.81s) are valid
  const day8Url = NOOR_KUBRA_DAY8_AUDIO_URL;
  assert.equal(day8Url, '/assets/audio/noor_kubra_day8.wav');
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio/_____________bd1f9aeb.wav')),
    true,
    'Raw uploaded Day 8 WAV file must remain preserved on disk'
  );
  assert.equal(NOOR_KUBRA_SINGLE_AUDIO.segmentsByDay[8]?.audioUrl, day8Url);
  assert.equal(NOOR_KUBRA_SINGLE_AUDIO.dayAudioUrls?.[8], day8Url);
  for (const prevUrl of [day7Url, day6Url, day5Url, day4Url, day3Url, day2Url, combinedUrl]) {
    assert.notEqual(day8Url, prevUrl);
  }
  assert.equal(day8Url.includes('english'), false, 'Noor Day 8 URL must not point to English audio');
  const day8WavPath = path.resolve(process.cwd(), 'public', day8Url.replace(/^\/+/, ''));
  assert.equal(fs.existsSync(day8WavPath), true, 'Noor Day 8 WAV file must exist under public/');
  const day8Buf = fs.readFileSync(day8WavPath);
  assert.equal(day8Buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(day8Buf.toString('ascii', 8, 12), 'WAVE');
  let d8AudioFormat = 0;
  let d8Channels = 0;
  let d8SampleRate = 0;
  let d8ByteRate = 0;
  let d8BlockAlign = 0;
  let d8BitsPerSample = 0;
  let d8DataSize = 0;
  let d8Offset = 12;
  while (d8Offset + 8 <= day8Buf.length) {
    const chunkId = day8Buf.toString('ascii', d8Offset, d8Offset + 4);
    const chunkSize = day8Buf.readUInt32LE(d8Offset + 4);
    if (chunkId === 'fmt ') {
      d8AudioFormat = day8Buf.readUInt16LE(d8Offset + 8);
      d8Channels = day8Buf.readUInt16LE(d8Offset + 10);
      d8SampleRate = day8Buf.readUInt32LE(d8Offset + 12);
      d8ByteRate = day8Buf.readUInt32LE(d8Offset + 16);
      d8BlockAlign = day8Buf.readUInt16LE(d8Offset + 20);
      d8BitsPerSample = day8Buf.readUInt16LE(d8Offset + 22);
    } else if (chunkId === 'data') {
      d8DataSize = chunkSize;
      break;
    }
    d8Offset += 8 + chunkSize;
  }
  assert.equal(d8AudioFormat, 1);
  assert.equal(d8Channels, 1);
  assert.equal(d8SampleRate, 24000);
  assert.equal(d8BlockAlign, 2);
  assert.equal(d8BitsPerSample, 16);
  assert.equal(d8ByteRate, 48000, 'Copied Day 8 WAV byteRate must equal sampleRate * blockAlign (48000)');
  const day8ActualDuration = d8DataSize / (d8SampleRate * d8BlockAlign);
  assert.ok(Math.abs(day8ActualDuration - 5.81) < 0.01, `Expected ~5.81s, got ${day8ActualDuration}`);

  // Both train and fun get the new Day 8 standalone file in FULL (0s to natural EOF, no manual slice)
  for (const cls of ['train', 'fun'] as const) {
    const seg8 = resolveNoorKubraDayAudioSegment(8, undefined, cls);
    assert.equal(seg8.ready, true, `${cls} must receive Noor Day 8 audio`);
    if (seg8.ready) {
      assert.equal(seg8.audioUrl, day8Url);
      assert.equal(seg8.startSec, 0);
      assert.equal(seg8.endSec, null);
      assert.equal(seg8.durationSec, null);
      assert.equal(seg8.playFullFile, true);
    }
  }

  // Verify Day 9 standalone WAV exists, raw upload is preserved, and header/duration (~11.17s) are valid
  const day9Url = NOOR_KUBRA_DAY9_AUDIO_URL;
  assert.equal(day9Url, '/assets/audio/noor_kubra_day9.wav');
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio/_____________50ee923e.wav')),
    true,
    'Raw uploaded Day 9 WAV file must remain preserved on disk'
  );
  assert.equal(NOOR_KUBRA_SINGLE_AUDIO.segmentsByDay[9]?.audioUrl, day9Url);
  assert.equal(NOOR_KUBRA_SINGLE_AUDIO.dayAudioUrls?.[9], day9Url);
  for (const prevUrl of [day8Url, day7Url, day6Url, day5Url, day4Url, day3Url, day2Url, combinedUrl]) {
    assert.notEqual(day9Url, prevUrl);
  }
  assert.equal(day9Url.includes('english'), false, 'Noor Day 9 URL must not point to English audio');
  const day9WavPath = path.resolve(process.cwd(), 'public', day9Url.replace(/^\/+/, ''));
  assert.equal(fs.existsSync(day9WavPath), true, 'Noor Day 9 WAV file must exist under public/');
  const day9Buf = fs.readFileSync(day9WavPath);
  assert.equal(day9Buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(day9Buf.toString('ascii', 8, 12), 'WAVE');
  let d9AudioFormat = 0;
  let d9Channels = 0;
  let d9SampleRate = 0;
  let d9ByteRate = 0;
  let d9BlockAlign = 0;
  let d9BitsPerSample = 0;
  let d9DataSize = 0;
  let d9Offset = 12;
  while (d9Offset + 8 <= day9Buf.length) {
    const chunkId = day9Buf.toString('ascii', d9Offset, d9Offset + 4);
    const chunkSize = day9Buf.readUInt32LE(d9Offset + 4);
    if (chunkId === 'fmt ') {
      d9AudioFormat = day9Buf.readUInt16LE(d9Offset + 8);
      d9Channels = day9Buf.readUInt16LE(d9Offset + 10);
      d9SampleRate = day9Buf.readUInt32LE(d9Offset + 12);
      d9ByteRate = day9Buf.readUInt32LE(d9Offset + 16);
      d9BlockAlign = day9Buf.readUInt16LE(d9Offset + 20);
      d9BitsPerSample = day9Buf.readUInt16LE(d9Offset + 22);
    } else if (chunkId === 'data') {
      d9DataSize = chunkSize;
      break;
    }
    d9Offset += 8 + chunkSize;
  }
  assert.equal(d9AudioFormat, 1);
  assert.equal(d9Channels, 1);
  assert.equal(d9SampleRate, 24000);
  assert.equal(d9BlockAlign, 2);
  assert.equal(d9BitsPerSample, 16);
  assert.equal(d9ByteRate, 48000, 'Copied Day 9 WAV byteRate must equal sampleRate * blockAlign (48000)');
  const day9ActualDuration = d9DataSize / (d9SampleRate * d9BlockAlign);
  assert.ok(Math.abs(day9ActualDuration - 11.17) < 0.01, `Expected ~11.17s, got ${day9ActualDuration}`);

  // Both train and fun get the new Day 9 standalone file in FULL (0s to natural EOF, no manual slice)
  for (const cls of ['train', 'fun'] as const) {
    const seg9 = resolveNoorKubraDayAudioSegment(9, undefined, cls);
    assert.equal(seg9.ready, true, `${cls} must receive Noor Day 9 audio`);
    if (seg9.ready) {
      assert.equal(seg9.audioUrl, day9Url);
      assert.equal(seg9.startSec, 0);
      assert.equal(seg9.endSec, null);
      assert.equal(seg9.durationSec, null);
      assert.equal(seg9.playFullFile, true);
    }
  }

  // Verify Day 10 standalone WAV exists, raw upload is preserved, and header/duration (~10.16s) are valid
  const day10Url = NOOR_KUBRA_DAY10_AUDIO_URL;
  assert.equal(day10Url, '/assets/audio/noor_kubra_day10.wav');
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio/______________0e1c9522.wav')),
    true,
    'Raw uploaded Day 10 WAV file must remain preserved on disk'
  );
  assert.equal(NOOR_KUBRA_SINGLE_AUDIO.segmentsByDay[10]?.audioUrl, day10Url);
  assert.equal(NOOR_KUBRA_SINGLE_AUDIO.dayAudioUrls?.[10], day10Url);
  for (const prevUrl of [day9Url, day8Url, day7Url, day6Url, day5Url, day4Url, day3Url, day2Url, combinedUrl]) {
    assert.notEqual(day10Url, prevUrl);
  }
  assert.equal(day10Url.includes('english'), false, 'Noor Day 10 URL must not point to English audio');
  const day10WavPath = path.resolve(process.cwd(), 'public', day10Url.replace(/^\/+/, ''));
  assert.equal(fs.existsSync(day10WavPath), true, 'Noor Day 10 WAV file must exist under public/');
  const day10Buf = fs.readFileSync(day10WavPath);
  assert.equal(day10Buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(day10Buf.toString('ascii', 8, 12), 'WAVE');
  let d10AudioFormat = 0;
  let d10Channels = 0;
  let d10SampleRate = 0;
  let d10ByteRate = 0;
  let d10BlockAlign = 0;
  let d10BitsPerSample = 0;
  let d10DataSize = 0;
  let d10Offset = 12;
  while (d10Offset + 8 <= day10Buf.length) {
    const chunkId = day10Buf.toString('ascii', d10Offset, d10Offset + 4);
    const chunkSize = day10Buf.readUInt32LE(d10Offset + 4);
    if (chunkId === 'fmt ') {
      d10AudioFormat = day10Buf.readUInt16LE(d10Offset + 8);
      d10Channels = day10Buf.readUInt16LE(d10Offset + 10);
      d10SampleRate = day10Buf.readUInt32LE(d10Offset + 12);
      d10ByteRate = day10Buf.readUInt32LE(d10Offset + 16);
      d10BlockAlign = day10Buf.readUInt16LE(d10Offset + 20);
      d10BitsPerSample = day10Buf.readUInt16LE(d10Offset + 22);
    } else if (chunkId === 'data') {
      d10DataSize = chunkSize;
      break;
    }
    d10Offset += 8 + chunkSize;
  }
  assert.equal(d10AudioFormat, 1);
  assert.equal(d10Channels, 1);
  assert.equal(d10SampleRate, 24000);
  assert.equal(d10BlockAlign, 2);
  assert.equal(d10BitsPerSample, 16);
  assert.equal(d10ByteRate, 48000, 'Copied Day 10 WAV byteRate must equal sampleRate * blockAlign (48000)');
  const day10ActualDuration = d10DataSize / (d10SampleRate * d10BlockAlign);
  assert.ok(Math.abs(day10ActualDuration - 10.16) < 0.01, `Expected ~10.16s, got ${day10ActualDuration}`);

  // Both train and fun get the new Day 10 standalone file in FULL (0s to natural EOF, no manual slice)
  for (const cls of ['train', 'fun'] as const) {
    const seg10 = resolveNoorKubraDayAudioSegment(10, undefined, cls);
    assert.equal(seg10.ready, true, `${cls} must receive Noor Day 10 audio`);
    if (seg10.ready) {
      assert.equal(seg10.audioUrl, day10Url);
      assert.equal(seg10.startSec, 0);
      assert.equal(seg10.endSec, null);
      assert.equal(seg10.durationSec, null);
      assert.equal(seg10.playFullFile, true);
    }
  }

  // StudentDetailModal supervisor preview routes Noor Kubra to NoorKubraLessonView
  const modalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/StudentDetailModal.tsx'),
    'utf8'
  );
  assert.ok(modalSrc.includes('isNoorKubraDay(student.classroomId, previewDay)'));
  assert.ok(modalSrc.includes('<NoorKubraLessonView'));

  // Day 1 still uses the combined audio file with original segment boundaries
  const seg1 = resolveNoorKubraDayAudioSegment(1);
  assert.equal(seg1.ready, true, 'Day 1 segment must be ready');
  if (seg1.ready) {
    assert.equal(seg1.audioUrl, combinedUrl, 'Day 1 must use combined URL');
    assert.equal(seg1.startSec, 0);
    assert.equal(seg1.endSec, 10.3);
  }

  // Non-Kubra classrooms ('honey', 'ocean') are safely rejected for Days 1..10
  for (const day of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    assert.equal(resolveNoorKubraDayAudioSegment(day, undefined, 'honey').ready, false);
    assert.equal(resolveNoorKubraDayAudioSegment(day, undefined, 'ocean').ready, false);
  }
  assert.equal(resolveNoorKubraDayAudioSegment(11).ready, false);

  // Missing-audio state still reports no_audio_file cleanly
  for (const day of [1, 2, 3, 4, 5]) {
    const unresolved = resolveNoorKubraDayAudioSegment(day, {
      audioUrl: null,
      segmentsByDay: {},
    });
    assert.equal(unresolved.ready, false);
    if (!unresolved.ready) {
      assert.equal(unresolved.reason, 'no_audio_file');
    }
  }

  const partialConfig = {
    audioUrl: 'https://cdn.example.test/noor-kubra-1-5.mp3',
    segmentsByDay: {
      1: { startSec: 0, endSec: 42.5 },
      2: { startSec: 43, endSec: 88 },
      3: { startSec: 90, endSec: 90 }, // invalid: end <= start
      4: { startSec: -2, endSec: 12 }, // invalid: negative start
      5: { startSec: null, endSec: null }, // invalid: missing
    },
  };

  const s1 = resolveNoorKubraDayAudioSegment(1, partialConfig);
  assert.equal(s1.ready, true);
  if (s1.ready) {
    assert.equal(s1.startSec, 0);
    assert.equal(s1.endSec, 42.5);
    assert.equal(s1.durationSec, 42.5);
  }

  const s2 = resolveNoorKubraDayAudioSegment(2, partialConfig);
  assert.equal(s2.ready, true);
  if (s2.ready) {
    assert.equal(s2.startSec, 43);
    assert.equal(s2.endSec, 88);
    assert.equal(s2.durationSec, 45);
  }

  for (const badDay of [3, 4, 5]) {
    const sBad = resolveNoorKubraDayAudioSegment(badDay, partialConfig);
    assert.equal(sBad.ready, false);
    if (!sBad.ready) assert.equal(sBad.reason, 'missing_timestamps');
  }
});

test('4. NoorKubraLessonView renders identical curriculum for train & fun with distinct classroom identities, central day gate, and no fake audio', () => {
  const trainHtml = renderToStaticMarkup(
    React.createElement(NoorKubraLessonView, {
      student: makeStudent('train', 1),
      academySettings: makeAcademySettings([1, 2]),
      academySettingsLoaded: true,
      onClose: () => undefined,
    })
  );
  const funHtml = renderToStaticMarkup(
    React.createElement(NoorKubraLessonView, {
      student: makeStudent('fun', 1),
      academySettings: makeAcademySettings([1, 2]),
      academySettingsLoaded: true,
      onClose: () => undefined,
    })
  );

  // Distinct classroom themes preserved
  assert.ok(trainHtml.includes('#1E3A8A'));
  assert.ok(trainHtml.includes('فصل القطار (KG3)'));
  assert.ok(funHtml.includes('#DB2777'));
  assert.ok(funHtml.includes('فصل مملكة المرح (KG3)'));

  // Exact same title, single WAV audio element, and verbatim words appear in both classrooms
  for (const html of [trainHtml, funHtml]) {
    assert.ok(html.includes('نور البيان كبرى – اليوم الأول'));
    assert.ok(html.includes('شَفَعَ'));
    assert.ok(html.includes('زَجَرَ'));
    assert.ok(html.includes('ذَبَحَ'));
    assert.ok(html.includes('بَحَثَ'));
    assert.ok(html.includes('أَسَدَ'));
    assert.equal(html.includes('أَفَلَ'), false, 'Deleted words must not appear in rendered HTML');
    assert.equal(html.includes('حَرَثَ'), false, 'Deleted words must not appear in rendered HTML');
    assert.ok(html.includes('<audio'));
    assert.ok(html.includes('/assets/aistudio/_______________9605a8d3.wav'));
    assert.equal(html.includes('data-noor-kubra-audio-pending="true"'), false);
    // Strictly 10 day selector buttons (no day 11)
    assert.equal((html.match(/data-noor-kubra-day-btn="/g) ?? []).length, 10);
    assert.equal(html.includes('data-noor-kubra-day-btn="11"'), false);
  }

  // Day 2 uses the newly replaced audio file for BOTH train and fun classrooms
  const trainDay2Html = renderToStaticMarkup(
    React.createElement(NoorKubraLessonView, {
      student: makeStudent('train', 2),
      academySettings: makeAcademySettings([1, 2]),
      academySettingsLoaded: true,
      onClose: () => undefined,
    })
  );
  const funDay2Html = renderToStaticMarkup(
    React.createElement(NoorKubraLessonView, {
      student: makeStudent('fun', 2),
      academySettings: makeAcademySettings([1, 2]),
      academySettingsLoaded: true,
      onClose: () => undefined,
    })
  );
  for (const html of [trainDay2Html, funDay2Html]) {
    assert.ok(html.includes('نور البيان كبرى – اليوم الثاني'));
    assert.ok(html.includes('قَعَدَ'));
    assert.ok(html.includes('عَكَسَ'));
    assert.ok(html.includes('سَطَحَ'));
    assert.ok(html.includes('بَسَطَ'));
    assert.ok(html.includes('نَبَذَ'));
    assert.ok(html.includes('<audio'));
    assert.ok(html.includes(NOOR_KUBRA_DAY2_AUDIO_URL));
    assert.equal(html.includes(NOOR_KUBRA_COMBINED_AUDIO_URL), false, 'Day 2 must NOT use the old combined audio');
    assert.equal(html.includes('data-noor-kubra-audio-pending="true"'), false);
  }

  // Missing-audio state hides <audio>, disables play/replay, shows clear notice, and still exposes recording CTA
  const noAudioHtml = renderToStaticMarkup(
    React.createElement(NoorKubraLessonView, {
      student: makeStudent('train', 1),
      audioConfig: { audioUrl: null, segmentsByDay: {} },
      academySettings: makeAcademySettings([1]),
      academySettingsLoaded: true,
      onClose: () => undefined,
    })
  );
  assert.ok(noAudioHtml.includes('data-noor-kubra-audio-pending="true"'));
  assert.equal(/<audio\b/i.test(noAudioHtml), false, 'Must not render <audio> when file is absent');
  assert.ok(noAudioHtml.includes('data-noor-kubra-start-recording-stage="true"'));
  assert.ok(noAudioHtml.includes('ابدئي التسجيل'));

  // Closed day via central academySettings blocks words & recording
  const closedHtml = renderToStaticMarkup(
    React.createElement(NoorKubraLessonView, {
      student: makeStudent('train', 3),
      academySettings: makeAcademySettings([1]),
      academySettingsLoaded: true,
      onClose: () => undefined,
    })
  );
  assert.equal(closedHtml.includes('data-noor-kubra-words-board="listen"'), false);
  assert.equal(closedHtml.includes('فَقَدَ'), false);

  // Day 3 open displays 5 words verbatim with the NEW standalone Day 3 WAV audio for BOTH train and fun
  for (const cls of ['train', 'fun'] as const) {
    const day3Html = renderToStaticMarkup(
      React.createElement(NoorKubraLessonView, {
        student: makeStudent(cls, 3),
        academySettings: makeAcademySettings([1, 2, 3]),
        academySettingsLoaded: true,
        onClose: () => undefined,
      })
    );
    assert.ok(day3Html.includes('<audio'), `${cls} Day 3 must render <audio>`);
    assert.ok(day3Html.includes(NOOR_KUBRA_DAY3_AUDIO_URL), `${cls} Day 3 must use new standalone WAV`);
    assert.equal(day3Html.includes(NOOR_KUBRA_COMBINED_AUDIO_URL), false, `${cls} Day 3 must NOT use combined WAV`);
    assert.equal(day3Html.includes(NOOR_KUBRA_DAY2_AUDIO_URL), false, `${cls} Day 3 must NOT use Day 2 WAV`);
    assert.equal(day3Html.includes('english_kubra_day3'), false, `${cls} Day 3 must NOT leak English WAV`);
    assert.equal(day3Html.includes('data-noor-kubra-audio-pending="true"'), false);
    assert.ok(day3Html.includes('فَقَدَ'));
    assert.ok(day3Html.includes('كَسَدَ'));
    assert.ok(day3Html.includes('رَجَزَ'));
    assert.ok(day3Html.includes('يَنَعَ'));
    assert.ok(day3Html.includes('نَشَأَ'));
    assert.equal(day3Html.includes('غَرَفَ وَأَكَلَ'), false);
    assert.equal(day3Html.includes('وَكَزَ'), false);
  }

  // Day 4 open displays the 5 exact words verbatim with the NEW standalone Day 4 WAV audio for BOTH train and fun (student & supervisor preview)
  for (const cls of ['train', 'fun'] as const) {
    for (const isSupervisorPreview of [false, true]) {
      const day4Html = renderToStaticMarkup(
        React.createElement(NoorKubraLessonView, {
          student: makeStudent(cls, 4),
          isSupervisorPreview,
          academySettings: makeAcademySettings([1, 2, 3, 4]),
          academySettingsLoaded: true,
          onClose: () => undefined,
        })
      );
      assert.ok(day4Html.includes('<audio'), `${cls} Day 4 (preview=${isSupervisorPreview}) must render <audio>`);
      assert.ok(day4Html.includes(NOOR_KUBRA_DAY4_AUDIO_URL), `${cls} Day 4 must use new standalone WAV`);
      assert.equal(day4Html.includes(NOOR_KUBRA_COMBINED_AUDIO_URL), false, `${cls} Day 4 must NOT use combined WAV`);
      assert.equal(day4Html.includes(NOOR_KUBRA_DAY2_AUDIO_URL), false, `${cls} Day 4 must NOT use Day 2 WAV`);
      assert.equal(day4Html.includes(NOOR_KUBRA_DAY3_AUDIO_URL), false, `${cls} Day 4 must NOT use Day 3 WAV`);
      assert.equal(day4Html.includes('data-noor-kubra-audio-pending="true"'), false);
      assert.ok(day4Html.includes('بَغَتَ'));
      assert.ok(day4Html.includes('حَدَثَ'));
      assert.ok(day4Html.includes('وَعَدَ'));
      assert.ok(day4Html.includes('سَقَفَ'));
      assert.ok(day4Html.includes('قَرَصَ'));
    }
  }

  // Day 5 open displays the 5 exact words verbatim with the NEW standalone Day 5 WAV audio for BOTH train and fun (student & supervisor preview)
  for (const cls of ['train', 'fun'] as const) {
    for (const isSupervisorPreview of [false, true]) {
      const day5Html = renderToStaticMarkup(
        React.createElement(NoorKubraLessonView, {
          student: makeStudent(cls, 5),
          isSupervisorPreview,
          academySettings: makeAcademySettings([1, 2, 3, 4, 5]),
          academySettingsLoaded: true,
          onClose: () => undefined,
        })
      );
      assert.ok(day5Html.includes('<audio'), `${cls} Day 5 (preview=${isSupervisorPreview}) must render <audio>`);
      assert.ok(day5Html.includes(NOOR_KUBRA_DAY5_AUDIO_URL), `${cls} Day 5 must use new standalone WAV`);
      assert.equal(day5Html.includes(NOOR_KUBRA_COMBINED_AUDIO_URL), false, `${cls} Day 5 must NOT use combined WAV`);
      assert.equal(day5Html.includes(NOOR_KUBRA_DAY2_AUDIO_URL), false, `${cls} Day 5 must NOT use Day 2 WAV`);
      assert.equal(day5Html.includes(NOOR_KUBRA_DAY3_AUDIO_URL), false, `${cls} Day 5 must NOT use Day 3 WAV`);
      assert.equal(day5Html.includes(NOOR_KUBRA_DAY4_AUDIO_URL), false, `${cls} Day 5 must NOT use Day 4 WAV`);
      assert.equal(day5Html.includes('data-noor-kubra-audio-pending="true"'), false);
      assert.ok(day5Html.includes('شَفَعَ'));
      assert.ok(day5Html.includes('لَفَحَ'));
      assert.ok(day5Html.includes('شَغَلَ'));
      assert.ok(day5Html.includes('مَرَحَ'));
      assert.ok(day5Html.includes('وَصَلَ'));
    }
  }

  // Day 6 open displays the 5 exact phrases verbatim with the NEW standalone Day 6 WAV audio for BOTH train and fun (student & supervisor preview)
  for (const cls of ['train', 'fun'] as const) {
    for (const isSupervisorPreview of [false, true]) {
      const day6Html = renderToStaticMarkup(
        React.createElement(NoorKubraLessonView, {
          student: makeStudent(cls, 6),
          isSupervisorPreview,
          academySettings: makeAcademySettings([1, 2, 3, 4, 5, 6]),
          academySettingsLoaded: true,
          onClose: () => undefined,
        })
      );
      assert.ok(day6Html.includes('<audio'), `${cls} Day 6 (preview=${isSupervisorPreview}) must render <audio>`);
      assert.ok(day6Html.includes(NOOR_KUBRA_DAY6_AUDIO_URL), `${cls} Day 6 must use new standalone phrases WAV`);
      assert.equal(day6Html.includes('/assets/audio/noor_kubra_day6.wav'), false, `${cls} Day 6 must NOT use old WAV`);
      assert.equal(day6Html.includes(NOOR_KUBRA_COMBINED_AUDIO_URL), false, `${cls} Day 6 must NOT use combined WAV`);
      assert.equal(day6Html.includes(NOOR_KUBRA_DAY2_AUDIO_URL), false, `${cls} Day 6 must NOT use Day 2 WAV`);
      assert.equal(day6Html.includes(NOOR_KUBRA_DAY3_AUDIO_URL), false, `${cls} Day 6 must NOT use Day 3 WAV`);
      assert.equal(day6Html.includes(NOOR_KUBRA_DAY4_AUDIO_URL), false, `${cls} Day 6 must NOT use Day 4 WAV`);
      assert.equal(day6Html.includes(NOOR_KUBRA_DAY5_AUDIO_URL), false, `${cls} Day 6 must NOT use Day 5 WAV`);
      assert.equal(day6Html.includes('data-noor-kubra-audio-pending="true"'), false);
      assert.ok(day6Html.includes('نور البيان كبرى – اليوم السادس'));
      assert.ok(day6Html.includes('٥ تراكيب'));
      assert.equal(day6Html.includes('٠ كلمة'), false);
      assert.equal((day6Html.match(/data-noor-kubra-phrase="true"/g) ?? []).length, 5);
      assert.ok(day6Html.includes('حَكَمَ وَعَدَلَ'));
      assert.ok(day6Html.includes('قَرَأَ وَرَكَعَ'));
      assert.ok(day6Html.includes('سَجَدَ وَخَشَعَ'));
      assert.ok(day6Html.includes('زَرَعَ وَحَصَدَ'));
      assert.ok(day6Html.includes('قَرَأَ وَكَتَبَ'));
      assert.equal(day6Html.includes('فَقَدَ'), false);
      assert.equal(day6Html.includes('كَسَدَ'), false);
      assert.equal(day6Html.includes('رَجَزَ'), false);
      assert.equal(day6Html.includes('يَنَعَ'), false);
      assert.equal(day6Html.includes('نَشَأَ'), false);
    }
  }

  // Day 7 open displays the 5 exact words verbatim with the NEW standalone Day 7 WAV audio for BOTH train and fun (student & supervisor preview)
  for (const cls of ['train', 'fun'] as const) {
    for (const isSupervisorPreview of [false, true]) {
      const day7Html = renderToStaticMarkup(
        React.createElement(NoorKubraLessonView, {
          student: makeStudent(cls, 7),
          isSupervisorPreview,
          academySettings: makeAcademySettings([1, 2, 3, 4, 5, 6, 7]),
          academySettingsLoaded: true,
          onClose: () => undefined,
        })
      );
      assert.ok(day7Html.includes('<audio'), `${cls} Day 7 (preview=${isSupervisorPreview}) must render <audio>`);
      assert.ok(day7Html.includes(NOOR_KUBRA_DAY7_AUDIO_URL), `${cls} Day 7 must use new standalone WAV`);
      assert.equal(day7Html.includes(NOOR_KUBRA_COMBINED_AUDIO_URL), false, `${cls} Day 7 must NOT use combined WAV`);
      assert.equal(day7Html.includes(NOOR_KUBRA_DAY2_AUDIO_URL), false, `${cls} Day 7 must NOT use Day 2 WAV`);
      assert.equal(day7Html.includes(NOOR_KUBRA_DAY3_AUDIO_URL), false, `${cls} Day 7 must NOT use Day 3 WAV`);
      assert.equal(day7Html.includes(NOOR_KUBRA_DAY4_AUDIO_URL), false, `${cls} Day 7 must NOT use Day 4 WAV`);
      assert.equal(day7Html.includes(NOOR_KUBRA_DAY5_AUDIO_URL), false, `${cls} Day 7 must NOT use Day 5 WAV`);
      assert.equal(day7Html.includes(NOOR_KUBRA_DAY6_AUDIO_URL), false, `${cls} Day 7 must NOT use Day 6 WAV`);
      assert.equal(day7Html.includes('data-noor-kubra-audio-pending="true"'), false);
      assert.ok(day7Html.includes('نور البيان كبرى – اليوم السابع'));
      assert.ok(day7Html.includes('فَكَذَبَ'));
      assert.ok(day7Html.includes('فَعَطَفَ'));
      assert.ok(day7Html.includes('فَرَجَمَ'));
      assert.ok(day7Html.includes('فَمَسَكَ'));
      assert.ok(day7Html.includes('فَتَرَكَ'));
    }
  }

  // Day 8 open displays the 5 exact words verbatim with the NEW standalone Day 8 WAV audio for BOTH train and fun (student & supervisor preview)
  for (const cls of ['train', 'fun'] as const) {
    for (const isSupervisorPreview of [false, true]) {
      const day8Html = renderToStaticMarkup(
        React.createElement(NoorKubraLessonView, {
          student: makeStudent(cls, 8),
          isSupervisorPreview,
          academySettings: makeAcademySettings([1, 2, 3, 4, 5, 6, 7, 8]),
          academySettingsLoaded: true,
          onClose: () => undefined,
        })
      );
      assert.ok(day8Html.includes('<audio'), `${cls} Day 8 (preview=${isSupervisorPreview}) must render <audio>`);
      assert.ok(day8Html.includes(NOOR_KUBRA_DAY8_AUDIO_URL), `${cls} Day 8 must use new standalone WAV`);
      assert.equal(day8Html.includes(NOOR_KUBRA_COMBINED_AUDIO_URL), false, `${cls} Day 8 must NOT use combined WAV`);
      assert.equal(day8Html.includes(NOOR_KUBRA_DAY2_AUDIO_URL), false, `${cls} Day 8 must NOT use Day 2 WAV`);
      assert.equal(day8Html.includes(NOOR_KUBRA_DAY3_AUDIO_URL), false, `${cls} Day 8 must NOT use Day 3 WAV`);
      assert.equal(day8Html.includes(NOOR_KUBRA_DAY4_AUDIO_URL), false, `${cls} Day 8 must NOT use Day 4 WAV`);
      assert.equal(day8Html.includes(NOOR_KUBRA_DAY5_AUDIO_URL), false, `${cls} Day 8 must NOT use Day 5 WAV`);
      assert.equal(day8Html.includes(NOOR_KUBRA_DAY6_AUDIO_URL), false, `${cls} Day 8 must NOT use Day 6 WAV`);
      assert.equal(day8Html.includes(NOOR_KUBRA_DAY7_AUDIO_URL), false, `${cls} Day 8 must NOT use Day 7 WAV`);
      assert.equal(day8Html.includes('data-noor-kubra-audio-pending="true"'), false);
      assert.ok(day8Html.includes('نور البيان كبرى – اليوم الثامن'));
      assert.ok(day8Html.includes('أَصَلَ'));
      assert.ok(day8Html.includes('جَهَرَ'));
      assert.ok(day8Html.includes('أَفَلَ'));
      assert.ok(day8Html.includes('حَرَثَ'));
      assert.ok(day8Html.includes('بَلَغَ'));
    }
  }

  // Day 9 open displays the 5 exact phrases verbatim with the NEW standalone Day 9 WAV audio for BOTH train and fun (student & supervisor preview)
  for (const cls of ['train', 'fun'] as const) {
    for (const isSupervisorPreview of [false, true]) {
      const day9Html = renderToStaticMarkup(
        React.createElement(NoorKubraLessonView, {
          student: makeStudent(cls, 9),
          isSupervisorPreview,
          academySettings: makeAcademySettings([1, 2, 3, 4, 5, 6, 7, 8, 9]),
          academySettingsLoaded: true,
          onClose: () => undefined,
        })
      );
      assert.ok(day9Html.includes('<audio'), `${cls} Day 9 (preview=${isSupervisorPreview}) must render <audio>`);
      assert.ok(day9Html.includes(NOOR_KUBRA_DAY9_AUDIO_URL), `${cls} Day 9 must use new standalone WAV`);
      assert.equal(day9Html.includes(NOOR_KUBRA_COMBINED_AUDIO_URL), false, `${cls} Day 9 must NOT use combined WAV`);
      assert.equal(day9Html.includes(NOOR_KUBRA_DAY2_AUDIO_URL), false, `${cls} Day 9 must NOT use Day 2 WAV`);
      assert.equal(day9Html.includes(NOOR_KUBRA_DAY3_AUDIO_URL), false, `${cls} Day 9 must NOT use Day 3 WAV`);
      assert.equal(day9Html.includes(NOOR_KUBRA_DAY4_AUDIO_URL), false, `${cls} Day 9 must NOT use Day 4 WAV`);
      assert.equal(day9Html.includes(NOOR_KUBRA_DAY5_AUDIO_URL), false, `${cls} Day 9 must NOT use Day 5 WAV`);
      assert.equal(day9Html.includes(NOOR_KUBRA_DAY6_AUDIO_URL), false, `${cls} Day 9 must NOT use Day 6 WAV`);
      assert.equal(day9Html.includes(NOOR_KUBRA_DAY7_AUDIO_URL), false, `${cls} Day 9 must NOT use Day 7 WAV`);
      assert.equal(day9Html.includes(NOOR_KUBRA_DAY8_AUDIO_URL), false, `${cls} Day 9 must NOT use Day 8 WAV`);
      assert.equal(day9Html.includes('data-noor-kubra-audio-pending="true"'), false);
      assert.ok(day9Html.includes('نور البيان كبرى – اليوم التاسع'));
      assert.ok(day9Html.includes('٥ تراكيب'));
      assert.equal((day9Html.match(/data-noor-kubra-phrase="true"/g) ?? []).length, 5);
      assert.ok(day9Html.includes('عَطَفَ وَ حَمَدَ'));
      assert.ok(day9Html.includes('كَذَبَ فَسَقَطَ'));
      assert.ok(day9Html.includes('كَتَمَ وَ كَذَبَ'));
      assert.ok(day9Html.includes('وَقَفَ وَ قَفَزَ'));
      assert.ok(day9Html.includes('ذَكَرَ فَفَلَحَ'));
    }
  }

  // Day 10 open displays the 4 exact phrases verbatim with the NEW standalone Day 10 WAV audio for BOTH train and fun (student & supervisor preview)
  for (const cls of ['train', 'fun'] as const) {
    for (const isSupervisorPreview of [false, true]) {
      const day10Html = renderToStaticMarkup(
        React.createElement(NoorKubraLessonView, {
          student: makeStudent(cls, 10),
          isSupervisorPreview,
          academySettings: makeAcademySettings([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
          academySettingsLoaded: true,
          onClose: () => undefined,
        })
      );
      assert.ok(day10Html.includes('<audio'), `${cls} Day 10 (preview=${isSupervisorPreview}) must render <audio>`);
      assert.ok(day10Html.includes(NOOR_KUBRA_DAY10_AUDIO_URL), `${cls} Day 10 must use new standalone WAV`);
      assert.equal(day10Html.includes(NOOR_KUBRA_COMBINED_AUDIO_URL), false, `${cls} Day 10 must NOT use combined WAV`);
      assert.equal(day10Html.includes(NOOR_KUBRA_DAY2_AUDIO_URL), false, `${cls} Day 10 must NOT use Day 2 WAV`);
      assert.equal(day10Html.includes(NOOR_KUBRA_DAY3_AUDIO_URL), false, `${cls} Day 10 must NOT use Day 3 WAV`);
      assert.equal(day10Html.includes(NOOR_KUBRA_DAY4_AUDIO_URL), false, `${cls} Day 10 must NOT use Day 4 WAV`);
      assert.equal(day10Html.includes(NOOR_KUBRA_DAY5_AUDIO_URL), false, `${cls} Day 10 must NOT use Day 5 WAV`);
      assert.equal(day10Html.includes(NOOR_KUBRA_DAY6_AUDIO_URL), false, `${cls} Day 10 must NOT use Day 6 WAV`);
      assert.equal(day10Html.includes(NOOR_KUBRA_DAY7_AUDIO_URL), false, `${cls} Day 10 must NOT use Day 7 WAV`);
      assert.equal(day10Html.includes(NOOR_KUBRA_DAY8_AUDIO_URL), false, `${cls} Day 10 must NOT use Day 8 WAV`);
      assert.equal(day10Html.includes(NOOR_KUBRA_DAY9_AUDIO_URL), false, `${cls} Day 10 must NOT use Day 9 WAV`);
      assert.equal(day10Html.includes('data-noor-kubra-audio-pending="true"'), false);
      assert.ok(day10Html.includes('نور البيان كبرى – اليوم العاشر'));
      assert.ok(day10Html.includes('٤ تراكيب'));
      assert.equal((day10Html.match(/data-noor-kubra-phrase="true"/g) ?? []).length, 4);
      assert.ok(day10Html.includes('ذَكَرَ فَفَلَحَ'));
      assert.ok(day10Html.includes('شَعَرَ فَرَجَعَ'));
      assert.ok(day10Html.includes('دَفَعَ وَصَرَفَ'));
      assert.ok(day10Html.includes('صَدَقَ وَصَمَدَ'));
    }
  }

  // Non-Kubra classrooms rejected defensively for Days 4..10
  for (const blockedCls of ['honey', 'ocean'] as const) {
    for (const day of [4, 5, 6, 7, 8, 9, 10]) {
      const blockedHtml = renderToStaticMarkup(
        React.createElement(NoorKubraLessonView, {
          student: makeStudent(blockedCls, day),
          academySettings: makeAcademySettings([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
          academySettingsLoaded: true,
          onClose: () => undefined,
        })
      );
      assert.ok(blockedHtml.includes('مخصص لصفّي القطار ومملكة المرح فقط'));
      assert.equal(blockedHtml.includes(NOOR_KUBRA_DAY4_AUDIO_URL), false);
      assert.equal(blockedHtml.includes(NOOR_KUBRA_DAY5_AUDIO_URL), false);
      assert.equal(blockedHtml.includes(NOOR_KUBRA_DAY6_AUDIO_URL), false);
      assert.equal(blockedHtml.includes(NOOR_KUBRA_DAY7_AUDIO_URL), false);
      assert.equal(blockedHtml.includes(NOOR_KUBRA_DAY8_AUDIO_URL), false);
      assert.equal(blockedHtml.includes(NOOR_KUBRA_DAY9_AUDIO_URL), false);
      assert.equal(blockedHtml.includes(NOOR_KUBRA_DAY10_AUDIO_URL), false);
      assert.equal(/<audio\b/i.test(blockedHtml), false);
    }
  }
});

test('5. NoorKubraLessonView contains zero TTS fallback calls and integrates cleanly inside ClassroomHomeView', () => {
  const viewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/NoorKubraLessonView.tsx'),
    'utf8'
  );
  assert.equal(viewSrc.includes('speakArabic'), false);
  assert.equal(viewSrc.includes('speechSynthesis'), false);
  assert.ok(viewSrc.includes("mode: 'kubra_v1'"));
  assert.ok(viewSrc.includes("onUploadRecording('noor'"));

  const trainHomeHtml = renderToStaticMarkup(
    React.createElement(ClassroomHomeView, {
      student: makeStudent('train', 2),
      academySettings: makeAcademySettings([1, 2]),
      academySettingsLoaded: true,
      onUpdateAvatar: () => undefined,
      onSelectDay: () => undefined,
      onSubmitAutoTask: async () => {
        throw new Error('unused');
      },
      onSubmitManualTask: async () => {
        throw new Error('unused');
      },
      onUploadRecording: async () => {
        throw new Error('unused');
      },
      onLogout: () => undefined,
    })
  );
  assert.ok(trainHomeHtml.includes('نور البيان كبرى – اليوم الثاني'));

  // Honey Day 1 untouched
  const honeyHomeHtml = renderToStaticMarkup(
    React.createElement(ClassroomHomeView, {
      student: makeStudent('honey', 1),
      academySettings: makeAcademySettings([1]),
      academySettingsLoaded: true,
      onUpdateAvatar: () => undefined,
      onSelectDay: () => undefined,
      onSubmitAutoTask: async () => {
        throw new Error('unused');
      },
      onSubmitManualTask: async () => {
        throw new Error('unused');
      },
      onUploadRecording: async () => {
        throw new Error('unused');
      },
      onLogout: () => undefined,
    })
  );
  assert.ok(honeyHomeHtml.includes('حرف الألف مع العشرين حركة'));
  assert.equal(honeyHomeHtml.includes('نور البيان كبرى'), false);
});

type DocMap = Map<string, Record<string, unknown>>;

function createFakeFirestore(seed: {
  openedDays: number[];
  students?: Record<string, Record<string, unknown>>;
  users?: Record<string, Record<string, unknown>>;
  submissions?: Record<string, Record<string, unknown>>;
}) {
  const cols = new Map<string, DocMap>([
    ['academySettings', new Map([['academy', { openedDays: seed.openedDays }]])],
    ['students', new Map(Object.entries(structuredClone(seed.students ?? {})))],
    ['users', new Map(Object.entries(structuredClone(seed.users ?? {})))],
    ['submissions', new Map(Object.entries(structuredClone(seed.submissions ?? {})))],
  ]);

  const makeRef = (col: string, id: string) => ({
    __col: col,
    __id: id,
    async get() {
      const data = cols.get(col)?.get(id);
      return {
        exists: data !== undefined,
        id,
        data: () => (data ? structuredClone(data) : undefined),
      };
    },
  });

  return {
    cols,
    db: {
      collection(col: string) {
        return {
          doc(id: string) {
            return makeRef(col, id);
          },
        };
      },
      async runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
        const tx = {
          async get(ref: { __col: string; __id: string }) {
            const data = cols.get(ref.__col)?.get(ref.__id);
            return {
              exists: data !== undefined,
              id: ref.__id,
              data: () => (data ? structuredClone(data) : undefined),
            };
          },
          set(
            ref: { __col: string; __id: string },
            data: Record<string, unknown>,
            opts?: { merge?: boolean }
          ) {
            if (!cols.has(ref.__col)) cols.set(ref.__col, new Map());
            const cur = opts?.merge ? cols.get(ref.__col)!.get(ref.__id) ?? {} : {};
            cols.get(ref.__col)!.set(ref.__id, { ...cur, ...structuredClone(data) });
          },
          update(ref: { __col: string; __id: string }, data: Record<string, unknown>) {
            const cur = cols.get(ref.__col)?.get(ref.__id) ?? {};
            cols.get(ref.__col)!.set(ref.__id, { ...cur, ...structuredClone(data) });
          },
        };
        return fn(tx);
      },
    },
  };
}

function makeStudentToken(studentId: string, classroomId: ClassroomId): DecodedIdToken {
  return {
    uid: `stu_${studentId}`,
    role: 'student',
    studentId,
    classroomId,
  } as unknown as DecodedIdToken;
}

function makeSubmitRequest(body: unknown): Request {
  return new Request('https://example.test/api/tasks-submit-manual', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer test-token',
    },
    body: JSON.stringify(body),
  });
}

test('6. tasks-submit-manual enforces kubra_v1 classroom/day/open-day/recording rules and preserves +1 star', async () => {
  const validRec = {
    studentId: '4001',
    authUid: 'stu_4001',
    classroomId: 'train',
    day: 1,
    subjectId: 'noor',
    bucket: 'wol-recordings',
    storagePath: 'classrooms/train/students/4001/days/day_1/subjects/noor/rec_1.webm',
    mimeType: 'audio/webm',
    sizeBytes: 24500,
    durationSec: 18,
    sha256: 'a'.repeat(64),
    uploadedAt: '2026-12-19T01:00:00.000Z',
    uploadedByRole: 'student',
    uploadedByUid: 'stu_4001',
  };

  const fake = createFakeFirestore({
    openedDays: [1, 5],
    users: {
      stu_4001: { role: 'student', active: true, studentId: '4001', classroomId: 'train' },
      stu_3001: { role: 'student', active: true, studentId: '3001', classroomId: 'fun' },
      stu_1001: { role: 'student', active: true, studentId: '1001', classroomId: 'honey' },
    },
    students: {
      '4001': { id: '4001', authUid: 'stu_4001', classroomId: 'train', stars: 0 },
      '3001': { id: '3001', authUid: 'stu_3001', classroomId: 'fun', stars: 0 },
      '1001': { id: '1001', authUid: 'stu_1001', classroomId: 'honey', stars: 0 },
    },
    submissions: {},
  });

  const handlerTrain = createTasksSubmitManualHandler({
    verifyBearerToken: async () => makeStudentToken('4001', 'train'),
    getAdminDb: () => fake.db as never,
  });

  // Closed day rejected (403)
  const closedRes = await handlerTrain(
    makeSubmitRequest({
      day: 2,
      subjectId: 'noor',
      submission: { confirmedComplete: true, mode: 'kubra_v1' },
    })
  );
  assert.equal(closedRes.status, 403);

  // Day 11 rejected even if opened later (400)
  fake.cols.get('academySettings')!.set('academy', { openedDays: [1, 5, 6, 7, 8, 9, 10, 11] });
  const day11Res = await handlerTrain(
    makeSubmitRequest({
      day: 11,
      subjectId: 'noor',
      submission: { confirmedComplete: true, mode: 'kubra_v1' },
    })
  );
  assert.equal(day11Res.status, 400);

  // Missing/empty recording rejected (400) with zero stars awarded
  const noRecRes = await handlerTrain(
    makeSubmitRequest({
      day: 1,
      subjectId: 'noor',
      submission: { confirmedComplete: true, mode: 'kubra_v1' },
    })
  );
  assert.equal(noRecRes.status, 400);
  assert.equal(fake.cols.get('students')!.get('4001')!.stars, 0);

  // Mismatched recordingMeta / storagePath / submission binding MUST be rejected with 0 stars
  const mismatchedCases: Array<[string, Record<string, unknown>, number]> = [
    ['wrong_student_path', { ...validRec, storagePath: 'classrooms/train/students/4999/days/day_1/subjects/noor/rec_1.webm' }, 400],
    ['wrong_classroom_path', { ...validRec, storagePath: 'classrooms/fun/students/4001/days/day_1/subjects/noor/rec_1.webm' }, 400],
    ['wrong_day_path', { ...validRec, storagePath: 'classrooms/train/students/4001/days/day_2/subjects/noor/rec_1.webm' }, 400],
    ['wrong_subject_path', { ...validRec, storagePath: 'classrooms/train/students/4001/days/day_1/subjects/spelling/rec_1.webm' }, 400],
    ['wrong_uploader', { ...validRec, uploadedByUid: 'stu_9999' }, 400],
    ['empty_size', { ...validRec, sizeBytes: 0 }, 400],
  ];
  for (const [label, badMeta, expectedStatus] of mismatchedCases) {
    fake.cols.get('submissions')!.set('4001_1_noor', {
      studentId: '4001',
      authUid: 'stu_4001',
      classroomId: 'train',
      day: 1,
      subjectId: 'noor',
      status: 'not_started',
      recordingMeta: badMeta,
    });
    const res = await handlerTrain(
      makeSubmitRequest({
        day: 1,
        subjectId: 'noor',
        submission: { confirmedComplete: true, mode: 'kubra_v1' },
      })
    );
    assert.equal(res.status, expectedStatus, `Expected ${expectedStatus} for ${label}, got ${res.status}`);
    assert.equal(fake.cols.get('students')!.get('4001')!.stars, 0, `Stars must stay 0 for ${label}`);
  }

  // Mismatched top-level submission owner -> 409 conflict, 0 stars
  fake.cols.get('submissions')!.set('4001_1_noor', {
    studentId: '4999',
    authUid: 'stu_4999',
    classroomId: 'train',
    day: 1,
    subjectId: 'noor',
    status: 'not_started',
    recordingMeta: validRec,
  });
  const ownerMismatchRes = await handlerTrain(
    makeSubmitRequest({
      day: 1,
      subjectId: 'noor',
      submission: { confirmedComplete: true, mode: 'kubra_v1' },
    })
  );
  assert.equal(ownerMismatchRes.status, 409);
  assert.equal(fake.cols.get('students')!.get('4001')!.stars, 0);

  // Wrong classroom (honey) rejected (400)
  const handlerHoney = createTasksSubmitManualHandler({
    verifyBearerToken: async () => makeStudentToken('1001', 'honey'),
    getAdminDb: () => fake.db as never,
  });
  const wrongClassRes = await handlerHoney(
    makeSubmitRequest({
      day: 1,
      subjectId: 'noor',
      submission: { confirmedComplete: true, mode: 'kubra_v1' },
    })
  );
  assert.equal(wrongClassRes.status, 400);

  // Fun classroom (3001) valid recording -> 200 + 1 star
  fake.cols.get('submissions')!.set('3001_1_noor', {
    studentId: '3001',
    authUid: 'stu_3001',
    classroomId: 'fun',
    day: 1,
    subjectId: 'noor',
    status: 'not_started',
    recordingMeta: {
      ...validRec,
      studentId: '3001',
      authUid: 'stu_3001',
      classroomId: 'fun',
      storagePath: 'classrooms/fun/students/3001/days/day_1/subjects/noor/rec_1.webm',
      uploadedByUid: 'stu_3001',
    },
  });
  const handlerFun = createTasksSubmitManualHandler({
    verifyBearerToken: async () => makeStudentToken('3001', 'fun'),
    getAdminDb: () => fake.db as never,
  });
  const funOkRes = await handlerFun(
    makeSubmitRequest({
      day: 1,
      subjectId: 'noor',
      submission: { confirmedComplete: true, mode: 'kubra_v1' },
    })
  );
  assert.equal(funOkRes.status, 200);
  assert.equal(fake.cols.get('students')!.get('3001')!.stars, 1);

  // With valid saved recording bound to train/day1/noor/4001 -> 200 + 1 star + kubra_v1 metadata
  fake.cols.get('submissions')!.set('4001_1_noor', {
    studentId: '4001',
    authUid: 'stu_4001',
    classroomId: 'train',
    day: 1,
    subjectId: 'noor',
    status: 'not_started',
    recordingMeta: validRec,
  });

  const okRes = await handlerTrain(
    makeSubmitRequest({
      day: 1,
      subjectId: 'noor',
      submission: { confirmedComplete: true, mode: 'kubra_v1' },
    })
  );
  assert.equal(okRes.status, 200);
  const okBody = (await okRes.json()) as {
    submitted: boolean;
    status: string;
    starsAwarded: number;
    totalStars: number;
  };
  assert.equal(okBody.submitted, true);
  assert.equal(okBody.status, 'pending_review');
  assert.equal(okBody.starsAwarded, 1);
  assert.equal(okBody.totalStars, 1);

  const savedSub = fake.cols.get('submissions')!.get('4001_1_noor')!;
  assert.deepEqual(savedSub.submissionMeta, {
    kind: 'noor',
    curriculumTrack: 'noor_kubra',
    lessonMode: 'kubra_v1',
    lessonTitle: 'نور البيان كبرى – اليوم الأول',
    recitationMode: 'recorded',
  });

  // Duplicate resubmission awards 0 extra stars
  const dupRes = await handlerTrain(
    makeSubmitRequest({
      day: 1,
      subjectId: 'noor',
      submission: { confirmedComplete: true, mode: 'kubra_v1' },
    })
  );
  assert.equal(dupRes.status, 200);
  const dupBody = (await dupRes.json()) as { starsAwarded: number; alreadySubmitted: boolean };
  assert.equal(dupBody.starsAwarded, 0);
  assert.equal(dupBody.alreadySubmitted, true);
});

test('7. TeacherDashboard displays train & fun Noor Kubra pending recordings to their assigned teachers', () => {
  const yasmin = STAFF_ACCOUNTS.find((s) => s.id === 'teacher_yasmin')!;
  const majida = STAFF_ACCOUNTS.find((s) => s.id === 'teacher_majida')!;

  const trainStudent = makeStudent('train', 1);
  trainStudent.name = 'سارة القطار';
  trainStudent.days[1].noor = {
    status: 'pending_review',
    recording: {
      bucket: 'wol-recordings',
      mimeType: 'audio/webm',
      sizeBytes: 18000,
      durationSec: 15,
      sha256: 'b'.repeat(64),
      uploadedAt: '2026-12-19T02:00:00.000Z',
      hasRecording: true,
    },
    submissionMeta: {
      lessonMode: 'kubra_v1',
      curriculumTrack: 'noor_kubra',
      lessonTitle: 'نور البيان كبرى – اليوم الأول',
      recitationMode: 'recorded',
    },
  };

  const funStudent = makeStudent('fun', 1);
  funStudent.name = 'ليان المرح';
  funStudent.days[1].noor = { ...trainStudent.days[1].noor };

  const yasminHtml = renderToStaticMarkup(
    React.createElement(TeacherDashboard, {
      teacher: yasmin,
      students: [trainStudent, funStudent],
      syncReady: true,
      sessionReviewEvents: [],
      onReviewTask: async () => undefined,
      onLogout: () => undefined,
    })
  );
  assert.ok(yasminHtml.includes('سارة القطار'));
  assert.equal(yasminHtml.includes('ليان المرح'), false);

  const majidaHtml = renderToStaticMarkup(
    React.createElement(TeacherDashboard, {
      teacher: majida,
      students: [trainStudent, funStudent],
      syncReady: true,
      sessionReviewEvents: [],
      onReviewTask: async () => undefined,
      onLogout: () => undefined,
    })
  );
  assert.ok(majidaHtml.includes('ليان المرح'));
  assert.equal(majidaHtml.includes('سارة القطار'), false);
});
