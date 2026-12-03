import { createKhanClient, KHAN_ORIGIN, type HttpResponse, type KhanTransport } from "@shared/khan/client";
import type { KhanBridge } from "@shared/ipc";

/** Injected by the Android app's WebView. Every argument and return value is a string. */
export type CloneAcademyNative = {
  /** Async: settles with `{"status":number,"text":string}` JSON, or an error message. */
  request(id: string, url: string, headersJson: string, body: string): void;
  /** Sync: the cookie value for www.khanacademy.org, or "" when missing. */
  getCookie(name: string): string;
  /** Sync: maxAgeSeconds arrives as a string. */
  setCookie(name: string, value: string, maxAgeSeconds: string): void;
  /** Async: settles with "true" when the user left the login page, "false" if they backed out. */
  openLogin(id: string): void;
  /** Async: settles once cookies and web storage are cleared. */
  logout(id: string): void;
  /** Sync: opens the system browser. */
  openExternal(url: string): void;
  /** Sync: matches the Android status bar background and icon contrast to the active header. */
  setSystemBars?(statusColorHex: string, lightStatusIcons: boolean): void;
};

declare global {
  interface Window {
    CloneAcademyNative?: CloneAcademyNative;
    __cloneacademyNative?: { settle(id: string, ok: boolean, payload: string): void };
  }
}

type Pending = { resolve: (payload: string) => void; reject: (error: Error) => void };
const pending = new Map<string, Pending>();
let counter = 0;

// Java calls this when a native request finishes. `ok` may arrive as a boolean or as the string "true".
window.__cloneacademyNative = {
  settle(id, ok, payload) {
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    if (String(ok) === "true") entry.resolve(payload);
    else entry.reject(new Error(payload));
  },
};

export function androidKhanBridge(native: CloneAcademyNative): KhanBridge {
  const call = (method: "request" | "openLogin" | "logout", ...args: string[]): Promise<string> => {
    const id = String(++counter);
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      try {
        (native[method] as (id: string, ...rest: string[]) => void)(id, ...args);
      } catch (error) {
        pending.delete(id);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  };

  const transport: KhanTransport = {
    async post(url, headers, body) {
      const raw = await call("request", url, JSON.stringify(headers), body);
      return JSON.parse(raw) as HttpResponse;
    },
    async getCookie(name) {
      const value = native.getCookie(name);
      return value === "" ? null : value;
    },
    async setCookie(name, value, maxAgeSeconds) {
      native.setCookie(name, value, String(maxAgeSeconds));
    },
  };

  const client = createKhanClient(transport);

  return {
    gql: client.gql,
    loginWithPassword: client.loginWithPassword,
    async loginWithBrowser() {
      await call("openLogin");
      return client.isSignedIn();
    },
    async logout() {
      await call("logout");
    },
    async openOnKhan(pathOrUrl) {
      const url = new URL(pathOrUrl, KHAN_ORIGIN);
      if (url.origin !== KHAN_ORIGIN) throw new Error("Only khanacademy.org links can be opened");
      native.openExternal(url.toString());
    },
  };
}
