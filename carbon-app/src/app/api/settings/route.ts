import { NextResponse } from 'next/server'
import { query } from '@/lib/db'

export const dynamic = 'force-dynamic'

// Public settings endpoint — no auth required
// Only exposes annual access pricing/currency (not admin-only config)
const PUBLIC_KEYS = ['annual_price', 'annual_duration_days', 'currency', 'activation_window_days', 'renewal_grace_days']

export async function GET() {
  try {
    const result = await query(
      `SELECT key, value FROM platform_settings WHERE key = ANY($1)`,
      [PUBLIC_KEYS]
    )
    const settings: Record<string, string> = {
      annual_price: '3000000',
      annual_duration_days: '365',
      currency: 'FCFA',
      activation_window_days: '30',
      renewal_grace_days: '7',
    }
    for (const r of result.rows) {
      settings[r.key] = r.value
    }
    return NextResponse.json(settings)
  } catch {
    return NextResponse.json({
      annual_price: '3000000',
      annual_duration_days: '365',
      currency: 'FCFA',
      activation_window_days: '30',
      renewal_grace_days: '7',
    })
  }
}
