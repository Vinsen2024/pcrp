function summarizeGroups(groups) {
  const map = new Map();
  (Array.isArray(groups) ? groups : []).forEach((group) => {
    const groupId = Number(group?.groupId);
    if (!Number.isFinite(groupId)) return;
    if (!map.has(groupId)) {
      map.set(groupId, {
        groupId,
        groupName: String(group?.groupName || ""),
        listType: String(group?.listType || "").toUpperCase() || null,
      });
    }
  });
  return Array.from(map.values());
}

export function decisionEvaluator({ scanResult, listHit }) {
  const configVersion = scanResult?.configVersion ? String(scanResult.configVersion) : null;
  if (listHit?.matched && listHit.listType === "WHITE") {
    return {
      action: "AUTO_PASS",
      source: "LIST",
      reason: "命中白名单，自动裁决通过",
      configVersion,
      list: {
        listType: "WHITE",
        groupsSummary: summarizeGroups(listHit.groups),
      },
    };
  }
  if (listHit?.matched && listHit.listType === "BLACK") {
    return {
      action: "AUTO_BLOCK",
      source: "LIST",
      reason: "命中黑名单，自动裁决拦截",
      configVersion,
      list: {
        listType: "BLACK",
        groupsSummary: summarizeGroups(listHit.groups),
      },
    };
  }
  return {
    action: "NO_DECISION",
    source: "NONE",
    reason: "未命中名单规则",
    configVersion,
    list: null,
  };
}

export default decisionEvaluator;
