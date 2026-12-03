import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useBackHandler } from "@/shell/useDismiss";
import "./scratchpad.css";

type Tool = "pen" | "eraser";
/** A point as a fraction of the card, so strokes stay put when the card resizes. */
type Point = { x: number; y: number };
type Stroke = { tool: Tool; points: Point[] };

const INK = "#21242c";
const PEN_WIDTH = 3;
const ERASER_WIDTH = 24;

type Size = { width: number; height: number; dpr: number };

/** Paint one stroke at the current size. The eraser cuts through whatever was drawn before it. */
function paint(ctx: CanvasRenderingContext2D, stroke: Stroke, size: Size) {
  const pts = stroke.points.map((p) => ({ x: p.x * size.width, y: p.y * size.height }));
  const [first] = pts;
  if (!first) return;

  ctx.globalCompositeOperation = stroke.tool === "eraser" ? "destination-out" : "source-over";
  ctx.lineWidth = stroke.tool === "eraser" ? ERASER_WIDTH : PEN_WIDTH;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  // Each sampled point is a control point; the curve runs through the midpoints, so the line stays smooth.
  for (let i = 1; i < pts.length - 1; i++) {
    const control = pts[i];
    const next = pts[i + 1];
    if (!control || !next) continue;
    ctx.quadraticCurveTo(control.x, control.y, (control.x + next.x) / 2, (control.y + next.y) / 2);
  }
  const last = pts[pts.length - 1] ?? first;
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

/**
 * Khan's scratchpad: a transparent canvas over the problem card. While it is open the canvas takes
 * the pointer, so the inputs underneath cannot be reached; closed, it passes every event through.
 */
export function Scratchpad({
  open,
  onClose,
  resetKey,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** Drawing clears whenever this changes, such as when the next problem starts. */
  resetKey: unknown;
  children: ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const size = useRef<Size>({ width: 0, height: 0, dpr: 1 });
  const drawingRef = useRef(false);
  const [tool, setTool] = useState<Tool>("pen");

  useBackHandler(open, onClose);

  const redraw = useCallback(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { width, height, dpr } = size.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const stroke of strokes.current) paint(ctx, stroke, size.current);
  }, []);

  // The canvas bitmap follows the card's size and device pixel ratio. Strokes are stored as fractions, so they redraw in place.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const sync = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      size.current = { width: root.clientWidth, height: root.clientHeight, dpr };
      canvas.width = Math.round(size.current.width * dpr);
      canvas.height = Math.round(size.current.height * dpr);
      redraw();
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(root);
    return () => observer.disconnect();
  }, [redraw]);

  useEffect(() => {
    strokes.current = [];
    redraw();
  }, [resetKey, redraw]);

  const pointAt = (e: PointerEvent<HTMLCanvasElement>): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height };
  };

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    strokes.current.push({ tool, points: [pointAt(e)] });
    redraw();
  };

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const stroke = strokes.current[strokes.current.length - 1];
    if (!drawingRef.current || !stroke) return;
    stroke.points.push(pointAt(e));
    redraw();
  };

  const endStroke = () => {
    drawingRef.current = false;
  };

  const clear = () => {
    strokes.current = [];
    redraw();
  };

  return (
    <div className="scratchpad" ref={rootRef} data-open={open}>
      {open && (
        <div className="scratchpad-toolbar" role="toolbar" aria-label="Scratchpad tools">
          <button type="button" className="scratchpad-tool" aria-pressed={tool === "pen"} onClick={() => setTool("pen")}>
            Pen
          </button>
          <button type="button" className="scratchpad-tool" aria-pressed={tool === "eraser"} onClick={() => setTool("eraser")}>
            Eraser
          </button>
          <button type="button" className="scratchpad-tool" onClick={clear}>
            Clear
          </button>
          <button type="button" className="scratchpad-tool scratchpad-close" onClick={onClose} aria-label="Close scratchpad">
            ×
          </button>
        </div>
      )}
      {children}
      <canvas
        ref={canvasRef}
        className="scratchpad-canvas"
        aria-hidden="true"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endStroke}
        onPointerCancel={endStroke}
      />
    </div>
  );
}
