// Finishes Electron's binary install when its own postinstall silently stops.
//
// On Node 26, electron's install.js exits before extract-zip finishes, leaving
// dist/ half-unpacked and no path.txt, so `electron` fails to start. This
// re-downloads (from cache) the same zip and unpacks it with the OS tool.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const electronDir = path.dirname(require.resolve("electron/package.json"));
const { version } = require("electron/package.json");

const platformPath = {
  darwin: "Electron.app/Contents/MacOS/Electron",
  win32: "electron.exe",
  linux: "electron",
}[process.platform];

const distDir = path.join(electronDir, "dist");
const pathTxt = path.join(electronDir, "path.txt");
if (fs.existsSync(pathTxt) && fs.existsSync(path.join(distDir, platformPath))) process.exit(0);

const { downloadArtifact } = createRequire(path.join(electronDir, "package.json"))("@electron/get");
const zip = await downloadArtifact({ version, artifactName: "electron", platform: process.platform, arch: process.arch });

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir);
if (process.platform === "darwin") execFileSync("ditto", ["-x", "-k", zip, distDir]);
else if (process.platform === "win32")
  execFileSync("powershell", ["-NoProfile", "-Command", `Expand-Archive -Path '${zip}' -DestinationPath '${distDir}'`]);
else execFileSync("unzip", ["-q", zip, "-d", distDir]);

const typeDefs = path.join(distDir, "electron.d.ts");
if (fs.existsSync(typeDefs)) fs.renameSync(typeDefs, path.join(electronDir, "electron.d.ts"));
fs.writeFileSync(pathTxt, platformPath);
console.log(`electron ${version}: unpacked to ${distDir}`);
