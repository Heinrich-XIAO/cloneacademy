import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/auth";
import { UpdatePill } from "@/update/UpdatePill";
import { AccountMenu } from "./AccountMenu";
import { ExploreMenu } from "./ExploreMenu";
import { SearchBox } from "./SearchBox";

/** Global header: Explore and Search on the left, the CloneAcademy wordmark in the middle, updates and account on the right. */
export function Header() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  // Learn pages (course, unit, video, article, exercise) use the dark navy header, as on khanacademy.org.
  const dark = pathname.startsWith("/learn/");
  // While the search input is open the account side of the header is hidden, as on khanacademy.org.
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    setSearching(false);
  }, [pathname]);

  useEffect(() => {
    window.CloneAcademyNative?.setSystemBars?.(dark ? "#0b2149" : "#ffffff", !dark);
    return () => {
      window.CloneAcademyNative?.setSystemBars?.("#ffffff", true);
    };
  }, [dark]);

  return (
    <header className={dark ? "app-header is-dark" : "app-header"}>
      <div className="app-header-inner">
        <div className="header-side header-left">
          <ExploreMenu />
          <SearchBox open={searching} onOpenChange={setSearching} />
        </div>
        <Link to="/" className="wordmark">
          CloneAcademy
        </Link>
        <div className="header-side header-right">
          <div className="header-update">
            <UpdatePill />
          </div>
          {!searching &&
            (user ? (
              <AccountMenu />
            ) : (
              <Link className="header-link" to="/login">
                Sign in
              </Link>
            ))}
        </div>
      </div>
    </header>
  );
}
