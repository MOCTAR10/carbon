import { NextRequest, NextResponse } from 'next/server'
import { getCompanySession, unauthorized, parseId, ownsAssessment, certificationLock, lockedResponse } from '@/lib/company'
import { getReference, saveReference, ReferenceFrozenError } from '@/lib/factor-reference-server'
import { DOMAINS, PRINCIPAL_SOURCES, DOMAIN_SOURCES, resolveSettings } from '@/lib/factor-reference'

export const dynamic = 'force-dynamic'

/** Référentiel de facteurs du bilan (source principale, surcharges par domaine, PRG). */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getCompanySession()
  if (!session) return unauthorized()
  const id = parseId(params.id)
  if (!id) return NextResponse.json({ error: 'ID invalide' }, { status: 400 })
  try {
    if (!(await ownsAssessment(id, session.companyId))) {
      return NextResponse.json({ error: 'Bilan non trouvé' }, { status: 404 })
    }
    return NextResponse.json(await getReference(id))
  } catch (error) {
    console.error('[factor-reference GET]', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}

/** Enregistre le référentiel ; refusé dès que le bilan est verrouillé par une demande d'attestation. */
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getCompanySession()
  if (!session) return unauthorized()
  const id = parseId(params.id)
  if (!id) return NextResponse.json({ error: 'ID invalide' }, { status: 400 })

  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'JSON invalide' }, { status: 400 }) }
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'JSON invalide' }, { status: 400 })

  const raw = body as { principal?: unknown; overrides?: unknown; gwp?: unknown; profile?: unknown }
  if (raw.principal !== undefined && !PRINCIPAL_SOURCES.includes(raw.principal as never)) {
    return NextResponse.json({ error: 'Référentiel principal invalide' }, { status: 400 })
  }
  if (raw.overrides && typeof raw.overrides === 'object') {
    for (const [domain, source] of Object.entries(raw.overrides as Record<string, unknown>)) {
      if (!DOMAINS.some(d => d.key === domain)) {
        return NextResponse.json({ error: `Domaine inconnu : ${domain}` }, { status: 400 })
      }
      if (source != null && !DOMAIN_SOURCES.includes(source as never)) {
        return NextResponse.json({ error: `Source invalide pour ${domain}` }, { status: 400 })
      }
    }
  }
  if (raw.gwp !== undefined && raw.gwp !== 'AR5' && raw.gwp !== 'AR6') {
    return NextResponse.json({ error: 'Table de PRG invalide' }, { status: 400 })
  }

  try {
    if (!(await ownsAssessment(id, session.companyId))) {
      return NextResponse.json({ error: 'Bilan non trouvé' }, { status: 404 })
    }
    if (await certificationLock(id)) return lockedResponse()
    const stored = await saveReference(id, session.userId, resolveSettings(raw))
    return NextResponse.json(stored)
  } catch (error) {
    if (error instanceof ReferenceFrozenError) {
      return NextResponse.json({ error: error.message }, { status: 409 })
    }
    console.error('[factor-reference PUT]', error)
    const message = error instanceof Error ? error.message : 'Erreur serveur'
    const migrationMissing = /migration manquante/i.test(message)
    return NextResponse.json({ error: migrationMissing ? message : 'Erreur serveur' }, { status: migrationMissing ? 503 : 500 })
  }
}
