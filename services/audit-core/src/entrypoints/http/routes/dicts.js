import express from "express";
import { prisma } from "../../../server/src/services/prisma.js";

const router = express.Router();

// GET /api/dicts?types=a,b,c
router.get("/", async (req, res) => {
  const typesStr = (req.query.types || "").toString();
  const types = typesStr.split(",").map(s => s.trim()).filter(Boolean);
  if (types.length === 0) {
    return res.json({});
  }

  const items = await prisma.dictItem.findMany({
    where: { dictType: { in: types }, enabled: true },
    orderBy: [{ dictType: "asc" }, { sort: "asc" }]
  });

  const grouped = {};
  for (const t of types) grouped[t] = [];
  for (const it of items) {
    if (!grouped[it.dictType]) grouped[it.dictType] = [];
    grouped[it.dictType].push({ code: it.code, name: it.name, sort: it.sort });
  }

  res.json(grouped);
});

export default router;
