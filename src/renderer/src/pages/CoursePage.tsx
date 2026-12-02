import { useMemo } from "react";
import { getCourse, getCourseProgress, type Course, type CourseProgress } from "@/api/khan";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import { CourseNav } from "@/pages/course/CourseNav";
import { CourseOverview } from "@/pages/course/CourseOverview";
import { masteryByKey, unitSlugOf } from "@/pages/course/model";
import { UnitView } from "@/pages/course/UnitView";
import "@/pages/course/course.css";

type Props = { path: string; unitSlug?: string };

/** A course page (`path` = "math/algebra") or one of its unit pages (`unitSlug` set). */
export default function CoursePage({ path, unitSlug }: Props) {
  const course = useAsync(() => getCourse(path), [path]);
  const courseId = course.data?.id;
  // Progress is optional: guests can't have it, so a failure just leaves the tiles unstarted.
  const progress = useAsync(
    () => (courseId ? getCourseProgress(courseId).catch(() => null) : Promise.resolve(null)),
    [courseId],
  );

  if (course.loading) return <Loading label="Loading course…" />;
  if (course.error) return <ErrorState error={course.error} onRetry={course.reload} />;
  if (!course.data) {
    return <EmptyState title="Course not found" body="Check the link or browse all subjects from Home." />;
  }

  return (
    <CourseView
      key={`${path}|${unitSlug ?? ""}`}
      course={course.data}
      progress={progress.data ?? null}
      unitSlug={unitSlug}
    />
  );
}

function CourseView({ course, progress, unitSlug }: { course: Course; progress: CourseProgress | null; unitSlug?: string }) {
  const masteries = useMemo(() => masteryByKey(progress), [progress]);
  const unitIndex = unitSlug ? course.unitChildren.findIndex((u) => unitSlugOf(u) === unitSlug) : -1;
  const unit = unitIndex >= 0 ? course.unitChildren[unitIndex] : undefined;

  let main;
  if (unitSlug === undefined) {
    main = <CourseOverview course={course} progress={progress} masteries={masteries} />;
  } else if (unit) {
    main = <UnitView course={course} unit={unit} number={unitIndex + 1} masteries={masteries} />;
  } else {
    main = <EmptyState title="Unit not found" body="This unit isn't in the course. Pick one from the list." />;
  }

  return (
    <div className="course-layout">
      <aside className="course-side">
        <CourseNav course={course} unitSlug={unitSlug} />
      </aside>
      <div className="course-main">{main}</div>
    </div>
  );
}
