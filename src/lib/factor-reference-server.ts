// Persistance du référentiel de facteurs d'un bilan (serveur uniquement).
import { query } from '@/lib/db'
import { getFactorMap } from '@/lib/factor-library'
import {
  DEFAULT_SETTINGS, resolveSettings, sourceOf, type FactorReferenceSettings,
} from '@/lib/factor-reference'

export interface StoredReference {
  settings: FactorReferenceSettings
  saved: boolean
  frozenAt: string | null
  updatedAt: string | null
}

export class ReferenceFrozenError extends Error {
  constructor() {
    super('Le référentiel de facteurs est figé depuis la demande d’attestation.')
    this.name = 'ReferenceFrozenError'
  }
}

const iso = (v: unknown) => (v ? new Date(String(v)).toISOString() : null)

function isMissingTable(error: unknown) {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === '42P01'
}

export async function getReference(assessmentId: number): Promise<StoredReference> {
  try {
    const row = (await query(
      'SELECT profile, principal_source, overrides, gwp, frozen_at, updated_at FROM assessment_factor_settings WHERE assessment_id = $1',
      [assessmentId],
    )).rows[0]
    if (!row) return { settings: { ...DEFAULT_SETTINGS }, saved: false, frozenAt: null, updatedAt: null }
    return {
      settings: resolveSettings({
        profile: row.profile,
        principal: row.principal_source,
        overrides: row.overrides,
        gwp: row.gwp,
      }),
      saved: true,
      frozenAt: iso(row.frozen_at),
      updatedAt: iso(row.updated_at),
    }
  } catch (error) {
    // Migration not applied yet (local/dev DB drift): keep the bilan usable with defaults.
    if (isMissingTable(error)) {
      return { settings: { ...DEFAULT_SETTINGS }, saved: false, frozenAt: null, updatedAt: null }
    }
    throw error
  }
}

export async function saveReference(
  assessmentId: number,
  userId: number | null,
  input: unknown,
): Promise<StoredReference> {
  const current = await getReference(assessmentId)
  if (current.frozenAt) throw new ReferenceFrozenError()
  const settings = resolveSettings(input)
  try {
    const row = (await query(
      `INSERT INTO assessment_factor_settings
         (assessment_id, profile, principal_source, overrides, gwp, updated_by, updated_at)
       VALUES ($1, $2, $3, $4::jsonb, $5, $6, NOW())
       ON CONFLICT (assessment_id) DO UPDATE SET
         profile = EXCLUDED.profile,
         principal_source = EXCLUDED.principal_source,
         overrides = EXCLUDED.overrides,
         gwp = EXCLUDED.gwp,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING frozen_at, updated_at`,
      [assessmentId, settings.profile, settings.principal, JSON.stringify(settings.overrides), settings.gwp, userId],
    )).rows[0]
    return { settings, saved: true, frozenAt: iso(row?.frozen_at), updatedAt: iso(row?.updated_at) }
  } catch (error) {
    if (isMissingTable(error)) {
      throw new Error('Le référentiel de facteurs n’est pas encore disponible sur cette base (migration manquante). Exécutez les migrations SQL.')
    }
    throw error
  }
}

interface SnapshotEntry {
  factorId: string
  name: string
  source: string
  sourceFamily: string
  sourceYear: number | null
  reference: string
  region: string
  unit: string
  value: number
  licence: string
}

/**
 * Fige le référentiel et les facteurs réellement utilisés à la demande d'attestation.
 * Un bilan validé ne doit plus changer parce qu'une base publie une nouvelle version.
 */
export async function freezeReference(assessmentId: number, userId: number | null): Promise<void> {
  const reference = await getReference(assessmentId)
  if (reference.frozenAt) return

  const factors = await getFactorMap()
  const rows = (await query(
    'SELECT DISTINCT emission_factor_id FROM emission_entries WHERE assessment_id = $1 AND emission_factor_id IS NOT NULL',
    [assessmentId],
  )).rows
  const entries: SnapshotEntry[] = rows
    .map(r => factors.get(String(r.emission_factor_id)))
    .filter((f): f is NonNullable<typeof f> => !!f)
    .map(f => ({
      factorId: f.id,
      name: f.nameFr,
      source: f.source,
      sourceFamily: sourceOf(f.source),
      sourceYear: f.sourceYear,
      reference: f.sourceRef,
      region: f.region,
      unit: f.unit,
      value: f.factorTotal,
      licence: f.licence,
    }))

  const snapshot = {
    settings: reference.settings,
    gwp: reference.settings.gwp,
    capturedAt: new Date().toISOString(),
    entries,
  }

  await query(
    `INSERT INTO assessment_factor_settings
       (assessment_id, profile, principal_source, overrides, gwp, snapshot, frozen_at, updated_by, updated_at)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6::jsonb, NOW(), $7, NOW())
     ON CONFLICT (assessment_id) DO UPDATE SET
       profile = COALESCE(assessment_factor_settings.profile, EXCLUDED.profile),
       snapshot = EXCLUDED.snapshot,
       frozen_at = COALESCE(assessment_factor_settings.frozen_at, NOW()),
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()`,
    [
      assessmentId, reference.settings.profile, reference.settings.principal,
      JSON.stringify(reference.settings.overrides), reference.settings.gwp,
      JSON.stringify(snapshot), userId,
    ],
  )
}
