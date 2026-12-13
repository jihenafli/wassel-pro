'use client'

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { FileUp } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { ErrorNote } from '@/components/ui/misc'
import { api } from '@/lib/api'

interface Preview { total: number; validCount: number; rejected: { line: number; errors: string[] }[] }
const TEMPLATE = 'recipient_name,recipient_phone,recipient_phone2,governorate,delegation,address,description,cod_amount,delivery_fee,fee_payer,instructions,client\nAmel Trabelsi,22123456,,Tunis,La Marsa,12 rue de la Paix,Robe,89.500,7,RECIPIENT,Appeler avant,\n'

export function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const [file, setFile] = useState<File | null>(null); const [preview, setPreview] = useState<Preview | null>(null)
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const reset = () => { setFile(null); setPreview(null); setError('') }

  async function analyse(f: File) {
    setFile(f); setPreview(null); setError(''); setBusy(true)
    try { const form = new FormData(); form.append('file', f); setPreview(await api<Preview>('/import/shipments/preview', { method: 'POST', form })) } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  async function confirm() {
    if (!file) return; setBusy(true); setError('')
    try {
      const form = new FormData(); form.append('file', file)
      const r = await api<{ created: number }>('/import/shipments', { method: 'POST', form })
      toast.success(`${r.created} colis importé${r.created > 1 ? 's' : ''}`); qc.invalidateQueries({ queryKey: ['shipments'] }); reset(); onClose()
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const download = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([TEMPLATE], { type: 'text/csv' })); a.download = 'modele-import-colis.csv'; a.click() }

  return (
    <Dialog open={open} onClose={() => { reset(); onClose() }} wide title="Importer des colis (CSV)" description="Aperçu obligatoire : les lignes invalides sont listées et ne bloquent pas les lignes valides."
      footer={<><Button variant="secondary" onClick={download}>Télécharger le modèle</Button><Button onClick={confirm} loading={busy} disabled={!preview || preview.validCount === 0}>Importer {preview?.validCount ?? 0} colis</Button></>}>
      <label className="flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed border-line bg-paper/50 px-6 py-10 text-center transition hover:border-brand-accent">
        <FileUp className="h-8 w-8 text-brand-accent" /><span className="mt-3 font-semibold">{file ? file.name : 'Choisir un fichier CSV'}</span><span className="mt-1 text-xs text-mute">Séparateur virgule ou point-virgule · 1000 lignes maximum · montants en DT</span>
        <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => e.target.files?.[0] && analyse(e.target.files[0])} />
      </label>
      {error && <div className="mt-4"><ErrorNote message={error} /></div>}
      {preview && <div className="mt-5 space-y-3">
        <p className="text-sm"><b className="text-emerald-700">{preview.validCount} ligne(s) valide(s)</b> sur {preview.total}{preview.rejected.length > 0 && <> · <b className="text-rose-700">{preview.rejected.length} rejetée(s)</b></>}</p>
        {preview.rejected.length > 0 && <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded-xl border border-line text-sm">{preview.rejected.map((r) => <li key={r.line} className="px-4 py-2.5"><b>Ligne {r.line}</b> <span className="text-mute">— {r.errors.join(' ; ')}</span></li>)}</ul>}
      </div>}
    </Dialog>
  )
}
