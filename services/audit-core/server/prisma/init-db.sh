#!/bin/sh
set -eu

DB_RESET_ON_START="${DB_RESET_ON_START:-false}"
PRISMA_SCHEMA_PATH="./prisma/schema.prisma"
CONFIG_PATH="./prisma.config.ts"
OUTPUT_FILE="/tmp/prisma-deploy.log"

log() {
  echo "[db-init] $*"
}

verify_required_columns() {
  log "verify required columns"
  node ./prisma/verify-required-columns.mjs
  log "required columns verified"
}

run_seed_if_present() {
  if node -e "const pkg = require('./package.json'); process.exit(pkg.scripts && pkg.scripts.seed ? 0 : 1)"; then
    log "seed start"
    npm run seed
    log "seed success"
  else
    log "seed skipped (no seed script)"
  fi
}

log "DB init start"

if [ "$DB_RESET_ON_START" = "true" ]; then
  log "reset enabled, running prisma migrate reset"
  if npx prisma migrate reset --force --skip-seed --schema "$PRISMA_SCHEMA_PATH" --config "$CONFIG_PATH"; then
    log "migrate reset success"
  else
    log "migrate reset failed"
    exit 1
  fi
  verify_required_columns
  run_seed_if_present
  exit 0
fi

log "reset disabled, running prisma migrate deploy"
if npx prisma migrate deploy --schema "$PRISMA_SCHEMA_PATH" --config "$CONFIG_PATH" 2>&1 | tee "$OUTPUT_FILE"; then
  log "migrate deploy success"
  verify_required_columns
  run_seed_if_present
  exit 0
fi

if grep -q "P3005" "$OUTPUT_FILE"; then
  log "detected P3005: database schema not empty"
  log "This database is an existing schema not managed by Prisma migrations."
  log "Choose one of the following actions:"
  log "  a) (local/test) set DB_RESET_ON_START=true to run prisma migrate reset --force"
  log "  b) (production) baseline the existing schema manually, e.g.:"
  log "     npx prisma migrate resolve --applied <baseline_migration_name>"
  log "     npx prisma migrate deploy --schema $PRISMA_SCHEMA_PATH --config $CONFIG_PATH"
  exit 1
fi

log "migrate deploy failed"
cat "$OUTPUT_FILE"
exit 1
