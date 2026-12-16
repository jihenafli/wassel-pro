'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { get } from '@/lib/api'
import { applyBranding } from '@/lib/session'
import { LoginForm } from '@/components/auth/login-form'
import { Skeleton } from '@/components/ui/misc'

interface Branding { name: string; logoUrl: string | null; primaryColor: string; secondaryColor: string }

/** Page de connexion propre à une société : son logo, ses couleurs, et un lien d'inscription pré-rempli avec son code. */
export default function CompanyLogin() {
  const { slug } = useParams<{ slug: string }>()
  const q = useQuery<Branding>({ queryKey: ['branding', slug], queryFn: () => get(`/companies/public/${slug}`), retry: false })
  useEffect(() => { if (q.data) applyBranding(q.data.primaryColor, q.data.secondaryColor) }, [q.data])

  if (q.isLoading) return <div className="mx-auto max-w-md space-y-4 p-10"><Skeleton className="h-16" /><Skeleton className="h-72" /></div>
  if (q.error || !q.data) return <div className="grid min-h-screen place-items-center p-6 text-center"><div><h1 className="text-2xl font-extrabold">Société introuvable</h1><p className="mt-2 text-mute">Vérifiez le code de votre société.</p><Link href="/login" className="mt-4 inline-block font-semibold text-brand-accent">Connexion générale</Link></div></div>
  const c = q.data
  return (
    <main className="grid min-h-screen place-items-center bg-paper px-4 py-10">
      <div className="w-full max-w-[440px]">
        <div className="mb-6 flex flex-col items-center text-center">
          {c.logoUrl /* eslint-disable-next-line @next/next/no-img-element */ ? <img src={c.logoUrl} alt={c.name} className="h-20 max-w-[220px] object-contain" /> : <span className="grid h-16 w-16 place-items-center rounded-2xl bg-brand font-display text-2xl font-extrabold text-white">{c.name[0]}</span>}
          <h1 className="mt-4 text-[28px] font-extrabold leading-tight">{c.name}</h1><p className="mt-1 text-sm text-mute">Espace de connexion</p>
        </div>
        <div className="sheet p-6 sm:p-8"><LoginForm expectedSlug={slug} /></div>
        <p className="mt-5 text-center text-sm text-mute">Nouveau ici ?{' '}
          <Link href={`/register?type=driver&company=${slug}`} className="font-semibold text-brand-accent hover:underline">Compte livreur</Link> ·{' '}
          <Link href={`/register?type=shop&company=${slug}`} className="font-semibold text-brand-accent hover:underline">Compte boutique</Link></p>
        <p className="mt-3 text-center text-xs text-mute"><Link href={`/c/${slug}`} className="hover:underline">Page publique de {c.name}</Link> · propulsé par WASSEL PRO</p>
      </div>
    </main>
  )
}
