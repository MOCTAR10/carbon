import { NextResponse } from 'next/server'
import { getCompanySession } from '@/lib/company'
import { query } from '@/lib/db'
import { ACCESS_STATUS_LABELS, ALERT_TYPE_LABELS, EVENT_STATUS_LABELS, SEVERITY_LABELS } from '@/lib/compliance-labels'
import { normalizeSubscriptionStatus } from '@/lib/subscription-status'

export const dynamic = 'force-dynamic'

const labelFor = (map: Record<string, string>, value: string | null | undefined) => (value && map[value]) || value || '?'

const PAYMENT_LABELS: Record<string, string> = {
  paid: 'À jour',
  unpaid: 'En attente',
  pending: 'En attente',
  partial: 'Partiel',
  overdue: 'En retard',
  submitted: 'En attente de vérification',
  verified: 'Vérifié',
  recorded: 'Payé',
}

export async function GET() {
  try {
    const session = await getCompanySession()
    if (!session) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })

    const companyId = session.companyId
    const [companyRes, eventsRes, subscriptionRes, paymentsRes] = await Promise.all([
      query(`SELECT id, name, subscription_status, subscription_status_updated_at, subscription_status_note, subscription_activated_at, payment_status, annual_amount
             FROM companies WHERE id = $1`, [companyId]),
      query(`SELECT id, event_type, severity, status, action_required, reference_text, detail, created_at
             FROM compliance_events WHERE company_id = $1
             ORDER BY (status IN ('open','in_review')) DESC, created_at DESC LIMIT 100`, [companyId]).catch(() => ({ rows: [] as any[] })),
      query(`SELECT plan, amount, currency, status, starts_at, expires_at
             FROM subscriptions WHERE company_id = $1 AND status = 'active'
             ORDER BY expires_at DESC LIMIT 1`, [companyId]).catch(() => ({ rows: [] as any[] })),
      query(`SELECT id, amount, currency, method, reference, period_label, reason, status, proof_name, paid_at
             FROM company_payments WHERE company_id = $1
             ORDER BY paid_at DESC LIMIT 8`, [companyId]).catch(() => ({ rows: [] as any[] })),
    ])

    const company = companyRes.rows[0]
    if (!company) return NextResponse.json({ error: 'Entreprise introuvable' }, { status: 404 })

    const subscriptionStatus = normalizeSubscriptionStatus(company.subscription_status)
    const events = eventsRes.rows
      .filter((e: any) => String(e.event_type) !== 'sanction')
      .map((e: Record<string, unknown>) => ({
        id: e.id,
        type: String(e.event_type ?? 'info'),
        typeLabel: labelFor(ALERT_TYPE_LABELS, String(e.event_type ?? 'info')),
        severity: String(e.severity ?? 'info'),
        severityLabel: labelFor(SEVERITY_LABELS, String(e.severity ?? 'info')),
        status: String(e.status ?? 'open'),
        statusLabel: labelFor(EVENT_STATUS_LABELS, String(e.status ?? 'open')),
        actionRequired: e.action_required ?? null,
        referenceText: e.reference_text ?? null,
        detail: e.detail ?? null,
        createdAt: e.created_at,
      }))

    const accessStatus = subscriptionStatus === 'suspended' ? 'suspended' : 'active'
    const paymentStatus = String(company.payment_status || 'unpaid')
    const paymentLabel = PAYMENT_LABELS[paymentStatus] ?? paymentStatus
    const subscription = subscriptionRes.rows[0] ?? null
    const annualAmount = company.annual_amount != null
      ? Number(company.annual_amount)
      : subscription ? Number(subscription.amount || 0) : null

    return NextResponse.json({
      company: {
        id: company.id,
        name: company.name,
        subscriptionStatus,
        subscriptionStatusUpdatedAt: company.subscription_status_updated_at,
        subscriptionStatusNote: company.subscription_status_note,
        subscriptionActivatedAt: company.subscription_activated_at,
        accessStatus,
        accessLabel: labelFor(ACCESS_STATUS_LABELS, accessStatus),
        paymentStatus,
        paymentLabel,
        annualAmount,
        subscription: subscription ? {
          plan: subscription.plan,
          amount: Number(subscription.amount || 0),
          currency: subscription.currency || 'FCFA',
          status: subscription.status,
          startsAt: subscription.starts_at,
          expiresAt: subscription.expires_at,
        } : null,
        payments: paymentsRes.rows.map((p: Record<string, unknown>) => ({
          id: p.id,
          amount: Number(p.amount || 0),
          currency: p.currency || 'FCFA',
          method: p.method ?? null,
          reference: p.reference ?? null,
          periodLabel: p.period_label ?? null,
          reason: p.reason ?? null,
          status: String(p.status ?? 'recorded'),
          statusLabel: PAYMENT_LABELS[String(p.status ?? 'recorded')] ?? String(p.status ?? 'recorded'),
          proofName: p.proof_name ?? null,
          paidAt: p.paid_at,
        })),
      },
      events,
      summary: {
        openAlerts: events.filter(e => e.status === 'open' || e.status === 'in_review').length,
        accessActive: accessStatus === 'active',
        paymentPending: paymentStatus !== 'paid',
        pendingProof: paymentsRes.rows.some((p: Record<string, unknown>) => String(p.status) === 'submitted'),
        hasSubscription: !!subscription,
      },
    })
  } catch (error) {
    console.error('Company compliance error:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
