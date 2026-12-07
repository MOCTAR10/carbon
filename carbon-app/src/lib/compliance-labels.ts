/**
 * Pure French labels for decision-support alerts and access status.
 * Client-safe: no database/auth imports here.
 */

export const ALERT_TYPE_LABELS: Record<string, string> = {
  info: 'Information',
  reminder: 'Rappel',
  missing_update: 'Mise à jour à fournir',
  anomaly: 'Anomalie à vérifier',
  data_quality: 'Qualité de données',
  activation: 'Activation',
}

export const SEVERITY_LABELS: Record<string, string> = {
  info: 'Information',
  warning: 'À vérifier',
  critical: 'Prioritaire',
}

export const EVENT_STATUS_LABELS: Record<string, string> = {
  open: 'Ouvert',
  in_review: 'En revue',
  resolved: 'Traité',
  closed: 'Clôturé',
}

export const ACCESS_STATUS_LABELS: Record<string, string> = {
  active: 'Accès actif',
  pending: 'Accès en attente',
  suspended: 'Accès suspendu',
}
