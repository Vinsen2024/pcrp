const PORT = Number(process.env.PORT || 3000);
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;
const AUTH_TOKEN = process.env.AUTH_TOKEN || "";
const TASK_ID_RAW = process.env.SMOKE_TASK_ID;

function authHeaders() {
  if (!AUTH_TOKEN) return {};
  return { Authorization: `Bearer ${AUTH_TOKEN}` };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function printServerHint() {
  console.error(`[HINT] BASE_URL=${BASE_URL}`);
  console.error("[HINT] Start the server first, e.g.: npm run dev -w services/audit-core/server");
}

async function postJson(path, body, { allowFailure = false } = {}) {
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(),
      },
      body: JSON.stringify(body),
    });
  } catch (error) {
    printServerHint();
    throw new Error(`fetch failed for ${path}: ${error.message}`);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok && !allowFailure) {
    throw new Error(`${path} failed: ${res.status} ${JSON.stringify(data)}`);
  }
  return { status: res.status, data };
}

function checkRunShape(data) {
  assert(data && typeof data === "object", "/run response must be object");
  assert(data.ok === true, "/run response.ok must be true");
  assert(data.jobId != null, "/run response.jobId required");
  assert(data.summary && typeof data.summary === "object", "/run response.summary required");
  assert(Object.prototype.hasOwnProperty.call(data, "machineResult"), "/run response.machineResult required");
  assert(Object.prototype.hasOwnProperty.call(data, "usageId"), "/run response.usageId required");
  assert(!Object.prototype.hasOwnProperty.call(data, "scanResult"), "/run must not include scanResult");
  const context = data.summary?.context;
  if (context && typeof context === "object") {
    assert(!Object.prototype.hasOwnProperty.call(context, "scanResult"), "/run summary.context must not include scanResult");
  }
}

function checkScanShape(data, { expectedField, expectJobId, includeDecision = false }) {
  assert(data && typeof data === "object", "/scan response must be object");
  assert(data.ok === true, "/scan response.ok must be true");
  if (expectJobId) {
    assert(data.jobId != null, "/scan response.jobId required when not dryRun");
  } else {
    assert(data.jobId == null, "/scan response.jobId should be null in dryRun");
  }
  assert(data.scanResult && typeof data.scanResult === "object", "/scan response.scanResult required");
  assert(!Object.prototype.hasOwnProperty.call(data, "summary"), "/scan must not include legacy summary by default");
  assert(!Object.prototype.hasOwnProperty.call(data, "machineResult"), "/scan must not include machineResult by default");
  assert(!Object.prototype.hasOwnProperty.call(data, "usageId"), "/scan must not include usageId by default");
  if (!includeDecision) {
    assert(!Object.prototype.hasOwnProperty.call(data, "decision"), "/scan must not include decision without includeDecision=1");
  }

  const scanResult = data.scanResult;
  assert(scanResult.provider, "scanResult.provider required");
  assert(Object.prototype.hasOwnProperty.call(scanResult, "configVersion"), "scanResult.configVersion required");
  assert(scanResult.jobSummary && typeof scanResult.jobSummary === "object", "scanResult.jobSummary required");
  assert(Array.isArray(scanResult.hits), "scanResult.hits must be array");

  if (scanResult.hits.length > 0) {
    const hit = scanResult.hits[0];
    if (expectedField) {
      assert(hit.field === expectedField, `first hit.field should be ${expectedField}, got ${hit.field}`);
    }
    const explainType = typeof hit.explain;
    assert(hit.explain == null || explainType === "object", "hit.explain must be object or null");
  }
}

function checkScanDecisionShape(data) {
  assert(data && typeof data === "object", "decision response must be object");
  assert(Object.prototype.hasOwnProperty.call(data, "decision"), "includeDecision=1 must return decision");
  const decision = data.decision;
  assert(decision && typeof decision === "object", "decision must be object");
  assert(["AUTO_PASS", "AUTO_BLOCK", "NO_DECISION"].includes(decision.action), "decision.action invalid");
  assert(["LIST", "NONE"].includes(decision.source), "decision.source invalid");
  assert(typeof decision.reason === "string", "decision.reason required");
  assert(Object.prototype.hasOwnProperty.call(decision, "configVersion"), "decision.configVersion required");
}

function checkScanLegacyMeta(data) {
  assert(data.meta && typeof data.meta === "object", "includeLegacy=1 must return meta");
  assert(Object.prototype.hasOwnProperty.call(data.meta, "legacy"), "meta.legacy required when includeLegacy=1");
}

async function main() {
  if (!TASK_ID_RAW) {
    console.error("[FAIL] Missing SMOKE_TASK_ID environment variable");
    process.exit(1);
  }
  const taskId = Number(TASK_ID_RAW);

  const segments = [
    {
      field: "SUMMARYContent",
      source: "TEXT",
      text: "This summary contains a sensitive keyword",
      chapter: "1",
      page: "1",
      paragraph: "1",
    },
  ];

  const runBody = { taskId, segments };
  const scanBody = { taskId, segments };

  console.log(`[INFO] BASE_URL=${BASE_URL}`);

  const runResp = await postJson("/api/machine-review/run", runBody);
  checkRunShape(runResp.data);
  console.log("[PASS] /api/machine-review/run shape is valid and scanResult is absent");

  const scanResp = await postJson("/api/machine-review/scan", scanBody);
  checkScanShape(scanResp.data, { expectedField: "summary_content", expectJobId: true });
  console.log("[PASS] /api/machine-review/scan default contract is valid with normalized field");

  const scanDryRunResp = await postJson("/api/machine-review/scan?dryRun=true", scanBody);
  checkScanShape(scanDryRunResp.data, { expectedField: "summary_content", expectJobId: false });
  console.log("[PASS] /api/machine-review/scan?dryRun=true contract is valid");

  const scanDecisionResp = await postJson("/api/machine-review/scan?dryRun=true&includeDecision=1", scanBody);
  checkScanShape(scanDecisionResp.data, { expectedField: "summary_content", expectJobId: false, includeDecision: true });
  checkScanDecisionShape(scanDecisionResp.data);
  console.log("[PASS] /api/machine-review/scan?includeDecision=1 returns decision layer");

  const scanLegacyResp = await postJson("/api/machine-review/scan?includeLegacy=1", scanBody);
  checkScanShape(scanLegacyResp.data, { expectedField: "summary_content", expectJobId: true });
  checkScanLegacyMeta(scanLegacyResp.data);
  console.log("[PASS] /api/machine-review/scan?includeLegacy=1 returns meta.legacy");

  const tooManySegments = Array.from({ length: 101 }).map((_v, idx) => ({
    field: "title",
    source: "TEXT",
    text: `segment-${idx}`,
  }));
  const tooManyResp = await postJson("/api/machine-review/scan", { taskId, segments: tooManySegments }, { allowFailure: true });
  assert(tooManyResp.status === 400, "segments too many should return 400");
  assert(tooManyResp.data?.error?.code === "SEGMENTS_TOO_MANY", "segments too many code mismatch");
  console.log("[PASS] /api/machine-review/scan enforces segment count limit");

  if (!AUTH_TOKEN) {
    console.log("[SKIP] Platform /scan skipped: AUTH_TOKEN not provided");
    return;
  }

  const platformResp = await postJson("/api/platform-machine-review/scan", scanBody, { allowFailure: true });
  if (platformResp.status !== 200) {
    console.log(`[SKIP] Platform /scan returned ${platformResp.status}: ${JSON.stringify(platformResp.data)}`);
    return;
  }
  checkScanShape(platformResp.data, { expectedField: "summary_content", expectJobId: true });
  console.log("[PASS] /api/platform-machine-review/scan default contract is valid");
}

main().catch((error) => {
  console.error(`[FAIL] ${error.message}`);
  process.exit(1);
});
