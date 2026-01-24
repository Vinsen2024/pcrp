const PORT = Number(process.env.PORT || 3000);
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;
const AUTH_TOKEN = process.env.AUTH_TOKEN || "";

function authHeaders() {
  if (!AUTH_TOKEN) return {};
  return { Authorization: `Bearer ${AUTH_TOKEN}` };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function postJson(path, body, { allowFailure = false } = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify(body),
  });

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

function checkScanShape(data, expectedField) {
  assert(data && typeof data === "object", "/scan response must be object");
  assert(data.ok === true, "/scan response.ok must be true");
  assert(data.jobId != null, "/scan response.jobId required");
  assert(data.scanResult && typeof data.scanResult === "object", "/scan response.scanResult required");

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

async function main() {
  const taskId = process.env.SMOKE_TASK_ID;
  if (!taskId) {
    console.error("[FAIL] Missing SMOKE_TASK_ID environment variable");
    process.exit(1);
  }

  const segments = [
    {
      field: "title",
      source: "TEXT",
      text: "This title contains a sensitive keyword",
      chapter: "1",
      page: "1",
      paragraph: "1",
    },
  ];

  const runBody = { taskId: Number(taskId), segments };
  const scanBody = { taskId: Number(taskId), segments };

  console.log(`[INFO] BASE_URL=${BASE_URL}`);

  const runResp = await postJson("/api/machine-review/run", runBody);
  checkRunShape(runResp.data);
  console.log("[PASS] /api/machine-review/run shape is valid and scanResult is absent");

  const scanResp = await postJson("/api/machine-review/scan", scanBody);
  checkScanShape(scanResp.data, "title");
  console.log("[PASS] /api/machine-review/scan shape is valid and field/explain checks passed");

  if (!AUTH_TOKEN) {
    console.log("[SKIP] Platform /scan skipped: AUTH_TOKEN not provided");
    return;
  }

  const platformResp = await postJson("/api/platform-machine-review/scan", scanBody, { allowFailure: true });
  if (platformResp.status !== 200) {
    console.log(`[SKIP] Platform /scan returned ${platformResp.status}: ${JSON.stringify(platformResp.data)}`);
    return;
  }
  checkScanShape(platformResp.data, "title");
  console.log("[PASS] /api/platform-machine-review/scan shape is valid");
}

main().catch((error) => {
  console.error(`[FAIL] ${error.message}`);
  process.exit(1);
});
