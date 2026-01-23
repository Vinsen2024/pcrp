import express from "express";
import { getPermanentPassBooks } from "../../../application/use-cases/books/getPermanentPassBooks.js";

const router = express.Router();

// GET /api/books/permanent-pass
// Returns books whose latest (most recent) review decision is PASS with PERMANENT passType.job
router.get("/permanent-pass", async (req, res) => {
  const deps = req.deps;
  const payload = await getPermanentPassBooks({ deps, req });
  return res.json(payload);
});

export default router;
