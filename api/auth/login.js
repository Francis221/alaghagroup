import { login } from "../../server/controllers/authController.js";
import { withApiHandler } from "../../server/utils/http.js";

export default withApiHandler(login);
