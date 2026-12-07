import { getSession } from '@/lib/auth'

export const MINISTRY_ROLES = ['ministry', 'ministry_admin'] as const

export type MinistrySession = {
  userId: number
  email: string
  companyId: number | null
  role: string
}

export type RegistryOperator = {
  userId: number
  email: string
  role: string
  isMinistry: boolean
}

export function isMinistryRole(role: string | undefined | null): boolean {
  return !!role && (MINISTRY_ROLES as readonly string[]).includes(role)
}

/** Session for the sovereign portal. Only mst_token is accepted. */
export async function getMinistrySession(): Promise<MinistrySession | null> {
  const session = await getSession('ministry')
  if (!session || !isMinistryRole(session.role)) return null
  return session
}

/**
 * Operator session for the company registry.
 * Green Leaves admins may prepare/configure; only the Ministry may activate rules or sign acts.
 */
export async function getRegistryOperator(): Promise<RegistryOperator | null> {
  const ministry = await getMinistrySession()
  if (ministry) return { ...ministry, isMinistry: true }

  const admin = await getSession('admin')
  if (admin && admin.role === 'admin') {
    return { ...admin, isMinistry: false }
  }
  return null
}

// Shared, client-safe labels (single source for both portals).
export { ALERT_TYPE_LABELS, SEVERITY_LABELS } from '@/lib/compliance-labels'
