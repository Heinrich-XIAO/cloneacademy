import { useEffect, useState } from "react";
import { openOnKhan } from "@/api/khan";
import { getActivity, type ActivityPage, type ActivitySession } from "@/api/learner";
import { ErrorState } from "@/components/ErrorState";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import { LearnerLayout } from "@/pages/learner/LearnerLayout";
import { capitalize, dateRange, formatActivityDate } from "@/pages/learner/format";

const RANGES = [
  { label: "This week", days: 7 },
  { label: "Last 30 days", days: 30 },
  { label: "This year", days: 365 },
] as const;

export default function ProgressPage() {
  return <LearnerLayout active="progress">{(user) => <ProgressContent kaid={user.kaid} />}</LearnerLayout>;
}

function ProgressContent({ kaid }: { kaid: string }) {
  const [rangeIndex, setRangeIndex] = useState(0);
  const range = RANGES[rangeIndex] ?? RANGES[0];

  const first = useAsync(() => getActivity({ kaid, ...dateRange(range.days) }), [kaid, rangeIndex]);

  // Sessions from "Load more" pages, kept apart from the first page so changing the range resets them.
  const [more, setMore] = useState<{ sessions: ActivitySession[]; cursor: string | null } | null>(null);
  useEffect(() => setMore(null), [rangeIndex]);

  const [loadingMore, setLoadingMore] = useState(false);
  const page: ActivityPage | undefined = first.data;
  const sessions = [...(page?.sessions ?? []), ...(more?.sessions ?? [])];
  const cursor = more ? more.cursor : (page?.nextCursor ?? null);

  async function loadMore() {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const next = await getActivity({ kaid, ...dateRange(range.days), after: cursor });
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
          <button className="text-link" type="button" onClick={() => void openOnKhan("/profile/me/progress")}>
            Learn more.
          </button>
        </h1>
        <p>Latest activity may take 10 mins to show below.</p>
      </div>

      <div className="progress-toolbar">
        <select
          className="select"
          aria-label="Date range"
          value={rangeIndex}
          onChange={(e) => setRangeIndex(Number(e.target.value))}
        >
          {RANGES.map((r, i) => (
            <option key={r.label} value={i}>
              {r.label}
            </option>
          ))}
        </select>
        <select className="select" aria-label="Content" defaultValue="all">
          <option value="all">All content</option>
        </select>
        <select className="select" aria-label="Activities" defaultValue="all">
          <option value="all">All activities</option>
        </select>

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
            total
            <br />
            learning
          </span>
        </div>
      </div>

      {first.loading ? (
        <Loading label="Loading your activity…" />
      ) : first.error ? (
        <ErrorState error={first.error} onRetry={first.reload} />
      ) : sessions.length === 0 ? (
        <p className="activity-empty">No activity in this period.</p>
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

function SessionRow({ session }: { session: ActivitySession }) {
  const isExercise = session.activityKind?.id === "Exercise";
  const level = session.skillLevels?.[0]?.after;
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
          ) : (
            <span className="activity-title-dot" aria-hidden />
          )}
          <span>
            <span className="activity-name">{session.title}</span>
            {session.subtitle && <span className="activity-sub">{session.subtitle}</span>}
          </span>
        </div>
      </td>
      <td>{formatActivityDate(session.eventTimestamp)}</td>
      <td>{level ? capitalize(level) : "–"}</td>
      <td className="num">–</td>
      <td className="num">{correct}</td>
      <td className="num">{session.durationMinutes ?? "–"}</td>
    </tr>
  );
}
