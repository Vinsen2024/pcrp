import express from "express";
import { requireRoleAny } from "../middleware/auth.js";
import listPendingElements from "../../../application/use-cases/adminSensitivePending/listPendingElements.js";
import createPendingElement from "../../../application/use-cases/adminSensitivePending/createPendingElement.js";
import approvePendingElement from "../../../application/use-cases/adminSensitivePending/approvePendingElement.js";
import rejectPendingElement from "../../../application/use-cases/adminSensitivePending/rejectPendingElement.js";

const router = express.Router();
const PENDING_DEPRECATION = {
  deprecated: true,
  bannerMessage: "待确认元素页面仅用于历史遗留/人工导入，不参与 RuleBundle 主链路。",
};

function handleRouteError(res, error, fallbackMessage) {
  const status = Number(error?.status) || 500;
  const message = String(error?.message || fallbackMessage);
  return res.status(status).json({ ok: false, message });
}

router.get("/", requireRoleAny(["ADMIN", "TENANT_ADMIN"]), async (req, res) => {
  try {
    const items = await listPendingElements({
      deps: req.deps,
      tenantId: req.user?.tenantId,
      status: req.query.status,
    });
    const userIds = Array.from(
      new Set(items.flatMap((item) => [item.createdBy, item.reviewedBy]).filter((id) => id != null))
    );
    const users = userIds.length
      ? await req.deps.prisma.user.findMany({ where: { id: { in: userIds } } })
      : [];
    const userMap = new Map(users.map((user) => [user.id, user]));
    const enriched = items.map((item) => ({
      ...item,
      createdByName: item.createdBy ? userMap.get(item.createdBy)?.displayName || userMap.get(item.createdBy)?.username || null : null,
      reviewedByName: item.reviewedBy ? userMap.get(item.reviewedBy)?.displayName || userMap.get(item.reviewedBy)?.username || null : null,
    }));
    return res.json({ ok: true, items: enriched, ...PENDING_DEPRECATION });
  } catch (error) {
    return handleRouteError(res, error, "failed to list pending elements");
  }
});

router.post("/", requireRoleAny(["ADMIN", "TENANT_ADMIN", "REVIEWER"]), async (req, res) => {
  try {
    const item = await createPendingElement({
      deps: req.deps,
      actor: req.user,
      body: req.body,
    });
    return res.json({ ok: true, item, ...PENDING_DEPRECATION });
  } catch (error) {
    return handleRouteError(res, error, "failed to create pending element");
  }
});

router.post("/:id/approve", requireRoleAny(["ADMIN", "TENANT_ADMIN"]), async (req, res) => {
  try {
    const result = await approvePendingElement({
      deps: req.deps,
      actor: req.user,
      id: req.params.id,
    });
    return res.json({ ok: true, ...result, ...PENDING_DEPRECATION });
  } catch (error) {
    return handleRouteError(res, error, "failed to approve pending element");
  }
});

router.post("/:id/reject", requireRoleAny(["ADMIN", "TENANT_ADMIN"]), async (req, res) => {
  try {
    const result = await rejectPendingElement({
      deps: req.deps,
      actor: req.user,
      id: req.params.id,
      note: req.body?.note,
    });
    return res.json({ ok: true, ...result, ...PENDING_DEPRECATION });
  } catch (error) {
    return handleRouteError(res, error, "failed to reject pending element");
  }
});

router.delete("/:id", requireRoleAny(["ADMIN", "TENANT_ADMIN"]), async (req, res) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ ok: false, message: "tenantId is required" });
    const removed = await req.deps.sensitivePendingRepo.removePending({
      tenantId,
      id: req.params.id,
    });
    if (!removed) return res.status(404).json({ ok: false, message: "pending item not found" });
    return res.json({ ok: true, ...PENDING_DEPRECATION });
  } catch (error) {
    return handleRouteError(res, error, "failed to delete pending element");
  }
});

export default router;
