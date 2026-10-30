'use client'

import { useState } from 'react'
import { Archive, Send, Award, Download, Upload, XCircle, AlertTriangle, CheckCircle, FileText, PackageCheck } from 'lucide-react'
import { DELIVERY_METHODS, DGEPN_FIELDS, formatDgepnValue, type DeliveryMethod, type DgepnDetails, type OriginalDelivery } from '@/lib/dgepn'

export interface CertDocument {
  id: number
  docType: string
  originalName: string
  fileSize: number
  createdAt: string
}

export interface CncDepositData {
  id: number
  status: string
  submittedToCncAt: string | null
  cncDepositReference: string | null
  certificateNumber: string | null
  certifiedAt: string | null
  /** CarbonTrack dossier number, distinct from the DGEPN certificate number */
  reference: string | null
  dgepnDetails: DgepnDetails
  original: OriginalDelivery
  documents: CertDocument[]
}

interface Props {
  cert: CncDepositData
  /** The expert drives steps 1–3; GreenLeaves (admin) records the paper original (step 4) */
  role: 'expert' | 'admin'
  onRefresh: () => void
}

function fmtDate(d: string | null) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

function fmtSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`
  return `${(bytes / 1024 / 1024).toFixed(1)} Mo`
}

/** YYYY-MM-DD in local time: slicing an ISO string would give the UTC day (31 July for a certificate of 1 August) */
const localDay = (d: string | Date = new Date()) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
const today = () => localDay()

async function downloadFile(url: string, fallbackName: string) {
  const res = await fetch(url)
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error || 'Téléchargement impossible')
  }
  const disposition = res.headers.get('Content-Disposition') ?? ''
  const match = /filename\*=UTF-8''([^;]+)|filename="([^"]+)"/.exec(disposition)
  const name = match ? decodeURIComponent(match[1] ?? match[2]) : fallbackName
  const blobUrl = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = blobUrl
  a.download = name
  a.click()
  URL.revokeObjectURL(blobUrl)
}

export default function CncDepositCard({ cert, role, onRefresh }: Props) {
  const isExpert = role === 'expert'
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  const [depositDate, setDepositDate] = useState(today())
  const [depositRef, setDepositRef] = useState('')

  const [showUpload, setShowUpload] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [certNumber, setCertNumber] = useState(cert.certificateNumber ?? '')
  const [certDate, setCertDate] = useState(cert.certifiedAt ? localDay(cert.certifiedAt) : today())
  const [details, setDetails] = useState<DgepnDetails>(cert.dgepnDetails ?? {})

  const [editOriginal, setEditOriginal] = useState(false)
  const [original, setOriginal] = useState(cert.original)

  const [showRefusal, setShowRefusal] = useState(false)
  const [refusalReason, setRefusalReason] = useState('')

  const deposited = ['submitted_to_cnc', 'certified'].includes(cert.status)
  const certified = cert.status === 'certified'
  const certificates = cert.documents.filter(d => d.docType === 'certificate')

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key); setError('')
    try { await fn() } catch (e) { setError(e instanceof Error ? e.message : 'Erreur') }
    finally { setBusy(null) }
  }

  const patch = (body: object) => run('patch', async () => {
    const res = await fetch(`/api/expert/certifications/${cert.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'Erreur')
    setShowRefusal(false)
    onRefresh()
  })

  const uploadCertificate = () => run('upload', async () => {
    if (!file) throw new Error('Sélectionnez le fichier du certificat')
    const form = new FormData()
    form.append('file', file)
    form.append('certificateNumber', certNumber.trim())
    form.append('certifiedAt', certDate)
    for (const f of DGEPN_FIELDS) form.append(f.key, details[f.key] ?? '')
    const res = await fetch(`/api/expert/certifications/${cert.id}/certificate`, { method: 'POST', body: form })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'Erreur lors du téléversement')
    setShowUpload(false); setFile(null)
    onRefresh()
  })

  const saveOriginal = () => run('original', async () => {
    const res = await fetch(`/api/admin/certifications/${cert.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'original', ...original }),
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'Erreur')
    setEditOriginal(false)
    onRefresh()
  })

  const input = 'w-full bg-gray-900 border border-gray-700 text-white placeholder-gray-600 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-500'
  const label = 'block text-xs font-medium text-gray-400 mb-1'

  return (
    <div className="bg-gray-800 border border-gray-700 rounded-xl overflow-hidden">
      <div className="px-5 py-3.5 border-b border-gray-700 flex items-center gap-2.5">
        <Send className="w-4 h-4 text-emerald-400" />
        <span className="text-sm font-semibold text-white">Dépôt à la DGEPN &amp; certificat</span>
        {cert.reference && <span className="ml-auto font-mono text-xs text-gray-400">Dossier {cert.reference}</span>}
      </div>

      <div className="divide-y divide-gray-700">
        {error && (
          <div className="mx-5 my-3 flex items-center gap-2 text-xs px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400">
            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />{error}
          </div>
        )}

        {/* 1 — Full dossier */}
        <div className="px-5 py-4 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <Archive className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-white">1. Dossier complet</p>
              <p className="text-xs text-gray-400 mt-0.5">
                ZIP : dossier de certification, rapport d&apos;audit expert, détail des émissions et pièces justificatives de l&apos;entreprise.
              </p>
            </div>
          </div>
          <button
            onClick={() => run('zip', () => downloadFile(`/api/expert/certifications/${cert.id}/dossier`, `dossier-cnc-${cert.id}.zip`))}
            disabled={busy !== null}
            className="flex items-center gap-1.5 text-xs bg-gray-700 hover:bg-gray-600 text-white px-3 py-2 rounded-lg transition-colors disabled:opacity-50 flex-shrink-0"
          >
            <Download className="w-3.5 h-3.5" />{busy === 'zip' ? 'Préparation…' : 'Télécharger'}
          </button>
        </div>

        {/* 2 — Deposit at the DGEPN */}
        <div className="px-5 py-4 space-y-3">
          <div className="flex items-start gap-3">
            <Send className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-white">2. Dépôt du dossier à la DGEPN</p>
              {deposited ? (
                <p className="text-xs text-emerald-400 mt-0.5 flex items-center gap-1.5">
                  <CheckCircle className="w-3.5 h-3.5" />
                  Déposé le {fmtDate(cert.submittedToCncAt)}{cert.cncDepositReference && ` · Réf. ${cert.cncDepositReference}`}
                </p>
              ) : (
                <p className="text-xs text-gray-400 mt-0.5">
                  {cert.status === 'audit_done'
                    ? (isExpert ? 'Après le dépôt physique à la DGEPN, enregistrez-le ici.' : 'En attente du dépôt par l\'expert.')
                    : 'Disponible une fois l\'audit finalisé.'}
                </p>
              )}
            </div>
          </div>

          {isExpert && cert.status === 'audit_done' && (
            <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end pl-7">
              <div>
                <label className={label}>Date du dépôt *</label>
                <input type="date" value={depositDate} max={today()} onChange={e => setDepositDate(e.target.value)} className={input} />
              </div>
              <div>
                <label className={label}>Référence / n° de récépissé</label>
                <input type="text" value={depositRef} onChange={e => setDepositRef(e.target.value)} placeholder="Optionnel" className={input} />
              </div>
              <button
                onClick={() => patch({ action: 'submit_to_cnc', depositDate, depositReference: depositRef })}
                disabled={busy !== null || !depositDate}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-colors disabled:opacity-50"
              >
                {busy === 'patch' ? 'Enregistrement…' : 'Confirmer le dépôt'}
              </button>
            </div>
          )}
        </div>

        {/* 3 — DGEPN certificate (after the CNC's avis) */}
        <div className="px-5 py-4 space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <Award className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-white">3. Certificat délivré par la DGEPN</p>
                {certified ? (<>
                  <p className="text-xs text-emerald-400 mt-0.5 flex items-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5" />
                    N° DGEPN {cert.certificateNumber} · délivré le {fmtDate(cert.certifiedAt)}
                  </p>
                  {DGEPN_FIELDS.some(f => cert.dgepnDetails?.[f.key]) && (
                    <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[auto_1fr]">
                      {DGEPN_FIELDS.filter(f => cert.dgepnDetails?.[f.key]).map(f => (
                        <div key={f.key} className="contents">
                          <dt className="text-gray-500">{f.label}</dt>
                          <dd className="whitespace-pre-line text-gray-300">{formatDgepnValue(f.key, cert.dgepnDetails[f.key]!)}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </>) : (
                  <p className="text-xs text-gray-400 mt-0.5">
                    {deposited
                      ? (isExpert ? 'Téléversez la copie numérique du certificat dès réception.' : 'En attente de l\'avis du CNC et du certificat de la DGEPN.')
                      : 'Disponible après le dépôt à la DGEPN.'}
                  </p>
                )}
              </div>
            </div>
            {isExpert && deposited && !showUpload && (
              <button
                onClick={() => {
                  setCertNumber(cert.certificateNumber ?? '')
                  setCertDate(cert.certifiedAt ? localDay(cert.certifiedAt) : today())
                  setDetails(cert.dgepnDetails ?? {})
                  setShowUpload(true)
                }}
                className="flex items-center gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 rounded-lg transition-colors flex-shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />{certified ? 'Remplacer' : 'Téléverser'}
              </button>
            )}
          </div>

          {certificates.length > 0 && (
            <ul className="pl-7 space-y-1.5">
              {certificates.map((d, i) => (
                <li key={d.id} className="flex items-center justify-between gap-3 bg-gray-900 rounded-lg px-3 py-2">
                  <span className="flex items-center gap-2 text-xs text-gray-300 min-w-0">
                    <FileText className="w-3.5 h-3.5 flex-shrink-0 text-gray-500" />
                    <span className="truncate">{d.originalName}</span>
                    <span className="text-gray-500 flex-shrink-0">{fmtSize(d.fileSize)} · {fmtDate(d.createdAt)}{i > 0 && ' · remplacé'}</span>
                  </span>
                  <button
                    onClick={() => run(`doc-${d.id}`, () => downloadFile(`/api/certification-documents/${d.id}`, d.originalName))}
                    disabled={busy !== null}
                    className="text-xs text-emerald-400 hover:text-emerald-300 disabled:opacity-50 flex-shrink-0"
                  >
                    {busy === `doc-${d.id}` ? '…' : 'Télécharger'}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {isExpert && showUpload && (
            <div className="pl-7 space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className={label}>N° du certificat DGEPN *</label>
                  <input type="text" value={certNumber} onChange={e => setCertNumber(e.target.value)} placeholder="Tel qu'inscrit sur le certificat" className={input} />
                </div>
                <div>
                  <label className={label}>Date de délivrance *</label>
                  <input type="date" value={certDate} max={today()} onChange={e => setCertDate(e.target.value)} className={input} />
                </div>
              </div>
              <p className="text-[11px] text-gray-500">
                Recopiez les mentions du certificat papier. Champs facultatifs : renseignez ceux qui figurent sur le document.
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                {DGEPN_FIELDS.map(f => (
                  <div key={f.key} className={f.type === 'textarea' ? 'sm:col-span-2' : undefined}>
                    <label className={label}>{f.label}</label>
                    {f.type === 'textarea' ? (
                      <textarea
                        rows={2} value={details[f.key] ?? ''} placeholder={f.placeholder}
                        onChange={e => setDetails(d => ({ ...d, [f.key]: e.target.value }))}
                        className={`${input} resize-none`}
                      />
                    ) : (
                      <input
                        type={f.type} inputMode={f.type === 'number' ? 'decimal' : undefined} min={f.type === 'number' ? 0 : undefined} step="any"
                        value={details[f.key] ?? ''} placeholder={'placeholder' in f ? f.placeholder : undefined}
                        onChange={e => setDetails(d => ({ ...d, [f.key]: e.target.value }))}
                        className={input}
                      />
                    )}
                  </div>
                ))}
              </div>
              <div>
                <label className={label}>Copie numérique scannée (PDF, JPG ou PNG — 20 Mo max) *</label>
                <input
                  type="file" accept="application/pdf,image/jpeg,image/png"
                  onChange={e => setFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-gray-400 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-gray-700 file:text-white hover:file:bg-gray-600"
                />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={uploadCertificate}
                  disabled={busy !== null || !file || !certNumber.trim() || !certDate}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium px-4 py-2 rounded-xl transition-colors disabled:opacity-50"
                >
                  {busy === 'upload' ? 'Téléversement…' : 'Enregistrer le certificat'}
                </button>
                <button onClick={() => { setShowUpload(false); setFile(null) }} className="px-4 py-2 rounded-xl bg-gray-700 text-gray-300 text-sm hover:text-white transition-colors">
                  Annuler
                </button>
              </div>
            </div>
          )}

          {/* The DGEPN can still refuse the dossier after deposit */}
          {isExpert && cert.status === 'submitted_to_cnc' && !showUpload && (
            showRefusal ? (
              <div className="pl-7 space-y-2">
                <textarea
                  value={refusalReason} onChange={e => setRefusalReason(e.target.value)} rows={3}
                  placeholder="Motif communiqué par la DGEPN…"
                  className="w-full bg-gray-900 border border-gray-700 text-white rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-500 resize-none"
                />
                <div className="flex gap-2">
                  <button onClick={() => setShowRefusal(false)} className="px-4 py-2 rounded-xl bg-gray-700 text-gray-300 text-sm hover:text-white transition-colors">Annuler</button>
                  <button
                    onClick={() => patch({ action: 'reject', rejectionReason: `Refus de la DGEPN : ${refusalReason.trim()}` })}
                    disabled={busy !== null || !refusalReason.trim()}
                    className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium disabled:opacity-50 transition-colors"
                  >
                    Confirmer le refus
                  </button>
                </div>
              </div>
            ) : (
              <button onClick={() => setShowRefusal(true)} className="ml-7 flex items-center gap-1.5 text-xs text-red-400 hover:text-red-300">
                <XCircle className="w-3.5 h-3.5" />La DGEPN a refusé le dossier
              </button>
            )
          )}
        </div>

        {/* 4 — Paper original, handed over by GreenLeaves */}
        <div className="px-5 py-4 space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <PackageCheck className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-white">4. Original papier remis à l&apos;entreprise</p>
                <p className={`text-xs mt-0.5 ${cert.original?.deliveredAt ? 'text-emerald-400' : 'text-gray-400'}`}>
                  {!certified
                    ? 'Après l’enregistrement du certificat DGEPN.'
                    : cert.original?.deliveredAt
                      ? `${cert.original.method ? DELIVERY_METHODS[cert.original.method] : 'Remis'} le ${fmtDate(cert.original.deliveredAt)} à ${cert.original.deliveredTo}`
                      : cert.original?.receivedAt
                        ? `Reçu de la DGEPN le ${fmtDate(cert.original.receivedAt)} — à remettre à l’entreprise.`
                        : isExpert ? 'GreenLeaves remet l’original à l’entreprise.' : 'Enregistrez la réception de l’original puis sa remise à l’entreprise.'}
                </p>
              </div>
            </div>
            {!isExpert && certified && !editOriginal && (
              <button
                onClick={() => { setOriginal(cert.original); setEditOriginal(true) }}
                className="flex items-center gap-1.5 text-xs bg-gray-700 hover:bg-gray-600 text-white px-3 py-2 rounded-lg transition-colors flex-shrink-0"
              >
                {cert.original?.deliveredAt || cert.original?.receivedAt ? 'Modifier' : 'Enregistrer'}
              </button>
            )}
          </div>

          {!isExpert && editOriginal && (
            <div className="pl-7 space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className={label}>Original reçu de la DGEPN le</label>
                  <input type="date" value={original.receivedAt ?? ''} max={today()} onChange={e => setOriginal(o => ({ ...o, receivedAt: e.target.value || null }))} className={input} />
                </div>
                <div>
                  <label className={label}>Remis à l&apos;entreprise le</label>
                  <input type="date" value={original.deliveredAt ?? ''} max={today()} onChange={e => setOriginal(o => ({ ...o, deliveredAt: e.target.value || null }))} className={input} />
                </div>
                <div>
                  <label className={label}>Remis à (nom et fonction){original.deliveredAt && ' *'}</label>
                  <input type="text" value={original.deliveredTo ?? ''} onChange={e => setOriginal(o => ({ ...o, deliveredTo: e.target.value }))} placeholder="Ex. : M. Ndong, directeur HSE" className={input} />
                </div>
                <div>
                  <label className={label}>Mode de remise{original.deliveredAt && ' *'}</label>
                  <select value={original.method ?? ''} onChange={e => setOriginal(o => ({ ...o, method: (e.target.value || null) as DeliveryMethod | null }))} className={input}>
                    <option value="">—</option>
                    {Object.entries(DELIVERY_METHODS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={saveOriginal}
                  disabled={busy !== null || (!!original.deliveredAt && (!original.deliveredTo?.trim() || !original.method))}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium px-4 py-2 rounded-xl transition-colors disabled:opacity-50"
                >
                  {busy === 'original' ? 'Enregistrement…' : 'Enregistrer'}
                </button>
                <button onClick={() => setEditOriginal(false)} className="px-4 py-2 rounded-xl bg-gray-700 text-gray-300 text-sm hover:text-white transition-colors">
                  Annuler
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
