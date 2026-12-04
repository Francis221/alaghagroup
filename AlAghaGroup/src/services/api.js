const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");
const SESSION_TOKEN_KEY = "alagha_admin_session";

function isCrossContext() {
  if (API_BASE) return true;
  if (typeof window === "undefined") return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function setSessionToken(token) {
  if (typeof window === "undefined" || !isCrossContext()) return;
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function clearSessionToken() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function getAuthHeaders() {
  if (typeof window === "undefined" || !isCrossContext()) return {};
  try {
    const token = window.sessionStorage.getItem(SESSION_TOKEN_KEY);
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

/**
 * Performs an HTTP request to the backend API with credentials (HTTP-only cookies)
 * and throws structured Error objects with HTTP status codes on failure.
 */
export async function apiRequest(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const headers = {
    ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...getAuthHeaders(),
    ...(options.headers || {}),
  };

  const response = await fetch(url, {
    credentials: "include",
    ...options,
    headers,
    body:
      options.body !== undefined && typeof options.body !== "string"
        ? JSON.stringify(options.body)
        : options.body,
  });

  const contentType = response.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const data = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    if (response.status === 401) {
      clearSessionToken();
    }
    const message =
      data?.error ||
      data?.message ||
      `Request failed with status ${response.status}`;
    const err = new Error(message);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

export function getApiUrl(path) {
  return `${API_BASE}${path}`;
}
