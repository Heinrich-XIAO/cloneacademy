// No-network tests for the updater: pure helpers plus an end-to-end swap in a temp dir.
// Run with: bun scripts/test-updater.mjs (macOS: the swap step uses sh, /bin tools and xattr).
import { execFileSync, spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const work = mkdtempSync(path.join(tmpdir(), "updater-test-"));
const failures = [];
let passed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`FAIL ${name}\n     ${e.message.split("\n").join("\n     ")}`);
  }
}

// Bun runs the TypeScript core directly.
const core = await import(pathToFileURL(path.join(root, "src/main/updater-core.ts")).href);

// ---------------------------------------------------------------- pure helpers

await test("newer compares numerically, not as text", () => {
  assert.equal(core.newer("v0.1.10", "0.1.9"), true);
  assert.equal(core.newer("0.1.0", "0.1.0"), false);
  assert.equal(core.newer("0.1", "0.1.0"), false);
  assert.equal(core.newer("0.2", "0.1.9"), true);
  assert.equal(core.newer("0.1.8", "0.1.9"), false);
});

await test("parseVersion keeps the first three numbers and ignores the rest", () => {
  assert.deepEqual(core.parseVersion("v2.1.0-beta.4"), [2, 1, 0]);
  assert.deepEqual(core.parseVersion(""), [0]);
});

await test("parseChecksums finds the hash for a name, lowercased", () => {
  const sums = [
    "ABCDEF0123  CloneAcademy-0.1.1-x64.zip",
    "0123abcd  *CloneAcademy-0.1.1-arm64.zip",
    "ffff  CloneAcademy-0.1.1-arm64.zip.extra",
  ].join("\n");
  assert.equal(core.parseChecksums(sums, "CloneAcademy-0.1.1-x64.zip"), "abcdef0123");
  assert.equal(core.parseChecksums(sums, "CloneAcademy-0.1.1-arm64.zip"), "0123abcd");
  assert.equal(core.parseChecksums(sums, "missing.zip"), null);
});

await test("assetFor picks the zip for the architecture and the checksum file", () => {
  const sums = { name: "SHA256SUMS", browser_download_url: "https://example.invalid/sums" };
  const release = {
    tag_name: "v0.1.1",
    assets: [
      { name: "CloneAcademy-0.1.1-arm64.zip", browser_download_url: "arm" },
      { name: "CloneAcademy-0.1.1-x64.zip", browser_download_url: "x64" },
      sums,
    ],
  };
  assert.equal(core.assetFor(release, "arm64").zip.browser_download_url, "arm");
  assert.equal(core.assetFor(release, "x64").zip.browser_download_url, "x64");
  assert.equal(core.assetFor(release, "x64").sums, sums);
  assert.equal(core.assetFor({ assets: [] }, "arm64").zip, null);
});

await test("shellQuote survives quotes and dollar signs", () => {
  const value = "/tmp/it's $HOME";
  const out = execFileSync("/bin/sh", ["-c", `printf '%s' ${core.shellQuote(value)}`]).toString();
  assert.equal(out, value);
});

const planFor = (dir) => ({
  newApp: path.join(dir, "New.app"),
  target: path.join(dir, "Target.app"),
  pid: 2 ** 22 + 7,
  logPath: path.join(dir, "install.log"),
  failPath: path.join(dir, "install-failed.txt"),
  openCmd: "/usr/bin/true",
});

await test("swapScript is valid sh and has the PID wait and the .old backup", () => {
  const dir = path.join(work, "syntax");
  mkdirSync(dir);
  const scriptPath = path.join(dir, "swap.sh");
  writeFileSync(scriptPath, core.swapScript(planFor(dir)));
  execFileSync("/bin/sh", ["-n", scriptPath]);
  const text = readFileSync(scriptPath, "utf8");
  assert.match(text, /kill -0 "\$PID"/);
  assert.match(text, /PREVIOUS="\$TARGET\.old"/);
});

// ---------------------------------------------------------------- end-to-end swap

await test("swap helper replaces the app, keeps .old, restores the exec bit", async () => {
  const dir = path.join(work, "swap");
  const oldApp = path.join(dir, "Target.app");
  const newApp = path.join(dir, "New.app");
  const binary = (app) => path.join(app, "Contents", "MacOS", "CloneAcademy");
  for (const [app, text, mode] of [[oldApp, "old build\n", 0o755], [newApp, "#!/bin/sh\necho new build\n", 0o644]]) {
    mkdirSync(path.join(app, "Contents", "MacOS"), { recursive: true });
    writeFileSync(binary(app), text);
    chmodSync(binary(app), mode);
  }
  mkdirSync(dir, { recursive: true });

  // A pid that has already exited: the helper must not wait for it.
  const gone = spawn("/usr/bin/true");
  await new Promise((resolve) => gone.on("exit", resolve));

  const plan = { ...planFor(dir), newApp, target: oldApp, pid: gone.pid };
  const scriptPath = path.join(dir, "swap.sh");
  writeFileSync(scriptPath, core.swapScript(plan));
  execFileSync("/bin/sh", [scriptPath]);

  assert.equal(readFileSync(binary(oldApp), "utf8"), "#!/bin/sh\necho new build\n");
  assert.equal(readFileSync(binary(`${oldApp}.old`), "utf8"), "old build\n");
  assert.notEqual(statSync(binary(oldApp)).mode & 0o111, 0, "exec bit restored on the installed app");
  assert.equal(existsSync(plan.failPath), false, "no failure report written");
  assert.equal(existsSync(newApp), false, "staged bundle was moved, not copied");
});

rmSync(work, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length > 0 ? 1 : 0);
