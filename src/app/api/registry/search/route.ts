import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'

export const dynamic = 'force-dynamic'

const normalize = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const stripAccentsSql = (column: string) =>
  `translate(lower(${column}), 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿ', 'aaaaaceeeeiiiinooooouuuuyy')`

type CompanyRow = {
  id: number
  name: string
  category_code: string | null
  logo_url: string | null
  access_status: string | null
  request_status: string | null
}

const SELECT_FIELDS = `c.id, c.name, c.category_code, c.logo_url, c.access_status,
  r.status AS request_status`

const LATERAL = `LEFT JOIN LATERAL (
  SELECT status
  FROM registry_access_requests
  WHERE company_id = c.id AND status IN ('pending', 'approved')
  ORDER BY requested_at DESC
  LIMIT 1
) r ON TRUE`

function mapCompany(c: CompanyRow) {
  return {
    id: c.id,
    name: c.name,
    categoryCode: c.category_code || '',
    logoUrl: c.logo_url || null,
    accessStatus: c.access_status || 'pending',
    requestStatus: (c.request_status as 'pending' | 'approved' | null) || null,
  }
}

/** Public company lookup — minimal public fields only. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const browse = params.get('browse') === '1'

  try {
    if (browse) {
      const result = await query(
        `SELECT ${SELECT_FIELDS}
         FROM companies c
         ${LATERAL}
         WHERE c.registry_status = 'registered'
         ORDER BY c.name ASC
         LIMIT 60`
      )
      return NextResponse.json({ companies: (result.rows as CompanyRow[]).map(mapCompany) })
    }

    const q = normalize((params.get('q') || '').slice(0, 120))
    if (q.length < 2) return NextResponse.json({ companies: [] })

    const result = await query(
      `SELECT ${SELECT_FIELDS}
       FROM companies c
       ${LATERAL}
       WHERE c.registry_status = 'registered'
         AND ${stripAccentsSql('c.name')} LIKE $1
       ORDER BY c.name ASC
       LIMIT 20`,
      [`%${q}%`]
    )

    return NextResponse.json({ companies: (result.rows as CompanyRow[]).map(mapCompany) })
  } catch (error) {
    console.error('Registry search error:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}