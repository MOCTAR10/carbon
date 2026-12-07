'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Leaf, LoaderCircle, ShieldCheck } from 'lucide-react'

type LoadingApi = {
  /** Manual trigger for actions that do not go through fetch. Returns a stop function. */
  start: (label?: string) => () => void
}

const LoadingContext = createContext<LoadingApi>({ start: () => () => {} })
export const useLoading = () => useContext(LoadingContext)

const SILENT_PATHS = ['/api/auth/me', '/api/auth/partner-me', '/api/notifications', '/api/registry/search']

function labelFor(rawUrl: string, method: string) {
  const url = rawUrl.toLowerCase()
  if (url.includes('/auth/register')) return 'Envoi de votre demande…'
  if (url.includes('/auth/lookup') || url.includes('/auth/login') || url.includes('/auth/logout')) return 'Vérification de votre identité…'
  if (url.includes('/registry-requests')) return 'Traitement de la demande…'
  if (url.includes('/activation') || url.includes('/proof')) return 'Traitement de l’activation…'
  if (url.includes('/logo')) return 'Enregistrement du logo…'
  if (url.includes('/calculate')) return 'Calcul des émissions…'
  if (url.includes('/generate') || url.includes('/report')) return 'Génération du document…'
  if (url.includes('/import')) return 'Import des données…'
  if (url.includes('/export')) return 'Préparation de l’export…'
  if (method === 'DELETE') return 'Suppression en cours…'
  if (method === 'PATCH' || method === 'PUT') return 'Enregistrement des modifications…'
  return 'Traitement en cours…'
}

export default function GlobalLoading({ children }: { children: React.ReactNode }) {
  const [visible, setVisible] = useState(false)
  const [label, setLabel] = useState('Traitement en cours…')
  const [slow, setSlow] = useState(false)

  const pending = useRef(0)
  const showTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const slowTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const shownAt = useRef(0)

  const clearTimers = useCallback(() => {
    for (const t of [showTimer, hideTimer, slowTimer]) {
      if (t.current) { clearTimeout(t.current); t.current = null }
    }
  }, [])

  const begin = useCallback((message: string) => {
    pending.current += 1
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null }
    setLabel(message)
    setSlow(false)
    if (showTimer.current) return
    showTimer.current = setTimeout(() => {
      showTimer.current = null
      shownAt.current = Date.now()
      setVisible(true)
      slowTimer.current = setTimeout(() => setSlow(true), 6000)
    }, 180)
  }, [])

  const end = useCallback(() => {
    pending.current = Math.max(0, pending.current - 1)
    if (pending.current > 0) return
    if (showTimer.current) {
      clearTimeout(showTimer.current)
      showTimer.current = null
      return
    }
    const elapsed = shownAt.current ? Date.now() - shownAt.current : 0
    hideTimer.current = setTimeout(() => {
      hideTimer.current = null
      shownAt.current = 0
      setSlow(false)
      setVisible(false)
      if (slowTimer.current) { clearTimeout(slowTimer.current); slowTimer.current = null }
    }, Math.max(0, 450 - elapsed))
  }, [])

  const start = useCallback((message = 'Traitement en cours…') => {
    begin(message)
    let stopped = false
    return () => { if (!stopped) { stopped = true; end() } }
  }, [begin, end])

  // Track every mutating request so no action ever looks frozen.
  useEffect(() => {
    const original = window.fetch.bind(window)
    const patched: typeof window.fetch = async (input, init) => {
      const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase()
      const rawUrl = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input)
      const track = method !== 'GET' && method !== 'HEAD' && !SILENT_PATHS.some(p => rawUrl.includes(p))
      if (!track) return original(input, init)

      begin(labelFor(rawUrl, method))
      try {
        return await original(input, init)
      } finally {
        end()
      }
    }
    window.fetch = patched
    return () => { window.fetch = original; clearTimers(); pending.current = 0 }
  }, [begin, end, clearTimers])

  return (
    <LoadingContext.Provider value={{ start }}>
      {children}
      {visible && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[200] flex items-center justify-center bg-forest-950/55 px-5 backdrop-blur-sm animate-in fade-in-0"
        >
          <div className="relative w-full max-w-[340px] overflow-hidden rounded-[26px] border border-white/80 bg-white p-7 text-center shadow-lifted animate-in zoom-in-95">
            <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-44 rounded-full border border-gold-400/20" />
            <div aria-hidden className="absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-gold-400 to-transparent" />

            <div className="relative mx-auto flex size-16 items-center justify-center">
              <span className="absolute inset-0 rounded-full border-2 border-forest-100" />
              <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-gold-500 border-r-forest-700" />
              <span className="flex size-11 items-center justify-center rounded-xl bg-forest-900 text-gold-200 shadow-soft">
                <Leaf className="size-5" strokeWidth={1.8} />
              </span>
            </div>

            <p className="mt-5 font-display text-xl text-forest-900">Traitement en cours</p>
            <p className="mt-1.5 flex items-center justify-center gap-1.5 text-[13px] text-ink-500">
              <LoaderCircle className="size-3.5 animate-spin text-forest-600" />
              <span>{label}</span>
            </p>

            <div className="mt-5 h-1 overflow-hidden rounded-full bg-forest-100">
              <span className="ct-progress block h-full w-1/3 rounded-full bg-gradient-to-r from-forest-700 via-gold-500 to-forest-700" />
            </div>

            <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-ink-400">
              <ShieldCheck className="size-3.5 text-forest-600" />
              {slow ? 'Le traitement prend un peu plus de temps, merci de patienter.' : 'Veuillez ne pas fermer cette fenêtre.'}
            </div>
          </div>
        </div>
      )}
    </LoadingContext.Provider>
  )
}
