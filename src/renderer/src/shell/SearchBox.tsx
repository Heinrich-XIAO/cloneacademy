import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { CloseIcon, SearchIcon } from "./icons";

/** Header search: a "Search" button that turns into an input. Enter goes to /search?q=… */
export function SearchBox() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  function close() {
    setOpen(false);
    setQuery("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    navigate(`/search?q=${encodeURIComponent(trimmed)}`);
    close();
  }

  if (!open) {
    return (
      <button className="search-button" type="button" onClick={() => setOpen(true)}>
        <SearchIcon />
        Search
      </button>
    );
  }

  return (
    <form className="search-form" role="search" onSubmit={submit}>
      <button className="search-close" type="button" aria-label="Close search" onClick={close}>
        <CloseIcon />
      </button>
      <input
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
    </form>
  );
}
