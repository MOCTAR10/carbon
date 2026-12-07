# Hyra Carbone — CarbonTrack

Plateforme de comptabilité carbone (RT-GES) et de certification pour les entreprises gabonaises :
entreprise → demande d’ajout → Ministère (annuaire / avis) → expert accrédité → dépôt CNC → certificat.

| Dossier | Contenu |
|---|---|
| [`carbon-app/`](carbon-app/) | Application web Next.js 14 — portails entreprise, admin, expert et Ministère — plus la suite de régression Playwright |
| `mobile/` | *(hors périmètre pour l’instant — application Expo)* |

> Le dépôt suit uniquement l’application web. Les éléments Android/Expo ne sont pas dans ce pipeline.

## Intégration continue

[![Web CI](https://github.com/MOCTAR10/carbon/actions/workflows/web-regression.yml/badge.svg)](https://github.com/MOCTAR10/carbon/actions/workflows/web-regression.yml)

Chaque **pull request** vers `main`, chaque **push sur `main`** touchant `carbon-app/`, et chaque **nuit** (04:00 Libreville),
GitHub Actions exécute le pipeline complet défini dans
[`web-regression.yml`](.github/workflows/web-regression.yml) :

| Job | Rôle |
|---|---|
| **Types & lint** | `tsc --noEmit` (application + tests) et ESLint — bloque la PR en cas d’erreur |
| **Migrations** | applique `init-db.sql` + tous les `migrate-*.sql` sur une base PostgreSQL 16 vide, puis les rejoue (aucune table de version : chaque script doit rester idempotent) |
| **Production build** | `npm run build`, avec la base migrée ; le build est partagé avec les jobs de régression |
| **Regression (api)** | suite Playwright `tests/api/` — authentification, cloisonnement des portails, calcul, facteurs, uploads, certification |
| **Regression (desktop)** | parcours navigateur à 1440 px |
| **Regression (mobile)** | mêmes parcours à 390 px (tests `@desktop-only` exclus) |
| **CI gate** | agrège les résultats ; c’est **le seul check requis** par la protection de branche |

Chaque job de régression démarre son propre PostgreSQL 16 et exécute l’application en mode production
(`next start` sur `:3100`), comme PM2 en production. Les rapports HTML et les traces des tests en échec
sont téléchargeables dans l’onglet *Actions* → run → *Artifacts*.

### Règles de `main`

- pull request obligatoire, **CI gate** verte obligatoire ;
- merge commit (l’historique de `carbon-app` est conservé) ;
- branche supprimée après merge ;
- exécution locale : voir [`carbon-app/tests/README.md`](carbon-app/tests/README.md).

## Déploiement

Une fois **Web CI** verte sur `main`, le workflow
[`Deploy production`](.github/workflows/deploy.yml) (environnement protégé) déploie le commit exact :

1. envoi de la source sur le VPS par SSH/rsync ;
2. sauvegarde PostgreSQL + uploads (`shared/backups/`, rétention 14 jours) ;
3. build de production, migrations, bascule atomique du symlink `current` ;
4. rechargement PM2, vérification de `/api/health` et `/login` ;
5. rollback automatique vers la release précédente si une étape échoue.

Guide complet (bootstrap du VPS, secrets GitHub, sauvegardes, restauration, rollback) :
[`carbon-app/DEPLOYMENT.md`](carbon-app/DEPLOYMENT.md).

## Développement (Windows)

```bat
start-server.bat   :: PostgreSQL local
start-web.bat      :: Next.js sur http://localhost:3000
```

Guide complet de l’application web : [`carbon-app/AGENTS.md`](carbon-app/AGENTS.md).
Déploiement VPS / sauvegardes : [`carbon-app/DEPLOYMENT.md`](carbon-app/DEPLOYMENT.md).
