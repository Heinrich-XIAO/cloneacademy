import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { getRoute, openOnKhan, type Exercise, type Lesson, type PracticeTask, type RoutedContent, type Video } from "@/api/khan";
import { ErrorState } from "@/components/ErrorState";
import { kindInfo } from "@/components/KindIcon";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import { PerseusContent, unsupportedWidgetTypes } from "@/perseus/PerseusContent";
import { ContentLayout, ContentTitle } from "@/pages/content/ContentLayout";
import { nextItemAfter, useLessonContext, type LessonContext } from "@/pages/content/lessonContext";
import { usePractice, type Problem, type State } from "@/practice/usePractice";
import { Scratchpad } from "@/practice/Scratchpad";
import "@/practice/practice.css";
import { learnLink } from "@/routes";

function isExercise(content: RoutedContent | null): content is Exercise {
  return content?.__typename === "Exercise";
}

function isVideo(content: RoutedContent | null): content is Video {
  return content?.__typename === "Video";
}

/** The lesson's list entry for this page. It carries Khan's question count for the exercise. */
function lessonItemFor(path: string, lesson: Lesson | null) {
  return lesson?.curatedChildren.find((item) => learnLink(item.canonicalUrl) === learnLink(path)) ?? null;
}

/** Khan's "Related content" for an exercise is the video just before it in the lesson. */
function relatedVideoPath(path: string, lesson: Lesson | null): string | null {
  if (!lesson) return null;
  const index = lesson.curatedChildren.findIndex((item) => learnLink(item.canonicalUrl) === learnLink(path));
  if (index < 0) return null;
  const video = lesson.curatedChildren.slice(0, index).findLast((item) => item.contentKind === "Video");
  return video?.canonicalUrl ?? null;
}

function formatDuration(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

export default function ExercisePage({ path }: { path: string }) {
  const route = useAsync(() => getRoute(path), [path]);

  if (route.loading) return <Loading label="Loading exercise…" />;
  if (route.error) return <ErrorState error={route.error} onRetry={route.reload} />;
  const content = route.data?.content ?? null;
  if (!isExercise(content)) {
    return <ErrorState error={new Error("This page isn't a practice exercise.")} />;
  }
  return <ExerciseView key={content.id} path={path} exercise={content} lesson={route.data?.lesson ?? null} />;
}

/** Start screen first. Practice (and the Khan request that starts a task) only begins after "Let's go". */
function ExerciseView({ path, exercise, lesson }: { path: string; exercise: Exercise; lesson: Lesson | null }) {
  const ctx = useLessonContext(path, lesson);
  const [started, setStarted] = useState(false);

  if (started) return <Practice path={path} exercise={exercise} lesson={lesson} ctx={ctx} />;

  const questionCount = lessonItemFor(path, lesson)?.exerciseLength;

  return (
    <ContentLayout
      path={path}
      lesson={lesson}
      ctx={ctx}
      bar={
        <div className="ex-bar">
          <div className="ex-bar-start" />
          <div className="ex-bar-center" />
          <div className="ex-bar-end">
            <button className="btn btn-primary ex-start-button" type="button" onClick={() => setStarted(true)} autoFocus>
              Let&apos;s go
            </button>
          </div>
        </div>
      }
    >
      <ContentTitle path={path} title={exercise.translatedTitle} />
      <section className="ex-start">
        <h2>Ready to practice?</h2>
        <p>Okay, show us what you can do!</p>
        {questionCount !== undefined && <p className="ex-start-count">{questionCount === 1 ? "1 question" : `${questionCount} questions`}</p>}
        <StartBand />
      </section>
    </ContentLayout>
  );
}

function Practice({
  path,
  exercise,
  lesson,
  ctx,
}: {
  path: string;
  exercise: Exercise;
  lesson: Lesson | null;
  ctx: LessonContext | null;
}) {
  const practice = usePractice(exercise.id);
  const { state } = practice;
  const withProblem = "problem" in state ? state : null;
  const [drawing, setDrawing] = useState(false);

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

  const next = lesson ? nextItemAfter(path, lesson, ctx) : null;

  return (
    <ContentLayout
      path={path}
      lesson={lesson}
      ctx={ctx}
      bar={<PracticeBar state={state} practice={practice} drawing={drawing} onToggleDrawing={() => setDrawing((on) => !on)} />}
    >
      <ContentTitle path={path} title={exercise.translatedTitle} />
      <section className="ex-panel">
        {state.phase === "starting" && <Loading label="Starting practice…" />}
        {state.phase === "error" && (
          <div className="ex-body">
            <ErrorState error={state.error} onRetry={practice.restart} />
          </div>
        )}
        {state.phase === "complete" && (
          <div className="ex-body">
            <Summary state={state} lesson={lesson} next={next} onAgain={practice.restart} />
          </div>
        )}
        {"run" in state && state.phase !== "complete" && (
          <div className="ex-body">
            {withProblem ? (
              <ProblemCard state={withProblem} onEnter={primary} practice={practice} drawing={drawing} onCloseDrawing={() => setDrawing(false)} />
            ) : (
              <Loading label="Loading problem…" />
            )}
            <RelatedVideo videoPath={relatedVideoPath(path, lesson)} />
            <div className="ex-report">
              <button type="button" onClick={() => void openOnKhan(`/${path}`)}>
                Report a problem
              </button>
            </div>
          </div>
        )}
      </section>
    </ContentLayout>
  );
}

/** Decorative band at the foot of the start screen: plain geometric shapes in tints of the panel blue. */
function StartBand() {
  return (
    <svg className="ex-start-band" viewBox="0 0 1440 220" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <polygon points="0,220 0,70 150,30 300,110 300,220" fill="#3f68c2" />
      <circle cx="560" cy="220" r="120" fill="#6d91dc" />
      <rect x="760" y="110" width="150" height="150" transform="rotate(-18 835 185)" fill="#9fb9ec" />
      <polygon points="1040,220 1120,90 1200,220" fill="#c9d8f6" />
      <path d="M1290 220a110 110 0 0 1 220 0z" fill="#3f68c2" />
    </svg>
  );
}

/** Khan's related video under the question: thumbnail with a duration badge, title, and dividers above and below. */
function RelatedVideo({ videoPath }: { videoPath: string | null }) {
  const route = useAsync(async () => (videoPath ? (await getRoute(videoPath)).content : null), [videoPath]);
  const content = route.data ?? null;
  if (!videoPath || !isVideo(content)) return null;

  return (
    <section className="ex-related" aria-labelledby="ex-related-heading">
      <h2 id="ex-related-heading">Related content</h2>
      <Link className="ex-related-card" to={learnLink(videoPath)}>
        <span className="ex-related-thumb">
          {content.imageUrl && <img src={content.imageUrl} alt="" />}
          <span className="ex-related-duration">▶ {formatDuration(content.duration)}</span>
        </span>
        <span className="ex-related-title">{content.translatedTitle}</span>
      </Link>
    </section>
  );
}

type PracticeApi = ReturnType<typeof usePractice>;

/** The bottom bar: feedback or the draw icon on the left, restart and progress in the middle, actions on the right. */
function PracticeBar({
  state,
  practice,
  drawing,
  onToggleDrawing,
}: {
  state: State;
  practice: PracticeApi;
  drawing: boolean;
  onToggleDrawing: () => void;
}) {
  if (!("run" in state) || state.phase === "complete") return null;
  const task = state.run.session.task;
  const problemState = "problem" in state ? state : null;
  const problem = problemState?.problem ?? null;
  const answering = state.phase === "answering";
  const busy = state.phase === "submitting";
  const hintsLeft = problem ? problem.item.data.hints.length - problem.hintsUsed : 0;
  const currentIndex = problem ? problem.number - 1 : null;
  const tone = state.phase === "correct" ? " is-correct" : state.phase === "missed" ? " is-missed" : "";

  return (
    <div className={`ex-bar${tone}`}>
      <div className="ex-bar-start">
        {state.phase === "correct" && <div className="ex-feedback is-correct">Nice!</div>}
        {state.phase === "missed" && (
          <div className="ex-feedback is-missed">
            Not quite yet…
            {state.message && <small>{state.message}</small>}
          </div>
        )}
        {answering && problem?.notice && <span className="ex-notice">{problem.notice}</span>}
        {state.phase !== "correct" && state.phase !== "missed" && !(answering && problem?.notice) && (
          <button
            className="ex-icon-button"
            type="button"
            onClick={onToggleDrawing}
            aria-pressed={drawing}
            aria-label="Draw on exercise"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="8.5" />
              <path d="M8 15.5l4-8 4 8M9.5 13h5" />
            </svg>
          </button>
        )}
      </div>

      <div className="ex-bar-center" data-many={task.exerciseLength > 6 ? "true" : undefined}>
        <button className="ex-icon-button" type="button" onClick={practice.restart} aria-label="Start over" disabled={busy}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
            <path d="M19.5 4.5v4h-4" />
          </svg>
        </button>
        <span className="ex-bar-count">{task.exerciseLength === 1 ? "Do 1 problem" : `Do ${task.exerciseLength} problems`}</span>
        {currentIndex !== null && <span className="ex-bar-short">{currentIndex + 1}/{task.exerciseLength}</span>}
        <ProgressDots task={task} current={currentIndex} />
      </div>

      <div className="ex-bar-end">
        {state.phase === "correct" && (
          <button className="btn btn-primary ex-check" type="button" onClick={practice.advance} autoFocus>
            Next question
          </button>
        )}
        {state.phase === "missed" && (
          <button className="btn btn-primary ex-check" type="button" onClick={practice.tryAgain} autoFocus>
            Try again
          </button>
        )}
        {(answering || busy) && (
          <>
            {problem && hintsLeft > 0 && (problem.attemptNumber > 1 || problem.hintsUsed > 0) && (
              <button className="ex-text-button ex-hint" type="button" onClick={practice.hint} disabled={busy}>
                Get a hint
              </button>
            )}
            <button className="ex-text-button" type="button" onClick={practice.skip} disabled={busy}>
              Skip
            </button>
            <button
              className="btn btn-primary ex-check"
              type="button"
              onClick={practice.check}
              disabled={!answering}
            >
              {state.phase === "submitting" && state.kind === "answer" ? "Checking…" : "Check"}
            </button>
          </>
        )}
      </div>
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

function ProblemCard({
  state,
  onEnter,
  practice,
  drawing,
  onCloseDrawing,
}: {
  state: Extract<State, { problem: Problem }>;
  onEnter: () => void;
  practice: PracticeApi;
  drawing: boolean;
  onCloseDrawing: () => void;
}) {
  const { problem } = state;
  const question = problem.item.data.question;
  const unsupported = unsupportedWidgetTypes(question);
  const busy = state.phase === "submitting";
  const locked = state.phase === "correct" || busy;
  const revealed = problem.hints.slice(0, problem.hintsUsed);

  return (
    <Scratchpad open={drawing} onClose={onCloseDrawing} resetKey={problem.number}>
      <div className="practice-card">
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
            <p>This question uses {unsupported.join(", ")}, which CloneAcademy can&apos;t display yet.</p>
            <div className="practice-actions">
              <button className="btn" onClick={practice.skip} disabled={busy}>
                Skip question
              </button>
            </div>
          </div>
        )}
      </div>
    </Scratchpad>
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
  next: ReturnType<typeof nextItemAfter>;
  onAgain: () => void;
}) {
  const { task } = state.run.session;
  const correct = task.taskAttemptHistory.filter((h) => h.correct).length;
  const actions: ReactNode[] = [
    <button key="again" className="btn" type="button" onClick={onAgain}>
      Practice again
    </button>,
  ];
  if (lesson) {
    actions.push(
      <a key="back" className="btn btn-ghost" href={`#${learnLink(lesson.relativeUrl)}`}>
        Back to lesson
      </a>,
    );
  }
  if (next) {
    actions.push(
      <a key="next" className="btn btn-primary" href={`#${learnLink(next.canonicalUrl)}`}>
        Up next: {kindInfo(next.contentKind).label.toLowerCase()}
      </a>,
    );
  }

  return (
    <section className="practice-summary">
      <h2>Set complete</h2>
      <p className="practice-score">
        {correct}/{task.exerciseLength} correct
      </p>
      <p className="muted">{state.run.points} points earned this session</p>
      <div className="practice-actions">{actions}</div>
    </section>
  );
}
