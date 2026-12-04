const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

/**
 * Performs an HTTP request to the backend API with credentials (HTTP-only cookies)
 * and throws structured Error objects with HTTP status codes on failure.
 */
export async function apiRequest(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const headers = {
    ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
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
