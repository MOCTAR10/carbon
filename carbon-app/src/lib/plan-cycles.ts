/** Billing cycle for platform access. Annual only to keep the service simple and predictable. */
export const PLAN_CYCLES = ['annual'] as const
export type PlanCycle = (typeof PLAN_CYCLES)[number]

export const PLAN_CYCLE_LABELS: Record<PlanCycle, string> = {
  annual: 'Annuel',
}

export type PlanConfig = {
  cycle: PlanCycle
  label: string
  price: number
  durationDays: number
  period: 'year'
}

export type PlanSettings = {
  currency: string
  defaultCycle: PlanCycle
  plans: PlanConfig[]
}

/** Client-safe type guard: no database import here. */
export function isPlanCycle(value: unknown): value is PlanCycle {
  return value === 'annual'
}

/** Annual period label. */
export function buildPlanPeriod(_cycle: PlanCycle, _month: number, year: number): string {
  return String(year)
}
