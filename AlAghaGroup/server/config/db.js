import mongoose from "mongoose";
import { loadEnv } from "./env.js";

const CACHE_KEY = "__alaghaMongooseCache";

if (!globalThis[CACHE_KEY]) {
  globalThis[CACHE_KEY] = { conn: null, promise: null };
}

/**
 * Connects to MongoDB Atlas and reuses the cached connection across
 * Vercel serverless invocations.
 */
export async function connectDB() {
  loadEnv();

  const cache = globalThis[CACHE_KEY];
  if (cache.conn && mongoose.connection.readyState === 1) {
    return cache.conn;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri || !uri.trim()) {
    const err = new Error(
      "MONGODB_URI environment variable is not configured. Add it to .env or Vercel Environment Variables."
    );
    err.statusCode = 503;
    throw err;
  }

  const rawDbName = (process.env.MONGODB_DB_NAME || "").trim();
  const isValidDbName = Boolean(rawDbName) && !/[./\\ "$*<>:|?]/.test(rawDbName);
  if (rawDbName && !isValidDbName) {
    console.warn(
      `[DB] Ignoring invalid MONGODB_DB_NAME "${rawDbName}". Falling back to "alaghagroup".`
    );
  }
  const dbName = isValidDbName ? rawDbName : "alaghagroup";

  if (!cache.promise) {
    cache.promise = mongoose
      .connect(uri, {
        dbName,
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 8000,
      })
      .then((m) => m)
      .catch((err) => {
        cache.promise = null;
        throw err;
      });
  }

  cache.conn = await cache.promise;
  return cache.conn;
}
