'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle, ArrowRight, BookOpen, Check, ChevronDown, CircleDot, FileCheck2, Info,
  Layers, Loader2, MessageSquareText, Plus, Repeat, Sparkles,
} from 'lucide-react'
import { cn, fmtNum } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/field'
import { SECTOR_LABELS } from '@/lib/sectors'
import type { LibraryFactor } from '@/lib/factor-library'
import {
  EXCLUSION_REASONS, QUESTIONS, SECTOR_GUIDE, SIGNIFICANCE_CRITERIA, canJustify, helpFor, isJustified, suggestedAnswer,
  type Answers, type Analysis, type CheckItem, type Context, type ExclusionReason, type Hint, type Notes, type PlanItem,
  type Scope3Decision, type Scope3Row, type Scope3Screening,
} from '@/lib/copilot'
import { TABS, unitLabel } from './sections'

export type CopilotView = 'profile' | 'plan' | 'scope3' | 'checks' | 'analysis'

const SITE_LABELS: Record<string, string> = {
  agence: 'agence', boutique: 'boutique', bureau: 'bureau', chantier: 'chantier', clinique: 'clinique', datacenter: 'datacenter',
  ecole: 'école', entrepot: 'entrepôt', exploitation_agricole: 'exploitation agricole', garage: 'garage', hotel: 'hôtel',
  laboratoire: 'laboratoire', logistique: 'plateforme logistique', magasin: 'magasin', restaurant: 'restaurant',
  supermarche: 'supermarché', usine: 'usine', autre: 'site',
}

const t = (kg: number) => `${fmtNum(kg / 1000, kg < 10_000 ? 2 : 1)} tCO₂e`
/** Share of the total, never a misleading « 0 % » for a small but real poste */
const pct = (x: number) => (x > 0 && x < 0.001 ? '< 0,1 %' : `${fmtNum(x * 100, 1)} %`)

/* ---------------- Completeness ring ---------------- */
function Ring({ value, size = 64, label }: { value: number; size?: number; label: string }) {
  const r = (size - 8) / 2
  const c = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(1, value))
  return (
    <div className="relative flex-shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={6} className="stroke-forest-800/40" />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={6} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)}
          className={cn('transition-[stroke-dashoffset] duration-700', pct >= 1 ? 'stroke-gold-400' : 'stroke-forest-300')}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display text-base tabular-nums text-ivory-50">
        {Math.round(pct * 100)}<span className="text-[10px] text-forest-100/70">%</span>
      </span>
    </div>
  )
}

/* ---------------- Card on the bilan page ---------------- */
export function CopilotCard({
  confirmed, plan, hints: allHints, notes, checks, analysis, onOpen,
}: {
  confirmed: boolean
  notes: Notes
  plan: PlanItem[]
  hints: Hint[]
  checks: CheckItem[]
  analysis: Analysis
  onOpen: (view: CopilotView) => void
}) {
  const hints = allHints.filter(h => !isJustified(h.id, notes))
  const covered = plan.filter(p => p.covered).length
  const ready = checks.filter(c => c.ok).length
  const warnings = hints.filter(h => h.severity === 'warning')
  const next = confirmed ? (warnings.length ? warnings : hints).slice(0, 2) : []

  return (
    <Card className="overflow-hidden border-transparent bg-forest-950 bg-forest-grain text-ivory-50 shadow-lifted">
      <div className="flex flex-col gap-3 p-4 sm:px-5 sm:py-3.5 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <Ring size={50} value={confirmed && plan.length ? covered / plan.length : 0} label={`Plan de collecte : ${covered} postes sur ${plan.length}`} />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-gold-300/90">
              <Sparkles className="size-3" /> Copilote carbone
            </p>
            {confirmed ? (
              <>
                <p className="mt-0.5 font-display text-[15px] leading-snug">
                  {covered === plan.length ? 'Tous vos postes attendus sont renseignés' : `${covered} poste${covered > 1 ? 's' : ''} renseigné${covered > 1 ? 's' : ''} sur ${plan.length}`}
                </p>
                {next.length > 0 ? (
                  <ul className="mt-1 space-y-0.5 text-[11px] text-forest-100/80">
                    {next.map(h => (
                      <li key={h.id} className="flex items-start gap-1.5">
                        {h.severity === 'warning' ? <AlertTriangle className="mt-0.5 size-3 flex-shrink-0 text-gold-300" /> : <CircleDot className="mt-0.5 size-3 flex-shrink-0 text-forest-300" />}
                        <span className="min-w-0 truncate">{h.title}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-0.5 text-[11px] text-forest-100/75">Aucun point d’attention : votre bilan est cohérent.</p>
                )}
              </>
            ) : (
              <>
                <p className="mt-0.5 font-display text-[15px] leading-snug">Établissons le périmètre de votre bilan</p>
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-forest-100/75">
                  Quelques questions sur vos activités : le Copilote en déduit les postes à renseigner, les justificatifs à réunir et les contrôles avant la demande d’attestation.
                </p>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-stretch">
          {confirmed && (
            <div className="flex gap-2 text-[10.5px] lg:justify-end">
              <button type="button" onClick={() => onOpen('checks')} className="rounded-lg bg-forest-900 px-2 py-1 text-left ring-1 ring-forest-700 hover:ring-gold-400/60">
                <span className="block text-forest-100/60">Prêt pour l’audit</span>
                <span className="font-semibold tabular-nums">{ready}/{checks.length}</span>
              </button>
            </div>
          )}
          <Button variant="gold" onClick={() => onOpen(confirmed ? (warnings.length ? 'checks' : 'plan') : 'profile')} className="h-9 px-3.5 text-xs">
            {confirmed ? 'Ouvrir le Copilote' : 'Démarrer (2 min)'} <ArrowRight className="size-3.5" />
          </Button>
        </div>
      </div>
    </Card>
  )
}

/* ---------------- Side sheet ---------------- */
export function CopilotSheet({
  open, onOpenChange, view, onViewChange, ctx, siteName, savedAnswers, answers, confirmed, inherited, locked, dirty,
  plan, hints, checks, analysis, factorsById, previousYear, onSaveProfile, onAddFactor, onGoto, onReplace,
  scope3, scope3Saved, onSaveScope3, notes, onJustify,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  view: CopilotView
  onViewChange: (v: CopilotView) => void
  ctx: Context
  siteName: string
  savedAnswers: Answers
  answers: Answers
  confirmed: boolean
  inherited: boolean
  locked: boolean
  dirty: boolean
  plan: PlanItem[]
  hints: Hint[]
  checks: CheckItem[]
  analysis: Analysis
  factorsById: Map<string, LibraryFactor>
  previousYear: number | null
  onSaveProfile: (a: Answers) => Promise<boolean>
  onAddFactor: (f: LibraryFactor) => void
  onGoto: (h: Hint) => void
  onReplace: (fromId: string, toId: string) => Promise<void>
  scope3: Scope3Row[]
  scope3Saved: boolean
  onSaveScope3: (s: Scope3Screening) => Promise<boolean>
  notes: Notes
  onJustify: (hintId: string, text: string) => Promise<boolean>
}) {
  const ready = checks.filter(c => c.ok).length
  const scope3Open = scope3.filter(r => r.status === 'undecided' || r.needsNote).length
  const covered = plan.filter(p => p.covered).length
  const [allHints, setAllHints] = useState(false)
  const rank = (h: Hint) => (h.severity === 'warning' && !isJustified(h.id, notes) ? 0 : 1)
  const sortedHints = [...hints].sort((a, b) => rank(a) - rank(b))
  const shownHints = allHints ? sortedHints : sortedHints.filter((h, i) => rank(h) === 0 || i < 3)
  const siteLabel = ctx.siteType ? SITE_LABELS[ctx.siteType] ?? ctx.siteType : 'site'
  const site = siteLabel.charAt(0).toUpperCase() + siteLabel.slice(1)
  const sector = ctx.sector ? SECTOR_LABELS[ctx.sector] ?? ctx.sector : null
  // The four steps to a bilan ready for its Attestation de Validation; Analyse is a reading aid, outside the path
  const steps: { id: CopilotView; label: string; done: boolean }[] = [
    { id: 'profile', label: 'Profil', done: confirmed },
    { id: 'plan', label: 'Collecte', done: confirmed && plan.length > 0 && covered === plan.length },
    { id: 'scope3', label: 'Scope 3', done: confirmed && scope3Saved && scope3Open === 0 },
    { id: 'checks', label: 'Contrôles', done: confirmed && checks.length > 0 && ready === checks.length },
  ]
  const current = steps.findIndex(s => !s.done)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        side="right"
        size="xl"
        eyebrow="Copilote carbone"
        title={siteName}
        description={[sector, `${site}${ctx.country ? ` · ${ctx.country}` : ''}`].filter(Boolean).join(' · ')}
      >
        <Tabs value={view} onValueChange={v => onViewChange(v as CopilotView)}>
          <TabsList aria-label="Étapes du Copilote" className="gap-0.5 sm:gap-1">
            {steps.map((s, i) => (
              <TabsTrigger key={s.id} value={s.id} disabled={i > 0 && !confirmed} className="gap-1.5 px-2.5 sm:px-3.5">
                <span
                  aria-hidden
                  className={cn(
                    'flex size-5 flex-shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums',
                    s.done ? 'bg-forest-700 text-ivory-50' : i === current ? 'bg-gold-400 text-forest-950' : 'bg-ivory-300 text-ink-600',
                  )}
                >
                  {s.done ? <Check className="!size-3" /> : i + 1}
                </span>
                <span className={cn(view !== s.id && 'sr-only sm:not-sr-only')}>{s.label}</span>
                {s.done && <span className="sr-only">(terminé)</span>}
              </TabsTrigger>
            ))}
            <TabsTrigger value="analysis" disabled={!confirmed} className="ml-auto gap-1.5 px-2.5 sm:px-3.5"><FileCheck2 /> <span className={cn(view !== 'analysis' && 'sr-only sm:not-sr-only')}>Analyse</span></TabsTrigger>
          </TabsList>

          <TabsContent value="profile" className="mt-5">
            <ProfileForm
              ctx={ctx} saved={savedAnswers} initial={answers} confirmed={confirmed} inherited={inherited} locked={locked}
              onSave={async a => { if (await onSaveProfile(a)) onViewChange('plan') }}
            />
          </TabsContent>

          <TabsContent value="plan" className="mt-5 space-y-3">
            <p className="text-xs text-ink-500">
              Ce que vous devez saisir, d’après vos activités. Pour chaque poste : quelle donnée trouver, où la trouver, et les erreurs à éviter. Ajoutez une source en un clic.
            </p>
            {plan.map(p => <PlanRow key={p.id} item={p} defaultOpen={p === plan.find(x => !x.covered)} total={analysis.totalKg} locked={locked} factorsById={factorsById} onAdd={onAddFactor} />)}
            <div className="flex justify-end pt-1">
              <Button variant="outline" onClick={() => onViewChange('scope3')}>Étape suivante : Scope 3 <ArrowRight /></Button>
            </div>
          </TabsContent>

          <TabsContent value="scope3" className="mt-5">
            <ScreeningView rows={scope3} saved={scope3Saved} locked={locked} totalKg={analysis.totalKg} onSave={async s => { if (await onSaveScope3(s)) onViewChange('checks'); return true }} />
          </TabsContent>

          <TabsContent value="checks" className="mt-5 space-y-6">
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-600">Prêt pour l’audit de validation</h3>
                <Badge tone={ready === checks.length ? 'forest' : 'amber'}>{ready}/{checks.length}</Badge>
              </div>
              <ul className="space-y-1.5">
                {checks.map(c => (
                  <li key={c.id} className="flex items-start gap-3 rounded-xl border border-ivory-300 bg-white px-3.5 py-2.5">
                    <span className={cn('mt-0.5 flex size-5 flex-shrink-0 items-center justify-center rounded-full', c.ok ? 'bg-forest-700 text-ivory-50' : 'bg-amber-100 text-amber-700')}>
                      {c.ok ? <Check className="size-3" /> : <span className="text-[11px] font-bold">!</span>}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-forest-900">{c.label}</span>
                      <span className="block text-xs text-ink-500">{c.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-600">Points d’attention ({hints.length})</h3>
              {hints.length === 0 && <p className="text-sm text-ink-500">Aucun point d’attention.</p>}
              <ul className="space-y-2">
                {shownHints.map(h => (
                  <HintRow key={h.id} hint={h} note={notes[h.id]?.text} locked={locked} dirty={dirty} factorsById={factorsById} onGoto={onGoto} onReplace={onReplace} onJustify={onJustify} onScope3={() => onViewChange('scope3')} />
                ))}
              </ul>
              {shownHints.length < sortedHints.length && (
                <button type="button" onClick={() => setAllHints(true)} className="mt-2 flex min-h-10 items-center gap-1.5 text-xs font-semibold text-forest-700 hover:underline">
                  <ChevronDown className="size-3.5" /> Voir les {sortedHints.length - shownHints.length} autres points
                </button>
              )}
            </section>
          </TabsContent>

          <TabsContent value="analysis" className="mt-5">
            <AnalysisView analysis={analysis} previousYear={previousYear} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}

/* ---------------- Profile ---------------- */
function ProfileForm({
  ctx, saved, initial, confirmed, inherited, locked, onSave,
}: {
  ctx: Context
  saved: Answers
  initial: Answers
  confirmed: boolean
  inherited: boolean
  locked: boolean
  onSave: (a: Answers) => Promise<void>
}) {
  const [draft, setDraft] = useState<Answers>(initial)
  const [busy, setBusy] = useState(false)
  const [showOthers, setShowOthers] = useState(false)
  useEffect(() => { setDraft(initial) }, [initial])
  // Questions for this company first; activities unusual for the sector stay folded unless answered « oui »
  const main = QUESTIONS.filter(q => q.always || suggestedAnswer(q, ctx) || initial[q.id])
  const others = QUESTIONS.filter(q => !main.includes(q))
  const guide = ctx.sector ? SECTOR_GUIDE[ctx.sector] : undefined

  return (
    <div className="space-y-4">
      <p className="rounded-xl border border-forest-100 bg-forest-50/60 px-4 py-3 text-xs leading-relaxed text-forest-800">
        <Sparkles className="mr-1.5 inline size-3.5 text-gold-600" />
        {inherited
          ? 'Réponses reprises du bilan précédent de ce site : vérifiez qu’elles sont toujours vraies.'
          : 'Réponses pré-remplies d’après votre secteur et le type de site. Corrigez ce qui ne s’applique pas : le périmètre du bilan en dépend.'}
      </p>
      {guide && (
        <p className="text-xs leading-relaxed text-ink-600">
          <span className="font-semibold text-forest-900">Dans votre secteur, les postes qui pèsent le plus : </span>{guide}
        </p>
      )}
      {[main, ...(showOthers ? [others] : [])].map((list, i) => (
      <ul key={i} className="divide-y divide-ivory-200 rounded-2xl border border-ivory-300 bg-white">
        {list.map(q => {
          const v = draft[q.id]
          return (
            <li key={q.id} className="flex items-center gap-4 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-forest-900">{q.label}</p>
                <p className="text-xs text-ink-400">
                  {helpFor(q, ctx)}
                </p>
              </div>
              <div role="radiogroup" aria-label={q.label} className="flex flex-shrink-0 rounded-xl bg-ivory-100 p-0.5">
                {([true, false] as const).map(opt => (
                  <button
                    key={String(opt)}
                    type="button"
                    role="radio"
                    aria-checked={v === opt}
                    disabled={locked}
                    onClick={() => setDraft(d => ({ ...d, [q.id]: opt }))}
                    className={cn(
                      'h-8 min-w-12 rounded-lg px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed',
                      v === opt ? (opt ? 'bg-forest-800 text-ivory-50 shadow-soft' : 'bg-white text-ink-700 shadow-soft') : 'text-ink-500 hover:text-forest-900',
                    )}
                  >
                    {opt ? 'Oui' : 'Non'}
                  </button>
                ))}
              </div>
            </li>
          )
        })}
      </ul>
      ))}
      {others.length > 0 && (
        <button type="button" onClick={() => setShowOthers(o => !o)} aria-expanded={showOthers} className="flex items-center gap-1.5 text-xs font-semibold text-forest-700 hover:underline">
          <ChevronDown className={cn('size-3.5 transition-transform', showOthers && 'rotate-180')} />
          {showOthers ? 'Masquer les autres activités' : `Autres activités possibles (${others.length})`}
        </button>
      )}
      {!locked && (
        <div className="sticky bottom-0 -mx-4 -mb-5 flex justify-end border-t border-ivory-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
          <Button onClick={async () => { setBusy(true); await onSave(draft); setBusy(false) }} disabled={busy} className="w-full sm:w-auto">
            {busy ? <Loader2 className="animate-spin" /> : <Check />}
            {confirmed ? 'Mettre à jour le profil' : 'Confirmer et voir mon plan'}
          </Button>
        </div>
      )}
    </div>
  )
}

/* ---------------- Plan row ---------------- */
function PlanRow({
  item, defaultOpen, total, locked, factorsById, onAdd,
}: {
  item: PlanItem
  defaultOpen: boolean
  total: number
  locked: boolean
  factorsById: Map<string, LibraryFactor>
  onAdd: (f: LibraryFactor) => void
}) {
  const [open, setOpen] = useState(defaultOpen)
  const tab = TABS.find(x => x.id === item.tab)
  return (
    <div className={cn('rounded-2xl border bg-white', item.covered ? 'border-ivory-300' : 'border-amber-200')}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span className={cn('flex size-7 flex-shrink-0 items-center justify-center rounded-full', item.covered ? 'bg-forest-700 text-ivory-50' : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200')}>
          {item.covered ? <Check className="size-3.5" /> : tab ? <tab.icon className="size-3.5" /> : <Plus className="size-3.5" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-forest-900">{item.label}</span>
          <span className="block truncate text-xs text-ink-400">
            {item.covered
              ? `${item.usedIds.map(id => factorsById.get(id)?.nameFr ?? id).join(' · ')}`
              : `À collecter : ${item.collect}`}
          </span>
        </span>
        {item.covered && item.kg > 0 && (
          <span className="flex-shrink-0 text-right text-xs tabular-nums text-forest-900">
            {t(item.kg)}
            <span className="block text-[11px] text-ink-400">{pct(total ? item.kg / total : 0)}</span>
          </span>
        )}
        <ChevronDown className={cn('size-4 flex-shrink-0 text-ink-400 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="space-y-3 border-t border-ivory-200 px-4 py-3 text-xs">
          <dl className="grid gap-x-3 gap-y-0.5 sm:grid-cols-[120px_1fr] sm:gap-y-2">
            <dt className="font-semibold text-ink-500">Méthode</dt><dd className="text-ink-700">{item.standard}</dd>
            <dt className="font-semibold text-ink-500">Donnée à saisir</dt><dd className="text-ink-700">{item.collect}{item.monthly ? ' — chaque mois de la période' : ''}</dd>
            <dt className="font-semibold text-ink-500">Pièces à garder</dt><dd className="text-ink-700">{item.proof}</dd>
            <dt className="font-semibold text-ink-500">Erreurs fréquentes</dt><dd className="text-ink-700">{item.pitfalls}</dd>
          </dl>
          {!locked && item.factors.length > 0 && (
            <div>
              <p className="mb-1.5 font-semibold text-ink-500">Sources recommandées <span className="font-normal text-ink-400">(facteur d’émission : kg de CO₂ par unité consommée)</span></p>
              <ul className="space-y-1">
                {item.factors.map(f => (
                  <li key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-ivory-50 px-3 py-2">
                    <span className="min-w-[12rem] flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:flex-nowrap">
                        <span className="font-medium text-forest-900 sm:truncate">{f.nameFr}</span>
                        {item.forSector.includes(f.id) && <Badge tone="gold" className="flex-shrink-0">Votre secteur</Badge>}
                      </span>
                      <span className="block text-[11px] text-ink-400">{fmtNum(f.factorTotal, 4)} kgCO₂e/{unitLabel(f.unit)} · {f.source}{f.region ? ` · ${f.region}` : ''}</span>
                    </span>
                    <Button size="sm" variant={item.usedIds.includes(f.id) ? 'ghost' : 'outline'} onClick={() => onAdd(f)}>
                      {item.usedIds.includes(f.id) ? <>Voir <ArrowRight /></> : <><Plus /> Ajouter</>}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/* ---------------- Hint row ---------------- */
function HintRow({
  hint, note, locked, dirty, factorsById, onGoto, onReplace, onJustify, onScope3,
}: {
  hint: Hint
  note?: string
  locked: boolean
  dirty: boolean
  factorsById: Map<string, LibraryFactor>
  onGoto: (h: Hint) => void
  onReplace: (fromId: string, toId: string) => Promise<void>
  onJustify: (hintId: string, text: string) => Promise<boolean>
  onScope3: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(note ?? '')
  const justified = !!note?.trim() && canJustify(hint.id)
  const warn = hint.severity === 'warning' && !justified
  const target = hint.replacementId ? factorsById.get(hint.replacementId) : undefined
  return (
    <li className={cn('rounded-xl border px-3.5 py-3', warn ? 'border-amber-200 bg-amber-50/50' : 'border-ivory-300 bg-white')}>
      <div className="flex items-start gap-2.5">
        {justified ? <Check className="mt-0.5 size-4 flex-shrink-0 text-forest-700" /> : warn ? <AlertTriangle className="mt-0.5 size-4 flex-shrink-0 text-amber-600" /> : <Info className="mt-0.5 size-4 flex-shrink-0 text-sky-600" />}
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-forest-900">{hint.title}{justified && <Badge tone="forest">Justifié</Badge>}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-600">{hint.detail}</p>
          {justified && !editing && (
            <p className="mt-2 rounded-lg bg-forest-50/70 px-3 py-2 text-xs text-forest-900">
              <MessageSquareText className="mr-1.5 inline size-3.5 text-forest-600" />{note}
            </p>
          )}
          {editing && (
            <div className="mt-2 space-y-2">
              <Textarea
                aria-label="Justification pour l’expert"
                rows={2}
                maxLength={2000}
                autoFocus
                value={text}
                onChange={e => setText(e.target.value)}
                placeholder="Ex. : groupe à l’arrêt d’octobre à décembre (maintenance), voir rapport joint."
                className="text-xs"
              />
              <div className="flex gap-2">
                <Button size="sm" disabled={busy} onClick={async () => { setBusy(true); if (await onJustify(hint.id, text)) setEditing(false); setBusy(false) }}>
                  {busy ? <Loader2 className="animate-spin" /> : <Check />} Enregistrer
                </Button>
                <Button size="sm" variant="ghost" onClick={() => { setText(note ?? ''); setEditing(false) }}>Annuler</Button>
              </div>
            </div>
          )}
          {!locked && (
            <div className="mt-2 flex flex-wrap gap-2">
              {hint.factorId && (
                <Button size="sm" variant="outline" onClick={() => onGoto(hint)}>
                  {hint.id.startsWith('proof:') ? <><BookOpen /> Joindre les justificatifs</> : <>Aller à la saisie <ArrowRight /></>}
                </Button>
              )}
              {hint.id.startsWith('scope3:') && (
                <Button size="sm" variant="outline" onClick={onScope3}><Layers /> Décider</Button>
              )}
              {canJustify(hint.id) && !editing && (
                <Button size="sm" variant="ghost" onClick={() => { setText(note ?? ''); setEditing(true) }}>
                  <MessageSquareText /> {justified ? 'Modifier la justification' : 'Justifier'}
                </Button>
              )}
              {hint.factorId && target && (
                <Button
                  size="sm"
                  disabled={busy || dirty}
                  title={dirty ? 'Enregistrez d’abord vos modifications' : undefined}
                  onClick={async () => { setBusy(true); await onReplace(hint.factorId!, target.id); setBusy(false) }}
                  className="h-auto min-h-9 whitespace-normal py-1.5 text-left sm:h-auto sm:min-h-8"
                >
                  {busy ? <Loader2 className="animate-spin" /> : <Repeat />} Remplacer par « {target.nameFr} »
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </li>
  )
}

/* ---------------- Scope 3 screening ---------------- */
const STATUS_LABEL: Record<Scope3Row['status'], string> = {
  quantified: 'Quantifiée', excluded: 'Exclue', to_quantify: 'À quantifier', undecided: 'À décider',
}

function ScreeningView({
  rows, saved, locked, totalKg, onSave,
}: {
  rows: Scope3Row[]
  /** The screening was validated for this bilan */
  saved: boolean
  locked: boolean
  totalKg: number
  onSave: (s: Scope3Screening) => Promise<boolean>
}) {
  const initial = useMemo(() => Object.fromEntries(rows.filter(r => r.decision).map(r => [r.cat.n, r.decision!])) as Scope3Screening, [rows])
  const [draft, setDraft] = useState<Scope3Screening>(initial)
  const [busy, setBusy] = useState(false)
  useEffect(() => { setDraft(initial) }, [initial])
  const set = (n: number, d: Scope3Decision | undefined) => setDraft(prev => {
    const next = { ...prev }
    if (d) next[n] = d
    else delete next[n]
    return next
  })
  const [showOthers, setShowOthers] = useState(false)
  const others = rows.filter(r => r.status !== 'quantified' && !r.relevant)
  const groups = [
    { id: 'decide', title: 'À examiner pour votre activité', foldable: false, summary: '', rows: rows.filter(r => r.status !== 'quantified' && r.relevant) },
    { id: 'done', title: 'Déjà quantifiées par vos saisies', foldable: false, summary: '', rows: rows.filter(r => r.status === 'quantified') },
    { id: 'others', title: 'Autres catégories', foldable: true, rows: others,
      summary: `${others.map(r => r.cat.n).join(', ')} : généralement sans objet pour votre secteur, exclues par défaut. Modifiez si l’une vous concerne.` },
  ]
  // Suggestion: relevant categories are kept (declared to quantify), the others excluded as « sans objet »
  const pending = rows.filter(r => r.status !== 'quantified' && !draft[r.cat.n])
  const applySuggestions = () => setDraft(prev => {
    const next = { ...prev }
    for (const r of pending) next[r.cat.n] = r.relevant ? { status: 'to_quantify' } : { status: 'excluded', reason: 'not_applicable' }
    return next
  })
  const open = rows.filter(r => {
    if (r.status === 'quantified') return false
    const d = draft[r.cat.n]
    return !d || (d.status === 'excluded' && r.relevant && !d.note?.trim())
  }).length

  return (
    <div className="space-y-4">
      <p className="rounded-xl border border-forest-100 bg-forest-50/60 px-4 py-3 text-xs leading-relaxed text-forest-800">
        <Sparkles className="mr-1.5 inline size-3.5 text-gold-600" />
        Le scope 3, ce sont les émissions <strong className="font-semibold">indirectes</strong> de votre activité : vos achats, le transport,
        les déplacements, les déchets… Les normes (GHG Protocol, ISO 14064-1) demandent de passer en revue ses 15 catégories : chacune est
        mesurée, ou écartée avec une raison. L’expert vérifiera vos choix.
      </p>
      {!locked && pending.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-gold-200 bg-gold-50/60 px-4 py-3 sm:flex-row sm:items-center">
          <p className="min-w-0 flex-1 text-xs leading-relaxed text-ink-700">
            <span className="font-semibold text-forest-900">Pas sûr ? </span>
            Appliquez nos suggestions pour votre secteur ({pending.length} catégorie{pending.length > 1 ? 's' : ''}), puis ajustez ce qui ne vous correspond pas.
          </p>
          <Button size="sm" variant="outline" onClick={applySuggestions} className="self-start sm:self-auto"><Sparkles /> Appliquer les suggestions</Button>
        </div>
      )}
      {groups.map(g => g.rows.length > 0 && (
        <section key={g.id}>
          <button
            type="button"
            onClick={() => g.foldable && setShowOthers(o => !o)}
            aria-expanded={g.foldable ? showOthers : undefined}
            className={cn('mb-2 flex w-full items-center justify-between text-left', !g.foldable && 'cursor-default')}
          >
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-600">{g.title} ({g.rows.length})</span>
            {g.foldable && <span className="flex items-center gap-1 text-xs text-ink-500">{showOthers ? 'Masquer' : 'Voir'}<ChevronDown className={cn('size-3.5 transition-transform', showOthers && 'rotate-180')} /></span>}
          </button>
          {g.foldable && !showOthers ? (
            <p className="rounded-xl border border-ivory-300 bg-white px-4 py-2.5 text-xs text-ink-500">{g.summary}</p>
          ) : (
      <ul className="space-y-2">
        {g.rows.map(r => {
          const d = r.status === 'quantified' ? undefined : draft[r.cat.n]
          const status = r.status === 'quantified' ? 'quantified' : d?.status ?? 'undecided'
          const needsNote = status === 'excluded' && r.relevant && !d?.note?.trim()
          return (
            <li key={r.cat.n} className={cn('rounded-2xl border bg-white px-4 py-3', status === 'undecided' || needsNote ? 'border-amber-200' : 'border-ivory-300')}>
              <div className="flex items-start gap-3">
                <span className={cn('flex size-7 flex-shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums',
                  status === 'quantified' ? 'bg-forest-700 text-ivory-50' : status === 'undecided' ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200' : 'bg-ivory-100 text-ink-600')}>
                  {r.cat.n}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-forest-900">
                    {r.cat.label}
                    {r.relevant && status !== 'quantified' && <Badge tone="gold">Pertinente</Badge>}
                    <span className={cn('text-xs font-semibold sm:hidden', status === 'quantified' ? 'text-forest-800' : status === 'undecided' ? 'text-amber-700' : 'text-ink-600')}>{STATUS_LABEL[status]}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-ink-500">{r.why ? `${r.why} ` : ''}{r.cat.help}</p>
                </div>
                <span className="hidden flex-shrink-0 text-right text-xs sm:block">
                  <span className={cn('font-semibold', status === 'quantified' ? 'text-forest-800' : status === 'undecided' ? 'text-amber-700' : 'text-ink-600')}>{STATUS_LABEL[status]}</span>
                  {status === 'quantified' && (
                    <span className="block tabular-nums text-ink-400">{t(r.kg)} · {pct(totalKg ? r.kg / totalKg : 0)}</span>
                  )}
                </span>
              </div>
              {status !== 'quantified' && !locked && (
                <div className="mt-3 grid gap-2 sm:grid-cols-2 sm:pl-10">
                  <Select
                    aria-label={`Décision pour la catégorie ${r.cat.n}`}
                    size="sm"
                    value={d ? (d.status === 'excluded' ? d.reason ?? 'not_applicable' : 'to_quantify') : ''}
                    placeholder="Décider…"
                    onValueChange={v => set(r.cat.n, v === 'to_quantify'
                      ? { status: 'to_quantify', note: d?.note }
                      : { status: 'excluded', reason: v as ExclusionReason, note: d?.note })}
                    options={[
                      { value: 'to_quantify', label: 'À quantifier (limite déclarée)' },
                      ...Object.entries(EXCLUSION_REASONS).map(([value, label]) => ({ value, label: `Exclure : ${label.charAt(0).toLowerCase()}${label.slice(1)}` })),
                    ]}
                  />
                  {d && (
                    <Textarea
                      aria-label={`Justification de la catégorie ${r.cat.n}`}
                      rows={1}
                      maxLength={1000}
                      value={d.note ?? ''}
                      onChange={e => set(r.cat.n, { ...d, note: e.target.value })}
                      placeholder={needsNote || (status === 'excluded' && r.relevant) ? 'Justification requise (estimation, raison…)' : 'Précision pour l’expert (facultatif)'}
                      className={cn('min-h-9 text-xs', needsNote && 'border-amber-300')}
                    />
                  )}
                </div>
              )}
              {status !== 'quantified' && locked && d?.note && <p className="mt-2 text-xs text-ink-600 sm:pl-10">{d.note}</p>}
            </li>
          )
        })}
      </ul>
          )}
        </section>
      ))}
      <p className="rounded-xl bg-ivory-100 px-4 py-3 text-[11px] leading-relaxed text-ink-500">{SIGNIFICANCE_CRITERIA}</p>
      {!locked && (
        <div className="flex flex-col-reverse items-stretch gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-3">
          {open > 0 && <span className="text-center text-xs text-amber-700 sm:text-left">{open} catégorie{open > 1 ? 's' : ''} à décider ou justifier</span>}
          <Button onClick={async () => { setBusy(true); await onSave(draft); setBusy(false) }} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Check />} {saved ? 'Mettre à jour l’analyse' : 'Valider l’analyse du scope 3'}
          </Button>
        </div>
      )}
    </div>
  )
}

/* ---------------- Analysis ---------------- */
function AnalysisView({ analysis, previousYear }: { analysis: Analysis; previousYear: number | null }) {
  if (!analysis.totalKg) return <p className="text-sm text-ink-500">L’analyse apparaît dès que des données sont saisies.</p>
  let cum = 0
  const top = analysis.hotspots.filter(h => { const keep = cum < 0.8; cum += h.share; return keep })
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
        <div className="col-span-2 rounded-2xl border border-ivory-300 bg-white p-3 sm:col-span-1 sm:p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-400">Total</p>
          <p className="mt-1 font-display text-xl tabular-nums text-forest-900 sm:text-2xl">
            {fmtNum(analysis.totalKg / 1000, analysis.totalKg < 10_000 ? 2 : 1)} <span className="font-sans text-xs text-ink-500">tCO₂e</span>
          </p>
        </div>
        <div className="rounded-2xl border border-ivory-300 bg-white p-3 sm:p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-400">Marge d’erreur</p>
          <p className="mt-1 font-display text-xl tabular-nums text-forest-900 sm:text-2xl">± {fmtNum((analysis.uncertainty ?? 0) * 100, 1)} %</p>
          <p className="text-[11px] text-ink-400">liée aux facteurs d’émission utilisés</p>
        </div>
        <div className="rounded-2xl border border-ivory-300 bg-white p-3 sm:p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-400">Données approximatives</p>
          <p className="mt-1 font-display text-xl tabular-nums text-forest-900 sm:text-2xl">{fmtNum(analysis.lowQualityShare * 100, 0)} %</p>
          <p className="text-[11px] text-ink-400">des émissions (marge &gt; 30 %)</p>
        </div>
      </div>

      <section>
        <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-600">Postes significatifs</h3>
        <p className="mb-3 text-xs text-ink-500">
          {top.length > 1 ? `${top.length} postes font` : '1 poste fait'} 80 % de vos émissions : c’est là que la qualité des données et les actions de réduction comptent le plus.
        </p>
        <ul className="space-y-2">
          {analysis.hotspots.map(h => (
            <li key={h.label} className="rounded-xl border border-ivory-300 bg-white px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium text-forest-900">{h.label}</span>
                <span className="flex-shrink-0 tabular-nums text-ink-700">{t(h.kg)} · {pct(h.share)}</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ivory-200">
                <div className={cn('h-full rounded-full', top.includes(h) ? 'bg-forest-700' : 'bg-forest-300')} style={{ width: `${h.share * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <p className="rounded-xl bg-ivory-100 px-4 py-3 text-[11px] leading-relaxed text-ink-500">
        Méthode : incertitude des facteurs d’émission combinée selon l’approche 1 du GIEC (2006, vol. 1, ch. 3) — racine de la somme des carrés des
        incertitudes absolues, à 95 %. L’incertitude des données d’activité (compteurs, factures) n’est pas incluse.
        {previousYear ? ` Les écarts avec le bilan ${previousYear} figurent dans les contrôles.` : ''}
      </p>
    </div>
  )
}
