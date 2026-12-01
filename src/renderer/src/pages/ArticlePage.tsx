import { useEffect, useRef, useState } from "react";
import {
  getRoute,
  openOnKhan,
  reportArticleViewed,
  type Article,
  type PerseusRenderer,
  type RoutedContent,
} from "@/api/khan";
import { PerseusContent } from "@/perseus/PerseusContent";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; article: Article; sections: PerseusRenderer[] };

function isArticle(content: RoutedContent | null): content is Article {
  return content?.__typename === "Article";
}

export default function ArticlePage({ path }: { path: string }) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const reportedId = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });

    (async () => {
      try {
        const { content, lesson } = await getRoute(path);
        if (!isArticle(content)) throw new Error("This page isn't an article.");
        const sections = JSON.parse(content.translatedPerseusContent) as PerseusRenderer[];
        if (cancelled) return;
        setState({ status: "ready", article: content, sections });

        // StrictMode runs effects twice, so report each article only once.
        if (reportedId.current !== content.id) {
          reportedId.current = content.id;
          reportArticleViewed({ id: content.id, slug: content.slug }, lesson?.id).catch(() => {});
        }
      } catch (err) {
        if (!cancelled) setState({ status: "error", message: err instanceof Error ? err.message : String(err) });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [path]);

  const openButton = (
    <button type="button" className="article-khan-link" onClick={() => void openOnKhan("/" + path)}>
      Open on Khan Academy
    </button>
  );

  if (state.status === "loading") {
    return (
      <main className="article-page">
        <p className="article-status">Loading article…</p>
      </main>
    );
  }

  if (state.status === "error") {
    return (
      <main className="article-page">
        <p className="article-error">Could not load this article: {state.message}</p>
        {openButton}
      </main>
    );
  }

  return (
    <main className="article-page">
      <h1 className="article-title">{state.article.translatedTitle}</h1>
      {openButton}
      {state.sections.map((section, k) => (
        <PerseusContent key={k} renderer={section} />
      ))}
    </main>
  );
}
