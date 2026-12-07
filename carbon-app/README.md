# Hyra Carbone — CarbonTrack

Plateforme de comptabilité carbone (RT-GES) et de certification pour les entreprises gabonaises :
entreprise → demande d’ajout → Ministère (annuaire / avis) → expert accrédité → dépôt CNC → certificat.

Application web **Next.js 14** (App Router, TypeScript strict), **PostgreSQL** via `pg` (sans ORM), déployée par PM2.
Dépôt monorepo : [MOCTAR10/carbon](https://github.com/MOCTAR10/carbon) — ce dossier est le périmètre **web** du projet.

## Portails

| Route | Cookie de session | Audience |
|---|---|---|
| `/dashboard` | `token` | Entreprises |
| `/admin` | `adm_token` | Administrateurs GreenLeaves |
| `/expert` | `exp_token` | Experts / auditeurs accrédités |
| `/ministry` | `mst_token` | Ministère (avis de conformité, registre) |
| `/partner` | *(aucun middleware)* | Organisations partenaires |

## Fonctionnalités

- **Demande d’ajout publique** : raison sociale, secteur, nombre exact de sites et consentements ;
  la demande est vérifiée par le Ministère avant toute activation de compte.
- **Espace entreprise** : sites, bilans carbone Scope 1/2/3, saisie mensuelle, justificatifs,
  copilote carbone, rapports (GHG Protocol, ISO 14064, bilan réglementaire), conformité et paiements.
- **Attestation de Validation** : demande, audit terrain par un expert, attestation PDF signée,
  vérification publique, puis Avis de Conformité du Ministère.
- **Espace expert** : dossiers assignés, audit, dépôt CNC et pièces justificatives.
- **Espace Ministère** : annuaire national, demandes d’accès, dossiers complets, avis de conformité.
- **Bibliothèque de facteurs** : base versionnée (ADEME, DEFRA, GIEC, OMI, Ember…), profils de
  référentiel (Gabon / ADEME), alignement des postes, import administrateur tracé.

## Prérequis

- Node.js 20+ (la CI utilise Node 20)
- PostgreSQL 14+ (la CI et la production utilisent PostgreSQL 16)

## Installation locale

```bash
npm ci
cp .env.example .env.local      # ajuster PG* / DATABASE_URL, JWT_SECRET, SMTP…
npm run db:migrate              # init-db.sql + migrate-*.sql (idempotents, sans table de version)
npm run dev                     # http://localhost:3000
```

## Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement (Turbo, 4 Go de heap) |
| `npm run build` / `npm run start` | Build et serveur de production |
| `npm run lint` | ESLint (`next lint`) |
| `npm run typecheck` | `tsc --noEmit` (application + tests) |
| `npm run db:migrate` | Applique tous les scripts SQL dans l’ordre alphabétique |
| `npm run db:seed` | Données de démonstration |
| `npm run db:seed-ministry` | Compte Ministère initial (`MINISTRY_EMAIL` / `MINISTRY_PASSWORD`) |
| `npm run test:api` | Suite Playwright API |
| `npm run test:e2e` | Suite complète : API + desktop 1440 px + mobile 390 px |

## Tests et intégration continue

La suite Playwright tourne contre un vrai serveur et une vraie base PostgreSQL, sans mock.
Chaque test crée son entreprise puis la supprime. Détails : [`tests/README.md`](tests/README.md).

Le pipeline GitHub Actions (`.github/workflows/web-regression.yml` du monorepo) exécute à chaque PR :
types & lint, migrations sur base vide (puis rejeu), build de production, puis la régression
**api / desktop / mobile**. Le check requis pour merger sur `main` est **CI gate**.

```bash
npm run build
TEST_PROD_SERVER=1 TEST_SERVER_CMD="npx next start -p 3100" npx playwright test
```

## Déploiement

Un merge sur `main` déclenche **Web CI**, puis **Deploy production** si la CI est verte :
le commit exact est envoyé sur le VPS, sauvegardé, buildé, migré, basculé et vérifié via
`/api/health`, avec rollback automatique en cas d’échec après bascule.

Guide complet (bootstrap du VPS, secrets GitHub, sauvegardes, rollback) :
[`DEPLOYMENT.md`](DEPLOYMENT.md).

## Documentation

- [`AGENTS.md`](AGENTS.md) — conventions et architecture détaillées
- [`tests/README.md`](tests/README.md) — suite de régression
- [`DEPLOYMENT.md`](DEPLOYMENT.md) — VPS, CI/CD, sauvegardes et rollback
