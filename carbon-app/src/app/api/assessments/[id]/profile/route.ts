import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { getCompanySession, unauthorized, parseId, ownsAssessment, certificationLock, lockedResponse } from '@/lib/company'
import { QUESTIONS, SCOPE3, EXCLUSION_REASONS, canJustify, type Notes, type Scope3Screening } from '@/lib/copilot'

export const dynamic = 'force-dynamic'

/**
 * Copilote profile of a bilan: activity answers, Scope 3 screening and the justifications of the alerts.
 * Without saved answers, those of the latest profiled bilan of the same site are returned (inherited: true)
 * so a new year starts from last year's answers and screening. Justifications are never inherited.
 */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getCompanySession()
  if (!session) return unauthorized()
  const id = parseId(params.id)
  if (!id) return NextResponse.json({ error: 'ID invalide' }, { status: 400 })
  try {
    if (!(await ownsAssessment(id, session.companyId))) return NextResponse.json({ error: 'Bilan non trouvé' }, { status: 404 })
    // Latest earlier bilan of the same site holding data: year-on-year checks
    const before = await query(
      `SELECT a.id, a.year FROM assessments a
       WHERE a.site_id = (SELECT site_id FROM assessments WHERE id = $1)
         AND a.year < (SELECT year FROM assessments WHERE id = $1)
         AND EXISTS (SELECT 1 FROM emission_entries e WHERE e.assessment_id = a.id)
       ORDER BY a.year DESC, a.id DESC LIMIT 1`,
      [id]
    )
    const previous = before.rows[0] ? { id: before.rows[0].id, year: before.rows[0].year } : null
    const own = (await query('SELECT answers, scope3, notes, updated_at FROM assessment_profiles WHERE assessment_id = $1', [id])).rows[0]
    const confirmed = !!own && Object.keys(own.answers ?? {}).length > 0
    const scope3Saved = !!own && Object.keys(own.scope3 ?? {}).length > 0
    if (confirmed && scope3Saved) {
      return NextResponse.json({ answers: own.answers, scope3: own.scope3, scope3Saved, notes: own.notes ?? {}, confirmed, inherited: false, previous, updatedAt: own.updated_at })
    }
    const prev = (await query(
      `SELECT p.answers, p.scope3 FROM assessment_profiles p
       JOIN assessments a ON a.id = p.assessment_id
       WHERE a.site_id = (SELECT site_id FROM assessments WHERE id = $1) AND a.id <> $1
         AND p.answers <> '{}'::jsonb
       ORDER BY a.year DESC, p.updated_at DESC LIMIT 1`,
      [id]
    )).rows[0]
    return NextResponse.json({
      answers: confirmed ? own.answers : prev?.answers ?? {},
      scope3: scope3Saved ? own.scope3 : prev?.scope3 ?? {},
      scope3Saved,
      notes: own?.notes ?? {},
      confirmed,
      inherited: !confirmed && !!prev,
      previous,
    })
  } catch (err) {
    console.error('[assessments/profile GET]', err)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Any subset of { answers, scope3, notes }; the parts sent replace the saved ones */
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getCompanySession()
  if (!session) return unauthorized()
  const id = parseId(params.id)
  if (!id) return NextResponse.json({ error: 'ID invalide' }, { status: 400 })

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return NextResponse.json({ error: 'JSON invalide' }, { status: 400 }) }
  if (!isObject(body)) return NextResponse.json({ error: 'JSON invalide' }, { status: 400 })

  const sets: string[] = []
  const values: unknown[] = []
  const out: Record<string, unknown> = {}

  if ('answers' in body) {
    if (!isObject(body.answers)) return NextResponse.json({ error: 'Réponses invalides' }, { status: 400 })
    // Only known questions, only booleans
    const answers: Record<string, boolean> = {}
    for (const q of QUESTIONS) {
      const v = body.answers[q.id]
      if (typeof v === 'boolean') answers[q.id] = v
    }
    if (!Object.keys(answers).length) return NextResponse.json({ error: 'Réponses invalides' }, { status: 400 })
    out.answers = answers
  }

  if ('scope3' in body) {
    if (!isObject(body.scope3)) return NextResponse.json({ error: 'Analyse du scope 3 invalide' }, { status: 400 })
    const scope3: Scope3Screening = {}
    for (const c of SCOPE3) {
      const d = body.scope3[c.n]
      if (!isObject(d)) continue
      if (d.status === 'to_quantify') scope3[c.n] = { status: 'to_quantify', note: text(d.note, 1000) || undefined }
      else if (d.status === 'excluded') {
        if (typeof d.reason !== 'string' || !(d.reason in EXCLUSION_REASONS)) return NextResponse.json({ error: `Catégorie ${c.n} : motif d’exclusion requis` }, { status: 400 })
        scope3[c.n] = { status: 'excluded', reason: d.reason as Scope3Screening[string]['reason'], note: text(d.note, 1000) || undefined }
      }
    }
    out.scope3 = scope3
  }

  if ('notes' in body) {
    if (!isObject(body.notes)) return NextResponse.json({ error: 'Justifications invalides' }, { status: 400 })
    const notes: Notes = {}
    for (const [hintId, v] of Object.entries(body.notes).slice(0, 300)) {
      const t = text(isObject(v) ? v.text : v, 2000)
      if (hintId.length <= 200 && canJustify(hintId) && t) {
        notes[hintId] = { text: t, at: isObject(v) && typeof v.at === 'string' ? v.at.slice(0, 40) : new Date().toISOString() }
        const title = isObject(v) ? text(v.title, 300) : ''
        if (title) notes[hintId].title = title
      }
    }
    out.notes = notes
  }

  const parts = Object.keys(out)
  if (!parts.length) return NextResponse.json({ error: 'Rien à enregistrer' }, { status: 400 })
  for (const k of parts) { values.push(JSON.stringify(out[k])); sets.push(`${k} = EXCLUDED.${k}`) }

  try {
    if (!(await ownsAssessment(id, session.companyId))) return NextResponse.json({ error: 'Bilan non trouvé' }, { status: 404 })
    if (await certificationLock(id)) return lockedResponse()
    const cols = parts.join(', ')
    const params = parts.map((_, i) => `$${i + 3}`).join(', ')
    const row = (await query(
      `INSERT INTO assessment_profiles (assessment_id, updated_by, ${cols}, updated_at) VALUES ($1, $2, ${params}, NOW())
       ON CONFLICT (assessment_id) DO UPDATE SET ${sets.join(', ')}, updated_by = EXCLUDED.updated_by, updated_at = NOW()
       RETURNING answers, scope3, notes`,
      [id, session.userId, ...values]
    )).rows[0]
    return NextResponse.json({ ...row, confirmed: Object.keys(row.answers ?? {}).length > 0, scope3Saved: Object.keys(row.scope3 ?? {}).length > 0, inherited: false })
  } catch (err) {
    console.error('[assessments/profile PUT]', err)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
