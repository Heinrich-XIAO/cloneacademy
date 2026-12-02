import type { ReactNode } from "react";

const KINDS: Record<string, { icon: string; label: string; glyph: ReactNode }> = {
  Video: {
    icon: "▶",
    label: "Video",
    // Play triangle.
    glyph: <path d="M9 7.2v9.6L17 12z" fill="currentColor" stroke="none" />,
  },
  Article: {
    icon: "📄",
    label: "Article",
    // Page with two text lines.
    glyph: (
      <>
        <path d="M7 4.5h6.5L17.5 8.5v11H7z" />
        <path d="M9.5 12.5h5M9.5 15.5h5" />
      </>
    ),
  },
  Exercise: {
    icon: "✎",
    label: "Exercise",
    // Pencil.
    glyph: (
      <>
        <path d="M6.5 17.5l.9-3.6L14.8 6.5l2.7 2.7-7.4 7.4z" />
        <path d="M13.3 8l2.7 2.7" />
      </>
    ),
  },
  TopicQuiz: {
    icon: "?",
    label: "Quiz",
    glyph: (
      <>
        <circle cx="12" cy="12" r="7.5" />
        <path d="M9.8 9.8a2.2 2.2 0 1 1 3 2c-.6.3-.8.7-.8 1.4" />
        <circle cx="12" cy="16.4" r=".5" fill="currentColor" />
      </>
    ),
  },
  TopicUnitTest: {
    icon: "▣",
    label: "Unit test",
    glyph: (
      <>
        <rect x="5.5" y="5.5" width="13" height="13" rx="1" />
        <path d="M9 12.2l2.1 2.1 3.9-4.2" />
      </>
    ),
  },
};

const FALLBACK = { icon: "◆", label: "", glyph: <path d="M12 6l6 6-6 6-6-6z" /> };

/** Icon and human label for a Khan content kind such as "Video" or "Exercise". */
export function kindInfo(contentKind: string): { icon: string; label: string } {
  const kind = KINDS[contentKind];
  return kind ? { icon: kind.icon, label: kind.label } : { icon: FALLBACK.icon, label: contentKind };
}

/** A bordered 24px square with a drawn glyph for the kind: play triangle, page, or pencil. */
export function KindIcon({ contentKind }: { contentKind: string }) {
  const kind = KINDS[contentKind] ?? { ...FALLBACK, label: contentKind };
  return (
    <span className="kind-icon" title={kind.label} aria-label={kind.label} role="img">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
        {kind.glyph}
      </svg>
    </span>
  );
}
