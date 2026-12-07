export type SubscriptionStatus = 'pending' | 'active' | 'suspended'

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  pending: 'Abonnement en attente',
  active: 'Abonnement actif',
  suspended: 'Abonnement suspendu',
}

export function normalizeSubscriptionStatus(value: unknown): SubscriptionStatus {
  return value === 'active' || value === 'suspended' ? value : 'pending'
}
