#!/usr/bin/env bash
set -uo pipefail

API_BASE=${API_BASE:-http://localhost:3000}
ADMIN_USER=${ADMIN_USER:-admin}
ADMIN_PASS=${ADMIN_PASS:-admin123}

fail_count=0

log() {
  echo "[smoke] $*"
}

pass() {
  echo "PASS: $*"
}

fail() {
  echo "FAIL: $*"
  fail_count=$((fail_count + 1))
}

require_command() {
  local name="$1"
  if ! command -v "$name" >/dev/null 2>&1; then
    fail "missing dependency: ${name}"
    return 1
  fi
  return 0
}

require_node_module() {
  local module="$1"
  node -e "require('${module}')" >/dev/null 2>&1 || {
    fail "missing node module: ${module} (run npm install)"
    return 1
  }
}

json_get() {
  local expr="$1"
  python - "$expr" <<'PY'
import json
import sys

expr = sys.argv[1]
raw = sys.stdin.read()
try:
    data = json.loads(raw) if raw else {}
except json.JSONDecodeError:
    print("")
    sys.exit(0)

current = data
for part in expr.split("."):
    if isinstance(current, list):
        try:
            idx = int(part)
            current = current[idx]
        except (ValueError, IndexError):
            current = None
            break
    elif isinstance(current, dict):
        current = current.get(part)
    else:
        current = None
    if current is None:
        break

if current is None:
    print("")
elif isinstance(current, (dict, list)):
    print(json.dumps(current))
else:
    print(current)
PY
}

require_token() {
  local login_json
  login_json=$(curl -sS -H "Content-Type: application/json" \
    -d "{\"username\":\"${ADMIN_USER}\",\"password\":\"${ADMIN_PASS}\"}" \
    "${API_BASE}/api/auth/login") || true
  local token
  token=$(printf '%s' "$login_json" | json_get "token")
  if [[ -z "$token" ]]; then
    local preview
    preview=$(printf '%s' "$login_json" | tr '\n' ' ' | cut -c1-200)
    fail "login failed; check API_BASE or credentials (ADMIN_USER/ADMIN_PASS). response: ${preview}"
    echo ""
    return 1
  fi
  echo "$token"
  return 0
}

check_health() {
  log "checking health endpoint"
  if curl -fsS "${API_BASE}/healthz" >/dev/null; then
    pass "healthz reachable"
  else
    fail "healthz unreachable"
  fi
}

test_keywords_rule() {
  log "testing sensitive term -> machine review hit"
  local token
  token=$(require_token) || return 1

  local term
  term="smoke-term-$(date +%s)"
  local create_json
  create_json=$(curl -sS -H "Content-Type: application/json" \
    -H "Authorization: Bearer ${token}" \
    -d "{\"term\":\"${term}\",\"category\":\"SMOKE\"}" \
    "${API_BASE}/api/sensitive-terms") || true
  local create_ok
  create_ok=$(printf '%s' "$create_json" | json_get "ok")
  if [[ "$create_ok" != "True" && "$create_ok" != "true" ]]; then
    fail "create sensitive term failed"
    return 1
  fi

  local tasks_json
  tasks_json=$(curl -sS -H "Authorization: Bearer ${token}" \
    "${API_BASE}/api/tasks?status=PENDING&pageSize=1") || true
  local task_id
  task_id=$(printf '%s' "$tasks_json" | json_get "items.0.id")
  if [[ -z "$task_id" ]]; then
    fail "no pending task found for machine review"
    return 1
  fi

  local run_json
  run_json=$(curl -sS -H "Content-Type: application/json" \
    -H "Authorization: Bearer ${token}" \
    -d "{\"taskId\":\"${task_id}\",\"segments\":[{\"source\":\"TEXT\",\"text\":\"Smoke check ${term} in content\"}]}" \
    "${API_BASE}/api/machine-review/run") || true
  local hits
  hits=$(printf '%s' "$run_json" | json_get "summary.totalHits")
  if [[ -n "$hits" && "$hits" != "0" ]]; then
    pass "machine review hit sensitive term"
  else
    fail "machine review did not report hits"
  fi

  export SMOKE_TERM="$term"
}

test_import_or_scan_text() {
  log "testing import task -> machine review"
  local token
  token=$(require_token) || return 1

  local term
  term="${SMOKE_TERM:-smoke-import-term-$(date +%s)}"

  local ts
  ts=$(date +%s)
  local isbn
  isbn="9780000${ts: -6}"
  local title
  title="Smoke Import ${ts}"

  local tmp_dir
  tmp_dir=$(mktemp -d)
  local xlsx_file
  xlsx_file="${tmp_dir}/import.xlsx"

  node - <<'NODE' "$xlsx_file" "$isbn" "$title"
const XLSX = require("xlsx");
const [out, isbn, title] = process.argv.slice(2);
const data = [
  ["ISBN(必填)", "书名", "作者", "出版社", "机审结果", "出版时间", "装帧", "封面图"],
  [isbn, title, "Smoke Author", "Smoke Publisher", "", "2026-01", "平装", ""],
];
const ws = XLSX.utils.aoa_to_sheet(data);
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, "导入模板");
XLSX.writeFile(wb, out);
NODE

  local import_json
  import_json=$(curl -sS -H "Authorization: Bearer ${token}" \
    -F "file=@${xlsx_file}" \
    "${API_BASE}/api/import/tasks?taskType=ORDER&source=RBS") || true
  local import_ok
  import_ok=$(printf '%s' "$import_json" | json_get "ok")
  if [[ "$import_ok" != "True" && "$import_ok" != "true" ]]; then
    fail "import task failed (check ADMIN role + import endpoint)"
    rm -rf "$tmp_dir"
    return 1
  fi

  local tasks_json
  tasks_json=$(curl -sS -H "Authorization: Bearer ${token}" \
    "${API_BASE}/api/tasks?isbn=${isbn}&taskType=ORDER&source=RBS&pageSize=1") || true
  local task_id
  task_id=$(printf '%s' "$tasks_json" | json_get "items.0.id")
  if [[ -z "$task_id" ]]; then
    fail "imported task not found"
    rm -rf "$tmp_dir"
    return 1
  fi

  local run_json
  run_json=$(curl -sS -H "Content-Type: application/json" \
    -H "Authorization: Bearer ${token}" \
    -d "{\"taskId\":\"${task_id}\",\"segments\":[{\"source\":\"TEXT\",\"text\":\"Imported book scan includes ${term}\"}]}" \
    "${API_BASE}/api/machine-review/run") || true
  local hits
  hits=$(printf '%s' "$run_json" | json_get "summary.totalHits")
  if [[ -n "$hits" && "$hits" != "0" ]]; then
    pass "imported task machine review hit"
  else
    fail "imported task machine review did not report hits"
  fi

  rm -rf "$tmp_dir"
}

require_command curl || exit 1
require_command python || exit 1
require_command node || exit 1
require_node_module xlsx || exit 1

check_health

test_keywords_rule || true

test_import_or_scan_text || true

if [[ "$fail_count" -gt 0 ]]; then
  log "smoke checks failed: ${fail_count}"
  exit 1
fi

log "smoke checks passed"
