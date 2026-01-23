#!/usr/bin/env bash
set -e

echo "🔎 checking forbidden legacy imports..."

FORBIDDEN=$(rg "server/src/services|server/src/utils|server/src/shared" services/audit-core/src \
  | rg -v "infrastructure/(metering|storage|persistence)/legacy|prisma/client.js" || true)

if [ -n "$FORBIDDEN" ]; then
  echo "❌ Forbidden legacy imports detected:"
  echo "$FORBIDDEN"
  exit 1
fi

echo "✅ legacy import guard passed"
