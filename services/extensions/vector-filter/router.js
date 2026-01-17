import express from "express";
import { evaluateVectorFilter } from "./service.js";

const router = express.Router();

router.post("/evaluate", (req, res) => {
  const { text, topic } = req.body || {};
  if (!text || !String(text).trim()) {
    return res.status(400).json({ message: "text is required" });
  }

  const result = evaluateVectorFilter({ text: String(text), topic });
  return res.json(result);
});

export default router;
