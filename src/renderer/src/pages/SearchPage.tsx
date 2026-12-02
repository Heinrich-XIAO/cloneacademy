import { useSearchParams } from "react-router-dom";

/** Placeholder search results page. Shows the query until real results are built. */
export default function SearchPage() {
  const [params] = useSearchParams();
  const query = params.get("q")?.trim() ?? "";
  return (
    <div className="column">
      <h1>Search</h1>
      <p className="muted">{query ? `Results for "${query}" will appear here.` : "Type something in the search box to begin."}</p>
    </div>
  );
}
