import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { getCatalog, openOnKhan, type MenuCategory } from "@/api/khan";
import { useAsync } from "@/hooks/useAsync";
import { learnLink } from "@/routes";
import { Caret, ChevronRight } from "./icons";
import { useDismiss, useBackHandler } from "./useDismiss";

/** The categories khanacademy.org shows in its Explore menu, in its order. The catalog also has extra math variants we leave out. */
const KHAN_CATEGORY_TITLES = [
  "Math: Pre-K - 8th grade",
  "Math: High school & college",
  "Math: Multiple grades",
  "Math: Essentials",
  "Math: Get ready courses",
  "Test prep",
  "English language arts (ELA)",
  "Science",
  "Social studies",
  "Computing",
  "Economics",
  "Life skills",
  "Partner courses",
];

/** Keeps the Khan categories, matched by title (trimmed, since the catalog pads some titles), in Khan's order. */
function khanCategories(all: MenuCategory[]): MenuCategory[] {
  const byTitle = new Map(all.map((category) => [category.translatedTitle.trim(), category]));
  return KHAN_CATEGORY_TITLES.flatMap((title) => {
    const category = byTitle.get(title);
    return category ? [category] : [];
  });
}

/** "Explore" button and its mega menu: categories on the left, the clicked category's courses on the right. */
export function ExploreMenu() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  // Set when the menu is opened from the keyboard, so the first category takes focus and shows its ring.
  const focusFirst = useRef(false);
  const listRef = useRef<HTMLUListElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const catalog = useAsync(() => getCatalog(), []);
  const close = useCallback(() => {
    setOpen(false);
    setActiveIndex(null);
  }, []);
  const categories = useMemo(() => khanCategories(catalog.data ?? []), [catalog.data]);

  const backToCategories = useCallback(() => setActiveIndex(null), []);

  useDismiss(wrapRef, open, close);
  useBackHandler(open && activeIndex !== null, backToCategories);
  useEffect(() => {
    setOpen(false);
    setActiveIndex(null);
  }, [pathname]);
  useEffect(() => {
    if (!open || !focusFirst.current) return;
    focusFirst.current = false;
    listRef.current?.querySelector<HTMLButtonElement>(".explore-category")?.focus();
  }, [open]);

  const active = activeIndex === null ? undefined : categories[activeIndex];

  function toggle(event: MouseEvent<HTMLButtonElement>) {
    // A click with detail 0 came from the keyboard (Enter or Space).
    if (!open) focusFirst.current = event.detail === 0;
    else setActiveIndex(null);
    setOpen((o) => !o);
  }

  function hoverCategory(index: number) {
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      setActiveIndex(index);
    }
  }

  return (
    <div className="menu-anchor explore-anchor" ref={wrapRef}>
      <button className="header-link explore-trigger" type="button" aria-expanded={open} onClick={toggle}>
        Explore
        <Caret up={open} />
      </button>
      {open && (
        <>
          <div
            className="menu-backdrop"
            aria-hidden="true"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              close();
            }}
          />
          <div className="explore-menu" data-has-active={active !== undefined ? "true" : "false"}>
          <ul className="explore-categories" ref={listRef}>
            {categories.map((category, i) => (
              <li key={category.href}>
                <button
                  className={`explore-category${i === activeIndex ? " is-active" : ""}`}
                  type="button"
                  onMouseEnter={() => hoverCategory(i)}
                  onClick={() => setActiveIndex(i)}
                >
                  {category.translatedTitle.trim()}
                  <ChevronRight />
                </button>
              </li>
            ))}
            {catalog.error !== undefined && <li className="explore-note">Could not load courses.</li>}
          </ul>
          <div className="explore-pane">
            {active && (
              <div className="explore-mobile-head">
                <button className="explore-back" type="button" onClick={() => setActiveIndex(null)}>
                  ‹ All subjects
                </button>
                <div className="explore-pane-title">{active.translatedTitle.trim()}</div>
              </div>
            )}
            {!active && <p className="explore-hint">Select a category to view its courses</p>}
            {active && active.children.length === 0 && <p className="explore-hint">No courses in this category yet.</p>}
            {active && (
              <ul className="explore-courses">
                {active.children.map((course) => (
                  <li key={course.href}>
                    {course.nonContentLink ? (
                      <button className="explore-course" type="button" onClick={() => void openOnKhan(course.href)}>
                        {course.translatedTitle}
                      </button>
                    ) : (
                      <Link className="explore-course" to={learnLink(course.href)}>
                        {course.translatedTitle}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        </>
      )}
    </div>
  );
}
