-- V1 traceability extension: post-activation update requests and Ministry review trace.
-- Idempotent; alpha-order migrations have no version tracking.

ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS kind VARCHAR(20) DEFAULT 'new';
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'pending';
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS review_note TEXT;
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS reviewed_by INTEGER REFERENCES users(id);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMP;
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS requested_payload JSONB DEFAULT '{}'::jsonb;
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS decision_payload JSONB DEFAULT '{}'::jsonb;
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS supporting_documents JSONB DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_registry_requests_company_kind_status
  ON registry_access_requests(company_id, kind, status);

-- Company payments carry proof and Ministry verification trace for annual platform access only.
ALTER TABLE company_payments ADD COLUMN IF NOT EXISTS proof_path VARCHAR(500);
ALTER TABLE company_payments ADD COLUMN IF NOT EXISTS proof_name VARCHAR(255);
ALTER TABLE company_payments ADD COLUMN IF NOT EXISTS status VARCHAR(30) DEFAULT 'recorded';
ALTER TABLE company_payments ADD COLUMN IF NOT EXISTS recorded_by INTEGER REFERENCES users(id);
