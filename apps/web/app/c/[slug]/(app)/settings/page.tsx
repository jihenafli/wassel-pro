'use client'

import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Copy, ImagePlus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/field'
import { api, del } from '@/lib/api'
import { Field, Input } from '@/components/ui/field'
import { ErrorNote, PageHeader } from '@/components/ui/misc'
import { get, patch, post } from '@/lib/api'
import { applyBranding, useSession } from '@/lib/session'

export default function SettingsPage() {
  const { can, user } = useSession(); const qc = useQueryClient(); const canEdit = can('company.manage')
  const company = useQuery<any>({ queryKey: ['company'], queryFn: () => get('/companies/me'), enabled: canEdit })
  const b = useForm<any>({ values: company.data ? { name: company.data.name, phone: company.data.phone ?? '', email: company.data.email ?? '', address: company.data.address ?? '', city: company.data.city ?? '', primaryColor: company.data.primaryColor, secondaryColor: company.data.secondaryColor } : undefined })
  const pw = useForm<any>(); const [pwErr, setPwErr] = useState('')
  const fileRef = useRef<HTMLInputElement>(null); const [logoBusy, setLogoBusy] = useState(false)
  const hour = useMutation({ mutationFn: (h: number) => api('/companies/me/settings', { method: 'PATCH', body: { idleAlertHour: h } }), onSuccess: () => { toast.success('Heure d’alerte enregistrée'); qc.invalidateQueries({ queryKey: ['company'] }); qc.invalidateQueries({ queryKey: ['alerts'] }) }, onError: (e) => toast.error((e as Error).message) })
  async function uploadLogo(f: File) {
    if (f.size > 200_000) return toast.error('Image trop lourde : 200 Ko maximum.')
    setLogoBusy(true)
    try { const form = new FormData(); form.append('file', f); await api('/companies/me/logo', { method: 'POST', form }); toast.success('Logo enregistré'); qc.invalidateQueries({ queryKey: ['me'] }) } catch (e) { toast.error((e as Error).message) } finally { setLogoBusy(false); if (fileRef.current) fileRef.current.value = '' }
  }
  async function removeLogo() { try { await del('/companies/me/logo'); toast.success('Logo supprimé'); qc.invalidateQueries({ queryKey: ['me'] }) } catch (e) { toast.error((e as Error).message) } }
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const [p1, p2] = [b.watch('primaryColor'), b.watch('secondaryColor')]
  const save = useMutation({ mutationFn: (v: any) => patch('/companies/me', v), onSuccess: (_d, v) => { applyBranding(v.primaryColor, v.secondaryColor); toast.success('Paramètres enregistrés'); qc.invalidateQueries({ queryKey: ['me'] }); qc.invalidateQueries({ queryKey: ['company'] }) }, onError: (e) => toast.error((e as Error).message) })
  const change = useMutation({ mutationFn: (v: any) => post('/auth/change-password', v), onSuccess: () => { toast.success('Mot de passe modifié'); pw.reset() }, onError: (e) => setPwErr((e as Error).message) })

  return (
    <>
      <PageHeader title="Paramètres" description="Identité visuelle de votre société et sécurité de votre compte." />
      <div className="grid gap-6 lg:grid-cols-2">
        {canEdit && <section className="sheet space-y-5 p-6 lg:col-span-2">
          <h2 className="text-lg font-bold">Identité et accès de votre société</h2>
          <div className="grid gap-6 md:grid-cols-2">
            <div><p className="text-sm font-semibold">Logo</p><p className="mt-1 text-xs text-mute">Affiché sur la page de connexion de votre société et sur les tableaux de bord de vos équipes. PNG, JPEG ou WebP, 200 Ko maximum.</p>
              <div className="mt-3 flex items-center gap-4"><span className="grid h-20 w-20 place-items-center overflow-hidden rounded-2xl border border-line bg-paper">{/* eslint-disable-next-line @next/next/no-img-element */}{user.branding.logoUrl ? <img src={user.branding.logoUrl} alt="Logo" className="h-full w-full object-contain p-1" /> : <ImagePlus className="h-7 w-7 text-mute" />}</span>
                <div className="flex flex-wrap gap-2"><input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" id="logo-file" onChange={(e) => e.target.files?.[0] && uploadLogo(e.target.files[0])} />
                  <label htmlFor="logo-file" className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-line bg-white px-3 text-sm font-semibold hover:bg-paper">{logoBusy ? 'Envoi…' : user.branding.logoUrl ? 'Remplacer' : 'Choisir un logo'}</label>
                  {user.branding.logoUrl && <Button size="sm" variant="ghost" onClick={removeLogo}><Trash2 className="h-4 w-4" />Supprimer</Button>}</div></div></div>
            <div><p className="text-sm font-semibold">Code et connexion de votre société</p><p className="mt-1 text-xs text-mute">Donnez ce code à vos livreurs et boutiques : ils l’utilisent pour créer leur compte, que vous validez ensuite dans Utilisateurs.</p>
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2.5"><code className="flex-1 truncate text-sm font-bold">{user.companySlug}</code><button onClick={() => { navigator.clipboard?.writeText(user.companySlug); toast.success('Code copié') }} aria-label="Copier le code" className="rounded-lg p-1.5 hover:bg-white"><Copy className="h-4 w-4" /></button></div>
              <p className="mt-2 break-all text-xs text-mute">Page de connexion : <a className="font-semibold text-brand-accent" href={`/c/${user.companySlug}/login`} target="_blank" rel="noreferrer">{origin}/c/{user.companySlug}/login</a></p></div>
          </div>
          <div className="border-t border-line pt-5"><p className="text-sm font-semibold">Alerte « livreur sans livraison »</p><p className="mt-1 text-xs text-mute">Heure (Tunisie) à partir de laquelle un livreur qui a des colis mais n’en a livré aucun est signalé au dispatch.</p>
            <div className="mt-3 w-40"><Select aria-label="Heure d’alerte" value={company.data?.idleAlertHour ?? 13} onChange={(e) => hour.mutate(Number(e.target.value))}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')} h 00</option>)}</Select></div></div>
        </section>}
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
