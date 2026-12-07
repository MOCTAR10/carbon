'use client'

import type { ReactNode, SVGProps } from 'react'

export type MinistryNavIconName =
  | 'dashboard'
  | 'registry'
  | 'requests'
  | 'rules'
  | 'events'
  | 'categories'
  | 'payments'
  | 'dossiers'

const paths: Record<MinistryNavIconName, ReactNode> = {
  dashboard: (
    <>
      <path d="M20.1 12a8.1 8.1 0 1 1-2.7-6" />
      <path d="m17.4 3.9.3 2.8-2.8.3" />
      <path d="M12 8.5c-2.4 0-4.4 1.8-5.2 3.5.8 1.7 2.8 3.5 5.2 3.5s4.4-1.8 5.2-3.5c-.8-1.7-2.8-3.5-5.2-3.5Z" />
      <circle cx="12" cy="12" r="1.8" />
    </>
  ),
  registry: (
    <>
      <path d="M6 3.8h9.2a2.8 2.8 0 0 1 2.8 2.8v13.6H8.8A2.8 2.8 0 0 1 6 17.4Z" />
      <path d="M6 17.4a2.8 2.8 0 0 1 2.8-2.8H18" />
      <path d="M9 7.4h5.2M9 10.2h5.2M9 13h2.8" />
      <circle cx="15.4" cy="13.4" r="2" />
      <path d="m14.5 13.4.6.6 1.2-1.4" />
    </>
  ),
  requests: (
    <>
      <path d="M4 13.4 6.3 5.6h11.4L20 13.4" />
      <path d="M4 13.4h4l1.3 2.2h5.4l1.3-2.2h4" />
      <path d="M4 13.4v4a1.8 1.8 0 0 0 1.8 1.8h12.4a1.8 1.8 0 0 0 1.8-1.8v-4" />
      <path d="M10.4 8.8h3.2M12 7.2v3.2" />
    </>
  ),
  rules: (
    <>
      <path d="M6.2 4.6h10.4a2.2 2.2 0 0 1 2.2 2.2v11.4a2.2 2.2 0 0 1-2.2 2.2H8.4a2.2 2.2 0 0 1-2.2-2.2Z" />
      <path d="M6.2 6.8a2.2 2.2 0 0 1 2.2-2.2h10.4" />
      <path d="M9.2 9.4h5.6M9.2 12.2h5.6M9.2 15h3.6" />
      <path d="m16.6 8.2 1.6-1.6 1.6 1.6" />
    </>
  ),
  events: (
    <>
      <path d="M12 3.4 19 6.1v5.3c0 4-2.7 7.1-7 9.2-4.3-2.1-7-5.2-7-9.2V6.1Z" />
      <path d="M12 8.1v4.1" />
      <circle cx="12" cy="15.2" r="0.85" fill="currentColor" stroke="none" />
    </>
  ),
  categories: (
    <>
      <path d="M12 3.6 20 7.5 12 11.4 4 7.5Z" />
      <path d="m4 12.1 8 3.9 8-3.9" />
      <path d="m4 16.3 8 3.9 8-3.9" />
      <circle cx="12" cy="7.5" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  payments: (
    <>
      <path d="M6.2 3.6h11.6v16.8l-1.9-1.2-2 1.2-1.9-1.2-1.9 1.2-2-1.2-1.9 1.2Z" />
      <path d="M9.1 8h5.8M9.1 11.2h5.8" />
      <circle cx="12" cy="15.4" r="2.1" />
      <path d="M12 14.1v2.6M11.1 14.9h1.8" />
    </>
  ),
  dossiers: (
    <>
      <path d="M4 7.4V6.2a2 2 0 0 1 2-2h3.9l1.8 2.2" />
      <path d="M4 7.4h14.2a1.8 1.8 0 0 1 1.8 1.8v8.6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" />
      <path d="m4.2 11.4 2.1 2 2.1-2" />
      <path d="M9.4 13.8h6M9.4 16.4h4.2" />
      <circle cx="18" cy="6" r="2.3" />
      <path d="M18 4.8v1.4l.9.6" />
    </>
  ),
}

/** Adapter les icônes de navigation en `ElementType` pour les cartes et tableaux de bord. */
export function MinistryDashboardIcon(props: SVGProps<SVGSVGElement>) {
  return <MinistryNavIcon {...props} name="dashboard" />
}
export function MinistryRegistryIcon(props: SVGProps<SVGSVGElement>) {
  return <MinistryNavIcon {...props} name="registry" />
}
export function MinistryRequestsIcon(props: SVGProps<SVGSVGElement>) {
  return <MinistryNavIcon {...props} name="requests" />
}
export function MinistryRulesIcon(props: SVGProps<SVGSVGElement>) {
  return <MinistryNavIcon {...props} name="rules" />
}
export function MinistryEventsIcon(props: SVGProps<SVGSVGElement>) {
  return <MinistryNavIcon {...props} name="events" />
}
export function MinistryCategoryIcon(props: SVGProps<SVGSVGElement>) {
  return <MinistryNavIcon {...props} name="categories" />
}
export function MinistryPaymentsIcon(props: SVGProps<SVGSVGElement>) {
  return <MinistryNavIcon {...props} name="payments" />
}
export function MinistryDossierIcon(props: SVGProps<SVGSVGElement>) {
  return <MinistryNavIcon {...props} name="dossiers" />
}

export function MinistryNavIcon({
  name, className, ...props
}: { name: MinistryNavIconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
      {...props}
    >
      {paths[name]}
    </svg>
  )
}
