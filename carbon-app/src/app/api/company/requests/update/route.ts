import { NextRequest, NextResponse } from 'next/server'
import { getCompanySession } from '@/lib/company'
import { query } from '@/lib/db'

export const dynamic = 'force-dynamic'

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const int = (v: unknown) => {
  const n = Number(v)
  return Number.isInteger(n) && n > 0 ? Math.min(n, 500) : null
}

export async function POST(request: NextRequest) {
  try {
    const session = await getCompanySession()
    if (!session) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })

    const companyRes = await query(
      `SELECT id, name, sector, sites_count, contact_email, phone, rccm, access_status, payment_status, onboarding_status
       FROM companies WHERE id = $1`,
      [session.companyId]
    )
    const company = companyRes.rows[0]
    if (!company) return NextResponse.json({ error: 'Entreprise introuvable' }, { status: 404 })

    // Post-activation/company-active update requests are traced and validated by Ministry.
    const active = company.access_status === 'active' || company.payment_status === 'paid' || company.onboarding_status === 'active'
    if (!active) {
      return NextResponse.json({ error: 'Avant activation, modifiez directement votre dossier depuis l’espace entreprise.' }, { status: 409 })
    }

    const body = await request.json().catch(() => ({}))
    const requested = {
      name: str(body.name, 255),
      sector: str(body.sector, 100),
      sites_count: int(body.sitesCount),
      contact_email: str(body.contactEmail, 255).toLowerCase(),
      phone: str(body.phone, 30),
      rccm: str(body.rccm, 100),
    }

    const before = {
      name: company.name || '',
      sector: company.sector || '',
      sites_count: company.sites_count ?? null,
      contact_email: company.contact_email || '',
      phone: company.phone || '',
      rccm: company.rccm || '',
    }

    const changed: Record<string, { before: unknown; after: unknown }> = {}
    for (const [k, after] of Object.entries(requested)) {
      const b = (before as any)[k]
      const normalizedAfter = after === '' ? (k === 'sites_count' ? null : '') : after
      const normalizedBefore = b === '' ? (k === 'sites_count' ? null : '') : b
      if (normalizedAfter !== normalizedBefore && !(normalizedAfter == null && normalizedBefore == null)) {
        changed[k] = { before: normalizedBefore, after: normalizedAfter }
      }
    }
    if (Object.keys(changed).length === 0) {
      return NextResponse.json({ error: 'Aucune modification détectée.' }, { status: 400 })
    }

    const pending = await query(
      `SELECT id FROM registry_access_requests
       WHERE company_id = $1 AND kind = 'update_request' AND status = 'pending' LIMIT 1`,
      [session.companyId]
    )
    if (pending.rows.length > 0) {
      return NextResponse.json({ error: 'Une demande de mise à jour est déjà en attente de validation Ministère.' }, { status: 409 })
    }

    const result = await query(
      `INSERT INTO registry_access_requests
         (company_id, kind, status, source, review_note, requested_payload, supporting_documents, requested_at)
       VALUES ($1, 'update_request', 'pending', 'company_dashboard', NULL, $2::jsonb, '[]'::jsonb, NOW())
       RETURNING id, kind, status, requested_at`,
      [session.companyId, JSON.stringify({ before, requested, changed, requestedBy: session.email })]
    )

    return NextResponse.json({ success: true, request: result.rows[0] }, { status: 201 })
  } catch (error) {
    console.error('Company update request error:', error)
    return NextResponse.json({ error: 'Erreur lors de la demande de mise à jour' }, { status: 500 })
  }
}
