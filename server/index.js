import http from "http";
import { loadEnv } from "./config/env.js";
import { routeApiRequest } from "./router.js";
import { applyCors } from "./middleware/cors.js";

loadEnv();

const PORT = Number(process.env.PORT || 3001);

const server = http.createServer(async (req, res) => {
  if (applyCors(req, res)) return;
  await routeApiRequest(req, res);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[AlAgha API Server] Listening on port ${PORT}`);
});
