import express from "express";
import { authMiddleware } from "../middleware/auth.js";
import { requireFeature } from "../middleware/feature.js";

import ai from "../routes/ai.js";
import platformBooks from "../routes/platformBooks.js";
import dashboard from "../routes/dashboard.js";

export const mountExtensions = () => {
  const router = express.Router();

  router.use(authMiddleware);

  router.use("/ai", requireFeature("AI"), ai);
  router.use("/platform-books", requireFeature("PLATFORM_MASTER_DATA"), platformBooks);
  router.use("/dashboard", requireFeature("DASHBOARD"), dashboard);

  return router;
};
