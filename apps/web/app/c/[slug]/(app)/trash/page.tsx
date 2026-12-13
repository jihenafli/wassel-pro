'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { RotateCcw, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorNote, PageHeader, Pill, TableSkeleton } from '@/components/ui/misc'
import { Table } from '@/components/data'
import { get, post } from '@/lib/api'
import { dateTime } from '@/lib/format'

const KIND: Record<string, string> = { shipments: 'Colis', clients: 'Boutique', drivers: 'Livreur' }

export default function TrashPage() {
  const qc = useQueryClient()
  const q = useQuery<any[]>({ queryKey: ['trash'], queryFn: () => get('/trash') })
  const restore = useMutation({ mutationFn: (r: any) => post(`/trash/${r.entity}/${r.id}/restore`), onSuccess: () => { toast.success('Élément restauré'); qc.invalidateQueries() }, onError: (e) => toast.error((e as Error).message) })
  return (
    <>
      <PageHeader title="Corbeille" description="Les éléments supprimés sont conservés : leurs écritures financières et leur historique ne sont jamais détruits." />
      <div className="sheet overflow-hidden">
        {q.isLoading ? <TableSkeleton /> : q.error ? <div className="p-5"><ErrorNote message={(q.error as Error).message} /></div> : q.data!.length === 0 ? <EmptyState icon={Trash2} title="La corbeille est vide" /> :
          <Table head={['Type', 'Élément', 'Supprimé le', 'Par', '']}>
            {q.data!.map((r) => <tr key={r.id}><td className="td"><Pill>{KIND[r.entity]}</Pill></td><td className="td font-semibold">{r.label}</td><td className="td text-mute">{dateTime(r.deletedAt)}</td><td className="td text-mute">{r.deletedByName || '—'}</td><td className="td text-right"><Button size="sm" variant="secondary" loading={restore.isPending && restore.variables?.id === r.id} onClick={() => restore.mutate(r)}><RotateCcw className="h-4 w-4" />Restaurer</Button></td></tr>)}
          </Table>}
      </div>
    </>
  )
}
