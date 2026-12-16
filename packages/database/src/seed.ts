/**
 * Données de DÉMONSTRATION — entièrement fictives. Ne jamais lancer en production.
 *   npm run db:seed
 * Comptes (mot de passe commun : voir DEMO_PASSWORD ci-dessous) :
 *   admin@wassel-demo.tn · dispatcher@wassel-demo.tn · finance@wassel-demo.tn · livreur@wassel-demo.tn · boutique@wassel-demo.tn
 *   admin@atlas-express.tn (seconde société, pour constater l'isolation des données)
 */
import { randomUUID } from 'crypto'
import * as argon2 from 'argon2'
import { Client } from 'pg'
import { calculateCOD, type RoleKey } from '@wassel/shared'
import { adminUrl } from './env'
import { bootstrapCompany } from './bootstrap-company'
import { applyReferenceData } from './reference-data'

export const DEMO_PASSWORD = 'Demo@Wassel2026'

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Le seed de démonstration est interdit en production')
  const db = new Client({ connectionString: adminUrl() })
  await db.connect()
  try {
    await applyReferenceData(db)
    const hash = await argon2.hash(DEMO_PASSWORD, { type: argon2.argon2id })
    await seedCompany(db, hash, { name: 'Wassel Demo Livraison', slug: 'wassel-demo', domain: 'wassel-demo.tn', rich: true })
    await seedCompany(db, hash, { name: 'Atlas Express', slug: 'atlas-express', domain: 'atlas-express.tn', rich: false })
    console.log(`\n✓ Seed terminé. Mot de passe de tous les comptes démo : ${DEMO_PASSWORD}`)
    console.log('  Société 1 : admin@wassel-demo.tn (+ dispatcher, finance, livreur, boutique)')
    console.log('  Société 2 : admin@atlas-express.tn')
  } finally { await db.end() }
}

async function seedCompany(db: Client, hash: string, c: { name: string; slug: string; domain: string; rich: boolean }) {
  if ((await db.query('SELECT 1 FROM companies WHERE slug = $1', [c.slug])).rowCount) { console.log(`• ${c.slug} existe déjà — ignorée`); return }
  const companyId = randomUUID()
  await db.query('BEGIN')
  try {
    await db.query("SELECT set_config('app.current_company_id', $1, true)", [companyId])
    const { adminUserId, roleIds } = await bootstrapCompany(db, {
      companyId, name: c.name, slug: c.slug, email: `contact@${c.domain}`, phone: '+216 71 000 000',
      admin: { email: `admin@${c.domain}`, passwordHash: hash, firstName: 'Admin', lastName: 'Démo' },
    })
    const addUser = async (email: string, first: string, last: string, role: RoleKey, clientId?: string) => {
      const { rows } = await db.query(
        `INSERT INTO users (company_id, email, password_hash, first_name, last_name, client_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [companyId, email, hash, first, last, clientId ?? null])
      await db.query('INSERT INTO user_roles (company_id, user_id, role_id) VALUES ($1,$2,$3)', [companyId, rows[0].id, roleIds[role]])
      return rows[0].id as string
    }

    const shop = (await db.query(
      `INSERT INTO clients (company_id, name, email, phone, city, governorate) VALUES ($1,$2,$3,$4,'Tunis','Tunis') RETURNING id`,
      [companyId, 'Boutique Démo Mode', `boutique@${c.domain}`, '+216 22 111 222'])).rows[0].id
    const shop2 = (await db.query(
      `INSERT INTO clients (company_id, name, phone, city, governorate) VALUES ($1,'Maison Démo Déco','+216 98 333 444','Sousse','Sousse') RETURNING id`, [companyId])).rows[0].id

    const driverUser = await addUser(`livreur@${c.domain}`, 'Karim', 'Livreur', 'DRIVER')
    const driver1 = (await db.query(
      `INSERT INTO drivers (company_id, user_id, first_name, last_name, phone, email) VALUES ($1,$2,'Karim','Livreur','+216 55 123 456',$3) RETURNING id`,
      [companyId, driverUser, `livreur@${c.domain}`])).rows[0].id
    const driver2 = (await db.query(
      `INSERT INTO drivers (company_id, first_name, last_name, phone) VALUES ($1,'Slim','Ben Salah','+216 50 765 432') RETURNING id`, [companyId])).rows[0].id

    if (c.rich) {
      await addUser(`dispatcher@${c.domain}`, 'Nour', 'Dispatch', 'DISPATCHER')
      await addUser(`finance@${c.domain}`, 'Mariem', 'Finance', 'FINANCE')
      await addUser(`boutique@${c.domain}`, 'Boutique', 'Démo', 'CLIENT', shop)
    }

    let n = 0
    const create = async (clientId: string | null, name: string, gov: string, cod: number, fee: number, payer: 'SENDER' | 'RECIPIENT',
                          steps: string[], driverId: string | null) => {
      n += 1
      const tracking = `WSL-${String(n).padStart(6, '0')}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
      const status = steps[steps.length - 1] ?? 'CREATED'
      const { rows } = await db.query(
        `INSERT INTO shipments (company_id, tracking_number, client_id, recipient_name, recipient_phone, governorate, address, cod_amount,
           delivery_fee, fee_payer, status, assigned_driver_id, created_by, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13, now() - ($14 || ' hours')::interval) RETURNING id`,
        [companyId, tracking, clientId, name, `2${n}123456`, gov, `${n + 10} avenue de la République`, cod, fee, payer, status, driverId, adminUserId, String(n * 7)])
      const id = rows[0].id
      let prev: string | null = null
      for (const s of ['CREATED', ...steps]) {
        await db.query(`INSERT INTO shipment_events (company_id, shipment_id, old_status, new_status, user_id, driver_id) VALUES ($1,$2,$3,$4,$5,$6)`,
          [companyId, id, prev, s, adminUserId, driverId])
        prev = s
      }
      if (status === 'DELIVERED' && driverId) {
        const k = calculateCOD({ codAmount: cod, deliveryFee: fee, feePayer: payer })
        const t = (await db.query(
          `INSERT INTO cod_transactions (company_id, shipment_id, driver_id, client_id, amount_collected, cod_amount, delivery_fee, company_kept, net_due_client)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
          [companyId, id, driverId, clientId, k.amountCollected, k.codAmount, k.deliveryFee, k.companyKept, k.netDueClient])).rows[0].id
        await db.query(
          `INSERT INTO financial_ledger_entries (company_id, reference, kind, amount, description, entity, entity_id, author_id)
           VALUES ($1,$2,'COD_COLLECTED',$3,$4,'cod_transactions',$5,$6)`, [companyId, `COD-${tracking}`, k.amountCollected, `Encaissement COD ${tracking}`, t, adminUserId])
      }
    }
    await db.query(`UPDATE number_sequences SET current = $1 WHERE name = 'shipment_tracking'`, [c.rich ? 14 : 3])

    const D = ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED']
    await create(shop, 'Amel Trabelsi', 'Tunis', 89_500, 7_000, 'RECIPIENT', D, driver1)
    await create(shop, 'Youssef Gharbi', 'Ariana', 45_000, 7_000, 'SENDER', D, driver1)
    await create(shop2, 'Rim Jlassi', 'Sousse', 120_000, 8_000, 'RECIPIENT', D, driver2)
    if (c.rich) {
      await create(shop, 'Mehdi Ayari', 'Ben Arous', 65_000, 7_000, 'RECIPIENT', ['PICKED_UP', 'OUT_FOR_DELIVERY'], driver1)
      await create(shop, 'Ines Khemiri', 'Tunis', 38_000, 7_000, 'RECIPIENT', ['PICKED_UP', 'OUT_FOR_DELIVERY'], driver1)
      await create(shop2, 'Walid Hamdi', 'Monastir', 150_000, 9_000, 'RECIPIENT', ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERY_FAILED'], driver2)
      await create(shop2, 'Sana Mejri', 'Sfax', 0, 9_000, 'RECIPIENT', ['PICKED_UP', 'AT_WAREHOUSE'], driver2)
      await create(shop, 'Hatem Bouzid', 'Manouba', 52_000, 7_000, 'SENDER', ['PICKED_UP'], driver1)
      await create(shop, 'Lamia Saidi', 'Tunis', 29_000, 7_000, 'RECIPIENT', [], null)
      await create(shop, 'Fares Dridi', 'Nabeul', 77_000, 8_000, 'RECIPIENT', [], null)
      await create(shop2, 'Olfa Rezgui', 'Bizerte', 99_000, 8_000, 'SENDER', [], null)
      await create(shop, 'Anis Chaouch', 'Tunis', 33_000, 7_000, 'RECIPIENT', ['CANCELLED'], null)
      await create(shop2, 'Dorra Ferchichi', 'Mahdia', 58_000, 8_000, 'RECIPIENT', ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'], driver2)
    }
    if (c.rich) {
      // Planning de démonstration (aujourd'hui) et quelques positions GPS fictives autour de Tunis.
      const tomorrow = (await db.query(`SELECT ((now() AT TIME ZONE 'Africa/Tunis')::date + 1)::text AS d`)).rows[0].d
      const ship = (await db.query(`SELECT id FROM shipments WHERE assigned_driver_id = $1 AND status IN ('PICKED_UP','OUT_FOR_DELIVERY') ORDER BY created_at LIMIT 3`, [driver1])).rows
      let pos = 0
      for (const sh of ship) { pos += 1; await db.query(`INSERT INTO driver_plan_items (company_id, driver_id, shipment_id, plan_date, position, added_by) VALUES ($1,$2,$3,$4::date,$5,$6)`, [companyId, driver1, sh.id, tomorrow, pos, driverUser]) }
      const route: [number, number][] = [[36.8065, 10.1815], [36.8110, 10.1900], [36.8190, 10.2010], [36.8265, 10.2105]]
      for (const [i, [lat, lng]] of route.entries()) await db.query(`INSERT INTO driver_locations (company_id, driver_id, lat, lng, accuracy, recorded_at) VALUES ($1,$2,$3,$4,15, now() - ($5 || ' minutes')::interval)`, [companyId, driver1, lat, lng, String((route.length - i) * 4)])
    }
    if (c.rich) {
      // Karim est « en service » depuis 3 h (le suivi GPS de démonstration est cohérent avec ce service).
      await db.query(`INSERT INTO driver_shifts (company_id, driver_id, started_at) VALUES ($1, $2, now() - interval '3 hours')`, [companyId, driver1])
      // Deux demandes d'inscription en attente de validation (une boutique, un livreur).
      const pend = async (email: string, first: string, last: string, role: RoleKey, clientId?: string) => {
        const { rows } = await db.query(
          `INSERT INTO users (company_id, email, password_hash, first_name, last_name, client_id, is_active, approval_status) VALUES ($1,$2,$3,$4,$5,$6,false,'PENDING') RETURNING id`,
          [companyId, email, hash, first, last, clientId ?? null])
        await db.query('INSERT INTO user_roles (company_id, user_id, role_id) VALUES ($1,$2,$3)', [companyId, rows[0].id, roleIds[role]])
        return rows[0].id as string
      }
      const eline = (await db.query(`INSERT INTO clients (company_id, name, email, phone, city, is_active) VALUES ($1,'Eline Store (demande)',$2,'+216 22 555 666','Sousse',false) RETURNING id`, [companyId, `eline@${c.domain}`])).rows[0].id
      await pend(`eline@${c.domain}`, 'Eline', 'Store', 'CLIENT', eline)
      const nu = await pend(`achref@${c.domain}`, 'Achref', 'Afli', 'DRIVER')
      await db.query(`INSERT INTO drivers (company_id, user_id, first_name, last_name, phone, email, is_active) VALUES ($1,$2,'Achref','Afli','+216 50 111 222',$3,false)`, [companyId, nu, `achref@${c.domain}`])
    }
    await db.query('COMMIT')
    console.log(`✓ ${c.slug} créée`)
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  }
}

main().catch((e) => { console.error(`✗ ${e.message}`); process.exit(1) })
