'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight, Eye, EyeOff,
  Lock, Mail, AlertCircle, Loader2, ShieldCheck, X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GabonFlag, MinistryLogo } from '@/components/MinistryBrand'

const inputCls = 'h-11 w-full rounded-xl border border-white/15 bg-white/[0.06] pl-11 pr-4 text-[13px] text-ivory-50 outline-none transition placeholder:text-ivory-300/60 focus:border-gold-400/60 focus:bg-white/[0.09] focus:ring-4 focus:ring-gold-400/15 disabled:opacity-60 [@media(max-height:600px)]:h-10'

export default function MinistryLoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await fetch('/api/auth/ministry-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Erreur de connexion')
        setLoading(false)
        return
      }
      window.location.href = '/ministry'
    } catch {
      setError('Erreur réseau. Vérifiez votre connexion.')
      setLoading(false)
    }
  }

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden overscroll-none bg-forest-950 font-sans text-ivory-50">

      {/* ── Institutional panel ── */}
      <aside className="relative hidden w-[38%] max-w-[520px] flex-shrink-0 flex-col justify-between overflow-hidden bg-gradient-to-br from-ivory-50 via-ivory-100 to-gold-50/80 p-12 text-forest-900 lg:flex [@media(max-height:640px)]:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(70% 55% at 100% 0%, rgba(212,168,90,0.16) 0%, transparent 62%), radial-gradient(65% 50% at 0% 100%, rgba(18,58,40,0.08) 0%, transparent 58%)',
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'linear-gradient(rgba(18,58,40,0.055) 1px, transparent 1px), linear-gradient(90deg, rgba(18,58,40,0.055) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
            WebkitMaskImage: 'linear-gradient(135deg, transparent 25%, black 100%)',
            maskImage: 'linear-gradient(135deg, transparent 25%, black 100%)',
          }}
        />
        <div aria-hidden className="pointer-events-none absolute right-8 top-8 h-14 w-14 border-r border-t border-gold-500/40" />
        <div aria-hidden className="pointer-events-none absolute bottom-8 left-8 h-14 w-14 border-b border-l border-gold-500/30" />
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-px bg-gradient-to-b from-transparent via-gold-500/60 to-transparent" />

        <div className="relative flex items-center gap-4">
          <MinistryLogo />
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-700">République gabonaise</p>
            <p className="truncate font-display text-[17px] tracking-tight text-forest-900">
              Ministère de l’Environnement &amp; du Climat
            </p>
          </div>
        </div>

        <div className="relative">
          <div className="mb-4 flex flex-wrap items-center gap-3 [@media(max-height:640px)]:mb-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold-700">
              Accès institutionnel
            </p>
            <span title="En service" aria-label="En service"
              className="inline-flex size-7 items-center justify-center rounded-full border border-emerald-600/25 bg-emerald-500/10">
              <span className="relative flex size-1.5">
                <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/70" />
                <span className="relative size-1.5 rounded-full bg-emerald-600" />
              </span>
            </span>
          </div>

          <h2 className="font-display text-[44px] font-light leading-[1.08] tracking-tight text-forest-900 [@media(max-height:640px)]:text-[34px]">
            Le registre carbone,<br />
            <em className="font-normal text-gold-700">sous autorité.</em>
          </h2>

          <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-600 [@media(max-height:640px)]:hidden">
            Une plateforme mise à la disposition de l’administration pour vérifier les dossiers complets et apposer l’Avis de Conformité national.
          </p>
        </div>

        <div className="relative mt-6 flex flex-shrink-0 items-center border-t border-forest-900/10 pt-4 text-[11px] text-ink-600 [@media(max-height:640px)]:mt-3 [@media(max-height:640px)]:pt-2">
          © 2026 Hyra Carbone. Tous droits réservés.
        </div>
      </aside>

      {/* ── Premium form panel ── */}
      <main className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-forest-950">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(85% 60% at 100% 0%, rgba(212,168,90,0.20) 0%, transparent 62%), radial-gradient(75% 65% at 0% 100%, rgba(253,252,248,0.07) 0%, transparent 58%), radial-gradient(70% 55% at 50% 45%, rgba(18,58,40,0.20) 0%, transparent 70%), linear-gradient(155deg, rgba(11,37,25,0) 0%, rgba(7,24,16,0.40) 100%)',
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'repeating-linear-gradient(135deg, rgba(226,190,126,0.045) 0px, rgba(226,190,126,0.045) 1px, transparent 1px, transparent 28px)',
          }}
        />
        <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-px bg-gradient-to-b from-transparent via-gold-300/25 to-transparent" />

        <header className="relative z-10 flex shrink-0 items-center justify-between gap-3 px-5 py-4 sm:px-10 lg:hidden [@media(max-height:700px)]:py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex flex-shrink-0 items-center justify-center rounded-lg bg-white p-0.5 shadow-sm ring-1 ring-gold-400/40">
              <MinistryLogo className="h-9 w-auto max-w-none [@media(max-height:520px)]:h-8" />
            </span>
            <div className="min-w-0">
              <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-gold-300">République gabonaise</p>
              <p className="font-display text-[12px] leading-tight text-ivory-50 sm:text-[13px] [@media(max-height:520px)]:text-[11px]">
                Ministère de l’Environnement et du Climat
              </p>
            </div>
          </div>
          <GabonFlag className="h-2.5 w-4 flex-shrink-0 rounded-[2px]" />
        </header>

        <div className="relative z-10 flex min-h-0 flex-1 overflow-y-auto px-5 pb-5 sm:px-10 [@media(max-height:520px)]:pb-2">
          <div className="m-auto w-full max-w-[440px] animate-fade-up">
            <div className="relative overflow-hidden rounded-[28px] border border-white/10 bg-forest-900/70 p-8 shadow-lifted ring-1 ring-white/10 backdrop-blur-xl sm:p-9 [@media(max-height:700px)]:p-5 [@media(max-height:600px)]:p-4 [@media(max-height:520px)]:p-4">
              <div aria-hidden className="absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-gold-300/80 to-transparent" />

              <div className="mb-5 flex items-center gap-2 [@media(max-height:600px)]:mb-3 [@media(max-height:520px)]:mb-3">
                <span aria-hidden className="h-3 w-0.5 flex-shrink-0 bg-gold-300" />
                <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-gold-300">
                  Espace de validation
                </span>
              </div>

              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-300">Accès sécurisé</p>
              <h1 className="mt-2 font-display text-[36px] font-normal leading-[1.05] tracking-tight text-ivory-50 [@media(max-height:700px)]:text-[30px] [@media(max-height:700px)]:leading-[1.15] [@media(max-height:600px)]:text-[26px] [@media(max-height:600px)]:leading-[1.1] [@media(max-height:520px)]:text-[26px]">
                Connexion Ministère
              </h1>
              <p className="mt-1.5 text-[13px] leading-relaxed text-forest-200 [@media(max-height:600px)]:mt-1 [@media(max-height:600px)]:text-[11px] [@media(max-height:600px)]:leading-snug [@media(max-height:520px)]:text-[11px]">
                Identifiez-vous pour vérifier les dossiers et{' '}
                <span className="text-gold-300">émettre l’Avis de Conformité.</span>
              </p>
              {error && (
                <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-400/30 bg-red-500/10 px-3.5 py-3 text-sm text-red-200 [@media(max-height:600px)]:mt-2 [@media(max-height:600px)]:px-3 [@media(max-height:600px)]:py-1.5 [@media(max-height:600px)]:text-[11px] [@media(max-height:520px)]:mt-2 [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:text-[11px]">
                  <AlertCircle className="mt-0.5 size-4 flex-shrink-0" />
                  <span className="flex-1">{error}</span>
                  <button type="button" onClick={() => setError('')} className="flex-shrink-0 p-0.5 text-red-300 hover:text-red-100" aria-label="Fermer">
                    <X className="size-3.5" />
                  </button>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-8 space-y-5 [@media(max-height:700px)]:mt-5 [@media(max-height:700px)]:space-y-3 [@media(max-height:600px)]:mt-3 [@media(max-height:600px)]:space-y-2 [@media(max-height:520px)]:mt-3 [@media(max-height:520px)]:space-y-2">
                <div>
                  <label htmlFor="ministry-email" className="mb-1.5 block text-[12px] font-semibold text-ivory-200">
                    Adresse email institutionnelle
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-gold-300/80" />
                    <input
                      id="ministry-email" type="email" name="email" autoComplete="username" autoFocus
                      value={email} onChange={e => { setEmail(e.target.value); setError('') }}
                      className={inputCls} placeholder="agent@environnement.ga" required disabled={loading}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="ministry-password" className="mb-1.5 block text-[12px] font-semibold text-ivory-200">
                    Mot de passe
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-gold-300/80" />
                    <input
                      id="ministry-password" type={showPassword ? 'text' : 'password'} name="password"
                      autoComplete="current-password"
                      value={password} onChange={e => { setPassword(e.target.value); setError('') }}
                      className={inputCls + ' pr-11'} placeholder="Votre mot de passe" required disabled={loading}
                    />
                    <button type="button" onClick={() => setShowPassword(v => !v)}
                      className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-ivory-300 transition-colors hover:bg-white/10 hover:text-ivory-50"
                      aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}>
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>

                <Button type="submit" size="lg" disabled={loading}
                  className="h-12 w-full rounded-xl bg-gold-400 text-[13px] font-semibold tracking-wide text-forest-950 shadow-lifted transition-all hover:bg-gold-300 hover:shadow-gold disabled:opacity-60 [@media(max-height:600px)]:h-10">
                  {loading
                    ? <><Loader2 className="animate-spin" /> Vérification…</>
                    : <>Accéder à l’espace <ArrowRight /></>}
                </Button>
              </form>

              <p className="mt-6 flex items-center gap-2 border-t border-white/10 pt-4 text-[10px] text-forest-200 [@media(max-height:700px)]:mt-4 [@media(max-height:700px)]:pt-3 [@media(max-height:600px)]:hidden">
                <ShieldCheck className="size-3.5 flex-shrink-0 text-gold-300" />
                Accès réservé aux agents habilités · validations horodatées.
              </p>

              <p className="mt-3 text-center text-[11px] leading-relaxed text-forest-200 [@media(max-height:700px)]:mt-2 [@media(max-height:600px)]:mt-2 [@media(max-height:600px)]:leading-snug [@media(max-height:520px)]:mt-1">
                <Link href="/login" className="font-semibold text-gold-300 hover:text-gold-200 hover:underline">Espace entreprises</Link>
                {' '}·{' '}
                <Link href="/conditions-utilisation" className="text-forest-200 hover:text-ivory-50 hover:underline">Conditions</Link>
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
