'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Sparkles } from 'lucide-react'
import { calculateCOD, parseDTToMillimes } from '@wassel/shared'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/field'
import { ErrorNote } from '@/components/ui/misc'
import { get, post } from '@/lib/api'
import { money } from '@/lib/format'
import { useSession } from '@/lib/session'

interface Values { clientId: string; recipientName: string; recipientPhone: string; recipientPhone2: string; governorate: string; delegation: string; address: string; description: string; codAmount: string; deliveryFee: string; feePayer: 'SENDER' | 'RECIPIENT'; instructions: string }
interface Zone { name: string; delegations: string[] }
interface Suggestion { configured: boolean; suggestion: { governorate: string | null; delegation: string | null; street: string | null; landmark: string | null; phone: string | null; confidence: number } | null; message: string }

export function ShipmentFormDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, can } = useSession(); const qc = useQueryClient()
  const staff = can('clients.read')
  const [serverError, setServerError] = useState('')
  const [free, setFree] = useState(''); const [ai, setAi] = useState<Suggestion | null>(null); const [aiBusy, setAiBusy] = useState(false)
  const { register, handleSubmit, watch, setValue, reset, setError, formState: { errors, isSubmitting } } = useForm<Values>({ defaultValues: { feePayer: 'RECIPIENT', governorate: '', delegation: '', clientId: '', codAmount: '', deliveryFee: '' } })
  const zones = useQuery<Zone[]>({ queryKey: ['zones'], queryFn: () => get('/reference/governorates'), enabled: open, staleTime: Infinity })
  const clients = useQuery<{ id: string; name: string }[]>({ queryKey: ['clients-lite'], queryFn: () => get('/clients'), enabled: open && staff })
  const gov = watch('governorate'); const cod = parseDTToMillimes(watch('codAmount') ?? '') ; const fee = parseDTToMillimes(watch('deliveryFee') ?? '')
  const payer = watch('feePayer')
  const preview = cod !== null && fee !== null && fee > 0 ? calculateCOD({ codAmount: cod, deliveryFee: fee, feePayer: payer }) : null

  const create = useMutation({ mutationFn: (body: any) => post('/shipments', body), onSuccess: () => { toast.success('Colis créé'); qc.invalidateQueries({ queryKey: ['shipments'] }); reset(); setAi(null); setFree(''); onClose() } })

  const onSubmit = handleSubmit(async (v) => {
    setServerError('')
    const codM = parseDTToMillimes(v.codAmount), feeM = parseDTToMillimes(v.deliveryFee)
    if (codM === null) return setError('codAmount', { message: 'Montant invalide (ex. 45,500)' })
    if (feeM === null) return setError('deliveryFee', { message: 'Montant invalide (ex. 7)' })
    try {
      await create.mutateAsync({
        clientId: v.clientId || undefined, recipientName: v.recipientName, recipientPhone: v.recipientPhone, recipientPhone2: v.recipientPhone2 || undefined,
        governorate: v.governorate, delegation: v.delegation || undefined, address: v.address, description: v.description || undefined,
        codAmount: codM, deliveryFee: v.deliveryFee.trim() === '' ? undefined : feeM, feePayer: v.feePayer, instructions: v.instructions || undefined,
      })
    } catch (e) { setServerError((e as Error).message) }
  })

  async function analyse() {
    setAiBusy(true); setAi(null)
    try { setAi(await post<Suggestion>('/ai/parse-address', { address: free })) } catch (e) { toast.error((e as Error).message) } finally { setAiBusy(false) }
  }
  function applySuggestion() {
    const s = ai?.suggestion; if (!s) return
    if (s.governorate) setValue('governorate', s.governorate)
    if (s.delegation) setTimeout(() => setValue('delegation', s.delegation!), 0)
    setValue('address', [s.street, s.landmark].filter(Boolean).join(' — ') || free)
    if (s.phone) setValue('recipientPhone', s.phone)
    setAi(null); toast.success('Suggestion appliquée : vérifiez les champs')
  }

  return (
    <Dialog open={open} onClose={onClose} wide title="Nouveau colis" description="Le numéro de suivi est généré automatiquement."
      footer={<><Button variant="secondary" onClick={onClose}>Annuler</Button><Button form="shipment-form" type="submit" loading={isSubmitting}>Créer le colis</Button></>}>
      <form id="shipment-form" onSubmit={onSubmit} className="space-y-5" noValidate>
        {serverError && <ErrorNote message={serverError} />}
        {staff && <Field label="Boutique expéditrice" optional>{(p) => <Select {...p} {...register('clientId')}><option value="">— Aucune —</option>{clients.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field>}

        <div className="rounded-xl border border-dashed border-line bg-paper/60 p-4">
          <Field label="Adresse en texte libre" optional hint="Français, arabe ou darija écrite. Le résultat est une suggestion que vous confirmez.">
            {(p) => <div className="flex gap-2"><Input {...p} value={free} onChange={(e) => setFree(e.target.value)} placeholder="ex. rue hbib bourguiba, sousse jawhara" /><Button type="button" variant="secondary" disabled={free.trim().length < 5} loading={aiBusy} onClick={analyse}><Sparkles className="h-4 w-4" />Lire</Button></div>}
          </Field>
          {ai && <div className="mt-3 rounded-lg bg-white p-3 text-sm ring-1 ring-line">
            <p className="text-mute">{ai.message}</p>
            {ai.suggestion && <><p className="mt-2 font-semibold">{[ai.suggestion.governorate, ai.suggestion.delegation, ai.suggestion.street, ai.suggestion.landmark].filter(Boolean).join(' · ') || 'Aucun champ reconnu'}</p>
              <p className="mt-1 text-xs text-mute">Confiance : {Math.round(ai.suggestion.confidence * 100)} %</p>
              <Button type="button" size="sm" variant="accent" className="mt-3" onClick={applySuggestion}>Utiliser cette suggestion</Button></>}
          </div>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nom du destinataire" error={errors.recipientName?.message}>{(p) => <Input {...p} {...register('recipientName', { required: 'Nom requis' })} />}</Field>
          <Field label="Téléphone" error={errors.recipientPhone?.message}>{(p) => <Input {...p} type="tel" inputMode="tel" {...register('recipientPhone', { required: 'Téléphone requis', minLength: { value: 8, message: 'Téléphone invalide' } })} />}</Field>
          <Field label="Téléphone secondaire" optional hint="Un second numéro réduit le risque d’échec.">{(p) => <Input {...p} type="tel" inputMode="tel" {...register('recipientPhone2')} />}</Field>
          <Field label="Gouvernorat" error={errors.governorate?.message}>{(p) => <Select {...p} {...register('governorate', { required: 'Gouvernorat requis', onChange: () => setValue('delegation', '') })}><option value="">Choisir…</option>{zones.data?.map((z) => <option key={z.name}>{z.name}</option>)}</Select>}</Field>
          <Field label="Délégation" optional>{(p) => <Select {...p} {...register('delegation')} disabled={!gov}><option value="">—</option>{zones.data?.find((z) => z.name === gov)?.delegations.map((d) => <option key={d}>{d}</option>)}</Select>}</Field>
          <Field label="Description du colis" optional>{(p) => <Input {...p} {...register('description')} />}</Field>
        </div>
        <Field label="Adresse complète" error={errors.address?.message}>{(p) => <Textarea {...p} rows={2} {...register('address', { required: 'Adresse requise', minLength: { value: 5, message: 'Adresse trop courte' } })} />}</Field>

        <fieldset className="rounded-xl border border-line p-4">
          <legend className="px-2 text-sm font-bold">Paiement à la livraison</legend>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Montant COD (DT)" error={errors.codAmount?.message}>{(p) => <Input {...p} inputMode="decimal" placeholder="0" {...register('codAmount')} />}</Field>
            <Field label="Frais de livraison (DT)" error={errors.deliveryFee?.message} hint="Vide = tarif par défaut">{(p) => <Input {...p} inputMode="decimal" placeholder="auto" {...register('deliveryFee')} />}</Field>
            <Field label="Frais payés par">{(p) => <Select {...p} {...register('feePayer')}><option value="RECIPIENT">Destinataire</option><option value="SENDER">Expéditeur</option></Select>}</Field>
          </div>
          {preview && <p className="mt-3 rounded-lg bg-brand-accent/10 px-3 py-2 text-sm">Le livreur encaissera <b>{money(preview.amountCollected)}</b> · net pour la boutique <b>{money(preview.netDueClient)}</b></p>}
        </fieldset>
        <Field label="Instructions de livraison" optional>{(p) => <Input {...p} {...register('instructions')} />}</Field>
      </form>
    </Dialog>
  )
}
