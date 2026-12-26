// D64 (N6): the cut paper edges of the covers, ported from the design's cover script. Every cover
// is cut paper in one of five cuts; each layer's top edge is an SVG path from beyond the start
// side to beyond the end side. The numbers keep one decimal, as the design writes them.

export const COVER_CUTS = ['dunes', 'terraces', 'folds', 'peaks', 'ripples'] as const;

export type CoverCut = (typeof COVER_CUTS)[number];

/** How many layers each cut lays. */
export const CUT_LAYERS: Readonly<Record<CoverCut, number>> = {
  dunes: 5,
  ripples: 6,
  peaks: 4,
  folds: 5,
  terraces: 5,
};

/** How tall each cut's edges swing, as a share of the cover's height. */
export const CUT_AMPLITUDE: Readonly<Record<CoverCut, number>> = {
  dunes: 0.11,
  ripples: 0.05,
  peaks: 0.16,
  folds: 0,
  terraces: 0.07,
};

type Point = readonly [number, number];

/**
 * `value.toFixed(1)`, as the design writes its numbers, on a faster path: the tenths rounded half
 * away from zero. Near a tie, where the product with 10 could round the other way, and for values
 * toFixed writes in another form, it is toFixed itself.
 */
export function fixed(value: number): string {
  const magnitude = Math.abs(value);
  const tenths = magnitude * 10;
  const whole = Math.floor(tenths);
  const fraction = tenths - whole;
  if (!(magnitude < 1e15) || Math.abs(fraction - 0.5) < 1e-6) {
    return value.toFixed(1);
  }
  const rounded = fraction > 0.5 ? whole + 1 : whole;
  return `${value < 0 ? '-' : ''}${String(Math.trunc(rounded / 10))}.${String(rounded % 10)}`;
}

/** A Catmull-Rom curve through `points`, as cubic Bezier segments. */
function smooth(points: readonly Point[]): string {
  const at = (index: number): Point => points[index] ?? [0, 0];
  const last = points.length - 1;
  const segments = Array.from({ length: last }, (_, index) => {
    const [p0, p1, p2, p3] = [
      at(Math.max(index - 1, 0)),
      at(index),
      at(index + 1),
      at(Math.min(index + 2, last)),
    ];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6] as const;
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6] as const;
    return ` C${fixed(c1[0])} ${fixed(c1[1])} ${fixed(c2[0])} ${fixed(c2[1])} ${fixed(p2[0])} ${fixed(p2[1])}`;
  });
  const [x, y] = at(0);
  return `M${fixed(x)} ${fixed(y)}${segments.join('')}`;
}

function sharp(points: readonly Point[]): string {
  return points
    .map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${fixed(x)} ${fixed(y)}`)
    .join(' ');
}

export interface EdgeInput {
  readonly cut: CoverCut;
  readonly random: () => number;
  readonly width: number;
  /** Where the layer sits. */
  readonly y: number;
  readonly amplitude: number;
  readonly turns: number;
  readonly phase: number;
  /** The slope of a fold, in degrees. */
  readonly tilt: number;
}

function peaks({ random, width, y, amplitude }: EdgeInput): string {
  const count = 3 + Math.floor(random() * 3);
  const points = Array.from({ length: count * 2 + 1 }, (_, index): Point => {
    const x = -12 + ((width + 24) * index) / (count * 2);
    const up = index % 2 === 1 ? amplitude * (0.6 + random() * 0.8) : amplitude * random() * 0.25;
    return [x + (random() - 0.5) * (width / count) * 0.3, y - up];
  });
  return sharp(points);
}

function folds({ width, y, tilt }: EdgeInput): string {
  const slope = Math.tan((tilt * Math.PI) / 180);
  return sharp([
    [-12, y + slope * (-12 - width / 2)],
    [width + 12, y + slope * (width / 2 + 12)],
  ]);
}

/** Flat steps joined by short slopes, like the contour steps of a hillside. */
function terraces({ random, width, y, amplitude }: EdgeInput): string {
  const count = 3 + Math.floor(random() * 2);
  const first = y - amplitude * random();
  const steps = Array.from({ length: count + 1 }, (_, index) => {
    const x0 = -12 + ((width + 24) * index) / (count + 1);
    const x1 = -12 + ((width + 24) * (index + 1)) / (count + 1);
    return { x0, end: x1 - (x1 - x0) * 0.22, next: y - amplitude * random() };
  });
  const points = steps.flatMap((step, index): Point[] => {
    const level = index === 0 ? first : (steps[index - 1]?.next ?? first);
    return [
      [step.x0, level],
      [step.end, level],
    ];
  });
  return smooth([...points, [width + 12, steps.at(-1)?.next ?? first]]);
}

function waves({ cut, width, y, amplitude, turns, phase }: EdgeInput): string {
  const count = 28;
  const points = Array.from({ length: count + 1 }, (_, index): Point => {
    const x = -12 + ((width + 24) * index) / count;
    const u = (2 * Math.PI * turns * x) / width + phase;
    const shape =
      cut === 'ripples'
        ? Math.sin(u) * 0.6 + Math.sin(u * 2.3 + phase) * 0.4
        : Math.sin(u) * 0.8 + Math.sin(u * 0.5 + phase * 1.7) * 0.2;
    return [x, y - amplitude * shape];
  });
  return smooth(points);
}

/** The top edge of one layer of a cut. Draws from `random` in the order the design does. */
export function edgeOf(input: EdgeInput): string {
  switch (input.cut) {
    case 'peaks':
      return peaks(input);
    case 'folds':
      return folds(input);
    case 'terraces':
      return terraces(input);
    case 'dunes':
    case 'ripples':
      return waves(input);
  }
}
