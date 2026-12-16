'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { Mail, MapPin, Phone } from 'lucide-react'
import { get } from '@/lib/api'
import { applyBranding } from '@/lib/session'
import { TrackingBox } from '@/components/tracking-box'
import { Skeleton } from '@/components/ui/misc'

interface Branding { name: string; slug: string; logoUrl: string | null; primaryColor: string; secondaryColor: string; email?: string; phone?: string; address?: string; city?: string }
const FAQ = [
  ['Comment suivre mon colis ?', 'Saisissez votre numéro de suivi dans le champ ci-dessus. Il figure sur l’étiquette et dans le message de l’expéditeur.'],
  ['Que se passe-t-il si je suis absent ?', 'Le livreur note le motif de l’échec et le colis revient au dépôt pour une nouvelle tentative. Contactez-nous pour convenir d’un créneau.'],
  ['Comment fonctionne le paiement à la livraison ?', 'Vous réglez le montant indiqué sur l’étiquette au livreur, à la remise du colis.'],
]

/** Page d'accueil publique d'une société, au branding dynamique (variables CSS). */
export default function CompanyPublicPage() {
  const { slug } = useParams<{ slug: string }>()
  const brand = useQuery<Branding>({ queryKey: ['branding', slug], queryFn: () => get(`/companies/public/${slug}`), retry: false })
  const zones = useQuery<{ name: string }[]>({ queryKey: ['zones'], queryFn: () => get('/reference/governorates') })
  useEffect(() => { if (brand.data) applyBranding(brand.data.primaryColor, brand.data.secondaryColor) }, [brand.data])

  if (brand.isLoading) return <div className="mx-auto max-w-5xl space-y-4 p-10"><Skeleton className="h-12" /><Skeleton className="h-64" /></div>
  if (brand.error || !brand.data) return <div className="grid min-h-screen place-items-center p-6 text-center"><div><h1 className="text-2xl font-extrabold">Société introuvable</h1><p className="mt-2 text-mute">Cette adresse ne correspond à aucune société active.</p><Link href="/" className="mt-4 inline-block font-semibold text-brand-accent">Retour à l’accueil</Link></div></div>
  const c = brand.data

  return (
    <div className="min-h-screen bg-paper">
      <header className="bg-brand text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <span className="flex items-center gap-3 font-display text-lg font-extrabold">{c.logoUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={c.logoUrl} alt="" className="h-10 w-10 rounded-lg bg-white object-contain p-0.5" />}{c.name}</span>
          <Link href={`/c/${slug}/login`} className="rounded-xl bg-white/12 px-4 py-2.5 text-sm font-semibold hover:bg-white/20">Connexion</Link>
        </div>
        <div className="mx-auto max-w-5xl px-6 pb-16 pt-10">
          <h1 className="max-w-xl text-4xl font-extrabold leading-tight sm:text-5xl">Où est votre colis ?</h1>
          <p className="mt-3 max-w-lg text-white/75">Suivez votre livraison en temps réel avec votre numéro de suivi.</p>
          <div className="mt-7"><TrackingBox dark /></div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-14 px-6 py-14">
        <section><h2 className="text-2xl font-extrabold">Comment ça marche</h2>
          <ol className="mt-6 grid gap-6 sm:grid-cols-3">{['Votre colis est pris en charge par l’expéditeur.', 'Nous le récupérons, le triions et l’affectons à un livreur.', 'Le livreur vous contacte et vous remet le colis.'].map((t, i) => <li key={i} className="flex gap-4"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-accent font-bold text-white">{i + 1}</span><p className="text-sm leading-6 text-mute">{t}</p></li>)}</ol></section>
        <section><h2 className="text-2xl font-extrabold">Zones desservies</h2>
          <p className="mt-2 text-sm text-mute">Liste officielle des gouvernorats. Contactez-nous pour confirmer la couverture d’une délégation.</p>
          <div className="mt-5 flex flex-wrap gap-2">{zones.data?.map((z) => <span key={z.name} className="rounded-full border border-line bg-white px-3 py-1.5 text-sm font-medium">{z.name}</span>)}</div></section>
        <section><h2 className="text-2xl font-extrabold">Questions fréquentes</h2>
          <div className="mt-5 divide-y divide-line rounded-2xl border border-line bg-white">{FAQ.map(([q, a]) => <details key={q} className="group p-5"><summary className="cursor-pointer list-none font-semibold marker:hidden">{q}</summary><p className="mt-2 text-sm leading-6 text-mute">{a}</p></details>)}</div></section>
        <section><h2 className="text-2xl font-extrabold">Rejoindre {c.name}</h2>
          <p className="mt-2 text-sm text-mute">Livreur ou boutique partenaire ? Créez votre compte avec le code <b className="text-ink">{c.slug}</b>. La société le validera.</p>
          <div className="mt-4 flex flex-wrap gap-3"><Link href={`/register?type=driver&company=${c.slug}`} className="rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white">Compte livreur</Link><Link href={`/register?type=shop&company=${c.slug}`} className="rounded-xl border border-line bg-white px-5 py-3 text-sm font-semibold">Compte boutique</Link></div></section>
        <section><h2 className="text-2xl font-extrabold">Contact</h2>
          <ul className="mt-5 space-y-3 text-sm">{c.phone && <li className="flex items-center gap-3"><Phone className="h-4 w-4 text-brand-accent" />{c.phone}</li>}{c.email && <li className="flex items-center gap-3"><Mail className="h-4 w-4 text-brand-accent" />{c.email}</li>}{(c.address || c.city) && <li className="flex items-center gap-3"><MapPin className="h-4 w-4 text-brand-accent" />{[c.address, c.city].filter(Boolean).join(', ')}</li>}{!c.phone && !c.email && !c.address && <li className="text-mute">Coordonnées à renseigner par la société dans Paramètres.</li>}</ul></section>
      </main>
      <footer className="border-t border-line bg-white"><div className="mx-auto flex max-w-5xl flex-wrap justify-between gap-3 px-6 py-6 text-sm text-mute"><span>© {new Date().getFullYear()} {c.name}</span><span className="flex gap-5"><Link href="/legal/terms">Conditions générales</Link><Link href="/legal/privacy">Confidentialité</Link></span></div></footer>
    </div>
  )
}
