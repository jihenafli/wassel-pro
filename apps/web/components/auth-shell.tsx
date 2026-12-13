import Link from 'next/link'
import type { ReactNode } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Logo } from '@/components/ui/misc'
import { MoneyTrail } from '@/components/trail'

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-brand px-14 py-12 text-white lg:flex">
        <div className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full border border-white/10" aria-hidden />
        <div className="pointer-events-none absolute -bottom-52 -left-24 h-[460px] w-[460px] rounded-full border border-white/10" aria-hidden />
        <Link href="/" aria-label="Accueil WASSEL PRO"><Logo light /></Link>
        <div className="relative max-w-md">
          <h2 className="font-display text-[40px] font-extrabold leading-[1.05]">Chaque colis.<br />Chaque dinar.</h2>
          <p className="mt-4 text-[15px] leading-7 text-white/70">Savoir à tout moment où est le colis, et où est l’argent encaissé à la livraison.</p>
          <MoneyTrail dark className="mt-9" />
        </div>
        <p className="relative flex items-center gap-2 text-xs text-white/55"><ShieldCheck className="h-4 w-4" /> Les données de chaque société sont strictement isolées.</p>
      </aside>
      <section className="flex flex-col bg-white px-6 py-8 sm:px-12">
        <div className="lg:hidden"><Link href="/"><Logo /></Link></div>
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10">
          <h1 className="text-[32px] font-extrabold leading-tight">{title}</h1>
          <p className="mt-2 text-sm text-mute">{subtitle}</p>
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-mute">{footer}</div>}
        </div>
      </section>
    </main>
  )
}
