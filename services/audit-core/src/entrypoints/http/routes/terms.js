import express from "express";
import { prisma } from "../../../server/src/services/prisma.js";

const router = express.Router();

function getTenantId(req) {
  return req.user?.tenantId;
}

function sendOk(res, data) {
  return res.json({ ok: true, data });
}

function sendError(res, status, message, code) {
  return res.status(status).json({ ok: false, error: { message, code } });
}

router.get("/", async (req, res) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return sendError(res, 401, "Unauthorized", "UNAUTHORIZED");

  const query = String(req.query.query || "").trim();
  const items = await prisma.tenantTerm.findMany({
    where: {
      tenantId,
      text: query ? { contains: query } : undefined,
    },
    orderBy: { updatedAt: "desc" },
    select: { id: true, text: true },
  });

  return sendOk(res, { items });
});

router.post("/", async (req, res) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return sendError(res, 401, "Unauthorized", "UNAUTHORIZED");

  const { text } = req.body || {};
  if (!text) return sendError(res, 400, "text is required", "VALIDATION_ERROR");

  const item = await prisma.tenantTerm.create({
    data: {
      tenantId,
      text: String(text).trim(),
    },
    select: { id: true, text: true },
  });

  return sendOk(res, item);
});

export default router;
