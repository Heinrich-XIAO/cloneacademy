import type { ReactNode } from "react";

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }): ReactNode {
  return (
    <div className="empty-state card" role="alert">
      <h3>Something went wrong</h3>
      <p className="muted">{errorMessage(error)}</p>
      {onRetry && (
        <button className="btn" type="button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
