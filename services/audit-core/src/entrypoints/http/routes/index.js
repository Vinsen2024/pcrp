import express from "express";
import { authMiddleware } from "../middleware/auth.js";

import auth from "./auth.js";
import users from "./users.js";
import dicts from "./dicts.js";
import tasks from "./tasks.js";
import reviewTasks from "./reviewTasks.js";
import records from "./records.js";
import physical from "./physical.js";
import books from "./books.js";
import assets from "./assets.js";
import decisions from "./decisions.js";
import signals from "./signals.js";
import uploadSessions from "./uploadSessions.js";
import uploadSessionsPublic from "./uploadSessionsPublic.js";
import files from "./files.js";
import imports from "./imports.js";
import sensitiveTerms from "./sensitiveTerms.js";
import machineReview from "./machineReview.js";
import platformMachineReview from "./platformMachineReview.js";
import userSensitiveMatrix from "./userSensitiveMatrix.js";
import platformSensitiveMatrix from "./platformSensitiveMatrix.js";
import opsRiskFactorLists from "./opsRiskFactorLists.js";
import opsRiskFactorsLibrary from "./opsRiskFactorsLibrary.js";
import entitlements from "./entitlements.js";
import ops from "./ops.js";
import termGroups from "./termGroups.js";
import patterns from "./patterns.js";
import terms from "./terms.js";
import adminSensitiveLists from "./adminSensitiveLists.js";
import adminSensitiveLibrary from "./adminSensitiveLibrary.js";
import adminSensitivePending from "./adminSensitivePending.js";
import sensitiveRulesMeta from "./sensitiveRulesMeta.js";
import bundles from "./bundles.js";
import rules from "./rules.js";
import dashboard from "../../../../../../services/extensions/dashboard/router.js";

export function createRoutesRouter({ createRequestDeps }) {
  const router = express.Router();

  router.use((req, _res, next) => {
    if (createRequestDeps) {
      req.deps = createRequestDeps({ req });
    }
    return next();
  });

  // public routes
  router.use("/auth", auth);
  router.use("/upload-sessions", uploadSessionsPublic);

  // protected routes
  router.use(authMiddleware);

  router.use("/users", users);
  router.use("/dicts", dicts);
  router.use("/tasks", tasks);
  router.use("/review-tasks", reviewTasks);
  router.use("/records", records);
  router.use("/decisions", decisions);
  router.use("/signals", signals);
  router.use("/books", books);
  router.use("/assets", assets);
  router.use("/physical", physical);
  router.use("/upload-sessions", uploadSessions);
  router.use("/files", files);
  router.use("/import", imports);
  router.use("/import", imports);
  router.use("/sensitive-terms", sensitiveTerms);
  router.use("/machine-review", machineReview);
  router.use("/platform-machine-review", platformMachineReview);
  router.use("/user/sensitive-matrix", userSensitiveMatrix);
  router.use("/platform/sensitive-matrix", platformSensitiveMatrix);
  router.use("/ops/risk-factors/lists", opsRiskFactorLists);
  router.use("/ops/risk-factors", opsRiskFactorsLibrary);
  router.use("/entitlements", entitlements);
  router.use("/ops", ops);
  router.use("/term-groups", termGroups);
  router.use("/patterns", patterns);
  router.use("/terms", terms);
  router.use("/sensitive", sensitiveRulesMeta);
  router.use("/dashboard", dashboard);
  router.use("/admin/sensitive/lists", adminSensitiveLists);
  router.use("/admin/sensitive/pending-elements", adminSensitivePending);
  router.use("/admin/sensitive", adminSensitiveLibrary);
  router.use("/bundles", bundles);
  router.use('/rules', rules);

  return router;
}

export default createRoutesRouter;
