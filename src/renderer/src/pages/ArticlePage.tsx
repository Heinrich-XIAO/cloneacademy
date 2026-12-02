import { useEffect, useRef } from "react";
import { getRoute, reportArticleViewed, type Article, type Lesson, type PerseusRenderer, type RoutedContent } from "@/api/khan";
import { ErrorState } from "@/components/ErrorState";
import { kindInfo } from "@/components/KindIcon";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import { PerseusContent } from "@/perseus/PerseusContent";
import { ContentLayout, ContentTitle, UpNextLink } from "@/pages/content/ContentLayout";
import { nextItemAfter, useLessonContext } from "@/pages/content/lessonContext";
import { learnLink } from "@/routes";

function isArticle(content: RoutedContent | null): content is Article {
  return content?.__typename === "Article";
}

/** Khan sends the article body as a JSON array of Perseus sections. A malformed body shows as an empty article. */
function parseSections(article: Article): PerseusRenderer[] {
  try {
    return JSON.parse(article.translatedPerseusContent) as PerseusRenderer[];
  } catch {
    return [];
  }
}

export default function ArticlePage({ path }: { path: string }) {
  const route = useAsync(() => getRoute(path), [path]);

  if (route.loading) return <Loading label="Loading article…" />;
  if (route.error) return <ErrorState error={route.error} onRetry={route.reload} />;
  const content = route.data?.content ?? null;
  if (!isArticle(content)) {
    return <ErrorState error={new Error("This page isn't an article.")} />;
  }
  return <ArticleView key={path} path={path} article={content} lesson={route.data?.lesson ?? null} />;
}

function ArticleView({
  path,
  article,
  lesson,
}: {
  path: string;
  article: Article;
  lesson: Lesson | null;
}) {
  const ctx = useLessonContext(path, lesson);
  const next = lesson ? nextItemAfter(path, lesson, ctx) : null;
  const sections = parseSections(article);
  const reportedId = useRef<string | null>(null);

  // StrictMode runs effects twice, so report each article only once.
  useEffect(() => {
    if (reportedId.current === article.id) return;
    reportedId.current = article.id;
    reportArticleViewed({ id: article.id, slug: article.slug }, lesson?.id).catch(() => {});
  }, [article.id, article.slug, lesson?.id]);

  return (
    <ContentLayout
      path={path}
      lesson={lesson}
      ctx={ctx}
      bar={
        next && (
          <div className="cl-bar-end">
            <UpNextLink kindLabel={kindInfo(next.contentKind).label} to={learnLink(next.canonicalUrl)} />
          </div>
        )
      }
    >
      <ContentTitle path={path} title={article.translatedTitle} />
      {article.translatedDescription && <p className="article-intro">{article.translatedDescription}</p>}
      <article className="article-body">
        {sections.map((section, k) => (
          <PerseusContent key={k} renderer={section} />
        ))}
      </article>
    </ContentLayout>
  );
}
