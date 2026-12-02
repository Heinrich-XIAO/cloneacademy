// Learner-account reads: avatar, courses, activity log, teachers and badges.
// All calls go through the shared `call` wrapper in ./khan. Only queries are used here.
import { call } from "@/api/khan";

const KHAN_ORIGIN = "https://www.khanacademy.org";

/** Khan's avatar is a site-relative SVG path (e.g. "/images/avatars/svg/…"), or null when the user has none. */
export async function getAvatarUrl(kaid: string): Promise<string | null> {
  const d = await call<{ user: { avatar: { imageSrc: string | null } | null } | null }>("avatarDataForProfile", {
    kaid,
  });
  const src = d.user?.avatar?.imageSrc;
  if (!src) return null;
  return src.startsWith("/") ? `${KHAN_ORIGIN}${src}` : src;
}

// ---------------------------------------------------------------- courses

export type UnitProgress = {
  curationNode: { id: string; relativeUrl: string; title: string };
  currentMastery: { percentage: number; skillsProficient: number; skillsTotal: number } | null;
  lastWorkedOn: string | null;
};

export type CourseProgressRow = {
  curationNode: { id: string; relativeUrl: string; title: string; iconPath: string | null };
  unitProgresses: UnitProgress[];
};

export async function getMyCourses(): Promise<CourseProgressRow[]> {
  const d = await call<{ user: { classPickerCourseProgresses: CourseProgressRow[] } | null }>("MyCourses");
  return d.user?.classPickerCourseProgresses ?? [];
}

// ---------------------------------------------------------------- course picker

export type PickerSubject = { id: string; title: string };
export type PickerDomain = { slug: string; title: string; subjects: PickerSubject[] };

/**
 * What Khan's course picker shows: every selectable course grouped by domain (`classPicker.domains`),
 * the courses the learner already has (preselected) and their grade level (kept on save).
 */
export type CoursePicker = {
  domains: PickerDomain[];
  selectedIds: string[];
  gradeLevelId: string | null;
};

export async function getCoursePicker(): Promise<CoursePicker> {
  const d = await call<{
    classPicker: { domains: PickerDomain[] } | null;
    user: { selfSelectedGradeLevel: string | null; classPickerCourseProgresses: CourseProgressRow[] } | null;
  }>("MyCourses");
  const domains = d.classPicker?.domains ?? [];
  const selectable = new Set(domains.flatMap((domain) => domain.subjects.map((s) => s.id)));
  const current = d.user?.classPickerCourseProgresses ?? [];
  return {
    domains,
    // Khan keeps only the current courses that are in the catalog as preselected.
    selectedIds: current.map((row) => row.curationNode.id).filter((id) => selectable.has(id)),
    gradeLevelId: d.user?.selfSelectedGradeLevel ?? null,
  };
}

/**
 * Replaces the learner's course list with `courseIds` (Khan's setUserCourses mutation). The grade level
 * is passed back unchanged, as Khan's picker does when the learner has already chosen one.
 */
export async function saveUserCourses(courseIds: string[], gradeLevelId: string | null): Promise<void> {
  const d = await call<{ setUserCourses: { error: { code: string } | null } | null }>("setUserCourses", {
    courseIds,
    gradeLevelId,
  });
  const error = d.setUserCourses?.error;
  if (error) throw new Error(`Khan could not save your courses (${error.code}).`);
}

// ---------------------------------------------------------------- activity

export type ActivitySession = {
  id: string;
  title: string;
  subtitle: string | null;
  /** ISO timestamp. */
  eventTimestamp: string;
  durationMinutes: number | null;
  activityKind: { id: string } | null;
  /** Mastery (exercise) sessions only. */
  correctCount?: number | null;
  problemCount?: number | null;
  skillLevels?: { before: string; after: string }[];
};

export type ActivityPage = {
  exerciseMinutes: number;
  totalMinutes: number;
  sessions: ActivitySession[];
  nextCursor: string | null;
};

/** One page of the activity log between two `YYYY-MM-DD` dates. Pass the previous `nextCursor` as `after`. */
export async function getActivity(args: {
  kaid: string;
  startDate: string;
  endDate: string;
  after?: string;
}): Promise<ActivityPage> {
  const d = await call<{
    user: {
      activityLogV2: {
        time: { exerciseMinutes: number; totalMinutes: number };
        activitySessions: { sessions: ActivitySession[]; pageInfo: { nextCursor: string | null } };
      };
    } | null;
  }>("ActivitySessionsV2Query", {
    studentKaid: args.kaid,
    startDate: args.startDate,
    endDate: args.endDate,
    after: args.after,
    pageSize: 20,
  });
  const log = d.user?.activityLogV2;
  return {
    exerciseMinutes: log?.time.exerciseMinutes ?? 0,
    totalMinutes: log?.time.totalMinutes ?? 0,
    sessions: log?.activitySessions.sessions ?? [],
    nextCursor: log?.activitySessions.pageInfo.nextCursor ?? null,
  };
}

// ---------------------------------------------------------------- teachers

export type Coach = { id: string; kaid: string; nickname: string; username: string | null; profileRoot: string };

export async function getCoaches(kaid: string): Promise<{ coaches: Coach[]; pending: Coach[] }> {
  const d = await call<{ user: { coaches: Coach[]; pendingCoaches: Coach[] } | null }>("getUserCoaches", { kaid });
  return { coaches: d.user?.coaches ?? [], pending: d.user?.pendingCoaches ?? [] };
}

// ---------------------------------------------------------------- badges

export type Badge = {
  badgeCategory: number;
  description: string;
  fullDescription: string;
  name: string;
  slug: string;
  isRetired: boolean;
  isCustom: boolean;
  icons: { compactUrl: string; emailUrl: string; smallUrl: string };
};

export type EarnedBadge = { count: number; lastEarnedDate: string | null; badge: Badge };

/** Every badge Khan lists, plus the ones this user has earned. */
export async function getBadges(kaid: string): Promise<{ earned: EarnedBadge[]; all: Badge[] }> {
  const d = await call<{ user: { badges: EarnedBadge[] } | null; allBadges: Badge[] }>("getCombinedBadges", {
    kaid,
    spotlightBadgeSlug: "",
  });
  return { earned: d.user?.badges ?? [], all: d.allBadges };
}
