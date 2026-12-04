import healthHandler from "../api/health.js";
import loginHandler from "../api/auth/login.js";
import logoutHandler from "../api/auth/logout.js";
import meHandler from "../api/auth/me.js";
import projectsIndexHandler from "../api/projects/index.js";
import projectsIdHandler from "../api/projects/[id].js";
import projectsExportHandler from "../api/projects/export.js";
import projectsImportHandler from "../api/projects/import.js";
import uploadHandler from "../api/admin/upload.js";
import imageIdHandler from "../api/images/[id].js";
import { getQuery, sendJson } from "./utils/http.js";

/**
 * Shared API router used by both Vite dev middleware and the standalone
 * Node HTTP server (for Render, Railway, VPS, etc.).
 */
export async function routeApiRequest(req, res) {
  const rawUrl = req.url || "/";
  const [pathname] = rawUrl.split("?");
  const cleanPath = pathname.replace(/\/+$/, "") || "/";
  req.query = getQuery(req);

  if (cleanPath === "/" || cleanPath === "/health") {
    return sendJson(res, 200, {
      service: "alaghagroup-api",
      status: "ok",
    });
  }

  if (cleanPath === "/api/health") return healthHandler(req, res);
  if (cleanPath === "/api/auth/login") return loginHandler(req, res);
  if (cleanPath === "/api/auth/logout") return logoutHandler(req, res);
  if (cleanPath === "/api/auth/me") return meHandler(req, res);
  if (cleanPath === "/api/projects") return projectsIndexHandler(req, res);
  if (cleanPath === "/api/projects/export") return projectsExportHandler(req, res);
  if (cleanPath === "/api/projects/import") return projectsImportHandler(req, res);
  if (cleanPath === "/api/admin/upload") return uploadHandler(req, res);

  if (cleanPath.startsWith("/api/projects/")) {
    const id = decodeURIComponent(cleanPath.slice("/api/projects/".length));
    if (id && !id.includes("/")) {
      req.query.id = id;
      return projectsIdHandler(req, res);
    }
  }

  if (cleanPath.startsWith("/api/images/")) {
    const id = decodeURIComponent(cleanPath.slice("/api/images/".length));
    if (id && !id.includes("/")) {
      req.query.id = id;
      return imageIdHandler(req, res);
    }
  }

  return sendJson(res, 404, { error: `API endpoint not found: ${cleanPath}` });
}
