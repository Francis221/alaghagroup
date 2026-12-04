import crypto from "crypto";
import { loadEnv } from "../config/env.js";
import { requireAdmin } from "../middleware/auth.js";
import { readJsonBody, sendJson } from "../utils/http.js";

const ALLOWED_DATA_URL_RE =
  /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,([A-Za-z0-9+/=]+)$/i;

export async function uploadImage(req, res) {
  requireAdmin(req);
  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "Method not allowed. Use POST." });
  }

  loadEnv();
  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET || "").trim();
  const folder = (
    process.env.CLOUDINARY_UPLOAD_FOLDER || "alaghagroup/projects"
  ).trim();

  if (!cloudName || !apiKey || !apiSecret) {
    return sendJson(res, 501, {
      error:
        "Image upload storage is not configured. Please paste an image URL, or set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in your environment variables.",
    });
  }

  const body = await readJsonBody(req, 6 * 1024 * 1024);
  const imageBase64 =
    typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";

  if (!ALLOWED_DATA_URL_RE.test(imageBase64)) {
    return sendJson(res, 400, {
      error:
        "Invalid image format. Supported formats: PNG, JPG, JPEG, WEBP, GIF, SVG.",
    });
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signatureBase = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto
    .createHash("sha1")
    .update(signatureBase)
    .digest("hex");

  const formData = new FormData();
  formData.append("file", imageBase64);
  formData.append("api_key", apiKey);
  formData.append("timestamp", String(timestamp));
  formData.append("folder", folder);
  formData.append("signature", signature);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    {
      method: "POST",
      body: formData,
    }
  );

  const result = await response.json();
  if (!response.ok || !result.secure_url) {
    return sendJson(res, 502, {
      error: result?.error?.message || "Failed to upload image to Cloudinary.",
    });
  }

  return sendJson(res, 200, {
    url: result.secure_url,
    publicId: result.public_id,
  });
}
