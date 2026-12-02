import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { HomeIcon } from "./icons";

export type CourseCrumb = { label: string; to: string };

/**
 * Home icon, then each ancestor as a blue link, separated by dots. The last crumb is the page itself.
 * `aside` sits on the same row, pushed to the right.
 */
export function Crumbs({ items, aside }: { items: CourseCrumb[]; aside?: ReactNode }) {
  return (
    <div className="crumbs-row">
      <nav aria-label="Breadcrumb" className="crumbs">
        <ol>
          <li>
            <Link to="/" aria-label="Home" className="crumbs-home">
              <HomeIcon />
            </Link>
          </li>
          {items.map((item) => (
            <li key={item.to}>
              <Link to={item.to}>{item.label}</Link>
            </li>
          ))}
        </ol>
      </nav>
      {aside}
    </div>
  );
}
