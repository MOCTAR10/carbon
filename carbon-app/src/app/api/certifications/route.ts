import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { getCompanySession as getSession, parseId } from '@/lib/company'
import { notifyAllAdmins } from '@/lib/notifications'
import { OPEN_CERT_STATUSES } from '@/lib/certification'
import { freezeReference } from '@/lib/factor-reference-server'

export const dynamic = 'force-dynamic'

// GET: List all certification requests for the company
export async function GET() {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })

    const result = await query(
      `SELECT cr.*,
              a.name as assessment_name, a.year as assessment_year, 
              a.total_co2eq, a.scope1_co2eq, a.scope2_co2eq, a.scope3_co2eq,
              s.name as site_name
       FROM certification_requests cr
       JOIN assessments a ON cr.assessment_id = a.id
       JOIN sites s ON a.site_id = s.id
       WHERE cr.company_id = $1
       ORDER BY cr.requested_at DESC`,
      [session.companyId]
    )

    // Batch-fetch all documents in one query then group in memory
    const certIds = result.rows.map((r: { id: number }) => r.id)
    let docsMap: Record<number, Record<string, unknown>[]> = {}
    if (certIds.length > 0) {
      const docsResult = await query(
        `SELECT id, certification_id, doc_type, original_name, file_size, mime_type, created_at
         FROM certification_documents
         WHERE certification_id = ANY($1::int[])
         ORDER BY created_at DESC`,
        [certIds]
      )
      for (const d of docsResult.rows) {
        if (!docsMap[d.certification_id]) docsMap[d.certification_id] = []
        docsMap[d.certification_id].push(d)
      }
    }

    const certifications = result.rows.map((cert) => {
        const certDocs = docsMap[cert.id] ?? []
        return {
          id: cert.id,
          assessmentId: cert.assessment_id,
          assessmentName: cert.assessment_name,
          assessmentYear: cert.assessment_year,
          siteName: cert.site_name,
          totalCo2eq: parseFloat(cert.total_co2eq),
          scope1: parseFloat(cert.scope1_co2eq),
          scope2: parseFloat(cert.scope2_co2eq),
          scope3: parseFloat(cert.scope3_co2eq),
          status: cert.status,
          expertName: cert.expert_name,
          expertEmail: cert.expert_email,
          inspectionDate: cert.inspection_date,
          inspectionNotes: null, // expert working notes stay internal
          companyMessage: cert.company_message,
          adminNotes: null, // internal admin notes are never sent to the company
          rejectionReason: cert.rejection_reason,
          attestationAt: cert.attestation_at,
          reference: cert.reference,
          ministryAvisNumber: cert.ministry_avis_number,
          ministryAvisDate: cert.ministry_avis_date,
          ministryAvisAt: cert.ministry_avis_at,
          requestedAt: cert.requested_at,
          auditScheduledDate: cert.audit_scheduled_date,
          auditLocation: cert.audit_location,
          inspectionConfirmed: cert.inspection_confirmed ?? false,
          inspectionProposedDate: cert.inspection_proposed_date,
          inspectionProposedBy: cert.inspection_proposed_by,
          // The company sees the audit report once the field audit is finished
          expertReportPdfUrl: ['audit_done', 'attestation_issued'].includes(cert.status) ? (cert.expert_report_pdf_url ?? 'available') : null,
          documents: certDocs.map(d => ({
            id: d.id,
            docType: d.doc_type,
            originalName: d.original_name,
            fileSize: d.file_size,
            mimeType: d.mime_type,
            createdAt: d.created_at,
          })),
        }
      })

    return NextResponse.json(certifications)
  } catch (error) {
    console.error('Certifications list error:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}

// POST: Request certification for an assessment
export async function POST(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const assessmentId = parseId(body.assessmentId)
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 2000) : ''

    if (!assessmentId) {
      return NextResponse.json({ error: 'ID du bilan requis' }, { status: 400 })
    }

    // Verify the assessment belongs to this company
    const assessment = await query(
      `SELECT a.id, a.name, a.total_co2eq, s.company_id 
       FROM assessments a JOIN sites s ON a.site_id = s.id 
       WHERE a.id = $1 AND s.company_id = $2`,
      [assessmentId, session.companyId]
    )

    if (assessment.rows.length === 0) {
      return NextResponse.json({ error: 'Bilan non trouvé' }, { status: 404 })
    }

    // An empty bilan cannot be audited
    if (!(parseFloat(assessment.rows[0].total_co2eq) > 0)) {
      return NextResponse.json({ error: 'Saisissez et enregistrez vos données d’émissions avant de demander l’attestation' }, { status: 400 })
    }

    // Check if there's already a pending/in_progress/certified request
    const existing = await query(
      `SELECT id, status FROM certification_requests
       WHERE assessment_id = $1 AND status = ANY($2)
       ORDER BY requested_at DESC LIMIT 1`,
      [assessmentId, OPEN_CERT_STATUSES]
    )

    if (existing.rows.length > 0) {
      const s = existing.rows[0].status
      if (s === 'attestation_issued') {
        return NextResponse.json({ error: 'Ce bilan dispose déjà d’une Attestation de Validation' }, { status: 409 })
      }
      return NextResponse.json({ error: 'Une demande d’attestation est déjà en cours pour ce bilan' }, { status: 409 })
    }

    // Create the certification request
    const result = await query(
      `INSERT INTO certification_requests (assessment_id, company_id, status, company_message)
       VALUES ($1, $2, 'pending', $3)
       RETURNING *`,
      [assessmentId, session.companyId, message || null]
    )

    const newCertId = result.rows[0].id
    const assessmentName = assessment.rows[0].name

    // Fige le référentiel et les facteurs utilisés : le dossier audité ne bougera plus.
    await freezeReference(assessmentId, session.userId).catch(err => {
      console.error('Factor reference freeze error:', err)
    })

    await notifyAllAdmins(
      'cert_request',
      'Nouvelle demande d’Attestation de Validation',
      `${assessmentName} — demande soumise par l'entreprise`,
      `/admin/certifications/${newCertId}`
    )

    return NextResponse.json({
      success: true,
      message: 'Demande d’Attestation de Validation envoyée avec succès',
      certification: {
        id: result.rows[0].id,
        status: result.rows[0].status,
        requestedAt: result.rows[0].requested_at,
      },
    })
  } catch (error) {
    // Unique index uniq_cert_request_live_assessment: a concurrent request won the race
    if ((error as { code?: string })?.code === '23505') {
      return NextResponse.json({ error: 'Une demande d’attestation est déjà en cours pour ce bilan' }, { status: 409 })
    }
    console.error('Certification request error:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
