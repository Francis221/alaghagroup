import { routeApiRequest } from "./router.js";

/**
 * Vite dev server middleware that dispatches /api/* requests to the exact
 * same handlers used in production.
 */
export function apiDevMiddleware() {
  return async function handleApiRequest(req, res, next) {
    const rawUrl = req.url || "/";
    const [pathname] = rawUrl.split("?");

    if (!pathname.startsWith("/api")) {
      return next();
    }

    return routeApiRequest(req, res);
  };
}
