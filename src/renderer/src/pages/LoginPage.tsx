import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { auth } from "@/api/khan";
import { useAuth } from "@/auth";
import { errorMessage } from "@/components/ErrorState";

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

export default function LoginPage() {
  const { user, loading, refresh, continueAsGuest } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"password" | "browser" | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!loading && user) return <Navigate to="/" replace />;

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
    <div className="login-page">
      <div className="login-card card">
        <div className="brand brand-lg">
          <span className="brand-mark" aria-hidden>
            C
          </span>
          CloneAcademy
        </div>
        <h1>Sign in</h1>
        <p className="muted">Use your Khan Academy account to pick up where you left off.</p>

        <form className="stack" onSubmit={submit}>
          <label className="field">
            <span>Email or username</span>
            <input
              className="input"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoComplete="username"
              required
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          {needsCode && (
            <label className="field">
              <span>Six-digit code from your authenticator app</span>
              <input
                className="input code-input"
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
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          <button className="btn btn-primary btn-block" type="submit" disabled={busy !== null}>
            {busy === "password" ? "Signing in…" : needsCode ? "Verify and sign in" : "Sign in"}
          </button>
        </form>

        <p className="form-note">Your password goes straight to khanacademy.org. CloneAcademy never stores it.</p>

        <div className="divider">or</div>

        <button className="btn btn-block" type="button" onClick={() => void signInWithBrowser()} disabled={busy !== null}>
          {busy === "browser" ? "Waiting for sign-in…" : "Sign in with Google, Apple, Clever or Microsoft"}
        </button>
        <button
          className="btn btn-ghost btn-block"
          type="button"
          disabled={busy !== null}
          onClick={() => {
            continueAsGuest();
            navigate("/", { replace: true });
          }}
        >
          Continue as guest
        </button>
      </div>
    </div>
  );
}
