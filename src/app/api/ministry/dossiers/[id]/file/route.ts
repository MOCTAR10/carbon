/**
 * GET /api/ministry/dossiers/[id]/file?type=bilan|attestation|avis
 *
 * Streams one document of a complete dossier to the Ministry:
 *   bilan       full Bilan GES PDF, company report design (annual by default, ?mode=monthly for the detailed monthly report)
 *   attestation the signed & stamped Attestation de Validation uploaded by Hyra Carbone
 *   avis        the Avis de Conformité uploaded by the Ministry
 */

import { NextRequest, NextResponse } from 'next/server'
import { readFile } from 'fs/promises'
import { existsSync } from 'fs'
import path from 'path'
import { query } from '@/lib/db'
import { getMinistrySession } from '@/lib/ministry'
import { PRIVATE_UPLOAD_DIR } from '@/lib/certification'
import { buildBilanPdf } from '@/lib/documents/build-bilan-pdf'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!await getMinistrySession()) {
      return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })
    }

    const certId = parseInt(params.id)
    const type = request.nextUrl.searchParams.get('type') || 'bilan'
    const certResult = await query(
      `SELECT cr.id, cr.status, cr.reference, cr.assessment_id
       FROM certification_requests cr WHERE cr.id = $1`,
      [certId]
    )
    if (certResult.rows.length === 0) return NextResponse.json({ error: 'Dossier introuvable' }, { status: 404 })
    const cert = certResult.rows[0]
    if (cert.status !== 'attestation_issued') {
      return NextResponse.json({ error: 'Dossier incomplet' }, { status: 403 })
    }

    if (type === 'bilan') {
      const mode = request.nextUrl.searchParams.get('mode') === 'monthly' ? 'monthly' : 'yearly'
      const { buffer, filename } = await buildBilanPdf(certId, mode)
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Content-Length': String(buffer.length),
          'Cache-Control': 'no-store',
        },
      })
    }

    const docType = type === 'avis' ? 'ministry_avis' : 'attestation'
    const docResult = await query(
      `SELECT filename, original_name, mime_type FROM certification_documents
       WHERE certification_id = $1 AND doc_type = $2
       ORDER BY created_at DESC LIMIT 1`,
      [certId, docType]
    )
    if (docResult.rows.length === 0) {
      return NextResponse.json({ error: 'Document introuvable' }, { status: 404 })
    }
    const doc = docResult.rows[0]
    const filePath = path.join(PRIVATE_UPLOAD_DIR, String(cert.assessment_id), path.basename(doc.filename))
    if (!existsSync(filePath)) {
      return NextResponse.json({ error: 'Fichier introuvable sur le serveur' }, { status: 404 })
    }
    const buffer = await readFile(filePath)
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': doc.mime_type || 'application/octet-stream',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(doc.original_name)}`,
        'Content-Length': String(buffer.length),
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    console.error('Ministry dossier file error:', error)
    return NextResponse.json({ error: 'Erreur lors du téléchargement' }, { status: 500 })
  }
}
