/** Khan's site paths mirrored under the `/learn` route, e.g. "math/algebra/<unit>/<lesson>/v/<slug>". */

export type ItemKind = "video" | "article" | "exercise" | "other";

export type Crumb = { label: string; to?: string };

const ITEM_KINDS: Record<string, ItemKind> = { v: "video", a: "article", e: "exercise" };
/** Items we list but do not play yet. */
const OTHER_ITEM_MARKERS = new Set(["quiz", "test"]);

export function segmentsOf(path: string): string[] {
  return path.split("/").filter(Boolean);
}

/** Router path for a Khan site path, e.g. "/math/algebra" → "/learn/math/algebra". */
export function learnLink(khanPath: string): string {
  return `/learn/${segmentsOf(khanPath).join("/")}`;
}

/**
 * The kind of item a learn path points at, or null for a course, unit or lesson.
 * An item path ends in `/<marker>/<slug>`, so only the segment before the last one matters.
 */
export function itemKind(path: string): ItemKind | null {
  const segments = segmentsOf(path);
  if (segments.length < 3) return null;
  const marker = segments[segments.length - 2];
  if (marker === undefined) return null;
  const kind = ITEM_KINDS[marker];
  if (kind) return kind;
  return OTHER_ITEM_MARKERS.has(marker) ? "other" : null;
}

/** "x2f8bb11595b61c86:foundation-algebra" → "Foundation algebra". Used where Khan's data gives no title. */
export function humanSlug(segment: string): string {
  const name = segment.replace(/^[^:]*:/, "").replace(/-/g, " ");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Home, then one crumb per segment, each linking to its own prefix of the path. */
export function pathCrumbs(segments: string[]): Crumb[] {
  return [
    { label: "Home", to: "/" },
    ...segments.map((segment, i) => ({ label: humanSlug(segment), to: learnLink(segments.slice(0, i + 1).join("/")) })),
  ];
}
