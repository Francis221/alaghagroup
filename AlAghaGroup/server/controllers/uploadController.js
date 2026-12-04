import crypto from "crypto";
import mongoose from "mongoose";
import { loadEnv } from "../config/env.js";
import { connectDB } from "../config/db.js";
import ProjectImage from "../models/ProjectImage.js";
import { requireAdmin } from "../middleware/auth.js";
import { readJsonBody, sendJson } from "../utils/http.js";

const ALLOWED_DATA_URL_RE =
  /^data:(image\/(?:png|jpeg|jpg|webp|gif|svg\+xml));base64,([A-Za-z0-9+/=\s]+)$/i;

const MIME_TO_EXT = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
};

const MAX_DECODED_BYTES = 3.5 * 1024 * 1024;

async function uploadToCloudinary(imageBase64, cloudName, apiKey, apiSecret, folder) {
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
    const err = new Error(
      result?.error?.message || "Failed to upload image to Cloudinary."
    );
    err.statusCode = 502;
    throw err;
  }

  return {
    url: result.secure_url,
    publicId: result.public_id,
    storage: "cloudinary",
  };
}

export async function uploadImage(req, res) {
  const admin = requireAdmin(req);
  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "Method not allowed. Use POST." });
  }

  const body = await readJsonBody(req, 5 * 1024 * 1024);
  const imageBase64 =
    typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
  const rawFileName =
    typeof body.fileName === "string" ? body.fileName.trim() : "project-image";

  const match = imageBase64.match(ALLOWED_DATA_URL_RE);
  if (!match) {
    return sendJson(res, 400, {
      error:
        "Invalid image format. Supported formats: PNG, JPG, JPEG, WEBP, GIF, SVG.",
    });
  }

  const normalizedMime = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  const base64Payload = match[2].replace(/\s+/g, "");
  const buffer = Buffer.from(base64Payload, "base64");

  if (!buffer.length) {
    return sendJson(res, 400, { error: "Uploaded image file is empty." });
  }
  if (buffer.length > MAX_DECODED_BYTES) {
    return sendJson(res, 413, {
      error: "Image file is too large (maximum 3.5 MB after encoding).",
    });
  }

  loadEnv();
  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET || "").trim();
  const folder = (
    process.env.CLOUDINARY_UPLOAD_FOLDER || "alaghagroup/projects"
  ).trim();

  if (cloudName && apiKey && apiSecret && body.storage !== "mongodb") {
    const cloudResult = await uploadToCloudinary(
      imageBase64,
      cloudName,
      apiKey,
      apiSecret,
      folder
    );
    return sendJson(res, 200, cloudResult);
  }

  await connectDB();
  const saved = await ProjectImage.create({
    fileName: rawFileName.slice(0, 255) || "project-image",
    contentType: normalizedMime,
    data: buffer,
    size: buffer.length,
    uploadedBy: admin.email || "admin",
  });

  const ext = MIME_TO_EXT[normalizedMime] || "jpg";
  return sendJson(res, 200, {
    url: `/api/images/${saved._id}.${ext}`,
    id: String(saved._id),
    storage: "mongodb",
    size: buffer.length,
    contentType: normalizedMime,
  });
}

export async function getUploadedImage(req, res, idParam) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return sendJson(res, 405, { error: "Method not allowed. Use GET." });
  }

  const raw = String(idParam || "").trim();
  const cleanId = raw.replace(/\.(jpg|jpeg|png|webp|gif|svg)$/i, "");

  if (!mongoose.Types.ObjectId.isValid(cleanId)) {
    return sendJson(res, 404, { error: "Image not found." });
  }

  await connectDB();
  const doc = await ProjectImage.findById(cleanId).lean();
  if (!doc || !doc.data) {
    return sendJson(res, 404, { error: "Image not found." });
  }

  const imgBuffer = Buffer.isBuffer(doc.data)
    ? doc.data
    : Buffer.from(doc.data.buffer || doc.data);

  res.statusCode = 200;
  res.setHeader("Content-Type", doc.contentType || "application/octet-stream");
  res.setHeader("Content-Length", String(imgBuffer.length));
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  if (doc.contentType === "image/svg+xml") {
    res.setHeader("Content-Security-Policy", "sandbox; default-src 'none'");
  }

  if (req.method === "HEAD") {
    res.end();
    return;
  }

  res.end(imgBuffer);
}
