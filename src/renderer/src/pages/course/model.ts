// Pure helpers for the course and unit pages: mastery levels, the tile row for each unit, and "up next".
import type { ContentItem, Course, CourseProgress, Unit, UnitChild } from "@/api/khan";

/** Mastery levels shown by the tiles, in Khan's order of increasing mastery. */
export type MasteryKind = "mastered" | "proficient" | "familiar" | "attempted" | "not-started";

/** Khan's masteryMap statuses ("unfamiliar" is what the API calls a skill nobody has touched). */
export function masteryOf(status: string | undefined): MasteryKind {
  switch (status) {
    case "mastered":
      return "mastered";
    case "proficient":
      return "proficient";
    case "familiar":
      return "familiar";
    case "attempted":
      return "attempted";
    default:
      return "not-started";
  }
}

/** Progress keys → mastery level, built once per page from the course progress. */
export type MasteryByKey = Map<string, MasteryKind>;

export function masteryByKey(progress: CourseProgress | null): MasteryByKey {
  return new Map((progress?.masteryMap ?? []).map((m) => [m.progressKey, masteryOf(m.status)]));
}

/** One square in a unit's tile row: a skill (exercise) or a quiz / unit test marker. */
export type Slot =
  | { kind: "skill"; item: ContentItem; mastery: MasteryKind }
  | { kind: "quiz"; item: ContentItem }
  | { kind: "unit-test"; item: ContentItem };

export function isLesson(child: UnitChild): child is Extract<UnitChild, { curatedChildren: ContentItem[] }> {
  return "curatedChildren" in child;
}

function markerSlot(child: ContentItem & { __typename: string }): Slot | null {
  if (child.__typename === "TopicQuiz") return { kind: "quiz", item: child };
  if (child.__typename === "TopicUnitTest") return { kind: "unit-test", item: child };
  return null;
}

/**
 * The tile row of a unit in curriculum order: each lesson's exercises as skills, and quizzes and
 * unit tests where they sit between lessons.
 */
export function unitSlots(unit: Unit, masteries: MasteryByKey): Slot[] {
  const slots: Slot[] = [];
  for (const child of unit.allOrderedChildren) {
    if (isLesson(child)) {
      for (const item of child.curatedChildren) {
        if (item.contentKind === "Exercise") {
          slots.push({ kind: "skill", item, mastery: masteries.get(item.progressKey) ?? "not-started" });
        }
      }
    } else {
      const marker = markerSlot(child);
      if (marker) slots.push(marker);
    }
  }
  return slots;
}

export function skillSlots(slots: Slot[]): Extract<Slot, { kind: "skill" }>[] {
  return slots.filter((s): s is Extract<Slot, { kind: "skill" }> => s.kind === "skill");
}

/** A skill still needs work unless Khan counts it as proficient or mastered. */
export function isIncomplete(mastery: MasteryKind): boolean {
  return mastery !== "mastered" && mastery !== "proficient";
}

/**
 * The unit "UP NEXT FOR YOU" marks: the unit holding Khan's next recommended step. Without that step,
 * the first unit that counts toward mastery and still has incomplete skills.
 */
export function upNextUnitId(course: Course, masteries: MasteryByKey, nextStep: string | null): string | undefined {
  const fromKhan = nextStep ? unitForPath(course, nextStep) : undefined;
  if (fromKhan) return fromKhan.id;
  return course.unitChildren.find(
    (unit) => unit.masteryEnabled && skillSlots(unitSlots(unit, masteries)).some((s) => isIncomplete(s.mastery)),
  )?.id;
}

/** "x2f8bb11595b61c86:foundation-algebra" → "foundation-algebra". */
export function unitSlugOf(unit: Unit): string {
  return unit.relativeUrl.split("/").filter(Boolean).at(-1) ?? "";
}

/** The course challenge lives at `<course>/test/<courseId>:course-challenge` on Khan. */
export function courseChallengeUrl(course: Course): string {
  return `${course.relativeUrl}/test/${course.id}:course-challenge`;
}

export function percentOf(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

/** The unit a Khan path belongs to (its path starts with the unit's URL), or undefined. */
export function unitForPath(course: Course, path: string): Unit | undefined {
  return course.unitChildren.find((unit) => path.startsWith(`${unit.relativeUrl}/`));
}
