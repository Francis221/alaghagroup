import { spawn } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

const apiPort = process.env.PORT || "3001";

const apiProc = spawn(process.execPath, ["server/index.js"], {
  cwd: ROOT_DIR,
  env: { ...process.env, PORT: apiPort },
  stdio: "inherit",
});

const viteCmd = process.platform === "win32" ? "npm.cmd" : "npm";
const viteProc = spawn(viteCmd, ["--prefix", "AlAghaGroup", "run", "dev"], {
  cwd: ROOT_DIR,
  env: process.env,
  stdio: "inherit",
  shell: process.platform === "win32",
});

function shutdown(code = 0) {
  if (!apiProc.killed) apiProc.kill();
  if (!viteProc.killed) viteProc.kill();
  process.exit(code);
}

apiProc.on("exit", (code) => {
  if (code && code !== 0) shutdown(code);
});

viteProc.on("exit", (code) => {
  shutdown(code ?? 0);
});

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
