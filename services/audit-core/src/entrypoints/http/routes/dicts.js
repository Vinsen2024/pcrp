import express from "express";
import { getDicts } from "../../../application/use-cases/dicts/getDicts.js";

const router = express.Router();

// GET /api/dicts?types=a,b,c
router.get("/", async (req, res) => {
  const deps = req.deps;
  const payload = await getDicts({ deps, req });
  return res.json(payload);
});

export default router;
