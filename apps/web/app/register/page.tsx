'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ArrowLeft, Building2, CheckCircle2, Store, Truck } from 'lucide-react'
import { RegisterCompanySchema, RegisterDriverSchema, RegisterShopSchema, homePathForRole, type SessionUser } from '@wassel/shared'
import { AuthShell } from '@/components/auth-shell'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'
import { ErrorNote } from '@/components/ui/misc'
import { get, post } from '@/lib/api'
import { cn } from '@/lib/cn'

type Kind = 'admin' | 'driver' | 'shop'
const KINDS: { key: Kind; icon: typeof Truck; title: string; text: string }[] = [
  { key: 'admin', icon: Building2, title: 'Administration', text: 'Je dirige une société de livraison. Je crée son espace, ses équipes et ses règlements.' },
  { key: 'driver', icon: Truck, title: 'Livreur', text: 'Je livre pour une société. Je rejoins son équipe avec son code et je gère ma tournée.' },
  { key: 'shop', icon: Store, title: 'Boutique', text: 'J’expédie mes colis avec une société. Je suis mes colis, mes retours et mon COD.' },
]
const confirmed = <T extends z.ZodTypeAny>(s: T) => z.intersection(s, z.object({ confirm: z.string() })).refine((v: any) => v.password === v.confirm, { path: ['confirm'], message: 'Les deux mots de passe ne correspondent pas' })

/** Champ « code de la société » avec vérification en direct : on voit le nom de la société avant de s'inscrire. */
function CompanyCode({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  const [name, setName] = useState<string | null | false>(null)
  useEffect(() => {
    const code = value.trim().toLowerCase(); setName(null)
    if (code.length < 2) return
    const t = setTimeout(() => get<{ name: string }>(`/companies/public/${encodeURIComponent(code)}`).then((c) => setName(c.name)).catch(() => setName(false)), 350)
    return () => clearTimeout(t)
  }, [value])
  return (
    <Field label="Code de la société" hint="Donné par votre société (ex. express-sousse). Il figure dans ses Paramètres." error={error}>
      {(p) => <div><Input {...p} value={value} onChange={(e) => onChange(e.target.value)} autoCapitalize="none" spellCheck={false} placeholder="express-sousse" />
        {name && <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4" />{name}</p>}
        {name === false && <p className="mt-2 text-sm text-rose-600">Aucune société ne correspond à ce code.</p>}</div>}
    </Field>
  )
}

function Done({ company }: { company?: string }) {
  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-emerald-900">
      <CheckCircle2 className="h-8 w-8" /><h2 className="mt-3 text-xl font-extrabold">Demande envoyée</h2>
      <p className="mt-2 text-sm leading-6">{company ? <><b>{company}</b> doit</> : 'La société doit'} valider votre compte. Vous pourrez vous connecter dès qu’elle l’aura approuvé. Pensez à la prévenir.</p>
      <Link href="/login" className="mt-4 inline-block font-semibold underline">Aller à la connexion</Link>
    </div>
  )
}

function Form({ kind }: { kind: Kind }) {
  const router = useRouter(); const params = useSearchParams()
  const [error, setError] = useState(''); const [done, setDone] = useState<string | null>(null)
  const [code, setCode] = useState(params.get('company') ?? '')
  const schema = kind === 'admin' ? confirmed(RegisterCompanySchema) : kind === 'driver' ? confirmed(RegisterDriverSchema) : confirmed(RegisterShopSchema)
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<any>({ resolver: zodResolver(schema as any), defaultValues: { accountType: kind === 'admin' ? 'ADMIN' : kind === 'driver' ? 'DRIVER' : 'SHOP' } })
  const e = (k: string) => errors[k]?.message as string | undefined

  const onSubmit = handleSubmit(async ({ confirm: _c, ...values }) => {
    setError('')
    try {
      const res = await post<{ user?: SessionUser; pending?: boolean; companyName?: string }>('/auth/register', { ...values, ...(kind !== 'admin' && { companyCode: code.trim().toLowerCase() }) })
      if (res.pending) setDone(res.companyName ?? '')
      else if (res.user) router.replace(homePathForRole(res.user.roles[0], res.user.companySlug))
    } catch (err) { setError((err as Error).message) }
  })
  if (done !== null) return <Done company={done || undefined} />

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && <ErrorNote message={error} />}
      <input type="hidden" {...register('accountType')} />
      {kind !== 'admin' && <CompanyCode value={code} onChange={setCode} error={errors.companyCode?.message as string | undefined} />}
      {kind === 'admin' && <Field label="Nom de la société" error={e('companyName')}>{(p) => <Input {...p} autoComplete="organization" placeholder="Express Sousse" {...register('companyName')} />}</Field>}
      {kind === 'shop' && <Field label="Nom de la boutique" error={e('shopName')}>{(p) => <Input {...p} placeholder="Eline Store" {...register('shopName')} />}</Field>}
      {kind !== 'shop' && <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Prénom" error={e('firstName')}>{(p) => <Input {...p} autoComplete="given-name" {...register('firstName')} />}</Field>
        <Field label="Nom" error={e('lastName')}>{(p) => <Input {...p} autoComplete="family-name" {...register('lastName')} />}</Field></div>}
      {kind === 'shop' && <Field label="Nom du responsable" optional>{(p) => <Input {...p} autoComplete="name" {...register('contactName')} />}</Field>}
      <Field label="Adresse e-mail" error={e('email')}>{(p) => <Input {...p} type="email" autoComplete="email" inputMode="email" {...register('email')} />}</Field>
      <Field label="Téléphone" optional={kind === 'admin'} error={e('phone')}>{(p) => <Input {...p} type="tel" autoComplete="tel" inputMode="tel" placeholder="+216 …" {...register('phone')} />}</Field>
      {kind === 'shop' && <Field label="Ville" optional>{(p) => <Input {...p} {...register('city')} />}</Field>}
      <Field label="Mot de passe" hint="10 caractères minimum" error={e('password')}>{(p) => <Input {...p} type="password" autoComplete="new-password" {...register('password')} />}</Field>
      <Field label="Confirmer le mot de passe" error={e('confirm')}>{(p) => <Input {...p} type="password" autoComplete="new-password" {...register('confirm')} />}</Field>
      <Button type="submit" size="lg" className="mt-2 w-full" loading={isSubmitting}>{kind === 'admin' ? 'Créer mon espace' : 'Envoyer ma demande'}</Button>
      {kind !== 'admin' && <p className="text-center text-xs text-mute">Votre compte sera actif après validation par la société.</p>}
      <p className="text-center text-xs text-mute">En continuant, vous acceptez les <Link href="/legal/terms" className="underline">conditions générales</Link> et la <Link href="/legal/privacy" className="underline">politique de confidentialité</Link>.</p>
    </form>
  )
}

function Chooser() {
  const params = useSearchParams(); const router = useRouter()
  const kind = (['admin', 'driver', 'shop'].includes(params.get('type') ?? '') ? params.get('type') : null) as Kind | null
  const pick = (k: Kind | null) => { const q = new URLSearchParams(params.toString()); if (k) q.set('type', k); else q.delete('type'); router.replace(`/register${q.toString() ? `?${q}` : ''}`) }

  if (!kind) return (
    <AuthShell title="Quel est votre profil ?" subtitle="Choisissez comment vous utilisez WASSEL PRO. Chacun a son propre espace et ses propres données."
      footer={<>Déjà un compte ? <Link href="/login" className="font-semibold text-brand-accent hover:underline">Se connecter</Link></>}>
      <div className="space-y-3" role="list">
        {KINDS.map((k) => (
          <button key={k.key} role="listitem" onClick={() => pick(k.key)} className="group flex w-full items-start gap-4 rounded-2xl border border-line bg-white p-4 text-left transition hover:border-brand-accent hover:shadow-sheet">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand/8 text-brand transition group-hover:bg-brand-accent group-hover:text-white"><k.icon className="h-6 w-6" /></span>
            <span><span className="block text-base font-bold">{k.title}</span><span className="mt-0.5 block text-sm leading-5 text-mute">{k.text}</span></span>
          </button>))}
      </div>
    </AuthShell>)
  const meta = KINDS.find((k) => k.key === kind)!
  return (
    <AuthShell title={kind === 'admin' ? 'Créer votre société' : kind === 'driver' ? 'Compte livreur' : 'Compte boutique'}
      subtitle={kind === 'admin' ? 'Votre société et son compte administrateur sont créés ensemble, avec des données isolées.' : 'Rejoignez une société de livraison avec son code. Elle validera votre compte.'}
      footer={<button onClick={() => pick(null)} className="inline-flex items-center gap-1.5 font-semibold text-brand-accent hover:underline"><ArrowLeft className="h-4 w-4" />Changer de profil ({meta.title})</button>}>
      <Form kind={kind} />
    </AuthShell>)
}

export default function RegisterPage() { return <Suspense><Chooser /></Suspense> }
