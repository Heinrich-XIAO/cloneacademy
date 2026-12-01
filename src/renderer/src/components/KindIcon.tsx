const KINDS: Record<string, { icon: string; label: string }> = {
  Video: { icon: "▶", label: "Video" },
  Article: { icon: "📄", label: "Article" },
  Exercise: { icon: "✎", label: "Exercise" },
  TopicQuiz: { icon: "?", label: "Quiz" },
  TopicUnitTest: { icon: "▣", label: "Unit test" },
};

/** Icon and human label for a Khan content kind such as "Video" or "Exercise". */
export function kindInfo(contentKind: string): { icon: string; label: string } {
  return KINDS[contentKind] ?? { icon: "◆", label: contentKind };
}

export function KindIcon({ contentKind }: { contentKind: string }) {
  const { icon, label } = kindInfo(contentKind);
  return (
    <span className="kind-icon" title={label} aria-label={label} role="img">
      {icon}
    </span>
  );
}
