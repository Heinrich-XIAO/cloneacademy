// Display helpers for learner pages. Khan's badge categories are numbered 0-5; the order and
// colors below follow khanacademy.org's profile (challenge first, meteorite last).

/** Khan's category blurbs, shown under each category heading on the badges page (Khan's own copy). */
export const BADGE_CATEGORIES = [
  {
    index: 5,
    name: "Challenge Patches",
    color: "#32557E",
    description: "Challenge Patches are special awards for completing topic challenges.",
  },
  {
    index: 4,
    name: "Black Hole Badges",
    color: "#A8397F",
    description: "Black Hole badges are legendary and unknown. They are the rarest Khan Academy awards.",
  },
  {
    index: 2,
    name: "Sun Badges",
    color: "#E8A440",
    description: "Sun badges are epic. Earning them is a true challenge, and they require impressive dedication.",
  },
  {
    index: 3,
    name: "Earth Badges",
    color: "#4FA27E",
    description: "Earth badges are rare. They require a significant amount of learning.",
  },
  {
    index: 1,
    name: "Moon Badges",
    color: "#3E8F92",
    description: "Moon badges are uncommon and represent an investment in learning.",
  },
  {
    index: 0,
    name: "Meteorite Badges",
    color: "#C8573A",
    description: "Meteorite badges are common and easy to earn when just getting started.",
  },
] as const;

/** Khan stores badge counts as JSON keyed by category index. Returns six counts indexed 0-5. */
export function badgeCountsByCategory(json: string): number[] {
  const counts = [0, 0, 0, 0, 0, 0];
  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    counts.forEach((_, i) => {
      const value = parsed[String(i)];
      if (typeof value === "number") counts[i] = value;
    });
  } catch {
    // Malformed counts show as zero.
  }
  return counts;
}

const DAY_MS = 86_400_000;

/** "2 years ago", "3 months ago", "today". Null when the date is not valid. */
export function relativeFromNow(iso: string, now: Date = new Date()): string | null {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return null;
  const days = Math.floor((now.getTime() - then.getTime()) / DAY_MS);
  const rtf = new Intl.RelativeTimeFormat("en");
  if (days < 1) return "today";
  if (days >= 365) return rtf.format(-Math.floor(days / 365), "year");
  if (days >= 30) return rtf.format(-Math.floor(days / 30), "month");
  return rtf.format(-days, "day");
}

/** "Nov 30, 2026 at 6:17 p.m.", the date format used in Khan's activity table. */
export function formatActivityDate(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const time = d
    .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    .replace(" AM", " a.m.")
    .replace(" PM", " p.m.");
  return `${date} at ${time}`;
}

const isoDay = (d: Date): string => d.toLocaleDateString("en-CA");

export type DateRange = { startDate: string; endDate: string };

/** Inclusive `YYYY-MM-DD` range covering the last `days` days, through tomorrow. */
export function dateRange(days: number, now: Date = new Date()): DateRange {
  return {
    startDate: isoDay(new Date(now.getTime() - days * DAY_MS)),
    endDate: isoDay(new Date(now.getTime() + DAY_MS)),
  };
}

/**
 * Khan's "This week": the calendar week (Sunday through Saturday) that contains `now`, not the
 * last seven days. The end runs one day past Saturday so late-evening sessions in UTC are kept.
 */
export function calendarWeekRange(now: Date = new Date()): DateRange {
  const sunday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
  const nextSunday = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + 7);
  return { startDate: isoDay(sunday), endDate: isoDay(nextSunday) };
}

/** From January 1 of the current year through tomorrow. */
export function calendarYearRange(now: Date = new Date()): DateRange {
  return { startDate: `${now.getFullYear()}-01-01`, endDate: isoDay(new Date(now.getTime() + DAY_MS)) };
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
