import { query } from '@/lib/db'
import { PLAN_CYCLE_LABELS } from '@/lib/plan-cycles'
import type { PlanCycle, PlanConfig, PlanSettings } from '@/lib/plan-cycles'

export {
  PLAN_CYCLES, PLAN_CYCLE_LABELS, buildPlanPeriod, isPlanCycle,
} from '@/lib/plan-cycles'
export type { PlanConfig, PlanCycle, PlanSettings } from '@/lib/plan-cycles'

function positive(value: unknown, fallback: number): number {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? Math.round(n) : fallback
}

export type ActivationSettings = {
  reminderHours: number[]
  windowDays: number
  renewalGraceDays: number
}

async function loadBasePlanSettings(): Promise<PlanSettings & { activation: ActivationSettings }> {
  const keys = ['currency', 'annual_price', 'annual_duration_days', 'activation_reminder_hours', 'activation_window_days', 'renewal_grace_days']
  const result = await query('SELECT key, value FROM platform_settings WHERE key = ANY($1)', [keys]).catch(() => ({ rows: [] as any[] }))
  const raw: Record<string, string> = {}
  for (const row of result.rows) raw[row.key] = String(row.value)

  const reminderHours = String(raw.activation_reminder_hours || '24,48,72')
    .split(',')
    .map(v => Number(v.trim()))
    .filter(n => Number.isInteger(n) && n > 0 && n <= 24 * 30)
    .sort((a, b) => a - b)

  return {
    currency: raw.currency || 'FCFA',
    defaultCycle: 'annual',
    activation: {
      reminderHours: reminderHours.length > 0 ? reminderHours : [24, 48, 72],
      windowDays: positive(raw.activation_window_days, 7),
      renewalGraceDays: Math.min(positive(raw.renewal_grace_days, 7), 365),
    },
    plans: [
      {
        cycle: 'annual',
        label: PLAN_CYCLE_LABELS.annual,
        price: positive(raw.annual_price, 3_000_000),
        durationDays: positive(raw.annual_duration_days, 365),
        period: 'year',
      },
    ],
  }
}

export async function getActivationSettings(): Promise<ActivationSettings> {
  const settings = await loadBasePlanSettings()
  return settings.activation
}

// Simplified: tariff grid is managed outside the app for now. No per-company/category pricing.
export async function getPlanSettings(_companyId?: number): Promise<PlanSettings> {
  const base = await loadBasePlanSettings()
  return { currency: base.currency, defaultCycle: base.defaultCycle, plans: base.plans }
}

export async function updateBasePlanSettings(input: Record<string, unknown>): Promise<void> {
  const annual = input.annual as Record<string, unknown> | undefined
  const entries: Array<[string, string]> = [['default_plan_cycle', 'annual']]

  if (annual) {
    entries.push(['annual_price', String(positive(annual.price, 3_000_000))])
    entries.push(['annual_duration_days', String(positive(annual.durationDays, 365))])
  }

  for (const [key, value] of entries) {
    await query(
      `INSERT INTO platform_settings (key, value)
       VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, value]
    )
  }
}

export async function getCategoryPlanSettingsMap(): Promise<Record<string, PlanSettings>> {
  return {}
}

export function getPlanConfig(settings: PlanSettings, cycle: PlanCycle): PlanConfig {
  return settings.plans.find(plan => plan.cycle === cycle) ?? settings.plans[0]
}
