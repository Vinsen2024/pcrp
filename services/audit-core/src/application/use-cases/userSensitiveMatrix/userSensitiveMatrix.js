function getTenantId(req) {
  return String(req.user?.tenantCode || "");
}

function normalizeTerms(body) {
  if (Array.isArray(body?.terms)) {
    return body.terms.map((t) => String(t || "").trim()).filter(Boolean);
  }
  if (body?.term) {
    const t = String(body.term || "").trim();
    return t ? [t] : [];
  }
  return [];
}

export async function listGroups({ deps, req }) {
  const tenantId = getTenantId(req);
  const items = await deps.userSensitiveMatrixRepo.listGroups({ tenantId });
  return { status: 200, body: { items } };
}

export async function createGroup({ deps, req }) {
  const tenantId = getTenantId(req);
  const { name, description, enabled } = req.body || {};
  if (!name) return { status: 400, body: { error: "name is required" } };

  const group = await deps.userSensitiveMatrixRepo.createGroup({
    data: {
      tenantId,
      name: String(name).trim(),
      description: description ? String(description).trim() : null,
      enabled: enabled !== undefined ? Boolean(enabled) : true,
    },
  });

  return { status: 200, body: { ok: true, item: group } };
}

export async function getGroup({ deps, req }) {
  const tenantId = getTenantId(req);
  const id = Number(req.params.id);
  const item = await deps.userSensitiveMatrixRepo.findGroupById({ id, tenantId });
  if (!item) return { status: 404, body: { error: "group not found" } };
  return { status: 200, body: { item } };
}

export async function updateGroup({ deps, req }) {
  const tenantId = getTenantId(req);
  const id = Number(req.params.id);
  const existing = await deps.userSensitiveMatrixRepo.findGroupById({ id, tenantId });
  if (!existing) return { status: 404, body: { error: "group not found" } };

  const { name, description, enabled } = req.body || {};
  const updated = await deps.userSensitiveMatrixRepo.updateGroup({
    id,
    data: {
      name: name !== undefined ? String(name).trim() : existing.name,
      description: description !== undefined ? (description ? String(description).trim() : null) : existing.description,
      enabled: enabled !== undefined ? Boolean(enabled) : existing.enabled,
    },
  });

  return { status: 200, body: { ok: true, item: updated } };
}

export async function deleteGroup({ deps, req }) {
  const tenantId = getTenantId(req);
  const id = Number(req.params.id);
  const existing = await deps.userSensitiveMatrixRepo.findGroupById({ id, tenantId });
  if (!existing) return { status: 404, body: { error: "group not found" } };

  await deps.userSensitiveMatrixRepo.deleteGroup({ id });
  return { status: 200, body: { ok: true } };
}

export async function addAnchors({ deps, req }) {
  const tenantId = getTenantId(req);
  const groupId = Number(req.params.id);
  const group = await deps.userSensitiveMatrixRepo.findGroupById({ id: groupId, tenantId });
  if (!group) return { status: 404, body: { error: "group not found" } };

  const terms = normalizeTerms(req.body);
  if (terms.length === 0) return { status: 400, body: { error: "term is required" } };

  await deps.userSensitiveMatrixRepo.createAnchors({
    data: terms.map((term) => ({ groupId, term })),
  });

  const item = await deps.userSensitiveMatrixRepo.findGroupById({ id: groupId, tenantId });
  return { status: 200, body: { ok: true, item } };
}

export async function deleteAnchor({ deps, req }) {
  const tenantId = getTenantId(req);
  const groupId = Number(req.params.id);
  const anchorId = Number(req.params.anchorId);
  const anchor = await deps.userSensitiveMatrixRepo.findAnchor({
    where: { id: anchorId, groupId, group: { tenantId } },
  });
  if (!anchor) return { status: 404, body: { error: "anchor not found" } };

  await deps.userSensitiveMatrixRepo.deleteAnchor({ id: anchorId });
  return { status: 200, body: { ok: true } };
}

export async function addContexts({ deps, req }) {
  const tenantId = getTenantId(req);
  const groupId = Number(req.params.id);
  const group = await deps.userSensitiveMatrixRepo.findGroupById({ id: groupId, tenantId });
  if (!group) return { status: 404, body: { error: "group not found" } };

  const terms = normalizeTerms(req.body);
  if (terms.length === 0) return { status: 400, body: { error: "term is required" } };

  await deps.userSensitiveMatrixRepo.createContexts({
    data: terms.map((term) => ({ groupId, term })),
  });

  const item = await deps.userSensitiveMatrixRepo.findGroupById({ id: groupId, tenantId });
  return { status: 200, body: { ok: true, item } };
}

export async function deleteContext({ deps, req }) {
  const tenantId = getTenantId(req);
  const groupId = Number(req.params.id);
  const contextId = Number(req.params.contextId);
  const context = await deps.userSensitiveMatrixRepo.findContext({
    where: { id: contextId, groupId, group: { tenantId } },
  });
  if (!context) return { status: 404, body: { error: "context not found" } };

  await deps.userSensitiveMatrixRepo.deleteContext({ id: contextId });
  return { status: 200, body: { ok: true } };
}

export async function updateRule({ deps, req }) {
  const tenantId = getTenantId(req);
  const groupId = Number(req.params.id);
  const group = await deps.userSensitiveMatrixRepo.findGroupById({ id: groupId, tenantId });
  if (!group) return { status: 404, body: { error: "group not found" } };

  const { slop, enabled } = req.body || {};
  const data = {
    slop: Number.isFinite(Number(slop)) ? Number(slop) : 0,
    enabled: enabled !== undefined ? Boolean(enabled) : true,
  };

  const rule = await deps.userSensitiveMatrixRepo.upsertRule({
    where: { groupId },
    create: { groupId, ...data },
    update: data,
  });

  return { status: 200, body: { ok: true, item: rule } };
}

export async function compileOrApply() {
  return { status: 200, body: { ok: true, compiledAt: new Date().toISOString() } };
}
