import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  getCourse,
  getCourseProgress,
  type ContentItem,
  type Course,
  type CourseProgress,
  type Lesson,
  type Unit,
  type UnitChild,
} from "@/api/khan";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { KindIcon } from "@/components/KindIcon";
import { Loading } from "@/components/Loading";
import { ProgressBar } from "@/components/ProgressBar";
import { useAsync } from "@/hooks/useAsync";
import { Markdown } from "@/perseus/markdown";
import { learnLink, segmentsOf } from "@/routes";

type Props = { path: string; unitSlug?: string };

const MASTERY_LABELS: Record<string, string> = {
  mastered: "Mastered",
  proficient: "Proficient",
  familiar: "Familiar",
  attempted: "Attempted",
};

type StatusByKey = Map<string, string>;

export default function CoursePage({ path, unitSlug }: Props) {
  const course = useAsync(() => getCourse(path), [path]);
  const courseId = course.data?.id;
  // Progress is optional: guests can't have it, so a failure just leaves the bars empty.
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
  const focusedUnitId = unitSlug ? course.unitChildren.find((u) => lastSegment(u.relativeUrl) === unitSlug)?.id : undefined;
  const [openUnits, setOpenUnits] = useState<Set<string>>(() => new Set(focusedUnitId ? [focusedUnitId] : []));

  useEffect(() => {
    if (focusedUnitId) document.getElementById(`unit-${focusedUnitId}`)?.scrollIntoView({ block: "start" });
  }, [focusedUnitId]);

  const toggleUnit = (id: string) =>
    setOpenUnits((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const overall = progress?.currentMasteryV2;
  const overallPct = overall && overall.skillsTotal > 0 ? (overall.skillsProficient / overall.skillsTotal) * 100 : 0;
  const unitPct = new Map<string, number>(
    (progress?.unitProgresses ?? []).map((p) => [p.unitId, p.currentMasteryV2?.percentage ?? 0]),
  );
  const statusByKey: StatusByKey = new Map((progress?.masteryMap ?? []).map((m) => [m.progressKey, m.status]));

  return (
    <>
      <Breadcrumbs
        items={[
          { label: "Home", to: "/" },
          ...(course.parent ? [{ label: course.parent.translatedTitle, to: learnLink(course.parent.relativeUrl) }] : []),
          { label: course.translatedTitle },
        ]}
      />

      <header className="course-header">
        <div>
          <h1>{course.translatedTitle}</h1>
          {course.translatedDescription && (
            <div className="lead">
              <Markdown content={course.translatedDescription} />
            </div>
          )}
        </div>
        {overall && (
          <div className="card course-mastery">
            <div className="stat-label">Course mastery</div>
            <div className="stat-value">{Math.round(overallPct)}%</div>
            <ProgressBar value={overallPct} label="Course mastery" />
            <p className="muted small">
              {overall.skillsProficient} of {overall.skillsTotal} skills · {overall.pointsEarned.toLocaleString()} points
            </p>
          </div>
        )}
      </header>

      {course.unitChildren.length === 0 ? (
        <EmptyState title="This course has no units yet" />
      ) : (
        <div className="units">
          {course.unitChildren.map((unit) => (
            <UnitSection
              key={unit.id}
              unit={unit}
              percent={progress ? (unitPct.get(unit.id) ?? 0) : undefined}
              statusByKey={statusByKey}
              open={openUnits.has(unit.id)}
              onToggle={() => toggleUnit(unit.id)}
            />
          ))}
        </div>
      )}
    </>
  );
}

function UnitSection({
  unit,
  percent,
  statusByKey,
  open,
  onToggle,
}: {
  unit: Unit;
  percent: number | undefined;
  statusByKey: StatusByKey;
  open: boolean;
  onToggle: () => void;
}) {
  const lessonCount = unit.allOrderedChildren.filter(isLesson).length;
  return (
    <section id={`unit-${unit.id}`} className="card unit">
      <button type="button" className="unit-header" aria-expanded={open} onClick={onToggle}>
        <span className="unit-title">
          <span className={`chevron${open ? " open" : ""}`} aria-hidden>
            ›
          </span>
          {unit.translatedTitle}
        </span>
        <span className="muted small">
          {lessonCount} {lessonCount === 1 ? "lesson" : "lessons"}
          {percent !== undefined && ` · ${Math.round(percent)}%`}
        </span>
      </button>
      {percent !== undefined && <ProgressBar value={percent} label={`${unit.translatedTitle} progress`} />}

      {open && (
        <div className="unit-body">
          {unit.translatedDescription && (
            <div className="muted">
              <Markdown content={unit.translatedDescription} />
            </div>
          )}
          {unit.allOrderedChildren.map((child) =>
            isLesson(child) ? (
              <LessonGroup key={child.id} lesson={child} statusByKey={statusByKey} />
            ) : (
              <div key={child.id} className="item-list">
                <ItemRow item={child} statusByKey={statusByKey} />
              </div>
            ),
          )}
        </div>
      )}
    </section>
  );
}

function LessonGroup({ lesson, statusByKey }: { lesson: Lesson; statusByKey: StatusByKey }) {
  return (
    <div className="lesson-group">
      <Link to={learnLink(lesson.relativeUrl)} className="lesson-title">
        {lesson.translatedTitle}
      </Link>
      <ul className="item-list">
        {lesson.curatedChildren.map((item) => (
          <li key={item.id}>
            <ItemRow item={item} statusByKey={statusByKey} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function ItemRow({ item, statusByKey }: { item: ContentItem; statusByKey: StatusByKey }) {
  const status = item.contentKind === "Exercise" ? statusByKey.get(item.progressKey) : undefined;
  const label = status ? MASTERY_LABELS[status] : undefined;
  return (
    <Link to={learnLink(item.canonicalUrl)} className="item-row">
      <KindIcon contentKind={item.contentKind} />
      <span className="item-title">{item.translatedTitle}</span>
      {status && label && <span className={`chip chip-${status}`}>{label}</span>}
    </Link>
  );
}

function isLesson(child: UnitChild): child is Lesson {
  return "curatedChildren" in child;
}

function lastSegment(path: string): string | undefined {
  return segmentsOf(path).at(-1);
}
