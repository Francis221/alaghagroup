import { apiRequest, clearSessionToken, setSessionToken } from "./api.js";

export async function loginAdmin(email, password) {
  const data = await apiRequest("/api/auth/login", {
    method: "POST",
    body: { email, password },
  });
  if (data?.token) {
    setSessionToken(data.token);
  }
  return data;
}

export async function logoutAdmin() {
  try {
    return await apiRequest("/api/auth/logout", {
      method: "POST",
    });
  } finally {
    clearSessionToken();
  }
}

export async function getAdminSession() {
  return apiRequest("/api/auth/me", {
    method: "GET",
  });
}
