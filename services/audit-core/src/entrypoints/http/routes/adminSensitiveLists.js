import express from "express";
import { requireRoleAny } from "../middleware/auth.js";
import { buildError, ensureTenant } from "../../../application/use-cases/assets/helpers.js";
import { importMachineReviewListItems } from "../../../application/use-cases/machineReview/importMachineReviewListItems.js";

const router = express.Router();

router.use(requireRoleAny(["ADMIN", "TENANT_ADMIN"]));

const LIST_TYPES = new Set(["BLACK", "WHITE"]);
const MATCH_TYPE = "ISBN";

function parsePaging(req) {
  const page = Number.parseInt(String(req.query.page || "1"), 10);
  const pageSize = Number.parseInt(String(req.query.pageSize || "20"), 10);
  return {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 20,
  };
}

function normalizeListType(value) {
  const raw = String(value || "").trim().toUpperCase();
  return LIST_TYPES.has(raw) ? raw : null;
}

function normalizeMatchType(value) {
  const raw = String(value || MATCH_TYPE).trim().toUpperCase();
  return raw === MATCH_TYPE ? MATCH_TYPE : null;
}

function parseIsbnLines(text) {
  const raw = typeof text === "string" ? text : "";
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return Array.from(new Set(lines));
}

function handleRouteError(res, error, fallbackMessage) {
  const status = Number(error?.status) || 500;
  const message = String(error?.message || fallbackMessage);
  return res.status(status).json({ ok: false, message });
}

function isUniqueConstraintError(error) {
  if (!error) return false;
  if (error.code === "P2002") return true;
  const message = String(error.message || "");
  return message.includes("Unique constraint") || message.includes("unique constraint");
}

function ensureTenantOrRespond(req, res) {
  const { tenantId, error } = ensureTenant(req);
  if (error) {
    res.status(error.status).json(error.body);
    return null;
  }
  return tenantId;
}

router.get("/groups", async (req, res) => {
  const tenantId = ensureTenantOrRespond(req, res);
  if (tenantId == null) return;
  const deps = req.deps;
  const { page, pageSize } = parsePaging(req);
  const payload = await deps.sensitiveListRepo.listGroups({
    tenantId,
    page,
    pageSize,
    listType: req.query.listType,
    enabled: req.query.enabled,
    query: req.query.query,
    published: req.query.published,
  });
  return res.json({ ok: true, ...payload });
});

router.post("/groups", async (req, res) => {
  const tenantId = ensureTenantOrRespond(req, res);
  if (tenantId == null) return;
  const deps = req.deps;
  const name = String(req.body?.name || "").trim();
  const listType = normalizeListType(req.body?.listType);
  if (!name || !listType) {
    const error = buildError("LIST_GROUP_INVALID", "name and listType are required", {
      listType: req.body?.listType,
      allowed: Array.from(LIST_TYPES),
    });
    return res.status(error.status).json(error.body);
  }
  try {
    const created = await deps.sensitiveListRepo.createGroup({
      tenantId,
      data: {
        name,
        listType,
        enabled: req.body?.enabled !== false,
        createdBy: req.user.id,
      },
    });
    return res.json({ ok: true, item: created });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return res.status(409).json({ ok: false, message: "该清单分组元素已存在" });
    }
    return handleRouteError(res, error, "创建分组失败");
  }
});

router.put("/groups/:id", async (req, res) => {
  const tenantId = ensureTenantOrRespond(req, res);
  if (tenantId == null) return;
  const deps = req.deps;
  const id = Number(req.params.id);
  const listType = req.body?.listType == null ? undefined : normalizeListType(req.body.listType);
  if (req.body?.listType != null && !listType) {
    const error = buildError("LIST_TYPE_INVALID", "listType must be BLACK or WHITE", {
      listType: req.body?.listType,
      allowed: Array.from(LIST_TYPES),
    });
    return res.status(error.status).json(error.body);
  }
  try {
    const updated = await deps.sensitiveListRepo.updateGroup({
      tenantId,
      id,
      data: {
        name: req.body?.name,
        listType,
        enabled: req.body?.enabled,
      },
    });
    if (!updated) return res.status(404).json({ ok: false, message: "group not found" });
    return res.json({ ok: true, item: updated });
  } catch (error) {
    return handleRouteError(res, error, "更新分组失败");
  }
});

router.patch("/groups/:id/enabled", async (req, res) => {
  const tenantId = ensureTenantOrRespond(req, res);
  if (tenantId == null) return;
  const deps = req.deps;
  const id = Number(req.params.id);
  const enabled = req.body?.enabled === true;
  const updated = await deps.sensitiveListRepo.toggleGroupEnabled({ tenantId, id, enabled });
  if (!updated) return res.status(404).json({ ok: false, message: "group not found" });
  return res.json({ ok: true, item: updated });
});

router.get("/items", async (req, res) => {
  const tenantId = ensureTenantOrRespond(req, res);
  if (tenantId == null) return;
  const deps = req.deps;
  const { page, pageSize } = parsePaging(req);
  const payload = await deps.sensitiveListRepo.listItems({
    tenantId,
    page,
    pageSize,
    groupId: req.query.groupId,
    enabled: req.query.enabled,
    matchValue: req.query.matchValue,
    published: req.query.published,
  });
  return res.json({ ok: true, ...payload });
});

router.post("/items", async (req, res) => {
  const tenantId = ensureTenantOrRespond(req, res);
  if (tenantId == null) return;
  const deps = req.deps;
  const groupId = Number(req.body?.groupId);
  const matchValue = String(req.body?.matchValue || "").trim();
  const matchType = normalizeMatchType(req.body?.matchType);
  if (!Number.isFinite(groupId) || !matchValue || !matchType) {
    const error = buildError("LIST_ITEM_INVALID", "groupId/matchValue/matchType are required", {
      matchType: req.body?.matchType,
      allowedMatchType: MATCH_TYPE,
    });
    return res.status(error.status).json(error.body);
  }
  try {
    const created = await deps.sensitiveListRepo.createItem({
      tenantId,
      data: {
        groupId,
        matchType,
        matchValue,
        reason: req.body?.reason,
        enabled: req.body?.enabled !== false,
      },
    });
    return res.json({ ok: true, item: created });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return res.status(409).json({ ok: false, message: "该清单条目元素已存在" });
    }
    return handleRouteError(res, error, "创建条目失败");
  }
});

router.post("/items/batch", async (req, res) => {
  const tenantId = ensureTenantOrRespond(req, res);
  if (tenantId == null) return;
  const deps = req.deps;
  const groupId = Number(req.body?.groupId);
  const matchValues = parseIsbnLines(req.body?.matchValuesText);
  const matchType = normalizeMatchType(req.body?.matchType);
  if (!Number.isFinite(groupId) || matchValues.length === 0 || !matchType) {
    const error = buildError("LIST_BATCH_INVALID", "groupId/matchValuesText are required", {
      matchType: req.body?.matchType,
      allowedMatchType: MATCH_TYPE,
    });
    return res.status(error.status).json(error.body);
  }
  const reason = req.body?.reason == null ? null : String(req.body.reason).trim() || null;
  try {
    const result = await importMachineReviewListItems({
      deps,
      tenantId,
      listId: groupId,
      matchValuesText: matchValues.join("\n"),
      reason,
      enabled: req.body?.enabled !== false,
    });
    return res.json({ ok: true, ...result });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return res.status(409).json({ ok: false, message: "该清单条目元素已存在" });
    }
    return handleRouteError(res, error, "批量创建失败");
  }
});

router.put("/items/:id", async (req, res) => {
  const tenantId = ensureTenantOrRespond(req, res);
  if (tenantId == null) return;
  const deps = req.deps;
  const id = Number(req.params.id);
  const matchType = req.body?.matchType == null ? undefined : normalizeMatchType(req.body.matchType);
  if (req.body?.matchType != null && !matchType) {
    const error = buildError("MATCH_TYPE_INVALID", "matchType must be ISBN", { matchType: req.body?.matchType });
    return res.status(error.status).json(error.body);
  }
  try {
    const updated = await deps.sensitiveListRepo.updateItem({
      tenantId,
      id,
      data: {
        groupId: req.body?.groupId,
        matchType,
        matchValue: req.body?.matchValue,
        reason: req.body?.reason,
        enabled: req.body?.enabled,
      },
    });
    if (!updated) return res.status(404).json({ ok: false, message: "item not found" });
    return res.json({ ok: true, item: updated });
  } catch (error) {
    return handleRouteError(res, error, "更新条目失败");
  }
});

router.patch("/items/:id/enabled", async (req, res) => {
  const tenantId = ensureTenantOrRespond(req, res);
  if (tenantId == null) return;
  const deps = req.deps;
  const id = Number(req.params.id);
  const enabled = req.body?.enabled === true;
  const updated = await deps.sensitiveListRepo.toggleItemEnabled({ tenantId, id, enabled });
  if (!updated) return res.status(404).json({ ok: false, message: "item not found" });
  return res.json({ ok: true, item: updated });
});

export default router;
