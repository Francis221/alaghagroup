import mongoose from "mongoose";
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

  const normalizedMime =
    match[1].toLowerCase() === "image/jpg"
      ? "image/jpeg"
      : match[1].toLowerCase();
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
