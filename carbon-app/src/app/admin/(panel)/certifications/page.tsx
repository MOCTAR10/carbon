'use client'

import { useState, useEffect } from 'react'
import { Award, X, CheckCircle, XCircle, Clock, User, AlertCircle, FileText, Eye, Send, ShieldCheck } from 'lucide-react'
import { useRouter } from 'next/navigation'
import QRCodeImage from '@/components/QRCodeImage'

interface Certification {
  id: number
  assessmentId: number
  assessmentName: string
  assessmentYear: number
  siteName: string
  totalCo2eq: number
  scope1: number
  scope2: number
  scope3: number
  status: string
  expertName: string | null
  expertEmail: string | null
  inspectionDate: string | null
  inspectionNotes: string | null
  companyMessage: string | null
  adminNotes: string | null
  rejectionReason: string | null
  attestationAt: string | null
  reference: string | null
  auditScheduledDate: string | null
  auditLocation: string | null
  ministryAvisNumber: string | null
  ministryAvisDate: string | null
  ministryAvisAt: string | null
  requestedAt: string
  company: { id: number; name: string }
  documents: { id: number; docType: string; originalName: string; fileSize: number; createdAt: string }[]
}

const STATUS_LABELS: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
  pending:            { label: 'Demande reçue',        cls: 'bg-yellow-500/20 text-yellow-400', icon: <Clock className="w-3 h-3" /> },
  assigned:           { label: 'Audit planifié',       cls: 'bg-blue-500/20 text-blue-400',     icon: <User className="w-3 h-3" /> },
  in_progress:        { label: 'Audit en cours',       cls: 'bg-violet-500/20 text-violet-400', icon: <AlertCircle className="w-3 h-3" /> },
  audit_done:         { label: 'Audit réalisé',        cls: 'bg-teal-500/20 text-teal-400',     icon: <ShieldCheck className="w-3 h-3" /> },
  attestation_issued: { label: 'Attestation délivrée', cls: 'bg-green-500/20 text-green-400',   icon: <CheckCircle className="w-3 h-3" /> },
  rejected:           { label: 'Refusée',              cls: 'bg-red-500/20 text-red-400',       icon: <XCircle className="w-3 h-3" /> },
}

function StatusBadge({ status }: { status: string }) {
  const s = STATUS_LABELS[status] || { label: status, cls: 'bg-gray-700 text-gray-400', icon: null }
  return (
    <span className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full ${s.cls}`}>
      {s.icon}{s.label}
    </span>
  )
}

function formatDate(d: string | null) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
}

type ModalMode = 'assign' | 'reject' | 'notes' | null

export default function AdminCertifications() {
  const router = useRouter()
  const [certs, setCerts] = useState<Certification[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('all')
  const [selected, setSelected] = useState<Certification | null>(null)
  const [modalMode, setModalMode] = useState<ModalMode>(null)
  const [submitting, setSubmitting] = useState(false)

  // Expert list for dropdown
  const [experts, setExperts] = useState<{ id: number; firstName: string; lastName: string; email: string }[]>([])
  const [expertUserId, setExpertUserId] = useState('')

  // Form states
  const [inspectionDate, setInspectionDate] = useState('')
  const [auditLocation, setAuditLocation] = useState('')
  const [adminNotes, setAdminNotes] = useState('')
  const [rejectionReason, setRejectionReason] = useState('')

  const load = async () => {
    setLoading(true)
    const res = await fetch('/api/admin/certifications')
    const data = await res.json()
    setCerts(Array.isArray(data) ? data : [])
    setLoading(false)
  }

  useEffect(() => {
    load()
    // Load experts for dropdown
    fetch('/api/admin/experts?limit=100')
      .then(r => r.json())
      .then(data => setExperts(data.experts || []))
      .catch(() => {})
  }, [])

  const filtered = statusFilter === 'all' ? certs : certs.filter(c => c.status === statusFilter)

  const openModal = (cert: Certification, mode: ModalMode) => {
    setSelected(cert)
    setModalMode(mode)
    setExpertUserId('')
    setInspectionDate(cert.auditScheduledDate ? cert.auditScheduledDate.slice(0, 10) : '')
    setAuditLocation(cert.auditLocation ?? '')
    setAdminNotes(cert.adminNotes || '')
    setRejectionReason('')
  }

  const closeModal = () => {
    setSelected(null)
    setModalMode(null)
  }

  const submit = async () => {
    if (!selected) return
    setSubmitting(true)

    let body: object = { action: modalMode }
    if (modalMode === 'assign') {
      body = { action: 'assign', expertUserId: parseInt(expertUserId), inspectionDate: inspectionDate || null, auditLocation: auditLocation || null, adminNotes }
    } else if (modalMode === 'reject') {
      body = { action: 'reject', rejectionReason, adminNotes }
    } else if (modalMode === 'notes') {
      body = { action: 'notes', adminNotes }
    }

    await fetch(`/api/admin/certifications/${selected.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

    setSubmitting(false)
    closeModal()
    load()
  }

  const quickAction = async (cert: Certification, action: string) => {
    await fetch(`/api/admin/certifications/${cert.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    })
    load()
  }

  const counts = {
    all: certs.length,
    pending: certs.filter(c => c.status === 'pending').length,
    assigned: certs.filter(c => c.status === 'assigned').length,
    in_progress: certs.filter(c => c.status === 'in_progress').length,
    audit_done: certs.filter(c => c.status === 'audit_done').length,
    attestation_issued: certs.filter(c => c.status === 'attestation_issued').length,
    rejected: certs.filter(c => c.status === 'rejected').length,
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white">Attestations de validation</h1>
        <p className="text-gray-400 text-sm mt-1">
          {counts.all} dossier{counts.all !== 1 ? 's' : ''} · {counts.pending} en attente de planification
        </p>
      </div>

      {/* Status tabs */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {[
          { key: 'all', label: `Tous (${counts.all})` },
          { key: 'pending', label: `Demandes reçues (${counts.pending})` },
          { key: 'assigned', label: `Audits planifiés (${counts.assigned})` },
          { key: 'in_progress', label: `Audits en cours (${counts.in_progress})` },
          { key: 'audit_done', label: `Audits réalisés (${counts.audit_done})` },
          { key: 'attestation_issued', label: `Attestations délivrées (${counts.attestation_issued})` },
          { key: 'rejected', label: `Refusées (${counts.rejected})` },
        ].map(tab => (
          <button
            key={tab.key}
            onClick={() => setStatusFilter(tab.key)}
            className={`flex-shrink-0 whitespace-nowrap text-xs px-3 py-2 min-h-9 rounded-lg font-medium transition-colors ${
              statusFilter === tab.key
                ? 'bg-brand-600 text-white'
                : 'bg-gray-800 border border-gray-700 text-gray-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* List */}
      {loading && (
        <div className="text-center py-10 text-gray-500">Chargement...</div>
      )}
      {!loading && filtered.length === 0 && (
        <div className="text-center py-10 text-gray-500">Aucune certification dans cette catégorie.</div>
      )}
      <div className="space-y-3">
        {filtered.map(cert => (
          <div key={cert.id} className="bg-gray-800 border border-gray-700 rounded-xl p-5">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <StatusBadge status={cert.status} />
                  {cert.reference && (
                    <span className="text-xs text-gray-500 font-mono">{cert.reference}</span>
                  )}
                  {cert.ministryAvisNumber && (
                    <span className="text-xs text-gold-400">Avis Ministère {cert.ministryAvisNumber}</span>
                  )}
                </div>
                <h3 className="text-base font-semibold text-white">
                  {cert.company.name}
                </h3>
                <p className="text-sm text-gray-400 mt-0.5">
                  {cert.assessmentName} · {cert.assessmentYear} · {cert.siteName}
                </p>
                <div className="flex flex-wrap gap-4 mt-2 text-xs text-gray-500">
                  <span>Total: <span className="text-gray-300">{cert.totalCo2eq.toFixed(1)} tCO₂e</span></span>
                  <span>S1: {cert.scope1.toFixed(1)}</span>
                  <span>S2: {cert.scope2.toFixed(1)}</span>
                  <span>S3: {cert.scope3.toFixed(1)}</span>
                  <span>Demandé: {formatDate(cert.requestedAt)}</span>
                </div>
                {cert.expertName && (
                  <p className="text-xs text-blue-400 mt-1.5">
                    Agent Hyra Carbone : {cert.expertName} {cert.expertEmail ? `(${cert.expertEmail})` : ''}
                    {cert.auditScheduledDate ? ` · Audit : ${formatDate(cert.auditScheduledDate)}` : ''}
                  </p>
                )}
                {cert.companyMessage && (
                  <p className="text-xs text-gray-400 mt-1.5 italic border-l-2 border-gray-600 pl-2">{cert.companyMessage}</p>
                )}
                {cert.rejectionReason && (
                  <p className="text-xs text-red-400 mt-1.5">Motif rejet: {cert.rejectionReason}</p>
                )}
                {cert.documents.length > 0 && (
                  <div className="flex items-center gap-1.5 mt-2">
                    <FileText className="w-3.5 h-3.5 text-gray-500" />
                    <span className="text-xs text-gray-500">{cert.documents.length} document{cert.documents.length > 1 ? 's' : ''} joint{cert.documents.length > 1 ? 's' : ''}</span>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex flex-wrap sm:flex-col gap-2 sm:items-end flex-shrink-0">
                <button
                  onClick={() => router.push(`/admin/certifications/${cert.id}`)}
                  className="flex items-center gap-1.5 text-xs text-gray-300 hover:text-white bg-gray-700 hover:bg-gray-600 px-3 py-1.5 rounded-lg transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />Voir détail
                </button>
                {cert.status === 'attestation_issued' && cert.reference && (
                  <QRCodeImage certNumber={cert.reference} size={56} />
                )}
                {cert.status === 'pending' && (
                  <>
                    <button
                      onClick={() => openModal(cert, 'assign')}
                      className="text-xs text-blue-400 hover:text-blue-300 bg-blue-500/10 hover:bg-blue-500/20 px-3 py-1.5 rounded-lg transition-colors"
                    >
                      Planifier l’audit
                    </button>
                    <button
                      onClick={() => openModal(cert, 'reject')}
                      className="text-xs text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 px-3 py-1.5 rounded-lg transition-colors"
                    >
                      Rejeter
                    </button>
                  </>
                )}
                {cert.status === 'assigned' && (
                  <>
                    <button
                      onClick={() => quickAction(cert, 'in_progress')}
                      className="text-xs text-violet-400 hover:text-violet-300 bg-violet-500/10 hover:bg-violet-500/20 px-3 py-1.5 rounded-lg transition-colors"
                    >
                      Marquer en cours
                    </button>
                    <button
                      onClick={() => quickAction(cert, 'audit_done')}
                      className="text-xs text-teal-300 hover:text-teal-200 bg-teal-500/10 hover:bg-teal-500/20 px-3 py-1.5 rounded-lg transition-colors"
                    >
                      Audit réalisé
                    </button>
                    <button
                      onClick={() => openModal(cert, 'reject')}
                      className="text-xs text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 px-3 py-1.5 rounded-lg transition-colors"
                    >
                      Rejeter
                    </button>
                  </>
                )}
                {cert.status === 'in_progress' && (
                  <>
                    <button
                      onClick={() => quickAction(cert, 'audit_done')}
                      className="text-xs text-teal-300 hover:text-teal-200 bg-teal-500/10 hover:bg-teal-500/20 px-3 py-1.5 rounded-lg transition-colors"
                    >
                      Audit réalisé
                    </button>
                    <button
                      onClick={() => openModal(cert, 'reject')}
                      className="text-xs text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 px-3 py-1.5 rounded-lg transition-colors"
                    >
                      Rejeter
                    </button>
                  </>
                )}
                {cert.status === 'audit_done' && (
                  <button
                    onClick={() => router.push(`/admin/certifications/${cert.id}`)}
                    className="text-xs text-emerald-300 hover:text-emerald-200 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 rounded-lg transition-colors"
                  >
                    Délivrer l’attestation
                  </button>
                )}
                <button
                  onClick={() => openModal(cert, 'notes')}
                  className="text-xs text-gray-400 hover:text-white bg-gray-700 hover:bg-gray-600 px-3 py-1.5 rounded-lg transition-colors"
                >
                  Notes admin
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Modal */}
      {selected && modalMode && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-md">
            <div className="flex items-center justify-between p-5 border-b border-gray-700">
              <h2 className="text-lg font-bold text-white">
                {modalMode === 'assign' && 'Planifier l’audit terrain'}
                {modalMode === 'reject' && 'Rejeter la demande'}
                {modalMode === 'notes' && 'Notes administrateur'}
              </h2>
              <button onClick={closeModal} className="p-1.5 text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-sm text-gray-400">{selected.company.name} · {selected.assessmentName}</p>

              {modalMode === 'assign' && (
                <>
                  <div>
                    <label className="block text-sm text-gray-300 mb-1.5">Agent auditeur Hyra Carbone *</label>
                    {experts.length === 0 ? (
                      <p className="text-sm text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 rounded-lg px-3 py-2.5">
                        Aucun expert enregistré. Créez-en un dans la section <strong>Experts</strong>.
                      </p>
                    ) : (
                      <select
                        value={expertUserId}
                        onChange={e => setExpertUserId(e.target.value)}
                        className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-brand-500"
                      >
                        <option value="">Sélectionner un expert...</option>
                        {experts.map(ex => (
                          <option key={ex.id} value={ex.id}>
                            {ex.firstName} {ex.lastName} ({ex.email})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm text-gray-300 mb-1.5">Date de l’audit terrain</label>
                      <input
                        type="date"
                        value={inspectionDate}
                        onChange={e => setInspectionDate(e.target.value)}
                        className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-brand-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-gray-300 mb-1.5">Lieu de l’audit</label>
                      <input
                        type="text"
                        value={auditLocation}
                        onChange={e => setAuditLocation(e.target.value)}
                        placeholder="Ex. : site principal, Libreville"
                        className="w-full bg-gray-800 border border-gray-700 text-white placeholder-gray-600 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-brand-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm text-gray-300 mb-1.5">Notes admin (internes)</label>
                    <textarea
                      value={adminNotes}
                      onChange={e => setAdminNotes(e.target.value)}
                      rows={3}
                      className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-brand-500 resize-none"
                      placeholder="Notes internes..."
                    />
                  </div>
                </>
              )}

              {modalMode === 'reject' && (
                <>
                  <div>
                    <label className="block text-sm text-gray-300 mb-1.5">Motif du rejet *</label>
                    <textarea
                      value={rejectionReason}
                      onChange={e => setRejectionReason(e.target.value)}
                      rows={3}
                      className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-brand-500 resize-none"
                      placeholder="Expliquer le motif du rejet..."
                    />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-300 mb-1.5">Notes admin (internes)</label>
                    <textarea
                      value={adminNotes}
                      onChange={e => setAdminNotes(e.target.value)}
                      rows={2}
                      className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-brand-500 resize-none"
                    />
                  </div>
                </>
              )}

              {modalMode === 'notes' && (
                <div>
                  <label className="block text-sm text-gray-300 mb-1.5">Notes administrateur</label>
                  <textarea
                    value={adminNotes}
                    onChange={e => setAdminNotes(e.target.value)}
                    rows={5}
                    className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-brand-500 resize-none"
                    placeholder="Notes internes..."
                  />
                </div>
              )}
            </div>

            <div className="flex gap-3 p-5 border-t border-gray-700">
              <button
                onClick={closeModal}
                className="flex-1 px-4 py-2.5 rounded-lg bg-gray-800 text-gray-300 hover:text-white text-sm font-medium transition-colors"
              >
                Annuler
              </button>
              <button
                onClick={submit}
                disabled={submitting || (modalMode === 'assign' && !expertUserId) || (modalMode === 'reject' && !rejectionReason)}
                className={`flex-1 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-white
                  ${modalMode === 'reject' ? 'bg-red-600 hover:bg-red-700' : 'bg-brand-600 hover:bg-brand-700'}`}
              >
                {submitting ? 'En cours...' : (
                  modalMode === 'assign' ? 'Planifier' :
                  modalMode === 'reject' ? 'Rejeter' : 'Sauvegarder'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
