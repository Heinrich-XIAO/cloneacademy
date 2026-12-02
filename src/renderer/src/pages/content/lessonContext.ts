import { useEffect, useState } from "react";
import {
  getCourse,
  getLessonProgress,
  type ContentItem,
  type Course,
  type ItemProgress,
  type Lesson,
  type Unit,
  type UnitChild,
} from "@/api/khan";
import { learnLink, segmentsOf } from "@/routes";

export function isLesson(child: UnitChild): child is Lesson {
  return child.__typename === "Lesson";
}

// One course request per course for the whole session. A failed request is forgotten so the next visit retries.
const courseCache = new Map<string, Promise<Course | null>>();

export function loadCourse(coursePath: string): Promise<Course | null> {
  const cached = courseCache.get(coursePath);
  if (cached) return cached;
  const request = getCourse(coursePath).catch((error: unknown) => {
    courseCache.delete(coursePath);
    throw error;
  });
  courseCache.set(coursePath, request);
  return request;
}

/** Everything the content pages need to know about the course around the current lesson. */
export type LessonContext = {
  course: Course;
  /** The unit that holds the lesson, or null if the course tree doesn't list it. */
  unit: Unit | null;
  /** 1-based position of the lesson among its unit's lessons. */
  lessonNumber: number;
  prevLesson: Lesson | null;
  nextLesson: Lesson | null;
  /** Khan's completionStatus (UNSTARTED, STARTED, COMPLETE) keyed by progressKey. */
  completion: ReadonlyMap<string, string>;
};

/**
 * Course, unit, neighbouring lessons and item progress for a lesson, or null while loading
 * (or when the course can't be loaded, in which case the pages render without the side panel data).
 */
export function useLessonContext(path: string, lesson: Lesson | null): LessonContext | null {
  const coursePath = segmentsOf(path).slice(0, 2).join("/");
  const lessonId = lesson?.id ?? null;
  const [course, setCourse] = useState<Course | null>(null);
  const [progress, setProgress] = useState<ItemProgress[]>([]);

  useEffect(() => {
    let live = true;
    loadCourse(coursePath).then(
      (loaded) => {
        if (live) setCourse(loaded);
      },
      () => {
        if (live) setCourse(null);
      },
    );
    return () => {
      live = false;
    };
  }, [coursePath]);

  const unit =
    course && lessonId
      ? (course.unitChildren.find((u) => u.allOrderedChildren.some((c) => isLesson(c) && c.id === lessonId)) ?? null)
      : null;
  const unitId = unit?.id ?? null;

  useEffect(() => {
    if (!lessonId || !unitId) return;
    let live = true;
    getLessonProgress(lessonId, unitId).then(
      (items) => {
        if (live) setProgress(items);
      },
      () => {
        if (live) setProgress([]);
      },
    );
    return () => {
      live = false;
    };
  }, [lessonId, unitId]);

  if (!course || !lessonId) return null;

  const lessons = course.unitChildren.flatMap((u) => u.allOrderedChildren.filter(isLesson));
  const index = lessons.findIndex((l) => l.id === lessonId);
  const unitLessons = unit ? unit.allOrderedChildren.filter(isLesson) : [];

  return {
    course,
    unit,
    lessonNumber: unitLessons.findIndex((l) => l.id === lessonId) + 1,
    prevLesson: index > 0 ? (lessons[index - 1] ?? null) : null,
    nextLesson: index >= 0 ? (lessons[index + 1] ?? null) : null,
    completion: new Map(progress.map((p) => [p.content.progressKey, p.completionStatus])),
  };
}

/** The item after `path` in its lesson, or the first item of the next lesson. Null at the end of the course. */
export function nextItemAfter(path: string, lesson: Lesson, ctx: LessonContext | null): ContentItem | null {
  const items = lesson.curatedChildren;
  const index = items.findIndex((item) => learnLink(item.canonicalUrl) === learnLink(path));
  if (index < 0) return null;
  if (index < items.length - 1) return items[index + 1] ?? null;
  return ctx?.nextLesson?.curatedChildren[0] ?? null;
}
