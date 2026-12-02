import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { SEARCH_PAGE_SIZE, searchContent, type SearchHit } from "@/api/search";
import { ErrorState } from "@/components/ErrorState";
import { useAsync } from "@/hooks/useAsync";
import { ResultCard, kindLabel } from "./search/ResultCard";
import { SearchForm } from "./search/SearchForm";
import "./search/search.css";

const SKELETON_ROWS = [0, 1, 2, 3, 4];

/** Content search results for /search?q=…, with an optional page and client-side content-type filters. */
export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q")?.trim() ?? "";
  const page = Math.max(0, Number.parseInt(params.get("page") ?? "0", 10) || 0);
  // Content types the user has unchecked. Everything is shown until a box is cleared.
  const [hiddenKinds, setHiddenKinds] = useState<Set<string>>(() => new Set());

  const results = useAsync(() => searchContent(query, page), [query, page]);
  const hits: SearchHit[] = results.data ?? [];
  const kinds = [...new Set(hits.map((hit) => hit.kind))];
  const visible = hits.filter((hit) => !hiddenKinds.has(hit.kind));

  function goToPage(next: number) {
    setParams((prev) => {
      const copy = new URLSearchParams(prev);
      if (next > 0) copy.set("page", String(next));
      else copy.delete("page");
      return copy;
    });
  }

  function toggleKind(kind: string) {
    setHiddenKinds((prev) => {
      const next = new Set(prev);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next;
    });
  }

  return (
    <div className="column search-page">
      <h1 className="sr-only">Search</h1>
      <SearchForm key={query} initial={query} />

      {!query ? (
        <div className="search-empty">
          <h2>Search CloneAcademy</h2>
          <p className="muted">Type a topic in the search box above, such as fractions or algebra.</p>
        </div>
      ) : (
        <div className="search-layout">
          <aside className="search-filters" aria-label="Refine your search">
            <h2>Refine your search</h2>
            {kinds.length > 0 && (
              <fieldset>
                <legend>Content type</legend>
                {kinds.map((kind) => (
                  <label className="search-check" key={kind}>
                    <input type="checkbox" checked={!hiddenKinds.has(kind)} onChange={() => toggleKind(kind)} />
                    <span>{kindLabel(kind)}</span>
                  </label>
                ))}
              </fieldset>
            )}
          </aside>

          <section className="search-results" aria-live="polite">
            {!results.loading && !results.error && hits.length > 0 && (
              <div className="search-toolbar">
                <span className="muted">Page {page + 1}</span>
                <button className="btn btn-sm" type="button" disabled={page === 0} onClick={() => goToPage(page - 1)}>
                  Previous
                </button>
                <button className="btn btn-sm" type="button" disabled={hits.length < SEARCH_PAGE_SIZE} onClick={() => goToPage(page + 1)}>
                  Next
                </button>
              </div>
            )}

            {results.loading ? (
              <ul className="search-list" aria-label="Loading results">
                {SKELETON_ROWS.map((row) => (
                  <li key={row} className="skeleton search-card-skeleton" />
                ))}
              </ul>
            ) : results.error ? (
              <ErrorState error={results.error} onRetry={results.reload} />
            ) : hits.length === 0 ? (
              <div className="search-empty">
                <h2>No results for “{query}”</h2>
                <p className="muted">Check the spelling or try a shorter or more general word.</p>
              </div>
            ) : visible.length === 0 ? (
              <div className="search-empty">
                <h2>Nothing matches these filters</h2>
                <button className="btn btn-sm" type="button" onClick={() => setHiddenKinds(new Set())}>
                  Show every content type
                </button>
              </div>
            ) : (
              <ul className="search-list">
                {visible.map((hit) => (
                  <ResultCard key={hit.id} hit={hit} />
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
