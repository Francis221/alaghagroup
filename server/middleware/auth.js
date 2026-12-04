import jwt from "jsonwebtoken";
import { loadEnv } from "../config/env.js";

export const AUTH_COOKIE_NAME = "alagha_admin_token";
const TOKEN_TTL_SECONDS = 60 * 60 * 24; // 24 hours

function getJwtSecret() {
  loadEnv();
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length < 16) {
    const err = new Error(
      "JWT_SECRET is not configured (or is shorter than 16 characters)."
    );
    err.statusCode = 503;
    throw err;
  }
  return secret.trim();
}

export function parseCookies(req) {
  const header = req.headers?.cookie || "";
  const cookies = {};
  if (!header) return cookies;

  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function isHttpsRequest(req) {
  const proto = req.headers?.["x-forwarded-proto"];
  if (proto && String(proto).split(",")[0].trim() === "https") return true;
  if (req.socket?.encrypted) return true;
  return process.env.NODE_ENV === "production";
}

function isCrossSiteHttps(req) {
  if (!isHttpsRequest(req)) return false;
  if ((process.env.COOKIE_SAME_SITE || "").toLowerCase() === "none") {
    return true;
  }
  const origin = req.headers?.origin;
  const host = req.headers?.["x-forwarded-host"] || req.headers?.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return originHost !== String(host).toLowerCase();
    } catch {
      return false;
    }
  }
  return false;
}

export function signAdminToken(payload) {
  const secret = getJwtSecret();
  return jwt.sign(
    {
      email: payload.email,
      name: payload.name || "Administrator",
      role: payload.role || "admin",
    },
    secret,
    { expiresIn: TOKEN_TTL_SECONDS }
  );
}

export function verifyAdminToken(token) {
  if (!token) return null;
  const secret = getJwtSecret();
  try {
    return jwt.verify(token, secret);
  } catch {
    return null;
  }
}

export function setAuthCookie(req, res, token) {
  const crossSite = isCrossSiteHttps(req);
  const parts = [
    `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "HttpOnly",
    "Path=/",
    `Max-Age=${TOKEN_TTL_SECONDS}`,
    crossSite ? "SameSite=None" : "SameSite=Lax",
  ];
  if (crossSite || isHttpsRequest(req)) {
    parts.push("Secure");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

export function clearAuthCookie(req, res) {
  const crossSite = isCrossSiteHttps(req);
  const parts = [
    `${AUTH_COOKIE_NAME}=`,
    "HttpOnly",
    "Path=/",
    "Max-Age=0",
    crossSite ? "SameSite=None" : "SameSite=Lax",
  ];
  if (crossSite || isHttpsRequest(req)) {
    parts.push("Secure");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

/**
 * Extracts and validates the authenticated admin session from HTTP-only cookie
 * or Bearer token. Throws a 401 error when missing or invalid.
 */
export function requireAdmin(req) {
  const cookies = parseCookies(req);
  let token = cookies[AUTH_COOKIE_NAME];

  if (!token && req.headers?.authorization?.startsWith("Bearer ")) {
    token = req.headers.authorization.slice(7).trim();
  }

  const decoded = verifyAdminToken(token);
  if (!decoded || decoded.role !== "admin") {
    const err = new Error("Unauthorized: Admin authentication required.");
    err.statusCode = 401;
    throw err;
  }
  return decoded;
}
