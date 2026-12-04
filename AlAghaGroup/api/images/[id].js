import { getUploadedImage } from "../../server/controllers/uploadController.js";
import { getQuery, withApiHandler } from "../../server/utils/http.js";

export default withApiHandler(async (req, res) => {
  const query = getQuery(req);
  return getUploadedImage(req, res, query.id);
});
