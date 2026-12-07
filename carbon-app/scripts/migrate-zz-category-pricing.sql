-- Per-category access pricing lives with the category compliance rule.
-- NULL means "use the global platform_settings tariff".

ALTER TABLE compliance_rules ADD COLUMN IF NOT EXISTS annual_price numeric;
ALTER TABLE compliance_rules ADD COLUMN IF NOT EXISTS annual_duration_days integer;
ALTER TABLE compliance_rules ADD COLUMN IF NOT EXISTS monthly_price numeric;
ALTER TABLE compliance_rules ADD COLUMN IF NOT EXISTS monthly_duration_days integer;

-- Demo tariffs: one coherent price list per category, editable from Regles.
UPDATE compliance_rules SET annual_price = CASE category_code
  WHEN 'micro' THEN 600000
  WHEN 'pme' THEN 1500000
  WHEN 'pme_plus' THEN 3000000
  WHEN 'moyenne' THEN 4500000
  WHEN 'grande' THEN 6000000
  ELSE 3000000
END
WHERE annual_price IS NULL;

UPDATE compliance_rules SET annual_duration_days = 365 WHERE annual_duration_days IS NULL;

UPDATE compliance_rules SET monthly_price = CASE category_code
  WHEN 'micro' THEN 60000
  WHEN 'pme' THEN 150000
  WHEN 'pme_plus' THEN 250000
  WHEN 'moyenne' THEN 350000
  WHEN 'grande' THEN 500000
  ELSE 250000
END
WHERE monthly_price IS NULL;

UPDATE compliance_rules SET monthly_duration_days = 30 WHERE monthly_duration_days IS NULL;
