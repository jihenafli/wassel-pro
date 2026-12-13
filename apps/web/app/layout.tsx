import type { Metadata, Viewport } from 'next'
import './globals.css'
import { Providers } from '@/components/providers'

export const metadata: Metadata = {
  title: { default: 'WASSEL PRO — Gestion de livraison et de COD', template: '%s · WASSEL PRO' },
  description: 'Chaque colis, chaque dinar : la plateforme des sociétés de livraison en Tunisie pour suivre les colis, les livreurs et le paiement à la livraison.',
  applicationName: 'WASSEL PRO',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg' },
}
export const viewport: Viewport = { themeColor: '#101d35', width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="fr"><body><Providers>{children}</Providers></body></html>
}
