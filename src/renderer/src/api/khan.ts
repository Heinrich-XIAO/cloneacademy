// Typed wrappers over Khan Academy's GraphQL API, called through the platform bridge
// (Electron main process or Android). Every UI component talks to Khan only through here.
// Response shapes mirror Khan's; fields we never read are left out.
import type { OperationName } from "@shared/operations";
import { khan } from "@/platform";

export class KhanError extends Error {}

export async function call<T>(name: OperationName, variables: Record<string, unknown> = {}): Promise<T> {
  const res = await khan.gql<T>(name, variables);
  if (res.errors?.length) throw new KhanError(res.errors.map((e) => e.message).join("; "));
  if (!res.data) throw new KhanError(`${name} returned no data`);
  return res.data;
}

export const auth = {
  loginWithPassword: (identifier: string, password: string, twoFactorCode?: string) =>
    khan.loginWithPassword({ identifier, password, twoFactorCode }),
  loginWithBrowser: () => khan.loginWithBrowser(),
  logout: () => khan.logout(),
};

export const openOnKhan = (pathOrUrl: string) => khan.openOnKhan(pathOrUrl);

// ---------------------------------------------------------------- account

export type User = {
  id: string;
  kaid: string;
  nickname: string;
  username: string | null;
  email: string | null;
  isPhantom: boolean;
  points: number;
  countVideosCompleted: number;
  joined: string;
  bio: string;
  /** JSON string: badge category -> count. */
  badgeCounts: string;
};

/** The signed-in account, or a guest ("phantom") user, or null before Khan has made a session. */
export async function getMe(): Promise<User | null> {
  const d = await call<{ user: User | null }>("getFullUserProfile");
  return d.user;
}

export type Streak = { length: number; isExpiring: boolean; longestLength: number };

export async function getStreak(): Promise<Streak | null> {
  const d = await call<{ user: { stpStreak: Streak | null } | null }>("StreakQuery");
  return d.user?.stpStreak ?? null;
}

// ---------------------------------------------------------------- browsing

export type MenuCourse = {
  courseId: string | null;
  href: string;
  slug: string;
  translatedTitle: string;
  nonContentLink: boolean;
};
export type MenuCategory = {
  href: string;
  translatedTitle: string;
  children: MenuCourse[];
};

/** Khan's subject → course catalog (the "Courses" menu on khanacademy.org). */
export async function getCatalog(region = "US"): Promise<MenuCategory[]> {
  const d = await call<{ learnMenuTopics: MenuCategory[] }>("learnMenuTopicsQuery", { region });
  return d.learnMenuTopics;
}

export type ContentKind = "Video" | "Article" | "Exercise" | "TopicQuiz" | "TopicUnitTest" | "Interactive" | "Challenge" | "Project" | "Talkthrough";

/** A leaf item in a lesson: video, article, exercise, quiz, … */
export type ContentItem = {
  __typename: string;
  id: string;
  contentKind: ContentKind;
  /** e.g. "v1027163525" — key used by progress queries. */
  progressKey: string;
  slug: string;
  translatedTitle: string;
  translatedDescription: string;
  /** Site path, e.g. /math/algebra/<unit>/<lesson>/v/what-is-a-variable */
  canonicalUrl: string;
  urlWithinCurationNode: string;
  thumbnailUrl?: string;
  exerciseLength?: number;
  timeEstimate?: { lowerBound: number; upperBound: number } | null;
};

export type Lesson = {
  __typename: "Lesson";
  id: string;
  slug: string;
  relativeUrl: string;
  translatedTitle: string;
  translatedDescription: string;
  curatedChildren: ContentItem[];
};

export type UnitChild = Lesson | (ContentItem & { __typename: "TopicQuiz" | "TopicUnitTest" });

export type Unit = {
  id: string;
  slug: string;
  relativeUrl: string;
  iconPath: string | null;
  translatedTitle: string;
  translatedDescription: string;
  masteryEnabled: boolean;
  allOrderedChildren: UnitChild[];
};

export type Course = {
  id: string;
  slug: string;
  relativeUrl: string;
  iconPath: string | null;
  translatedTitle: string;
  translatedDescription: string;
  masteryEnabled: boolean;
  parent: { relativeUrl: string; translatedTitle: string } | null;
  unitChildren: Unit[];
};

const trimPath = (p: string) => p.replace(/^\/+|\/+$/g, "");

/** A course and its full unit → lesson → item tree. `path` is like "math/algebra". */
export async function getCourse(path: string): Promise<Course | null> {
  const d = await call<{ contentRoute: { listedPathData: { course: Course | null } | null } }>(
    "ContentRouteCourseData",
    { path: trimPath(path), countryCode: "US" },
  );
  return d.contentRoute.listedPathData?.course ?? null;
}

export type Video = {
  __typename: "Video";
  id: string;
  contentId: string;
  translatedTitle: string;
  translatedDescription: string;
  /** Seconds. */
  duration: number;
  youtubeId: string;
  translatedYoutubeId: string;
  imageUrl: string;
  authorNames: string[];
  /** JSON string: { mp4, "mp4-low", m3u8, png, … } → CDN URLs. */
  downloadUrls: string;
  subtitles: { startTime: number; endTime: number; text: string; kaIsValid?: boolean }[] | null;
};

export type Article = {
  __typename: "Article";
  id: string;
  contentId: string;
  slug: string;
  translatedTitle: string;
  translatedDescription: string;
  /** JSON string: array of Perseus renderer sections { content, widgets, images }. */
  translatedPerseusContent: string;
};

export type Exercise = {
  __typename: "Exercise";
  id: string;
  contentId: string;
  slug: string;
  translatedTitle: string;
};

export type RoutedContent = Video | Article | Exercise | (ContentItem & { __typename: string });

/**
 * Resolves any lesson or content path. For a lesson path, `content` is null.
 * For an item path (…/v/slug, …/a/slug, …/e/slug), `content` is the item and
 * `lesson` is the lesson it sits in.
 */
export async function getRoute(path: string): Promise<{ content: RoutedContent | null; lesson: Lesson | null }> {
  const d = await call<{
    contentRoute: { listedPathData: { content: RoutedContent | null; lesson: Lesson | null } | null };
  }>("ContentRouteLessonAndContentData", { path: trimPath(path), countryCode: "US" });
  const r = d.contentRoute.listedPathData;
  return { content: r?.content ?? null, lesson: r?.lesson ?? null };
}

// ---------------------------------------------------------------- progress

export type CourseProgress = {
  currentMasteryV2: { pointsEarned: number; skillsProficient: number; skillsTotal: number } | null;
  /** status is one of: unfamiliar, attempted, familiar, proficient, mastered, … */
  masteryMap: { progressKey: string; status: string }[];
  unitProgresses: {
    unitId: string;
    currentMasteryV2: { percentage: number; pointsEarned: number; skillsProficient: number; skillsTotal: number } | null;
  }[];
};

export async function getCourseProgress(courseId: string): Promise<CourseProgress | null> {
  const d = await call<{ user: { courseProgress: CourseProgress | null } | null }>("courseProgressQuery", {
    topicId: courseId,
  });
  return d.user?.courseProgress ?? null;
}

export type CourseMastery = {
  curationNode: { id: string; slug: string };
  currentMastery: { percentage: number; skillsProficient: number; skillsTotal: number } | null;
};

/** Mastery % for each course slug the user has started. */
export async function getCoursesMastery(slugs: string[]): Promise<CourseMastery[]> {
  const d = await call<{ user: { courseProgressesBySlug: CourseMastery[] } | null }>("getLearnMenuProgress", {
    slugs,
  });
  return d.user?.courseProgressesBySlug ?? [];
}

export type ItemProgress = {
  /** e.g. "UNSTARTED" | "STARTED" | "COMPLETE" */
  completionStatus: string;
  content: { id: string; contentKind: string; progressKey: string };
  bestScore: { numAttempted: number; numCorrect: number } | null;
};

export async function getLessonProgress(lessonId: string, unitId: string): Promise<ItemProgress[]> {
  const d = await call<{ user: { contentItemProgresses: ItemProgress[] } | null }>("userProgressForLesson", {
    lessonId,
    unitId,
    masteryEnabled: true,
  });
  return d.user?.contentItemProgresses ?? [];
}

/** Where the learner stopped in a video (seconds), or null when there is no record. `readableVideoId` is the slug in the video's path. */
export async function getLastSecond(readableVideoId: string): Promise<number | null> {
  const d = await call<{
    user: { contentItemProgresses: { lastSecondWatched?: number }[] } | null;
  }>("getLastSecond", { readableVideoId });
  return d.user?.contentItemProgresses[0]?.lastSecondWatched ?? null;
}

const tzOffset = () => -new Date().getTimezoneOffset() * 60;

export async function reportVideoProgress(input: {
  contentId: string;
  lessonId?: string;
  secondsWatched: number;
  lastSecondWatched: number;
  durationSeconds: number;
}): Promise<{ points: number; completed: boolean }> {
  const d = await call<{
    updateUserVideoProgress: {
      videoItemProgress: { points: number; completed: boolean } | null;
    } | null;
  }>("updateUserVideoProgress", {
    input: {
      ...input,
      secondsWatched: Math.round(input.secondsWatched),
      lastSecondWatched: Math.round(input.lastSecondWatched),
      fallbackPlayer: true,
      localTimezoneOffsetSeconds: tzOffset(),
      gaReferrer: "",
    },
  });
  const p = d.updateUserVideoProgress?.videoItemProgress;
  return { points: p?.points ?? 0, completed: p?.completed ?? false };
}

export async function reportArticleViewed(article: { id: string; slug: string }, lessonId?: string): Promise<void> {
  await call("updateUserArticleProgress", {
    input: {
      articleId: article.id,
      articleSlug: article.slug,
      lessonId,
      conversionId: "ARTICLE_VIEW",
      platform: "WEB",
      occurredAt: new Date().toISOString(),
      gaReferrer: "",
    },
  });
}

// ---------------------------------------------------------------- practice

export type PracticeTask = {
  id: string;
  key: string;
  contentKey: string;
  exerciseLength: number;
  isCompleted: boolean;
  pointBounty: number;
  pointsEarned: number;
  taskAttemptHistory: { correct: boolean; seenHint: boolean; itemId: string }[];
};

export type UserExercise = {
  exerciseModel: { id: string; translatedDisplayName: string; assessmentItemCount: number };
  /** Problems this user has finished in this exercise; next problem number is totalDone + 1. */
  totalDone: number;
  totalCorrect: number;
  streak: number;
  /** Attempts already made on the current problem (resuming mid-problem). */
  lastAttemptNumber: number;
  lastCountHints: number;
};

export type PracticeSession = { task: PracticeTask; exercise: UserExercise };

/** Starts (or resumes) a practice task — the "Get 3 of 4 correct" set. */
export async function startPractice(exerciseId: string): Promise<PracticeSession> {
  const d = await call<{
    getOrCreatePracticeTask: {
      result: {
        error: { code: string; debugMessage: string } | null;
        userTask: { task: PracticeTask; userExercises: UserExercise[] } | null;
      };
    };
  }>("getOrCreatePracticeTask", {
    input: { exerciseId, stopCardPersist: false, canReserveItems: true },
    ancestorIds: [],
  });
  const r = d.getOrCreatePracticeTask.result;
  const ex = r.userTask?.userExercises[0];
  if (r.error || !r.userTask || !ex) throw new KhanError(r.error?.code ?? "Could not start practice");
  return { task: r.userTask.task, exercise: ex };
}

export type AssessmentItem = {
  id: string;
  sha: string;
  problemType: string;
  /** Parsed itemDataAnswerless: question, hints (placeholders until revealed), answerArea. */
  data: PerseusItem;
};

export async function getProblem(exerciseId: string, problemNumber: number): Promise<AssessmentItem> {
  const d = await call<{
    assessmentItemByProblemNumber: {
      item: { id: string; sha: string; problemType: string; itemDataAnswerless: string } | null;
      error: { code: string } | null;
    };
  }>("getAssessmentItemByProblemNumber", { exerciseId, problemNumber, hideVisual: false });
  const r = d.assessmentItemByProblemNumber;
  if (!r.item) throw new KhanError(r.error?.code ?? "Problem not found");
  return { id: r.item.id, sha: r.item.sha, problemType: r.item.problemType, data: JSON.parse(r.item.itemDataAnswerless) };
}

/** Item from a task's reserved list (practice tasks hand out specific items). */
export async function getProblemById(exerciseId: string, itemId: string): Promise<AssessmentItem> {
  const d = await call<{
    assessmentItemById: {
      item: { id: string; sha: string; problemType: string; itemDataAnswerless: string } | null;
      error: { code: string } | null;
    };
  }>("getAssessmentItemById", { exerciseId, itemId });
  const r = d.assessmentItemById;
  if (!r.item) throw new KhanError(r.error?.code ?? "Problem not found");
  return { id: r.item.id, sha: r.item.sha, problemType: r.item.problemType, data: JSON.parse(r.item.itemDataAnswerless) };
}

export type AttemptResult = {
  correct: boolean;
  /** Message from the grader, e.g. "Your answer should be simplified". */
  message: string | null;
  /** "points" when graded; "invalid" when the input couldn't be graded (empty, malformed). */
  scoreType: string;
  pointsEarned: number;
  /** Full item data including real hints. Khan sends it after an attempt or hint. */
  revealedItem: PerseusItem | null;
  task: PracticeTask | null;
};

/**
 * Sends one answer (or a hint request) to Khan. Khan grades it server-side
 * and records it on the account, exactly like answering on khanacademy.org.
 */
export async function attemptProblem(args: {
  session: PracticeSession;
  item: AssessmentItem;
  problemNumber: number;
  attemptNumber: number;
  hintsUsed: number;
  secondsTaken: number;
  /** Perseus user input keyed by widget id, e.g. { "numeric-input 1": { currentValue: "14" } }. Ignored for hints. */
  userInput: Record<string, unknown>;
  kind: "answer" | "hint" | "skip";
}): Promise<AttemptResult> {
  const { session, item } = args;
  const isHint = args.kind === "hint";
  const payload = isHint ? "hint" : JSON.stringify(args.userInput);
  const d = await call<{
    attemptProblem: {
      result: {
        itemData: string | null;
        updatedTask: PracticeTask | null;
        actionResults: { attemptCorrect: boolean | null; pointsEarned: { points: number } | null } | null;
        score: { type: string; message: string | null; earned: number; total: number } | null;
        error: { code: string; debugMessage: string | null } | null;
      };
    };
  }>("attemptProblem", {
    input: {
      problemNumber: args.problemNumber,
      assessmentItemSha: item.sha,
      assessmentItemId: item.id,
      exerciseId: session.exercise.exerciseModel.id,
      closestCurationNodeId: "",
      problemType: item.problemType,
      countHints: isHint ? args.hintsUsed + 1 : args.hintsUsed,
      timeTaken: Math.round(args.secondsTaken),
      attemptNumber: args.attemptNumber,
      attemptContent: payload,
      attemptState: "",
      taskContentKey: session.task.contentKey,
      taskKey: session.task.key,
      skipped: args.kind === "skip",
      localTimezoneOffsetSeconds: tzOffset(),
      gaReferrer: "",
      userInput: payload,
    },
    ancestorIds: [],
  });
  const r = d.attemptProblem.result;
  if (r.error) throw new KhanError(r.error.debugMessage ?? r.error.code);
  return {
    correct: Boolean(r.actionResults?.attemptCorrect ?? (r.score && r.score.earned === r.score.total && r.score.total > 0)),
    message: r.score?.message ?? null,
    scoreType: r.score?.type ?? "points",
    pointsEarned: r.actionResults?.pointsEarned?.points ?? 0,
    revealedItem: r.itemData ? (JSON.parse(r.itemData) as PerseusItem) : null,
    task: r.updatedTask,
  };
}

// ---------------------------------------------------------------- Perseus content

/** Khan's content format (https://github.com/Khan/perseus). Content is Markdown + TeX with [[☃ widget-id]] placeholders. */
export type PerseusRenderer = {
  content: string;
  widgets: Record<string, PerseusWidget>;
  images: Record<string, { width: number; height: number }>;
  /** Present (true) on hints that haven't been revealed yet. */
  placeholder?: boolean;
};

export type PerseusWidget = {
  type: string;
  graded?: boolean;
  static?: boolean;
  options: Record<string, unknown>;
};

export type PerseusItem = {
  question: PerseusRenderer;
  hints: PerseusRenderer[];
  answerArea?: Record<string, boolean>;
};

// ---------------------------------------------------------------- level

/** Khan's skill level: level L takes L proficient skills to reach L+1, so level L starts at L(L-1)/2 skills. */
export type SkillLevel = { level: number; done: number; total: number };

function toSkillLevel(level: number, proficient: number): SkillLevel {
  const start = (level * (level - 1)) / 2;
  return { level, done: Math.max(0, Math.min(level, proficient - start)), total: level };
}

export async function getOverallLevel(): Promise<SkillLevel | null> {
  const d = await call<{ user: { overallProficiencyLevel: number; countExercisesProficient: number } | null }>(
    "SkillsToProficient_OverallProficiency",
  );
  return d.user ? toSkillLevel(d.user.overallProficiencyLevel, d.user.countExercisesProficient) : null;
}

export async function getCourseLevel(courseId: string): Promise<SkillLevel | null> {
  type Progress = { proficiencyLevel: number; masteryMap: { status: string }[] };
  const d = await call<{ user: { courseProgress: Progress | null } | null }>("SkillsToProficient_CourseProficiency", {
    courseId,
  });
  const p = d.user?.courseProgress;
  if (!p) return null;
  const proficient = p.masteryMap.filter((m) => /^(proficient|mastered)$/i.test(m.status)).length;
  return toSkillLevel(p.proficiencyLevel, proficient);
}
