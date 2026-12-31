import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  HONEY_NOOR_EXTENDED_DAYS,
  NOOR_YOUNG_LETTER_ASSETS,
  OCEAN_NOOR_EXTENDED_DAYS,
  getYoungLearnersNoorExtendedConfig,
  isYoungLearnersNoorExtendedDay,
} from '../src/data/noorYoungLearnersLetters.ts';
import { isYoungLearnersNoorDay1 } from '../src/data/noorYoungLearnersDay1.ts';
import { YoungLearnersNoorLessonView } from '../src/components/YoungLearnersNoorLessonView.tsx';
import { createTasksSubmitManualHandler } from '../netlify/functions/tasks-submit-manual.ts';
import type { ClassroomId, StudentRecord } from '../src/types/academy.ts';

function makeStudent(classroomId: ClassroomId, currentDay = 2): StudentRecord {
  const days: StudentRecord['days'] = {};
  for (let d = 1; d <= 10; d++) {
    days[d] = {
      quran: { status: 'not_started' },
      noor: { status: 'not_started' },
      english: { status: 'not_started' },
      math: { status: 'not_started' },
      spelling: { status: 'not_started' },
    };
  }
  return {
    id: classroomId === 'honey' ? '1001' : '2001',
    name: classroomId === 'honey' ? 'طالبة العسل' : 'طالبة المحيط',
    classroomId,
    stars: 0,
    badges: [],
    currentDay,
    avatar: {
      gender: 'girl',
      outfitColor: '#F59E0B',
      hairColor: '#3B2820',
      headwearColor: '#FDE68A',
      backpackColor: '#B45309',
    },
    days,
  };
}

function createFakeAdminDb(initialDocs: Record<string, Record<string, unknown>>) {
  const docs = new Map<string, Record<string, unknown>>();
  for (const [k, v] of Object.entries(initialDocs)) {
    docs.set(k, { ...v });
  }
  const makeRef = (collectionName: string, docId: string) => {
    const key = `${collectionName}/${docId}`;
    return {
      key,
      async get() {
        const data = docs.get(key);
        return {
          exists: Boolean(data),
          data: () => (data ? { ...data } : undefined),
        };
      },
    };
  };
  const db = {
    collection(collectionName: string) {
      return {
        doc(docId: string) {
          return makeRef(collectionName, docId);
        },
      };
    },
    async runTransaction<T>(
      fn: (tx: {
        get: (ref: ReturnType<typeof makeRef>) => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }>;
        set: (ref: ReturnType<typeof makeRef>, value: Record<string, unknown>, options?: { merge?: boolean }) => void;
        update: (ref: ReturnType<typeof makeRef>, patch: Record<string, unknown>) => void;
      }) => Promise<T>
    ): Promise<T> {
      const tx = {
        get: (ref: ReturnType<typeof makeRef>) => ref.get(),
        set: (ref: ReturnType<typeof makeRef>, value: Record<string, unknown>, options?: { merge?: boolean }) => {
          const prev = options?.merge ? docs.get(ref.key) ?? {} : {};
          docs.set(ref.key, { ...prev, ...value });
        },
        update: (ref: ReturnType<typeof makeRef>, patch: Record<string, unknown>) => {
          const prev = docs.get(ref.key);
          if (!prev) throw new Error(`Missing doc ${ref.key}`);
          docs.set(ref.key, { ...prev, ...patch });
        },
      };
      return fn(tx);
    },
  };
  return { db, docs };
}

const openAllSettings = {
  openedDays: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  updatedAt: '2026-12-20T00:00:00.000Z',
  updatedByName: 'الإدارة',
};

test('Honey KG1 Days 2–10 exact Drive File IDs and image files match user specification', () => {
  const expected: Array<[number, string, string, string]> = [
    [2, 'ب', '1HaE8MVYsNVob8sbGRzSKdS0z1C5iqxQA', 'IMG_8782_df7135a0.jpeg'],
    [3, 'ت', '17HczoIfe3BPQZUX0CvOrsaDgywN5r2BK', 'IMG_8917_05927b21.jpeg'],
    [4, 'ث', '1L5HMTr8PGR7x2sX5sOVh87Yzn6EcUj2W', 'IMG_8918_4b0d1ee6.jpeg'],
    [5, 'ج', '1gQO15B-ICqCvHvgm5rGfcbuqoxgFukiM', 'IMG_8919_44261123.jpeg'],
    [6, 'ح', '1J4Rkd9J68y0P7myipmrEpUeVIeNiHWNn', 'IMG_8920_cde9bb06.jpeg'],
    [7, 'خ', '10qmQL7lmno1Cdo2-_LjS7MjTJqvxP0Vy', 'IMG_8921_6c3ccade.jpeg'],
    [8, 'د', '1MiRPntOtw8F3pJcAMv0AARz00vz8Radu', 'IMG_8922_f5c22cf1.jpeg'],
    [9, 'ذ', '1XV7-41xbCmUeyQz9uk0BjYGDJ_xVvYyL', 'IMG_8923_3bf1351d.jpeg'],
    [10, 'ر', '13MmIzL4MGk43BT2Cn61Ggz2lPYHRUXoy', 'IMG_8924_e056ea32.jpeg'],
  ];

  // Day 1 remains untouched in Day 1 module
  assert.equal(isYoungLearnersNoorDay1('honey', 1), true);
  assert.equal(isYoungLearnersNoorExtendedDay('honey', 1), false);

  for (const [day, glyph, fileId, imageName] of expected) {
    const cfg = HONEY_NOOR_EXTENDED_DAYS[day];
    assert.ok(cfg, `Honey Day ${day} must exist`);
    assert.equal(cfg.classroomId, 'honey');
    assert.equal(cfg.letters.length, 1);
    assert.equal(cfg.letters[0].letterGlyph, glyph);
    assert.equal(cfg.letters[0].googleDriveFileId, fileId);
    assert.equal(
      cfg.letters[0].googleDrivePreviewUrl,
      `https://drive.google.com/file/d/${fileId}/preview`
    );
    assert.equal(cfg.letters[0].imageUrl, `/assets/aistudio/${imageName}`);
    assert.ok(
      fs.existsSync(path.join(process.cwd(), 'public/assets/aistudio', imageName)),
      `Image file ${imageName} must exist on disk`
    );
  }

  // Also confirm Day 1 Alif asset exists on disk
  assert.ok(
    fs.existsSync(
      path.join(process.cwd(), 'public', NOOR_YOUNG_LETTER_ASSETS.alif.imageUrl.replace(/^\//, ''))
    )
  );
});

test('Ocean KG2 Days 2–10 exact letter pairs, Day 6–10 Drive IDs & images, and strict isolation', () => {
  const expectedPairs: Array<[number, string, string]> = [
    [2, 'ت', 'ث'],
    [3, 'ج', 'ح'],
    [4, 'خ', 'د'],
    [5, 'ذ', 'ر'],
    [6, 'ز', 'س'],
    [7, 'ش', 'ص'],
    [8, 'ض', 'ط'],
    [9, 'ظ', 'ع'],
    [10, 'غ', 'ف'],
  ];

  assert.equal(isYoungLearnersNoorDay1('ocean', 1), true);
  assert.equal(isYoungLearnersNoorExtendedDay('ocean', 1), false);

  for (const [day, first, second] of expectedPairs) {
    const cfg = OCEAN_NOOR_EXTENDED_DAYS[day];
    assert.ok(cfg, `Ocean Day ${day} must exist`);
    assert.equal(cfg.classroomId, 'ocean');
    assert.equal(cfg.letters.length, 2);
    assert.equal(cfg.letters[0].letterGlyph, first);
    assert.equal(cfg.letters[1].letterGlyph, second);
    assert.ok(cfg.subtitleAr.includes('فصل المحيط'));
    assert.equal(cfg.subtitleAr.includes('فصل العسل'), false);
  }

  // Verify exact Ocean Day 6 Drive IDs, preview/view URLs, order (Zay -> Seen), and board images
  const oceanDay6 = OCEAN_NOOR_EXTENDED_DAYS[6];
  assert.equal(oceanDay6.letters[0].id, 'zay');
  assert.equal(oceanDay6.letters[0].googleDriveFileId, '1cyTxRHP6P06JYxRF7dm8ZY3OzIgTSeD6');
  assert.equal(
    oceanDay6.letters[0].googleDrivePreviewUrl,
    'https://drive.google.com/file/d/1cyTxRHP6P06JYxRF7dm8ZY3OzIgTSeD6/preview'
  );
  assert.equal(
    oceanDay6.letters[0].googleDriveVideoUrl,
    'https://drive.google.com/file/d/1cyTxRHP6P06JYxRF7dm8ZY3OzIgTSeD6/view'
  );
  assert.equal(oceanDay6.letters[0].imageUrl, '/assets/aistudio/IMG_9027_f0d49cc9.jpeg');
  assert.ok(fs.existsSync(path.join(process.cwd(), 'public/assets/aistudio/IMG_9027_f0d49cc9.jpeg')));

  assert.equal(oceanDay6.letters[1].id, 'seen');
  assert.equal(oceanDay6.letters[1].googleDriveFileId, '1JrWZLVTPdFmDHm1cEMLIBMwxfN5i8rAi');
  assert.equal(
    oceanDay6.letters[1].googleDrivePreviewUrl,
    'https://drive.google.com/file/d/1JrWZLVTPdFmDHm1cEMLIBMwxfN5i8rAi/preview'
  );
  assert.equal(
    oceanDay6.letters[1].googleDriveVideoUrl,
    'https://drive.google.com/file/d/1JrWZLVTPdFmDHm1cEMLIBMwxfN5i8rAi/view'
  );
  assert.equal(oceanDay6.letters[1].imageUrl, '/assets/aistudio/IMG_9028_a4958fe0.jpeg');
  assert.ok(fs.existsSync(path.join(process.cwd(), 'public/assets/aistudio/IMG_9028_a4958fe0.jpeg')));

  // Verify exact Ocean Day 7 Drive IDs, preview/view URLs, order (Sheen -> Saad), and board images
  const oceanDay7 = OCEAN_NOOR_EXTENDED_DAYS[7];
  assert.equal(oceanDay7.letters[0].id, 'sheen');
  assert.equal(oceanDay7.letters[0].googleDriveFileId, '1ff6hFjFw2vNkN6Execd804XmcMc7x5-k');
  assert.equal(
    oceanDay7.letters[0].googleDrivePreviewUrl,
    'https://drive.google.com/file/d/1ff6hFjFw2vNkN6Execd804XmcMc7x5-k/preview'
  );
  assert.equal(
    oceanDay7.letters[0].googleDriveVideoUrl,
    'https://drive.google.com/file/d/1ff6hFjFw2vNkN6Execd804XmcMc7x5-k/view'
  );
  assert.equal(oceanDay7.letters[0].imageUrl, '/assets/aistudio/IMG_9038_fbd6d659.jpeg');
  assert.ok(fs.existsSync(path.join(process.cwd(), 'public/assets/aistudio/IMG_9038_fbd6d659.jpeg')));

  assert.equal(oceanDay7.letters[1].id, 'saad');
  assert.equal(oceanDay7.letters[1].googleDriveFileId, '1HA1GvYUIKOjxly2JPV-eyi5z1Zay-w3M');
  assert.equal(
    oceanDay7.letters[1].googleDrivePreviewUrl,
    'https://drive.google.com/file/d/1HA1GvYUIKOjxly2JPV-eyi5z1Zay-w3M/preview'
  );
  assert.equal(
    oceanDay7.letters[1].googleDriveVideoUrl,
    'https://drive.google.com/file/d/1HA1GvYUIKOjxly2JPV-eyi5z1Zay-w3M/view'
  );
  assert.equal(oceanDay7.letters[1].imageUrl, '/assets/aistudio/IMG_9039_a45fdc89.jpeg');
  assert.ok(fs.existsSync(path.join(process.cwd(), 'public/assets/aistudio/IMG_9039_a45fdc89.jpeg')));

  // Verify exact Ocean Day 8 Drive IDs, preview/view URLs, order (Daad -> Taa), and board images
  const oceanDay8 = OCEAN_NOOR_EXTENDED_DAYS[8];
  assert.equal(oceanDay8.letters[0].id, 'daad');
  assert.equal(oceanDay8.letters[0].googleDriveFileId, '1cACRhViTZx5gShnHByQGZ5tKjvhDoMNH');
  assert.equal(
    oceanDay8.letters[0].googleDrivePreviewUrl,
    'https://drive.google.com/file/d/1cACRhViTZx5gShnHByQGZ5tKjvhDoMNH/preview'
  );
  assert.equal(
    oceanDay8.letters[0].googleDriveVideoUrl,
    'https://drive.google.com/file/d/1cACRhViTZx5gShnHByQGZ5tKjvhDoMNH/view'
  );
  assert.equal(oceanDay8.letters[0].imageUrl, '/assets/aistudio/IMG_9045_17f66fa8.jpeg');
  assert.ok(fs.existsSync(path.join(process.cwd(), 'public/assets/aistudio/IMG_9045_17f66fa8.jpeg')));

  assert.equal(oceanDay8.letters[1].id, 'taa_emphatic');
  assert.equal(oceanDay8.letters[1].googleDriveFileId, '153_o5jvJHJZFDj6adsZfw_73bc2MkNCE');
  assert.equal(
    oceanDay8.letters[1].googleDrivePreviewUrl,
    'https://drive.google.com/file/d/153_o5jvJHJZFDj6adsZfw_73bc2MkNCE/preview'
  );
  assert.equal(
    oceanDay8.letters[1].googleDriveVideoUrl,
    'https://drive.google.com/file/d/153_o5jvJHJZFDj6adsZfw_73bc2MkNCE/view'
  );
  assert.equal(oceanDay8.letters[1].imageUrl, '/assets/aistudio/IMG_9046_b5e1a6df.jpeg');
  assert.ok(fs.existsSync(path.join(process.cwd(), 'public/assets/aistudio/IMG_9046_b5e1a6df.jpeg')));

  // Verify exact Ocean Day 9 Drive IDs, preview/view URLs, order (Zaa -> Ain), and board images
  const oceanDay9 = OCEAN_NOOR_EXTENDED_DAYS[9];
  assert.equal(oceanDay9.letters[0].id, 'zaa_emphatic');
  assert.equal(oceanDay9.letters[0].googleDriveFileId, '1ho-_ogrQftCFPcyDIoG_gngjWjptvtd6');
  assert.equal(
    oceanDay9.letters[0].googleDrivePreviewUrl,
    'https://drive.google.com/file/d/1ho-_ogrQftCFPcyDIoG_gngjWjptvtd6/preview'
  );
  assert.equal(
    oceanDay9.letters[0].googleDriveVideoUrl,
    'https://drive.google.com/file/d/1ho-_ogrQftCFPcyDIoG_gngjWjptvtd6/view'
  );
  assert.equal(oceanDay9.letters[0].imageUrl, '/assets/aistudio/IMG_9059_cbfd44d1.jpeg');
  assert.ok(fs.existsSync(path.join(process.cwd(), 'public/assets/aistudio/IMG_9059_cbfd44d1.jpeg')));

  assert.equal(oceanDay9.letters[1].id, 'ain');
  assert.equal(oceanDay9.letters[1].googleDriveFileId, '1H95ZEXG8ZvxIafTxsAX-SsMp24hmN8q5');
  assert.equal(
    oceanDay9.letters[1].googleDrivePreviewUrl,
    'https://drive.google.com/file/d/1H95ZEXG8ZvxIafTxsAX-SsMp24hmN8q5/preview'
  );
  assert.equal(
    oceanDay9.letters[1].googleDriveVideoUrl,
    'https://drive.google.com/file/d/1H95ZEXG8ZvxIafTxsAX-SsMp24hmN8q5/view'
  );
  assert.equal(oceanDay9.letters[1].imageUrl, '/assets/aistudio/IMG_9060_246b6977.jpeg');
  assert.ok(fs.existsSync(path.join(process.cwd(), 'public/assets/aistudio/IMG_9060_246b6977.jpeg')));

  // Verify exact Ocean Day 10 Drive IDs, preview/view URLs, order (Ghayn -> Faa), and board images
  const oceanDay10 = OCEAN_NOOR_EXTENDED_DAYS[10];
  assert.equal(oceanDay10.letters[0].id, 'ghayn');
  assert.equal(oceanDay10.letters[0].googleDriveFileId, '1L_3u9gplqFlXiRhCZfVFbliR4d2_Kagv');
  assert.equal(
    oceanDay10.letters[0].googleDrivePreviewUrl,
    'https://drive.google.com/file/d/1L_3u9gplqFlXiRhCZfVFbliR4d2_Kagv/preview'
  );
  assert.equal(
    oceanDay10.letters[0].googleDriveVideoUrl,
    'https://drive.google.com/file/d/1L_3u9gplqFlXiRhCZfVFbliR4d2_Kagv/view'
  );
  assert.equal(oceanDay10.letters[0].imageUrl, '/assets/aistudio/IMG_9068_f09afb9b.jpeg');
  assert.ok(fs.existsSync(path.join(process.cwd(), 'public/assets/aistudio/IMG_9068_f09afb9b.jpeg')));

  assert.equal(oceanDay10.letters[1].id, 'faa');
  assert.equal(oceanDay10.letters[1].googleDriveFileId, '1xQMbbymk0b_vUkf24nV9u2jM4UiGLP3S');
  assert.equal(
    oceanDay10.letters[1].googleDrivePreviewUrl,
    'https://drive.google.com/file/d/1xQMbbymk0b_vUkf24nV9u2jM4UiGLP3S/preview'
  );
  assert.equal(
    oceanDay10.letters[1].googleDriveVideoUrl,
    'https://drive.google.com/file/d/1xQMbbymk0b_vUkf24nV9u2jM4UiGLP3S/view'
  );
  assert.equal(oceanDay10.letters[1].imageUrl, '/assets/aistudio/IMG_9069_60dbc818.jpeg');
  assert.ok(fs.existsSync(path.join(process.cwd(), 'public/assets/aistudio/IMG_9069_60dbc818.jpeg')));

  // Ocean Day 10 is now configured; Day 11 remains invalid
  assert.equal(isYoungLearnersNoorExtendedDay('ocean', 10), true);
  assert.ok(getYoungLearnersNoorExtendedConfig('ocean', 10));
  assert.equal(isYoungLearnersNoorExtendedDay('ocean', 11), false);
  assert.equal(getYoungLearnersNoorExtendedConfig('ocean', 11), null);
  assert.equal(getYoungLearnersNoorExtendedConfig('train', 10), null);
  assert.equal(getYoungLearnersNoorExtendedConfig('fun', 10), null);

  // Honey Days 2, 6, 7, 8 never leak Ocean content, and train/fun return null
  const honeyDay2 = getYoungLearnersNoorExtendedConfig('honey', 2);
  assert.ok(honeyDay2);
  assert.ok(honeyDay2.subtitleAr.includes('فصل العسل'));
  assert.equal(honeyDay2.subtitleAr.includes('فصل المحيط'), false);
  const honeyDay6 = getYoungLearnersNoorExtendedConfig('honey', 6);
  assert.ok(honeyDay6);
  assert.equal(honeyDay6.letters[0].id, 'haa');
  assert.equal(honeyDay6.letters[0].googleDriveFileId, '1J4Rkd9J68y0P7myipmrEpUeVIeNiHWNn');
  const honeyDay7 = getYoungLearnersNoorExtendedConfig('honey', 7);
  assert.ok(honeyDay7);
  assert.equal(honeyDay7.letters[0].id, 'khaa');
  assert.equal(honeyDay7.letters[0].googleDriveFileId, '10qmQL7lmno1Cdo2-_LjS7MjTJqvxP0Vy');
  const honeyDay8 = getYoungLearnersNoorExtendedConfig('honey', 8);
  assert.ok(honeyDay8);
  assert.equal(honeyDay8.letters[0].id, 'dal');
  assert.equal(honeyDay8.letters[0].googleDriveFileId, '1MiRPntOtw8F3pJcAMv0AARz00vz8Radu');
  assert.equal(getYoungLearnersNoorExtendedConfig('train', 8), null);
  assert.equal(getYoungLearnersNoorExtendedConfig('fun', 8), null);
  assert.equal(getYoungLearnersNoorExtendedConfig('train', 7), null);
  assert.equal(getYoungLearnersNoorExtendedConfig('fun', 7), null);
  assert.equal(getYoungLearnersNoorExtendedConfig('train', 6), null);
  assert.equal(getYoungLearnersNoorExtendedConfig('fun', 6), null);
  assert.equal(getYoungLearnersNoorExtendedConfig('train', 2), null);
  assert.equal(getYoungLearnersNoorExtendedConfig('fun', 2), null);
});

test('YoungLearnersNoorLessonView SSR renders video slide first, external link, confirm button, and classroom day strip', () => {
  const honeyHtml = renderToStaticMarkup(
    React.createElement(YoungLearnersNoorLessonView, {
      student: makeStudent('honey', 2),
      dayIndex: 2,
      academySettings: openAllSettings,
      academySettingsLoaded: true,
      academySettingsError: null,
      onSelectDay: () => undefined,
      onClose: () => undefined,
    })
  );
  assert.ok(honeyHtml.includes('data-testid="young-learners-noor-lesson-view"'));
  assert.ok(honeyHtml.includes('data-noor-classroom="honey"'));
  assert.ok(honeyHtml.includes('1HaE8MVYsNVob8sbGRzSKdS0z1C5iqxQA/preview'));
  assert.ok(honeyHtml.includes('data-noor-confirm-video="baa"'));
  assert.ok(honeyHtml.includes('data-noor-external-video="baa"'));
  assert.ok(honeyHtml.includes('data-testid="young-noor-day-selector"'));
  for (let d = 1; d <= 10; d++) {
    assert.ok(honeyHtml.includes(`data-noor-day-tab="${d}"`));
  }

  const oceanHtml = renderToStaticMarkup(
    React.createElement(YoungLearnersNoorLessonView, {
      student: makeStudent('ocean', 2),
      dayIndex: 2,
      academySettings: openAllSettings,
      academySettingsLoaded: true,
      academySettingsError: null,
      onSelectDay: () => undefined,
      onClose: () => undefined,
    })
  );
  assert.ok(oceanHtml.includes('data-noor-classroom="ocean"'));
  assert.ok(oceanHtml.includes('17HczoIfe3BPQZUX0CvOrsaDgywN5r2BK/preview'));
  assert.ok(oceanHtml.includes('data-noor-confirm-video="taa"'));
  assert.ok(oceanHtml.includes('الانتقال إلى فيديو الثاء'));
  for (let d = 1; d <= 10; d++) {
    assert.ok(oceanHtml.includes(`data-noor-day-tab="${d}"`));
  }
  assert.equal(oceanHtml.includes('data-noor-day-tab="11"'), false);

  // Verify Ocean Day 6 renders Zay first with transition to Seen in BOTH student & supervisor preview
  for (const isSupervisorPreview of [false, true]) {
    const oceanDay6Html = renderToStaticMarkup(
      React.createElement(YoungLearnersNoorLessonView, {
        student: makeStudent('ocean', 6),
        dayIndex: 6,
        isSupervisorPreview,
        academySettings: openAllSettings,
        academySettingsLoaded: true,
        academySettingsError: null,
        onSelectDay: () => undefined,
        onClose: () => undefined,
      })
    );
    assert.ok(oceanDay6Html.includes('data-noor-classroom="ocean"'));
    assert.ok(oceanDay6Html.includes('1cyTxRHP6P06JYxRF7dm8ZY3OzIgTSeD6/preview'));
    assert.ok(oceanDay6Html.includes('1cyTxRHP6P06JYxRF7dm8ZY3OzIgTSeD6/view'));
    assert.ok(oceanDay6Html.includes('data-noor-confirm-video="zay"'));
    assert.ok(oceanDay6Html.includes('data-noor-external-video="zay"'));
    assert.ok(oceanDay6Html.includes('الانتقال إلى فيديو السين'));
    assert.equal(oceanDay6Html.includes('1J4Rkd9J68y0P7myipmrEpUeVIeNiHWNn'), false, 'Ocean Day 6 must NOT leak Honey Day 6 Haa video');
  }

  // Verify Ocean Day 7 renders Sheen first with transition to Saad in BOTH student & supervisor preview
  for (const isSupervisorPreview of [false, true]) {
    const oceanDay7Html = renderToStaticMarkup(
      React.createElement(YoungLearnersNoorLessonView, {
        student: makeStudent('ocean', 7),
        dayIndex: 7,
        isSupervisorPreview,
        academySettings: openAllSettings,
        academySettingsLoaded: true,
        academySettingsError: null,
        onSelectDay: () => undefined,
        onClose: () => undefined,
      })
    );
    assert.ok(oceanDay7Html.includes('data-noor-classroom="ocean"'));
    assert.ok(oceanDay7Html.includes('1ff6hFjFw2vNkN6Execd804XmcMc7x5-k/preview'));
    assert.ok(oceanDay7Html.includes('1ff6hFjFw2vNkN6Execd804XmcMc7x5-k/view'));
    assert.ok(oceanDay7Html.includes('data-noor-confirm-video="sheen"'));
    assert.ok(oceanDay7Html.includes('data-noor-external-video="sheen"'));
    assert.ok(oceanDay7Html.includes('الانتقال إلى فيديو الصاد'));
    assert.equal(oceanDay7Html.includes('10qmQL7lmno1Cdo2-_LjS7MjTJqvxP0Vy'), false, 'Ocean Day 7 must NOT leak Honey Day 7 Khaa video');
  }

  // Verify Ocean Day 8 renders Daad first with transition to Taa in BOTH student & supervisor preview
  for (const isSupervisorPreview of [false, true]) {
    const oceanDay8Html = renderToStaticMarkup(
      React.createElement(YoungLearnersNoorLessonView, {
        student: makeStudent('ocean', 8),
        dayIndex: 8,
        isSupervisorPreview,
        academySettings: openAllSettings,
        academySettingsLoaded: true,
        academySettingsError: null,
        onSelectDay: () => undefined,
        onClose: () => undefined,
      })
    );
    assert.ok(oceanDay8Html.includes('data-noor-classroom="ocean"'));
    assert.ok(oceanDay8Html.includes('1cACRhViTZx5gShnHByQGZ5tKjvhDoMNH/preview'));
    assert.ok(oceanDay8Html.includes('1cACRhViTZx5gShnHByQGZ5tKjvhDoMNH/view'));
    assert.ok(oceanDay8Html.includes('data-noor-confirm-video="daad"'));
    assert.ok(oceanDay8Html.includes('data-noor-external-video="daad"'));
    assert.ok(oceanDay8Html.includes('الانتقال إلى فيديو الطاء'));
    assert.equal(oceanDay8Html.includes('1MiRPntOtw8F3pJcAMv0AARz00vz8Radu'), false, 'Ocean Day 8 must NOT leak Honey Day 8 Dal video');
  }

  // Verify Ocean Day 9 renders Zaa first with transition to Ain in BOTH student & supervisor preview
  for (const isSupervisorPreview of [false, true]) {
    const oceanDay9Html = renderToStaticMarkup(
      React.createElement(YoungLearnersNoorLessonView, {
        student: makeStudent('ocean', 9),
        dayIndex: 9,
        isSupervisorPreview,
        academySettings: openAllSettings,
        academySettingsLoaded: true,
        academySettingsError: null,
        onSelectDay: () => undefined,
        onClose: () => undefined,
      })
    );
    assert.ok(oceanDay9Html.includes('data-noor-classroom="ocean"'));
    assert.ok(oceanDay9Html.includes('1ho-_ogrQftCFPcyDIoG_gngjWjptvtd6/preview'));
    assert.ok(oceanDay9Html.includes('1ho-_ogrQftCFPcyDIoG_gngjWjptvtd6/view'));
    assert.ok(oceanDay9Html.includes('data-noor-confirm-video="zaa_emphatic"'));
    assert.ok(oceanDay9Html.includes('data-noor-external-video="zaa_emphatic"'));
    assert.ok(oceanDay9Html.includes('الانتقال إلى فيديو العين'));
    assert.equal(oceanDay9Html.includes('1XV7-41xbCmUeyQz9uk0BjYGDJ_xVvYyL'), false, 'Ocean Day 9 must NOT leak Honey Day 9 Dhal video');
  }

  // Verify Ocean Day 10 renders Ghayn first with transition to Faa in BOTH student & supervisor preview
  for (const isSupervisorPreview of [false, true]) {
    const oceanDay10Html = renderToStaticMarkup(
      React.createElement(YoungLearnersNoorLessonView, {
        student: makeStudent('ocean', 10),
        dayIndex: 10,
        isSupervisorPreview,
        academySettings: openAllSettings,
        academySettingsLoaded: true,
        academySettingsError: null,
        onSelectDay: () => undefined,
        onClose: () => undefined,
      })
    );
    assert.ok(oceanDay10Html.includes('data-noor-classroom="ocean"'));
    assert.ok(oceanDay10Html.includes('1L_3u9gplqFlXiRhCZfVFbliR4d2_Kagv/preview'));
    assert.ok(oceanDay10Html.includes('1L_3u9gplqFlXiRhCZfVFbliR4d2_Kagv/view'));
    assert.ok(oceanDay10Html.includes('data-noor-confirm-video="ghayn"'));
    assert.ok(oceanDay10Html.includes('data-noor-external-video="ghayn"'));
    assert.ok(oceanDay10Html.includes('الانتقال إلى فيديو الفاء'));
    assert.equal(oceanDay10Html.includes('13MmIzL4MGk43BT2Cn61Ggz2lPYHRUXoy'), false, 'Ocean Day 10 must NOT leak Honey Day 10 Raa video');
    assert.equal(oceanDay10Html.includes('noor_kubra_day10'), false, 'Ocean Day 10 must NOT leak Noor Kubra Day 10 WAV');
  }

  // Verify corrected Thaa video URL is rendered in Honey Day 4 and wired in Ocean Day 2
  const honeyDay4Html = renderToStaticMarkup(
    React.createElement(YoungLearnersNoorLessonView, {
      student: makeStudent('honey', 4),
      dayIndex: 4,
      academySettings: openAllSettings,
      academySettingsLoaded: true,
      academySettingsError: null,
      onSelectDay: () => undefined,
      onClose: () => undefined,
    })
  );
  assert.ok(honeyDay4Html.includes('1L5HMTr8PGR7x2sX5sOVh87Yzn6EcUj2W/preview'));
  assert.ok(honeyDay4Html.includes('data-noor-confirm-video="thaa"'));
  assert.ok(honeyDay4Html.includes('data-noor-external-video="thaa"'));
  assert.equal(
    OCEAN_NOOR_EXTENDED_DAYS[2].letters[1].googleDrivePreviewUrl,
    'https://drive.google.com/file/d/1L5HMTr8PGR7x2sX5sOVh87Yzn6EcUj2W/preview'
  );
});

test('Backend tasks-submit-manual validates young_learners_letters_v1 strictly and requires saved recording', async () => {
  const { db, docs } = createFakeAdminDb({
    'academySettings/academy': { openedDays: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
    'users/u_honey': { role: 'student', active: true, studentId: '1001', classroomId: 'honey' },
    'students/1001': { id: '1001', authUid: 'u_honey', name: 'سارة', classroomId: 'honey', stars: 0, badges: [], currentDay: 2 },
    'users/u_ocean': { role: 'student', active: true, studentId: '2001', classroomId: 'ocean' },
    'students/2001': { id: '2001', authUid: 'u_ocean', name: 'نور', classroomId: 'ocean', stars: 0, badges: [], currentDay: 2 },
    'submissions/1001_2_noor': {
      studentId: '1001',
      authUid: 'u_honey',
      classroomId: 'honey',
      day: 2,
      subjectId: 'noor',
      status: 'not_started',
      recordingMeta: {
        bucket: 'recordings',
        storagePath: 'classrooms/honey/students/1001/days/day_2/subjects/noor/audio.webm',
        mimeType: 'audio/webm',
        sizeBytes: 12345,
        durationSec: 12,
        sha256: 'a'.repeat(64),
        uploadedAt: '2026-12-20T00:00:00.000Z',
        uploadedByRole: 'student',
        uploadedByUid: 'u_honey',
      },
    },
  });

  const makeHandler = (uid: string, studentId: string, classroomId: ClassroomId) =>
    createTasksSubmitManualHandler({
      verifyBearerToken: (async () => ({ uid, role: 'student', studentId, classroomId })) as never,
      getAdminDb: () => db as never,
    });

  // Honey Day 1 rejected for extended mode (Day 1 stays untouched)
  const day1Res = await makeHandler('u_honey', '1001', 'honey')(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        day: 1,
        subjectId: 'noor',
        submission: { confirmedComplete: true, mode: 'young_learners_letters_v1' },
      }),
    })
  );
  assert.equal(day1Res.status, 400);

  // Ocean Day 11 rejected (out of range)
  const oceanDay11Res = await makeHandler('u_ocean', '2001', 'ocean')(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        day: 11,
        subjectId: 'noor',
        submission: { confirmedComplete: true, mode: 'young_learners_letters_v1' },
      }),
    })
  );
  assert.equal(oceanDay11Res.status, 400);

  // Ocean Day 10 without recording rejected (requires saved recording)
  const oceanDay10NoRecRes = await makeHandler('u_ocean', '2001', 'ocean')(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        day: 10,
        subjectId: 'noor',
        submission: { confirmedComplete: true, mode: 'young_learners_letters_v1' },
      }),
    })
  );
  assert.equal(oceanDay10NoRecRes.status, 400);

  // Ocean Day 9 without recording rejected (requires saved recording)
  const oceanDay9Res = await makeHandler('u_ocean', '2001', 'ocean')(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        day: 9,
        subjectId: 'noor',
        submission: { confirmedComplete: true, mode: 'young_learners_letters_v1' },
      }),
    })
  );
  assert.equal(oceanDay9Res.status, 400);

  // Ocean Day 8 without recording rejected (requires saved recording)
  const oceanDay8NoRecRes = await makeHandler('u_ocean', '2001', 'ocean')(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        day: 8,
        subjectId: 'noor',
        submission: { confirmedComplete: true, mode: 'young_learners_letters_v1' },
      }),
    })
  );
  assert.equal(oceanDay8NoRecRes.status, 400);

  // Ocean Day 7 without recording rejected (requires saved recording)
  const oceanDay7NoRecRes = await makeHandler('u_ocean', '2001', 'ocean')(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        day: 7,
        subjectId: 'noor',
        submission: { confirmedComplete: true, mode: 'young_learners_letters_v1' },
      }),
    })
  );
  assert.equal(oceanDay7NoRecRes.status, 400);

  // Ocean Day 6 without recording rejected (requires saved recording)
  const oceanDay6NoRecRes = await makeHandler('u_ocean', '2001', 'ocean')(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        day: 6,
        subjectId: 'noor',
        submission: { confirmedComplete: true, mode: 'young_learners_letters_v1' },
      }),
    })
  );
  assert.equal(oceanDay6NoRecRes.status, 400);

  // Ocean Day 2 without recording rejected
  const oceanNoRecRes = await makeHandler('u_ocean', '2001', 'ocean')(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        day: 2,
        subjectId: 'noor',
        submission: { confirmedComplete: true, mode: 'young_learners_letters_v1' },
      }),
    })
  );
  assert.equal(oceanNoRecRes.status, 400);

  // Honey Day 2 WITH valid recording accepted & pending_review
  const honeyOkRes = await makeHandler('u_honey', '1001', 'honey')(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        day: 2,
        subjectId: 'noor',
        submission: { confirmedComplete: true, mode: 'young_learners_letters_v1' },
      }),
    })
  );
  assert.equal(honeyOkRes.status, 200);
  const honeyJson = (await honeyOkRes.json()) as Record<string, unknown>;
  assert.equal(honeyJson.submitted, true);
  assert.equal(honeyJson.status, 'pending_review');
  assert.equal(docs.get('submissions/1001_2_noor')?.status, 'pending_review');
});
