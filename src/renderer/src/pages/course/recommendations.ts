// Khan's own "what to do next" for a course, read from its recommendations service (read-only query).
import { call } from "@/api/khan";

type Recommendation = { content: { defaultUrlPath: string } | null };

/** The Khan path (lesson, exercise, quiz or test) Khan recommends first in this course, or null. */
export async function getNextStepPath(courseId: string): Promise<string | null> {
  const d = await call<{ user: { recommendations: Recommendation[] | null } | null }>(
    "SkillsToProficient_LearnerRecommendations",
    { courseId, numRecs: 10 },
  );
  const first = d.user?.recommendations?.find((r) => r.content?.defaultUrlPath);
  return first?.content?.defaultUrlPath ?? null;
}
