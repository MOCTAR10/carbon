'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  AlertTriangle, ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Award, BarChart3, Calendar, CalendarRange, Check,
  ChevronDown, CircleDot, FileCheck2, FileSearch, Info, Loader2, Lock, Paperclip, Plus, RotateCcw, Save, Search, Shield, Sparkles,
  Upload, X,
} from 'lucide-react'
import {
  cn, co2UnitFor, fmtCO2, fmtNum, fmtPct, plural, scopeStyle, SCOPES, MONTHS_FR, MONTHS_SHORT_FR, type CO2Unit,
} from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge, CertStatusBadge } from '@/components/ui/badge'
import { PageHeader } from '@/components/ui/page-header'
import { EmptyState } from '@/components/ui/empty-state'
import { Stagger, Reveal } from '@/components/ui/motion'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/field'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { EmissionFactor } from '@/lib/emission-factors'
import type { LibraryFactor } from '@/lib/factor-library'
import { factorFromStoredEntry } from '@/lib/legacy-factor'
import { TABS, buildSections, unitLabel, type SubSection } from './sections'
import { DocumentsSheet, type AuditDoc } from './DocumentsSheet'
import { FactorPicker } from './FactorPicker'
import { DetailSkeleton } from './DetailSkeleton'
import { CopilotCard, CopilotSheet, type CopilotView } from './Copilot'
import { scopesOf, upstreamPerUnit, UPSTREAM_GHG_CATEGORY, UPSTREAM_ISO_CATEGORY } from '@/lib/scope-split'
import {
  DEFAULT_SETTINGS, coverageOf, domainOfSubcategory, expectedSource, geographyMismatch, preferredSource, proposeSwap, sourceOf, sourceCoverage,
  type FactorReferenceSettings, type ProposedSwap, type DomainKey,
} from '@/lib/factor-reference'
import { FactorAlignDialog, FactorReferenceCard, FactorReferenceDialog, referenceBadge, type RefTab } from './FactorReference'
import {
  analyse, buildHints, buildPlan, checklist, defaultScreening, resolveAnswers, scope3Hints, screenScope3,
  type Answers, type Context, type Hint, type Notes, type Previous, type Scope3Screening,
} from '@/lib/copilot'

/* ============================================================
   TYPES & HELPERS
   ============================================================ */
interface Assessment {
  id: number
  name: string
  year: number
  site_name: string
  status: string
  start_month: number | null
  end_month: number | null
  certification_lock: string | null
  site_type: string | null
  site_country: string | null
  site_surface: string | number | null
  company_sector: string | null
}

interface Profile {
  answers: Answers
  /** Scope 3 screening (own, or inherited from the previous bilan of the site) */
  scope3: Scope3Screening
  scope3Saved: boolean
  notes: Notes
  confirmed: boolean
  inherited: boolean
  previous: { id: number; year: number } | null
}

/** factorId → month (1-12) → quantity, for the bilan's single year */
type Quantities = Record<string, Record<number, number>>

/** Référentiel de facteurs enregistré (GET /api/assessments/[id]/factor-reference) */
interface ReferenceState {
  settings: FactorReferenceSettings
  saved: boolean
  frozenAt: string | null
  updatedAt: string | null
}
const EMPTY_REFERENCE: ReferenceState = { settings: DEFAULT_SETTINGS, saved: false, frozenAt: null, updatedAt: null }

/* Factor library (from /api/emission-factors), set by load() before any bilan data is read */
let FACTORS = new Map<string, LibraryFactor>()
function setLibrary(list: LibraryFactor[]) {
  FACTORS = new Map(list.map(f => [f.id, f]))
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Drops zero quantities so two maps with the same data compare equal */
function clean(q: Quantities): Quantities {
  const out: Quantities = {}
  for (const [fid, byMonth] of Object.entries(q)) {
    for (const [m, v] of Object.entries(byMonth)) {
      if (v > 0) (out[fid] ??= {})[Number(m)] = v
    }
  }
  return out
}

const signature = (q: Quantities) =>
  Object.entries(clean(q))
    .flatMap(([fid, byMonth]) => Object.entries(byMonth).map(([m, v]) => `${fid}:${m}:${v}`))
    .sort()
    .join('|')

const sumMonths = (byMonth: Record<number, number> | undefined) =>
  byMonth ? Object.values(byMonth).reduce((s, v) => s + (v || 0), 0) : 0

function totalsOf(q: Quantities) {
  const t = { total: 0, scopes: [0, 0, 0] }
  for (const [fid, byMonth] of Object.entries(q)) {
    const f = FACTORS.get(fid)
    if (!f) continue
    const q = sumMonths(byMonth)
    t.total += q * f.factorTotal
    // Scope 1/2 = combustion; their upstream part is scope 3 (GHG Protocol)
    scopesOf(f, q).forEach((kg, i) => { t.scopes[i] += kg })
  }
  return t
}

/** "12,4 tCO₂e" in a shared unit; tiny non-zero values show "< 0,01 t" instead of "0" */
function co2(kg: number, unit: CO2Unit) {
  if (!kg) return '–'
  const { value, unit: u } = fmtCO2(kg, unit)
  if (value === '0' || value === '-0') return `< ${unit === 'kg' ? '0,1' : '0,01'} ${u}`
  return `${value} ${u}`
}

const toInput = (v: number) => (v > 0 ? String(v).replace('.', ',') : '')

const OPEN_STATUSES = ['pending', 'assigned', 'in_progress', 'audit_done', 'attestation_issued']

/* ============================================================
   MAIN COMPONENT
   ============================================================ */
export default function AssessmentDetailClient() {
  const params = useParams()
  const assessmentId = params.id as string

  const [status, setStatus] = useState<'loading' | 'ready' | 'notfound' | 'error'>('loading')
  const [assessment, setAssessment] = useState<Assessment | null>(null)
  const [certStatus, setCertStatus] = useState<string | null>(null)
  const [qty, setQty] = useState<Quantities>({})
  const [saved, setSaved] = useState<Quantities>({})
  /** Legacy rows outside the bilan's year/period: not editable, dropped by the next save */
  const [outOfPeriod, setOutOfPeriod] = useState(0)
  const [archived, setArchived] = useState(0)
  const [raw, setRaw] = useState<Record<string, string>>({})
  const [docs, setDocs] = useState<AuditDoc[]>([])

  const [activeTab, setActiveTab] = useState('energy')
  const [activeMonth, setActiveMonth] = useState(1) // 0 = cumul annuel (lecture seule)
  const [pinned, setPinned] = useState<Set<string>>(new Set())
  const [showAll, setShowAll] = useState(false)
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set())
  const [showSummary, setShowSummary] = useState(false)
  const [focusId, setFocusId] = useState<string | null>(null)

  const [saving, setSaving] = useState(false)
  const [savedAt, setSavedAt] = useState<Date | null>(null)

  const [docFactor, setDocFactor] = useState<{ id: string; name: string } | null>(null)
  const [docOpen, setDocOpen] = useState(false)
  const [pickerSection, setPickerSection] = useState<SubSection | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [certOpen, setCertOpen] = useState(false)
  const [certMessage, setCertMessage] = useState('')
  const [certSubmitting, setCertSubmitting] = useState(false)
  const [library, setLibraryState] = useState<LibraryFactor[]>([])
  /** Factors the bilan held when loaded: retired ones stay visible for them */
  const [usedAtLoad, setUsedAtLoad] = useState<Set<string>>(new Set())
  const [profile, setProfile] = useState<Profile>({ answers: {}, scope3: {}, scope3Saved: false, notes: {}, confirmed: false, inherited: false, previous: null })
  const [previous, setPrevious] = useState<Previous | null>(null)
  const [copilotOpen, setCopilotOpen] = useState(false)
  const [copilotView, setCopilotView] = useState<CopilotView>('profile')
  const [searchOpen, setSearchOpen] = useState(false)
  const [reference, setReference] = useState<ReferenceState>(EMPTY_REFERENCE)
  const [refOpen, setRefOpen] = useState(false)
  const [refTab, setRefTab] = useState<RefTab>('model')
  const [refHighlight, setRefHighlight] = useState<DomainKey[]>([])
  const [alignOpen, setAlignOpen] = useState(false)

  /* ---- Load ---- */
  const loadDocuments = useCallback(async () => {
    try {
      const res = await fetch(`/api/documents?assessmentId=${assessmentId}`)
      if (res.ok) {
        const data = await res.json()
        setDocs(Array.isArray(data) ? data : [])
      }
    } catch { /* keep the current list */ }
  }, [assessmentId])

  const load = useCallback(async () => {
    try {
      const aRes = await fetch(`/api/assessments/${assessmentId}`)
      if (aRes.status === 404 || aRes.status === 400) { setStatus('notfound'); return }
      if (!aRes.ok) throw new Error('assessment')
      const a: Assessment = await aRes.json()

      const [eRes, cRes, fRes, rRes] = await Promise.all([
        fetch(`/api/emissions?assessmentId=${assessmentId}`),
        fetch(`/api/certifications/${assessmentId}`).catch(() => null),
        fetch('/api/emission-factors'),
        fetch(`/api/assessments/${assessmentId}/factor-reference`).catch(() => null),
      ])
      // Never open the editor on partial data: saving would replace the stored entries
      if (!eRes.ok || !fRes.ok) throw new Error('emissions')
      const rows = await eRes.json()
      const lib: LibraryFactor[] = (await fRes.json()).factors ?? []
      if (!lib.length) throw new Error('factors')
      const factorById = new Map(lib.map(f => [f.id, f]))
      // A factor can leave the library (old id scheme, retired then purged). Rebuild it from the
      // stored row: the bilan keeps the emissions it was saved with instead of displaying 0.
      let archivedCount = 0
      for (const e of Array.isArray(rows) ? rows : []) {
        const fid = String(e.emission_factor_id ?? '')
        if (!fid || factorById.has(fid)) continue
        const stored = factorFromStoredEntry(e)
        if (!stored) continue
        factorById.set(stored.id, stored)
        lib.push(stored)
        archivedCount++
      }
      setLibrary(lib)
      const cert = cRes?.ok ? await cRes.json().catch(() => null) : null
      if (rRes?.ok) {
        const r = await rRes.json().catch(() => null)
        if (r?.settings) setReference(r)
      } else {
        setReference(EMPTY_REFERENCE)
      }

      const start = a.start_month || 1
      const end = a.end_month || 12
      const map: Quantities = {}
      let ignored = 0
      for (const e of Array.isArray(rows) ? rows : []) {
        const fid = String(e.emission_factor_id ?? '')
        const m = Number(e.month) || start // legacy rows stored month 0
        const y = Number(e.year) || a.year
        const q = Number(e.quantity) || 0
        if (!fid || !factorById.has(fid) || y !== a.year || m < start || m > end) { ignored++; continue }
        ;(map[fid] ??= {})[m] = (map[fid][m] || 0) + q
      }

      setLibraryState(lib)
      setUsedAtLoad(new Set(Object.keys(map)))
      setAssessment(a)
      setCertStatus(cert?.certification?.status ?? null)
      setQty(map)
      setSaved(clean(map))
      setOutOfPeriod(ignored)
      setArchived(archivedCount)
      setRaw({})
      setActiveMonth(prev => (prev >= start && prev <= end) || prev === 0 ? prev : start)
      setStatus('ready')
    } catch {
      setStatus('error')
    }
  }, [assessmentId])

  const loadProfile = useCallback(async () => {
    try {
      const res = await fetch(`/api/assessments/${assessmentId}/profile`)
      if (!res.ok) return
      const p: Profile = await res.json()
      setProfile({ ...p, scope3: p.scope3 ?? {}, notes: p.notes ?? {} })
      if (p.previous) {
        const e = await fetch(`/api/emissions?assessmentId=${p.previous.id}`)
        if (!e.ok) return
        const kgByFactor: Record<string, number> = {}
        const kgByMonth: Record<string, Record<number, number>> = {}
        for (const r of await e.json()) {
          const id: string = r.emission_factor_id
          const kg = Number(r.total_co2eq) || 0
          kgByFactor[id] = (kgByFactor[id] || 0) + kg
          kgByMonth[id] = { ...kgByMonth[id], [r.month]: (kgByMonth[id]?.[r.month] || 0) + kg }
        }
        setPrevious({ year: p.previous.year, kgByFactor, kgByMonth })
      }
    } catch { /* Copilote unavailable: data entry still works */ }
  }, [assessmentId])

  useEffect(() => { load(); loadDocuments(); loadProfile() }, [load, loadDocuments, loadProfile])

  /* ---- Derived ---- */
  const locked = !!assessment?.certification_lock
  const year = assessment?.year ?? new Date().getFullYear()
  const startMonth = assessment?.start_month || 1
  const endMonth = assessment?.end_month || 12
  const months = useMemo(
    () => Array.from({ length: endMonth - startMonth + 1 }, (_, i) => startMonth + i),
    [startMonth, endMonth],
  )
  const fullYear = startMonth === 1 && endMonth === 12
  const periodLabel = fullYear
    ? `Année ${year}`
    : `${cap(MONTHS_FR[startMonth - 1])} – ${MONTHS_FR[endMonth - 1]} ${year}`

  const dirty = useMemo(() => signature(qty) !== signature(saved), [qty, saved])
  // library is a dependency: totals and sections must follow the factor list once it arrives
  const totals = useMemo(() => totalsOf(qty), [qty, library]) // eslint-disable-line react-hooks/exhaustive-deps
  const sectionsByTab = useMemo(() => buildSections(library, usedAtLoad), [library, usedAtLoad])
  const savedTotal = useMemo(() => totalsOf(saved).total, [saved])
  const unit = co2UnitFor(totals.total)

  const monthsWithData = useMemo(() => {
    const s = new Set<number>()
    Object.values(qty).forEach(byMonth => Object.entries(byMonth).forEach(([m, v]) => { if (v > 0) s.add(Number(m)) }))
    return s
  }, [qty])

  const hasData = useCallback((fid: string) => sumMonths(qty[fid]) > 0, [qty])
  const viewQty = (fid: string) => (activeMonth === 0 ? sumMonths(qty[fid]) : qty[fid]?.[activeMonth] ?? 0)
  const rowKg = (f: EmissionFactor) => viewQty(f.id) * f.factorTotal
  const sectionKg = (s: SubSection) => s.factors.reduce((sum, f) => sum + rowKg(f), 0)

  const tabStats = useMemo(() => {
    const stats: Record<string, number> = {}
    for (const fid of Object.keys(qty)) {
      if (!hasData(fid)) continue
      const tab = FACTORS.get(fid)?.category
      if (tab) stats[tab] = (stats[tab] || 0) + 1
    }
    return stats
  }, [qty, hasData])
  const filledSources = Object.values(tabStats).reduce((s, n) => s + n, 0)
  const yearDocs = useMemo(() => docs.filter(d => d.year === year).length, [docs, year])
  const monthsCovered = monthsWithData.size
  const activeScopes = totals.scopes.filter(v => v > 0).length

  // Complétude = moyenne des trois critères de qualité d'un bilan : périmètre couvert,
  // périodicité renseignée et preuves téléversées (une source est prouvée dès qu'elle a
  // au moins un justificatif sur l'exercice). Chaque critère pèse un tiers.
  const scopesPct = Math.round((activeScopes / 3) * 100)
  const monthsPct = months.length ? Math.round((monthsCovered / months.length) * 100) : 0
  const sourcesWithDocs = useMemo(
    () => Object.keys(qty).filter(fid => hasData(fid) && docs.some(d => d.emission_factor_id === fid && d.year === year)).length,
    [qty, docs, year, hasData],
  )
  const docsPct = filledSources > 0 ? Math.round((sourcesWithDocs / filledSources) * 100) : 0
  const completenessPct = Math.round((scopesPct + monthsPct + docsPct) / 3)

  // Year-on-year change against the previous bilan of the site (when there is one)
  const previousTotal = useMemo(
    () => (previous ? Object.values(previous.kgByFactor).reduce((s, v) => s + v, 0) : 0),
    [previous],
  )
  const deltaPct = previous && previousTotal > 0 && totals.total > 0
    ? ((totals.total - previousTotal) / previousTotal) * 100
    : null

  const visibleFactors = (s: SubSection) =>
    showAll && !locked ? s.factors : s.factors.filter(f => hasData(f.id) || pinned.has(f.id))

  const docsFor = (fid: string) =>
    docs.filter(d => d.emission_factor_id === fid && d.year === year && (activeMonth === 0 || d.month === activeMonth))

  const ghgBreakdown = useMemo(() => {
    const map: Record<string, number> = {}
    const iso: Record<string, number> = {}
    for (const [fid, byMonth] of Object.entries(qty)) {
      const si = FACTORS.get(fid)
      if (!si?.ghgCategory) continue
      const q = sumMonths(byMonth)
      if (!q) continue
      const up = q * upstreamPerUnit(si)
      const add = (cat: string, isoCode: string, kg: number) => {
        if (!kg) return
        map[cat] = (map[cat] || 0) + kg
        const isoKey = `${isoCode} — ${cat.split(' ').slice(1).join(' ')}`
        iso[isoKey] = (iso[isoKey] || 0) + kg
      }
      add(si.ghgCategory, si.isoCategory, q * si.factorTotal - up)
      add(UPSTREAM_GHG_CATEGORY, UPSTREAM_ISO_CATEGORY, up)
    }
    return {
      ghg: Object.entries(map).sort((a, b) => b[1] - a[1]),
      iso: Object.entries(iso).sort((a, b) => a[0].localeCompare(b[0])),
    }
  }, [qty])

  /* ---- Copilote ---- */
  const ctx: Context = useMemo(() => ({
    sector: assessment?.company_sector ?? null,
    siteType: assessment?.site_type ?? null,
    country: assessment?.site_country ?? null,
    surface: Number(assessment?.site_surface) || null,
  }), [assessment])
  const answers = useMemo(() => resolveAnswers(profile.answers, ctx), [profile.answers, ctx])
  const plan = useMemo(() => buildPlan(answers, ctx, library, qty), [answers, ctx, library, qty])
  const screening = useMemo(() => ({ ...defaultScreening(ctx), ...profile.scope3 }), [ctx, profile.scope3])
  const scope3 = useMemo(() => screenScope3(ctx, library, qty, screening), [ctx, library, qty, screening])
  const hints = useMemo(
    () => [
      ...buildHints({ plan, factors: library, qty, docs, year, months, ctx, previous }),
      ...(profile.confirmed ? scope3Hints(scope3) : []),
    ],
    [plan, library, qty, docs, year, months, ctx, previous, profile.confirmed, scope3],
  )
  const analysis = useMemo(() => analyse(plan, library, qty), [plan, library, qty])
  const checks = useMemo(
    () => checklist({ profileConfirmed: profile.confirmed, plan, hints, saved: !dirty, hasData: totals.total > 0, hasPrevious: !!previous, notes: profile.notes, scope3 }),
    [profile.confirmed, plan, hints, dirty, totals.total, previous, profile.notes, scope3],
  )
  const factorsById = useMemo(() => new Map(library.map(f => [f.id, f])), [library])
  const checksOk = checks.filter(c => c.ok).length
  const openCopilot = (view: CopilotView) => { setCopilotView(view); setCopilotOpen(true) }

  /* ---- Référentiel de facteurs (source principale + surcharges + PRG) ---- */
  const refSettings = reference.settings
  const refLibrary = useMemo(
    () => new Map(library.map(f => [f.id, { subcategory: f.subcategory, source: f.source, factorTotal: f.factorTotal }])),
    [library],
  )
  const kgByFactor = useMemo(() => {
    const map = new Map<string, number>()
    for (const [fid, byMonth] of Object.entries(qty)) {
      const f = FACTORS.get(fid)
      if (!f) continue
      const kg = sumMonths(byMonth) * f.factorTotal
      if (kg > 0) map.set(fid, kg)
    }
    return map
  }, [qty]) // eslint-disable-line react-hooks/exhaustive-deps
  // Which sources actually cover each subcategory — drives the per-subcategory expected source.
  const factorCoverage = useMemo(() => sourceCoverage(library), [library])
  const refCoverage = useMemo(
    () => coverageOf(refSettings, refLibrary, kgByFactor, factorCoverage),
    [refSettings, refLibrary, kgByFactor, factorCoverage],
  )
  const mismatchCount = useMemo(() => {
    let n = 0
    for (const fid of kgByFactor.keys()) {
      const f = FACTORS.get(fid)
      if (f && geographyMismatch(f.region, assessment?.site_country ?? null)) n++
    }
    return n
  }, [kgByFactor, assessment]) // eslint-disable-line react-hooks/exhaustive-deps
  const refProposals = useMemo<ProposedSwap[]>(() => {
    const out: ProposedSwap[] = []
    const country = assessment?.site_country ?? null
    const candidates = library.filter(f => f.status === 'active').map(c => ({
      id: c.id, name: c.name, nameFr: c.nameFr, subcategory: c.subcategory, source: c.source, region: c.region,
      unit: c.unit, factorTotal: c.factorTotal, isRecommended: c.isRecommended,
    }))
    for (const [fid, kg] of kgByFactor) {
      const f = FACTORS.get(fid)
      if (!f) continue
      const domain = domainOfSubcategory(f.subcategory)
      if (!domain) continue
      const target = expectedSource(refSettings, domain, f.subcategory, factorCoverage)
      if (sourceOf(f.source) === target) continue
      const q = sumMonths(qty[fid])
      const swap = proposeSwap(
        { id: f.id, name: f.name, nameFr: f.nameFr, subcategory: f.subcategory, source: f.source, region: f.region, unit: f.unit, factorTotal: f.factorTotal },
        candidates, target, country,
      )
      out.push({
        fromId: fid, fromName: f.nameFr, fromSource: f.source,
        toId: swap?.id ?? null, toName: swap?.nameFr ?? null, toSource: swap?.source ?? null,
        status: swap ? 'aligned' : 'no_equivalent',
        domain,
        beforeKg: kg, afterKg: swap ? q * swap.factorTotal : kg,
      })
    }
    return out.sort((a, b) => Number(!!b.toId) - Number(!!a.toId))
  }, [kgByFactor, qty, library, refSettings, assessment]) // eslint-disable-line react-hooks/exhaustive-deps

  const openReference = (tab: RefTab, highlightDomains: DomainKey[] = []) => {
    setRefTab(tab)
    setRefHighlight(highlightDomains)
    setRefOpen(true)
  }

  const saveReference = async (next: FactorReferenceSettings) => {
    try {
      const res = await fetch(`/api/assessments/${assessmentId}/factor-reference`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error(res.status === 409 ? 'Référentiel verrouillé' : 'Enregistrement impossible', { description: data?.error })
        return false
      }
      setReference(data)
      toast.success('Référentiel enregistré', { description: 'Les badges de source et la couverture sont à jour.' })
      return true
    } catch {
      toast.error('Erreur de connexion au serveur.')
      return false
    }
  }

  const applyAlign = async (fromIds: string[]) => {
    const pairs = refProposals
      .filter(p => p.toId && fromIds.includes(p.fromId))
      .map(p => ({ from: p.fromId, to: p.toId as string }))
    if (!pairs.length) return false
    try {
      const res = await fetch('/api/emissions/align', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assessmentId: Number(assessmentId), pairs }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error('Remplacement impossible', { description: data?.error })
        return false
      }
      toast.success('Facteurs remplacés', {
        description: `${plural(Number(data?.moved) || pairs.length, 'ligne recalculée', 'lignes recalculées')} avec la source prévue, quantités inchangées.`,
      })
      await Promise.all([load(), loadDocuments()])
      return true
    } catch {
      toast.error('Erreur de connexion au serveur.')
      return false
    }
  }

  /* ---- Editing ---- */
  const setQuantity = (fid: string, month: number, value: number) =>
    setQty(prev => ({ ...prev, [fid]: { ...prev[fid], [month]: value } }))

  const onInput = (fid: string, value: string) => {
    if (value !== '' && !/^\d*[.,]?\d*$/.test(value)) return
    const key = `${fid}_${activeMonth}`
    setRaw(prev => ({ ...prev, [key]: value }))
    const parsed = parseFloat(value.replace(',', '.'))
    setQuantity(fid, activeMonth, Number.isFinite(parsed) ? parsed : 0)
  }

  const onBlurInput = (fid: string) => {
    const key = `${fid}_${activeMonth}`
    setRaw(prev => { const next = { ...prev }; delete next[key]; return next })
  }

  const addFactor = (f: EmissionFactor) => {
    setPinned(prev => new Set(prev).add(f.id))
    if (activeMonth === 0) setActiveMonth(startMonth)
    setFocusId(f.id)
  }

  /** Copilote / global search: show a factor in its tab, ready to type */
  const revealFactor = (f: EmissionFactor, month?: number) => {
    setActiveTab(f.category)
    setPinned(prev => new Set(prev).add(f.id))
    setActiveMonth(month ?? (activeMonth === 0 ? startMonth : activeMonth))
    setFocusId(f.id)
  }

  const saveProfile = async (next: Answers) => {
    try {
      const res = await fetch(`/api/assessments/${assessmentId}/profile`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answers: next }),
      })
      if (!res.ok) throw new Error()
      const p = await res.json()
      setProfile(prev => ({ ...prev, answers: p.answers, confirmed: true, inherited: false }))
      toast.success('Profil d’activité enregistré', { description: 'Votre plan de collecte est prêt.' })
      return true
    } catch {
      toast.error('Enregistrement du profil impossible.')
      return false
    }
  }

  const putProfile = async (body: Record<string, unknown>) => {
    const res = await fetch(`/api/assessments/${assessmentId}/profile`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error)
    return res.json()
  }

  const saveScope3 = async (next: Scope3Screening) => {
    try {
      const p = await putProfile({ scope3: next })
      setProfile(prev => ({ ...prev, scope3: p.scope3, scope3Saved: true }))
      toast.success('Analyse du scope 3 enregistrée', { description: 'L’expert verra vos exclusions et leurs motifs.' })
      return true
    } catch (e) {
      toast.error((e as Error).message || 'Enregistrement impossible.')
      return false
    }
  }

  /** Explanation of a Copilote alert for the expert; an empty text removes it */
  const justifyHint = async (hintId: string, text: string) => {
    const notes: Notes = { ...profile.notes }
    const title = hints.find(h => h.id === hintId)?.title
    if (text.trim()) notes[hintId] = { text: text.trim(), at: new Date().toISOString(), title }
    else delete notes[hintId]
    try {
      const p = await putProfile({ notes })
      setProfile(prev => ({ ...prev, notes: p.notes }))
      toast.success(text.trim() ? 'Justification enregistrée' : 'Justification retirée')
      return true
    } catch {
      toast.error('Enregistrement impossible.')
      return false
    }
  }

  const gotoHint = (h: Hint) => {
    const f = h.factorId ? FACTORS.get(h.factorId) : undefined
    if (!f) return
    setCopilotOpen(false)
    if (h.id.startsWith('proof:')) {
      if (h.month) setActiveMonth(h.month)
      setDocFactor({ id: f.id, name: f.nameFr })
      setDocOpen(true)
      return
    }
    revealFactor(f, h.month)
  }

  const replaceFactor = async (fromId: string, toId: string) => {
    try {
      const res = await fetch('/api/emissions/replace', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assessmentId: Number(assessmentId), from: fromId, to: toId }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) { toast.error('Remplacement impossible', { description: data?.error }); return }
      toast.success('Facteur remplacé', { description: 'Quantités et justificatifs transférés, bilan recalculé.' })
      await Promise.all([load(), loadDocuments()])
    } catch {
      toast.error('Erreur de connexion au serveur.')
    }
  }

  const unpin = (fid: string) => setPinned(prev => { const next = new Set(prev); next.delete(fid); return next })

  useEffect(() => {
    if (!focusId) return
    const t = setTimeout(() => {
      const el = document.getElementById(`qty-${focusId}`) as HTMLInputElement | null
      el?.focus()
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      setFocusId(null)
    }, 80)
    return () => clearTimeout(t)
  }, [focusId])

  const discard = () => { setQty(saved); setRaw({}) }

  /* ---- Save ---- */
  const save = useCallback(async () => {
    if (!assessment || locked || saving) return
    setSaving(true)
    const snapshot = clean(qty)
    const entries = Object.entries(snapshot).flatMap(([fid, byMonth]) =>
      Object.entries(byMonth).map(([m, v]) => ({ emissionFactorId: fid, quantity: v, month: Number(m), year: assessment.year })),
    )
    try {
      const res = await fetch('/api/emissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assessmentId: assessment.id, entries }),
      })
      if (res.ok) {
        setQty(snapshot)
        setSaved(snapshot)
        setRaw({})
        setOutOfPeriod(0)
        setSavedAt(new Date())
        toast.success('Bilan enregistré', { description: `${plural(entries.length, 'saisie')} sur ${periodLabel.toLowerCase()}.` })
      } else {
        const data = await res.json().catch(() => null)
        toast.error(res.status === 409 ? 'Bilan verrouillé' : 'Enregistrement impossible', {
          description: data?.error || 'Réessayez dans un instant.',
        })
        if (res.status === 409) load()
      }
    } catch {
      toast.error('Erreur de connexion au serveur.', { description: 'Vos saisies sont conservées sur cette page.' })
    } finally {
      setSaving(false)
    }
  }, [assessment, locked, saving, qty, periodLabel, load])

  /* ---- Unsaved-changes guards: tab close, in-app links, Ctrl/⌘+S ---- */
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || a.target === '_blank' || e.metaKey || e.ctrlKey || a.origin !== window.location.origin) return
      if (a.pathname === window.location.pathname) return
      if (!window.confirm('Vous avez des modifications non enregistrées. Quitter la page sans enregistrer ?')) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [dirty])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (dirty) save()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dirty, save])

  /* ---- Attestation request ---- */
  const canRequest = !locked && !dirty && savedTotal > 0
  const requestBlocker = savedTotal <= 0
    ? 'Saisissez et enregistrez au moins une donnée d’activité pour demander l’attestation.'
    : dirty ? 'Enregistrez vos modifications avant de demander l’attestation.' : null

  const handleCertRequest = async () => {
    setCertSubmitting(true)
    try {
      const res = await fetch('/api/certifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assessmentId: Number(assessmentId), message: certMessage }),
      })
      if (res.ok) {
        setCertOpen(false)
        setCertMessage('')
        toast.success('Demande d’attestation envoyée', { description: 'Hyra Carbone va planifier l’audit terrain et vous contacter.' })
        await load()
      } else {
        const data = await res.json().catch(() => null)
        toast.error('Demande impossible', { description: data?.error || 'Réessayez dans un instant.' })
      }
    } catch {
      toast.error('Erreur de connexion au serveur.')
    }
    setCertSubmitting(false)
  }

  /* ============================================================
     STATES
     ============================================================ */
  if (status === 'loading') return <DetailSkeleton />

  if (status === 'notfound' || status === 'error') {
    return (
      <div className="mx-auto max-w-lg py-16">
        <EmptyState
          icon={status === 'notfound' ? FileSearch : AlertTriangle}
          title={status === 'notfound' ? 'Bilan introuvable' : 'Impossible de charger le bilan'}
          description={status === 'notfound'
            ? 'Ce bilan n’existe pas ou n’appartient pas à votre entreprise.'
            : 'Vérifiez votre connexion puis réessayez.'}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {status === 'error' && (
                <Button onClick={() => { setStatus('loading'); load(); loadDocuments() }}><RotateCcw /> Réessayer</Button>
              )}
              <Button asChild variant="outline"><Link href="/dashboard/assessments"><ArrowLeft /> Bilans carbone</Link></Button>
            </div>
          }
        />
      </div>
    )
  }

  const a = assessment!
  const total = fmtCO2(totals.total, unit)
  const tabSections = sectionsByTab[activeTab] || []
  const tabMeta = TABS.find(t => t.id === activeTab)!
  const tabKg = tabSections.reduce((s, sec) => s + sectionKg(sec), 0)
  const viewLabel = activeMonth === 0 ? `cumul ${fullYear ? year : 'de la période'}` : `${MONTHS_FR[activeMonth - 1]} ${year}`
  const readOnlyCells = locked || activeMonth === 0

  /* ============================================================
     RENDER
     ============================================================ */
  return (
    <Stagger className="space-y-6">
      {/* ---- HEADER ---- */}
      <Reveal>
        <Link
          href="/dashboard/assessments"
          className="mb-4 inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-ink-500 transition-colors hover:text-forest-800"
        >
          <ArrowLeft className="size-3.5" /> Bilans carbone
        </Link>
        <PageHeader
          eyebrow="Bilan carbone"
          title={<span className="[text-wrap:balance]">{a.name}</span>}
          description={<>{a.site_name} · {periodLabel}</>}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {!locked && (
                <span className="mr-1 hidden items-center gap-1.5 text-xs text-ink-500 sm:inline-flex" aria-live="polite">
                  {dirty ? (
                    <><span className="size-1.5 rounded-full bg-amber-500" /> Modifications non enregistrées</>
                  ) : savedAt ? (
                    <><Check className="size-3.5 text-forest-600" /> Enregistré à {savedAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</>
                  ) : null}
                </span>
              )}
              <Button variant={showSummary ? 'primary' : 'outline'} onClick={() => setShowSummary(v => !v)} aria-pressed={showSummary}>
                <BarChart3 /> Synthèse
              </Button>
              {!locked && (
                <Button variant="gold" onClick={save} disabled={!dirty || saving}>
                  {saving ? <Loader2 className="animate-spin" /> : <Save />}
                  {saving ? 'Enregistrement…' : 'Enregistrer'}
                </Button>
              )}
            </div>
          }
        />
      </Reveal>

      {/* ---- CERTIFICATION / LOCK BANNER ---- */}
      <Reveal>
        {a.certification_lock === 'attestation_issued' ? (
          <Card className="flex flex-col gap-4 border-gold-200 bg-gradient-to-r from-gold-50 to-white px-5 py-4 sm:flex-row sm:items-center sm:px-6">
            <div className="flex min-w-0 flex-1 items-start gap-4 sm:items-center">
              <span className="flex size-11 flex-shrink-0 items-center justify-center rounded-xl bg-forest-900 text-gold-300">
                <Award className="size-5" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <p className="font-display text-lg text-forest-900">Attestation de Validation délivrée</p>
                <p className="text-xs text-ink-500">Audité sur site par Hyra Carbone et attesté. Les données du bilan sont figées : le dossier est complet.</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <CertStatusBadge status="attestation_issued" />
              <Button asChild variant="outline" size="sm" className="h-10 sm:h-8">
                <Link href="/dashboard/attestations">Voir l’attestation <ArrowRight /></Link>
              </Button>
            </div>
          </Card>
        ) : locked ? (
          <Card className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <span className="flex size-8 flex-shrink-0 items-center justify-center rounded-lg bg-ivory-100 text-gold-600 ring-1 ring-ivory-300">
                <Lock className="size-4" strokeWidth={1.9} />
              </span>
              <p className="min-w-0 flex-1 text-[13px] font-semibold leading-snug text-forest-900">
                Données verrouillées pendant la demande d’attestation
                <span className="ml-1.5 hidden font-normal text-ink-500 lg:inline">
                  L’agent Hyra Carbone audite exactement ce qui a été soumis.
                </span>
              </p>
            </div>
            <div className="flex flex-shrink-0 items-center justify-between gap-2 pl-10 sm:justify-end sm:pl-0">
              <CertStatusBadge status={a.certification_lock!} />
              <Button asChild variant="outline" size="sm" className="h-8 px-3 text-[12px]">
                <Link href="/dashboard/attestations">Suivre <ArrowRight className="size-3.5" /></Link>
              </Button>
            </div>
          </Card>
        ) : (
          <Card
            className={cn(
              'flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:px-6',
              certStatus === 'rejected' ? 'border-red-200' : 'border-transparent bg-forest-900 bg-forest-grain text-ivory-50 shadow-lifted',
            )}
          >
            <div className="flex min-w-0 flex-1 items-start gap-4 sm:items-center">
              <span className={cn(
                'flex size-11 flex-shrink-0 items-center justify-center rounded-xl',
                certStatus === 'rejected' ? 'bg-red-50 text-red-600 ring-1 ring-red-100' : 'bg-gold-500/15 text-gold-300 ring-1 ring-gold-400/40',
              )}>
                <Shield className="size-5" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <p className={cn('font-display text-lg', certStatus === 'rejected' ? 'text-forest-900' : 'text-ivory-50')}>
                  {certStatus === 'rejected' ? 'Demande d’attestation refusée' : 'Demander l’Attestation de Validation'}
                </p>
                <p className={cn('text-xs', certStatus === 'rejected' ? 'text-ink-500' : 'text-forest-100/75')}>
                  {requestBlocker ?? (certStatus === 'rejected'
                    ? 'Corrigez vos données et vos justificatifs, puis soumettez une nouvelle demande.'
                    : 'Audit terrain réalisé par un agent Hyra Carbone, puis délivrance de l’Attestation de Validation qui rend le dossier complet.')}
                </p>
              </div>
            </div>
            <Button
              variant={certStatus === 'rejected' ? 'primary' : 'gold'}
              onClick={() => setCertOpen(true)}
              disabled={!canRequest}
              className="h-11 sm:h-10"
            >
              {certStatus === 'rejected' ? 'Nouvelle demande' : 'Demander l’attestation'} <ArrowRight />
            </Button>
          </Card>
        )}
      </Reveal>

      {outOfPeriod > 0 && !locked && (
        <Reveal>
          <p className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-xs leading-relaxed text-amber-800">
            <AlertTriangle className="mt-0.5 size-4 flex-shrink-0" />
            <span>
              {plural(outOfPeriod, 'saisie ancienne', 'saisies anciennes')} hors de la période du bilan ({periodLabel.toLowerCase()})
              {outOfPeriod > 1 ? ' ne sont pas affichées et seront retirées' : ' n’est pas affichée et sera retirée'} à la prochaine sauvegarde.
            </span>
          </p>
        </Reveal>
      )}

      {archived > 0 && (
        <Reveal>
          <p className="flex items-start gap-2.5 rounded-2xl border border-ivory-300 bg-ivory-50 px-5 py-3 text-xs leading-relaxed text-ink-600">
            <Info className="mt-0.5 size-4 flex-shrink-0 text-forest-600" />
            <span>
              {plural(archived, 'source s’appuie', 'sources s’appuient')} sur un facteur archivé, absent de la bibliothèque actuelle :
              les valeurs d’origine sont conservées et restent comptées dans le bilan.
            </span>
          </p>
        </Reveal>
      )}

      {/* ---- TOTALS ---- */}
      <Reveal className="space-y-3">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-forest-950 text-ivory-50 shadow-lifted">
            <div aria-hidden className="absolute inset-0 bg-forest-grain" />
            <div aria-hidden className="absolute -right-20 -top-24 size-72 rounded-full bg-gold-400/[0.14] blur-3xl" />
            <div aria-hidden className="absolute -bottom-28 -left-16 size-64 rounded-full bg-forest-400/25 blur-3xl" />

            <div className="relative p-5 sm:p-6">
              <div className="flex items-start justify-between gap-5">
                <div className="min-w-0">
                  <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-gold-300/90 sm:text-[10.5px] sm:tracking-[0.2em]">
                    Empreinte carbone · {fullYear ? `Année ${year}` : 'Période'}
                  </p>
                  <div className="mt-3 flex flex-wrap items-end gap-x-3 gap-y-2">
                    <span className="font-display text-[44px] font-light leading-none tabular-nums sm:text-[56px]">
                      {total.value}
                    </span>
                    <span className="pb-1.5 text-sm font-medium text-forest-100/70">{total.unit}</span>
                    {deltaPct !== null && (
                      <span
                        className={cn(
                          'mb-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums',
                          deltaPct <= 0
                            ? 'border-emerald-300/25 bg-emerald-400/10 text-emerald-200'
                            : 'border-amber-300/25 bg-amber-400/10 text-amber-200',
                        )}
                      >
                        {deltaPct <= 0 ? <ArrowDownRight className="size-3" /> : <ArrowUpRight className="size-3" />}
                        {Math.abs(deltaPct).toFixed(1).replace('.', ',')} % vs {previous?.year}
                      </span>
                    )}
                  </div>
                  <p className="mt-2.5 text-xs text-forest-100/65">
                    {filledSources ? plural(filledSources, 'source renseignée', 'sources renseignées') : 'Aucune donnée saisie'} · {periodLabel}
                  </p>
                </div>

                {/* Completeness ring — two objective criteria, explained in the popover */}
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label={`Complétude des données : ${completenessPct} %. Voir le détail du calcul.`}
                      className="group relative flex size-[78px] flex-shrink-0 items-center justify-center rounded-full outline-none transition-transform hover:scale-[1.03] focus-visible:ring-2 focus-visible:ring-gold-300 focus-visible:ring-offset-2 focus-visible:ring-offset-forest-950"
                    >
                      <svg viewBox="0 0 36 36" className="absolute inset-0 size-full -rotate-90" aria-hidden>
                        <defs>
                          <linearGradient id="completeness-ring" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#F2E7D3" />
                            <stop offset="55%" stopColor="#E2BE7E" />
                            <stop offset="100%" stopColor="#C99A4A" />
                          </linearGradient>
                        </defs>
                        <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="2.5" />
                        <circle
                          cx="18" cy="18" r="15.5" fill="none" stroke="url(#completeness-ring)" strokeWidth="2.5" strokeLinecap="round"
                          strokeDasharray={`${(completenessPct / 100) * 97.39} 97.39`}
                          className="transition-all duration-700"
                        />
                      </svg>
                      <span className="relative text-center">
                        <span className="block font-display text-lg leading-none tabular-nums text-gold-200">{completenessPct}%</span>
                        <span className="mt-1 block text-[7px] font-semibold uppercase tracking-[0.05em] text-forest-100/55">complétude</span>
                      </span>
                      <span className="absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full border border-white/20 bg-forest-900 text-forest-100/70 transition-colors group-hover:text-gold-200">
                        <Info className="size-2.5" />
                      </span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="end" sideOffset={10} className="w-[min(350px,calc(100vw-24px))] p-4">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-gold-600">Complétude des données</p>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="font-display text-2xl text-forest-900">{completenessPct} %</span>
                      <span className="text-[11px] text-ink-400">moyenne de 3 critères</span>
                    </div>
                    <dl className="mt-3 space-y-2">
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-ivory-300 bg-ivory-50 px-3 py-2">
                        <dt className="text-xs text-ink-600">Périmètre — scopes avec émissions</dt>
                        <dd className="text-xs font-semibold tabular-nums text-forest-900">{activeScopes}/3 · {scopesPct} %</dd>
                      </div>
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-ivory-300 bg-ivory-50 px-3 py-2">
                        <dt className="text-xs text-ink-600">Périodicité — mois renseignés</dt>
                        <dd className="text-xs font-semibold tabular-nums text-forest-900">{monthsCovered}/{months.length} · {monthsPct} %</dd>
                      </div>
                      <div className={cn(
                        'flex items-center justify-between gap-3 rounded-xl border px-3 py-2',
                        docsPct >= 100 ? 'border-forest-200 bg-forest-50' : 'border-amber-200 bg-amber-50',
                      )}>
                        <dt className="flex items-center gap-1.5 text-xs text-ink-600">
                          <Paperclip className="size-3 text-ink-400" />
                          Preuves — sources avec justificatif
                        </dt>
                        <dd className={cn('text-xs font-semibold tabular-nums', docsPct >= 100 ? 'text-forest-800' : 'text-amber-800')}>
                          {sourcesWithDocs}/{filledSources} · {docsPct} %
                        </dd>
                      </div>
                    </dl>
                    <p className="mt-2.5 text-[11px] leading-relaxed text-ink-500">
                      Chaque critère pèse un tiers. Une source compte comme prouvée dès qu’au moins un
                      justificatif est téléversé pour elle sur l’exercice.
                    </p>
                    <button
                      type="button"
                      onClick={() => openCopilot('checks')}
                      className="mt-3 flex w-full items-center justify-between gap-3 rounded-xl border border-ivory-300 bg-white px-3 py-2 text-left transition-colors hover:border-forest-300 hover:bg-ivory-50"
                    >
                      <span className="text-xs text-ink-600">Contrôles qualité</span>
                      <span className="flex items-center gap-1 text-xs font-semibold tabular-nums text-forest-900">
                        {checksOk}/{checks.length} <ArrowRight className="size-3.5 text-ink-400" />
                      </span>
                    </button>
                  </PopoverContent>
                </Popover>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2">
                {[
                  { label: 'Sources', value: String(filledSources), sub: 'renseignées', Icon: CircleDot },
                  { label: 'Mois saisis', value: `${monthsCovered}/${months.length}`, sub: 'sur la période', Icon: CalendarRange },
                  { label: 'Justificatifs', value: String(yearDocs), sub: yearDocs > 1 ? 'documents' : 'document', Icon: FileCheck2 },
                ].map(k => (
                  <div
                    key={k.label}
                    className="rounded-xl border border-white/10 bg-white/[0.045] px-3 py-2.5 transition-colors hover:bg-white/[0.07]"
                  >
                    <p className="flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-forest-100/55">
                      <k.Icon className="size-3 text-gold-300/80" /> {k.label}
                    </p>
                    <p className="mt-1.5 font-display text-xl tabular-nums text-ivory-50">{k.value}</p>
                    <p className="text-[10px] text-forest-100/50">{k.sub}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <Card className="flex flex-col p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-600">Répartition par scope</p>
                <p className="mt-1 text-xs text-ink-500">Lecture rapide de la contribution de chaque périmètre.</p>
              </div>
              <span className="flex-shrink-0 whitespace-nowrap rounded-full bg-ivory-100 px-2.5 py-1 text-[11px] font-semibold text-ink-500">{periodLabel}</span>
            </div>
            <div className="mt-4 space-y-3.5">
              {SCOPES.map(s => {
                const kg = totals.scopes[s.scope - 1]
                const pct = totals.total > 0 ? (kg / totals.total) * 100 : 0
                return (
                  <div key={s.scope} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2 font-medium text-ink-700">
                        <span className={cn('size-2.5 flex-shrink-0 rounded-full', s.bg)} />
                        <span className="truncate">{s.label}</span>
                        <span className="hidden text-xs text-ink-400 sm:inline">· {s.name}</span>
                      </span>
                      <span className="flex flex-shrink-0 items-baseline gap-2">
                        <span className="text-[11px] tabular-nums text-ink-400">{fmtPct(kg, totals.total)}</span>
                        <span className="font-semibold tabular-nums text-forest-900">{fmtCO2(kg, unit).value} <span className="text-[11px] font-normal text-ink-400">{fmtCO2(kg, unit).unit}</span></span>
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-ivory-200">
                      <div className={cn('h-full rounded-full transition-all duration-700', s.bg)} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>

            <p className="mt-auto border-t border-ivory-200 pt-3 text-[11px] leading-relaxed text-ink-400">
              L’amont des combustibles et de l’électricité (extraction, raffinage, transport) est compté en scope 3.
            </p>
          </Card>
        </div>
      </Reveal>

      {/* ---- COPILOTE ---- */}
      {!locked && library.length > 0 && (
        <Reveal>
          <CopilotCard confirmed={profile.confirmed} plan={plan} hints={hints} notes={profile.notes} checks={checks} analysis={analysis} onOpen={openCopilot} />
        </Reveal>
      )}

      {/* ---- RÉFÉRENTIEL DE FACTEURS ---- */}
      {library.length > 0 && (
        <Reveal>
          <FactorReferenceCard
            settings={refSettings}
            saved={reference.saved}
            frozenAt={reference.frozenAt}
            coverage={refCoverage}
            mismatchCount={mismatchCount}
            proposals={refProposals}
            locked={locked}
            country={a.site_country}
            onOpen={openReference}
            onAlign={() => setAlignOpen(true)}
          />
        </Reveal>
      )}

      {/* ---- GHG / ISO SUMMARY (modal) ---- */}
      <Dialog open={showSummary} onOpenChange={setShowSummary}>
        <DialogContent
          eyebrow="Synthèse"
          title="GHG Protocol · ISO 14069"
          description={`Répartition des émissions de ${a.name} (${periodLabel.toLowerCase()}).`}
          size="xl"
          meta={<Badge tone="forest">{co2(totals.total, unit)} · {periodLabel}</Badge>}
        >
          <div className="space-y-6">
            <div className="grid gap-3 sm:grid-cols-3">
              {SCOPES.map(sc => {
                const kg = totals.scopes[sc.scope - 1]
                const pct = totals.total > 0 ? (kg / totals.total) * 100 : 0
                return (
                  <div key={sc.scope} className="rounded-2xl border border-ivory-300 bg-ivory-50/80 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-xs font-semibold text-ink-700">
                        <span className={cn('size-2.5 rounded-full', sc.bg)} />
                        {sc.label}
                      </span>
                      <span className="text-[11px] tabular-nums text-ink-400">{fmtPct(kg, totals.total)}</span>
                    </div>
                    <p className="mt-2 font-display text-2xl tabular-nums text-forest-900">
                      {fmtCO2(kg, unit).value} <span className="font-sans text-xs text-ink-400">{fmtCO2(kg, unit).unit}</span>
                    </p>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ivory-200">
                      <div className={cn('h-full rounded-full', sc.bg)} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {([['GHG Protocol — catégories', ghgBreakdown.ghg], ['ISO 14069 — postes', ghgBreakdown.iso]] as const).map(([heading, rows]) => (
                <div key={heading} className="rounded-2xl border border-ivory-300 bg-white p-4">
                  <h3 className="mb-3 flex items-center justify-between gap-3 border-b border-ivory-200 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-500">
                    <span>{heading}</span>
                    <span className="rounded-full bg-ivory-100 px-2 py-0.5 text-[10px] tabular-nums text-ink-400">{rows.length}</span>
                  </h3>
                  <div className="space-y-1">
                    {rows.map(([cat, kg]) => (
                      <div key={cat} className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-ivory-50">
                        <span className="min-w-0 text-ink-700">{cat}</span>
                        <span className="flex flex-shrink-0 items-baseline gap-2">
                          <span className="text-[11px] tabular-nums text-ink-400">{fmtPct(kg, totals.total)}</span>
                          <span className="w-28 text-right font-semibold tabular-nums text-forest-900">{co2(kg, unit)}</span>
                        </span>
                      </div>
                    ))}
                    {rows.length === 0 && <p className="py-6 text-center text-sm text-ink-400">Aucune donnée saisie</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ---- PERIOD (year fixed, months of the period) ---- */}
      <Reveal>
        <Card className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:gap-5 sm:px-5">
          <div className="flex flex-shrink-0 items-center gap-2">
            <Calendar className="size-4 text-gold-500" />
            <span className="text-xs font-semibold text-ink-500">Année</span>
            <span className="rounded-lg bg-ivory-100 px-2.5 py-1 text-sm font-semibold tabular-nums text-forest-900">{year}</span>
          </div>
          <span className="hidden h-6 w-px flex-shrink-0 bg-ivory-300 sm:block" />
          <div
            role="group"
            aria-label="Mois affiché"
            className="-mx-1 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {[0, ...months].map(m => {
              const isActive = activeMonth === m
              const filled = m !== 0 && monthsWithData.has(m)
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setActiveMonth(m)}
                  aria-pressed={isActive}
                  title={m === 0 ? `Cumul ${periodLabel.toLowerCase()}` : `${cap(MONTHS_FR[m - 1])}${filled ? ' · données saisies' : ''}`}
                  className={cn(
                    'relative flex h-10 min-w-[44px] flex-shrink-0 items-center justify-center rounded-lg px-2.5 text-xs font-semibold transition-all sm:h-9',
                    isActive
                      ? m === 0 ? 'bg-gold-500 text-forest-950 shadow-soft' : 'bg-forest-900 text-ivory-50 shadow-soft'
                      : m === 0 ? 'text-gold-700 hover:bg-gold-50' : 'text-ink-500 hover:bg-ivory-100 hover:text-forest-900',
                  )}
                >
                  {m === 0 ? 'Cumul' : cap(MONTHS_SHORT_FR[m - 1])}
                  {filled && (
                    <span
                      className={cn('absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full', isActive ? 'bg-gold-300' : 'bg-forest-500')}
                      aria-hidden
                    />
                  )}
                </button>
              )
            })}
          </div>
          {activeMonth === 0 && (
            <Badge tone="gold" className="self-start sm:self-auto">Lecture seule · cumul</Badge>
          )}
        </Card>
      </Reveal>

      {/* ---- CATEGORY TABS ---- */}
      <Reveal>
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList aria-label="Catégories d’émissions">
            {TABS.map(tab => {
              const n = tabStats[tab.id] || 0
              return (
                <TabsTrigger key={tab.id} value={tab.id} className="group">
                  <tab.icon className="text-ink-400 group-data-[state=active]:text-gold-500" strokeWidth={1.8} />
                  {tab.label}
                  {n > 0 ? (
                    <span
                      className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-forest-50 px-1.5 text-[11px] font-semibold tabular-nums text-forest-700 ring-1 ring-forest-100"
                      aria-label={plural(n, 'source renseignée', 'sources renseignées')}
                    >
                      {n}
                    </span>
                  ) : (
                    <span className="size-1.5 rounded-full bg-ivory-400" aria-label="Aucune source renseignée" />
                  )}
                </TabsTrigger>
              )
            })}
          </TabsList>
        </Tabs>
      </Reveal>

      {/* ---- TAB CONTENT ---- */}
      <section aria-label={tabMeta.label} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <p className="text-sm text-ink-500">
            <span className="font-semibold text-forest-900">{tabMeta.label}</span>
            {' · '}{plural(tabStats[activeTab] || 0, 'source renseignée', 'sources renseignées')}
            {tabKg > 0 && <> · <span className="font-semibold tabular-nums text-forest-900">{co2(tabKg, unit)}</span> ({viewLabel})</>}
          </p>
          {!locked && (
            <div className="flex flex-wrap items-center gap-1">
            <Button variant="outline" size="sm" className="h-10 sm:h-8" onClick={() => setSearchOpen(true)}>
              <Search /> Rechercher une source
            </Button>
            <button
              type="button"
              role="switch"
              aria-checked={showAll}
              onClick={() => {
                const next = !showAll
                setShowAll(next)
                // With every factor displayed the page gets long: collapse the sections that hold no data.
                setCollapsedSections(next
                  ? new Set(tabSections.filter(s => !s.factors.some(f => hasData(f.id))).map(s => s.id))
                  : new Set())
              }}
              className="inline-flex min-h-10 items-center gap-2.5 rounded-xl px-2 text-xs font-semibold text-ink-600 hover:text-forest-900"
            >
              <span className={cn('relative h-5 w-9 rounded-full transition-colors', showAll ? 'bg-forest-700' : 'bg-ivory-400')}>
                <span className={cn('absolute top-0.5 size-4 rounded-full bg-white shadow-soft transition-all', showAll ? 'left-[18px]' : 'left-0.5')} />
              </span>
              Afficher tous les facteurs
            </button>
            </div>
          )}
        </div>

        {locked && tabSections.every(s => visibleFactors(s).length === 0) && (
          <EmptyState icon={tabMeta.icon} title="Aucune donnée dans cette catégorie" description="Rien n’a été saisi ici avant la demande d’attestation." />
        )}

        {tabSections.map(section => {
          const rows = visibleFactors(section)
          if (locked && rows.length === 0) return null
          const sc = scopeStyle(section.scope)
          const kg = sectionKg(section)
          const collapsed = collapsedSections.has(section.id)
          return (
            <Card key={section.id} className="overflow-hidden">
              {/* Section header — click to collapse */}
              <button
                type="button"
                onClick={() => setCollapsedSections(prev => {
                  const next = new Set(prev)
                  if (next.has(section.id)) next.delete(section.id); else next.add(section.id)
                  return next
                })}
                aria-expanded={!collapsed}
                disabled={rows.length === 0}
                className={cn(
                  'flex w-full items-start justify-between gap-4 px-5 py-4 text-left transition-colors sm:px-6',
                  rows.length > 0 && 'hover:bg-ivory-50/70',
                )}
              >
                <span className="min-w-0">
                  <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-bold tracking-[0.02em]', sc.bg, sc.chipText)}>
                    <span aria-hidden className="size-1.5 rounded-full bg-current opacity-70" />
                    Scope {section.scope}
                  </span>
                  <span role="heading" aria-level={3} className="mt-2 block font-display text-[17px] leading-snug text-forest-900">{section.label}</span>
                  {section.description && <span className="mt-0.5 block text-xs text-ink-400">{section.description}</span>}
                  {collapsed && (
                    <span className="mt-1 block text-[11px] text-ink-400">
                      {plural(rows.length, 'facteur masqué', 'facteurs masqués')}
                    </span>
                  )}
                </span>
                <span className="flex flex-shrink-0 items-center gap-2 pt-1">
                  {kg > 0 && (
                    <span className="rounded-full border border-ivory-300 bg-ivory-50 px-3 py-1 text-[12.5px] font-semibold tabular-nums text-forest-900">
                      {co2(kg, unit)}
                    </span>
                  )}
                  {rows.length > 0 && (
                    <ChevronDown className={cn('size-4 text-ink-400 transition-transform', collapsed && '-rotate-90')} />
                  )}
                </span>
              </button>

              {rows.length > 0 && !collapsed && (
                <div className="border-t border-ivory-300">
                  {/* Column headers (desktop) */}
                  <div className="hidden grid-cols-[minmax(0,1fr)_170px_130px_120px_110px] gap-4 bg-ivory-100 px-6 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400 lg:grid xl:grid-cols-[minmax(0,1fr)_200px_150px_130px_110px]">
                    <span>Source d’émission</span>
                    <span className="text-right">Quantité · {activeMonth === 0 ? 'cumul' : MONTHS_SHORT_FR[activeMonth - 1]}</span>
                    <span className="text-right">Facteur</span>
                    <span className="text-right">Total</span>
                    <span className="text-center">Justificatifs</span>
                  </div>
                  <ul className="divide-y divide-ivory-200">
                    {rows.map(f => (
                      <FactorRow
                        key={f.id}
                        factor={f}
                        scope={f.scope}
                        unit={unit}
                        quantity={viewQty(f.id)}
                        raw={raw[`${f.id}_${activeMonth}`]}
                        kg={rowKg(f)}
                        readOnly={readOnlyCells}
                        docCount={docsFor(f.id).length}
                        refBadge={referenceBadge({ subcategory: f.subcategory, source: f.source, region: f.region }, refSettings, a.site_country, reference.saved, factorCoverage)}
                        removable={!locked && !hasData(f.id) && pinned.has(f.id) && !showAll}
                        onInput={v => onInput(f.id, v)}
                        onBlur={() => onBlurInput(f.id)}
                        onRemove={() => unpin(f.id)}
                        onDocs={() => { setDocFactor({ id: f.id, name: f.nameFr }); setDocOpen(true) }}
                      />
                    ))}
                  </ul>
                </div>
              )}

              {!locked && !showAll && !collapsed && (
                <div className={cn('flex items-center justify-between gap-3 px-5 py-3 sm:px-6', rows.length > 0 ? 'border-t border-ivory-200 bg-ivory-50/60' : 'border-t border-dashed border-ivory-300')}>
                  {rows.length === 0 && <p className="text-xs text-ink-400">Aucune source renseignée.</p>}
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-10 sm:h-8"
                    onClick={() => { setPickerSection(section); setPickerOpen(true) }}
                  >
                    <Plus /> Ajouter une source
                  </Button>
                </div>
              )}
            </Card>
          )
        })}
      </section>

      {/* ---- Sticky unsaved-changes bar ---- */}
      {dirty && !locked && (
        <div className="sticky bottom-4 z-30 animate-in fade-in-0 slide-in-from-bottom-4">
          <div
            role="status"
            className="mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-2xl border border-forest-800 bg-forest-900 px-4 py-3 text-ivory-50 shadow-lifted sm:px-5 sm:py-3.5"
          >
            <p className="flex items-center gap-2.5 text-sm">
              <span className="size-2 flex-shrink-0 rounded-full bg-gold-400" />
              <span aria-hidden className="sm:hidden">Non enregistré</span>
              <span className="sr-only sm:not-sr-only">Modifications non enregistrées</span>
              <kbd className="hidden rounded-md border border-forest-700 px-1.5 py-0.5 text-[10px] text-forest-100/70 lg:inline">Ctrl S</kbd>
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={discard} disabled={saving} className="px-3 text-ivory-100 hover:bg-forest-800 hover:text-ivory-50 sm:px-4">
                Annuler
              </Button>
              <Button variant="gold" onClick={save} disabled={saving} className="px-3 sm:px-4">
                {saving ? <Loader2 className="animate-spin" /> : <Save />}
                {saving ? 'Enregistrement…' : 'Enregistrer'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ---- Dialogs ---- */}
      <DocumentsSheet
        open={docOpen}
        onOpenChange={setDocOpen}
        assessmentId={assessmentId}
        factor={docFactor}
        year={year}
        months={months}
        initialMonth={activeMonth}
        docs={docs}
        locked={locked}
        onChanged={loadDocuments}
      />

      <FactorPicker
        section={pickerSection}
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        visibleIds={new Set(pickerSection ? visibleFactors(pickerSection).map(f => f.id) : [])}
        onPick={addFactor}
      />

      <FactorPicker
        section={searchOpen ? {
          id: 'all', label: 'Toutes les sources d’émission', scope: 1,
          description: 'Recherchez dans toute la bibliothèque : mots courants acceptés (gasoil, clim, groupe, bouteille, billet d’avion…).',
          factors: library,
        } : null}
        open={searchOpen}
        onOpenChange={setSearchOpen}
        visibleIds={new Set(Object.keys(qty).filter(hasData))}
        onPick={f => revealFactor(f)}
        global
      />

      {/* Rendered even when the bilan is locked: the sheet is read-only (locked prop) and the
          quality checklist must stay consultable after the dossier is filed. */}
      <CopilotSheet
        open={copilotOpen}
        onOpenChange={setCopilotOpen}
        view={copilotView}
        onViewChange={setCopilotView}
        ctx={ctx}
        siteName={a.site_name}
        savedAnswers={profile.answers}
        answers={answers}
        confirmed={profile.confirmed}
        inherited={profile.inherited}
        locked={locked}
        dirty={dirty}
        plan={plan}
        hints={hints}
        checks={checks}
        analysis={analysis}
        factorsById={factorsById}
        previousYear={previous?.year ?? null}
        onSaveProfile={saveProfile}
        onAddFactor={f => { setCopilotOpen(false); revealFactor(f) }}
        onGoto={gotoHint}
        onReplace={replaceFactor}
        scope3={scope3}
        scope3Saved={profile.scope3Saved}
        onSaveScope3={saveScope3}
        notes={profile.notes}
        onJustify={justifyHint}
      />

      <FactorReferenceDialog
        open={refOpen}
        onOpenChange={setRefOpen}
        initialTab={refTab}
        settings={refSettings}
        saved={reference.saved}
        frozenAt={reference.frozenAt}
        library={library}
        country={a.site_country}
        highlightDomains={refHighlight}
        onSave={saveReference}
      />

      <FactorAlignDialog
        open={alignOpen}
        onOpenChange={setAlignOpen}
        proposals={refProposals}
        currentTotalKg={totals.total}
        unit={unit}
        onApply={applyAlign}
      />

      <Dialog open={certOpen} onOpenChange={setCertOpen}>
        <DialogContent
          eyebrow="Attestation de validation"
          title="Demander l’Attestation de Validation de ce bilan"
          description="Audit terrain organisé et réalisé par Hyra Carbone."
          meta={<Badge tone="forest">{co2(savedTotal, co2UnitFor(savedTotal))} · {periodLabel}</Badge>}
          footer={
            <>
              <Button variant="ghost" onClick={() => setCertOpen(false)}>Annuler</Button>
              <Button onClick={handleCertRequest} disabled={certSubmitting || !canRequest}>
                {certSubmitting ? <Loader2 className="animate-spin" /> : <Shield />}
                {certSubmitting ? 'Envoi en cours…' : 'Envoyer la demande'}
              </Button>
            </>
          }
        >
          <div className="space-y-5">
            <div className="rounded-2xl border border-ivory-300 bg-ivory-50 p-5">
              <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-600">Processus d’attestation</p>
              <ol className="space-y-3">
                {[
                  'Votre demande est transmise à l’équipe Hyra Carbone',
                  'Hyra Carbone fixe la date de l’audit terrain et désigne un agent',
                  'L’agent réalise l’audit et vérifie vos données sur site',
                  'Hyra Carbone délivre l’Attestation de Validation signée : votre dossier est complet',
                ].map((step, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm text-ink-700">
                    <span className="mt-0.5 flex size-5 flex-shrink-0 items-center justify-center rounded-full bg-forest-900 text-[10px] font-bold text-gold-200">{i + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
            </div>
            {profile.confirmed && (
              <div className="rounded-2xl border border-ivory-300 bg-white p-4">
                <div className="mb-2 flex items-center justify-between">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-600">
                    <Sparkles className="size-3.5" /> Contrôles du Copilote
                  </p>
                  <Badge tone={checks.every(c => c.ok) ? 'forest' : 'amber'}>{checks.filter(c => c.ok).length}/{checks.length}</Badge>
                </div>
                <ul className="space-y-1">
                  {checks.filter(c => !c.ok).map(c => (
                    <li key={c.id} className="flex items-start gap-2 text-xs text-ink-600">
                      <AlertTriangle className="mt-0.5 size-3.5 flex-shrink-0 text-amber-600" />
                      <span><span className="font-semibold text-forest-900">{c.label}</span> — {c.detail}</span>
                    </li>
                  ))}
                  {checks.every(c => c.ok) && <li className="text-xs text-forest-700">Tous les contrôles sont validés : dossier prêt pour l’audit.</li>}
                </ul>
                {!checks.every(c => c.ok) && (
                  <Button variant="link" size="sm" className="mt-1 h-auto" onClick={() => { setCertOpen(false); openCopilot('checks') }}>
                    Corriger avec le Copilote <ArrowRight />
                  </Button>
                )}
              </div>
            )}
            <p className="flex items-start gap-2 text-xs text-ink-500">
              <Lock className="mt-0.5 size-3.5 flex-shrink-0 text-gold-600" />
              Pendant l’instruction de la demande d’attestation, les données et justificatifs de ce bilan seront verrouillés.
            </p>
            <div>
              <label htmlFor="cert-message" className="mb-1.5 block text-[13px] font-semibold text-ink-700">
                Message pour l’expert <span className="font-normal text-ink-400">(optionnel)</span>
              </label>
              <Textarea
                id="cert-message"
                value={certMessage}
                onChange={e => setCertMessage(e.target.value)}
                rows={4}
                maxLength={2000}
                placeholder="Précisions sur votre bilan, contraintes d’accès au site, questions…"
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Stagger>
  )
}

/* ============================================================
   FACTOR ROW — grid on desktop, stacked card below md
   ============================================================ */
/** Soft scope chip used on every entry line (the solid pill identifies the section) */
const SCOPE_CHIP: Record<number, string> = {
  1: 'bg-scope1/10 text-scope1-ink ring-scope1/15',
  2: 'bg-scope2/10 text-scope2-ink ring-scope2/15',
  3: 'bg-scope3/10 text-scope3-ink ring-scope3/15',
}

function FactorRow({
  factor, scope, unit, quantity, raw, kg, readOnly, docCount, refBadge, removable, onInput, onBlur, onRemove, onDocs,
}: {
  factor: EmissionFactor
  scope: 1 | 2 | 3
  unit: CO2Unit
  quantity: number
  raw: string | undefined
  kg: number
  readOnly: boolean
  docCount: number
  refBadge: { tone: 'forest' | 'amber' | 'sky' | 'neutral'; label: string; title: string } | null
  removable: boolean
  onInput: (v: string) => void
  onBlur: () => void
  onRemove: () => void
  onDocs: () => void
}) {
  const u = unitLabel(factor.unit)
  const sc = scopeStyle(scope)
  const docButton = (
    <button
      type="button"
      onClick={onDocs}
      aria-label={`Justificatifs — ${factor.nameFr} (${docCount})`}
      className={cn(
        'inline-flex h-10 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-all md:h-8',
        docCount > 0
          ? 'border-forest-200 bg-forest-50 text-forest-700 hover:bg-forest-100'
          : quantity > 0 && !readOnly
            ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
            : 'border-ivory-300 bg-white text-ink-400 hover:border-ivory-400 hover:text-ink-600',
      )}
    >
      {docCount > 0 ? <><Paperclip className="size-3.5" /> {docCount}</> : quantity > 0 && !readOnly ? <><Upload className="size-3.5" /> Ajouter</> : <Paperclip className="size-3.5" />}
    </button>
  )

  return (
    <li className={cn(
      'group relative grid grid-cols-2 items-center gap-x-4 gap-y-3 px-5 py-4 transition-colors sm:px-6 lg:grid-cols-[minmax(0,1fr)_170px_130px_120px_110px] lg:py-3.5 xl:grid-cols-[minmax(0,1fr)_200px_150px_130px_110px]',
      quantity > 0 ? 'bg-forest-50/40' : 'hover:bg-ivory-50/80',
    )}>
      {quantity > 0 && <span aria-hidden className={cn('absolute inset-y-3 left-0 w-[3px] rounded-r-full', sc.bg)} />}
      {/* Source */}
      <div className="col-span-2 flex min-w-0 items-start gap-2 lg:col-span-1">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-snug text-ink-800">{factor.nameFr}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-400">
            <span className={cn('inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold tracking-[0.01em] ring-1 ring-inset', SCOPE_CHIP[scope])}>
              Scope {scope}
            </span>
            <span className="truncate">{factor.region}</span>
            {refBadge && <Badge tone={refBadge.tone} title={refBadge.title}>{refBadge.label}</Badge>}
          </p>
        </div>
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="flex size-10 flex-shrink-0 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-ivory-100 hover:text-forest-800 lg:size-8"
              aria-label={`Détails du facteur — ${factor.nameFr}`}
            >
              <Info className="size-4" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-[min(320px,calc(100vw-24px))] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-600">Facteur d’émission</p>
            <p className="mt-1 font-display text-base text-forest-900">{factor.nameFr}</p>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
              <dt className="text-ink-400">Valeur</dt>
              <dd className="text-right font-semibold tabular-nums text-ink-800">{fmtNum(factor.factorTotal, 4)} kgCO₂e/{u}</dd>
              <dt className="text-ink-400">Source</dt>
              <dd className="text-right text-ink-700">{factor.source}</dd>
              <dt className="text-ink-400">Référence</dt>
              <dd className="text-right font-mono text-[11px] text-ink-700">{factor.sourceRef}</dd>
              <dt className="text-ink-400">Zone</dt>
              <dd className="text-right text-ink-700">{factor.region}</dd>
              <dt className="text-ink-400">Incertitude</dt>
              <dd className="text-right tabular-nums text-ink-700">± {fmtNum(factor.uncertainty * 100, 0)} %</dd>
            </dl>
          </PopoverContent>
        </Popover>
        {removable && (
          <button
            type="button"
            onClick={onRemove}
            className="flex size-10 flex-shrink-0 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-ivory-100 hover:text-ink-700 lg:size-8"
            aria-label={`Retirer ${factor.nameFr}`}
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* Quantity */}
      <div className="col-span-2 lg:col-span-1">
        <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400 lg:hidden">Quantité</span>
        {readOnly ? (
          <div className="flex h-11 items-center justify-end gap-1.5 rounded-xl border border-ivory-300 bg-ivory-100 px-3 text-sm tabular-nums text-ink-700 lg:h-10">
            {quantity > 0 ? fmtNum(quantity, 4) : '–'}
            <span className="text-xs text-ink-400">{u}</span>
          </div>
        ) : (
          <div className="relative">
            <input
              id={`qty-${factor.id}`}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={raw ?? toInput(quantity)}
              onChange={e => onInput(e.target.value)}
              onBlur={onBlur}
              placeholder="0"
              aria-label={`Quantité en ${u} — ${factor.nameFr}`}
              className="h-11 w-full rounded-xl border border-ivory-400 bg-white pl-3 pr-16 text-right text-sm tabular-nums text-ink-800 outline-none transition placeholder:text-ink-400 hover:border-forest-300 focus:border-forest-500 focus:ring-4 focus:ring-forest-100 lg:h-10"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 max-w-[52px] -translate-y-1/2 truncate text-xs text-ink-400">{u}</span>
          </div>
        )}
      </div>

      {/* Factor */}
      <div className="text-xs tabular-nums lg:text-right">
        <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400 lg:hidden">Facteur</span>
        <span className="font-semibold text-ink-700">{fmtNum(factor.factorTotal, 4)}</span>
        <span className="block text-[11px] text-ink-400">kgCO₂e/{u}</span>
      </div>

      {/* Total */}
      <div className="text-right">
        <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400 lg:hidden">Total</span>
        <p className="text-[15px] font-semibold tabular-nums text-forest-900">
          {kg > 0 ? co2(kg, unit) : <span className="font-normal text-ink-400">–</span>}
        </p>
      </div>

      {/* Documents */}
      <div className="col-span-2 flex justify-end lg:col-span-1 lg:justify-center">{docButton}</div>
    </li>
  )
}
