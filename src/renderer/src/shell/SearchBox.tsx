import { useCallback, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { CloseIcon, SearchIcon } from "./icons";
import { useBackHandler } from "./useDismiss";

/**
 * Header search: a "Search" button that turns into an input. Enter goes to /search?q=… The parent owns
 * `open` because the header hides its account menu while the input is showing.
 */
export function SearchBox({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const close = useCallback(() => {
    onOpenChange(false);
    setQuery("");
  }, [onOpenChange]);

  useBackHandler(open, close);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    navigate(`/search?q=${encodeURIComponent(trimmed)}`);
    close();
  }

  if (!open) {
    return (
      <button className="search-button" type="button" aria-label="Search" onClick={() => onOpenChange(true)}>
        <SearchIcon />
        <span className="search-button-label">Search</span>
      </button>
    );
  }

  return (
    <form className="search-form" role="search" onSubmit={submit}>
      <button className="search-close" type="button" aria-label="Close search" onClick={close}>
        <CloseIcon />
      </button>
      <div className="search-field">
        <input
          ref={inputRef}
          className="search-input"
          type="search"
          aria-label="Search"
          placeholder="Search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") close();
          }}
          autoFocus
        />
        {query && (
          <button
            className="search-clear"
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
          >
            <CloseIcon />
          </button>
        )}
      </div>
    </form>
  );
}
