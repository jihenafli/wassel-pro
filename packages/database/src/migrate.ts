/**
 * Applique les migrations SQL versionnées (migrations/*.sql) puis les données de référence.
 *   npm run migrate -w @wassel/database            # applique ce qui manque
 *   npm run migrate -w @wassel/database -- --reset # DÉVELOPPEMENT : repart d'une base vide
 */
import fs from 'fs'
import path from 'path'
import { Client } from 'pg'
import { adminUrl } from './env'
import { applyReferenceData } from './reference-data'

const MIGRATIONS_DIR = path.resolve(__dirname, '../migrations')

async function main() {
  const reset = process.argv.includes('--reset')
  if (reset && process.env.NODE_ENV === 'production') throw new Error('--reset est interdit en production')

  const client = new Client({ connectionString: adminUrl() })
  await client.connect()
  try {
    if (reset) {
      await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;')
      console.log('• Schéma public réinitialisé')
    }
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`)
    const applied = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name))

    const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()
    for (const file of files) {
      if (applied.has(file)) { console.log(`• ${file} — déjà appliquée`); continue }
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8')
      await client.query('BEGIN')
      try {
        await client.query(sql)
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file])
        await client.query('COMMIT')
        console.log(`✓ ${file} appliquée`)
      } catch (error) {
        await client.query('ROLLBACK')
        throw new Error(`Échec de ${file} : ${(error as Error).message}`)
      }
    }

    // Mot de passe du rôle applicatif (défini hors des fichiers SQL versionnés).
    const appPassword = process.env.APP_DB_PASSWORD
    if (!appPassword) throw new Error('APP_DB_PASSWORD est manquante (voir .env.example)')
    const literal = (await client.query('SELECT quote_literal($1) AS v', [appPassword])).rows[0].v
    await client.query(`ALTER ROLE wassel_app WITH LOGIN PASSWORD ${literal}`)

    await applyReferenceData(client)
    console.log('✓ Données de référence à jour (permissions, gouvernorats, délégations)')
  } finally {
    await client.end()
  }
}

main().catch((error) => { console.error(`✗ ${error.message}`); process.exit(1) })
