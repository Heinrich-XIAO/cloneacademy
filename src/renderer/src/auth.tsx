import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { auth as khanAuth, getMe, getStreak, type Streak, type User } from "@/api/khan";

const GUEST_KEY = "cloneacademy.guest";

type AuthValue = {
  /** The signed-in Khan account. Null for guests and for visitors without a session. */
  user: User | null;
  streak: Streak | null;
  /** True only until the first session check finishes. */
  loading: boolean;
  /** Browsing without an account for this session. */
  guest: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  continueAsGuest: () => void;
};

const AuthContext = createContext<AuthValue | null>(null);

// sessionStorage lets guest mode survive a reload but not a restart. It can throw when storage is blocked.
function readGuestFlag(): boolean {
  try {
    return sessionStorage.getItem(GUEST_KEY) === "1";
  } catch {
    return false;
  }
}

function writeGuestFlag(on: boolean): void {
  try {
    if (on) sessionStorage.setItem(GUEST_KEY, "1");
    else sessionStorage.removeItem(GUEST_KEY);
  } catch {
    // Blocked storage only means guest mode won't survive a reload.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [streak, setStreak] = useState<Streak | null>(null);
  const [loading, setLoading] = useState(true);
  const [guestMode, setGuestMode] = useState(readGuestFlag);

  const refresh = useCallback(async () => {
    // Khan returns a "phantom" user for logged-out visitors. That is not an account.
    const me = await getMe().catch(() => null);
    const account = me && !me.isPhantom ? me : null;
    setUser(account);
    setStreak(account ? await getStreak().catch(() => null) : null);
    if (account) {
      writeGuestFlag(false);
      setGuestMode(false);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signOut = useCallback(async () => {
    await khanAuth.logout();
    writeGuestFlag(false);
    setGuestMode(false);
    await refresh();
    navigate("/login", { replace: true });
  }, [navigate, refresh]);

  const continueAsGuest = useCallback(() => {
    writeGuestFlag(true);
    setGuestMode(true);
  }, []);

  const value = useMemo<AuthValue>(
    () => ({ user, streak, loading, guest: guestMode && !user, refresh, signOut, continueAsGuest }),
    [user, streak, loading, guestMode, refresh, signOut, continueAsGuest],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
