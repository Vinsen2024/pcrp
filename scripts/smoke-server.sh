#!/usr/bin/env bash
set -e

node services/audit-core/server/src/index.js &
PID=$!
sleep 2
curl -f http://localhost:3000/healthz
kill $PID

echo "✅ server smoke ok"
