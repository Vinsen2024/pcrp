import express from "express";
import { authMiddleware } from "../middleware/auth.js";
import { requireEntitlement } from "../middleware/feature.js";

import ai from "../../../../../extensions/ai/router.js";
import platformBooks from "../../../../../extensions/platform-master-data/router.js";
import dashboard from "../../../../../extensions/dashboard/router.js";
import vectorFilter from "../../../../../extensions/vector-filter/router.js";

export const mountExtensions = () => {
  const router = express.Router();

  router.use(authMiddleware);

  router.use("/ai", requireEntitlement("AI"), ai);
  router.use("/platform-books", requireEntitlement("PLATFORM_MASTER_DATA"), platformBooks);
  router.use("/dashboard", requireEntitlement("DASHBOARD"), dashboard);
  router.use("/vector-filter", requireEntitlement("VECTOR_FILTER"), vectorFilter);

  return router;
};
