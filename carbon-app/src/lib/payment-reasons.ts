/**
 * Canonical payment reasons shared by the Ministry accounting UI and API.
 * Annual platform-access subscription only; no other payment nature in V1.
 */
export const PAYMENT_REASONS = ['subscription'] as const

export type PaymentReason = (typeof PAYMENT_REASONS)[number]

export const PAYMENT_REASON_LABELS: Record<PaymentReason, string> = {
  subscription: 'Abonnement plateforme (accès annuel)',
}

export const PAYMENT_REASON_HINTS: Record<PaymentReason, string> = {
  subscription: 'Abonnement annuel d’accès au service plateforme RT-GES.',
}

export const FRENCH_MONTHS = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
] as const

export function isPaymentReason(value: unknown): value is PaymentReason {
  return typeof value === 'string' && (PAYMENT_REASONS as readonly string[]).includes(value)
}

/** Human-readable, deterministic period label stored in company_payments.period_label. */
export function buildPeriodLabel(month: number, year: number): string {
  if (!Number.isInteger(month) || month < 1 || month > 12) return ''
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return ''
  return `${FRENCH_MONTHS[month - 1]} ${year}`
}

export function reasonLabel(value: string | null | undefined): string {
  if (!value) return '—'
  return isPaymentReason(value) ? PAYMENT_REASON_LABELS[value] : value
}
