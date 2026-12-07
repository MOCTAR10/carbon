'use client'

import { useEffect, useState } from 'react'
import { Search, Building2, LoaderCircle, AlertCircle } from 'lucide-react'

type FoundCompany = {
  id: number; name: string; categoryCode: string
  logoUrl: string | null; accessStatus: string
  requestStatus: 'pending' | 'approved' | null
}

const FALLBACK_CATEGORIES: Record<string, string> = {
  micro: 'Micro / non assujetti', pme: 'PME', pme_plus: 'PME étendue',
  moyenne: 'Moyenne entreprise', grande: 'Grande entreprise / assujettie',
}

const inputCls = 'h-11 w-full rounded-xl border border-ivory-400 bg-white px-3.5 text-sm text-ink-800 outline-none transition placeholder:text-ink-400 focus:border-forest-500 focus:ring-4 focus:ring-forest-100'
const labelCls = 'mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-600'

/**
 * Public registry lookup: search existing companies, or send a simple add request.
 * No claim, no identity/RCCM upload, no password. Ministry validates before activation.
 */
export default function RegistrySearch({ compact = false }: { compact?: boolean }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<FoundCompany[]>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [error, setError] = useState('')
  const [categories, setCategories] = useState<Record<string, string>>(FALLBACK_CATEGORIES)

  useEffect(() => {
    fetch('/api/registry/categories')
      .then(res => res.ok ? res.json() : Promise.reject(new Error('categories unavailable')))
      .then(data => {
        if (Array.isArray(data.categories) && data.categories.length > 0) {
          const map: Record<string, string> = {}
          for (const c of data.categories) map[c.code] = c.label
          setCategories(map)
        }
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (q.trim().length < 2) {
      let cancelled = false
      setLoading(true); setError('')
      fetch('/api/registry/search?browse=1')
        .then(res => res.ok ? res.json() : Promise.reject(new Error('search unavailable')))
        .then(data => { if (!cancelled) { setResults(data.companies || []); setSearched(true) } })
        .catch(() => { if (!cancelled) { setError('Recherche indisponible. Réessayez.'); setSearched(true) } })
        .finally(() => { if (!cancelled) setLoading(false) })
      return () => { cancelled = true }
    }
    const t = setTimeout(async () => {
      setLoading(true); setError('')
      try {
        const res = await fetch(`/api/registry/search?q=${encodeURIComponent(q.trim())}`)
        const data = await res.json()
        setResults(data.companies || [])
        setSearched(true)
      } catch { setError('Recherche indisponible. Réessayez.'); setSearched(true) }
      finally { setLoading(false) }
    }, 300)
    return () => clearTimeout(t)
  }, [q])


  return (
    <div className={compact ? '' : 'rounded-2xl border border-ivory-300 bg-white p-4 shadow-soft sm:p-5'}>
      {!compact && (
        <div className="mb-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-600">Annuaire public</p>
          <h2 className="mt-1 font-display text-xl text-forest-900">Rechercher une entreprise</h2>
          <p className="mt-1 text-sm text-ink-500">Annuaire informatif des entreprises enregistrées.</p>
        </div>
      )}

      {error && (
        <div role="alert" className="mb-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
          <AlertCircle className="mt-0.5 size-4 flex-shrink-0" /> <span className="flex-1">{error}</span>
        </div>
      )}
<div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
        <input
          value={q} onChange={e => { setQ(e.target.value); setError('') }}
          placeholder="Rechercher par nom d’entreprise…"
          className="h-12 w-full rounded-xl border border-ivory-300 bg-ivory-50/80 pl-11 pr-4 text-[13px] text-ink-800 outline-none transition placeholder:text-ink-400 focus:border-forest-500 focus:bg-white focus:ring-4 focus:ring-forest-100"
        />
      </div>

      {loading && <div className="mt-3 flex items-center gap-2 text-xs text-ink-500"><LoaderCircle className="size-4 animate-spin" />Recherche…</div>}

      {searched && !loading && (
        <div className="mt-3 space-y-2">
          {results.map(c => (
            <div key={c.id} className="flex items-center gap-3 rounded-xl border border-ivory-200 bg-white px-3 py-2.5">
              {c.logoUrl ? <img src={c.logoUrl} alt="" className="size-9 rounded-lg object-cover ring-1 ring-ivory-200" /> : <span className="flex size-9 items-center justify-center rounded-lg bg-forest-50 text-forest-700"><Building2 className="size-4" /></span>}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-forest-900">{c.name}</p>
                <p className="text-[11px] text-ink-500">{categories[c.categoryCode] || c.categoryCode || 'Catégorie à confirmer'} · {c.accessStatus === 'active' ? 'Accès actif' : 'Accès en cours de validation'}</p>
              </div>
              {c.requestStatus === 'pending' && <span className="rounded-full bg-gold-50 px-2 py-1 text-[10px] font-semibold text-gold-700">Demande en cours</span>}
            </div>
          ))}
          {results.length === 0 && <p className="text-xs text-ink-500">Aucune entreprise trouvée. Vous pouvez envoyer une demande d’ajout.</p>}
        </div>
      )}

    </div>
  )
}
