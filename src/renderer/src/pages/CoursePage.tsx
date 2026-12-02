import { useEffect, useMemo } from "react";
import { getCatalog, getCourse, getCourseProgress, type Course, type CourseProgress, type MenuCategory } from "@/api/khan";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import { CourseNav } from "@/pages/course/CourseNav";
import { CourseOverview } from "@/pages/course/CourseOverview";
import { getNextStepPath } from "@/pages/course/recommendations";
import { masteryByKey, unitSlugOf, upNextUnitId } from "@/pages/course/model";
import { ReadyHint } from "@/pages/course/ReadyHint";
import { setStayOnTrack } from "@/pages/course/stayOnTrack";
import { UnitView } from "@/pages/course/UnitView";
import "@/pages/course/course.css";
import { learnLink } from "@/routes";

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
  // Khan's next step; if it fails the page falls back to its own pick.
  const nextStep = useAsync(
    () => (courseId ? getNextStepPath(courseId).catch(() => null) : Promise.resolve(null)),
    [courseId],
  );
  // The catalog tells us whether Khan has a "Get ready for <course>" course for this subject.
  const catalog = useAsync(() => getCatalog().catch((): MenuCategory[] => []), []);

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
      nextStep={nextStep.data ?? null}
      catalog={catalog.data ?? []}
      unitSlug={unitSlug}
    />
  );
}

type CourseViewProps = {
  course: Course;
  progress: CourseProgress | null;
  nextStep: string | null;
  catalog: MenuCategory[];
  unitSlug?: string;
};

function CourseView({ course, progress, nextStep, catalog, unitSlug }: CourseViewProps) {
  const masteries = useMemo(() => masteryByKey(progress), [progress]);
  const unitIndex = unitSlug ? course.unitChildren.findIndex((u) => unitSlugOf(u) === unitSlug) : -1;
  const unit = unitIndex >= 0 ? course.unitChildren[unitIndex] : undefined;
  const upNextId = upNextUnitId(course, masteries, nextStep);

  // The streak bar's "Stay on track" button points at Khan's next step while this page is shown.
  useEffect(() => {
    setStayOnTrack(nextStep);
    return () => setStayOnTrack(null);
  }, [nextStep]);

  const readyCourse = findReadyCourse(catalog, course);
  const ready = readyCourse ? <ReadyHint to={learnLink(readyCourse.href)} title={readyCourse.translatedTitle} /> : null;

  let main;
  if (unitSlug === undefined) {
    main = <CourseOverview course={course} progress={progress} masteries={masteries} upNextId={upNextId} ready={ready} />;
  } else if (unit) {
    main = <UnitView course={course} unit={unit} number={unitIndex + 1} masteries={masteries} ready={ready} />;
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

/** Khan's "Get ready for <course title>" course, found in the catalog by its title. */
function findReadyCourse(catalog: MenuCategory[], course: Course) {
  const title = `Get ready for ${course.translatedTitle}`;
  return catalog.flatMap((category) => category.children).find((item) => item.translatedTitle === title);
}
