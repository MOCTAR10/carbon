import QRCode from 'qrcode'
import { query } from '@/lib/db'
import { generateAttestationPDF, type AttestationData } from '@/lib/documents/AttestationPDF'

const APPROACH_LABELS: Record<string, string> = {
  operational_control: 'Contrôle opérationnel',
  financial_control: 'Contrôle financier',
  equity_share: 'Quote-part du capital',
}

export class AttestationUnavailableError extends Error {}

/**
 * Loads a certification request and renders its Attestation de Validation.
 * The same PDF is used by Hyra Carbone to print/sign/stamp the original and by
 * the Ministry to read the document attached to a complete dossier.
 */
export async function buildAttestation(certId: number): Promise<{ buffer: Buffer; filename: string }> {
  const result = await query(
    `SELECT cr.id, cr.reference, cr.expert_name, cr.inspection_date, cr.audit_scheduled_date,
            cr.audit_location, cr.attestation_at, cr.status,
            a.name AS assessment_name, a.year AS assessment_year, a.approach,
            a.total_co2eq, a.scope1_co2eq, a.scope2_co2eq, a.scope3_co2eq,
            s.name AS site_name, s.address AS site_address,
            c.name AS company_name, c.rccm, c.nif, c.sector
     FROM certification_requests cr
     JOIN assessments a ON a.id = cr.assessment_id
     JOIN sites s ON s.id = a.site_id
     JOIN companies c ON c.id = cr.company_id
     WHERE cr.id = $1`,
    [certId]
  )
  if (result.rows.length === 0) throw new AttestationUnavailableError('Dossier introuvable')

  const r = result.rows[0]
  const reference: string = r.reference ?? `CT-${certId}`

  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://carbontrack.greenleaves.ga').replace(/\/$/, '')
  const verifyUrl = `${baseUrl}/verify/${encodeURIComponent(reference)}`
  let qrDataUrl: string | null = null
  try {
    qrDataUrl = await QRCode.toDataURL(verifyUrl, { margin: 0, width: 256, color: { dark: '#0c2d24', light: '#ffffff' } })
  } catch {
    qrDataUrl = null
  }

  const generatedAt = new Date().toISOString()
  const data: AttestationData = {
    reference,
    companyName: r.company_name,
    companyRccm: r.rccm ?? '',
    companyNif: r.nif ?? '',
    companySector: r.sector ?? '',
    siteName: r.site_name,
    siteAddress: r.site_address ?? '',
    assessmentName: r.assessment_name,
    assessmentYear: parseInt(r.assessment_year, 10),
    approach: APPROACH_LABELS[r.approach] ?? r.approach ?? '',
    totalCo2eq: parseFloat(r.total_co2eq ?? 0),
    scope1: parseFloat(r.scope1_co2eq ?? 0),
    scope2: parseFloat(r.scope2_co2eq ?? 0),
    scope3: parseFloat(r.scope3_co2eq ?? 0),
    agentName: r.expert_name ?? null,
    auditDate: r.inspection_date ?? r.audit_scheduled_date ?? null,
    auditLocation: r.audit_location ?? null,
    attestationDate: r.attestation_at ?? new Date().toISOString(),
    verifyUrl,
    qrDataUrl,
    generatedAt,
  }

  const buffer = await generateAttestationPDF(data)
  const safeRef = reference.replace(/[^A-Za-z0-9-]/g, '_')
  return { buffer, filename: `attestation-validation-${safeRef}.pdf` }
}
