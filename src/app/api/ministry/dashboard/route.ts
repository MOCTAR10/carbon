import { NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { getMinistrySession } from '@/lib/ministry'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    if (!await getMinistrySession()) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

    const [metrics, recent] = await Promise.all([
      query(`SELECT
               COUNT(*) FILTER (WHERE cr.status = 'attestation_issued')::int AS complete,
               COUNT(*) FILTER (WHERE cr.status = 'attestation_issued' AND cr.ministry_avis_at IS NOT NULL)::int AS sealed,
               COUNT(*) FILTER (WHERE cr.status = 'attestation_issued' AND cr.ministry_avis_at IS NULL)::int AS pending_seal,
               COUNT(*) FILTER (WHERE cr.status = 'attestation_issued'
                                  AND cr.attestation_at >= DATE_TRUNC('year', NOW()))::int AS this_year,
               COALESCE(SUM(a.total_co2eq) FILTER (WHERE cr.status = 'attestation_issued'), 0) AS total_co2eq
             FROM certification_requests cr
             JOIN assessments a ON a.id = cr.assessment_id`),
      query(`SELECT cr.id, c.name AS company_name, c.sector, cr.reference,
                    cr.attestation_at, cr.ministry_avis_number, cr.ministry_avis_date,
                    COALESCE(a.total_co2eq, 0)::float AS co2
             FROM certification_requests cr
             JOIN companies c ON c.id = cr.company_id
             JOIN assessments a ON a.id = cr.assessment_id
             WHERE cr.status = 'attestation_issued'
             ORDER BY COALESCE(cr.ministry_avis_at, cr.attestation_at) DESC NULLS LAST, cr.id DESC
             LIMIT 8`),
    ])

    const m = metrics.rows[0] || {}
    return NextResponse.json({
      metrics: {
        complete: Number(m.complete || 0),
        sealed: Number(m.sealed || 0),
        pendingSeal: Number(m.pending_seal || 0),
        thisYear: Number(m.this_year || 0),
        totalCo2eq: Number(m.total_co2eq || 0),
      },
      recent: recent.rows.map((r: Record<string, unknown>) => ({
        id: r.id,
        companyName: r.company_name,
        sector: r.sector,
        reference: r.reference,
        attestationAt: r.attestation_at,
        ministryAvisNumber: r.ministry_avis_number,
        ministryAvisDate: r.ministry_avis_date,
        co2: Number(r.co2 || 0),
      })),
    })
  } catch (error) {
    console.error('Ministry dashboard error:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
