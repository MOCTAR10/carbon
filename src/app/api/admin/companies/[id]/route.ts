import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { query } from '@/lib/db'

export const dynamic = 'force-dynamic'

async function requireAdmin(session: Awaited<ReturnType<typeof getSession>>) {
  if (!session) return false
  const result = await query('SELECT role FROM users WHERE id = $1', [session.userId])
  return result.rows.length > 0 && result.rows[0].role === 'admin'
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getSession('admin')
    if (!await requireAdmin(session)) return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })

    const companyId = parseInt(params.id)

    const [companyResult, usersResult, sitesResult, paymentsResult] = await Promise.all([
      query(`SELECT id, name, rccm, sector, created_at, subscription_status, subscription_status_updated_at, subscription_status_note,
                    subscription_activated_at, subscription_proof_name, subscription_proof_reference, subscription_proof_paid_at, subscription_proof_amount,
                    annual_amount
             FROM companies WHERE id = $1`, [companyId]),
      query('SELECT id, email, first_name, last_name, phone, role, created_at FROM users WHERE company_id = $1 ORDER BY created_at DESC', [companyId]),
      query(`SELECT s.id, s.name, s.type, s.address,
               COUNT(a.id) as assessment_count
             FROM sites s
             LEFT JOIN assessments a ON a.site_id = s.id
             WHERE s.company_id = $1
             GROUP BY s.id ORDER BY s.created_at DESC`, [companyId]),
      query(`SELECT id, amount, currency, method, reference, period_label, reason, status,
                    proof_path, proof_name, paid_at, created_at
             FROM company_payments WHERE company_id = $1
             ORDER BY paid_at DESC, id DESC LIMIT 15`, [companyId]).catch(() => ({ rows: [] as any[] })),
    ])

    if (companyResult.rows.length === 0) {
      return NextResponse.json({ error: 'Entreprise non trouvée' }, { status: 404 })
    }

    const c = companyResult.rows[0]
    return NextResponse.json({
      company: {
        id: c.id,
        name: c.name,
        rccm: c.rccm,
        sector: c.sector,
        createdAt: c.created_at,
        subscriptionStatus: c.subscription_status || 'pending',
        subscriptionStatusUpdatedAt: c.subscription_status_updated_at,
        subscriptionStatusNote: c.subscription_status_note,
        subscriptionActivatedAt: c.subscription_activated_at,
        subscriptionProofName: c.subscription_proof_name,
        subscriptionProofReference: c.subscription_proof_reference,
        subscriptionProofPaidAt: c.subscription_proof_paid_at,
        subscriptionProofAmount: c.subscription_proof_amount == null ? null : Number(c.subscription_proof_amount),
        annualAmount: c.annual_amount == null ? null : Number(c.annual_amount),
      },
      users: usersResult.rows.map(u => ({
        id: u.id,
        email: u.email,
        firstName: u.first_name,
        lastName: u.last_name,
        phone: u.phone,
        role: u.role,
        createdAt: u.created_at,
      })),
      sites: sitesResult.rows.map(s => ({
        id: s.id,
        name: s.name,
        type: s.type,
        address: s.address,
        assessmentCount: parseInt(s.assessment_count),
      })),
      payments: paymentsResult.rows.map((p: Record<string, unknown>) => ({
        id: p.id,
        amount: Number(p.amount || 0),
        currency: p.currency || 'FCFA',
        method: p.method ?? null,
        reference: p.reference ?? null,
        periodLabel: p.period_label ?? null,
        reason: p.reason ?? null,
        status: String(p.status ?? 'recorded'),
        proofName: p.proof_name ?? null,
        proofUrl: p.proof_path ? `/api/admin/payment-proofs/${p.id}` : null,
        paidAt: p.paid_at,
        createdAt: p.created_at,
      })),
    })
  } catch (error) {
    console.error('Admin company detail error:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getSession('admin')
    if (!await requireAdmin(session)) return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })

    const companyId = parseInt(params.id)
    const body = await request.json().catch(() => ({}))
    const raw = body?.annualAmount
    const annualAmount = raw === null || raw === '' || raw === undefined
      ? null
      : Number(String(raw).replace(/\s/g, '').replace(',', '.'))

    if (annualAmount !== null && (!Number.isFinite(annualAmount) || annualAmount < 0)) {
      return NextResponse.json({ error: 'Montant annuel invalide' }, { status: 400 })
    }

    const updated = await query(
      `UPDATE companies SET annual_amount = $1, updated_at = NOW() WHERE id = $2 RETURNING annual_amount`,
      [annualAmount, companyId]
    )
    if (updated.rows.length === 0) return NextResponse.json({ error: 'Entreprise introuvable' }, { status: 404 })

    return NextResponse.json({ success: true, annualAmount: updated.rows[0].annual_amount == null ? null : Number(updated.rows[0].annual_amount) })
  } catch (error) {
    console.error('Admin company annual amount error:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getSession('admin')
    if (!await requireAdmin(session)) return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })

    const companyId = parseInt(params.id)
    await query('DELETE FROM companies WHERE id = $1', [companyId])
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Admin company delete error:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
