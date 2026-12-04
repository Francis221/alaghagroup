import fs from "fs";
import path from "path";
import { loadEnv, getRootDir } from "../config/env.js";
import { connectDB } from "../config/db.js";
import Project from "../models/Project.js";

async function runSeed() {
  loadEnv();
  const rootDir = getRootDir();
  const jsonPath = path.join(rootDir, "AlAghaGroup", "public", "projects.json");

  if (!fs.existsSync(jsonPath)) {
    throw new Error(`projects.json not found at ${jsonPath}`);
  }

  const raw = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  const projects = Array.isArray(raw?.projects) ? raw.projects : [];

  if (projects.length === 0) {
    throw new Error("projects.json contains no projects.");
  }

  const seenIds = new Set();
  for (const p of projects) {
    if (!p.id || !p.name || !p.category || !p.img) {
      throw new Error(`Invalid project record: ${JSON.stringify(p)}`);
    }
    if (seenIds.has(p.id)) {
      throw new Error(`Duplicate ID found in projects.json: ${p.id}`);
    }
    seenIds.add(p.id);
  }

  const mongoose = await connectDB();
  const replaceMode = process.argv.includes("--replace");

  if (replaceMode) {
    await Project.deleteMany({});
    const docs = projects.map((p) => ({
      id: p.id,
      name: p.name.trim(),
      category: p.category.trim(),
      img: p.img.trim(),
      featured: Boolean(p.featured),
    }));
    await Project.insertMany(docs, { ordered: true });
    console.log(
      `[Seed] Replaced collection with ${docs.length} projects in database "${mongoose.connection.name}".`
    );
  } else {
    const ops = projects.map((p) => ({
      updateOne: {
        filter: { id: p.id },
        update: {
          $setOnInsert: {
            id: p.id,
            name: p.name.trim(),
            category: p.category.trim(),
            img: p.img.trim(),
            featured: Boolean(p.featured),
          },
        },
        upsert: true,
      },
    }));

    const result = await Project.bulkWrite(ops, { ordered: false });
    const total = await Project.countDocuments({});
    console.log(
      `[Seed] Database: "${mongoose.connection.name}" | Inserted: ${result.upsertedCount} | Existing preserved: ${projects.length - result.upsertedCount} | Total in DB: ${total}`
    );
  }

  await mongoose.disconnect();
}

runSeed().catch((err) => {
  console.error("[Seed Error]", err.message);
  process.exit(1);
});
