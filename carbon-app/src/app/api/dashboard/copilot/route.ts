import { NextResponse } from 'next/server'
import { getCompanySession, unauthorized } from '@/lib/company'
import { query } from '@/lib/db'
import { getFactorMap } from '@/lib/factor-library'
import { companyTodo, type TodoBilan } from '@/lib/copilot'

export const dynamic = 'force-dynamic'

/** Copilote reminders across the company's sites (computed on read: no scheduler) */
export async function GET() {
  const session = await getCompanySession()
  if (!session) return unauthorized()
  try {
    const [sites, bilans, filled, factors] = await Promise.all([
      query('SELECT id, name FROM sites WHERE company_id = $1 ORDER BY name', [session.companyId]),
      query(
        `SELECT a.id, a.name, a.year, a.approach, COALESCE(a.start_month, 1) AS start_month, COALESCE(a.end_month, 12) AS end_month,
                s.id AS site_id, s.name AS site_name,
                EXISTS (SELECT 1 FROM certification_requests cr WHERE cr.assessment_id = a.id AND cr.status <> 'rejected') AS locked,
                EXISTS (SELECT 1 FROM assessment_profiles p WHERE p.assessment_id = a.id AND p.answers <> '{}'::jsonb) AS profiled
         FROM assessments a JOIN sites s ON s.id = a.site_id
         WHERE s.company_id = $1`,
        [session.companyId]
      ),
      query(
        `SELECT e.assessment_id, e.emission_factor_id, array_agg(DISTINCT e.month) AS months
         FROM emission_entries e JOIN assessments a ON a.id = e.assessment_id JOIN sites s ON s.id = a.site_id
         WHERE s.company_id = $1 AND a.year >= EXTRACT(YEAR FROM NOW())::int - 1 AND e.quantity > 0
         GROUP BY e.assessment_id, e.emission_factor_id`,
        [session.companyId]
      ),
      getFactorMap(),
    ])
    const byBilan = new Map<number, Record<string, number[]>>()
    for (const r of filled.rows) {
      const m = byBilan.get(r.assessment_id) ?? {}
      m[r.emission_factor_id] = (r.months as unknown[]).map(Number)
      byBilan.set(r.assessment_id, m)
    }
    const list: TodoBilan[] = bilans.rows.map(b => ({
      id: b.id, name: b.name, year: Number(b.year), siteId: b.site_id, siteName: b.site_name, approach: b.approach,
      months: Array.from({ length: Math.max(0, b.end_month - b.start_month + 1) }, (_, i) => b.start_month + i),
      locked: b.locked, profiled: b.profiled, filled: byBilan.get(b.id) ?? {},
    }))
    const items = companyTodo({ bilans: list, sites: sites.rows, factors: Array.from(factors.values()), today: new Date() })
    return NextResponse.json({ items })
  } catch (err) {
    console.error('[dashboard/copilot]', err)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
