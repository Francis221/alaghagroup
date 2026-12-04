import {
  deleteProject,
  getProjectById,
  updateProject,
} from "../../server/controllers/projectController.js";
import { getQuery, sendJson, withApiHandler } from "../../server/utils/http.js";

export default withApiHandler(async (req, res) => {
  const query = getQuery(req);
  const id = query.id;

  if (req.method === "GET") {
    return getProjectById(req, res, id);
  }
  if (req.method === "PUT") {
    return updateProject(req, res, id);
  }
  if (req.method === "DELETE") {
    return deleteProject(req, res, id);
  }
  return sendJson(res, 405, { error: "Method not allowed." });
});
