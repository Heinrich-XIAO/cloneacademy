import { useEffect, useRef, type RefObject } from "react";

declare global {
  interface Window {
    __cloneacademyBack?: () => boolean;
  }
}

type BackEntry = { id: number; dismiss: () => void };
const backStack: BackEntry[] = [];
let nextId = 0;

if (typeof window !== "undefined") {
  window.__cloneacademyBack = () => {
    const top = backStack[backStack.length - 1];
    if (!top) return false;
    top.dismiss();
    return true;
  };
}

/**
 * Registers an overlay/drawer dismiss callback with the Android hardware/gesture back handler.
 * When Back is pressed, the most recently opened overlay closes first instead of navigating history.
 */
export function useBackHandler(open: boolean, onDismiss: () => void): void {
  const fnRef = useRef(onDismiss);
  fnRef.current = onDismiss;

  useEffect(() => {
    if (!open) return;
    const entry: BackEntry = { id: ++nextId, dismiss: () => fnRef.current() };
    backStack.push(entry);
    return () => {
      const idx = backStack.findIndex((item) => item.id === entry.id);
      if (idx >= 0) backStack.splice(idx, 1);
    };
  }, [open]);
}

/** Calls `onDismiss` on Escape, on a pointer press outside `ref`, or on Android Back while `open` is true. */
export function useDismiss(ref: RefObject<HTMLElement>, open: boolean, onDismiss: () => void): void {
  useBackHandler(open, onDismiss);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (ref.current && event.target instanceof Node && !ref.current.contains(event.target)) onDismiss();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDismiss();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [ref, open, onDismiss]);
}
