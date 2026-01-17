import express from "express";
import { vectorFilterClient } from "../../audit-core/apps/server/src/shared/clients/vectorFilterClient.js";

const router = express.Router();

router.post("/evaluate", async (req, res) => {
  const { text, topic } = req.body || {};
  if (!text || !String(text).trim()) {
    return res.status(400).json({ message: "text is required" });
  }

  try {
    const result = await vectorFilterClient.evaluate(String(text), topic);
    return res.json(result);
  } catch (error) {
    const message = String(error?.message || "vector filter service unavailable");
    return res.status(502).json({
      risk_score: 0,
      hit_topic: null,
      evidence: `Vector filter service unavailable (${message}).`,
    });
  }
});

export default router;
