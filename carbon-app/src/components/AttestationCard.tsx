'use client'

import { useState } from 'react'
import { Award, Download, Upload, CheckCircle, AlertTriangle, FileText, Landmark } from 'lucide-react'

export interface AttestationDocument {
  id: number
  docType: string
  originalName: string
  fileSize: number
  createdAt: string
}

export interface AttestationData {
  id: number
  status: string
  reference: string | null
  attestationAt: string | null
  ministryAvisNumber?: string | null
  ministryAvisDate?: string | null
  ministryAvisNotes?: string | null
  documents: AttestationDocument[]
}

interface Props {
  cert: AttestationData
  role?: 'admin' | 'expert'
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

const localDay = (d: string | Date = new Date()) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}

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

export default function AttestationCard({ cert, role = 'admin', onRefresh }: Props) {
  const isAdmin = role === 'admin'
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [showUpload, setShowUpload] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [attestationDate, setAttestationDate] = useState(
    cert.attestationAt ? localDay(cert.attestationAt) : localDay()
  )

  const issued = cert.status === 'attestation_issued'
  const canIssue = ['audit_done', 'attestation_issued'].includes(cert.status)
  const attestations = cert.documents.filter(d => d.docType === 'attestation')

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key); setError('')
    try { await fn() } catch (e) { setError(e instanceof Error ? e.message : 'Erreur') }
    finally { setBusy(null) }
  }

  const upload = () => run('upload', async () => {
    if (!file) throw new Error('Sélectionnez l’attestation signée')
    const form = new FormData()
    form.append('file', file)
    form.append('attestationDate', attestationDate)
    const res = await fetch(`/api/admin/certifications/${cert.id}/attestation`, { method: 'POST', body: form })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'Erreur lors du téléversement')
    setShowUpload(false)
    setFile(null)
    onRefresh()
  })

  const input = 'w-full bg-gray-900 border border-gray-700 text-white placeholder-gray-600 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-500'
  const label = 'block text-xs font-medium text-gray-400 mb-1'

  return (
    <div className="bg-gray-800 border border-gray-700 rounded-xl overflow-hidden">
      <div className="px-5 py-3.5 border-b border-gray-700 flex items-center gap-2.5">
        <Award className="w-4 h-4 text-emerald-400" />
        <span className="text-sm font-semibold text-white">Attestation de Validation</span>
        {cert.reference && <span className="ml-auto font-mono text-xs text-gray-400">N° de dossier {cert.reference}</span>}
      </div>

      <div className="divide-y divide-gray-700">
        {error && (
          <div className="mx-5 my-3 flex items-center gap-2 text-xs px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400">
            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />{error}
          </div>
        )}

        {/* 1 — Bordereau to print, sign & stamp */}
        <div className="px-5 py-4 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <FileText className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-white">1. Bordereau à imprimer, signer et tamponner</p>
              <p className="text-xs text-gray-400 mt-0.5">
                Généré depuis le bilan et le rapport d’audit. Imprimez-le, faites-le signer et apposer le cachet Hyra Carbone.
              </p>
            </div>
          </div>
          <button
            onClick={() => run('template', () => downloadFile(
              `/api/admin/certifications/${cert.id}/attestation`,
              `attestation-validation-${cert.reference ?? cert.id}.pdf`,
            ))}
            disabled={busy !== null}
            className="flex items-center gap-1.5 text-xs bg-gray-700 hover:bg-gray-600 text-white px-3 py-2 rounded-lg transition-colors disabled:opacity-50 flex-shrink-0"
          >
            <Download className="w-3.5 h-3.5" />{busy === 'template' ? 'Préparation…' : 'Télécharger'}
          </button>
        </div>

        {/* 2 — Upload the signed & stamped attestation */}
        <div className="px-5 py-4 space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <Upload className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-white">2. Attestation signée et tamponnée</p>
                {issued ? (
                  <p className="text-xs text-emerald-400 mt-0.5 flex items-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5" />
                    Délivrée le {fmtDate(cert.attestationAt)} — dossier complet
                  </p>
                ) : (
                  <p className="text-xs text-gray-400 mt-0.5">
                    {cert.status === 'audit_done'
                      ? 'Téléversez la copie scannée : le dossier devient complet et visible par le Ministère.'
                      : 'Disponible une fois l’audit terrain clôturé.'}
                  </p>
                )}
              </div>
            </div>
            {isAdmin && canIssue && !showUpload && (
              <button
                onClick={() => { setShowUpload(true); setAttestationDate(cert.attestationAt ? localDay(cert.attestationAt) : localDay()) }}
                className="flex items-center gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 rounded-lg transition-colors flex-shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />{issued ? 'Remplacer' : 'Téléverser'}
              </button>
            )}
          </div>

          {attestations.length > 0 && (
            <ul className="pl-7 space-y-1.5">
              {attestations.map((d, i) => (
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

          {isAdmin && showUpload && (
            <div className="pl-7 space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className={label}>Date de délivrance *</label>
                  <input type="date" value={attestationDate} max={localDay()} onChange={e => setAttestationDate(e.target.value)} className={input} />
                </div>
                <div>
                  <label className={label}>Copie scannée (PDF, JPG ou PNG — 20 Mo max) *</label>
                  <input
                    type="file" accept="application/pdf,image/jpeg,image/png"
                    onChange={e => setFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-xs text-gray-400 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-gray-700 file:text-white hover:file:bg-gray-600"
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={upload}
                  disabled={busy !== null || !file || !attestationDate}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium px-4 py-2 rounded-xl transition-colors disabled:opacity-50"
                >
                  {busy === 'upload' ? 'Téléversement…' : 'Délivrer l’attestation'}
                </button>
                <button onClick={() => { setShowUpload(false); setFile(null) }} className="px-4 py-2 rounded-xl bg-gray-700 text-gray-300 text-sm hover:text-white transition-colors">
                  Annuler
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 3 — Ministry national seal (informational) */}
        <div className="px-5 py-4">
          <div className="flex items-start gap-3">
            <Landmark className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-white">3. Avis de Conformité du Ministère</p>
              <p className={`text-xs mt-0.5 ${cert.ministryAvisNumber ? 'text-emerald-400' : 'text-gray-400'}`}>
                {cert.ministryAvisNumber
                  ? `N° ${cert.ministryAvisNumber} · ${fmtDate(cert.ministryAvisDate ?? null)} — sceau national apposé par le Ministère.`
                  : 'Sceau national optionnel. Le dossier est complet sans lui ; le Ministère peut le téléverser après vérification.'}
              </p>
              {cert.ministryAvisNotes && <p className="mt-1 text-xs text-gray-500 italic">{cert.ministryAvisNotes}</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
