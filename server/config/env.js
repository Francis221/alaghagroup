import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "../..");

let loaded = false;

/**
 * Loads environment variables from root .env / .env.local if present.
 * Safe to call repeatedly in local dev or serverless environments.
 */
export function loadEnv() {
  if (loaded) return;
  loaded = true;

  const candidates = [
    path.join(ROOT_DIR, ".env.local"),
    path.join(ROOT_DIR, ".env"),
    path.join(ROOT_DIR, "AlAghaGroup", ".env.local"),
    path.join(ROOT_DIR, "AlAghaGroup", ".env"),
  ];

  for (const envPath of candidates) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath, override: false });
    }
  }
}

export function getRootDir() {
  return ROOT_DIR;
}
