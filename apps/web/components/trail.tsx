import { ArrowDown } from 'lucide-react'
import { cn } from '@/lib/cn'

/**
 * Schéma pédagogique du circuit d'un dinar de COD, avec l'exemple du cahier des charges
 * (produit 100 DT, frais 8 DT payés par le destinataire). Ce n'est pas une statistique : c'est une illustration.
 */
export function MoneyTrail({ dark, className }: { dark?: boolean; className?: string }) {
  const steps = [
    { who: 'Destinataire', what: 'Paie à la livraison', amount: '108,000 DT', note: 'produit 100 + frais 8' },
    { who: 'Livreur', what: 'Garde la somme en caisse', amount: '108,000 DT', note: 'suivie colis par colis' },
    { who: 'Société', what: 'Valide la remise de caisse', amount: '8,000 DT', note: 'frais de livraison conservés' },
    { who: 'Boutique', what: 'Reçoit son règlement', amount: '100,000 DT', note: 'net à reverser, partiel ou total' },
  ]
  return (
    <ol className={cn('relative space-y-1', className)} aria-label="Exemple de circuit du COD">
      {steps.map((s, i) => (
        <li key={s.who}>
          <div className={cn('flex items-center justify-between gap-4 rounded-2xl border px-4 py-3.5', dark ? 'border-white/12 bg-white/[.06]' : 'border-line bg-white shadow-sheet')}>
            <div className="min-w-0">
              <p className={cn('text-xs font-semibold', dark ? 'text-brand-accent' : 'text-brand-accent')}>{s.who}</p>
              <p className={cn('truncate text-sm font-semibold', dark ? 'text-white' : 'text-ink')}>{s.what}</p>
              <p className={cn('text-xs', dark ? 'text-white/55' : 'text-mute')}>{s.note}</p>
            </div>
            <p className={cn('whitespace-nowrap font-display text-xl font-extrabold', dark ? 'text-white' : 'text-ink')}>{s.amount}</p>
          </div>
          {i < steps.length - 1 && <div className="flex justify-center py-1"><ArrowDown className={cn('h-4 w-4', dark ? 'text-white/35' : 'text-mute/50')} /></div>}
        </li>
      ))}
    </ol>
  )
}
