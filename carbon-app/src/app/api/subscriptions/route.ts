import { NextResponse } from 'next/server'
import { getCompanySession } from '@/lib/company'
import { query } from '@/lib/db'
import { getPlanConfig, getPlanSettings } from '@/lib/plan-settings'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const session = await getCompanySession()
    if (!session) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })

    const companyId = session.companyId

    // Get all subscriptions for the company (current + history)
    const result = await query(
      `SELECT id, plan, amount, currency, payment_method, payment_ref, phone_payment,
              status, starts_at, expires_at, created_at
       FROM subscriptions
       WHERE company_id = $1
       ORDER BY created_at DESC
       LIMIT 10`,
      [companyId]
    )

    const subscriptions = result.rows.map(s => ({
      id: s.id,
      plan: s.plan,
      amount: parseFloat(s.amount),
      currency: s.currency,
      paymentMethod: s.payment_method,
      paymentRef: s.payment_ref,
      phonePayment: s.phone_payment,
      status: s.status as 'active' | 'expired' | 'pending',
      startsAt: s.starts_at,
      expiresAt: s.expires_at,
      createdAt: s.created_at,
    }))

    // An expired row must never be presented as the current access.
    const current = subscriptions.find(
      s => s.status === 'active' && new Date(s.expiresAt).getTime() > Date.now()
    ) ?? null
    const pending = subscriptions.find(s => s.status === 'pending') ?? null

    // Renewal follows the admin-configured default cycle (annual by default).
    const settings = await getPlanSettings(companyId)
    const defaultPlan = getPlanConfig(settings, settings.defaultCycle)

    return NextResponse.json({
      current,
      pending,
      history: subscriptions,
      renewalAmount: defaultPlan.price,
      plans: settings.plans,
      defaultCycle: settings.defaultCycle,
      currency: settings.currency,
    })
  } catch (error) {
    console.error('Subscriptions GET error:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
