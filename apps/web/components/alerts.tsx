'use client'

import Link from 'next/link'
import { AlertTriangle, CalendarDays, CheckCircle2, Info, ShieldAlert } from 'lucide-react'
import { ALERT_SEVERITY_LABEL, type AlertItem, type AlertSeverity } from '@wassel/shared'
import { Button } from '@/components/ui/button'
import { Pill } from '@/components/ui/misc'
import { cn } from '@/lib/cn'

const SEVERITY_STYLE: Record<AlertSeverity, { icon: typeof Info; box: string; pill: 'rose' | 'amber' | 'sky' }> = {
  critical: { icon: ShieldAlert, box: 'border-rose-200 bg-rose-50', pill: 'rose' },
  warning: { icon: AlertTriangle, box: 'border-amber-200 bg-amber-50', pill: 'amber' },
  info: { icon: Info, box: 'border-sky-200 bg-sky-50', pill: 'sky' },
}

export function AlertCard({ a, onAck, base, busy }: { a: AlertItem; onAck?: () => void; base: string; busy?: boolean }) {
  const st = SEVERITY_STYLE[a.severity]
  return (
    <article className={cn('rounded-2xl border p-4 sm:p-5', st.box)}>
      <div className="flex items-start gap-3">
        <st.icon className={cn('mt-0.5 h-5 w-5 shrink-0', a.severity === 'critical' ? 'text-rose-600' : a.severity === 'warning' ? 'text-amber-600' : 'text-sky-600')} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><h3 className="font-bold leading-snug">{a.title}</h3><Pill tone={st.pill}>{ALERT_SEVERITY_LABEL[a.severity]}</Pill></div>
          <p className="mt-1.5 text-sm leading-6 text-ink/80">{a.message}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {a.driverId && <Link href={`${base}/planning`} className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-white px-3 text-sm font-semibold hover:bg-paper"><CalendarDays className="h-4 w-4" />Voir le planning</Link>}
            {a.driverId && <Link href={`${base}/fleet`} className="inline-flex h-9 items-center rounded-xl border border-line bg-white px-3 text-sm font-semibold hover:bg-paper">Voir sur la carte</Link>}
            {a.type === 'PENDING_REGISTRATIONS' && <Link href={`${base}/users`} className="inline-flex h-9 items-center rounded-xl border border-line bg-white px-3 text-sm font-semibold hover:bg-paper">Ouvrir les demandes</Link>}
            {(a.type === 'CASH_NOT_REMITTED') && <Link href={`${base}/finance`} className="inline-flex h-9 items-center rounded-xl border border-line bg-white px-3 text-sm font-semibold hover:bg-paper">Faire la remise</Link>}
            {onAck && <Button size="sm" variant="ghost" loading={busy} onClick={onAck}><CheckCircle2 className="h-4 w-4" />Marquer comme traitée</Button>}
          </div>
        </div>
      </div>
    </article>
  )
}

