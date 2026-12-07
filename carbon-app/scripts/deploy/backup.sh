#!/usr/bin/env bash
# Logical PostgreSQL dump + uploads archive before every release.
# Usage: backup.sh <label>
set -Eeuo pipefail

SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=lib.sh
. "$SCRIPT_DIR/lib.sh"

LABEL=${1:-manual}
APP_ROOT=${APP_ROOT:-/var/www/carbontrack}
SHARED_DIR=${SHARED_DIR:-$APP_ROOT/shared}
ENV_FILE=${ENV_FILE:-$SHARED_DIR/.env.local}
BACKUP_DIR=${BACKUP_DIR:-$SHARED_DIR/backups}
RETENTION_DAYS=${BACKUP_RETENTION_DAYS:-14}

require_cmd pg_dump
require_cmd tar
load_db_env "$ENV_FILE"

mkdir -p "$BACKUP_DIR"
umask 077
chmod 700 "$BACKUP_DIR"
STAMP=$(date -u '+%Y%m%dT%H%M%SZ')
SAFE_LABEL=$(printf '%s' "$LABEL" | tr -c 'A-Za-z0-9._-' '-')
DB_DUMP="$BACKUP_DIR/db-${STAMP}-${SAFE_LABEL}.dump"
FILES_TAR="$BACKUP_DIR/files-${STAMP}-${SAFE_LABEL}.tar.gz"

log "sauvegarde PostgreSQL → $DB_DUMP"
if [[ -n "${DATABASE_URL:-}" ]]; then
  pg_dump --format=custom --no-owner --no-privileges --file "$DB_DUMP" "$DATABASE_URL"
else
  pg_dump --format=custom --no-owner --no-privileges --file "$DB_DUMP"
fi
[[ -s "$DB_DUMP" ]] || die "le dump PostgreSQL est vide : $DB_DUMP"

log "sauvegarde des fichiers téléversés → $FILES_TAR"
tar -czf "$FILES_TAR" \
  -C "$SHARED_DIR" \
  --warning=no-file-changed \
  uploads logos private-uploads 2>/dev/null || die "archive des uploads impossible"

# Retention: DB dumps and file archives older than $RETENTION_DAYS.
find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'db-*.dump' -o -name 'files-*.tar.gz' \) \
  -mtime +"$RETENTION_DAYS" -print -delete || true

log "sauvegardes OK : $(du -h "$DB_DUMP" | cut -f1) DB, $(du -h "$FILES_TAR" | cut -f1) fichiers"
