'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** Champ de suivi réel : redirige vers /tracking?t=… qui interroge l'API publique. */
export function TrackingBox({ dark, defaultValue = '' }: { dark?: boolean; defaultValue?: string }) {
  const router = useRouter()
  const [value, setValue] = useState(defaultValue)
  const submit = (e: React.FormEvent) => { e.preventDefault(); const v = value.trim(); if (v) router.push(`/tracking?t=${encodeURIComponent(v)}`) }
  return (
    <form onSubmit={submit} role="search" className={`flex w-full max-w-xl items-center gap-2 rounded-2xl p-1.5 ${dark ? 'bg-white/10 ring-1 ring-white/20' : 'border border-line bg-white shadow-sheet'}`}>
      <Search className={`ml-3 h-5 w-5 shrink-0 ${dark ? 'text-white/60' : 'text-mute'}`} aria-hidden />
      <label htmlFor="track" className="sr-only">Numéro de suivi</label>
      <input id="track" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Numéro de suivi, ex. WSL-000123-AB7K2P" autoComplete="off" autoCapitalize="characters" spellCheck={false}
        className={`h-11 min-w-0 flex-1 bg-transparent px-1 text-base font-semibold tracking-wide outline-none placeholder:font-normal placeholder:tracking-normal ${dark ? 'text-white placeholder:text-white/45' : 'text-ink placeholder:text-mute/70'}`} />
      <Button type="submit" variant="accent" size="md">Suivre</Button>
    </form>
  )
}
