import { useRef, useState } from "react";
import {
  exportProjectsJson,
  importProjectsJson,
} from "../../services/projectService.js";

const IMAGE_URL_OR_PATH_RE =
  /^(https?:\/\/.+|(\.\/|\/)?[a-zA-Z0-9_\-./\s()%~]+\.(jpg|jpeg|png|webp|gif|svg))$/i;

function analyzeJsonPayload(parsed) {
  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.projects)
      ? parsed.projects
      : null;

  if (!list) {
    return {
      valid: false,
      error: 'Invalid JSON structure. Expected { "projects": [...] } or an array of project objects.',
      records: [],
      errors: [],
      duplicateIds: [],
    };
  }

  if (list.length === 0) {
    return {
      valid: false,
      error: "The JSON file contains 0 project records.",
      records: [],
      errors: [],
      duplicateIds: [],
    };
  }

  const seenIds = new Set();
  const duplicateIds = [];
  const errors = [];

  list.forEach((item, index) => {
    const row = index + 1;
    if (!item || typeof item !== "object") {
      errors.push(`Row #${row}: Not a valid JSON object.`);
      return;
    }
    if (!item.name || typeof item.name !== "string" || !item.name.trim()) {
      errors.push(`Row #${row}: Missing project name.`);
    }
    if (!item.category || typeof item.category !== "string" || !item.category.trim()) {
      errors.push(`Row #${row}: Missing project category.`);
    }
    if (!item.img || typeof item.img !== "string" || !IMAGE_URL_OR_PATH_RE.test(item.img.trim())) {
      errors.push(`Row #${row} (${item.name || "unnamed"}): Missing or invalid image URL/path.`);
    }
    if (item.id !== undefined && item.id !== null && item.id !== "") {
      const numId = Number(item.id);
      if (!Number.isInteger(numId) || numId <= 0) {
        errors.push(`Row #${row}: Invalid project ID "${item.id}".`);
      } else if (seenIds.has(numId)) {
        duplicateIds.push(numId);
        errors.push(`Row #${row}: Duplicate project ID #${numId}.`);
      } else {
        seenIds.add(numId);
      }
    }
  });

  return {
    valid: errors.length === 0,
    error: errors.length > 0 ? `Found ${errors.length} validation error(s).` : "",
    records: list,
    featuredCount: list.filter((item) => item?.featured === true).length,
    duplicateIds,
    errors,
  };
}

export default function JsonManager({ totalInDb, onDataChanged, notify }) {
  const fileRef = useRef(null);
  const [exporting, setExporting] = useState(false);

  const [fileName, setFileName] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [parseError, setParseError] = useState("");
  const [importMode, setImportMode] = useState("merge");
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [replaceConfirmed, setReplaceConfirmed] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportProjectsJson();
      notify("success", "Exported projects.json from MongoDB successfully.");
    } catch (err) {
      notify("error", err.message || "Export failed.");
    } finally {
      setExporting(false);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    setImportResult(null);
    setParseError("");
    setAnalysis(null);
    setReplaceConfirmed(false);

    if (!file) {
      setFileName("");
      return;
    }

    setFileName(file.name);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const report = analyzeJsonPayload(parsed);
      setAnalysis(report);
      if (!report.valid && report.error) {
        setParseError(report.error);
      }
    } catch {
      setParseError("Invalid JSON file syntax. Please select a valid .json file.");
    }
  };

  const handleExecuteImport = async () => {
    if (!analysis?.valid) return;
    if (importMode === "replace" && !replaceConfirmed) return;

    setImporting(true);
    setImportResult(null);
    try {
      const result = await importProjectsJson({
        projects: analysis.records,
        mode: importMode,
        confirmReplace: importMode === "replace" ? true : false,
      });
      setImportResult(result);
      setConfirmModalOpen(false);
      notify("success", result.message || "Import completed successfully.");
      await onDataChanged();
    } catch (err) {
      const details = err.data?.validationErrors?.length
        ? ` (${err.data.validationErrors[0]})`
        : "";
      notify("error", `${err.message || "Import failed."}${details}`);
      setImportResult({
        error: err.message,
        validationErrors: err.data?.validationErrors || [],
      });
      setConfirmModalOpen(false);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div style={{ display: "grid", gap: 22 }}>
      {/* Export Card */}
      <section className="admin-panel">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 700, color: "#0B1220", marginBottom: 4 }}>
              Export Projects JSON
            </h2>
            <p style={{ fontSize: 13.5, color: "#64748B", lineHeight: 1.5 }}>
              Download all <strong>{totalInDb}</strong> live project records from MongoDB as{" "}
              <code>projects.json</code>, preserving IDs, categories, image paths, and featured flags.
            </p>
          </div>
          <button
            type="button"
            className="admin-btn admin-btn-navy"
            onClick={handleExport}
            disabled={exporting}
          >
            {exporting ? "Preparing Download…" : "Download projects.json"}
          </button>
        </div>
      </section>

      {/* Import Card */}
      <section className="admin-panel">
        <h2 style={{ fontSize: 18, fontWeight: 700, color: "#0B1220", marginBottom: 6 }}>
          Import Projects JSON
        </h2>
        <p style={{ fontSize: 13.5, color: "#64748B", marginBottom: 18, lineHeight: 1.5 }}>
          Select a <code>projects.json</code> file to validate its schema, detect duplicate IDs, and either merge new records or replace the current MongoDB dataset.
        </p>

        <div
          style={{
            border: "1.5px dashed #CBD5E1",
            borderRadius: 12,
            padding: 20,
            background: "#F8FAFC",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
            flexWrap: "wrap",
            marginBottom: 18,
          }}
        >
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: "#0B1220" }}>
              {fileName ? `Selected file: ${fileName}` : "No JSON file selected"}
            </div>
            <div style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}>
              Expected format: <code>{`{ "projects": [ { "id": 1, "name": "...", "category": "...", "img": "..." } ] }`}</code>
            </div>
          </div>
          <div>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              style={{ display: "none" }}
            />
            <button
              type="button"
              className="admin-btn admin-btn-secondary"
              onClick={() => fileRef.current?.click()}
            >
              Choose JSON File
            </button>
          </div>
        </div>

        {parseError && (
          <div
            style={{
              background: "#FEF2F2",
              border: "1px solid #FECACA",
              color: "#B91C1C",
              padding: "12px 14px",
              borderRadius: 10,
              fontSize: 13,
              marginBottom: 16,
            }}
          >
            <strong>Validation Error:</strong> {parseError}
            {analysis?.errors?.length > 0 && (
              <ul style={{ marginTop: 8, paddingLeft: 18 }}>
                {analysis.errors.slice(0, 10).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {analysis?.valid && (
          <div
            style={{
              background: "#F0FDF4",
              border: "1px solid #BBF7D0",
              borderRadius: 12,
              padding: 16,
              marginBottom: 18,
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 700, color: "#166534", marginBottom: 8 }}>
              JSON Validated Successfully
            </div>
            <div style={{ display: "flex", gap: 20, flexWrap: "wrap", fontSize: 13, color: "#15803D" }}>
              <span>
                Records to import: <strong>{analysis.records.length}</strong>
              </span>
              <span>
                Featured records: <strong>{analysis.featuredCount}</strong>
              </span>
              <span>
                Duplicate IDs inside file: <strong>{analysis.duplicateIds.length}</strong>
              </span>
            </div>

            <div style={{ marginTop: 16, display: "grid", gap: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#0B1220" }}>
                Choose Import Mode:
              </div>
              <label
                style={{
                  display: "flex",
                  gap: 10,
                  alignItems: "flex-start",
                  padding: "10px 12px",
                  borderRadius: 9,
                  background: "#FFFFFF",
                  border: `1.5px solid ${importMode === "merge" ? "#2563EB" : "#E2E8F0"}`,
                  cursor: "pointer",
                }}
              >
                <input
                  type="radio"
                  name="importMode"
                  checked={importMode === "merge"}
                  onChange={() => {
                    setImportMode("merge");
                    setReplaceConfirmed(false);
                  }}
                  style={{ marginTop: 3 }}
                />
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: "#0B1220" }}>
                    Merge (Recommended)
                  </div>
                  <div style={{ fontSize: 12, color: "#64748B" }}>
                    Adds new projects without deleting existing MongoDB records. Duplicates are skipped automatically.
                  </div>
                </div>
              </label>

              <label
                style={{
                  display: "flex",
                  gap: 10,
                  alignItems: "flex-start",
                  padding: "10px 12px",
                  borderRadius: 9,
                  background: "#FFFFFF",
                  border: `1.5px solid ${importMode === "replace" ? "#DC2626" : "#E2E8F0"}`,
                  cursor: "pointer",
                }}
              >
                <input
                  type="radio"
                  name="importMode"
                  checked={importMode === "replace"}
                  onChange={() => {
                    setImportMode("replace");
                    setReplaceConfirmed(false);
                  }}
                  style={{ marginTop: 3 }}
                />
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: "#B91C1C" }}>
                    Replace Entire Dataset
                  </div>
                  <div style={{ fontSize: 12, color: "#64748B" }}>
                    Deletes all existing projects in MongoDB and replaces them with the records in this JSON file.
                  </div>
                </div>
              </label>
            </div>

            <div style={{ marginTop: 16, display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                className={`admin-btn ${importMode === "replace" ? "admin-btn-danger" : "admin-btn-primary"}`}
                onClick={() => setConfirmModalOpen(true)}
              >
                Review &amp; Import ({analysis.records.length} Records)
              </button>
            </div>
          </div>
        )}

        {importResult && (
          <div
            style={{
              background: importResult.error ? "#FEF2F2" : "#EFF6FF",
              border: `1px solid ${importResult.error ? "#FECACA" : "#BFDBFE"}`,
              color: importResult.error ? "#B91C1C" : "#1E3A8A",
              padding: "14px 16px",
              borderRadius: 10,
              fontSize: 13,
            }}
          >
            {importResult.error ? (
              <div>
                <strong>Import Error:</strong> {importResult.error}
              </div>
            ) : (
              <div>
                <strong>Import Complete ({importResult.mode}):</strong>{" "}
                {importResult.imported} imported, {importResult.skippedDuplicates || 0} skipped duplicates. Total in database:{" "}
                <strong>{importResult.totalAfter}</strong>.
                {importResult.skippedItems?.length > 0 && (
                  <ul style={{ marginTop: 8, paddingLeft: 18 }}>
                    {importResult.skippedItems.slice(0, 8).map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Confirmation Modal */}
      {confirmModalOpen && analysis?.valid && (
        <div className="admin-modal-backdrop" onClick={() => !importing && setConfirmModalOpen(false)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="admin-modal-header">
              <h3 style={{ fontSize: 16, fontWeight: 700, color: "#0B1220" }}>
                Confirm JSON Import
              </h3>
              <button
                type="button"
                onClick={() => !importing && setConfirmModalOpen(false)}
                style={{ background: "none", border: "none", fontSize: 18, cursor: "pointer", color: "#64748B" }}
              >
                ✕
              </button>
            </div>
            <div className="admin-modal-body">
              <p style={{ fontSize: 13.5, color: "#334155", lineHeight: 1.6, marginBottom: 14 }}>
                You are about to import <strong>{analysis.records.length}</strong> project record(s) from{" "}
                <strong>{fileName}</strong> using{" "}
                <strong style={{ textTransform: "uppercase" }}>{importMode}</strong> mode.
              </p>

              {importMode === "replace" && (
                <div
                  style={{
                    background: "#FEF2F2",
                    border: "1px solid #FECACA",
                    borderRadius: 10,
                    padding: 12,
                    marginBottom: 14,
                    fontSize: 12.5,
                    color: "#991B1B",
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: 6 }}>
                    Warning: Destructive Action
                  </div>
                  <p style={{ marginBottom: 10 }}>
                    This will permanently remove all {totalInDb} existing projects in MongoDB before inserting the new dataset.
                  </p>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={replaceConfirmed}
                      onChange={(e) => setReplaceConfirmed(e.target.checked)}
                    />
                    I understand and confirm replacing the entire database
                  </label>
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button
                  type="button"
                  className="admin-btn admin-btn-secondary"
                  onClick={() => setConfirmModalOpen(false)}
                  disabled={importing}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={`admin-btn ${importMode === "replace" ? "admin-btn-danger" : "admin-btn-primary"}`}
                  onClick={handleExecuteImport}
                  disabled={importing || (importMode === "replace" && !replaceConfirmed)}
                >
                  {importing ? "Importing…" : "Confirm & Import"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
