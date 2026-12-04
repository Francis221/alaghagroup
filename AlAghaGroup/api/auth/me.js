import { me } from "../../server/controllers/authController.js";
import { withApiHandler } from "../../server/utils/http.js";

export default withApiHandler(me);
