import { importProjects } from "../../server/controllers/projectController.js";
import { withApiHandler } from "../../server/utils/http.js";

export default withApiHandler(importProjects);
