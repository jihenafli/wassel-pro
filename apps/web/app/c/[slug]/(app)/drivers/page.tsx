'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, Truck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/field'
import { EmptyState, ErrorNote, PageHeader, Pill, TableSkeleton } from '@/components/ui/misc'
import { Table } from '@/components/data'
import { get, post } from '@/lib/api'
import { money } from '@/lib/format'
import { useSession } from '@/lib/session'

export default function DriversPage() {
  const { can } = useSession(); const qc = useQueryClient(); const [open, setOpen] = useState(false); const [err, setErr] = useState('')
  const q = useQuery<any[]>({ queryKey: ['drivers'], queryFn: () => get('/drivers') })
  const { register, handleSubmit, reset, formState: { errors } } = useForm<any>()
  const create = useMutation({ mutationFn: (b: any) => post('/drivers', b), onSuccess: () => { toast.success('Livreur ajouté'); qc.invalidateQueries({ queryKey: ['drivers'] }); reset(); setOpen(false) }, onError: (e) => setErr((e as Error).message) })

  return (
    <>
      <PageHeader title="Livreurs" description="Votre équipe terrain, avec l’état de la caisse de chacun."
        actions={can('drivers.manage') && <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Nouveau livreur</Button>} />
      <div className="sheet overflow-hidden">
        {q.isLoading ? <TableSkeleton /> : q.error ? <div className="p-5"><ErrorNote message={(q.error as Error).message} /></div> : q.data!.length === 0 ? <EmptyState icon={Truck} title="Aucun livreur" text="Ajoutez un livreur, avec un compte pour qu’il utilise l’application mobile." /> :
          <Table head={['Livreur', 'Téléphone', 'À livrer', 'Livrés', 'Échecs', 'Caisse restante']}>
            {q.data!.map((d) => <tr key={d.id}><td className="td font-semibold">{d.firstName} {d.lastName}{d.userId && <span className="ml-2"><Pill tone="sky">compte actif</Pill></span>}</td><td className="td text-mute">{d.phone}</td><td className="td">{d.activeShipments}</td><td className="td">{d.deliveredCount}</td><td className="td">{d.failedCount}</td><td className="td font-semibold">{money(d.cashRemaining)}</td></tr>)}
          </Table>}
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title="Nouveau livreur" footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Annuler</Button><Button form="driver-form" type="submit" loading={create.isPending}>Ajouter</Button></>}>
        <form id="driver-form" onSubmit={handleSubmit((v) => { setErr(''); create.mutate(v) })} className="space-y-4" noValidate>
          {err && <ErrorNote message={err} />}
          <div className="grid gap-4 sm:grid-cols-2"><Field label="Prénom" error={errors.firstName?.message as string}>{(p) => <Input {...p} {...register('firstName', { required: 'Requis' })} />}</Field><Field label="Nom" error={errors.lastName?.message as string}>{(p) => <Input {...p} {...register('lastName', { required: 'Requis' })} />}</Field></div>
          <Field label="Téléphone" error={errors.phone?.message as string}>{(p) => <Input {...p} type="tel" {...register('phone', { required: 'Requis', minLength: { value: 8, message: 'Téléphone invalide' } })} />}</Field>
          <Field label="E-mail de connexion" optional>{(p) => <Input {...p} type="email" {...register('email')} />}</Field>
          <Field label="Mot de passe" optional hint="Avec l’e-mail, crée le compte pour l’application mobile (10 caractères min.).">{(p) => <Input {...p} type="password" autoComplete="new-password" {...register('password')} />}</Field>
        </form>
      </Dialog>
    </>
  )
}
