import express from "express";
import { authMiddleware } from "../middleware/auth.js";

import auth from "./auth.js";
import users from "./users.js";
import dicts from "./dicts.js";
import tasks from "./tasks.js";
import records from "./records.js";
import physical from "./physical.js";
import books from "./books.js";
import decisions from "./decisions.js";
import signals from "./signals.js";
import platformBooks from "./platformBooks.js";
import uploadSessions from "./uploadSessions.js";
import uploadSessionsPublic from "./uploadSessionsPublic.js";
import files from "./files.js";
import dashboard from "./dashboard.js";
import imports from "./imports.js";
import ai from "./ai.js";
import sensitiveTerms from "./sensitiveTerms.js";
import machineReview from "./machineReview.js";

const router = express.Router();

// public routes
router.use("/auth", auth);
router.use("/upload-sessions", uploadSessionsPublic);

// protected routes
router.use(authMiddleware);

router.use("/users", users);
router.use("/dicts", dicts);
router.use("/tasks", tasks);
router.use("/records", records);
router.use("/decisions", decisions);
router.use("/signals", signals);
router.use("/books", books);
router.use("/platform-books", platformBooks);
router.use("/physical", physical);
router.use("/upload-sessions", uploadSessions);
router.use("/files", files);
router.use("/dashboard", dashboard);
router.use("/import", imports);
router.use("/import", imports);
router.use("/ai", ai);
router.use("/sensitive-terms", sensitiveTerms);
router.use("/machine-review", machineReview);

export default router;
