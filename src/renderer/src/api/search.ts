// Content search (the results page at /search). Khan's search returns two kinds of hit:
// a learnable item (video, article, exercise) or a curation node (course, unit, lesson, topic).
import { call } from "@/api/khan";

/** Hits per page; Khan's search has no total count, so a short page means the last one. */
export const SEARCH_PAGE_SIZE = 10;

type TopicPath = { path: { slug: string; content: { translatedTitle?: string | null } | null }[] }[];

type RawSearchResult = {
  curationNode: {
    contentKind: string;
    translatedTitle: string | null;
    translatedDescription: string | null;
    relativeUrl: string | null;
    topicPaths: TopicPath;
  } | null;
  learnableContent: {
    contentKind: string;
    translatedTitle: string | null;
    translatedDescription: string | null;
    defaultUrlPath: string | null;
    topicPaths: TopicPath;
  } | null;
};

export type SearchHit = {
  id: string;
  /** Khan's content kind, e.g. "Video", "Exercise", "Lesson". Shown on the card and used by the filter. */
  kind: string;
  title: string;
  description: string;
  /** Site path, e.g. "/math/cc-fourth-grade-math/…". Turn it into a router link with learnLink(). */
  path: string;
  /** The subject or grade the hit sits under, e.g. "4th grade math". Empty when Khan gives no trail. */
  source: string;
};

const ORIGIN = /^https?:\/\/(www\.)?khanacademy\.org/;

function toHit(result: RawSearchResult, index: number): SearchHit | null {
  const item = result.learnableContent ?? result.curationNode;
  if (!item) return null;
  const kind = result.learnableContent?.contentKind ?? result.curationNode?.contentKind;
  const rawPath = result.learnableContent?.defaultUrlPath ?? result.curationNode?.relativeUrl ?? "";
  const title = item.translatedTitle?.trim();
  if (!kind || !title || !rawPath) return null;

  const path = rawPath.replace(ORIGIN, "");
  const trail = (item.topicPaths[0]?.path ?? []).map((segment) => segment.content?.translatedTitle?.trim() ?? "");
  // The trail starts at "Math" (the subject); the second entry is the grade or course it belongs to.
  const source = trail[1] ?? "";

  return {
    id: `${index}:${path}`,
    kind,
    title,
    description: item.translatedDescription?.trim() ?? "",
    path: path.startsWith("/") ? path : `/${path}`,
    source,
  };
}

/** One page of content matches for `query`. `page` is zero-based. */
export async function searchContent(query: string, page = 0): Promise<SearchHit[]> {
  if (!query) return [];
  const d = await call<{ searchPage: { results: RawSearchResult[] } }>("getIndexedContentSearchResults", {
    query,
    pageNum: page,
    numResults: SEARCH_PAGE_SIZE,
  });
  return d.searchPage.results.flatMap((result, index) => {
    const hit = toHit(result, index);
    return hit ? [hit] : [];
  });
}
