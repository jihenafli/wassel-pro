import Link from 'next/link'
import { Logo } from '@/components/ui/misc'

export const metadata = { title: 'Politique de confidentialité' }

export default function Page() {
  return (
    <div className="min-h-screen bg-paper"><header className="mx-auto max-w-3xl px-6 py-5"><Link href="/"><Logo /></Link></header>
      <main className="mx-auto max-w-3xl px-6 pb-20 pt-6"><h1 className="text-[34px] font-extrabold">Politique de confidentialité</h1>
        <div className="sheet mt-6 p-6 text-sm leading-7 text-mute">
          <p className="rounded-lg bg-amber-50 p-3 font-semibold text-amber-900">Contenu à compléter par la société de livraison.</p>
          <p className="mt-4">Cette page est un emplacement prévu pour le texte juridique propre à chaque société (identité de l’éditeur, mentions légales, traitement des données personnelles, responsabilités, litiges). Aucun texte juridique n’est fourni par défaut afin de ne pas présenter comme valable un contenu non vérifié.</p>
        </div>
      </main>
    </div>
  )
}
