// Rebuild an emission factor from a stored `emission_entries` row.
//
// A bilan keeps the factor values it was saved with: ids change (old import schemes), factors are
// retired and purged, but the entries — and the totals they produced — must stay readable. Without
// this fallback the bilan page drops every such row and displays 0 everywhere, and a re-save would
// delete it for good (POST /api/emissions replaces all entries).
//
// Rebuilt factors are `retired`, so the picker never offers them again; they stay visible in
// "Autres sources" because the bilan already uses them.

import type { LibraryFactor } from '@/lib/factor-library'

type Row = Record<string, unknown>

const text = (v: unknown) => (v == null ? '' : String(v).trim())

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : NaN
}

/** A usable factor, or null when the row does not carry enough to recompute its emissions. */
export function factorFromStoredEntry(row: Row): LibraryFactor | null {
  const id = text(row.emission_factor_id)
  const unit = text(row.unit)
  const total = num(row.factor_value)
  const scope = Number(row.scope)
  if (!id || !unit || !(total > 0) || ![1, 2, 3].includes(scope)) return null

  const name = text(row.factor_name) || id
  // Upstream (well-to-tank) is stored per unit, and is part of the total.
  const upstream = Math.max(0, Math.min(num(row.upstream_value) || 0, total))

  return {
    id,
    category: text(row.category) || 'non_energy',
    subcategory: text(row.subcategory),
    name,
    nameFr: name,
    unit,
    factorUpstream: upstream,
    factorCombustion: Math.max(0, total - upstream),
    factorTotal: total,
    // `description` stored "<name> - <source>"; `source_characterization` stored the region.
    source: '',
    sourceRef: '',
    region: text(row.source_characterization),
    uncertainty: 0,
    scope: scope as 1 | 2 | 3,
    ghgCategory: text(row.ghg_category),
    isoCategory: text(row.iso_category),
    sourceYear: null,
    licence: '',
    keywords: [],
    sectors: [],
    siteTypes: [],
    isRecommended: false,
    status: 'retired',
    updatedAt: new Date(0).toISOString(),
  }
}
