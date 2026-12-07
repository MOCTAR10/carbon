'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Leaf, Mail, User, Building2, ArrowRight, AlertCircle, Phone, X, FileCheck2, MapPin, ShieldCheck, Check, Hash, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'
import { Select, type SelectGroup } from '@/components/ui/select'
import { cn } from '@/lib/utils'

const STEPS = [
  { icon: FileCheck2, title: 'Demande simple', text: 'Raison sociale, secteur, nombre exact de sites et contact.' },
  { icon: ShieldCheck, title: 'Vérification Ministère', text: 'Le Ministère vérifie, peut demander une mise à jour, puis active.' },
  { icon: MapPin, title: 'Accès plateforme', text: 'Après activation, vous accédez au service RT-GES et à l’aide à la décision.' },
]

const SECTOR_GROUPS: SelectGroup[] = [
  { label: 'Ressources naturelles & énergie', options: [
    { value: 'Pétrole & gaz', label: 'Pétrole & gaz' }, { value: 'Mines & extraction minière', label: 'Mines & extraction minière' },
    { value: 'Foresterie, bois & papier', label: 'Foresterie, bois & papier' }, { value: 'Agriculture & agro-industrie', label: 'Agriculture & agro-industrie' },
    { value: 'Pêche & aquaculture', label: 'Pêche & aquaculture' }, { value: 'Eau & assainissement', label: 'Eau & assainissement' }, { value: 'Énergie & utilities', label: 'Énergie & utilities' },
  ]},
  { label: 'Industrie & production', options: [
    { value: 'Industrie manufacturière', label: 'Industrie manufacturière' }, { value: 'Construction & BTP', label: 'Construction & BTP' },
    { value: 'Chimie & pétrochimie', label: 'Chimie & pétrochimie' }, { value: 'Agroalimentaire & boissons', label: 'Agroalimentaire & boissons' }, { value: 'Imprimerie & emballage', label: 'Imprimerie & emballage' },
  ]},
  { label: 'Services & tertiaire', options: [
    { value: 'Commerce & distribution', label: 'Commerce & distribution' }, { value: 'Transport & logistique', label: 'Transport & logistique' },
    { value: 'Finance, banque & assurance', label: 'Finance, banque & assurance' }, { value: 'Télécommunications', label: 'Télécommunications' },
    { value: 'Technologies & numérique', label: 'Technologies & numérique' }, { value: 'Santé & pharmaceutique', label: 'Santé & pharmaceutique' },
    { value: 'Éducation & formation', label: 'Éducation & formation' }, { value: 'Immobilier & foncier', label: 'Immobilier & foncier' },
    { value: 'Tourisme, hôtellerie & restauration', label: 'Tourisme, hôtellerie & restauration' }, { value: 'Médias & communication', label: 'Médias & communication' },
  ]},
  { label: 'Secteur public & organisations', options: [
    { value: 'Administrations & services publics', label: 'Administrations & services publics' }, { value: 'ONG & associations', label: 'ONG & associations' }, { value: 'Organisations internationales', label: 'Organisations internationales' },
  ]},
  { label: 'Autre', options: [{ value: 'Autre secteur', label: 'Autre secteur (à préciser au Ministère)' }] },
]

const EMPLOYEE_RANGES = [{ value: '', label: 'Non précisé' }, { value: '1-10', label: '1-10' }, { value: '11-50', label: '11-50' }, { value: '51-250', label: '51-250' }, { value: '251-1000', label: '251-1000' }, { value: '1000+', label: '1000+' }]
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div className="flex items-center gap-3">
        <span className="flex size-6 items-center justify-center rounded-full bg-forest-900 text-[11px] font-bold text-gold-200">{n}</span>
        <h2 className="font-display text-lg text-forest-900">{title}</h2>
        <span className="h-px flex-1 bg-ivory-300" />
      </div>
      {children}
    </section>
  )
}

type FormKey = 'firstName' | 'lastName' | 'email' | 'companyName' | 'phone' | 'rccm' | 'sector' | 'sitesCount' | 'employeeRange'
const initial = { firstName: '', lastName: '', email: '', companyName: '', phone: '', rccm: '', sector: '', sitesCount: '1', employeeRange: '' } as Record<FormKey, string>

export default function RegisterPage() {
  const [form, setForm] = useState<Record<FormKey, string>>(initial)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [acceptedAccuracy, setAcceptedAccuracy] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [serverMsg, setServerMsg] = useState('')

  const update = (field: FormKey, value: string) => setForm(prev => ({ ...prev, [field]: value }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!form.companyName.trim() || !form.sector || !EMAIL_RE.test(form.email.trim())) { setError('Renseignez la raison sociale, le secteur et un email professionnel valide.'); return }
    const sitesCount = Number(form.sitesCount)
    if (!Number.isInteger(sitesCount) || sitesCount < 1) { setError('Indiquez le nombre exact de sites (au moins 1).'); return }
    if (!acceptedTerms || !acceptedAccuracy) { setError('La déclaration d’exactitude et l’acceptation des conditions sont requises.'); return }
    setLoading(true)
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, email: form.email.trim(), sitesCount, acceptedTerms, acceptedAccuracy, acceptedTermsVersion: '1.0' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Envoi impossible.')
      setServerMsg(data.message || 'Demande envoyée.')
      setSent(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de joindre le serveur.')
    } finally { setLoading(false) }
  }

  return (
    <div className="flex min-h-screen bg-ivory-100 font-sans text-ink-800">
      <aside className="sticky top-0 hidden h-screen w-[46%] max-w-[640px] flex-col justify-between overflow-hidden bg-forest-900 bg-forest-grain p-12 text-ivory-50 lg:flex">
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-px bg-gradient-to-b from-transparent via-gold-400/40 to-transparent" />
        <Link href="/" className="relative flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-gold-500/15 ring-1 ring-gold-400/40"><Leaf className="size-5 text-gold-300" strokeWidth={1.8} /></span>
          <span className="font-display text-2xl tracking-tight">Hyra Carbone</span>
        </Link>
        <div className="relative">
          <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.22em] text-gold-300">Annuaire RT-GES</p>
          <h2 className="font-display text-5xl font-light leading-[1.08] tracking-tight">Ajouter votre entreprise,<br /><em className="font-normal text-gold-200">simplement</em>.</h2>
          <ol className="mt-10 space-y-5">
            {STEPS.map((p, i) => (
              <li key={p.title} className="flex gap-4">
                <span className="relative flex size-10 flex-shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                  <p.icon className="size-[18px] text-gold-300" strokeWidth={1.7} />
                  <span className="absolute -right-1.5 -top-1.5 flex size-4 items-center justify-center rounded-full bg-gold-500 text-[9px] font-bold text-forest-950">{i + 1}</span>
                </span>
                <span><span className="block text-sm font-semibold text-ivory-50">{p.title}</span><span className="block text-sm text-forest-200">{p.text}</span></span>
              </li>
            ))}
          </ol>
        </div>
        <div className="relative mt-8 border-t border-white/10 pt-4 text-xs text-forest-200">République gabonaise · Service RT-GES sous autorité du Ministère</div>
      </aside>

      <main className="flex flex-1 justify-center px-5 py-10 sm:px-12 sm:py-12">
        <div className="w-full max-w-[520px] animate-fade-up">
          <Link href="/" className="mb-10 flex items-center gap-2.5 lg:hidden"><span className="flex size-9 items-center justify-center rounded-xl bg-forest-900"><Leaf className="size-[18px] text-gold-300" strokeWidth={1.8} /></span><span className="font-display text-xl text-forest-900">Hyra Carbone</span></Link>

          {sent ? (
            <div className="mt-10 rounded-2xl border border-forest-200 bg-gradient-to-br from-white to-forest-50/70 p-8 text-center shadow-soft">
              <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-forest-900 text-gold-200 ring-1 ring-gold-400/40"><ShieldCheck className="size-7" strokeWidth={1.7} /></span>
              <p className="mt-5 font-display text-2xl text-forest-900">Demande envoyée</p>
              <p className="mt-3 text-sm leading-relaxed text-ink-600">{serverMsg} Aucune activation automatique: le Ministère vérifie la demande et peut demander une mise à jour ciblée.</p>
              <Link href="/login" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-forest-900 px-5 py-3 text-sm font-semibold text-gold-100 hover:bg-forest-800">Retour à la connexion <ArrowRight className="size-4" /></Link>
            </div>
          ) : (
            <>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-600">Demande d’ajout</p>
              <h1 className="mt-2 font-display text-4xl font-normal tracking-tight text-forest-900">Ajouter mon entreprise</h1>
              <p className="mt-2 text-sm leading-relaxed text-ink-500">Formulaire minimal. Pas de pièce d’identité, pas de RCCM à téléverser. Le Ministère vérifie avant activation.</p>
              <p className="mt-2 text-sm text-ink-500">Déjà un compte ? <Link href="/login" className="font-semibold text-forest-700 hover:text-gold-600">Se connecter</Link></p>

              {error && <div role="alert" className="mt-6 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"><AlertCircle className="mt-0.5 size-4 flex-shrink-0" /><span className="flex-1">{error}</span><button type="button" onClick={() => setError('')} className="p-0.5 text-red-500" aria-label="Fermer"><X className="size-3.5" /></button></div>}

              <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-10">
                <Section n={1} title="Entreprise">
                  <Field label="Raison sociale">{(p) => <Input {...p} icon={Building2} inputSize="lg" value={form.companyName} onChange={e => update('companyName', e.target.value)} placeholder="Raison sociale" maxLength={255} required />}</Field>
                  <Field label="Secteur d’activité">{(p) => <Select id={p.id} invalid={!!p['aria-invalid']} size="lg" value={form.sector} onValueChange={v => update('sector', v)} groups={SECTOR_GROUPS} placeholder="Choisir un secteur…" />}</Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Nombre exact de sites" hint="Un site = lieu d’activité ou d’exploitation distinct géographiquement.">{(p) => <Input {...p} inputSize="lg" type="number" min={1} max={500} value={form.sitesCount} onChange={e => update('sitesCount', e.target.value)} required />}</Field>
                    <Field label="Tranche d’effectif" optional>{(p) => <Select id={p.id} size="lg" value={form.employeeRange} onValueChange={v => update('employeeRange', v)} options={EMPLOYEE_RANGES} placeholder="Non précisé" />}</Field>
                  </div>
                  <Field label="RCCM" optional hint="Identifiant public, optionnel. Jamais de pièce à téléverser.">{(p) => <Input {...p} icon={Hash} inputSize="lg" value={form.rccm} onChange={e => update('rccm', e.target.value)} placeholder="Ex. GA-LBV-..." maxLength={100} />}</Field>
                </Section>

                <Section n={2} title="Contact professionnel">
                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Prénom">{(p) => <Input {...p} icon={User} inputSize="lg" value={form.firstName} onChange={e => update('firstName', e.target.value)} maxLength={100} />}</Field>
                    <Field label="Nom">{(p) => <Input {...p} inputSize="lg" value={form.lastName} onChange={e => update('lastName', e.target.value)} maxLength={100} />}</Field>
                  </div>
                  <Field label="Email professionnel">{(p) => <Input {...p} icon={Mail} inputSize="lg" type="email" value={form.email} onChange={e => update('email', e.target.value)} maxLength={255} required />}</Field>
                  <Field label="Téléphone" optional>{(p) => <Input {...p} icon={Phone} inputSize="lg" type="tel" value={form.phone} onChange={e => update('phone', e.target.value)} maxLength={30} />}</Field>
                </Section>

                <Section n={3} title="Confirmation">
                  <div className="space-y-3 rounded-2xl border border-ivory-300 bg-white p-4">
                    <label className="flex cursor-pointer items-start gap-3 text-sm text-ink-700">
                      <input type="checkbox" checked={acceptedAccuracy} onChange={e => setAcceptedAccuracy(e.target.checked)} className="mt-1" />
                      <span>Je déclare que les informations fournies sont exactes à ma connaissance. Je comprends qu’une mise à jour ciblée peut être demandée par le Ministère. <span className="text-ink-400">Action tracée.</span></span>
                    </label>
                    <label className="flex cursor-pointer items-start gap-3 text-sm text-ink-700">
                      <input type="checkbox" checked={acceptedTerms} onChange={e => setAcceptedTerms(e.target.checked)} className="mt-1" />
                      <span>J’accepte les conditions du service RT-GES et la politique de confidentialité (v1.0). <span className="text-ink-400">Réf. Loi 025/2023 APDPVP — finalité annuaire/accès plateforme.</span></span>
                    </label>
                  </div>
                  <Button type="submit" size="lg" disabled={loading || !acceptedTerms || !acceptedAccuracy} className={cn('w-full', loading ? 'cursor-wait' : 'disabled:bg-ivory-300 disabled:text-ink-500')}>
                    {loading ? <><Loader2 className="animate-spin" /> Envoi…</> : <>Envoyer ma demande <ArrowRight /></>}
                  </Button>
                </Section>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
