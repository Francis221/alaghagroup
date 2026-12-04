import { applyCors } from "../middleware/cors.js";

/**
 * Sends a JSON response cleanly on both Vercel Node runtime and Vite/Node http.ServerResponse.
 */
export function sendJson(res, statusCode, data, extraHeaders = {}) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(JSON.stringify(data));
}

/**
 * Parses the JSON body of a request safely, supporting pre-parsed req.body
 * (Vercel) as well as raw request streams (Node/Vite dev server).
 */
export async function readJsonBody(req, maxBytes = 6 * 1024 * 1024) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === "string") {
      if (!req.body.trim()) return {};
      try {
        return JSON.parse(req.body);
      } catch {
        const err = new Error("Invalid JSON request body.");
        err.statusCode = 400;
        throw err;
      }
    }
    if (typeof req.body === "object") {
      return req.body;
    }
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        const err = new Error("Request body exceeds maximum allowed size.");
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error("Invalid JSON request body.");
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on("error", (err) => reject(err));
  });
}

/**
 * Extracts query parameters reliably across Vercel and plain Node IncomingMessage.
 */
export function getQuery(req) {
  if (req.query && typeof req.query === "object") {
    return req.query;
  }
  const urlStr = req.url || "/";
  const idx = urlStr.indexOf("?");
  if (idx === -1) return {};
  const params = new URLSearchParams(urlStr.slice(idx + 1));
  const result = {};
  for (const [k, v] of params.entries()) {
    result[k] = v;
  }
  return result;
}

/**
 * Validates that a project image is a valid HTTP(S) URL or local project image path.
 */
export function isValidImageInput(img) {
  if (typeof img !== "string") return false;
  const trimmed = img.trim();
  if (!trimmed) return false;

  if (/^https?:\/\/.+/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }

  if (/^\/api\/images\/[a-f0-9]{24}(\.(jpg|jpeg|png|webp|gif|svg))?$/i.test(trimmed)) {
    return true;
  }

  // Allow relative local asset paths (e.g. ./projectimg/beach.jpg, ./projectimg/AL HAMRIYA & UM HURAIR 0138-0435.jpg)
  if (
    !/^[a-z]+:/i.test(trimmed) &&
    !trimmed.includes("..") &&
    /^(\.\/|\/)?[^<>:"|?*\r\n]+\.(jpg|jpeg|png|webp|gif|svg)$/i.test(trimmed)
  ) {
    return true;
  }

  return false;
}

/**
 * Wraps an API route handler with CORS, OPTIONS preflight handling, and
 * centralized error formatting.
 */
export function withApiHandler(handler) {
  return async function apiHandler(req, res) {
    if (applyCors(req, res)) return;
    try {
      await handler(req, res);
    } catch (err) {
      const status =
        err.statusCode ||
        (err.name === "ValidationError" ? 400 : err.code === 11000 ? 409 : 500);
      const message =
        err.code === 11000
          ? "A project with this ID already exists."
          : err.message || "Internal server error.";
      if (status >= 500) {
        console.error("[API Error]", err);
      }
      sendJson(res, status, { error: message });
    }
  };
}
