'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Boxes, FileText, Plus, Search, Upload } from 'lucide-react'
import { FAILURE_REASONS, SHIPMENT_STATUSES, SHIPMENT_STATUS_LABELS } from '@wassel/shared'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorNote, PageHeader, StatusBadge, TableSkeleton, Tabs } from '@/components/ui/misc'
import { Select } from '@/components/ui/field'
import { Pagination, Table } from '@/components/data'
import { ShipmentFormDialog } from '@/components/shipments/shipment-form'
import { ShipmentDrawer } from '@/components/shipments/shipment-drawer'
import { ImportDialog } from '@/components/shipments/import-dialog'
import { get, openPdfPost, post } from '@/lib/api'
import { dateOnly, money } from '@/lib/format'
import { useSession } from '@/lib/session'

const VIEWS = { all: '', progress: 'CREATED,PICKED_UP,AT_WAREHOUSE,OUT_FOR_DELIVERY', delivered: 'DELIVERED', failed: 'DELIVERY_FAILED', closed: 'RETURNED,CANCELLED' } as const
type View = keyof typeof VIEWS

export default function ShipmentsPage() { return <Suspense><ShipmentsInner /></Suspense> }

function ShipmentsInner() {
  const { can } = useSession(); const qc = useQueryClient()
  const [page, setPage] = useState(1); const [search, setSearch] = useState(''); const [debounced, setDebounced] = useState('')
  const [status, setStatus] = useState(''); const initial = useSearchParams().get('view'); const [view, setView] = useState<View>(initial && initial in VIEWS ? (initial as View) : 'all'); const [unassigned, setUnassigned] = useState(false)
  const [selected, setSelected] = useState<string[]>([]); const [open, setOpen] = useState<string | null>(null)
  const [creating, setCreating] = useState(false); const [importing, setImporting] = useState(false); const [driver, setDriver] = useState('')
  useEffect(() => { const t = setTimeout(() => { setDebounced(search); setPage(1) }, 300); return () => clearTimeout(t) }, [search])

  const qs = new URLSearchParams({ page: String(page), pageSize: '20', ...(debounced && { search: debounced }), ...((status || VIEWS[view]) && { status: status || VIEWS[view] }), ...(unassigned && { unassigned: '1' }) }).toString()
  const q = useQuery<any>({ queryKey: ['shipments', qs], queryFn: () => get(`/shipments?${qs}`), placeholderData: (p: any) => p })
  const drivers = useQuery<any[]>({ queryKey: ['drivers'], queryFn: () => get('/drivers'), enabled: can('shipments.assign') })
  const rows: any[] = q.data?.data ?? []
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const allOnPage = rows.length > 0 && rows.every((r) => selected.includes(r.id))

  async function bulkAssign() {
    try { await post('/shipments/bulk-assign', { shipmentIds: selected, driverId: driver }); toast.success(`${selected.length} colis affecté(s)`); setSelected([]); setDriver(''); qc.invalidateQueries({ queryKey: ['shipments'] }) } catch (e) { toast.error((e as Error).message) }
  }

  return (
    <>
      <PageHeader title="Colis" description="Créez, affectez et suivez chaque colis jusqu’à la livraison."
        actions={<>{can('shipments.create') && <><Button variant="secondary" onClick={() => setImporting(true)}><Upload className="h-4 w-4" />Importer CSV</Button><Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" />Nouveau colis</Button></>}</>} />

      <div className="sheet overflow-hidden">
        <div className="overflow-x-auto border-b border-line px-4 pt-4"><Tabs value={view} onChange={(v) => { setView(v); setStatus(''); setPage(1) }} items={[{ key: 'all', label: 'Tous' }, { key: 'progress', label: 'En cours' }, { key: 'delivered', label: 'Livrés' }, { key: 'failed', label: 'Échecs' }, { key: 'closed', label: 'Retours / annulés' }]} /></div>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1"><Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-mute" /><input value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Rechercher" placeholder="Suivi, destinataire, téléphone, adresse…" className="field-input pl-10" /></div>
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} aria-label="Statut" className="sm:w-52"><option value="">Tous les statuts</option>{SHIPMENT_STATUSES.map((s) => <option key={s} value={s}>{SHIPMENT_STATUS_LABELS[s]}</option>)}</Select>
          {can('shipments.assign') && <label className="flex items-center gap-2 whitespace-nowrap text-sm font-semibold"><input type="checkbox" checked={unassigned} onChange={(e) => { setUnassigned(e.target.checked); setPage(1) }} className="h-4 w-4 accent-[rgb(var(--brand-secondary-rgb))]" />Non affectés</label>}
        </div>

        {selected.length > 0 && <div className="flex flex-wrap items-center gap-3 border-b border-line bg-brand-accent/10 px-4 py-3 text-sm">
          <b>{selected.length} sélectionné(s)</b>
          <Button size="sm" variant="secondary" onClick={() => openPdfPost('/labels/shipments/pdf', { ids: selected }).catch((e) => toast.error(e.message))}><FileText className="h-4 w-4" />Imprimer les étiquettes</Button>
          {can('shipments.assign') && <><Select value={driver} onChange={(e) => setDriver(e.target.value)} className="!h-9 w-52" aria-label="Livreur"><option value="">Affecter à…</option>{drivers.data?.map((d) => <option key={d.id} value={d.id}>{d.firstName} {d.lastName}</option>)}</Select><Button size="sm" disabled={!driver} onClick={bulkAssign}>Affecter</Button></>}
          <button className="ml-auto font-semibold text-mute hover:text-ink" onClick={() => setSelected([])}>Effacer</button></div>}

        {q.isLoading ? <TableSkeleton /> : q.error ? <div className="p-5"><ErrorNote message={(q.error as Error).message} onRetry={() => q.refetch()} /></div> : rows.length === 0 ? (
          <EmptyState icon={Boxes} title={debounced || status ? 'Aucun résultat' : 'Aucun colis pour le moment'} text={debounced || status ? 'Modifiez vos filtres pour élargir la recherche.' : 'Créez votre premier colis ou importez un fichier CSV.'} action={can('shipments.create') && !debounced && !status ? <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" />Nouveau colis</Button> : undefined} />
        ) : <>
          <Table head={[<input key="a" type="checkbox" aria-label="Tout sélectionner" checked={allOnPage} onChange={() => setSelected(allOnPage ? [] : rows.map((r) => r.id))} className="h-4 w-4 accent-[rgb(var(--brand-secondary-rgb))]" />, 'Suivi', 'Destinataire', 'Statut', ...(can('clients.read') ? ['Livreur'] : []), 'COD', 'Créé le']}>
            {rows.map((r) => (
              <tr key={r.id} className="cursor-pointer transition hover:bg-paper/70" onClick={() => setOpen(r.id)}>
                <td className="td w-10" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Sélectionner ${r.trackingNumber}`} checked={selected.includes(r.id)} onChange={() => toggle(r.id)} className="h-4 w-4 accent-[rgb(var(--brand-secondary-rgb))]" /></td>
                <td className="td"><button className="whitespace-nowrap text-left font-bold tracking-wide hover:text-brand-accent" onClick={() => setOpen(r.id)}>{r.trackingNumber}</button><p className="text-xs text-mute">{r.clientName ?? 'Sans boutique'}</p></td>
                <td className="td"><p className="font-semibold">{r.recipientName}</p><p className="text-xs text-mute">{r.governorate}</p></td>
                <td className="td"><StatusBadge status={r.status} />{r.status === 'DELIVERY_FAILED' && r.lastFailureReason && <p className="mt-1.5 max-w-[220px] text-xs text-rose-700"><b>{FAILURE_REASONS.find((f) => f.key === r.lastFailureReason)?.label ?? r.lastFailureReason}</b>{r.lastFailureNote ? ` — ${r.lastFailureNote}` : ''}</p>}</td>
                {can('clients.read') && <td className="td text-mute">{r.driverName ?? '—'}</td>}
                <td className="td whitespace-nowrap font-semibold">{r.codAmount ? money(r.codAmount) : '—'}</td>
                <td className="td whitespace-nowrap text-mute">{dateOnly(r.createdAt)}</td>
              </tr>))}
          </Table>
          <Pagination page={q.data.page} totalPages={q.data.totalPages} total={q.data.total} onPage={setPage} />
        </>}
      </div>

      <ShipmentFormDialog open={creating} onClose={() => setCreating(false)} />
      <ImportDialog open={importing} onClose={() => setImporting(false)} />
      <ShipmentDrawer id={open} onClose={() => setOpen(null)} />
    </>
  )
}
