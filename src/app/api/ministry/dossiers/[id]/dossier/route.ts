/**
 * GET /api/ministry/dossiers/[id]/dossier
 *
 * Full ZIP of a complete dossier: annual and monthly Bilan GES (company report design),
 * field audit report, signed Attestation de Validation, and the Ministry Avis de Conformité
 * when present.
 */

import { NextRequest, NextResponse } from 'next/server'
import { readFile } from 'fs/promises'
import { existsSync } from 'fs'
import path from 'path'
import { zipSync, Zippable } from 'fflate'
import { query } from '@/lib/db'
import { getMinistrySession } from '@/lib/ministry'
import { PRIVATE_UPLOAD_DIR } from '@/lib/certification'
import { buildBilanPdf } from '@/lib/documents/build-bilan-pdf'
import { buildExpertReport } from '@/lib/documents/build-expert-report'

export const dynamic = 'force-dynamic'

function safe(name: string) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 80)
}

function safeFile(name: string) {
  const ext = path.extname(name).slice(0, 10)
  return safe(path.basename(name, ext)).slice(0, 70) + safe(ext)
}

export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!await getMinistrySession()) {
      return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })
    }

    const certId = parseInt(params.id)
    const certResult = await query(
      `SELECT cr.id, cr.status, cr.reference, cr.assessment_id, c.name AS company_name, a.year AS assessment_year
       FROM certification_requests cr
       JOIN assessments a ON a.id = cr.assessment_id
       JOIN companies c ON c.id = cr.company_id
       WHERE cr.id = $1`,
      [certId]
    )
    if (certResult.rows.length === 0) return NextResponse.json({ error: 'Dossier introuvable' }, { status: 404 })
    const cert = certResult.rows[0]
    if (cert.status !== 'attestation_issued') {
      return NextResponse.json({ error: 'Dossier incomplet' }, { status: 403 })
    }

    const files: Zippable = {}
    const [bilanAnnuel, bilanMensuel] = await Promise.all([
      buildBilanPdf(certId, 'yearly'),
      buildBilanPdf(certId, 'monthly'),
    ])
    files['01_Bilan_GES_annuel.pdf'] = new Uint8Array(bilanAnnuel.buffer)
    files['02_Bilan_GES_mensuel.pdf'] = new Uint8Array(bilanMensuel.buffer)
    try {
      const report = await buildExpertReport(certId)
      files['03_Rapport_audit_terrain.pdf'] = new Uint8Array(report.buffer)
    } catch {
      // A complete dossier always has an agent; skip the report rather than fail the download.
    }

    const docs = await query(
      `SELECT doc_type, filename, original_name FROM certification_documents
       WHERE certification_id = $1 AND doc_type IN ('attestation', 'ministry_avis')
       ORDER BY created_at DESC`,
      [certId]
    )
    const seen = new Set<string>()
    for (const doc of docs.rows) {
      if (seen.has(doc.doc_type)) continue
      seen.add(doc.doc_type)
      const src = path.join(PRIVATE_UPLOAD_DIR, String(cert.assessment_id), path.basename(doc.filename))
      if (!existsSync(src)) continue
      const prefix = doc.doc_type === 'attestation' ? '04_Attestation_validation' : '05_Avis_conformite'
      files[`${prefix}_${safeFile(doc.original_name)}`] = new Uint8Array(await readFile(src))
    }

    const zip = zipSync(files, { level: 0 })
    const filename = `dossier_${safe(cert.company_name)}_${cert.assessment_year}_${cert.reference ?? certId}.zip`
    return new NextResponse(new Uint8Array(zip), {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(zip.length),
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    console.error('Ministry dossier ZIP error:', error)
    return NextResponse.json({ error: 'Erreur lors de la génération du dossier' }, { status: 500 })
  }
}
