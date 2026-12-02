import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { openOnKhan } from "@/api/khan";
import { getBadges, type Badge } from "@/api/learner";
import { ErrorState } from "@/components/ErrorState";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import { LearnerLayout } from "@/pages/learner/LearnerLayout";
import { BADGE_CATEGORIES } from "@/pages/learner/format";
import { CategoryIcon } from "@/pages/learner/CategoryIcon";

export default function BadgesPage() {
  return <LearnerLayout active="profile">{(user) => <BadgesContent kaid={user.kaid} />}</LearnerLayout>;
}

function BadgesContent({ kaid }: { kaid: string }) {
  const data = useAsync(() => getBadges(kaid), [kaid]);
  const [selected, setSelected] = useState<number>(BADGE_CATEGORIES[0].index);

  const category = BADGE_CATEGORIES.find((c) => c.index === selected) ?? BADGE_CATEGORIES[0];
  const badges = useMemo(
    () => (data.data?.all ?? []).filter((b) => b.badgeCategory === category.index && !b.isRetired),
    [data.data, category.index],
  );
  // Khan marks a badge as earned when the learner has it; every other badge is shown locked.
  const earnedBySlug = useMemo(
    () => new Map((data.data?.earned ?? []).map((e) => [e.badge.slug, e] as const)),
    [data.data],
  );

  return (
    <>
      <Link className="back-link" to="/profile">
        &lt; Profile
      </Link>
      <h1 className="learner-title badges-title">Badges</h1>

      {data.loading ? (
        <Loading label="Loading badges…" />
      ) : data.error ? (
        <ErrorState error={data.error} onRetry={data.reload} />
      ) : (
        <>
          <div className="category-tabs" role="group" aria-label="Badge categories">
            {BADGE_CATEGORIES.map((c) => (
              <button
                key={c.index}
                className="category-tab"
                type="button"
                aria-pressed={c.index === category.index}
                onClick={() => setSelected(c.index)}
              >
                <CategoryIcon index={c.index} />
                <span>{c.name}</span>
              </button>
            ))}
          </div>

          <div className="badges-toolbar">
            <button className="check-link" type="button" onClick={() => void openOnKhan("/profile/me/badges")}>
              Check for new badges and avatars
            </button>
          </div>

          <div className="badges-heading">
            <h2>{category.name}</h2>
            <p>{category.description}</p>
          </div>

          <div className="badge-cards">
            {badges.map((badge) => (
              <BadgeCard key={badge.slug} badge={badge} earned={earnedBySlug.has(badge.slug)} />
            ))}
          </div>
        </>
      )}
    </>
  );
}

function BadgeCard({ badge, earned }: { badge: Badge; earned: boolean }) {
  return (
    <article className={`badge-card${earned ? " is-earned" : " is-locked"}`}>
      <img src={badge.icons.compactUrl} alt="" />
      <div className="badge-card-text">
        <h3>{badge.description}</h3>
        <p>{badge.fullDescription}</p>
      </div>
    </article>
  );
}
