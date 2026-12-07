import { NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { getCompanySession } from '@/lib/company'

export const dynamic = 'force-dynamic'

/** Lightweight status check for the company portal. Access is granted by a recorded payment, never here. */
export async function GET() {
  try {
    const session = await getCompanySession()
    if (!session) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })

    const result = await query(
      `SELECT id, plan, amount, currency, payment_method, payment_ref, status, starts_at, expires_at
       FROM subscriptions
       WHERE company_id = $1 AND status = 'active' AND expires_at > NOW()
       ORDER BY expires_at DESC LIMIT 1`,
      [session.companyId]
    )

    if (result.rows.length === 0) {
      return NextResponse.json({ active: false, subscription: null })
    }

    const sub = result.rows[0]
    return NextResponse.json({
      active: true,
      subscription: {
        id: sub.id,
        plan: sub.plan,
        amount: sub.amount,
        currency: sub.currency,
        paymentMethod: sub.payment_method,
        paymentRef: sub.payment_ref,
        status: sub.status,
        startsAt: sub.starts_at,
        expiresAt: sub.expires_at,
      },
    })
  } catch (error) {
    console.error('Subscription check error:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
