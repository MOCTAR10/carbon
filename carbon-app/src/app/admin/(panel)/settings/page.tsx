'use client'

import { useEffect, useState } from 'react'
import { Settings, Save, AlertCircle, CheckCircle2, CreditCard, Calendar, DollarSign, RefreshCw } from 'lucide-react'

type SettingItem = { value: string; label: string; updatedAt: string }
type PlatformSettings = Record<string, SettingItem | undefined>

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function fmtPrice(n: string) {
  return Number(n).toLocaleString('fr-FR') + ' FCFA'
}

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<PlatformSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  const [annualPrice, setAnnualPrice] = useState('3000000')
  const [annualDuration, setAnnualDuration] = useState('365')
  const [activationWindowDays, setActivationWindowDays] = useState('30')
  const [reminderHours, setReminderHours] = useState('24,48,72')
  const [renewalGraceDays, setRenewalGraceDays] = useState('7')

  const load = () => {
    setLoading(true)
    fetch('/api/admin/settings')
      .then(r => r.json())
      .then((data: PlatformSettings) => {
        setSettings(data)
        setAnnualPrice(data.annual_price?.value ?? '3000000')
        setAnnualDuration(data.annual_duration_days?.value ?? '365')
        setActivationWindowDays(data.activation_window_days?.value ?? '30')
        setReminderHours(data.activation_reminder_hours?.value ?? '24,48,72')
        setRenewalGraceDays(data.renewal_grace_days?.value ?? '7')
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const handleSave = async () => {
    setError('')
    setSuccess(false)
    const values = {
      annual_price: Number(annualPrice),
      annual_duration_days: Number(annualDuration),
      activation_window_days: Number(activationWindowDays),
      renewal_grace_days: Number(renewalGraceDays),
    }
    if (Object.values(values).some(v => !Number.isFinite(v) || v <= 0)) {
      setError('Les montants et durées doivent être des nombres positifs.')
      return
    }
    if (values.annual_duration_days > 3650 || values.activation_window_days > 365 || values.renewal_grace_days > 365) {
      setError('Durée annuelle max 3650 jours ; fenêtre d’activation et délai de grâce max 365 jours.')
      return
    }
    const hours = reminderHours.split(',').map(s => Number(s.trim())).filter(n => Number.isFinite(n) && n >= 0)
    if (hours.length === 0) { setError('Indiquez au moins un rappel (heures, séparées par des virgules).'); return }
    setSaving(true)
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          default_plan_cycle: 'annual',
          annual_price: String(values.annual_price),
          annual_duration_days: String(values.annual_duration_days),
          activation_window_days: String(values.activation_window_days),
          activation_reminder_hours: hours.join(','),
          renewal_grace_days: String(values.renewal_grace_days),
        }),
      })
      if (!res.ok) { const d = await res.json(); setError(d.error || 'Erreur'); return }
      setSuccess(true)
      load()
      setTimeout(() => setSuccess(false), 3000)
    } catch {
      setError('Erreur de connexion.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="text-gray-500 text-sm py-10 text-center">Chargement...</div>

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-3">
          <Settings className="w-6 h-6 text-gray-400" />
          Paramètres de la plateforme
        </h1>
        <p className="text-gray-400 text-sm mt-1">
          Abonnement annuel accès plateforme RT-GES uniquement. Paiement hors plateforme, activation après vérification humaine.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl p-3 text-sm">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />{error}
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 bg-green-500/10 border border-green-500/30 text-green-400 rounded-xl p-3 text-sm">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />Paramètres enregistrés avec succès.
        </div>
      )}

      {settings && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { icon: DollarSign, label: 'Prix annuel', value: fmtPrice(settings.annual_price?.value ?? '0'), color: 'text-emerald-400' },
            { icon: Calendar, label: 'Durée annuelle', value: `${settings.annual_duration_days?.value ?? '365'} jours`, color: 'text-violet-400' },
            { icon: RefreshCw, label: 'Fenêtre activation', value: `${settings.activation_window_days?.value ?? '30'} jours`, color: 'text-amber-400' },
            { icon: CreditCard, label: 'Rappels', value: `${settings.activation_reminder_hours?.value ?? '24,48,72'} h`, color: 'text-blue-400' },
            { icon: RefreshCw, label: 'Grâce renouvellement', value: `${settings.renewal_grace_days?.value ?? '7'} jours`, color: 'text-rose-400' },
          ].map(s => (
            <div key={s.label} className="bg-gray-800 border border-gray-700 rounded-xl p-4">
              <s.icon className={`w-5 h-5 mb-2 ${s.color}`} />
              <p className={`text-base font-bold ${s.color}`}>{s.value}</p>
              <p className="text-xs text-gray-500 mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-gray-300">Paramètres de service RT-GES</h2>
          <span className="text-xs text-gray-500">Devise : {settings?.currency?.value ?? 'FCFA'}</span>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-gray-700 bg-gray-900/40 p-4">
            <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">Abonnement annuel</p>
            <div>
              <label className="block text-xs text-gray-500 mb-1.5">Prix annuel (FCFA)</label>
              <input type="number" min="1" value={annualPrice} onChange={e => setAnnualPrice(e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-brand-500" />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1.5">Durée (jours)</label>
              <input type="number" min="1" max="3650" value={annualDuration} onChange={e => setAnnualDuration(e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-brand-500" />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-gray-700 bg-gray-900/40 p-4">
            <p className="text-xs font-semibold text-blue-400 uppercase tracking-wider">Activation</p>
            <div>
              <label className="block text-xs text-gray-500 mb-1.5">Fenêtre d’activation (jours)</label>
              <input type="number" min="1" max="365" value={activationWindowDays} onChange={e => setActivationWindowDays(e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-brand-500" />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1.5">Rappels (heures, ex. 24,48,72)</label>
              <input value={reminderHours} onChange={e => setReminderHours(e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-brand-500" />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1.5">Délai de grâce après échéance (jours)</label>
              <input type="number" min="1" max="365" value={renewalGraceDays} onChange={e => setRenewalGraceDays(e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-brand-500" />
              <p className="mt-1 text-[11px] text-gray-500">Accès maintenu avec rappel, puis verrouillé automatiquement.</p>
            </div>
          </div>
        </div>

        <div className="pt-2">
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-medium transition-colors"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Enregistrement...' : 'Enregistrer les modifications'}
          </button>
        </div>
      </div>

      {settings?.annual_price?.updatedAt && (
        <p className="text-xs text-gray-600">
          Dernière mise à jour : {fmtDate(settings.annual_price.updatedAt)}
        </p>
      )}

      <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
          <div className="text-xs text-amber-300 space-y-1">
            <p className="font-semibold">Impact des modifications</p>
            <p>Abonnement annuel d’accès à la plateforme/service RT-GES. Le règlement s’effectue selon les modalités de service communiquées aux entreprises.</p>
            <p>La fenêtre d’activation et les rappels s’appliquent aux nouveaux dossiers. Après échéance annuelle, l’accès reste ouvert pendant le délai de grâce avec rappel, puis se verrouille jusqu’à vérification d’une nouvelle preuve.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
