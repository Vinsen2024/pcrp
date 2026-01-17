import express from "express";
import { prisma } from "../services/prisma.js";

const router = express.Router();

function toInt(v, def) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

function parseTerms(text) {
  return Array.from(
    new Set(
      String(text || "")
        .split(/[\n\r,;]+/)
        .map((t) => t.trim())
        .filter(Boolean)
    )
  );
}

router.get("/", async (req, res) => {
  const category = (req.query.category || "").toString();
  const query = (req.query.query || "").toString();
  const enabled = req.query.enabled;
  const page = Math.max(1, toInt(req.query.page, 1));
  const pageSize = Math.min(100, Math.max(1, toInt(req.query.pageSize, 20)));

  const where = {
    AND: [
      category ? { category } : {},
      query ? { term: { contains: query } } : {},
      enabled === "true" ? { enabled: true } : {},
      enabled === "false" ? { enabled: false } : {},
    ],
  };

  const total = await prisma.sensitiveTerm.count({ where });
  const items = await prisma.sensitiveTerm.findMany({
    where,
    orderBy: [{ category: "asc" }, { term: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  res.json({ page, pageSize, total, items });
});

router.post("/", async (req, res) => {
  const { term, category, version, enabled } = req.body || {};
  if (!term || !category) {
    return res.status(400).json({ error: "term and category are required" });
  }

  const item = await prisma.sensitiveTerm.create({
    data: {
      term: String(term).trim(),
      category: String(category).trim(),
      version: version ? String(version).trim() : null,
      enabled: enabled !== undefined ? Boolean(enabled) : true,
    },
  });

  res.json({ ok: true, item });
});

router.put("/:id", async (req, res) => {
  const id = Number(req.params.id);
  const { term, category, version, enabled } = req.body || {};

  const item = await prisma.sensitiveTerm.findUnique({ where: { id } });
  if (!item) return res.status(404).json({ error: "term not found" });

  const updated = await prisma.sensitiveTerm.update({
    where: { id },
    data: {
      term: term !== undefined ? String(term).trim() : item.term,
      category: category !== undefined ? String(category).trim() : item.category,
      version: version !== undefined ? (version ? String(version).trim() : null) : item.version,
      enabled: enabled !== undefined ? Boolean(enabled) : item.enabled,
    },
  });

  res.json({ ok: true, item: updated });
});

router.delete("/:id", async (req, res) => {
  const id = Number(req.params.id);
  const item = await prisma.sensitiveTerm.findUnique({ where: { id } });
  if (!item) return res.status(404).json({ error: "term not found" });

  await prisma.sensitiveTerm.delete({ where: { id } });
  res.json({ ok: true });
});

router.post("/import", async (req, res) => {
  const { category, version, text } = req.body || {};
  if (!category || !text) {
    return res.status(400).json({ error: "category and text are required" });
  }

  const terms = parseTerms(text);
  if (terms.length === 0) {
    return res.status(400).json({ error: "no valid terms" });
  }

  const data = terms.map((term) => ({
    term,
    category: String(category).trim(),
    version: version ? String(version).trim() : null,
    enabled: true,
  }));

  await prisma.sensitiveTerm.createMany({ data, skipDuplicates: true });

  res.json({ ok: true, count: data.length });
});

export default router;
