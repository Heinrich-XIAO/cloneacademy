import CoursePage from "@/pages/CoursePage";
import { segmentsOf } from "@/routes";

/** A lesson-level path (course/unit/lesson). Khan shows the unit view here, so this renders the unit page. */
export default function LessonPage({ path }: { path: string }) {
  const segments = segmentsOf(path);
  return <CoursePage path={segments.slice(0, 2).join("/")} unitSlug={segments[2]} />;
}
