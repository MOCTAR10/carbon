-- CarbonTrack — Migration: CarbonTrack reference, DGEPN certificate details, paper original delivery
-- Run: psql -U postgres -d carbontrack -f scripts/migrate-dgepn-certificate.sql
-- Idempotent (no version table: CI applies every script twice).
--
-- Two numbers live side by side:
--   reference           CarbonTrack's own dossier number (CT-2026-00042), assigned at request time,
--                       printed on our PDFs and usable on /verify;
--   certificate_number  the number printed by the DGEPN on the official certificate (entered by the expert).
-- dgepn_details holds the other fields copied from the paper certificate (JSON: the DGEPN template is not
-- known yet, see src/lib/dgepn.ts). GreenLeaves hands the paper original to the company: original_* columns.

ALTER TABLE certification_requests
  ADD COLUMN IF NOT EXISTS reference VARCHAR(30),
  ADD COLUMN IF NOT EXISTS dgepn_details JSONB,
  ADD COLUMN IF NOT EXISTS original_received_at DATE,
  ADD COLUMN IF NOT EXISTS original_delivered_at DATE,
  ADD COLUMN IF NOT EXISTS original_delivered_to VARCHAR(200),
  ADD COLUMN IF NOT EXISTS original_delivery_method VARCHAR(30);

-- Existing requests: year of the request + id
UPDATE certification_requests
SET reference = 'CT-' || EXTRACT(YEAR FROM COALESCE(requested_at, NOW()))::int || '-' || LPAD(id::text, 5, '0')
WHERE reference IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_cert_requests_reference ON certification_requests(reference);

-- New requests: assigned by the database, so every insert path gets one
CREATE OR REPLACE FUNCTION set_certification_reference() RETURNS trigger AS $$
BEGIN
  IF NEW.reference IS NULL THEN
    NEW.reference := 'CT-' || EXTRACT(YEAR FROM COALESCE(NEW.requested_at, NOW()))::int || '-' || LPAD(NEW.id::text, 5, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_certification_reference ON certification_requests;
CREATE TRIGGER trg_certification_reference
  BEFORE INSERT ON certification_requests
  FOR EACH ROW EXECUTE FUNCTION set_certification_reference();

COMMENT ON COLUMN certification_requests.reference IS 'CarbonTrack dossier number (CT-YYYY-NNNNN), distinct from the DGEPN certificate_number';
COMMENT ON COLUMN certification_requests.dgepn_details IS 'Fields copied from the DGEPN certificate (validUntil, period, certifiedTco2e, signatory, observations)';
