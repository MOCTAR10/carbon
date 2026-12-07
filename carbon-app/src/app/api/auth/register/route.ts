import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { clientIp, rateLimit } from '@/lib/rate-limit'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const EMPLOYEE_RANGES = new Set(['1-10', '11-50', '51-250', '251-1000', '1000+'])

function normalizeCompanyName(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/**
 * Simple public registration: creates/records an add-request for Ministry review.
 * No account is activated here. No password, no identity document, no claim flow.
 */
export async function POST(request: NextRequest) {
  try {
    const wait = rateLimit(`register:${clientIp(request)}`, 8, 60 * 60 * 1000)
    if (wait) {
      return NextResponse.json(
        { error: 'Trop de demandes envoyées depuis cette adresse. Réessayez plus tard.' },
        { status: 429, headers: { 'Retry-After': String(wait) } }
      )
    }

    const body = await request.json().catch(() => ({}))
    const companyName = str(body.companyName, 255)
    const email = str(body.email, 255).toLowerCase()
    const phone = str(body.phone, 30)
    const sector = str(body.sector, 100)
    const rccm = str(body.rccm, 100) || null
    const contactFirstName = str(body.firstName, 100)
    const contactLastName = str(body.lastName, 100)
    const employeeRange = str(body.employeeRange, 30)
    const sitesCountRaw = Number(body.sitesCount)
    const sitesCount = Number.isInteger(sitesCountRaw) && sitesCountRaw >= 1 && sitesCountRaw <= 500 ? sitesCountRaw : NaN
    const acceptedTerms = body.acceptedTerms === true
    const acceptedAccuracy = body.acceptedAccuracy === true
    const acceptedTermsVersion = str(body.acceptedTermsVersion, 20) || '1.0'

    if (!companyName || !sector || !EMAIL_RE.test(email) || !Number.isInteger(sitesCount)) {
      return NextResponse.json({ error: 'Champs obligatoires manquants ou invalides.' }, { status: 400 })
    }
    if (!acceptedTerms || !acceptedAccuracy) {
      return NextResponse.json({ error: 'Les confirmations obligatoires doivent être acceptées.' }, { status: 400 })
    }
    if (employeeRange && !EMPLOYEE_RANGES.has(employeeRange)) {
      return NextResponse.json({ error: "Tranche d'effectif invalide." }, { status: 400 })
    }

    const normalized = normalizeCompanyName(companyName)
    const duplicate = await query(
      `SELECT id, name FROM companies
       WHERE translate(lower(name), 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿ', 'aaaaaceeeeiiiinooooouuuuyy')
             = translate(lower($1), 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿ', 'aaaaaceeeeiiiinooooouuuuyy')
          OR ($2::text IS NOT NULL AND rccm IS NOT NULL AND lower(rccm) = lower($2))
       ORDER BY id DESC LIMIT 1`,
      [companyName, rccm]
    )

    if (duplicate.rows.length > 0) {
      const existingId = duplicate.rows[0].id as number
      await query(
        `INSERT INTO registry_access_requests
          (company_id, email, phone, password_hash, first_name, last_name, kind, status, terms_version, terms_accepted_at,
           sector, sites_count, employee_range, rccm, source, review_note, config_snapshot)
         VALUES ($1,$2,$3,$4,$5,$6,'new','pending',$7,NOW(),$8,$9,$10,$11,'public_register',$12,$13::jsonb)`,
        [
          existingId,
          email,
          phone || null,
          'NO_PASSWORD_SIMPLE_REGISTRATION',
          contactFirstName || null,
          contactLastName || null,
          acceptedTermsVersion,
          sector,
          sitesCount,
          employeeRange || null,
          rccm,
          'Demande reçue: doublon potentiel détecté, vérification Ministère requise.',
          JSON.stringify({ normalizedName: normalized, duplicateOf: existingId, sitesCount, employeeRange: employeeRange || null, sector }),
        ]
      )
      return NextResponse.json({
        success: true,
        status: 'pending_review',
        companyId: existingId,
        message: 'Demande envoyée. Un dossier similaire existe déjà; le Ministère vérifiera avant activation.',
      })
    }

    const companyRes = await query(
      `INSERT INTO companies
        (name, rccm, sector, contact_email, phone, registry_status, access_status, payment_status,
         sites_count, employee_range, onboarding_status, declaration_accepted_at, declaration_version, service_config)
       VALUES ($1,$2,$3,$4,$5,'registered','pending','unpaid',$6,$7,'declared',NOW(),$8,$9::jsonb)
       RETURNING id, name`,
      [
        companyName,
        rccm,
        sector,
        email,
        phone || null,
        sitesCount,
        employeeRange || null,
        acceptedTermsVersion,
        JSON.stringify({ declaredSitesCount: sitesCount, declaredSector: sector, declarationAcceptedAt: new Date().toISOString() }),
      ]
    )

    const company = companyRes.rows[0]
    await query(
      `INSERT INTO registry_access_requests
        (company_id, email, phone, password_hash, first_name, last_name, kind, status, terms_version, terms_accepted_at,
         sector, sites_count, employee_range, rccm, source, config_snapshot)
       VALUES ($1,$2,$3,$4,$5,$6,'new','pending',$7,NOW(),$8,$9,$10,$11,'public_register',$12::jsonb)`,
      [
        company.id,
        email,
        phone || null,
        'NO_PASSWORD_SIMPLE_REGISTRATION',
        contactFirstName || null,
        contactLastName || null,
        acceptedTermsVersion,
        sector,
        sitesCount,
        employeeRange || null,
        rccm,
        JSON.stringify({ normalizedName: normalized, sitesCount, employeeRange: employeeRange || null, sector }),
      ]
    )

    return NextResponse.json({
      success: true,
      status: 'pending',
      companyId: company.id,
      message: 'Demande envoyée. Le Ministère validera l’ajout et l’activation de l’accès après vérification.',
    })
  } catch (error) {
    console.error('Register error:', error)
    return NextResponse.json({ error: "Erreur lors de l’envoi de la demande" }, { status: 500 })
  }
}