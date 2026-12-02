// Rebuilds src/shared/khan/operations.json from Khan Academy's live frontend.
//
// Khan's GraphQL endpoint only accepts operations on a safelist, keyed by a
// hash of the exact query text its own frontend sends. This script loads real
// Khan pages in headless Chrome, collects the JS bundles, pulls every gql``
// template out of them, and rebuilds each operation the way Khan's client does:
//   sortFragments -> addTypename (not on the operation root) -> print -> string-hash
// Re-run it when Khan changes a query and requests start failing with
// "Operation not found in safelist".
//
// Usage: bun run harvest [path/to/chrome]
// Profile pages only load their bundles when signed in. Set KHAN_COOKIES to a JSON
// file of CDP cookies ([{name, value, domain, path, ...}]) to load them as that account.
// HARVEST_SAVE=<dir> also saves every bundle there; HARVEST_BUNDLES=<dir> rebuilds from
// saved bundles without opening a browser.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { parse, print, visit, Kind } from "graphql";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outFile = path.join(root, "src/shared/khan/operations.json");
const chrome =
  process.argv[2] ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const LESSON =
  "https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:foundation-algebra/x2f8bb11595b61c86:intro-variables";
const PAGES = [
  "https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:foundation-algebra/quiz/x2f8bb11595b61c86:foundation-algebra-quiz-1",
  "https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:foundation-algebra/test/x2f8bb11595b61c86:foundation-algebra-unit-test",
  "https://www.khanacademy.org/math/algebra/test/x2f8bb11595b61c86:course-challenge",
  "https://www.khanacademy.org/",
  "https://www.khanacademy.org/math/algebra",
  `${LESSON}/v/what-is-a-variable`,
  `${LESSON}/a/evaluating-expressions-with-one-variable`,
  `${LESSON}/e/evaluating_expressions_1`,
  "https://www.khanacademy.org/login",
  "https://www.khanacademy.org/profile/me",
  "https://www.khanacademy.org/profile/me/courses",
  "https://www.khanacademy.org/profile/me/progress",
  "https://www.khanacademy.org/profile/me/teachers",
  "https://www.khanacademy.org/profile/me/badges",
  "https://www.khanacademy.org/search?page_search_query=fractions",
];

/** Operations the app calls. Anything else is dropped from the output. */
const WANTED = new Set(
  fs
    .readFileSync(path.join(root, "src/shared/operations.ts"), "utf8")
    .match(/^\s*"?([A-Za-z0-9_]+)"?:\s*"(query|mutation)"/gm)
    .map((l) => l.trim().split(/["':]/).filter(Boolean)[0]),
);

// Port of the `string-hash` package Khan uses (djb2, xor, iterating backwards).
const stringHash = (s) => {
  let h = 5381;
  for (let i = s.length; i; ) h = (h * 33) ^ s.charCodeAt(--i);
  return h >>> 0;
};

const addTypename = (doc) =>
  visit(doc, {
    SelectionSet: {
      enter(node, _key, parent) {
        if (parent && parent.kind === Kind.OPERATION_DEFINITION) return undefined;
        const has = node.selections.some(
          (s) => s.kind === Kind.FIELD && s.name.value === "__typename" && !s.alias,
        );
        if (has) return undefined;
        return {
          ...node,
          selections: [
            ...node.selections,
            { kind: Kind.FIELD, name: { kind: Kind.NAME, value: "__typename" } },
          ],
        };
      },
    },
  });

async function collectBundles() {
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
  const page = await browser.newPage();
  await page.setUserAgent(
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  );
  const cdp = await page.createCDPSession();
  await cdp.send("Network.enable");
  if (process.env.KHAN_COOKIES) {
    const cookies = JSON.parse(fs.readFileSync(process.env.KHAN_COOKIES, "utf8"));
    await cdp.send("Network.setCookies", { cookies });
  }
  const scripts = new Map();
  const bodies = [];
  cdp.on("Network.responseReceived", (e) => {
    if (e.type === "Script") scripts.set(e.requestId, e.response.url);
  });
  cdp.on("Network.loadingFinished", async (e) => {
    if (!scripts.has(e.requestId)) return;
    try {
      const r = await cdp.send("Network.getResponseBody", { requestId: e.requestId });
      bodies.push(r.base64Encoded ? Buffer.from(r.body, "base64").toString() : r.body);
    } catch {
      // Body evicted before we asked for it; the next page usually reloads it.
    }
  });
  for (const url of PAGES) {
    await page.goto(url, { waitUntil: "networkidle2", timeout: 90_000 }).catch((err) => {
      console.warn(`warn: ${url}: ${err.message}`);
    });
    await new Promise((r) => setTimeout(r, 4000));
    console.log(`loaded ${url} (${bodies.length} scripts so far)`);
  }
  await browser.close();
  return bodies;
}

function extractOperations(bodies) {
  const fragments = {};
  const operations = {};
  const template = /`(\s*(?:#[^\n]*\n\s*)*(?:query|mutation|fragment)\s+[A-Za-z_][\s\S]*?)`/g;
  for (const body of bodies) {
    for (const m of body.matchAll(template)) {
      let doc;
      try {
        doc = parse(m[1].replace(/\$\{[^}]*\}/g, ""));
      } catch {
        continue;
      }
      for (const def of doc.definitions) {
        if (def.kind === Kind.FRAGMENT_DEFINITION) fragments[def.name.value] = def;
        else if (def.kind === Kind.OPERATION_DEFINITION && def.name) operations[def.name.value] = def;
      }
    }
  }
  const spreads = (node) => {
    const names = new Set();
    visit(node, { FragmentSpread: (s) => void names.add(s.name.value) });
    return names;
  };
  const collator = new Intl.Collator("en");
  const out = {};
  const problems = [];
  for (const name of [...WANTED].sort()) {
    const op = operations[name];
    if (!op) {
      problems.push(`${name}: not found in any bundle`);
      continue;
    }
    const needed = new Set();
    const queue = [...spreads(op)];
    while (queue.length) {
      const f = queue.pop();
      if (needed.has(f)) continue;
      needed.add(f);
      if (!fragments[f]) problems.push(`${name}: missing fragment ${f}`);
      else queue.push(...spreads(fragments[f]));
    }
    const defs = [op, ...[...needed].filter((f) => fragments[f]).sort(collator.compare).map((f) => fragments[f])];
    const query = print(addTypename({ kind: Kind.DOCUMENT, definitions: defs }));
    out[name] = { type: op.operation, hash: String(stringHash(query)), query };
  }
  return { out, problems };
}

const bodies = process.env.HARVEST_BUNDLES
  ? fs.readdirSync(process.env.HARVEST_BUNDLES).map((f) => fs.readFileSync(path.join(process.env.HARVEST_BUNDLES, f), "utf8"))
  : await collectBundles();
if (process.env.HARVEST_SAVE) {
  fs.mkdirSync(process.env.HARVEST_SAVE, { recursive: true });
  bodies.forEach((b, i) => fs.writeFileSync(path.join(process.env.HARVEST_SAVE, `${i}.js`), b));
}
const { out, problems } = extractOperations(bodies);
fs.writeFileSync(outFile, JSON.stringify(out, null, 2) + "\n");
console.log(`wrote ${Object.keys(out).length}/${WANTED.size} operations to ${path.relative(root, outFile)}`);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
}
