import {
  consumeDecisionIfNeeded,
  resolveReusablePassForeverDecision,
  toDecisionDto,
} from "../../services/reviewDecisionService.js";
import { parseCustomerId } from "./helpers.js";

async function resolveBookId({ deps, bookIdParam }) {
  const numeric = Number(bookIdParam);
  if (Number.isFinite(numeric)) return numeric;
  const ensured = await deps.bookRepo.ensureBookByIsbn({ isbn: String(bookIdParam) });
  return ensured.id;
}

export async function getBookDecision({ deps, req }) {
  const bookId = await resolveBookId({ deps, bookIdParam: req.params.bookId });
  const customerId = parseCustomerId(req.query.customerId);

  const decision = await resolveReusablePassForeverDecision({ deps, bookId, customerId });
  if (!decision) {
    return { status: 200, body: { decision: null } };
  }

  const consumed = await consumeDecisionIfNeeded({ deps, decisionId: decision.id, reason: "API_USED" });
  return { status: 200, body: { decision: toDecisionDto(consumed ?? decision) } };
}
