// Simple glyphs for result kinds, drawn for CloneAcademy (not Khan's icon set).

export function KindGlyph({ kind }: { kind: string }) {
  const common = { width: 20, height: 20, viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true, focusable: false };
  if (kind === "Exercise") {
    // Pencil.
    return (
      <svg {...common}>
        <path d="M13.5 3.5l3 3L7 16H4v-3z" />
        <path d="M11.5 5.5l3 3" />
      </svg>
    );
  }
  if (kind === "Video") {
    return (
      <svg {...common}>
        <rect x="2.5" y="4.5" width="15" height="11" rx="2" />
        <path d="M8.5 7.5v5l4-2.5z" fill="currentColor" />
      </svg>
    );
  }
  if (kind === "Article") {
    return (
      <svg {...common}>
        <path d="M5 2.5h7l3 3v12H5z" />
        <path d="M7.5 9.5h5M7.5 12.5h5" />
      </svg>
    );
  }
  // Courses, units, lessons, quizzes and anything else: a stack of layers.
  return (
    <svg {...common}>
      <path d="M10 3l7 4-7 4-7-4z" />
      <path d="M3 11l7 4 7-4" />
    </svg>
  );
}
