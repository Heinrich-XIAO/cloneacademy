import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { PerseusWidget } from "@/api/khan";
import type { WidgetContext } from "../widgets";
import {
  distance,
  handleRules,
  handlesFromUserInput,
  initialHandles,
  isAnswered,
  snap,
  toUserInput,
  type GraphOptions,
  type GraphSpec,
  type GraphUserInput,
  type Interval,
  type LockedFigure,
  type Point,
} from "./graph-model";
import { parseFunction } from "./equation";

/** Pixel width of the plot; the height follows the range so one unit is the same on both axes. */
const WIDTH = 400;
const HANDLE_RADIUS = 6;
const HANDLE_HIT_RADIUS = 18;
/** Pointer travel (px) beyond which a press is a drag rather than a click. */
const CLICK_SLOP = 4;
const TOUCH_CLICK_SLOP = 12;
/** Far enough past the plot that clipping hides the end of a line. */
const FAR = 1000;

const COLORS: Record<string, string> = {
  blue: "#1865F2",
  red: "#D92916",
  green: "#0F7F50",
  orange: "#E86E1A",
  purple: "#7A3FB8",
  gray: "#6B6E73",
  grayH: "#21242C",
};
const GRID = "#DBDCDD";
const AXIS = "#21242C";
const INK = "#1865F2";

type Plot = { xMin: number; xMax: number; yMin: number; yMax: number; w: number; h: number };

export function InteractiveGraph({ id, widget, ctx }: { id: string; widget: PerseusWidget; ctx: WidgetContext }) {
  const opts = widget.options as unknown as GraphOptions;
  const spec: GraphSpec = opts.graph;
  const readOnly = ctx.readOnly || widget.static === true;
  const stored = ctx.value(id) as GraphUserInput | undefined;

  const [handles, setHandles] = useState<Point[]>(
    () => handlesFromUserInput(spec, stored) ?? initialHandles(spec, opts.range, opts.step),
  );
  const [closed, setClosed] = useState(() => spec.type === "polygon" && stored?.coords != null);
  const drag = useRef<{ index: number | null; startX: number; startY: number; moved: boolean; pointerId: number } | null>(null);

  // A graph with no answer (type "none") is a picture. Khan still expects its userInput in the
  // submitted answer, so record it as soon as the picture is shown.
  useEffect(() => {
    if (spec.type === "none" && ctx.value(id) === undefined) ctx.setValue(id, { type: "none" });
    // Only seed once per widget; ctx.value changes are driven by the learner, not by this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const plot = plotFor(opts);
  const rules = handleRules(spec);
  const grid = opts.gridStep ?? opts.step;
  const clipId = `graph-clip-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const ariaLabel = opts.fullGraphAriaLabel ?? "Interactive graph";

  if (spec.type === "none") {
    return (
      <figure className="perseus-graph">
        <Plotted plot={plot} clipId={clipId} opts={opts} grid={grid} handles={[]} spec={spec} closed={false} ariaLabel={ariaLabel} />
      </figure>
    );
  }

  const commit = (next: Point[], nextClosed: boolean) => {
    setHandles(next);
    setClosed(nextClosed);
    ctx.setValue(id, toUserInput(spec, next, nextClosed));
  };

  const toGraph = (e: PointerEvent<SVGSVGElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width;
    const fy = (e.clientY - r.top) / r.height;
    return [plot.xMin + fx * (plot.xMax - plot.xMin), plot.yMax - fy * (plot.yMax - plot.yMin)];
  };
  const clampToPlot = ([x, y]: Point): Point => [
    snap(Math.min(plot.xMax, Math.max(plot.xMin, x)), opts.snapStep?.[0] ?? opts.step[0]),
    snap(Math.min(plot.yMax, Math.max(plot.yMin, y)), opts.snapStep?.[1] ?? opts.step[1]),
  ];

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (readOnly) return;
    const target = e.target as Element;
    const index = target.getAttribute("data-handle");
    drag.current = {
      index: index === null ? null : Number(index),
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      pointerId: e.pointerId,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || readOnly) return;
    const slop = e.pointerType === "touch" ? TOUCH_CLICK_SLOP : CLICK_SLOP;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < slop) return;
    d.moved = true;
    if (d.index === null) return;
    const p = clampToPlot(toGraph(e));
    const next = handles.map((h, k) => (k === d.index ? p : h));
    setHandles(next);
  };

  const onPointerUp = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || readOnly) return;
    if (d.moved && d.index !== null) {
      // Drag finished: commit where the handle was let go.
      const p = clampToPlot(toGraph(e));
      commit(
        handles.map((h, k) => (k === d.index ? p : h)),
        closed,
      );
    } else if (!d.moved && d.index !== null) {
      // Click on a handle removes it, but only where the count is free (unlimited points, polygons).
      if (rules.addable) commit(handles.filter((_, k) => k !== d.index), closed);
    } else if (!d.moved && rules.addable && handles.length < rules.max) {
      // Click on empty graph adds a point. Adding to a closed polygon reopens it.
      commit([...handles, clampToPlot(toGraph(e))], false);
    }
  };

  const onHandleKey = (index: number) => (e: KeyboardEvent<SVGGElement>) => {
    if (readOnly) return;
    const sx = opts.snapStep?.[0] ?? opts.step[0];
    const sy = opts.snapStep?.[1] ?? opts.step[1];
    const delta: Record<string, Point> = {
      ArrowLeft: [-sx, 0],
      ArrowRight: [sx, 0],
      ArrowUp: [0, sy],
      ArrowDown: [0, -sy],
    };
    const step = delta[e.key];
    if (step) {
      e.preventDefault();
      const [x, y] = handles[index] ?? [0, 0];
      commit(
        handles.map((h, k) => (k === index ? clampToPlot([x + step[0], y + step[1]]) : h)),
        closed,
      );
    } else if ((e.key === "Delete" || e.key === "Backspace") && rules.addable) {
      e.preventDefault();
      commit(handles.filter((_, k) => k !== index), closed);
    }
  };

  const canClose = spec.type === "polygon" && spec.numSides === "unlimited" && handles.length >= 3 && !closed;

  return (
    <figure className="perseus-graph">
      <Plotted
        plot={plot}
        clipId={clipId}
        opts={opts}
        grid={grid}
        handles={handles}
        spec={spec}
        closed={closed}
        ariaLabel={ariaLabel}
        interactive={!readOnly}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onHandleKey={onHandleKey}
      />
      {canClose && (
        <button type="button" className="perseus-link-button perseus-graph-close" onClick={() => commit(handles, true)}>
          Close shape
        </button>
      )}
      {rules.addable && !readOnly && !isAnswered(toUserInput(spec, handles, closed)) && (
        <figcaption className="perseus-graph-hint">Click the graph to add a point, then drag points to move them.</figcaption>
      )}
    </figure>
  );
}

// ---------------------------------------------------------------- plot

type PlottedProps = {
  plot: Plot;
  clipId: string;
  opts: GraphOptions;
  grid: [number, number];
  handles: Point[];
  spec: GraphSpec;
  closed: boolean;
  ariaLabel: string;
  interactive?: boolean;
  onPointerDown?: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerMove?: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerUp?: (e: PointerEvent<SVGSVGElement>) => void;
  onHandleKey?: (index: number) => (e: KeyboardEvent<SVGGElement>) => void;
};

function Plotted(props: PlottedProps) {
  const { plot, clipId, opts, grid, handles, spec, closed, interactive = false } = props;
  const sx = (x: number) => ((x - plot.xMin) / (plot.xMax - plot.xMin)) * plot.w;
  const sy = (y: number) => plot.h - ((y - plot.yMin) / (plot.yMax - plot.yMin)) * plot.h;
  // Khan's markings "none" hides the grid because a background image draws it. We don't draw
  // that image, so keep the grid whenever there is one, so the learner still has coordinates.
  const hasBackground = Boolean(opts.backgroundImage?.url);
  const showGrid = (opts.markings ?? "graph") !== "none" || hasBackground;
  const lines = gridLines(plot, grid, showGrid);
  const ticks = tickValues(plot, opts.step);

  return (
    <svg
      className="perseus-graph-svg"
      viewBox={`0 0 ${plot.w} ${plot.h}`}
      role="group"
      aria-label={props.ariaLabel}
      style={interactive ? { touchAction: "none" } : undefined}
      onPointerDown={props.onPointerDown}
      onPointerMove={props.onPointerMove}
      onPointerUp={props.onPointerUp}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x={0} y={0} width={plot.w} height={plot.h} />
        </clipPath>
      </defs>
      <rect x={0} y={0} width={plot.w} height={plot.h} className="perseus-graph-bg" />
      {lines.map((l) => (
        <line key={l.key} x1={sx(l.x1)} y1={sy(l.y1)} x2={sx(l.x2)} y2={sy(l.y2)} className={l.axis ? "perseus-graph-axis" : "perseus-graph-grid"} />
      ))}
      {showGrid &&
        ticks.x.map((v) => (
          <text key={`tx${v}`} x={sx(v)} y={Math.min(plot.h - 4, sy(0) + 14)} className="perseus-graph-tick" textAnchor="middle">
            {v}
          </text>
        ))}
      {showGrid &&
        ticks.y.map((v) => (
          <text key={`ty${v}`} x={Math.max(4, sx(0) - 6)} y={sy(v) + 4} className="perseus-graph-tick" textAnchor="end">
            {v}
          </text>
        ))}
      <g clipPath={`url(#${clipId})`}>
        {(opts.lockedFigures ?? []).map((figure, k) => (
          <LockedFigureView key={k} figure={figure} plot={plot} sx={sx} sy={sy} />
        ))}
        <Shape spec={spec} handles={handles} closed={closed} plot={plot} sx={sx} sy={sy} />
      </g>
      {handles.map((h, k) => (
        <g
          key={k}
          data-handle={k}
          tabIndex={interactive ? 0 : -1}
          role={interactive ? "button" : undefined}
          aria-label={`Point ${k + 1} at ${h[0]}, ${h[1]}`}
          onKeyDown={interactive && props.onHandleKey ? props.onHandleKey(k) : undefined}
          className="perseus-graph-handle-group"
        >
          {interactive && (
            <circle data-handle={k} cx={sx(h[0])} cy={sy(h[1])} r={HANDLE_HIT_RADIUS} fill="transparent" />
          )}
          <circle data-handle={k} cx={sx(h[0])} cy={sy(h[1])} r={HANDLE_RADIUS} className="perseus-graph-handle" />
        </g>
      ))}
    </svg>
  );
}

function Shape({
  spec,
  handles,
  closed,
  plot,
  sx,
  sy,
}: {
  spec: GraphSpec;
  handles: Point[];
  closed: boolean;
  plot: Plot;
  sx: (x: number) => number;
  sy: (y: number) => number;
}) {
  const stroke = { className: "perseus-graph-shape" };
  switch (spec.type) {
    case "linear":
      return handles.length === 2 ? <path d={segmentPath(handles[0]!, handles[1]!, "line", sx, sy)} {...stroke} /> : null;
    case "ray":
      return handles.length === 2 ? <path d={segmentPath(handles[0]!, handles[1]!, "ray", sx, sy)} {...stroke} /> : null;
    case "segment":
    case "linear-system":
      return (
        <>
          {pairsOf(handles).map(([a, b], k) => (
            <path key={k} d={segmentPath(a, b, spec.type === "segment" ? "segment" : "line", sx, sy)} {...stroke} />
          ))}
        </>
      );
    case "quadratic":
      return handles.length === 3 ? <path d={parabolaPath(handles as [Point, Point, Point], plot, sx, sy)} {...stroke} /> : null;
    case "polygon":
      return handles.length >= 2 ? (
        <polygon
          points={handles.map(([x, y]) => `${sx(x)},${sy(y)}`).join(" ")}
          className={closed || typeof spec.numSides === "number" ? "perseus-graph-shape perseus-graph-fill" : "perseus-graph-shape"}
        />
      ) : null;
    case "angle":
      return handles.length === 3 ? (
        <path
          d={`${segmentPath(handles[1]!, handles[0]!, "ray", sx, sy)} ${segmentPath(handles[1]!, handles[2]!, "ray", sx, sy)}`}
          {...stroke}
        />
      ) : null;
    case "circle":
      return handles.length === 2 ? (
        <circle cx={sx(handles[0]![0])} cy={sy(handles[0]![1])} r={Math.abs(sx(handles[0]![0] + distance(handles[0]!, handles[1]!)) - sx(handles[0]![0]))} {...stroke} />
      ) : null;
    default:
      return null;
  }
}

function LockedFigureView({ figure, plot, sx, sy }: { figure: LockedFigure; plot: Plot; sx: (x: number) => number; sy: (y: number) => number }) {
  const color = COLORS[String(figure.color ?? "blue")] ?? INK;
  const coordOf = (p: unknown): Point | null => (Array.isArray(p) && p.length === 2 ? (p as Point) : null);
  switch (figure.type) {
    case "point": {
      const c = coordOf(figure.coord);
      if (!c) return null;
      return <circle cx={sx(c[0])} cy={sy(c[1])} r={HANDLE_RADIUS - 1} fill={figure.filled ? color : "#FFFFFF"} stroke={color} strokeWidth={2} />;
    }
    case "line": {
      const points = Array.isArray(figure.points) ? (figure.points as { coord?: unknown }[]).map((p) => coordOf(p.coord)) : [];
      if (points.length < 2 || !points[0] || !points[1]) return null;
      const kind = figure.kind === "segment" ? "segment" : figure.kind === "ray" ? "ray" : "line";
      return <path d={segmentPath(points[0], points[1], kind, sx, sy)} stroke={color} fill="none" strokeWidth={2.5} />;
    }
    case "function": {
      const fn = typeof figure.equation === "string" ? parseFunction(figure.equation) : null;
      if (!fn) return null;
      const domain: Interval = Array.isArray(figure.domain) ? (figure.domain as Interval) : [plot.xMin, plot.xMax];
      const span: Interval = [Math.max(domain[0], plot.xMin), Math.min(domain[1], plot.xMax)];
      return <path d={functionPath(fn, span, plot, sx, sy)} stroke={color} fill="none" strokeWidth={2.5} />;
    }
    case "polygon": {
      const points = Array.isArray(figure.points) ? (figure.points as unknown[]).map(coordOf).filter((p): p is Point => p !== null) : [];
      return points.length ? (
        <polygon points={points.map(([x, y]) => `${sx(x)},${sy(y)}`).join(" ")} stroke={color} fill="none" strokeWidth={2.5} />
      ) : null;
    }
    case "ellipse": {
      const c = coordOf(figure.center);
      const r = coordOf(figure.radius);
      if (!c || !r) return null;
      return (
        <ellipse
          cx={sx(c[0])}
          cy={sy(c[1])}
          rx={Math.abs(sx(c[0] + r[0]) - sx(c[0]))}
          ry={Math.abs(sy(c[1] + r[1]) - sy(c[1]))}
          stroke={color}
          fill="none"
          strokeWidth={2.5}
        />
      );
    }
    case "label": {
      const c = coordOf(figure.coord);
      if (!c || typeof figure.text !== "string") return null;
      return (
        <text x={sx(c[0])} y={sy(c[1])} fill={color} className="perseus-graph-label">
          {plainLabel(figure.text)}
        </text>
      );
    }
    default:
      return null;
  }
}

// ---------------------------------------------------------------- geometry helpers

function plotFor(opts: GraphOptions): Plot {
  const [[xMin, xMax], [yMin, yMax]] = opts.range;
  const xSpan = xMax - xMin || 1;
  const ySpan = yMax - yMin || 1;
  return { xMin, xMax, yMin, yMax, w: WIDTH, h: Math.round((WIDTH * ySpan) / xSpan) };
}

type GridLine = { key: string; x1: number; y1: number; x2: number; y2: number; axis: boolean };

function gridLines(plot: Plot, grid: [number, number], showGrid: boolean): GridLine[] {
  const out: GridLine[] = [];
  const gx = grid[0] > 0 ? grid[0] : 1;
  const gy = grid[1] > 0 ? grid[1] : 1;
  if (showGrid) {
    for (let x = Math.ceil(plot.xMin / gx) * gx; x <= plot.xMax + 1e-9; x += gx) {
      out.push({ key: `gx${x}`, x1: x, y1: plot.yMin, x2: x, y2: plot.yMax, axis: false });
    }
    for (let y = Math.ceil(plot.yMin / gy) * gy; y <= plot.yMax + 1e-9; y += gy) {
      out.push({ key: `gy${y}`, x1: plot.xMin, y1: y, x2: plot.xMax, y2: y, axis: false });
    }
  }
  if (plot.xMin <= 0 && plot.xMax >= 0) out.push({ key: "ay", x1: 0, y1: plot.yMin, x2: 0, y2: plot.yMax, axis: true });
  if (plot.yMin <= 0 && plot.yMax >= 0) out.push({ key: "ax", x1: plot.xMin, y1: 0, x2: plot.xMax, y2: 0, axis: true });
  return out;
}

function tickValues(plot: Plot, step: [number, number]): { x: number[]; y: number[] } {
  const x: number[] = [];
  const y: number[] = [];
  const sx = step[0] > 0 ? step[0] : 1;
  const sy = step[1] > 0 ? step[1] : 1;
  for (let v = Math.ceil(plot.xMin / sx) * sx; v <= plot.xMax + 1e-9; v += sx) if (Math.abs(v) > 1e-9) x.push(round(v));
  for (let v = Math.ceil(plot.yMin / sy) * sy; v <= plot.yMax + 1e-9; v += sy) if (Math.abs(v) > 1e-9) y.push(round(v));
  return { x, y };
}

function round(v: number): number {
  return Number(v.toFixed(6));
}

function pairsOf(handles: Point[]): [Point, Point][] {
  const out: [Point, Point][] = [];
  for (let k = 0; k + 1 < handles.length; k += 2) out.push([handles[k]!, handles[k + 1]!]);
  return out;
}

/** SVG path for a line, ray or segment through two points, extended far past the plot. */
function segmentPath(a: Point, b: Point, kind: "line" | "ray" | "segment", sx: (x: number) => number, sy: (y: number) => number): string {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) return "";
  const from = kind === "line" ? -FAR : 0;
  const to = kind === "segment" ? 1 : FAR;
  const p = [a[0] + from * dx, a[1] + from * dy] as Point;
  const q = [a[0] + to * dx, a[1] + to * dy] as Point;
  return `M${sx(p[0])},${sy(p[1])} L${sx(q[0])},${sy(q[1])}`;
}

/** Parabola through three points: y = A x^2 + B x + C, by solving the 3x3 system with Cramer's rule. */
function parabolaPath(pts: [Point, Point, Point], plot: Plot, sx: (x: number) => number, sy: (y: number) => number): string {
  const coeffs = parabolaCoefficients(pts);
  if (!coeffs) return "";
  const { a, b, c } = coeffs;
  return functionPath((x) => a * x * x + b * x + c, [plot.xMin, plot.xMax], plot, sx, sy);
}

export function parabolaCoefficients(pts: [Point, Point, Point]): { a: number; b: number; c: number } | null {
  const [[x1, y1], [x2, y2], [x3, y3]] = pts;
  const det = (m: number[][]) =>
    m[0]![0]! * (m[1]![1]! * m[2]![2]! - m[1]![2]! * m[2]![1]!) -
    m[0]![1]! * (m[1]![0]! * m[2]![2]! - m[1]![2]! * m[2]![0]!) +
    m[0]![2]! * (m[1]![0]! * m[2]![1]! - m[1]![1]! * m[2]![0]!);
  const M = [
    [x1 * x1, x1, 1],
    [x2 * x2, x2, 1],
    [x3 * x3, x3, 1],
  ];
  const d = det(M);
  if (Math.abs(d) < 1e-12) return null;
  const solve = (col: number) =>
    det(M.map((row, r) => row.map((v, k) => (k === col ? [y1, y2, y3][r]! : v)))) / d;
  return { a: solve(0), b: solve(1), c: solve(2) };
}

function functionPath(f: (x: number) => number, domain: Interval, plot: Plot, sx: (x: number) => number, sy: (y: number) => number): string {
  const [x0, x1] = domain;
  if (!(x1 > x0)) return "";
  const n = 120;
  let d = "";
  let pen = false;
  for (let k = 0; k <= n; k++) {
    const x = x0 + ((x1 - x0) * k) / n;
    const y = f(x);
    if (!Number.isFinite(y) || y < plot.yMin - (plot.yMax - plot.yMin) || y > plot.yMax + (plot.yMax - plot.yMin)) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${sx(x)},${sy(y)} `;
    pen = true;
  }
  return d.trim();
}

/** Khan labels are TeX; show the words without the markup. */
function plainLabel(text: string): string {
  return text.replace(/\$/g, "").replace(/\\[a-zA-Z]+/g, "").replace(/[{}]/g, "").trim();
}
