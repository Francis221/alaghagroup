import { apiRequest } from "./api.js";

export async function loginAdmin(email, password) {
  return apiRequest("/api/auth/login", {
    method: "POST",
    body: { email, password },
  });
}

export async function logoutAdmin() {
  return apiRequest("/api/auth/logout", {
    method: "POST",
  });
}

export async function getAdminSession() {
  return apiRequest("/api/auth/me", {
    method: "GET",
  });
}
