// "Wrappers stay wrappers": the React UI in src/renderer is the only UI, and
// the Android shell is a thin WebView around it. These checks keep that true,
// and keep the Khan request logic in one place (src/shared/khan/client.ts).
// Run with: bun scripts/test-wrappers.mjs
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const javaRoot = path.join(root, "android/app/src/main/java");
const bridgeMethods = ["request", "getCookie", "setCookie", "openLogin", "logout", "openExternal"];

function read(rel) {
  return readFileSync(path.join(root, rel), "utf8");
}

function walk(dir, predicate) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full, predicate));
    else if (predicate(full)) out.push(full);
  }
  return out;
}

// Bun 1.4 refuses node:test outside `bun test`, so this file runs its own
// tiny describe/it runner. It keeps the node:assert checks and works with
// `bun scripts/test-wrappers.mjs`.
const suites = [];
let current = null;
function describe(name, fn) {
  const suite = { name, tests: [] };
  suites.push(suite);
  current = suite;
  fn();
  current = null;
}
function it(name, fn) {
  current.tests.push({ name, fn });
}

const javaFiles = walk(javaRoot, (f) => f.endsWith(".java"));
const relative = (abs) => path.relative(root, abs);

describe("Android shell is a wrapper", () => {
  it("every Java source embeds no markup or CSS", () => {
    assert.ok(javaFiles.length > 0, "no Java sources found under android/app/src/main/java");
    for (const file of javaFiles) {
      const src = readFileSync(file, "utf8").toLowerCase();
      for (const token of ["<html", "<div", "<style", "<button", "stylesheet", ".css"]) {
        assert.ok(!src.includes(token), `${relative(file)} must not embed UI (${token})`);
      }
    }
  });

  it("MainActivity loads the page from the app assets", () => {
    const activity = path.join(javaRoot, "app/cloneacademy/mobile/MainActivity.java");
    assert.ok(existsSync(activity), "MainActivity.java is missing");
    assert.ok(
      /appassets\.androidplatform\.net/.test(readFileSync(activity, "utf8")) && readFileSync(activity, "utf8").includes("/assets/renderer/index.html"),
      "MainActivity.java must load https://appassets.androidplatform.net/assets/renderer/index.html",
    );
  });

  it("the page is copied in at build time, not committed", () => {
    assert.ok(read("android/app/build.gradle").includes("out/renderer"), "android/app/build.gradle must stage out/renderer");
    assert.ok(
      !existsSync(path.join(root, "android/app/src/main/assets/renderer")),
      "android/app/src/main/assets/renderer must not be committed; the build copies out/renderer in",
    );
  });
});

describe("Khan client exists once", () => {
  const sharedClient = "src/shared/khan/client.ts";
  const forbidden = ["api/internal/graphql", "loginWithPasswordMutation"];

  it("the shared client defines createKhanClient", () => {
    assert.ok(existsSync(path.join(root, sharedClient)), `${sharedClient} is missing`);
    assert.match(read(sharedClient), /\bcreateKhanClient\b/);
  });

  it("no Electron main file builds Khan requests itself", () => {
    const mainDir = path.join(root, "src/main/khan");
    const files = walk(mainDir, (f) => f.endsWith(".ts"));
    for (const file of files) {
      const src = readFileSync(file, "utf8");
      for (const token of forbidden) {
        assert.ok(!src.includes(token), `${relative(file)} must not contain "${token}"; only ${sharedClient} builds requests`);
      }
    }
  });

  it("no Android Java file builds Khan requests itself", () => {
    for (const file of javaFiles) {
      const src = readFileSync(file, "utf8");
      for (const token of forbidden) {
        assert.ok(!src.includes(token), `${relative(file)} must not contain "${token}"; only ${sharedClient} builds requests`);
      }
    }
  });
});

describe("Java bridge contract matches the web side", () => {
  const bridgeFile = javaFiles.find((f) => path.basename(f) === "NativeBridge.java");
  const androidTs = "src/renderer/src/platform/android.ts";

  it("NativeBridge.java exists", () => {
    assert.ok(bridgeFile, "NativeBridge.java is missing under android/app/src/main/java");
  });

  it("android.ts exists", () => {
    assert.ok(existsSync(path.join(root, androidTs)), `${androidTs} is missing`);
  });

  for (const name of bridgeMethods) {
    it(`${name} is a @JavascriptInterface method and is called from android.ts`, () => {
      assert.ok(bridgeFile, "NativeBridge.java is missing");
      const java = readFileSync(bridgeFile, "utf8");
      const declaration = new RegExp(
        `@JavascriptInterface\\s+(?:(?:public|final|synchronized)\\s+)*[\\w<>\\[\\], ?.]+\\s+${name}\\s*\\(`,
      );
      assert.match(java, declaration, `NativeBridge.java must declare @JavascriptInterface ... ${name}(`);
      const ts = readFileSync(path.join(root, androidTs), "utf8");
      assert.match(ts, new RegExp(`\\b${name}\\s*\\(`), `${androidTs} must call ${name}(`);
    });
  }
});

let failed = 0;
for (const suite of suites) {
  console.log(suite.name);
  for (const t of suite.tests) {
    try {
      t.fn();
      console.log(`  ok   ${t.name}`);
    } catch (err) {
      failed++;
      console.log(`  FAIL ${t.name}\n       ${err.message.split("\n").join("\n       ")}`);
    }
  }
}
const total = suites.reduce((n, s) => n + s.tests.length, 0);
console.log(`\n${total - failed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
