'use client'

import { useQuery } from '@tanstack/react-query'
import { ClipboardList } from 'lucide-react'
import { EmptyState, ErrorNote, PageHeader, TableSkeleton } from '@/components/ui/misc'
import { Table } from '@/components/data'
import { get } from '@/lib/api'
import { dateTime } from '@/lib/format'

const LABELS: Record<string, string> = {
  'auth.login': 'Connexion', 'auth.logout': 'Déconnexion', 'auth.password_changed': 'Mot de passe modifié', 'company.registered': 'Société créée', 'company.updated': 'Société modifiée',
  'shipment.created': 'Colis créé', 'shipment.status_changed': 'Changement de statut', 'shipment.assigned': 'Colis affecté', 'shipment.reassigned': 'Colis réaffecté', 'shipment.deleted': 'Colis supprimé', 'shipment.imported': 'Import CSV',
  'finance.cash_collection': 'Remise de caisse', 'finance.settlement_created': 'Règlement créé', 'finance.settlement_payment': 'Paiement boutique', 'finance.reversal': 'Contre-écriture',
  'user.created': 'Utilisateur créé', 'driver.created': 'Livreur créé', 'client.created': 'Boutique créée',
}

export default function AuditPage() {
  const q = useQuery<any[]>({ queryKey: ['audit'], queryFn: () => get('/audit') })
  return (
    <>
      <PageHeader title="Journal d’audit" description="Les actions sensibles, horodatées et attribuées. Ce journal n’est pas modifiable." />
      <div className="sheet overflow-hidden">
        {q.isLoading ? <TableSkeleton /> : q.error ? <div className="p-5"><ErrorNote message={(q.error as Error).message} /></div> : q.data!.length === 0 ? <EmptyState icon={ClipboardList} title="Aucune action enregistrée" /> :
          <Table head={['Date', 'Action', 'Par', 'Détail']}>
            {q.data!.map((a) => <tr key={a.id}><td className="td whitespace-nowrap text-mute">{dateTime(a.createdAt)}</td><td className="td font-semibold">{LABELS[a.action] ?? a.action}</td><td className="td">{a.actorName?.trim() || '—'}</td><td className="td max-w-xs truncate text-xs text-mute">{a.metadata ? JSON.stringify(a.metadata) : ''}</td></tr>)}
          </Table>}
      </div>
    </>
  )
}
