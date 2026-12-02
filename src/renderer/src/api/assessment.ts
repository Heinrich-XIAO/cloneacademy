// Quizzes, unit tests and the course challenge. Khan runs all three as "tasks": one mutation
// creates or resumes the task and says which questions it holds, each answer is an
// attemptProblem call that names the task, and results come from the end-of-task queries.
import { call, getProblem, getProblemById, KhanError, type AssessmentItem } from "./khan";

export type AssessmentKind = "quiz" | "unit-test" | "course-challenge";

/** Khan's taskType for each kind, as passed to getOrCreateExerciseTask. */
const TASK_TYPE: Record<AssessmentKind, string> = {
  quiz: "topic_quiz",
  "unit-test": "topic_unit_test",
  "course-challenge": "subject_challenge",
};

/** How to fetch one question's item from Khan. */
export type QuestionRef =
  /** Khan reserved the item for this task (quizzes and tests that hand out specific items). */
  | { type: "item"; exerciseId: string; itemId: string }
  /** The n-th problem of an exercise, as in practice. */
  | { type: "problem"; exerciseId: string; problemNumber: number }
  /** The n-th problem of a legacy quiz exercise. */
  | { type: "legacy"; exerciseId: string; problemNumber: number };

/** Khan's task as the server returns it, plus the questions this app derived from the start response. */
export type AssessmentTask = {
  id: string;
  key: string;
  contentKey: string;
  taskType: string;
  isCompleted: boolean;
  canRestart: boolean;
  pointBounty: number;
  pointsEarned: number;
  taskAttemptHistory: { correct: boolean; seenHint: boolean; itemId: string }[];
  /** One entry per question, in order. Derived when the task starts. */
  questions: QuestionRef[];
};

type RawTask = Omit<AssessmentTask, "questions"> & { reservedItems: string[] | null };

type RawStart = {
  task: RawTask | null;
  cards: { exerciseName: string }[];
  userExercises: {
    exercise: string;
    totalDone: number;
    exerciseModel: { id: string; assessmentItemCount: number; isQuiz: boolean };
  }[];
};

/**
 * The questions of a task. Reserved items name their item outright. Otherwise each
 * card names its exercise and the question is the next problem number in that exercise,
 * counted from the user's progress (the same numbering practice uses).
 */
function questionsOf(raw: RawStart): QuestionRef[] {
  const reserved = raw.task?.reservedItems ?? [];
  if (reserved.length > 0) {
    return reserved.map((entry) => {
      const parsed = parseReserved(entry);
      if (!parsed) throw new KhanError("This assessment has a question this app can't read");
      return { type: "item", ...parsed };
    });
  }
  const seen = new Map<string, number>();
  return raw.cards.map((card, index) => {
    const exercise = raw.userExercises.find((u) => u.exercise === card.exerciseName);
    if (!exercise) throw new KhanError("This assessment has a question with no exercise");
    const { id, assessmentItemCount, isQuiz } = exercise.exerciseModel;
    const before = seen.get(card.exerciseName) ?? 0;
    seen.set(card.exerciseName, before + 1);
    const count = Math.max(assessmentItemCount, 1);
    if (isQuiz) {
      return { type: "legacy", exerciseId: id, problemNumber: Math.max(1, (index + 1) % count) };
    }
    return { type: "problem", exerciseId: id, problemNumber: ((exercise.totalDone + before) % count) + 1 };
  });
}

/** Starts the task, or resumes the one already in progress. `courseOrUnitId` is the unit (quiz, unit test) or the course (challenge). */
export async function startAssessment(args: {
  kind: AssessmentKind;
  courseOrUnitId: string;
  quizId?: string;
}): Promise<AssessmentTask> {
  const taskType = TASK_TYPE[args.kind];
  const input = args.quizId
    ? { taskType, courseOrUnitId: args.courseOrUnitId, quizId: args.quizId }
    : { taskType, courseOrUnitId: args.courseOrUnitId };
  const d = await call<{
    getOrCreateExerciseTask: {
      result: {
        error: { code: string; debugMessage: string | null } | null;
        userTask: RawStart | null;
      };
    };
  }>("getOrCreateExerciseTask", { input, ancestorIds: [] });
  const r = d.getOrCreateExerciseTask.result;
  if (r.error || !r.userTask?.task) throw new KhanError(r.error?.debugMessage ?? r.error?.code ?? "Could not start");
  const { task } = r.userTask;
  return { ...task, taskAttemptHistory: task.taskAttemptHistory ?? [], questions: questionsOf(r.userTask) };
}

/** Index of the next question to answer, or -1 once every question has an answer. Khan keeps attempts in question order. */
export function nextQuestionIndex(task: AssessmentTask): number {
  if (task.isCompleted || task.taskAttemptHistory.length >= task.questions.length) return -1;
  return task.taskAttemptHistory.length;
}

export function parseReserved(entry: string): { exerciseId: string; itemId: string } | null {
  const [exerciseId, itemId, ...rest] = entry.split("|");
  if (!exerciseId || !itemId || rest.length > 0) return null;
  return { exerciseId, itemId };
}

/** Fetches the item behind one question. */
export async function getQuestion(question: QuestionRef): Promise<AssessmentItem> {
  if (question.type === "item") return getProblemById(question.exerciseId, question.itemId);
  if (question.type === "problem") return getProblem(question.exerciseId, question.problemNumber);
  const d = await call<{
    assessmentItemForLegacyQuiz: {
      item: { id: string; sha: string; problemType: string; itemDataAnswerless: string } | null;
      error: { code: string } | null;
    };
  }>("getAssessmentItemForLegacyQuiz", { exerciseId: question.exerciseId, quizProblemNumber: question.problemNumber });
  const r = d.assessmentItemForLegacyQuiz;
  if (!r.item) throw new KhanError(r.error?.code ?? "Question not found");
  return { id: r.item.id, sha: r.item.sha, problemType: r.item.problemType, data: JSON.parse(r.item.itemDataAnswerless) };
}

export type AttemptOutcome = {
  correct: boolean;
  /** Grader message, e.g. "Your answer should be simplified". */
  message: string | null;
  /** "invalid" when the answer couldn't be graded; the question stays open then. */
  scoreType: string;
  /** The task after this answer, with the same questions. */
  task: AssessmentTask;
};

/** Sends one answer (or a skip) for the question at `index`. Assessments take one attempt per question. */
export async function attemptAssessmentQuestion(args: {
  task: AssessmentTask;
  courseOrUnitId: string;
  index: number;
  item: AssessmentItem;
  secondsTaken: number;
  userInput: Record<string, unknown>;
  skipped: boolean;
}): Promise<AttemptOutcome> {
  const question = args.task.questions[args.index];
  if (!question) throw new KhanError("There is no question to answer");
  const payload = JSON.stringify(args.userInput);
  const d = await call<{
    attemptProblem: {
      result: {
        updatedTask: RawTask | null;
        actionResults: { attemptCorrect: boolean | null } | null;
        score: { type: string; message: string | null; earned: number; total: number } | null;
        error: { code: string; debugMessage: string | null } | null;
      };
    };
  }>("attemptProblem", {
    input: {
      problemNumber: question.type === "item" ? args.index + 1 : question.problemNumber,
      assessmentItemSha: args.item.sha,
      assessmentItemId: args.item.id,
      exerciseId: question.exerciseId,
      closestCurationNodeId: args.courseOrUnitId,
      problemType: args.item.problemType,
      countHints: 0,
      timeTaken: Math.round(args.secondsTaken),
      attemptNumber: 1,
      attemptContent: payload,
      attemptState: "",
      taskContentKey: args.task.contentKey,
      taskKey: args.task.key,
      skipped: args.skipped,
      localTimezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
      gaReferrer: "",
      userInput: payload,
    },
    ancestorIds: [],
  });
  const r = d.attemptProblem.result;
  if (r.error) throw new KhanError(r.error.debugMessage ?? r.error.code);
  const updated = r.updatedTask ?? null;
  return {
    correct: Boolean(r.actionResults?.attemptCorrect ?? (r.score && r.score.earned === r.score.total && r.score.total > 0)),
    message: r.score?.message ?? null,
    scoreType: r.score?.type ?? "points",
    task: updated
      ? { ...updated, taskAttemptHistory: updated.taskAttemptHistory ?? [], questions: args.task.questions }
      : args.task,
  };
}

// ---------------------------------------------------------------- results

export type SkillChange = { id: string; title: string; changeDirection: string };

export type AssessmentResults = {
  numAttempted: number;
  numCorrect: number;
  pointsEarned: number;
  skillsLeveledUp: number;
  skillsLeveledDown: number;
  skillsNoChange: number;
  skillsNotTested: number;
  skillChanges: SkillChange[];
};

type RawAttempt = {
  numAttempted: number | null;
  numCorrect: number | null;
  pointsEarned: number | null;
  skillsLeveledUp: number | null;
  skillsLeveledDown: number | null;
  skillsNoChange: number | null;
  skillsNotTested: number | null;
  skillLevelChanges: {
    id: string;
    exercise: { title: string; translatedTitle: string | null } | null;
    changeDirection: string;
  }[];
} | null;

const RESULTS_QUERY: Record<AssessmentKind, { op: "getEotQuizCardDetails" | "getEotTestCardDetails" | "getEotCCCardDetails"; field: string }> = {
  quiz: { op: "getEotQuizCardDetails", field: "quizAttempt" },
  "unit-test": { op: "getEotTestCardDetails", field: "unitTestAttempt" },
  "course-challenge": { op: "getEotCCCardDetails", field: "courseChallengeAttempt" },
};

/** The end-of-task summary for a finished task. Null until Khan has recorded the attempt. */
export async function getAssessmentResults(
  kind: AssessmentKind,
  taskId: string,
  courseOrUnitId: string,
): Promise<AssessmentResults | null> {
  const { op, field } = RESULTS_QUERY[kind];
  const d = await call<{ user: { exerciseData: Record<string, RawAttempt> | null } | null }>(op, {
    taskId,
    curationNodeId: courseOrUnitId,
  });
  const raw = d.user?.exerciseData?.[field] ?? null;
  if (!raw) return null;
  return {
    numAttempted: raw.numAttempted ?? 0,
    numCorrect: raw.numCorrect ?? 0,
    pointsEarned: raw.pointsEarned ?? 0,
    skillsLeveledUp: raw.skillsLeveledUp ?? 0,
    skillsLeveledDown: raw.skillsLeveledDown ?? 0,
    skillsNoChange: raw.skillsNoChange ?? 0,
    skillsNotTested: raw.skillsNotTested ?? 0,
    skillChanges: raw.skillLevelChanges.map((c) => ({
      id: c.id,
      title: c.exercise?.translatedTitle || c.exercise?.title || "Skill",
      changeDirection: c.changeDirection,
    })),
  };
}
