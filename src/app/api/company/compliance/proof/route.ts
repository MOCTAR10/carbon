import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs/promises'
import path from 'path'
import { randomUUID } from 'crypto'
import { getCompanySession } from '@/lib/company'
import { query } from '@/lib/db'
import { checkUpload, EVIDENCE_EXTENSIONS, EVIDENCE_MAX_BYTES } from '@/lib/uploads'
import { notifyAllAdmins } from '@/lib/notifications'

export const dynamic = 'force-dynamic'

const DIR = path.join(process.cwd(), 'uploads', 'company-payments')
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Company uploads its proof of payment for the amount agreed with Hyra Carbone. */
export async function POST(request: NextRequest) {
  try {
    const session = await getCompanySession()
    if (!session) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })

    const companyRes = await query(
      `SELECT id, name, annual_amount FROM companies WHERE id = $1`,
      [session.companyId]
    )
    if (companyRes.rows.length === 0) return NextResponse.json({ error: 'Entreprise introuvable' }, { status: 404 })
    const company = companyRes.rows[0]

    const form = await request.formData()
    const file = form.get('proof')
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: 'Preuve de paiement requise' }, { status: 400 })
    }
    const checked = await checkUpload(file, EVIDENCE_EXTENSIONS, EVIDENCE_MAX_BYTES)
    if ('error' in checked) return NextResponse.json({ error: checked.error }, { status: 400 })

    const reference = str(form.get('reference'), 120)
    const paidAtRaw = str(form.get('paidAt'), 30)
    const amountRaw = str(form.get('amount'), 30)
    const amount = amountRaw
      ? Number(amountRaw.replace(/\s/g, '').replace(',', '.'))
      : company.annual_amount == null ? null : Number(company.annual_amount)

    if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
      return NextResponse.json({ error: 'Montant invalide' }, { status: 400 })
    }
    const paidAt = paidAtRaw ? new Date(paidAtRaw) : new Date()
    if (Number.isNaN(paidAt.getTime())) {
      return NextResponse.json({ error: 'Date de paiement invalide' }, { status: 400 })
    }

    await fs.mkdir(DIR, { recursive: true })
    const stored = `company-payments/${randomUUID()}.${checked.ext}`
    await fs.writeFile(path.join(process.cwd(), 'uploads', stored), checked.buffer)

    const payment = await query(
      `INSERT INTO company_payments
         (company_id, amount, currency, method, reference, period_label, reason, proof_path, proof_name, status, paid_at)
       VALUES ($1, $2, 'FCFA', 'virement', NULLIF($3,''), $4, 'subscription', $5, $6, 'submitted', $7)
       RETURNING id, amount, currency, status, paid_at`,
      [
        session.companyId,
        amount == null ? 0 : amount,
        reference,
        String(paidAt.getFullYear()),
        stored,
        file.name.slice(0, 255),
        paidAt.toISOString(),
      ]
    )

    // The company keeps access while Hyra Carbone verifies the proof.
    await query(
      `UPDATE companies
       SET payment_status = 'pending',
           subscription_status = CASE WHEN subscription_status = 'active' THEN 'active' ELSE 'pending' END,
           updated_at = NOW()
       WHERE id = $1`,
      [session.companyId]
    )

    await notifyAllAdmins(
      'payment_proof',
      'Preuve de paiement reçue',
      `${company.name} a envoyé une preuve de paiement${amount != null ? ` (${Number(amount).toLocaleString('fr-FR')} FCFA)` : ''}. À vérifier.`,
      '/admin/companies'
    ).catch(() => {})

    return NextResponse.json({ success: true, payment: payment.rows[0] })
  } catch (error) {
    console.error('Company payment proof error:', error)
    return NextResponse.json({ error: 'Erreur lors du téléversement' }, { status: 500 })
  }
}
