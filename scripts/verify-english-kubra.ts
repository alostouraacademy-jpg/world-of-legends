import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { createRecordingsSignedUrlHandler } from '../netlify/functions/recordings-signed-url.ts';
import { createRecordingsUploadHandler } from '../netlify/functions/recordings-upload.ts';
import { createTasksReviewHandler } from '../netlify/functions/tasks-review.ts';
import { createTasksSubmitHandler } from '../netlify/functions/tasks-submit.ts';
import { createTasksSubmitManualHandler } from '../netlify/functions/tasks-submit-manual.ts';
import { verifyAutoGradedAnswer } from '../netlify/functions/_shared/curriculumKey.ts';
import {
  getEnglishKubraDayTitleAr as getServerEnglishKubraTitle,
  isEnglishKubraClassroom as isServerEnglishKubraClassroom,
  isEnglishKubraDay as isServerEnglishKubraDay,
} from '../netlify/functions/_shared/englishKubra.ts';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import { EnglishKubraLessonView } from '../src/components/EnglishKubraLessonView.tsx';
import { EnglishKubraWordIcon } from '../src/components/EnglishKubraWordIcon.tsx';
import { SupervisorDashboard } from '../src/components/SupervisorDashboard.tsx';
import { TeacherDashboard } from '../src/components/TeacherDashboard.tsx';
import { STAFF_ACCOUNTS, getEnglishDayLesson } from '../src/data/academyData.ts';
import {
  ENGLISH_KUBRA_DAYS,
  ENGLISH_KUBRA_DAY1_TRAIN_AUDIO_URL,
  ENGLISH_KUBRA_DAY2_AUDIO_URL,
  ENGLISH_KUBRA_DAY3_AUDIO_URL,
  ENGLISH_KUBRA_DAY4_AUDIO_URL,
  ENGLISH_KUBRA_DAY5_AUDIO_URL,
  ENGLISH_KUBRA_DAY6_AUDIO_URL,
  ENGLISH_KUBRA_DAY7_AUDIO_URL,
  ENGLISH_KUBRA_DAY8_AUDIO_URL,
  ENGLISH_KUBRA_DAY9_AUDIO_URL,
  ENGLISH_KUBRA_DAY10_AUDIO_URL,
  ENGLISH_KUBRA_IMPLEMENTED_DAYS,
  ENGLISH_KUBRA_SINGLE_AUDIO,
  getEnglishKubraDayLesson,
  isEnglishKubraClassroom,
  isEnglishKubraDay,
  resolveEnglishKubraDayAudioSegment,
} from '../src/data/englishKubraCurriculum.ts';
import { createEmptyDaysMap } from '../src/services/authSessionService.ts';
import type { AcademyAccessSettings } from '../src/services/academySettingsService.ts';
import { computeClassroomReportSummary } from '../src/services/staffFirestoreService.ts';
import {
  getUnseenEnglishKubraNotifications,
  getUnseenNoorNotifications,
  getUnseenSpellingNotifications,
  loadSeenEnglishKubraReviewsMap,
  markEnglishKubraReviewSeen,
} from '../src/services/studentFirestoreService.ts';
import type {
  ClassroomId,
  HoneyEnglishExerciseSubmission,
  HoneyEnglishStructuredAnswer,
  OceanEnglishStructuredAnswer,
  StudentRecord,
} from '../src/types/academy.ts';

function makeStudent(
  classroomId: ClassroomId,
  day = 1,
  overrides: Partial<StudentRecord> = {}
): StudentRecord {
  const id =
    classroomId === 'train'
      ? '4001'
      : classroomId === 'fun'
      ? '3001'
      : classroomId === 'ocean'
      ? '2001'
      : '1001';
  return {
    id,
    authUid: `stu_${id}`,
    name:
      classroomId === 'train'
        ? 'طالبة القطار'
        : classroomId === 'fun'
        ? 'طالبة مملكة المرح'
        : classroomId === 'ocean'
        ? 'طالب المحيط'
        : 'طالب العسل',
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

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else if (/\.(ts|tsx|js|jsx|json)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

test('1. English Kubra curriculum defines exact 10 CVC days with BIG in Day 3 and zero PIG anywhere in src/ or netlify/', () => {
  assert.deepEqual(
    [...ENGLISH_KUBRA_IMPLEMENTED_DAYS],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
  );
  assert.equal(ENGLISH_KUBRA_DAYS.length, 10);
  assert.equal(getEnglishKubraDayLesson(0), null);
  assert.equal(getEnglishKubraDayLesson(11), null);

  const expectedByDay: Record<number, string[]> = {
    1: ['CAT', 'MAP', 'BAG'],
    2: ['BED', 'HEN', 'PEN'],
    3: ['BIG', 'PIN', 'SIT'],
    4: ['DOG', 'POT', 'HOT'],
    5: ['SUN', 'CUP', 'BUS'],
    6: ['JAM', 'RED', 'FIN'],
    7: ['CAP', 'NET', 'LIP'],
    8: ['VAN', 'LEG', 'LOG'],
    9: ['FAN', 'WET', 'MOP'],
    10: ['RAG', 'TEN', 'HUT'],
  };

  let totalWords = 0;
  for (let day = 1; day <= 10; day++) {
    const lesson = getEnglishKubraDayLesson(day);
    assert.ok(lesson, `Day ${day} must exist`);
    assert.deepEqual(
      lesson.words.map((w) => w.word),
      expectedByDay[day],
      `Day ${day} words mismatch`
    );
    totalWords += lesson.words.length;
  }
  assert.equal(totalWords, 30);

  // Zero PIG anywhere in src/ or netlify/
  const files = [
    ...walkFiles(path.resolve(process.cwd(), 'src')),
    ...walkFiles(path.resolve(process.cwd(), 'netlify')),
  ];
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      /\bpig\b/i.test(content),
      false,
      `Forbidden word PIG found in ${path.relative(process.cwd(), file)}`
    );
  }
});

test('2. Audio configuration binds Day 1 (Train ONLY), Day 2 (Train & Fun, 17.01s), Day 3 (Train & Fun, 12.29s), Day 4 (Train & Fun, 10.74s), Day 5 (Train & Fun, 11.85s), Day 6 (Train & Fun, 10.95s), Day 7 (Train & Fun, 8.68s), Day 8 (Train & Fun, 13.97s), Day 9 (Train & Fun, 13.54s), and Day 10 (Train & Fun, 10.81s) while Honey and Ocean remain unbound/disabled', () => {
  const expectedDay1Url = ENGLISH_KUBRA_DAY1_TRAIN_AUDIO_URL;
  const expectedDay2Url = ENGLISH_KUBRA_DAY2_AUDIO_URL;
  const expectedDay3Url = ENGLISH_KUBRA_DAY3_AUDIO_URL;
  const expectedDay4Url = ENGLISH_KUBRA_DAY4_AUDIO_URL;
  const expectedDay5Url = ENGLISH_KUBRA_DAY5_AUDIO_URL;
  const expectedDay6Url = ENGLISH_KUBRA_DAY6_AUDIO_URL;
  const expectedDay7Url = ENGLISH_KUBRA_DAY7_AUDIO_URL;
  const expectedDay8Url = ENGLISH_KUBRA_DAY8_AUDIO_URL;
  const expectedDay9Url = ENGLISH_KUBRA_DAY9_AUDIO_URL;
  const expectedDay10Url = ENGLISH_KUBRA_DAY10_AUDIO_URL;
  assert.equal(ENGLISH_KUBRA_SINGLE_AUDIO.audioUrl, expectedDay1Url);
  assert.deepEqual(ENGLISH_KUBRA_SINGLE_AUDIO.allowedClassrooms, ['train']);
  assert.deepEqual(Object.keys(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
  assert.equal(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[2]?.audioUrl, expectedDay2Url);
  assert.deepEqual(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[2]?.allowedClassrooms, ['train', 'fun']);
  assert.equal(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[3]?.audioUrl, expectedDay3Url);
  assert.deepEqual(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[3]?.allowedClassrooms, ['train', 'fun']);
  assert.equal(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[4]?.audioUrl, expectedDay4Url);
  assert.deepEqual(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[4]?.allowedClassrooms, ['train', 'fun']);
  assert.equal(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[5]?.audioUrl, expectedDay5Url);
  assert.deepEqual(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[5]?.allowedClassrooms, ['train', 'fun']);
  assert.equal(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[6]?.audioUrl, expectedDay6Url);
  assert.deepEqual(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[6]?.allowedClassrooms, ['train', 'fun']);
  assert.equal(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[7]?.audioUrl, expectedDay7Url);
  assert.deepEqual(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[7]?.allowedClassrooms, ['train', 'fun']);
  assert.equal(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[8]?.audioUrl, expectedDay8Url);
  assert.deepEqual(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[8]?.allowedClassrooms, ['train', 'fun']);
  assert.equal(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[9]?.audioUrl, expectedDay9Url);
  assert.deepEqual(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[9]?.allowedClassrooms, ['train', 'fun']);
  assert.equal(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[10]?.audioUrl, expectedDay10Url);
  assert.deepEqual(ENGLISH_KUBRA_SINGLE_AUDIO.segmentsByDay[10]?.allowedClassrooms, ['train', 'fun']);
  for (const prevUrl of [expectedDay9Url, expectedDay8Url, expectedDay7Url, expectedDay6Url, expectedDay5Url, expectedDay4Url, expectedDay3Url, expectedDay2Url, expectedDay1Url]) {
    assert.notEqual(expectedDay10Url, prevUrl);
  }
  for (const prevUrl of [expectedDay8Url, expectedDay7Url, expectedDay6Url, expectedDay5Url, expectedDay4Url, expectedDay3Url, expectedDay2Url, expectedDay1Url]) {
    assert.notEqual(expectedDay9Url, prevUrl);
  }
  for (const prevUrl of [expectedDay7Url, expectedDay6Url, expectedDay5Url, expectedDay4Url, expectedDay3Url, expectedDay2Url, expectedDay1Url]) {
    assert.notEqual(expectedDay8Url, prevUrl);
  }
  for (const prevUrl of [expectedDay6Url, expectedDay5Url, expectedDay4Url, expectedDay3Url, expectedDay2Url, expectedDay1Url]) {
    assert.notEqual(expectedDay7Url, prevUrl);
  }
  assert.notEqual(expectedDay6Url, expectedDay5Url);
  assert.notEqual(expectedDay6Url, expectedDay4Url);
  assert.notEqual(expectedDay6Url, expectedDay3Url);
  assert.notEqual(expectedDay6Url, expectedDay2Url);
  assert.notEqual(expectedDay6Url, expectedDay1Url);
  assert.notEqual(expectedDay5Url, expectedDay4Url);
  assert.notEqual(expectedDay5Url, expectedDay3Url);
  assert.notEqual(expectedDay5Url, expectedDay2Url);
  assert.notEqual(expectedDay5Url, expectedDay1Url);
  assert.notEqual(expectedDay4Url, expectedDay3Url);
  assert.notEqual(expectedDay4Url, expectedDay2Url);
  assert.notEqual(expectedDay4Url, expectedDay1Url);
  assert.notEqual(expectedDay3Url, expectedDay2Url);
  assert.notEqual(expectedDay3Url, expectedDay1Url);
  assert.equal(expectedDay3Url.includes('noor'), false, 'English Day 3 URL must not point to Noor audio');
  assert.equal(expectedDay4Url.includes('noor'), false, 'English Day 4 URL must not point to Noor audio');
  assert.equal(expectedDay5Url.includes('noor'), false, 'English Day 5 URL must not point to Noor audio');
  assert.equal(expectedDay6Url.includes('noor'), false, 'English Day 6 URL must not point to Noor audio');
  assert.equal(expectedDay7Url.includes('noor'), false, 'English Day 7 URL must not point to Noor audio');
  assert.equal(expectedDay8Url.includes('noor'), false, 'English Day 8 URL must not point to Noor audio');
  assert.equal(expectedDay9Url.includes('noor'), false, 'English Day 9 URL must not point to Noor audio');
  assert.equal(expectedDay10Url.includes('noor'), false, 'English Day 10 URL must not point to Noor audio');

  const day1WavPath = path.resolve(
    process.cwd(),
    'public',
    expectedDay1Url.replace(/^\/+/, '')
  );
  assert.equal(
    fs.existsSync(day1WavPath),
    true,
    'English Kubra Day 1 WAV file must exist under public/'
  );

  const day2WavPath = path.resolve(
    process.cwd(),
    'public',
    expectedDay2Url.replace(/^\/+/, '')
  );
  assert.equal(
    fs.existsSync(day2WavPath),
    true,
    'English Kubra Day 2 WAV file must exist under public/'
  );

  const day3WavPath = path.resolve(
    process.cwd(),
    'public',
    expectedDay3Url.replace(/^\/+/, '')
  );
  assert.equal(
    fs.existsSync(day3WavPath),
    true,
    'English Kubra Day 3 WAV file must exist under public/'
  );

  const day4WavPath = path.resolve(
    process.cwd(),
    'public',
    expectedDay4Url.replace(/^\/+/, '')
  );
  assert.equal(
    fs.existsSync(day4WavPath),
    true,
    'English Kubra Day 4 WAV file must exist under public/'
  );

  const day5WavPath = path.resolve(
    process.cwd(),
    'public',
    expectedDay5Url.replace(/^\/+/, '')
  );
  assert.equal(
    fs.existsSync(day5WavPath),
    true,
    'English Kubra Day 5 WAV file must exist under public/'
  );

  const day6WavPath = path.resolve(
    process.cwd(),
    'public',
    expectedDay6Url.replace(/^\/+/, '')
  );
  assert.equal(
    fs.existsSync(day6WavPath),
    true,
    'English Kubra Day 6 WAV file must exist under public/'
  );

  const day7WavPath = path.resolve(
    process.cwd(),
    'public',
    expectedDay7Url.replace(/^\/+/, '')
  );
  assert.equal(
    fs.existsSync(day7WavPath),
    true,
    'English Kubra Day 7 WAV file must exist under public/'
  );

  const day8WavPath = path.resolve(
    process.cwd(),
    'public',
    expectedDay8Url.replace(/^\/+/, '')
  );
  assert.equal(
    fs.existsSync(day8WavPath),
    true,
    'English Kubra Day 8 WAV file must exist under public/'
  );

  const day9WavPath = path.resolve(
    process.cwd(),
    'public',
    expectedDay9Url.replace(/^\/+/, '')
  );
  assert.equal(
    fs.existsSync(day9WavPath),
    true,
    'English Kubra Day 9 WAV file must exist under public/'
  );

  const day10WavPath = path.resolve(
    process.cwd(),
    'public',
    expectedDay10Url.replace(/^\/+/, '')
  );
  assert.equal(
    fs.existsSync(day10WavPath),
    true,
    'English Kubra Day 10 WAV file must exist under public/'
  );

  const parseWavHeader = (wavPath: string) => {
    const buf = fs.readFileSync(wavPath);
    assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
    assert.equal(buf.toString('ascii', 8, 12), 'WAVE');
    let sampleRate = 0;
    let byteRate = 0;
    let blockAlign = 0;
    let dataSize = 0;
    let offset = 12;
    while (offset + 8 <= buf.length) {
      const chunkId = buf.toString('ascii', offset, offset + 4);
      const chunkSize = buf.readUInt32LE(offset + 4);
      if (chunkId === 'fmt ') {
        sampleRate = buf.readUInt32LE(offset + 12);
        byteRate = buf.readUInt32LE(offset + 16);
        blockAlign = buf.readUInt16LE(offset + 20);
      } else if (chunkId === 'data') {
        dataSize = chunkSize;
        break;
      }
      offset += 8 + chunkSize;
    }
    assert.equal(sampleRate, 24000);
    assert.equal(blockAlign, 2);
    return { byteRate, duration: dataSize / (sampleRate * blockAlign) };
  };

  const d2Header = parseWavHeader(day2WavPath);
  assert.ok(Math.abs(d2Header.duration - 17.01) < 0.01, `Expected Day 2 ~17.01s, got ${d2Header.duration}`);
  const d3Header = parseWavHeader(day3WavPath);
  assert.equal(d3Header.byteRate, 48000, 'Copied Day 3 WAV byteRate must equal sampleRate * blockAlign (48000)');
  assert.ok(Math.abs(d3Header.duration - 12.29) < 0.01, `Expected Day 3 ~12.29s, got ${d3Header.duration}`);
  const d4Header = parseWavHeader(day4WavPath);
  assert.equal(d4Header.byteRate, 48000, 'Copied Day 4 WAV byteRate must equal sampleRate * blockAlign (48000)');
  assert.ok(Math.abs(d4Header.duration - 10.74) < 0.01, `Expected Day 4 ~10.74s, got ${d4Header.duration}`);
  const d5Header = parseWavHeader(day5WavPath);
  assert.equal(d5Header.byteRate, 48000, 'Copied Day 5 WAV byteRate must equal sampleRate * blockAlign (48000)');
  assert.ok(Math.abs(d5Header.duration - 11.85) < 0.01, `Expected Day 5 ~11.85s, got ${d5Header.duration}`);
  const d6Header = parseWavHeader(day6WavPath);
  assert.equal(d6Header.byteRate, 48000, 'Copied Day 6 WAV byteRate must equal sampleRate * blockAlign (48000)');
  assert.ok(Math.abs(d6Header.duration - 10.95) < 0.01, `Expected Day 6 ~10.95s, got ${d6Header.duration}`);
  const d7Header = parseWavHeader(day7WavPath);
  assert.equal(d7Header.byteRate, 48000, 'Copied Day 7 WAV byteRate must equal sampleRate * blockAlign (48000)');
  assert.ok(Math.abs(d7Header.duration - 8.68) < 0.01, `Expected Day 7 ~8.68s, got ${d7Header.duration}`);
  const d8Header = parseWavHeader(day8WavPath);
  assert.equal(d8Header.byteRate, 48000, 'Copied Day 8 WAV byteRate must equal sampleRate * blockAlign (48000)');
  assert.ok(Math.abs(d8Header.duration - 13.97) < 0.01, `Expected Day 8 ~13.97s, got ${d8Header.duration}`);
  const d9Header = parseWavHeader(day9WavPath);
  assert.equal(d9Header.byteRate, 48000, 'Copied Day 9 WAV byteRate must equal sampleRate * blockAlign (48000)');
  assert.ok(Math.abs(d9Header.duration - 13.54) < 0.01, `Expected Day 9 ~13.54s, got ${d9Header.duration}`);
  const d10Header = parseWavHeader(day10WavPath);
  assert.equal(d10Header.byteRate, 48000, 'Copied Day 10 WAV byteRate must equal sampleRate * blockAlign (48000)');
  assert.ok(Math.abs(d10Header.duration - 10.81) < 0.01, `Expected Day 10 ~10.81s, got ${d10Header.duration}`);
  // Legacy Day 5 WAV files must remain preserved on disk
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'public/assets/audio/english_kubra_day5_train_fun.wav')),
    true,
    'Previous Day 5 WAV copy must remain preserved on disk'
  );
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio/English_5_830202c2.wav')),
    true,
    'Previous uploaded Day 5 WAV must remain preserved on disk'
  );
  // Uploaded Day 6, Day 7, Day 8, Day 9, & Day 10 source WAV files must remain preserved on disk
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio/English_6_df9c408c.wav')),
    true,
    'Uploaded Day 6 source WAV must remain preserved on disk'
  );
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio/English7_7dd84d5e.wav')),
    true,
    'Uploaded Day 7 source WAV must remain preserved on disk'
  );
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio/English_8_14160c76.wav')),
    true,
    'Uploaded Day 8 source WAV must remain preserved on disk'
  );
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio/English_9_21a5c9c4.wav')),
    true,
    'Uploaded Day 9 source WAV must remain preserved on disk'
  );
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio/English_10_032affaa.wav')),
    true,
    'Uploaded Day 10 source WAV must remain preserved on disk'
  );

  // Train Day 1 segment must be ready & unchanged
  const segTrain1 = resolveEnglishKubraDayAudioSegment(1, ENGLISH_KUBRA_SINGLE_AUDIO, 'train');
  assert.equal(segTrain1.ready, true);
  if (segTrain1.ready) {
    assert.equal(segTrain1.audioUrl, expectedDay1Url);
    assert.equal(segTrain1.startSec, 0);
    assert.equal(segTrain1.endSec, 9.09);
  }

  // Other classrooms must NOT receive Train Day 1 audio
  for (const otherClassroom of ['fun', 'honey', 'ocean'] as const) {
    const segOther = resolveEnglishKubraDayAudioSegment(
      1,
      ENGLISH_KUBRA_SINGLE_AUDIO,
      otherClassroom
    );
    assert.equal(segOther.ready, false, `${otherClassroom} must not get Train Day 1 audio`);
  }

  // Both Train and Fun Day 2 must resolve to the full new Day 2 WAV (0..17.01s)
  for (const cls of ['train', 'fun'] as const) {
    const seg2 = resolveEnglishKubraDayAudioSegment(2, ENGLISH_KUBRA_SINGLE_AUDIO, cls);
    assert.equal(seg2.ready, true, `${cls} must receive Day 2 audio`);
    if (seg2.ready) {
      assert.equal(seg2.audioUrl, expectedDay2Url);
      assert.equal(seg2.startSec, 0);
      assert.equal(seg2.endSec, 17.01);
      assert.equal(seg2.durationSec, 17.01);
    }
  }

  // Both Train and Fun Day 3 must resolve to the full new Day 3 WAV (0s to natural EOF, no hardcoded endSec)
  for (const cls of ['train', 'fun'] as const) {
    const seg3 = resolveEnglishKubraDayAudioSegment(3, ENGLISH_KUBRA_SINGLE_AUDIO, cls);
    assert.equal(seg3.ready, true, `${cls} must receive Day 3 audio`);
    if (seg3.ready) {
      assert.equal(seg3.audioUrl, expectedDay3Url);
      assert.equal(seg3.startSec, 0);
      assert.equal(seg3.endSec, null);
      assert.equal(seg3.durationSec, null);
      assert.equal(seg3.playFullFile, true);
    }
  }

  // Standalone per-day audioUrl resolves ready: true even when startSec/endSec are omitted
  const standaloneEngNoTimes = resolveEnglishKubraDayAudioSegment(
    3,
    {
      audioUrl: expectedDay1Url,
      segmentsByDay: {
        3: { audioUrl: expectedDay3Url, allowedClassrooms: ['train', 'fun'] },
      },
      allowedClassrooms: ['train'],
    },
    'fun'
  );
  assert.equal(standaloneEngNoTimes.ready, true);
  if (standaloneEngNoTimes.ready) {
    assert.equal(standaloneEngNoTimes.playFullFile, true);
    assert.equal(standaloneEngNoTimes.startSec, 0);
    assert.equal(standaloneEngNoTimes.endSec, null);
  }

  // Both Train and Fun Day 4 must resolve to the full new Day 4 WAV (0s to natural EOF, no hardcoded endSec)
  for (const cls of ['train', 'fun'] as const) {
    const seg4 = resolveEnglishKubraDayAudioSegment(4, ENGLISH_KUBRA_SINGLE_AUDIO, cls);
    assert.equal(seg4.ready, true, `${cls} must receive Day 4 audio`);
    if (seg4.ready) {
      assert.equal(seg4.audioUrl, expectedDay4Url);
      assert.equal(seg4.startSec, 0);
      assert.equal(seg4.endSec, null);
      assert.equal(seg4.durationSec, null);
      assert.equal(seg4.playFullFile, true);
    }
  }

  // Both Train and Fun Day 5 must resolve to the full new Day 5 WAV (0s to natural EOF, no hardcoded endSec)
  for (const cls of ['train', 'fun'] as const) {
    const seg5 = resolveEnglishKubraDayAudioSegment(5, ENGLISH_KUBRA_SINGLE_AUDIO, cls);
    assert.equal(seg5.ready, true, `${cls} must receive Day 5 audio`);
    if (seg5.ready) {
      assert.equal(seg5.audioUrl, expectedDay5Url);
      assert.equal(seg5.startSec, 0);
      assert.equal(seg5.endSec, null);
      assert.equal(seg5.durationSec, null);
      assert.equal(seg5.playFullFile, true);
    }
  }

  // Both Train and Fun Day 6 must resolve to the full new Day 6 WAV (0s to natural EOF, no hardcoded endSec)
  for (const cls of ['train', 'fun'] as const) {
    const seg6 = resolveEnglishKubraDayAudioSegment(6, ENGLISH_KUBRA_SINGLE_AUDIO, cls);
    assert.equal(seg6.ready, true, `${cls} must receive Day 6 audio`);
    if (seg6.ready) {
      assert.equal(seg6.audioUrl, expectedDay6Url);
      assert.equal(seg6.startSec, 0);
      assert.equal(seg6.endSec, null);
      assert.equal(seg6.durationSec, null);
      assert.equal(seg6.playFullFile, true);
    }
  }

  // Both Train and Fun Day 7 must resolve to the full new Day 7 WAV (0s to natural EOF, no hardcoded endSec)
  for (const cls of ['train', 'fun'] as const) {
    const seg7 = resolveEnglishKubraDayAudioSegment(7, ENGLISH_KUBRA_SINGLE_AUDIO, cls);
    assert.equal(seg7.ready, true, `${cls} must receive Day 7 audio`);
    if (seg7.ready) {
      assert.equal(seg7.audioUrl, expectedDay7Url);
      assert.equal(seg7.startSec, 0);
      assert.equal(seg7.endSec, null);
      assert.equal(seg7.durationSec, null);
      assert.equal(seg7.playFullFile, true);
    }
  }

  // Both Train and Fun Day 8 must resolve to the full new Day 8 WAV (0s to natural EOF, no hardcoded endSec)
  for (const cls of ['train', 'fun'] as const) {
    const seg8 = resolveEnglishKubraDayAudioSegment(8, ENGLISH_KUBRA_SINGLE_AUDIO, cls);
    assert.equal(seg8.ready, true, `${cls} must receive Day 8 audio`);
    if (seg8.ready) {
      assert.equal(seg8.audioUrl, expectedDay8Url);
      assert.equal(seg8.startSec, 0);
      assert.equal(seg8.endSec, null);
      assert.equal(seg8.durationSec, null);
      assert.equal(seg8.playFullFile, true);
    }
  }

  // Both Train and Fun Day 9 must resolve to the full new Day 9 WAV (0s to natural EOF, no hardcoded endSec)
  for (const cls of ['train', 'fun'] as const) {
    const seg9 = resolveEnglishKubraDayAudioSegment(9, ENGLISH_KUBRA_SINGLE_AUDIO, cls);
    assert.equal(seg9.ready, true, `${cls} must receive Day 9 audio`);
    if (seg9.ready) {
      assert.equal(seg9.audioUrl, expectedDay9Url);
      assert.equal(seg9.startSec, 0);
      assert.equal(seg9.endSec, null);
      assert.equal(seg9.durationSec, null);
      assert.equal(seg9.playFullFile, true);
    }
  }

  // Both Train and Fun Day 10 must resolve to the full new Day 10 WAV (0s to natural EOF, no hardcoded endSec)
  for (const cls of ['train', 'fun'] as const) {
    const seg10 = resolveEnglishKubraDayAudioSegment(10, ENGLISH_KUBRA_SINGLE_AUDIO, cls);
    assert.equal(seg10.ready, true, `${cls} must receive Day 10 audio`);
    if (seg10.ready) {
      assert.equal(seg10.audioUrl, expectedDay10Url);
      assert.equal(seg10.startSec, 0);
      assert.equal(seg10.endSec, null);
      assert.equal(seg10.durationSec, null);
      assert.equal(seg10.playFullFile, true);
    }
  }

  // Honey and Ocean must NOT receive Day 2..10 audio
  for (const day of [2, 3, 4, 5, 6, 7, 8, 9, 10] as const) {
    for (const blockedCls of ['honey', 'ocean'] as const) {
      const segBlocked = resolveEnglishKubraDayAudioSegment(
        day,
        ENGLISH_KUBRA_SINGLE_AUDIO,
        blockedCls
      );
      assert.equal(segBlocked.ready, false, `${blockedCls} must not receive English Kubra Day ${day} audio`);
    }
  }

  // Missing-audio fallback stays safe
  const unresolved = resolveEnglishKubraDayAudioSegment(
    1,
    {
      audioUrl: null,
      segmentsByDay: {},
    },
    'train'
  );
  assert.equal(unresolved.ready, false);
  if (!unresolved.ready) {
    assert.equal(unresolved.reason, 'no_audio_file');
  }
});

test('3. Classroom and day gating isolates train/fun Days 1..10 on both client and server', () => {
  assert.equal(isEnglishKubraClassroom('train'), true);
  assert.equal(isEnglishKubraClassroom('fun'), true);
  assert.equal(isEnglishKubraClassroom('honey'), false);
  assert.equal(isEnglishKubraClassroom('ocean'), false);

  assert.equal(isServerEnglishKubraClassroom('train'), true);
  assert.equal(isServerEnglishKubraClassroom('fun'), true);
  assert.equal(isServerEnglishKubraClassroom('honey'), false);
  assert.equal(isServerEnglishKubraClassroom('ocean'), false);

  for (let day = 1; day <= 10; day++) {
    assert.equal(isEnglishKubraDay('train', day), true);
    assert.equal(isEnglishKubraDay('fun', day), true);
    assert.equal(isServerEnglishKubraDay('train', day), true);
    assert.equal(isServerEnglishKubraDay('fun', day), true);
    assert.ok(getServerEnglishKubraTitle(day)?.includes('English كبرى'));

    assert.equal(isEnglishKubraDay('honey', day), false);
    assert.equal(isEnglishKubraDay('ocean', day), false);
    assert.equal(isServerEnglishKubraDay('honey', day), false);
    assert.equal(isServerEnglishKubraDay('ocean', day), false);
  }

  for (const outOfRange of [0, -1, 11, 12]) {
    assert.equal(isEnglishKubraDay('train', outOfRange), false);
    assert.equal(isEnglishKubraDay('fun', outOfRange), false);
    assert.equal(isServerEnglishKubraDay('train', outOfRange), false);
    assert.equal(isServerEnglishKubraDay('fun', outOfRange), false);
  }
});

test('4. Reused 4 local SVGs exist in public/ and remaining 26 words render inline SVG illustrations', () => {
  const expectedLocal: Record<string, string> = {
    CAT: '/assets/english/honey/cat.svg',
    BAG: '/assets/english/ocean/bag.svg',
    DOG: '/assets/english/honey/dog.svg',
    FAN: '/assets/english/honey/fan.svg',
  };

  let localCount = 0;
  let inlineSvgCount = 0;

  for (const lesson of ENGLISH_KUBRA_DAYS) {
    for (const item of lesson.words) {
      const html = renderToStaticMarkup(
        React.createElement(EnglishKubraWordIcon, { item })
      );
      if (item.word in expectedLocal) {
        localCount++;
        assert.equal(item.imageUrl, expectedLocal[item.word]);
        const diskPath = path.resolve(
          process.cwd(),
          'public',
          expectedLocal[item.word].replace(/^\/+/, '')
        );
        assert.equal(
          fs.existsSync(diskPath),
          true,
          `Missing reused asset ${diskPath}`
        );
        assert.ok(
          html.includes(`<img`) && html.includes(expectedLocal[item.word]),
          `${item.word} should render reused local SVG via <img>`
        );
      } else {
        inlineSvgCount++;
        assert.equal(
          item.imageUrl,
          undefined,
          `${item.word} should use inline SVG`
        );
        assert.ok(
          html.includes('<svg'),
          `${item.word} should render inline <svg>`
        );
      }
    }
  }
  assert.equal(localCount, 4);
  assert.equal(inlineSvgCount, 26);
});

test('5. EnglishKubraLessonView renders identical 3 words + audio element in train & fun with distinct themes, central gate, and zero TTS', () => {
  const source = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/EnglishKubraLessonView.tsx'),
    'utf8'
  );
  assert.equal(source.includes('speechSynthesis'), false);
  assert.equal(source.includes('audioService.speak'), false);

  const settings = makeAcademySettings([1, 2, 3]);

  const trainHtml = renderToStaticMarkup(
    React.createElement(EnglishKubraLessonView, {
      student: makeStudent('train', 3),
      initialDay: 3,
      academySettings: settings,
      academySettingsLoaded: true,
      academySettingsError: null,
      onClose: () => undefined,
    })
  );
  const funHtml = renderToStaticMarkup(
    React.createElement(EnglishKubraLessonView, {
      student: makeStudent('fun', 3),
      initialDay: 3,
      academySettings: settings,
      academySettingsLoaded: true,
      academySettingsError: null,
      onClose: () => undefined,
    })
  );

  for (const word of ['BIG', 'PIN', 'SIT']) {
    assert.ok(trainHtml.includes(word), `train missing ${word}`);
    assert.ok(funHtml.includes(word), `fun missing ${word}`);
  }
  assert.equal(trainHtml.includes('PIG'), false);
  assert.equal(funHtml.includes('PIG'), false);
  for (const html of [trainHtml, funHtml]) {
    assert.ok(html.includes(ENGLISH_KUBRA_DAY3_AUDIO_URL), 'Day 3 must render new Day 3 WAV');
    assert.equal(html.includes(ENGLISH_KUBRA_DAY1_TRAIN_AUDIO_URL), false, 'Day 3 must NOT reference Day 1 WAV');
    assert.equal(html.includes(ENGLISH_KUBRA_DAY2_AUDIO_URL), false, 'Day 3 must NOT reference Day 2 WAV');
    assert.equal(html.includes('noor_kubra_day3'), false, 'Day 3 must NOT leak Noor WAV');
    assert.ok(html.includes('<audio'));
    const playBtn3 = html.match(/<button[^>]*data-english-kubra-audio-play="true"[^>]*>/)?.[0] ?? '';
    const replayBtn3 = html.match(/<button[^>]*data-english-kubra-audio-replay="true"[^>]*>/)?.[0] ?? '';
    assert.ok(playBtn3.length > 0 && !playBtn3.includes('disabled=""'), 'Day 3 play button must be enabled');
    assert.ok(replayBtn3.length > 0 && !replayBtn3.includes('disabled=""'), 'Day 3 replay button must be enabled');
  }
  assert.ok(trainHtml.includes('فصل القطار'));
  assert.ok(funHtml.includes('فصل مملكة المرح'));
  assert.notEqual(trainHtml, funHtml);

  // Train Day 1 audio button is enabled (audioSegment.ready = true) while Fun Day 1 stays disabled
  const trainDay1Html = renderToStaticMarkup(
    React.createElement(EnglishKubraLessonView, {
      student: makeStudent('train', 1),
      initialDay: 1,
      academySettings: settings,
      academySettingsLoaded: true,
      academySettingsError: null,
      onClose: () => undefined,
    })
  );
  assert.ok(trainDay1Html.includes('/assets/aistudio/Generated_Audio_December_19__2026_-_6_41PM_4da5ce4a.wav'));
  assert.ok(trainDay1Html.includes('<audio'));
  const trainPlayBtn = trainDay1Html.match(/<button[^>]*data-english-kubra-audio-play="true"[^>]*>/)?.[0] ?? '';
  const trainReplayBtn = trainDay1Html.match(/<button[^>]*data-english-kubra-audio-replay="true"[^>]*>/)?.[0] ?? '';
  assert.ok(trainPlayBtn.length > 0, 'Train Day 1 play button must render');
  assert.ok(trainReplayBtn.length > 0, 'Train Day 1 replay button must render');
  assert.equal(trainPlayBtn.includes('disabled=""'), false, 'Train Day 1 play button must be enabled');
  assert.equal(trainReplayBtn.includes('disabled=""'), false, 'Train Day 1 replay button must be enabled');

  const funDay1Html = renderToStaticMarkup(
    React.createElement(EnglishKubraLessonView, {
      student: makeStudent('fun', 1),
      initialDay: 1,
      academySettings: settings,
      academySettingsLoaded: true,
      academySettingsError: null,
      onClose: () => undefined,
    })
  );
  assert.equal(funDay1Html.includes('/assets/aistudio/Generated_Audio_December_19__2026_-_6_41PM_4da5ce4a.wav'), false);
  assert.equal(funDay1Html.includes('<audio'), false);
  const funPlayBtn = funDay1Html.match(/<button[^>]*data-english-kubra-audio-play="true"[^>]*>/)?.[0] ?? '';
  const funReplayBtn = funDay1Html.match(/<button[^>]*data-english-kubra-audio-replay="true"[^>]*>/)?.[0] ?? '';
  assert.equal(funPlayBtn.includes('disabled=""'), true, 'Fun Day 1 play button must be disabled');
  assert.equal(funReplayBtn.includes('disabled=""'), true, 'Fun Day 1 replay button must be disabled');

  // Train & Fun Day 2 BOTH render the new Day 2 audio (BED, HEN, PEN) and enable play/replay buttons
  for (const cls of ['train', 'fun'] as const) {
    const day2Html = renderToStaticMarkup(
      React.createElement(EnglishKubraLessonView, {
        student: makeStudent(cls, 2),
        initialDay: 2,
        academySettings: settings,
        academySettingsLoaded: true,
        academySettingsError: null,
        onClose: () => undefined,
      })
    );
    assert.ok(day2Html.includes(ENGLISH_KUBRA_DAY2_AUDIO_URL), `${cls} Day 2 must reference new WAV`);
    assert.equal(day2Html.includes(ENGLISH_KUBRA_DAY1_TRAIN_AUDIO_URL), false, `${cls} Day 2 must NOT reference Day 1 WAV`);
    assert.ok(day2Html.includes('<audio'), `${cls} Day 2 must render <audio>`);
    for (const w of ['BED', 'HEN', 'PEN']) {
      assert.ok(day2Html.includes(w), `${cls} Day 2 must include word ${w}`);
    }
    const playBtn2 = day2Html.match(/<button[^>]*data-english-kubra-audio-play="true"[^>]*>/)?.[0] ?? '';
    const replayBtn2 = day2Html.match(/<button[^>]*data-english-kubra-audio-replay="true"[^>]*>/)?.[0] ?? '';
    assert.ok(playBtn2.length > 0 && !playBtn2.includes('disabled=""'), `${cls} Day 2 play button must be enabled`);
    assert.ok(replayBtn2.length > 0 && !replayBtn2.includes('disabled=""'), `${cls} Day 2 replay button must be enabled`);
  }

  // Train & Fun Day 4 BOTH render the new Day 4 audio (DOG, POT, HOT) in student & supervisor preview and enable play/replay buttons
  for (const cls of ['train', 'fun'] as const) {
    for (const isSupervisorPreview of [false, true]) {
      const day4Html = renderToStaticMarkup(
        React.createElement(EnglishKubraLessonView, {
          student: makeStudent(cls, 4),
          initialDay: 4,
          isSupervisorPreview,
          academySettings: makeAcademySettings([1, 2, 3, 4]),
          academySettingsLoaded: true,
          academySettingsError: null,
          onClose: () => undefined,
        })
      );
      assert.ok(day4Html.includes(ENGLISH_KUBRA_DAY4_AUDIO_URL), `${cls} Day 4 (preview=${isSupervisorPreview}) must reference new WAV`);
      assert.equal(day4Html.includes(ENGLISH_KUBRA_DAY1_TRAIN_AUDIO_URL), false, `${cls} Day 4 must NOT reference Day 1 WAV`);
      assert.equal(day4Html.includes(ENGLISH_KUBRA_DAY2_AUDIO_URL), false, `${cls} Day 4 must NOT reference Day 2 WAV`);
      assert.equal(day4Html.includes(ENGLISH_KUBRA_DAY3_AUDIO_URL), false, `${cls} Day 4 must NOT reference Day 3 WAV`);
      assert.equal(day4Html.includes('noor_kubra_day4'), false, `${cls} Day 4 must NOT leak Noor Day 4 WAV`);
      assert.ok(day4Html.includes('<audio'), `${cls} Day 4 must render <audio>`);
      for (const w of ['DOG', 'POT', 'HOT']) {
        assert.ok(day4Html.includes(w), `${cls} Day 4 must include word ${w}`);
      }
      const playBtn4 = day4Html.match(/<button[^>]*data-english-kubra-audio-play="true"[^>]*>/)?.[0] ?? '';
      const replayBtn4 = day4Html.match(/<button[^>]*data-english-kubra-audio-replay="true"[^>]*>/)?.[0] ?? '';
      assert.ok(playBtn4.length > 0 && !playBtn4.includes('disabled=""'), `${cls} Day 4 play button must be enabled`);
      assert.ok(replayBtn4.length > 0 && !replayBtn4.includes('disabled=""'), `${cls} Day 4 replay button must be enabled`);
    }
  }

  // Train & Fun Day 5 BOTH render the new Day 5 audio (SUN, CUP, BUS) in student & supervisor preview and enable play/replay buttons
  for (const cls of ['train', 'fun'] as const) {
    for (const isSupervisorPreview of [false, true]) {
      const day5Html = renderToStaticMarkup(
        React.createElement(EnglishKubraLessonView, {
          student: makeStudent(cls, 5),
          initialDay: 5,
          isSupervisorPreview,
          academySettings: makeAcademySettings([1, 2, 3, 4, 5]),
          academySettingsLoaded: true,
          academySettingsError: null,
          onClose: () => undefined,
        })
      );
      assert.ok(day5Html.includes(ENGLISH_KUBRA_DAY5_AUDIO_URL), `${cls} Day 5 (preview=${isSupervisorPreview}) must reference new WAV`);
      assert.equal(day5Html.includes('/assets/audio/english_kubra_day5_train_fun.wav'), false, `${cls} Day 5 must NOT reference previous Day 5 WAV`);
      assert.equal(day5Html.includes(ENGLISH_KUBRA_DAY1_TRAIN_AUDIO_URL), false, `${cls} Day 5 must NOT reference Day 1 WAV`);
      assert.equal(day5Html.includes(ENGLISH_KUBRA_DAY2_AUDIO_URL), false, `${cls} Day 5 must NOT reference Day 2 WAV`);
      assert.equal(day5Html.includes(ENGLISH_KUBRA_DAY3_AUDIO_URL), false, `${cls} Day 5 must NOT reference Day 3 WAV`);
      assert.equal(day5Html.includes(ENGLISH_KUBRA_DAY4_AUDIO_URL), false, `${cls} Day 5 must NOT reference Day 4 WAV`);
      assert.equal(day5Html.includes('noor_kubra_day5'), false, `${cls} Day 5 must NOT leak Noor Day 5 WAV`);
      assert.ok(day5Html.includes('<audio'), `${cls} Day 5 must render <audio>`);
      for (const w of ['SUN', 'CUP', 'BUS']) {
        assert.ok(day5Html.includes(w), `${cls} Day 5 must include word ${w}`);
      }
      const playBtn5 = day5Html.match(/<button[^>]*data-english-kubra-audio-play="true"[^>]*>/)?.[0] ?? '';
      const replayBtn5 = day5Html.match(/<button[^>]*data-english-kubra-audio-replay="true"[^>]*>/)?.[0] ?? '';
      assert.ok(playBtn5.length > 0 && !playBtn5.includes('disabled=""'), `${cls} Day 5 play button must be enabled`);
      assert.ok(replayBtn5.length > 0 && !replayBtn5.includes('disabled=""'), `${cls} Day 5 replay button must be enabled`);
    }
  }

  // Train & Fun Day 6 BOTH render the new Day 6 audio (JAM, RED, FIN) in student & supervisor preview and enable play/replay buttons
  for (const cls of ['train', 'fun'] as const) {
    for (const isSupervisorPreview of [false, true]) {
      const day6Html = renderToStaticMarkup(
        React.createElement(EnglishKubraLessonView, {
          student: makeStudent(cls, 6),
          initialDay: 6,
          isSupervisorPreview,
          academySettings: makeAcademySettings([1, 2, 3, 4, 5, 6]),
          academySettingsLoaded: true,
          academySettingsError: null,
          onClose: () => undefined,
        })
      );
      assert.ok(day6Html.includes(ENGLISH_KUBRA_DAY6_AUDIO_URL), `${cls} Day 6 (preview=${isSupervisorPreview}) must reference new WAV`);
      assert.equal(day6Html.includes(ENGLISH_KUBRA_DAY1_TRAIN_AUDIO_URL), false, `${cls} Day 6 must NOT reference Day 1 WAV`);
      assert.equal(day6Html.includes(ENGLISH_KUBRA_DAY2_AUDIO_URL), false, `${cls} Day 6 must NOT reference Day 2 WAV`);
      assert.equal(day6Html.includes(ENGLISH_KUBRA_DAY3_AUDIO_URL), false, `${cls} Day 6 must NOT reference Day 3 WAV`);
      assert.equal(day6Html.includes(ENGLISH_KUBRA_DAY4_AUDIO_URL), false, `${cls} Day 6 must NOT reference Day 4 WAV`);
      assert.equal(day6Html.includes(ENGLISH_KUBRA_DAY5_AUDIO_URL), false, `${cls} Day 6 must NOT reference Day 5 WAV`);
      assert.equal(day6Html.includes('noor_kubra_day6'), false, `${cls} Day 6 must NOT leak Noor Day 6 WAV`);
      assert.ok(day6Html.includes('<audio'), `${cls} Day 6 must render <audio>`);
      for (const w of ['JAM', 'RED', 'FIN']) {
        assert.ok(day6Html.includes(w), `${cls} Day 6 must include word ${w}`);
      }
      const playBtn6 = day6Html.match(/<button[^>]*data-english-kubra-audio-play="true"[^>]*>/)?.[0] ?? '';
      const replayBtn6 = day6Html.match(/<button[^>]*data-english-kubra-audio-replay="true"[^>]*>/)?.[0] ?? '';
      assert.ok(playBtn6.length > 0 && !playBtn6.includes('disabled=""'), `${cls} Day 6 play button must be enabled`);
      assert.ok(replayBtn6.length > 0 && !replayBtn6.includes('disabled=""'), `${cls} Day 6 replay button must be enabled`);
    }
  }

  // Train & Fun Day 7 BOTH render the new Day 7 audio (CAP, NET, LIP) in student & supervisor preview and enable play/replay buttons
  for (const cls of ['train', 'fun'] as const) {
    for (const isSupervisorPreview of [false, true]) {
      const day7Html = renderToStaticMarkup(
        React.createElement(EnglishKubraLessonView, {
          student: makeStudent(cls, 7),
          initialDay: 7,
          isSupervisorPreview,
          academySettings: makeAcademySettings([1, 2, 3, 4, 5, 6, 7]),
          academySettingsLoaded: true,
          academySettingsError: null,
          onClose: () => undefined,
        })
      );
      assert.ok(day7Html.includes(ENGLISH_KUBRA_DAY7_AUDIO_URL), `${cls} Day 7 (preview=${isSupervisorPreview}) must reference new WAV`);
      assert.equal(day7Html.includes(ENGLISH_KUBRA_DAY1_TRAIN_AUDIO_URL), false, `${cls} Day 7 must NOT reference Day 1 WAV`);
      assert.equal(day7Html.includes(ENGLISH_KUBRA_DAY2_AUDIO_URL), false, `${cls} Day 7 must NOT reference Day 2 WAV`);
      assert.equal(day7Html.includes(ENGLISH_KUBRA_DAY3_AUDIO_URL), false, `${cls} Day 7 must NOT reference Day 3 WAV`);
      assert.equal(day7Html.includes(ENGLISH_KUBRA_DAY4_AUDIO_URL), false, `${cls} Day 7 must NOT reference Day 4 WAV`);
      assert.equal(day7Html.includes(ENGLISH_KUBRA_DAY5_AUDIO_URL), false, `${cls} Day 7 must NOT reference Day 5 WAV`);
      assert.equal(day7Html.includes(ENGLISH_KUBRA_DAY6_AUDIO_URL), false, `${cls} Day 7 must NOT reference Day 6 WAV`);
      assert.equal(day7Html.includes('noor_kubra_day7'), false, `${cls} Day 7 must NOT leak Noor Day 7 WAV`);
      assert.ok(day7Html.includes('<audio'), `${cls} Day 7 must render <audio>`);
      for (const w of ['CAP', 'NET', 'LIP']) {
        assert.ok(day7Html.includes(w), `${cls} Day 7 must include word ${w}`);
      }
      const playBtn7 = day7Html.match(/<button[^>]*data-english-kubra-audio-play="true"[^>]*>/)?.[0] ?? '';
      const replayBtn7 = day7Html.match(/<button[^>]*data-english-kubra-audio-replay="true"[^>]*>/)?.[0] ?? '';
      assert.ok(playBtn7.length > 0 && !playBtn7.includes('disabled=""'), `${cls} Day 7 play button must be enabled`);
      assert.ok(replayBtn7.length > 0 && !replayBtn7.includes('disabled=""'), `${cls} Day 7 replay button must be enabled`);
    }
  }

  // Train & Fun Day 8 BOTH render the new Day 8 audio (VAN, LEG, LOG) in student & supervisor preview and enable play/replay buttons
  for (const cls of ['train', 'fun'] as const) {
    for (const isSupervisorPreview of [false, true]) {
      const day8Html = renderToStaticMarkup(
        React.createElement(EnglishKubraLessonView, {
          student: makeStudent(cls, 8),
          initialDay: 8,
          isSupervisorPreview,
          academySettings: makeAcademySettings([1, 2, 3, 4, 5, 6, 7, 8]),
          academySettingsLoaded: true,
          academySettingsError: null,
          onClose: () => undefined,
        })
      );
      assert.ok(day8Html.includes(ENGLISH_KUBRA_DAY8_AUDIO_URL), `${cls} Day 8 (preview=${isSupervisorPreview}) must reference new WAV`);
      assert.equal(day8Html.includes(ENGLISH_KUBRA_DAY1_TRAIN_AUDIO_URL), false, `${cls} Day 8 must NOT reference Day 1 WAV`);
      assert.equal(day8Html.includes(ENGLISH_KUBRA_DAY2_AUDIO_URL), false, `${cls} Day 8 must NOT reference Day 2 WAV`);
      assert.equal(day8Html.includes(ENGLISH_KUBRA_DAY3_AUDIO_URL), false, `${cls} Day 8 must NOT reference Day 3 WAV`);
      assert.equal(day8Html.includes(ENGLISH_KUBRA_DAY4_AUDIO_URL), false, `${cls} Day 8 must NOT reference Day 4 WAV`);
      assert.equal(day8Html.includes(ENGLISH_KUBRA_DAY5_AUDIO_URL), false, `${cls} Day 8 must NOT reference Day 5 WAV`);
      assert.equal(day8Html.includes(ENGLISH_KUBRA_DAY6_AUDIO_URL), false, `${cls} Day 8 must NOT reference Day 6 WAV`);
      assert.equal(day8Html.includes(ENGLISH_KUBRA_DAY7_AUDIO_URL), false, `${cls} Day 8 must NOT reference Day 7 WAV`);
      assert.equal(day8Html.includes('noor_kubra_day8'), false, `${cls} Day 8 must NOT leak Noor Day 8 WAV`);
      assert.ok(day8Html.includes('<audio'), `${cls} Day 8 must render <audio>`);
      for (const w of ['VAN', 'LEG', 'LOG']) {
        assert.ok(day8Html.includes(w), `${cls} Day 8 must include word ${w}`);
      }
      const playBtn8 = day8Html.match(/<button[^>]*data-english-kubra-audio-play="true"[^>]*>/)?.[0] ?? '';
      const replayBtn8 = day8Html.match(/<button[^>]*data-english-kubra-audio-replay="true"[^>]*>/)?.[0] ?? '';
      assert.ok(playBtn8.length > 0 && !playBtn8.includes('disabled=""'), `${cls} Day 8 play button must be enabled`);
      assert.ok(replayBtn8.length > 0 && !replayBtn8.includes('disabled=""'), `${cls} Day 8 replay button must be enabled`);
    }
  }

  // Train & Fun Day 9 BOTH render the new Day 9 audio (FAN, WET, MOP) in student & supervisor preview and enable play/replay buttons
  for (const cls of ['train', 'fun'] as const) {
    for (const isSupervisorPreview of [false, true]) {
      const day9Html = renderToStaticMarkup(
        React.createElement(EnglishKubraLessonView, {
          student: makeStudent(cls, 9),
          initialDay: 9,
          isSupervisorPreview,
          academySettings: makeAcademySettings([1, 2, 3, 4, 5, 6, 7, 8, 9]),
          academySettingsLoaded: true,
          academySettingsError: null,
          onClose: () => undefined,
        })
      );
      assert.ok(day9Html.includes(ENGLISH_KUBRA_DAY9_AUDIO_URL), `${cls} Day 9 (preview=${isSupervisorPreview}) must reference new WAV`);
      assert.equal(day9Html.includes(ENGLISH_KUBRA_DAY1_TRAIN_AUDIO_URL), false, `${cls} Day 9 must NOT reference Day 1 WAV`);
      assert.equal(day9Html.includes(ENGLISH_KUBRA_DAY2_AUDIO_URL), false, `${cls} Day 9 must NOT reference Day 2 WAV`);
      assert.equal(day9Html.includes(ENGLISH_KUBRA_DAY3_AUDIO_URL), false, `${cls} Day 9 must NOT reference Day 3 WAV`);
      assert.equal(day9Html.includes(ENGLISH_KUBRA_DAY4_AUDIO_URL), false, `${cls} Day 9 must NOT reference Day 4 WAV`);
      assert.equal(day9Html.includes(ENGLISH_KUBRA_DAY5_AUDIO_URL), false, `${cls} Day 9 must NOT reference Day 5 WAV`);
      assert.equal(day9Html.includes(ENGLISH_KUBRA_DAY6_AUDIO_URL), false, `${cls} Day 9 must NOT reference Day 6 WAV`);
      assert.equal(day9Html.includes(ENGLISH_KUBRA_DAY7_AUDIO_URL), false, `${cls} Day 9 must NOT reference Day 7 WAV`);
      assert.equal(day9Html.includes(ENGLISH_KUBRA_DAY8_AUDIO_URL), false, `${cls} Day 9 must NOT reference Day 8 WAV`);
      assert.equal(day9Html.includes('noor_kubra_day8'), false, `${cls} Day 9 must NOT leak Noor Day 8 WAV`);
      assert.ok(day9Html.includes('<audio'), `${cls} Day 9 must render <audio>`);
      for (const w of ['FAN', 'WET', 'MOP']) {
        assert.ok(day9Html.includes(w), `${cls} Day 9 must include word ${w}`);
      }
      const playBtn9 = day9Html.match(/<button[^>]*data-english-kubra-audio-play="true"[^>]*>/)?.[0] ?? '';
      const replayBtn9 = day9Html.match(/<button[^>]*data-english-kubra-audio-replay="true"[^>]*>/)?.[0] ?? '';
      assert.ok(playBtn9.length > 0 && !playBtn9.includes('disabled=""'), `${cls} Day 9 play button must be enabled`);
      assert.ok(replayBtn9.length > 0 && !replayBtn9.includes('disabled=""'), `${cls} Day 9 replay button must be enabled`);
    }
  }

  // Train & Fun Day 10 BOTH render the new Day 10 audio (RAG, TEN, HUT) in student & supervisor preview and enable play/replay buttons
  for (const cls of ['train', 'fun'] as const) {
    for (const isSupervisorPreview of [false, true]) {
      const day10Html = renderToStaticMarkup(
        React.createElement(EnglishKubraLessonView, {
          student: makeStudent(cls, 10),
          initialDay: 10,
          isSupervisorPreview,
          academySettings: makeAcademySettings([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
          academySettingsLoaded: true,
          academySettingsError: null,
          onClose: () => undefined,
        })
      );
      assert.ok(day10Html.includes(ENGLISH_KUBRA_DAY10_AUDIO_URL), `${cls} Day 10 (preview=${isSupervisorPreview}) must reference new WAV`);
      assert.equal(day10Html.includes(ENGLISH_KUBRA_DAY1_TRAIN_AUDIO_URL), false, `${cls} Day 10 must NOT reference Day 1 WAV`);
      assert.equal(day10Html.includes(ENGLISH_KUBRA_DAY2_AUDIO_URL), false, `${cls} Day 10 must NOT reference Day 2 WAV`);
      assert.equal(day10Html.includes(ENGLISH_KUBRA_DAY3_AUDIO_URL), false, `${cls} Day 10 must NOT reference Day 3 WAV`);
      assert.equal(day10Html.includes(ENGLISH_KUBRA_DAY4_AUDIO_URL), false, `${cls} Day 10 must NOT reference Day 4 WAV`);
      assert.equal(day10Html.includes(ENGLISH_KUBRA_DAY5_AUDIO_URL), false, `${cls} Day 10 must NOT reference Day 5 WAV`);
      assert.equal(day10Html.includes(ENGLISH_KUBRA_DAY6_AUDIO_URL), false, `${cls} Day 10 must NOT reference Day 6 WAV`);
      assert.equal(day10Html.includes(ENGLISH_KUBRA_DAY7_AUDIO_URL), false, `${cls} Day 10 must NOT reference Day 7 WAV`);
      assert.equal(day10Html.includes(ENGLISH_KUBRA_DAY8_AUDIO_URL), false, `${cls} Day 10 must NOT reference Day 8 WAV`);
      assert.equal(day10Html.includes(ENGLISH_KUBRA_DAY9_AUDIO_URL), false, `${cls} Day 10 must NOT reference Day 9 WAV`);
      assert.equal(day10Html.includes('noor_kubra_day10'), false, `${cls} Day 10 must NOT leak Noor Day 10 WAV`);
      assert.ok(day10Html.includes('<audio'), `${cls} Day 10 must render <audio>`);
      for (const w of ['RAG', 'TEN', 'HUT']) {
        assert.ok(day10Html.includes(w), `${cls} Day 10 must include word ${w}`);
      }
      const playBtn10 = day10Html.match(/<button[^>]*data-english-kubra-audio-play="true"[^>]*>/)?.[0] ?? '';
      const replayBtn10 = day10Html.match(/<button[^>]*data-english-kubra-audio-replay="true"[^>]*>/)?.[0] ?? '';
      assert.ok(playBtn10.length > 0 && !playBtn10.includes('disabled=""'), `${cls} Day 10 play button must be enabled`);
      assert.ok(replayBtn10.length > 0 && !replayBtn10.includes('disabled=""'), `${cls} Day 10 replay button must be enabled`);
    }
  }

  // Honey & Ocean Days 2..10 must NOT render English Kubra audio element
  for (const day of [2, 3, 4, 5, 6, 7, 8, 9, 10] as const) {
    for (const blockedCls of ['honey', 'ocean'] as const) {
      const blockedHtml = renderToStaticMarkup(
        React.createElement(EnglishKubraLessonView, {
          student: makeStudent(blockedCls, day),
          initialDay: day,
          academySettings: makeAcademySettings([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
          academySettingsLoaded: true,
          academySettingsError: null,
          onClose: () => undefined,
        })
      );
      assert.equal(blockedHtml.includes(ENGLISH_KUBRA_DAY2_AUDIO_URL), false);
      assert.equal(blockedHtml.includes(ENGLISH_KUBRA_DAY3_AUDIO_URL), false);
      assert.equal(blockedHtml.includes(ENGLISH_KUBRA_DAY4_AUDIO_URL), false);
      assert.equal(blockedHtml.includes(ENGLISH_KUBRA_DAY5_AUDIO_URL), false);
      assert.equal(blockedHtml.includes(ENGLISH_KUBRA_DAY6_AUDIO_URL), false);
      assert.equal(blockedHtml.includes(ENGLISH_KUBRA_DAY7_AUDIO_URL), false);
      assert.equal(blockedHtml.includes(ENGLISH_KUBRA_DAY8_AUDIO_URL), false);
      assert.equal(blockedHtml.includes(ENGLISH_KUBRA_DAY9_AUDIO_URL), false);
      assert.equal(blockedHtml.includes(ENGLISH_KUBRA_DAY10_AUDIO_URL), false);
      assert.equal(blockedHtml.includes('<audio'), false);
    }
  }

  // All 10 day selector buttons rendered
  for (let d = 1; d <= 10; d++) {
    assert.ok(trainHtml.includes(`data-english-kubra-day-btn="${d}"`));
  }

  // Closed day is blocked cleanly via central gate
  const lockedHtml = renderToStaticMarkup(
    React.createElement(EnglishKubraLessonView, {
      student: makeStudent('train', 5),
      initialDay: 5,
      academySettings: makeAcademySettings([1]),
      academySettingsLoaded: true,
      academySettingsError: null,
      onClose: () => undefined,
    })
  );
  assert.ok(lockedHtml.includes('مغلق') || lockedHtml.includes('قفل'));

  // ClassroomHomeView summary reflects English Kubra for train/fun, leaves honey/ocean intact
  const trainHomeHtml = renderToStaticMarkup(
    React.createElement(ClassroomHomeView, {
      student: makeStudent('train', 1),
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
  assert.ok(trainHomeHtml.includes('English كبرى'));
  assert.ok(trainHomeHtml.includes('CAT · MAP · BAG'));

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
  assert.equal(honeyHomeHtml.includes('English كبرى'), false);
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
    [
      'submissions',
      new Map(Object.entries(structuredClone(seed.submissions ?? {}))),
    ],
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
    async set(data: Record<string, unknown>, opts?: { merge?: boolean }) {
      if (!cols.has(col)) cols.set(col, new Map());
      const cur = opts?.merge ? cols.get(col)!.get(id) ?? {} : {};
      cols.get(col)!.set(id, { ...cur, ...structuredClone(data) });
    },
    async update(data: Record<string, unknown>) {
      if (!cols.has(col)) cols.set(col, new Map());
      const cur = cols.get(col)!.get(id) ?? {};
      cols.get(col)!.set(id, { ...cur, ...structuredClone(data) });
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
            const cur = opts?.merge
              ? cols.get(ref.__col)!.get(ref.__id) ?? {}
              : {};
            cols
              .get(ref.__col)!
              .set(ref.__id, { ...cur, ...structuredClone(data) });
          },
          update(
            ref: { __col: string; __id: string },
            data: Record<string, unknown>
          ) {
            const cur = cols.get(ref.__col)?.get(ref.__id) ?? {};
            cols
              .get(ref.__col)!
              .set(ref.__id, { ...cur, ...structuredClone(data) });
          },
        };
        return fn(tx);
      },
    },
  };
}

function makeStudentToken(
  studentId: string,
  classroomId: ClassroomId
): DecodedIdToken {
  return {
    uid: `stu_${studentId}`,
    role: 'student',
    studentId,
    classroomId,
  } as unknown as DecodedIdToken;
}

function makeTeacherToken(
  staffId: string,
  classrooms: ClassroomId[],
  subjects: string[]
): DecodedIdToken {
  return {
    uid: `staff_${staffId}`,
    role: 'teacher',
    staffId,
    claimsVersion: 1,
    classrooms,
    subjects,
  } as unknown as DecodedIdToken;
}

function makeJsonReq(url: string, body: unknown): Request {
  return new Request(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer test-token',
    },
    body: JSON.stringify(body),
  });
}

test('6. Full server pipeline (upload, submit kubra_v1, signed-url, review) isolates train/fun English Kubra and enforces stars/badge', async () => {
  const fake = createFakeFirestore({
    openedDays: [1, 3],
    users: {
      stu_4001: {
        role: 'student',
        active: true,
        studentId: '4001',
        classroomId: 'train',
      },
      stu_3001: {
        role: 'student',
        active: true,
        studentId: '3001',
        classroomId: 'fun',
      },
      stu_1001: {
        role: 'student',
        active: true,
        studentId: '1001',
        classroomId: 'honey',
      },
      staff_teacher_sara_k: {
        role: 'teacher',
        active: true,
        staffId: 'teacher_sara_k',
        claimsVersion: 1,
        displayName: 'أ. سارة الخلاقي',
        classrooms: ['train', 'fun'],
        subjects: ['english'],
      },
      staff_supervisor_main: {
        role: 'supervisor',
        active: true,
        staffId: 'supervisor_main',
        claimsVersion: 1,
        displayName: 'أ. رقية',
      },
    },
    students: {
      '4001': {
        id: '4001',
        authUid: 'stu_4001',
        classroomId: 'train',
        stars: 0,
        badges: [],
      },
      '3001': {
        id: '3001',
        authUid: 'stu_3001',
        classroomId: 'fun',
        stars: 0,
        badges: [],
      },
      '1001': {
        id: '1001',
        authUid: 'stu_1001',
        classroomId: 'honey',
        stars: 0,
        badges: [],
      },
    },
    submissions: {},
  });

  const fakeWebm = new Uint8Array(2048);
  fakeWebm[0] = 0x1a;
  fakeWebm[1] = 0x45;
  fakeWebm[2] = 0xdf;
  fakeWebm[3] = 0xa3;

  // 6a. recordings-upload rejects honey/ocean English, accepts train/fun English
  const uploadHoney = createRecordingsUploadHandler({
    verifyBearerToken: async () => makeStudentToken('1001', 'honey'),
    getAdminDb: () => fake.db as never,
    uploadRecordingObject: async () => {
      throw new Error('should not upload for honey english');
    },
    deleteRecordingObject: async ({ objectPath }) => ({
      bucket: 'wol-recordings',
      objectPath,
      deleted: true,
    }),
  });
  const fdHoney = new FormData();
  fdHoney.append('day', '1');
  fdHoney.append('subjectId', 'english');
  fdHoney.append('durationSec', '6');
  fdHoney.append(
    'file',
    new Blob([fakeWebm], { type: 'audio/webm' }),
    'rec.webm'
  );
  const honeyUploadRes = await uploadHoney(
    new Request('https://example.test/api/recordings-upload', {
      method: 'POST',
      headers: { Authorization: 'Bearer test-token' },
      body: fdHoney,
    })
  );
  assert.equal(honeyUploadRes.status, 400);

  const uploadTrain = createRecordingsUploadHandler({
    verifyBearerToken: async () => makeStudentToken('4001', 'train'),
    getAdminDb: () => fake.db as never,
    uploadRecordingObject: async ({ objectPath, data, contentType }) => ({
      bucket: 'wol-recordings',
      objectPath,
      fullKey: `wol-recordings/${objectPath}`,
      sizeBytes: data.byteLength,
      contentType,
    }),
    deleteRecordingObject: async ({ objectPath }) => ({
      bucket: 'wol-recordings',
      objectPath,
      deleted: true,
    }),
  });
  const fdTrain = new FormData();
  fdTrain.append('day', '3');
  fdTrain.append('subjectId', 'english');
  fdTrain.append('durationSec', '9');
  fdTrain.append(
    'file',
    new Blob([fakeWebm], { type: 'audio/webm' }),
    'rec.webm'
  );
  const trainUploadRes = await uploadTrain(
    new Request('https://example.test/api/recordings-upload', {
      method: 'POST',
      headers: { Authorization: 'Bearer test-token' },
      body: fdTrain,
    })
  );
  assert.equal(trainUploadRes.status, 200);
  const subKey = '4001_3_english';
  assert.ok(fake.cols.get('submissions')?.has(subKey));

  // 6b. tasks-submit-manual rejects honey english, rejects missing recording, rejects wrong mode
  const submitHoney = createTasksSubmitManualHandler({
    verifyBearerToken: async () => makeStudentToken('1001', 'honey'),
    getAdminDb: () => fake.db as never,
  });
  const honeySubRes = await submitHoney(
    makeJsonReq('https://example.test/api/tasks-submit-manual', {
      day: 1,
      subjectId: 'english',
      submission: { mode: 'kubra_v1' },
    })
  );
  assert.equal(honeySubRes.status, 400);

  const submitTrain = createTasksSubmitManualHandler({
    verifyBearerToken: async () => makeStudentToken('4001', 'train'),
    getAdminDb: () => fake.db as never,
  });
  // Missing recording (Day 1 has no upload) -> rejected with 0 stars
  const missingRecRes = await submitTrain(
    makeJsonReq('https://example.test/api/tasks-submit-manual', {
      day: 1,
      subjectId: 'english',
      submission: { mode: 'kubra_v1', confirmedComplete: true },
    })
  );
  assert.equal(missingRecRes.status, 400);
  assert.equal(fake.cols.get('students')?.get('4001')?.stars, 0);

  // Wrong mode -> rejected
  const badModeRes = await submitTrain(
    makeJsonReq('https://example.test/api/tasks-submit-manual', {
      day: 3,
      subjectId: 'english',
      submission: { mode: 'legacy_v1', confirmedComplete: true },
    })
  );
  assert.equal(badModeRes.status, 400);

  // Valid kubra_v1 submit -> +1 star, pending_review, submissionMeta.curriculumTrack: english_kubra
  const okSubRes = await submitTrain(
    makeJsonReq('https://example.test/api/tasks-submit-manual', {
      day: 3,
      subjectId: 'english',
      submission: { mode: 'kubra_v1', confirmedComplete: true },
    })
  );
  assert.equal(okSubRes.status, 200);
  const okSubJson = (await okSubRes.json()) as Record<string, unknown>;
  assert.equal(okSubJson.submitted, true);
  assert.equal(okSubJson.status, 'pending_review');
  assert.equal(okSubJson.starsAwarded, 1);
  assert.equal(okSubJson.totalStars, 1);
  assert.equal(
    (
      fake.cols.get('submissions')?.get(subKey)?.submissionMeta as
        | Record<string, unknown>
        | undefined
    )?.curriculumTrack,
    'english_kubra'
  );

  // Re-submit is idempotent (no duplicate star)
  const resubmitJson = (await (
    await submitTrain(
      makeJsonReq('https://example.test/api/tasks-submit-manual', {
        day: 3,
        subjectId: 'english',
        submission: { mode: 'kubra_v1', confirmedComplete: true },
      })
    )
  ).json()) as Record<string, unknown>;
  assert.equal(resubmitJson.starsAwarded, 0);
  assert.equal(resubmitJson.totalStars, 1);

  // 6c. recordings-signed-url allows teacher_sara_k for train/fun English Kubra, rejects honey
  const signedUrlHandler = createRecordingsSignedUrlHandler({
    verifyBearerToken: async () =>
      makeTeacherToken('teacher_sara_k', ['train', 'fun'], ['english']),
    getAdminDb: () => fake.db as never,
    createSignedPlaybackUrl: async ({ objectPath, expiresInSeconds }) => ({
      bucket: 'wol-recordings',
      objectPath,
      signedUrl: `https://signed.example.test/${encodeURIComponent(objectPath)}`,
      expiresInSeconds: expiresInSeconds ?? 120,
    }),
  });
  const okSignedRes = await signedUrlHandler(
    makeJsonReq('https://example.test/api/recordings-signed-url', {
      studentId: '4001',
      day: 3,
      subjectId: 'english',
    })
  );
  assert.equal(okSignedRes.status, 200);
  const honeySignedRes = await signedUrlHandler(
    makeJsonReq('https://example.test/api/recordings-signed-url', {
      studentId: '1001',
      day: 1,
      subjectId: 'english',
    })
  );
  assert.equal(honeySignedRes.status, 403);

  const supSignedUrlHandler = createRecordingsSignedUrlHandler({
    verifyBearerToken: async () =>
      ({
        uid: 'staff_supervisor_main',
        role: 'supervisor',
        staffId: 'supervisor_main',
        claimsVersion: 1,
      }) as unknown as DecodedIdToken,
    getAdminDb: () => fake.db as never,
    createSignedPlaybackUrl: async ({ objectPath, expiresInSeconds }) => ({
      bucket: 'wol-recordings',
      objectPath,
      signedUrl: `https://signed.example.test/${encodeURIComponent(objectPath)}`,
      expiresInSeconds: expiresInSeconds ?? 120,
    }),
  });
  const supHoneySignedRes = await supSignedUrlHandler(
    makeJsonReq('https://example.test/api/recordings-signed-url', {
      studentId: '1001',
      day: 1,
      subjectId: 'english',
    })
  );
  assert.equal(supHoneySignedRes.status, 400);

  // 6d. tasks-review allows teacher_sara_k approve (+1 star + 'نجم الإنجليزية' badge), rejects honey english
  const reviewHandler = createTasksReviewHandler({
    verifyBearerToken: async () =>
      makeTeacherToken('teacher_sara_k', ['train', 'fun'], ['english']),
    getAdminDb: () => fake.db as never,
  });
  const honeyReviewRes = await reviewHandler(
    makeJsonReq('https://example.test/api/tasks-review', {
      studentId: '1001',
      day: 1,
      subjectId: 'english',
      decision: 'approve',
    })
  );
  assert.equal(honeyReviewRes.status, 403);

  const supReviewHandler = createTasksReviewHandler({
    verifyBearerToken: async () =>
      ({
        uid: 'staff_supervisor_main',
        role: 'supervisor',
        staffId: 'supervisor_main',
        claimsVersion: 1,
      }) as unknown as DecodedIdToken,
    getAdminDb: () => fake.db as never,
  });
  const supHoneyReviewRes = await supReviewHandler(
    makeJsonReq('https://example.test/api/tasks-review', {
      studentId: '1001',
      day: 1,
      subjectId: 'english',
      decision: 'approve',
    })
  );
  assert.equal(supHoneyReviewRes.status, 400);

  const okApproveRes = await reviewHandler(
    makeJsonReq('https://example.test/api/tasks-review', {
      studentId: '4001',
      day: 3,
      subjectId: 'english',
      decision: 'approve',
      note: 'نطق ممتاز للكلمات الثلاث!',
    })
  );
  assert.equal(okApproveRes.status, 200);
  const okApproveJson = (await okApproveRes.json()) as Record<string, unknown>;
  assert.equal(okApproveJson.status, 'teacher_approved');
  assert.equal(okApproveJson.starsAwarded, 1);
  assert.equal(okApproveJson.totalStars, 2);
  assert.ok(
    Array.isArray(okApproveJson.badges) &&
      okApproveJson.badges.includes('نجم الإنجليزية')
  );

  // Re-approving awards 0 extra stars
  const reApproveJson = (await (
    await reviewHandler(
      makeJsonReq('https://example.test/api/tasks-review', {
        studentId: '4001',
        day: 3,
        subjectId: 'english',
        decision: 'approve',
      })
    )
  ).json()) as Record<string, unknown>;
  assert.equal(reApproveJson.starsAwarded, 0);
  assert.equal(reApproveJson.totalStars, 2);
});

test('7. TeacherDashboard (teacher_sara_k) & SupervisorDashboard render English Kubra manual review for train/fun and auto-graded for honey/ocean', () => {
  const sara = STAFF_ACCOUNTS.find((a) => a.id === 'teacher_sara_k');
  assert.ok(sara, 'teacher_sara_k must exist');
  assert.deepEqual([...sara.classrooms].sort(), ['fun', 'train']);
  assert.deepEqual([...sara.subjects], ['english']);

  const trainStudent = makeStudent('train', 1);
  trainStudent.days[1].english = {
    status: 'pending_review',
    awardedTier: 1,
    recording: {
      hasRecording: true,
      bucket: 'wol-recordings',
      sha256: 'a'.repeat(64),
      mimeType: 'audio/webm',
      sizeBytes: 18400,
      durationSec: 7,
      uploadedAt: '2026-12-19T02:00:00.000Z',
    },
  };
  const honeyStudent = makeStudent('honey', 1);
  honeyStudent.days[1].english = {
    status: 'auto_approved',
    score: 100,
  };

  const teacherHtml = renderToStaticMarkup(
    React.createElement(TeacherDashboard, {
      teacher: sara,
      students: [trainStudent, honeyStudent],
      syncReady: true,
      sessionReviewEvents: [],
      onReviewTask: async () => undefined,
      onLogout: () => undefined,
    })
  );
  assert.ok(teacherHtml.includes('استمع للتسجيل'));
  assert.ok(teacherHtml.includes('اعتماد'));
  assert.ok(teacherHtml.includes('إعادة للمراجعة'));
  assert.ok(teacherHtml.includes('English كبرى'));

  // SupervisorDashboard defaults to subjectFilter='all' or 'english' — verify source wiring cleanly too
  const supSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/SupervisorDashboard.tsx'),
    'utf8'
  );
  assert.ok(supSrc.includes('isEnglishKubraClassroom(s.classroomId)'));
  assert.ok(supSrc.includes('rowIsManualReview'));
});

test('8. Direct POST to /api/tasks-submit rejects english auto-grading for train and fun with HTTP 400 and 0 stars while keeping honey/ocean intact', async () => {
  const fake = createFakeFirestore({
    openedDays: [1, 2, 3],
    users: {
      stu_4001: {
        role: 'student',
        active: true,
        studentId: '4001',
        classroomId: 'train',
      },
      stu_3001: {
        role: 'student',
        active: true,
        studentId: '3001',
        classroomId: 'fun',
      },
      stu_1001: {
        role: 'student',
        active: true,
        studentId: '1001',
        classroomId: 'honey',
      },
      stu_2001: {
        role: 'student',
        active: true,
        studentId: '2001',
        classroomId: 'ocean',
      },
    },
    students: {
      '4001': {
        id: '4001',
        authUid: 'stu_4001',
        classroomId: 'train',
        stars: 0,
        badges: [],
      },
      '3001': {
        id: '3001',
        authUid: 'stu_3001',
        classroomId: 'fun',
        stars: 0,
        badges: [],
      },
      '1001': {
        id: '1001',
        authUid: 'stu_1001',
        classroomId: 'honey',
        stars: 0,
        badges: [],
      },
      '2001': {
        id: '2001',
        authUid: 'stu_2001',
        classroomId: 'ocean',
        stars: 0,
        badges: [],
      },
    },
    submissions: {},
  });

  // Build genuine valid Honey KG1 & Ocean KG2 Day 1 payloads
  const honeyDay1 = getEnglishDayLesson('honey', 1);
  const honeyValidAnswer: HoneyEnglishStructuredAnswer = {
    mode: 'honey_kg1_v1',
    exercises: honeyDay1.exercises.map((ex): HoneyEnglishExerciseSubmission => {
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
          selectedWord: ex.correctWord!,
        };
      }
      return {
        id: ex.id,
        kind: 'distinguish_case',
        targetLetter: ex.targetLetter,
        expectedCase: ex.expectedCase!,
        selectedChar: ex.correctChar!,
      };
    }),
  };

  const oceanDay1 = getEnglishDayLesson('ocean', 1);
  const oceanValidAnswer: OceanEnglishStructuredAnswer = {
    mode: 'ocean_kg2_v1',
    exercises: oceanDay1.exercises.map((ex): HoneyEnglishExerciseSubmission => {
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
          selectedWord: ex.correctWord!,
        };
      }
      return {
        id: ex.id,
        kind: 'distinguish_case',
        targetLetter: ex.targetLetter,
        expectedCase: ex.expectedCase!,
        selectedChar: ex.correctChar!,
      };
    }),
  };

  // Direct POST bypass attempt from train student (both legacy letter and valid structured payloads)
  const trainAutoHandler = createTasksSubmitHandler({
    verifyBearerToken: async () => makeStudentToken('4001', 'train'),
    getAdminDb: () => fake.db as never,
  });
  for (const validPayload of [{ letter: 'A' }, honeyValidAnswer, oceanValidAnswer]) {
    const trainBypassRes = await trainAutoHandler(
      makeJsonReq('https://example.test/api/tasks-submit', {
        day: 1,
        subjectId: 'english',
        answer: validPayload,
      })
    );
    assert.equal(trainBypassRes.status, 400);
    const trainBypassJson = (await trainBypassRes.json()) as Record<string, unknown>;
    assert.equal(trainBypassJson.approved, false);
    assert.equal(trainBypassJson.starsAwarded, 0);
  }
  assert.equal(fake.cols.get('students')?.get('4001')?.stars, 0);
  assert.deepEqual(fake.cols.get('students')?.get('4001')?.badges, []);
  assert.equal(fake.cols.get('submissions')?.has('4001_1_english'), false);

  // Direct POST bypass attempt from fun student (with valid Day 1/Day 2 answers)
  const funAutoHandler = createTasksSubmitHandler({
    verifyBearerToken: async () => makeStudentToken('3001', 'fun'),
    getAdminDb: () => fake.db as never,
  });
  for (const [attemptDay, validPayload] of [
    [1, honeyValidAnswer],
    [1, oceanValidAnswer],
    [2, { letter: 'B' }],
  ] as const) {
    const funBypassRes = await funAutoHandler(
      makeJsonReq('https://example.test/api/tasks-submit', {
        day: attemptDay,
        subjectId: 'english',
        answer: validPayload,
      })
    );
    assert.equal(funBypassRes.status, 400);
    const funBypassJson = (await funBypassRes.json()) as Record<string, unknown>;
    assert.equal(funBypassJson.approved, false);
    assert.equal(funBypassJson.starsAwarded, 0);
  }
  assert.equal(fake.cols.get('students')?.get('3001')?.stars, 0);
  assert.deepEqual(fake.cols.get('students')?.get('3001')?.badges, []);
  assert.equal(fake.cols.get('submissions')?.has('3001_1_english'), false);
  assert.equal(fake.cols.get('submissions')?.has('3001_2_english'), false);

  // Defense-in-depth inside verifyAutoGradedAnswer itself
  const trainVerify = verifyAutoGradedAnswer(
    1,
    'english',
    honeyValidAnswer,
    { classroomId: 'train' }
  );
  assert.equal(trainVerify.valid, false);
  const funVerify = verifyAutoGradedAnswer(
    1,
    'english',
    oceanValidAnswer,
    { classroomId: 'fun' }
  );
  assert.equal(funVerify.valid, false);

  // Honey KG1 and Ocean KG2 english auto-grading remain untouched
  const honeyAutoHandler = createTasksSubmitHandler({
    verifyBearerToken: async () => makeStudentToken('1001', 'honey'),
    getAdminDb: () => fake.db as never,
  });
  const honeyOkRes = await honeyAutoHandler(
    makeJsonReq('https://example.test/api/tasks-submit', {
      day: 1,
      subjectId: 'english',
      answer: honeyValidAnswer,
    })
  );
  assert.equal(honeyOkRes.status, 200);
  const honeyOkJson = (await honeyOkRes.json()) as Record<string, unknown>;
  assert.equal(honeyOkJson.approved, true);
  assert.equal(honeyOkJson.starsAwarded, 2);

  const oceanAutoHandler = createTasksSubmitHandler({
    verifyBearerToken: async () => makeStudentToken('2001', 'ocean'),
    getAdminDb: () => fake.db as never,
  });
  const oceanOkRes = await oceanAutoHandler(
    makeJsonReq('https://example.test/api/tasks-submit', {
      day: 1,
      subjectId: 'english',
      answer: oceanValidAnswer,
    })
  );
  assert.equal(oceanOkRes.status, 200);
  const oceanOkJson = (await oceanOkRes.json()) as Record<string, unknown>;
  assert.equal(oceanOkJson.approved, true);
  assert.equal(oceanOkJson.starsAwarded, 2);
});

test('9. computeClassroomReportSummary separates train/fun English Kubra manual stars from autoApprovedCount without affecting honey/ocean/other subjects', () => {
  const trainStu = makeStudent('train', 1, { stars: 4 });
  trainStu.days[1].english = { status: 'teacher_approved', awardedTier: 2 };
  trainStu.days[2].english = { status: 'pending_review', awardedTier: 1 };
  trainStu.days[1].math = { status: 'auto_approved', score: 100 };
  trainStu.days[1].noor = { status: 'pending_review', awardedTier: 1 };

  const funStu = makeStudent('fun', 1, { stars: 3 });
  funStu.days[1].english = { status: 'pending_review', awardedTier: 1 };
  funStu.days[1].quran = { status: 'teacher_approved', awardedTier: 2 };

  const honeyStu = makeStudent('honey', 1, { stars: 5 });
  honeyStu.days[1].english = { status: 'auto_approved', score: 100 };
  honeyStu.days[1].math = { status: 'auto_approved', score: 100 };
  honeyStu.days[1].noor = { status: 'pending_review', awardedTier: 1 };

  const oceanStu = makeStudent('ocean', 1, { stars: 4 });
  oceanStu.days[1].english = { status: 'auto_approved', score: 100 };
  oceanStu.days[1].quran = { status: 'teacher_approved', awardedTier: 2 };

  const trainReport = computeClassroomReportSummary('train', [trainStu, funStu, honeyStu, oceanStu], 1);
  // English Day 1 (tier 2) + English Day 2 (tier 1) + Noor Day 1 (tier 1) => 3 submission stars, 1 approval star
  assert.equal(trainReport.manualSubmissionStarsCount, 3);
  assert.equal(trainReport.manualApprovalStarsCount, 1);
  // Only math Day 1 is auto-approved
  assert.equal(trainReport.autoApprovedCount, 1);

  const funReport = computeClassroomReportSummary('fun', [trainStu, funStu, honeyStu, oceanStu], 1);
  // English Day 1 (tier 1) + Quran Day 1 (tier 2) => 2 submission stars, 1 approval star
  assert.equal(funReport.manualSubmissionStarsCount, 2);
  assert.equal(funReport.manualApprovalStarsCount, 1);
  assert.equal(funReport.autoApprovedCount, 0);

  const honeyReport = computeClassroomReportSummary('honey', [trainStu, funStu, honeyStu, oceanStu], 1);
  assert.equal(honeyReport.manualSubmissionStarsCount, 1);
  assert.equal(honeyReport.manualApprovalStarsCount, 0);
  assert.equal(honeyReport.autoApprovedCount, 2);

  const oceanReport = computeClassroomReportSummary('ocean', [trainStu, funStu, honeyStu, oceanStu], 1);
  assert.equal(oceanReport.manualSubmissionStarsCount, 1);
  assert.equal(oceanReport.manualApprovalStarsCount, 1);
  assert.equal(oceanReport.autoApprovedCount, 1);
});

test('10. English Kubra unseen review notifications render on ClassroomHomeView, deduplicate via seen stamps, and preserve Noor/Spelling notifications', () => {
  // Mock window.localStorage cleanly for unit test
  const memStore = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => memStore.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memStore.set(k, v);
      },
      removeItem: (k: string) => {
        memStore.delete(k);
      },
    },
  };

  try {
    const trainStu = makeStudent('train', 3);
    trainStu.days[3].english = {
      status: 'teacher_approved',
      reviewDecision: 'approve',
      reviewedAt: '2026-12-19T03:00:00.000Z',
      reviewedBy: 'أ. سارة الخلاقي',
      teacherNote: 'ممتازة يا بطلة',
    };
    trainStu.days[2].noor = {
      status: 'teacher_approved',
      reviewDecision: 'approve',
      reviewedAt: '2026-12-19T02:30:00.000Z',
      reviewedBy: 'معلمة نور البيان',
    };
    trainStu.days[1].spelling = {
      status: 'teacher_approved',
      spellingEvaluation: 'mastered',
      reviewedAt: '2026-12-19T02:00:00.000Z',
    };

    const seenMap = loadSeenEnglishKubraReviewsMap(trainStu.id);
    const unseen = getUnseenEnglishKubraNotifications(trainStu, seenMap);
    assert.equal(unseen.length, 1);
    assert.equal(unseen[0].day, 3);
    assert.equal(unseen[0].teacherNote, 'ممتازة يا بطلة');

    // Honey/Ocean never receive English Kubra notifications
    const honeyStu = makeStudent('honey', 1);
    honeyStu.days[1].english = {
      status: 'auto_approved',
      reviewedAt: '2026-12-19T03:00:00.000Z',
    };
    assert.equal(getUnseenEnglishKubraNotifications(honeyStu, {}).length, 0);

    // ClassroomHomeView displays English Kubra + Noor + Spelling notifications side-by-side
    const homeWithNotif = renderToStaticMarkup(
      React.createElement(ClassroomHomeView, {
        student: trainStu,
        academySettings: makeAcademySettings([1, 2, 3]),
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
    assert.ok(homeWithNotif.includes('data-english-kubra-unseen-notifications="true"'));
    assert.ok(homeWithNotif.includes('ممتازة يا بطلة'));
    assert.ok(homeWithNotif.includes('data-noor-unseen-notifications="true"'));
    assert.ok(homeWithNotif.includes('data-spelling-unseen-notifications="true"'));

    // Marking notification seen prevents repeat notification while keeping Noor & Spelling unseen
    const updatedSeen = markEnglishKubraReviewSeen(
      trainStu.id,
      3,
      '2026-12-19T03:00:00.000Z'
    );
    assert.equal(getUnseenEnglishKubraNotifications(trainStu, updatedSeen).length, 0);
    assert.equal(getUnseenNoorNotifications(trainStu, {}).length, 1);
    assert.equal(getUnseenSpellingNotifications(trainStu, {}).length, 1);

    const homeAfterSeen = renderToStaticMarkup(
      React.createElement(ClassroomHomeView, {
        student: trainStu,
        academySettings: makeAcademySettings([1, 2, 3]),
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
    assert.equal(
      homeAfterSeen.includes('data-english-kubra-unseen-notifications="true"'),
      false
    );
    assert.ok(homeAfterSeen.includes('data-noor-unseen-notifications="true"'));
    assert.ok(homeAfterSeen.includes('data-spelling-unseen-notifications="true"'));

    // Simulated page refresh / Firestore reload reads persisted seen state and still shows 0 duplicate notifications
    const reloadedSeen = loadSeenEnglishKubraReviewsMap(trainStu.id);
    assert.equal(getUnseenEnglishKubraNotifications(trainStu, reloadedSeen).length, 0);

    // A subsequent newer teacher review (new reviewedAt) notifies again cleanly
    trainStu.days[3].english.reviewedAt = '2026-12-19T04:00:00.000Z';
    assert.equal(getUnseenEnglishKubraNotifications(trainStu, reloadedSeen).length, 1);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('11. EnglishKubraLessonView handles direct full-file play (Day 3) and loadedmetadata-guarded sliced seeking cleanly', () => {
  const src = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/EnglishKubraLessonView.tsx'),
    'utf8'
  );
  assert.ok(src.includes('waitForAudioMetadata'));
  assert.ok(src.includes('pendingStartSeekRef'));
  assert.ok(src.includes('el.readyState < 1'));
  assert.ok(src.includes('audioSessionTokenRef'));
  assert.ok(src.includes('el.currentTime >= audioSegment.endSec'));
  assert.ok(src.includes('el.currentTime < audioSegment.startSec'));
  assert.ok(src.includes('markEnglishKubraReviewSeen'));
  // Standalone full-file path (endSec === null) must NOT await waitForAudioMetadata before play()
  const playFnStart = src.indexOf('const playSegmentFromStart');
  const playFnEnd = src.indexOf('const handleToggleDayAudio');
  const playFnBody = src.slice(playFnStart, playFnEnd);
  const fullFileBranchIdx = playFnBody.indexOf('if (audioSegment.endSec === null)');
  const waitMetaIdx = playFnBody.indexOf('await waitForAudioMetadata(');
  assert.ok(fullFileBranchIdx > -1 && waitMetaIdx > fullFileBranchIdx, 'Full-file branch must run before sliced metadata wait');
  const fullFileBranch = playFnBody.slice(fullFileBranchIdx, waitMetaIdx);
  assert.equal(fullFileBranch.includes('waitForAudioMetadata'), false, 'Standalone full-file playback must NOT wait for metadata before play()');
  // Switching days must stop previous day audio before changing selectedDay
  const selectFnStart = src.indexOf('const handleSelectDay');
  const selectFnEnd = src.indexOf('const waitForAudioMetadata');
  const selectFnBody = src.slice(selectFnStart, selectFnEnd);
  assert.ok(
    selectFnBody.indexOf('stopDayAudioSegment()') > -1 &&
      selectFnBody.indexOf('stopDayAudioSegment()') < selectFnBody.indexOf('setSelectedDay(day)'),
    'handleSelectDay must stop previous day audio before switching day'
  );
  assert.ok(src.includes('onPlay={() => setIsAudioPlaying(true)}'));
});
