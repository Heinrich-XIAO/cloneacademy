import { useParams } from "react-router-dom";
import { openOnKhan } from "@/api/khan";
import { EmptyState } from "@/components/EmptyState";
import ArticlePage from "@/pages/ArticlePage";
import CoursePage from "@/pages/CoursePage";
import ExercisePage from "@/pages/ExercisePage";
import LessonPage from "@/pages/LessonPage";
import VideoPage from "@/pages/VideoPage";
import { itemKind, segmentsOf } from "@/routes";

/** Picks the page for a `/learn/<khan path>` URL from the shape of the path. */
export default function LearnRoute() {
  const path = useParams()["*"] ?? "";
  const kind = itemKind(path);

  if (kind === "video") return <VideoPage path={path} />;
  if (kind === "article") return <ArticlePage path={path} />;
  if (kind === "exercise") return <ExercisePage path={path} />;
  if (kind === "other") {
    return (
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
  }

  const segments = segmentsOf(path);
  if (segments.length <= 2) return <CoursePage path={path} />;
  if (segments.length === 3) return <CoursePage path={segments.slice(0, 2).join("/")} unitSlug={segments[2]} />;
  return <LessonPage path={path} />;
}
