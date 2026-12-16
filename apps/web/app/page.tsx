import Link from 'next/link'
import { ArrowRight, Boxes, Smartphone, Store, WalletCards } from 'lucide-react'
import { SHIPMENT_STATUS_LABELS } from '@wassel/shared'
import { Logo } from '@/components/ui/misc'
import { MoneyTrail } from '@/components/trail'
import { TrackingBox } from '@/components/tracking-box'

const ROUTE = ['CREATED', 'PICKED_UP', 'AT_WAREHOUSE', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const

const ROLES = [
  { icon: Boxes, who: 'Dispatcher', text: 'Crée, affecte et suit chaque colis. Les transitions de statut sont contrôlées par le serveur et chaque changement laisse une trace immuable.' },
  { icon: Smartphone, who: 'Livreur', text: 'Une application mobile installable : tournée du jour, appel direct, itinéraire, livraison avec encaissement du COD ou échec avec motif.' },
  { icon: Store, who: 'Boutique', text: 'Crée ou importe ses colis, suit leur historique et consulte son COD : en attente, disponible, déjà réglé.' },
  { icon: WalletCards, who: 'Finance', text: 'Remises de caisse avec écart, règlements partiels ou totaux, relevés PDF. Une écriture validée ne se corrige que par contre-écriture.' },
]

export default function Landing() {
  return (
    <div className="min-h-screen bg-paper">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-2 text-sm font-semibold">
          <Link href="/tracking" className="hidden rounded-lg px-3 py-2 text-mute hover:text-ink sm:block">Suivre un colis</Link>
          <Link href="/login" className="rounded-xl px-4 py-2.5 hover:bg-ink/5">Connexion</Link>
          <Link href="/register" className="rounded-xl bg-brand px-4 py-2.5 text-white hover:bg-brand/90">Créer un compte</Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-14 px-6 pb-20 pt-10 lg:grid-cols-[1.1fr_0.9fr] lg:pt-16">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold text-mute"><span className="h-1.5 w-1.5 rounded-full bg-brand-accent" />Pour les sociétés de livraison en Tunisie</p>
            <h1 className="text-[44px] font-extrabold leading-[1.02] sm:text-6xl">Chaque colis.<br /><span className="text-brand-accent">Chaque dinar.</span></h1>
            <p className="mt-6 max-w-lg text-lg leading-8 text-mute">Une société de livraison sait à tout moment où est chaque colis et où est chaque dinar encaissé à la livraison, de la porte du client jusqu’au règlement de la boutique.</p>
            <div className="mt-8"><TrackingBox /></div>
            <p className="mt-3 text-xs text-mute">Vous avez reçu un numéro de suivi ? Saisissez-le ici, sans compte.</p>
            <p className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold"><Link href="/register?type=admin" className="text-brand-accent hover:underline">Je dirige une société de livraison →</Link><Link href="/register?type=driver" className="text-brand-accent hover:underline">Je suis livreur →</Link><Link href="/register?type=shop" className="text-brand-accent hover:underline">Je suis une boutique →</Link></p>
          </div>
          <div className="relative">
            <MoneyTrail />
            <p className="mt-3 text-center text-xs text-mute">Exemple : produit à 100 DT, frais de 8 DT payés par le destinataire.</p>
          </div>
        </section>

        <section className="border-y border-line bg-white">
          <div className="mx-auto max-w-6xl px-6 py-16">
            <h2 className="text-3xl font-extrabold">Le parcours d’un colis</h2>
            <p className="mt-2 max-w-xl text-mute">Cinq étapes, un historique non modifiable. En cas d’échec, le colis revient au dépôt pour une nouvelle tentative.</p>
            <ol className="mt-10 grid gap-0 sm:grid-cols-5">
              {ROUTE.map((s, i) => (
                <li key={s} className="relative pb-8 pl-8 sm:pb-0 sm:pl-0 sm:pt-8">
                  <span className="absolute left-0 top-0 grid h-6 w-6 place-items-center rounded-full bg-brand text-[11px] font-bold text-white sm:left-0">{i + 1}</span>
                  {i < ROUTE.length - 1 && <span className="absolute left-3 top-6 h-full w-px bg-line sm:left-6 sm:top-3 sm:h-px sm:w-[calc(100%-1.5rem)]" aria-hidden />}
                  <p className="font-display text-lg font-bold">{SHIPMENT_STATUS_LABELS[s]}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-20">
          <h2 className="text-3xl font-extrabold">Un espace pour chaque métier</h2>
          <div className="mt-10 divide-y divide-line border-y border-line">
            {ROLES.map((r) => (
              <div key={r.who} className="grid gap-3 py-7 sm:grid-cols-[220px_1fr] sm:gap-10">
                <h3 className="flex items-center gap-3 text-xl font-bold"><r.icon className="h-5 w-5 text-brand-accent" />{r.who}</h3>
                <p className="max-w-2xl leading-7 text-mute">{r.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-brand text-white">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-6 py-14 sm:flex-row sm:items-center">
            <div><h2 className="text-3xl font-extrabold">Données isolées, société par société</h2><p className="mt-2 max-w-xl text-white/70">Isolation appliquée par l’application et par la base de données (Row Level Security), mots de passe Argon2id, journal d’audit des actions sensibles.</p></div>
            <Link href="/register" className="inline-flex items-center gap-2 rounded-xl bg-brand-accent px-6 py-3.5 font-semibold text-white hover:opacity-90">Créer mon compte <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-mute">
        <span>© {new Date().getFullYear()} WASSEL PRO</span>
        <span className="flex gap-5"><Link href="/legal/terms" className="hover:text-ink">Conditions générales</Link><Link href="/legal/privacy" className="hover:text-ink">Confidentialité</Link></span>
      </footer>
    </div>
  )
}
