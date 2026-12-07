-- Référentiel de facteurs d'émission d'un bilan : référentiel principal, surcharges par
-- domaine, table de PRG, et instantané figé à la demande d'avis. Idempotent.
CREATE TABLE IF NOT EXISTS assessment_factor_settings (
  assessment_id     INTEGER PRIMARY KEY REFERENCES assessments(id) ON DELETE CASCADE,
  profile           TEXT        NOT NULL DEFAULT 'ademe',
  principal_source  TEXT        NOT NULL DEFAULT 'ADEME',
  overrides         JSONB       NOT NULL DEFAULT '{}',
  gwp               TEXT        NOT NULL DEFAULT 'AR5',
  -- Instantané des facteurs utilisés, figé à la soumission pour l'audit
  snapshot          JSONB,
  frozen_at         TIMESTAMPTZ,
  updated_by        INTEGER     REFERENCES users(id) ON DELETE SET NULL,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_factor_settings_frozen
  ON assessment_factor_settings (assessment_id) WHERE frozen_at IS NOT NULL;
