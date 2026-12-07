import path from 'path'

// Attestation de Validation workflow — every dossier is driven by Hyra Carbone admin.
//
//   pending            the company requested its Attestation de Validation
//   assigned           Hyra Carbone planned the field audit (agent + date + place)
//   in_progress        the agent is on site / the audit has started
//   audit_done         the field audit is finished, the attestation is being prepared
//   attestation_issued the signed & stamped Attestation is uploaded → DOSSIER COMPLETE
//   rejected           the request was refused
//
// The Ministry's Avis de Conformité is NOT a step: it is an optional national seal
// uploaded on a complete dossier (see ministry_avis_* columns).

export const CERT_STATUSES = [
  'pending', 'assigned', 'in_progress', 'audit_done', 'attestation_issued', 'rejected',
] as const
export type CertStatus = typeof CERT_STATUSES[number]

/** Statuses that block a new request for the same assessment */
export const OPEN_CERT_STATUSES: CertStatus[] = ['pending', 'assigned', 'in_progress', 'audit_done', 'attestation_issued']

export const FINAL_CERT_STATUSES: CertStatus[] = ['attestation_issued', 'rejected']

/** Statuses where the dossier is complete and visible to the Ministry */
export const COMPLETE_CERT_STATUSES: CertStatus[] = ['attestation_issued']

export const CERT_STATUS_LABELS: Record<CertStatus, string> = {
  pending:            'Demande reçue',
  assigned:           'Audit planifié',
  in_progress:        'Audit en cours',
  audit_done:         'Audit réalisé',
  attestation_issued: 'Attestation délivrée',
  rejected:           'Refusée',
}

export function isDossierComplete(status: string): boolean {
  return status === 'attestation_issued'
}

/** Private storage root (symlinked to shared/private-uploads in prod — never served by nginx) */
export const PRIVATE_UPLOAD_DIR = path.join(process.cwd(), 'uploads')

export const CERTIFICATE_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png']
export const CERTIFICATE_MAX_BYTES = 20 * 1024 * 1024

/** Document types attached to a dossier */
export const DOC_ATTESTATION = 'attestation'
export const DOC_MINISTRY_AVIS = 'ministry_avis'
export const DOC_AUDIT_REPORT = 'audit_report'
