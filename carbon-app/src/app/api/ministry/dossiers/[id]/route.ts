/**
 * POST /api/ministry/dossiers/[id]
 *
 * The Ministry uploads its Avis de Conformité (national seal) on a complete dossier.
 * Multipart: file, number, date, notes.
 */

import { NextRequest, NextResponse } from 'next/server'
import { writeFile, mkdir } from 'fs/promises'
import path from 'path'
import { query } from '@/lib/db'
import { getMinistrySession } from '@/lib/ministry'
import { notifyCompanyUsers } from '@/lib/notifications'
import { PRIVATE_UPLOAD_DIR, CERTIFICATE_MIME_TYPES, CERTIFICATE_MAX_BYTES } from '@/lib/certification'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getMinistrySession()
    if (!session) return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })

    const certId = parseInt(params.id)
    const certResult = await query(
      `SELECT cr.id, cr.status, cr.company_id, cr.assessment_id, cr.ministry_avis_number,
              a.name AS assessment_name
       FROM certification_requests cr
       JOIN assessments a ON a.id = cr.assessment_id
       WHERE cr.id = $1`,
      [certId]
    )
    if (certResult.rows.length === 0) return NextResponse.json({ error: 'Dossier introuvable' }, { status: 404 })
    const cert = certResult.rows[0]
    if (cert.status !== 'attestation_issued') {
      return NextResponse.json({ error: 'Le dossier doit être complet (Attestation de Validation délivrée)' }, { status: 400 })
    }

    const formData = await request.formData()
    const file = formData.get('file') as File | null
    const number = String(formData.get('number') ?? '').trim().slice(0, 100)
    const date = String(formData.get('date') ?? '').trim()
    const notes = String(formData.get('notes') ?? '').trim().slice(0, 2000)

    if (!file || !number || !date) {
      return NextResponse.json({ error: 'Fichier, numéro et date de l’avis requis' }, { status: 400 })
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ error: 'Date invalide' }, { status: 400 })
    }
    if (!CERTIFICATE_MIME_TYPES.includes(file.type)) {
      return NextResponse.json({ error: 'Format accepté : PDF, JPG ou PNG' }, { status: 400 })
    }
    if (file.size > CERTIFICATE_MAX_BYTES) {
      return NextResponse.json({ error: 'Fichier trop volumineux (20 Mo maximum)' }, { status: 400 })
    }

    const dir = path.join(PRIVATE_UPLOAD_DIR, String(cert.assessment_id))
    await mkdir(dir, { recursive: true })
    const ext = path.extname(file.name).toLowerCase().replace(/[^a-z0-9.]/g, '') || '.pdf'
    const filename = `avis_conformite_${certId}_${Date.now()}${ext}`
    await writeFile(path.join(dir, filename), Buffer.from(await file.arrayBuffer()))

    await query(
      `INSERT INTO certification_documents (certification_id, doc_type, filename, original_name, file_size, mime_type, uploaded_by)
       VALUES ($1, 'ministry_avis', $2, $3, $4, $5, $6)`,
      [certId, filename, file.name, file.size, file.type, session.userId]
    )

    await query(
      `UPDATE certification_requests
       SET ministry_avis_number = $1,
           ministry_avis_date = $2,
           ministry_avis_at = NOW(),
           ministry_avis_notes = $3,
           ministry_avis_by = $4,
           updated_at = NOW()
       WHERE id = $5`,
      [number, date, notes || null, session.userId, certId]
    )

    await notifyCompanyUsers(
      cert.company_id,
      'cert_validated',
      'Avis de Conformité du Ministère émis',
      `Le Ministère a émis son Avis de Conformité n° ${number} pour votre dossier "${cert.assessment_name}".`,
      '/dashboard/attestations'
    )

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Ministry avis upload error:', error)
    return NextResponse.json({ error: 'Erreur lors du téléversement' }, { status: 500 })
  }
}
