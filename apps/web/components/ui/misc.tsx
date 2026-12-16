import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { AlertCircle } from 'lucide-react'
import { cn } from '@/lib/cn'
import { STATUS_TONE, statusLabel } from '@/lib/format'

export function StatusBadge({ status, className }: { status?: string; className?: string }) {
  const tone = STATUS_TONE[status ?? ''] ?? STATUS_TONE.CREATED
  return <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold', tone.chip, className)}><span className={cn('h-1.5 w-1.5 rounded-full', tone.dot)} />{statusLabel(status)}</span>
}

export function Pill({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'emerald' | 'amber' | 'rose' | 'sky' }) {
  const t = { slate: 'bg-slate-100 text-slate-700', emerald: 'bg-emerald-50 text-emerald-800', amber: 'bg-amber-50 text-amber-800', rose: 'bg-rose-50 text-rose-800', sky: 'bg-sky-50 text-sky-800' }[tone]
  return <span className={cn('inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold', t)}>{children}</span>
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div><h1 className="text-[28px] font-extrabold leading-tight sm:text-[32px]">{title}</h1>{description && <p className="mt-1.5 max-w-2xl text-sm text-mute">{description}</p>}</div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-accent/12 text-brand-accent"><Icon className="h-6 w-6" /></span>
      <h3 className="mt-4 text-base font-bold">{title}</h3>
      {text && <p className="mt-1.5 max-w-sm text-sm text-mute">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span className="flex-1">{message}</span>
      {onRetry && <button onClick={onRetry} className="font-semibold underline underline-offset-2">Réessayer</button>}
    </div>
  )
}

export const Skeleton = ({ className }: { className?: string }) => <div className={cn('animate-pulse rounded-lg bg-ink/[.07]', className)} />

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return <div className="space-y-3 p-5">{Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { key: T; label: string; count?: number }[] }) {
  return (
    <div role="tablist" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1">
      {items.map((it) => (
        <button key={it.key} role="tab" aria-selected={value === it.key} onClick={() => onChange(it.key)}
          className={cn('whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-semibold transition', value === it.key ? 'bg-brand text-white' : 'text-mute hover:text-ink')}>
          {it.label}{it.count !== undefined && <span className={cn('ml-2 rounded-full px-1.5 text-xs', value === it.key ? 'bg-white/20' : 'bg-paper')}>{it.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Logo({ light, size = 36, iconOnly }: { light?: boolean; size?: number; iconOnly?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden><rect width="40" height="40" rx="11" className={light ? 'fill-white/10' : 'fill-brand'} />
        <path d="M9 14l6 17 5-11 5 11 6-17" fill="none" stroke="rgb(var(--brand-secondary-rgb))" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span className={cn('font-display text-[17px] font-extrabold tracking-tight', light ? 'text-white' : 'text-ink', iconOnly && 'sr-only')}>WASSEL<span className="text-brand-accent"> PRO</span></span>
    </span>
  )
}
