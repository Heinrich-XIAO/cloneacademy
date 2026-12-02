import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { getCourseLevel, getOverallLevel, type SkillLevel } from "@/api/khan";
import { loadCourse } from "@/pages/content/lessonContext";
import { segmentsOf } from "@/routes";

/** The level shown in the streak bar: the course's level inside a course, the overall level elsewhere. */
export function useLevel(enabled: boolean): SkillLevel | undefined {
  const { pathname } = useLocation();
  const segments = segmentsOf(pathname);
  const coursePath = segments[0] === "learn" && segments.length >= 3 ? segments.slice(1, 3).join("/") : null;
  const [level, setLevel] = useState<SkillLevel>();

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const load = coursePath
      ? loadCourse(coursePath).then((course) => (course ? getCourseLevel(course.id) : null))
      : getOverallLevel();
    load.then((l) => live && setLevel(l ?? undefined)).catch(() => live && setLevel(undefined));
    return () => {
      live = false;
    };
  }, [enabled, coursePath]);

  return level;
}
