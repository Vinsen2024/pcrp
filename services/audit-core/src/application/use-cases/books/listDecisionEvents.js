import { buildError, ensureTenant, parseOptionalInt } from "../assets/helpers.js";
import { resolveSensitiveLibrarySnapshot } from "../machineReview/sensitiveLibrarySnapshot.js";
import { detectListByIsbn } from "../../../domain/machineReview/detectors/detectListByIsbn.js";

const DEFAULT_KIND = "LIST_DECISION";
const DEFAULT_LIMIT = 5;

function resolveKind(rawKind) {
  const kind = String(rawKind || "").trim();
  return kind || DEFAULT_KIND;
}

function resolveLimit(rawLimit) {
  if (rawLimit == null || rawLimit === "") return DEFAULT_LIMIT;
  const parsed = Number.parseInt(String(rawLimit), 10);
  return Number.isFinite(parsed) ? parsed : DEFAULT_LIMIT;
}

function extractIsbn(event, fallbackIsbn) {
  const detailsIsbn = event?.details?.isbn;
  if (detailsIsbn != null && String(detailsIsbn).trim()) return String(detailsIsbn).trim();
  if (event?.isbn != null && String(event.isbn).trim()) return String(event.isbn).trim();
  if (fallbackIsbn != null && String(fallbackIsbn).trim()) return String(fallbackIsbn).trim();
  return "";
}

export async function listDecisionEvents({ deps, req }) {
  const { tenantId, error: tenantError } = ensureTenant(req);
  if (tenantError) return tenantError;
  const bookId = parseOptionalInt(req.params.bookId);
  if (!Number.isFinite(bookId)) {
    return buildError("BOOK_ID_INVALID", "bookId must be a number", { bookId: req.params.bookId });
  }
  const taskId = parseOptionalInt(req.query.taskId);
  if (taskId != null && !Number.isFinite(taskId)) {
    return buildError("TASK_ID_INVALID", "taskId must be a number", { taskId: req.query.taskId });
  }

  const kind = resolveKind(req.query.kind);
  const limit = resolveLimit(req.query.limit);

  const [items, snapshot, fallbackTask] = await Promise.all([
    deps.reviewDecisionEventRepo.listEvents({
      tenantId,
      bookId,
      taskId,
      kind,
      limit,
    }),
    resolveSensitiveLibrarySnapshot(deps, tenantId),
    deps.taskRepo.findFirstTask({
      where: { tenantId: Number(tenantId), bookId: Number(bookId) },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    }),
  ]);

  const fallbackIsbn = fallbackTask?.isbn ? String(fallbackTask.isbn) : "";
  const listsSnapshot = snapshot?.lists || { groups: [], items: [] };

  const enriched = items.map((event) => {
    if (event.kind !== DEFAULT_KIND) return event;
    const isbn = extractIsbn(event, fallbackIsbn);
    if (!isbn) return { ...event, stillMatches: false };
    const match = detectListByIsbn(isbn, listsSnapshot);
    return {
      ...event,
      stillMatches: Boolean(match?.matched),
    };
  });

  return {
    status: 200,
    body: {
      ok: true,
      items: enriched,
    },
  };
}

export default listDecisionEvents;
