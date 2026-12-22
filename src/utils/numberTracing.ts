export interface NumberTracePoint {
  x: number; // Normalized 0..100
  y: number; // Normalized 0..100
}

export type TraceableDigit =
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10';

export interface NumberTraceTemplate {
  digit: TraceableDigit;
  arabicNumeral: string;
  strokes: readonly (readonly NumberTracePoint[])[];
}

export interface NumberTracingEvaluation {
  passed: boolean;
  reasonCode:
    | 'passed'
    | 'too_short'
    | 'too_much_scribble'
    | 'incomplete_coverage'
    | 'missing_stroke'
    | 'off_path'
    | 'unsupported_digit';
  messageAr: string;
  metrics: {
    coverageRatio: number;
    minStrokeCoverage: number;
    onPathRatio: number;
    userLength: number;
    canonicalLength: number;
  };
}

const ARABIC_DIGIT_MAP: Record<string, TraceableDigit> = {
  '1': '1',
  '١': '1',
  '2': '2',
  '٢': '2',
  '3': '3',
  '٣': '3',
  '4': '4',
  '٤': '4',
  '5': '5',
  '٥': '5',
  '6': '6',
  '٦': '6',
  '7': '7',
  '٧': '7',
  '8': '8',
  '٨': '8',
  '9': '9',
  '٩': '9',
  '10': '10',
  '١٠': '10',
};

export function normalizeTraceDigit(
  value: number | string
): TraceableDigit | null {
  const key = String(value).trim();
  return ARABIC_DIGIT_MAP[key] ?? null;
}

export const NUMBER_TRACE_TEMPLATES: Readonly<
  Record<TraceableDigit, NumberTraceTemplate>
> = {
  '1': {
    digit: '1',
    arabicNumeral: '١',
    strokes: [
      [
        { x: 50, y: 14 },
        { x: 50, y: 86 },
      ],
    ],
  },
  '2': {
    digit: '2',
    arabicNumeral: '٢',
    strokes: [
      [
        { x: 28, y: 32 },
        { x: 38, y: 16 },
        { x: 56, y: 14 },
        { x: 70, y: 24 },
        { x: 70, y: 40 },
        { x: 52, y: 58 },
        { x: 28, y: 84 },
        { x: 74, y: 84 },
      ],
    ],
  },
  '3': {
    digit: '3',
    arabicNumeral: '٣',
    strokes: [
      [
        { x: 30, y: 24 },
        { x: 46, y: 14 },
        { x: 64, y: 18 },
        { x: 70, y: 32 },
        { x: 58, y: 46 },
        { x: 42, y: 48 },
        { x: 60, y: 52 },
        { x: 74, y: 66 },
        { x: 68, y: 82 },
        { x: 48, y: 86 },
        { x: 30, y: 76 },
      ],
    ],
  },
  '4': {
    digit: '4',
    arabicNumeral: '٤',
    strokes: [
      [
        { x: 58, y: 14 },
        { x: 24, y: 62 },
        { x: 78, y: 62 },
      ],
      [
        { x: 60, y: 14 },
        { x: 60, y: 86 },
      ],
    ],
  },
  '5': {
    digit: '5',
    arabicNumeral: '٥',
    strokes: [
      [
        { x: 34, y: 16 },
        { x: 32, y: 44 },
        { x: 54, y: 42 },
        { x: 72, y: 52 },
        { x: 72, y: 72 },
        { x: 56, y: 86 },
        { x: 32, y: 80 },
      ],
      [
        { x: 34, y: 16 },
        { x: 70, y: 16 },
      ],
    ],
  },
  '6': {
    digit: '6',
    arabicNumeral: '٦',
    strokes: [
      [
        { x: 64, y: 18 },
        { x: 46, y: 14 },
        { x: 30, y: 28 },
        { x: 26, y: 56 },
        { x: 34, y: 80 },
        { x: 54, y: 86 },
        { x: 70, y: 74 },
        { x: 68, y: 54 },
        { x: 50, y: 46 },
        { x: 28, y: 56 },
      ],
    ],
  },
  '7': {
    digit: '7',
    arabicNumeral: '٧',
    strokes: [
      [
        { x: 26, y: 16 },
        { x: 74, y: 16 },
        { x: 40, y: 86 },
      ],
    ],
  },
  '8': {
    digit: '8',
    arabicNumeral: '٨',
    strokes: [
      [
        { x: 50, y: 48 },
        { x: 34, y: 38 },
        { x: 32, y: 22 },
        { x: 50, y: 14 },
        { x: 68, y: 22 },
        { x: 66, y: 38 },
        { x: 50, y: 48 },
        { x: 30, y: 60 },
        { x: 30, y: 78 },
        { x: 50, y: 86 },
        { x: 70, y: 78 },
        { x: 70, y: 60 },
        { x: 50, y: 48 },
      ],
    ],
  },
  '9': {
    digit: '9',
    arabicNumeral: '٩',
    strokes: [
      [
        { x: 70, y: 34 },
        { x: 54, y: 14 },
        { x: 32, y: 20 },
        { x: 28, y: 38 },
        { x: 40, y: 52 },
        { x: 62, y: 48 },
        { x: 70, y: 34 },
        { x: 66, y: 68 },
        { x: 52, y: 84 },
        { x: 34, y: 82 },
      ],
    ],
  },
  '10': {
    digit: '10',
    arabicNumeral: '١٠',
    strokes: [
      [
        { x: 26, y: 16 },
        { x: 26, y: 84 },
      ],
      [
        { x: 64, y: 16 },
        { x: 48, y: 24 },
        { x: 44, y: 50 },
        { x: 48, y: 76 },
        { x: 64, y: 84 },
        { x: 80, y: 76 },
        { x: 84, y: 50 },
        { x: 80, y: 24 },
        { x: 64, y: 16 },
      ],
    ],
  },
};

function dist(a: NumberTracePoint, b: NumberTracePoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function polylineLength(points: readonly NumberTracePoint[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += dist(points[i - 1], points[i]);
  }
  return len;
}

export function resamplePolyline(
  points: readonly NumberTracePoint[],
  step = 4
): NumberTracePoint[] {
  if (points.length === 0) return [];
  if (points.length === 1) return [{ ...points[0] }];

  const out: NumberTracePoint[] = [{ ...points[0] }];
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const segLen = dist(prev, curr);
    if (segLen < 0.001) continue;
    const count = Math.max(1, Math.ceil(segLen / step));
    for (let s = 1; s <= count; s++) {
      const t = s / count;
      out.push({
        x: prev.x + (curr.x - prev.x) * t,
        y: prev.y + (curr.y - prev.y) * t,
      });
    }
  }
  return out;
}

export function getNumberTraceTemplate(
  target: number | string
): NumberTraceTemplate | undefined {
  const digit = normalizeTraceDigit(target);
  return digit ? NUMBER_TRACE_TEMPLATES[digit] : undefined;
}

/**
 * Evaluates whether a child's finger/mouse strokes follow the target number (1..10):
 * checks stroke coverage across ALL strokes, on-path proximity, and realistic length.
 * Rejects taps, wrong lines, incomplete multi-stroke digits, and full-canvas scribbles.
 */
export function evaluateNumberTracing(
  target: number | string,
  userStrokes: readonly (readonly NumberTracePoint[])[]
): NumberTracingEvaluation {
  const template = getNumberTraceTemplate(target);
  if (!template) {
    return {
      passed: false,
      reasonCode: 'unsupported_digit',
      messageAr: 'الرقم غير مدعوم في لوحة التتبع.',
      metrics: {
        coverageRatio: 0,
        minStrokeCoverage: 0,
        onPathRatio: 0,
        userLength: 0,
        canonicalLength: 0,
      },
    };
  }

  const canonicalStrokeSamples = template.strokes.map((s) =>
    resamplePolyline(s, 4)
  );
  const allCanonicalPoints = canonicalStrokeSamples.flat();
  const canonicalLength = template.strokes.reduce(
    (sum, s) => sum + polylineLength(s),
    0
  );

  const validUserStrokes = userStrokes.filter((s) => s.length >= 2);
  const userSamples = validUserStrokes.flatMap((s) => resamplePolyline(s, 3));
  const userLength = validUserStrokes.reduce(
    (sum, s) => sum + polylineLength(s),
    0
  );

  if (userSamples.length < 8 || userLength < canonicalLength * 0.55) {
    return {
      passed: false,
      reasonCode: 'too_short',
      messageAr: 'محاولة جميلة! لكن الخط قصير جدًا — تتبّع الرقم كاملًا فوق النقاط.',
      metrics: {
        coverageRatio: 0,
        minStrokeCoverage: 0,
        onPathRatio: 0,
        userLength,
        canonicalLength,
      },
    };
  }

  if (userLength > canonicalLength * 3.1) {
    return {
      passed: false,
      reasonCode: 'too_much_scribble',
      messageAr: 'امسح اللوحة وتتبّع خط الرقم بهدوء دون شخبطة زائدة.',
      metrics: {
        coverageRatio: 0,
        minStrokeCoverage: 0,
        onPathRatio: 0,
        userLength,
        canonicalLength,
      },
    };
  }

  const guideTolerance = 10;
  const pathTolerance = 11;

  let coveredTotal = 0;
  let minStrokeCoverage = 1;

  for (const strokePts of canonicalStrokeSamples) {
    let coveredInStroke = 0;
    for (const targetPt of strokePts) {
      let minD = Infinity;
      for (const uPt of userSamples) {
        const d = dist(targetPt, uPt);
        if (d < minD) minD = d;
        if (minD <= guideTolerance) break;
      }
      if (minD <= guideTolerance) {
        coveredInStroke++;
        coveredTotal++;
      }
    }
    const strokeRatio =
      strokePts.length > 0 ? coveredInStroke / strokePts.length : 1;
    if (strokeRatio < minStrokeCoverage) {
      minStrokeCoverage = strokeRatio;
    }
  }

  const coverageRatio =
    allCanonicalPoints.length > 0
      ? coveredTotal / allCanonicalPoints.length
      : 0;

  let onPathCount = 0;
  for (const uPt of userSamples) {
    let minD = Infinity;
    for (const targetPt of allCanonicalPoints) {
      const d = dist(uPt, targetPt);
      if (d < minD) minD = d;
      if (minD <= pathTolerance) break;
    }
    if (minD <= pathTolerance) {
      onPathCount++;
    }
  }
  const onPathRatio =
    userSamples.length > 0 ? onPathCount / userSamples.length : 0;

  const metrics = {
    coverageRatio,
    minStrokeCoverage,
    onPathRatio,
    userLength,
    canonicalLength,
  };

  if (onPathRatio < 0.65) {
    return {
      passed: false,
      reasonCode: 'off_path',
      messageAr:
        'اقترب من الخط المنقط للرقم وامسح اللوحة لتجربة التتبع من جديد.',
      metrics,
    };
  }

  if (minStrokeCoverage < 0.65) {
    return {
      passed: false,
      reasonCode: 'missing_stroke',
      messageAr: 'تأكد من كتابة كل خطوط الرقم دون ترك جزء ناقص.',
      metrics,
    };
  }

  if (coverageRatio < 0.72) {
    return {
      passed: false,
      reasonCode: 'incomplete_coverage',
      messageAr: 'أكمل تتبّع بقية نقاط الرقم حتى يظهر شكله الصحيح!',
      metrics,
    };
  }

  return {
    passed: true,
    reasonCode: 'passed',
    messageAr: `أحسنت يا بطل! كتبت الرقم (${template.digit} / ${template.arabicNumeral}) بإتقان.`,
    metrics,
  };
}
