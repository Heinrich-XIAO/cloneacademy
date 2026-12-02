import { Link } from "react-router-dom";
import type { MasteryKind, Slot } from "./model";
import { BoltIcon, CrownIcon, StarIcon } from "./icons";
import { learnLink } from "@/routes";

const MASTERY_LABEL: Record<MasteryKind, string> = {
  mastered: "Mastered",
  proficient: "Proficient",
  familiar: "Familiar",
  attempted: "Attempted",
  "not-started": "Not started",
};

/** The 24px square drawn for one mastery level. */
export function MasteryGlyph({ kind }: { kind: MasteryKind }) {
  return (
    <span className={`tile tile-${kind}`} aria-hidden>
      {kind === "mastered" && <CrownIcon />}
    </span>
  );
}

function MarkerGlyph({ kind }: { kind: "quiz" | "unit-test" }) {
  return (
    <span className="tile tile-marker" aria-hidden>
      {kind === "quiz" ? <BoltIcon /> : <StarIcon />}
    </span>
  );
}

/** One square in a unit's tile row. Skills link to their exercise; quizzes and unit tests link to the placeholder route. */
export function SlotTile({ slot, focused = false }: { slot: Slot; focused?: boolean }) {
  const to = learnLink(slot.item.canonicalUrl);
  if (slot.kind === "skill") {
    const label = `${slot.item.translatedTitle}: ${MASTERY_LABEL[slot.mastery]}`;
    return (
      <Link to={to} className={`tile-link${focused ? " is-focused" : ""}`} title={label} aria-label={label}>
        <MasteryGlyph kind={slot.mastery} />
      </Link>
    );
  }
  const label = slot.kind === "quiz" ? "Quiz" : "Unit test";
  return (
    <Link to={to} className="tile-link" title={slot.item.translatedTitle} aria-label={label}>
      <MarkerGlyph kind={slot.kind} />
    </Link>
  );
}

const LEGEND: { kind: MasteryKind | "quiz" | "unit-test"; label: string }[] = [
  { kind: "mastered", label: "Mastered" },
  { kind: "proficient", label: "Proficient" },
  { kind: "familiar", label: "Familiar" },
  { kind: "attempted", label: "Attempted" },
  { kind: "not-started", label: "Not started" },
  { kind: "quiz", label: "Quiz" },
  { kind: "unit-test", label: "Unit test" },
];

export function MasteryLegend({ indented = false }: { indented?: boolean }) {
  return (
    <ul className={`mastery-legend${indented ? " is-indented" : ""}`} aria-label="Mastery legend">
      {LEGEND.map(({ kind, label }) => (
        <li key={kind}>
          {kind === "quiz" || kind === "unit-test" ? <MarkerGlyph kind={kind} /> : <MasteryGlyph kind={kind} />}
          <span>{label}</span>
        </li>
      ))}
    </ul>
  );
}
