import { useEffect, useReducer } from "react";
import type { AssessmentItem } from "@/api/khan";
import {
  attemptAssessmentQuestion,
  getQuestion,
  nextQuestionIndex,
  startAssessment,
  type AssessmentKind,
  type AssessmentTask,
} from "@/api/assessment";
import { isAnswerComplete, unsupportedWidgetTypes, type UserInput } from "@/perseus/PerseusContent";

/** The question on screen. `index` is 0-based within the task's reserved items. */
export type Shown = {
  index: number;
  item: AssessmentItem;
  input: UserInput;
  shownAt: number;
  /** Why the last answer couldn't be graded. */
  notice: string | null;
};

/** Every screen of an assessment after the start screen. */
export type State =
  | { phase: "starting" }
  | { phase: "error"; error: unknown }
  | { phase: "loading"; task: AssessmentTask; index: number }
  | { phase: "answering"; task: AssessmentTask; shown: Shown }
  | { phase: "submitting"; task: AssessmentTask; shown: Shown; skipped: boolean }
  | { phase: "feedback"; task: AssessmentTask; shown: Shown; correct: boolean; message: string | null }
  | { phase: "complete"; task: AssessmentTask };

type Action =
  | { type: "restart" }
  | { type: "started"; task: AssessmentTask }
  | { type: "loaded"; item: AssessmentItem; now: number }
  | { type: "failed"; error: unknown }
  | { type: "edit"; input: UserInput }
  | { type: "submit"; skipped: boolean }
  | { type: "resolved"; task: AssessmentTask; correct: boolean; message: string | null; scoreType: string }
  | { type: "failedAnswer"; error: unknown }
  | { type: "next" };

/** Where the task goes next: the next unanswered question, or the end. */
function afterTask(task: AssessmentTask): State {
  const index = nextQuestionIndex(task);
  if (index < 0) return { phase: "complete", task };
  return { phase: "loading", task, index };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "restart":
      return { phase: "starting" };

    case "started":
      if (state.phase !== "starting") return state;
      return afterTask(action.task);

    case "loaded": {
      if (state.phase !== "loading") return state;
      return {
        phase: "answering",
        task: state.task,
        shown: {
          index: state.index,
          item: action.item,
          input: {},
          shownAt: action.now,
          notice: null,
        },
      };
    }

    case "edit":
      if (state.phase !== "answering") return state;
      return { ...state, shown: { ...state.shown, input: action.input, notice: null } };

    case "submit":
      if (state.phase !== "answering") return state;
      return { phase: "submitting", task: state.task, shown: state.shown, skipped: action.skipped };

    case "resolved": {
      if (state.phase !== "submitting") return state;
      const { task } = action;
      // An ungradable answer is not an attempt: the same question stays open.
      if (action.scoreType === "invalid") {
        return {
          phase: "answering",
          task: state.task,
          shown: { ...state.shown, notice: action.message ?? "Check your answer format" },
        };
      }
      return { phase: "feedback", task, shown: state.shown, correct: action.correct, message: action.message };
    }

    case "failedAnswer":
      if (state.phase !== "submitting") return state;
      return {
        phase: "answering",
        task: state.task,
        shown: { ...state.shown, notice: errorText(action.error) },
      };

    case "next":
      if (state.phase !== "feedback") return state;
      return afterTask(state.task);

    case "failed":
      return { phase: "error", error: action.error };
  }
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong";
}

/** Can the answer be sent? Every input is filled and the widgets can be shown. */
export function canCheck(shown: Shown): boolean {
  const question = shown.item.data.question;
  return unsupportedWidgetTypes(question).length === 0 && isAnswerComplete(question, shown.input);
}

/**
 * One assessment run. Start (or resume) the task on mount, load each reserved
 * question in turn, grade each answer on Khan, and stop at the end of the task.
 * Quizzes and tests take one attempt per question, so there is no retry loop.
 */
export function useAssessment(args: { kind: AssessmentKind; courseOrUnitId: string; quizId?: string }) {
  const { kind, courseOrUnitId, quizId } = args;
  const [state, dispatch] = useReducer(reducer, { phase: "starting" });

  useEffect(() => {
    let live = true;
    const settle = (action: Action) => {
      if (live) dispatch(action);
    };
    const failed = (error: unknown) => settle({ type: "failed", error });

    if (state.phase === "starting") {
      startAssessment({ kind, courseOrUnitId, quizId }).then((task) => settle({ type: "started", task }), failed);
    } else if (state.phase === "loading") {
      const question = state.task.questions[state.index];
      if (!question) {
        failed(new Error("This question can't be loaded"));
      } else {
        getQuestion(question).then((item) => settle({ type: "loaded", item, now: Date.now() }), failed);
      }
    }
    return () => {
      live = false;
    };
  }, [state, kind, courseOrUnitId, quizId]);

  const send = (skipped: boolean) => {
    if (state.phase !== "answering") return;
    const { task, shown } = state;
    dispatch({ type: "submit", skipped });
    attemptAssessmentQuestion({
      task,
      courseOrUnitId,
      index: shown.index,
      item: shown.item,
      secondsTaken: (Date.now() - shown.shownAt) / 1000,
      userInput: skipped ? {} : shown.input,
      skipped,
    }).then(
      (outcome) =>
        dispatch({
          type: "resolved",
          task: outcome.task,
          correct: outcome.correct,
          message: skipped ? "Skipped" : outcome.message,
          scoreType: outcome.scoreType,
        }),
      (error: unknown) => dispatch({ type: "failedAnswer", error }),
    );
  };

  return {
    state,
    restart: () => dispatch({ type: "restart" }),
    edit: (input: UserInput) => dispatch({ type: "edit", input }),
    check: () => {
      if (state.phase === "answering" && canCheck(state.shown)) send(false);
    },
    skip: () => send(true),
    next: () => dispatch({ type: "next" }),
  };
}
