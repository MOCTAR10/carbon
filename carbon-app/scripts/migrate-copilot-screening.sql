-- Copilote carbone: Scope 3 screening (category → quantified / excluded with reason) and the company's
-- justifications of the Copilote alerts, both read by the expert. Stored with the activity profile; idempotent.
ALTER TABLE assessment_profiles ADD COLUMN IF NOT EXISTS scope3 JSONB NOT NULL DEFAULT '{}';
ALTER TABLE assessment_profiles ADD COLUMN IF NOT EXISTS notes  JSONB NOT NULL DEFAULT '{}';
