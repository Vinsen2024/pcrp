import { createRoutesRouter } from "./routes/index.js";

export function createApiRouter({ createRequestDeps }) {
  return createRoutesRouter({ createRequestDeps });
}

export default createApiRouter;
