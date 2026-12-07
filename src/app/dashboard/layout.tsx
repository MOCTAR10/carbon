'use client'

import { useState, useEffect, useCallback, type ReactNode } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import {
  Leaf, LayoutDashboard, Building2, ClipboardList, BarChart3, Settings,
  LogOut, PanelLeftClose, PanelLeftOpen, Award, Bot, ShieldCheck,
  Menu, X, Search, ChevronRight, EyeOff, Pin, PinOff, AlertTriangle, CheckCircle2, Clock3,
} from 'lucide-react'
import NotificationBell from '@/components/NotificationBell'
import LoadingScreen from '@/components/LoadingScreen'
import CommandPalette from '@/components/CommandPalette'
import MethodologyBadges from '@/components/MethodologyBadges'
import { CompanyNavIcon, type CompanyNavIconName } from '@/components/company/CompanyNavIcon'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Skeleton } from '@/components/ui/skeleton'

type SubscriptionStatus = 'pending' | 'active' | 'suspended'
interface UserData {
  id: number
  email: string
  firstName: string
  lastName: string
  phone: string
  company: { id: number; name: string; logoUrl: string | null; subscriptionStatus?: SubscriptionStatus }
  role: string
  subscriptionStatus?: SubscriptionStatus
}

type NavGroup = 'Pilotage' | 'Conformité' | 'Finances'
type NavItem = {
  href: string
  label: string
  icon: typeof LayoutDashboard
  navIcon: CompanyNavIconName
  group: NavGroup
}

const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard',             label: 'Tableau de bord',    icon: LayoutDashboard, navIcon: 'dashboard',   group: 'Pilotage' },
  { href: '/dashboard/sites',       label: 'Sites',              icon: Building2,       navIcon: 'sites',       group: 'Pilotage' },
  { href: '/dashboard/assessments', label: 'Bilans carbone',     icon: ClipboardList,   navIcon: 'bilans',      group: 'Pilotage' },
  { href: '/dashboard/reports',     label: 'Rapports',           icon: BarChart3,       navIcon: 'rapports',    group: 'Pilotage' },
  { href: '/dashboard/attestations', label: 'Attestations',      icon: Award,           navIcon: 'attestations', group: 'Pilotage' },
  { href: '/dashboard/conformite',  label: 'Conformité & accès', icon: ShieldCheck,     navIcon: 'conformite',  group: 'Conformité' },
  ...(FEATURES.aiAssistant
    ? [{ href: '/dashboard/assistant', label: 'Assistant IA', icon: Bot, navIcon: 'assistant' as const, group: 'Pilotage' as const }]
    : []),
]
const SETTINGS_ITEM: NavItem = { href: '/dashboard/settings', label: 'Paramètres', icon: Settings, navIcon: 'parametres', group: 'Pilotage' }
const ALL_NAV = [...NAV_ITEMS, SETTINGS_ITEM]

const SIDEBAR_PIN_KEY = 'ct-company-sidebar-pinned'
const SIDEBAR_HIDDEN_KEY = 'ct-company-sidebar-hidden'

function readFlag(key: string, fallback: boolean) {
  if (typeof window === 'undefined') return fallback
  const value = window.localStorage.getItem(key)
  return value === null ? fallback : value === '1'
}

function initials(u: UserData) {
  return `${u.firstName?.[0] ?? ''}${u.lastName?.[0] ?? ''}`.toUpperCase() || u.email[0].toUpperCase()
}

const isActive = (pathname: string, href: string) =>
  pathname === href || (href !== '/dashboard' && pathname.startsWith(href))

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [user, setUser] = useState<UserData | null>(null)
  const [loading, setLoading] = useState(true)
  // Rail by default: hover previews the full menu, pin keeps it open.
  const [pinned, setPinned] = useState(() => readFlag(SIDEBAR_PIN_KEY, false))
  const [hidden, setHidden] = useState(() => readFlag(SIDEBAR_HIDDEN_KEY, false))
  const [hoverOpen, setHoverOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const sidebarOpen = pinned || hoverOpen

  const loadUser = useCallback(() => {
    fetch('/api/auth/me')
      .then(res => {
        if (!res.ok) throw new Error('Not authenticated')
        return res.json()
      })
      .then(data => {
        // Only company users belong here — send other roles to their own portal
        if (data.role === 'admin') return router.replace('/admin')
        if (data.role === 'expert') return router.replace('/expert')
        if (data.role !== 'user' || !data.company) return router.replace('/login')
        setUser(data)
        setLoading(false)
      })
      .catch(() => {
        setLoading(false)
        router.replace('/login')
      })
  }, [router])

  useEffect(() => { loadUser() }, [loadUser])

  // Company name/logo edited in Paramètres → refresh the shell
  useEffect(() => {
    const onUpdate = () => loadUser()
    window.addEventListener('ct:company-updated', onUpdate)
    return () => window.removeEventListener('ct:company-updated', onUpdate)
  }, [loadUser])

  // Close overlays on navigation and remember the rail preference.
  useEffect(() => {
    setDrawerOpen(false)
    setHoverOpen(false)
  }, [pathname])

  useEffect(() => {
    window.localStorage.setItem(SIDEBAR_PIN_KEY, pinned ? '1' : '0')
    window.localStorage.setItem(SIDEBAR_HIDDEN_KEY, hidden ? '1' : '0')
  }, [pinned, hidden])

  // ⌘K / Ctrl+K opens the command palette
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen(v => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/login')
  }

  const current = ALL_NAV.find(i => isActive(pathname, i.href)) ?? ALL_NAV[0]


  const subStatus: SubscriptionStatus = (user?.company?.subscriptionStatus || user?.subscriptionStatus || 'pending') as SubscriptionStatus
  const subBadge = subStatus === 'active'
    ? { label: 'Abonnement actif', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', Icon: CheckCircle2 }
    : subStatus === 'suspended'
      ? { label: 'Abonnement suspendu', cls: 'bg-red-50 text-red-700 border-red-200', Icon: AlertTriangle }
      : { label: 'Abonnement en attente', cls: 'bg-gold-50 text-gold-700 border-gold-200', Icon: Clock3 }

  const sidebar = (open: boolean, headerRight?: ReactNode, desktop = false) => (
    <>
      {/* Ivory institutional header, like the ministry panel */}
      <div className="flex h-16 flex-shrink-0 items-center gap-2.5 border-b border-ivory-300/80 bg-ivory-50/90 px-3 backdrop-blur-xl [@media(max-height:720px)]:h-14">
        <span className="flex size-14 flex-shrink-0 items-center justify-center rounded-xl">
          {user?.company?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.company.logoUrl} alt="" className="size-10 rounded-lg bg-white object-contain p-1 ring-1 ring-forest-200" />
          ) : (
            <span className="flex size-10 items-center justify-center rounded-xl bg-forest-900">
              <Leaf className="size-[18px] text-gold-300" strokeWidth={1.8} />
            </span>
          )}
        </span>
        {open && (
          <span className="min-w-0 flex-1">
            <span className="block whitespace-nowrap text-[9px] font-semibold uppercase tracking-[0.12em] text-gold-700">Espace entreprise</span>
            <span className="block truncate font-display text-[11px] leading-tight text-forest-900">{user?.company?.name ?? 'Hyra Carbone'}</span>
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

      <SidebarContent
        open={open}
        pathname={pathname}
        currentGroup={current.group}
        footer={
          <div className="flex-shrink-0 border-t border-white/10 p-2 [@media(max-height:720px)]:p-1.5">
            {open && user && (
              <div className="mb-1.5 flex items-center gap-2 rounded-xl bg-white/[0.04] p-2 [@media(max-height:720px)]:hidden">
                <span className="flex size-7 flex-shrink-0 items-center justify-center rounded-full bg-gold-500/15 font-display text-[10px] font-semibold text-gold-200 ring-1 ring-gold-400/30">
                  {initials(user)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] font-semibold text-ivory-50">{user.firstName} {user.lastName}</span>
                  <span className="block truncate text-[10px] text-forest-300/70">{user.company?.name ?? user.email}</span>
                </span>
              </div>
            )}
            <MethodologyBadges open={open} className="mb-1.5" />
            <button
              type="button"
              onClick={handleLogout}
              title={!open ? 'Déconnexion' : undefined}
              aria-label={!open ? 'Déconnexion' : undefined}
              className={cn(
                'flex min-h-9 w-full shrink-0 items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium text-red-300/90 transition-colors hover:bg-red-500/10 hover:text-red-200 [@media(max-height:720px)]:min-h-8',
                !open && 'justify-center px-0',
              )}
            >
              <LogOut className="size-[17px] flex-shrink-0" />
              {open && <span>Déconnexion</span>}
            </button>
          </div>
        }
      />
    </>
  )

  if (loading) return <LoadingScreen theme="light" label="Espace entreprise" />

  return (
    <TooltipProvider>
      <div className="flex h-[100dvh] overflow-hidden bg-ivory-100 font-sans text-ink-800">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-xl focus:bg-forest-900 focus:px-4 focus:py-2 focus:text-ivory-50">
          Aller au contenu
        </a>

        {/* ── Desktop rail / hover preview ── */}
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

        {/* ── Mobile drawer ── */}
        <DialogPrimitive.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-forest-950/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 lg:hidden" />
            <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 flex w-[86vw] max-w-[300px] flex-col bg-forest-950 bg-forest-grain font-sans text-ivory-100 outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-left data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left lg:hidden">
              <DialogPrimitive.Title className="sr-only">Menu de navigation</DialogPrimitive.Title>
              <DialogPrimitive.Description className="sr-only">Accès aux sections de votre espace entreprise</DialogPrimitive.Description>
              {sidebar(true, (
                <DialogPrimitive.Close className="ml-auto flex size-9 flex-shrink-0 items-center justify-center rounded-lg text-forest-700 hover:bg-ivory-200 hover:text-forest-900" aria-label="Fermer le menu">
                  <X className="size-5" />
                </DialogPrimitive.Close>
              ))}
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>

        {/* ── Main ── */}
        <main id="main" className="flex min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">
          <header className="sticky top-0 z-30 flex flex-shrink-0 items-center justify-between gap-3 border-b border-ivory-300/80 bg-ivory-50/90 px-3 py-2 backdrop-blur-xl sm:px-5">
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
              <p className="truncate text-[12px] font-semibold text-forest-900">{current.label}</p>
            </div>

            <div className="flex flex-shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                onClick={() => setPaletteOpen(true)}
                className="hidden h-9 items-center gap-2 rounded-xl border border-ivory-300 bg-white/70 pl-3 pr-2 text-[12px] text-ink-400 transition-colors hover:border-forest-300 hover:text-ink-700 md:flex"
                aria-label="Rechercher (Ctrl+K)"
              >
                <Search className="size-4" />
                <span className="w-32 text-left">Rechercher…</span>
                <kbd className="rounded-md border border-ivory-300 bg-ivory-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-ink-500">Ctrl K</kbd>
              </button>
              <button
                onClick={() => setPaletteOpen(true)}
                className="flex size-9 items-center justify-center rounded-xl text-forest-700 transition-colors hover:bg-ivory-200 md:hidden"
                aria-label="Rechercher"
              >
                <Search className="size-[18px]" strokeWidth={1.8} />
              </button>
              <span className={cn('hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold', subBadge.cls)}>
                <subBadge.Icon className="size-3.5" /> {subBadge.label}
              </span>
              <NotificationBell portal="user" theme="light" />
              {user ? (
                <div className="flex items-center gap-2 rounded-xl py-[3px] pl-0.5 pr-1 sm:pr-2" aria-label="Compte entreprise">
                  <span className="flex size-8 items-center justify-center rounded-full bg-forest-900 font-display text-[11px] font-semibold text-gold-100 ring-1 ring-gold-400/30">
                    {initials(user)}
                  </span>
                  <span className="hidden min-w-0 text-left leading-tight sm:block">
                    <span className="block max-w-[200px] break-words text-[12px] font-semibold text-ink-800 xl:max-w-[260px]">{user.firstName} {user.lastName}</span>
                    <span className="block max-w-[200px] break-words text-[10px] text-ink-400 xl:max-w-[260px]">{user.company?.name}</span>
                  </span>
                </div>
              ) : (
                <Skeleton className="size-8 rounded-full" />
              )}
            </div>
          </header>

          <div className="min-w-0 flex-1 p-3 sm:p-5 lg:p-6">
            <div className="mx-auto w-full max-w-[1400px] animate-fade-up">
              {children}
            </div>
          </div>
        </main>

        <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} navItems={ALL_NAV} />
      </div>
    </TooltipProvider>
  )
}

function SidebarContent({
  open, pathname, currentGroup, note, footer,
}: {
  open: boolean
  pathname: string
  currentGroup: NavGroup
  note?: ReactNode
  footer: ReactNode
}) {
  return (
    <>
    <nav
      aria-label="Navigation principale"
      className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-2.5 py-2 [scrollbar-color:rgba(216,180,106,0.35)_transparent] [scrollbar-width:thin] [@media(max-height:720px)]:py-1"
    >
      {(['Pilotage', 'Conformité', 'Finances'] as const).map(group => {
        const items = ALL_NAV.filter(item => item.group === group)
        if (items.length === 0) return null
        const groupActive = currentGroup === group
        return (
          <div
            key={group}
            className={cn(
              'mb-1.5 shrink-0 [@media(max-height:720px)]:mb-1',
              groupActive && 'rounded-xl bg-gold-400/[0.05] pb-1.5 ring-1 ring-gold-400/10',
            )}
          >
            {open ? (
              <p className={cn(
                'mb-1 flex items-center gap-1.5 px-2 text-[9px] font-semibold uppercase tracking-[0.18em] transition-colors',
                groupActive ? 'text-gold-300' : 'text-forest-300/50',
              )}>
                {groupActive && <span aria-hidden className="size-1 rounded-full bg-gold-300" />}
                {group}
              </p>
            ) : (
              groupActive && <span aria-hidden className="mx-auto mb-1 block h-px w-6 rounded-full bg-gold-400/70" />
            )}
            <div className="space-y-0.5">
              {items.map(item => {
                const active = isActive(pathname, item.href)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={item.label}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'relative flex min-h-9 shrink-0 items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium transition-all [@media(max-height:720px)]:min-h-8 [@media(max-height:720px)]:py-1',
                      active
                        ? 'bg-white/10 text-ivory-50 shadow-soft ring-1 ring-gold-400/15'
                        : 'text-forest-200/70 hover:bg-white/[0.06] hover:text-ivory-50',
                      !open && 'justify-center px-0',
                    )}
                  >
                    {active && <span aria-hidden className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-gold-400" />}
                    <CompanyNavIcon
                      name={item.navIcon}
                      className={cn(
                        'size-[18px] flex-shrink-0 transition-colors',
                        active ? 'text-gold-300' : 'text-forest-300/70',
                      )}
                    />
                    {open && <span className="flex-1 truncate">{item.label}</span>}
                    {open && active && <ChevronRight className="size-3.5 text-gold-300/80" />}
                  </Link>
                )
              })}
            </div>
          </div>
        )
      })}
    </nav>
    {note}
    {footer}
    </>
  )
}


