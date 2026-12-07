'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Leaf, Mail, Lock, ArrowRight, AlertCircle, Loader2, X, Eye, EyeOff,
  ShieldCheck, FileCheck2, MapPin,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import RegistryLookupDialog from '@/components/RegistryLookupDialog'
import { GabonFlag, MinistryLogo } from '@/components/MinistryBrand'

const TRUST_POINTS = [
  { icon: FileCheck2,  title: 'Bilan GES conforme',          text: 'ISO 14064-1 et GHG Protocol, scopes 1, 2 et 3.' },
  { icon: MapPin,      title: 'Audit terrain Hyra Carbone',  text: 'Un agent Hyra Carbone vérifie vos données sur site.' },
  { icon: ShieldCheck, title: 'Attestation de Validation',   text: 'Hyra Carbone délivre l’attestation signée : votre dossier est complet.' },
]

type Who = { firstName: string; lastName: string; space: string; logoUrl: string | null }

const inputCls = 'h-12 w-full rounded-xl border border-ivory-300 bg-ivory-50/70 pl-11 pr-4 text-sm text-ink-800 outline-none transition placeholder:text-ink-400/80 focus:border-forest-500 focus:bg-white focus:ring-4 focus:ring-forest-500/10 disabled:opacity-60 [@media(max-height:520px)]:h-10'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [who, setWho] = useState<Who | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  // Step 1: identify the account from the e-mail alone
  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await fetch('/api/auth/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setError(data.error || 'Adresse e-mail introuvable'); return }
      setWho(data)
    } catch {
      setError('Impossible de joindre le serveur. Vérifiez votre connexion.')
    } finally {
      setLoading(false)
    }
  }

  const changeEmail = () => { setWho(null); setPassword(''); setError('') }
  const initials = who ? (((who.firstName[0] ?? '') + (who.lastName[0] ?? '')).toUpperCase() || email.charAt(0).toUpperCase()) : ''

  // Step 2: password
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(
          res.status === 429
            ? (data.error || 'Trop de tentatives. Patientez quelques minutes avant de réessayer.')
            : res.status === 401 ? 'Mot de passe incorrect.' : data.error || 'Connexion impossible',
        )
        setLoading(false)
        return
      }
      if (data.role === 'admin')        window.location.href = '/admin'
      else if (data.role === 'expert')  window.location.href = '/expert'
      else if (data.role === 'partner') window.location.href = '/partner'
      else                              window.location.href = '/dashboard'
    } catch {
      setError('Impossible de joindre le serveur. Vérifiez votre connexion.')
      setLoading(false)
    }
  }

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden overscroll-none bg-ivory-100 font-sans text-ink-800">

      {/* ── Brand panel ── */}
      <aside className="relative hidden w-[46%] max-w-[640px] flex-shrink-0 flex-col justify-between overflow-hidden bg-forest-900 bg-forest-grain p-12 text-ivory-50 lg:flex [@media(max-height:640px)]:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'linear-gradient(rgba(226,190,126,0.055) 1px, transparent 1px), linear-gradient(90deg, rgba(226,190,126,0.055) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
            WebkitMaskImage: 'linear-gradient(135deg, transparent 25%, black 100%)',
            maskImage: 'linear-gradient(135deg, transparent 25%, black 100%)',
          }}
        />
        <div aria-hidden className="pointer-events-none absolute right-8 top-8 h-14 w-14 border-r border-t border-gold-400/40" />
        <div aria-hidden className="pointer-events-none absolute bottom-8 left-8 h-14 w-14 border-b border-l border-gold-400/30" />
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-px bg-gradient-to-b from-transparent via-gold-400/40 to-transparent" />

        <Link href="/" className="relative flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-gold-500/15 ring-1 ring-gold-400/40">
            <Leaf className="size-5 text-gold-300" strokeWidth={1.8} />
          </span>
          <span className="font-display text-2xl tracking-tight">Hyra Carbone</span>
        </Link>

        <div className="relative">
          <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.22em] text-gold-300 [@media(max-height:640px)]:mb-2">Bilan carbone &amp; Attestation de Validation</p>
          <h2 className="font-display text-5xl font-light leading-[1.08] tracking-tight [@media(max-height:640px)]:text-[38px]">
            Mesurez, auditez,<br />
            <em className="font-normal text-gold-200">validez</em> votre empreinte.
          </h2>
          <ul className="mt-8 space-y-4 [@media(max-height:640px)]:mt-4 [@media(max-height:640px)]:space-y-2">
            {TRUST_POINTS.map(p => (
              <li key={p.title} className="flex gap-4">
                <span className="flex size-10 flex-shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] [@media(max-height:640px)]:size-8">
                  <p.icon className="size-[18px] text-gold-300" strokeWidth={1.7} />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-ivory-50">{p.title}</span>
                  <span className="block text-sm text-forest-200">{p.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative mt-8 flex items-center border-t border-white/10 pt-4 text-xs text-forest-200 [@media(max-height:640px)]:mt-3 [@media(max-height:640px)]:pt-2 shrink-0">
          © 2026 Hyra Carbone. Tous droits réservés.
        </div>
      </aside>

      {/* ── Premium form panel ── */}
      <main className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-ivory-50">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(85% 60% at 100% 0%, rgba(226,190,126,0.20) 0%, transparent 62%), radial-gradient(75% 65% at 0% 100%, rgba(34,99,69,0.11) 0%, transparent 58%)',
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'repeating-linear-gradient(135deg, rgba(28,81,54,0.045) 0px, rgba(28,81,54,0.045) 1px, transparent 1px, transparent 28px)',
          }}
        />
        <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-px bg-gradient-to-b from-transparent via-gold-500/30 to-transparent" />

        <header className="relative z-10 flex shrink-0 items-center px-5 py-4 sm:px-10 lg:hidden [@media(max-height:700px)]:py-2">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <span className="flex flex-shrink-0 items-center justify-center rounded-lg bg-white p-0.5 shadow-sm ring-1 ring-gold-400/40">
              <MinistryLogo className="h-9 w-auto max-w-none [@media(max-height:640px)]:h-8" />
            </span>
            <span className="min-w-0 font-display text-[12px] leading-tight text-forest-900 sm:text-[13px] [@media(max-height:520px)]:text-[11px]">
              Ministère de l’Environnement et du Climat
            </span>
          </Link>
        </header>

        <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-5 pb-5 sm:px-10 [@media(max-height:520px)]:pb-2">
          <div className="w-full max-w-[420px] animate-fade-up">
            <div className="relative overflow-hidden rounded-[28px] border border-white/80 bg-white/80 p-7 shadow-lifted ring-1 ring-forest-900/[0.06] backdrop-blur-xl sm:p-8 [@media(max-height:700px)]:p-5 [@media(max-height:520px)]:p-4">
              <div aria-hidden className="absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-gold-400/80 to-transparent" />

              <div className="mb-6 flex items-center gap-2 [@media(max-height:700px)]:hidden" aria-hidden>
                <span className={`h-1 flex-1 rounded-full transition-colors duration-300 ${who ? 'bg-forest-700' : 'bg-gold-400'}`} />
                <span className={`h-1 flex-1 rounded-full transition-colors duration-300 ${who ? 'bg-gold-400' : 'bg-ivory-300'}`} />
              </div>

              <p className="mb-1.5 flex items-center justify-start gap-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-gold-600/90 [@media(max-height:520px)]:mb-1">
                <GabonFlag className="h-2.5 w-4 flex-shrink-0 rounded-[2px]" />
                République gabonaise
              </p>
              <h1 className="font-display text-[38px] font-normal leading-[1.05] tracking-tight text-forest-900 [@media(max-height:700px)]:text-[30px] [@media(max-height:700px)]:leading-[1.15] [@media(max-height:520px)]:text-[26px] [@media(max-height:520px)]:leading-[1.15]">
                {who ? 'Votre mot de passe' : 'Se connecter'}
              </h1>
              <p className="mt-1.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-600">
                <span aria-hidden className="relative flex size-2 flex-shrink-0">
                  <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/60" />
                  <span className="relative size-2 rounded-full bg-emerald-600 shadow-[0_0_8px_rgba(5,150,105,0.8)]" />
                </span>
                Espace sécurisé
              </p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500 [@media(max-height:520px)]:mt-1 [@media(max-height:520px)]:text-[12px]">
                {who ? 'Dernière étape pour accéder à votre espace.' : 'Saisissez votre adresse e-mail professionnelle.'}
              </p>

              {error && (
                <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-3 text-sm text-red-700">
                  <AlertCircle className="mt-0.5 size-4 flex-shrink-0" />
                  <span className="flex-1">{error}</span>
                  <button onClick={() => setError('')} className="flex-shrink-0 p-0.5 text-red-400 hover:text-red-600" aria-label="Fermer">
                    <X className="size-3.5" />
                  </button>
                </div>
              )}

              {!who ? (
                <form onSubmit={handleLookup} className="mt-6 space-y-4 [@media(max-height:700px)]:mt-4 [@media(max-height:700px)]:space-y-3 [@media(max-height:520px)]:mt-3 [@media(max-height:520px)]:space-y-2">
                  <div>
                    <label htmlFor="email" className="mb-1.5 block text-[12px] font-semibold text-ink-700">Adresse email</label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-forest-600/70" />
                      <input
                        id="email" type="email" name="email" autoComplete="username" autoFocus
                        value={email} onChange={e => { setEmail(e.target.value); setError('') }}
                        className={inputCls} placeholder="vous@entreprise.ga" required disabled={loading}
                      />
                    </div>
                  </div>
                  <Button type="submit" size="lg" disabled={loading} className="h-12 w-full rounded-xl bg-forest-900 text-[13px] font-semibold tracking-wide text-ivory-50 shadow-lifted transition-all hover:bg-forest-800 hover:shadow-gold disabled:opacity-60 [@media(max-height:520px)]:h-10">
                    {loading ? <><Loader2 className="animate-spin" /> Vérification…</> : <>Continuer <ArrowRight /></>}
                  </Button>
                </form>
              ) : (
                <form onSubmit={handleSubmit} className="mt-6 space-y-4 [@media(max-height:700px)]:mt-4 [@media(max-height:700px)]:space-y-3 [@media(max-height:520px)]:mt-3 [@media(max-height:520px)]:space-y-2">
                  <div className="flex items-center gap-3 rounded-xl border border-ivory-300 bg-ivory-50/80 p-3">
                    {who.logoUrl
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={who.logoUrl} alt="" className="size-10 flex-shrink-0 rounded-lg border border-ivory-300 bg-white object-contain p-0.5" />
                      : <span className="flex size-10 flex-shrink-0 items-center justify-center rounded-lg bg-forest-900 font-display text-base text-gold-200">{initials}</span>}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-forest-900">{who.space}</span>
                      <span className="block truncate text-[11px] text-ink-500">{email}</span>
                    </span>
                    <button type="button" onClick={changeEmail} className="flex-shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold text-forest-700 hover:bg-ivory-100">Modifier</button>
                  </div>
                  <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
                  <div>
                    <label htmlFor="password" className="mb-1.5 block text-[12px] font-semibold text-ink-700">Mot de passe</label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-forest-600/70" />
                      <input
                        id="password" type={showPassword ? 'text' : 'password'} name="password"
                        autoComplete="current-password" autoFocus
                        value={password} onChange={e => { setPassword(e.target.value); setError('') }}
                        className={inputCls + ' pr-11'} placeholder="Votre mot de passe" required disabled={loading}
                      />
                      <button type="button" onClick={() => setShowPassword(v => !v)}
                        className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-ivory-100 hover:text-ink-700"
                        aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}>
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </div>
                  <Button type="submit" size="lg" disabled={loading} className="h-12 w-full rounded-xl bg-forest-900 text-[13px] font-semibold tracking-wide text-ivory-50 shadow-lifted transition-all hover:bg-forest-800 hover:shadow-gold disabled:opacity-60 [@media(max-height:520px)]:h-10">
                    {loading ? <><Loader2 className="animate-spin" /> Connexion en cours…</> : <>Se connecter <ArrowRight /></>}
                  </Button>
                </form>
              )}

              <div className="my-5 flex items-center gap-3 [@media(max-height:700px)]:my-3 [@media(max-height:520px)]:my-2">
                <span className="h-px flex-1 bg-ivory-300" />
                <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-400">Annuaire des entreprises</span>
                <span className="h-px flex-1 bg-ivory-300" />
              </div>

              <RegistryLookupDialog />

              <p className="mt-4 text-center text-[11px] leading-relaxed text-ink-400 [@media(max-height:700px)]:mt-2 [@media(max-height:520px)]:mt-1">
                <Link href="/conditions-utilisation" className="hover:underline">Conditions d’utilisation</Link>
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
