'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowUpRight, Download, FileArchive, FileCheck2, FileText, RefreshCw, Search,
  ShieldCheck, Upload,
} from 'lucide-react'
import {
  MinistryDossierIcon, MinistryRegistryIcon, MinistryRulesIcon,
} from '@/components/ministry/MinistryNavIcon'
import {
  MinistryHeader, MinistryCard, MinistryModal, StatCard, StatusPill, EmptyState,
  mInput, mLabel, mPrimary, mSecondary, mTd, mTextarea, mTh,
} from '@/components/ministry/MinistryUi'

type Dossier = {
  id: number
  companyId: number
  companyName: string
  categoryCode: string | null
  sector: string | null
  reference: string | null
  attestationAt: string | null
  assessmentName: string
  assessmentYear: number
  totalCo2eq: number
  ministryAvisNumber: string | null
  ministryAvisDate: string | null
  ministryAvisAt: string | null
  ministryAvisNotes: string | null
  attestationDocumentId: number | null
  ministryAvisDocumentId: number | null
}

type Payload = {
  metrics: { complete: number; sealed: number; pendingSeal: number; thisYear: number; totalCo2eq: number }
  items: Dossier[]
}

const number = (n: number) => `${Math.round(n / 1000).toLocaleString('fr-FR')} t`
const date = (value: string | null) => value
  ? new Date(value).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
  : '—'

const localDay = () => {
  const x = new Date()
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}

export default function MinistryDossiersPage() {
  const [data, setData] = useState<Payload | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'pending' | 'sealed'>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<Dossier | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/ministry/dossiers', { cache: 'no-store' })
      if (!res.ok) throw new Error('Erreur de chargement')
      setData(await res.json())
    } catch {
      setError('Impossible de charger les dossiers complets.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const match = useCallback((item: Dossier) => {
    const q = search.trim().toLocaleLowerCase('fr')
    if (!q) return true
    return [item.companyName, item.reference, item.sector, item.categoryCode, item.ministryAvisNumber]
      .some(value => (value || '').toLocaleLowerCase('fr').includes(q))
  }, [search])

  const items = useMemo(() => {
    const list = (data?.items || []).filter(match)
    if (filter === 'pending') return list.filter(d => !d.ministryAvisAt)
    if (filter === 'sealed') return list.filter(d => !!d.ministryAvisAt)
    return list
  }, [data, match, filter])

  const metrics = data?.metrics

  const download = (d: Dossier, kind: 'bilan' | 'bilan_mensuel' | 'attestation' | 'avis' | 'dossier') => {
    const url = kind === 'dossier'
      ? `/api/ministry/dossiers/${d.id}/dossier`
      : kind === 'bilan_mensuel'
        ? `/api/ministry/dossiers/${d.id}/file?type=bilan&mode=monthly`
        : `/api/ministry/dossiers/${d.id}/file?type=${kind}`
    window.location.href = url
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <MinistryHeader
        eyebrow="Pilotage · dossiers de validation"
        title="Dossiers complets"
        description="Un dossier est complet dès que l’Attestation de Validation est délivrée. Vérifiez le bilan et l’attestation, téléchargez le dossier, puis apposez l’Avis de Conformité du Ministère."
        actions={
          <button type="button" onClick={load} className="inline-flex items-center justify-center gap-2 rounded-xl border border-ivory-300 bg-white px-3.5 py-2 text-[12px] font-semibold text-forest-800 shadow-soft transition-colors hover:bg-ivory-50">
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} /> Actualiser
          </button>
        }
      />

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12px] text-red-700">{error}</div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Dossiers complets" value={metrics?.complete ?? '—'} sub="Attestation délivrée" icon={MinistryDossierIcon} tone="emerald" />
        <StatCard label="Avis émis" value={metrics?.sealed ?? '—'} sub="Sceau national" icon={MinistryRulesIcon} tone="gold" />
        <StatCard label="À vérifier" value={metrics?.pendingSeal ?? '—'} sub="En attente du sceau" icon={MinistryRegistryIcon} tone="blue" />
        <StatCard label="CO₂e validées" value={metrics ? number(metrics.totalCo2eq) : '—'} sub="Total des dossiers complets" icon={MinistryDossierIcon} tone="forest" />
      </div>

      <MinistryCard
        title="Dossiers de validation"
        eyebrow={`${items.length} dossier${items.length !== 1 ? 's' : ''}`}
        action={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <div className="inline-flex rounded-xl border border-ivory-300 bg-white p-0.5">
              {[
                { key: 'all', label: 'Tous' },
                { key: 'pending', label: 'À vérifier' },
                { key: 'sealed', label: 'Scellés' },
              ].map(t => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setFilter(t.key as typeof filter)}
                  className={`rounded-[10px] px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${filter === t.key ? 'bg-forest-900 text-gold-100' : 'text-ink-500 hover:text-forest-900'}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <label className="relative block w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-400" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Rechercher une entreprise, un dossier…"
                aria-label="Rechercher un dossier complet"
                className={`${mInput} min-w-0 pl-8`}
              />
            </label>
          </div>
        }
        contentClassName="px-0 pb-0 sm:px-0 sm:pb-0"
      >
        {items.length === 0 ? (
          <EmptyState
            icon={MinistryDossierIcon}
            title="Aucun dossier complet"
            text="Les dossiers apparaîtront ici dès la délivrance de leur Attestation de Validation."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse">
              <thead className="bg-ivory-50/80">
                <tr>
                  <th className={mTh}>Entreprise</th>
                  <th className={mTh}>N° de dossier</th>
                  <th className={mTh}>Exercice</th>
                  <th className={`${mTh} text-right`}>CO₂e validées</th>
                  <th className={mTh}>Attestation</th>
                  <th className={mTh}>Avis de Conformité</th>
                  <th className={`${mTh} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory-200">
                {items.map(row => (
                  <tr key={row.id} className="transition-colors hover:bg-ivory-50/60">
                    <td className={mTd}>
                      <p className="max-w-[220px] truncate font-semibold text-forest-900">{row.companyName}</p>
                      <p className="truncate text-[10px] text-ink-400">{row.sector || row.categoryCode || '—'}</p>
                    </td>
                    <td className={`${mTd} whitespace-nowrap font-mono text-[11px] text-ink-500`}>{row.reference || `CT-${row.id}`}</td>
                    <td className={`${mTd} whitespace-nowrap`}>{row.assessmentYear}</td>
                    <td className={`${mTd} whitespace-nowrap text-right font-semibold text-forest-900`}>{number(row.totalCo2eq)}</td>
                    <td className={`${mTd} whitespace-nowrap text-[12px]`}>{date(row.attestationAt)}</td>
                    <td className={mTd}>
                      {row.ministryAvisNumber
                        ? <StatusPill tone="success">Avis {row.ministryAvisNumber}</StatusPill>
                        : <StatusPill tone="warning">À vérifier</StatusPill>}
                    </td>
                    <td className={mTd}>
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" onClick={() => setSelected(row)} className="inline-flex items-center gap-1 rounded-lg border border-ivory-300 bg-white px-2 py-1 text-[10px] font-semibold text-forest-800 transition-colors hover:border-gold-400/60 hover:bg-gold-50">
                          Ouvrir <ArrowUpRight className="size-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </MinistryCard>

      <DossierModal
        dossier={selected}
        onClose={() => setSelected(null)}
        onChanged={() => { setSelected(null); load() }}
        download={download}
      />
    </div>
  )
}

function DossierModal({
  dossier, onClose, onChanged, download,
}: {
  dossier: Dossier | null
  onClose: () => void
  onChanged: () => void
  download: (d: Dossier, kind: 'bilan' | 'bilan_mensuel' | 'attestation' | 'avis' | 'dossier') => void
}) {
  const [avisNumber, setAvisNumber] = useState('')
  const [avisDate, setAvisDate] = useState(localDay())
  const [notes, setNotes] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!dossier) return
    setAvisNumber(dossier.ministryAvisNumber ?? '')
    setAvisDate(dossier.ministryAvisDate ?? localDay())
    setNotes(dossier.ministryAvisNotes ?? '')
    setFile(null)
    setError('')
  }, [dossier])

  if (!dossier) return null
  const sealed = !!dossier.ministryAvisAt

  const submit = async () => {
    setBusy(true); setError('')
    try {
      if (!file || !avisNumber.trim() || !avisDate) throw new Error('Renseignez le numéro, la date et le fichier de l’avis.')
      const form = new FormData()
      form.append('file', file)
      form.append('number', avisNumber.trim())
      form.append('date', avisDate)
      form.append('notes', notes)
      const res = await fetch(`/api/ministry/dossiers/${dossier.id}`, { method: 'POST', body: form })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erreur lors du téléversement')
      onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur')
    } finally {
      setBusy(false)
    }
  }

  return (
    <MinistryModal open onClose={onClose} eyebrow="Dossier complet" title={dossier.companyName} size="lg">
      <div className="space-y-5">
        <div className="grid gap-3 rounded-xl border border-ivory-300 bg-white p-4 sm:grid-cols-2">
          <div>
            <p className="text-[10px] uppercase tracking-[0.12em] text-ink-400">N° de dossier</p>
            <p className="mt-0.5 font-mono text-[13px] font-semibold text-forest-900">{dossier.reference || `CT-${dossier.id}`}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.12em] text-ink-400">Bilan</p>
            <p className="mt-0.5 text-[13px] font-semibold text-forest-900">{dossier.assessmentName} · {dossier.assessmentYear}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.12em] text-ink-400">Attestation de Validation</p>
            <p className="mt-0.5 text-[13px] text-ink-700">Délivrée le {date(dossier.attestationAt)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.12em] text-ink-400">Émissions validées</p>
            <p className="mt-0.5 text-[13px] font-semibold text-forest-900">{number(dossier.totalCo2eq)}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => download(dossier, 'bilan')} className={mSecondary}>
            <FileText className="size-4" /> Bilan annuel (PDF)
          </button>
          <button type="button" onClick={() => download(dossier, 'bilan_mensuel')} className={mSecondary}>
            <FileText className="size-4" /> Bilan mensuel détaillé (PDF)
          </button>
          <button type="button" onClick={() => download(dossier, 'attestation')} className={mSecondary}>
            <FileCheck2 className="size-4" /> Attestation de Validation
          </button>
          <button type="button" onClick={() => download(dossier, 'dossier')} className={mSecondary}>
            <FileArchive className="size-4" /> Dossier complet (ZIP)
          </button>
          {sealed && (
            <button type="button" onClick={() => download(dossier, 'avis')} className={mSecondary}>
              <ShieldCheck className="size-4" /> Avis de Conformité
            </button>
          )}
        </div>

        <div className="rounded-xl border border-ivory-300 bg-ivory-50 p-4">
          <div className="flex items-start gap-3">
            <span className="flex size-9 flex-shrink-0 items-center justify-center rounded-xl bg-gold-50 text-gold-700 ring-1 ring-gold-200">
              <ShieldCheck className="size-4" strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-forest-900">
                {sealed ? `Avis de Conformité n° ${dossier.ministryAvisNumber}` : 'Avis de Conformité du Ministère'}
              </p>
              <p className="mt-0.5 text-[12px] text-ink-500">
                {sealed
                  ? `Émis le ${date(dossier.ministryAvisDate)}. Ce sceau national confirme le dossier ; il n’est pas requis pour sa complétude.`
                  : 'Vérifiez le bilan et l’attestation, puis téléversez l’Avis de Conformité pour sceller le dossier de la période.'}
              </p>
              {sealed && dossier.ministryAvisNotes && <p className="mt-2 whitespace-pre-line text-[12px] text-ink-600">{dossier.ministryAvisNotes}</p>}
            </div>
          </div>
        </div>

        {!sealed && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={mLabel}>N° de l’Avis de Conformité *</label>
                <input value={avisNumber} onChange={e => setAvisNumber(e.target.value)} placeholder="Tel qu’inscrit sur l’avis" className={mInput} />
              </div>
              <div>
                <label className={mLabel}>Date d’émission *</label>
                <input type="date" value={avisDate} max={localDay()} onChange={e => setAvisDate(e.target.value)} className={mInput} />
              </div>
            </div>
            <div>
              <label className={mLabel}>Observations (facultatif)</label>
              <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3} className={mTextarea} placeholder="Réserves, mentions particulières…" />
            </div>
            <div>
              <label className={mLabel}>Copie de l’avis (PDF, JPG ou PNG — 20 Mo max) *</label>
              <input
                type="file" accept="application/pdf,image/jpeg,image/png"
                onChange={e => setFile(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-ink-500 file:mr-3 file:rounded-lg file:border-0 file:bg-forest-900 file:px-3 file:py-2 file:text-white hover:file:bg-forest-800"
              />
            </div>
            {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className={mSecondary}>Annuler</button>
              <button type="button" onClick={submit} disabled={busy || !file || !avisNumber.trim() || !avisDate} className={mPrimary}>
                <Upload className="size-4" /> {busy ? 'Téléversement…' : 'Émettre l’Avis de Conformité'}
              </button>
            </div>
          </div>
        )}

        {sealed && (
          <div className="flex justify-end">
            <button type="button" onClick={() => download(dossier, 'avis')} className={mPrimary}>
              <Download className="size-4" /> Télécharger l’avis
            </button>
          </div>
        )}
      </div>
    </MinistryModal>
  )
}
