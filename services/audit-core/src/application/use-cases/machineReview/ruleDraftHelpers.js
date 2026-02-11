import crypto from "crypto";
import { listMachineReviewRules } from "./listMachineReviewRules.js";

const RULE_TYPES_MUTABLE = new Set(["TERM", "MATRIX"]);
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
  const type = normalizeRuleType(ruleType);
  if (type === "TERM") {
    return {
      canonical: body?.canonical ? String(body.canonical).trim() : null,
      elementId: body?.elementId == null ? null : String(body.elementId),
      language: body?.language == null ? null : String(body.language),
      semantics: body?.semantics == null ? null : String(body.semantics),
      summary: body?.summary == null ? null : String(body.summary),
    };
  }
  if (type === "MATRIX") {
    return {
      anchors: Array.isArray(body?.anchors) ? body.anchors : [],
      contexts: Array.isArray(body?.contexts) ? body.contexts : [],
      slop: Number.isFinite(Number(body?.slop)) ? Number(body.slop) : null,
      order: body?.order == null ? "ANY" : String(body.order),
      window: body?.window == null ? "WINDOW" : String(body.window),
      semantics: body?.semantics == null ? null : String(body.semantics),
      summary: body?.summary == null ? null : String(body.summary),
      scope: body?.scope == null ? "WINDOW" : String(body.scope),
    };
  }
  return body && typeof body === "object" ? body : {};
}

export function computeDraftRulesetHash({ baseRulesetHash, tenantId, drafts }) {
  const payload = {
    tenantId: Number(tenantId),
    baseRulesetHash,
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

export async function resolveCurrentRulesetHash({ deps, req }) {
  const response = await listMachineReviewRules({ deps, req, query: {} });
  const firstHash = response.items.find((item) => item?.rulesetHash)?.rulesetHash;
  return firstHash || null;
}
