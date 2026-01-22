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

  const items = await prisma.tenantTermGroup.findMany({
    where: { tenantId },
    orderBy: { updatedAt: "desc" },
    include: { members: { include: { term: true } } },
  });

  return sendOk(res, { items });
});

router.post("/", async (req, res) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return sendError(res, 401, "Unauthorized", "UNAUTHORIZED");

  const { name, description } = req.body || {};
  if (!name) return sendError(res, 400, "name is required", "VALIDATION_ERROR");

  const item = await prisma.tenantTermGroup.create({
    data: {
      tenantId,
      name: String(name).trim(),
      description: description ? String(description).trim() : null,
    },
  });

  return sendOk(res, item);
});

router.get("/:id", async (req, res) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return sendError(res, 401, "Unauthorized", "UNAUTHORIZED");

  const id = Number(req.params.id);
  const item = await prisma.tenantTermGroup.findFirst({
    where: { id, tenantId },
    include: { members: { include: { term: true } } },
  });
  if (!item) return sendError(res, 404, "Group not found", "NOT_FOUND");

  return sendOk(res, item);
});

router.put("/:id", async (req, res) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return sendError(res, 401, "Unauthorized", "UNAUTHORIZED");

  const id = Number(req.params.id);
  const existing = await prisma.tenantTermGroup.findFirst({ where: { id, tenantId } });
  if (!existing) return sendError(res, 404, "Group not found", "NOT_FOUND");

  const { name, description } = req.body || {};
  const item = await prisma.tenantTermGroup.update({
    where: { id },
    data: {
      name: name !== undefined ? String(name).trim() : existing.name,
      description: description !== undefined ? (description ? String(description).trim() : null) : existing.description,
    },
  });

  return sendOk(res, item);
});

router.delete("/:id", async (req, res) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return sendError(res, 401, "Unauthorized", "UNAUTHORIZED");

  const id = Number(req.params.id);
  const existing = await prisma.tenantTermGroup.findFirst({ where: { id, tenantId } });
  if (!existing) return sendError(res, 404, "Group not found", "NOT_FOUND");

  await prisma.tenantTermGroup.delete({ where: { id } });
  return sendOk(res, { id });
});

router.post("/:id/members", async (req, res) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return sendError(res, 401, "Unauthorized", "UNAUTHORIZED");

  const groupId = Number(req.params.id);
  const { termId, action } = req.body || {};
  if (!termId) return sendError(res, 400, "termId is required", "VALIDATION_ERROR");
  if (!["add", "remove"].includes(action)) {
    return sendError(res, 400, "action must be add or remove", "VALIDATION_ERROR");
  }

  const group = await prisma.tenantTermGroup.findFirst({ where: { id: groupId, tenantId } });
  if (!group) return sendError(res, 404, "Group not found", "NOT_FOUND");

  const term = await prisma.tenantTerm.findFirst({ where: { id: Number(termId), tenantId } });
  if (!term) return sendError(res, 404, "Term not found", "NOT_FOUND");

  if (action === "add") {
    await prisma.tenantTermGroupMember.upsert({
      where: { groupId_termId: { groupId, termId: term.id } },
      create: { groupId, termId: term.id },
      update: {},
    });
  } else {
    await prisma.tenantTermGroupMember.deleteMany({
      where: { groupId, termId: term.id },
    });
  }

  const item = await prisma.tenantTermGroup.findFirst({
    where: { id: groupId, tenantId },
    include: { members: { include: { term: true } } },
  });

  return sendOk(res, item);
});

export default router;
