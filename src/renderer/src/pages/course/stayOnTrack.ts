// The "Stay on track" target for the streak bar. A course or unit page publishes Khan's next step here
// while it is mounted; the streak bar reads it. Null means no button.
import { useSyncExternalStore } from "react";

let target: string | null = null;
const listeners = new Set<() => void>();

export function setStayOnTrack(next: string | null) {
  if (next === target) return;
  target = next;
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

/** The Khan path to link from the streak bar, or null when no course page is showing one. */
export function useStayOnTrack(): string | null {
  return useSyncExternalStore(subscribe, () => target, () => null);
}
