import { uploadImage } from "../../server/controllers/uploadController.js";
import { withApiHandler } from "../../server/utils/http.js";

export default withApiHandler(uploadImage);
