# Hyra Carbone — Guide de déploiement (VPS)

Déploiement de l’application web sur un VPS Ubuntu neuf, avec **GitHub Actions** comme
unique chaîne CI/CD. Jenkins est abandonné (voir la fin du document).

## Architecture

```
GitHub  ──PR──▶  Web CI (types, lint, migrations, build, régression api/desktop/mobile)
                     │  succès sur main
                     ▼
              Deploy production (environnement protégé)
                     │  SSH + rsync du commit exact
                     ▼
VPS  /var/www/carbontrack/
      ├── releases/<id>/       # une release par déploiement (code + .next + node_modules)
      ├── current -> releases/<id>
      ├── shared/
      │   ├── .env.local       # secrets de production (600)
      │   ├── uploads/         # fichiers publics
      │   ├── logos/
      │   ├── private-uploads/ # preuves d’audit, servies uniquement via API authentifiée
      │   ├── backups/         # pg_dump + archives des fichiers
      │   └── logs/            # journaux de déploiement
      └── incoming/<sha>/      # source envoyée par GitHub Actions
```

- **PM2** (fork, 1 process) : `next start` sur `127.0.0.1:3000`, jamais exposé publiquement.
- **nginx** : TLS, limitation de débit sur `/api/auth/`, proxy vers PM2.
- **PostgreSQL 16** local (ou `DATABASE_URL` managé).
- Le déploiement est **atomique** : `current` n’est basculé qu’après build + migrations,
  et un échec après bascule déclenche un **rollback automatique**.

## 1. Prérequis

- VPS Ubuntu 22.04 ou 24.04, 2 vCPU / 2 Go de RAM minimum (4 Go recommandés), 40 Go de disque.
- Un enregistrement DNS `A` : `DOMAIN → IP du VPS` (à faire **avant** Let’s Encrypt).
- Accès SSH `root` (ou sudo) pour le bootstrap.
- Droits d’administration sur `MOCTAR10/carbon` pour configurer secrets et environnement.

## 2. Bootstrap du VPS (une seule fois)

Récupérer le dépôt sur le VPS, puis lancer le script idempotent :

```bash
sudo apt-get update && sudo apt-get install -y git
sudo git clone --depth 1 https://github.com/MOCTAR10/carbon.git /root/carbon
cd /root/carbon

sudo DOMAIN=carbontrack.example.com \
     LETSENCRYPT_EMAIL=ops@example.com \
     DEPLOY_PUBKEY="$(cat /root/carbontrack_deploy.pub)" \
     bash carbon-app/scripts/deploy/bootstrap-vps.sh
```

Le script installe et configure :

- Node.js 22, PM2, nginx, PostgreSQL 16, `pg_dump`, certbot, ufw, logrotate ;
- l’utilisateur `deployer` et l’arborescence ci-dessus ;
- un swap de 2 Go si la RAM est inférieure à 4 Go ;
- la base `carbontrack` + un rôle dédié ;
- `shared/.env.local` avec `DATABASE_URL`, `JWT_SECRET`, `NEXT_PUBLIC_APP_URL` (600) ;
- le vhost nginx (HTTP), puis TLS Let’s Encrypt si le DNS répond ;
- le pare-feu (22/80/443), la rotation des logs PM2 et le démarrage PM2 au boot.

> `shared/.env.local` n’est **jamais** écrasé : compléter SMTP, Groq, CarbonMark, etc. avant la mise en service.

## 3. Configuration GitHub

### Environnement `production`

`Settings → Environments → production` :

- **Required reviewers** : ajouter au moins un mainteneur (recommandé) ;
- ne pas ajouter de wait timer ;
- l’URL affichée peut être `https://<DOMAIN>`.

### Secrets (Settings → Secrets and variables → Actions)

| Secret | Valeur |
|---|---|
| `VPS_HOST` | IP ou hostname du VPS |
| `VPS_SSH_KEY` | clé privée ed25519 dont la publique est dans `authorized_keys` de `deployer` |
| `VPS_KNOWN_HOSTS` | empreinte SSH du VPS (recommandé) |

Générer la paire de clés et l’empreinte :

```bash
ssh-keygen -t ed25519 -C "github-actions-carbontrack" -f ~/.ssh/carbontrack_deploy -N ""
ssh-keyscan -p 22 <VPS_IP> > known_hosts
# VPS_SSH_KEY = contenu de ~/.ssh/carbontrack_deploy
# VPS_KNOWN_HOSTS = contenu de known_hosts
```

### Variables

| Variable | Exemple |
|---|---|
| `VPS_USER` | `deployer` |
| `VPS_PORT` | `22` |
| `APP_ROOT` | `/var/www/carbontrack` |
| `PRODUCTION_URL` | `https://carbontrack.example.com` |

## 4. Déploiement

### Automatique

1. Merger une PR sur `main` ;
2. le workflow **Web CI** tourne (types, lint, migrations, build, régression) ;
3. s’il est vert, **Deploy production** démarre, attend l’approbation de l’environnement,
   puis déploie **le commit exact** testé.

### Manuel

`Actions → Deploy production → Run workflow`, saisir un SHA de commit de `main`.
Le SHA doit avoir une exécution **Web CI** verte.

### Ce que fait le déploiement

`scripts/deploy/deploy.sh`, exécuté sur le VPS, dans cet ordre :

1. **verrou** (`flock`) — jamais deux déploiements simultanés ;
2. **sauvegarde** PostgreSQL (`pg_dump -Fc`) + uploads/logos/private-uploads (`tar.gz`)
   dans `shared/backups/`, rétention 14 jours ;
3. **staging** de la source dans `releases/<id>`, liens vers `.env.local` et les dossiers partagés ;
4. **`npm ci` + `npm run build`** avec l’environnement de production
   (`NEXT_PUBLIC_*` est figé au build, d’où le build sur le VPS) ;
5. **`npm prune --omit=dev`** ;
6. **migrations** (`init-db.sql` + `migrate-*.sql`, ordre alphabétique) ;
7. **smoke pré-bascule** : la release est démarrée sur `127.0.0.1:3101` et doit répondre
   (`/api/health` + `/login`) avant de toucher à la production — indispensable au premier déploiement ;
8. **bascule atomique** du symlink `current` ;
9. **PM2 reload** avec `APP_COMMIT=<sha>` ;
10. **smoke test** post-bascule : `/api/health` doit répondre 200 avec `status=ok`, `db=ok` et le bon commit,
   puis `/login` doit répondre 200 ;
11. **rollback automatique** vers la release précédente si une étape 8–10 échoue ;
12. purge des releases au-delà de 5 et des sources `incoming` anciennes.

Le journal complet est dans `shared/logs/deploy-<release>.log` et en artefact GitHub Actions.

## 5. Exploitation

### Santé

```bash
curl -fsS https://<DOMAIN>/api/health
# {"status":"ok","service":"hyra-carbone-web","commit":"…","uptimeSeconds":…,"db":"ok",…}
```

Brancher un moniteur externe (UptimeRobot, Better Stack…) sur cette URL : 200 = OK, 503 = base indisponible.
Sur le VPS : `curl -fsS http://127.0.0.1:3000/api/health`.

### Logs

```bash
sudo -u deployer pm2 status carbontrack
sudo -u deployer pm2 logs carbontrack --lines 100
sudo tail -f /var/log/nginx/carbontrack.error.log
ls -lt /var/www/carbontrack/shared/logs | head
```

### Rollback

```bash
sudo -u deployer APP_ROOT=/var/www/carbontrack \
  bash /var/www/carbontrack/current/scripts/deploy/rollback.sh
```

Sans argument : revient à la release précédente. Avec un identifiant de release : cible explicite.
Le rollback est **code uniquement**. Les migrations étant forward-only, si la release quittée a
appliqué une migration destructive, restaurer d’abord le dump correspondant (voir ci-dessous).

### Sauvegardes et restauration

```bash
ls -lh /var/www/carbontrack/shared/backups/
# db-<timestamp>-<release>.dump         (pg_dump -Fc)
# files-<timestamp>-<release>.tar.gz    (uploads, logos, private-uploads)

# Restauration base (fenêtre de maintenance) :
sudo -u postgres dropdb --if-exists carbontrack
sudo -u postgres createdb --owner=carbontrack carbontrack
sudo -u postgres pg_restore --no-owner --no-privileges -d carbontrack \
  /var/www/carbontrack/shared/backups/db-<timestamp>-<release>.dump

# Restauration fichiers :
tar -xzf files-<timestamp>-<release>.tar.gz -C /var/www/carbontrack/shared
```

Copier régulièrement `shared/backups/` hors du VPS (`rclone`, S3, stockage objet) :
une sauvegarde sur le même disque ne protège pas d’une perte du serveur.

### Migrations

- `init-db.sql` puis tous les `migrate-*.sql` par ordre alphabétique, **sans table de version** :
  chaque script doit rester idempotent (la CI les rejoue sur base vide).
- Toujours déployer avec une sauvegarde (comportement par défaut).
- Les migrations destructives (`DROP COLUMN`, `DROP TABLE`) doivent être planifiées hors heures
  de pointe, avec un dump vérifié et un plan de restauration.

## 6. Dépannage

| Symptôme | Piste |
|---|---|
| `502 Bad Gateway` | `pm2 status`, `pm2 logs carbontrack`, `ss -ltnp \| grep 3000` |
| `/api/health` → 503 | base injoignable : `pg_isready`, `DATABASE_URL`, logs PM2 |
| Déploiement échoue avant bascule | `current` intact, corriger puis relancer ; release en échec dans `releases/` |
| Déploiement échoue après bascule | rollback automatique ; vérifier `shared/logs/deploy-*.log` |
| Certificat absent | DNS pas propagé : `certbot --nginx -d <DOMAIN>` une fois le DNS prêt |
| Disque plein | purger `shared/backups` et les anciennes releases (`rollback.sh` ne supprime rien) |
| Build OOM | ajouter du swap/RAM, `NODE_OPTIONS=--max-old-space-size=4096` |

## 7. Sécurité

- nginx expose uniquement 80/443 ; PM2 écoute sur `127.0.0.1:3000`.
- `.env.local`, uploads privés et sauvegardes sont en `600`/`700` et hors du dépôt.
- Le cookie de session est `httpOnly`, `SameSite=Lax` ; passer `COOKIE_SECURE=true` derrière TLS.
- Limitation de débit : nginx (`/api/auth/`, 30 req/min/IP) + limiteur applicatif en mémoire.
  Le limiteur applicatif suppose **un seul process PM2** ; en cluster, ajouter Redis/nginx.
- Mettre à jour le VPS (`unattended-upgrades`) et la base régulièrement.
- Clé SSH de déploiement dédiée, révocable, sans passphrase (stockée dans les secrets GitHub).

## 8. Jenkins (déprécié)

`carbon-app/Jenkinsfile` est conservé uniquement comme pointeur historique. Il ne doit plus être
utilisé : il déployait l’ancien dépôt `MoctarSidibe/carbontrack`, sans gate CI ni rollback.
La chaîne supportée est `.github/workflows/deploy.yml` + `scripts/deploy/`.
