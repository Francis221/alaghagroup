import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_DIR = path.resolve(__dirname, "../..");
const WORKSPACE_DIR = path.resolve(APP_DIR, "..");

let loaded = false;

/**
 * Loads environment variables from app or workspace .env / .env.local if present.
 * Safe to call repeatedly in local dev or serverless environments.
 */
export function loadEnv() {
  if (loaded) return;
  loaded = true;

  const candidates = [
    path.join(APP_DIR, ".env.local"),
    path.join(APP_DIR, ".env"),
    path.join(WORKSPACE_DIR, ".env.local"),
    path.join(WORKSPACE_DIR, ".env"),
  ];

  for (const envPath of candidates) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath, override: false });
    }
  }
}

export function getRootDir() {
  return APP_DIR;
}
