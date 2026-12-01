import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  accessSync,
  appendFileSync,
  chmodSync,
  constants,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { open } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { app, BrowserWindow, ipcMain } from "electron";
import { UPDATE_IPC, type UpdateStatus } from "../shared/ipc";
import {
  assetFor,
  newer,
  parseChecksums,
  swapScript,
  type Release,
  type ReleaseAsset,
} from "./updater-core";

// Self-update from GitHub Releases: check the latest release, download the zip
// for this Mac, verify it, unpack it, and swap it in with a detached helper
// that runs after this process quits. Ported from Kotassium's updater.py.

const REPO = "Heinrich-XIAO/cloneacademy";
// CLONEACADEMY_RELEASES_URL points the updater at a fake release (end-to-end tests only).
const API = process.env.CLONEACADEMY_RELEASES_URL ?? `https://api.github.com/repos/${REPO}/releases/latest`;
const UA = "CloneAcademy-Updater";
const FIRST_CHECK_MS = 5_000;
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
const HELPER_WATCH_MS = 90_000;

const execFileAsync = promisify(execFile);

/** The parts of UpdateStatus that change over time; the rest are derived on read. */
type Core = Pick<UpdateStatus, "state" | "pct" | "error" | "latest" | "available" | "notes">;

// Kept in memory so the download click installs the build the last check
// offered, without a second GitHub request that could fail.
let core: Core = { state: "idle", pct: 0, error: null, latest: null, available: false, notes: null };
let offered: Release | null = null;

// ---------------------------------------------------------------- paths

const isSupported = () => process.platform === "darwin" && app.isPackaged;

/** The CloneAcademy.app bundle this process runs from, or null outside a packaged build. */
function installedBundle(): string | null {
  return isSupported() ? path.resolve(process.execPath, "../../..") : null;
}

/** True when the folder holding the app can be written, so the swap can rename into it. */
function canInstall(): boolean {
  const bundle = installedBundle();
  if (!bundle || bundle.includes("/AppTranslocation/") || bundle.startsWith("/Volumes/")) return false;
  try {
    accessSync(path.dirname(bundle), constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function cacheDir(): string {
  const dir = path.join(app.getPath("home"), "Library", "Caches", "CloneAcademy", "update");
  mkdirSync(dir, { recursive: true });
  return dir;
}

const logPath = () => path.join(cacheDir(), "install.log");
const failurePath = () => path.join(cacheDir(), "install-failed.txt");

/** Appends one line to the update log. Logging never breaks an update. */
function log(text: string): void {
  try {
    // sv-SE formats the local time as YYYY-MM-DD HH:MM:SS.
    appendFileSync(logPath(), `${new Date().toLocaleString("sv-SE")} ${text}\n`);
  } catch {
    // ignored on purpose
  }
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

// ---------------------------------------------------------------- state

function snapshot(): UpdateStatus {
  return { ...core, supported: isSupported(), version: app.getVersion(), canInstall: canInstall() };
}

/** Records a state change and pushes the full status to every window. */
function update(patch: Partial<Core>): void {
  core = { ...core, ...patch };
  const status = snapshot();
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(UPDATE_IPC.changed, status);
  }
}

const isBusy = () => core.state === "checking" || core.state === "downloading" || core.state === "installing";

/**
 * Reads and clears a failure the swap helper wrote before the last quit.
 * Returns null when there is none.
 */
function takeFailure(): string | null {
  const file = failurePath();
  try {
    const text = readFileSync(file, "utf8").trim();
    rmSync(file, { force: true });
    return text || null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- GitHub

async function latestRelease(): Promise<Release> {
  const res = await fetch(API, {
    headers: { "User-Agent": UA, Accept: "application/vnd.github+json" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  return (await res.json()) as Release;
}

async function runCheck(): Promise<void> {
  try {
    const rel = await latestRelease();
    const tag = rel.tag_name ?? "";
    const { zip } = assetFor(rel, process.arch);
    const available = newer(tag, app.getVersion()) && zip !== null;
    if (available) offered = rel;
    update({
      state: "idle",
      latest: tag.replace(/^v/, ""),
      notes: (rel.body ?? "").slice(0, 2000),
      available,
      error: zip ? null : `no build for this Mac in ${tag || "the latest release"}`,
    });
  } catch (e) {
    update({ state: "idle", available: false, latest: null, error: `update check failed: ${message(e)}` });
  }
}

/** Starts a release check in the background and returns at once with state "checking". */
export function check(): UpdateStatus {
  const pending = takeFailure();
  if (pending) {
    // The swap helper failed after the last quit: report that instead of checking.
    update({ state: "error", error: pending.slice(0, 300), available: false });
  } else if (!isBusy()) {
    update({ state: "checking", error: null });
    void runCheck();
  }
  return snapshot();
}

/** The release the download click installs: the one the last check offered, else a fresh lookup. */
async function releaseForInstall(): Promise<Release> {
  if (offered && assetFor(offered, process.arch).zip && newer(offered.tag_name ?? "", app.getVersion())) {
    return offered;
  }
  return latestRelease();
}

// ---------------------------------------------------------------- download

async function checksumFor(sums: ReleaseAsset, name: string): Promise<string | null> {
  try {
    const res = await fetch(sums.browser_download_url, { headers: { "User-Agent": UA } });
    if (!res.ok) return null;
    return parseChecksums(await res.text(), name);
  } catch {
    return null;
  }
}

/** Downloads the zip into the cache, verifies its size and checksum, and returns its path. */
async function download(asset: ReleaseAsset, sums: ReleaseAsset | null): Promise<string> {
  pruneCache();
  const dest = path.join(cacheDir(), asset.name);
  const tmp = `${dest}.part`;
  const want = sums ? await checksumFor(sums, asset.name) : null;
  const res = await fetch(asset.browser_download_url, { headers: { "User-Agent": UA } });
  if (!res.ok || !res.body) throw new Error(`download failed (HTTP ${res.status})`);

  const total = asset.size ?? 0;
  const hash = createHash("sha256");
  let got = 0;
  try {
    const file = await open(tmp, "w");
    try {
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        await file.write(value);
        hash.update(value);
        got += value.byteLength;
        const pct = total ? Math.min(99, Math.floor((got * 100) / total)) : 0;
        if (pct !== core.pct) update({ pct });
      }
    } finally {
      await file.close();
    }
    if (want && hash.digest("hex") !== want) throw new Error(`checksum mismatch for ${asset.name}`);
    if (total && got !== total) {
      throw new Error(`short download for ${asset.name} (${got}/${total} bytes)`);
    }
    renameSync(tmp, dest);
  } catch (e) {
    rmSync(tmp, { force: true });
    throw e;
  }
  update({ pct: 100 });
  return dest;
}

/** Deletes downloaded zips and partial downloads; each release lands under its own name, so they would pile up. */
function pruneCache(): void {
  const dir = cacheDir();
  for (const name of readdirSync(dir)) {
    if (name.endsWith(".zip") || name.endsWith(".part")) rmSync(path.join(dir, name), { force: true });
  }
}

// ---------------------------------------------------------------- install

/** The CloneAcademy.app inside an unpacked zip, whatever folder it sits in. */
function findBundle(root: string): string | null {
  for (const rel of readdirSync(root, { recursive: true, encoding: "utf8" })) {
    if (rel.endsWith(".app") && existsSync(path.join(root, rel, "Contents", "MacOS", "CloneAcademy"))) {
      return path.join(root, rel);
    }
  }
  return null;
}

/**
 * Unpacks the verified zip into the cache with ditto, which keeps the symlinks
 * and permissions inside the Electron framework, and returns the staged bundle.
 */
async function stageApp(zip: string): Promise<string> {
  const dest = path.join(cacheDir(), "CloneAcademy.new.app");
  const work = `${dest}.work`;
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  try {
    await execFileAsync("/usr/bin/ditto", ["-x", "-k", zip, work]);
    const bundle = findBundle(work);
    if (!bundle) throw new Error(`no CloneAcademy.app inside ${path.basename(zip)}`);
    rmSync(dest, { recursive: true, force: true });
    renameSync(bundle, dest);
    return dest;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/** Keeps watching for a failure from the swap helper while this process is still alive. */
function watchHelper(): void {
  const end = Date.now() + HELPER_WATCH_MS;
  const timer = setInterval(() => {
    const text = takeFailure();
    if (text) {
      clearInterval(timer);
      if (core.state === "installing") update({ state: "error", error: text.slice(0, 300), pct: 0 });
    } else if (Date.now() > end) {
      clearInterval(timer);
    }
  }, 1000);
}

/** Runs after install() has claimed the downloading state. Ends by quitting the app. */
async function runInstall(asset: ReleaseAsset, sums: ReleaseAsset | null, bundle: string): Promise<void> {
  let zip: string;
  try {
    zip = await download(asset, sums);
  } catch (e) {
    update({ state: "error", error: message(e), pct: 0 });
    return;
  }
  update({ state: "installing", pct: 100 });
  try {
    const staged = await stageApp(zip);
    const script = path.join(cacheDir(), "swap.sh");
    writeFileSync(
      script,
      swapScript({
        newApp: staged,
        target: bundle,
        pid: process.pid,
        logPath: logPath(),
        failPath: failurePath(),
      }),
    );
    chmodSync(script, 0o755);
    spawn("/bin/sh", [script], { detached: true, stdio: "ignore" }).unref();
    watchHelper();
  } catch (e) {
    log(`install failed: ${message(e)}`);
    update({ state: "error", error: message(e), pct: 0 });
    return;
  }
  // Quit after the reply has gone out; the helper waits for this PID to exit.
  setImmediate(() => app.quit());
}

/** Downloads, verifies and installs the latest release. Idempotent while an install runs. */
export async function install(): Promise<UpdateStatus> {
  const bundle = installedBundle();
  if (!bundle) return snapshot();
  if (!canInstall()) {
    throw new Error(`CloneAcademy can't write to ${path.dirname(bundle)}; move it to Applications and try again`);
  }
  if (isBusy()) return snapshot();
  const rel = await releaseForInstall();
  const { zip, sums } = assetFor(rel, process.arch);
  if (!zip) throw new Error(`no build for this Mac in ${rel.tag_name ?? "release"}`);
  // Checked again after the await: a second click may have started the install meanwhile.
  if (isBusy()) return snapshot();
  update({ state: "downloading", pct: 0, error: null });
  void runInstall(zip, sums, bundle);
  return snapshot();
}

// ---------------------------------------------------------------- wiring

export function initUpdater(): void {
  ipcMain.handle(UPDATE_IPC.status, () => snapshot());
  ipcMain.handle(UPDATE_IPC.check, () => check());
  ipcMain.handle(UPDATE_IPC.install, () => install());
  // `bun dev` can't replace itself, so it never asks GitHub.
  if (!isSupported()) return;
  setTimeout(check, FIRST_CHECK_MS);
  setInterval(check, CHECK_EVERY_MS);
}
