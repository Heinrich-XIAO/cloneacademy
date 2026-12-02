import { useParams } from "react-router-dom";
import { getRoute, openOnKhan } from "@/api/khan";
import { EmptyState } from "@/components/EmptyState";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import ArticlePage from "@/pages/ArticlePage";
import CoursePage from "@/pages/CoursePage";
import ExercisePage from "@/pages/ExercisePage";
import LessonPage from "@/pages/LessonPage";
import VideoPage from "@/pages/VideoPage";
import { ContentLayout } from "@/pages/content/ContentLayout";
import { useLessonContext } from "@/pages/content/lessonContext";
import { itemKind, segmentsOf } from "@/routes";

/** Picks the page for a `/learn/<khan path>` URL from the shape of the path. */
export default function LearnRoute() {
  const path = useParams()["*"] ?? "";
  const kind = itemKind(path);

  if (kind === "video") return <VideoPage path={path} />;
  if (kind === "article") return <ArticlePage path={path} />;
  if (kind === "exercise") return <ExercisePage path={path} />;
  if (kind === "other") return <UnsupportedItemPage path={path} />;

  const segments = segmentsOf(path);
  if (segments.length <= 2) return <CoursePage path={path} />;
  if (segments.length === 3) return <CoursePage path={segments.slice(0, 2).join("/")} unitSlug={segments[2]} />;
  return <LessonPage path={path} />;
}

/** Quizzes and unit tests aren't playable yet. Inside the lesson layout when the lesson is known. */
function UnsupportedItemPage({ path }: { path: string }) {
  const route = useAsync(() => getRoute(path).catch(() => null), [path]);
  const lesson = route.data?.lesson ?? null;
  const ctx = useLessonContext(path, lesson);

  if (route.loading) return <Loading label="Loading…" />;

  const empty = (
    <EmptyState
      title="Quizzes and unit tests aren't available in CloneAcademy yet"
      body="You can still take them on khanacademy.org."
      action={
        <button className="btn btn-primary" type="button" onClick={() => void openOnKhan(`/${path}`)}>
          Open on Khan Academy
        </button>
      }
    />
  );
  if (!lesson) return empty;
  return (
    <ContentLayout path={path} lesson={lesson} ctx={ctx}>
      <div className="cl-page">{empty}</div>
    </ContentLayout>
  );
}
