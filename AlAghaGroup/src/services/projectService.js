import { apiRequest, getApiUrl, getAuthHeaders } from "./api.js";

export function isValidProjectImage(img) {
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

  return (
    !/^[a-z]+:/i.test(trimmed) &&
    !trimmed.includes("..") &&
    /^(\.\/|\/)?[^<>:"|?*\r\n]+\.(jpg|jpeg|png|webp|gif|svg)$/i.test(trimmed)
  );
}

export async function getProjects(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, String(value));
    }
  });
  const qs = query.toString();
  return apiRequest(`/api/projects${qs ? `?${qs}` : ""}`, {
    method: "GET",
  });
}

export async function getProject(id) {
  return apiRequest(`/api/projects/${encodeURIComponent(id)}`, {
    method: "GET",
  });
}

export async function createProject(payload) {
  return apiRequest("/api/projects", {
    method: "POST",
    body: payload,
  });
}

export async function updateProject(id, payload) {
  return apiRequest(`/api/projects/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: payload,
  });
}

export async function deleteProject(id) {
  return apiRequest(`/api/projects/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function exportProjectsJson() {
  const response = await fetch(getApiUrl("/api/projects/export"), {
    method: "GET",
    credentials: "include",
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || "Failed to export projects JSON.");
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "projects.json";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function importProjectsJson(payload) {
  return apiRequest("/api/projects/import", {
    method: "POST",
    body: payload,
  });
}

export async function uploadProjectImage(imageBase64, fileName) {
  return apiRequest("/api/admin/upload", {
    method: "POST",
    body: { imageBase64, fileName },
  });
}
