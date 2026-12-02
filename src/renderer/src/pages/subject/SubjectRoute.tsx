import { getCatalog, getCourse } from "@/api/khan";
import { ErrorState } from "@/components/ErrorState";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import CoursePage from "@/pages/CoursePage";
import { segmentsOf } from "@/routes";
import { SubjectPage } from "./SubjectPage";
import { categoryAt, categoryView, subjectCategories, subjectView } from "./model";

type Props = { path: string };

/**
 * A learn path that is not a course or an item: a subject (`math`) or a category page (`math/k-8-grades`).
 * Anything the catalog does not know falls back to the course page.
 */
export default function SubjectRoute({ path }: Props) {
  const segments = segmentsOf(path);
  if (segments.length === 2) return <CategoryRoute path={segments.join("/")} />;
  return <SubjectLookup path={segments.join("/")} />;
}

/** `<subject>`: every category of that subject, or the course page when the catalog has no such subject. */
function SubjectLookup({ path }: Props) {
  const catalog = useAsync(() => getCatalog(), []);
  if (catalog.loading) return <Loading label="Loading subject…" />;
  if (catalog.error) return <ErrorState error={catalog.error} onRetry={catalog.reload} />;

  const categories = subjectCategories(catalog.data ?? [], path);
  if (categories.length === 0) return <CoursePage path={path} />;
  return <SubjectPage view={subjectView(categories, path)} />;
}

/**
 * `<subject>/<x>`: a course if Khan returns one with units. Khan also answers category hrefs
 * such as `math/k-8-grades` with an empty course, so a unit-less course yields to the catalog's
 * category page at that href.
 */
function CategoryRoute({ path }: Props) {
  const course = useAsync(() => getCourse(path), [path]);
  if (course.loading) return <Loading label="Loading course…" />;
  if (course.error) return <ErrorState error={course.error} onRetry={course.reload} />;
  if (course.data && course.data.unitChildren.length > 0) return <CoursePage path={path} />;
  return <CategoryLookup path={path} />;
}

function CategoryLookup({ path }: Props) {
  const catalog = useAsync(() => getCatalog(), []);
  if (catalog.loading) return <Loading label="Loading…" />;
  if (catalog.error) return <ErrorState error={catalog.error} onRetry={catalog.reload} />;

  const category = categoryAt(catalog.data ?? [], path);
  if (!category) return <CoursePage path={path} />;
  return <SubjectPage view={categoryView(category)} />;
}

