// Screenshots CloneAcademy routes at Khan's reference size (1440x900), for side-by-side
// comparison with khanacademy.org. Runs the built app (`bun run build` first) in a throwaway
// profile; set CLONEACADEMY_COOKIES to a JSON file of Khan cookies to shoot it signed in.
//
// Usage: bun scripts/shoot.mjs <out-dir> <name>=<hash route> [...]
//   e.g. bun scripts/shoot.mjs /tmp/shots home=/ course=/learn/math/algebra
// Add `!` after the name (home!=/) to also save a full-page shot.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const [outDir, ...shots] = process.argv.slice(2);
if (!outDir || !shots.length) {
  console.error("usage: bun scripts/shoot.mjs <out-dir> <name>=<route> ...");
  process.exit(2);
}
fs.mkdirSync(outDir, { recursive: true });
const electron = path.join(root, "node_modules/electron/dist/Electron.app/Contents/MacOS/Electron");
const port = 9400 + Math.floor(Math.random() * 500);
const userData = fs.mkdtempSync(path.join(os.tmpdir(), "cloneacademy-shoot-"));
const child = spawn(electron, [root, `--remote-debugging-port=${port}`], {
  env: { ...process.env, CLONEACADEMY_USER_DATA: userData, ELECTRON_RENDERER_URL: "" },
  stdio: "ignore",
});

try {
  let browser;
  for (let i = 0; i < 60 && !browser; i++) {
    await new Promise((r) => setTimeout(r, 500));
    browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${port}`, defaultViewport: null }).catch(() => undefined);
  }
  if (!browser) throw new Error("app did not start");
  let page;
  for (let i = 0; i < 40 && !page; i++) {
    page = (await browser.pages()).find((p) => p.url().includes("index.html"));
    if (!page) await new Promise((r) => setTimeout(r, 250));
  }
  if (!page) throw new Error("no renderer page");
  await page.setViewport({ width: 1440, height: 900 });
  for (const shot of shots) {
    const [rawName, route] = shot.split(/=(.*)/s);
    const full = rawName.endsWith("!");
    const name = rawName.replace(/!$/, "");
    await page.evaluate((r) => (location.hash = r), route);
    await new Promise((r) => setTimeout(r, 800));
    await page.waitForNetworkIdle({ idleTime: 800, timeout: 20000 }).catch(() => {});
    await page.waitForFunction(() => !document.querySelector(".loading, .skeleton"), { timeout: 20000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 1200));
    await page.screenshot({ path: path.join(outDir, `${name}.png`) });
    if (full) await page.screenshot({ path: path.join(outDir, `${name}-full.png`), fullPage: true });
    console.log(`${name}: ${path.join(outDir, `${name}.png`)}`);
  }
  await browser.disconnect();
} finally {
  child.kill();
  fs.rmSync(userData, { recursive: true, force: true });
}
