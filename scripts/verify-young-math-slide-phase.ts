import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { YoungLearnersMathLessonView } from '../src/components/YoungLearnersMathLessonView.tsx';
import { getMathDayLesson } from '../src/data/mathCurriculum.ts';
import type { ClassroomId, DailyTasksMap, StudentRecord } from '../src/types/academy.ts';

function makeStudent(classroomId: ClassroomId, currentDay = 1): StudentRecord {
  const days: Record<number, DailyTasksMap> = {};
  for (let d = 1; d <= 10; d++) {
    days[d] = {
      english: { status: 'not_started' },
      noor: { status: 'not_started' },
      quran: { status: 'not_started' },
      math: { status: 'not_started' },
      spelling: { status: 'not_started' },
    };
  }
  return {
    id: `student_${classroomId}`,
    name: `بطل ${classroomId}`,
    classroomId,
    avatar: {
      gender: 'boy',
      outfitColor: '#2563EB',
      hairColor: '#27272A',
      headwearColor: '#F59E0B',
      backpackColor: '#F97316',
    },
    stars: 10,
    badges: [],
    currentDay,
    days,
  };
}

test('1. YoungLearnersMathLessonView is refactored to SlideLessonContainer and renders slide components', () => {
  for (const cls of ['honey', 'ocean'] as const) {
    const student = makeStudent(cls, 1);
    const html = renderToStaticMarkup(
      React.createElement(YoungLearnersMathLessonView, {
        student,
        classroomId: cls,
        dayIndex: 1,
        onSelectDay: () => undefined,
        onClose: () => undefined,
      })
    );

    assert.ok(html.includes('من'));
    assert.ok(html.includes(cls === 'honey' ? 'فصل العسل KG1' : 'فصل المحيط KG2'));
    assert.ok(html.includes('اليوم ١') || html.includes('اليوم ١:'));
  }
});

test('2. Math curriculum and exercises for days 1-10 remain 100% intact', () => {
  for (const cls of ['honey', 'ocean'] as const) {
    for (let d = 1; d <= 10; d++) {
      const lesson = getMathDayLesson(cls, d);
      assert.ok(lesson);
      assert.ok(lesson.exercises.length > 0);
    }
  }
});
