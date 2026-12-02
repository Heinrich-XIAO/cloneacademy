import { Link } from "react-router-dom";
import { openOnKhan, type User } from "@/api/khan";
import { LearnerLayout, Panel } from "@/pages/learner/LearnerLayout";
import { BADGE_CATEGORIES, badgeCountsByCategory, relativeFromNow } from "@/pages/learner/format";

/** Khan's "My profile" dashboard: showcase, badge counts, discussion and projects. */
export default function ProfilePage() {
  return <LearnerLayout active="profile">{(user) => <ProfileContent user={user} />}</LearnerLayout>;
}

function ProfileContent({ user }: { user: User }) {
  const counts = badgeCountsByCategory(user.badgeCounts);
  const joined = relativeFromNow(user.joined);

  return (
    <>
      <h1 className="learner-title">My profile</h1>
      <div className="card-grid">
        <div className="card-column">
          <Panel title="Showcase">
            <div className="shelf" aria-label="Showcase badges">
              {Array.from({ length: 5 }, (_, i) => (
                <div className="shield-slot" key={i}>
                  <ShieldIcon />
                </div>
              ))}
            </div>
            <h3 className="stats-title">User Statistics</h3>
            <dl className="stat-list">
              <div>
                <dt>Date joined</dt>
                <dd>{joined ?? "Unknown"}</dd>
              </div>
              <div>
                <dt>Energy points earned</dt>
                <dd>
                  <span className="energy-chip is-dark">{user.points.toLocaleString("en-US")}</span>
                </dd>
              </div>
              <div>
                <dt>Videos completed</dt>
                <dd>{user.countVideosCompleted.toLocaleString("en-US")}</dd>
              </div>
            </dl>
          </Panel>

          <Panel
            title="Discussion"
            action={
              <button className="text-link" type="button" onClick={() => void openOnKhan("/profile/me")}>
                View all
              </button>
            }
          >
            <p className="discussion-body">This user doesn&apos;t have any discussion activity yet.</p>
          </Panel>
        </div>

        <div className="card-column">
          <Panel
            title="Badge Counts"
            action={
              <Link className="text-link" to="/badges">
                View all
              </Link>
            }
          >
            <div className="count-tiles">
              {BADGE_CATEGORIES.map((category) => (
                <div className="count-tile" key={category.index}>
                  <span>{counts[category.index] ?? 0}</span>
                  <span className="badge-dot" style={{ background: category.color }} aria-label={category.name} role="img" />
                </div>
              ))}
            </div>
            <button
              className="text-link text-link-right panel-footer-link"
              type="button"
              onClick={() => void openOnKhan("/profile/me/badges")}
            >
              Check for new badges and avatars
            </button>
          </Panel>

          <Panel
            title="Projects"
            action={
              <button className="text-link" type="button" onClick={() => void openOnKhan("/computing")}>
                View all
              </button>
            }
          >
            <div className="project-body">
              <div className="project-art" aria-hidden />
              <div className="project-copy">
                <strong>You don&apos;t have any projects yet.</strong>
                <button
                  className="btn btn-primary"
                  type="button"
                  onClick={() => void openOnKhan("/computing/computer-programming")}
                >
                  Learn programming
                </button>
                <button
                  className="btn btn-secondary"
                  type="button"
                  onClick={() => void openOnKhan("/computing/computer-programming/programming")}
                >
                  Create a new program
                </button>
                <span>
                  or{" "}
                  <button
                    className="text-link"
                    type="button"
                    onClick={() => void openOnKhan("/computing/computer-programming/programming")}
                  >
                    browse programs made by other users
                  </button>
                </span>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}

/** An empty shield outline, drawn here rather than copied from Khan's artwork. */
function ShieldIcon() {
  return (
    <svg viewBox="0 0 56 66" aria-hidden>
      <path
        d="M28 2 L52 10 V34 C52 50 42 59 28 64 C14 59 4 50 4 34 V10 Z"
        fill="#ffffff"
        stroke="#bdbec0"
        strokeWidth="2"
      />
    </svg>
  );
}
