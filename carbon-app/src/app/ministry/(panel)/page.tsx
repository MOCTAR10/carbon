'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, RefreshCw } from 'lucide-react'
import { MinistryDossierIcon, MinistryRulesIcon, MinistryRegistryIcon } from '@/components/ministry/MinistryNavIcon'
import { MinistryAlert, MinistryCard, MinistryHeader, StatCard, StatusPill, mMuted } from '@/components/ministry/MinistryUi'

type Data = {
  metrics: { complete: number; sealed: number; pendingSeal: number; thisYear: number; totalCo2eq: number }
  recent: Array<{
    id: number; companyName: string; sector: string | null; reference: string | null
    attestationAt: string | null; ministryAvisNumber: string | null; ministryAvisDate: string | null; co2: number
  }>
}

const fmtNumber = (n: number) => n.toLocaleString('fr-FR')
const fmtTons = (n: number) => `${Math.round(n / 1000).toLocaleString('fr-FR')} tCO₂e`
const fmtDate = (d: string | null) => d ? new Date(d).toLocaleDateString('fr-FR') : '—'

export default function MinistryDashboardPage() {
  const [data, setData] = useState<Data | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const res = await fetch('/api/ministry/dashboard', { cache: 'no-store' })
      if (!res.ok) throw new Error()
      setData(await res.json())
    } catch { setError('Impossible de charger le tableau de bord ministère.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  const m = data?.metrics

  return (
    <div className="space-y-6">
      <MinistryHeader
        eyebrow="Pilotage"
        title="Vue 360°"
        description="Périmètre Ministère : dossiers complets reçus de Hyra Carbone, vérification et Avis de Conformité national. La gestion des entreprises et des accès reste assurée par Hyra Admin."
        actions={<button onClick={() => void load()} className="inline-flex h-10 items-center gap-2 rounded-xl border border-ivory-300 bg-white px-4 text-[12px] font-semibold text-forest-800 shadow-soft hover:bg-ivory-50"><RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} /> Actualiser</button>}
      />
      {error && <MinistryAlert tone="error" title="Chargement impossible">{error}</MinistryAlert>}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Dossiers complets" value={data ? fmtNumber(m!.complete) : '—'} sub="Attestation délivrée" icon={MinistryDossierIcon} tone="emerald" />
        <StatCard label="Avis de Conformité" value={data ? fmtNumber(m!.sealed) : '—'} sub="Sceau national émis" icon={MinistryRulesIcon} tone="gold" />
        <StatCard label="En attente du sceau" value={data ? fmtNumber(m!.pendingSeal) : '—'} sub="À vérifier" icon={MinistryRegistryIcon} tone="blue" />
        <StatCard label="CO₂e validées" value={data ? fmtTons(m!.totalCo2eq) : '—'} sub="Total des dossiers complets" icon={MinistryDossierIcon} tone="forest" />
      </section>

      <MinistryCard>
        <div className="flex items-center justify-between gap-3 border-b border-ivory-200 px-4 py-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-gold-700">Dossiers</p>
            <h2 className="font-display text-[16px] text-forest-900">Dossiers complets récents</h2>
          </div>
          <Link href="/ministry/dossiers" className="inline-flex items-center gap-1 text-[11px] font-semibold text-gold-700 hover:underline">Voir tous <ArrowUpRight className="size-3.5" /></Link>
        </div>
        {loading ? <div className="p-4"><div className="ct-skeleton h-40 rounded-xl" /></div> : !data || data.recent.length === 0 ? (
          <p className="px-4 py-8 text-center text-[12px] text-ink-500">Aucun dossier complet pour le moment.</p>
        ) : (
          <div className="divide-y divide-ivory-200">
            {data.recent.map(row => (
              <div key={row.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-forest-900">{row.companyName}</p>
                  <p className="text-[11px] text-ink-500">N° {row.reference || `CT-${row.id}`} · attestation du {fmtDate(row.attestationAt)}</p>
                </div>
                <div className="flex flex-shrink-0 items-center gap-2 text-right">
                  {row.ministryAvisNumber
                    ? <StatusPill tone="success">Avis {row.ministryAvisNumber}</StatusPill>
                    : <StatusPill tone="warning">À vérifier</StatusPill>}
                  <span className="whitespace-nowrap text-[11px] text-ink-500">{fmtTons(row.co2)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </MinistryCard>

      <p className={mMuted}>Hyra Admin gère les entreprises, abonnements, suspensions et accès. Le Ministère conserve uniquement la vérification des dossiers complets et l’émission de son Avis de Conformité.</p>
    </div>
  )
}
