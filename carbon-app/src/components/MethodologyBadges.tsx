import { ScrollText } from 'lucide-react'
import { cn } from '@/lib/utils'

export const METHODOLOGY_STANDARDS = [
  { short: 'ISO 14064', name: 'ISO 14064', text: 'Spécification et lignes directrices pour la quantification et la déclaration des émissions de GES.' },
  { short: 'ISO 14069', name: 'ISO 14069', text: 'Lignes directrices pour l’application de l’ISO 14064-1 — catégories d’émissions.' },
  { short: 'GHG Protocol', name: 'GHG Protocol', text: 'Corporate Standard — scopes 1, 2 et 3, catégories 1 à 15 du protocole.' },
  { short: 'Bilan Carbone®', name: 'Bilan Carbone®', text: 'Méthode de l’ADEME — Base Carbone, facteurs d’émission France et Europe.' },
] as const

const LABEL = `Méthodologie · Normes et standards de référence : ${METHODOLOGY_STANDARDS.map(s => s.name).join(', ')}`

const THEMES = {
  forest: {
    card: 'border-gold-400/15 bg-white/[0.035]',
    label: 'text-gold-300/90',
    sub: 'text-forest-200/60',
    chip: 'border-gold-400/20 bg-gold-400/[0.06] text-forest-200/85',
  },
  gray: {
    card: 'border-gray-700/80 bg-gray-800/40',
    label: 'text-gray-400',
    sub: 'text-gray-500',
    chip: 'border-gray-700 bg-gray-800 text-gray-300',
  },
} as const

const railLabel = (short: string) => (short === 'Bilan Carbone®' ? 'Bilan C.' : short)

/** Methodology badges shown just above Déconnexion in every portal sidebar. */
export default function MethodologyBadges({
  open, theme = 'forest', className,
}: {
  open: boolean
  theme?: keyof typeof THEMES
  className?: string
}) {
  const t = THEMES[theme]

  if (!open) {
    return (
      <div role="note" aria-label={LABEL} title={LABEL} className={cn('flex flex-col gap-1', className)}>
        {METHODOLOGY_STANDARDS.map(s => (
          <span
            key={s.short}
            title={`${s.name} — ${s.text}`}
            className={cn('block cursor-help rounded-md border px-1 py-[2px] text-center text-[8px] font-semibold leading-[11px]', t.chip)}
          >
            {railLabel(s.short)}
          </span>
        ))}
      </div>
    )
  }

  return (
    <div className={cn('shrink-0 rounded-2xl border px-2.5 py-2', t.card, className)}>
      <p className={cn('flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.16em]', t.label)}>
        <ScrollText className="size-3 flex-shrink-0" strokeWidth={1.9} />
        Méthodologie
      </p>
      <p className={cn('mt-0.5 text-[10px] font-medium leading-snug', t.sub)}>
        Normes et standards de référence
      </p>
      <ul className="mt-1.5 flex flex-wrap gap-1" aria-hidden>
        {METHODOLOGY_STANDARDS.map(s => (
          <li key={s.short}>
            <span
              title={`${s.name} — ${s.text}`}
              className={cn('inline-flex cursor-help items-center rounded-full border px-1.5 py-0.5 text-[9.5px] font-semibold leading-[14px] tracking-[0.01em]', t.chip)}
            >
              {s.short}
            </span>
          </li>
        ))}
      </ul>
      <ul className="sr-only">
        {METHODOLOGY_STANDARDS.map(s => (
          <li key={s.short}>{s.name} : {s.text}</li>
        ))}
      </ul>
    </div>
  )
}
