import crypto from "crypto";
import bcrypt from "bcryptjs";
import { loadEnv } from "../config/env.js";
import { connectDB } from "../config/db.js";
import Admin from "../models/Admin.js";
import {
  clearAuthCookie,
  requireAdmin,
  setAuthCookie,
  signAdminToken,
} from "../middleware/auth.js";
import { readJsonBody, sendJson } from "../utils/http.js";

function safeStringEqual(a, b) {
  const bufA = Buffer.from(String(a), "utf8");
  const bufB = Buffer.from(String(b), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function verifyEnvAdmin(email, password) {
  loadEnv();
  const envEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const envHash = (process.env.ADMIN_PASSWORD_HASH || "").trim();
  const envPlain = process.env.ADMIN_PASSWORD || "";
  const envName = (process.env.ADMIN_NAME || "Al Agha Administrator").trim();

  if (!envEmail || (!envHash && !envPlain)) {
    return { configured: false, valid: false };
  }

  if (email !== envEmail) {
    return { configured: true, valid: false };
  }

  let valid = false;
  if (envHash) {
    valid = await bcrypt.compare(password, envHash);
  } else if (envPlain) {
    valid = safeStringEqual(password, envPlain);
  }

  return {
    configured: true,
    valid,
    admin: valid ? { email: envEmail, name: envName, role: "admin" } : null,
  };
}

export async function login(req, res) {
  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "Method not allowed. Use POST." });
  }

  const body = await readJsonBody(req);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    return sendJson(res, 400, {
      error: "Email and password are required.",
    });
  }

  let authenticatedAdmin = null;
  let dbConfigured = false;

  // Check MongoDB admins collection if MONGODB_URI is available
  if (process.env.MONGODB_URI) {
    try {
      await connectDB();
      const dbAdmin = await Admin.findOne({ email }).lean();
      if (dbAdmin) {
        dbConfigured = true;
        const ok = await bcrypt.compare(password, dbAdmin.passwordHash);
        if (ok) {
          authenticatedAdmin = {
            email: dbAdmin.email,
            name: dbAdmin.name || "Administrator",
            role: dbAdmin.role || "admin",
          };
        }
      }
    } catch (err) {
      // Allow env-based auth check if DB admins collection isn't populated yet
      console.warn("[Auth] DB admin lookup skipped:", err.message);
    }
  }

  if (!authenticatedAdmin && !dbConfigured) {
    const envResult = await verifyEnvAdmin(email, password);
    if (!envResult.configured) {
      return sendJson(res, 503, {
        error:
          "Server admin credentials are not configured. Set ADMIN_EMAIL and ADMIN_PASSWORD_HASH (or ADMIN_PASSWORD) in environment variables.",
      });
    }
    if (envResult.valid) {
      authenticatedAdmin = envResult.admin;
    }
  } else if (!authenticatedAdmin && dbConfigured) {
    // Email matched DB admin but password was wrong
    return sendJson(res, 401, { error: "Invalid email or password." });
  }

  if (!authenticatedAdmin) {
    return sendJson(res, 401, { error: "Invalid email or password." });
  }

  const token = signAdminToken(authenticatedAdmin);
  setAuthCookie(req, res, token);

  return sendJson(res, 200, {
    authenticated: true,
    admin: authenticatedAdmin,
    token,
  });
}

export async function logout(req, res) {
  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "Method not allowed. Use POST." });
  }
  clearAuthCookie(req, res);
  return sendJson(res, 200, {
    authenticated: false,
    message: "Logged out successfully.",
  });
}

export async function me(req, res) {
  if (req.method !== "GET") {
    return sendJson(res, 405, { error: "Method not allowed. Use GET." });
  }
  const admin = requireAdmin(req);
  return sendJson(
    res,
    200,
    {
      authenticated: true,
      admin: {
        email: admin.email,
        name: admin.name,
        role: admin.role,
      },
    },
    { "Cache-Control": "no-store" }
  );
}
