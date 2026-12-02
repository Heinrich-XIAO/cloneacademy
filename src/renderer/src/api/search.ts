// Content search (the results page at /search). This mirrors how khanacademy.org runs its indexed search:
// it asks Khan for 50 hits per chunk with the content-type and domain filters, orders them the way Khan
// does (hits in the user's curriculum first), then shows 10 per page.
import { call, getCatalog, type MenuCategory } from "@/api/khan";

/** Hits per page on the results page. */
export const SEARCH_PAGE_SIZE = 10;
/** Khan fetches this many hits per request and pages through them locally. */
const CHUNK_SIZE = 50;
/** The curriculum Khan ranks first for a US account. */
const PREFERRED_CURRICULUM = "us-cc";

/** Content-type filter options, in Khan's order. `id` is the value Khan's search takes. */
export const CONTENT_KIND_FILTERS = [
  { id: "Article", label: "Article" },
  { id: "Exercise", label: "Exercise" },
  { id: "Video", label: "Video" },
  { id: "Topic", label: "Courses, Units, and Lessons" },
  { id: "AIGuideActivity", label: "AI Activities" },
] as const;

/** Domain filter options, in Khan's order. `id` is the subject slug Khan's search takes. */
export const DOMAIN_FILTERS = [
  { id: "math", label: "Math" },
  { id: "science", label: "Science" },
  { id: "economics-finance-domain", label: "Economics and finance" },
  { id: "humanities", label: "Arts and humanities" },
  { id: "computing", label: "Computing" },
  { id: "test-prep", label: "Test prep" },
  { id: "partner-content", label: "Partner content" },
  { id: "college-careers-more", label: "Life skills" },
  { id: "khan-for-educators", label: "Khan for Educators" },
] as const;

export type SearchFilters = {
  /** Selected content-type ids. Empty means every type, as on Khan. */
  kinds: string[];
  /** Selected domain ids. Empty means every domain, as on Khan. */
  domains: string[];
};

type Topic = { id: string; curriculumKey: string | null; translatedTitle: string | null } | null;
type TopicPath = { path: { kind: string; content: Topic }[] }[];

type RawItem = {
  contentKind: string;
  translatedTitle: string | null;
  translatedDescription: string | null;
  topicPaths: TopicPath;
};

type RawSearchResult = {
  contentId: string;
  curationNode: (RawItem & { relativeUrl: string | null }) | null;
  learnableContent: (RawItem & { defaultUrlPath: string | null }) | null;
};

export type SearchHit = {
  id: string;
  /** Khan's content kind, e.g. "Video", "Exercise", "Lesson". Shown on the card. */
  kind: string;
  title: string;
  description: string;
  /** Site path, e.g. "/math/cc-fourth-grade-math/…". Turn it into a router link with learnLink(). */
  path: string;
  /** The grade or course the hit sits under, e.g. "4th grade math". Empty when Khan gives no trail. */
  source: string;
};

const ORIGIN = /^https?:\/\/(www\.)?khanacademy\.org/;

/** One way to reach a hit: the course it sits in and that course's curriculum. */
type Trail = { courseId: string; curriculum: string; title: string };

/** Every course trail a hit has. Khan only ranks hits that sit two levels deep, subject then course. */
function courseTrails(topicPaths: TopicPath): Trail[] {
  const trails: Trail[] = [];
  for (const { path } of topicPaths) {
    const subject = path[0]?.content;
    const course = path[1]?.content;
    if (!subject?.id || !course?.id) continue;
    trails.push({
      courseId: course.id,
      curriculum: course.curriculumKey ?? "",
      title: course.translatedTitle?.trim() ?? "",
    });
  }
  return trails;
}

let catalogCache: Promise<MenuCategory[]> | null = null;

/** Khan's subject → course catalog, fetched once per session. */
function loadCatalog(): Promise<MenuCategory[]> {
  catalogCache ??= getCatalog().catch((error: unknown) => {
    catalogCache = null;
    throw error;
  });
  return catalogCache;
}

/** Course ids in the subjects the user filtered to (or every subject when none are selected). */
async function catalogCourseIds(domains: string[]): Promise<Set<string>> {
  const ids = new Set<string>();
  try {
    for (const category of await loadCatalog()) {
      const subject = category.href.split("/")[1] ?? "";
      if (domains.length && !domains.includes(subject)) continue;
      for (const course of category.children) {
        if (course.courseId) ids.add(course.courseId);
      }
    }
  } catch {
    // Ordering is a nicety: without the catalog, hits keep Khan's relevance order.
  }
  return ids;
}

/** Khan's two-part ranking key: a hit in a catalog course first, then one in the preferred curriculum. */
function rankKey(inCatalog: boolean, preferred: boolean): number {
  return Number(inCatalog) * 2 + Number(preferred);
}

type Ranked = { hit: SearchHit; key: number };

/** Picks the hit's best course trail and turns the raw result into a card, or null when it has no course trail. */
function rank(result: RawSearchResult, index: number, catalog: Set<string>): Ranked | null {
  const item = result.learnableContent ?? result.curationNode;
  if (!item) return null;
  const rawPath = result.learnableContent?.defaultUrlPath ?? result.curationNode?.relativeUrl ?? "";
  const title = item.translatedTitle?.trim();
  if (!item.contentKind || !title || !rawPath) return null;

  const trails = courseTrails(item.topicPaths);
  if (trails.length === 0) return null;
  const trailKey = (t: Trail) => rankKey(catalog.has(t.courseId), t.curriculum === PREFERRED_CURRICULUM);
  const best = trails.reduce((a, b) => (trailKey(b) > trailKey(a) ? b : a));

  const path = rawPath.replace(ORIGIN, "");
  return {
    key: trailKey(best),
    hit: {
      id: `${index}:${path}`,
      kind: item.contentKind,
      title,
      description: item.translatedDescription?.trim() ?? "",
      path: path.startsWith("/") ? path : `/${path}`,
      source: best.title,
    },
  };
}

/**
 * One page of content matches for `query`. `page` is zero-based.
 * Khan's paging: fetch chunk floor(page / 5) of 50 hits, rank it, and show slice (page % 5) of 10.
 */
export async function searchContent(query: string, page = 0, filters: SearchFilters = { kinds: [], domains: [] }): Promise<SearchHit[]> {
  if (!query) return [];
  const domains = filters.domains.length ? filters.domains : DOMAIN_FILTERS.map((d) => d.id);
  const kinds = filters.kinds.length ? filters.kinds : CONTENT_KIND_FILTERS.map((k) => k.id);

  const [d, catalog] = await Promise.all([
    call<{ searchPage: { results: RawSearchResult[] } }>("getIndexedContentSearchResults", {
      query,
      allowedCurationNodeAncestorSlugs: domains,
      contentKinds: kinds,
      numResults: CHUNK_SIZE,
      pageNum: Math.floor(page / 5),
    }),
    catalogCourseIds(filters.domains),
  ]);

  const ranked = d.searchPage.results.flatMap((result, index) => {
    const entry = rank(result, index, catalog);
    return entry ? [entry] : [];
  });
  // Stable sort: higher keys first, ties keep Khan's order.
  ranked.sort((a, b) => b.key - a.key);
  const start = (page % 5) * SEARCH_PAGE_SIZE;
  return ranked.slice(start, start + SEARCH_PAGE_SIZE).map((entry) => entry.hit);
}
