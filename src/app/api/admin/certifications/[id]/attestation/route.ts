/**
 * GET  /api/admin/certifications/[id]/attestation — generate the Attestation de Validation
 *      template (to print, sign and stamp).
 * POST /api/admin/certifications/[id]/attestation — upload the signed & stamped scan.
 *      The dossier becomes COMPLETE at this moment (status attestation_issued).
 */

import { NextRequest, NextResponse } from 'next/server'
import { writeFile, mkdir } from 'fs/promises'
import path from 'path'
import { getSession } from '@/lib/auth'
import { query } from '@/lib/db'
import { notifyCompanyUsers } from '@/lib/notifications'
import { PRIVATE_UPLOAD_DIR, CERTIFICATE_MIME_TYPES, CERTIFICATE_MAX_BYTES } from '@/lib/certification'
import { buildAttestation } from '@/lib/documents/build-attestation'

export const dynamic = 'force-dynamic'

async function requireAdmin() {
  const session = await getSession('admin')
  if (!session) return null
  const result = await query('SELECT role FROM users WHERE id = $1', [session.userId])
  return result.rows[0]?.role === 'admin' ? session : null
}

export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireAdmin()
    if (!session) return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })

    const certId = parseInt(params.id)
    const { buffer, filename } = await buildAttestation(certId)
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(buffer.length),
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    console.error('Attestation template error:', error)
    return NextResponse.json({ error: 'Impossible de générer l’attestation' }, { status: 500 })
  }
}

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireAdmin()
    if (!session) return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })

    const certId = parseInt(params.id)
    const owned = await query(
      `SELECT cr.id, cr.status, cr.company_id, cr.assessment_id, a.name as assessment_name
       FROM certification_requests cr
       JOIN assessments a ON a.id = cr.assessment_id
       WHERE cr.id = $1`,
      [certId]
    )
    if (owned.rows.length === 0) return NextResponse.json({ error: 'Dossier introuvable' }, { status: 404 })
    const cert = owned.rows[0]
    if (!['audit_done', 'attestation_issued'].includes(cert.status)) {
      return NextResponse.json({ error: 'Clôturez d’abord l’audit terrain' }, { status: 400 })
    }

    const formData = await request.formData()
    const file = formData.get('file') as File | null
    const attestationDate = String(formData.get('attestationDate') ?? '').trim()

    if (!file || !attestationDate) {
      return NextResponse.json({ error: 'Fichier et date de délivrance requis' }, { status: 400 })
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(attestationDate)) {
      return NextResponse.json({ error: 'Date de délivrance invalide' }, { status: 400 })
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
    const filename = `attestation_${certId}_${Date.now()}${ext}`
    await writeFile(path.join(dir, filename), Buffer.from(await file.arrayBuffer()))

    await query(
      `INSERT INTO certification_documents (certification_id, doc_type, filename, original_name, file_size, mime_type, uploaded_by)
       VALUES ($1, 'attestation', $2, $3, $4, $5, $6)`,
      [certId, filename, file.name, file.size, file.type, session.userId]
    )

    const wasIssued = cert.status === 'attestation_issued'
    await query(
      `UPDATE certification_requests
       SET status = 'attestation_issued', attestation_at = $1, updated_at = NOW()
       WHERE id = $2`,
      [`${attestationDate}T12:00:00`, certId]
    )
    await query(
      `UPDATE assessments SET status = 'completed', updated_at = NOW() WHERE id = $1`,
      [cert.assessment_id]
    )

    if (!wasIssued) {
      await notifyCompanyUsers(
        cert.company_id,
        'cert_validated',
        'Attestation de Validation délivrée',
        `Votre dossier "${cert.assessment_name}" est complet : l’Attestation de Validation signée est disponible au téléchargement.`,
        '/dashboard/attestations'
      )
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Attestation upload error:', error)
    return NextResponse.json({ error: 'Erreur lors du téléversement' }, { status: 500 })
  }
}
