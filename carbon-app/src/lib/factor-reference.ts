// Référentiel de facteurs d'émission d'un bilan : sources, domaines, profils, PRG,
// règle de repli et propositions d'alignement. Module pur (aucun accès DB) : partagé
// par l'écran de saisie, les API et les documents PDF.

export type FactorSourceKey = 'ADEME' | 'DEFRA' | 'GIEC' | 'EMBER' | 'OMI' | 'IEA' | 'AR5' | 'OTHER'
export type GwpKey = 'AR5' | 'AR6'
export type ProfileKey = 'ademe' | 'gabon' | 'custom'

export type DomainKey =
  | 'electricity' | 'fuels' | 'maritime' | 'refrigerants' | 'freight'
  | 'travel' | 'agriculture' | 'inputs' | 'capital'

export interface FactorReferenceSettings {
  profile: ProfileKey
  /** Référentiel principal, utilisé pour tout domaine sans surcharge */
  principal: FactorSourceKey
  /** Surcharges par domaine (électricité, maritime, réfrigérants…) */
  overrides: Partial<Record<DomainKey, FactorSourceKey>>
  /** Table de PRG : une seule pour tout le bilan */
  gwp: GwpKey
}

export interface SourceMeta {
  key: FactorSourceKey
  label: string
  short: string
  year: string
  scope: string
  /** Ce que la source couvre réellement dans la bibliothèque */
  covers: string
  strengths: string
  limits: string
  useFor: string
  caution: string
  /** Ne peut pas servir de référentiel principal (couverture trop étroite) */
  overrideOnly?: boolean
}

/* ============================================================
   SOURCES — l'essentiel est d'expliquer ce que chacune couvre,
   et surtout ce qu'elle ne couvre pas.
   ============================================================ */
export const SOURCES: Record<FactorSourceKey, SourceMeta> = {
  ADEME: {
    key: 'ADEME', label: 'Base Carbone ADEME', short: 'ADEME', year: '2023-2024',
    scope: 'France · Europe',
    covers: 'Énergie, carburants, intrants, immobilisations, déchets, transports.',
    strengths: 'Catalogue très large, facteurs détaillés et documentés, référence du Bilan Carbone®.',
    limits: 'Beaucoup de facteurs « France métropolitaine » : le mix électrique français ne vaut pas pour le Gabon.',
    useFor: 'Carburants, intrants, immobilisations, déchets.',
    caution: 'Vérifier la géographie du facteur avant de l’utiliser pour un site gabonais.',
  },
  DEFRA: {
    key: 'DEFRA', label: 'DEFRA 2024', short: 'DEFRA', year: '2024',
    scope: 'Royaume-Uni · international',
    covers: 'Transport, fret, déplacements, réfrigérants, matériaux.',
    strengths: 'Très bon pour le fret et les déplacements, mise à jour annuelle.',
    limits: 'Référentiel britannique, mix électrique et usages UK-centric.',
    useFor: 'Fret aérien, routier et ferroviaire, déplacements, fluides frigorigènes.',
    caution: 'Ne pas utiliser son facteur électricité pour le Gabon.',
  },
  GIEC: {
    key: 'GIEC', label: 'GIEC 2006 (IPCC)', short: 'GIEC', year: '2006',
    scope: 'Monde',
    covers: 'Agriculture, effluents, torchage, procédés industriels, déchets.',
    strengths: 'Couvre tout par défaut, indispensable pour l’agriculture, les déchets et les procédés.',
    limits: 'Facteurs mondiaux, peu précis pour un site donné.',
    useFor: 'Agriculture, effluents, torchage, procédés, déchets.',
    caution: 'Ne pas l’utiliser pour l’électricité si un facteur pays existe.',
  },
  EMBER: {
    key: 'EMBER', label: 'Ember 2024', short: 'Ember', year: '2024',
    scope: 'Électricité par pays',
    covers: 'Intensité carbone du réseau électrique, cycle de vie (amont inclus).',
    strengths: 'Facteur réseau Gabon 0,523 kgCO₂e/kWh, cohérent avec le contexte local.',
    limits: 'Électricité uniquement : inutile pour le diesel, le fret ou les déchets.',
    useFor: 'Achats d’électricité du réseau.',
    caution: 'Choisir le facteur du pays du site.',
    overrideOnly: true,
  },
  OMI: {
    key: 'OMI', label: 'OMI 2018', short: 'OMI', year: '2018',
    scope: 'Maritime international',
    covers: 'Soutes maritimes : HFO, VLSFO, MGO/MDO.',
    strengths: 'Référence du transport maritime international.',
    limits: 'Maritime uniquement, exprimé à la tonne de carburant.',
    useFor: 'Fiouls marins et soutes.',
    caution: 'Ne couvre ni le fret routier ni le fret aérien.',
    overrideOnly: true,
  },
  IEA: {
    key: 'IEA', label: 'IEA / eGRID', short: 'IEA', year: '2021-2022',
    scope: 'Électricité par pays',
    covers: 'Mix électrique de secours quand Ember ne couvre pas le pays.',
    strengths: 'Complète Ember pour certains pays.',
    limits: 'Électricité uniquement ; millésimes variables selon les pays.',
    useFor: 'Repli électricité.',
    caution: 'Préférer Ember quand le pays est couvert.',
    overrideOnly: true,
  },
  AR5: {
    key: 'AR5', label: 'PRG GIEC AR5', short: 'AR5', year: '2014',
    scope: 'Table de conversion',
    covers: 'Conversion du CH₄ et du N₂O en CO₂e (réfrigérants et facteurs AR5).',
    strengths: 'Cohérent avec les facteurs AR5 déjà présents dans la bibliothèque.',
    limits: 'Ce n’est pas une source de facteurs : c’est la table de conversion.',
    useFor: 'Réfrigérants et gaz fluorés.',
    caution: 'Un seul PRG pour tout le bilan, jamais un mélange AR5 / AR6.',
    overrideOnly: true,
  },
  OTHER: {
    key: 'OTHER', label: 'Autre source', short: 'Autre', year: '',
    scope: 'Variable',
    covers: 'Facteurs importés par l’administration ou saisis localement.',
    strengths: 'Permet d’intégrer une facture, une analyse de gaz ou une donnée locale justifiée.',
    limits: 'Pas de règle de repli automatique : la provenance doit être documentée.',
    useFor: 'Facteurs locaux justifiés.',
    caution: 'Joindre le justificatif (facture SEEG, analyse de gaz, étude).',
  },
}

/** Sources proposées comme référentiel principal (couverture large) */
export const PRINCIPAL_SOURCES: FactorSourceKey[] = ['ADEME', 'DEFRA', 'GIEC']
/** Sources proposées en surcharge de domaine */
export const DOMAIN_SOURCES: FactorSourceKey[] = ['ADEME', 'DEFRA', 'GIEC', 'EMBER', 'OMI', 'IEA', 'AR5']

/* ============================================================
   DOMAINES — chaque domaine rassemble des sous-catégories de la
   bibliothèque et porte une source recommandée.
   ============================================================ */
export interface DomainMeta {
  key: DomainKey
  label: string
  description: string
  subcategories: string[]
  /** Source recommandée dans le profil Gabon */
  gabon: FactorSourceKey
  /** Source par défaut du profil ADEME */
  ademe: FactorSourceKey
  /** Sources de repli, dans l'ordre, quand la source prévue ne couvre pas une sous-catégorie */
  fallbacks: FactorSourceKey[]
}

export const DOMAINS: DomainMeta[] = [
  {
    key: 'electricity', label: 'Électricité', description: 'Achats d’électricité, vapeur et froid',
    subcategories: ['electricity', 'steam', 'cooling'], gabon: 'EMBER', ademe: 'ADEME',
    fallbacks: ['ADEME'],
  },
  {
    key: 'fuels', label: 'Combustibles et carburants', description: 'Sources fixes, mobiles et organiques',
    subcategories: ['fuels_stationary', 'fuels_mobile', 'fuels_organic'], gabon: 'ADEME', ademe: 'ADEME',
    fallbacks: ['ADEME'],
  },
  {
    key: 'maritime', label: 'Maritime', description: 'Soutes et fret maritime ou fluvial',
    subcategories: ['marine_fuels', 'maritime', 'river'], gabon: 'OMI', ademe: 'ADEME',
    fallbacks: ['DEFRA', 'ADEME'],
  },
  {
    key: 'refrigerants', label: 'Fluides frigorigènes', description: 'Fuites de climatisation et de réfrigération',
    subcategories: ['refrigerants'], gabon: 'AR5', ademe: 'AR5',
    fallbacks: ['ADEME'],
  },
  {
    key: 'freight', label: 'Fret hors maritime', description: 'Fret routier, aérien et ferroviaire',
    subcategories: ['road', 'air', 'rail'], gabon: 'DEFRA', ademe: 'ADEME',
    fallbacks: ['ADEME'],
  },
  {
    key: 'travel', label: 'Déplacements', description: 'Déplacements de personnes',
    subcategories: ['car', 'bus', 'train', 'metro', 'ferry', 'plane'], gabon: 'DEFRA', ademe: 'ADEME',
    fallbacks: ['ADEME'],
  },
  {
    key: 'agriculture', label: 'Agriculture, déchets et procédés', description: 'Effluents, torchage, procédés, déchets',
    subcategories: ['agriculture', 'effluents_biogas', 'flaring_venting', 'process', 'building', 'mineral', 'organic', 'plastic', 'household', 'dangerous', 'water'],
    gabon: 'GIEC', ademe: 'ADEME',
    fallbacks: ['DEFRA', 'ADEME'],
  },
  {
    key: 'inputs', label: 'Intrants et achats', description: 'Matières premières et achats',
    subcategories: ['metals', 'plastics', 'glass', 'paper', 'construction', 'utilities', 'food', 'tyres', 'textiles', 'lubricants'],
    gabon: 'ADEME', ademe: 'ADEME',
    fallbacks: ['DEFRA'],
  },
  {
    key: 'capital', label: 'Immobilisations', description: 'Bâtiments, véhicules, informatique, mobilier',
    subcategories: ['buildings', 'vehicles', 'it', 'furniture'], gabon: 'ADEME', ademe: 'ADEME',
    fallbacks: ['ADEME'],
  },
]

export const DOMAIN_BY_KEY: Record<DomainKey, DomainMeta> =
  Object.fromEntries(DOMAINS.map(d => [d.key, d])) as Record<DomainKey, DomainMeta>

const SUB_TO_DOMAIN: Record<string, DomainKey> = Object.fromEntries(
  DOMAINS.flatMap(d => d.subcategories.map(s => [s, d.key])),
)

export const domainOfSubcategory = (subcategory: string): DomainKey | null =>
  SUB_TO_DOMAIN[subcategory] ?? null

/* ============================================================
   PROFILS — prêts à l'emploi : l'entreprise n'a pas à comprendre
   le modèle pour produire un bilan cohérent au Gabon.
   ============================================================ */
export interface ProfileMeta {
  key: ProfileKey
  label: string
  description: string
  settings: Omit<FactorReferenceSettings, 'gwp'>
  recommended?: boolean
}

export const PROFILES: Record<ProfileKey, ProfileMeta> = {
  ademe: {
    key: 'ademe', label: 'ADEME', description: 'Référentiel principal ADEME, sans adaptation géographique.',
    settings: {
      profile: 'ademe', principal: 'ADEME',
      overrides: { refrigerants: 'AR5' },
    },
  },
  gabon: {
    key: 'gabon', label: 'Profil Gabon', description: 'Électricité Ember Gabon, maritime OMI, fret et déplacements DEFRA, agriculture GIEC.', recommended: true,
    settings: {
      profile: 'gabon', principal: 'ADEME',
      overrides: {
        electricity: 'EMBER', fuels: 'ADEME', maritime: 'OMI', refrigerants: 'AR5',
        freight: 'DEFRA', travel: 'DEFRA', agriculture: 'GIEC', inputs: 'ADEME', capital: 'ADEME',
      },
    },
  },
  custom: {
    key: 'custom', label: 'Personnalisé', description: 'Choisir la source domaine par domaine.',
    settings: { profile: 'custom', principal: 'ADEME', overrides: {} },
  },
}

export const DEFAULT_SETTINGS: FactorReferenceSettings = {
  profile: 'gabon',
  principal: PROFILES.gabon.settings.principal,
  overrides: { ...PROFILES.gabon.settings.overrides },
  gwp: 'AR5',
}

export const GWP_META: Record<GwpKey, { label: string; description: string }> = {
  AR5: { label: 'AR5 (2014)', description: 'Valeurs cohérentes avec les facteurs AR5 de la bibliothèque. Recommandé.' },
  AR6: { label: 'AR6 (2021)', description: 'Valeurs révisées. À réserver aux bilans dont les facteurs ont été validés en AR6.' },
}

/* ============================================================
   CLASSIFICATION DES SOURCES
   L'ordre des tests compte : « OMI 2018 / GIEC 2006 » doit être
   classé OMI, « IPCC AR5 » doit être classé AR5 avant GIEC.
   ============================================================ */
const SOURCE_TESTS: [FactorSourceKey, RegExp][] = [
  ['OMI', /OMI/i],
  ['EMBER', /Ember/i],
  ['DEFRA', /DEFRA/i],
  ['AR5', /AR5/i],
  ['GIEC', /GIEC|IPCC/i],
  ['ADEME', /ADEME/i],
  ['IEA', /\bIEA\b|eGRID|Eskom/i],
]

export function sourceOf(source: string | null | undefined): FactorSourceKey {
  const s = source ?? ''
  for (const [key, re] of SOURCE_TESTS) if (re.test(s)) return key
  return 'OTHER'
}

export const sourceShort = (key: FactorSourceKey) => SOURCES[key].short
export const isSourceKey = (v: unknown): v is FactorSourceKey =>
  typeof v === 'string' && v in SOURCES && v !== 'OTHER'

/* ============================================================
   RÉSOLUTION DU RÉFÉRENTIEL
   ============================================================ */
export function resolveSettings(input: unknown): FactorReferenceSettings {
  const raw = (input && typeof input === 'object' ? input : {}) as Partial<FactorReferenceSettings>
  // Gabon is the default profile: it adapts electricity, maritime, freight and agriculture to local sources.
  const profile: ProfileKey = raw.profile === 'ademe' || raw.profile === 'custom' ? raw.profile : 'gabon'
  const base = PROFILES[profile].settings
  const principal = PRINCIPAL_SOURCES.includes(raw.principal as FactorSourceKey)
    ? (raw.principal as FactorSourceKey) : base.principal
  const overrides: Partial<Record<DomainKey, FactorSourceKey>> = {}
  const source = raw.overrides && typeof raw.overrides === 'object' ? raw.overrides : {}
  for (const d of DOMAINS) {
    const v = (source as Record<string, unknown>)[d.key]
    if (isSourceKey(v) && v !== 'OTHER') overrides[d.key] = v
  }
  return { profile, principal, overrides, gwp: raw.gwp === 'AR6' ? 'AR6' : 'AR5' }
}

export function settingsOfProfile(profile: ProfileKey, gwp: GwpKey = 'AR5'): FactorReferenceSettings {
  const p = PROFILES[profile].settings
  return { ...p, overrides: { ...p.overrides }, gwp }
}

/** Source retenue pour un domaine : surcharge, sinon référentiel principal */
export function preferredSource(settings: FactorReferenceSettings, domain: DomainKey): FactorSourceKey {
  return settings.overrides[domain] ?? settings.principal
}

export type SourceCoverage = Map<string, Set<FactorSourceKey>>

/** Sources réellement disponibles par sous-catégorie (facteurs actifs uniquement). */
export function sourceCoverage(factors: { subcategory: string; source: string; status?: string }[]): SourceCoverage {
  const map: SourceCoverage = new Map()
  for (const f of factors) {
    if (f.status === 'retired') continue
    const key = sourceOf(f.source)
    const set = map.get(f.subcategory) ?? new Set<FactorSourceKey>()
    set.add(key)
    map.set(f.subcategory, set)
  }
  return map
}

/**
 * Source réellement attendue pour une sous-catégorie : celle prévue par le domaine,
 * ou la première source de repli du domaine qui couvre cette sous-catégorie.
 * Sans cela, un profil annoncerait « aucun équivalent » alors qu'une autre source couvre le poste
 * (vapeur non couverte par Ember, fret maritime non couvert par OMI, déchets non couverts par le GIEC…).
 */
export function expectedSource(
  settings: FactorReferenceSettings,
  domain: DomainKey,
  subcategory: string,
  coverage?: SourceCoverage,
): FactorSourceKey {
  const primary = preferredSource(settings, domain)
  if (!coverage) return primary
  const available = coverage.get(subcategory)
  if (!available || available.has(primary)) return primary
  for (const fallback of DOMAIN_BY_KEY[domain].fallbacks) {
    if (available.has(fallback)) return fallback
  }
  return primary
}

/** Source recommandée par le profil Gabon / ADEME, pour l'aide à la décision */
export function recommendedSource(profile: ProfileKey, domain: DomainKey): FactorSourceKey {
  return DOMAIN_BY_KEY[domain][profile === 'gabon' ? 'gabon' : 'ademe']
}

/** Une ligne est-elle couverte par le référentiel, ou en repli ? */
export function referenceStatus(
  settings: FactorReferenceSettings,
  subcategory: string,
  source: string,
) {
  const domain = domainOfSubcategory(subcategory)
  const actual = sourceOf(source)
  if (!domain) return { domain: null, preferred: null, actual, ok: true }
  const preferred = preferredSource(settings, domain)
  return { domain, preferred, actual, ok: actual === preferred }
}

/* ============================================================
   GÉOGRAPHIE — signaler un facteur « France » utilisé au Gabon
   ============================================================ */
const EUROPE_REGIONS = /France|Royaume-Uni|Europe|Union européenne|Allemagne|Belgique|Espagne|Italie|Pays-Bas|Portugal|Suisse|Suède|Norvège|Danemark|Irlande|Autriche|Pologne/i
const GABON_REGIONS = /Gabon/i

/** true quand un facteur régional ne correspond pas au pays du site */
export function geographyMismatch(region: string | null | undefined, country: string | null | undefined): boolean {
  const r = region ?? '', c = country ?? ''
  if (!r || !c) return false
  if (GABON_REGIONS.test(c) && EUROPE_REGIONS.test(r) && !GABON_REGIONS.test(r)) return true
  if (EUROPE_REGIONS.test(c) && GABON_REGIONS.test(r)) return true
  return false
}

export function geographyLabel(region: string | null | undefined, country: string | null | undefined): string {
  return geographyMismatch(region, country)
    ? `Géographie à vérifier : ${region || 'région inconnue'} pour un site en ${country}`
    : ''
}

/* ============================================================
   COUVERTURE — ce que le référentiel couvre réellement
   ============================================================ */
export interface Coverage {
  domain: DomainKey
  preferred: FactorSourceKey
  /** kgCO₂e du bilan dans ce domaine */
  totalKg: number
  /** kgCO₂e issus de la source retenue */
  coveredKg: number
  /** nombre de lignes concernées / en repli */
  lines: number
  fallbackLines: number
  /** part couverte, 0-1 (0 si domaine vide) */
  ratio: number
}

interface UsageFactor {
  subcategory: string
  source: string
  factorTotal: number
}

/** qty : facteur → kgCO₂e déjà calculés */
export function coverageOf(
  settings: FactorReferenceSettings,
  factorsById: Map<string, UsageFactor>,
  kgByFactor: Map<string, number>,
  coverage?: SourceCoverage,
): { byDomain: Coverage[]; totalKg: number; coveredKg: number; fallbackKg: number; fallbackLines: number; lines: number; ratio: number } {
  const byDomain = new Map<DomainKey, Coverage>()
  for (const d of DOMAINS) {
    byDomain.set(d.key, { domain: d.key, preferred: preferredSource(settings, d.key), totalKg: 0, coveredKg: 0, lines: 0, fallbackLines: 0, ratio: 0 })
  }
  let totalKg = 0, coveredKg = 0, lines = 0, fallbackLines = 0
  for (const [fid, kg] of kgByFactor) {
    const f = factorsById.get(fid)
    if (!f || !(kg > 0)) continue
    const domain = domainOfSubcategory(f.subcategory)
    if (!domain) continue
    const c = byDomain.get(domain)!
    const ok = sourceOf(f.source) === expectedSource(settings, domain, f.subcategory, coverage)
    c.totalKg += kg; c.lines += 1
    totalKg += kg; lines += 1
    if (ok) { c.coveredKg += kg; coveredKg += kg }
    else { c.fallbackLines += 1; fallbackLines += 1 }
  }
  for (const c of byDomain.values()) c.ratio = c.totalKg > 0 ? c.coveredKg / c.totalKg : 0
  return {
    byDomain: [...byDomain.values()],
    totalKg, coveredKg, fallbackKg: totalKg - coveredKg,
    lines, fallbackLines,
    ratio: totalKg > 0 ? coveredKg / totalKg : 0,
  }
}

/** Une sous-catégorie est-elle pourvue par une source ? (couverture de la bibliothèque) */
export function libraryCoverage(
  factors: { subcategory: string; source: string; status?: string }[],
  domain: DomainKey,
  source: FactorSourceKey,
) {
  const usable = factors.filter(f => f.status !== 'retired' && domainOfSubcategory(f.subcategory) === domain)
  const covered = usable.filter(f => sourceOf(f.source) === source)
  const subcategories = new Set(usable.map(f => f.subcategory))
  const coveredSubs = new Set(covered.map(f => f.subcategory))
  return { total: subcategories.size, covered: coveredSubs.size, factors: covered.length }
}

/* ============================================================
   ALIGNEMENT — proposer le facteur équivalent dans la source visée
   ============================================================ */
const norm = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const STOP = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'un', 'une', 'et', 'en', 'par', 'pour', 'sur', 'au', 'aux', 'a', 'd', 'l'])

function tokens(s: string): Set<string> {
  return new Set(norm(s).split(' ').filter(w => w.length > 2 && !STOP.has(w)))
}
function overlap(a: Set<string>, b: Set<string>): number {
  let n = 0
  for (const w of a) if (b.has(w)) n++
  return n
}

export interface SwapCandidate {
  id: string
  nameFr: string
  name: string
  subcategory: string
  source: string
  region: string
  unit: string
  factorTotal: number
  isRecommended?: boolean
}

export interface ProposedSwap {
  fromId: string
  fromName: string
  fromSource: string
  toId: string | null
  toName: string | null
  toSource: string | null
  status: 'aligned' | 'no_equivalent'
  /** Domaine du poste : détermine la source cible du référentiel */
  domain?: DomainKey
  /** kgCO₂e avant / après pour ce poste */
  beforeKg: number
  afterKg: number
}

/**
 * Meilleur facteur de la source visée pour remplacer `current`.
 * Contraintes : même sous-catégorie, même unité, facteur actif. Pour l'électricité,
 * la région du site est privilégiée. Score : recommandé + proximité du libellé.
 */
export function proposeSwap(
  current: SwapCandidate,
  candidates: SwapCandidate[],
  target: FactorSourceKey,
  country?: string | null,
): SwapCandidate | null {
  const list = candidates.filter(c =>
    c.id !== current.id &&
    c.unit === current.unit &&
    // Same subcategory is mandatory: same unit is not enough (steam ≠ grid electricity, lubricants ≠ coke).
    c.subcategory === current.subcategory &&
    sourceOf(c.source) === target,
  )
  if (!list.length) return null
  const ct = tokens(`${current.nameFr} ${current.name}`)
  const scored = list.map(c => {
    let score = overlap(ct, tokens(`${c.nameFr} ${c.name}`)) * 10
    if (c.isRecommended) score += 3
    if (country && norm(c.region).includes(norm(country))) score += 8
    if (norm(c.region).includes('gabon') && country && /gabon/i.test(country)) score += 4
    // À défaut de correspondance de nom, préférer le facteur le plus proche en valeur
    const rel = Math.abs(c.factorTotal - current.factorTotal) / Math.max(current.factorTotal, 1)
    score -= Math.min(rel, 2)
    return { c, score }
  })
  scored.sort((a, b) => b.score - a.score)
  // Same subcategory + same unit is already a valid equivalence: keep the best-scored
  // candidate even when names do not overlap (e.g. "Déchets plastique" → "Plastiques — décharge").
  return scored[0]?.c ?? null
}

/* ============================================================
   AFFICHAGE
   ============================================================ */
export function profileLabel(profile: ProfileKey): string {
  return PROFILES[profile].label
}

export function referenceSummary(settings: FactorReferenceSettings): string {
  if (settings.profile === 'custom') return `Personnalisé (${sourceShort(settings.principal)}) · PRG ${settings.gwp}`
  const label = PROFILES[settings.profile].label
  return `${label}${isCustomized(settings) ? ' · personnalisé' : ''} · PRG ${settings.gwp}`
}

/**
 * Le profil est un point de départ : les sources par domaine peuvent s'en écarter sans quitter le profil.
 * True dès qu'un réglage diffère du préréglage (principal ou un domaine).
 */
export function isCustomized(settings: FactorReferenceSettings): boolean {
  if (settings.profile === 'custom') return false
  const base = PROFILES[settings.profile].settings
  if (settings.principal !== base.principal) return true
  const keys = new Set<DomainKey>([
    ...(Object.keys(base.overrides) as DomainKey[]),
    ...(Object.keys(settings.overrides) as DomainKey[]),
  ])
  for (const key of keys) {
    if ((settings.overrides[key] ?? null) !== (base.overrides[key] ?? null)) return true
  }
  return false
}

/** Domaines dont la source diffère du référentiel principal (pour le récapitulatif) */
export function overriddenDomains(settings: FactorReferenceSettings): DomainMeta[] {
  return DOMAINS.filter(d => settings.overrides[d.key] && settings.overrides[d.key] !== settings.principal)
}
