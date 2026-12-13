'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, Store } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/field'
import { EmptyState, ErrorNote, PageHeader, TableSkeleton } from '@/components/ui/misc'
import { Table } from '@/components/data'
import { get, post } from '@/lib/api'
import { money } from '@/lib/format'
import { useSession } from '@/lib/session'

export default function ClientsPage() {
  const { can } = useSession(); const qc = useQueryClient(); const [open, setOpen] = useState(false); const [err, setErr] = useState('')
  const q = useQuery<any[]>({ queryKey: ['clients'], queryFn: () => get('/clients') })
  const { register, handleSubmit, reset, formState: { errors } } = useForm<any>()
  const create = useMutation({ mutationFn: (b: any) => post('/clients', b), onSuccess: () => { toast.success('Boutique ajoutée'); qc.invalidateQueries({ queryKey: ['clients'] }); reset(); setOpen(false) }, onError: (e) => setErr((e as Error).message) })
  const submit = handleSubmit((v) => { setErr(''); create.mutate(v) })

  return (
    <>
      <PageHeader title="Boutiques" description="Vos clients expéditeurs et leur COD."
        actions={can('clients.manage') && <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Nouvelle boutique</Button>} />
      <div className="sheet overflow-hidden">
        {q.isLoading ? <TableSkeleton /> : q.error ? <div className="p-5"><ErrorNote message={(q.error as Error).message} /></div> : q.data!.length === 0 ? <EmptyState icon={Store} title="Aucune boutique" text="Ajoutez une boutique pour lui rattacher ses colis et suivre son COD." /> :
          <Table head={['Boutique', 'Contact', 'Colis', 'COD en attente', 'COD à régler', 'Déjà réglé']}>
            {q.data!.map((c) => <tr key={c.id}><td className="td font-semibold">{c.name}<p className="text-xs font-normal text-mute">{c.city ?? ''}</p></td><td className="td text-mute">{c.phone ?? '—'}<p className="text-xs">{c.email}</p></td><td className="td">{c.shipmentsCount}</td><td className="td">{money(c.codPending)}</td><td className="td font-semibold text-brand-accent">{money(c.codAvailable)}</td><td className="td text-mute">{money(c.codPaid)}</td></tr>)}
          </Table>}
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title="Nouvelle boutique" footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Annuler</Button><Button form="client-form" type="submit" loading={create.isPending}>Ajouter</Button></>}>
        <form id="client-form" onSubmit={submit} className="space-y-4" noValidate>
          {err && <ErrorNote message={err} />}
          <Field label="Nom" error={errors.name?.message as string}>{(p) => <Input {...p} {...register('name', { required: 'Nom requis' })} />}</Field>
          <div className="grid gap-4 sm:grid-cols-2"><Field label="Téléphone" optional>{(p) => <Input {...p} type="tel" {...register('phone')} />}</Field><Field label="Ville" optional>{(p) => <Input {...p} {...register('city')} />}</Field></div>
          <Field label="E-mail" optional>{(p) => <Input {...p} type="email" {...register('email')} />}</Field>
          <Field label="Mot de passe d’accès boutique" optional hint="Avec l’e-mail ci-dessus, crée un compte pour que la boutique suive ses colis (10 caractères min.).">{(p) => <Input {...p} type="password" autoComplete="new-password" {...register('password')} />}</Field>
        </form>
      </Dialog>
    </>
  )
}
