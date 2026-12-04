import { spawn, spawnSync } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_DIR = path.resolve(__dirname, "..");

const apiPort = process.env.PORT || "3001";

const apiProc = spawn(process.execPath, ["server/index.js"], {
  cwd: APP_DIR,
  env: { ...process.env, PORT: apiPort },
  stdio: ["ignore", "inherit", "inherit"],
});

const viteBin = path.join(APP_DIR, "node_modules", "vite", "bin", "vite.js");
const viteProc = spawn(process.execPath, [viteBin], {
  cwd: APP_DIR,
  env: process.env,
  stdio: "inherit",
});

let shuttingDown = false;

function terminateChild(proc) {
  if (!proc || !proc.pid || proc.killed || proc.exitCode !== null) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(proc.pid), "/t", "/f"], {
      stdio: "ignore",
    });
  } else {
    proc.kill("SIGTERM");
  }
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  terminateChild(apiProc);
  terminateChild(viteProc);
  process.exit(code);
}

apiProc.on("error", (err) => {
  console.error("[dev] Failed to start API server:", err.message);
  shutdown(1);
});

viteProc.on("error", (err) => {
  console.error("[dev] Failed to start Vite:", err.message);
  shutdown(1);
});

apiProc.on("exit", (code) => {
  if (!shuttingDown && code !== 0) {
    console.error(`[dev] API server exited with code ${code}.`);
    shutdown(code ?? 1);
  }
});

viteProc.on("exit", (code) => {
  if (!shuttingDown) {
    shutdown(code ?? 0);
  }
});

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
process.on("exit", () => {
  terminateChild(apiProc);
  terminateChild(viteProc);
});
