import express from "express";
import { searchPhysical } from "../../../application/use-cases/physical/searchPhysical.js";

const router = express.Router();

// POST /api/physical/search { code: isbn }
router.post("/search", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = req.deps;
  const result = await searchPhysical({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

export default router;
