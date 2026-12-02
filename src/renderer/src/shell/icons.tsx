// Small inline icons drawn for CloneAcademy. None of them are Khan's artwork.

export function Caret({ up = false }: { up?: boolean }) {
  return (
    <svg width="10" height="6" viewBox="0 0 10 6" aria-hidden focusable="false" style={{ transform: up ? "rotate(180deg)" : undefined }}>
      <path d="M0 0h10L5 6z" fill="currentColor" />
    </svg>
  );
}

export function ChevronRight() {
  return (
    <svg width="8" height="12" viewBox="0 0 8 12" aria-hidden focusable="false">
      <path d="M1.5 1 6.5 6l-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden focusable="false">
      <circle cx="7.5" cy="7.5" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="m12 12 5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden focusable="false">
      <path d="M2 2l10 10M12 2 2 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function FlameIcon() {
  return (
    <svg width="18" height="22" viewBox="0 0 18 22" aria-hidden focusable="false">
      <path d="M9 1c1 4 6 6.5 6 12.5A6 6 0 0 1 3 13.5c0-3 1.5-5 3-6.5.2 2 1 3.2 2.2 3.8C7.9 7 8.2 4 9 1z" fill="#e8630c" />
      <circle cx="9" cy="15" r="2.5" fill="#f9b14b" />
    </svg>
  );
}

export function InfoIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden focusable="false">
      <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <path d="M7 6v4M7 4h.01" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
