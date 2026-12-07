import { NextRequest, NextResponse } from 'next/server'
import { readFile } from 'fs/promises'
import { existsSync } from 'fs'
import path from 'path'
import { getSession } from '@/lib/auth'
import { query } from '@/lib/db'
import { safeFileHeaders } from '@/lib/uploads'

export const dynamic = 'force-dynamic'

const UPLOAD_ROOT = path.join(process.cwd(), 'uploads')

/** Admin-only download of a payment proof uploaded by a company. */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getSession('admin')
    if (!session) return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })
    const role = await query('SELECT role FROM users WHERE id = $1', [session.userId])
    if (role.rows[0]?.role !== 'admin') return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })

    const payment = await query(
      `SELECT proof_path, proof_name FROM company_payments WHERE id = $1`,
      [parseInt(params.id)]
    )
    if (payment.rows.length === 0 || !payment.rows[0].proof_path) {
      return NextResponse.json({ error: 'Preuve introuvable' }, { status: 404 })
    }

    const relative = String(payment.rows[0].proof_path)
    const absolute = path.resolve(UPLOAD_ROOT, relative)
    if (!absolute.startsWith(path.resolve(UPLOAD_ROOT)) || !existsSync(absolute)) {
      return NextResponse.json({ error: 'Fichier introuvable' }, { status: 404 })
    }

    const buffer = await readFile(absolute)
    const headers = safeFileHeaders(path.basename(relative), String(payment.rows[0].proof_name || 'preuve'), buffer.length)
    return new NextResponse(buffer, { headers })
  } catch (error) {
    console.error('Payment proof download error:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
