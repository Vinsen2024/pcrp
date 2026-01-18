#!/usr/bin/env bash
set -euo pipefail

BASE="${BASE_URL:-http://localhost:3000}"
ADMIN_TOKEN="${ADMIN_TOKEN:?set ADMIN_TOKEN}"
TENANT_TOKEN="${TENANT_TOKEN:?set TENANT_TOKEN}"
AI_CHECK_PATH="${AI_CHECK_PATH:-/api/ai/config}"
FEATURE="${FEATURE:-AI}"

echo "[1] auth/me check..."
curl -sf -H "Authorization: Bearer $TENANT_TOKEN" "$BASE/api/auth/me" | grep -E '"tenantId"|tenantId' >/dev/null
echo "PASS auth/me has tenantId"

echo "[2] get tenantId from ops..."
TENANT_ID="$(curl -sf -H "Authorization: Bearer $ADMIN_TOKEN" "$BASE/api/ops/tenants" | sed -n 's/.*\"id\":\([0-9]\+\).*/\1/p' | head -n 1)"
if [ -z "$TENANT_ID" ]; then echo "FAIL: cannot parse tenantId"; exit 1; fi
echo "Using tenantId=$TENANT_ID"

echo "[3] disable feature $FEATURE..."
curl -sf -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -X PUT -d '{"enabled":false,"quota":0}' \
  "$BASE/api/ops/tenants/$TENANT_ID/entitlements/$FEATURE" >/dev/null

echo "[4] tenant call should be 403..."
code="$(curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $TENANT_TOKEN" "$BASE$AI_CHECK_PATH")"
if [ "$code" != "403" ]; then echo "FAIL expected 403 got $code"; exit 1; fi
echo "PASS disabled => 403"

echo "[5] enable feature $FEATURE quota=1..."
curl -sf -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -X PUT -d '{"enabled":true,"quota":1}' \
  "$BASE/api/ops/tenants/$TENANT_ID/entitlements/$FEATURE" >/dev/null

echo "[6] tenant call should be 200..."
code="$(curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $TENANT_TOKEN" "$BASE$AI_CHECK_PATH")"
if [ "$code" != "200" ]; then echo "FAIL expected 200 got $code"; exit 1; fi
echo "PASS enabled => 200"

echo "ALL PASS"
