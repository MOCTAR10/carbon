-- CarbonTrack — Migration : montant annuel négocié par entreprise
-- Idempotent (aucune table de version : CI rejoue chaque script deux fois).
--
-- Le montant annuel n'est pas un tarif catalogue : Hyra Carbone le négocie
-- manuellement avec chaque entreprise et le saisit dans la fiche admin.

ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS annual_amount NUMERIC(15, 2);

-- Reprise : montant de l'abonnement actif le plus récent, s'il existe.
UPDATE companies c
SET annual_amount = s.amount
FROM (
  SELECT DISTINCT ON (company_id) company_id, amount
  FROM subscriptions
  WHERE status = 'active'
  ORDER BY company_id, expires_at DESC
) s
WHERE c.id = s.company_id AND c.annual_amount IS NULL;

COMMENT ON COLUMN companies.annual_amount IS
  'Montant annuel négocié manuellement par Hyra Carbone avec l''entreprise (FCFA)';
