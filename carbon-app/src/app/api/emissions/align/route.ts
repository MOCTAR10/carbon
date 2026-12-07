import { NextRequest, NextResponse } from 'next/server'
import { withTransaction } from '@/lib/db'
import { getCompanySession, unauthorized, parseId, ownsAssessment, certificationLock, lockedResponse } from '@/lib/company'
import { getFactorMap } from '@/lib/factor-library'
import { upstreamPerUnit, UPDATE_ASSESSMENT_TOTALS_SQL } from '@/lib/scope-split'

export const dynamic = 'force-dynamic'

const MAX_PAIRS = 500

type Pair = { from: string; to: string }

/**
 * Aligne plusieurs postes du bilan sur le référentiel de facteurs, en une seule transaction.
 * Mêmes règles que /api/emissions/replace : même unité, facteur cible actif, justificatifs
 * transférés, bilan recalculé. Les chaînes de remplacement (A→B et B→C) sont refusées.
 */
export async function POST(req: NextRequest) {
  const session = await getCompanySession()
  if (!session) return unauthorized()

  const body = await req.json().catch(() => null)
  const assessmentId = parseId(body?.assessmentId)
  const rawPairs = Array.isArray(body?.pairs) ? body.pairs : null
  if (!assessmentId || !rawPairs || rawPairs.length === 0 || rawPairs.length > MAX_PAIRS) {
    return NextResponse.json({ error: 'Données invalides' }, { status: 400 })
  }

  const seen = new Set<string>()
  const pairs: Pair[] = []
  for (const p of rawPairs) {
    const from = typeof p?.from === 'string' ? p.from : ''
    const to = typeof p?.to === 'string' ? p.to : ''
    if (!from || !to || from === to) return NextResponse.json({ error: 'Remplacement invalide' }, { status: 400 })
    const key = `${from}>${to}`
    if (seen.has(key)) continue
    seen.add(key)
    pairs.push({ from, to })
  }

  try {
    if (!(await ownsAssessment(assessmentId, session.companyId))) {
      return NextResponse.json({ error: 'Bilan non trouvé' }, { status: 404 })
    }
    if (await certificationLock(assessmentId)) return lockedResponse()

    const factors = await getFactorMap()
    for (const { from, to } of pairs) {
      const a = factors.get(from)
      const b = factors.get(to)
      if (!a || !b) return NextResponse.json({ error: `Facteur inconnu (${from} → ${to})` }, { status: 400 })
      if (b.status !== 'active') return NextResponse.json({ error: `Facteur de remplacement inactif : ${b.nameFr}` }, { status: 400 })
      if (a.unit !== b.unit) {
        return NextResponse.json({ error: `Unités différentes (${a.unit} / ${b.unit}) : ${a.nameFr}` }, { status: 400 })
      }
    }

    const fromIds = new Set(pairs.map(p => p.from))
    const chain = pairs.find(p => fromIds.has(p.to))
    if (chain) {
      return NextResponse.json({ error: 'Chaîne de remplacement détectée : alignez les facteurs un par un.' }, { status: 400 })
    }

    const allIds = [...new Set([...fromIds, ...pairs.map(p => p.to)])]
    const moved = await withTransaction(async client => {
      const { rows } = await client.query(
        `SELECT emission_factor_id, month, year, SUM(quantity) AS quantity
         FROM emission_entries
         WHERE assessment_id = $1 AND emission_factor_id = ANY($2::text[])
         GROUP BY emission_factor_id, month, year`,
        [assessmentId, allIds],
      )

      // quantity by target factor → month/year
      const byTarget = new Map<string, Map<string, { month: number; year: number; quantity: number }>>()
      const add = (target: string, r: { month: number; year: number; quantity: number }) => {
        if (!byTarget.has(target)) byTarget.set(target, new Map())
        const bucket = byTarget.get(target)!
        const key = `${r.year}-${r.month}`
        const prev = bucket.get(key)
        bucket.set(key, { month: r.month, year: r.year, quantity: (prev?.quantity ?? 0) + r.quantity })
      }
      // Entries already on a target stay where they are and are merged with the moved quantities
      for (const r of rows) {
        const id = String(r.emission_factor_id)
        if (!fromIds.has(id)) add(id, { month: Number(r.month), year: Number(r.year), quantity: Number(r.quantity) })
      }
      for (const p of pairs) {
        for (const r of rows) {
          if (String(r.emission_factor_id) !== p.from) continue
          add(p.to, { month: Number(r.month), year: Number(r.year), quantity: Number(r.quantity) })
        }
      }

      await client.query(
        'DELETE FROM emission_entries WHERE assessment_id = $1 AND emission_factor_id = ANY($2::text[])',
        [assessmentId, allIds],
      )

      let count = 0
      for (const [targetId, months] of byTarget) {
        const f = factors.get(targetId)!
        const up = upstreamPerUnit(f)
        for (const r of months.values()) {
          if (!(r.quantity > 0)) continue
          await client.query(
            `INSERT INTO emission_entries
               (assessment_id, category, subcategory, emission_factor_id, factor_name, quantity, unit,
                factor_value, total_co2eq, scope, ghg_category, iso_category, description, source_characterization, month, year,
                upstream_value, upstream_co2eq)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
            [
              assessmentId, f.category, f.subcategory, f.id, f.nameFr, r.quantity, f.unit,
              f.factorTotal, r.quantity * f.factorTotal, f.scope, f.ghgCategory, f.isoCategory,
              `${f.nameFr} - ${f.source}`, f.region || null, r.month, r.year, up, r.quantity * up,
            ],
          )
          count++
        }
      }

      // Les justificatifs suivent le facteur remplacé
      for (const p of pairs) {
        await client.query(
          'UPDATE audit_documents SET emission_factor_id = $3 WHERE assessment_id = $1 AND emission_factor_id = $2',
          [assessmentId, p.from, p.to],
        )
      }

      const totals = await client.query(UPDATE_ASSESSMENT_TOTALS_SQL, [assessmentId])
      return { count, totals: totals.rows[0] }
    })

    return NextResponse.json({ moved: moved.count, totals: moved.totals })
  } catch (err) {
    console.error('[emissions/align]', err)
    return NextResponse.json({ error: 'Alignement impossible' }, { status: 500 })
  }
}
