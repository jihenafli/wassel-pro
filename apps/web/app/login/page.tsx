'use client'

import Link from 'next/link'
import { AuthShell } from '@/components/auth-shell'
import { LoginForm } from '@/components/auth/login-form'

export default function LoginPage() {
  return (
    <AuthShell title="Bon retour" subtitle="Connectez-vous à l’espace de votre société."
      footer={<>Pas encore de compte ? <Link href="/register" className="font-semibold text-brand-accent hover:underline">Créer mon compte</Link></>}>
      <LoginForm />
    </AuthShell>
  )
}
