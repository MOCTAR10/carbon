import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { query } from '@/lib/db'
import { createNotification, notifyCompanyUsers } from '@/lib/notifications'
import { splitUpstream } from '@/lib/scope-split'

export const dynamic = 'force-dynamic'

async function requireAdmin(session: Awaited<ReturnType<typeof getSession>>) {
  if (!session) return false
  const result = await query('SELECT role FROM users WHERE id = $1', [session.userId])
  return result.rows.length > 0 && result.rows[0].role === 'admin'
}

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getSession('admin')
    if (!await requireAdmin(session)) return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })

    const certId = parseInt(params.id)
    const result = await query(
      `SELECT
         cr.id, cr.status, cr.requested_at, cr.updated_at,
         cr.inspection_notes, cr.inspection_checklist, cr.attestation_at,
         cr.rejection_reason, cr.admin_notes, cr.inspection_date,
         cr.company_message, cr.expert_name, cr.expert_email, cr.expert_user_id,
         cr.audit_checklist, cr.audit_scheduled_date, cr.audit_location,
         cr.inspection_confirmed, cr.inspection_proposed_date, cr.inspection_proposed_by,
         cr.expert_report_pdf_url,
         cr.reference,
         cr.ministry_avis_number, cr.ministry_avis_date, cr.ministry_avis_at,
         cr.ministry_avis_notes,
         a.id as assessment_id, a.name as assessment_name, a.year as assessment_year,
         a.total_co2eq, a.scope1_co2eq, a.scope2_co2eq, a.scope3_co2eq,
         a.approach,
         s.name as site_name, s.type as site_type, s.address as site_address,
         c.id as company_id, c.name as company_name, c.sector, c.rccm
       FROM certification_requests cr
       JOIN assessments a ON a.id = cr.assessment_id
       JOIN sites s ON s.id = a.site_id
       JOIN companies c ON c.id = cr.company_id
       WHERE cr.id = $1`,
      [certId]
    )

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Dossier introuvable' }, { status: 404 })
    }

    const r = result.rows[0]

    const entriesResult = await query(
      `SELECT id, scope, category, subcategory, factor_name,
              quantity, unit, factor_value, total_co2eq, month, year,
              ghg_category, description, source_characterization, emission_factor_id, upstream_value, upstream_co2eq
       FROM emission_entries
       WHERE assessment_id = $1
       ORDER BY scope, category, factor_name`,
      [r.assessment_id]
    )

    // GHG Protocol: the upstream part of scope 1/2 sources is scope 3 category 3
    const entries = splitUpstream(entriesResult.rows).map(e => ({
      id: e.id,
      scope: parseInt(e.scope),
      category: e.category,
      subcategory: e.subcategory,
      factorName: e.factor_name,
      quantity: parseFloat(e.quantity) || 0,
      unit: e.unit,
      factorValue: parseFloat(e.factor_value) || 0,
      totalCo2eq: parseFloat(e.total_co2eq) || 0,
      month: parseInt(e.month) || null,
      year: parseInt(e.year) || null,
      ghgCategory: e.ghg_category,
      description: e.description,
      sourceCharacterization: e.source_characterization,
    }))

    const MONTH_LABELS = ['', 'Jan', 'Fev', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aou', 'Sep', 'Oct', 'Nov', 'Dec']
    const byMonth = Array.from({ length: 12 }, (_, i) => {
      const m = i + 1
      const mes = entries.filter(e => e.month === m)
      return {
        month: m, label: MONTH_LABELS[m],
        total: mes.reduce((s, e) => s + e.totalCo2eq, 0),
        scope1: mes.filter(e => e.scope === 1).reduce((s, e) => s + e.totalCo2eq, 0),
        scope2: mes.filter(e => e.scope === 2).reduce((s, e) => s + e.totalCo2eq, 0),
        scope3: mes.filter(e => e.scope === 3).reduce((s, e) => s + e.totalCo2eq, 0),
      }
    })

    const catMap: Record<string, { total: number; scope: number; count: number }> = {}
    for (const e of entries) {
      if (!catMap[e.category]) catMap[e.category] = { total: 0, scope: e.scope, count: 0 }
      catMap[e.category].total += e.totalCo2eq
      catMap[e.category].count++
    }
    const byCategory = Object.entries(catMap)
      .map(([category, d]) => ({ category, ...d }))
      .sort((a, b) => b.total - a.total)

    const topEmitters = [...entries]
      .filter(e => e.totalCo2eq > 0)
      .sort((a, b) => b.totalCo2eq - a.totalCo2eq)
      .slice(0, 10)
      .map(e => ({ name: e.factorName, total: e.totalCo2eq, scope: e.scope, category: e.category, quantity: e.quantity, unit: e.unit, factorValue: e.factorValue }))

    const docsResult = await query(
      `SELECT id, doc_type, original_name, file_size, mime_type, created_at
       FROM certification_documents WHERE certification_id = $1 ORDER BY created_at DESC`,
      [certId]
    )

    // Supporting documents uploaded by company per emission entry
    const auditDocsResult = await query(
      `SELECT ad.id, ad.emission_factor_id, ad.original_name, ad.filename,
              ad.file_size, ad.mime_type, ad.created_at,
              ee.factor_name, ee.category, ee.scope
       FROM audit_documents ad
       LEFT JOIN emission_entries ee ON ee.assessment_id = ad.assessment_id
         AND ee.emission_factor_id = ad.emission_factor_id
       WHERE ad.assessment_id = $1
       ORDER BY ee.scope, ee.category, ad.created_at DESC`,
      [r.assessment_id]
    )

    return NextResponse.json({
      id: r.id, status: r.status, requestedAt: r.requested_at, updatedAt: r.updated_at,
      inspectionDate: r.inspection_date, inspectionNotes: r.inspection_notes,
      inspectionChecklist: (() => { try { return r.inspection_checklist ? JSON.parse(r.inspection_checklist) : null } catch { return null } })(),
      auditChecklist: r.audit_checklist ?? null,
      auditScheduledDate: r.audit_scheduled_date,
      auditLocation: r.audit_location,
      inspectionConfirmed: r.inspection_confirmed ?? false,
      inspectionProposedDate: r.inspection_proposed_date,
      inspectionProposedBy: r.inspection_proposed_by,
      attestationAt: r.attestation_at,
      expertReportPdfUrl: r.expert_report_pdf_url,
      ministryAvisNumber: r.ministry_avis_number,
      ministryAvisDate: r.ministry_avis_date,
      ministryAvisAt: r.ministry_avis_at,
      ministryAvisNotes: r.ministry_avis_notes,
      reference: r.reference,
      rejectionReason: r.rejection_reason, adminNotes: r.admin_notes,
      companyMessage: r.company_message,
      expertName: r.expert_name, expertEmail: r.expert_email, expertUserId: r.expert_user_id,
      assessmentId: r.assessment_id, assessmentName: r.assessment_name, assessmentYear: r.assessment_year,
      approach: r.approach,
      totalCo2eq: r.total_co2eq, scope1: r.scope1_co2eq, scope2: r.scope2_co2eq, scope3: r.scope3_co2eq,
      siteName: r.site_name, siteType: r.site_type, siteAddress: r.site_address,
      companyId: r.company_id, companyName: r.company_name, sector: r.sector, rccm: r.rccm,
      entries, byMonth, byCategory, topEmitters,
      documents: docsResult.rows.map(d => ({
        id: d.id, docType: d.doc_type, originalName: d.original_name,
        fileSize: d.file_size, mimeType: d.mime_type, createdAt: d.created_at,
      })),
      auditDocuments: auditDocsResult.rows.map(d => ({
        id:          d.id,
        factorId:    d.emission_factor_id,
        factorName:  d.factor_name  ?? null,
        category:    d.category     ?? null,
        scope:       d.scope        ? parseInt(d.scope) : null,
        originalName: d.original_name,
        fileSize:    d.file_size,
        mimeType:    d.mime_type,
        createdAt:   d.created_at,
      })),
    })
  } catch (error) {
    console.error('Admin cert detail GET error:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getSession('admin')
    if (!await requireAdmin(session)) return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })

    const certId = parseInt(params.id)
    const body = await request.json()
    const { action } = body

    if (action === 'assign') {
      const { expertUserId, inspectionDate, auditLocation, adminNotes } = body

      if (!expertUserId) {
        return NextResponse.json({ error: 'Sélectionnez un agent auditeur' }, { status: 400 })
      }
      const current = await query(`SELECT status FROM certification_requests WHERE id = $1`, [certId])
      if (!['pending', 'assigned', 'in_progress'].includes(current.rows[0]?.status)) {
        return NextResponse.json({ error: "L'agent ne peut plus être changé à ce stade" }, { status: 400 })
      }

      // Look up the agent (expert role) from users
      const expertResult = await query(
        `SELECT first_name, last_name, email FROM users WHERE id = $1 AND role = 'expert'`,
        [expertUserId]
      )
      if (expertResult.rows.length === 0) {
        return NextResponse.json({ error: 'Agent introuvable' }, { status: 404 })
      }
      const expert = expertResult.rows[0]

      await query(
        `UPDATE certification_requests
         SET status = 'assigned',
             expert_user_id = $1,
             expert_name = $2,
             expert_email = $3,
             audit_scheduled_date = $4,
             audit_location = COALESCE($5, audit_location),
             inspection_confirmed = TRUE,
             admin_notes = $6,
             updated_at = NOW()
         WHERE id = $7`,
        [
          expertUserId,
          `${expert.first_name} ${expert.last_name}`,
          expert.email,
          inspectionDate || null,
          auditLocation || null,
          adminNotes || null,
          certId,
        ]
      )

      // Notify the agent and the company
      const certInfo = await query(
        `SELECT cr.company_id, a.name as assessment_name
         FROM certification_requests cr JOIN assessments a ON a.id = cr.assessment_id
         WHERE cr.id = $1`, [certId]
      )
      if (certInfo.rows.length > 0) {
        const { company_id, assessment_name } = certInfo.rows[0]
        await createNotification(
          expertUserId,
          'cert_assigned',
          'Nouvel audit terrain à réaliser',
          `Vous êtes désigné pour l’audit terrain : ${assessment_name}`,
          `/expert/certifications/${certId}`
        )
        await notifyCompanyUsers(
          company_id,
          'cert_assigned',
          'Audit terrain planifié',
          `Hyra Carbone a planifié l’audit terrain de votre bilan "${assessment_name}"${inspectionDate ? ` le ${new Date(inspectionDate).toLocaleDateString('fr-FR')}` : ''}.`,
          `/dashboard/attestations`
        )
      }
    } else if (action === 'in_progress') {
      await query(
        `UPDATE certification_requests SET status = 'in_progress', updated_at = NOW()
         WHERE id = $1 AND status IN ('assigned', 'pending')`,
        [certId]
      )
    } else if (action === 'audit_done') {
      // The field audit is finished: Hyra Carbone can now issue the attestation
      const { auditDate, inspectionNotes } = body
      const current = await query(`SELECT status FROM certification_requests WHERE id = $1`, [certId])
      if (!['assigned', 'in_progress'].includes(current.rows[0]?.status)) {
        return NextResponse.json({ error: 'L’audit ne peut pas être clôturé à ce stade' }, { status: 400 })
      }
      await query(
        `UPDATE certification_requests
         SET status = 'audit_done',
             inspection_date = COALESCE($1, inspection_date, NOW()::DATE),
             inspection_notes = COALESCE($2, inspection_notes),
             updated_at = NOW()
         WHERE id = $3`,
        [auditDate || null, inspectionNotes || null, certId]
      )
      const info = await query(
        `SELECT cr.company_id, a.name as assessment_name
         FROM certification_requests cr JOIN assessments a ON a.id = cr.assessment_id
         WHERE cr.id = $1`, [certId]
      )
      if (info.rows.length > 0) {
        await notifyCompanyUsers(
          info.rows[0].company_id,
          'cert_comment',
          'Audit terrain réalisé',
          `L’audit terrain de "${info.rows[0].assessment_name}" est terminé. Votre Attestation de Validation est en préparation.`,
          `/dashboard/attestations`
        )
      }
    } else if (action === 'reject') {
      const { rejectionReason, adminNotes } = body
      const current = await query(`SELECT status FROM certification_requests WHERE id = $1`, [certId])
      if (['attestation_issued', 'rejected'].includes(current.rows[0]?.status)) {
        return NextResponse.json({ error: 'Ce dossier est déjà clôturé' }, { status: 400 })
      }
      await query(
        `UPDATE certification_requests
         SET status = 'rejected', rejection_reason = $1, admin_notes = $2, updated_at = NOW()
         WHERE id = $3`,
        [rejectionReason || null, adminNotes || null, certId]
      )
      const rInfo = await query(
        `SELECT cr.company_id, a.name as assessment_name
         FROM certification_requests cr JOIN assessments a ON a.id = cr.assessment_id
         WHERE cr.id = $1`, [certId]
      )
      if (rInfo.rows.length > 0) {
        await notifyCompanyUsers(
          rInfo.rows[0].company_id,
          'cert_rejected',
          'Demande d’attestation refusée',
          `Votre demande pour "${rInfo.rows[0].assessment_name}" a été refusée.`,
          `/dashboard/attestations`
        )
      }
    } else if (action === 'reschedule') {
      // Admin plans or moves the field audit day
      const { scheduledDate, location, adminNotes } = body
      if (!scheduledDate) return NextResponse.json({ error: 'Date requise' }, { status: 400 })
      await query(
        `UPDATE certification_requests
         SET audit_scheduled_date = $1,
             audit_location = COALESCE($2, audit_location),
             admin_notes = COALESCE($3, admin_notes),
             inspection_confirmed = TRUE,
             inspection_proposed_date = NULL,
             inspection_proposed_by = NULL,
             updated_at = NOW()
         WHERE id = $4`,
        [scheduledDate, location || null, adminNotes || null, certId]
      )
      const rsInfo = await query(
        `SELECT cr.company_id, cr.expert_user_id, a.name as assessment_name
         FROM certification_requests cr JOIN assessments a ON a.id = cr.assessment_id
         WHERE cr.id = $1`, [certId]
      )
      if (rsInfo.rows.length > 0) {
        const { expert_user_id, company_id, assessment_name } = rsInfo.rows[0]
        const dateStr = new Date(scheduledDate).toLocaleDateString('fr-FR')
        if (expert_user_id) {
          await createNotification(
            expert_user_id,
            'cert_comment',
            'Date d’audit terrain planifiée',
            `Hyra Carbone a planifié l’audit terrain le ${dateStr} pour "${assessment_name}".`,
            `/expert/certifications/${certId}`
          )
        }
        await notifyCompanyUsers(
          company_id,
          'cert_comment',
          'Audit terrain planifié',
          `L’audit terrain a été planifié le ${dateStr} pour "${assessment_name}".`,
          `/dashboard/attestations`
        )
      }

    } else if (action === 'accept_proposal') {
      // Admin accepts the agent's proposed date
      const propInfo = await query(
        `SELECT cr.inspection_proposed_date, cr.expert_user_id, cr.company_id, a.name as assessment_name
         FROM certification_requests cr JOIN assessments a ON a.id = cr.assessment_id
         WHERE cr.id = $1`, [certId]
      )
      if (propInfo.rows.length > 0 && propInfo.rows[0].inspection_proposed_date) {
        const { inspection_proposed_date, expert_user_id, company_id, assessment_name } = propInfo.rows[0]
        await query(
          `UPDATE certification_requests
           SET audit_scheduled_date = $1,
               inspection_confirmed = TRUE,
               inspection_proposed_date = NULL,
               inspection_proposed_by = NULL,
               updated_at = NOW()
           WHERE id = $2`,
          [inspection_proposed_date, certId]
        )
        const dateStr = new Date(inspection_proposed_date).toLocaleDateString('fr-FR')
        if (expert_user_id) {
          await createNotification(expert_user_id, 'cert_comment',
            'Votre proposition de date a été acceptée',
            `Hyra Carbone a accepté le ${dateStr} pour l’audit de "${assessment_name}".`,
            `/expert/certifications/${certId}`
          )
        }
        await notifyCompanyUsers(company_id, 'cert_comment',
          'Audit terrain confirmé',
          `La date d’audit du ${dateStr} a été confirmée pour "${assessment_name}".`,
          `/dashboard/attestations`
        )
      }

    } else if (action === 'notes') {
      const { adminNotes } = body
      await query(
        `UPDATE certification_requests SET admin_notes = $1, updated_at = NOW() WHERE id = $2`,
        [adminNotes, certId]
      )

    } else {
      return NextResponse.json({ error: 'Action invalide' }, { status: 400 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Admin certification update error:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
