import { Link } from "react-router-dom";
import { getLessonProgress, getRoute, type ContentItem, type Lesson } from "@/api/khan";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { KindIcon, kindInfo } from "@/components/KindIcon";
import { Loading } from "@/components/Loading";
import { ProgressBar } from "@/components/ProgressBar";
import { useAsync } from "@/hooks/useAsync";
import { Markdown } from "@/perseus/markdown";
import { learnLink, pathCrumbs, segmentsOf } from "@/routes";

const COMPLETION_LABELS: Record<string, { label: string; tone: string }> = {
  COMPLETE: { label: "Completed ✓", tone: "complete" },
  STARTED: { label: "In progress", tone: "started" },
};

export default function LessonPage({ path }: { path: string }) {
  const route = useAsync(() => getRoute(path), [path]);
  const lesson = route.data?.lesson ?? null;
  const lessonId = lesson?.id;
  // Progress needs the unit id, which a lesson path doesn't carry, so it's requested with "".
  // A failure just leaves the items unmarked.
  const progress = useAsync(
    () => (lessonId ? getLessonProgress(lessonId, "").catch(() => []) : Promise.resolve([])),
    [lessonId],
  );

  if (route.loading) return <Loading label="Loading lesson…" />;
  if (route.error) return <ErrorState error={route.error} onRetry={route.reload} />;
  if (!lesson) return <EmptyState title="Lesson not found" body="Check the link or browse all subjects from Home." />;

  return <LessonView path={path} lesson={lesson} completion={progress.data ?? []} />;
}

function LessonView({
  path,
  lesson,
  completion,
}: {
  path: string;
  lesson: Lesson;
  completion: { content: { progressKey: string }; completionStatus: string }[];
}) {
  const items = lesson.curatedChildren;
  const statusByKey = new Map(completion.map((p) => [p.content.progressKey, p.completionStatus]));
  const doneCount = items.filter((item) => statusByKey.get(item.progressKey) === "COMPLETE").length;
  const resume = items.find((item) => statusByKey.get(item.progressKey) !== "COMPLETE") ?? items[0];
  const resumeLabel = doneCount === 0 ? "Start lesson" : doneCount === items.length ? "Review lesson" : "Continue";

  return (
    <>
      <Breadcrumbs items={[...pathCrumbs(segmentsOf(path).slice(0, 2)), { label: lesson.translatedTitle }]} />

      <header className="course-header">
        <div>
          <h1>{lesson.translatedTitle}</h1>
          {lesson.translatedDescription && (
            <div className="lead">
              <Markdown content={lesson.translatedDescription} />
            </div>
          )}
        </div>
        {resume && (
          <Link className="btn btn-primary" to={learnLink(resume.canonicalUrl)}>
            {resumeLabel}
          </Link>
        )}
      </header>

      {items.length > 0 && (
        <div className="card lesson-progress">
          <ProgressBar value={(doneCount / items.length) * 100} label="Lesson progress" />
          <p className="muted small">
            {doneCount} of {items.length} done
          </p>
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState title="Nothing in this lesson yet" />
      ) : (
        <ol className="lesson-items">
          {items.map((item, i) => (
            <li key={item.id}>
              <LessonItemCard index={i} item={item} completionStatus={statusByKey.get(item.progressKey)} />
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

function LessonItemCard({
  index,
  item,
  completionStatus,
}: {
  index: number;
  item: ContentItem;
  completionStatus: string | undefined;
}) {
  const badge = completionStatus ? COMPLETION_LABELS[completionStatus] : undefined;
  return (
    <Link to={learnLink(item.canonicalUrl)} className="card card-link lesson-item">
      <span className="item-index">{index + 1}</span>
      <KindIcon contentKind={item.contentKind} />
      <span className="lesson-item-body">
        <span className="lesson-item-title">{item.translatedTitle}</span>
        <span className="item-meta">{kindInfo(item.contentKind).label}</span>
      </span>
      {badge && <span className={`chip chip-${badge.tone}`}>{badge.label}</span>}
    </Link>
  );
}
