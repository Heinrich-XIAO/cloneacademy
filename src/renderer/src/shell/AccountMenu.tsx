import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { openOnKhan } from "@/api/khan";
import { useAuth } from "@/auth";
import { NotificationsPanel } from "@/components/NotificationsPanel";
import { Caret, ChevronRight } from "./icons";
import { useDismiss } from "./useDismiss";

/** The signed-in nickname button and its account dropdown. */
export function AccountMenu() {
  const { user, signOut } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);

  useDismiss(wrapRef, open, close);
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  if (!user) return null;

  function openExternal(path: string) {
    setOpen(false);
    void openOnKhan(path);
  }

  return (
    <div className="menu-anchor" ref={wrapRef}>
      <button className="header-link" type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="header-link-name">{user.nickname}</span>
        <Caret up={open} />
      </button>
      {open && (
        <div className="account-menu">
          <button className="account-item account-item-dark" type="button" aria-expanded={showNotifications} onClick={() => setShowNotifications((s) => !s)}>
            Notifications
            <span className={showNotifications ? "account-chevron is-open" : "account-chevron"}>
              <ChevronRight />
            </span>
          </button>
          {showNotifications && <NotificationsPanel />}
          <div className="account-divider" />
          <Link className="account-item" to="/" onClick={() => setOpen(false)}>
            Learner home
          </Link>
          <button className="account-item" type="button" onClick={() => openExternal("/settings/account")}>
            Settings
          </button>
          <button className="account-item" type="button" onClick={() => openExternal("/about/help")}>
            Help
          </button>
          <button className="account-item" type="button" onClick={() => void signOut()}>
            Log out
          </button>
        </div>
      )}
    </div>
  );
}
