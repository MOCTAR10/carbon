import * as React from 'react'
import { cn } from '@/lib/utils'

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-2xl border border-ivory-300/80 bg-white shadow-soft', className)}
      {...props}
    />
  )
}

export function CardHeader({
  title, eyebrow, action, className,
}: { title: React.ReactNode; eyebrow?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-x-4 gap-y-2 px-4 pb-4 pt-5 sm:px-6', className)}>
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-600">{eyebrow}</p>}
        <h2 className="break-words font-display text-lg font-medium text-forest-900">{title}</h2>
      </div>
      {action}
    </div>
  )
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-4 pb-5 sm:px-6 sm:pb-6', className)} {...props} />
}
