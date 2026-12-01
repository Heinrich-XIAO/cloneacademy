import type { OperationName } from "./operations";

export type GqlResponse<T = unknown> = {
  data?: T;
  errors?: { message: string }[];
};

export type LoginResult =
  | { ok: true }
  | { ok: false; needsTwoFactor: boolean; code: string };

/** The bridge the preload script exposes as `window.khan`. */
export interface KhanBridge {
  gql<T = unknown>(name: OperationName, variables?: Record<string, unknown>): Promise<GqlResponse<T>>;
  loginWithPassword(input: {
    identifier: string;
    password: string;
    twoFactorCode?: string;
  }): Promise<LoginResult>;
  /** Opens Khan's own sign-in page (Google, Clever, Apple, …) in a window. Resolves true once signed in. */
  loginWithBrowser(): Promise<boolean>;
  logout(): Promise<void>;
  /** Opens a khanacademy.org URL (or path) in the user's default browser. */
  openOnKhan(pathOrUrl: string): Promise<void>;
}

export const IPC = {
  gql: "khan:gql",
  loginWithPassword: "khan:login-password",
  loginWithBrowser: "khan:login-browser",
  logout: "khan:logout",
  openOnKhan: "khan:open",
} as const;

/** Self-update state, ported from Kotassium's updater (GitHub Releases → verified zip → swap → relaunch). */
export type UpdateStatus = {
  /** False when running from source (`bun dev`) or off macOS: the UI hides all update UI. */
  supported: boolean;
  state: "idle" | "checking" | "downloading" | "installing" | "error";
  /** Download progress 0–100 while state is "downloading". */
  pct: number;
  /** Version of the running app, e.g. "0.1.4". */
  version: string;
  /** Newest release version without the leading "v", once a check has run. */
  latest: string | null;
  /** True when `latest` is newer than `version` and has a build for this Mac. */
  available: boolean;
  /** False when the app sits somewhere it can't replace itself (disk image, translocated, read-only folder). */
  canInstall: boolean;
  /** Release notes (markdown) of `latest`. */
  notes: string | null;
  /** Human-readable reason when the last check or install failed (including a failed swap from the previous launch). */
  error: string | null;
};

export interface UpdateBridge {
  status(): Promise<UpdateStatus>;
  /** Asks GitHub now; resolves with state "checking" and pushes the result through onStatus. */
  check(): Promise<UpdateStatus>;
  /** Downloads, verifies and installs `latest`; the app quits and reopens as the new version. */
  install(): Promise<UpdateStatus>;
  /** Subscribe to status pushes; returns an unsubscribe function. */
  onStatus(listener: (status: UpdateStatus) => void): () => void;
}

export const UPDATE_IPC = {
  status: "update:status",
  check: "update:check",
  install: "update:install",
  /** main → renderer push channel */
  changed: "update:changed",
} as const;
