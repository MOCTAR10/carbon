#!/usr/bin/env bash
# Server-side atomic release for the Next.js web app.
#
# Called by .github/workflows/deploy.yml over SSH (or manually on the VPS).
# Order is deliberate: backup → stage → build → migrate → switch → smoke.
# Any failure after the symlink switch automatically restores the previous release.
#
# Required:
#   RELEASE_SHA=<40-char commit>  SOURCE_DIR=/path/to/incoming/<sha>
# Optional:
#   APP_ROOT=/var/www/carbontrack APP_NAME=carbontrack PORT=3000 KEEP_RELEASES=5
#   SKIP_BACKUP=1 (not recommended)
set -Eeuo pipefail

SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=lib.sh
. "$SCRIPT_DIR/lib.sh"

APP_ROOT=${APP_ROOT:-/var/www/carbontrack}
APP_NAME=${APP_NAME:-carbontrack}
PORT=${PORT:-3000}
export APP_ROOT
SHARED_DIR=${SHARED_DIR:-$APP_ROOT/shared}
ENV_FILE=${ENV_FILE:-$SHARED_DIR/.env.local}
RELEASES_DIR=${RELEASES_DIR:-$APP_ROOT/releases}
INCOMING_DIR=${INCOMING_DIR:-$APP_ROOT/incoming}
CURRENT_LINK=${CURRENT_LINK:-$APP_ROOT/current}
KEEP_RELEASES=${KEEP_RELEASES:-5}
SOURCE_DIR=${SOURCE_DIR:?SOURCE_DIR est requis}
RELEASE_SHA=${RELEASE_SHA:?RELEASE_SHA est requis}
export NODE_OPTIONS=${NODE_OPTIONS:---max-old-space-size=4096}

require_cmd node
require_cmd npm
require_cmd rsync
require_cmd curl
require_cmd flock
require_cmd pm2

[[ -f "$SOURCE_DIR/package.json" ]] || die "source invalide (package.json absent) : $SOURCE_DIR"
[[ -f "$ENV_FILE" ]] || die "fichier d'environnement absent : $ENV_FILE (créer shared/.env.local)"
[[ "$(node_major)" -ge 20 ]] || die "Node >= 20 requis (installé : $(node --version))"
[[ "$(id -u)" -ne 0 ]] || die "exécuter en tant qu'utilisateur applicatif, pas root"

load_db_env "$ENV_FILE"
[[ -n "${DATABASE_URL:-}${PGDATABASE:-}" ]] || die "aucune configuration base de données dans $ENV_FILE"

RELEASE_ID="$(date -u '+%Y%m%dT%H%M%SZ')-${RELEASE_SHA:0:7}"
RELEASE_DIR="$RELEASES_DIR/$RELEASE_ID"
LOG_DIR="$SHARED_DIR/logs"
LOG_FILE="$LOG_DIR/deploy-$RELEASE_ID.log"

mkdir -p "$RELEASES_DIR" "$LOG_DIR" "$SHARED_DIR/uploads" "$SHARED_DIR/logos" "$SHARED_DIR/private-uploads" "$SHARED_DIR/backups" "$INCOMING_DIR"
chmod 700 "$SHARED_DIR/private-uploads" "$SHARED_DIR/backups" 2>/dev/null || true
chmod 750 "$SHARED_DIR" "$SHARED_DIR/uploads" "$SHARED_DIR/logos" "$SHARED_DIR/logs" 2>/dev/null || true
exec > >(tee -a "$LOG_FILE") 2>&1

acquire_lock "$APP_ROOT"

PREVIOUS_TARGET=""
SWITCHED=0
PRE_PID=""

rollback_release() {
  trap - EXIT
  if [[ -z "$PREVIOUS_TARGET" || ! -d "$PREVIOUS_TARGET" ]]; then
    warn "aucune release précédente vers laquelle revenir"
    exit 1
  fi
  warn "restauration de la release précédente : $PREVIOUS_TARGET"
  ln -sfn "$PREVIOUS_TARGET" "$CURRENT_LINK"
  cp -f "$PREVIOUS_TARGET/ecosystem.config.js" "$APP_ROOT/ecosystem.config.js" 2>/dev/null || true
  local previous_sha
  previous_sha=$(cat "$PREVIOUS_TARGET/.deploy-sha" 2>/dev/null || echo unknown)
  APP_COMMIT="$previous_sha" PORT="$PORT" \
    pm2 startOrReload "$APP_ROOT/ecosystem.config.js" --env production --update-env || true
  pm2 save >/dev/null 2>&1 || true
  bash "$SCRIPT_DIR/smoke.sh" "http://127.0.0.1:$PORT" "$APP_NAME" "$previous_sha" \
    || warn "le smoke test de la release restaurée échoue aussi — intervention requise"
}

on_exit() {
  local rc=$?
  trap - EXIT
  if [[ -n "${PRE_PID:-}" ]]; then
    kill "$PRE_PID" 2>/dev/null || true
  fi
  if (( rc != 0 && SWITCHED == 1 )); then
    warn "échec après bascule — rollback automatique"
    rollback_release || true
  fi
  exit "$rc"
}
trap on_exit EXIT

log "déploiement $RELEASE_SHA → $RELEASE_ID"

# 1. Sauvegarde obligatoire avant toute migration.
if [[ "${SKIP_BACKUP:-0}" == "1" ]]; then
  warn "SKIP_BACKUP=1 : aucune sauvegarde effectuée"
else
  bash "$SCRIPT_DIR/backup.sh" "$RELEASE_ID"
fi

# 2. Staging isolé ; la production continue de servir 'current'.
mkdir -p "$RELEASE_DIR"
rsync -a --delete \
  --exclude 'node_modules' --exclude '.next' --exclude '.env.local' \
  --exclude 'uploads' --exclude 'public/uploads' --exclude 'public/logos' \
  --exclude '.deploy-sha' --exclude '.deploy-time' \
  "$SOURCE_DIR/" "$RELEASE_DIR/"

ln -sfn "$ENV_FILE" "$RELEASE_DIR/.env.local"
ln -sfn "$SHARED_DIR/private-uploads" "$RELEASE_DIR/uploads"
ln -sfn "$SHARED_DIR/uploads" "$RELEASE_DIR/public/uploads"
ln -sfn "$SHARED_DIR/logos" "$RELEASE_DIR/public/logos"
printf '%s\n' "$RELEASE_SHA" > "$RELEASE_DIR/.deploy-sha"
date -u '+%Y-%m-%dT%H:%M:%SZ' > "$RELEASE_DIR/.deploy-time"

# 3. Build avec l'environnement de production (NEXT_PUBLIC_* est figé au build).
cd "$RELEASE_DIR"
log "installation des dépendances (npm ci)"
npm ci --no-audit --no-fund
log "build de production"
npm run build
[[ -f ".next/BUILD_ID" ]] || die "build incomplet : .next/BUILD_ID absent"
log "suppression des dépendances de développement"
npm prune --omit=dev --no-audit --no-fund

# 4. Migrations avant bascule. Un échec ici laisse 'current' intact.
log "application des migrations"
npm run db:migrate

# 4b. Smoke pré-bascule sur un port isolé : valide la release avant de toucher à la production
# (indispensable au premier déploiement, où aucune release précédente n'existe).
if [[ "${PRE_SWITCH_SMOKE:-1}" == "1" ]]; then
  SMOKE_PORT=${SMOKE_PORT:-3101}
  log "smoke pré-bascule sur 127.0.0.1:$SMOKE_PORT"
  APP_COMMIT="$RELEASE_SHA" node node_modules/next/dist/bin/next start -p "$SMOKE_PORT" -H 127.0.0.1 &
  PRE_PID=$!
  if ! bash "$SCRIPT_DIR/smoke.sh" "http://127.0.0.1:$SMOKE_PORT" "$APP_NAME" "$RELEASE_SHA"; then
    kill "$PRE_PID" 2>/dev/null || true
    wait "$PRE_PID" 2>/dev/null || true
    PRE_PID=""
    die "smoke pré-bascule échoué — release non déployée, production intacte"
  fi
  kill "$PRE_PID" 2>/dev/null || true
  wait "$PRE_PID" 2>/dev/null || true
  PRE_PID=""
fi

# 5. Bascule atomique du symlink.
if [[ -L "$CURRENT_LINK" ]]; then
  PREVIOUS_TARGET=$(readlink -f "$CURRENT_LINK" || true)
fi
ln -sfn "$RELEASE_DIR" "$CURRENT_LINK"
cp -f "$RELEASE_DIR/ecosystem.config.js" "$APP_ROOT/ecosystem.config.js"
SWITCHED=1
log "bascule vers $RELEASE_DIR (précédent : ${PREVIOUS_TARGET:-aucun})"

# 6. Rechargement PM2 + smoke test (échec → rollback via le trap).
APP_COMMIT="$RELEASE_SHA" PORT="$PORT" \
  pm2 startOrReload "$APP_ROOT/ecosystem.config.js" --env production --update-env
pm2 save >/dev/null
bash "$SCRIPT_DIR/smoke.sh" "http://127.0.0.1:$PORT" "$APP_NAME" "$RELEASE_SHA"
SWITCHED=0

printf '%s\n' "$RELEASE_ID" > "$SHARED_DIR/last-deploy"

# 7. Nettoyage : releases et sources d'entrée anciennes.
prune_releases "$RELEASES_DIR" "$CURRENT_LINK" "$KEEP_RELEASES"
rm -rf -- "$SOURCE_DIR" 2>/dev/null || true
find "$INCOMING_DIR" -mindepth 1 -maxdepth 1 -type d -mtime +2 -exec rm -rf -- {} + 2>/dev/null || true

log "déploiement terminé : $RELEASE_ID"
