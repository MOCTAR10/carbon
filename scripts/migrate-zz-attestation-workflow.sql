-- CarbonTrack — Migration : workflow « Attestation de Validation »
-- Idempotent (aucune table de version : CI rejoue chaque script deux fois).
--
-- Nouveau modèle métier :
--   * l'entreprise dépose un bilan puis demande son Attestation de Validation ;
--   * Hyra Carbone planifie l'audit terrain, le réalise, puis délivre l'Attestation
--     (bordereau généré, imprimé, signé, tamponné et téléversé au dossier) ;
--   * un dossier EST COMPLET dès que l'Attestation de Validation est téléversée ;
--   * le Ministère ne voit que ces dossiers complets, peut télécharger le bilan et
--     l'attestation, puis téléverser son Avis de Conformité (sceau national, optionnel).
--
-- Ce script supprime les numéros de suivi doublons (avis, CT, OGEC, CNC, DGEPN) :
--   reference          = l'unique N° de dossier (CT-AAAA-NNNNN)
--   ministry_avis_*    = l'Avis de Conformité émis par le Ministère (document + métadonnées)
--   attestation_at     = date de délivrance de l'Attestation de Validation

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Statuts : certified → attestation_issued, étapes Ministère/OGEC → audit_done
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE certification_requests ALTER COLUMN status SET DEFAULT 'pending';

UPDATE certification_requests
SET status = 'attestation_issued', updated_at = NOW()
WHERE status IN ('certified', 'avis_issued', 'certificate_generated');

UPDATE certification_requests
SET status = 'audit_done', updated_at = NOW()
WHERE status IN ('dossier_compiled', 'submitted_to_ogec', 'submitted_to_cnc');

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Date de délivrance unique : attested_at (ex-certified_at)
-- ─────────────────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'certification_requests' AND column_name = 'certified_at'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'certification_requests' AND column_name = 'attestation_at'
    ) THEN
      ALTER TABLE certification_requests RENAME COLUMN certified_at TO attestation_at;
    ELSE
      EXECUTE $mig$
        UPDATE certification_requests
        SET attestation_at = COALESCE(attestation_at, certified_at)
        WHERE attestation_at IS NULL AND certified_at IS NOT NULL
      $mig$;
      ALTER TABLE certification_requests DROP COLUMN certified_at;
    END IF;
  END IF;
END $$;

ALTER TABLE certification_requests
  ADD COLUMN IF NOT EXISTS attestation_at TIMESTAMP;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Avis de Conformité du Ministère (seul document « avis » restant)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE certification_requests
  ADD COLUMN IF NOT EXISTS ministry_avis_number VARCHAR(100),
  ADD COLUMN IF NOT EXISTS ministry_avis_date   DATE,
  ADD COLUMN IF NOT EXISTS ministry_avis_at     TIMESTAMP,
  ADD COLUMN IF NOT EXISTS ministry_avis_notes  TEXT,
  ADD COLUMN IF NOT EXISTS ministry_avis_by     INTEGER REFERENCES users(id) ON DELETE SET NULL;

-- Reprise des anciens avis (qui étaient justement émis par le Ministère).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'certification_requests' AND column_name = 'avis_number') THEN
    EXECUTE $mig$
      UPDATE certification_requests
      SET ministry_avis_number = NULLIF(avis_number, '')
      WHERE ministry_avis_number IS NULL AND NULLIF(avis_number, '') IS NOT NULL
    $mig$;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'certification_requests' AND column_name = 'certificate_number') THEN
    EXECUTE $mig$
      UPDATE certification_requests
      SET ministry_avis_number = NULLIF(certificate_number, '')
      WHERE ministry_avis_number IS NULL AND NULLIF(certificate_number, '') IS NOT NULL
    $mig$;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'certification_requests' AND column_name = 'cnc_certificate_number') THEN
    EXECUTE $mig$
      UPDATE certification_requests
      SET ministry_avis_number = NULLIF(cnc_certificate_number, '')
      WHERE ministry_avis_number IS NULL AND NULLIF(cnc_certificate_number, '') IS NOT NULL
    $mig$;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'certification_requests' AND column_name = 'avis_date') THEN
    EXECUTE $mig$
      UPDATE certification_requests
      SET ministry_avis_date = avis_date
      WHERE ministry_avis_date IS NULL AND avis_date IS NOT NULL
    $mig$;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'certification_requests' AND column_name = 'cnc_certificate_generated_at') THEN
    EXECUTE $mig$
      UPDATE certification_requests
      SET ministry_avis_date = cnc_certificate_generated_at::date
      WHERE ministry_avis_date IS NULL AND cnc_certificate_generated_at IS NOT NULL
    $mig$;
  END IF;
END $$;

UPDATE certification_requests
SET ministry_avis_at = COALESCE(ministry_avis_at, ministry_avis_date::timestamp, attestation_at)
WHERE ministry_avis_number IS NOT NULL AND ministry_avis_at IS NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Documents : l'ancien « certificate » était l'avis du Ministère → ministry_avis,
--    les autres deviennent l'attestation du dossier.
-- ─────────────────────────────────────────────────────────────────────────────
UPDATE certification_documents cd
SET doc_type = 'ministry_avis'
FROM certification_requests cr
WHERE cd.certification_id = cr.id
  AND cd.doc_type = 'certificate'
  AND cr.ministry_avis_number IS NOT NULL;

UPDATE certification_documents SET doc_type = 'attestation'  WHERE doc_type = 'certificate';
UPDATE certification_documents SET doc_type = 'audit_report' WHERE doc_type = 'inspection_report';

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Suppression des colonnes de suivi doublons
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE certification_requests
  DROP COLUMN IF EXISTS certificate_number,
  DROP COLUMN IF EXISTS avis_number,
  DROP COLUMN IF EXISTS avis_date,
  DROP COLUMN IF EXISTS avis_pdf_url,
  DROP COLUMN IF EXISTS avis_period_start,
  DROP COLUMN IF EXISTS avis_period_end,
  DROP COLUMN IF EXISTS avis_total_co2eq,
  DROP COLUMN IF EXISTS dgepn_details,
  DROP COLUMN IF EXISTS submitted_to_ogec_at,
  DROP COLUMN IF EXISTS ogec_reference,
  DROP COLUMN IF EXISTS dossier_compiled_at,
  DROP COLUMN IF EXISTS submitted_to_cnc_at,
  DROP COLUMN IF EXISTS cnc_user_id,
  DROP COLUMN IF EXISTS cnc_reviewed_at,
  DROP COLUMN IF EXISTS cnc_notes,
  DROP COLUMN IF EXISTS cnc_certificate_pdf_url,
  DROP COLUMN IF EXISTS cnc_certificate_generated_at,
  DROP COLUMN IF EXISTS cnc_certificate_number,
  DROP COLUMN IF EXISTS cnc_deposit_reference,
  DROP COLUMN IF EXISTS original_received_at,
  DROP COLUMN IF EXISTS original_delivered_at,
  DROP COLUMN IF EXISTS original_delivered_to,
  DROP COLUMN IF EXISTS original_delivery_method;

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Index et documentation
-- ─────────────────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_cert_requests_attestation ON certification_requests(attestation_at)
  WHERE attestation_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_cert_requests_ministry_avis ON certification_requests(ministry_avis_at)
  WHERE ministry_avis_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_cert_docs_type ON certification_documents(certification_id, doc_type);

COMMENT ON COLUMN certification_requests.status IS
  'pending | assigned | in_progress | audit_done | attestation_issued | rejected';
COMMENT ON COLUMN certification_requests.reference IS
  'Unique dossier number (CT-YYYY-NNNNN), printed on every Hyra Carbone document';
COMMENT ON COLUMN certification_requests.attestation_at IS
  'Delivery date of the Attestation de Validation — the dossier is complete from this moment on';
COMMENT ON COLUMN certification_requests.ministry_avis_number IS
  'Avis de Conformité issued by the Ministry (national seal, optional)';
COMMENT ON COLUMN certification_documents.doc_type IS
  'attestation | ministry_avis | audit_report | other';
