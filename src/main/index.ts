import fs from "node:fs";
import path from "node:path";
import { app, BrowserWindow, ipcMain, session, shell } from "electron";
import { IPC } from "../shared/ipc";
import { createKhanClient, KHAN_ORIGIN } from "../shared/khan/client";
import { isOperationName } from "../shared/operations";
import { loginWithBrowser, logout } from "./khan/auth";
import { sessionTransport } from "./khan/client";
import { initUpdater } from "./updater";

/** One persistent cookie jar for everything Khan: survives restarts, so you stay signed in. */
const khanSession = () => session.fromPartition("persist:khan");
const khanClient = () => createKhanClient(sessionTransport(khanSession()));

let mainWindow: BrowserWindow | null = null;

// Test hooks for scripts/shoot.mjs: a throwaway profile, seeded with a Khan session.
if (process.env.CLONEACADEMY_USER_DATA) app.setPath("userData", process.env.CLONEACADEMY_USER_DATA);

async function seedCookies(file: string) {
  type Seed = { name: string; value: string; domain: string; path: string; secure: boolean; httpOnly: boolean; expires: number };
  const seeds = JSON.parse(fs.readFileSync(file, "utf8")) as Seed[];
  for (const c of seeds) {
    await khanSession().cookies.set({
      url: `https://${c.domain.replace(/^\./, "")}${c.path}`,
      domain: c.domain.startsWith(".") ? c.domain : undefined,
      name: c.name,
      value: c.value,
      path: c.path,
      secure: c.secure,
      httpOnly: c.httpOnly,
      expirationDate: c.expires > 0 ? c.expires : undefined,
    });
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: "CloneAcademy",
    backgroundColor: "#0f1115",
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      sandbox: false,
    },
  });
  // Links the renderer opens with target=_blank go to the system browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: "deny" };
  });
  if (process.env.ELECTRON_RENDERER_URL) void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
}

function registerIpc() {
  ipcMain.handle(IPC.gql, (_e, name: unknown, variables: unknown) => {
    if (!isOperationName(name)) throw new Error(`Operation not allowed: ${String(name)}`);
    const vars = variables && typeof variables === "object" ? (variables as Record<string, unknown>) : {};
    return khanClient().gql(name, vars);
  });
  ipcMain.handle(IPC.loginWithPassword, (_e, input) => khanClient().loginWithPassword(input));
  ipcMain.handle(IPC.loginWithBrowser, () => loginWithBrowser(khanSession(), mainWindow));
  ipcMain.handle(IPC.logout, () => logout(khanSession()));
  ipcMain.handle(IPC.openOnKhan, (_e, pathOrUrl: string) => {
    const url = new URL(pathOrUrl, KHAN_ORIGIN);
    if (url.origin !== KHAN_ORIGIN) throw new Error("Only khanacademy.org links can be opened");
    return shell.openExternal(url.toString());
  });
}

app.whenReady().then(async () => {
  if (process.env.CLONEACADEMY_COOKIES) await seedCookies(process.env.CLONEACADEMY_COOKIES);
  // Present as plain Chrome: Khan's bot shield and Google sign-in both reject the Electron UA.
  const ua = khanSession().getUserAgent().replace(/\s(Electron|cloneacademy)\/\S+/g, "");
  khanSession().setUserAgent(ua);
  registerIpc();
  initUpdater();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
