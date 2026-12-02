import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { openOnKhan } from "@/api/khan";
import { getBadges, type Badge } from "@/api/learner";
import { ErrorState } from "@/components/ErrorState";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import { LearnerLayout } from "@/pages/learner/LearnerLayout";
import { BADGE_CATEGORIES } from "@/pages/learner/format";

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
  // Each category's tab shows the first badge's icon from Khan.
  const iconFor = (index: number): string | undefined =>
    data.data?.all.find((b) => b.badgeCategory === index && !b.isRetired)?.icons.compactUrl;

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
            {BADGE_CATEGORIES.map((c) => {
              const icon = iconFor(c.index);
              return (
                <button
                  key={c.index}
                  className="category-tab"
                  type="button"
                  aria-pressed={c.index === category.index}
                  onClick={() => setSelected(c.index)}
                >
                  {icon ? (
                    <img src={icon} alt="" />
                  ) : (
                    <span className="badge-dot" style={{ background: c.color }} aria-hidden />
                  )}
                  <span>{c.name}</span>
                </button>
              );
            })}
          </div>

          <div className="badges-toolbar">
            <button className="text-link" type="button" onClick={() => void openOnKhan("/profile/me/badges")}>
              Check for new badges and avatars
            </button>
          </div>

          <div className="badges-heading">
            <h2>{category.name}</h2>
          </div>

          <div className="badge-cards">
            {badges.map((badge) => (
              <BadgeCard key={badge.slug} badge={badge} />
            ))}
          </div>
        </>
      )}
    </>
  );
}

function BadgeCard({ badge }: { badge: Badge }) {
  return (
    <article className="badge-card">
      <img src={badge.icons.compactUrl} alt="" />
      <div className="badge-card-text">
        <h3>{badge.description}</h3>
        <p>{badge.fullDescription}</p>
      </div>
    </article>
  );
}
