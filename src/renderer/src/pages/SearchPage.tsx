import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CONTENT_KIND_FILTERS, DOMAIN_FILTERS, SEARCH_PAGE_SIZE, searchContent, type SearchFilters, type SearchHit } from "@/api/search";
import { ErrorState } from "@/components/ErrorState";
import { useAsync } from "@/hooks/useAsync";
import { openOnKhan } from "@/api/khan";
import { ResultCard } from "./search/ResultCard";
import { SearchForm } from "./search/SearchForm";
import "./search/search.css";

const SKELETON_ROWS = [0, 1, 2, 3, 4];

/**
 * Content search results for /search?q=…. Filters live in the URL (kind=… and domain=…, repeatable)
 * and are sent to Khan's search, so every filter returns a fresh, server-ranked page.
 */
export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q")?.trim() ?? "";
  const page = Math.max(0, Number.parseInt(params.get("page") ?? "0", 10) || 0);
  const filters: SearchFilters = { kinds: params.getAll("kind"), domains: params.getAll("domain") };
  const activeFilterCount = filters.kinds.length + filters.domains.length;
  const filtered = activeFilterCount > 0;
  const [filtersOpen, setFiltersOpen] = useState(false);

  const results = useAsync(() => searchContent(query, page, filters), [query, page, filters.kinds.join(), filters.domains.join()]);
  const hits: SearchHit[] = results.data ?? [];

  /** Changes one filter group and goes back to the first page, as Khan does. */
  function toggle(name: "kind" | "domain", id: string) {
    setParams((prev) => {
      const copy = new URLSearchParams(prev);
      const current = copy.getAll(name);
      copy.delete(name);
      for (const value of current.includes(id) ? current.filter((v) => v !== id) : [...current, id]) copy.append(name, value);
      copy.delete("page");
      return copy;
    });
  }

  function clearFilters() {
    setParams((prev) => {
      const copy = new URLSearchParams(prev);
      copy.delete("kind");
      copy.delete("domain");
      copy.delete("page");
      return copy;
    });
  }

  function goToPage(next: number) {
    setParams((prev) => {
      const copy = new URLSearchParams(prev);
      if (next > 0) copy.set("page", String(next));
      else copy.delete("page");
      return copy;
    });
  }

  const pager = (
    <div className="search-toolbar">
      <span>Page {page + 1}</span>
      <button className="search-next" type="button" disabled={hits.length < SEARCH_PAGE_SIZE} onClick={() => goToPage(page + 1)}>
        Next
      </button>
    </div>
  );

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
        <>
          <p className="search-hints">
            Searching for a computer program?{" "}
            <button type="button" onClick={() => void openOnKhan("/computing/computer-programming/browse")}>
              Browse Projects
            </button>
          </p>
          <div className="search-layout">
            <aside className="search-filters" aria-label="Refine your search" data-open={filtersOpen ? "true" : "false"}>
              <button
                type="button"
                className="search-filters-toggle"
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen((v) => !v)}
              >
                <span>
                  Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
                </span>
                <svg viewBox="0 0 12 8" width="12" height="8" aria-hidden="true">
                  <path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <div className="search-filters-body">
                <h2>Refine your search</h2>
                <fieldset>
                  <legend>Content type</legend>
                  {CONTENT_KIND_FILTERS.map((option) => (
                    <label className="search-check" key={option.id}>
                      <input type="checkbox" checked={filters.kinds.includes(option.id)} onChange={() => toggle("kind", option.id)} />
                      <span>{option.label}</span>
                    </label>
                  ))}
                </fieldset>
                <fieldset>
                  <legend>Domain</legend>
                  {DOMAIN_FILTERS.map((option) => (
                    <label className="search-check" key={option.id}>
                      <input type="checkbox" checked={filters.domains.includes(option.id)} onChange={() => toggle("domain", option.id)} />
                      <span>{option.label}</span>
                    </label>
                  ))}
                </fieldset>
              </div>
            </aside>

            <section className="search-results" aria-live="polite">
              {!results.loading && !results.error && (hits.length > 0 || page > 0) && pager}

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
                  <h2>{page > 0 ? "No more results" : `No results for “${query}”`}</h2>
                  <p className="muted">
                    {filtered
                      ? "Nothing matches these filters."
                      : page > 0
                        ? "Go back to the previous page."
                        : "Check the spelling or try a shorter or more general word."}
                  </p>
                  {filtered && (
                    <button className="search-next" type="button" onClick={clearFilters}>
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <ul className="search-list">
                  {hits.map((hit) => (
                    <ResultCard key={hit.id} hit={hit} />
                  ))}
                </ul>
              )}

              {!results.loading && !results.error && hits.length > 0 && <div className="search-bottom">{pager}</div>}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
