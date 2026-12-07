## Résumé

<!-- Ce que fait cette PR, en une ou deux phrases. -->

## Périmètre

- [ ] Application web (`carbon-app/`) uniquement — pas de changement mobile/Android
- [ ] Migration SQL ajoutée ou modifiée (doit rester idempotente)
- [ ] Tests de régression ajoutés ou mis à jour

## Vérifications locales

- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `npm run db:migrate` (deux fois sur une base vide)
- [ ] `npm run build`
- [ ] `npx playwright test` (ou au moins le projet concerné)

## Notes de déploiement

<!-- Variables d’environnement, symlinks d’uploads, nginx, ordre des migrations… Sinon : aucune. -->
