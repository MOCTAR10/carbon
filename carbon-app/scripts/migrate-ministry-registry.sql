-- Espace Ministère + registre des entreprises.
-- Idempotent : rejouable en alpha order sans table de version (voir AGENTS.md).

ALTER TABLE companies ADD COLUMN IF NOT EXISTS nif VARCHAR(50);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS phone VARCHAR(30);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS contact_email VARCHAR(255);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS category_code VARCHAR(50);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS registry_status VARCHAR(20) DEFAULT 'registered';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS access_status VARCHAR(20) DEFAULT 'active';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS payment_status VARCHAR(20) DEFAULT 'unpaid';

CREATE INDEX IF NOT EXISTS idx_companies_nif ON companies(nif);
CREATE INDEX IF NOT EXISTS idx_companies_contact_email ON companies(LOWER(contact_email));
CREATE INDEX IF NOT EXISTS idx_companies_category_code ON companies(category_code);

CREATE TABLE IF NOT EXISTS company_categories (
  id SERIAL PRIMARY KEY,
  code VARCHAR(50) UNIQUE NOT NULL,
  label VARCHAR(150) NOT NULL,
  min_sites INTEGER,
  max_sites INTEGER,
  min_employees INTEGER,
  max_employees INTEGER,
  min_emissions NUMERIC(15, 2),
  max_emissions NUMERIC(15, 2),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT NOW()
);

INSERT INTO company_categories (code, label, min_sites, max_sites, min_employees, max_employees) VALUES
  ('micro', 'Micro / non assujetti', 1, 1, NULL, 10),
  ('pme', 'PME', 1, 2, 11, 50),
  ('pme_plus', 'PME étendue', 3, 5, 51, 250),
  ('moyenne', 'Moyenne entreprise', 6, 20, 251, 1000),
  ('grande', 'Grande entreprise / assujettie', 21, NULL, 1001, NULL)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS registry_access_requests (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(30),
  password_hash VARCHAR(255) NOT NULL,
  first_name VARCHAR(100),
  last_name VARCHAR(100),
  kind VARCHAR(20) DEFAULT 'claim',
  status VARCHAR(20) DEFAULT 'pending',
  requested_at TIMESTAMP DEFAULT NOW(),
  reviewed_by INTEGER REFERENCES users(id),
  reviewed_at TIMESTAMP
);

-- Demandes d'ajout au registre : le demandeur est identifié avant validation.
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS first_name VARCHAR(100);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS last_name VARCHAR(100);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS kind VARCHAR(20) DEFAULT 'claim';
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS terms_version VARCHAR(20);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMP;

-- Justificatifs fournis lors d'une revendication : fichiers privés hors de /public.
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS id_document_path VARCHAR(500);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS id_document_name VARCHAR(255);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS rccm_document_path VARCHAR(500);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS rccm_document_name VARCHAR(255);
ALTER TABLE registry_access_requests ADD COLUMN IF NOT EXISTS email_matched BOOLEAN DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_registry_requests_status ON registry_access_requests(status);

CREATE TABLE IF NOT EXISTS company_payments (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  amount NUMERIC(15, 2) NOT NULL,
  currency VARCHAR(10) DEFAULT 'FCFA',
  method VARCHAR(50),
  reference VARCHAR(100),
  period_label VARCHAR(100),
  proof_path VARCHAR(500),
  proof_name VARCHAR(255),
  status VARCHAR(20) DEFAULT 'recorded',
  recorded_by INTEGER REFERENCES users(id),
  paid_at TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_company_payments_company ON company_payments(company_id);

CREATE TABLE IF NOT EXISTS compliance_rules (
  id SERIAL PRIMARY KEY,
  category_code VARCHAR(50) NOT NULL REFERENCES company_categories(code) ON DELETE CASCADE,
  warning_1_days INTEGER DEFAULT 90,
  warning_2_days INTEGER DEFAULT 180,
  sanction_after_warning_2 BOOLEAN DEFAULT TRUE,
  sanction_amount NUMERIC(15, 2) DEFAULT 1000000,
  sanction_recurrence VARCHAR(20) DEFAULT 'monthly',
  variance_threshold NUMERIC(6, 2) DEFAULT 30,
  legal_reference VARCHAR(255),
  mode VARCHAR(20) DEFAULT 'execution',
  is_active BOOLEAN DEFAULT FALSE,
  updated_by INTEGER REFERENCES users(id),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (category_code)
);

CREATE TABLE IF NOT EXISTS compliance_events (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  assessment_id INTEGER REFERENCES assessments(id) ON DELETE SET NULL,
  event_type VARCHAR(30) NOT NULL,
  severity VARCHAR(20) DEFAULT 'warning',
  infraction_type VARCHAR(50),
  amount NUMERIC(15, 2),
  recurrence VARCHAR(20),
  due_at TIMESTAMP,
  status VARCHAR(20) DEFAULT 'open',
  legal_reference VARCHAR(255),
  detail TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_compliance_events_company ON compliance_events(company_id);
CREATE INDEX IF NOT EXISTS idx_compliance_events_status ON compliance_events(status);
