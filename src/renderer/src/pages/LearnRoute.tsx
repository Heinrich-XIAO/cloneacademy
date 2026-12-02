import { useParams } from "react-router-dom";
import ArticlePage from "@/pages/ArticlePage";
import AssessmentPage from "@/pages/assessment/AssessmentPage";
import CoursePage from "@/pages/CoursePage";
import ExercisePage from "@/pages/ExercisePage";
import LessonPage from "@/pages/LessonPage";
import SubjectRoute from "@/pages/subject/SubjectRoute";
import VideoPage from "@/pages/VideoPage";
import { itemKind, segmentsOf } from "@/routes";

/** Picks the page for a `/learn/<khan path>` URL from the shape of the path. */
export default function LearnRoute() {
  const path = useParams()["*"] ?? "";
  const kind = itemKind(path);

  if (kind === "video") return <VideoPage path={path} />;
  if (kind === "article") return <ArticlePage path={path} />;
  if (kind === "exercise") return <ExercisePage path={path} />;
  if (kind === "quiz" || kind === "unit-test" || kind === "challenge") return <AssessmentPage path={path} />;

  const segments = segmentsOf(path);
  if (segments.length <= 2) return <SubjectRoute path={path} />;
  if (segments.length === 3) return <CoursePage path={segments.slice(0, 2).join("/")} unitSlug={segments[2]} />;
  return <LessonPage path={path} />;
}
