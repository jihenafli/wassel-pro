'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { MailCheck } from 'lucide-react'
import { ForgotPasswordSchema } from '@wassel/shared'
import { z } from 'zod'
import { AuthShell } from '@/components/auth-shell'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'
import { ErrorNote } from '@/components/ui/misc'
import { post } from '@/lib/api'

type Values = z.input<typeof ForgotPasswordSchema>

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Values>({ resolver: zodResolver(ForgotPasswordSchema) })
  const onSubmit = handleSubmit(async (v) => { setError(''); try { await post('/auth/forgot-password', v); setSent(true) } catch (e) { setError((e as Error).message) } })

  return (
    <AuthShell title="Mot de passe oublié" subtitle="Indiquez votre e-mail : nous vous enverrons un lien valable une heure."
      footer={<Link href="/login" className="font-semibold text-brand-accent hover:underline">Retour à la connexion</Link>}>
      {sent ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
          <MailCheck className="mb-2 h-6 w-6" /><p className="font-semibold">Demande enregistrée</p>
          <p className="mt-1">Si un compte correspond à cette adresse, un lien de réinitialisation vient d’être généré.</p>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-5" noValidate>
          {error && <ErrorNote message={error} />}
          <Field label="Adresse e-mail" error={errors.email?.message}>{(p) => <Input {...p} type="email" autoComplete="email" {...register('email')} />}</Field>
          <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>Envoyer le lien</Button>
        </form>
      )}
    </AuthShell>
  )
}
