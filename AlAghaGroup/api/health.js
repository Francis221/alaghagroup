import { connectDB } from "../server/config/db.js";
import Project from "../server/models/Project.js";
import { sendJson, withApiHandler } from "../server/utils/http.js";

export default withApiHandler(async (req, res) => {
  if (req.method !== "GET") {
    return sendJson(res, 405, { error: "Method not allowed. Use GET." });
  }
  const mongoose = await connectDB();
  const count = await Project.countDocuments({});
  return sendJson(
    res,
    200,
    {
      status: "ok",
      database: mongoose.connection.name,
      projectCount: count,
    },
    { "Cache-Control": "no-store" }
  );
});
