import { loadEnv } from "../config/env.js";

const DEFAULT_ORIGIN_PATTERNS = [
  /^https:\/\/([a-z0-9-]+\.)*wixsite\.com$/i,
  /^https:\/\/([a-z0-9-]+\.)*wix\.com$/i,
  /^https:\/\/([a-z0-9-]+\.)*editorx\.com$/i,
  /^https:\/\/([a-z0-9-]+\.)*vercel\.app$/i,
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i,
];

export function isOriginAllowed(origin) {
  if (!origin) return true;
  loadEnv();

  const configured = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  if (configured.includes("*")) return true;
  if (configured.includes(origin)) return true;

  return DEFAULT_ORIGIN_PATTERNS.some((pattern) => pattern.test(origin));
}

/**
 * Applies CORS headers suitable for the Wix public embed and Vercel admin domain.
 * Returns true if the request was an OPTIONS preflight that was handled and ended.
 */
export function applyCors(req, res) {
  const origin = req.headers?.origin;

  if (origin && isOriginAllowed(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
  }

  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, DELETE, OPTIONS"
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Requested-With"
  );

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return true;
  }

  return false;
}
