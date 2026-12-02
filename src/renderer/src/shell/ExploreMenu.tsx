import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { getCatalog, openOnKhan, type MenuCategory } from "@/api/khan";
import { useAsync } from "@/hooks/useAsync";
import { learnLink } from "@/routes";
import { Caret, ChevronRight } from "./icons";
import { useDismiss } from "./useDismiss";

/** "Explore" button and its mega menu: categories on the left, the hovered category's courses on the right. */
export function ExploreMenu() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const catalog = useAsync(() => getCatalog(), []);
  const close = useCallback(() => setOpen(false), []);

  useDismiss(wrapRef, open, close);
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const categories: MenuCategory[] = catalog.data ?? [];
  const active = activeIndex === null ? undefined : categories[activeIndex];

  return (
    <div className="menu-anchor" ref={wrapRef}>
      <button className="header-link explore-trigger" type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Explore
        <Caret up={open} />
      </button>
      {open && (
        <div className="explore-menu">
          <ul className="explore-categories">
            {categories.map((category, i) => (
              <li key={category.href}>
                <button
                  className={`explore-category${i === activeIndex ? " is-active" : ""}`}
                  type="button"
                  onMouseEnter={() => setActiveIndex(i)}
                  onFocus={() => setActiveIndex(i)}
                  onClick={() => setActiveIndex(i)}
                >
                  {category.translatedTitle}
                  <ChevronRight />
                </button>
              </li>
            ))}
            {catalog.error !== undefined && <li className="explore-note">Could not load courses.</li>}
          </ul>
          <div className="explore-pane">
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
      )}
    </div>
  );
}
