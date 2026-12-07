'use client'

import { useCallback, useEffect, useMemo, useState, type ElementType } from 'react'
import { CalendarClock, CheckCircle2, FileText, Pencil, RefreshCw, Search, Wallet } from 'lucide-react'

type Category = { code: string; label: string; company_count?: number }
type Rule = {
  id: number
  category_code: string
  category_label: string
  company_count: number
  warning_1_days: number
  warning_2_days: number
  variance_threshold: number
  legal_reference: string | null
  is_active: boolean
  annual_price: number | string | null
  annual_duration_days: number | string | null
}
type FormState = {
  categoryCode: string
  warning1Days: number
  warning2Days: number
  varianceThreshold: number
  legalReference: string
  isActive: boolean
  annualPrice: string
  annualDurationDays: string
}

const blank = (code: string): FormState => ({
  categoryCode: code, warning1Days: 15, warning2Days: 30, varianceThreshold: 30,
  legalReference: '', isActive: false, annualPrice: '', annualDurationDays: '',
})

const fmtMoney = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} F`
const field = 'w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2.5 text-sm text-white outline-none transition focus:border-brand-500'
const labelCls = 'mb-1.5 block text-xs text-gray-400'

export default function RulesManager() {
  const [rules, setRules] = useState<Rule[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(blank(''))
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [queryText, setQueryText] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [ruleRes, catRes] = await Promise.all([
        fetch('/api/ministry/rules', { cache: 'no-store' }),
        fetch('/api/ministry/categories', { cache: 'no-store' }),
      ])
      if (!ruleRes.ok) throw new Error('Erreur de chargement')
      const ruleData = await ruleRes.json()
      const loadedRules: Rule[] = ruleData.rules || []
      setRules(loadedRules)
      if (catRes.ok) {
        const catData = await catRes.json()
        setCategories(catData.categories || [])
      } else {
        setCategories(loadedRules.map(r => ({ code: r.category_code, label: r.category_label, company_count: r.company_count })))
      }
    } catch {
      setError('Impossible de charger les règles.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const ordered = useMemo(() => {
    const merged = new Map<string, Category>()
    rules.forEach(r => merged.set(r.category_code, { code: r.category_code, label: r.category_label, company_count: r.company_count }))
    categories.forEach(c => merged.set(c.code, { ...c, company_count: c.company_count ?? merged.get(c.code)?.company_count }))
    return Array.from(merged.values()).sort((a, b) => a.label.localeCompare(b.label, 'fr'))
  }, [categories, rules])

  const visible = ordered.filter(c =>
    !queryText.trim() || `${c.label} ${c.code}`.toLocaleLowerCase('fr').includes(queryText.trim().toLocaleLowerCase('fr')))

  const metrics: [string, number, ElementType][] = [
    ['Catégories', ordered.length, CalendarClock],
    ['Configurations actives', rules.filter(r => r.is_active).length, CheckCircle2],
    ['Tarifs annuels dédiés', rules.filter(r => r.annual_price != null).length, Wallet],
    ['Références textuelles', rules.filter(r => Boolean(r.legal_reference)).length, FileText],
  ]

  const start = (code: string) => {
    const r = rules.find(x => x.category_code === code)
    setForm(r ? {
      categoryCode: r.category_code, warning1Days: r.warning_1_days, warning2Days: r.warning_2_days,
      varianceThreshold: Number(r.variance_threshold), legalReference: r.legal_reference || '', isActive: r.is_active,
      annualPrice: r.annual_price == null ? '' : String(r.annual_price),
      annualDurationDays: r.annual_duration_days == null ? '' : String(r.annual_duration_days),
    } : blank(code))
    setEditing(code)
    setError(''); setMessage('')
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true); setError(''); setMessage('')
    try {
      const res = await fetch('/api/ministry/rules', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erreur lors de l’enregistrement')
      setMessage(form.isActive ? 'Configuration enregistrée et activée.' : 'Configuration enregistrée en attente d’activation.')
      setEditing(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement')
    } finally { setSaving(false) }
  }

  const editingLabel = ordered.find(c => c.code === editing)?.label || editing

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Configuration de service RT-GES</h1>
          <p className="mt-1 text-sm text-gray-500">Tarif annuel d’accès à la plateforme, rappels et seuils d’alerte. Les seuils servent uniquement à l’aide à la décision.</p>
        </div>
        <button onClick={load} aria-label="Actualiser les règles" className="flex h-10 w-10 items-center justify-center rounded-lg border border-gray-800 text-gray-400 transition-colors hover:bg-gray-800">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {message && <div role="status" className="flex items-start gap-2 rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-300"><CheckCircle2 className="mt-0.5 h-4 w-4" /><span>{message}</span></div>}
      {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"><span>{error}</span></div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map(([itemLabel, value, Icon]) => (
          <div key={String(itemLabel)} className="rounded-xl border border-gray-800 bg-gray-900 p-4">
            <Icon className="h-4 w-4 text-brand-400" />
            <p className="mt-3 font-display text-2xl text-white">{String(value)}</p>
            <p className="mt-1 text-[11px] text-gray-500">{String(itemLabel)}</p>
          </div>
        ))}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
        <input value={queryText} onChange={e => setQueryText(e.target.value)} placeholder="Rechercher une catégorie…" aria-label="Rechercher une catégorie"
          className="w-full rounded-lg border border-gray-700 bg-gray-900 py-2.5 pl-9 pr-3 text-sm text-white outline-none placeholder:text-gray-600 focus:border-brand-500" />
      </div>

      {editing && (
        <form onSubmit={save} className="space-y-4 rounded-xl border border-brand-500/40 bg-gray-900 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Pencil className="h-4 w-4 text-brand-400" /> {editingLabel}
          </div>

          <section className="rounded-lg border border-gray-800 bg-gray-800/40 p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-brand-400">01 · Tarif d’accès annuel</p>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div><label className={labelCls} htmlFor="admin-rule-ap">Annuel (FCFA)</label><input id="admin-rule-ap" type="number" min="0" value={form.annualPrice} onChange={e => setForm({ ...form, annualPrice: e.target.value })} placeholder="Général" className={field} /></div>
              <div><label className={labelCls} htmlFor="admin-rule-ad">Durée (jours)</label><input id="admin-rule-ad" type="number" min="0" value={form.annualDurationDays} onChange={e => setForm({ ...form, annualDurationDays: e.target.value })} placeholder="365" className={field} /></div>
              <div><label className={labelCls} htmlFor="admin-rule-w1">Rappel 1 (j)</label><input id="admin-rule-w1" type="number" min="1" value={form.warning1Days} onChange={e => setForm({ ...form, warning1Days: Number(e.target.value) })} className={field} /></div>
              <div><label className={labelCls} htmlFor="admin-rule-w2">Rappel 2 (j)</label><input id="admin-rule-w2" type="number" min="1" value={form.warning2Days} onChange={e => setForm({ ...form, warning2Days: Number(e.target.value) })} className={field} /></div>
            </div>
          </section>

          <section className="rounded-lg border border-gray-800 bg-gray-800/40 p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-brand-400">02 · Aide à la décision</p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div><label className={labelCls} htmlFor="admin-rule-var">Seuil alerte écart (%)</label><input id="admin-rule-var" type="number" min="0" value={form.varianceThreshold} onChange={e => setForm({ ...form, varianceThreshold: Number(e.target.value) })} className={field} /></div>
              <div><label className={labelCls} htmlFor="admin-rule-legal">Référence textuelle (Réf., informative)</label><input id="admin-rule-legal" value={form.legalReference} onChange={e => setForm({ ...form, legalReference: e.target.value })} placeholder="Texte / article / guide" className={field} /></div>
            </div>
          </section>

          <label className="flex items-center gap-2 text-xs font-semibold text-white">
            <input type="checkbox" checked={form.isActive} onChange={e => setForm({ ...form, isActive: e.target.checked })} className="h-4 w-4 accent-brand-500" />
            Configuration active pour cette catégorie
          </label>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="rounded-lg px-4 py-2 text-sm text-gray-300 hover:bg-gray-800">Annuler</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-700 disabled:opacity-50">
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="p-8 text-center text-sm text-gray-500">Chargement…</div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {visible.map(category => {
            const r = rules.find(x => x.category_code === category.code)
            return (
              <div key={category.code} className="rounded-xl border border-gray-800 bg-gray-900 p-4 transition-all duration-300 hover:border-brand-500/40">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-white">{category.label}</p>
                    <p className="text-[11px] text-gray-500">{r?.company_count || category.company_count || 0} entreprise(s)</p>
                  </div>
                  <span className={`flex-shrink-0 rounded-full border px-2 py-1 text-[10px] ${r?.is_active ? 'border-green-500/30 bg-green-500/10 text-green-300' : 'border-gray-700 bg-gray-800 text-gray-400'}`}>
                    {r?.is_active ? 'Active' : r ? 'À activer' : 'À configurer'}
                  </span>
                </div>
                {r ? (
                  <div className="mt-3 space-y-1 text-xs text-gray-400">
                    <p>Annuel : {r.annual_price != null ? fmtMoney(Number(r.annual_price)) : 'général'} · {r.annual_duration_days || 365} j</p>
                    <p>Rappels : {r.warning_1_days} j / {r.warning_2_days} j · seuil alerte {Number(r.variance_threshold)} %</p>
                    <p className="truncate">Réf. : {r.legal_reference || 'à compléter (optionnel)'}</p>
                  </div>
                ) : <p className="mt-3 text-xs text-gray-500">Configuration non définie.</p>}
                <button onClick={() => start(category.code)} className="mt-4 inline-flex items-center gap-1.5 text-xs text-brand-400 hover:underline">
                  <Pencil className="h-3 w-3" /> {r ? 'Modifier' : 'Configurer'}
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
