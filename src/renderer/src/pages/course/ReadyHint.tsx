import { Link } from "react-router-dom";

/** "Not feeling ready for this?" line shown top-right when Khan has a get-ready course for the subject. */
export function ReadyHint({ to, title }: { to: string; title: string }) {
  return (
    <p className="ready-hint">
      Not feeling ready for this? Check out <Link to={to}>{title}</Link>.
    </p>
  );
}
