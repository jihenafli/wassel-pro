'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/cn'

interface Props { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; footer?: ReactNode; side?: boolean; wide?: boolean }

/** Boîte de dialogue (ou panneau latéral) accessible : Échap pour fermer, focus renvoyé à l'ouverture, défilement bloqué. */
export function Dialog({ open, onClose, title, description, children, footer, side, wide }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    ref.current?.focus()
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; previous?.focus() }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex" role="presentation">
      <div className="absolute inset-0 bg-ink/45 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
        className={cn('relative z-10 flex max-h-full flex-col bg-white shadow-pop outline-none',
          side ? 'ml-auto h-full w-full max-w-xl animate-slide' : cn('mt-auto max-h-[92%] w-full animate-rise rounded-t-3xl sm:m-auto sm:w-[calc(100%-2rem)] sm:rounded-2xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'))}>
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6 sm:py-5">
          <div><h2 className="text-lg font-bold">{title}</h2>{description && <p className="mt-1 text-sm text-mute">{description}</p>}</div>
          <button onClick={onClose} aria-label="Fermer" className="-mr-2 rounded-lg p-2 text-mute hover:bg-paper hover:text-ink"><X className="h-5 w-5" /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-line bg-paper/60 px-5 py-4 sm:px-6" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>{footer}</footer>}
      </div>
    </div>
  )
}
