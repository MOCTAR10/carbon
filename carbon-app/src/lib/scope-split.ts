// GHG Protocol scope split of an emission factor. The library's factors give a total = upstream (well-to-tank:
// extraction, refining, transport of the fuel or energy) + combustion. Only the combustion belongs to scope 1
// or 2; the upstream part of a scope 1/2 factor is scope 3, category 3 « activités liées aux combustibles et à
// l'énergie ». Scope 3 factors keep their whole total in their own category. Pure: shared by API and pages.

export const UPSTREAM_GHG_CATEGORY = '3-3 Activités liées aux combustibles et à l’énergie (amont)'
export const UPSTREAM_ISO_CATEGORY = '3-3'
export const UPSTREAM_SUBCATEGORY = 'upstream_energy'

/** Upstream share per unit that goes to scope 3 (0 for scope 3 factors) */
export function upstreamPerUnit(f: { scope: number; factorUpstream: number; factorTotal: number }): number {
  if (f.scope === 3 || !(f.factorUpstream > 0)) return 0
  return Math.min(f.factorUpstream, f.factorTotal)
}

/** kgCO2e of a quantity split by scope: [scope1, scope2, scope3] */
export function scopesOf(f: { scope: number; factorUpstream: number; factorTotal: number }, quantity: number): [number, number, number] {
  const up = upstreamPerUnit(f) * quantity
  const out: [number, number, number] = [0, 0, 0]
  out[f.scope - 1] += f.factorTotal * quantity - up
  out[2] += up
  return out
}

/** SQL aggregate of an assessment's totals (emission_entries alias-free), same split as scopesOf */
export const SCOPE_TOTALS_SQL = `
  COALESCE(SUM(total_co2eq), 0) AS total,
  COALESCE(SUM(total_co2eq - COALESCE(upstream_co2eq, 0)) FILTER (WHERE scope = 1), 0) AS scope1,
  COALESCE(SUM(total_co2eq - COALESCE(upstream_co2eq, 0)) FILTER (WHERE scope = 2), 0) AS scope2,
  COALESCE(SUM(total_co2eq) FILTER (WHERE scope = 3), 0) + COALESCE(SUM(upstream_co2eq) FILTER (WHERE scope IN (1, 2)), 0) AS scope3`

/** Recomputes the stored totals of one assessment from its entries (use inside the saving transaction) */
export const UPDATE_ASSESSMENT_TOTALS_SQL = `
  UPDATE assessments a SET total_co2eq = t.total, scope1_co2eq = t.scope1, scope2_co2eq = t.scope2, scope3_co2eq = t.scope3, updated_at = NOW()
  FROM (SELECT ${SCOPE_TOTALS_SQL} FROM emission_entries WHERE assessment_id = $1) t
  WHERE a.id = $1
  RETURNING t.total, t.scope1, t.scope2, t.scope3`

/** An assessment's entries ($1) as reported, for SQL aggregates: category, scope, total_co2eq with the upstream split */
export const SPLIT_ENTRIES_SQL = `(
  SELECT category, scope, total_co2eq - COALESCE(upstream_co2eq, 0) AS total_co2eq FROM emission_entries WHERE assessment_id = $1
  UNION ALL
  SELECT category, 3, upstream_co2eq FROM emission_entries WHERE assessment_id = $1 AND scope IN (1, 2) AND upstream_co2eq > 0
)`

type Row = Record<string, unknown>
const n = (v: unknown) => (typeof v === 'number' ? v : parseFloat(String(v ?? ''))) || 0

/**
 * Entries as reported: a scope 1/2 entry with an upstream part becomes two lines — its combustion in its own
 * scope, and its upstream part in scope 3 category 3 (same quantity, upstream factor). Totals are unchanged.
 * Works on raw DB rows (snake_case); numeric columns of the derived lines are numbers.
 */
export function splitUpstream<T extends Row>(rows: T[]): T[] {
  const out: T[] = []
  for (const r of rows) {
    const up = n(r.upstream_co2eq)
    const scope = Number(r.scope)
    if (!(up > 0) || scope === 3) { out.push(r); continue }
    const total = n(r.total_co2eq)
    const upValue = n(r.upstream_value)
    out.push({ ...r, total_co2eq: round2(total - up), factor_value: n(r.factor_value) - upValue })
    out.push({
      ...r,
      id: typeof r.id === 'number' ? -r.id : `${r.id}-amont`,
      emission_factor_id: r.emission_factor_id ? `${r.emission_factor_id}:amont` : r.emission_factor_id,
      factor_name: `${r.factor_name} — amont (production et transport)`,
      subcategory: UPSTREAM_SUBCATEGORY,
      scope: 3,
      ghg_category: UPSTREAM_GHG_CATEGORY,
      iso_category: UPSTREAM_ISO_CATEGORY,
      factor_value: upValue,
      total_co2eq: up,
      upstream_co2eq: 0,
      derived_from: r.id,
    } as T)
  }
  return out
}

const round2 = (v: number) => Math.round(v * 100) / 100
