'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** Tableau responsive : défilement horizontal interne, la page ne défile jamais de côté. */
export function Table({ head, children, className }: { head: ReactNode[]; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLTableElement>(null)
  // Sur téléphone (voir globals.css), chaque ligne devient une carte : on recopie l'intitulé de colonne dans data-label.
  useEffect(() => {
    const table = ref.current; const body = table?.querySelector('tbody'); if (!table || !body) return
    const labels = Array.from(table.querySelectorAll('thead th')).map((h) => h.textContent?.trim() ?? '')
    const apply = () => body.querySelectorAll('tr').forEach((tr) => Array.from(tr.children).forEach((td, i) => td.setAttribute('data-label', labels[i] ?? '')))
    apply(); const mo = new MutationObserver(apply); mo.observe(body, { childList: true, subtree: true })
    return () => mo.disconnect()
  }, [head.length])
  return (
    <div className={cn('overflow-x-auto', className)}>
      <table ref={ref} className="rtable w-full min-w-[640px] border-collapse">
        <thead className="border-b border-line bg-paper/70"><tr>{head.map((h, i) => <th key={i} scope="col" className="th">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  )
}

export function Pagination({ page, totalPages, total, onPage }: { page: number; totalPages: number; total: number; onPage: (p: number) => void }) {
  if (total === 0) return null
  return (
    <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm text-mute">
      <span>{total} résultat{total > 1 ? 's' : ''}</span>
      <div className="flex items-center gap-2">
        <button disabled={page <= 1} onClick={() => onPage(page - 1)} className="rounded-lg border border-line px-3 py-1.5 font-semibold text-ink disabled:opacity-40">Précédent</button>
        <span>Page {page} / {totalPages}</span>
        <button disabled={page >= totalPages} onClick={() => onPage(page + 1)} className="rounded-lg border border-line px-3 py-1.5 font-semibold text-ink disabled:opacity-40">Suivant</button>
      </div>
    </div>
  )
}

export function Kpi({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: string; tone?: 'accent' | 'warn' | 'danger' }) {
  return (
    <div className="sheet p-5">
      <p className="text-xs font-semibold text-mute">{label}</p>
      <p className={cn('mt-2 font-display text-[28px] font-extrabold leading-none', tone === 'accent' && 'text-brand-accent', tone === 'warn' && 'text-amber-600', tone === 'danger' && 'text-rose-600')}>{value}</p>
      {hint && <p className="mt-2 text-xs text-mute">{hint}</p>}
    </div>
  )
}
