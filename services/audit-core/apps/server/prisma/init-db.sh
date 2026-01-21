#!/bin/sh
set -eu

DB_RESET_ON_START="${DB_RESET_ON_START:-false}"
DB_PATH="./prisma/data/dev.db"
DB_DIR="$(dirname "$DB_PATH")"
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"

log() {
  echo "[db-init] $*"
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
mkdir -p "$DB_DIR"

if [ "$DB_RESET_ON_START" = "true" ]; then
  if [ -f "$DB_PATH" ]; then
    BACKUP_PATH="${DB_PATH}.${TIMESTAMP}.bak"
    cp "$DB_PATH" "$BACKUP_PATH"
    log "backup existing db to $BACKUP_PATH"
    rm -f "$DB_PATH"
  fi
  log "reset enabled, running migrate deploy"
  if npm run prisma:deploy; then
    log "migrate deploy success"
  else
    log "migrate deploy failed"
    exit 1
  fi
  run_seed_if_present
  exit 0
fi

log "reset disabled, running migrate deploy"
OUTPUT_FILE="/tmp/prisma-deploy.log"
if npm run prisma:deploy 2>&1 | tee "$OUTPUT_FILE"; then
  log "migrate deploy success"
  run_seed_if_present
  exit 0
fi

if grep -q "P3005" "$OUTPUT_FILE"; then
  log "detected P3005: database schema not empty"
  log "This database is an existing schema not managed by Prisma migrations."
  log "Choose one of the following actions:"
  log "  a) (local/test) set DB_RESET_ON_START=true to auto-reset the database"
  log "  b) (production) baseline the existing schema manually, e.g.:"
  log "     npx prisma@5.22.0 migrate resolve --applied <baseline_migration_name>"
  log "     npx prisma@5.22.0 migrate deploy"
  exit 1
fi

log "migrate deploy failed"
cat "$OUTPUT_FILE"
exit 1
