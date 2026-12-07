'use client'

import type { ReactNode, SVGProps } from 'react'

export type CompanyNavIconName =
  | 'dashboard'
  | 'sites'
  | 'bilans'
  | 'rapports'
  | 'attestations'
  | 'conformite'
  | 'paiements'
  | 'parametres'
  | 'assistant'

/**
 * Duotone nav rail icons — forest line work inheriting `currentColor`, with a
 * single gold accent shape per icon.
 *
 * Accent elements set `stroke="currentColor"` themselves: inheriting the parent
 * stroke would keep the resolved forest colour instead of resolving gold again.
 */
const GOLD = 'text-gold-400'
const GOLD_FILL = 0.2

const paths: Record<CompanyNavIconName, ReactNode> = {
  dashboard: (
    <>
      <rect x="3.4" y="3.4" width="7" height="7" rx="2.1" />
      <rect x="13.6" y="3.4" width="7" height="7" rx="2.1" />
      <rect x="3.4" y="13.6" width="7" height="7" rx="2.1" />
      <rect
        x="13.6" y="13.6" width="7" height="7" rx="2.1"
        className={GOLD} stroke="currentColor" fill="currentColor" fillOpacity={GOLD_FILL}
      />
    </>
  ),
  sites: (
    <>
      <path d="M19.2 10c0 4.2-4.6 8.5-7.2 10.7C9.4 18.5 4.8 14.2 4.8 10a7.2 7.2 0 0 1 14.4 0Z" />
      <circle
        cx="12" cy="10" r="2.4"
        className={GOLD} stroke="currentColor" fill="currentColor" fillOpacity={GOLD_FILL}
      />
    </>
  ),
  bilans: (
    <>
      <path d="M6.4 3.6h6.8l4.4 4.4v12.4H6.4Z" />
      <path d="M13.2 3.6v4.4h4.4" />
      <path
        d="M10.2 17.6c-.5-3.1 1.1-5.3 3.9-5.9.5 3.1-1.1 5.3-3.9 5.9Z"
        className={GOLD} stroke="currentColor" fill="currentColor" fillOpacity={GOLD_FILL}
      />
      <path d="m10.2 17.6-1 1.5" className={GOLD} stroke="currentColor" />
    </>
  ),
  rapports: (
    <>
      <rect x="4.4" y="13.6" width="3.6" height="6.6" rx="1.2" />
      <rect x="10.2" y="9.9" width="3.6" height="10.3" rx="1.2" />
      <rect
        x="16" y="6.2" width="3.6" height="14" rx="1.2"
        className={GOLD} stroke="currentColor" fill="currentColor" fillOpacity={GOLD_FILL}
      />
    </>
  ),
  attestations: (
    <>
      <circle cx="12" cy="9.4" r="5.4" />
      <path d="m9.6 9.5 1.7 1.7 3.3-3.4" />
      <path d="m8.4 13.8-1.5 6.6 5.1-2.5 5.1 2.5-1.5-6.6" className={GOLD} stroke="currentColor" />
    </>
  ),
  conformite: (
    <>
      <path d="M12 3.2 4.9 5.8v5.4c0 4.2 2.8 7.5 7.1 9.6 4.3-2.1 7.1-5.4 7.1-9.6V5.8Z" />
      <path
        d="m8.9 11.6 2.1 2.1 4.1-4.3"
        className={GOLD} stroke="currentColor" strokeWidth={1.7}
      />
    </>
  ),
  paiements: (
    <>
      <rect x="3.6" y="5.4" width="16.8" height="13.2" rx="2.6" />
      <path d="M3.6 9.4h16.8M7 14.6h3.6" />
      <circle
        cx="17.2" cy="14.8" r="2.2"
        className={GOLD} stroke="currentColor" fill="currentColor" fillOpacity={GOLD_FILL}
      />
    </>
  ),
  parametres: (
    <>
      <path d="M4 7.4h2.2M11.8 7.4h8.2" />
      <path d="M4 16.6h8.9M17.6 16.6h2.4" />
      <circle
        cx="9" cy="7.4" r="2.2"
        className={GOLD} stroke="currentColor" fill="currentColor" fillOpacity={GOLD_FILL}
      />
      <circle cx="15.4" cy="16.6" r="2.2" />
    </>
  ),
  assistant: (
    <>
      <path d="M10 3.4 11.8 7.9l4.5 1.8-4.5 1.8L10 16l-1.8-4.5L3.7 9.7l4.5-1.8Z" />
      <path
        d="m17.7 13.9.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9Z"
        className={GOLD} stroke="currentColor" fill="currentColor" fillOpacity={GOLD_FILL}
      />
    </>
  ),
}

/** Company-portal nav icons: duotone line work (forest + gold), one accent per glyph. */
export function CompanyNavIcon({
  name, className, ...props
}: { name: CompanyNavIconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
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
