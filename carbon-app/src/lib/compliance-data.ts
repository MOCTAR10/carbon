/** Shared shapes for the company compliance and payments screens. */

export type Plan = {
  cycle: 'annual'
  label: string
  price: number
  durationDays: number
  period: 'year'
}

export type ComplianceEvent = {
  id: number
  type: string
  typeLabel: string
  severity: string
  severityLabel: string
  status: string
  statusLabel: string
  actionRequired: string | null
  referenceText: string | null
  detail: string | null
  createdAt: string
}

export type CompliancePayment = {
  id: number
  amount: number
  currency: string
  method: string | null
  reference: string | null
  periodLabel: string | null
  reason: string
  reasonLabel: string
  paidAt: string | null
  status: string
  hasProof: boolean
  proofUrl: string | null
}

export type ActivationRequest = {
  id: number
  kind: string | null
  status: string | null
  reviewNote: string | null
  requestedAt: string | null
  reviewedAt: string | null
  proofStatus: string | null
  proofName: string | null
  proofReference: string | null
  proofPaidAt: string | null
  proofAmount: number | null
}

export type RenewalInfo = {
  expiresAt: string | null
  expired: boolean
  graceDays: number
  daysOverdue: number | null
  daysBeforeLock: number | null
  locked: boolean
}

export type ActivationInfo = {
  expiresAt: string | null
  expired: boolean
  locked: boolean
  reminderHours: number[]
  nextReminderHours: number | null
  overdueHours: number[]
  windowDays: number
  latestProofRequest: ActivationRequest | null
}

export type ComplianceData = {
  company: {
    id: number
    name: string
    registryStatus: string
    accessStatus: string
    accessLabel: string
    paymentStatus: string
    paymentLabel: string
    onboardingStatus: string
    activationExpiresAt: string | null
    activationExpired: boolean
    activationLocked: boolean
    canSubmitProof: boolean
    categoryCode: string | null
    sitesCount: number | null
    declarationAcceptedAt: string | null
  }
  subscription: {
    id: number
    plan: string
    cycleLabel: string
    amount: number
    currency: string
    method: string | null
    reference: string | null
    startsAt: string
    expiresAt: string
    daysLeft: number | null
  } | null
  activation: ActivationInfo
  renewal: RenewalInfo
  plans: Plan[]
  defaultCycle: 'annual'
  currency: string
  events: ComplianceEvent[]
  payments: CompliancePayment[]
  requests: ActivationRequest[]
  summary: {
    openAlerts: number
    accessActive: boolean
    activationExpired: boolean
    renewalExpired: boolean
    renewalLocked: boolean
    paymentsCount: number
  }
}

export const money = (amount: number, currency: string) =>
  `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amount)} ${currency}`

export function accessTone(status: string): 'forest' | 'amber' | 'red' {
  if (status === 'suspended' || status === 'expired') return 'red'
  if (status === 'pending') return 'amber'
  return 'forest'
}
