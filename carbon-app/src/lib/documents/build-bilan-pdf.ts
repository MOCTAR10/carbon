import { query } from '@/lib/db'
import { buildBilanProPdf } from '@/lib/documents/bilan-pro-pdf.mjs'
import { splitUpstream } from '@/lib/scope-split'

/**
 * Full Bilan GES PDF for a dossier, rendered with the company report design
 * (same template as the monthly / annual "Rapport PDF") and Hyra Carbone branding.
 * Used by the Ministry downloads and by the dossier ZIP.
 *
 * `mode` selects the report cover and content: annual (default) or monthly detailed.
 */
export type BilanPdfMode = 'yearly' | 'monthly'

export async function buildBilanPdf(
  certId: number,
  mode: BilanPdfMode = 'yearly',
): Promise<{ buffer: Buffer; filename: string }> {
  const certResult = await query(
    `SELECT cr.id, cr.reference, cr.attestation_at, cr.inspection_date, cr.expert_name,
            cr.ministry_avis_number, cr.ministry_avis_date,
            a.id AS assessment_id, a.name AS assessment_name, a.year AS assessment_year,
            a.total_co2eq, a.scope1_co2eq, a.scope2_co2eq, a.scope3_co2eq,
            COALESCE(a.start_month, 1) AS start_month, COALESCE(a.end_month, 12) AS end_month,
            s.name AS site_name,
            c.id AS company_id, c.name AS company_name, c.sector, c.rccm, c.category_code
     FROM certification_requests cr
     JOIN assessments a ON a.id = cr.assessment_id
     JOIN sites s ON s.id = a.site_id
     JOIN companies c ON c.id = cr.company_id
     WHERE cr.id = $1`,
    [certId]
  )
  if (certResult.rows.length === 0) throw new Error('Dossier introuvable')
  const r = certResult.rows[0]

  const entries = await query(
    `SELECT scope, category, subcategory, factor_name, quantity, unit, factor_value,
            total_co2eq, month, year, ghg_category, iso_category, description, emission_factor_id
     FROM emission_entries
     WHERE assessment_id = $1
     ORDER BY scope, category, factor_name, month`,
    [r.assessment_id]
  )

  const fmt = (d: unknown) => {
    if (!d) return ''
    const date = new Date(String(d))
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('fr-FR')
  }

  const reference: string = r.reference ?? `CT-${certId}`
  const buffer = await buildBilanProPdf({
    company: {
      id: r.company_id,
      name: r.company_name,
      sector: r.sector ?? '',
      rccm: r.rccm ?? '',
      category: r.category_code ?? '',
    },
    assessment: {
      name: r.assessment_name,
      year: parseInt(r.assessment_year, 10),
      total: parseFloat(r.total_co2eq ?? 0) || 0,
      scope1: parseFloat(r.scope1_co2eq ?? 0) || 0,
      scope2: parseFloat(r.scope2_co2eq ?? 0) || 0,
      scope3: parseFloat(r.scope3_co2eq ?? 0) || 0,
      start_month: Number(r.start_month),
      end_month: Number(r.end_month),
      site_name: r.site_name,
    },
    entries: splitUpstream(entries.rows),
    reference,
    attestationDate: fmt(r.attestation_at),
    auditDate: fmt(r.inspection_date),
    agentName: r.expert_name ?? '',
    ministryAvisNumber: r.ministry_avis_number ?? '',
    ministryAvisDate: fmt(r.ministry_avis_date),
    mode,
  })

  const safe = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 60)
  return {
    buffer,
    filename: `bilan-ges-${safe(r.company_name)}-${r.assessment_year}-${mode === 'monthly' ? 'mensuel' : 'annuel'}-${safe(reference)}.pdf`,
  }
}
