'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Check, Plus, Truck, Store, X } from 'lucide-react'
import { ROLE_LABELS, type RoleKey } from '@wassel/shared'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select } from '@/components/ui/field'
import { ErrorNote, PageHeader, Pill, TableSkeleton } from '@/components/ui/misc'
import { Table } from '@/components/data'
import { get, patch, post } from '@/lib/api'
import { dateTime, fullName } from '@/lib/format'
import { cn } from '@/lib/cn'
import { useSession } from '@/lib/session'

export default function UsersPage() {
  const { can, user } = useSession(); const qc = useQueryClient(); const [open, setOpen] = useState(false); const [err, setErr] = useState('')
  const q = useQuery<any[]>({ queryKey: ['users'], queryFn: () => get('/users') })
  const { register, handleSubmit, reset, formState: { errors } } = useForm<any>({ defaultValues: { role: 'DISPATCHER' } })
  const create = useMutation({ mutationFn: (b: any) => post('/users', b), onSuccess: () => { toast.success('Utilisateur créé'); qc.invalidateQueries({ queryKey: ['users'] }); reset(); setOpen(false) }, onError: (e) => setErr((e as Error).message) })
  const pending = useQuery<any[]>({ queryKey: ['users-pending'], queryFn: () => get('/users/pending'), enabled: can('users.manage') })
  const decide = useMutation({ mutationFn: (v: { id: string; approve: boolean }) => post(`/users/${v.id}/${v.approve ? 'approve' : 'reject'}`), onSuccess: (_d, v) => { toast.success(v.approve ? 'Compte approuvé' : 'Demande refusée'); qc.invalidateQueries({ queryKey: ['users-pending'] }); qc.invalidateQueries({ queryKey: ['drivers'] }); qc.invalidateQueries({ queryKey: ['clients'] }); qc.invalidateQueries({ queryKey: ['alerts-count'] }) }, onError: (e) => toast.error((e as Error).message) })
  const toggle = useMutation({ mutationFn: (v: { id: string; isActive: boolean }) => patch(`/users/${v.id}/active`, { isActive: v.isActive }), onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }), onError: (e) => toast.error((e as Error).message) })

  return (
    <>
      <PageHeader title="Utilisateurs" description="Les comptes de votre équipe de gestion." actions={can('users.manage') && <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Nouvel utilisateur</Button>} />
      {pending.data && pending.data.length > 0 && (
        <section className="sheet mb-6 overflow-hidden border-amber-300" aria-label="Demandes d’inscription">
          <h2 className="flex items-center gap-2 border-b border-line bg-amber-50 px-5 py-3.5 text-base font-bold text-amber-900">Demandes d’inscription à valider<span className="rounded-full bg-amber-500 px-2 text-xs text-white">{pending.data.length}</span></h2>
          <ul className="divide-y divide-line">{pending.data.map((r) => {
            const driver = r.role === 'DRIVER'
            return (
              <li key={r.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-xl', driver ? 'bg-sky-50 text-sky-700' : 'bg-emerald-50 text-emerald-700')}>{driver ? <Truck className="h-5 w-5" /> : <Store className="h-5 w-5" />}</span>
                <div className="min-w-0 flex-1"><p className="font-bold">{driver ? fullName(r.firstName, r.lastName) : r.shopName}<span className="ml-2 align-middle"><Pill tone={driver ? 'sky' : 'emerald'}>{driver ? 'Livreur' : 'Boutique'}</Pill></span></p>
                  <p className="break-words text-sm text-mute">{r.email} · {r.phone ?? '—'}{r.shopCity ? ` · ${r.shopCity}` : ''} · demandé le {dateTime(r.createdAt)}</p></div>
                <div className="flex gap-2"><Button size="sm" loading={decide.isPending && decide.variables?.id === r.id && decide.variables.approve} onClick={() => decide.mutate({ id: r.id, approve: true })}><Check className="h-4 w-4" />Approuver</Button>
                  <Button size="sm" variant="secondary" onClick={() => confirm('Refuser cette demande ?') && decide.mutate({ id: r.id, approve: false })}><X className="h-4 w-4" />Refuser</Button></div>
              </li>)
          })}</ul>
        </section>)}
      <div className="sheet overflow-hidden">
        {q.isLoading ? <TableSkeleton /> : q.error ? <div className="p-5"><ErrorNote message={(q.error as Error).message} /></div> :
          <Table head={['Utilisateur', 'Rôle', 'Dernière connexion', 'État', '']}>
            {q.data!.map((u) => <tr key={u.id}><td className="td font-semibold">{fullName(u.firstName, u.lastName)}<p className="text-xs font-normal text-mute">{u.email}</p></td><td className="td">{u.roles.map((r: RoleKey) => ROLE_LABELS[r] ?? r).join(', ')}</td><td className="td text-mute">{dateTime(u.lastLoginAt)}</td><td className="td"><Pill tone={u.isActive ? 'emerald' : 'slate'}>{u.isActive ? 'Actif' : 'Désactivé'}</Pill></td>
              <td className="td text-right">{can('users.manage') && u.id !== user.id && <Button size="sm" variant="ghost" onClick={() => toggle.mutate({ id: u.id, isActive: !u.isActive })}>{u.isActive ? 'Désactiver' : 'Réactiver'}</Button>}</td></tr>)}
          </Table>}
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title="Nouvel utilisateur" footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Annuler</Button><Button form="user-form" type="submit" loading={create.isPending}>Créer</Button></>}>
        <form id="user-form" onSubmit={handleSubmit((v) => { setErr(''); create.mutate(v) })} className="space-y-4" noValidate>
          {err && <ErrorNote message={err} />}
          <div className="grid gap-4 sm:grid-cols-2"><Field label="Prénom" error={errors.firstName?.message as string}>{(p) => <Input {...p} {...register('firstName', { required: 'Requis' })} />}</Field><Field label="Nom" error={errors.lastName?.message as string}>{(p) => <Input {...p} {...register('lastName', { required: 'Requis' })} />}</Field></div>
          <Field label="E-mail" error={errors.email?.message as string}>{(p) => <Input {...p} type="email" {...register('email', { required: 'Requis' })} />}</Field>
          <Field label="Rôle">{(p) => <Select {...p} {...register('role')}><option value="DISPATCHER">Dispatcher</option><option value="FINANCE">Finance</option><option value="COMPANY_ADMIN">Administrateur</option></Select>}</Field>
          <Field label="Mot de passe initial" hint="10 caractères minimum" error={errors.password?.message as string}>{(p) => <Input {...p} type="password" autoComplete="new-password" {...register('password', { required: 'Requis', minLength: { value: 10, message: '10 caractères minimum' } })} />}</Field>
        </form>
      </Dialog>
    </>
  )
}
