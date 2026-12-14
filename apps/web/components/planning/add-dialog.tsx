'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { PackageSearch } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { EmptyState, StatusBadge } from '@/components/ui/misc'
import { get, post } from '@/lib/api'
import { longDate } from '@/components/calendar'

/** Fenêtre ouverte par le bouton « + » : liste les colis du livreur pas encore planifiés. */
export function AddToPlanDialog({ open, onClose, date, driverId }: { open: boolean; onClose: () => void; date: string; driverId?: string }) {
  const qc = useQueryClient(); const [sel, setSel] = useState<string[]>([])
  const q = useQuery<any[]>({ queryKey: ['plan-available', driverId ?? 'me'], queryFn: () => get(`/planning/available${driverId ? `?driverId=${driverId}` : ''}`), enabled: open })
  const add = useMutation({
    mutationFn: () => post('/planning', { shipmentIds: sel, date, driverId }),
    onSuccess: () => { toast.success(`${sel.length} colis ajouté${sel.length > 1 ? 's' : ''} au planning`); setSel([]); qc.invalidateQueries({ predicate: (x) => String(x.queryKey[0]).startsWith('plan') }); onClose() },
    onError: (e) => toast.error((e as Error).message),
  })
  const rows = q.data ?? []
  return (
    <Dialog open={open} onClose={onClose} title="Ajouter au planning" description={`Pour le ${longDate(date)}`}
      footer={<><Button variant="secondary" onClick={onClose}>Annuler</Button><Button disabled={!sel.length} loading={add.isPending} onClick={() => add.mutate()}>Ajouter {sel.length || ''} colis</Button></>}>
      {!q.isLoading && rows.length === 0 ? <EmptyState icon={PackageSearch} title="Aucun colis à planifier" text="Tous les colis affectés sont déjà planifiés, ou aucun colis n’est affecté à ce livreur." /> : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {rows.map((s) => (
            <li key={s.id}><label className="flex cursor-pointer items-start gap-3 px-4 py-3.5">
              <input type="checkbox" checked={sel.includes(s.id)} onChange={() => setSel((c) => (c.includes(s.id) ? c.filter((x) => x !== s.id) : [...c, s.id]))} className="mt-1 h-4 w-4 accent-[rgb(var(--brand-secondary-rgb))]" />
              <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><b className="truncate">{s.recipientName}</b><StatusBadge status={s.status} /></span>
                <span className="block text-xs font-semibold tracking-wide text-mute">{s.trackingNumber}</span><span className="block text-sm text-mute">{[s.delegation, s.governorate].filter(Boolean).join(', ')}</span></span>
            </label></li>))}
        </ul>)}
    </Dialog>
  )
}
