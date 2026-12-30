/** Starts everything the tests need, runs them, and shuts it all down. Usage: npm test */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

const env = { ...process.env, PORT: "3100", NEXT_TELEMETRY_DISABLED: "1" };
for (const line of readFileSync(".env.test", "utf8").split("\n")) {
  const m = /^(\w+)=(.*)$/.exec(line);
  if (m) env[m[1]] = m[2];
}
const children = [];
const start = (cmd, args, extra = {}) => children.push(spawn(cmd, args, { env: { ...env, ...extra }, stdio: ["ignore", "inherit", "inherit"], detached: true }));
const stop = () => children.forEach((c) => { try { process.kill(-c.pid); } catch { /* already gone */ } });
const run = (cmd, args) => new Promise((resolve) => spawn(cmd, args, { env, stdio: "inherit" }).on("exit", resolve));
async function ready(url) {
  for (let i = 0; i < 120; i++) {
    try { await fetch(url); return; } catch { await new Promise((r) => setTimeout(r, 500)); }
  }
  throw new Error(`${url} did not start`);
}

let code = 1;
try {
  if (!process.argv.includes("--no-build") && (await run("npx", ["next", "build"]))) throw new Error("build failed");
  start("node", ["tests/support/local-backend.mjs"]);
  const firebase = process.env.FIREBASE_BIN ? [process.env.FIREBASE_BIN, []] : ["npx", ["--yes", "firebase-tools"]];
  start(firebase[0], [...firebase[1], "emulators:start", "--only", "auth", "--project", "demo-clinic"]);
  // Vercel's Node runtime refuses require() of ES modules, which plain Node 22 allows. Test under the same rule.
  start("npx", ["next", "start", "-p", "3100"], { NODE_OPTIONS: "--no-experimental-require-module" });
  await Promise.all([ready("http://127.0.0.1:9099"), ready("http://127.0.0.1:9199/__files"), ready("http://127.0.0.1:3100/login")]);
  code = process.argv.includes("--serve")
    ? await new Promise(() => console.log("Serving on http://localhost:3100"))
    : await run("node", ["--test", "--test-reporter=spec", "tests/workflow.test.mjs"]);
} catch (e) { console.error(e.message); } finally { stop(); }
process.exit(code);
