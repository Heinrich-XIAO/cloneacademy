import { useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { CloseIcon, SearchIcon } from "@/shell/icons";

/** The large search field at the top of the results page. Enter (or the button) searches again. */
export function SearchForm({ initial }: { initial: string }) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState(initial);
  const inputRef = useRef<HTMLInputElement>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = draft.trim();
    if (!query) return;
    navigate(`/search?q=${encodeURIComponent(query)}`);
  }

  function clear() {
    setDraft("");
    inputRef.current?.focus();
  }

  return (
    <form className="search-page-form" role="search" onSubmit={submit}>
      <div className="search-page-field">
        <span className="search-page-icon">
          <SearchIcon />
        </span>
        <input
          ref={inputRef}
          className="search-page-input"
          type="search"
          aria-label="Search"
          placeholder="Search"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        {draft && (
          <button className="search-page-clear" type="button" aria-label="Clear search" onClick={clear}>
            <CloseIcon />
          </button>
        )}
      </div>
      <button className="btn btn-primary search-page-submit" type="submit" disabled={!draft.trim()}>
        Search
      </button>
    </form>
  );
}
