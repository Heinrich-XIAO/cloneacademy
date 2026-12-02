import type { MenuCategory, MenuCourse } from "@/api/khan";

export type SubjectSection = { key: string; title?: string; courses: MenuCourse[] };
export type SubjectView = { title: string; sections: SubjectSection[] };

const segmentsOfPath = (path: string) => path.split("/").filter(Boolean);

/** "Math: Pre-K - 8th grade" → "Math". A title without a colon is returned whole. */
export function subjectNameOf(title: string): string {
  return (title.split(":")[0] ?? title).trim();
}

/** The subject slug a category belongs to, from its href: "/math/k-8-grades" → "math". */
function subjectSlugOf(category: MenuCategory): string {
  return segmentsOfPath(category.href)[0] ?? "";
}

/** Every category of one subject, e.g. "math" → all the "Math: ..." categories. */
export function subjectCategories(catalog: MenuCategory[], slug: string): MenuCategory[] {
  const wanted = slug.toLowerCase();
  return catalog.filter(
    (category) =>
      subjectSlugOf(category) === wanted || subjectNameOf(category.translatedTitle).toLowerCase() === wanted,
  );
}

/** The category page at `path` (e.g. "math/k-8-grades"), if the catalog has one. */
export function categoryAt(catalog: MenuCategory[], path: string): MenuCategory | undefined {
  const href = `/${segmentsOfPath(path).join("/")}`;
  return catalog.find((category) => category.href === href);
}

/** A category's course links: the "See all ..." entry and the category's own href are not courses. */
function coursesOf(category: MenuCategory): MenuCourse[] {
  return category.children.filter(
    (course) => course.href !== category.href && !course.translatedTitle.startsWith("See "),
  );
}

/** The subject page: one section per category under the subject's name. */
export function subjectView(categories: MenuCategory[], subject: string): SubjectView {
  const sections = categories
    .map((category) => {
      const title = category.translatedTitle.trim();
      // A subject with one category would repeat its own title as the section heading.
      return { key: category.href, title: title === subjectNameOf(title) ? undefined : title, courses: coursesOf(category) };
    })
    .filter((section) => section.courses.length > 0);
  return { title: subjectNameOf(categories[0]?.translatedTitle ?? subject), sections };
}

/** A category page: its courses under the category's own title, with no extra section heading. */
export function categoryView(category: MenuCategory): SubjectView {
  return {
    title: category.translatedTitle.trim(),
    sections: [{ key: category.href, courses: coursesOf(category) }],
  };
}
