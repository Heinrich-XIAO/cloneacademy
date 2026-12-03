import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { Course } from "@/api/khan";
import { learnLink } from "@/routes";
import { CourseDisc } from "./icons";
import { unitSlugOf } from "./model";

/** The course's unit list, shown beside the course and unit pages. The current row is highlighted. */
export function CourseNav({ course, unitSlug }: { course: Course; unitSlug?: string }) {
  const courseSelected = unitSlug === undefined;
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setExpanded(false);
  }, [unitSlug, course.id]);

  return (
    <nav className="course-panel" aria-label="Course units" data-expanded={expanded ? "true" : "false"}>
      <div className="course-panel-top">
        <Link
          to={learnLink(course.relativeUrl)}
          className={`course-panel-head${courseSelected ? " is-current" : ""}`}
          aria-current={courseSelected ? "page" : undefined}
        >
          <CourseIcon iconPath={course.iconPath} />
          <span className="course-panel-title">
            <span className="course-panel-name">{course.translatedTitle}</span>
            <span className="course-panel-count">{course.unitChildren.length} units</span>
          </span>
        </Link>
        <button
          type="button"
          className="course-panel-toggle"
          aria-expanded={expanded}
          aria-label={expanded ? "Hide course units" : "Show course units"}
          onClick={() => setExpanded((v) => !v)}
        >
          <span>Units</span>
          <svg viewBox="0 0 12 8" width="12" height="8" aria-hidden="true">
            <path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      <ol className="course-panel-units">
        {course.unitChildren.map((unit, i) => {
          const selected = unitSlug === unitSlugOf(unit);
          return (
            <li key={unit.id}>
              <Link
                to={learnLink(unit.relativeUrl)}
                className={`course-panel-unit${selected ? " is-current" : ""}`}
                aria-current={selected ? "page" : undefined}
              >
                <span className="course-panel-unit-label">Unit {i + 1}</span>
                <span className="course-panel-unit-title">{unit.translatedTitle}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Khan's course icon when the course has one and it loads; otherwise a neutral disc. */
export function CourseIcon({ iconPath }: { iconPath: string | null }) {
  const [failed, setFailed] = useState(false);
  if (!iconPath || failed) return <CourseDisc size={46} />;
  return <img className="course-icon" src={iconPath} alt="" width={46} height={46} onError={() => setFailed(true)} />;
}
