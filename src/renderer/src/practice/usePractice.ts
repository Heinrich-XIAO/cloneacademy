import { useEffect, useReducer } from "react";
import {
  attemptProblem,
  getProblem,
  startPractice,
  type AssessmentItem,
  type AttemptResult,
  type PerseusRenderer,
  type PracticeSession,
  type PracticeTask,
} from "@/api/khan";
import { isAnswerComplete, unsupportedWidgetTypes, type UserInput } from "@/perseus/PerseusContent";

export type Kind = "answer" | "hint" | "skip";

/** One practice task as the user works through it. */
export type Run = { session: PracticeSession; points: number };

/** The problem on screen. */
export type Problem = {
  item: AssessmentItem;
  /** 1-based number within the task. */
  number: number;
  /** Attempt number to send to Khan for the next try on this problem. */
  attemptNumber: number;
  hintsUsed: number;
  /** Every hint Khan has revealed so far; only the first `hintsUsed` are shown. */
  hints: PerseusRenderer[];
  input: UserInput;
  /** When the problem was shown or last attempted; the basis for secondsTaken. */
  shownAt: number;
  /** Why the last answer couldn't be graded. */
  notice: string | null;
};

/**
 * Every screen the practice flow can be on. Only the phases that have a
 * problem carry one, and only the phases that have a run carry one.
 */
export type State =
  | { phase: "starting" }
  | { phase: "error"; error: unknown }
  | { phase: "loading"; run: Run; number: number; attemptNumber: number; hintsUsed: number }
  | { phase: "answering"; run: Run; problem: Problem }
  | { phase: "submitting"; run: Run; problem: Problem; kind: Kind }
  | { phase: "missed"; run: Run; problem: Problem; message: string | null }
  | { phase: "correct"; run: Run; problem: Problem; pointsEarned: number }
  | { phase: "complete"; run: Run };

type Action =
  | { type: "restart" }
  | { type: "started"; session: PracticeSession }
  | { type: "loaded"; item: AssessmentItem; now: number }
  | { type: "failed"; error: unknown }
  | { type: "edit"; input: UserInput }
  | { type: "submit"; kind: Kind }
  | { type: "resolved"; result: AttemptResult; now: number }
  | { type: "advance" }
  | { type: "tryAgain" };

/** Khan ends a task once every problem in it has been answered. */
export const isTaskDone = (task: PracticeTask) =>
  task.isCompleted || task.taskAttemptHistory.length >= task.exerciseLength;

/** The answer can be sent: every input is filled in and the widgets can be displayed. */
export function canCheck(problem: Problem): boolean {
  const question = problem.item.data.question;
  return unsupportedWidgetTypes(question).length === 0 && isAnswerComplete(question, problem.input);
}

/** After a problem is finished (answered correctly or skipped), move to the next one or finish the task. */
function afterProblem(run: Run, number: number): State {
  if (isTaskDone(run.session.task)) return { phase: "complete", run };
  return { phase: "loading", run, number: number + 1, attemptNumber: 1, hintsUsed: 0 };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "restart":
      return { phase: "starting" };

    case "failed":
      return { phase: "error", error: action.error };

    case "started": {
      if (state.phase !== "starting") return state;
      const { session } = action;
      const run: Run = { session, points: 0 };
      if (isTaskDone(session.task)) return { phase: "complete", run };
      // Resuming: Khan reports where the user is inside the current problem.
      return {
        phase: "loading",
        run,
        number: session.exercise.totalDone + 1,
        attemptNumber: session.exercise.lastAttemptNumber + 1,
        hintsUsed: session.exercise.lastCountHints,
      };
    }

    case "loaded": {
      if (state.phase !== "loading") return state;
      return {
        phase: "answering",
        run: state.run,
        problem: {
          item: action.item,
          number: state.number,
          attemptNumber: state.attemptNumber,
          hintsUsed: state.hintsUsed,
          hints: [],
          input: {},
          shownAt: action.now,
          notice: null,
        },
      };
    }

    case "edit":
      if (state.phase !== "answering" && state.phase !== "missed") return state;
      return { ...state, problem: { ...state.problem, input: action.input } };

    case "submit":
      if (state.phase !== "answering" && state.phase !== "missed") return state;
      return { phase: "submitting", run: state.run, problem: state.problem, kind: action.kind };

    case "resolved": {
      if (state.phase !== "submitting") return state;
      const { run, problem, kind } = state;
      const { result, now } = action;
      const hints = result.revealedItem?.hints ?? problem.hints;
      const updated: Run = { ...run, session: { ...run.session, task: result.task ?? run.session.task } };

      if (kind === "hint") {
        return {
          phase: "answering",
          run: updated,
          problem: { ...problem, hints, hintsUsed: problem.hintsUsed + 1 },
        };
      }
      if (kind === "skip") return afterProblem(updated, problem.number);

      // An ungradable answer is not a wrong attempt, so attemptNumber stays put.
      if (result.scoreType === "invalid") {
        return {
          phase: "answering",
          run: updated,
          problem: { ...problem, hints, notice: result.message ?? "Check your answer format" },
        };
      }
      if (result.correct) {
        const done: Run = { ...updated, points: updated.points + result.pointsEarned };
        if (isTaskDone(updated.session.task)) return { phase: "complete", run: done };
        return { phase: "correct", run: done, problem: { ...problem, hints }, pointsEarned: result.pointsEarned };
      }
      return {
        phase: "missed",
        run: updated,
        problem: { ...problem, hints, attemptNumber: problem.attemptNumber + 1, shownAt: now, notice: null },
        message: result.message,
      };
    }

    case "advance":
      if (state.phase !== "correct") return state;
      return afterProblem(state.run, state.problem.number);

    case "tryAgain":
      if (state.phase !== "missed") return state;
      return { phase: "answering", run: state.run, problem: state.problem };
  }
}

/**
 * The practice flow for one exercise. Async work runs in effects keyed on the
 * phase (start a task, load a problem) and in the returned actions (attempt,
 * hint, skip). Failures move to "error"; restarting resumes the same task
 * on Khan's side, so retrying is always safe.
 */
export function usePractice(exerciseId: string) {
  const [state, dispatch] = useReducer(reducer, { phase: "starting" });

  useEffect(() => {
    let live = true;
    const settle = (action: Action) => {
      if (live) dispatch(action);
    };
    const failed = (error: unknown) => settle({ type: "failed", error });

    if (state.phase === "starting") {
      startPractice(exerciseId).then((session) => settle({ type: "started", session }), failed);
    } else if (state.phase === "loading") {
      getProblem(exerciseId, state.number).then((item) => settle({ type: "loaded", item, now: Date.now() }), failed);
    }
    return () => {
      live = false;
    };
  }, [state, exerciseId]);

  const sendAttempt = (kind: Kind) => {
    if (state.phase !== "answering" && state.phase !== "missed") return;
    const { run, problem } = state;
    if (kind === "hint" && problem.hintsUsed >= problem.item.data.hints.length) return;

    dispatch({ type: "submit", kind });
    attemptProblem({
      session: run.session,
      item: problem.item,
      problemNumber: problem.number,
      attemptNumber: problem.attemptNumber,
      hintsUsed: problem.hintsUsed,
      secondsTaken: (Date.now() - problem.shownAt) / 1000,
      userInput: problem.input,
      kind,
    }).then(
      (result) => dispatch({ type: "resolved", result, now: Date.now() }),
      (error: unknown) => dispatch({ type: "failed", error }),
    );
  };

  return {
    state,
    restart: () => dispatch({ type: "restart" }),
    edit: (input: UserInput) => dispatch({ type: "edit", input }),
    check: () => {
      if (state.phase === "answering" && canCheck(state.problem)) sendAttempt("answer");
    },
    hint: () => sendAttempt("hint"),
    skip: () => sendAttempt("skip"),
    advance: () => dispatch({ type: "advance" }),
    tryAgain: () => dispatch({ type: "tryAgain" }),
  };
}
