/** Khan's site paths mirrored under the `/learn` route, e.g. "math/algebra/<unit>/<lesson>/v/<slug>". */

/** "quiz" and "unit-test" live in a unit; "challenge" is the course challenge, which sits at the course level. */
export type ItemKind = "video" | "article" | "exercise" | "quiz" | "unit-test" | "challenge";

export type Crumb = { label: string; to?: string };

const ITEM_KINDS: Record<string, ItemKind> = { v: "video", a: "article", e: "exercise", quiz: "quiz", test: "unit-test" };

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
  const slug = segments[segments.length - 1] ?? "";
  if (marker === undefined) return null;
  // The course challenge is <subject>/<course>/test/<course id>:course-challenge, with no unit.
  if (marker === "test" && slug.endsWith(":course-challenge")) return "challenge";
  return ITEM_KINDS[marker] ?? null;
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
