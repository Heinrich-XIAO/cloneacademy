import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { openOnKhan, type Lesson } from "@/api/khan";
import { KindIcon } from "@/components/KindIcon";
import { humanSlug, learnLink, segmentsOf } from "@/routes";
import { useBackHandler } from "@/shell/useDismiss";
import type { LessonContext } from "./lessonContext";
import "./content.css";

type LayoutProps = {
  path: string;
  /** The lesson the item belongs to. Without one the page is shown full width, with no content library. */
  lesson: Lesson | null;
  ctx: LessonContext | null;
  /** Per-page actions for the fixed bottom bar. */
  bar?: ReactNode;
  children: ReactNode;
};

const LEGAL_LINKS = [
  { label: "Terms of use", path: "/about/tos" },
  { label: "Privacy Policy", path: "/about/privacy-policy" },
  { label: "Cookie Notice", path: "/about/cookie-notice" },
];

const NARROW_QUERY = "(max-width: 900px)";

function matchesNarrow(): boolean {
  return typeof window !== "undefined" && window.matchMedia(NARROW_QUERY).matches;
}

/** Khan's lesson layout: the content library on the left, the page on the right, a bottom bar for actions. */
export function ContentLayout({ path, lesson, ctx, bar, children }: LayoutProps) {
  const [narrow, setNarrow] = useState(matchesNarrow);
  const [collapsed, setCollapsed] = useState(matchesNarrow);

  useEffect(() => {
    const mq = window.matchMedia(NARROW_QUERY);
    const onChange = () => setNarrow(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (matchesNarrow()) setCollapsed(true);
  }, [path]);

  const closeDrawer = useCallback(() => setCollapsed(true), []);
  useBackHandler(Boolean(lesson) && !collapsed && narrow, closeDrawer);

  const toggleButton = lesson ? (
    <button
      type="button"
      className={`cl-toggle${collapsed ? " is-collapsed" : ""}`}
      aria-label={collapsed ? "Open content list" : "Close content list"}
      aria-expanded={!collapsed}
      onClick={() => setCollapsed((value) => !value)}
    >
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={collapsed ? "M9 6l6 6-6 6" : "M15 6l-6 6 6 6"} />
      </svg>
    </button>
  ) : null;

  return (
    <div className="cl">
      {lesson && !collapsed && <div className="cl-backdrop" onClick={closeDrawer} aria-hidden="true" />}
      {lesson && !collapsed && <ContentLibrary path={path} lesson={lesson} ctx={ctx} />}
      {(!narrow || !collapsed) && toggleButton}
      <div className="cl-main">
        <div className="cl-scroll">
          {narrow && collapsed && toggleButton}
          {children}
        </div>
        {bar && <div className="cl-bar">{bar}</div>}
      </div>
    </div>
  );
}

/** The page's title and the Share link row, centered above the content. */
export function ContentTitle({ path, title }: { path: string; title: string }) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (copyState === "idle") return;
    const id = window.setTimeout(() => setCopyState("idle"), 2000);
    return () => window.clearTimeout(id);
  }, [copyState]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`https://www.khanacademy.org/${segmentsOf(path).join("/")}`);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  return (
    <header className="content-title">
      <h1>{title}</h1>
      <button type="button" className="share-link" onClick={() => void copyLink()}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M10 13.5a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" />
          <path d="M14 10.5a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />
        </svg>
        {copyState === "copied" ? "Copied!" : copyState === "failed" ? "Couldn't copy" : "Share link"}
      </button>
    </header>
  );
}

/** Link button used in the bottom bar for "Up next: <kind>". */
export function UpNextLink({ kindLabel, to }: { kindLabel: string; to: string }) {
  return (
    <Link className="btn btn-primary cl-up-next" to={to}>
      Up next: {kindLabel.toLowerCase()}
    </Link>
  );
}

function ContentLibrary({ path, lesson, ctx }: { path: string; lesson: Lesson; ctx: LessonContext | null }) {
  const segments = segmentsOf(path);
  const courseTitle = ctx?.course.translatedTitle ?? humanSlug(segments[1] ?? "");
  const courseLink = ctx ? learnLink(ctx.course.relativeUrl) : null;
  const unitLink = ctx?.unit ? learnLink(ctx.unit.relativeUrl) : null;
  const items = lesson.curatedChildren;
  const current = learnLink(path);
  const unitNumber = ctx?.unit ? ctx.course.unitChildren.findIndex((u) => u.id === ctx.unit?.id) + 1 : 0;

  return (
    <aside className="cl-library" id="content-library-content-panel" aria-label="Content library">
      <div className="cl-card">
        <header className="cl-course">
          <span className="cl-course-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#ffffff" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 5.5C6 4.5 8.5 4.5 11.5 6v13c-3-1.5-5.5-1.5-7.5-.5z" />
              <path d="M20 5.5C18 4.5 15.5 4.5 12.5 6v13c3-1.5 5.5-1.5 7.5-.5z" />
            </svg>
          </span>
          <span className="cl-course-title">{courseTitle}</span>
        </header>

        <div className="cl-nav">
          <LessonArrow direction="prev" lesson={ctx?.prevLesson ?? null} />
          <div className="cl-nav-text">
            <div className="cl-breadcrumb">
              {courseLink ? (
                <Link to={courseLink}>Course: {courseTitle}</Link>
              ) : (
                <span>Course: {courseTitle}</span>
              )}
              {ctx?.unit && <span className="cl-sep">&gt;</span>}
              {unitLink && <Link to={unitLink}>Unit {unitNumber}</Link>}
            </div>
            <div className="cl-lesson-title">
              {ctx ? `Lesson ${ctx.lessonNumber}: ` : ""}
              {lesson.translatedTitle}
            </div>
          </div>
          <LessonArrow direction="next" lesson={ctx?.nextLesson ?? null} />
        </div>

        <div className="cl-list">
          <ol className="cl-items">
            {items.map((item) => {
              const isCurrent = learnLink(item.canonicalUrl) === current;
              const status = ctx?.completion.get(item.progressKey);
              const done = status === "COMPLETE";
              const subtitle = item.contentKind === "Exercise" ? exerciseStatus(status) : null;
              return (
                <li key={item.id}>
                  <Link
                    to={learnLink(item.canonicalUrl)}
                    className={`cl-item${isCurrent ? " is-current" : ""}${subtitle ? " has-sub" : ""}`}
                    aria-current={isCurrent ? "page" : undefined}
                  >
                    <span className="cl-item-icon">
                      <KindIcon contentKind={item.contentKind} />
                      {done && (
                        <span className="cl-check" aria-label="Completed">
                          <svg viewBox="0 0 12 12" width="8" height="8" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M2.5 6.2l2.2 2.1 4.8-4.9" />
                          </svg>
                        </span>
                      )}
                    </span>
                    <span className="cl-item-text">
                      <span className="cl-item-title">{item.translatedTitle}</span>
                      {subtitle && <span className="cl-item-sub">{subtitle}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>

          {ctx && (
            <div className="cl-footer">
              <nav className="cl-trail" aria-label="Breadcrumb">
                {ctx.course.parent && (
                  <>
                    <Link to={learnLink(ctx.course.parent.relativeUrl)}>{ctx.course.parent.translatedTitle}</Link>
                    <span> &gt; </span>
                  </>
                )}
                <Link to={learnLink(ctx.course.relativeUrl)}>{ctx.course.translatedTitle}</Link>
                {ctx.unit && (
                  <>
                    <span> &gt; </span>
                    <Link to={learnLink(ctx.unit.relativeUrl)}>{ctx.unit.translatedTitle}</Link>
                  </>
                )}
                <span> &gt; </span>
                <Link to={learnLink(lesson.relativeUrl)}>{lesson.translatedTitle}</Link>
              </nav>
            </div>
          )}
          <p className="cl-copyright">© 2026 CloneAcademy</p>
          <nav className="cl-legal" aria-label="Legal">
            {LEGAL_LINKS.map((link) => (
              <button key={link.path} type="button" onClick={() => void openOnKhan(link.path)}>
                {link.label}
              </button>
            ))}
          </nav>
        </div>
      </div>
    </aside>
  );
}

function LessonArrow({ direction, lesson }: { direction: "prev" | "next"; lesson: Lesson | null }) {
  const label = direction === "prev" ? "Previous lesson" : "Next lesson";
  const glyph = <ChevronGlyph direction={direction === "prev" ? "left" : "right"} />;
  if (!lesson) {
    return (
      <span className="cl-arrow is-disabled" aria-hidden="true">
        {glyph}
      </span>
    );
  }
  return (
    <Link className="cl-arrow" to={learnLink(lesson.relativeUrl)} aria-label={label} title={lesson.translatedTitle}>
      {glyph}
    </Link>
  );
}

function ChevronGlyph({ direction }: { direction: "left" | "right" }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={direction === "left" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
    </svg>
  );
}

function exerciseStatus(status: string | undefined): string {
  if (status === "COMPLETE") return "Completed";
  if (status === "STARTED") return "In progress";
  return "Not started";
}
