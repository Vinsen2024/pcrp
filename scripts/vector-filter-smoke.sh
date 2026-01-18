#!/usr/bin/env bash
set -euo pipefail

API_BASE=${API_BASE:-http://localhost:3000}
USERNAME=${VECTOR_FILTER_USER:-admin}
PASSWORD=${VECTOR_FILTER_PASSWORD:-admin123}

TOKEN=$(curl -s -X POST "${API_BASE}/api/auth/login" \
  -H 'Content-Type: application/json' \
  -d "{\"username\":\"${USERNAME}\",\"password\":\"${PASSWORD}\"}" \
  | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{console.log(JSON.parse(d).token||"");}catch(e){console.log("");}})')

if [[ -z "${TOKEN}" ]]; then
  echo "FAIL: could not obtain token"
  exit 1
fi

curl -fsS -X POST "${API_BASE}/api/vector-filter/evaluate" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer ${TOKEN}" \
  -d '{"text":"vector filter smoke test text","topic":"POLITICAL"}' \
  | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{const obj=JSON.parse(d);if(typeof obj.risk_score!=="number"||!obj.evidence){console.error("FAIL: invalid response",d);process.exit(1);} console.log("PASS: vector filter evaluate ok");})'
