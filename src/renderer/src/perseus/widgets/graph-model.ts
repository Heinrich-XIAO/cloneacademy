// Pure model of Khan's interactive graph: the draggable points of each graph kind, and the
// userInput each one produces. Mirrors Perseus's getGradableGraph / initializeGraphState so the
// grader (which reads `type` plus coords / center / radius) scores what the learner drew.

export type Point = [number, number];
export type Interval = [number, number];

/** The graph's kind and its settings, as Khan stores them in options.graph. */
export type GraphSpec = { type: string } & Record<string, unknown>;

export type LockedFigure = { type: string } & Record<string, unknown>;

export type GraphOptions = {
  graph: GraphSpec;
  range: [Interval, Interval];
  step: [number, number];
  snapStep?: [number, number];
  gridStep?: [number, number];
  markings?: string;
  backgroundImage?: { url?: string | null };
  fullGraphAriaLabel?: string;
  labels?: [string, string];
  lockedFigures?: LockedFigure[];
};

/** Graph kinds we can draw and collect. "none" is a picture only. */
export const SUPPORTED_GRAPH_KINDS: ReadonlySet<string> = new Set([
  "none",
  "point",
  "linear",
  "ray",
  "segment",
  "linear-system",
  "quadratic",
  "polygon",
  "circle",
  "angle",
]);

/** Khan's userInput for an interactive graph: the graph spec with the learner's coords. */
export type GraphUserInput = { type: string } & Record<string, unknown>;

/** Limits on how many draggable points a graph kind has. */
export type HandleRules = { min: number; max: number; addable: boolean };

export function handleRules(spec: GraphSpec): HandleRules {
  switch (spec.type) {
    case "point": {
      const n = spec.numPoints;
      if (n === "unlimited") return { min: 0, max: Infinity, addable: true };
      const count = typeof n === "number" ? n : 1;
      return { min: count, max: count, addable: false };
    }
    case "polygon": {
      const n = spec.numSides;
      if (n === "unlimited") return { min: 0, max: Infinity, addable: true };
      const count = typeof n === "number" ? n : 3;
      return { min: count, max: count, addable: false };
    }
    case "segment":
      return { min: segmentCount(spec) * 2, max: segmentCount(spec) * 2, addable: false };
    default:
      return { min: 0, max: 0, addable: false };
  }
}

function segmentCount(spec: GraphSpec): number {
  return typeof spec.numSegments === "number" ? spec.numSegments : 1;
}

/** Converts a value in Khan's -10..10 default space to a fraction of the range. */
const fromTen = (v: number): number => (v + 10) / 20;

/** Starting handles for a graph that has no answer yet: startCoords, else Perseus's defaults. */
export function initialHandles(spec: GraphSpec, range: [Interval, Interval], step: [number, number]): Point[] {
  const fromStart = handlesFromCoords(spec, spec.startCoords) ?? handlesFromCoords(spec, spec.coords);
  if (fromStart) return fromStart;
  const frac = (f: Point[]) => f.map(([fx, fy]) => toData(range, step, [fx, fy]));
  switch (spec.type) {
    case "point": {
      const count = spec.numPoints === "unlimited" ? 0 : typeof spec.numPoints === "number" ? spec.numPoints : 1;
      if (count === 1) return frac([[0.5, 0.5]]);
      if (count === 2) return [fromTenPair(-5, 0), fromTenPair(5, 0)].map((f) => toData(range, step, f));
      return [];
    }
    case "linear":
    case "ray":
      return frac([
        [0.25, 0.75],
        [0.75, 0.75],
      ]);
    case "linear-system":
      return frac([
        [0.25, 0.75],
        [0.75, 0.75],
        [0.25, 0.25],
        [0.75, 0.25],
      ]);
    case "segment": {
      const n = segmentCount(spec);
      const ys = Array.from({ length: n }, (_, k) => fromTen(n === 1 ? 0 : 5 - (10 * k) / (n - 1)));
      return ys.flatMap((y) => frac([[0.25, y], [0.75, y]]));
    }
    case "quadratic":
      return frac([
        [0.25, 0.75],
        [0.5, 0.25],
        [0.75, 0.75],
      ]);
    case "polygon": {
      const n = typeof spec.numSides === "number" ? spec.numSides : 3;
      if (spec.numSides === "unlimited") return [];
      // A regular polygon of radius 4 centred on the origin, in Khan's -10..10 space.
      return Array.from({ length: n }, (_, k) => {
        const a = (2 * Math.PI * k) / n + Math.PI / 2;
        return toData(range, step, [fromTen(4 * Math.cos(a)), fromTen(4 * Math.sin(a))]);
      });
    }
    case "circle":
      return [toData(range, step, [0.5, 0.5]), toData(range, step, [0.6, 0.5])];
    case "angle":
      return frac([
        [0.5, 0.5],
        [0.75, 0.5],
        [0.5, 0.75],
      ]);
    default:
      return [];
  }
}

function fromTenPair(x: number, y: number): Point {
  return [fromTen(x), fromTen(y)];
}

/** Maps a fraction-of-range point to data coordinates, snapped to the step. */
export function toData(range: [Interval, Interval], step: [number, number], frac: Point): Point {
  const x = range[0][0] + frac[0] * (range[0][1] - range[0][0]);
  const y = range[1][0] + frac[1] * (range[1][1] - range[1][0]);
  return [snap(x, step[0]), snap(y, step[1])];
}

export function snap(value: number, step: number): number {
  if (!(step > 0)) return value;
  return Number((Math.round(value / step) * step).toFixed(10));
}

/** Reads the handles a graph's userInput (or startCoords) describes. Null when there are none. */
export function handlesFromCoords(spec: GraphSpec, coords: unknown): Point[] | null {
  if (coords == null) return null;
  switch (spec.type) {
    case "point":
    case "linear":
    case "ray":
    case "quadratic":
    case "polygon":
    case "angle":
      return asPoints(coords);
    case "segment":
    case "linear-system":
      return Array.isArray(coords) ? coords.flatMap((pair) => asPoints(pair) ?? []) : null;
    case "circle": {
      const c = coords as { center?: Point; radius?: number };
      if (!c.center || c.radius == null) return null;
      return [c.center, [c.center[0] + c.radius, c.center[1]]];
    }
    default:
      return null;
  }
}

function asPoints(value: unknown): Point[] | null {
  if (!Array.isArray(value)) return null;
  return value.every((p) => Array.isArray(p) && p.length === 2) ? (value as Point[]) : null;
}

/** Restores handles from a stored userInput. */
export function handlesFromUserInput(spec: GraphSpec, input: GraphUserInput | undefined): Point[] | null {
  if (!input) return null;
  if (spec.type === "circle") return handlesFromCoords(spec, { center: input.center, radius: input.radius });
  return handlesFromCoords(spec, input.coords);
}

/**
 * The userInput Khan grades, from the current handles. `closed` only matters for unlimited
 * polygons: an open polygon has no answer yet (coords null), exactly as in Perseus.
 */
export function toUserInput(spec: GraphSpec, handles: Point[], closed: boolean): GraphUserInput {
  const base = withoutStart(spec);
  switch (spec.type) {
    case "none":
      return { type: "none" };
    case "point":
      return { ...base, coords: spec.numPoints === "unlimited" && handles.length === 0 ? null : handles };
    case "linear":
    case "ray":
    case "quadratic":
      return { ...base, coords: handles };
    case "segment":
      return { ...base, coords: pairs(handles) };
    case "linear-system":
      return { ...base, coords: pairs(handles) };
    case "polygon": {
      const open = spec.numSides === "unlimited" && !closed;
      return { ...base, coords: open ? null : handles };
    }
    case "angle":
      return { ...base, coords: handles, allowReflexAngles: Boolean(spec.allowReflexAngles) };
    case "circle": {
      const [center, radiusPoint] = handles;
      if (!center || !radiusPoint) return { ...base, center: undefined, radius: undefined };
      return { ...base, center, radius: distance(center, radiusPoint) };
    }
    default:
      return { type: spec.type };
  }
}

/** True when the learner has given the graph an answer the grader can score. */
export function isAnswered(input: GraphUserInput | undefined): boolean {
  if (!input) return false;
  if (input.type === "none") return true;
  if (input.type === "circle") return typeof input.radius === "number" && Array.isArray(input.center);
  return Array.isArray(input.coords) && input.coords.length > 0;
}

function withoutStart(spec: GraphSpec): GraphSpec {
  const { startCoords: _start, coord: _coord, ...rest } = spec;
  return rest;
}

function pairs(handles: Point[]): Point[][] {
  const out: Point[][] = [];
  for (let k = 0; k + 1 < handles.length; k += 2) out.push([handles[k]!, handles[k + 1]!]);
  return out;
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}
