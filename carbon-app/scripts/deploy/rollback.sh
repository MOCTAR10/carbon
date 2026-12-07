#!/usr/bin/env bash
# Manual rollback to the previous release (or an explicit release directory).
# Usage: rollback.sh [release-dir-or-id]
#
# This rolls back CODE only. Migrations are forward-only: if the release you are
# leaving applied a destructive migration, restore the matching database dump from
# shared/backups/ before rolling back.
set -Eeuo pipefail

SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=lib.sh
. "$SCRIPT_DIR/lib.sh"

APP_ROOT=${APP_ROOT:-/var/www/carbontrack}
APP_NAME=${APP_NAME:-carbontrack}
PORT=${PORT:-3000}
export APP_ROOT
RELEASES_DIR=${RELEASES_DIR:-$APP_ROOT/releases}
CURRENT_LINK=${CURRENT_LINK:-$APP_ROOT/current}
SHARED_DIR=${SHARED_DIR:-$APP_ROOT/shared}

require_cmd pm2
[[ "$(id -u)" -ne 0 ]] || die "exécuter en tant qu'utilisateur applicatif, pas root"
acquire_lock "$APP_ROOT"

CURRENT_TARGET=$(readlink -f "$CURRENT_LINK" 2>/dev/null || true)
TARGET=${1:-}

if [[ -z "$TARGET" ]]; then
  TARGET=$(ls -1dt "$RELEASES_DIR"/* 2>/dev/null | while read -r dir; do
    [[ "$(readlink -f "$dir")" == "$CURRENT_TARGET" ]] && continue
    printf '%s\n' "$dir"
    break
  done)
fi

# Accept a bare release id as well as a path.
if [[ -n "$TARGET" && ! -d "$TARGET" && -d "$RELEASES_DIR/$TARGET" ]]; then
  TARGET="$RELEASES_DIR/$TARGET"
fi

[[ -n "$TARGET" && -d "$TARGET" ]] || die "aucune release cible trouvée dans $RELEASES_DIR"
[[ "$(readlink -f "$TARGET")" != "$CURRENT_TARGET" ]] || die "cette release est déjà active"

TARGET_SHA=$(cat "$TARGET/.deploy-sha" 2>/dev/null || echo unknown)
log "rollback : ${CURRENT_TARGET:-aucune} → $TARGET (commit $TARGET_SHA)"

ln -sfn "$(readlink -f "$TARGET")" "$CURRENT_LINK"
cp -f "$TARGET/ecosystem.config.js" "$APP_ROOT/ecosystem.config.js" 2>/dev/null || true

APP_COMMIT="$TARGET_SHA" PORT="$PORT" \
  pm2 startOrReload "$APP_ROOT/ecosystem.config.js" --env production --update-env
pm2 save >/dev/null

bash "$SCRIPT_DIR/smoke.sh" "http://127.0.0.1:$PORT" "$APP_NAME" "$TARGET_SHA"
log "rollback terminé — release active : $(basename "$TARGET")"
log "rappel : les migrations ne sont pas annulées. Restaurer shared/backups/db-*.dump si nécessaire."
