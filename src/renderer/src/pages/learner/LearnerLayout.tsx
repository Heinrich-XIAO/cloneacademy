import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { openOnKhan, type User } from "@/api/khan";
import { getAvatarUrl } from "@/api/learner";
import { useAuth } from "@/auth";
import { EmptyState } from "@/components/EmptyState";
import { useAsync } from "@/hooks/useAsync";
import { BADGE_CATEGORIES, badgeCountsByCategory } from "./format";
import "./learner.css";

export type LearnerSection = "courses" | "progress" | "profile" | "teachers";

const NAV_GROUPS: { label: string; items: { section: LearnerSection; to: string; label: string }[] }[] = [
  { label: "My stuff", items: [{ section: "courses", to: "/courses", label: "Courses" }] },
  {
    label: "My account",
    items: [
      { section: "progress", to: "/progress", label: "Progress" },
      { section: "profile", to: "/profile", label: "Profile" },
      { section: "teachers", to: "/teachers", label: "Teachers" },
    ],
  },
];

/**
 * Khan's learner frame: the grey profile band, the left section nav and the main column.
 * `children` renders only once there is a signed-in account; guests get a sign-in prompt instead.
 */
export function LearnerLayout({ active, children }: { active: LearnerSection; children: (user: User) => ReactNode }) {
  const { user } = useAuth();
  const avatar = useAsync(() => (user ? getAvatarUrl(user.kaid) : Promise.resolve(null)), [user?.kaid]);

  return (
    <div className="learner">
      {user && (
        <section className="learner-band" aria-label="Profile summary">
          <div className="learner-wrap band-inner">
            <div className="band-identity">
              {avatar.data ? (
                <img className="band-avatar" src={avatar.data} alt="" />
              ) : (
                <span className="band-avatar is-fallback" aria-hidden />
              )}
              <div className="band-text">
                <h1 className="band-name">{user.nickname}</h1>
                <p className="band-sub">
                  {user.username ?? "Pick a username"} -{" "}
                  {user.bio ? (
                    <span>{user.bio}</span>
                  ) : (
                    <button className="band-link" type="button" onClick={() => void openOnKhan("/settings/account")}>
                      Add your bio
                    </button>
                  )}
                </p>
              </div>
            </div>
            <div className="band-side">
              <button
                className="btn btn-secondary btn-sm band-edit"
                type="button"
                onClick={() => void openOnKhan("/settings/account")}
              >
                Edit Profile
              </button>
              <div className="band-stats">
                <span className="energy-chip">{user.points.toLocaleString("en-US")}</span>
                <BadgeMiniRow counts={badgeCountsByCategory(user.badgeCounts)} />
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="learner-wrap learner-body">
        <nav className="learner-nav" aria-label="Learner pages">
          {NAV_GROUPS.map((group) => (
            <div className="nav-section" key={group.label}>
              <span className="nav-label">{group.label}</span>
              {group.items.map((item) => {
                const current = item.section === active;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`nav-link${current ? " is-active" : ""}`}
                    aria-current={current ? "page" : undefined}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <main className="learner-main">
          {user ? (
            children(user)
          ) : (
            <EmptyState
              title="Sign in to see your profile"
              body="Your courses, progress, teachers and badges show up here once you are signed in."
              action={
                <Link className="btn btn-primary" to="/login">
                  Sign in
                </Link>
              }
            />
          )}
        </main>
      </div>
    </div>
  );
}

function BadgeMiniRow({ counts }: { counts: number[] }) {
  return (
    <ul className="badge-mini" aria-label="Badge counts">
      {BADGE_CATEGORIES.map((category) => (
        <li key={category.index}>
          <span className="badge-dot" style={{ background: category.color }} aria-hidden />
          <span>{counts[category.index] ?? 0}</span>
        </li>
      ))}
    </ul>
  );
}

/** A bordered section card with a header row, used on the profile and teachers pages. */
export function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel">
      <header className="panel-head">
        <h2>{title}</h2>
        {action}
      </header>
      <div className="panel-body">{children}</div>
    </section>
  );
}
