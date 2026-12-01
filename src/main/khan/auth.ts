import { BrowserWindow, type Session } from "electron";
import type { LoginResult } from "../../shared/ipc";
import { gql, KHAN_ORIGIN } from "./client";

type LoginPayload = {
  loginWithPassword: { user: { kaid: string } | null; error: { code: string } | null } | null;
};

export async function loginWithPassword(
  ses: Session,
  input: { identifier: string; password: string; twoFactorCode?: string },
): Promise<LoginResult> {
  const res = input.twoFactorCode
    ? await gql<LoginPayload>(ses, "loginWithPasswordAndTwoFactorCodeMutation", {
        identifier: input.identifier,
        password: input.password,
        twoFactorAuthCode: input.twoFactorCode,
        rememberTwoFactor: true,
      })
    : await gql<LoginPayload>(ses, "loginWithPasswordMutation", {
        identifier: input.identifier,
        password: input.password,
      });

  const payload = res.data?.loginWithPassword;
  if (payload?.user && !payload.error) return { ok: true };
  const code = payload?.error?.code ?? res.errors?.[0]?.message ?? "UNKNOWN";
  return { ok: false, code, needsTwoFactor: code === "TWO_FACTOR_CODE_REQUIRED" };
}

type ProfilePayload = { user: { kaid: string; isPhantom: boolean } | null };

async function isSignedIn(ses: Session): Promise<boolean> {
  const res = await gql<ProfilePayload>(ses, "getFullUserProfile");
  const user = res.data?.user;
  return Boolean(user && !user.isPhantom);
}

/**
 * Shows Khan's real sign-in page in a window that shares the app's cookie
 * session, so Google / Apple / Clever / Microsoft logins all work. Resolves
 * true as soon as the session belongs to a real (non-guest) account.
 */
export function loginWithBrowser(ses: Session, parent: BrowserWindow | null): Promise<boolean> {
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
      if (await isSignedIn(ses)) finish(true);
    };
    win.webContents.on("did-navigate", check);
    win.webContents.on("did-navigate-in-page", check);
    win.on("closed", () => {
      if (settled) return;
      settled = true;
      // The user may have finished signing in and closed the window themselves.
      void isSignedIn(ses).then(resolve);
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
