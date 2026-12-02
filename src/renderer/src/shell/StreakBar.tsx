import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/auth";
import { useStayOnTrack } from "@/pages/course/stayOnTrack";
import { learnLink } from "@/routes";
import { FlameIcon, InfoIcon } from "./icons";
import { useLevel } from "./useLevel";

/** The 62px band under the header: greeting, streak count and optional level progress. Hidden for guests. */
export function StreakBar() {
  const { user, streak } = useAuth();
  const level = useLevel(Boolean(user));
  const stayOnTrack = useStayOnTrack();
  const { pathname } = useLocation();
  if (!user || pathname.startsWith("/search")) return null;

  const weeks = streak?.length ?? 0;
  const pct = level && level.total > 0 ? Math.min(100, (level.done / level.total) * 100) : 0;

  return (
    <div className="streak-bar">
      <div className="streak-bar-inner">
        <h2 className="streak-greeting">
          Hey {user.nickname}, let&apos;s reach week {weeks + 1} of your streak!
        </h2>
        <div className="streak-stats">
          <div className="streak-count" title="Daily streak">
            <FlameIcon />
            <span className="streak-number">{weeks}</span>
            <span className="streak-unit">
              week
              <br />
              streak
            </span>
          </div>
          {level && (
            <>
              <span className="streak-divider" aria-hidden />
              <span className="streak-arrow" aria-hidden />
              <div className="level">
                <div className="level-title">
                  Level {level.level}
                  <InfoIcon />
                </div>
                <div className="level-row">
                  <div
                    className="level-track"
                    role="progressbar"
                    aria-label="Level progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(pct)}
                  >
                    <div className="level-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="level-count">
                    <b>{level.done}</b> /{level.total} skills
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
        {stayOnTrack && (
          <Link className="stay-on-track" to={learnLink(stayOnTrack)}>
            Stay on track
          </Link>
        )}
      </div>
    </div>
  );
}
