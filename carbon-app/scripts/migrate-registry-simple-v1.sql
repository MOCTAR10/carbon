-- Simplified registry / activation V1.
-- Idempotent: alpha-order migrations run without version tracking, so every statement must be replayable.

ALTER TABLE companies ADD COLUMN IF NOT EXISTS nif VARCHAR(50);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS rccm VARCHAR(100);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS phone VARCHAR(30);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS contact_email VARCHAR(255);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS category_code VARCHAR(50);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS registry_status VARCHAR(20) DEFAULT 'registered';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS access_status VARCHAR(20) DEFAULT 'pending';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS payment_status VARCHAR(20) DEFAULT 'unpaid';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS sites_count INTEGER;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS employee_range VARCHAR(30);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS onboarding_status VARCHAR(30) DEFAULT 'declared';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS declaration_accepted_at TIMESTAMP;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS declaration_version VARCHAR(20);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS activation_expires_at TIMESTAMP;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS activated_at TIMESTAMP;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS activated_by INTEGER REFERENCES users(id);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS service_config JSONB DEFAULT '{}'::jsonb;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS quality_flags JSONB DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_companies_rccm ON companies(rccm);
CREATE INDEX IF NOT EXISTS idx_companies_contact_email ON companies(LOWER(contact_email));
CREATE INDEX IF NOT EXISTS idx_companies_onboarding_status ON companies(onboarding_status);
CREATE INDEX IF NOT EXISTS idx_companies_activation_expires_at ON companies(activation_expires_at);

-- Registry requests become simple add/access requests. Keep legacy claim rows readable.
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS first_name VARCHAR(100);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS last_name VARCHAR(100);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS kind VARCHAR(20) DEFAULT 'new';
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'pending';
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS terms_version VARCHAR(20);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMP;
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS sector VARCHAR(100);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS sites_count INTEGER;
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS employee_range VARCHAR(30);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS rccm VARCHAR(100);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS review_note TEXT;
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS source VARCHAR(30) DEFAULT 'public_register';
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS proof_path VARCHAR(500);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS proof_name VARCHAR(255);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS proof_amount NUMERIC(15, 2);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS proof_reference VARCHAR(120);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS proof_paid_at TIMESTAMP;
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS proof_status VARCHAR(30);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS config_snapshot JSONB DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_registry_requests_kind_status ON registry_access_requests(kind, status);

-- Payments are platform access service only in V1. Keep legacy rows; no destructive rewrite.
ALTER TABLE company_payments ADD COLUMN IF NOT EXISTS reason VARCHAR(40);
UPDATE company_payments SET reason = 'subscription' WHERE reason IS NULL OR reason NOT IN ('subscription', 'other');

-- Compliance events become decision-support alerts in V1. Keep legacy data.
ALTER TABLE compliance_events ADD COLUMN IF NOT EXISTS action_required TEXT;
ALTER TABLE compliance_events ADD COLUMN IF NOT EXISTS reference_text VARCHAR(255);
ALTER TABLE compliance_events ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMP;
ALTER TABLE compliance_events ADD COLUMN IF NOT EXISTS resolved_by INTEGER REFERENCES users(id);

-- Annual-only platform setting.
INSERT INTO platform_settings (key, value, label) VALUES
  ('default_plan_cycle', 'annual', 'Cycle par défaut'),
  ('activation_reminder_hours', '24,48,72', 'Rappels activation (heures)'),
  ('activation_window_days', '7', 'Délai d’activation après validation (jours)')
ON CONFLICT (key) DO UPDATE SET updated_at = NOW();

UPDATE platform_settings SET value = 'annual', updated_at = NOW() WHERE key = 'default_plan_cycle';

-- Normalize obvious legacy company access states without destructive deletes.
UPDATE companies
SET access_status = 'pending'
WHERE access_status IS NULL OR access_status NOT IN ('active', 'pending', 'suspended');
