export interface TracePoint {
  x: number; // Normalized 0..100
  y: number; // Normalized 0..100
}

export interface LetterTraceTemplate {
  char: string;
  caseKind: 'capital' | 'small';
  strokes: readonly (readonly TracePoint[])[];
}

export interface LetterTracingEvaluation {
  passed: boolean;
  reasonCode:
    | 'passed'
    | 'too_short'
    | 'too_much_scribble'
    | 'incomplete_coverage'
    | 'missing_stroke'
    | 'off_path'
    | 'unsupported_char';
  messageAr: string;
  metrics: {
    coverageRatio: number;
    minStrokeCoverage: number;
    onPathRatio: number;
    userLength: number;
    canonicalLength: number;
  };
}

export const LETTER_TRACE_TEMPLATES: Readonly<Record<string, LetterTraceTemplate>> = {
  A: {
    char: 'A',
    caseKind: 'capital',
    strokes: [
      [
        { x: 50, y: 14 },
        { x: 22, y: 86 },
      ],
      [
        { x: 50, y: 14 },
        { x: 78, y: 86 },
      ],
      [
        { x: 32, y: 58 },
        { x: 68, y: 58 },
      ],
    ],
  },
  a: {
    char: 'a',
    caseKind: 'small',
    strokes: [
      [
        { x: 66, y: 46 },
        { x: 52, y: 38 },
        { x: 34, y: 44 },
        { x: 28, y: 62 },
        { x: 36, y: 80 },
        { x: 54, y: 84 },
        { x: 68, y: 72 },
      ],
      [
        { x: 68, y: 38 },
        { x: 68, y: 86 },
      ],
    ],
  },
  B: {
    char: 'B',
    caseKind: 'capital',
    strokes: [
      [
        { x: 28, y: 14 },
        { x: 28, y: 86 },
      ],
      [
        { x: 28, y: 14 },
        { x: 58, y: 14 },
        { x: 72, y: 26 },
        { x: 68, y: 40 },
        { x: 56, y: 48 },
        { x: 28, y: 48 },
      ],
      [
        { x: 28, y: 48 },
        { x: 60, y: 48 },
        { x: 76, y: 62 },
        { x: 72, y: 78 },
        { x: 56, y: 86 },
        { x: 28, y: 86 },
      ],
    ],
  },
  b: {
    char: 'b',
    caseKind: 'small',
    strokes: [
      [
        { x: 32, y: 14 },
        { x: 32, y: 86 },
      ],
      [
        { x: 32, y: 54 },
        { x: 48, y: 40 },
        { x: 68, y: 48 },
        { x: 72, y: 66 },
        { x: 62, y: 82 },
        { x: 44, y: 86 },
        { x: 32, y: 76 },
      ],
    ],
  },
  C: {
    char: 'C',
    caseKind: 'capital',
    strokes: [
      [
        { x: 74, y: 26 },
        { x: 58, y: 14 },
        { x: 36, y: 20 },
        { x: 24, y: 42 },
        { x: 24, y: 60 },
        { x: 36, y: 80 },
        { x: 58, y: 86 },
        { x: 74, y: 74 },
      ],
    ],
  },
  c: {
    char: 'c',
    caseKind: 'small',
    strokes: [
      [
        { x: 70, y: 44 },
        { x: 54, y: 36 },
        { x: 36, y: 44 },
        { x: 28, y: 62 },
        { x: 36, y: 78 },
        { x: 54, y: 86 },
        { x: 70, y: 76 },
      ],
    ],
  },
  D: {
    char: 'D',
    caseKind: 'capital',
    strokes: [
      [
        { x: 28, y: 14 },
        { x: 28, y: 86 },
      ],
      [
        { x: 28, y: 14 },
        { x: 56, y: 16 },
        { x: 74, y: 34 },
        { x: 76, y: 52 },
        { x: 70, y: 72 },
        { x: 52, y: 84 },
        { x: 28, y: 86 },
      ],
    ],
  },
  d: {
    char: 'd',
    caseKind: 'small',
    strokes: [
      [
        { x: 68, y: 54 },
        { x: 52, y: 40 },
        { x: 34, y: 48 },
        { x: 28, y: 66 },
        { x: 38, y: 82 },
        { x: 56, y: 86 },
        { x: 68, y: 74 },
      ],
      [
        { x: 68, y: 14 },
        { x: 68, y: 86 },
      ],
    ],
  },
  E: {
    char: 'E',
    caseKind: 'capital',
    strokes: [
      [
        { x: 30, y: 14 },
        { x: 30, y: 86 },
      ],
      [
        { x: 30, y: 14 },
        { x: 74, y: 14 },
      ],
      [
        { x: 30, y: 50 },
        { x: 66, y: 50 },
      ],
      [
        { x: 30, y: 86 },
        { x: 74, y: 86 },
      ],
    ],
  },
  e: {
    char: 'e',
    caseKind: 'small',
    strokes: [
      [
        { x: 28, y: 60 },
        { x: 72, y: 60 },
        { x: 68, y: 42 },
        { x: 50, y: 36 },
        { x: 32, y: 46 },
        { x: 28, y: 66 },
        { x: 42, y: 84 },
        { x: 68, y: 80 },
      ],
    ],
  },
  F: {
    char: 'F',
    caseKind: 'capital',
    strokes: [
      [
        { x: 30, y: 14 },
        { x: 30, y: 86 },
      ],
      [
        { x: 30, y: 14 },
        { x: 74, y: 14 },
      ],
      [
        { x: 30, y: 50 },
        { x: 66, y: 50 },
      ],
    ],
  },
  f: {
    char: 'f',
    caseKind: 'small',
    strokes: [
      [
        { x: 68, y: 22 },
        { x: 54, y: 14 },
        { x: 44, y: 24 },
        { x: 44, y: 86 },
      ],
      [
        { x: 28, y: 48 },
        { x: 64, y: 48 },
      ],
    ],
  },
  G: {
    char: 'G',
    caseKind: 'capital',
    strokes: [
      [
        { x: 74, y: 26 },
        { x: 56, y: 14 },
        { x: 34, y: 22 },
        { x: 24, y: 44 },
        { x: 24, y: 64 },
        { x: 36, y: 80 },
        { x: 58, y: 86 },
        { x: 74, y: 74 },
        { x: 74, y: 54 },
      ],
      [
        { x: 74, y: 54 },
        { x: 50, y: 54 },
      ],
    ],
  },
  g: {
    char: 'g',
    caseKind: 'small',
    strokes: [
      [
        { x: 68, y: 44 },
        { x: 50, y: 34 },
        { x: 32, y: 44 },
        { x: 32, y: 64 },
        { x: 50, y: 74 },
        { x: 68, y: 62 },
      ],
      [
        { x: 68, y: 36 },
        { x: 68, y: 80 },
        { x: 54, y: 92 },
        { x: 34, y: 86 },
      ],
    ],
  },
};

function dist(a: TracePoint, b: TracePoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function polylineLength(points: readonly TracePoint[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += dist(points[i - 1], points[i]);
  }
  return len;
}

export function resamplePolyline(
  points: readonly TracePoint[],
  step = 4
): TracePoint[] {
  if (points.length === 0) return [];
  if (points.length === 1) return [{ ...points[0] }];

  const out: TracePoint[] = [{ ...points[0] }];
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

export function getLetterTraceTemplate(char: string): LetterTraceTemplate | undefined {
  return LETTER_TRACE_TEMPLATES[char];
}

/**
 * Evaluates whether a child's finger/mouse strokes genuinely follow the shape
 * of the target letter (coverage across ALL strokes, on-path accuracy, and realistic length).
 * Rejects single taps, arbitrary lines, incomplete letters, and full-canvas scribbles.
 */
export function evaluateLetterTracing(
  char: string,
  userStrokes: readonly (readonly TracePoint[])[]
): LetterTracingEvaluation {
  const template = getLetterTraceTemplate(char);
  if (!template) {
    return {
      passed: false,
      reasonCode: 'unsupported_char',
      messageAr: 'الحرف غير معرف في لوحة التتبع.',
      metrics: {
        coverageRatio: 0,
        minStrokeCoverage: 0,
        onPathRatio: 0,
        userLength: 0,
        canonicalLength: 0,
      },
    };
  }

  const canonicalStrokeSamples = template.strokes.map((s) => resamplePolyline(s, 4));
  const allCanonicalPoints = canonicalStrokeSamples.flat();
  const canonicalLength = template.strokes.reduce(
    (sum, s) => sum + polylineLength(s),
    0
  );

  const validUserStrokes = userStrokes.filter((s) => s.length >= 2);
  const userSamples = validUserStrokes.flatMap((s) => resamplePolyline(s, 3));
  const userLength = validUserStrokes.reduce((sum, s) => sum + polylineLength(s), 0);

  if (userSamples.length < 8 || userLength < canonicalLength * 0.55) {
    return {
      passed: false,
      reasonCode: 'too_short',
      messageAr: 'جميل! لكن الخط قصير جدًا — تتبّع الحرف بالكامل فوق النقاط.',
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
      messageAr: 'امسح اللوحة وحاول تتبّع خط الحرف بهدوء دون شخبطة زائدة.',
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

  // 1. Per-stroke and overall coverage of canonical letter points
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
    allCanonicalPoints.length > 0 ? coveredTotal / allCanonicalPoints.length : 0;

  // 2. Precision: user points must stay near the canonical letter path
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
  const onPathRatio = userSamples.length > 0 ? onPathCount / userSamples.length : 0;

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
      messageAr: 'أحسنت المحاولة! حاول البقاء فوق الخط المنقط للحرف وامسح لإعادة التتبع.',
      metrics,
    };
  }

  if (minStrokeCoverage < 0.65) {
    return {
      passed: false,
      reasonCode: 'missing_stroke',
      messageAr: 'تأكد من تتبع كل أجزاء وخطوط الحرف دون ترك أي خط ناقص.',
      metrics,
    };
  }

  if (coverageRatio < 0.72) {
    return {
      passed: false,
      reasonCode: 'incomplete_coverage',
      messageAr: 'أكمل تتبع بقية نقاط الحرف حتى يكتمل شكله الصحيح!',
      metrics,
    };
  }

  return {
    passed: true,
    reasonCode: 'passed',
    messageAr: `رائع يا بطل العسل! تتبعت الحرف (${char}) بإتقان.`,
    metrics,
  };
}
