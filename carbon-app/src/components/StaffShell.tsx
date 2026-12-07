'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { ChevronRight, LogOut, Menu, User, X, type LucideIcon } from 'lucide-react'
import NotificationBell from '@/components/NotificationBell'
import MethodologyBadges from '@/components/MethodologyBadges'

export interface StaffNavItem { href: string; label: string; icon: LucideIcon }

// Literal class strings so Tailwind keeps them
const ACCENTS = {
  brand: { bg: 'bg-brand-600', title: 'text-emerald-400' },
  blue: { bg: 'bg-blue-600', title: 'text-white' },
}

/**
 * Dark shell of the admin and expert portals: collapsible sidebar from `lg`, drawer + hamburger below.
 */
export default function StaffShell({
  portal, home, subtitle, logo: Logo, accent, nav, user, onLogout, children,
}: {
  portal: 'admin' | 'expert' | 'ministry'
  home: string
  subtitle: string
  logo: LucideIcon
  accent: keyof typeof ACCENTS
  nav: StaffNavItem[]
  user: { firstName: string; lastName: string; email: string } | null
  onLogout: () => void
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const [expanded, setExpanded] = useState(true)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const a = ACCENTS[accent]

  useEffect(() => { setDrawerOpen(false) }, [pathname])

  const sidebar = (open: boolean, toggle?: React.ReactNode) => (
    <>
      <div className="flex flex-shrink-0 items-center justify-between border-b border-gray-800 px-3 py-3">
        <Link href={home} className="flex min-w-0 items-center gap-2.5">
          <div className={`flex size-9 flex-shrink-0 items-center justify-center rounded-xl ${a.bg}`}>
            <Logo className="size-5 text-white" />
          </div>
          {open && (
            <div className="min-w-0">
              <p className={`text-sm font-bold leading-tight ${a.title}`}>Hyra Carbone</p>
              <p className="text-[11px] leading-tight text-gray-500">{subtitle}</p>
            </div>
          )}
        </Link>
        {toggle}
      </div>

      <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-2 py-2">
        {nav.map(item => {
          const isActive = pathname === item.href || (item.href !== home && pathname.startsWith(item.href))
          return (
            <Link
              key={item.href}
              href={item.href}
              title={!open ? item.label : undefined}
              className={`flex min-h-10 items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium transition-colors
                ${isActive ? `${a.bg} text-white` : 'text-gray-400 hover:bg-gray-800 hover:text-white'}
                ${!open ? 'justify-center' : ''}`}
            >
              <item.icon className="size-[18px] flex-shrink-0" />
              {open && <span className="flex-1 truncate">{item.label}</span>}
              {open && isActive && <ChevronRight className="size-3.5 flex-shrink-0" />}
            </Link>
          )
        })}
      </nav>

      <div className="flex-shrink-0 border-t border-gray-800 px-2 py-2">
        {open && user && (
          <div className="mb-0.5 flex items-center gap-2.5 rounded-xl px-2.5 py-2">
            <div className={`flex size-7 flex-shrink-0 items-center justify-center rounded-full ${a.bg}`}>
              <User className="size-3.5 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold leading-tight text-white">{user.firstName} {user.lastName}</p>
              <p className="truncate text-[10px] leading-tight text-gray-500">{user.email}</p>
            </div>
          </div>
        )}
        <MethodologyBadges open={open} theme="gray" className="mb-1.5" />
        <button
          onClick={onLogout}
          title={!open ? 'Déconnexion' : undefined}
          className={`flex min-h-10 w-full items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium text-red-400 transition-colors hover:bg-red-900/30 hover:text-red-300 ${!open ? 'justify-center' : ''}`}
        >
          <LogOut className="size-[18px] flex-shrink-0" />
          {open && <span>Déconnexion</span>}
        </button>
      </div>
    </>
  )

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-gray-950">
      {/* Desktop sidebar */}
      <aside className={`${expanded ? 'w-64' : 'w-[72px]'} z-20 hidden h-full flex-shrink-0 flex-col overflow-hidden border-r border-gray-800 bg-gray-900 transition-all duration-300 lg:flex`}>
        {sidebar(expanded, (
          <button
            onClick={() => setExpanded(e => !e)}
            className="flex size-9 flex-shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-800 hover:text-white"
            aria-label={expanded ? 'Réduire le menu' : 'Déplier le menu'}
            aria-expanded={expanded}
          >
            {expanded ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        ))}
      </aside>

      {/* Mobile drawer */}
      <DialogPrimitive.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 lg:hidden" />
          <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 flex w-[86vw] max-w-[300px] flex-col border-r border-gray-800 bg-gray-900 outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-left data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left lg:hidden">
            <DialogPrimitive.Title className="sr-only">Menu de navigation</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">Sections de l’espace {subtitle}</DialogPrimitive.Description>
            {sidebar(true, (
              <DialogPrimitive.Close className="flex size-10 flex-shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-800 hover:text-white" aria-label="Fermer le menu">
                <X className="size-5" />
              </DialogPrimitive.Close>
            ))}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      {/* Main content: scrolls here, never in the sidebar */}
      <main className="flex min-w-0 flex-1 flex-col overflow-y-auto bg-gray-950">
        <div className="sticky top-0 z-10 flex flex-shrink-0 items-center justify-between border-b border-gray-800 bg-gray-950/80 px-4 py-2 backdrop-blur sm:px-6">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDrawerOpen(true)}
              className="-ml-1.5 flex size-10 items-center justify-center rounded-xl text-gray-300 hover:bg-gray-800 hover:text-white lg:hidden"
              aria-label="Ouvrir le menu"
            >
              <Menu className="size-5" />
            </button>
            <svg className="size-5 rounded-sm shadow-sm" viewBox="0 0 3 2" aria-label="Gabon">
              <rect width="3" height="0.67" fill="#009E60" />
              <rect y="0.66" width="3" height="0.67" fill="#FCD116" />
              <rect y="1.33" width="3" height="0.67" fill="#3A75C4" />
            </svg>
            <span className="hidden text-xs text-gray-500 sm:inline">République Gabonaise</span>
          </div>
          <NotificationBell portal={portal} theme="dark" />
        </div>
        <div className="min-w-0 flex-1 p-4 sm:p-6">
          {children}
        </div>
      </main>
    </div>
  )
}
