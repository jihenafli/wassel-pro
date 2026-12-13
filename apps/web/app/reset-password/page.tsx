'use client'

import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { PASSWORD_MIN_LENGTH } from '@wassel/shared'
import { AuthShell } from '@/components/auth-shell'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'
import { ErrorNote } from '@/components/ui/misc'
import { post } from '@/lib/api'

const Schema = z.object({ password: z.string().min(PASSWORD_MIN_LENGTH, `Au moins ${PASSWORD_MIN_LENGTH} caractères`), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Les deux mots de passe ne correspondent pas' })

function Form() {
  const router = useRouter(); const token = useSearchParams().get('token') ?? ''
  const [error, setError] = useState('')
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof Schema>>({ resolver: zodResolver(Schema) })
  const onSubmit = handleSubmit(async (v) => {
    setError('')
    try { await post('/auth/reset-password', { token, password: v.password }); toast.success('Mot de passe mis à jour'); router.replace('/login') } catch (e) { setError((e as Error).message) }
  })
  if (!token) return <ErrorNote message="Lien incomplet. Refaites une demande de réinitialisation." />
  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {error && <ErrorNote message={error} />}
      <Field label="Nouveau mot de passe" error={errors.password?.message}>{(p) => <Input {...p} type="password" autoComplete="new-password" {...register('password')} />}</Field>
      <Field label="Confirmer" error={errors.confirm?.message}>{(p) => <Input {...p} type="password" autoComplete="new-password" {...register('confirm')} />}</Field>
      <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>Enregistrer</Button>
    </form>
  )
}

export default function ResetPasswordPage() {
  return <AuthShell title="Nouveau mot de passe" subtitle="Choisissez un mot de passe d’au moins 10 caractères." footer={<Link href="/login" className="font-semibold text-brand-accent hover:underline">Retour à la connexion</Link>}><Suspense><Form /></Suspense></AuthShell>
}
