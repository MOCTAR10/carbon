import { NextResponse } from 'next/server'
import { getCompanySession as getSession } from '@/lib/company'
import { query } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })

    const companyId = session.companyId

    const [
      companyRes,
      sitesRes,
      assessmentsRes,
      certRes,
      subRes,
      complianceRes,
    ] = await Promise.all([
      // Company info + logo
      query(
        `SELECT id, name, sector, logo_url, rccm FROM companies WHERE id = $1`,
        [companyId]
      ),
      // Sites with assessment counts (single JOIN instead of correlated subquery)
      query(
        `SELECT s.id, s.name, s.type, s.country,
                COUNT(a.id)::int AS assessment_count
         FROM sites s
         LEFT JOIN assessments a ON a.site_id = s.id
         WHERE s.company_id = $1
         GROUP BY s.id
         ORDER BY s.created_at DESC`,
        [companyId]
      ),
      // All assessments with scope totals
      query(
        `SELECT a.id, a.name, a.year, a.status, a.created_at,
                a.total_co2eq, a.scope1_co2eq, a.scope2_co2eq, a.scope3_co2eq,
                a.site_id, s.name AS site_name, s.country AS site_country
         FROM assessments a
         JOIN sites s ON a.site_id = s.id
         WHERE s.company_id = $1
         ORDER BY a.created_at DESC`,
        [companyId]
      ),
      // Dossier requests with status
      query(
        `SELECT cr.id, cr.assessment_id, cr.status, cr.requested_at,
                CASE WHEN cr.status = 'attestation_issued' THEN cr.attestation_at END AS attestation_at,
                cr.reference, cr.audit_scheduled_date, cr.ministry_avis_number,
                cr.expert_name,
                a.name AS assessment_name, a.year AS assessment_year
         FROM certification_requests cr
         JOIN assessments a ON a.id = cr.assessment_id
         JOIN sites s ON s.id = a.site_id
         WHERE cr.company_id = $1
         ORDER BY cr.requested_at DESC`,
        [companyId]
      ),
      // Active subscription
      query(
        `SELECT id, plan, amount, status, expires_at
         FROM subscriptions
         WHERE company_id = $1 AND status = 'active' AND expires_at > NOW()
         ORDER BY expires_at DESC LIMIT 1`,
        [companyId]
      ),
      // Compact compliance summary for the dashboard banner (detail lives in /dashboard/conformite)
      query(
        `SELECT c.access_status, c.payment_status,
                (COUNT(e.id) FILTER (WHERE e.status = 'open'))::int AS open_events
         FROM companies c
         LEFT JOIN compliance_events e ON e.company_id = c.id
         WHERE c.id = $1
         GROUP BY c.id`,
        [companyId]
      ),
    ])

    const company = companyRes.rows[0]
    const sites = sitesRes.rows
    const assessments = assessmentsRes.rows
    const certifications = certRes.rows
    const subscription = subRes.rows[0] ?? null

    // Aggregate totals server-side
    const totalCo2eq  = assessments.reduce((s, a) => s + (parseFloat(a.total_co2eq)  || 0), 0)
    const totalScope1 = assessments.reduce((s, a) => s + (parseFloat(a.scope1_co2eq) || 0), 0)
    const totalScope2 = assessments.reduce((s, a) => s + (parseFloat(a.scope2_co2eq) || 0), 0)
    const totalScope3 = assessments.reduce((s, a) => s + (parseFloat(a.scope3_co2eq) || 0), 0)

    // Totals per reporting year — the dashboard headlines the latest year, not a cross-year sum
    // siteIds lets the dashboard compare two years only on the same perimeter
    const yearMap = new Map<number, { year: number; total: number; scope1: number; scope2: number; scope3: number; assessments: number; siteIds: number[] }>()
    for (const a of assessments) {
      const y = Number(a.year)
      const row = yearMap.get(y) ?? { year: y, total: 0, scope1: 0, scope2: 0, scope3: 0, assessments: 0, siteIds: [] as number[] }
      if (!row.siteIds.includes(a.site_id)) row.siteIds.push(a.site_id)
      row.total  += parseFloat(a.total_co2eq)  || 0
      row.scope1 += parseFloat(a.scope1_co2eq) || 0
      row.scope2 += parseFloat(a.scope2_co2eq) || 0
      row.scope3 += parseFloat(a.scope3_co2eq) || 0
      row.assessments++
      yearMap.set(y, row)
    }
    const byYear = Array.from(yearMap.values()).sort((a, b) => b.year - a.year)

    // Emissions by country (server-side)
    const byCountry: Record<string, number> = {}
    for (const a of assessments) {
      const c = a.site_country || 'Inconnu'
      byCountry[c] = (byCountry[c] || 0) + (parseFloat(a.total_co2eq) || 0)
    }

    // Dossier counts
    const certCounts = {
      pending:    certifications.filter(c => c.status === 'pending').length,
      inProgress: certifications.filter(c => ['assigned', 'in_progress', 'audit_done'].includes(c.status)).length,
      atCnc:      0,
      certified:  certifications.filter(c => c.status === 'attestation_issued').length,
      rejected:   certifications.filter(c => c.status === 'rejected').length,
    }

    return NextResponse.json({
      company: {
        id: company.id,
        name: company.name,
        sector: company.sector,
        rccm: company.rccm,
        logoUrl: company.logo_url || null,
      },
      subscription: subscription ? {
        id: subscription.id,
        plan: subscription.plan,
        amount: subscription.amount,
        status: subscription.status,
        expiresAt: subscription.expires_at,
      } : null,
      compliance: {
        // Same derivation as /api/company/compliance: suspended stays, otherwise access needs a live subscription.
        accessStatus: complianceRes.rows[0]?.access_status === 'suspended'
          ? 'suspended'
          : (subscription ? 'active' : 'pending'),
        paymentStatus: complianceRes.rows[0]?.payment_status ?? 'unpaid',
        openEvents: Number(complianceRes.rows[0]?.open_events ?? 0),
      },
      totals: { totalCo2eq, totalScope1, totalScope2, totalScope3 },
      byYear,
      byCountry,
      sites,
      assessments,
      certifications,
      certCounts,
    })
  } catch (error) {
    console.error('Dashboard stats error:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
