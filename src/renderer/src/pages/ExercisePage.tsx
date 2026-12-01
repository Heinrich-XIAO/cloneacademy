import { useEffect, useState } from "react";
import { getRoute, openOnKhan, type ContentItem, type Lesson, type PracticeTask } from "@/api/khan";
import { PerseusContent, unsupportedWidgetTypes } from "@/perseus/PerseusContent";
import { Loading } from "@/components/Loading";
import { ErrorState } from "@/components/ErrorState";
import { canCheck, usePractice, type Problem, type State } from "@/practice/usePractice";
import "@/practice/practice.css";

type Exercise = { id: string; translatedTitle: string };

type Route =
  | { status: "loading" }
  | { status: "error"; error: unknown }
  | { status: "ready"; exercise: Exercise; lesson: Lesson | null };

const trimSlashes = (p: string) => p.replace(/^\/+|\/+$/g, "");

function nextItem(lesson: Lesson, path: string): ContentItem | null {
  const i = lesson.curatedChildren.findIndex((c) => trimSlashes(c.canonicalUrl) === trimSlashes(path));
  return lesson.curatedChildren[i + 1] ?? null;
}

export default function ExercisePage({ path }: { path: string }) {
  const [route, setRoute] = useState<Route>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setRoute({ status: "loading" });
    getRoute(path).then(
      ({ content, lesson }) => {
        if (!live) return;
        setRoute(
          content?.__typename === "Exercise"
            ? { status: "ready", exercise: content, lesson }
            : { status: "error", error: new Error("This page isn't a practice exercise.") },
        );
      },
      (error: unknown) => {
        if (live) setRoute({ status: "error", error });
      },
    );
    return () => {
      live = false;
    };
  }, [path, attempt]);

  if (route.status === "loading") return <Loading label="Loading exercise…" />;
  if (route.status === "error") return <ErrorState error={route.error} onRetry={() => setAttempt((n) => n + 1)} />;
  return <Practice key={route.exercise.id} path={path} exercise={route.exercise} lesson={route.lesson} />;
}

function Practice({ path, exercise, lesson }: { path: string; exercise: Exercise; lesson: Lesson | null }) {
  const practice = usePractice(exercise.id);
  const { state } = practice;
  const run = "run" in state ? state.run : null;
  const withProblem = "problem" in state ? state : null;

  const primary = () => {
    if (state.phase === "correct") practice.advance();
    else practice.check();
  };

  // Enter advances or checks. Inside inputs and buttons it is handled by the control itself.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || (e.target instanceof Element && e.target.closest("input, textarea, button, a, select"))) return;
      primary();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="practice">
      <header className="practice-header">
        <div>
          {lesson && (
            <a className="practice-crumb" href={`#/learn${lesson.relativeUrl}`}>
              {lesson.translatedTitle}
            </a>
          )}
          <h1>{exercise.translatedTitle}</h1>
        </div>
        <button className="btn btn-ghost" onClick={() => openOnKhan(`/${path}`)}>
          Open on Khan Academy
        </button>
      </header>

      {state.phase === "starting" && <Loading label="Starting practice…" />}
      {state.phase === "error" && <ErrorState error={state.error} onRetry={practice.restart} />}
      {state.phase === "complete" && (
        <Summary state={state} lesson={lesson} next={lesson ? nextItem(lesson, path) : null} onAgain={practice.restart} />
      )}

      {run && state.phase !== "complete" && (
        <>
          <ProgressDots task={run.session.task} current={withProblem ? withProblem.problem.number - 1 : null} />
          {withProblem ? (
            <ProblemCard state={withProblem} path={path} onEnter={primary} practice={practice} />
          ) : (
            <section className="card">
              <Loading label="Loading problem…" />
            </section>
          )}
        </>
      )}
    </div>
  );
}

function ProgressDots({ task, current }: { task: PracticeTask; current: number | null }) {
  return (
    <ol className="practice-dots" aria-label="Progress">
      {Array.from({ length: task.exerciseLength }, (_, i) => {
        const entry = task.taskAttemptHistory[i];
        const tone = !entry
          ? i === current
            ? "current"
            : "todo"
          : entry.seenHint
            ? "amber"
            : entry.correct
              ? "green"
              : "red";
        return <li key={i} className={`practice-dot practice-dot-${tone}`} />;
      })}
    </ol>
  );
}

type PracticeApi = ReturnType<typeof usePractice>;

function ProblemCard({
  state,
  path,
  onEnter,
  practice,
}: {
  state: Extract<State, { problem: Problem }>;
  path: string;
  onEnter: () => void;
  practice: PracticeApi;
}) {
  const { problem } = state;
  const question = problem.item.data.question;
  const unsupported = unsupportedWidgetTypes(question);
  const hintsLeft = problem.item.data.hints.length - problem.hintsUsed;
  const answering = state.phase === "answering";
  const busy = state.phase === "submitting";
  const locked = state.phase === "correct" || busy;
  const revealed = problem.hints.slice(0, problem.hintsUsed);

  return (
    <section className="card practice-card">
      <PerseusContent
        renderer={question}
        userInput={problem.input}
        onChange={practice.edit}
        readOnly={locked}
        onSubmit={onEnter}
      />

      {revealed.length > 0 && (
        <div className="practice-hints">
          {revealed.map((hint, i) => (
            <div className="practice-hint" key={i}>
              <span className="practice-hint-label">Hint {i + 1}</span>
              <PerseusContent renderer={hint} />
            </div>
          ))}
        </div>
      )}

      {unsupported.length > 0 && (
        <div className="practice-notice" role="alert">
          <p>This question uses {unsupported.join(", ")}, which CloneAcademy can't display yet.</p>
          <div className="practice-actions">
            <button className="btn" onClick={practice.skip} disabled={busy}>
              Skip question
            </button>
            <button className="btn btn-ghost" onClick={() => openOnKhan(`/${path}`)}>
              Open on Khan Academy
            </button>
          </div>
        </div>
      )}

      {state.phase === "correct" && (
        <div className="feedback feedback-success" role="status">
          <strong>Correct</strong>
          {state.pointsEarned > 0 && <span>+{state.pointsEarned} points</span>}
        </div>
      )}
      {state.phase === "missed" && (
        <div className="feedback feedback-danger" role="status">
          <span>{state.message ?? "Not quite. Check your work and try again."}</span>
          <button className="btn" onClick={practice.tryAgain}>
            Try again
          </button>
        </div>
      )}
      {answering && problem.notice && (
        <div className="feedback feedback-warning" role="status">
          {problem.notice}
        </div>
      )}

      <div className="practice-actions">
        {state.phase === "correct" ? (
          <button className="btn btn-primary" onClick={practice.advance} autoFocus>
            Next question
          </button>
        ) : (
          <button className="btn btn-primary" onClick={practice.check} disabled={!answering || !canCheck(problem)}>
            {state.phase === "submitting" && state.kind === "answer" ? "Checking…" : "Check"}
          </button>
        )}
        <button className="btn btn-ghost" onClick={practice.hint} disabled={locked || hintsLeft <= 0}>
          Get a hint ({hintsLeft} left)
        </button>
      </div>
    </section>
  );
}

function Summary({
  state,
  lesson,
  next,
  onAgain,
}: {
  state: Extract<State, { phase: "complete" }>;
  lesson: Lesson | null;
  next: ContentItem | null;
  onAgain: () => void;
}) {
  const { task } = state.run.session;
  const correct = task.taskAttemptHistory.filter((h) => h.correct).length;

  return (
    <section className="card practice-summary">
      <h2>Set complete</h2>
      <p className="practice-score">
        {correct}/{task.exerciseLength} correct
      </p>
      <p className="muted">{state.run.points} points earned this session</p>
      <div className="practice-actions">
        <button className="btn" onClick={onAgain}>
          Practice again
        </button>
        {lesson && (
          <a className="btn btn-ghost" href={`#/learn${lesson.relativeUrl}`}>
            Back to lesson
          </a>
        )}
        {next && (
          <a className="btn btn-primary" href={`#/learn${next.canonicalUrl}`}>
            Next
          </a>
        )}
      </div>
    </section>
  );
}
