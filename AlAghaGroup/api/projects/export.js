import { exportProjects } from "../../server/controllers/projectController.js";
import { withApiHandler } from "../../server/utils/http.js";

export default withApiHandler(exportProjects);
