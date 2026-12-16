'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff } from 'lucide-react'
import { LoginSchema, homePathForRole, type LoginInput, type SessionUser } from '@wassel/shared'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'
import { ErrorNote } from '@/components/ui/misc'
import { post } from '@/lib/api'

/** Formulaire de connexion commun à /login et à /c/[slug]/login. Avec `expectedSlug`, refuse un compte d'une autre société. */
export function LoginForm({ expectedSlug }: { expectedSlug?: string }) {
  const router = useRouter()
  const [show, setShow] = useState(false)
  const [error, setError] = useState(''); const [pending, setPending] = useState(false)
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<LoginInput>({ resolver: zodResolver(LoginSchema) })

  const onSubmit = handleSubmit(async (values) => {
    setError(''); setPending(false)
    try {
      const { user } = await post<{ user: SessionUser }>('/auth/login', values)
      if (expectedSlug && user.companySlug !== expectedSlug) {
        await post('/auth/logout').catch(() => undefined)
        return setError('Ce compte n’appartient pas à cette société. Utilisez la page de connexion de votre société.')
      }
      router.replace(homePathForRole(user.roles[0], user.companySlug))
    } catch (e: any) { setPending(e?.code === 'ACCOUNT_PENDING'); setError(e.message) }
  })

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {error && (pending ? <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"><b>Inscription en attente.</b> {error}</div> : <ErrorNote message={error} />)}
      <Field label="Adresse e-mail" error={errors.email?.message}>{(p) => <Input {...p} type="email" autoComplete="email" inputMode="email" placeholder="vous@societe.tn" {...register('email')} />}</Field>
      <Field label="Mot de passe" error={errors.password?.message}>
        {(p) => (
          <div className="relative">
            <Input {...p} type={show ? 'text' : 'password'} autoComplete="current-password" className="pr-11" {...register('password')} />
            <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} className="absolute right-1.5 top-1.5 rounded-lg p-2 text-mute hover:text-ink">
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        )}
      </Field>
      <div className="text-right"><Link href="/forgot-password" className="text-sm font-semibold text-brand-accent hover:underline">Mot de passe oublié ?</Link></div>
      <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>Se connecter</Button>
    </form>
  )
}
