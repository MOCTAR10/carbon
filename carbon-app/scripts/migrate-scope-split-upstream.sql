-- GHG Protocol scope split: the upstream part (well-to-tank) of scope 1/2 factors is scope 3, category 3.
-- Each entry keeps its total; upstream_value / upstream_co2eq record the upstream share, and the assessment
-- totals are re-split: scope 1/2 = combustion only, scope 3 += upstream. Totals are unchanged.
-- Idempotent: only entries never split (upstream_co2eq IS NULL) are backfilled, from the factor's current
-- upstream/total ratio applied to the value saved in the entry. Runs after the factor library migrations.

ALTER TABLE emission_entries ADD COLUMN IF NOT EXISTS upstream_value NUMERIC(15, 6);
ALTER TABLE emission_entries ADD COLUMN IF NOT EXISTS upstream_co2eq NUMERIC(15, 2);

UPDATE emission_entries e
SET upstream_value = ROUND(e.factor_value * ef.factor_upstream / ef.factor_total, 6),
    upstream_co2eq = ROUND(e.total_co2eq * ef.factor_upstream / ef.factor_total, 2)
FROM emission_factors ef
WHERE ef.id = e.emission_factor_id
  AND e.upstream_co2eq IS NULL
  AND e.scope IN (1, 2)
  AND ef.factor_upstream > 0 AND ef.factor_total > 0;

UPDATE emission_entries SET upstream_value = 0, upstream_co2eq = 0 WHERE upstream_co2eq IS NULL;

-- Every bilan, certified ones included: totals unchanged, scope split corrected
UPDATE assessments a
SET scope1_co2eq = t.scope1, scope2_co2eq = t.scope2, scope3_co2eq = t.scope3
FROM (
  SELECT assessment_id,
    COALESCE(SUM(total_co2eq - upstream_co2eq) FILTER (WHERE scope = 1), 0) AS scope1,
    COALESCE(SUM(total_co2eq - upstream_co2eq) FILTER (WHERE scope = 2), 0) AS scope2,
    COALESCE(SUM(total_co2eq) FILTER (WHERE scope = 3), 0) + COALESCE(SUM(upstream_co2eq) FILTER (WHERE scope IN (1, 2)), 0) AS scope3
  FROM emission_entries GROUP BY assessment_id
) t
WHERE a.id = t.assessment_id
  AND (a.scope1_co2eq, a.scope2_co2eq, a.scope3_co2eq) IS DISTINCT FROM (t.scope1, t.scope2, t.scope3);
