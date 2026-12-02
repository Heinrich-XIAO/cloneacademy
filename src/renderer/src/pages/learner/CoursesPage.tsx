import { useState } from "react";
import { Link } from "react-router-dom";
import { getMyCourses, type CourseProgressRow, type UnitProgress } from "@/api/learner";
import { ErrorState } from "@/components/ErrorState";
import { EmptyState } from "@/components/EmptyState";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import { learnLink } from "@/routes";
import { LearnerLayout } from "@/pages/learner/LearnerLayout";
import { CoursePickerModal } from "@/pages/learner/CoursePicker";

/** Units shown per course: a window around the unit to resume, so the learner sees where they are. */
const UNITS_PER_COURSE = 5;

export default function CoursesPage() {
  return <LearnerLayout active="courses">{() => <CoursesContent />}</LearnerLayout>;
}

function CoursesContent() {
  const courses = useAsync(() => getMyCourses(), []);
  const [picker, setPicker] = useState<"Edit courses" | "Add courses" | null>(null);

  return (
    <>
      <div className="learner-title-row">
        <h1 className="learner-title">My courses</h1>
        <button className="btn btn-secondary btn-sm" type="button" onClick={() => setPicker("Edit courses")}>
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

      <button className="btn btn-secondary add-course" type="button" onClick={() => setPicker("Add courses")}>
        Add another course
      </button>

      {picker && (
        <CoursePickerModal
          title={picker}
          onClose={() => setPicker(null)}
          onSaved={() => {
            setPicker(null);
            courses.reload();
          }}
        />
      )}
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
        <Link className="text-link" to={learnLink(row.curationNode.relativeUrl)}>
          See all ({units.length})
        </Link>
      </div>
      <ol className="unit-track">
        {unitWindow(units, resume).map((unit) => {
          const pct = proficientPercent(unit);
          return (
            <li className="unit-row" key={unit.curationNode.id}>
              <span className="unit-dot" aria-hidden>
                {row.curationNode.iconPath && <img src={row.curationNode.iconPath} alt="" />}
              </span>
              <div className="unit-text">
                <Link className="unit-name" to={learnLink(unit.curationNode.relativeUrl)}>
                  {unit.curationNode.title}
                </Link>
                {pct > 0 ? <span className="unit-pct">{pct}% Proficient</span> : null}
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

/**
 * The units to show: up to UNITS_PER_COURSE, starting two units before the one to resume (or at the
 * top when that is not possible), so the resume point sits inside the window.
 */
function unitWindow(units: UnitProgress[], resume: UnitProgress | undefined): UnitProgress[] {
  const resumeIndex = resume ? units.indexOf(resume) : 0;
  const start = Math.max(0, Math.min(resumeIndex - 2, units.length - UNITS_PER_COURSE));
  return units.slice(start, start + UNITS_PER_COURSE);
}

/** Share of the unit's skills at Proficient or above, as Khan shows it (skills, not mastery points). */
function proficientPercent(unit: UnitProgress): number {
  const mastery = unit.currentMastery;
  if (!mastery || !mastery.skillsTotal) return 0;
  return Math.round((mastery.skillsProficient / mastery.skillsTotal) * 100);
}

/** The unit the learner worked on most recently and has not finished. */
function mostRecentUnfinished(units: UnitProgress[]): UnitProgress | undefined {
  return units
    .filter((u) => u.lastWorkedOn && (u.currentMastery?.percentage ?? 0) < 100)
    .sort((a, b) => (b.lastWorkedOn ?? "").localeCompare(a.lastWorkedOn ?? ""))[0];
}
