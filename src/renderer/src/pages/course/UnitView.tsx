import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { type ContentItem, type Course, type Unit } from "@/api/khan";
import { Markdown } from "@/perseus/markdown";
import { learnLink } from "@/routes";
import { InfoIcon } from "@/shell/icons";
import { ArticleIcon, PlayIcon } from "./icons";
import { Crumbs } from "./Crumbs";
import { MasteryGlyph, MasteryLegend, SlotTile } from "./MasteryTile";
import { isLesson, skillSlots, unitSlots, type MasteryByKey } from "./model";

type Props = {
  course: Course;
  unit: Unit;
  number: number;
  masteries: MasteryByKey;
  ready: ReactNode;
};

/** The unit page main column: the unit's skills, its description, then each lesson as a card. */
export function UnitView({ course, unit, number, masteries, ready }: Props) {
  const slots = unitSlots(unit, masteries);
  const skillCount = skillSlots(slots).length;
  const crumbs = [
    ...(course.parent ? [{ label: course.parent.translatedTitle, to: learnLink(course.parent.relativeUrl) }] : []),
    { label: course.translatedTitle, to: learnLink(course.relativeUrl) },
  ];

  return (
    <>
      <Crumbs items={crumbs} aside={ready} />

      <h1>
        Unit {number}: {unit.translatedTitle}
      </h1>
      <p className="page-stat">
        {skillCount} {skillCount === 1 ? "skill" : "skills"}
        <InfoIcon />
      </p>

      <MasteryLegend />

      {slots.length > 0 ? (
        <div className="tile-row unit-page-tiles">
          {slots.map((slot) => (
            <SlotTile key={slot.item.id} slot={slot} />
          ))}
        </div>
      ) : (
        <p className="unit-note">This unit does not include exercises.</p>
      )}

      <hr className="unit-rule" />

      {unit.translatedDescription && (
        <section className="course-card about-card">
          <h2>About this unit</h2>
          <div className="about-body">
            <Markdown content={unit.translatedDescription} />
          </div>
        </section>
      )}

      {unit.allOrderedChildren.map((child) =>
        isLesson(child) ? (
          <LessonCard key={child.id} title={child.translatedTitle} items={child.curatedChildren} masteries={masteries} />
        ) : (
          <MarkerCard key={child.id} item={child} />
        ),
      )}
    </>
  );
}

function LessonCard({ title, items, masteries }: { title: string; items: ContentItem[]; masteries: MasteryByKey }) {
  const learn = items.filter((item) => item.contentKind !== "Exercise");
  const practice = items.filter((item) => item.contentKind === "Exercise");
  if (learn.length === 0 && practice.length === 0) return null;

  return (
    <section className="course-card lesson-card">
      <h2>{title}</h2>
      {learn.length > 0 && (
        <>
          <p className="section-label">Learn</p>
          <ul className="unit-items">
            {learn.map((item) => (
              <li key={item.id}>
                <Link to={learnLink(item.canonicalUrl)} className="unit-item">
                  <span className="item-box" aria-hidden>
                    {item.contentKind === "Article" ? <ArticleIcon /> : <PlayIcon />}
                  </span>
                  <span className="unit-item-title">{item.translatedTitle}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {practice.length > 0 && (
        <>
          <p className="section-label">Practice</p>
          <ul className="unit-items">
            {practice.map((item) => (
              <li key={item.id}>
                <Link to={learnLink(item.canonicalUrl)} className="unit-item">
                  <MasteryGlyph kind={masteries.get(item.progressKey) ?? "not-started"} />
                  <span className="unit-item-title">{item.translatedTitle}</span>
                  <span className="unit-item-action">Start</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** A quiz or unit test. The card opens the assessment inside the app. */
function MarkerCard({ item }: { item: ContentItem }) {
  const navigate = useNavigate();
  if (item.__typename !== "TopicQuiz" && item.__typename !== "TopicUnitTest") return null;
  const isQuiz = item.__typename === "TopicQuiz";
  const name = isQuiz ? item.translatedTitle.split(":").pop()?.trim() || "Quiz" : "Unit test";
  return (
    <section className="course-card marker-card">
      <h2>{name}</h2>
      <button type="button" className="marker-action" onClick={() => navigate(learnLink(item.canonicalUrl))}>
        {isQuiz ? "Start quiz" : "Start Unit test"}
      </button>
    </section>
  );
}
