import { Link, useNavigate } from "react-router-dom";
import { type Course, type CourseProgress, type Unit } from "@/api/khan";
import { learnLink } from "@/routes";
import { InfoIcon } from "@/shell/icons";
import type { ReactNode } from "react";
import { BookIcon, SparkleIcon } from "./icons";
import { Crumbs } from "./Crumbs";
import { MasteryLegend, SlotTile } from "./MasteryTile";
import { courseChallengeUrl, isIncomplete, percentOf, unitSlots, type MasteryByKey } from "./model";

type Props = {
  course: Course;
  progress: CourseProgress | null;
  masteries: MasteryByKey;
  upNextId: string | undefined;
  ready: ReactNode;
};

/** The course page main column: course mastery, the legend, and every unit's skills in two columns. */
export function CourseOverview({ course, progress, masteries, upNextId, ready }: Props) {
  const overall = progress?.currentMasteryV2 ?? null;
  const units = course.unitChildren.map((unit, i) => ({ unit, number: i + 1 }));
  const half = Math.ceil(units.length / 2);
  const columns = [units.slice(0, half), units.slice(half)];

  return (
    <>
      <Crumbs
        items={course.parent ? [{ label: course.parent.translatedTitle, to: learnLink(course.parent.relativeUrl) }] : []}
        aside={ready}
      />

      <h1>{course.translatedTitle}</h1>
      {overall && (
        <p className="page-stat is-strong">
          Course mastery: {percentOf(overall.skillsProficient, overall.skillsTotal)}%
          <InfoIcon />
        </p>
      )}

      <MasteryLegend indented />

      <div className="unit-grid">
        {columns.map((column, c) => (
          <div key={c} className={`unit-col ${c === 0 ? "unit-col-left" : "unit-col-right"}`}>
            {column.map(({ unit, number }) => (
              <UnitRow
                key={unit.id}
                unit={unit}
                number={number}
                masteries={masteries}
                upNext={unit.id === upNextId}
              />
            ))}
            {c === 1 && <ChallengeCard course={course} />}
          </div>
        ))}
      </div>
    </>
  );
}

function UnitRow({
  unit,
  number,
  masteries,
  upNext,
}: {
  unit: Unit;
  number: number;
  masteries: MasteryByKey;
  upNext: boolean;
}) {
  const slots = unitSlots(unit, masteries);
  const firstIncomplete = slots.find((s) => s.kind === "skill" && isIncomplete(s.mastery));

  let body;
  if (slots.length === 0) {
    body = <p className="unit-note">This unit does not include exercises.</p>;
  } else if (!unit.masteryEnabled) {
    body = <p className="unit-note">This unit&apos;s exercises do not count toward course mastery.</p>;
  } else {
    body = (
      <div className="tile-row">
        {slots.map((slot) => (
          <SlotTile key={slot.item.id} slot={slot} focused={slot === firstIncomplete && upNext} />
        ))}
      </div>
    );
  }

  return (
    <section className={`course-unit-row${upNext ? " is-up-next" : ""}`} aria-label={`Unit ${number}`}>
      <h2 className="course-unit-row-label">
        <Link to={learnLink(unit.relativeUrl)} style={{ color: "inherit", textDecoration: "none" }}>
          Unit {number}
        </Link>
      </h2>
      <div className="course-unit-row-body">
        {upNext && (
          <p className="up-next">
            <SparkleIcon size={16} />
            UP NEXT FOR YOU!
          </p>
        )}
        {body}
      </div>
    </section>
  );
}

function ChallengeCard({ course }: { course: Course }) {
  const navigate = useNavigate();
  return (
    <div className="challenge-card">
      <p className="challenge-title">
        <BookIcon size={18} />
        COURSE CHALLENGE
      </p>
      <p className="challenge-text">Test your knowledge of the skills in this course.</p>
      <button type="button" className="challenge-link" onClick={() => navigate(learnLink(courseChallengeUrl(course)))}>
        Start Course challenge
      </button>
    </div>
  );
}
