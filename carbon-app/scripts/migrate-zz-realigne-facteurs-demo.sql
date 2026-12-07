-- Réaligne les bilans saisis avec l'ancien schéma d'identifiants de facteurs (ADEME-1-1 … ADEME-3-8)
-- sur les facteurs actuels de la bibliothèque `emission_factors`.
--
-- Principes :
--   • les émissions de chaque ligne sont CONSERVÉES (total_co2eq inchangé) ; la quantité est recalculée
--     dans l'unité du facteur cible, car certaines unités changent (kg → tonne, km → passager.km) ;
--   • l'amont (well-to-tank) est réécrit pour les scopes 1 et 2, comme le fait l'API de sauvegarde ;
--   • les totaux stockés du bilan sont recalculés avec la même règle de scission que l'application.
--
-- Idempotent : après la première exécution, plus aucune ligne ne porte les anciens identifiants ;
-- les UPDATE ne touchent donc plus rien. Voir `scripts/seed-ministry-demo.mjs` (EMISSION_POSTS)
-- pour la correspondance métier d'origine.

BEGIN;

CREATE TEMP TABLE _legacy_factor_map (old_id text PRIMARY KEY, new_id text NOT NULL) ON COMMIT DROP;

INSERT INTO _legacy_factor_map (old_id, new_id) VALUES
  ('ADEME-1-1', 'diesel_mobile'),              -- Diesel moteur — flotte routière
  ('ADEME-1-2', 'off_road_diesel'),            -- Gazole non routier — engins
  ('ADEME-1-3', 'natural_gas_fr_2015'),        -- Gaz naturel — chaudière
  ('ADEME-1-4', 'r134a'),                      -- Fuites de réfrigérant R134a
  ('ADEME-1-5', 'gasoline_mobile'),            -- Essence sans plomb — véhicules légers
  ('ADEME-1-6', 'propane_fr'),                 -- Propane — groupe électrogène
  ('ADEME-2-1', 'elec_ember_gabon'),           -- Électricité réseau — site principal
  ('ADEME-2-2', 'elec_ember_monde'),           -- Électricité réseau — entrepôt
  ('ADEME-2-3', 'steam_fr'),                   -- Climatisation — chaleur achetée
  ('ADEME-2-4', 'elec_fr_transport'),          -- Électricité — bornes de recharge
  ('ADEME-3-1', 'paper_fr'),                   -- Achats de biens et services
  ('ADEME-3-2', 'defra24_container_ship_tkm'), -- Fret maritime — conteneurs import
  ('ADEME-3-3', 'plane_medium'),               -- Déplacements professionnels — air
  ('ADEME-3-4', 'waste_plastic'),              -- Déchets plastiques — traitement
  ('ADEME-3-5', 'concrete_fr'),                -- Travaux publics — immobilisations
  ('ADEME-3-6', 'bus_fr'),                     -- Domicile-travail — navettes
  ('ADEME-3-7', 'defra24_mineral_oil_t'),      -- Amont énergie — extraction et raffinage
  ('ADEME-3-8', 'defra24_tyres_t');            -- Services externalisés — maintenance

-- Bilans concernés, pour ne recalculer que leurs totaux.
CREATE TEMP TABLE _legacy_assessments ON COMMIT DROP AS
SELECT DISTINCT e.assessment_id
  FROM emission_entries e
  JOIN _legacy_factor_map m ON m.old_id = e.emission_factor_id;

UPDATE emission_entries e
   SET emission_factor_id = m.new_id,
       category           = f.category,
       subcategory        = f.subcategory,
       factor_name        = f.name_fr,
       unit               = f.unit,
       scope              = f.scope,
       factor_value       = f.factor_total,
       quantity           = ROUND(e.total_co2eq / NULLIF(f.factor_total, 0), 4),
       upstream_value     = CASE WHEN f.scope = 3 THEN 0 ELSE LEAST(f.factor_upstream, f.factor_total) END,
       upstream_co2eq     = ROUND(
                              (e.total_co2eq / NULLIF(f.factor_total, 0))
                              * (CASE WHEN f.scope = 3 THEN 0 ELSE LEAST(f.factor_upstream, f.factor_total) END), 2),
       ghg_category       = f.ghg_category,
       iso_category       = f.iso_category,
       description        = f.name_fr || ' — bilan ' || e.year,
       source_characterization = f.region
  FROM _legacy_factor_map m
  JOIN emission_factors f ON f.id = m.new_id
 WHERE e.emission_factor_id = m.old_id;

-- Justificatifs rattachés à un ancien facteur (aucun aujourd'hui, mais la table suit la même clé).
UPDATE audit_documents d
   SET emission_factor_id = m.new_id
  FROM _legacy_factor_map m
 WHERE d.emission_factor_id = m.old_id;

-- Totaux des bilans touchés : même agrégat que scope-split.ts / UPDATE_ASSESSMENT_TOTALS_SQL.
UPDATE assessments a
   SET total_co2eq  = t.total,
       scope1_co2eq = t.scope1,
       scope2_co2eq = t.scope2,
       scope3_co2eq = t.scope3,
       updated_at   = NOW()
  FROM (
    SELECT e.assessment_id,
           COALESCE(SUM(e.total_co2eq), 0) AS total,
           COALESCE(SUM(e.total_co2eq - COALESCE(e.upstream_co2eq, 0)) FILTER (WHERE e.scope = 1), 0) AS scope1,
           COALESCE(SUM(e.total_co2eq - COALESCE(e.upstream_co2eq, 0)) FILTER (WHERE e.scope = 2), 0) AS scope2,
           COALESCE(SUM(e.total_co2eq) FILTER (WHERE e.scope = 3), 0)
             + COALESCE(SUM(e.upstream_co2eq) FILTER (WHERE e.scope IN (1, 2)), 0) AS scope3
      FROM emission_entries e
      JOIN _legacy_assessments la ON la.assessment_id = e.assessment_id
     GROUP BY e.assessment_id
  ) t
 WHERE a.id = t.assessment_id;

COMMIT;
