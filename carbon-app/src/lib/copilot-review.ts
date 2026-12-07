// What the expert sees of the company's Copilote work: the Scope 3 screening (each category quantified, or
// excluded with its reason) and the justifications written for the Copilote alerts. Server only.
import { query } from '@/lib/db'
import { getFactorMap } from '@/lib/factor-library'
import { EXCLUSION_REASONS, defaultScreening, screenScope3, type Notes, type Quantities, type Scope3Screening } from '@/lib/copilot'

export interface CopilotReview {
  /** The company validated its screening (otherwise: sector defaults) */
  scope3Validated: boolean
  scope3: { n: number; label: string; relevant: boolean; status: string; kg: number; reason: string | null; note: string | null }[]
  notes: { id: string; title: string; text: string; at: string }[]
}

export async function copilotReview(assessmentId: number, sector: string | null, siteType: string | null): Promise<CopilotReview> {
  const [profile, entries, factors] = await Promise.all([
    query('SELECT scope3, notes FROM assessment_profiles WHERE assessment_id = $1', [assessmentId]).then(r => r.rows[0]),
    query('SELECT emission_factor_id, month, quantity FROM emission_entries WHERE assessment_id = $1', [assessmentId]).then(r => r.rows),
    getFactorMap(),
  ])
  const qty: Quantities = {}
  for (const e of entries) {
    if (!e.emission_factor_id) continue
    const m = Number(e.month) || 0
    qty[e.emission_factor_id] = { ...qty[e.emission_factor_id], [m]: (qty[e.emission_factor_id]?.[m] ?? 0) + (Number(e.quantity) || 0) }
  }
  const ctx = { sector, siteType, country: null, surface: null }
  const saved: Scope3Screening = profile?.scope3 ?? {}
  const rows = screenScope3(ctx, Array.from(factors.values()), qty, { ...defaultScreening(ctx), ...saved })
  const notes: Notes = profile?.notes ?? {}
  return {
    scope3Validated: Object.keys(saved).length > 0,
    scope3: rows.map(r => ({
      n: r.cat.n, label: r.cat.label, relevant: r.relevant, status: r.status, kg: Math.round(r.kg),
      reason: r.status === 'excluded' && r.decision?.reason ? EXCLUSION_REASONS[r.decision.reason] : null,
      note: r.status === 'quantified' ? null : r.decision?.note ?? null,
    })),
    notes: Object.entries(notes).map(([id, n]) => ({ id, title: n.title ?? id, text: n.text, at: n.at })),
  }
}
