import type { ReactNode } from "react";

// Glyph coordinates are in a 24px box, matching Khan's 24px kind squares (khan-ref 13).
const KINDS: Record<string, { icon: string; label: string; glyph: ReactNode }> = {
  Video: {
    icon: "▶",
    label: "Video",
    // Outlined play triangle.
    glyph: <path d="M9 6.5L17 11.5L9 16.5z" />,
  },
  Article: {
    icon: "📄",
    label: "Article",
    // Page with a folded top-right corner.
    glyph: (
      <>
        <path d="M13 6H7v12h10v-8" />
        <path d="M13 6v4h4" />
      </>
    ),
  },
  Exercise: {
    icon: "✎",
    label: "Exercise",
    // Pencil on the diagonal.
    glyph: (
      <>
        <path d="M9 14.5L14.5 9l2 2-5.5 5.5H9z" />
        <path d="M7.5 17.5L9 14.5" />
      </>
    ),
  },
  TopicQuiz: {
    icon: "?",
    label: "Quiz",
    glyph: (
      <>
        <circle cx="12" cy="12" r="6.5" />
        <path d="M10.2 10.2a1.9 1.9 0 1 1 2.6 1.8c-.5.3-.8.6-.8 1.2" />
        <circle cx="12" cy="15.6" r=".5" fill="currentColor" />
      </>
    ),
  },
  TopicUnitTest: {
    icon: "▣",
    label: "Unit test",
    glyph: (
      <>
        <rect x="7" y="7" width="10" height="10" rx="1" />
        <path d="M9.6 12.1l1.8 1.8 3.2-3.5" />
      </>
    ),
  },
};

const FALLBACK = { icon: "◆", label: "", glyph: <path d="M12 7l5 5-5 5-5-5z" /> };

/** Icon and human label for a Khan content kind such as "Video" or "Exercise". */
export function kindInfo(contentKind: string): { icon: string; label: string } {
  const kind = KINDS[contentKind];
  return kind ? { icon: kind.icon, label: kind.label } : { icon: FALLBACK.icon, label: contentKind };
}

/** A 24px square with a drawn glyph for the kind: play triangle, page, or pencil. */
export function KindIcon({ contentKind }: { contentKind: string }) {
  const kind = KINDS[contentKind] ?? { ...FALLBACK, label: contentKind };
  return (
    <span className="kind-icon" title={kind.label} aria-label={kind.label} role="img">
      {/* viewBox starts at 1 so the 22px svg sits inside the square's 1px border and keeps the 24px coordinates. */}
      <svg viewBox="1 1 22 22" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
        {kind.glyph}
      </svg>
    </span>
  );
}
