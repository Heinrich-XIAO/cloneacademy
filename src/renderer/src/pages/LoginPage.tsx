import { useState, type FormEvent, type MouseEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { auth, openOnKhan } from "@/api/khan";
import { useAuth } from "@/auth";
import { errorMessage } from "@/components/ErrorState";
import { ExploreMenu } from "@/shell/ExploreMenu";
import { SearchBox } from "@/shell/SearchBox";
import "./login/login.css";

/** Square provider buttons under the Google button. Neutral letters, not brand logos. Facebook uses the same browser sign-in. */
const SQUARE_PROVIDERS = [
  { id: "clever", label: "Clever", glyph: "C" },
  { id: "facebook", label: "Facebook", glyph: "f" },
  { id: "apple", label: "Apple", glyph: "A" },
  { id: "microsoft", label: "Microsoft", glyph: "M" },
] as const;

/** Plain fact for the "Did you know?" column. No illustration. */
const FACT = "Practicing a skill a little every day builds lasting understanding.";

function loginMessage(code: string): string {
  switch (code) {
    case "INVALID_CREDENTIALS":
      return "That email/username and password don't match.";
    case "TOO_MANY_REQUESTS":
      return "Too many attempts. Wait a bit and try again.";
    default:
      return `Sign-in failed (${code}).`;
  }
}

/** Open eye to reveal the password; a slash through it when the password is already showing. */
function EyeIcon({ shown }: { shown: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden focusable="false">
      <path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="10" cy="10" r="2.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      {shown && <path d="M3 17 17 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />}
    </svg>
  );
}

export default function LoginPage() {
  const { user, loading, refresh, continueAsGuest } = useAuth();
  const navigate = useNavigate();
  const [searching, setSearching] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"password" | "browser" | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!loading && user) return <Navigate to="/" replace />;

  // Explore and Search lead into the app, which a logged-out visitor can only enter as a guest.
  // So the first link or search submit in the header starts guest browsing, then the navigation happens as usual.
  function startGuestOnLink(event: MouseEvent<HTMLDivElement>) {
    if (event.target instanceof Element && event.target.closest("a[href]")) continueAsGuest();
  }

  const canSubmit = identifier.trim() !== "" && password !== "" && (!needsCode || code.length === 6);

  async function finish() {
    await refresh();
    navigate("/", { replace: true });
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy("password");
    setError(null);
    try {
      const result = await auth.loginWithPassword(identifier.trim(), password, needsCode ? code.trim() : undefined);
      if (result.ok) {
        setPassword("");
        await finish();
        return;
      }
      if (result.needsTwoFactor) {
        // The first time we learn a code is needed, there is no error to show yet.
        if (needsCode) setError(loginMessage(result.code));
        setNeedsCode(true);
        return;
      }
      setError(loginMessage(result.code));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  // Every provider button opens the same browser sign-in; Khan decides which provider the user picks there.
  async function signInWithBrowser() {
    setBusy("browser");
    setError(null);
    try {
      const ok = await auth.loginWithBrowser();
      if (ok) await finish();
      else setError("The sign-in window closed before you finished signing in.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="login-screen">
      <header className="login-header">
        <div className="header-side header-left login-header-start" onClickCapture={startGuestOnLink} onSubmitCapture={() => continueAsGuest()}>
          <ExploreMenu />
          <SearchBox open={searching} onOpenChange={setSearching} />
        </div>
        <span className="login-wordmark">CloneAcademy</span>
        <nav className="login-header-links" aria-label="Account">
          <Link to="/login">Log in</Link>
          <button className="login-header-signup" type="button" onClick={() => void openOnKhan("/signup")}>
            Sign up
          </button>
        </nav>
      </header>

      <div className="login-body">
        <aside className="login-facts" aria-label="Did you know">
          <h2>Did you know?</h2>
          <p>{FACT}</p>
        </aside>

        <main className="login-form-card">
          <h1>Log in now!</h1>

          <button className="login-social login-social-wide" type="button" onClick={() => void signInWithBrowser()} disabled={busy !== null}>
            <span className="login-glyph" aria-hidden>
              G
            </span>
            Continue with Google
          </button>
          <div className="login-square-row">
            {SQUARE_PROVIDERS.map((provider) => (
              <button
                key={provider.id}
                className="login-square"
                type="button"
                aria-label={`Continue with ${provider.label}`}
                title={`Continue with ${provider.label}`}
                onClick={() => void signInWithBrowser()}
                disabled={busy !== null}
              >
                <span aria-hidden>{provider.glyph}</span>
              </button>
            ))}
          </div>
          {busy === "browser" && <p className="login-status">Waiting for sign-in…</p>}

          <div className="login-divider">Or log in with email</div>

          <form className="login-form" onSubmit={submit}>
            <label className="login-field">
              <span className="login-label">
                Email or username <small>required</small>
              </span>
              <input
                className="login-input"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="email@example.com"
                autoComplete="username"
                required
              />
            </label>

            <label className="login-field">
              <span className="login-label">
                Password <small>required</small>
              </span>
              <span className="login-hint">Must be at least 8 characters long and can&apos;t be a commonly used password.</span>
              <span className="login-input-wrap">
                <input
                  className="login-input"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  className="login-reveal"
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((shown) => !shown)}
                >
                  <EyeIcon shown={showPassword} />
                </button>
              </span>
            </label>

            {needsCode && (
              <label className="login-field">
                <span className="login-label">Six-digit code from your authenticator app</span>
                <input
                  className="login-input code-input"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  required
                  autoFocus
                />
              </label>
            )}

            <button className="login-link" type="button" onClick={() => void openOnKhan("/forgotpw")}>
              Forgot password?
            </button>

            {error && (
              <p className="alert" role="alert">
                {error}
              </p>
            )}

            <button className="btn btn-primary login-submit" type="submit" disabled={busy !== null || !canSubmit}>
              {busy === "password" ? "Signing in…" : needsCode ? "Verify and sign in" : "Log in"}
            </button>
          </form>

          <button
            className="login-guest"
            type="button"
            disabled={busy !== null}
            onClick={() => {
              continueAsGuest();
              navigate("/", { replace: true });
            }}
          >
            Continue as guest
          </button>

          <p className="login-note">Your password goes straight to khanacademy.org. CloneAcademy never stores it.</p>

          <p className="login-footer">
            By logging in, you agree to the{" "}
            <button type="button" onClick={() => void openOnKhan("/about/tos")}>
              Terms of Service
            </button>{" "}
            and{" "}
            <button type="button" onClick={() => void openOnKhan("/about/privacy-policy")}>
              Privacy Policy
            </button>
            .
          </p>
          <p className="login-footer">
            Need an account?{" "}
            <button className="login-signup" type="button" onClick={() => void openOnKhan("/signup")}>
              Sign up today
            </button>
          </p>
        </main>
      </div>
    </div>
  );
}
