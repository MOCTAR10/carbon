#!/usr/bin/env bash
# Shared helpers for the CarbonTrack VPS deploy scripts.
# Sourced by deploy.sh / rollback.sh / backup.sh / smoke.sh / bootstrap-vps.sh.
set -Eeuo pipefail

log()  { printf '[%s] %s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$*"; }
warn() { printf '[%s] WARN: %s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$*" >&2; }
die()  { printf '[%s] ERROR: %s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$*" >&2; exit 1; }

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || die "commande manquante : $1"
}

require_var() {
  local name=$1
  [[ -n "${!name:-}" ]] || die "variable requise non définie : $name"
}

# Read one KEY=value from a .env file without executing it (secrets stay data, not code).
env_get() {
  local key=$1 file=$2 line
  [[ -f "$file" ]] || return 0
  line=$(grep -E "^[[:space:]]*${key}=" "$file" | tail -n 1 || true)
  [[ -n "$line" ]] || return 0
  line=${line#*=}
  line=${line%$'\r'}
  if [[ "$line" == \"*\" || "$line" == \'*\' ]]; then
    line=${line:1:${#line}-2}
  fi
  printf '%s' "$line"
}

# Export the database settings the app and pg_dump/psql understand.
load_db_env() {
  local file=$1 key value
  [[ -f "$file" ]] || die "fichier d'environnement introuvable : $file"
  for key in DATABASE_URL PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE; do
    value=$(env_get "$key" "$file")
    [[ -n "$value" ]] && export "$key=$value"
  done
}

# A deploy must never mix two releases: one lock per APP_ROOT.
acquire_lock() {
  local app_root=$1
  mkdir -p "$app_root"
  exec 9>"$app_root/.deploy.lock"
  flock -n 9 || die "un déploiement est déjà en cours (verrou $app_root/.deploy.lock)"
}

# Keep $KEEP latest release directories, never deleting the current target.
prune_releases() {
  local releases_dir=$1 current_link=$2 keep=${3:-5}
  local current target dir
  local -a entries=()
  current=$(readlink -f "$current_link" 2>/dev/null || true)
  shopt -s nullglob
  entries=("$releases_dir"/*)
  shopt -u nullglob
  (( ${#entries[@]} )) || return 0
  ls -1dt "${entries[@]}" 2>/dev/null | tail -n +$((keep + 1)) | while read -r dir; do
    target=$(readlink -f "$dir" 2>/dev/null || true)
    [[ -n "$current" && "$target" == "$current" ]] && continue
    log "suppression de l'ancienne release $(basename "$dir")"
    rm -rf -- "$dir"
  done
}

node_major() {
  node -p 'process.versions.node.split(".")[0]'
}
