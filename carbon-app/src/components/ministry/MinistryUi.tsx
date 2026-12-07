'use client'

import * as React from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Card, CardHeader } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page-header'

export const mInput = 'h-9 w-full rounded-xl border border-ivory-300 bg-white px-3 text-[13px] text-ink-800 outline-none transition placeholder:text-ink-400/80 focus:border-forest-500 focus:ring-4 focus:ring-forest-500/10 disabled:opacity-60 sm:h-10'
export const mSelect = mInput + ' pr-8'
export const mLabel = 'mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-500'
export const mTextarea = 'w-full rounded-xl border border-ivory-300 bg-white px-3 py-2.5 text-[13px] text-ink-800 outline-none transition placeholder:text-ink-400/80 focus:border-forest-500 focus:ring-4 focus:ring-forest-500/10'
export const mPrimary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-forest-900 px-3.5 py-2 text-[12px] font-semibold text-gold-100 shadow-soft transition-all duration-200 hover:-translate-y-px hover:bg-forest-800 active:translate-y-0 active:scale-[0.98] disabled:opacity-60 sm:px-4'
export const mSecondary = 'inline-flex items-center justify-center gap-2 rounded-xl border border-ivory-300 bg-white px-3.5 py-2 text-[12px] font-semibold text-forest-800 shadow-soft transition-all duration-200 hover:-translate-y-px hover:border-gold-400/60 hover:bg-ivory-50 active:translate-y-0 active:scale-[0.98] disabled:opacity-60 sm:px-4'
export const mGhost = 'inline-flex items-center justify-center gap-2 rounded-xl px-2.5 py-1.5 text-[12px] font-semibold text-ink-500 transition-all duration-200 hover:bg-ivory-100 hover:text-forest-900 active:scale-[0.97]'
export const mCard = 'rounded-2xl border border-ivory-300/80 bg-white shadow-soft ring-1 ring-forest-900/[0.03]'
export const mTh = 'px-3 py-2.5 text-left text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-400'
export const mTd = 'px-3 py-2.5 text-[13px] text-ink-700'

export function MinistryHeader({
  eyebrow, title, description, actions,
}: {
  eyebrow?: React.ReactNode
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <PageHeader
      eyebrow={eyebrow}
      title={title}
      description={description}
      actions={actions}
      className="animate-fade-up"
    />
  )
}

export function MinistryCard({
  title, eyebrow, action, className, contentClassName, children,
}: {
  title?: React.ReactNode
  eyebrow?: React.ReactNode
  action?: React.ReactNode
  className?: string
  contentClassName?: string
  children: React.ReactNode
}) {
  const hasHeader = Boolean(title || eyebrow || action)
  return (
    <Card className={cn(mCard, className)}>
      {hasHeader && <CardHeader title={title!} eyebrow={eyebrow} action={action} className="px-4 pb-3 pt-4 sm:px-5 sm:pt-5" />}
      <div className={cn('px-4 pb-4 sm:px-5 sm:pb-5', hasHeader ? 'pt-0' : 'pt-4 sm:pt-5', contentClassName)}>{children}</div>
    </Card>
  )
}

const PREMIUM_EASE = [0.22, 1, 0.36, 1] as const

type LockedScroll = { el: HTMLElement; overflow: string; paddingRight: string }
let scrollLockCount = 0
let lockedScrolls: LockedScroll[] = []

/** Gèle tous les conteneurs défilants de la page (hors overlays) pendant une modale. */
function lockPageScroll() {
  if (scrollLockCount++ > 0) return

  const overlays = Array.from(document.querySelectorAll('[data-ct-overlay]'))
  const isOverlay = (el: Element) => overlays.some(root => root === el || root.contains(el))

  const candidates: HTMLElement[] = [document.documentElement, document.body]
  document.querySelectorAll<HTMLElement>(
    'main, [data-ct-scroll-root], [class*="overflow-y-auto"], [class*="overflow-auto"], [class*="overflow-y-scroll"], [class*="overflow-scroll"]',
  ).forEach(el => {
    if (!isOverlay(el)) candidates.push(el)
  })

  lockedScrolls = []
  Array.from(new Set(candidates)).forEach(el => {
    if (isOverlay(el)) return
    const isRoot = el === document.body || el === document.documentElement || el.tagName === 'MAIN'
    if (!isRoot && el.scrollHeight <= el.clientHeight + 1) return

    const gap = el.offsetWidth - el.clientWidth
    const entry: LockedScroll = { el, overflow: el.style.overflow, paddingRight: el.style.paddingRight }
    if (gap > 0) {
      const current = parseFloat(getComputedStyle(el).paddingRight) || 0
      el.style.paddingRight = `${current + gap}px`
    }
    el.style.overflow = 'hidden'
    lockedScrolls.push(entry)
  })
}

function unlockPageScroll() {
  if (scrollLockCount === 0) return
  if (--scrollLockCount > 0) return
  lockedScrolls.forEach(({ el, overflow, paddingRight }) => {
    el.style.overflow = overflow
    el.style.paddingRight = paddingRight
  })
  lockedScrolls = []
}

/** Verrouille le défilement tant que la modale / le tiroir est ouvert. */
export function useScrollLock(active: boolean) {
  React.useEffect(() => {
    if (!active) return
    lockPageScroll()
    return unlockPageScroll
  }, [active])
}

/** Modale premium centrale : voile flouté, panneau institutionnel, fermeture X / Échap / extérieur. */
export function MinistryModal({
  open,
  onClose,
  eyebrow,
  title,
  children,
  className,
  size = 'md',
}: {
  open: boolean
  onClose: () => void
  eyebrow?: React.ReactNode
  title: React.ReactNode
  children: React.ReactNode
  className?: string
  size?: 'md' | 'lg'
}) {
  const panelRef = React.useRef<HTMLDivElement>(null)
  const [mounted, setMounted] = React.useState(false)

  React.useEffect(() => setMounted(true), [])
  useScrollLock(open)

  React.useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    panelRef.current?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const sizes = { md: 'sm:max-w-xl', lg: 'sm:max-w-3xl' }

  if (!mounted) return null

  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <motion.div
            data-ct-overlay=""
            className="fixed inset-0 z-[60] flex overscroll-contain items-center justify-center p-3 sm:p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <button
              type="button"
              aria-label="Fermer la fenêtre"
              onClick={onClose}
              className="absolute inset-0 cursor-default bg-forest-950/60 backdrop-blur-sm"
            />
            <motion.div
              ref={panelRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-label={typeof title === 'string' ? title : undefined}
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              transition={{ duration: 0.28, ease: PREMIUM_EASE }}
              className={cn(
                'relative flex max-h-[calc(100vh-1.5rem)] w-full flex-col overflow-hidden rounded-2xl border border-ivory-300 bg-ivory-50 shadow-lifted outline-none sm:max-h-[calc(100vh-3rem)]',
                sizes[size],
                className,
              )}
            >
              <div className="relative flex-shrink-0 border-b border-ivory-200 bg-forest-950 bg-forest-grain px-4 py-3 text-ivory-50 sm:px-5 sm:py-3.5">
                <div aria-hidden className="pointer-events-none absolute -right-8 -top-10 size-28 rounded-full border border-gold-400/10" />
                <div className="relative flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    {eyebrow && <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-gold-300/80">{eyebrow}</p>}
                    <h2 className="mt-0.5 font-display text-[17px] leading-tight text-ivory-50 sm:text-[19px]">{title}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Fermer"
                    className="flex-shrink-0 rounded-lg p-1.5 text-ivory-200/70 transition-colors hover:bg-white/10 hover:text-gold-200"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
                {children}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>,
    document.body,
  )
}

/** Tiroir latéral premium avec voile flouté, glide et fermeture Échap. */
export function MinistrySideDrawer({
  open,
  onClose,
  children,
  className,
}: {
  open: boolean
  onClose: () => void
  children: React.ReactNode
  className?: string
}) {
  const panelRef = React.useRef<HTMLElement>(null)
  const [mounted, setMounted] = React.useState(false)

  React.useEffect(() => setMounted(true), [])
  useScrollLock(open)

  React.useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    panelRef.current?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!mounted) return null

  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <motion.div
            data-ct-overlay=""
            className="fixed inset-0 z-50 flex overscroll-contain justify-end"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <button
              type="button"
              aria-label="Fermer la fiche"
              onClick={onClose}
              className="absolute inset-0 cursor-default bg-forest-950/60 backdrop-blur-sm"
            />
            <motion.aside
              ref={panelRef}
              tabIndex={-1}
              onClick={event => event.stopPropagation()}
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.38, ease: PREMIUM_EASE }}
              className={cn(
                'relative h-full w-full overflow-y-auto border-l border-ivory-300 bg-ivory-50 p-5 shadow-lifted outline-none sm:max-w-xl sm:p-6',
                className,
              )}
            >
              {children}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>,
    document.body,
  )
}

export function StatCard({
  label, value, sub, icon: Icon, tone = 'forest', footer,
}: {
  label: string
  value: React.ReactNode
  sub?: React.ReactNode
  icon: React.ElementType
  tone?: 'forest' | 'gold' | 'red' | 'blue' | 'emerald'
  footer?: React.ReactNode
}) {
  const tones = {
    forest: 'bg-forest-50 text-forest-700 ring-forest-100',
    gold: 'bg-gold-50 text-gold-700 ring-gold-200',
    red: 'bg-red-50 text-red-700 ring-red-100',
    blue: 'bg-blue-50 text-blue-700 ring-blue-100',
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  }
  return (
    <div className={cn(mCard, 'group p-3.5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lifted sm:p-4')}>
      <div className="flex items-start justify-between gap-2">
        <span className={cn('flex size-8 items-center justify-center rounded-xl ring-1', tones[tone])}>
          <Icon className="size-4" strokeWidth={1.8} />
        </span>
        {footer}
      </div>
      <p className="mt-3 font-display text-[23px] font-normal leading-none tracking-tight text-forest-900 sm:text-[26px]">{value}</p>
      <p className="mt-1.5 text-[11px] font-semibold text-ink-700 sm:text-[12px]">{label}</p>
      {sub && <p className="mt-0.5 truncate text-[10px] text-ink-400 sm:text-[11px]" title={typeof sub === 'string' ? sub : undefined}>{sub}</p>}
    </div>
  )
}

export function StatusPill({ tone = 'neutral', children }: {
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info'
  children: React.ReactNode
}) {
  const tones = {
    neutral: 'border-ivory-300 bg-ivory-100 text-ink-500',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    warning: 'border-gold-300/60 bg-gold-50 text-gold-700',
    danger: 'border-red-200 bg-red-50 text-red-700',
    info: 'border-blue-200 bg-blue-50 text-blue-700',
  }
  return <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold', tones[tone])}>{children}</span>
}

export function MinistryAlert({ tone, title, children, onClose }: {
  tone: 'success' | 'error' | 'info' | 'warning'
  title?: string
  children: React.ReactNode
  onClose?: () => void
}) {
  const config = {
    success: { cls: 'border-emerald-200 bg-emerald-50 text-emerald-800', icon: CheckCircle2 },
    error: { cls: 'border-red-200 bg-red-50 text-red-800', icon: XCircle },
    warning: { cls: 'border-gold-300/70 bg-gold-50 text-gold-700', icon: AlertTriangle },
    info: { cls: 'border-forest-200 bg-forest-50 text-forest-800', icon: Info },
  }
  const { cls, icon: Icon } = config[tone]
  return (
    <div className={cn('flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-[12px] leading-relaxed', cls)}>
      <Icon className="mt-0.5 size-4 flex-shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        <div className={title ? 'mt-0.5 leading-relaxed' : 'leading-relaxed'}>{children}</div>
      </div>
      {onClose && <button onClick={onClose} aria-label="Fermer" className="flex-shrink-0 p-0.5 opacity-60 hover:opacity-100"><XCircle className="size-3.5" /></button>}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, text }: {
  icon: React.ElementType
  title: string
  text?: string
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 px-5 py-9 text-center">
      <span className="flex size-11 items-center justify-center rounded-xl bg-ivory-100 text-forest-600 ring-1 ring-ivory-200">
        <Icon className="size-5" strokeWidth={1.7} />
      </span>
      <p className="font-display text-[15px] text-forest-900">{title}</p>
      {text && <p className="max-w-sm text-[12px] leading-relaxed text-ink-500">{text}</p>}
    </div>
  )
}

export function ProgressBar({ value, tone = 'forest' }: { value: number; tone?: 'forest' | 'gold' | 'red' }) {
  const tones = { forest: 'bg-forest-600', gold: 'bg-gold-400', red: 'bg-red-500' }
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-ivory-200">
      <div className={cn('h-full rounded-full transition-[width] duration-700', tones[tone])} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

export const mMuted = 'text-[12px] text-ink-500'
