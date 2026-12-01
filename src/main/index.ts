import path from "node:path";
import { app, BrowserWindow, ipcMain, session, shell } from "electron";
import { IPC } from "../shared/ipc";
import { isOperationName } from "../shared/operations";
import { loginWithBrowser, loginWithPassword, logout } from "./khan/auth";
import { gql, KHAN_ORIGIN } from "./khan/client";
import { initUpdater } from "./updater";

/** One persistent cookie jar for everything Khan: survives restarts, so you stay signed in. */
const khanSession = () => session.fromPartition("persist:khan");

let mainWindow: BrowserWindow | null = null;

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
    return gql(khanSession(), name, vars);
  });
  ipcMain.handle(IPC.loginWithPassword, (_e, input) => loginWithPassword(khanSession(), input));
  ipcMain.handle(IPC.loginWithBrowser, () => loginWithBrowser(khanSession(), mainWindow));
  ipcMain.handle(IPC.logout, () => logout(khanSession()));
  ipcMain.handle(IPC.openOnKhan, (_e, pathOrUrl: string) => {
    const url = new URL(pathOrUrl, KHAN_ORIGIN);
    if (url.origin !== KHAN_ORIGIN) throw new Error("Only khanacademy.org links can be opened");
    return shell.openExternal(url.toString());
  });
}

app.whenReady().then(() => {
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
