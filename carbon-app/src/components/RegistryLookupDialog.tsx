'use client'

import { useState } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { ArrowUpRight, SearchCheck, ShieldCheck, X } from 'lucide-react'
import RegistrySearch from '@/components/RegistrySearch'

/** Public company lookup / add-request dialog on the login page. */
export default function RegistryLookupDialog() {
  const [open, setOpen] = useState(false)

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger asChild>
        <button
          type="button"
          className="group relative flex w-full items-center gap-2 overflow-hidden rounded-2xl border border-forest-200/70 bg-gradient-to-br from-white via-ivory-50 to-forest-50/70 px-3.5 py-4 text-left shadow-soft ring-1 ring-inset ring-white/80 transition-all duration-300 hover:-translate-y-0.5 hover:border-gold-400/60 hover:shadow-lifted sm:gap-3.5 sm:px-5 sm:py-[18px]"
        >
          <span className="relative flex size-10 flex-shrink-0 items-center justify-center rounded-xl bg-forest-900 text-gold-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ring-1 ring-gold-400/30">
            <SearchCheck className="size-5" strokeWidth={1.8} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 font-display text-[17px] leading-tight text-forest-900 sm:text-[19px]">
              <span>Trouver mon entreprise</span>
            </span>
            <span className="mt-1 flex items-center gap-1.5 text-[12px] text-ink-500">
              <ShieldCheck className="size-3.5 text-forest-600" strokeWidth={2} />
              Annuaire des entreprises enregistrées
            </span>
          </span>
          <ArrowUpRight className="size-4 flex-shrink-0 text-forest-600 transition group-hover:text-gold-600" />
        </button>
      </DialogPrimitive.Trigger>

      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-forest-950/45 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[92dvh] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[26px] border border-white/80 bg-white shadow-lifted outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <div className="flex items-start justify-between gap-4 border-b border-ivory-200 px-5 py-4 sm:px-7">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-600">Annuaire RT-GES</p>
              <DialogPrimitive.Title className="mt-1 font-display text-2xl text-forest-900">Rechercher une entreprise</DialogPrimitive.Title>
              <DialogPrimitive.Description className="mt-1 text-sm text-ink-500">
                Vérifiez si votre entreprise est déjà enregistrée dans l’annuaire.
              </DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close className="rounded-xl p-2 text-ink-400 transition hover:bg-ivory-100 hover:text-forest-800" aria-label="Fermer">
              <X className="size-5" />
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto bg-ivory-50/40 px-4 py-4 sm:px-7 sm:py-6">
            <RegistrySearch compact />
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

