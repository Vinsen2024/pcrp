import { normalizeBinding, normalizePendingPayload } from "./pendingUtils.js";

export async function createPendingElement({ deps, actor, body }) {
  const tenantId = actor?.tenantId;
  if (!tenantId) {
    const error = new Error("tenantId is required");
    error.status = 400;
    throw error;
  }
  const binding = normalizeBinding(body?.binding);
  const normalized = normalizePendingPayload({
    elementType: body?.elementType,
    elementPayload: body?.elementPayload,
  });
  return deps.sensitivePendingRepo.createPending({
    tenantId,
    elementType: normalized.elementType,
    payload: normalized.payload,
    binding,
    createdBy: actor?.id,
  });
}

export default createPendingElement;
