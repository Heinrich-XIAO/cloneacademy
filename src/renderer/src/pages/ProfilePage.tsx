import { Link } from "react-router-dom";
import { openOnKhan } from "@/api/khan";
import { useAuth } from "@/auth";
import { EmptyState } from "@/components/EmptyState";

const BADGE_NAMES = ["Meteorite", "Moon", "Earth", "Sun", "Black Hole", "Challenge"];

/** Khan stores badge counts as a JSON object keyed by category index ("0" … "5"). */
function parseBadgeCounts(json: string): number[] {
  try {
    const counts = JSON.parse(json) as Record<string, number | undefined>;
    return BADGE_NAMES.map((_, i) => counts[String(i)] ?? 0);
  } catch {
    return BADGE_NAMES.map(() => 0);
  }
}

function formatJoined(iso: string): string | null {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export default function ProfilePage() {
  const { user, streak, guest } = useAuth();

  if (!user) {
    return (
      <EmptyState
        title={guest ? "Profiles need an account" : "Not signed in"}
        body="Sign in to see your points, streak and badges."
        action={
          <Link className="btn btn-primary" to="/login">
            Sign in
          </Link>
        }
      />
    );
  }

  const joined = formatJoined(user.joined);
  const badges = parseBadgeCounts(user.badgeCounts);

  return (
    <>
      <header className="profile-header">
        <div className="avatar" aria-hidden>
          {user.nickname.charAt(0).toUpperCase()}
        </div>
        <div>
          <h1>{user.nickname}</h1>
          <p className="muted small">
            {user.username && <>@{user.username}</>}
            {user.username && joined && " · "}
            {joined && <>Joined {joined}</>}
          </p>
        </div>
      </header>
      {user.bio && <p className="prose">{user.bio}</p>}

      <div className="stats-row">
        <div className="card stat">
          <div className="stat-label">Points</div>
          <div className="stat-value">{user.points.toLocaleString()}</div>
        </div>
        <div className="card stat">
          <div className="stat-label">Videos completed</div>
          <div className="stat-value">{user.countVideosCompleted.toLocaleString()}</div>
        </div>
        <div className="card stat">
          <div className="stat-label">Current streak</div>
          <div className="stat-value">🔥 {streak?.length ?? 0}</div>
        </div>
        <div className="card stat">
          <div className="stat-label">Longest streak</div>
          <div className="stat-value">{streak?.longestLength ?? 0}</div>
        </div>
      </div>

      <section className="section">
        <h2>Badges</h2>
        <div className="badge-grid">
          {BADGE_NAMES.map((name, i) => {
            const count = badges[i] ?? 0;
            return (
              <div key={name} className={`card badge-tile${count === 0 ? " is-empty" : ""}`}>
                <div className="stat-label">{name}</div>
                <div className="stat-value">{count}</div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="profile-footer">
        <button className="btn btn-ghost" type="button" onClick={() => void openOnKhan("/profile/me")}>
          View on Khan Academy ↗
        </button>
      </div>
    </>
  );
}
