-- Simplify access model: Hyra admin manages subscription status manually.
-- No in-app company payment workflow; admin uploads proof when activating.
-- Categories/tariff rules removed from product behavior (cleanup deferred).
-- Idempotent (alpha-order, no version tracking).

ALTER TABLE companies ADD COLUMN IF NOT EXISTS subscription_status VARCHAR(20) DEFAULT 'pending';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS subscription_status_updated_at TIMESTAMP;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS subscription_status_updated_by INTEGER REFERENCES users(id);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS subscription_status_note TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS subscription_activated_at TIMESTAMP;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS subscription_activated_by INTEGER REFERENCES users(id);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS subscription_proof_path VARCHAR(500);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS subscription_proof_name VARCHAR(255);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS subscription_proof_reference VARCHAR(120);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS subscription_proof_paid_at TIMESTAMP;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS subscription_proof_amount NUMERIC(15, 2);

UPDATE companies
SET subscription_status = CASE
  WHEN COALESCE(access_status, '') = 'suspended' THEN 'suspended'
  WHEN COALESCE(access_status, '') = 'active' OR COALESCE(payment_status, '') = 'paid' THEN 'active'
  ELSE 'pending'
END
WHERE subscription_status IS NULL
   OR subscription_status NOT IN ('pending', 'active', 'suspended');

ALTER TABLE companies ALTER COLUMN subscription_status SET DEFAULT 'pending';

CREATE INDEX IF NOT EXISTS idx_companies_subscription_status ON companies(subscription_status);
