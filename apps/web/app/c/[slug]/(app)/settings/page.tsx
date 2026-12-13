'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'
import { ErrorNote, PageHeader } from '@/components/ui/misc'
import { get, patch, post } from '@/lib/api'
import { applyBranding, useSession } from '@/lib/session'

export default function SettingsPage() {
  const { can, user } = useSession(); const qc = useQueryClient(); const canEdit = can('company.manage')
  const company = useQuery<any>({ queryKey: ['company'], queryFn: () => get('/companies/me'), enabled: canEdit })
  const b = useForm<any>({ values: company.data ? { name: company.data.name, phone: company.data.phone ?? '', email: company.data.email ?? '', address: company.data.address ?? '', city: company.data.city ?? '', primaryColor: company.data.primaryColor, secondaryColor: company.data.secondaryColor } : undefined })
  const pw = useForm<any>(); const [pwErr, setPwErr] = useState('')
  const [p1, p2] = [b.watch('primaryColor'), b.watch('secondaryColor')]
  const save = useMutation({ mutationFn: (v: any) => patch('/companies/me', v), onSuccess: (_d, v) => { applyBranding(v.primaryColor, v.secondaryColor); toast.success('Paramètres enregistrés'); qc.invalidateQueries({ queryKey: ['me'] }); qc.invalidateQueries({ queryKey: ['company'] }) }, onError: (e) => toast.error((e as Error).message) })
  const change = useMutation({ mutationFn: (v: any) => post('/auth/change-password', v), onSuccess: () => { toast.success('Mot de passe modifié'); pw.reset() }, onError: (e) => setPwErr((e as Error).message) })

  return (
    <>
      <PageHeader title="Paramètres" description="Identité visuelle de votre société et sécurité de votre compte." />
      <div className="grid gap-6 lg:grid-cols-2">
        {canEdit && <form onSubmit={b.handleSubmit((v) => save.mutate(v))} className="sheet space-y-4 p-6" noValidate>
          <h2 className="text-lg font-bold">Société et marque</h2>
          <Field label="Nom de la société">{(p) => <Input {...p} {...b.register('name')} />}</Field>
          <div className="grid gap-4 sm:grid-cols-2"><Field label="Téléphone" optional>{(p) => <Input {...p} {...b.register('phone')} />}</Field><Field label="E-mail de contact" optional>{(p) => <Input {...p} type="email" {...b.register('email')} />}</Field></div>
          <div className="grid gap-4 sm:grid-cols-2"><Field label="Adresse" optional>{(p) => <Input {...p} {...b.register('address')} />}</Field><Field label="Ville" optional>{(p) => <Input {...p} {...b.register('city')} />}</Field></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Couleur principale">{(p) => <div className="flex gap-2"><input type="color" aria-label="Choisir la couleur principale" value={p1 ?? '#101d35'} onChange={(e) => b.setValue('primaryColor', e.target.value)} className="h-11 w-14 cursor-pointer rounded-xl border border-line bg-white p-1" /><Input {...p} {...b.register('primaryColor')} /></div>}</Field>
            <Field label="Couleur d’accent">{(p) => <div className="flex gap-2"><input type="color" aria-label="Choisir la couleur d’accent" value={p2 ?? '#16b8a6'} onChange={(e) => b.setValue('secondaryColor', e.target.value)} className="h-11 w-14 cursor-pointer rounded-xl border border-line bg-white p-1" /><Input {...p} {...b.register('secondaryColor')} /></div>}</Field>
          </div>
          <div className="flex items-center gap-3 rounded-xl p-4 text-sm font-semibold text-white" style={{ background: p1 }}><span className="h-3 w-3 rounded-full" style={{ background: p2 }} />Aperçu : {user.companyName}</div>
          <p className="text-xs text-mute">Page publique : <a className="font-semibold text-brand-accent" href={`/c/${user.companySlug}`} target="_blank" rel="noreferrer">/c/{user.companySlug}</a></p>
          <Button type="submit" loading={save.isPending}>Enregistrer</Button>
        </form>}

        <form onSubmit={pw.handleSubmit((v) => { setPwErr(''); change.mutate(v) })} className="sheet h-fit space-y-4 p-6" noValidate>
          <h2 className="text-lg font-bold">Mot de passe</h2>
          {pwErr && <ErrorNote message={pwErr} />}
          <Field label="Mot de passe actuel">{(p) => <Input {...p} type="password" autoComplete="current-password" {...pw.register('currentPassword', { required: true })} />}</Field>
          <Field label="Nouveau mot de passe" hint="10 caractères minimum. Vos autres sessions seront déconnectées.">{(p) => <Input {...p} type="password" autoComplete="new-password" {...pw.register('newPassword', { required: true, minLength: 10 })} />}</Field>
          <Button type="submit" variant="secondary" loading={change.isPending}>Modifier le mot de passe</Button>
        </form>
      </div>
    </>
  )
}
