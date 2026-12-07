import { NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { getMinistrySession } from '@/lib/ministry'

export const dynamic = 'force-dynamic'

// Complete dossiers only: a dossier is complete once its Attestation de Validation is delivered.
export async function GET() {
  try {
    if (!await getMinistrySession()) {
      return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })
    }

    const [metrics, items] = await Promise.all([
      query(`SELECT
               COUNT(*) FILTER (WHERE cr.status = 'attestation_issued')::int AS complete,
               COUNT(*) FILTER (WHERE cr.status = 'attestation_issued' AND cr.ministry_avis_at IS NOT NULL)::int AS sealed,
               COUNT(*) FILTER (WHERE cr.status = 'attestation_issued' AND cr.ministry_avis_at IS NULL)::int AS pending_seal,
               COUNT(*) FILTER (WHERE cr.status = 'attestation_issued'
                                  AND cr.attestation_at >= DATE_TRUNC('year', NOW()))::int AS this_year,
               COALESCE(SUM(a.total_co2eq) FILTER (WHERE cr.status = 'attestation_issued'), 0) AS total_co2eq
             FROM certification_requests cr
             JOIN assessments a ON a.id = cr.assessment_id`),
      query(`SELECT cr.id, cr.company_id, c.name AS company_name, c.category_code, c.sector,
                    cr.reference, cr.attestation_at,
                    cr.ministry_avis_number, cr.ministry_avis_date, cr.ministry_avis_at, cr.ministry_avis_notes,
                    a.name AS assessment_name, a.year AS assessment_year, a.total_co2eq,
                    (SELECT cd.id FROM certification_documents cd
                      WHERE cd.certification_id = cr.id AND cd.doc_type = 'attestation'
                      ORDER BY cd.created_at DESC LIMIT 1) AS attestation_doc_id,
                    (SELECT cd.id FROM certification_documents cd
                      WHERE cd.certification_id = cr.id AND cd.doc_type = 'ministry_avis'
                      ORDER BY cd.created_at DESC LIMIT 1) AS ministry_avis_doc_id
             FROM certification_requests cr
             JOIN companies c ON c.id = cr.company_id
             JOIN assessments a ON a.id = cr.assessment_id
             WHERE cr.status = 'attestation_issued'
             ORDER BY COALESCE(cr.ministry_avis_at, cr.attestation_at) DESC NULLS LAST, cr.id DESC`),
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
      items: items.rows.map((r: Record<string, unknown>) => ({
        id: r.id,
        companyId: r.company_id,
        companyName: r.company_name,
        categoryCode: r.category_code ?? null,
        sector: r.sector ?? null,
        reference: r.reference ?? null,
        attestationAt: r.attestation_at ?? null,
        assessmentName: r.assessment_name,
        assessmentYear: r.assessment_year,
        totalCo2eq: Number(r.total_co2eq || 0),
        ministryAvisNumber: r.ministry_avis_number ?? null,
        ministryAvisDate: r.ministry_avis_date ?? null,
        ministryAvisAt: r.ministry_avis_at ?? null,
        ministryAvisNotes: r.ministry_avis_notes ?? null,
        attestationDocumentId: r.attestation_doc_id ?? null,
        ministryAvisDocumentId: r.ministry_avis_doc_id ?? null,
      })),
    })
  } catch (error) {
    console.error('GET /api/ministry/dossiers error:', error)
    return NextResponse.json({ error: 'Impossible de charger les dossiers' }, { status: 500 })
  }
}
