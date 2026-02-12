import crypto from "crypto";
import { listMachineReviewRules } from "./listMachineReviewRules.js";

const RULE_TYPES_MUTABLE = new Set(["TERM", "MATRIX", "LIST"]);
const STATUS_MUTABLE = new Set(["DRAFT", "READY"]);

export function asUpper(value) {
  return typeof value === "string" && value.trim() ? value.trim().toUpperCase() : null;
}

export function normalizeRuleType(value) {
  const type = asUpper(value);
  return ["TERM", "MATRIX", "ENTITY", "THEME", "LIST"].includes(type) ? type : null;
}

export function normalizeRuleTrack(value) {
  const track = asUpper(value);
  return ["ELEMENT_BASED", "AUTHORITATIVE_METADATA"].includes(track) ? track : null;
}

export function canMutateRuleType(type) {
  return RULE_TYPES_MUTABLE.has(String(type || "").toUpperCase());
}

export function ensureMutableDraftStatus(status) {
  return STATUS_MUTABLE.has(String(status || "").toUpperCase());
}

export function buildDraftPayload({ ruleType, body }) {
  const normalizedScope = Array.isArray(body?.scope)
    ? body.scope.filter((item) => typeof item === "string" && item.trim())
    : [];
  const type = normalizeRuleType(ruleType);

  const normalizedSelector = body?.selector && typeof body.selector === 'object'
    ? body.selector
    : {
      selectorType: body?.elementId || body?.elementIds ? 'EXPLICIT_LIST' : body?.groupId || body?.collectionId ? 'GROUP' : body?.tag || body?.tags ? 'TAG' : 'TERM_QUERY',
      ...(body?.elementId ? { elementIds: [String(body.elementId)] } : {}),
      ...(Array.isArray(body?.elementIds) ? { elementIds: body.elementIds.map((item) => String(item)) } : {}),
      ...(body?.tag ? { tags: [String(body.tag)] } : {}),
      ...(Array.isArray(body?.tags) ? { tags: body.tags.map((item) => String(item)) } : {}),
      ...(body?.groupId ? { groupIds: [String(body.groupId)] } : {}),
      ...(body?.collectionId ? { groupIds: [String(body.collectionId)] } : {}),
      query: {
        enabled: true,
        ...(body?.dimension1 ? { dimension: String(body.dimension1) } : {}),
        ...(body?.level ? { level: String(body.level).toUpperCase() } : {}),
      },
    };
  if (type === "TERM") {
    return {
      canonical: body?.canonical ? String(body.canonical).trim() : null,
      language: body?.language == null ? null : String(body.language),
      matchMode: body?.matchMode == null ? "WORD" : String(body.matchMode).toUpperCase(),
      semantics: body?.semantics == null ? null : String(body.semantics),
      summary: body?.summary == null ? null : String(body.summary),
      dimension1: body?.dimension1 == null ? null : String(body.dimension1),
      dimension2: body?.dimension2 == null ? null : String(body.dimension2),
      level: body?.level == null ? null : String(body.level).toUpperCase(),
      scope: normalizedScope,
      selector: normalizedSelector,
    };
  }
  if (type === "LIST") {
    const listType = String(body?.listType || "BLOCKLIST").toUpperCase();
    return {
      listType: ["ALLOWLIST", "WHITELIST"].includes(listType) ? "ALLOWLIST" : "BLOCKLIST",
      matchKey: body?.matchKey == null ? null : String(body.matchKey),
      matchMode: "EXACT",
      summary: body?.summary == null ? null : String(body.summary),
      dimension1: body?.dimension1 == null ? null : String(body.dimension1),
      dimension2: body?.dimension2 == null ? null : String(body.dimension2),
      level: body?.level == null ? null : String(body.level).toUpperCase(),
      scope: normalizedScope,
    };
  }
  if (type === "MATRIX") {
    const order = String(body?.order || "ANY").toUpperCase();
    return {
      anchors: Array.isArray(body?.anchors) ? body.anchors : [],
      contexts: Array.isArray(body?.contexts) ? body.contexts : [],
      slop: Number.isFinite(Number(body?.slop)) ? Number(body.slop) : null,
      order,
      window: body?.window == null ? "WINDOW" : String(body.window),
      matchMode: order === "ORDERED" ? "ORDERED_DISTANCE" : "UNORDERED_DISTANCE",
      semantics: body?.semantics == null ? null : String(body.semantics),
      summary: body?.summary == null ? null : String(body.summary),
      dimension1: body?.dimension1 == null ? null : String(body.dimension1),
      dimension2: body?.dimension2 == null ? null : String(body.dimension2),
      level: body?.level == null ? null : String(body.level).toUpperCase(),
      scope: normalizedScope,
    };
  }
  return body && typeof body === "object" ? body : {};
}

export function computeManagementRulesetHash({ baseExecutionRulesetHash, tenantId, drafts }) {
  const payload = {
    tenantId: Number(tenantId),
    baseExecutionRulesetHash,
    drafts: (Array.isArray(drafts) ? drafts : [])
      .map((draft) => ({
        id: draft.id,
        ruleType: draft.ruleType,
        ruleTrack: draft.ruleTrack,
        status: draft.status,
        payloadJson: draft.payloadJson,
      }))
      .sort((a, b) => String(a.id).localeCompare(String(b.id))),
  };
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

// Backward-compatible alias.
export function computeDraftRulesetHash({ baseRulesetHash, tenantId, drafts }) {
  return computeManagementRulesetHash({
    baseExecutionRulesetHash: baseRulesetHash,
    tenantId,
    drafts,
  });
}

export async function resolveCurrentExecutionRulesetHash({ deps, req }) {
  const response = await listMachineReviewRules({ deps, req, query: {} });
  const firstHash = response.items.find((item) => item?.rulesetHash)?.rulesetHash;
  return firstHash || null;
}

// Backward-compatible alias.
export async function resolveCurrentRulesetHash({ deps, req }) {
  return resolveCurrentExecutionRulesetHash({ deps, req });
}
