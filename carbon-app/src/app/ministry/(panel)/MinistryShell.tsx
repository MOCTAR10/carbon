'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import {
  ChevronRight, EyeOff, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Pin,
  PinOff, User, X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import LoadingScreen from '@/components/LoadingScreen'
import NotificationBell from '@/components/NotificationBell'
import MethodologyBadges from '@/components/MethodologyBadges'
import { MinistryLogo } from '@/components/MinistryBrand'
import {
  MinistryNavIcon, type MinistryNavIconName,
} from '@/components/ministry/MinistryNavIcon'

interface MinistryUser {
  id: number
  email: string
  firstName: string
  lastName: string
  role: string
}

type NavItem = { href: string; label: string; icon: MinistryNavIconName; group: 'Pilotage' | 'Conformité' | 'Finances' }

const NAV: NavItem[] = [
  { href: '/ministry',          label: 'Vue 360°',            icon: 'dashboard', group: 'Pilotage' },
  { href: '/ministry/dossiers', label: 'Dossiers de validation', icon: 'dossiers', group: 'Pilotage' },
]

const SIDEBAR_PIN_KEY = 'ct-ministry-sidebar-pinned'
const SIDEBAR_HIDDEN_KEY = 'ct-ministry-sidebar-hidden'

function readFlag(key: string, fallback: boolean) {
  if (typeof window === 'undefined') return fallback
  const value = window.localStorage.getItem(key)
  return value === null ? fallback : value === '1'
}

export default function MinistryShell({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [user, setUser] = useState<MinistryUser | null>(null)
  const [loading, setLoading] = useState(true)
  // Rail by default: hover previews the full menu, pin keeps it open.
  const [pinned, setPinned] = useState(() => readFlag(SIDEBAR_PIN_KEY, false))
  const [hidden, setHidden] = useState(() => readFlag(SIDEBAR_HIDDEN_KEY, false))
  const [hoverOpen, setHoverOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const sidebarOpen = pinned || hoverOpen

  useEffect(() => {
    fetch('/api/auth/me?portal=ministry')
      .then(res => {
        if (!res.ok) throw new Error('Not authenticated')
        return res.json()
      })
      .then(data => {
        if (data.role !== 'ministry' && data.role !== 'ministry_admin') {
          router.push('/ministry/login')
          return
        }
        setUser(data)
        setLoading(false)
      })
      .catch(() => router.push('/ministry/login'))
  }, [router])

  useEffect(() => {
    setDrawerOpen(false)
    setHoverOpen(false)
  }, [pathname])

  useEffect(() => {
    window.localStorage.setItem(SIDEBAR_PIN_KEY, pinned ? '1' : '0')
    window.localStorage.setItem(SIDEBAR_HIDDEN_KEY, hidden ? '1' : '0')
  }, [pinned, hidden])

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/ministry/login')
  }

  const current = NAV.find(n => n.href === pathname) || NAV.find(n => n.href !== '/ministry' && pathname.startsWith(n.href)) || NAV[0]
  const initials = user ? `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase() : 'ME'

  const sidebar = (open: boolean, headerRight?: ReactNode, desktop = false) => (
    <>
      <div className="flex h-16 flex-shrink-0 items-center gap-2.5 border-b border-ivory-300/80 bg-ivory-50/90 px-3 backdrop-blur-xl [@media(max-height:720px)]:h-14">
        <span className="flex size-14 flex-shrink-0 items-center justify-center rounded-xl">
          <MinistryLogo className="h-11 w-auto max-w-[52px] object-contain" />
        </span>
        {open && (
          <span className="min-w-0 flex-1">
            <span className="block whitespace-nowrap text-[9px] font-semibold uppercase tracking-[0.12em] text-gold-700">République gabonaise</span>
            <span className="block font-display text-[10px] leading-tight text-forest-900">Ministère de l’Environnement &amp; climat</span>
          </span>
        )}
        {headerRight && <div className="ml-auto flex flex-shrink-0 items-center gap-0.5">{headerRight}</div>}
      </div>

      {desktop && open && (
        <div className="flex flex-shrink-0 items-center justify-end gap-1 border-b border-white/10 bg-forest-950 px-2.5 py-1">
          <button
            type="button"
            onClick={() => {
              if (pinned) { setPinned(false); setHoverOpen(false) }
              else setPinned(true)
            }}
            title={pinned ? 'Ne plus épingler' : 'Épingler le menu'}
            aria-label={pinned ? 'Ne plus épingler' : 'Épingler le menu'}
            className="flex size-6 items-center justify-center rounded-md text-gold-300/90 transition-colors hover:bg-white/10 hover:text-gold-200"
          >
            {pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => { setPinned(false); setHoverOpen(false) }}
            title="Réduire le menu"
            aria-label="Réduire le menu"
            className="flex size-6 items-center justify-center rounded-md text-forest-200/70 transition-colors hover:bg-white/10 hover:text-ivory-50"
          >
            <PanelLeftClose className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => { setHidden(true); setHoverOpen(false) }}
            title="Masquer le menu"
            aria-label="Masquer le menu"
            className="flex size-6 items-center justify-center rounded-md text-forest-200/70 transition-colors hover:bg-white/10 hover:text-ivory-50"
          >
            <EyeOff className="size-3.5" />
          </button>
        </div>
      )}

      <nav
        aria-label="Navigation du ministère"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-2.5 py-2 [scrollbar-color:rgba(216,180,106,0.35)_transparent] [scrollbar-width:thin] [@media(max-height:720px)]:py-1"
      >
        {(['Pilotage'] as const).map(group => {
          const groupActive = current.group === group
          return (
            <div
              key={group}
              className={cn(
                'mb-1.5 shrink-0 [@media(max-height:720px)]:mb-1',
                groupActive && 'rounded-xl bg-gold-400/[0.05] pb-1.5 ring-1 ring-gold-400/10',
              )}
            >
              {open ? (
                <p
                  className={cn(
                    'mb-1 flex items-center gap-1.5 px-2 text-[9px] font-semibold uppercase tracking-[0.18em] transition-colors',
                    groupActive ? 'text-gold-300' : 'text-forest-300/50',
                  )}
                >
                  {groupActive && <span aria-hidden className="size-1 rounded-full bg-gold-300" />}
                  {group}
                </p>
              ) : (
                groupActive && <span aria-hidden className="mx-auto mb-1 block h-px w-6 rounded-full bg-gold-400/70" />
              )}
              <div className="space-y-0.5">
                {NAV.filter(n => n.group === group).map(item => {
                  const isActive = pathname === item.href || (item.href !== '/ministry' && pathname.startsWith(item.href))
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={item.label}
                      aria-label={item.label}
                      className={cn(
                        'relative flex min-h-9 shrink-0 items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium transition-all [@media(max-height:720px)]:min-h-8 [@media(max-height:720px)]:py-1',
                        isActive
                          ? 'bg-white/10 text-ivory-50 shadow-soft ring-1 ring-gold-400/15'
                          : 'text-forest-200/70 hover:bg-white/[0.06] hover:text-ivory-50',
                        !open && 'justify-center px-0',
                      )}
                    >
                      {isActive && <span aria-hidden className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-gold-400" />}
                      <MinistryNavIcon
                        name={item.icon}
                        className={cn('size-[17px] flex-shrink-0 transition-colors', isActive ? 'text-gold-300' : 'text-forest-300/70')}
                      />
                      {open && <span className="flex-1 truncate">{item.label}</span>}
                      {open && isActive && <ChevronRight className="size-3.5 text-gold-300/80" />}
                    </Link>
                  )
                })}
              </div>
            </div>
          )
        })}
      </nav>

      <div className="flex-shrink-0 border-t border-white/10 p-2 [@media(max-height:720px)]:p-1.5">
        {open && user && (
          <div className="mb-1.5 flex items-center gap-2 rounded-xl bg-white/[0.04] p-2 [@media(max-height:720px)]:hidden">
            <span className="flex size-7 flex-shrink-0 items-center justify-center rounded-full bg-gold-500/15 font-display text-[10px] font-semibold text-gold-200 ring-1 ring-gold-400/30">{initials}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[11px] font-semibold text-ivory-50">{user.firstName} {user.lastName}</span>
              <span className="block truncate text-[10px] text-forest-300/70">{user.email}</span>
            </span>
          </div>
        )}
        <MethodologyBadges open={open} className="mb-1.5" />
        <button
          type="button"
          onClick={handleLogout}
          title={!open ? 'Déconnexion' : undefined}
          aria-label={!open ? 'Déconnexion' : undefined}
          className={cn('flex min-h-9 w-full shrink-0 items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium text-red-300/90 transition-colors hover:bg-red-500/10 hover:text-red-200 [@media(max-height:720px)]:min-h-8', !open && 'justify-center px-0')}
        >
          <LogOut className="size-[17px] flex-shrink-0" />
          {open && <span>Déconnexion</span>}
        </button>
      </div>
    </>
  )

  if (loading) return <LoadingScreen theme="light" label="Espace Ministère" />

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-ivory-100 font-sans text-ink-800">
      {!hidden && (
        <aside
          onMouseEnter={() => setHoverOpen(true)}
          onMouseLeave={() => setHoverOpen(false)}
          onFocusCapture={() => setHoverOpen(true)}
          onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHoverOpen(false)
          }}
          className={cn(
            'relative z-20 hidden h-full flex-shrink-0 flex-col overflow-hidden bg-forest-950 bg-forest-grain transition-[width] duration-300 ease-out lg:flex',
            sidebarOpen ? 'w-[280px]' : 'w-[72px]',
          )}
        >
          <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-px bg-gradient-to-b from-transparent via-gold-400/30 to-transparent" />
          {sidebar(sidebarOpen, undefined, true)}
        </aside>
      )}

      <DialogPrimitive.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-forest-950/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 lg:hidden" />
          <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 flex w-[86vw] max-w-[300px] flex-col bg-forest-950 bg-forest-grain outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-left data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left lg:hidden">
            <DialogPrimitive.Title className="sr-only">Menu de navigation</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">Sections de l’espace Ministère</DialogPrimitive.Description>
            {sidebar(true, (
              <DialogPrimitive.Close className="ml-auto flex size-9 flex-shrink-0 items-center justify-center rounded-lg text-forest-700 hover:bg-ivory-200 hover:text-forest-900" aria-label="Fermer le menu">
                <X className="size-5" />
              </DialogPrimitive.Close>
            ), false)}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        <div className="sticky top-0 z-10 flex flex-shrink-0 items-center justify-between gap-3 border-b border-ivory-300/80 bg-ivory-50/90 px-3 py-2 backdrop-blur-xl sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            {hidden && (
              <button
                onClick={() => { setHidden(false); setPinned(true) }}
                className="hidden h-8 items-center gap-1.5 rounded-lg border border-forest-200 bg-white px-2.5 text-[11px] font-semibold text-forest-800 shadow-soft transition-colors hover:border-gold-400/60 hover:bg-ivory-50 lg:inline-flex"
                aria-label="Afficher le menu"
              >
                <PanelLeftOpen className="size-3.5" /> Afficher le menu
              </button>
            )}
            <button
              onClick={() => setDrawerOpen(true)}
              className="-ml-1.5 flex size-9 flex-shrink-0 items-center justify-center rounded-xl text-forest-700 transition-colors hover:bg-ivory-200 lg:hidden"
              aria-label="Ouvrir le menu"
            >
              <Menu className="size-5" />
            </button>
            <span className="truncate text-[12px] font-semibold text-forest-900">{current.label}</span>
          </div>
          <div className="flex flex-shrink-0 items-center gap-2">
            <NotificationBell portal="ministry" theme="light" />
            <span className="flex size-8 items-center justify-center rounded-full bg-forest-900 font-display text-[11px] font-semibold text-gold-100 ring-1 ring-gold-400/30" title={user?.email}>
              <User className="size-3.5" />
            </span>
          </div>
        </div>
        <div className="min-w-0 flex-1 p-3 sm:p-5 lg:p-6">
          <div className="mx-auto w-full max-w-7xl animate-fade-up">{children}</div>
        </div>
      </main>
    </div>
  )
}
