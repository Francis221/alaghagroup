import {
  createProject,
  listProjects,
} from "../../server/controllers/projectController.js";
import { sendJson, withApiHandler } from "../../server/utils/http.js";

export default withApiHandler(async (req, res) => {
  if (req.method === "GET") {
    return listProjects(req, res);
  }
  if (req.method === "POST") {
    return createProject(req, res);
  }
  return sendJson(res, 405, { error: "Method not allowed." });
});
