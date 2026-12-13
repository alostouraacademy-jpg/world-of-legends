import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  CLASSROOM_LIST,
  TEN_DAY_CURRICULUM,
  getStaffForAssignment,
} from '../src/data/academyData.ts';
import {
  getAudioCatalogEntry,
  getAudioCatalogStats,
} from '../src/data/audioCatalog.ts';

test('audioCatalog links Week 1 & Week 2 Quran entries to existing public .m4a files', () => {
  const week1 = getAudioCatalogEntry('minshawi_baqarah_285');
  const week2 = getAudioCatalogEntry('minshawi_baqarah_286');

  assert.ok(week1, 'minshawi_baqarah_285 entry must exist');
  assert.ok(week2, 'minshawi_baqarah_286 entry must exist');

  assert.equal(week1.format, 'm4a');
  assert.equal(week1.availability, 'available');
  assert.equal(week1.runtimeFallback, 'none');
  assert.equal(week1.expectedPath, 'assets/aistudio/______________eaef6305.m4a');
  assert.deepEqual(week1.dayRange, [1, 5]);

  assert.equal(week2.format, 'm4a');
  assert.equal(week2.availability, 'available');
  assert.equal(week2.runtimeFallback, 'none');
  assert.equal(
    week2.expectedPath,
    'assets/aistudio/quran_week2_compressed_7263fd2b.m4a'
  );
  assert.deepEqual(week2.dayRange, [6, 10]);

  const week1DiskPath = path.resolve(process.cwd(), 'public', week1.expectedPath);
  const week2DiskPath = path.resolve(process.cwd(), 'public', week2.expectedPath);

  assert.equal(fs.existsSync(week1DiskPath), true);
  assert.equal(fs.existsSync(week2DiskPath), true);
  assert.ok(fs.statSync(week1DiskPath).size > 1_000_000);
  assert.ok(fs.statSync(week2DiskPath).size > 1_000_000);

  const stats = getAudioCatalogStats();
  assert.deepEqual(stats.quran, { total: 2, available: 2, missing: 0 });
});

test('All 10 days & all 4 classrooms use the approved Quran distribution and assign teacher_sara_h', () => {
  assert.equal(TEN_DAY_CURRICULUM.length, 10);

  for (const dayItem of TEN_DAY_CURRICULUM) {
    assert.equal(dayItem.quran.surahId, '2');
    assert.equal(dayItem.quran.surahName, 'سورة البقرة');
    if (dayItem.day <= 5) {
      assert.equal(dayItem.quran.audioSlotKey, 'minshawi_baqarah_285');
      assert.equal(dayItem.quran.ayahRange, 'الآية ٢٨٥');
    } else {
      assert.equal(dayItem.quran.audioSlotKey, 'minshawi_baqarah_286');
      assert.equal(dayItem.quran.ayahRange, 'الآية ٢٨٦');
    }
  }

  for (const cls of CLASSROOM_LIST) {
    const teacher = getStaffForAssignment(cls.id, 'quran');
    assert.ok(teacher, `Quran teacher must be assigned for ${cls.id}`);
    assert.equal(teacher.id, 'teacher_sara_h');
    assert.equal(teacher.name, 'أ. سارة الحامد');
  }
});

test('audioService plays Week 1/2 slots, supports Repeat/Loop toggle, and stops cleanly', async () => {
  class MockHtmlAudio {
    public src: string;
    public preload = '';
    public volume = 1;
    public loop = false;
    public currentTime = 0;
    public paused = true;
    public playCalls = 0;
    public pauseCalls = 0;
    public attributes: Record<string, string> = {};
    public onended: (() => void) | null = null;
    public onerror: (() => void) | null = null;

    constructor(url: string) {
      this.src = url;
      createdAudios.push(this);
    }

    setAttribute(name: string, val: string) {
      this.attributes[name] = val;
    }

    removeAttribute(name: string) {
      delete this.attributes[name];
      if (name === 'src') {
        this.src = '';
      }
    }

    play() {
      this.paused = false;
      this.playCalls++;
      return Promise.resolve();
    }

    pause() {
      this.paused = true;
      this.pauseCalls++;
    }

    load() {}
  }

  const createdAudios: MockHtmlAudio[] = [];
  const prevAudio = (globalThis as Record<string, unknown>).Audio;
  (globalThis as Record<string, unknown>).Audio = MockHtmlAudio;

  try {
    const { QURAN_AUDIO_SLOTS, audioService } = await import(
      '../src/services/audioService.ts'
    );

    assert.equal(
      QURAN_AUDIO_SLOTS.minshawi_baqarah_285,
      '/assets/aistudio/______________eaef6305.m4a'
    );
    assert.equal(
      QURAN_AUDIO_SLOTS.minshawi_baqarah_286,
      '/assets/aistudio/quran_week2_compressed_7263fd2b.m4a'
    );

    // 1. Play Week 1 without loop -> completes cleanly on ended
    let completedCount = 0;
    const status1 = audioService.playCalmQuran(
      'minshawi_baqarah_285',
      ['آية ٢٨٥'],
      undefined,
      () => {
        completedCount++;
      },
      undefined,
      { loop: false }
    );

    assert.equal(status1.state, 'playing');
    assert.equal(status1.loop, false);
    const audio1 = createdAudios[0];
    assert.equal(audio1.src, '/assets/aistudio/______________eaef6305.m4a');
    assert.equal(audio1.loop, false);
    assert.equal(audio1.playCalls, 1);

    audio1.onended?.();
    assert.equal(completedCount, 1);
    assert.equal(audioService.getQuranStatus().state, 'idle');

    // 2. Play Week 2 with loop enabled -> toggles and replays if onended fires
    let week2Completed = 0;
    const status2 = audioService.playCalmQuran(
      'minshawi_baqarah_286',
      ['آية ٢٨٦'],
      undefined,
      () => {
        week2Completed++;
      },
      undefined,
      { loop: true }
    );

    assert.equal(status2.state, 'playing');
    assert.equal(status2.loop, true);
    const audio2 = createdAudios[1];
    assert.equal(
      audio2.src,
      '/assets/aistudio/quran_week2_compressed_7263fd2b.m4a'
    );
    assert.equal(audio2.loop, true);
    assert.equal(audio2.playCalls, 1);

    // Simulate ended event fallback -> should rewind and replay, NOT complete
    audio2.currentTime = 42;
    audio2.onended?.();
    assert.equal(audio2.currentTime, 0);
    assert.equal(audio2.playCalls, 2);
    assert.equal(week2Completed, 0);
    assert.equal(audioService.getQuranStatus().state, 'playing');

    // Live toggle loop off, then stopQuran() cleans up
    audioService.setQuranLoop(false);
    assert.equal(audio2.loop, false);
    assert.equal(audioService.getQuranLoop(), false);

    audioService.setQuranLoop(true);
    assert.equal(audio2.loop, true);

    audioService.stopQuran();
    assert.equal(audio2.loop, false);
    assert.equal(audio2.paused, true);
    assert.equal(audioService.getQuranStatus().state, 'idle');
  } finally {
    if (prevAudio === undefined) {
      delete (globalThis as Record<string, unknown>).Audio;
    } else {
      (globalThis as Record<string, unknown>).Audio = prevAudio;
    }
  }
});
