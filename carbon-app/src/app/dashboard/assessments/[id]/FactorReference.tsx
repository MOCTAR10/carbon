'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle, ArrowRight, BookOpen, Building2, Calculator, Check, Fuel, Info, Lock,
  Package, RotateCw, Ship, Snowflake, Sparkles, Sprout, Truck, Users, Zap,
} from 'lucide-react'
import { cn, fmtCO2, plural, type CO2Unit } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Select } from '@/components/ui/select'
import type { LibraryFactor } from '@/lib/factor-library'
import {
  DOMAINS, DOMAIN_BY_KEY, DOMAIN_SOURCES, GWP_META, PRINCIPAL_SOURCES, PROFILES, SOURCES,
  domainOfSubcategory, expectedSource, geographyMismatch, isSourceKey, libraryCoverage,
  preferredSource, referenceSummary, sourceOf, sourceShort, isCustomized, settingsOfProfile,
  type Coverage, type DomainKey, type FactorReferenceSettings, type FactorSourceKey, type SourceCoverage,
  type GwpKey, type ProposedSwap, type ProfileKey,
} from '@/lib/factor-reference'

export type RefTab = 'model' | 'domains' | 'sources' | 'gwp'

/** Drapeau du Gabon — identifie le profil par défaut sans dépendre d'un emoji. */
export function GabonFlag({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 30 20" className={className} role="img" aria-label="Profil Gabon">
      <defs>
        <clipPath id="gabon-flag-clip">
          <rect width="30" height="20" rx="2.5" />
        </clipPath>
      </defs>
      <g clipPath="url(#gabon-flag-clip)">
        <rect width="30" height="20" fill="#009E60" />
        <rect y="6.67" width="30" height="6.66" fill="#FCD116" />
        <rect y="13.33" width="30" height="6.67" fill="#3A75C4" />
      </g>
    </svg>
  )
}

/* ============================================================
   BADGE DE LIGNE — repli visible, jamais silencieux
   ============================================================ */
export function referenceBadge(
  factor: { subcategory: string; source: string; region: string },
  settings: FactorReferenceSettings,
  country: string | null,
  saved: boolean,
  coverage?: SourceCoverage,
): { tone: 'forest' | 'amber' | 'sky' | 'neutral'; label: string; title: string } | null {
  const domain = domainOfSubcategory(factor.subcategory)
  const primary = domain ? preferredSource(settings, domain) : null
  const expected = domain ? expectedSource(settings, domain, factor.subcategory, coverage) : null
  const actual = sourceOf(factor.source)
  const geo = geographyMismatch(factor.region, country)
  if (geo) {
    return {
      tone: 'amber', label: 'Géographie à vérifier',
      title: `Ce facteur est régionalisé « ${factor.region || 'inconnue'} » alors que le site est en ${country}.`,
    }
  }
  if (domain && expected && actual !== expected) {
    return {
      tone: 'amber', label: 'Autre source',
      title: `Source secondaire : ${SOURCES[actual].label} au lieu de ${SOURCES[expected].label} pour « ${DOMAIN_BY_KEY[domain].label} ».`,
    }
  }
  if (saved && domain && expected) {
    // The planned source may not cover this subcategory: the fallback is legitimate but must be visible.
    if (primary && expected !== primary) {
      return {
        tone: 'sky', label: 'Source de repli',
        title: `${SOURCES[primary].label} ne couvre pas « ${DOMAIN_BY_KEY[domain].label} » pour ce poste : repli sur ${SOURCES[expected].label}.`,
      }
    }
    return {
      tone: 'forest', label: 'Référentiel',
      title: `Couvert par ${SOURCES[actual].label} pour « ${DOMAIN_BY_KEY[domain].label} ».`,
    }
  }
  return null
}

/* ============================================================
   CARTE DE SYNTHÈSE
   ============================================================ */

export function FactorReferenceCard({
  settings, saved, frozenAt, coverage, mismatchCount, proposals, locked, country, onOpen, onAlign,
}: {
  settings: FactorReferenceSettings
  saved: boolean
  frozenAt: string | null
  coverage: { byDomain: Coverage[]; totalKg: number; coveredKg: number; fallbackKg: number; fallbackLines: number; lines: number; ratio: number }
  mismatchCount: number
  proposals: ProposedSwap[]
  locked: boolean
  country: string | null
  onOpen: (tab: RefTab, highlightDomains?: DomainKey[]) => void
  onAlign: () => void
}) {
  const pct = Math.round(coverage.ratio * 100)
  const alignable = proposals.filter(p => p.toId).length
  // All explicitly configured domains, even those set back to the principal source:
  // a source must never silently vanish from the summary after an update.
  // Preset entries that still equal the principal are hidden — they describe nothing.
  const preset = settings.profile === 'custom' ? undefined : PROFILES[settings.profile].settings.overrides
  const domainSources = DOMAINS
    .filter(d => {
      const value = settings.overrides[d.key]
      if (!value) return false
      return value !== settings.principal || preset?.[d.key] !== value
    })
    .sort((a, b) => Number(settings.overrides[a.key] === settings.principal) - Number(settings.overrides[b.key] === settings.principal))
  const noData = coverage.totalKg === 0

  return (
    <Card className="overflow-hidden border-ivory-300/90">
      <div className="px-5 py-4 sm:px-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-600">Référentiel de facteurs</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {settings.profile === 'gabon' && (
                <GabonFlag className="h-4 w-6 flex-shrink-0 rounded-[3px] shadow-soft ring-1 ring-black/10" />
              )}
              <h2 className="font-display text-xl text-forest-900">{referenceSummary(settings)}</h2>
              {frozenAt && <Badge tone="gold"><Lock className="size-3" /> Figé</Badge>}
              {!saved && <Badge tone="amber">À configurer</Badge>}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-ink-400">
              La source qui convertit vos litres, kWh et kilomètres en émissions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" className="h-8 px-2.5 text-ink-600" onClick={() => onOpen('sources')}>
              <BookOpen className="size-4" /> Comprendre
            </Button>
            <Button variant={saved ? 'outline' : 'primary'} size="sm" className="h-8" onClick={() => onOpen('model')} disabled={locked}>
              <Calculator className="size-4" /> {saved ? 'Modifier' : 'Configurer'}
            </Button>
          </div>
        </div>

        {/* Coverage — one bar, one sentence */}
        <div className="mt-3 flex items-center gap-3">
          <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-ivory-200">
            <div
              className={cn('h-full rounded-full transition-all', pct >= 80 ? 'bg-forest-600' : pct >= 50 ? 'bg-gold-500' : 'bg-amber-500')}
              style={{ width: `${Math.max(noData ? 0 : 4, pct)}%` }}
            />
          </div>
          <span className="text-xs font-semibold tabular-nums text-forest-900">{noData ? '–' : `${pct} %`}</span>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-ink-500">
          {noData
            ? 'Aucune donnée saisie pour l’instant.'
            : pct >= 100
              ? 'Toutes vos émissions sont conformes au référentiel.'
              : `${fmtCO2(coverage.coveredKg, 't').value} t sur ${fmtCO2(coverage.totalKg, 't').value} tCO₂e conformes au référentiel.`}
        </p>

        {/* Every domain explicitly configured — a source set back to the principal must stay visible */}
        {domainSources.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-ink-400">Sources par domaine</span>
            {domainSources.map(d => {
              const atDefault = settings.overrides[d.key] === settings.principal
              return (
                <span
                  key={d.key}
                  title={atDefault ? `Source principale (${sourceShort(settings.principal)})` : undefined}
                  className={cn(
                    'rounded-md border border-ivory-200 px-1.5 py-0.5 text-[10.5px]',
                    atDefault ? 'bg-ivory-50 text-ink-400' : 'bg-white text-ink-500',
                  )}
                >
                  {d.label} <strong className={cn('font-semibold', atDefault ? 'text-ink-600' : 'text-forest-900')}>{sourceShort(settings.overrides[d.key]!)}</strong>
                </span>
              )
            })}
          </div>
        )}

        {/* What is left to do — plain language, one action */}
        {alignable > 0 ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-forest-200/70 bg-forest-50/70 px-3.5 py-2.5">
            <p className="min-w-0 text-[12px] leading-snug text-forest-900">
              <strong className="font-semibold">{coverage.fallbackLines} lignes</strong> n’utilisent pas la source prévue par le référentiel ;{' '}
              <strong className="font-semibold">{alignable}</strong> {alignable > 1 ? 'peuvent être recalculées' : 'peut être recalculée'} sans changer vos quantités (litres, kWh, km…).
            </p>
            <Button variant="gold" size="sm" className="h-8 flex-shrink-0" onClick={onAlign} disabled={locked}>
              <RotateCw className="size-4" /> Recalculer {alignable}
            </Button>
          </div>
        ) : coverage.fallbackLines > 0 ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5">
            <p className="min-w-0 text-[12px] leading-snug text-amber-900">
              <strong className="font-semibold">{coverage.fallbackLines} lignes</strong> restent sur une autre source :
              aucun facteur équivalent n’existe dans la source prévue (même unité et même type d’émission).
              Elles sont conservées telles quelles.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="h-8 flex-shrink-0"
              onClick={() => onOpen('domains', Array.from(new Set(proposals.filter(p => !p.toId && p.domain).map(p => p.domain!))))}
              disabled={locked}
            >
              Changer de source
            </Button>
          </div>
        ) : (
          <p className="mt-3 flex items-center gap-1.5 text-[12px] text-forest-800">
            <Check className="size-4 flex-shrink-0 text-forest-600" /> Toutes vos lignes suivent le référentiel.
          </p>
        )}

        {/* Geography — only when there is something to check */}
        {mismatchCount > 0 && (
          <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-500">
            <Info className="mt-0.5 size-3.5 flex-shrink-0 text-amber-600" />
            <span>
              {mismatchCount} facteurs viennent d’une zone différente du pays du site{country ? ` (${country})` : ''}.
              Ce n’est pas une erreur : la bibliothèque contient peu de facteurs locaux.
              Gardez-les et justifiez ce choix pour l’expert.
            </span>
          </p>
        )}

        {locked && (
          <p className="mt-2 flex items-center gap-1.5 text-[10.5px] text-ink-400">
            <Lock className="size-3 flex-shrink-0" />
            Bilan verrouillé pendant la demande d’attestation : le référentiel ne peut plus être modifié.
          </p>
        )}
      </div>
    </Card>
  )
}

/* ============================================================
   BOÎTE DE CONFIGURATION
   ============================================================ */
const TAB_LABELS: { key: RefTab; label: string }[] = [
  { key: 'model', label: 'Modèles' },
  { key: 'domains', label: 'Par domaine' },
  { key: 'sources', label: 'Comprendre les sources' },
  { key: 'gwp', label: 'PRG' },
]

export function FactorReferenceDialog({
  open, onOpenChange, initialTab, settings, saved, frozenAt, library, country, highlightDomains = [], onSave,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  initialTab: RefTab
  settings: FactorReferenceSettings
  saved: boolean
  frozenAt: string | null
  library: LibraryFactor[]
  country: string | null
  /** Domains carrying lines without an equivalent — highlighted when opened from "Changer de source" */
  highlightDomains?: DomainKey[]
  onSave: (next: FactorReferenceSettings) => Promise<boolean>
}) {
  const [tab, setTab] = useState<RefTab>(initialTab)
  const [draft, setDraft] = useState<FactorReferenceSettings>(settings)
  const [saving, setSaving] = useState(false)

  // A profile is only applied when the user saves: flag pending changes so the button is not missed.
  const settingsKey = (s: FactorReferenceSettings) =>
    JSON.stringify([s.profile, s.principal, s.gwp, Object.entries(s.overrides).sort(([a], [b]) => a.localeCompare(b))])
  const draftDirty = settingsKey(draft) !== settingsKey(settings)

  useEffect(() => {
    if (open) { setDraft(settings); setTab(initialTab) }
  }, [open, settings, initialTab])

  const setProfile = (key: ProfileKey) => {
    if (key === 'custom') {
      // Keep the current domain choices: "Personnalisé" is a starting point, not a reset.
      setDraft(prev => ({ ...prev, profile: 'custom' }))
    } else {
      const p = PROFILES[key]
      setDraft(prev => ({ ...prev, profile: key, principal: p.settings.principal, overrides: { ...p.settings.overrides } }))
    }
  }
  const setPrincipal = (v: string) => {
    if (!isSourceKey(v)) return
    // Keep the profile: only the source applied to domains without an override changes.
    setDraft(prev => ({ ...prev, principal: v }))
  }
  const setOverride = (domain: DomainKey, v: string) => {
    if (!isSourceKey(v)) return
    // Keep the profile: a domain tweak marks the profile as customized, it does not switch to "Personnalisé".
    setDraft(prev => ({ ...prev, overrides: { ...prev.overrides, [domain]: v } }))
  }
  const setGwp = (gwp: GwpKey) => setDraft(prev => ({ ...prev, gwp }))

  const submit = async () => {
    setSaving(true)
    const ok = await onSave(draft)
    setSaving(false)
    if (ok) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        eyebrow="Référentiel de facteurs"
        title="Choisir et expliquer les sources d’émission"
        description="Une source principale, des sources spécifiques par domaine si besoin, et une seule table de PRG."
        size="xl"
        className="sm:h-[min(880px,92vh)] sm:max-w-[1080px]"
        meta={<Badge tone={saved ? 'forest' : 'neutral'}>{saved ? referenceSummary(draft) : 'Non configuré'}</Badge>}
        footer={
          <>
            {draftDirty && (
              <span className="mr-auto text-[11px] font-semibold text-amber-700">Modifications non enregistrées</span>
            )}
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Fermer</Button>
            <Button onClick={submit} disabled={saving || !!frozenAt}>
              {saving ? <RotateCw className="animate-spin" /> : <Check />}
              {saving ? 'Enregistrement…' : 'Enregistrer le référentiel'}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          {frozenAt && (
            <p className="flex items-start gap-2 rounded-xl border border-gold-200 bg-gold-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-gold-800">
              <Lock className="mt-0.5 size-3.5 flex-shrink-0" />
              Référentiel figé le {new Date(frozenAt).toLocaleDateString('fr-FR')} à la demande d’attestation : il ne peut plus être modifié.
            </p>
          )}

          <div className="flex flex-wrap gap-1 rounded-xl bg-ivory-100 p-1" role="tablist" aria-label="Référentiel">
            {TAB_LABELS.map(t => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  'flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors',
                  tab === t.key ? 'bg-white text-forest-900 shadow-soft' : 'text-ink-500 hover:text-forest-900',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'model' && (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-ink-500">
                Choisissez un modèle prêt à l’emploi. Le profil Gabon adapte l’électricité au réseau national,
                le maritime à l’OMI, le fret et les déplacements au DEFRA, l’agriculture et les déchets au GIEC.
              </p>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {(Object.keys(PROFILES) as ProfileKey[]).map(key => {
                  const p = PROFILES[key]
                  const active = draft.profile === key
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setProfile(key)}
                      className={cn(
                        'relative rounded-2xl border p-4 text-left transition-all',
                        active ? 'border-forest-600 bg-forest-50/70 ring-1 ring-forest-200' : 'border-ivory-300 bg-white hover:border-forest-300',
                      )}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-display text-base text-forest-900">{p.label}</span>
                        {active && key !== 'custom' && isCustomized(draft)
                          ? <Badge tone="amber">Personnalisé</Badge>
                          : p.recommended && <Badge tone="gold">Recommandé</Badge>}
                      </span>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-ink-500">{p.description}</p>
                      {key !== 'custom' && (() => {
                        // The active card previews what is actually configured (profile + domain tweaks).
                        const preview = active ? draft.overrides : p.settings.overrides
                        const count = Object.keys(preview).length
                        return (
                          <p className="mt-2 flex flex-wrap gap-x-1.5 gap-y-0.5 text-[10px] leading-snug text-ink-400">
                            {Object.entries(preview).slice(0, 3).map(([d, s]) => (
                              <span key={d}>{DOMAIN_BY_KEY[d as DomainKey].label} <span className="font-semibold text-ink-600">{SOURCES[s as FactorSourceKey].short}</span></span>
                            ))}
                            {count > 3 && <span>+{count - 3} autres</span>}
                          </p>
                        )
                      })()}
                      {active && <span className="absolute right-3 top-3 size-2 rounded-full bg-forest-600" />}
                    </button>
                  )
                })}
              </div>

              {draft.profile !== 'custom' && isCustomized(draft) && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gold-200 bg-gold-50/70 px-3.5 py-2.5 text-[11px] leading-relaxed text-gold-800">
                  <Info className="size-3.5 flex-shrink-0" />
                  <span>
                    Vous partez du profil <strong>{PROFILES[draft.profile].label}</strong> avec des réglages par domaine modifiés.
                  </span>
                  <button
                    type="button"
                    onClick={() => setDraft(settingsOfProfile(draft.profile, draft.gwp))}
                    className="font-semibold underline underline-offset-2"
                  >
                    Revenir aux réglages du profil
                  </button>
                </div>
              )}

              <div className="rounded-2xl border border-ivory-300 bg-ivory-50 p-4">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-700">
                  <Info className="size-3.5" /> Référentiel principal
                </p>
                <Select
                  value={draft.principal}
                  onValueChange={setPrincipal}
                  options={PRINCIPAL_SOURCES.map(s => ({ value: s, label: `${SOURCES[s].label} · ${SOURCES[s].scope}` }))}
                  aria-label="Référentiel principal"
                />
                <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
                  Il s’applique à tous les domaines, sauf ceux pour lesquels vous choisissez une source spécifique. Les sources étroites (Ember, OMI, AR5) ne peuvent pas être principales.
                </p>
              </div>

              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-800">
                <strong>Le piège à éviter :</strong> un seul menu « source » produirait des bilans incomplets. Ember ne couvre que l’électricité,
                OMI que le maritime, le GIEC mieux l’agriculture et les déchets. D’où le modèle à trois niveaux.
              </p>
            </div>
          )}

          {tab === 'domains' && (
            <div className="space-y-2">
              <p className="text-xs leading-relaxed text-ink-500">
                Pour chaque domaine, vous pouvez garder la source principale ou choisir une source plus adaptée.
                Si la source choisie ne couvre pas un poste (vapeur, fret conteneurisé, déchets…), la <strong>source de repli</strong> du
                domaine est utilisée automatiquement et signalée sur la ligne. Une source absente déclenche un repli visible, jamais silencieux.
              </p>
              {highlightDomains.length > 0 && (
                <p className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-900">
                  <AlertTriangle className="mt-0.5 size-3.5 flex-shrink-0" />
                  <span>
                    Les domaines encadrés en ambre contiennent des lignes sans équivalent dans la source prévue.
                    Choisissez pour eux une source qui couvre réellement ce poste.
                  </span>
                </p>
              )}
              <ul className="space-y-2">
                {DOMAINS.map(d => {
                  const current = preferredSource(draft, d.key)
                  const lib = libraryCoverage(library, d.key, current)
                  const overridden = draft.overrides[d.key] && draft.overrides[d.key] !== draft.principal
                  const flagged = highlightDomains.includes(d.key)
                  return (
                    <li
                      key={d.key}
                      className={cn(
                        'flex flex-col gap-2 rounded-xl border bg-white px-3.5 py-3 sm:flex-row sm:items-center',
                        flagged ? 'border-amber-300 ring-1 ring-amber-200' : 'border-ivory-300',
                      )}
                    >
                      <div className="min-w-0 sm:w-[38%]">
                        <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-forest-900">
                          {d.label}
                          {flagged && <Badge tone="amber">Lignes sans équivalent</Badge>}
                          {overridden && <Badge tone="sky">Source spécifique</Badge>}
                        </p>
                        <p className="mt-0.5 text-[11px] text-ink-400">{d.description}</p>
                      </div>
                      <div className="sm:w-[34%]">
                        <Select
                          value={current}
                          onValueChange={v => setOverride(d.key, v)}
                          options={DOMAIN_SOURCES.map(s => ({ value: s, label: SOURCES[s].label }))}
                          size="sm"
                          aria-label={`Source pour ${d.label}`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        {lib.covered === 0 ? (
                          <Badge tone="amber"><AlertTriangle className="size-3" /> Aucun facteur dans cette source</Badge>
                        ) : (
                          <span className="flex items-center gap-2 text-[11px] text-ink-500">
                            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-ivory-300">
                              <span className="block h-full rounded-full bg-forest-600" style={{ width: `${(lib.covered / Math.max(lib.total, 1)) * 100}%` }} />
                            </span>
                            {lib.covered}/{lib.total} sous-catégories
                            <span className="text-ink-400">· {lib.factors} facteurs</span>
                          </span>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
              <p className="text-[11px] leading-relaxed text-ink-400">
                Chaque domaine peut s’écarter du profil choisi : le profil reste sélectionné et porte la mention
                « personnalisé ». Modifier un domaine ne touche à aucun autre.
              </p>
            </div>
          )}

          {tab === 'sources' && <SourceGuide />}

          {tab === 'gwp' && (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-ink-500">
                Le PRG (pouvoir de réchauffement global) convertit le CH₄ et le N₂O en CO₂e. Ce n’est pas une source
                de facteurs : c’est la table de conversion, choisie une seule fois pour tout le bilan.
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {(Object.keys(GWP_META) as GwpKey[]).map(g => {
                  const active = draft.gwp === g
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGwp(g)}
                      className={cn(
                        'rounded-2xl border p-4 text-left transition-all',
                        active ? 'border-forest-600 bg-forest-50/70 ring-1 ring-forest-200' : 'border-ivory-300 bg-white hover:border-forest-300',
                      )}
                    >
                      <span className="flex items-center justify-between">
                        <span className="font-display text-base text-forest-900">PRG {GWP_META[g].label}</span>
                        {g === 'AR5' && <Badge tone="forest">Défaut</Badge>}
                      </span>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-ink-500">{GWP_META[g].description}</p>
                    </button>
                  )
                })}
              </div>
              {draft.gwp === 'AR6' && (
                <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-800">
                  <AlertTriangle className="mt-0.5 size-3.5 flex-shrink-0" />
                  AR6 est sélectionné : vérifiez que les facteurs du bilan ont bien été validés avec cette table.
                  La bibliothèque actuelle contient surtout des facteurs AR5.
                </p>
              )}
              <p className="rounded-xl border border-ivory-300 bg-ivory-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-ink-500">
                Un bilan ne mélange jamais AR5 et AR6. Le PRG retenu est repris dans la page « Méthodologie » du rapport PDF
                et figé avec les facteurs à la demande d’attestation.
              </p>
            </div>
          )}

          <div className="rounded-xl border border-forest-100 bg-forest-50/60 px-3.5 py-2.5">
            <p className="flex items-start gap-2 text-[11px] leading-relaxed text-forest-800">
              <Sparkles className="mt-0.5 size-3.5 flex-shrink-0 text-gold-600" />
              <span>
                <strong>Le Copilote accompagne la décision.</strong>{' '}
                {!saved
                  ? 'Il recommandera le profil Gabon dès la première saisie : électricité Ember, maritime OMI, fret DEFRA, agriculture GIEC.'
                  : 'Il signale les lignes qui n’utilisent pas la source de référence et propose de les recalculer avec elle, sans changer vos quantités, avec un aperçu avant validation.'}
                {country ? ` Site situé en ${country}.` : ''}
              </span>
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ============================================================
   GUIDE DES SOURCES — expliqué dans l'app, pas seulement dans le guide
   ============================================================ */
const SOURCE_ORDER: FactorSourceKey[] = ['ADEME', 'DEFRA', 'GIEC', 'EMBER', 'OMI', 'IEA', 'AR5']

function SourceGuide() {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-800">Pourquoi plusieurs sources ?</p>
        <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-amber-900">
          <li><strong>ADEME</strong> : catalogue très large, mais beaucoup de facteurs « France métropolitaine » — le mix électrique français n’a rien à voir avec le Gabon.</li>
          <li><strong>DEFRA 2024</strong> : excellent pour le transport, le fret et les réfrigérants, mais UK-centric.</li>
          <li><strong>GIEC 2006</strong> : couvre tout par défaut, indispensable pour l’agriculture, les déchets et les procédés, mais peu précis.</li>
          <li><strong>Ember 2024</strong> : uniquement l’électricité par pays — parfait pour le Gabon, inutile pour le diesel.</li>
          <li><strong>OMI</strong> : uniquement le maritime.</li>
          <li><strong>PRG AR5 / AR6</strong> : ce n’est pas une source de facteurs, c’est la table qui convertit CH₄ et N₂O en CO₂e.</li>
        </ul>
        <p className="mt-2 text-[11px] font-semibold leading-relaxed text-amber-900">
          Un choix unique serait donc incohérent. D’où : une source principale + des sources spécifiques par domaine + une seule table de PRG.
        </p>
      </div>

      <div className="grid gap-2.5 md:grid-cols-2">
        {SOURCE_ORDER.map(key => {
          const s = SOURCES[key]
          return (
            <div key={key} className="rounded-2xl border border-ivory-300 bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-display text-base text-forest-900">{s.label}</p>
                  <p className="text-[10.5px] text-ink-400">{s.scope}{s.year ? ` · ${s.year}` : ''}</p>
                </div>
                {s.overrideOnly && <Badge tone="neutral">Source spécifique</Badge>}
              </div>
              <dl className="mt-3 space-y-2 text-[11px] leading-relaxed">
                <div>
                  <dt className="font-semibold text-ink-600">Couvre</dt>
                  <dd className="text-ink-500">{s.covers}</dd>
                </div>
                <div className="flex items-start gap-1.5">
                  <Check className="mt-0.5 size-3.5 flex-shrink-0 text-forest-600" />
                  <dd className="text-ink-600">{s.strengths}</dd>
                </div>
                <div className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 size-3.5 flex-shrink-0 text-amber-600" />
                  <dd className="text-ink-600">{s.limits}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-ink-600">À utiliser pour</dt>
                  <dd className="text-ink-500">{s.useFor}</dd>
                </div>
              </dl>
              <p className="mt-2 border-t border-ivory-200 pt-2 text-[10.5px] leading-relaxed text-gold-700">{s.caution}</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ============================================================
   ALIGNEMENT — aperçu avant validation
   ============================================================ */
export function FactorAlignDialog({
  open, onOpenChange, proposals, currentTotalKg, unit, onApply,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  proposals: ProposedSwap[]
  currentTotalKg: number
  unit: CO2Unit
  onApply: (fromIds: string[]) => Promise<boolean>
}) {
  const alignable = useMemo(() => proposals.filter(p => p.toId), [proposals])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [applying, setApplying] = useState(false)

  useEffect(() => {
    if (open) setSelected(new Set(alignable.map(p => p.fromId)))
  }, [open, alignable])

  const toggle = (id: string) => setSelected(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })

  const chosen = alignable.filter(p => selected.has(p.fromId))
  const before = chosen.reduce((s, p) => s + p.beforeKg, 0)
  const after = chosen.reduce((s, p) => s + p.afterKg, 0)
  const delta = after - before
  const newTotal = currentTotalKg - before + after

  const submit = async () => {
    setApplying(true)
    const ok = await onApply(chosen.map(p => p.fromId))
    setApplying(false)
    if (ok) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        eyebrow="Référentiel de facteurs"
        title={`Recalculer ${alignable.length} ${alignable.length > 1 ? 'lignes' : 'ligne'}`}
        description="Vos quantités (litres, kWh, km…) restent identiques. Seuls les facteurs changent pour rejoindre la source prévue par le référentiel ; les émissions sont recalculées."
        size="xl"
        className="sm:h-[min(720px,90vh)]"
        meta={<Badge tone="gold">{plural(alignable.length, 'ligne concernée', 'lignes concernées')}</Badge>}
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button onClick={submit} disabled={applying || chosen.length === 0}>
              {applying ? <RotateCw className="animate-spin" /> : <ArrowRight />}
              {applying ? 'Application…' : `Appliquer à ${chosen.length} ${chosen.length > 1 ? 'lignes' : 'ligne'}`}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-2.5 sm:grid-cols-3">
            <div className="rounded-xl border border-ivory-300 bg-ivory-50 px-4 py-3">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Total actuel</p>
              <p className="mt-1 font-display text-xl tabular-nums text-forest-900">{fmtCO2(currentTotalKg, unit).value} <span className="font-sans text-xs text-ink-400">{fmtCO2(currentTotalKg, unit).unit}</span></p>
            </div>
            <div className="rounded-xl border border-ivory-300 bg-white px-4 py-3">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Après remplacement</p>
              <p className="mt-1 font-display text-xl tabular-nums text-forest-900">{fmtCO2(newTotal, unit).value} <span className="font-sans text-xs text-ink-400">{fmtCO2(newTotal, unit).unit}</span></p>
            </div>
            <div className={cn('rounded-xl border px-4 py-3', delta > 0 ? 'border-amber-200 bg-amber-50' : 'border-forest-200 bg-forest-50')}>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Écart</p>
              <p className={cn('mt-1 font-display text-xl tabular-nums', delta > 0 ? 'text-amber-800' : 'text-forest-800')}>
                {delta === 0 ? '± 0' : `${delta > 0 ? '+' : '−'}${fmtCO2(Math.abs(delta), unit).value}`} <span className="font-sans text-xs text-ink-400">{fmtCO2(Math.abs(delta), unit).unit}</span>
              </p>
            </div>
          </div>

          <p className="flex items-start gap-2 text-[11px] leading-relaxed text-ink-500">
            <Info className="mt-0.5 size-3.5 flex-shrink-0 text-gold-600" />
            <span>
              La cible dépend du <strong>domaine</strong> de la ligne : par exemple carburants → ADEME, électricité → Ember,
              maritime → OMI. Une ligne ne rejoint que la source prévue pour son domaine, jamais une source unique.
            </span>
          </p>

          <p className="flex items-start gap-2 text-[11px] leading-relaxed text-ink-500">
            <Info className="mt-0.5 size-3.5 flex-shrink-0 text-gold-600" />
            L’aperçu porte sur les {chosen.length} lignes sélectionnées. Le total du bilan ne sera recalculé qu’après validation.
            Une ligne sans équivalent dans le référentiel reste inchangée et garde son badge « autre source ».
          </p>

          <ul className="divide-y divide-ivory-200 rounded-xl border border-ivory-300">
            <li className="hidden grid-cols-[28px_minmax(0,1fr)_150px_130px] gap-3 bg-ivory-100 px-3.5 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-400 sm:grid">
              <span />
              <span>Ligne</span>
              <span>Source</span>
              <span className="text-right">CO₂e</span>
            </li>
            {proposals.map(p => {
              const can = !!p.toId
              const on = selected.has(p.fromId)
              return (
                <li key={p.fromId} className={cn('grid grid-cols-[28px_minmax(0,1fr)] items-start gap-x-3 gap-y-1 px-3.5 py-3 sm:grid-cols-[28px_minmax(0,1fr)_150px_130px] sm:items-center', !can && 'opacity-70')}>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={!can}
                    onChange={() => toggle(p.fromId)}
                    aria-label={`Remplacer le facteur de ${p.fromName}`}
                    className="mt-1 size-4 rounded border-ivory-400 text-forest-700 focus:ring-forest-300 sm:mt-0"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink-800">{p.fromName}</p>
                    <p className="mt-0.5 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-ink-400">
                      {p.domain ? DOMAIN_BY_KEY[p.domain].label : 'Hors domaine'}
                    </p>
                    {can ? (
                      <p className="truncate text-[11px] text-forest-700"><ArrowRight className="mr-1 inline size-3" />{p.toName}</p>
                    ) : (
                      <p className="text-[11px] text-amber-700">Aucun équivalent dans la source retenue — ligne conservée</p>
                    )}
                  </div>
                  <div className="col-span-2 flex items-center gap-1.5 text-[11px] text-ink-500 sm:col-span-1 sm:block">
                    <span className="rounded-md bg-ivory-100 px-1.5 py-0.5 font-semibold">{sourceShort(sourceOf(p.fromSource))}</span>
                    {can && <><ArrowRight className="inline size-3 text-ink-400" /><span className="rounded-md bg-forest-50 px-1.5 py-0.5 font-semibold text-forest-700">{sourceShort(sourceOf(p.toSource ?? ''))}</span></>}
                  </div>
                  <div className="col-span-2 text-[11px] tabular-nums text-ink-500 sm:col-span-1 sm:text-right">
                    <span className="text-[10.5px] text-ink-400">{co2Text(p.beforeKg, unit)}</span>
                    {can && <span className="block text-[10.5px] font-semibold text-forest-900">→ {co2Text(p.afterKg, unit)}</span>}
                  </div>
                </li>
              )
            })}
            {!proposals.length && (
              <li className="px-4 py-10 text-center text-sm text-ink-400">Aucune ligne à remplacer pour l’instant.</li>
            )}
          </ul>

          <p className="text-[10.5px] leading-relaxed text-ink-400">
            Le remplacement exige la même unité. Les facteurs déjà conformes ne sont pas affichés.
            L’opération est enregistrée dans l’historique du bilan et les justificatifs restent attachés.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Petit format « 12,4 tCO₂e » pour les listes */
function co2Text(kg: number, unit: CO2Unit) {
  if (!(kg > 0)) return '–'
  const { value, unit: u } = fmtCO2(kg, unit)
  return `${value} ${u}`
}

/* Icônes de domaine exportées pour d'éventuels usages dans le parent */
export const DOMAIN_ICONS: Record<DomainKey, typeof Fuel> = {
  electricity: Zap,
  fuels: Fuel,
  maritime: Ship,
  refrigerants: Snowflake,
  freight: Truck,
  travel: Users,
  agriculture: Sprout,
  inputs: Package,
  capital: Building2,
}


