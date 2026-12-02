import { useEffect, useState } from "react";
import { openOnKhan } from "@/api/khan";
import { ErrorState } from "@/components/ErrorState";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import { masteryOf, type MasteryKind } from "@/pages/course/model";
import { type ActivitySession, getActivityPage, type ActivityPage } from "@/pages/learner/activity";
import { Dropdown, type DropdownOption } from "@/pages/learner/Dropdown";
import { LearnerLayout } from "@/pages/learner/LearnerLayout";
import { calendarWeekRange, calendarYearRange, capitalize, dateRange, formatActivityDate, type DateRange } from "@/pages/learner/format";

/** Khan's order of skill levels, lowest first. "unfamiliar" is a skill nobody has touched. */
const LEVEL_ORDER = ["unfamiliar", "attempted", "familiar", "proficient", "mastered"];

/** Sessions that are quizzes, unit tests or challenges rather than practice or content. */
const TEST_KINDS = new Set(["TopicQuiz", "TopicUnitTest", "CourseChallenge", "MasteryChallenge"]);

const RANGES: { label: string; range: (now?: Date) => DateRange }[] = [
  { label: "This week", range: (now) => calendarWeekRange(now) },
  { label: "Last 30 days", range: (now) => dateRange(30, now) },
  { label: "This year", range: (now) => calendarYearRange(now) },
];

const CONTENT_OPTIONS: DropdownOption<string>[] = [
  { value: "all", label: "All content" },
  { value: "Video", label: "Videos" },
  { value: "Article", label: "Articles" },
  { value: "Exercise", label: "Exercises" },
];

const ACTIVITY_OPTIONS: DropdownOption<string>[] = [
  { value: "all", label: "All activities" },
  { value: "tests", label: "Quizzes and tests" },
  { value: "levels", label: "Level changes" },
];

export default function ProgressPage() {
  return <LearnerLayout active="progress">{(user) => <ProgressContent kaid={user.kaid} />}</LearnerLayout>;
}

function ProgressContent({ kaid }: { kaid: string }) {
  const [rangeIndex, setRangeIndex] = useState(0);
  const [content, setContent] = useState("all");
  const [activity, setActivity] = useState("all");
  const range = RANGES[rangeIndex]?.range() ?? calendarWeekRange();

  const first = useAsync(() => getActivityPage({ kaid, range }), [kaid, rangeIndex]);

  // Sessions from "Load more" pages, kept apart from the first page so changing the range resets them.
  const [more, setMore] = useState<{ sessions: ActivitySession[]; cursor: string | null } | null>(null);
  useEffect(() => setMore(null), [rangeIndex]);

  const [loadingMore, setLoadingMore] = useState(false);
  const page: ActivityPage | undefined = first.data;
  const allSessions = [...(page?.sessions ?? []), ...(more?.sessions ?? [])];
  const sessions = allSessions.filter((s) => matchesFilters(s, content, activity));
  const cursor = more ? more.cursor : (page?.nextCursor ?? null);

  async function loadMore() {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const next = await getActivityPage({ kaid, range, after: cursor });
      setMore({ sessions: [...(more?.sessions ?? []), ...next.sessions], cursor: next.nextCursor });
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <>
      <div className="progress-intro">
        <h1 className="learner-title">
          My progress
          <button className="text-link learn-more" type="button" onClick={() => void openOnKhan("/profile/me/progress")}>
            Learn more.
          </button>
        </h1>
        <p>Latest activity may take 10 mins to show below.</p>
      </div>

      <div className="progress-toolbar">
        <Dropdown
          label="Date range"
          value={rangeIndex}
          options={RANGES.map((r, i) => ({ value: i, label: r.label }))}
          onChange={setRangeIndex}
        />
        <Dropdown label="Content" value={content} options={CONTENT_OPTIONS} onChange={setContent} />
        <Dropdown label="Activities" value={activity} options={ACTIVITY_OPTIONS} onChange={setActivity} />

        <div className="totals">
          <span className="total-num">{page?.exerciseMinutes ?? 0}</span>
          <span className="total-label">
            exercise
            <br />
            min
          </span>
        </div>
        <div className="totals">
          <span className="total-num">{page?.totalMinutes ?? 0}</span>
          <span className="total-label">
            total learning
            <br />
            min
          </span>
        </div>
      </div>

      {first.loading ? (
        <Loading label="Loading your activity…" />
      ) : first.error ? (
        <ErrorState error={first.error} onRetry={first.reload} />
      ) : allSessions.length === 0 ? (
        <p className="activity-empty">No activity in this period.</p>
      ) : sessions.length === 0 ? (
        <p className="activity-empty">No activity matches these filters.</p>
      ) : (
        <>
          <table className="activity-table">
            <colgroup>
              <col style={{ width: 290 }} />
              <col style={{ width: 190 }} />
              <col style={{ width: 124 }} />
              <col style={{ width: 70 }} />
              <col style={{ width: 110 }} />
              <col style={{ width: 60 }} />
            </colgroup>
            <thead>
              <tr>
                <th className="col-activity">Activity</th>
                <th>Date</th>
                <th>Level</th>
                <th className="num">Change</th>
                <th className="num">Correct/total problems</th>
                <th className="num">Time (min)</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <SessionRow key={s.id} session={s} />
              ))}
            </tbody>
          </table>
          {cursor && (
            <button className="btn btn-secondary load-more" type="button" disabled={loadingMore} onClick={() => void loadMore()}>
              {loadingMore ? "Loading…" : "Load more"}
            </button>
          )}
        </>
      )}
    </>
  );
}

/** Content and activity filters, applied to the sessions already loaded. */
function matchesFilters(session: ActivitySession, content: string, activity: string): boolean {
  const kind = session.activityKind?.id ?? "";
  if (content !== "all" && kind !== content) return false;
  if (activity === "tests" && !TEST_KINDS.has(kind)) return false;
  if (activity === "levels" && levelGain(session) === 0) return false;
  return true;
}

/** How many skills moved up a level in this session. */
function levelGain(session: ActivitySession): number {
  return (session.skillLevels ?? []).filter(
    (change) => LEVEL_ORDER.indexOf(change.after) > LEVEL_ORDER.indexOf(change.before),
  ).length;
}

function SessionRow({ session }: { session: ActivitySession }) {
  const kind = session.activityKind?.id ?? "";
  const isExercise = kind === "Exercise";
  const isTest = TEST_KINDS.has(kind);
  const level = session.skillLevels?.[0]?.after;
  const gain = levelGain(session);
  const correct =
    session.correctCount != null && session.problemCount != null
      ? `${session.correctCount}/${session.problemCount}`
      : "–";

  return (
    <tr>
      <td className="col-activity">
        <div className="activity-title">
          {isExercise ? (
            <svg viewBox="0 0 16 16" aria-hidden>
              <path d="M2.5 13.5l.8-3.2 7.4-7.4 2.4 2.4-7.4 7.4z" />
            </svg>
          ) : isTest ? (
            <svg viewBox="0 0 16 16" aria-hidden>
              <path d="M8 1.8l1.8 3.9 4.2.5-3.1 2.9.8 4.2L8 11.2l-3.7 2.1.8-4.2-3.1-2.9 4.2-.5z" />
            </svg>
          ) : (
            <span className="activity-title-dot" aria-hidden />
          )}
          <span>
            <span className="activity-name">{session.title}</span>
            {session.subtitle && <span className="activity-sub">{session.subtitle}</span>}
          </span>
        </div>
      </td>
      <td>
        <div>{formatActivityDate(session.eventTimestamp)}</div>
        {session.task?.isRestarted && <div className="activity-note">Used &quot;Start over&quot;</div>}
      </td>
      <td>
        {isTest && level ? (
          <button className="details-link" type="button" onClick={() => void openOnKhan("/profile/me/progress")}>
            Details
          </button>
        ) : level ? (
          <LevelCell level={level} />
        ) : (
          "–"
        )}
      </td>
      <td className="num">{gain > 0 ? `+ ${gain}` : "–"}</td>
      <td className="num">{correct}</td>
      <td className="num">{session.durationMinutes ?? "–"}</td>
    </tr>
  );
}

/** A skill level as Khan's mastery tile with its name. */
function LevelCell({ level }: { level: string }) {
  const kind: MasteryKind = masteryOf(level);
  return (
    <span className="level-cell">
      <span className={`level-tile tile-${kind}`} aria-hidden />
      <span>{capitalize(level)}</span>
    </span>
  );
}
