import { Link } from "react-router-dom";
import type { SearchHit } from "@/api/search";
import { learnLink } from "@/routes";
import { KindGlyph } from "./icons";

const KIND_LABELS: Record<string, string> = {
  TopicQuiz: "Quiz",
  TopicUnitTest: "Unit test",
};

/** "TopicQuiz" → "Quiz". Other kinds read as Khan names them: Video, Article, Exercise, Lesson, Unit, Course. */
export function kindLabel(kind: string): string {
  return KIND_LABELS[kind] ?? kind;
}

/** One search hit: a whole-card link into the app's learn route. */
export function ResultCard({ hit }: { hit: SearchHit }) {
  return (
    <li>
      <Link className="search-card" to={learnLink(hit.path)}>
        <span className="search-card-icon">
          <KindGlyph kind={hit.kind} />
        </span>
        <span className="search-card-body">
          <span className="search-card-eyebrow">
            <span>{kindLabel(hit.kind)}</span>
            {hit.source && <span className="search-card-source">{hit.source}</span>}
          </span>
          <span className="search-card-title">{hit.title}</span>
          {hit.description && <span className="search-card-desc">{hit.description}</span>}
        </span>
      </Link>
    </li>
  );
}
