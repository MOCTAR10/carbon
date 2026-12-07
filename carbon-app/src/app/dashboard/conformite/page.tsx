'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle, RefreshCw, ShieldCheck, CheckCircle2, Clock3,
  CreditCard, CalendarDays, Wallet, ListChecks, Upload,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { Skeleton } from '@/components/ui/skeleton'
import { Reveal, Stagger } from '@/components/ui/motion'
import { cn, fmtDate, plural } from '@/lib/utils'

type Event = {
  id: number
  typeLabel: string
  severity: string
  severityLabel: string
  status: string
  statusLabel: string
  actionRequired: string | null
  referenceText: string | null
  detail: string | null
  createdAt: string
}

type Payment = {
  id: number
  amount: number
  currency: string
  method: string | null
  reference: string | null
  periodLabel: string | null
  reason: string | null
  status: string
  statusLabel: string
  proofName: string | null
  paidAt: string
}

type Subscription = {
  plan: string
  amount: number
  currency: string
  status: string
  startsAt: string | null
  expiresAt: string | null
}

type Data = {
  company: {
    subscriptionStatus: 'pending' | 'active' | 'suspended'
    accessLabel: string
    paymentStatus: string
    paymentLabel: string
    annualAmount: number | null
    subscription: Subscription | null
    payments: Payment[]
  }
  events: Event[]
  summary: { openAlerts: number; paymentPending: boolean; pendingProof: boolean; hasSubscription: boolean }
}

type Tone = 'forest' | 'amber' | 'red'
const SEVERITY_TONES: Record<string, 'neutral' | 'gold' | 'red'> = { info: 'neutral', warning: 'gold', critical: 'red' }

const paymentTone = (status: string): Tone =>
  status === 'paid' ? 'forest' : status === 'overdue' ? 'red' : 'amber'

const PLAN_LABELS: Record<string, string> = { annual: 'Annuel', monthly: 'Mensuel', admin: 'Administration' }

const fmtAmount = (amount: number, currency: string) =>
  `${amount.toLocaleString('fr-FR', { maximumFractionDigits: 0 }).replace(/\u202f|\u00a0/g, ' ')} ${currency}`

const localDay = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function ConformitePage() {
  const [data, setData] = useState<Data | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [proofFile, setProofFile] = useState<File | null>(null)
  const [proofRef, setProofRef] = useState('')
  const [proofDate, setProofDate] = useState(localDay())
  const [proofBusy, setProofBusy] = useState(false)
  const [proofMsg, setProofMsg] = useState('')
  const [proofErr, setProofErr] = useState('')

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true)
    else setLoading(true)
    try {
      const res = await fetch('/api/company/compliance', { cache: 'no-store' })
      if (!res.ok) throw new Error()
      setData(await res.json())
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])
  useEffect(() => { load() }, [load])

  const submitProof = async () => {
    if (!proofFile) { setProofErr('Sélectionnez le justificatif de paiement.'); return }
    setProofBusy(true); setProofErr(''); setProofMsg('')
    try {
      const form = new FormData()
      form.append('proof', proofFile)
      if (proofRef.trim()) form.append('reference', proofRef.trim())
      form.append('paidAt', proofDate)
      const res = await fetch('/api/company/compliance/proof', { method: 'POST', body: form })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Envoi impossible')
      setProofMsg('Preuve envoyée. Hyra Carbone va vérifier le paiement.')
      setProofFile(null)
      setProofRef('')
      setProofDate(localDay())
      await load(true)
    } catch (e) {
      setProofErr(e instanceof Error ? e.message : 'Erreur')
    } finally {
      setProofBusy(false)
    }
  }

  if (loading) {
    return <div className="space-y-6"><Skeleton className="h-24 w-full rounded-2xl" /><Skeleton className="h-40 w-full rounded-2xl" /><Skeleton className="h-64 w-full rounded-2xl" /></div>
  }
  if (!data) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm text-ink-600">Impossible de charger la conformité.</p>
        <Button className="mt-4" onClick={() => load()}><RefreshCw /> Réessayer</Button>
      </Card>
    )
  }

  const openAlerts = data.summary.openAlerts
  const st = data.company.subscriptionStatus
  const sub = data.company.subscription
  const payments = data.company.payments ?? []
  const payTone = paymentTone(data.company.paymentStatus)

  return (
    <Stagger className="space-y-6">
      <Reveal>
        <PageHeader
          eyebrow="Conformité"
          title="Conformité & accès"
          actions={<Button variant="outline" size="icon" onClick={() => load(true)} aria-label="Rafraîchir" disabled={refreshing}><RefreshCw className={cn(refreshing && 'animate-spin')} /></Button>}
        />
      </Reveal>

      <Reveal>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            icon={st === 'active' ? CheckCircle2 : st === 'suspended' ? ShieldCheck : Clock3}
            label="Abonnement"
            value={st === 'active' ? 'Actif' : st === 'suspended' ? 'Suspendu' : 'En attente'}
            sub={st === 'active' ? 'Confirmé par Hyra Admin' : st === 'suspended' ? 'Contactez l’administration' : 'Activation en cours'}
            tone={st === 'active' ? 'forest' : st === 'suspended' ? 'red' : 'amber'}
          />
          <SummaryCard
            icon={ShieldCheck}
            label="Accès"
            value={data.company.accessLabel}
            sub="Géré par Hyra Admin"
            tone={st === 'suspended' ? 'red' : 'forest'}
          />
          <SummaryCard
            icon={CreditCard}
            label="Paiement"
            value={data.company.paymentLabel}
            sub={sub?.expiresAt ? `Échéance ${fmtDate(sub.expiresAt)}` : 'Aucun abonnement actif'}
            tone={payTone}
          />
          <SummaryCard
            icon={AlertTriangle}
            label="Alertes ouvertes"
            value={String(openAlerts)}
            sub={plural(openAlerts, 'point à suivre', 'points à suivre')}
            tone={openAlerts > 0 ? 'amber' : 'forest'}
          />
        </div>
      </Reveal>

      <Reveal>
        <Card>
          <CardHeader
            eyebrow="Finances"
            title="Paiement et abonnement"
            action={<Badge tone={payTone === 'red' ? 'red' : payTone === 'amber' ? 'amber' : 'forest'} dot>{data.company.paymentLabel}</Badge>}
          />
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-3">
              <MiniStat icon={CreditCard} label="Formule" value={sub ? (PLAN_LABELS[sub.plan] ?? sub.plan) : 'Aucune'} />
              <MiniStat icon={Wallet} label="Montant annuel convenu" value={data.company.annualAmount != null ? fmtAmount(data.company.annualAmount, sub?.currency || 'FCFA') : 'À définir'} />
              <MiniStat icon={CalendarDays} label="Échéance" value={sub?.expiresAt ? fmtDate(sub.expiresAt) : '—'} />
            </div>

            <div className="mt-4">
              <p className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-500">
                <ListChecks className="size-3.5 text-gold-600" /> Derniers paiements
              </p>
              {payments.length === 0 ? (
                <EmptyState icon={Wallet} title="Aucun paiement enregistré" description="Les paiements enregistrés par Hyra Admin apparaîtront ici." />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-ivory-300">
                  <table className="w-full min-w-[560px] border-collapse text-left">
                    <thead className="bg-ivory-50">
                      <tr>
                        {['Période', 'Montant', 'Référence', 'Date', 'Statut'].map(h => (
                          <th key={h} className="px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-400">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ivory-200">
                      {payments.map(p => (
                        <tr key={p.id} className="text-[12px] text-ink-700">
                          <td className="px-3 py-2.5 font-medium">{p.periodLabel || '—'}</td>
                          <td className="px-3 py-2.5 font-semibold tabular-nums text-forest-900">{fmtAmount(p.amount, p.currency)}</td>
                          <td className="px-3 py-2.5 text-ink-500">{p.reference || p.method || '—'}</td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-ink-500">{fmtDate(p.paidAt)}</td>
                          <td className="px-3 py-2.5">
                            <Badge tone={p.status === 'submitted' ? 'amber' : p.status === 'paid' || p.status === 'recorded' || p.status === 'verified' ? 'forest' : 'amber'}>{p.statusLabel}</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {data.company.paymentStatus === 'paid' ? (
              <div className="mt-4 rounded-xl border border-forest-200 bg-forest-50/70 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-forest-800"><CheckCircle2 className="size-4" /> Paiement à jour</p>
                <p className="mt-1 text-xs text-forest-700/80">Votre accès est actif. Hyra Carbone vous contactera pour le renouvellement annuel.</p>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-gold-200 bg-gold-50/40 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-forest-900"><Upload className="size-4 text-gold-600" /> Envoyer une preuve de paiement</p>
                <p className="mt-1 text-xs text-ink-500">
                  Montant convenu : <b className="text-forest-900">{data.company.annualAmount != null ? fmtAmount(data.company.annualAmount, sub?.currency || 'FCFA') : 'à définir avec Hyra Carbone'}</b>.
                  Téléversez le reçu ou l’ordre de virement ; Hyra Carbone vérifiera la réception.
                </p>

                {data.summary.pendingProof ? (
                  <p className="mt-3 rounded-lg border border-gold-200 bg-white px-3 py-2 text-xs font-medium text-gold-700">
                    Preuve déjà envoyée — en attente de vérification par Hyra Carbone.
                  </p>
                ) : (
                  <>
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-400">Justificatif</label>
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg,.webp"
                          onChange={e => setProofFile(e.target.files?.[0] ?? null)}
                          className="block w-full text-xs text-ink-500 file:mr-3 file:rounded-lg file:border-0 file:bg-forest-900 file:px-3 file:py-2 file:text-white hover:file:bg-forest-800"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-400">Référence (optionnel)</label>
                        <input value={proofRef} onChange={e => setProofRef(e.target.value)} placeholder="N° de virement" className="h-9 w-full rounded-lg border border-ivory-300 bg-white px-3 text-[12px] text-ink-800 outline-none focus:border-forest-500" />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-400">Date du paiement</label>
                        <input type="date" value={proofDate} onChange={e => setProofDate(e.target.value)} className="h-9 w-full rounded-lg border border-ivory-300 bg-white px-3 text-[12px] text-ink-800 outline-none focus:border-forest-500" />
                      </div>
                    </div>
                    {proofErr && <p className="mt-2 text-xs text-red-700">{proofErr}</p>}
                    {proofMsg && <p className="mt-2 text-xs text-forest-700">{proofMsg}</p>}
                    <button
                      type="button"
                      onClick={submitProof}
                      disabled={proofBusy || !proofFile}
                      className="mt-3 inline-flex h-9 items-center gap-2 rounded-lg bg-forest-900 px-4 text-xs font-semibold text-gold-100 transition-colors hover:bg-forest-800 disabled:opacity-50"
                    >
                      <Upload className="size-3.5" /> {proofBusy ? 'Envoi…' : 'Envoyer la preuve'}
                    </button>
                  </>
                )}
                {proofMsg && data.summary.pendingProof && <p className="mt-2 text-xs text-forest-700">{proofMsg}</p>}
              </div>
            )}
          </CardContent>
        </Card>
      </Reveal>

      <Reveal>
        <Card>
          <CardHeader
            eyebrow="Avertissements"
            title="Alertes et actions attendues"
            action={<Badge tone={openAlerts > 0 ? 'amber' : 'forest'} dot>{plural(openAlerts, 'alerte ouverte', 'alertes ouvertes')}</Badge>}
          />
          <CardContent>
            {data.events.length === 0 ? (
              <EmptyState icon={ShieldCheck} title="Aucune alerte" description="Aucune alerte n’est enregistrée pour votre organisation." />
            ) : (
              <ul className="space-y-3">
                {data.events.map(event => (
                  <li key={event.id} className="rounded-2xl border border-ivory-300 bg-white p-4">
                    <div className="flex flex-wrap items-start gap-3">
                      <span className={cn('flex size-9 flex-shrink-0 items-center justify-center rounded-xl', event.severity === 'critical' ? 'bg-red-50 text-red-600' : event.severity === 'warning' ? 'bg-gold-50 text-gold-600' : 'bg-ivory-100 text-ink-600')}>
                        <AlertTriangle className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-forest-900">{event.typeLabel}</p>
                          <Badge tone={SEVERITY_TONES[event.severity] ?? 'neutral'}>{event.severityLabel}</Badge>
                          <Badge tone={event.status === 'open' || event.status === 'in_review' ? 'amber' : 'neutral'}>{event.statusLabel}</Badge>
                        </div>
                        {event.actionRequired && <p className="mt-1 text-xs text-ink-700"><span className="font-semibold">Action attendue :</span> {event.actionRequired}</p>}
                        {event.referenceText && <p className="mt-1 text-xs text-ink-500"><span className="font-semibold">Réf. :</span> {event.referenceText}</p>}
                        {event.detail && <p className="mt-1 text-xs text-ink-500">{event.detail}</p>}
                      </div>
                      <span className="text-xs text-ink-400">{fmtDate(event.createdAt)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </Reveal>
    </Stagger>
  )
}

function SummaryCard({ icon: Icon, label, value, sub, tone }: { icon: React.ElementType; label: string; value: string; sub: string; tone: Tone }) {
  const tones = {
    forest: 'bg-forest-50 text-forest-700 ring-forest-100',
    amber: 'bg-amber-50 text-amber-700 ring-amber-100',
    red: 'bg-red-50 text-red-700 ring-red-100',
  }
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 text-ink-500">
        <span className={cn('flex size-8 items-center justify-center rounded-lg ring-1', tones[tone])}><Icon className="size-4" strokeWidth={1.8} /></span>
        <span className="text-[11px] font-semibold uppercase tracking-wider">{label}</span>
      </div>
      <p className="mt-3 break-words font-display text-xl leading-tight text-forest-900">{value}</p>
      <p className="mt-1 text-xs text-ink-400">{sub}</p>
    </Card>
  )
}

function MiniStat({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-ivory-300 bg-ivory-50/60 p-3.5">
      <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-400">
        <Icon className="size-3.5 text-gold-600" strokeWidth={1.8} /> {label}
      </p>
      <p className="mt-1.5 break-words font-display text-lg text-forest-900">{value}</p>
    </div>
  )
}
