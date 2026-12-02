import { Link } from "react-router-dom";
import { openOnKhan } from "@/api/khan";
import { getMyCourses, type CourseProgressRow, type UnitProgress } from "@/api/learner";
import { ErrorState } from "@/components/ErrorState";
import { EmptyState } from "@/components/EmptyState";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import { learnLink } from "@/routes";
import { LearnerLayout } from "@/pages/learner/LearnerLayout";

/** Shown per course before the "See all" link. */
const UNITS_PER_COURSE = 5;

export default function CoursesPage() {
  return <LearnerLayout active="courses">{() => <CoursesContent />}</LearnerLayout>;
}

function CoursesContent() {
  const courses = useAsync(() => getMyCourses(), []);

  return (
    <>
      <div className="learner-title-row">
        <h1 className="learner-title">My courses</h1>
        <button className="btn btn-primary btn-sm" type="button" onClick={() => void openOnKhan("/profile/me/courses")}>
          Edit Courses
        </button>
      </div>

      {courses.loading ? (
        <Loading label="Loading your courses…" />
      ) : courses.error ? (
        <ErrorState error={courses.error} onRetry={courses.reload} />
      ) : (courses.data ?? []).length === 0 ? (
        <EmptyState title="No courses yet" body="Courses you start on Khan Academy show up here." />
      ) : (
        <div className="courses-grid">
          {(courses.data ?? []).map((row) => (
            <CourseBlock key={row.curationNode.id} row={row} />
          ))}
        </div>
      )}

      <button className="btn btn-secondary add-course" type="button" onClick={() => void openOnKhan("/profile/me/courses")}>
        Add another course
      </button>
    </>
  );
}

function CourseBlock({ row }: { row: CourseProgressRow }) {
  const units = row.unitProgresses;
  const resume = mostRecentUnfinished(units);

  return (
    <section>
      <div className="course-head">
        <h2>
          <Link to={learnLink(row.curationNode.relativeUrl)}>{row.curationNode.title}</Link>
        </h2>
        <button
          className="text-link"
          type="button"
          onClick={() => void openOnKhan(row.curationNode.relativeUrl)}
        >
          See all ({units.length})
        </button>
      </div>
      <ol className="unit-track">
        {units.slice(0, UNITS_PER_COURSE).map((unit) => {
          const pct = unit.currentMastery?.percentage;
          return (
            <li className="unit-row" key={unit.curationNode.id}>
              <span className="unit-dot" aria-hidden>
                {row.curationNode.iconPath && <img src={row.curationNode.iconPath} alt="" />}
              </span>
              <div className="unit-text">
                <Link className="unit-name" to={learnLink(unit.curationNode.relativeUrl)}>
                  {unit.curationNode.title}
                </Link>
                {pct !== undefined && <span className="unit-pct">{pct}% Proficient</span>}
              </div>
              {resume?.curationNode.id === unit.curationNode.id && (
                <Link className="btn btn-primary" to={learnLink(unit.curationNode.relativeUrl)}>
                  Resume
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The unit the learner worked on most recently and has not finished. */
function mostRecentUnfinished(units: UnitProgress[]): UnitProgress | undefined {
  return units
    .filter((u) => u.lastWorkedOn && (u.currentMastery?.percentage ?? 0) < 100)
    .sort((a, b) => (b.lastWorkedOn ?? "").localeCompare(a.lastWorkedOn ?? ""))[0];
}
