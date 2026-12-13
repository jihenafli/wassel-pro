import { config } from 'dotenv'
import path from 'path'

// Charge le .env à la racine du monorepo (sans écraser les variables déjà définies).
config({ path: path.resolve(__dirname, '../../../.env') })

export function adminUrl(): string {
  const url = process.env.DATABASE_ADMIN_URL || process.env.DIRECT_URL
  if (!url) throw new Error('DATABASE_ADMIN_URL est manquante (voir .env.example)')
  return url
}
