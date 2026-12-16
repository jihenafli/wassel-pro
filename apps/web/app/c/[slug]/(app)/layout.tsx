'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useParams, usePathname, useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { Bell, Boxes, CalendarDays, ClipboardList, LayoutDashboard, LogOut, MapPinned, Menu, Settings, Smartphone, Store, Trash2, Truck, Users, WalletCards, X } from 'lucide-react'
import type { Permission } from '@wassel/shared'
import { ROLE_LABELS, homePathForRole } from '@wassel/shared'
import { SessionProvider, useMe, useSession } from '@/lib/session'
import { Logo, Skeleton } from '@/components/ui/misc'
import { fullName, initials } from '@/lib/format'
import { cn } from '@/lib/cn'
import { ApiError, get } from '@/lib/api'

interface NavItem { href: string; label: string; icon: typeof Boxes; perm?: Permission; shop?: boolean }
const NAV: NavItem[] = [
  { href: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard, perm: 'dashboard.read', shop: true },
  { href: 'alerts', label: 'Alertes', icon: Bell, perm: 'alerts.read' },
  { href: 'shipments', label: 'Colis', icon: Boxes, perm: 'shipments.read' },
  { href: 'planning', label: 'Planning livreurs', icon: CalendarDays, perm: 'planning.manage' },
  { href: 'fleet', label: 'Suivi GPS', icon: MapPinned, perm: 'tracking.read' },
  { href: 'clients', label: 'Boutiques', icon: Store, perm: 'clients.read' },
  { href: 'drivers', label: 'Livreurs', icon: Truck, perm: 'drivers.read' },
  { href: 'finance', label: 'Caisse & règlements', icon: WalletCards, perm: 'finance.read' },
  { href: 'users', label: 'Utilisateurs', icon: Users, perm: 'users.read' },
  { href: 'trash', label: 'Corbeille', icon: Trash2, perm: 'shipments.delete' },
  { href: 'audit', label: 'Journal d’audit', icon: ClipboardList, perm: 'audit.read' },
  { href: 'settings', label: 'Paramètres', icon: Settings, shop: true },
]

/** Logo de la société connectée (image téléversée), sinon la marque WASSEL PRO. */
function Brand({ compact, iconOnly }: { compact?: boolean; iconOnly?: boolean }) {
  const { user } = useSession()
  if (user.branding.logoUrl) return (
    <span className="inline-flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={user.branding.logoUrl} alt={user.companyName} className={cn('rounded-xl bg-white object-contain p-1', compact ? 'h-10 w-10' : 'h-11 w-11')} />
      {!compact && <span className="min-w-0 font-display text-[16px] font-extrabold leading-tight text-white">{user.companyName}</span>}
    </span>)
  return compact ? <Logo light size={36} iconOnly={iconOnly} /> : <Logo light />
}

function Shell({ children }: { children: ReactNode }) {
  const { user, can, logout } = useSession()
  const pathname = usePathname(); const [open, setOpen] = useState(false)
  const base = `/c/${user.companySlug}`
  const isDriver = user.roles.includes('DRIVER') && !user.roles.includes('COMPANY_ADMIN') && !user.roles.includes('DISPATCHER')
  const isShop = user.roles.includes('CLIENT') && !can('dashboard.read')
  const alerts = useQuery<{ alerts: { severity: string }[] }>({ queryKey: ['alerts-count'], queryFn: () => get('/alerts'), enabled: can('alerts.read'), refetchInterval: 60_000 })
  const critical = alerts.data?.alerts.filter((a) => a.severity === 'critical').length ?? 0
  const total = alerts.data?.alerts.length ?? 0
  useEffect(() => setOpen(false), [pathname])

  // Un livreur utilise son tableau de bord mobile dédié, pas la console de gestion.
  if (isDriver) return <div className="min-h-screen bg-paper">{children}</div>

  const items = NAV.filter((n) => (n.perm ? can(n.perm) : true) && (isShop ? n.shop || n.href === 'shipments' || n.href === 'finance' : true))
  const label = (n: NavItem) => (n.href === 'finance' && isShop ? 'Mon COD' : n.href === 'shipments' && isShop ? 'Mes colis' : n.label)
  const name = fullName(user.firstName, user.lastName) || user.email

  const Nav = ({ labels }: { labels: boolean }) => (
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Navigation principale">
      {items.map((n) => {
        const href = `${base}/${n.href}`; const active = pathname.startsWith(href)
        return <Link key={n.href} href={href} aria-current={active ? 'page' : undefined} title={label(n)}
          className={cn('relative flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold transition', !labels && 'justify-center px-0', active ? 'bg-white/14 text-white' : 'text-white/65 hover:bg-white/8 hover:text-white')}>
          <n.icon className={cn('h-[18px] w-[18px] shrink-0', active && 'text-brand-accent')} /><span className={cn(!labels && 'sr-only')}>{label(n)}</span>
          {n.href === 'alerts' && total > 0 && <span className={cn('rounded-full px-1.5 text-[11px] font-bold leading-5 text-white', critical ? 'bg-rose-500' : 'bg-amber-500', labels ? 'ml-auto' : 'absolute right-1.5 top-1.5')}>{total}</span>}
        </Link>
      })}
      {(user.roles.includes('COMPANY_ADMIN') || user.roles.includes('DISPATCHER')) && <Link href={`${base}/driver`} title="Vue livreur" className={cn('flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold text-white/65 hover:bg-white/8 hover:text-white', !labels && 'justify-center px-0')}><Smartphone className="h-[18px] w-[18px]" /><span className={cn(!labels && 'sr-only')}>Vue livreur</span></Link>}
    </nav>
  )
  const Footer = ({ labels }: { labels: boolean }) => (
    <div className="border-t border-white/10 p-3">
      <div className={cn('flex items-center gap-3', !labels && 'justify-center')}>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-accent font-bold text-white" title={name}>{initials(name)}</span>
        {labels && <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{name}</p><p className="truncate text-xs text-white/55">{ROLE_LABELS[user.roles[0]] ?? ''} · {user.companyName}</p></div>}
      </div>
      <button onClick={logout} title="Se déconnecter" className={cn('mt-2 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-white/65 hover:bg-white/8 hover:text-white', !labels && 'justify-center')}><LogOut className="h-4 w-4" /><span className={cn(!labels && 'sr-only')}>Se déconnecter</span></button>
    </div>
  )

  return (
    <div className="min-h-screen md:grid md:grid-cols-[76px_1fr] lg:grid-cols-[264px_1fr]">
      {/* Tablette : barre d'icônes · ordinateur : menu complet */}
      <aside className="sticky top-0 hidden h-screen flex-col bg-brand md:flex lg:hidden"><div className="flex justify-center px-2 pb-1 pt-5"><Brand compact iconOnly /></div><Nav labels={false} /><Footer labels={false} /></aside>
      <aside className="sticky top-0 hidden h-screen flex-col bg-brand lg:flex"><div className="px-5 pb-2 pt-6"><Brand /></div><Nav labels /><Footer labels /></aside>

      {/* Téléphone : barre du haut + menu coulissant */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-brand px-4 py-3 text-white md:hidden" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
        <Brand compact />
        <div className="flex items-center gap-1">
          {can('alerts.read') && <Link href={`${base}/alerts`} aria-label={`Alertes (${total})`} className="relative rounded-lg p-2 hover:bg-white/10"><Bell className="h-6 w-6" />{total > 0 && <span className={cn('absolute right-0.5 top-0.5 rounded-full px-1.5 text-[11px] font-bold leading-4', critical ? 'bg-rose-500' : 'bg-amber-500')}>{total}</span>}</Link>}
          <button onClick={() => setOpen(true)} aria-label="Ouvrir le menu" className="rounded-lg p-2 hover:bg-white/10"><Menu className="h-6 w-6" /></button>
        </div>
      </header>
      {open && <div className="fixed inset-0 z-50 md:hidden"><div className="absolute inset-0 bg-ink/50" onClick={() => setOpen(false)} />
        <div className="absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] animate-slide-left flex-col bg-brand" style={{ animation: 'rise .2s ease-out' }}>
          <button onClick={() => setOpen(false)} aria-label="Fermer le menu" className="absolute right-3 top-3 rounded-lg p-2 text-white/70 hover:bg-white/10"><X className="h-5 w-5" /></button>
          <div className="px-5 pb-2 pt-6"><Brand /></div><Nav labels /><Footer labels /></div></div>}

      <main className="min-w-0 px-4 py-5 sm:px-6 md:px-8 lg:px-10 lg:py-9"><div className="mx-auto max-w-[1240px] animate-rise">{children}</div></main>
    </div>
  )
}

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter(); const { slug } = useParams<{ slug: string }>()
  const me = useMe()
  useEffect(() => {
    if (me.error instanceof ApiError && me.error.status === 401) router.replace(`/c/${slug}/login`)
    if (me.data && me.data.companySlug !== slug) router.replace(homePathForRole(me.data.roles[0], me.data.companySlug))
  }, [me.error, me.data, slug, router])

  if (me.isLoading || !me.data || me.data.companySlug !== slug) return <div className="p-10"><Skeleton className="mx-auto h-10 w-64" /></div>
  return <SessionProvider user={me.data}><Shell>{children}</Shell></SessionProvider>
}
