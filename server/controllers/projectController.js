import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import Project, { formatProject } from "../models/Project.js";
import { requireAdmin } from "../middleware/auth.js";
import {
  getQuery,
  isValidImageInput,
  readJsonBody,
  sendJson,
} from "../utils/http.js";

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildDuplicateNameQuery(name, category, excludeMongoId = null) {
  const query = {
    name: { $regex: `^${escapeRegex(name.trim())}$`, $options: "i" },
    category: { $regex: `^${escapeRegex(category.trim())}$`, $options: "i" },
  };
  if (excludeMongoId) {
    query._id = { $ne: excludeMongoId };
  }
  return query;
}

async function findProjectByIdentifier(identifier) {
  const raw = String(identifier || "").trim();
  if (!raw) return null;

  if (/^\d+$/.test(raw)) {
    const byNumericId = await Project.findOne({ id: Number(raw) });
    if (byNumericId) return byNumericId;
  }

  if (mongoose.Types.ObjectId.isValid(raw)) {
    return Project.findById(raw);
  }

  return null;
}

async function getNextProjectId() {
  const latest = await Project.findOne({}, { id: 1 })
    .sort({ id: -1 })
    .lean();
  return latest && typeof latest.id === "number" ? latest.id + 1 : 1;
}

export async function listProjects(req, res) {
  await connectDB();

  const query = getQuery(req);
  const filter = {};

  if (query.category && query.category !== "All") {
    filter.category = query.category.trim();
  }

  if (query.featured === "true") {
    filter.featured = true;
  } else if (query.featured === "false") {
    filter.featured = false;
  }

  if (query.search && query.search.trim()) {
    const q = escapeRegex(query.search.trim());
    filter.$or = [
      { name: { $regex: q, $options: "i" } },
      { category: { $regex: q, $options: "i" } },
    ];
  }

  let sortOption = { featured: -1, id: 1 };
  switch (query.sort) {
    case "name":
    case "name_asc":
      sortOption = { name: 1, id: 1 };
      break;
    case "name_desc":
      sortOption = { name: -1, id: 1 };
      break;
    case "newest":
      sortOption = { createdAt: -1, id: -1 };
      break;
    case "oldest":
      sortOption = { createdAt: 1, id: 1 };
      break;
    case "updated":
      sortOption = { updatedAt: -1, id: -1 };
      break;
    case "id":
      sortOption = { id: 1 };
      break;
    case "id_desc":
      sortOption = { id: -1 };
      break;
    default:
      sortOption = { featured: -1, id: 1 };
      break;
  }

  const page = query.page ? Math.max(1, parseInt(query.page, 10) || 1) : null;
  const limit = query.limit
    ? Math.min(200, Math.max(1, parseInt(query.limit, 10) || 20))
    : null;

  const total = await Project.countDocuments(filter);

  let dbQuery = Project.find(filter).sort(sortOption);
  if (page && limit) {
    dbQuery = dbQuery.skip((page - 1) * limit).limit(limit);
  }

  const docs = await dbQuery.lean();
  const projects = docs.map(formatProject);

  const responsePayload = {
    projects,
    total,
  };

  if (page && limit) {
    responsePayload.page = page;
    responsePayload.limit = limit;
    responsePayload.totalPages = Math.max(1, Math.ceil(total / limit));
  }

  return sendJson(res, 200, responsePayload, { "Cache-Control": "no-store" });
}

export async function getProjectById(req, res, idParam) {
  await connectDB();
  const doc = await findProjectByIdentifier(idParam);
  if (!doc) {
    return sendJson(res, 404, { error: "Project not found." });
  }
  return sendJson(
    res,
    200,
    { project: formatProject(doc) },
    { "Cache-Control": "no-store" }
  );
}

export async function createProject(req, res) {
  requireAdmin(req);
  await connectDB();

  const body = await readJsonBody(req);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const category =
    typeof body.category === "string" ? body.category.trim() : "";
  const img = typeof body.img === "string" ? body.img.trim() : "";
  const featured = Boolean(body.featured);

  if (!name) {
    return sendJson(res, 400, { error: "Project name is required." });
  }
  if (!category) {
    return sendJson(res, 400, { error: "Project category is required." });
  }
  if (!img || !isValidImageInput(img)) {
    return sendJson(res, 400, {
      error:
        "Valid project image URL or path is required (.jpg, .jpeg, .png, .webp, .gif, .svg or https:// URL).",
    });
  }

  const duplicate = await Project.findOne(
    buildDuplicateNameQuery(name, category)
  ).lean();
  if (duplicate) {
    return sendJson(res, 409, {
      error: `A project named "${duplicate.name}" already exists in "${duplicate.category}" (ID #${duplicate.id}).`,
    });
  }

  let created = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const nextId = await getNextProjectId();
    try {
      created = await Project.create({
        id: nextId,
        name,
        category,
        img,
        featured,
      });
      break;
    } catch (err) {
      if (err.code === 11000 && attempt < 2) {
        continue;
      }
      throw err;
    }
  }

  return sendJson(res, 201, {
    project: formatProject(created),
    message: "Project created successfully.",
  });
}

export async function updateProject(req, res, idParam) {
  requireAdmin(req);
  await connectDB();

  const existing = await findProjectByIdentifier(idParam);
  if (!existing) {
    return sendJson(res, 404, { error: "Project not found." });
  }

  const body = await readJsonBody(req);
  const name =
    body.name !== undefined
      ? typeof body.name === "string"
        ? body.name.trim()
        : ""
      : existing.name;
  const category =
    body.category !== undefined
      ? typeof body.category === "string"
        ? body.category.trim()
        : ""
      : existing.category;
  const img =
    body.img !== undefined
      ? typeof body.img === "string"
        ? body.img.trim()
        : ""
      : existing.img;
  const featured =
    body.featured !== undefined ? Boolean(body.featured) : existing.featured;

  if (!name) {
    return sendJson(res, 400, { error: "Project name cannot be empty." });
  }
  if (!category) {
    return sendJson(res, 400, { error: "Project category cannot be empty." });
  }
  if (!img || !isValidImageInput(img)) {
    return sendJson(res, 400, {
      error:
        "Valid project image URL or path is required (.jpg, .jpeg, .png, .webp, .gif, .svg or https:// URL).",
    });
  }

  const duplicate = await Project.findOne(
    buildDuplicateNameQuery(name, category, existing._id)
  ).lean();
  if (duplicate) {
    return sendJson(res, 409, {
      error: `Another project named "${duplicate.name}" already exists in "${duplicate.category}" (ID #${duplicate.id}).`,
    });
  }

  existing.name = name;
  existing.category = category;
  existing.img = img;
  existing.featured = featured;
  await existing.save();

  return sendJson(res, 200, {
    project: formatProject(existing),
    message: "Project updated successfully.",
  });
}

export async function deleteProject(req, res, idParam) {
  requireAdmin(req);
  await connectDB();

  const existing = await findProjectByIdentifier(idParam);
  if (!existing) {
    return sendJson(res, 404, { error: "Project not found." });
  }

  const deletedSnapshot = formatProject(existing);
  await Project.deleteOne({ _id: existing._id });

  return sendJson(res, 200, {
    deleted: deletedSnapshot,
    message: "Project deleted successfully.",
  });
}

export async function exportProjects(req, res) {
  requireAdmin(req);
  if (req.method !== "GET") {
    return sendJson(res, 405, { error: "Method not allowed. Use GET." });
  }

  await connectDB();
  const docs = await Project.find({}).sort({ id: 1 }).lean();

  const projects = docs.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    img: p.img,
    featured: Boolean(p.featured),
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  }));

  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="projects.json"');
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify({ projects }, null, 2) + "\n");
}

function validateImportPayload(rawBody) {
  const list = Array.isArray(rawBody)
    ? rawBody
    : Array.isArray(rawBody?.projects)
      ? rawBody.projects
      : null;

  if (!list || list.length === 0) {
    return {
      ok: false,
      error:
        'Invalid JSON structure. Expected an object with a non-empty "projects" array.',
      validationErrors: [],
    };
  }

  const validationErrors = [];
  const seenIds = new Set();
  const normalized = [];

  list.forEach((item, index) => {
    const rowNum = index + 1;
    if (!item || typeof item !== "object") {
      validationErrors.push(`Record #${rowNum}: Invalid project object.`);
      return;
    }

    const name = typeof item.name === "string" ? item.name.trim() : "";
    const category =
      typeof item.category === "string" ? item.category.trim() : "";
    const img = typeof item.img === "string" ? item.img.trim() : "";
    const featured = Boolean(item.featured);

    if (!name) {
      validationErrors.push(`Record #${rowNum}: Missing project name.`);
    }
    if (!category) {
      validationErrors.push(`Record #${rowNum}: Missing project category.`);
    }
    if (!img || !isValidImageInput(img)) {
      validationErrors.push(
        `Record #${rowNum} (${name || "unnamed"}): Invalid or missing image URL/path.`
      );
    }

    let id = null;
    if (item.id !== undefined && item.id !== null && item.id !== "") {
      const parsedId = Number(item.id);
      if (!Number.isInteger(parsedId) || parsedId <= 0) {
        validationErrors.push(
          `Record #${rowNum}: ID must be a positive integer (got "${item.id}").`
        );
      } else if (seenIds.has(parsedId)) {
        validationErrors.push(
          `Record #${rowNum}: Duplicate project ID ${parsedId} in JSON file.`
        );
      } else {
        seenIds.add(parsedId);
        id = parsedId;
      }
    }

    normalized.push({
      id,
      name,
      category,
      img,
      featured,
    });
  });

  if (validationErrors.length > 0) {
    return {
      ok: false,
      error: `Validation failed for ${validationErrors.length} item(s).`,
      validationErrors: validationErrors.slice(0, 25),
    };
  }

  return { ok: true, items: normalized };
}

export async function importProjects(req, res) {
  requireAdmin(req);
  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "Method not allowed. Use POST." });
  }

  const body = await readJsonBody(req);
  const mode = body.mode === "replace" ? "replace" : "merge";

  if (mode === "replace" && body.confirmReplace !== true) {
    return sendJson(res, 400, {
      error:
        "Replace mode requires explicit confirmation (confirmReplace: true).",
    });
  }

  const validation = validateImportPayload(body);
  if (!validation.ok) {
    return sendJson(res, 400, {
      error: validation.error,
      validationErrors: validation.validationErrors,
    });
  }

  await connectDB();
  const items = validation.items;

  if (mode === "replace") {
    let nextAutoId =
      items.reduce((max, item) => (item.id && item.id > max ? item.id : max), 0) +
      1;
    const docsToInsert = items.map((item) => ({
      id: item.id || nextAutoId++,
      name: item.name,
      category: item.category,
      img: item.img,
      featured: item.featured,
    }));

    await Project.deleteMany({});
    await Project.insertMany(docsToInsert, { ordered: true });
    const totalAfter = await Project.countDocuments({});

    return sendJson(res, 200, {
      mode: "replace",
      imported: docsToInsert.length,
      skippedDuplicates: 0,
      skippedItems: [],
      totalAfter,
      message: `Replaced dataset with ${docsToInsert.length} projects.`,
    });
  }

  // Merge mode: add new projects without deleting existing records
  const existingDocs = await Project.find(
    {},
    { id: 1, name: 1, category: 1 }
  ).lean();
  const existingIds = new Set(existingDocs.map((d) => d.id));
  const existingSignatures = new Set(
    existingDocs.map(
      (d) =>
        `${String(d.name || "").trim().toLowerCase()}||${String(d.category || "").trim().toLowerCase()}`
    )
  );

  let maxId = existingDocs.reduce(
    (max, d) => (typeof d.id === "number" && d.id > max ? d.id : max),
    0
  );

  const toInsert = [];
  const skippedItems = [];

  for (const item of items) {
    const signature = `${item.name.toLowerCase()}||${item.category.toLowerCase()}`;

    if (item.id !== null && existingIds.has(item.id)) {
      skippedItems.push(`ID #${item.id} (${item.name}) already exists`);
      continue;
    }

    if (existingSignatures.has(signature)) {
      skippedItems.push(`"${item.name}" in "${item.category}" already exists`);
      continue;
    }

    const assignedId = item.id !== null ? item.id : ++maxId;
    if (assignedId > maxId) maxId = assignedId;
    existingIds.add(assignedId);
    existingSignatures.add(signature);

    toInsert.push({
      id: assignedId,
      name: item.name,
      category: item.category,
      img: item.img,
      featured: item.featured,
    });
  }

  if (toInsert.length > 0) {
    await Project.insertMany(toInsert, { ordered: true });
  }

  const totalAfter = await Project.countDocuments({});

  return sendJson(res, 200, {
    mode: "merge",
    imported: toInsert.length,
    skippedDuplicates: skippedItems.length,
    skippedItems: skippedItems.slice(0, 25),
    totalAfter,
    message: `Imported ${toInsert.length} new project(s); skipped ${skippedItems.length} duplicate(s).`,
  });
}
