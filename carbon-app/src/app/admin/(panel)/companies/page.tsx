'use client'

import { useState, useEffect, useCallback } from 'react'
import { Building2, Search, ChevronLeft, ChevronRight, X, Users, ClipboardList, Eye, ShieldCheck, Ban, Send, CheckCircle2, Upload } from 'lucide-react'

type SubStatus = 'pending' | 'active' | 'suspended'
interface Company {
  id: number
  name: string
  rccm: string
  sector: string
  createdAt: string
  userCount: number
  siteCount: number
  assessmentCount: number
  subscriptionStatus: SubStatus
  subscriptionStatusUpdatedAt: string | null
  pendingProofs: number
}

interface CompanyDetail {
  company: {
    id: number; name: string; rccm: string; sector: string; createdAt: string;
    subscriptionStatus: SubStatus; subscriptionStatusUpdatedAt: string | null; subscriptionStatusNote: string | null;
    subscriptionActivatedAt: string | null; subscriptionProofName: string | null; subscriptionProofReference: string | null;
    subscriptionProofPaidAt: string | null; subscriptionProofAmount: number | null;
    annualAmount: number | null;
  }
  users: { id: number; email: string; firstName: string; lastName: string; phone: string; role: string; createdAt: string }[]
  sites: { id: number; name: string; type: string; address: string; assessmentCount: number }[]
  payments: {
    id: number; amount: number; currency: string; method: string | null; reference: string | null
    periodLabel: string | null; reason: string | null; status: string
    proofName: string | null; proofUrl: string | null; paidAt: string; createdAt: string
  }[]
}

const SECTORS: Record<string, string> = {
  agriculture: 'Agriculture', industrie: 'Industrie', transport: 'Transport',
  energie: '?nergie', construction: 'Construction', commerce: 'Commerce',
  services: 'Services', mining: 'Mines', telecom: 'T?l?communications',
  banque: 'Banque & Finance', sante: 'Sant?', education: '?ducation', autre: 'Autre',
}

const STATUS: Record<SubStatus, { label: string; cls: string }> = {
  pending: { label: 'Abonnement en attente', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  active: { label: 'Abonnement actif', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  suspended: { label: 'Abonnement suspendu', cls: 'bg-red-500/15 text-red-300 border-red-500/30' },
}

const PAYMENT_STATUS: Record<string, { label: string; cls: string }> = {
  submitted: { label: 'À vérifier', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  verified: { label: 'Vérifié', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  recorded: { label: 'Payé', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  paid: { label: 'Payé', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
}

function formatDate(d: string | null | undefined) {
  if (!d) return '?'
  const dt = new Date(d)
  return Number.isNaN(dt.getTime()) ? '?' : dt.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function AdminCompanies() {
  const [companies, setCompanies] = useState<Company[]>([])
  const [total, setTotal] = useState(0)
  const [pages, setPages] = useState(1)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [sector, setSector] = useState('')
  const [detail, setDetail] = useState<CompanyDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [actionBusy, setActionBusy] = useState<string | null>(null)
  const [actionMsg, setActionMsg] = useState('')
  const [actionErr, setActionErr] = useState('')
  const [note, setNote] = useState('')
  const [proofFile, setProofFile] = useState<File | null>(null)
  const [proofRef, setProofRef] = useState('')
  const [proofDate, setProofDate] = useState('')
  const [proofAmount, setProofAmount] = useState('')
  const [annualAmount, setAnnualAmount] = useState('')

  const loadCompanies = useCallback(async (p = 1) => {
    setLoading(true)
    const params = new URLSearchParams({ page: String(p) })
    if (search) params.set('search', search)
    if (sector) params.set('sector', sector)
    const res = await fetch(`/api/admin/companies?${params}`)
    const data = await res.json()
    setCompanies(data.companies || [])
    setTotal(data.total || 0)
    setPages(data.pages || 1)
    setPage(p)
    setLoading(false)
  }, [search, sector])

  useEffect(() => { loadCompanies(1) }, [loadCompanies])

  const openDetail = async (id: number) => {
    setDetailLoading(true); setDetail(null); setActionMsg(''); setActionErr('')
    setNote(''); setProofFile(null); setProofRef(''); setProofDate(''); setProofAmount('')
    const res = await fetch(`/api/admin/companies/${id}`)
    const data = await res.json()
    setDetail(data)
    setAnnualAmount(data.company?.annualAmount != null ? String(data.company.annualAmount) : '')
    setDetailLoading(false)
  }

  const saveAnnualAmount = async () => {
    if (!detail) return
    setActionBusy('amount'); setActionErr(''); setActionMsg('')
    try {
      const res = await fetch(`/api/admin/companies/${detail.company.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ annualAmount: annualAmount.trim() || null }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Enregistrement impossible')
      setDetail(d => d ? { ...d, company: { ...d.company, annualAmount: data.annualAmount } } : d)
      setActionMsg('Montant annuel convenu enregistré.')
      await loadCompanies(page)
    } catch (e) {
      setActionErr(e instanceof Error ? e.message : 'Erreur')
    } finally {
      setActionBusy(null)
    }
  }

  const runAction = async (action: 'request_payment' | 'activate' | 'suspend' | 'reactivate' | 'set_pending') => {
    if (!detail) return
    const pendingProof = detail.payments?.find(p => p.status === 'submitted')
    if (action === 'activate' && !proofFile && !pendingProof) { setActionErr('Aucune preuve de paiement à vérifier.'); return }
    setActionBusy(action); setActionErr(''); setActionMsg('')
    try {
      const fd = new FormData()
      fd.append('action', action)
      if (note.trim()) fd.append('note', note.trim())
      if (action === 'activate') {
        if (proofFile) fd.append('proof', proofFile)
        if (proofRef.trim()) fd.append('reference', proofRef.trim())
        if (proofDate) fd.append('paidAt', proofDate)
        if (proofAmount.trim()) fd.append('amount', proofAmount.trim())
      }
      const res = await fetch(`/api/admin/companies/${detail.company.id}/subscription`, { method: 'POST', body: fd })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Action impossible')
      setActionMsg(
        action === 'activate' ? 'Abonnement confirm? actif.' :
        action === 'request_payment' ? 'Demande de paiement envoy?e.' :
        action === 'suspend' ? 'Acc?s suspendu temporairement.' :
        'Statut mis ? jour.'
      )
      await openDetail(detail.company.id)
      await loadCompanies(page)
    } catch (e) {
      setActionErr(e instanceof Error ? e.message : 'Erreur')
    } finally {
      setActionBusy(null)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white">Entreprises</h1>
        <p className="text-gray-400 text-sm mt-1">{total} entreprise{total !== 1 ? 's' : ''} enregistrée{total !== 1 ? 's' : ''} · gestion abonnement par Hyra Admin</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
          <input type="text" placeholder="Rechercher par nom, RCCM..." value={search}
            onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && loadCompanies(1)}
            className="w-full bg-gray-800 border border-gray-700 text-white placeholder-gray-500 rounded-lg pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-brand-500" />
        </div>
        <select value={sector} onChange={e => setSector(e.target.value)}
          className="bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-brand-500">
          <option value="">Tous les secteurs</option>
          {Object.entries(SECTORS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button onClick={() => loadCompanies(1)} className="bg-brand-600 hover:bg-brand-700 text-white px-4 py-2.5 rounded-lg text-sm font-medium transition-colors">Rechercher</button>
      </div>

      <div className="bg-gray-800 border border-gray-700 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-gray-700">
              <th className="text-left text-gray-400 font-medium px-4 py-3">Entreprise</th>
              <th className="text-left text-gray-400 font-medium px-4 py-3 hidden md:table-cell">Abonnement</th>
              <th className="text-center text-gray-400 font-medium px-4 py-3 hidden lg:table-cell">Utilisateurs</th>
              <th className="text-center text-gray-400 font-medium px-4 py-3 hidden lg:table-cell">Bilans</th>
              <th className="text-left text-gray-400 font-medium px-4 py-3 hidden md:table-cell">Inscrit</th>
              <th className="text-right text-gray-400 font-medium px-4 py-3">Action</th>
            </tr></thead>
            <tbody>
              {loading && <tr><td colSpan={6} className="text-center py-10 text-gray-500">Chargement...</td></tr>}
              {!loading && companies.length === 0 && <tr><td colSpan={6} className="text-center py-10 text-gray-500">Aucune entreprise trouvée.</td></tr>}
              {companies.map(c => {
                const st = STATUS[c.subscriptionStatus] || STATUS.pending
                return (
                  <tr key={c.id} className="border-b border-gray-700/50 hover:bg-gray-700/30 transition-colors">
                    <td className="px-4 py-3"><div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-gray-700 rounded-lg flex items-center justify-center flex-shrink-0"><Building2 className="w-4 h-4 text-gray-400" /></div>
                      <div><p className="font-medium text-white">{c.name}</p><p className="text-xs text-gray-500">{c.rccm || '—'}</p></div>
                    </div></td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${st.cls}`}>{st.label}</span>
                        {c.pendingProofs > 0 && (
                          <span className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                            {c.pendingProofs} preuve{c.pendingProofs > 1 ? 's' : ''} à vérifier
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center hidden lg:table-cell"><span className="inline-flex items-center gap-1 text-gray-300"><Users className="w-3.5 h-3.5" />{c.userCount}</span></td>
                    <td className="px-4 py-3 text-center hidden lg:table-cell"><span className="inline-flex items-center gap-1 text-gray-300"><ClipboardList className="w-3.5 h-3.5" />{c.assessmentCount}</span></td>
                    <td className="px-4 py-3 text-gray-400 text-xs hidden md:table-cell">{formatDate(c.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => openDetail(c.id)} className="inline-flex items-center gap-1.5 text-xs text-brand-400 hover:text-brand-300 bg-brand-500/10 hover:bg-brand-500/20 px-3 py-1.5 rounded-lg transition-colors"><Eye className="w-3.5 h-3.5" /> Gérer</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-700">
            <p className="text-xs text-gray-500">Page {page} sur {pages}</p>
            <div className="flex items-center gap-2">
              <button onClick={() => loadCompanies(page - 1)} disabled={page <= 1} className="p-1.5 rounded-lg bg-gray-700 text-gray-400 hover:text-white disabled:opacity-40"><ChevronLeft className="w-4 h-4" /></button>
              <button onClick={() => loadCompanies(page + 1)} disabled={page >= pages} className="p-1.5 rounded-lg bg-gray-700 text-gray-400 hover:text-white disabled:opacity-40"><ChevronRight className="w-4 h-4" /></button>
            </div>
          </div>
        )}
      </div>

      {(detail || detailLoading) && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-gray-700 sticky top-0 bg-gray-900 z-10">
              <h2 className="text-lg font-bold text-white">{detail ? detail.company.name : 'Chargement...'}</h2>
              <button onClick={() => setDetail(null)} className="p-1.5 text-gray-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            {detailLoading && <div className="p-8 text-center text-gray-500">Chargement...</div>}
            {detail && (() => {
              const st = STATUS[detail.company.subscriptionStatus] || STATUS.pending
              return (
                <div className="p-5 space-y-5">
                  {actionMsg && <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 px-3 py-2 text-sm">{actionMsg}</div>}
                  {actionErr && <div className="rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 px-3 py-2 text-sm">{actionErr}</div>}

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div><p className="text-xs text-gray-500 uppercase tracking-wide">RCCM</p><p className="text-sm text-white mt-0.5">{detail.company.rccm || '?'}</p></div>
                    <div><p className="text-xs text-gray-500 uppercase tracking-wide">Secteur</p><p className="text-sm text-white mt-0.5">{SECTORS[detail.company.sector] || detail.company.sector}</p></div>
                    <div><p className="text-xs text-gray-500 uppercase tracking-wide">Inscrit le</p><p className="text-sm text-white mt-0.5">{formatDate(detail.company.createdAt)}</p></div>
                    <div><p className="text-xs text-gray-500 uppercase tracking-wide">Abonnement</p><span className={`inline-flex mt-1 rounded-full border px-2.5 py-1 text-xs font-medium ${st.cls}`}>{st.label}</span></div>
                  </div>

                  <div className="bg-gray-800 border border-gray-700 rounded-xl p-4 space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-white flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-brand-400" /> Gestion abonnement (Hyra Admin)</h3>
                      <p className="text-xs text-gray-400 mt-1">L’entreprise téléverse sa preuve depuis son espace Conformité. Vous pouvez aussi joindre une preuve manuellement, puis vérifier et activer.</p>
                    </div>

                    <div className="rounded-xl border border-brand-500/20 bg-brand-500/5 p-3">
                      <label className="block text-xs text-gray-400 mb-1">Montant annuel convenu (FCFA)</label>
                      <div className="flex gap-2">
                        <input
                          value={annualAmount}
                          onChange={e => setAnnualAmount(e.target.value)}
                          inputMode="numeric"
                          placeholder="Ex. 3000000"
                          className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white"
                        />
                        <button
                          type="button"
                          onClick={saveAnnualAmount}
                          disabled={actionBusy === 'amount'}
                          className="flex-shrink-0 rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-700 disabled:opacity-50"
                        >
                          {actionBusy === 'amount' ? 'Enregistrement…' : 'Enregistrer'}
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] text-gray-500">Montant négocié avec l’entreprise, affiché dans son espace Conformité.</p>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div><label className="block text-xs text-gray-400 mb-1">Note interne (optionnel)</label><input value={note} onChange={e => setNote(e.target.value)} className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white" placeholder="Motif, canal, référence interne..." /></div>
                      <div><label className="block text-xs text-gray-400 mb-1">Preuve admin (optionnel)</label><input type="file" onChange={e => setProofFile(e.target.files?.[0] || null)} className="w-full text-xs text-gray-300 file:mr-2 file:rounded-md file:border-0 file:bg-gray-700 file:px-2.5 file:py-1.5 file:text-white" /></div>
                      <div><label className="block text-xs text-gray-400 mb-1">Référence (optionnel)</label><input value={proofRef} onChange={e => setProofRef(e.target.value)} className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white" /></div>
                      <div className="grid grid-cols-2 gap-2">
                        <div><label className="block text-xs text-gray-400 mb-1">Date paiement</label><input type="date" value={proofDate} onChange={e => setProofDate(e.target.value)} className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white" /></div>
                        <div><label className="block text-xs text-gray-400 mb-1">Montant</label><input value={proofAmount} onChange={e => setProofAmount(e.target.value)} className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white" placeholder="FCFA" /></div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button disabled={!!actionBusy} onClick={() => runAction('request_payment')} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 disabled:opacity-50"><Send className="w-3.5 h-3.5" /> Envoyer demande de paiement</button>
                      <button disabled={!!actionBusy} onClick={() => runAction('activate')} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"><CheckCircle2 className="w-3.5 h-3.5" /> Confirmer l’abonnement actif</button>
                      <button disabled={!!actionBusy} onClick={() => runAction('suspend')} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-red-500/15 text-red-300 hover:bg-red-500/25 disabled:opacity-50"><Ban className="w-3.5 h-3.5" /> Suspendre temporairement</button>
                      <button disabled={!!actionBusy} onClick={() => runAction('reactivate')} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-gray-700 text-gray-200 hover:bg-gray-600 disabled:opacity-50"><ShieldCheck className="w-3.5 h-3.5" /> Réactiver (en attente)</button>
                    </div>
                    {(detail.company.subscriptionProofName || detail.company.subscriptionStatusNote) && (
                      <div className="text-xs text-gray-400 border-t border-gray-700 pt-3 space-y-1">
                        {detail.company.subscriptionProofName && <p><span className="text-gray-500">Dernière preuve :</span> {detail.company.subscriptionProofName}{detail.company.subscriptionProofReference ? ` · Réf ${detail.company.subscriptionProofReference}` : ''}{detail.company.subscriptionProofPaidAt ? ` · ${formatDate(detail.company.subscriptionProofPaidAt)}` : ''}{detail.company.subscriptionProofAmount != null ? ` · ${detail.company.subscriptionProofAmount} FCFA` : ''}</p>}
                        {detail.company.subscriptionStatusNote && <p><span className="text-gray-500">Note:</span> {detail.company.subscriptionStatusNote}</p>}
                        {detail.company.subscriptionStatusUpdatedAt && <p><span className="text-gray-500">Maj statut:</span> {formatDate(detail.company.subscriptionStatusUpdatedAt)}</p>}
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-gray-300 mb-2">Preuves de paiement ({detail.payments.length})</h3>
                    {detail.payments.length === 0 ? (
                      <p className="text-xs text-gray-500 bg-gray-800 rounded-lg px-3 py-2.5">Aucune preuve reçue pour le moment.</p>
                    ) : (
                      <div className="space-y-2">
                        {detail.payments.map(p => {
                          const ps = PAYMENT_STATUS[p.status] || { label: p.status, cls: 'bg-gray-700 text-gray-300 border-gray-600' }
                          return (
                            <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 bg-gray-800 rounded-lg px-3 py-2.5">
                              <div className="min-w-0">
                                <p className="text-sm text-white">
                                  {p.amount.toLocaleString('fr-FR')} {p.currency}
                                  <span className={`ml-2 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${ps.cls}`}>{ps.label}</span>
                                </p>
                                <p className="text-xs text-gray-400">
                                  Reçu le {formatDate(p.paidAt)}{p.reference ? ` · ${p.reference}` : ''}{p.periodLabel ? ` · ${p.periodLabel}` : ''}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                {p.proofUrl && (
                                  <a href={p.proofUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-brand-400 hover:text-brand-300 underline underline-offset-2">
                                    Télécharger
                                  </a>
                                )}
                                {p.status === 'submitted' && (
                                  <button
                                    disabled={!!actionBusy}
                                    onClick={() => runAction('activate')}
                                    className="rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
                                  >
                                    Vérifier et activer
                                  </button>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-gray-300 mb-2">Utilisateurs ({detail.users.length})</h3>
                    <div className="space-y-2">{detail.users.map(u => (
                      <div key={u.id} className="flex items-center justify-between bg-gray-800 rounded-lg px-3 py-2.5">
                        <div><p className="text-sm text-white">{u.firstName} {u.lastName}</p><p className="text-xs text-gray-400">{u.email}</p></div>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${u.role === 'admin' ? 'bg-yellow-500/20 text-yellow-400' : 'bg-gray-700 text-gray-400'}`}>{u.role}</span>
                      </div>
                    ))}</div>
                  </div>

                  {detail.sites.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-gray-300 mb-2">Sites</h3>
                      <div className="space-y-2">{detail.sites.map(s => (
                        <div key={s.id} className="flex items-center justify-between bg-gray-800 rounded-lg px-3 py-2.5">
                          <div><p className="text-sm text-white">{s.name}</p><p className="text-xs text-gray-400">{s.type} ? {s.address || '?'}</p></div>
                          <span className="text-xs text-gray-500">{s.assessmentCount} bilan{s.assessmentCount > 1 ? 's' : ''}</span>
                        </div>
                      ))}</div>
                    </div>
                  )}
                </div>
              )
            })()}
          </div>
        </div>
      )}
    </div>
  )
}
