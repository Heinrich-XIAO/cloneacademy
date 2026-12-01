import { BrowserWindow, type Session } from "electron";
import { createKhanClient, KHAN_ORIGIN } from "../../shared/khan/client";
import { sessionTransport } from "./client";

/**
 * Shows Khan's real sign-in page in a window that shares the app's cookie
 * session, so Google / Apple / Clever / Microsoft logins all work. Resolves
 * true as soon as the session belongs to a real (non-guest) account.
 */
export function loginWithBrowser(ses: Session, parent: BrowserWindow | null): Promise<boolean> {
  const isSignedIn = () => createKhanClient(sessionTransport(ses)).isSignedIn();
  return new Promise((resolve) => {
    const win = new BrowserWindow({
      width: 520,
      height: 760,
      parent: parent ?? undefined,
      modal: false,
      title: "Sign in to Khan Academy",
      webPreferences: { session: ses, contextIsolation: true, sandbox: true },
    });
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (!win.isDestroyed()) win.close();
      resolve(ok);
    };
    const check = async () => {
      const url = win.webContents.getURL();
      // Still on a sign-in or third-party auth page: nothing to check yet.
      if (!url.startsWith(KHAN_ORIGIN) || /\/(login|signup)\b/.test(url)) return;
      if (await isSignedIn()) finish(true);
    };
    win.webContents.on("did-navigate", check);
    win.webContents.on("did-navigate-in-page", check);
    win.on("closed", () => {
      if (settled) return;
      settled = true;
      // The user may have finished signing in and closed the window themselves.
      void isSignedIn().then(resolve);
    });
    void win.loadURL(`${KHAN_ORIGIN}/login`);
  });
}

export async function logout(ses: Session): Promise<void> {
  await ses.clearStorageData({ origin: KHAN_ORIGIN });
  const cookies = await ses.cookies.get({ domain: "khanacademy.org" });
  await Promise.all(
    cookies.map((c) =>
      ses.cookies.remove(`https://${c.domain?.replace(/^\./, "")}${c.path ?? "/"}`, c.name),
    ),
  );
}
