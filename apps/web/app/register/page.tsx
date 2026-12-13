'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { RegisterSchema, homePathForRole, type SessionUser } from '@wassel/shared'
import { AuthShell } from '@/components/auth-shell'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'
import { ErrorNote } from '@/components/ui/misc'
import { post } from '@/lib/api'

const Schema = RegisterSchema.extend({ confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Les deux mots de passe ne correspondent pas' })
type Values = z.input<typeof Schema>

export default function RegisterPage() {
  const router = useRouter()
  const [error, setError] = useState('')
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Values>({ resolver: zodResolver(Schema) })

  const onSubmit = handleSubmit(async ({ confirm: _c, ...values }) => {
    setError('')
    try {
      const { user } = await post<{ user: SessionUser }>('/auth/register', values)
      router.replace(homePathForRole(user.roles[0], user.companySlug))
    } catch (e) { setError((e as Error).message) }
  })

  return (
    <AuthShell title="Créer votre espace" subtitle="Votre société et son compte administrateur sont créés ensemble, avec des données isolées."
      footer={<>Déjà un compte ? <Link href="/login" className="font-semibold text-brand-accent hover:underline">Se connecter</Link></>}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <ErrorNote message={error} />}
        <Field label="Nom de la société" error={errors.companyName?.message}>{(p) => <Input {...p} autoComplete="organization" placeholder="Express Sousse" {...register('companyName')} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Prénom" error={errors.firstName?.message}>{(p) => <Input {...p} autoComplete="given-name" {...register('firstName')} />}</Field>
          <Field label="Nom" error={errors.lastName?.message}>{(p) => <Input {...p} autoComplete="family-name" {...register('lastName')} />}</Field>
        </div>
        <Field label="Adresse e-mail professionnelle" error={errors.email?.message}>{(p) => <Input {...p} type="email" autoComplete="email" inputMode="email" {...register('email')} />}</Field>
        <Field label="Téléphone" optional error={errors.phone?.message}>{(p) => <Input {...p} type="tel" autoComplete="tel" inputMode="tel" placeholder="+216 …" {...register('phone')} />}</Field>
        <Field label="Mot de passe" hint="10 caractères minimum" error={errors.password?.message}>{(p) => <Input {...p} type="password" autoComplete="new-password" {...register('password')} />}</Field>
        <Field label="Confirmer le mot de passe" error={errors.confirm?.message}>{(p) => <Input {...p} type="password" autoComplete="new-password" {...register('confirm')} />}</Field>
        <Button type="submit" size="lg" className="mt-2 w-full" loading={isSubmitting}>Créer mon espace</Button>
        <p className="text-center text-xs text-mute">En continuant, vous acceptez les <Link href="/legal/terms" className="underline">conditions générales</Link> et la <Link href="/legal/privacy" className="underline">politique de confidentialité</Link>.</p>
      </form>
    </AuthShell>
  )
}
