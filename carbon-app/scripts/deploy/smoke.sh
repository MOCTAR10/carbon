#!/usr/bin/env bash
# Post-switch smoke test. Usage: smoke.sh <base-url> [app-name] [expected-sha]
set -Eeuo pipefail

SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=lib.sh
. "$SCRIPT_DIR/lib.sh"

BASE_URL=${1:?base URL requise (ex. http://127.0.0.1:3000)}
APP_NAME=${2:-carbontrack}
EXPECTED_SHA=${3:-}
TRIES=${SMOKE_TRIES:-30}
DELAY=${SMOKE_DELAY:-2}

require_cmd curl
BODY=$(mktemp)
trap 'rm -f "$BODY"' EXIT

for i in $(seq 1 "$TRIES"); do
  code=$(curl -sS -o "$BODY" -w '%{http_code}' "$BASE_URL/api/health" 2>/dev/null || true)
  if [[ "$code" == "200" ]] && grep -q '"status":"ok"' "$BODY" && grep -q '"db":"ok"' "$BODY"; then
    if [[ -n "$EXPECTED_SHA" ]]; then
      # Deploy exports APP_COMMIT; a stale value means PM2 did not reload the new release.
      if ! grep -q "\"commit\":\"$EXPECTED_SHA\"" "$BODY"; then
        log "santé OK mais commit inattendu (tentative $i) : $(cat "$BODY")"
        sleep "$DELAY"
        continue
      fi
    fi

    login_code=$(curl -sS -o /dev/null -w '%{http_code}' "$BASE_URL/login" 2>/dev/null || true)
    if [[ "$login_code" == "200" ]]; then
      log "smoke test OK (health + /login) — commit ${EXPECTED_SHA:-inconnu}"
      exit 0
    fi
    log "santé OK mais /login = $login_code (tentative $i)"
  else
    log "en attente de l'application (tentative $i/$TRIES, health=$code)"
  fi
  sleep "$DELAY"
done

warn "smoke test échoué après $TRIES tentatives"
if command -v pm2 >/dev/null 2>&1; then
  pm2 logs "$APP_NAME" --lines 60 --nostream 2>&1 | tail -n 60 || true
fi
exit 1
