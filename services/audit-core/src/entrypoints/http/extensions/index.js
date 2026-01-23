import express from "express";
import { authMiddleware } from "../middleware/auth.js";
import { requireEntitlement } from "../middleware/feature.js";

import ai from "../../../../../../services/extensions/ai/router.js";
import platformBooks from "../../../../../../services/extensions/platform-master-data/router.js";
import dashboard from "../../../../../../services/extensions/dashboard/router.js";
import vectorFilter from "../../../../../../services/extensions/vector-filter/router.js";

export const EXTENSIONS_REGISTRY = [
  { serviceName: "ai", path: "/ai", entitlement: "AI" },
  { serviceName: "platform-books", path: "/platform-books", entitlement: "PLATFORM_MASTER_DATA" },
  { serviceName: "dashboard", path: "/dashboard", entitlement: "DASHBOARD" },
  { serviceName: "vector-filter", path: "/vector-filter", entitlement: "VECTOR_FILTER" },
];

const EXTENSION_ROUTERS = {
  ai,
  "platform-books": platformBooks,
  dashboard,
  "vector-filter": vectorFilter,
};

export const mountExtensions = ({ createRequestDeps } = {}) => {
  const router = express.Router();

  router.use((req, _res, next) => {
    if (createRequestDeps) {
      req.deps = createRequestDeps({ req });
    }
    return next();
  });

  router.use(authMiddleware);

  EXTENSIONS_REGISTRY.forEach(({ serviceName, path, entitlement }) => {
    const handler = EXTENSION_ROUTERS[serviceName];
    if (!handler) return;
    router.use(path, requireEntitlement(entitlement), handler);
  });

  return router;
};
