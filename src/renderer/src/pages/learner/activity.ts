// The learner activity log for the Progress page. Same operation as api/learner.ts, typed with the
// fields this page reads (`task.isRestarted` marks a "Used Start over" session).
import { call } from "@/api/khan";
import type { DateRange } from "@/pages/learner/format";

export type ActivitySession = {
  id: string;
  title: string;
  subtitle: string | null;
  /** ISO timestamp. */
  eventTimestamp: string;
  durationMinutes: number | null;
  activityKind: { id: string } | null;
  /** Mastery sessions only. */
  correctCount?: number | null;
  problemCount?: number | null;
  skillLevels?: { before: string; after: string }[];
  task?: { isRestarted: boolean } | null;
};

export type ActivityPage = {
  exerciseMinutes: number;
  totalMinutes: number;
  sessions: ActivitySession[];
  nextCursor: string | null;
};

/** One page of the activity log for a date range. Pass the previous `nextCursor` as `after`. */
export async function getActivityPage(args: {
  kaid: string;
  range: DateRange;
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
    startDate: args.range.startDate,
    endDate: args.range.endDate,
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
