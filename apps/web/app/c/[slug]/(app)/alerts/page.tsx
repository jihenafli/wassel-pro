'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CheckCircle2, Sparkles } from 'lucide-react'
import type { AlertItem } from '@wassel/shared'
import { Button } from '@/components/ui/button'
import { AlertCard } from '@/components/alerts'
import { EmptyState, ErrorNote, PageHeader, Skeleton } from '@/components/ui/misc'
import { get, post } from '@/lib/api'
import { useSession } from '@/lib/session'

/** Centre de contrôle : alertes calculées par des règles explicables sur les données réelles (pas de score opaque). */
export default function AlertsPage() {
  const { user } = useSession(); const qc = useQueryClient(); const base = `/c/${user.companySlug}`
  const [all, setAll] = useState(false)
  const q = useQuery<{ alerts: AlertItem[]; checkedAt: string; idleHour: number }>({ queryKey: ['alerts', all], queryFn: () => get(`/alerts${all ? '?all=1' : ''}`), refetchInterval: 60_000 })
  const sum = useQuery<{ configured: boolean; summary: string | null }>({ queryKey: ['alerts-summary'], queryFn: () => get('/alerts/summary'), staleTime: 5 * 60_000 })
  const ack = useMutation({ mutationFn: (key: string) => post('/alerts/ack', { key }), onSuccess: () => { toast.success('Alerte marquée comme traitée'); qc.invalidateQueries({ queryKey: ['alerts'] }); qc.invalidateQueries({ queryKey: ['alerts-count'] }) }, onError: (e) => toast.error((e as Error).message) })
  const list = q.data?.alerts ?? []

  return (
    <>
      <PageHeader title="Alertes et contrôle" description={q.data ? `Contrôle automatique des livreurs, des colis, de l’argent et de la sécurité. Alerte « aucune livraison » après ${q.data.idleHour} h 00 (réglable dans Paramètres).` : 'Contrôle automatique de votre activité.'}
        actions={<label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--brand-secondary-rgb))]" />Afficher aussi les alertes traitées</label>} />
      {sum.data?.summary && <section className="sheet mb-5 flex gap-3 border-brand-accent/40 bg-brand-accent/5 p-4 sm:p-5"><Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-brand-accent" /><div><h2 className="text-sm font-bold">Synthèse de l’assistant</h2><p className="mt-1 text-sm leading-6">{sum.data.summary}</p></div></section>}
      {q.isLoading && <div className="space-y-3"><Skeleton className="h-28" /><Skeleton className="h-28" /></div>}
      {q.error && <ErrorNote message={(q.error as Error).message} onRetry={() => q.refetch()} />}
      {q.data && list.length === 0 && <div className="sheet"><EmptyState icon={CheckCircle2} title="Tout est normal" text="Aucun livreur en retard, aucun colis bloqué, aucune caisse en souffrance. Cette page se met à jour toute seule." /></div>}
      <div className="space-y-3">{list.map((a) => <AlertCard key={a.key} a={a} base={base} busy={ack.isPending && ack.variables === a.key} onAck={() => ack.mutate(a.key)} />)}</div>
      {q.data && <p className="mt-6 text-xs text-mute">Dernière vérification : {new Date(q.data.checkedAt).toLocaleTimeString('fr-TN', { hour: '2-digit', minute: '2-digit' })}. Chaque alerte indique la règle qui la déclenche ; une alerte traitée est masquée pour la journée et tracée dans le journal d’audit.</p>}
    </>
  )
}
