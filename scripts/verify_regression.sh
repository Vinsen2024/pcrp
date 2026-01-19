#!/usr/bin/env bash
set -euo pipefail

BASE_URL=${BASE_URL:-http://localhost:3000}
AI_CHECK_PATH=${AI_CHECK_PATH:-/api/ai/config}
ADMIN_TOKEN=${ADMIN_TOKEN:?ADMIN_TOKEN is required}
TENANT_TOKEN=${TENANT_TOKEN:?TENANT_TOKEN is required}

function get_tenant_id() {
  curl -s "${BASE_URL}/api/auth/me" \
    -H "Authorization: Bearer ${TENANT_TOKEN}" \
    -H "Content-Type: application/json" \
    | python - <<'PY'
import json
import sys

payload = json.load(sys.stdin)
user = payload.get("user") or {}
tenant_id = user.get("tenantId")
if not tenant_id:
    print("missing tenantId", file=sys.stderr)
    sys.exit(1)
print(tenant_id)
PY
}

TENANT_ID=$(get_tenant_id)

echo "Tenant ID: ${TENANT_ID}"

echo "Disable AI entitlement"
curl -s -X PUT "${BASE_URL}/api/ops/tenants/${TENANT_ID}/entitlements/AI" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"enabled":false,"quota":0}' > /dev/null

status=$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}${AI_CHECK_PATH}" \
  -H "Authorization: Bearer ${TENANT_TOKEN}")
if [ "$status" != "403" ]; then
  echo "Expected 403 when AI entitlement disabled, got ${status}" >&2
  exit 1
fi

echo "Enable AI entitlement quota=1"
curl -s -X PUT "${BASE_URL}/api/ops/tenants/${TENANT_ID}/entitlements/AI" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"enabled":true,"quota":1}' > /dev/null

status=$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}${AI_CHECK_PATH}" \
  -H "Authorization: Bearer ${TENANT_TOKEN}")
if [ "$status" != "200" ]; then
  echo "Expected 200 when AI entitlement enabled, got ${status}" >&2
  exit 1
fi

echo "Regression checks passed."
