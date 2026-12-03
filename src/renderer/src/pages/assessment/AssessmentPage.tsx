import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getRoute, type ContentItem, type Lesson, type Unit } from "@/api/khan";
import { getAssessmentResults, type AssessmentKind, type AssessmentResults, type AssessmentTask } from "@/api/assessment";
import { ErrorState } from "@/components/ErrorState";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import { PerseusContent, unsupportedWidgetTypes } from "@/perseus/PerseusContent";
import { ContentLayout, ContentTitle } from "@/pages/content/ContentLayout";
import { loadCourse, useLessonContext, type LessonContext } from "@/pages/content/lessonContext";
import { canCheck, errorText, useAssessment, type State } from "@/pages/assessment/useAssessment";
import { Scratchpad } from "@/practice/Scratchpad";
import { itemKind, learnLink, segmentsOf } from "@/routes";
import "@/practice/practice.css";
import "./assessment.css";

/** Everything the start screen and the run need, resolved from the URL and Khan's content data. */
type AssessmentInfo = {
  path: string;
  kind: AssessmentKind;
  /** "Quiz 1", "Unit test" or "Course challenge". */
  title: string;
  questions: number | null;
  minutes: { lower: number; upper: number } | null;
  /** The unit (quiz, unit test) or the course (challenge) the task belongs to. */
  courseOrUnitId: string;
  quizId: string | undefined;
  /** The lesson the quiz sits in. Null for the course challenge, which is shown full width. */
  lesson: Lesson | null;
  backLabel: string;
  backTo: string;
};

const DESCRIPTIONS: Record<AssessmentKind, string> = {
  quiz: "Level up on the above skills.",
  "unit-test": "Level up on the above skills.",
  "course-challenge": "Test your knowledge of the skills in this course.",
};

/** Resolves the quiz, unit test or course challenge at `path`. */
async function loadAssessment(path: string): Promise<AssessmentInfo> {
  const kind = itemKind(path);
  const segments = segmentsOf(path);
  const coursePath = segments.slice(0, 2).join("/");
  const unitPath = `/${segments.slice(0, 3).join("/")}`;
  if (kind !== "quiz" && kind !== "unit-test" && kind !== "challenge") throw new Error("This page isn't an assessment.");

  const route = await getRoute(path);
  // Quizzes, unit tests and the challenge are the content items; anything else at this path is not an assessment.
  const content = route.content && "contentKind" in route.content ? route.content : null;
  if (!content) throw new Error("This assessment couldn't be found.");
  const timeEstimate: ContentItem["timeEstimate"] = content.timeEstimate ?? null;
  const minutes = timeEstimate ? { lower: timeEstimate.lowerBound, upper: timeEstimate.upperBound } : null;

  if (kind === "challenge") {
    return {
      path,
      kind: "course-challenge",
      title: "Course challenge",
      questions: content.exerciseLength ?? null,
      minutes,
      courseOrUnitId: content.id,
      quizId: undefined,
      lesson: null,
      backLabel: "Back to course",
      backTo: learnLink(coursePath),
    };
  }

  const course = await loadCourse(coursePath);
  const unit: Unit | undefined = course?.unitChildren.find((u) => u.relativeUrl === unitPath);
  if (!unit) throw new Error("This unit couldn't be found.");
  const isQuiz = kind === "quiz";
  // Khan's title is "Algebra foundations: Quiz 1"; the part after the colon is what the page calls it.
  const shortTitle = content.translatedTitle.split(":").pop()?.trim() ?? "";
  return {
    path,
    kind: isQuiz ? "quiz" : "unit-test",
    title: shortTitle || (isQuiz ? "Quiz" : "Unit test"),
    questions: content.exerciseLength ?? null,
    minutes,
    courseOrUnitId: unit.id,
    quizId: isQuiz ? content.id : undefined,
    lesson: route.lesson,
    backLabel: "Back to unit",
    backTo: learnLink(unit.relativeUrl),
  };
}

export default function AssessmentPage({ path }: { path: string }) {
  const route = useAsync(() => loadAssessment(path), [path]);
  if (route.loading) return <Loading label="Loading…" />;
  if (route.error) return <ErrorState error={route.error} onRetry={route.reload} />;
  if (!route.data) return <ErrorState error={new Error("This assessment couldn't be found.")} />;
  return <AssessmentView key={path} info={route.data} />;
}

/** Start screen first. Khan creates the task only after "Let's go", so opening the page never changes progress. */
function AssessmentView({ info }: { info: AssessmentInfo }) {
  const ctx = useLessonContext(info.path, info.lesson);
  const [started, setStarted] = useState(false);

  if (started) return <Run info={info} ctx={ctx} />;

  const countLine = [
    info.questions !== null ? `${info.questions} ${info.questions === 1 ? "question" : "questions"}` : null,
    info.minutes ? `${info.minutes.lower}–${info.minutes.upper} minutes` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <ContentLayout
      path={info.path}
      lesson={info.lesson}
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
      <section className="ex-start">
        <h2>{info.title}</h2>
        {countLine && <p className="assessment-count">{countLine}</p>}
        <p>{DESCRIPTIONS[info.kind]}</p>
      </section>
    </ContentLayout>
  );
}

function Run({ info, ctx }: { info: AssessmentInfo; ctx: LessonContext | null }) {
  const flow = useAssessment({ kind: info.kind, courseOrUnitId: info.courseOrUnitId, quizId: info.quizId });
  const { state } = flow;

  // Enter checks the answer or moves on. Inside inputs and buttons the control handles it.
  const primary = () => {
    if (state.phase === "feedback") flow.next();
    else flow.check();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || (e.target instanceof Element && e.target.closest("input, textarea, button, a, select"))) return;
      primary();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const [drawing, setDrawing] = useState(false);
  const task = "task" in state ? state.task : null;
  const bar =
    task && state.phase !== "complete" ? (
      <AssessmentBar state={state} flow={flow} drawing={drawing} onToggleDrawing={() => setDrawing((on) => !on)} />
    ) : undefined;

  return (
    <ContentLayout path={info.path} lesson={info.lesson} ctx={ctx} bar={bar}>
      {state.phase !== "complete" && <ContentTitle path={info.path} title={info.title} />}
      {state.phase === "complete" ? (
        <Summary info={info} task={state.task} onTryAgain={flow.restart} />
      ) : (
        <section className="ex-panel">
          <div className="ex-body">
            <Body state={state} onEnter={primary} flow={flow} drawing={drawing} onCloseDrawing={() => setDrawing(false)} />
          </div>
        </section>
      )}
    </ContentLayout>
  );
}

type Flow = ReturnType<typeof useAssessment>;

function Body({
  state,
  onEnter,
  flow,
  drawing,
  onCloseDrawing,
}: {
  state: State;
  onEnter: () => void;
  flow: Flow;
  drawing: boolean;
  onCloseDrawing: () => void;
}) {
  if (state.phase === "starting") return <Loading label="Starting…" />;
  if (state.phase === "error") return <ErrorState error={state.error} onRetry={flow.restart} />;
  if (state.phase === "complete") return null;
  if (state.phase === "loading") return <Loading label="Loading question…" />;

  const { shown } = state;
  const question = shown.item.data.question;
  const unsupported = unsupportedWidgetTypes(question);
  const locked = state.phase !== "answering";
  return (
    <Scratchpad open={drawing} onClose={onCloseDrawing} resetKey={shown.index}>
      <div className="practice-card">
        <PerseusContent renderer={question} userInput={shown.input} onChange={flow.edit} readOnly={locked} onSubmit={onEnter} />
        {unsupported.length > 0 && (
          <div className="practice-notice" role="alert">
            <p>This question uses {unsupported.join(", ")}, which CloneAcademy can&apos;t display yet.</p>
            <div className="practice-actions">
              <button className="btn" type="button" onClick={flow.skip} disabled={state.phase !== "answering"}>
                Skip question
              </button>
            </div>
          </div>
        )}
      </div>
    </Scratchpad>
  );
}

/** Bottom bar during the questions: feedback on the left, question count and dots in the middle, actions on the right. */
function AssessmentBar({
  state,
  flow,
  drawing,
  onToggleDrawing,
}: {
  state: State;
  flow: Flow;
  drawing: boolean;
  onToggleDrawing: () => void;
}) {
  if (state.phase === "starting" || state.phase === "error" || state.phase === "complete") return null;
  const task: AssessmentTask = state.task;
  const total = task.questions.length;
  const shown = "shown" in state ? state.shown : null;
  const current = shown ? shown.index : state.phase === "loading" ? state.index : null;
  const feedback = state.phase === "feedback" ? state : null;
  const answering = state.phase === "answering";
  const busy = state.phase === "submitting";
  const isLast = current !== null && current + 1 >= total;
  const tone = feedback ? (feedback.correct ? " is-correct" : " is-missed") : "";

  return (
    <div className={`ex-bar${tone}`}>
      <div className="ex-bar-start">
        {!feedback && !(answering && shown?.notice) && (
          <button className="ex-icon-button" type="button" onClick={onToggleDrawing} aria-pressed={drawing} aria-label="Draw on exercise">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="8.5" />
              <path d="M8 15.5l4-8 4 8M9.5 13h5" />
            </svg>
          </button>
        )}
        {feedback && (
          <div className={`ex-feedback ${feedback.correct ? "is-correct" : "is-missed"}`}>
            {feedback.correct ? "Correct" : "Incorrect"}
            {feedback.message && <small>{feedback.message}</small>}
          </div>
        )}
        {answering && shown?.notice && <span className="ex-notice">{shown.notice}</span>}
      </div>

      <div className="ex-bar-center" data-many={total > 6 ? "true" : undefined}>
        {current !== null && <span className="ex-bar-count">Question {current + 1} of {total}</span>}
        {current !== null && <span className="ex-bar-short">{current + 1}/{total}</span>}
        <ProgressDots task={task} current={current} />
      </div>

      <div className="ex-bar-end">
        {feedback && (
          <button className="btn btn-primary ex-check" type="button" onClick={flow.next} autoFocus>
            {isLast ? "See results" : "Next question"}
          </button>
        )}
        {(answering || busy) && (
          <button
            className="btn btn-primary ex-check"
            type="button"
            onClick={flow.check}
            disabled={!answering || !shown || !canCheck(shown)}
          >
            {busy ? "Checking…" : "Check"}
          </button>
        )}
      </div>
    </div>
  );
}

function ProgressDots({ task, current }: { task: AssessmentTask; current: number | null }) {
  return (
    <ol className="practice-dots assessment-dots" aria-label="Progress">
      {task.questions.map((_, i) => {
        const entry = task.taskAttemptHistory[i];
        const tone = entry ? (entry.correct ? "green" : "red") : i === current ? "current" : "todo";
        return <li key={i} className={`practice-dot practice-dot-${tone}`} />;
      })}
    </ol>
  );
}

/** The end of the task: score, skill changes from Khan's end-of-task summary, and the way out. */
function Summary({ info, task, onTryAgain }: { info: AssessmentInfo; task: AssessmentTask; onTryAgain: () => void }) {
  const results = useAsync(() => getAssessmentResults(info.kind, task.id, info.courseOrUnitId), [task.id]);
  const [reviewing, setReviewing] = useState(false);
  const total = task.questions.length;
  const correct = task.taskAttemptHistory.filter((a) => a.correct).length;

  return (
    <section className="practice-summary assessment-summary">
      <h2>{info.title} complete</h2>
      <p className="practice-score">
        You got {correct} out of {total} correct
      </p>
      {task.pointsEarned > 0 && <p className="muted">{task.pointsEarned} points earned</p>}

      <SkillResults results={results.data} loading={results.loading} error={results.error} />

      {reviewing && (
        <ol className="assessment-review" aria-label="Question results">
          {task.questions.map((_, i) => {
            const entry = task.taskAttemptHistory[i];
            return (
              <li key={i} className={entry?.correct ? "is-correct" : "is-missed"}>
                <span>Question {i + 1}</span>
                <span>{entry ? (entry.correct ? "Correct" : "Incorrect") : "Not answered"}</span>
              </li>
            );
          })}
        </ol>
      )}

      <div className="practice-actions">
        <button className="btn" type="button" onClick={() => setReviewing((v) => !v)}>
          {reviewing ? "Hide review" : "Review"}
        </button>
        <button className="btn" type="button" onClick={onTryAgain} disabled={!task.canRestart}>
          Try again
        </button>
        <Link className="btn btn-primary" to={info.backTo}>
          {info.backLabel}
        </Link>
      </div>
    </section>
  );
}

function SkillResults({ results, loading, error }: { results: AssessmentResults | null | undefined; loading: boolean; error: unknown }) {
  if (loading) return <Loading label="Loading results…" />;
  if (error) return <p className="muted">Skill results aren&apos;t available right now ({errorText(error)}).</p>;
  if (!results) return null;
  return (
    <div className="assessment-skills">
      <p className="assessment-skills-counts">
        Skills leveled up: {results.skillsLeveledUp} · No change: {results.skillsNoChange} · Leveled down: {results.skillsLeveledDown}
      </p>
      {results.skillChanges.length > 0 && (
        <ul>
          {results.skillChanges.map((skill) => (
            <li key={skill.id}>
              <span>{skill.title}</span>
              <span className="assessment-direction">{skill.changeDirection.toLowerCase()}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
