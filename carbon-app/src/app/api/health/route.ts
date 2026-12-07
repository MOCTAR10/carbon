import { NextResponse } from 'next/server'
import { query } from '@/lib/db'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * Public liveness/readiness probe used by the deploy script, PM2 and external uptime checks.
 * It must stay unauthenticated and must not leak configuration or error details.
 *
 * 200 → the process is up and the database answers `SELECT 1`
 * 503 → the process is up but the database is unreachable
 */
export async function GET() {
  const checkedAt = new Date().toISOString()
  let db: 'ok' | 'down' = 'down'

  try {
    await Promise.race([
      query('SELECT 1'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('db timeout')), 2500)),
    ])
    db = 'ok'
  } catch {
    db = 'down'
  }

  const healthy = db === 'ok'
  return NextResponse.json(
    {
      status: healthy ? 'ok' : 'error',
      service: 'hyra-carbone-web',
      commit: process.env.APP_COMMIT || process.env.GIT_COMMIT_SHA || null,
      uptimeSeconds: Math.round(process.uptime()),
      db,
      checkedAt,
    },
    {
      status: healthy ? 200 : 503,
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    },
  )
}
