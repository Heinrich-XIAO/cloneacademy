import { useMemo } from "react";
import { Link } from "react-router-dom";
import { getCatalog, getCoursesMastery, type CourseMastery, type MenuCourse } from "@/api/khan";
import { useAuth } from "@/auth";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { Loading } from "@/components/Loading";
import { ProgressBar } from "@/components/ProgressBar";
import { useAsync } from "@/hooks/useAsync";
import { learnLink } from "@/routes";

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default function HomePage() {
  const { user, streak } = useAuth();
  const signedIn = user !== null;

  const catalog = useAsync(() => getCatalog(), []);
  const allCourses = useMemo<MenuCourse[]>(
    () => (catalog.data ?? []).flatMap((category) => category.children).filter((c) => !c.nonContentLink),
    [catalog.data],
  );
  const slugs = useMemo(() => allCourses.map((c) => c.slug), [allCourses]);

  // Guests have no progress to show, so the mastery query is only for signed-in accounts.
  const mastery = useAsync(
    () => (signedIn && slugs.length > 0 ? getCoursesMastery(slugs) : Promise.resolve<CourseMastery[]>([])),
    [signedIn, slugs],
  );

  const startedCourses = useMemo(() => {
    const masteryBySlug = new Map<string, CourseMastery["currentMastery"]>(
      (mastery.data ?? []).map((m) => [m.curationNode.slug, m.currentMastery]),
    );
    return allCourses.flatMap((course) => {
      const current = masteryBySlug.get(course.slug);
      return current && (current.percentage > 0 || current.skillsProficient > 0) ? [{ course, current }] : [];
    });
  }, [allCourses, mastery.data]);

  return (
    <>
      <header className="page-header">
        <p className="eyebrow">{greeting()}</p>
        <h1>{user ? `Welcome back, ${user.nickname}` : "Welcome to CloneAcademy"}</h1>
      </header>

      {user && (
        <div className="stats-row">
          <div className="card stat">
            <div className="stat-label">Points</div>
            <div className="stat-value">{user.points.toLocaleString()}</div>
          </div>
          <div className="card stat">
            <div className="stat-label">Day streak</div>
            <div className="stat-value">🔥 {streak?.length ?? 0}</div>
          </div>
          <div className="card stat">
            <div className="stat-label">Videos completed</div>
            <div className="stat-value">{user.countVideosCompleted.toLocaleString()}</div>
          </div>
        </div>
      )}

      {user && (
        <section className="section">
          <h2>Your courses</h2>
          {catalog.loading || mastery.loading ? (
            <Loading label="Loading your progress…" />
          ) : mastery.error ? (
            <ErrorState error={mastery.error} onRetry={mastery.reload} />
          ) : startedCourses.length === 0 ? (
            <EmptyState
              title="No courses started yet"
              body="Pick a course below to begin. Your progress will show up here."
            />
          ) : (
            <div className="grid-cards">
              {startedCourses.map(({ course, current }) => (
                <Link key={course.href} to={learnLink(course.href)} className="card card-link">
                  <h3>{course.translatedTitle}</h3>
                  <ProgressBar value={current.percentage} label={`${course.translatedTitle} mastery`} />
                  <p className="muted small">
                    {Math.round(current.percentage)}% mastered · {current.skillsProficient} of {current.skillsTotal} skills
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="section">
        <h2>Explore</h2>
        {catalog.loading ? (
          <Loading label="Loading subjects…" />
        ) : catalog.error ? (
          <ErrorState error={catalog.error} onRetry={catalog.reload} />
        ) : (
          (catalog.data ?? []).map((category) => {
            const courses = category.children.filter((c) => !c.nonContentLink);
            if (courses.length === 0) return null;
            return (
              <div key={category.href} className="explore-group">
                <h3>{category.translatedTitle}</h3>
                <div className="chip-row">
                  {courses.map((course) => (
                    <Link key={course.href} to={learnLink(course.href)} className="chip chip-link">
                      {course.translatedTitle}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </section>
    </>
  );
}
