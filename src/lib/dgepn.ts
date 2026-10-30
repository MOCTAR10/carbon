// The certificate issued by the DGEPN (after the CNC's avis), as copied by the expert from the paper original.
// Its number and date have their own columns (certificate_number, certified_at); the other fields are stored
// as JSON in dgepn_details. The DGEPN template is not known yet: adjust DGEPN_FIELDS when it is — no migration.
// Client-safe (no Node imports): shared by the API routes and the expert, admin, company and /verify pages.

export const DGEPN_FIELDS = [
  { key: 'validUntil', label: 'Valable jusqu’au', type: 'date' },
  { key: 'period', label: 'Période couverte', type: 'text', placeholder: 'Ex. : exercice 2025' },
  { key: 'certifiedTco2e', label: 'Émissions certifiées', type: 'number', placeholder: 'En tCO₂e, si indiqué sur le certificat' },
  { key: 'signatory', label: 'Signataire (nom et fonction)', type: 'text', placeholder: 'Ex. : Directeur général de l’environnement' },
  { key: 'observations', label: 'Observations', type: 'textarea', placeholder: 'Réserves, mentions particulières…' },
] as const

export type DgepnKey = typeof DGEPN_FIELDS[number]['key']
export type DgepnDetails = Partial<Record<DgepnKey, string>>

/** Fields shown on the public /verify page (observations stay between the expert, GreenLeaves and the company) */
export const DGEPN_PUBLIC_KEYS: DgepnKey[] = ['validUntil', 'period', 'certifiedTco2e']

export function publicDgepnDetails(details: DgepnDetails | null | undefined): DgepnDetails {
  const out: DgepnDetails = {}
  for (const k of DGEPN_PUBLIC_KEYS) if (details?.[k]) out[k] = details[k]
  return out
}

/** Keeps the known fields, trimmed; rejects malformed dates and numbers */
export function parseDgepnDetails(get: (key: string) => unknown): { details: DgepnDetails } | { error: string } {
  const details: DgepnDetails = {}
  for (const f of DGEPN_FIELDS) {
    const raw = get(f.key)
    const v = typeof raw === 'string' ? raw.trim().slice(0, f.type === 'textarea' ? 2000 : 200) : ''
    if (!v) continue
    if (f.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return { error: `${f.label} : date invalide` }
    if (f.type === 'number' && !(Number(v.replace(',', '.')) >= 0)) return { error: `${f.label} : nombre invalide` }
    details[f.key] = f.type === 'number' ? String(Number(v.replace(',', '.'))) : v
  }
  return { details }
}

export function formatDgepnValue(key: DgepnKey, value: string): string {
  const f = DGEPN_FIELDS.find(x => x.key === key)
  if (f?.type === 'date') return new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
  if (f?.type === 'number') return `${Number(value).toLocaleString('fr-FR', { maximumFractionDigits: 3 })} tCO₂e`
  return value
}

/** How GreenLeaves hands the paper original to the company */
export const DELIVERY_METHODS = {
  main_propre: 'Remis en main propre',
  courrier: 'Courrier recommandé',
  coursier: 'Coursier',
} as const
export type DeliveryMethod = keyof typeof DELIVERY_METHODS

/** Where the paper original stands, for the company and the staff portals */
export interface OriginalDelivery {
  receivedAt: string | null
  deliveredAt: string | null
  deliveredTo: string | null
  method: DeliveryMethod | null
}

/** SQL columns for originalDelivery(); dates as text so no time zone can shift the day */
export const ORIGINAL_DELIVERY_SQL = `cr.original_received_at::text AS original_received_at, cr.original_delivered_at::text AS original_delivered_at,
  cr.original_delivered_to, cr.original_delivery_method`

export function originalDelivery(r: {
  original_received_at?: string | null
  original_delivered_at?: string | null
  original_delivered_to?: string | null
  original_delivery_method?: string | null
}): OriginalDelivery {
  return {
    receivedAt: r.original_received_at ?? null,
    deliveredAt: r.original_delivered_at ?? null,
    deliveredTo: r.original_delivered_to ?? null,
    method: (r.original_delivery_method as DeliveryMethod | null) ?? null,
  }
}
