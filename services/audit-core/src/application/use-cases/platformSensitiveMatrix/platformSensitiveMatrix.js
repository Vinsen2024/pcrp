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

async function resolveActiveVersion(deps, tenantCode) {
  const assignment = tenantCode
    ? await deps.platformMatrixRepo.findAssignmentWithPublish({ tenantId: tenantCode })
    : null;
  const publish = assignment?.publish || await deps.platformMatrixRepo.findActivePublish();
  if (!publish) return null;

  return {
    publishId: publish.id,
    version: publish.version,
    ruleVersion: `platform-${publish.version}`,
    publishedAt: publish.publishedAt ?? publish.createdAt,
    distributedAt: assignment?.createdAt ?? null,
  };
}

export async function getActiveVersion({ deps, req }) {
  const tenantCode = String(req.user?.tenantCode || "");
  const activeVersion = await resolveActiveVersion(deps, tenantCode);
  return { status: 200, body: { activeVersion } };
}

export async function listGroups({ deps }) {
  const items = await deps.platformMatrixRepo.listGroupsWithAnchorsContextsRules();
  return { status: 200, body: { items } };
}

export async function createGroup({ deps, req }) {
  const { name, description, enabled } = req.body || {};
  if (!name) return { status: 400, body: { error: "name is required" } };

  const group = await deps.platformMatrixRepo.createGroup({
    data: {
      name: String(name).trim(),
      description: description ? String(description).trim() : null,
      enabled: enabled !== undefined ? Boolean(enabled) : true,
    },
  });

  return { status: 200, body: { ok: true, item: group } };
}

export async function getGroup({ deps, req }) {
  const id = Number(req.params.id);
  const item = await deps.platformMatrixRepo.findGroupById({ id });
  if (!item) return { status: 404, body: { error: "group not found" } };
  return { status: 200, body: { item } };
}

export async function updateGroup({ deps, req }) {
  const id = Number(req.params.id);
  const existing = await deps.platformMatrixRepo.findGroupById({ id });
  if (!existing) return { status: 404, body: { error: "group not found" } };

  const { name, description, enabled } = req.body || {};
  const updated = await deps.platformMatrixRepo.updateGroup({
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
  const id = Number(req.params.id);
  const existing = await deps.platformMatrixRepo.findGroupById({ id });
  if (!existing) return { status: 404, body: { error: "group not found" } };

  await deps.platformMatrixRepo.deleteGroup({ id });
  return { status: 200, body: { ok: true } };
}

export async function addAnchors({ deps, req }) {
  const groupId = Number(req.params.id);
  const group = await deps.platformMatrixRepo.findGroupById({ id: groupId });
  if (!group) return { status: 404, body: { error: "group not found" } };

  const terms = normalizeTerms(req.body);
  if (terms.length === 0) return { status: 400, body: { error: "term is required" } };

  await deps.platformMatrixRepo.createAnchors({
    data: terms.map((term) => ({ groupId, term })),
  });

  const item = await deps.platformMatrixRepo.findGroupById({ id: groupId });
  return { status: 200, body: { ok: true, item } };
}

export async function deleteAnchor({ deps, req }) {
  const groupId = Number(req.params.id);
  const anchorId = Number(req.params.anchorId);
  const anchor = await deps.platformMatrixRepo.findAnchor({ where: { id: anchorId, groupId } });
  if (!anchor) return { status: 404, body: { error: "anchor not found" } };

  await deps.platformMatrixRepo.deleteAnchor({ id: anchorId });
  return { status: 200, body: { ok: true } };
}

export async function addContexts({ deps, req }) {
  const groupId = Number(req.params.id);
  const group = await deps.platformMatrixRepo.findGroupById({ id: groupId });
  if (!group) return { status: 404, body: { error: "group not found" } };

  const terms = normalizeTerms(req.body);
  if (terms.length === 0) return { status: 400, body: { error: "term is required" } };

  await deps.platformMatrixRepo.createContexts({
    data: terms.map((term) => ({ groupId, term })),
  });

  const item = await deps.platformMatrixRepo.findGroupById({ id: groupId });
  return { status: 200, body: { ok: true, item } };
}

export async function deleteContext({ deps, req }) {
  const groupId = Number(req.params.id);
  const contextId = Number(req.params.contextId);
  const context = await deps.platformMatrixRepo.findContext({ where: { id: contextId, groupId } });
  if (!context) return { status: 404, body: { error: "context not found" } };

  await deps.platformMatrixRepo.deleteContext({ id: contextId });
  return { status: 200, body: { ok: true } };
}

export async function updateRule({ deps, req }) {
  const groupId = Number(req.params.id);
  const group = await deps.platformMatrixRepo.findGroupById({ id: groupId });
  if (!group) return { status: 404, body: { error: "group not found" } };

  const { slop, enabled } = req.body || {};
  const data = {
    slop: Number.isFinite(Number(slop)) ? Number(slop) : 0,
    enabled: enabled !== undefined ? Boolean(enabled) : true,
  };

  const rule = await deps.platformMatrixRepo.upsertRule({
    where: { groupId },
    create: { groupId, ...data },
    update: data,
  });

  return { status: 200, body: { ok: true, item: rule } };
}

export async function listPublishes({ deps }) {
  const items = await deps.platformMatrixRepo.listPublishes({ orderBy: [{ createdAt: "desc" }] });
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [publishCount, distributeCount, lastAssignment] = await Promise.all([
    deps.platformMatrixRepo.countPublishesSince({ since }),
    deps.platformMatrixRepo.countAssignmentsSince({ since }),
    deps.platformMatrixRepo.findLatestAssignment(),
  ]);
  const lastPublish = items[0] || null;
  return {
    status: 200,
    body: {
      items,
      stats: {
        last7DaysPublishCount: publishCount,
        last7DaysDistributeCount: distributeCount,
        lastPublish: {
          status: lastPublish ? "SUCCESS" : "FAILED",
          at: lastPublish?.publishedAt ?? lastPublish?.createdAt ?? null,
        },
        lastDistribute: {
          status: lastAssignment ? "SUCCESS" : "FAILED",
          at: lastAssignment?.createdAt ?? null,
        },
      },
    },
  };
}

export async function listRecords({ deps, req }) {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const [publishes, assignments] = await Promise.all([
    deps.platformMatrixRepo.listPublishesLimited({ take: limit }),
    deps.platformMatrixRepo.listAssignmentsLimited({ take: limit }),
  ]);

  const records = [
    ...publishes.map((item) => ({
      id: `publish-${item.id}`,
      type: "PUBLISH",
      status: item ? "SUCCESS" : "FAILED",
      version: item.version,
      note: item.note,
      tenantId: null,
      operator: null,
      createdAt: item.createdAt,
      occurredAt: item.publishedAt ?? item.createdAt,
    })),
    ...assignments.map((item) => ({
      id: `distribute-${item.id}`,
      type: "DISTRIBUTE",
      status: item ? "SUCCESS" : "FAILED",
      version: item.publish?.version ?? null,
      note: null,
      tenantId: item.tenantId,
      operator: null,
      createdAt: item.createdAt,
      occurredAt: item.createdAt,
    })),
  ]
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
    .slice(0, limit);

  return { status: 200, body: { items: records } };
}

export async function publishMatrix({ deps, req }) {
  const { version, note } = req.body || {};
  const finalVersion = version ? String(version).trim() : `v${Date.now()}`;

  await deps.platformMatrixRepo.deactivatePublishes({ where: { active: true }, data: { active: false } });

  const item = await deps.platformMatrixRepo.createPublish({
    data: {
      version: finalVersion,
      note: note ? String(note).trim() : null,
      active: true,
      publishedAt: new Date(),
    },
  });

  return { status: 200, body: { ok: true, item } };
}

export async function distributeMatrix({ deps, req }) {
  const { tenantId, publishId, version } = req.body || {};
  if (!tenantId) return { status: 400, body: { error: "tenantId is required" } };

  let publish = null;
  if (publishId) {
    publish = await deps.platformMatrixRepo.findPublishById({ id: Number(publishId) });
  } else if (version) {
    publish = await deps.platformMatrixRepo.findPublishByVersion({ version: String(version).trim() });
  } else {
    publish = await deps.platformMatrixRepo.findActivePublish();
  }

  if (!publish) return { status: 404, body: { error: "publish not found" } };

  const assignment = await deps.platformMatrixRepo.upsertAssignment({
    where: { tenantId: String(tenantId) },
    create: { tenantId: String(tenantId), publishId: publish.id },
    update: { publishId: publish.id },
  });

  return { status: 200, body: { ok: true, item: assignment, publish } };
}
