import { useEffect, useRef, useState } from "react";
import type { UpdateStatus } from "@shared/ipc";
import { updater } from "@/platform";
import "./update.css";

const UP_TO_DATE_MS = 4000;

/** Sidebar card that shows the self-update state. Renders nothing when there is no updater (Android, browser) or on unsupported builds. */
export function UpdatePill() {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  // True while a check the user asked for is running, so the pill can say "Checking…" and report "up to date".
  const [checkingByHand, setCheckingByHand] = useState(false);
  const [upToDate, setUpToDate] = useState(false);
  const manualCheck = useRef(false);
  const upToDateTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const bridge = updater;
    if (!bridge) return;
    let alive = true;

    bridge.status().then((initial) => {
      if (alive) setStatus((current) => current ?? initial);
    });

    const unsubscribe = bridge.onStatus((next) => {
      setStatus(next);
      if (next.state === "checking") return;
      const wasManual = manualCheck.current;
      manualCheck.current = false;
      setCheckingByHand(false);
      if (wasManual && next.state === "idle" && !next.available && !next.error) {
        setUpToDate(true);
        window.clearTimeout(upToDateTimer.current);
        upToDateTimer.current = window.setTimeout(() => setUpToDate(false), UP_TO_DATE_MS);
      }
    });

    return () => {
      alive = false;
      unsubscribe();
      window.clearTimeout(upToDateTimer.current);
    };
  }, []);

  const bridge = updater;
  if (!bridge || !status || !status.supported) return null;

  const checkNow = () => {
    manualCheck.current = true;
    setUpToDate(false);
    setCheckingByHand(true);
    bridge.check().catch(() => {
      manualCheck.current = false;
      setCheckingByHand(false);
    });
  };

  const checkLink = (
    <button className="btn btn-ghost btn-sm update-link" type="button" onClick={checkNow}>
      v{status.version} · Check for updates
    </button>
  );

  if (status.state === "downloading") {
    const pct = Math.round(status.pct);
    return (
      <div className="update-card" role="status">
        <p className="update-text">Downloading update… {pct}%</p>
        <div
          className="progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
      </div>
    );
  }

  if (status.state === "installing") {
    return (
      <div className="update-card" role="status">
        <p className="update-text">Installing update…</p>
      </div>
    );
  }

  if (status.error) {
    return (
      <div className="update-card" role="alert">
        <p className="update-text update-error">{status.error}</p>
        <button className="btn btn-ghost btn-sm" type="button" onClick={checkNow}>
          Retry
        </button>
      </div>
    );
  }

  if (status.available && status.latest) {
    return (
      <div className="update-card" role="status">
        <p className="update-text">CloneAcademy {status.latest} is available</p>
        {status.canInstall ? (
          <button className="btn btn-primary btn-sm btn-block" type="button" onClick={() => void bridge.install()}>
            Update &amp; restart
          </button>
        ) : (
          <p className="update-text muted">Move CloneAcademy to Applications to update</p>
        )}
        {status.notes && (
          <details className="update-notes">
            <summary>What&apos;s new</summary>
            <div className="update-notes-body">{status.notes}</div>
          </details>
        )}
      </div>
    );
  }

  if (status.state === "checking" && checkingByHand) {
    return <p className="update-line muted small">Checking for updates…</p>;
  }

  if (upToDate) {
    return <p className="update-line muted small">CloneAcademy {status.version} is up to date</p>;
  }

  return <div className="update-line">{checkLink}</div>;
}
