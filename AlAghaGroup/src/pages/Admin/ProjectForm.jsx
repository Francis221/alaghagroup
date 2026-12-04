import { useRef, useState } from "react";
import { CATEGORIES, resolveProjectImage } from "../../constants";
import {
  isValidProjectImage,
  uploadProjectImage,
} from "../../services/projectService.js";

const BASE_CATEGORIES = CATEGORIES.filter((c) => c !== "All");

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/svg+xml",
]);

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

async function prepareUploadDataUrl(file) {
  const dataUrl = await readFileAsDataUrl(file);
  if (typeof dataUrl !== "string") {
    throw new Error("Failed to read image data.");
  }

  const isCompressibleRaster =
    file.type === "image/jpeg" ||
    file.type === "image/jpg" ||
    file.type === "image/png" ||
    file.type === "image/webp";

  // Keep JSON payload comfortably under Vercel's 4.5 MB limit while storing in MongoDB
  if (!isCompressibleRaster || dataUrl.length <= 2_600_000) {
    if (dataUrl.length > 4_000_000) {
      throw new Error("Image file is too large to upload (max 3 MB for GIF/SVG).");
    }
    return dataUrl;
  }

  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const maxDim = 1800;
      const scale = Math.min(1, maxDim / Math.max(image.width || 1, image.height || 1));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas compression is unavailable."));
        return;
      }
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

      const outputMime = file.type === "image/png" ? "image/webp" : "image/jpeg";
      let compressed = canvas.toDataURL(outputMime, 0.85);
      if (compressed.length > 3_600_000) {
        compressed = canvas.toDataURL("image/jpeg", 0.72);
      }
      if (compressed.length > 4_000_000) {
        reject(new Error("Compressed image still exceeds upload size limit. Please choose a smaller image."));
        return;
      }
      resolve(compressed);
    };
    image.onerror = () => reject(new Error("Failed to process image for upload."));
    image.src = dataUrl;
  });
}

export default function ProjectForm({
  initialProject = null,
  availableCategories = [],
  onSubmit,
  onCancel,
  submitLabel = "Save Project",
}) {
  const categoryOptions = Array.from(
    new Set([...BASE_CATEGORIES, ...availableCategories].filter(Boolean))
  );

  const initialCat = initialProject?.category || categoryOptions[0] || "";
  const isCustomInit = Boolean(initialCat && !categoryOptions.includes(initialCat));

  const [name, setName] = useState(initialProject?.name || "");
  const [categorySelect, setCategorySelect] = useState(
    isCustomInit ? "__custom__" : initialCat
  );
  const [customCategory, setCustomCategory] = useState(
    isCustomInit ? initialCat : ""
  );
  const [img, setImg] = useState(initialProject?.img || "");
  const [featured, setFeatured] = useState(Boolean(initialProject?.featured));

  const [previewError, setPreviewError] = useState(false);
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef(null);

  const effectiveCategory =
    categorySelect === "__custom__" ? customCategory.trim() : categorySelect;

  const trimmedImg = img.trim();
  const isValidImgFormat = trimmedImg ? isValidProjectImage(trimmedImg) : false;
  const resolvedPreviewUrl = trimmedImg ? resolveProjectImage(trimmedImg) : "";

  const handleReset = () => {
    const cat = initialProject?.category || categoryOptions[0] || "";
    const custom = Boolean(cat && !categoryOptions.includes(cat));
    setName(initialProject?.name || "");
    setCategorySelect(custom ? "__custom__" : cat);
    setCustomCategory(custom ? cat : "");
    setImg(initialProject?.img || "");
    setFeatured(Boolean(initialProject?.featured));
    setPreviewError(false);
    setPreviewLoaded(false);
    setFormError("");
    setUploadNotice("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError("");
    setUploadNotice("");

    const hasValidExt = /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(file.name || "");
    if (!ALLOWED_IMAGE_TYPES.has(file.type) && !hasValidExt) {
      setFormError(
        "Unsupported file format. Please upload JPG, PNG, WEBP, GIF, or SVG."
      );
      return;
    }

    if (file.size > 12 * 1024 * 1024) {
      setFormError("Image file size must be 12 MB or smaller.");
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await prepareUploadDataUrl(file);
      const result = await uploadProjectImage(dataUrl, file.name);
      if (result?.url) {
        setImg(result.url);
        setPreviewError(false);
        setPreviewLoaded(false);
        setUploadNotice(
          result.storage === "cloudinary"
            ? "Image uploaded to cloud storage successfully."
            : "Image uploaded and stored in MongoDB successfully."
        );
      }
    } catch (err) {
      setFormError(
        err.message ||
          "Image upload failed. You can paste a direct image URL instead."
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!name.trim()) {
      setFormError("Project name is required.");
      return;
    }
    if (!effectiveCategory) {
      setFormError("Project category is required.");
      return;
    }
    if (!trimmedImg) {
      setFormError("Project image URL or path is required.");
      return;
    }
    if (!isValidImgFormat) {
      setFormError(
        "Invalid image format. Use an https:// image URL or a valid image path (.jpg, .jpeg, .png, .webp, .gif, .svg)."
      );
      return;
    }
    if (previewError) {
      setFormError(
        "The image preview failed to load. Please provide a valid, accessible image URL."
      );
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        name: name.trim(),
        category: effectiveCategory,
        img: trimmedImg,
        featured,
      });
    } catch (err) {
      setFormError(err.message || "Failed to save project.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      {formError && (
        <div
          role="alert"
          style={{
            background: "#FEF2F2",
            border: "1px solid #FECACA",
            color: "#B91C1C",
            padding: "10px 12px",
            borderRadius: 9,
            fontSize: 13,
            marginBottom: 16,
            fontWeight: 500,
          }}
        >
          {formError}
        </div>
      )}

      <div className="admin-field">
        <label className="admin-label" htmlFor="pf-name">
          Project Name *
        </label>
        <input
          id="pf-name"
          type="text"
          className="admin-input"
          placeholder="e.g. Nobu Hotel & Residence"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={saving}
          required
        />
      </div>

      <div className="admin-field">
        <label className="admin-label" htmlFor="pf-category">
          Project Category *
        </label>
        <select
          id="pf-category"
          className="admin-select"
          value={categorySelect}
          onChange={(e) => setCategorySelect(e.target.value)}
          disabled={saving}
        >
          {categoryOptions.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
          <option value="__custom__">+ Custom Category</option>
        </select>

        {categorySelect === "__custom__" && (
          <input
            type="text"
            className="admin-input"
            style={{ marginTop: 10 }}
            placeholder="Enter custom category name"
            value={customCategory}
            onChange={(e) => setCustomCategory(e.target.value)}
            disabled={saving}
            required
          />
        )}
      </div>

      <div className="admin-field">
        <label className="admin-label" htmlFor="pf-img">
          Project Image URL or Path *
        </label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input
            id="pf-img"
            type="text"
            className="admin-input"
            style={{ flex: 1, minWidth: 220 }}
            placeholder="https://... or ./projectimg/example.jpg"
            value={img}
            onChange={(e) => {
              setImg(e.target.value);
              setPreviewError(false);
              setPreviewLoaded(false);
              setUploadNotice("");
            }}
            disabled={saving || uploading}
            required
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/jpg,image/webp,image/gif,image/svg+xml"
            onChange={handleFileUpload}
            style={{ display: "none" }}
          />
          <button
            type="button"
            className="admin-btn admin-btn-secondary"
            onClick={() => fileInputRef.current?.click()}
            disabled={saving || uploading}
          >
            {uploading ? "Uploading…" : "Upload Image"}
          </button>
        </div>
        <div style={{ fontSize: 11.5, color: "#64748B", marginTop: 6 }}>
          Upload stores images directly in MongoDB (or Cloudinary if configured), or paste any direct HTTPS image URL / path.
        </div>
        {uploadNotice && (
          <div style={{ fontSize: 12, color: "#059669", marginTop: 6, fontWeight: 600 }}>
            {uploadNotice}
          </div>
        )}
      </div>

      {/* Live Image Preview */}
      <div className="admin-field">
        <div className="admin-label">Image Preview</div>
        <div
          style={{
            border: `1.5px dashed ${previewError ? "#EF4444" : "#CBD5E1"}`,
            borderRadius: 12,
            background: "#F8FAFC",
            height: 200,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
            position: "relative",
          }}
        >
          {!trimmedImg ? (
            <span style={{ fontSize: 13, color: "#94A3B8" }}>
              Enter an image URL or upload an image to preview
            </span>
          ) : !isValidImgFormat ? (
            <span style={{ fontSize: 13, color: "#DC2626", padding: 16, textAlign: "center" }}>
              Invalid image URL or file extension format.
            </span>
          ) : (
            <>
              <img
                src={resolvedPreviewUrl}
                alt="Preview"
                onLoad={() => {
                  setPreviewLoaded(true);
                  setPreviewError(false);
                }}
                onError={() => {
                  setPreviewError(true);
                  setPreviewLoaded(false);
                }}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  display: previewError ? "none" : "block",
                }}
              />
              {previewError && (
                <div style={{ padding: 18, textAlign: "center", color: "#DC2626", fontSize: 13 }}>
                  <strong>Image failed to load.</strong>
                  <div style={{ marginTop: 4, fontSize: 12 }}>
                    Check that the URL is publicly accessible and points directly to an image file.
                  </div>
                </div>
              )}
              {!previewLoaded && !previewError && (
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: "rgba(248, 250, 252, 0.8)",
                    fontSize: 12.5,
                    color: "#64748B",
                  }}
                >
                  Loading preview…
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Featured Toggle */}
      <div className="admin-field" style={{ marginTop: 18 }}>
        <label
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "12px 14px",
            borderRadius: 10,
            border: "1.5px solid #E2E8F0",
            background: featured ? "#EFF6FF" : "#F8FAFC",
            cursor: "pointer",
          }}
        >
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: "#0B1220" }}>
              Featured Project
            </div>
            <div style={{ fontSize: 12, color: "#64748B" }}>
              Highlight this project with a Featured badge and priority placement
            </div>
          </div>
          <input
            type="checkbox"
            checked={featured}
            onChange={(e) => setFeatured(e.target.checked)}
            disabled={saving}
            style={{ width: 18, height: 18, accentColor: "#2563EB", cursor: "pointer" }}
          />
        </label>
      </div>

      {/* Action Buttons */}
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          gap: 10,
          marginTop: 22,
          flexWrap: "wrap",
        }}
      >
        <button
          type="button"
          className="admin-btn admin-btn-secondary"
          onClick={handleReset}
          disabled={saving || uploading}
        >
          Reset Form
        </button>
        {onCancel && (
          <button
            type="button"
            className="admin-btn admin-btn-secondary"
            onClick={onCancel}
            disabled={saving || uploading}
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          className="admin-btn admin-btn-primary"
          disabled={saving || uploading}
        >
          {saving ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
