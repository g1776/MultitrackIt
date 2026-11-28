// Runs the full Electron app in dev mode:
//  - the renderer is served by Vite, so React/CSS edits hot-reload in place;
//  - the main/preload processes are compiled by `tsc --watch`, and Electron
//    restarts whenever a recompile succeeds (main-process code can't hot-swap).
// Closing the app window ends the whole session.
//
// Usage: npm run dev:electron

import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createServer } from "vite";

const require = createRequire(import.meta.url);
const electronBinary = require("electron"); // the `electron` package exports its executable's path
const tscBin = require.resolve("typescript/bin/tsc");

const vite = await createServer({ configFile: "vite.config.ts" });
await vite.listen();
const devServerUrl = vite.resolvedUrls?.local[0];
if (!devServerUrl) throw new Error("Vite dev server did not report a URL");
console.log(`[dev] renderer at ${devServerUrl}`);

let electron = null;
let restarting = false;
let shuttingDown = false;

function startElectron() {
  electron = spawn(electronBinary, ["."], {
    stdio: "inherit",
    env: { ...process.env, VITE_DEV_SERVER_URL: devServerUrl },
  });
  electron.on("exit", () => {
    electron = null;
    // A window closed by the user (not one we killed to restart) ends the session.
    if (!restarting) void shutdown();
  });
}

function restartElectron() {
  if (!electron) return startElectron();
  restarting = true;
  electron.once("exit", () => {
    restarting = false;
    startElectron();
  });
  electron.kill();
}

const tsc = spawn(
  process.execPath,
  [tscBin, "-p", "electron/tsconfig.json", "--watch", "--preserveWatchOutput"],
  { stdio: ["ignore", "pipe", "inherit"] }
);
tsc.stdout.setEncoding("utf-8");
tsc.stdout.on("data", (chunk) => {
  for (const line of chunk.split(/\r?\n/)) {
    if (line.trim()) console.log(`[tsc] ${line}`);
  }
  // tsc --watch prints "Found 0 errors" after every successful (re)compile.
  if (/Found 0 errors/.test(chunk)) {
    console.log(electron ? "[dev] main process changed, restarting Electron" : "[dev] starting Electron");
    restartElectron();
  }
});

async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  electron?.kill();
  tsc.kill();
  await vite.close();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
