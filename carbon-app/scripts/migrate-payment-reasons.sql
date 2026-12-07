-- Payment reasons aligned with the platform (subscription / sanction / other).
-- Idempotent: applied by scripts/migrate.mjs in filename alpha order.

ALTER TABLE company_payments ADD COLUMN IF NOT EXISTS reason VARCHAR(40);

-- Existing accounting rows predate the reason column: they were manual platform access entries.
UPDATE company_payments SET reason = 'subscription' WHERE reason IS NULL;

CREATE INDEX IF NOT EXISTS idx_company_payments_reason ON company_payments(reason);

-- Access plans: annual by default, monthly also available. All values editable by admins.
INSERT INTO platform_settings (key, value, label) VALUES
  ('annual_price', '3000000', 'Prix annuel (FCFA)'),
  ('annual_duration_days', '365', 'Durée abonnement annuel (jours)'),
  ('default_plan_cycle', 'annual', 'Cycle par défaut (annual|monthly)')
ON CONFLICT (key) DO NOTHING;
