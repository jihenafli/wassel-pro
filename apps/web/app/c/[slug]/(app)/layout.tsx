'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useParams, usePathname, useRouter } from 'next/navigation'
import {
  Boxes, CalendarDays, ClipboardList, LayoutDashboard, LogOut,
  MapPin, Menu, Settings, Smartphone, Store, Trash2, Truck,
  Users, WalletCards, X,
} from 'lucide-react'
import type { Permission } from '@wassel/shared'
import { ROLE_LABELS, homePathForRole } from '@wassel/shared'
import { SessionProvider, useMe, useSession } from '@/lib/session'
import { Logo, Skeleton } from '@/components/ui/misc'
import { fullName, initials } from '@/lib/format'
import { cn } from '@/lib/cn'
import { ApiError } from '@/lib/api'

const NAV: { href: string; label: string; icon: typeof Boxes; perm?: Permission; roles?: string[] }[] = [
  { href: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard, perm: 'dashboard.read' },
  { href: 'shipments', label: 'Colis', icon: Boxes, perm: 'shipments.read' },
  { href: 'clients', label: 'Boutiques', icon: Store, perm: 'clients.read' },
  { href: 'drivers', label: 'Livreurs', icon: Truck, perm: 'drivers.read' },
  { href: 'planning', label: 'Planning', icon: CalendarDays },
  { href: 'fleet', label: 'Fleet GPS', icon: MapPin },
  { href: 'finance', label: 'Caisse & règlements', icon: WalletCards, perm: 'finance.read' },
  { href: 'users', label: 'Utilisateurs', icon: Users, perm: 'users.read' },
  { href: 'trash', label: 'Corbeille', icon: Trash2, perm: 'shipments.delete' },
  { href: 'audit', label: 'Journal d’audit', icon: ClipboardList, perm: 'audit.read' },
  { href: 'settings', label: 'Paramètres', icon: Settings },

]

function Shell({ children }: { children: ReactNode }) {
  const { user, can, logout } = useSession()
  const pathname = usePathname(); const [open, setOpen] = useState(false)
  const base = `/c/${user.companySlug}`
  const isDriver = user.roles.includes('DRIVER') && !user.roles.includes('COMPANY_ADMIN') && !user.roles.includes('DISPATCHER')
  useEffect(() => setOpen(false), [pathname])

  // Un livreur utilise l'application mobile dédiée, pas la console de gestion.
  if (isDriver) return <div className="min-h-screen bg-paper">{children}</div>

  const items = NAV.filter((n) => (!n.perm || can(n.perm)) && !(n.href === 'finance' && user.roles.includes('CLIENT') && false))
  const label = (n: (typeof NAV)[number]) => (n.href === 'finance' && user.roles.includes('CLIENT') ? 'Mon COD' : n.label)
  const name = fullName(user.firstName, user.lastName) || user.email

  const Nav = (
    <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Navigation principale">
      {items.map((n) => {
        const href = `${base}/${n.href}`; const active = pathname.startsWith(href)
        return <Link key={n.href} href={href} aria-current={active ? 'page' : undefined}
          className={cn('flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold transition', active ? 'bg-white/14 text-white' : 'text-white/65 hover:bg-white/8 hover:text-white')}>
          <n.icon className={cn('h-[18px] w-[18px]', active && 'text-brand-accent')} />{label(n)}</Link>
      })}
      {user.roles.includes('COMPANY_ADMIN') || user.roles.includes('DISPATCHER') ? <Link href={`${base}/driver`} className="flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold text-white/65 hover:bg-white/8 hover:text-white"><Smartphone className="h-[18px] w-[18px]" />Vue livreur</Link> : null}
    </nav>
  )
  const Footer = (
    <div className="border-t border-white/10 p-4">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-accent font-bold text-white">{initials(name)}</span>
        <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{name}</p><p className="truncate text-xs text-white/55">{ROLE_LABELS[user.roles[0]] ?? ''} · {user.companyName}</p></div>
      </div>
      <button onClick={logout} className="mt-3 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-white/65 hover:bg-white/8 hover:text-white"><LogOut className="h-4 w-4" />Se déconnecter</button>
    </div>
  )

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[264px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col bg-brand lg:flex">
        <div className="px-6 pb-2 pt-6">{user.branding.logoUrl ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={user.branding.logoUrl} alt={user.companyName} className="h-10" /> : <Logo light />}</div>
        {Nav}{Footer}
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between bg-brand px-4 py-3 text-white lg:hidden">
        <Logo light size={30} />
        <button onClick={() => setOpen(true)} aria-label="Ouvrir le menu" className="rounded-lg p-2 hover:bg-white/10"><Menu className="h-6 w-6" /></button>
      </header>
      {open && <div className="fixed inset-0 z-50 lg:hidden"><div className="absolute inset-0 bg-ink/50" onClick={() => setOpen(false)} />
        <div className="absolute inset-y-0 left-0 flex w-72 animate-slide-left flex-col bg-brand" style={{ animation: 'rise .2s ease-out' }}>
          <button onClick={() => setOpen(false)} aria-label="Fermer le menu" className="absolute right-3 top-3 rounded-lg p-2 text-white/70 hover:bg-white/10"><X className="h-5 w-5" /></button>
          <div className="px-6 pb-2 pt-6"><Logo light /></div>{Nav}{Footer}</div></div>}

      <main className="min-w-0 px-4 py-6 sm:px-8 lg:px-10 lg:py-9"><div className="mx-auto max-w-[1240px] animate-rise">{children}</div></main>
    </div>
  )
}

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter(); const { slug } = useParams<{ slug: string }>()
  const me = useMe()
  useEffect(() => {
    if (me.error instanceof ApiError && me.error.status === 401) router.replace('/login')
    if (me.data && me.data.companySlug !== slug) router.replace(homePathForRole(me.data.roles[0], me.data.companySlug))
  }, [me.error, me.data, slug, router])

  if (me.isLoading || !me.data || me.data.companySlug !== slug) return <div className="p-10"><Skeleton className="mx-auto h-10 w-64" /></div>
  return <SessionProvider user={me.data}><Shell>{children}</Shell></SessionProvider>
}
