'use client'

import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { FileText, Undo2, WalletCards } from 'lucide-react'
import { parseDTToMillimes } from '@wassel/shared'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select } from '@/components/ui/field'
import { EmptyState, ErrorNote, PageHeader, Pill, Skeleton, Tabs, TableSkeleton } from '@/components/ui/misc'
import { Kpi, Table } from '@/components/data'
import { get, openPdf, post } from '@/lib/api'
import { dateTime, money } from '@/lib/format'
import { useSession } from '@/lib/session'

const KIND: Record<string, string> = { COD_COLLECTED: 'Encaissement COD', CASH_REMITTED: 'Remise de caisse', CASH_VARIANCE: 'Écart de caisse', CLIENT_PAYMENT: 'Paiement boutique', REVERSAL: 'Contre-écriture' }
const group = <T,>(rows: T[], key: (r: T) => string) => rows.reduce<Record<string, T[]>>((m, r) => ((m[key(r)] ??= []).push(r), m), {})

/** Vue boutique : uniquement son propre COD. */
function ClientView() {
  const my = useQuery<any>({ queryKey: ['my-cod'], queryFn: () => get('/finance/my-cod') })
  const st = useQuery<any[]>({ queryKey: ['settlements'], queryFn: () => get('/finance/settlements') })
  return (
    <>
      <PageHeader title="Mon COD" description="Le paiement à la livraison qui vous revient, étape par étape." />
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Kpi label="En attente" value={my.data ? money(my.data.pending) : '—'} hint="livré, mais pas encore remis par le livreur" tone="warn" />
        <Kpi label="Disponible" value={my.data ? money(my.data.available) : '—'} hint="remis à la société, à vous régler" tone="accent" />
        <Kpi label="Déjà réglé" value={my.data ? money(my.data.paid) : '—'} hint="paiements reçus" />
      </div>
      <div className="sheet overflow-hidden">
        <h2 className="border-b border-line px-5 py-4 text-lg font-bold">Mes relevés</h2>
        {st.isLoading ? <TableSkeleton rows={3} /> : st.data!.length === 0 ? <EmptyState icon={WalletCards} title="Aucun règlement pour le moment" /> :
          <Table head={['Référence', 'Date', 'Net dû', 'Payé', 'Reste', '']}>{st.data!.map((s) => <tr key={s.id}><td className="td font-semibold">{s.reference}</td><td className="td text-mute">{dateTime(s.createdAt)}</td><td className="td">{money(s.netDue)}</td><td className="td">{money(s.amountPaid)}</td><td className="td font-semibold">{money(s.remaining)}</td><td className="td text-right"><Button size="sm" variant="secondary" onClick={() => openPdf(`/finance/settlements/${s.id}/statement.pdf`)}><FileText className="h-4 w-4" />Relevé PDF</Button></td></tr>)}</Table>}
      </div>
    </>
  )
}

function StaffView() {
  const qc = useQueryClient()
  const [tab, setTab] = useState<'cash' | 'settle' | 'ledger'>('cash')
  const summary = useQuery<any>({ queryKey: ['fin-summary'], queryFn: () => get('/finance/summary') })
  const refresh = () => qc.invalidateQueries({ predicate: (q) => ['fin-summary', 'cod-collected', 'cod-remitted', 'collections', 'settlements', 'ledger', 'drivers', 'clients'].includes(q.queryKey[0] as string) })

  return (
    <>
      <PageHeader title="Caisse & règlements" description="Où est chaque dinar : chez le livreur, à la société, ou à reverser à la boutique." />
      <div className="mb-6 grid gap-4 md:grid-cols-4">
        <Kpi label="Chez les livreurs" value={summary.data ? money(summary.data.cashWithDrivers) : '—'} hint="encaissé, non remis" tone="warn" />
        <Kpi label="Remis à la société" value={summary.data ? money(summary.data.cashRemitted) : '—'} hint="remises de caisse validées" />
        <Kpi label="Frais conservés" value={summary.data ? money(summary.data.companyKept) : '—'} hint="part de la société" />
        <Kpi label="À reverser aux boutiques" value={summary.data ? money(summary.data.payableToClients) : '—'} hint="net dû non payé" tone="accent" />
      </div>
      <div className="mb-5"><Tabs value={tab} onChange={setTab} items={[{ key: 'cash', label: 'Caisse livreurs' }, { key: 'settle', label: 'Règlements boutiques' }, { key: 'ledger', label: 'Journal' }]} /></div>
      {tab === 'cash' && <CashTab onDone={refresh} />}
      {tab === 'settle' && <SettleTab onDone={refresh} />}
      {tab === 'ledger' && <LedgerTab onDone={refresh} />}
    </>
  )
}

function CashTab({ onDone }: { onDone: () => void }) {
  const tx = useQuery<any[]>({ queryKey: ['cod-collected'], queryFn: () => get('/finance/cod-transactions?status=COLLECTED') })
  const hist = useQuery<any[]>({ queryKey: ['collections'], queryFn: () => get('/finance/cash-collections') })
  const [driver, setDriver] = useState<string | null>(null); const [sel, setSel] = useState<string[]>([]); const [received, setReceived] = useState(''); const [note, setNote] = useState('')
  const byDriver = useMemo(() => group(tx.data ?? [], (t) => t.driverId), [tx.data])
  const list: any[] = driver ? byDriver[driver] ?? [] : []
  const expected = list.filter((t) => sel.includes(t.id)).reduce((s, t) => s + t.amountCollected, 0)
  const recM = parseDTToMillimes(received)
  const save = useMutation({ mutationFn: () => post('/finance/cash-collections', { driverId: driver, transactionIds: sel, receivedAmount: recM, note: note || undefined }), onSuccess: () => { toast.success('Remise de caisse validée'); setDriver(null); setSel([]); onDone() }, onError: (e) => toast.error((e as Error).message) })
  const open = (id: string) => { setDriver(id); const all = byDriver[id].map((t: any) => t.id); setSel(all); setReceived(String(byDriver[id].reduce((s: number, t: any) => s + t.amountCollected, 0) / 1000)); setNote('') }

  return (
    <div className="space-y-6">
      <div className="sheet overflow-hidden"><h2 className="border-b border-line px-5 py-4 text-lg font-bold">Caisses à relever</h2>
        {tx.isLoading ? <TableSkeleton rows={3} /> : Object.keys(byDriver).length === 0 ? <EmptyState icon={WalletCards} title="Aucune caisse en attente" text="Les encaissements COD apparaissent ici dès qu’un colis est livré." /> :
          <Table head={['Livreur', 'Colis livrés', 'Montant en caisse', '']}>{Object.entries(byDriver).map(([id, rows]) => <tr key={id}><td className="td font-semibold">{rows[0].driverName}</td><td className="td">{rows.length}</td><td className="td font-semibold">{money(rows.reduce((s, r) => s + r.amountCollected, 0))}</td><td className="td text-right"><Button size="sm" onClick={() => open(id)}>Faire la remise</Button></td></tr>)}</Table>}</div>
      <div className="sheet overflow-hidden"><h2 className="border-b border-line px-5 py-4 text-lg font-bold">Remises validées</h2>
        {hist.isLoading ? <TableSkeleton rows={3} /> : hist.data!.length === 0 ? <p className="p-6 text-sm text-mute">Aucune remise pour le moment.</p> :
          <Table head={['Référence', 'Livreur', 'Attendu', 'Reçu', 'Écart', 'Date']}>{hist.data!.map((c) => <tr key={c.id}><td className="td font-semibold">{c.reference}</td><td className="td">{c.driverName}</td><td className="td">{money(c.expectedAmount)}</td><td className="td">{money(c.receivedAmount)}</td><td className="td">{c.variance === 0 ? <Pill tone="emerald">Aucun</Pill> : <Pill tone={c.variance < 0 ? 'rose' : 'amber'}>{c.variance > 0 ? '+' : ''}{money(c.variance)}</Pill>}</td><td className="td text-mute">{dateTime(c.createdAt)}</td></tr>)}</Table>}</div>

      <Dialog open={!!driver} onClose={() => setDriver(null)} wide title="Remise de caisse" description="Une remise validée n’est plus modifiable : une erreur se corrige par contre-écriture."
        footer={<><Button variant="secondary" onClick={() => setDriver(null)}>Annuler</Button><Button loading={save.isPending} disabled={!sel.length || recM === null} onClick={() => save.mutate()}>Valider la remise</Button></>}>
        <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-xl border border-line text-sm">{list.map((t) => <li key={t.id}><label className="flex cursor-pointer items-center gap-3 px-4 py-3"><input type="checkbox" checked={sel.includes(t.id)} onChange={() => { const n = sel.includes(t.id) ? sel.filter((x) => x !== t.id) : [...sel, t.id]; setSel(n); setReceived(String(list.filter((x) => n.includes(x.id)).reduce((s, x) => s + x.amountCollected, 0) / 1000)) }} className="h-4 w-4 accent-[rgb(var(--brand-secondary-rgb))]" /><span className="flex-1 font-semibold">{t.trackingNumber}</span><span>{money(t.amountCollected)}</span></label></li>)}</ul>
        <div className="mt-5 grid gap-4 sm:grid-cols-2"><div className="rounded-xl bg-paper p-4"><p className="text-xs font-semibold text-mute">Montant attendu</p><p className="mt-1 font-display text-2xl font-extrabold">{money(expected)}</p></div>
          <Field label="Montant reçu (DT)" error={recM === null ? 'Montant invalide' : undefined}>{(p) => <Input {...p} inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value)} />}</Field></div>
        {recM !== null && recM !== expected && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Écart de <b>{money(recM - expected)}</b> : il sera enregistré dans le journal.</p>}
        <div className="mt-4"><Field label="Note" optional>{(p) => <Input {...p} value={note} onChange={(e) => setNote(e.target.value)} />}</Field></div>
      </Dialog>
    </div>
  )
}

function SettleTab({ onDone }: { onDone: () => void }) {
  const tx = useQuery<any[]>({ queryKey: ['cod-remitted'], queryFn: () => get('/finance/cod-transactions?status=REMITTED') })
  const st = useQuery<any[]>({ queryKey: ['settlements'], queryFn: () => get('/finance/settlements') })
  const byClient = useMemo(() => group((tx.data ?? []).filter((t) => t.clientId), (t) => t.clientId), [tx.data])
  const create = useMutation({ mutationFn: (v: { clientId: string; ids: string[] }) => post('/finance/settlements', { clientId: v.clientId, transactionIds: v.ids }), onSuccess: () => { toast.success('Règlement créé'); onDone() }, onError: (e) => toast.error((e as Error).message) })
  const [pay, setPay] = useState<any>(null); const [amount, setAmount] = useState(''); const [mode, setMode] = useState('CASH'); const [ref, setRef] = useState('')
  const am = parseDTToMillimes(amount)
  const paying = useMutation({ mutationFn: () => post(`/finance/settlements/${pay.id}/payments`, { amount: am, mode, reference: ref || undefined }), onSuccess: () => { toast.success('Paiement enregistré'); setPay(null); onDone() }, onError: (e) => toast.error((e as Error).message) })

  return (
    <div className="space-y-6">
      <div className="sheet overflow-hidden"><h2 className="border-b border-line px-5 py-4 text-lg font-bold">Prêt à régler</h2>
        {tx.isLoading ? <TableSkeleton rows={3} /> : Object.keys(byClient).length === 0 ? <p className="p-6 text-sm text-mute">Aucun COD remis en attente de règlement. Un règlement regroupe les colis livrés dont le livreur a remis la caisse.</p> :
          <Table head={['Boutique', 'Colis', 'Net dû', '']}>{Object.entries(byClient).map(([id, rows]) => <tr key={id}><td className="td font-semibold">{rows[0].clientName}</td><td className="td">{rows.length}</td><td className="td font-semibold">{money(rows.reduce((s, r) => s + r.netDueClient, 0))}</td><td className="td text-right"><Button size="sm" loading={create.isPending} onClick={() => create.mutate({ clientId: id, ids: rows.map((r) => r.id) })}>Créer le règlement</Button></td></tr>)}</Table>}</div>
      <div className="sheet overflow-hidden"><h2 className="border-b border-line px-5 py-4 text-lg font-bold">Règlements</h2>
        {st.isLoading ? <TableSkeleton rows={3} /> : st.data!.length === 0 ? <p className="p-6 text-sm text-mute">Aucun règlement.</p> :
          <Table head={['Référence', 'Boutique', 'Net dû', 'Payé', 'Reste', 'État', '']}>{st.data!.map((s) => <tr key={s.id}><td className="td font-semibold">{s.reference}</td><td className="td">{s.clientName}</td><td className="td">{money(s.netDue)}</td><td className="td">{money(s.amountPaid)}</td><td className="td font-semibold">{money(s.remaining)}</td><td className="td"><Pill tone={s.status === 'PAID' ? 'emerald' : s.status === 'PARTIAL' ? 'amber' : 'slate'}>{s.status === 'PAID' ? 'Payé' : s.status === 'PARTIAL' ? 'Partiel' : 'À payer'}</Pill></td>
            <td className="td whitespace-nowrap text-right"><Button size="sm" variant="ghost" onClick={() => openPdf(`/finance/settlements/${s.id}/statement.pdf`)}><FileText className="h-4 w-4" />PDF</Button>{s.remaining > 0 && <Button size="sm" variant="secondary" onClick={() => { setPay(s); setAmount(String(s.remaining / 1000)); setRef('') }}>Payer</Button>}</td></tr>)}</Table>}</div>
      <Dialog open={!!pay} onClose={() => setPay(null)} title="Paiement à la boutique" description={pay ? `${pay.reference} · reste ${money(pay.remaining)}` : ''}
        footer={<><Button variant="secondary" onClick={() => setPay(null)}>Annuler</Button><Button loading={paying.isPending} disabled={!am} onClick={() => paying.mutate()}>Enregistrer</Button></>}>
        <div className="space-y-4"><Field label="Montant (DT)" hint="Un paiement partiel est possible." error={am === null ? 'Montant invalide' : undefined}>{(p) => <Input {...p} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
          <Field label="Mode">{(p) => <Select {...p} value={mode} onChange={(e) => setMode(e.target.value)}><option value="CASH">Espèces</option><option value="TRANSFER">Virement</option></Select>}</Field>
          <Field label="Référence" optional>{(p) => <Input {...p} value={ref} onChange={(e) => setRef(e.target.value)} placeholder="N° de virement, reçu…" />}</Field></div>
      </Dialog>
    </div>
  )
}

function LedgerTab({ onDone }: { onDone: () => void }) {
  const q = useQuery<any[]>({ queryKey: ['ledger'], queryFn: () => get('/finance/ledger') })
  const [target, setTarget] = useState<any>(null); const [reason, setReason] = useState('')
  const rev = useMutation({ mutationFn: () => post(`/finance/ledger/${target.id}/reverse`, { reason }), onSuccess: () => { toast.success('Contre-écriture créée'); setTarget(null); setReason(''); onDone() }, onError: (e) => toast.error((e as Error).message) })
  return (
    <div className="sheet overflow-hidden">
      <p className="border-b border-line bg-paper/60 px-5 py-3 text-xs text-mute">Journal immuable. Document de gestion : il ne constitue pas une comptabilité légale certifiée.</p>
      {q.isLoading ? <TableSkeleton /> : q.error ? <div className="p-5"><ErrorNote message={(q.error as Error).message} /></div> : q.data!.length === 0 ? <EmptyState icon={WalletCards} title="Journal vide" /> :
        <Table head={['Date', 'Écriture', 'Montant', 'Auteur', '']}>{q.data!.map((e) => <tr key={e.id}><td className="td whitespace-nowrap text-mute">{dateTime(e.createdAt)}</td><td className="td"><p className="font-semibold">{KIND[e.kind]}</p><p className="text-xs text-mute">{e.description}</p></td><td className={`td whitespace-nowrap font-bold ${e.amount < 0 ? 'text-rose-600' : ''}`}>{e.amount > 0 ? '+' : ''}{money(e.amount)}</td><td className="td text-mute">{e.authorName}</td>
          <td className="td text-right">{e.kind === 'REVERSAL' ? <Pill>Contre-écriture</Pill> : e.reversed ? <Pill tone="amber">Contre-passée</Pill> : <Button size="sm" variant="ghost" onClick={() => setTarget(e)}><Undo2 className="h-4 w-4" />Contre-passer</Button>}</td></tr>)}</Table>}
      <Dialog open={!!target} onClose={() => setTarget(null)} title="Contre-passer l’écriture" description="L’écriture d’origine reste visible ; une écriture inverse est ajoutée."
        footer={<><Button variant="secondary" onClick={() => setTarget(null)}>Annuler</Button><Button variant="danger" disabled={reason.trim().length < 3} loading={rev.isPending} onClick={() => rev.mutate()}>Créer la contre-écriture</Button></>}>
        <p className="mb-4 rounded-lg bg-paper p-3 text-sm">{target?.description} — <b>{target && money(target.amount)}</b></p>
        <Field label="Motif">{(p) => <Input {...p} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Erreur de saisie, doublon…" />}</Field>
      </Dialog>
    </div>
  )
}

export default function FinancePage() {
  const { user, can } = useSession()
  if (!can('finance.manage')) return user.roles.includes('CLIENT') ? <ClientView /> : <Skeleton className="h-40" />
  return <StaffView />
}
