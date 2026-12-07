#!/usr/bin/env bash
# One-time, idempotent bootstrap of a fresh Ubuntu 22.04/24.04 VPS for Hyra Carbone.
#
# Run as root from a checkout of the monorepo:
#   DOMAIN=carbontrack.example.com LETSENCRYPT_EMAIL=ops@example.com \
#   DEPLOY_PUBKEY="$(cat ~/.ssh/carbontrack_deploy.pub)" \
#   bash carbon-app/scripts/deploy/bootstrap-vps.sh
#
# It installs Node, PM2, nginx, PostgreSQL (optional), creates the deploy user,
# the release layout, the shared .env.local, the nginx vhost, TLS and log rotation.
# Re-running it is safe: existing secrets and the database are preserved.
set -Eeuo pipefail

SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=lib.sh
. "$SCRIPT_DIR/lib.sh"

DOMAIN=${DOMAIN:?DOMAIN est requis (ex. carbontrack.example.com)}
LETSENCRYPT_EMAIL=${LETSENCRYPT_EMAIL:-}
APP_ROOT=${APP_ROOT:-/var/www/carbontrack}
APP_USER=${APP_USER:-deployer}
NODE_MAJOR=${NODE_MAJOR:-22}
DB_NAME=${DB_NAME:-carbontrack}
DB_USER=${DB_USER:-carbontrack}
DB_PASSWORD=${DB_PASSWORD:-}
SETUP_POSTGRES=${SETUP_POSTGRES:-1}
ENABLE_TLS=${ENABLE_TLS:-1}
ENABLE_FIREWALL=${ENABLE_FIREWALL:-1}
SSH_PORT=${SSH_PORT:-22}
DEPLOY_PUBKEY=${DEPLOY_PUBKEY:-}

NGINX_TEMPLATE=${NGINX_TEMPLATE:-$SCRIPT_DIR/../../deploy/nginx-carbontrack.conf}
LOGROTATE_TEMPLATE=${LOGROTATE_TEMPLATE:-$SCRIPT_DIR/../../deploy/logrotate-carbontrack}

[[ "$(id -u)" -eq 0 ]] || die "bootstrap doit être exécuté en root (sudo)"
[[ "$DOMAIN" =~ ^[A-Za-z0-9.-]+$ ]] || die "DOMAIN invalide"
[[ "$DB_NAME" =~ ^[A-Za-z0-9_]+$ ]] || die "DB_NAME invalide"
[[ "$DB_USER" =~ ^[A-Za-z0-9_]+$ ]] || die "DB_USER invalide"
[[ -z "$DB_PASSWORD" || "$DB_PASSWORD" =~ ^[A-Za-z0-9._-]+$ ]] || die "DB_PASSWORD invalide (caractères alphanumériques, . _ - uniquement)"
[[ -f "$NGINX_TEMPLATE" ]] || die "template nginx introuvable : $NGINX_TEMPLATE"

export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends \
  ca-certificates curl gnupg git rsync jq openssl ufw logrotate \
  nginx postgresql-client certbot python3-certbot-nginx

# ── Node.js ────────────────────────────────────────────────────────────────────
if ! command -v node >/dev/null 2>&1 || [[ "$(node_major)" -lt "$NODE_MAJOR" ]]; then
  log "installation de Node.js ${NODE_MAJOR}.x"
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash -
  apt-get install -y nodejs
fi
log "Node $(node --version), npm $(npm --version)"

if ! command -v pm2 >/dev/null 2>&1; then
  log "installation de PM2"
  npm install -g pm2
fi

# ── Deploy user + layout ───────────────────────────────────────────────────────
if ! id -u "$APP_USER" >/dev/null 2>&1; then
  log "création de l'utilisateur $APP_USER"
  useradd --create-home --shell /bin/bash "$APP_USER"
fi

mkdir -p "$APP_ROOT"/{releases,shared/{uploads,logos,private-uploads,backups,logs},incoming}
chown -R "$APP_USER:$APP_USER" "$APP_ROOT"
chmod -R 2775 "$APP_ROOT"
# Sensitive data stays private to the deploy user.
chmod 700 "$APP_ROOT/shared/private-uploads" "$APP_ROOT/shared/backups"
chmod 750 "$APP_ROOT/shared" "$APP_ROOT/shared/uploads" "$APP_ROOT/shared/logos" "$APP_ROOT/shared/logs"

# ── Swap (Next.js builds are memory-hungry) ────────────────────────────────────
MEM_MB=$(free -m | awk '/^Mem:/{print $2}')
if [[ "$MEM_MB" -lt 4096 ]] && ! swapon --show | grep -q .; then
  log "création d'un swap de 2 Go (RAM détectée : ${MEM_MB} Mo)"
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# ── shared/.env.local (never overwrite an existing secrets file) ───────────────
ENV_FILE="$APP_ROOT/shared/.env.local"
ENV_EXISTS=0
[[ -f "$ENV_FILE" ]] && ENV_EXISTS=1

# ── PostgreSQL (local) ────────────────────────────────────────────────────────
if [[ "$SETUP_POSTGRES" == "1" ]]; then
  apt-get install -y postgresql postgresql-contrib
  systemctl enable --now postgresql

  if [[ "$ENV_EXISTS" == "1" ]]; then
    # Re-run: never rotate the database password behind an existing production env.
    log "fichier d'environnement existant — configuration PostgreSQL conservée"
    DATABASE_URL=$(env_get DATABASE_URL "$ENV_FILE")
  else
    [[ -n "$DB_PASSWORD" ]] || DB_PASSWORD=$(openssl rand -hex 24)

    if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='$DB_USER'" | grep -q 1; then
      log "création du rôle PostgreSQL $DB_USER"
      sudo -u postgres psql -v ON_ERROR_STOP=1 \
        -c "CREATE ROLE \"$DB_USER\" LOGIN PASSWORD '$DB_PASSWORD';"
    else
      sudo -u postgres psql -v ON_ERROR_STOP=1 \
        -c "ALTER ROLE \"$DB_USER\" WITH LOGIN PASSWORD '$DB_PASSWORD';"
    fi

    if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" | grep -q 1; then
      log "création de la base PostgreSQL $DB_NAME"
      sudo -u postgres createdb --owner="$DB_USER" "$DB_NAME"
    fi
    sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$DB_NAME" \
      -c "GRANT ALL ON SCHEMA public TO \"$DB_USER\";"

    DATABASE_URL="postgresql://${DB_USER}:${DB_PASSWORD}@127.0.0.1:5432/${DB_NAME}"
  fi
else
  [[ -n "${DATABASE_URL:-}" ]] || DATABASE_URL=$(env_get DATABASE_URL "$ENV_FILE")
  [[ -n "${DATABASE_URL:-}" ]] || die "SETUP_POSTGRES=0 nécessite DATABASE_URL"
fi

if [[ "$ENV_EXISTS" == "0" ]]; then
  log "écriture de $ENV_FILE (secrets générés)"
  umask 077
  cat > "$ENV_FILE" <<EOF
# Hyra Carbone — production secrets. Never commit this file.
NODE_ENV=production
DATABASE_URL=${DATABASE_URL:?}
JWT_SECRET=$(openssl rand -hex 48)
NEXT_PUBLIC_APP_URL=https://${DOMAIN}

# Configure these before going live:
# SMTP_HOST=
# SMTP_PORT=587
# SMTP_USER=
# SMTP_PASS=
# SMTP_FROM="Hyra Carbone <no-reply@${DOMAIN}>"
# GROQ_API_KEY=
# CARBONMARK_API_KEY=
EOF
  chown "$APP_USER:$APP_USER" "$ENV_FILE"
  chmod 600 "$ENV_FILE"
else
  log "conservation du fichier existant $ENV_FILE"
fi

# ── SSH key for GitHub Actions ─────────────────────────────────────────────────
if [[ -n "$DEPLOY_PUBKEY" ]]; then
  install -d -m 700 -o "$APP_USER" -g "$APP_USER" "/home/$APP_USER/.ssh"
  AUTH_KEYS="/home/$APP_USER/.ssh/authorized_keys"
  touch "$AUTH_KEYS"
  grep -qF "$DEPLOY_PUBKEY" "$AUTH_KEYS" || printf '%s\n' "$DEPLOY_PUBKEY" >> "$AUTH_KEYS"
  chown "$APP_USER:$APP_USER" "$AUTH_KEYS"
  chmod 600 "$AUTH_KEYS"
  log "clé de déploiement installée pour $APP_USER"
fi

# ── nginx ──────────────────────────────────────────────────────────────────────
log "installation du vhost nginx pour $DOMAIN"
sed "s/__DOMAIN__/${DOMAIN}/g" "$NGINX_TEMPLATE" > /etc/nginx/sites-available/carbontrack
ln -sfn /etc/nginx/sites-available/carbontrack /etc/nginx/sites-enabled/carbontrack
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

# ── TLS ────────────────────────────────────────────────────────────────────────
CERT_FILE="/etc/letsencrypt/live/${DOMAIN}/fullchain.pem"
if [[ -f "$CERT_FILE" ]]; then
  # The template above is HTTP-only; re-apply the existing certificate to the new vhost.
  log "certificat existant — réapplication TLS"
  certbot --nginx -d "$DOMAIN" --non-interactive --redirect || \
    warn "réapplication TLS impossible — vérifier /etc/nginx/sites-available/carbontrack"
elif [[ "$ENABLE_TLS" == "1" ]]; then
  if [[ -z "$LETSENCRYPT_EMAIL" ]]; then
    warn "ENABLE_TLS=1 sans LETSENCRYPT_EMAIL : TLS ignoré"
  else
    log "émission du certificat Let's Encrypt pour $DOMAIN"
    certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --redirect \
      -m "$LETSENCRYPT_EMAIL" || warn "certbot a échoué (DNS pas encore prêt ?). Relancer : certbot --nginx -d $DOMAIN"
  fi
fi

# ── Firewall ───────────────────────────────────────────────────────────────────
if [[ "$ENABLE_FIREWALL" == "1" ]]; then
  log "configuration de ufw (SSH $SSH_PORT, HTTP 80, HTTPS 443)"
  ufw allow "${SSH_PORT}/tcp" >/dev/null
  ufw allow 80/tcp >/dev/null
  ufw allow 443/tcp >/dev/null
  ufw --force enable >/dev/null
fi

# ── Log rotation ───────────────────────────────────────────────────────────────
if [[ -f "$LOGROTATE_TEMPLATE" ]]; then
  install -m 644 -o root -g root "$LOGROTATE_TEMPLATE" /etc/logrotate.d/carbontrack
fi

# ── PM2 restart on boot ────────────────────────────────────────────────────────
log "activation du démarrage PM2 pour $APP_USER"
env PATH="$PATH" pm2 startup systemd -u "$APP_USER" --hp "/home/$APP_USER" >/dev/null || true
systemctl enable "pm2-${APP_USER}" >/dev/null 2>&1 || true

cat <<EOF

Bootstrap terminé.

  Domaine        : https://${DOMAIN}
  Application    : ${APP_ROOT}/current
  Utilisateur     : ${APP_USER}
  Base            : ${DB_NAME} (${DB_USER})
  Secrets         : ${ENV_FILE} (600)

Prochaines étapes :
  1. Configurer les secrets GitHub : VPS_HOST, VPS_SSH_KEY, VPS_KNOWN_HOSTS
     et les variables VPS_USER=${APP_USER}, VPS_PORT=${SSH_PORT}, APP_ROOT=${APP_ROOT},
     PRODUCTION_URL=https://${DOMAIN}.
  2. Merger sur main : le workflow « Deploy production » attend la CI verte.
  3. Vérifier : curl https://${DOMAIN}/api/health
EOF
