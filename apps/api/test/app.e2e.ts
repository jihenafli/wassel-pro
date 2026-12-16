import { execSync } from 'child_process'
import path from 'path'
import { Pool } from 'pg'
import type { INestApplication } from '@nestjs/common'
import { ApiClient } from './client'

let app: INestApplication
let admin: Pool        // connexion propriÃ©taire (prÃ©paration uniquement)
let appRole: Pool      // connexion du rÃ´le applicatif, soumis Ã  la RLS
let A: ApiClient, B: ApiClient

const PASSWORD = 'MotDePasse2026!'
const data = (r: any) => r.body.data

async function registerCompany(client: ApiClient, name: string, email: string) {
  const res = await client.post('/auth/register', { companyName: name, firstName: 'Admin', lastName: name, email, password: PASSWORD })
  expect(res.status).toBe(201)
  return data(res).user
}

const shipmentBody = (over: any = {}) => ({
  recipientName: 'Ahmed Ben Ali', recipientPhone: '22111222', governorate: 'Tunis', address: '12 rue de Marseille',
  codAmount: 100_000, deliveryFee: 8_000, feePayer: 'RECIPIENT', ...over,
})


beforeAll(async () => {
  const originalAdminUrl = process.env.DATABASE_ADMIN_URL
  const originalAppUrl = process.env.DATABASE_URL

  if (!originalAdminUrl || !originalAppUrl) {
    throw new Error('DATABASE_ADMIN_URL ou DATABASE_URL manquante dans .env')
  }

  const adminBase = new URL(originalAdminUrl)

  // SÃ©curitÃ© : les tests ne doivent jamais toucher une base distante.
  if (!['localhost', '127.0.0.1'].includes(adminBase.hostname)) {
    throw new Error(
      'Tests interdits : DATABASE_ADMIN_URL doit pointer vers PostgreSQL local',
    )
  }

  // Utiliser le port Docker local (5433) et forcer IPv4.
  const dbPort = adminBase.port || '5433'

  const rootUrl = new URL(originalAdminUrl)
  rootUrl.hostname = '127.0.0.1'
  rootUrl.port = dbPort
  rootUrl.pathname = '/postgres'

  const testAdminUrl = new URL(originalAdminUrl)
  testAdminUrl.hostname = '127.0.0.1'
  testAdminUrl.port = dbPort
  testAdminUrl.pathname = '/wassel_pro_test'

  const testAppUrl = new URL(originalAppUrl)
  testAppUrl.hostname = '127.0.0.1'
  testAppUrl.port = dbPort
  testAppUrl.pathname = '/wassel_pro_test'

  // Toutes les opÃ©rations suivantes utilisent uniquement la base de test.
  process.env.DATABASE_ADMIN_URL = testAdminUrl.toString()
  process.env.DIRECT_URL = testAdminUrl.toString()
  process.env.DATABASE_URL = testAppUrl.toString()

  const boot = new Pool({
    connectionString: rootUrl.toString(),
    connectionTimeoutMillis: 10000,
  })

  try {
    await boot.query(
      'DROP DATABASE IF EXISTS wassel_pro_test WITH (FORCE)',
    )
    await boot.query('CREATE DATABASE wassel_pro_test')
  } finally {
    await boot.end()
  }

  const testEnv = {
    ...process.env,
    DATABASE_ADMIN_URL: testAdminUrl.toString(),
    DIRECT_URL: testAdminUrl.toString(),
    DATABASE_URL: testAppUrl.toString(),
  }

  // Appliquer les migrations sur la base de test uniquement.
  execSync('npx tsx src/migrate.ts', {
    cwd: path.resolve(__dirname, '../../../packages/database'),
    env: testEnv,
    stdio: 'pipe',
  })

  admin = new Pool({
    connectionString: testAdminUrl.toString(),
  })

  appRole = new Pool({
    connectionString: testAppUrl.toString(),
  })

  const { createApp } = await import('../src/main')

  app = await createApp()
  await app.init()

  A = new ApiClient(app.getHttpServer())
  B = new ApiClient(app.getHttpServer())
}, 120_000)






afterAll(async () => { await app?.close(); await admin?.end(); await appRole?.end() })

describe('1. Deux sociÃ©tÃ©s indÃ©pendantes', () => {
  it('crÃ©e deux sociÃ©tÃ©s et deux administrateurs', async () => {
   const a = await registerCompany(A, 'Soci\u00e9t\u00e9 Alpha', 'admin@alpha.tn')
   const b = await registerCompany(B, 'Soci\u00e9t\u00e9 Beta', 'admin@beta.tn')
    expect(a.companyId).not.toBe(b.companyId)
    expect(a.roles).toContain('COMPANY_ADMIN')
    expect(data(await A.get('/auth/me')).companySlug).toBe('societe-alpha')
  })
  it('refuse un e-mail dÃ©jÃ  utilisÃ© et un mot de passe trop court', async () => {
    const c = new ApiClient(app.getHttpServer())
    expect((await c.post('/auth/register', { companyName: 'X Y', firstName: 'a', lastName: 'b', email: 'admin@alpha.tn', password: PASSWORD })).status).toBe(409)
    expect((await c.post('/auth/register', { companyName: 'X Y', firstName: 'a', lastName: 'b', email: 'n@n.tn', password: 'court' })).status).toBe(400)
  })
  it('connexion / dÃ©connexion / CSRF / mauvais mot de passe', async () => {
    const c = new ApiClient(app.getHttpServer())
    expect((await c.post('/auth/login', { email: 'admin@alpha.tn', password: 'mauvais' })).status).toBe(401)
    const ok = await c.post('/auth/login', { email: 'ADMIN@alpha.tn', password: PASSWORD })
    expect(ok.status).toBe(200)
    expect((await c.get('/auth/me')).status).toBe(200)
    const noCsrf = await (require('supertest')(app.getHttpServer()).post('/api/auth/logout').set('Cookie', `session=${(c as any).cookies.session}`))
    expect(noCsrf.status).toBe(403)
    expect((await c.post('/auth/logout')).status).toBe(200)
    expect((await c.get('/auth/me')).status).toBe(401)
  })
  it('toute route mÃ©tier sans session renvoie 401', async () => {
    const c = new ApiClient(app.getHttpServer())
    for (const u of ['/shipments', '/clients', '/drivers', '/finance/ledger', '/dashboard/stats']) expect((await c.get(u)).status).toBe(401)
  })
})

describe('2. Isolation entre sociÃ©tÃ©s', () => {
  let shipmentA: string, clientA: string, driverA: string

  beforeAll(async () => {
    clientA = data(await A.post('/clients', { name: 'Boutique Alpha' })).id
    driverA = data(await A.post('/drivers', { firstName: 'Salah', lastName: 'Driver', phone: '98123456' })).id
    shipmentA = data(await A.post('/shipments', shipmentBody({ clientId: clientA }))).id
  })

  it('B ne voit rien de A (listes)', async () => {
    expect(data(await B.get('/shipments')).total).toBe(0)
    expect(data(await B.get('/clients'))).toHaveLength(0)
    expect(data(await B.get('/drivers'))).toHaveLength(0)
  })
  it('B ne peut ni lire, ni modifier, ni supprimer un colis de A', async () => {
    expect((await B.get(`/shipments/${shipmentA}`)).status).toBe(404)
    expect((await B.patch(`/shipments/${shipmentA}`, { recipientName: 'Pirate' })).status).toBe(404)
    expect((await B.post(`/shipments/${shipmentA}/status`, { newStatus: 'PICKED_UP' })).status).toBe(404)
    expect((await B.del(`/shipments/${shipmentA}`)).status).toBe(404)
    expect(data(await A.get(`/shipments/${shipmentA}`)).recipientName).toBe('Ahmed Ben Ali')
  })
  it('rÃ©fÃ©rences croisÃ©es refusÃ©es (client / livreur dâ€™une autre sociÃ©tÃ©)', async () => {
    expect((await B.post('/shipments', shipmentBody({ clientId: clientA }))).status).toBe(400)
    const own = data(await B.post('/shipments', shipmentBody()))
    expect((await B.post(`/shipments/${own.id}/assign`, { driverId: driverA })).status).toBe(400)
  })
  it('un companyId envoyÃ© par le client est ignorÃ©', async () => {
    const res = await B.post('/shipments', { ...shipmentBody(), companyId: data(await A.get('/auth/me')).companyId })
    expect(data(res).companyId).toBe(data(await B.get('/auth/me')).companyId)
  })
  it('RLS : le rÃ´le applicatif sans contexte sociÃ©tÃ© ne voit aucune ligne, avec contexte il ne voit que la sienne', async () => {
    expect((await appRole.query('SELECT count(*)::int AS n FROM shipments')).rows[0].n).toBe(0)
    const idA = data(await A.get('/auth/me')).companyId
    const c = await appRole.connect()
    try {
      await c.query('BEGIN'); await c.query("SELECT set_config('app.current_company_id', $1, true)", [idA])
      const { rows } = await c.query('SELECT DISTINCT company_id FROM shipments')
      expect(rows.map((r) => r.company_id)).toEqual([idA])
      await c.query('ROLLBACK')
    } finally { c.release() }
  })
})

describe('3-5. Colis, workflow, COD, idempotence', () => {
  let driver: string, client: string, ship: string, tracking: string

  it('crÃ©e boutique, livreur et colis puis affecte', async () => {
    client = data(await A.post('/clients', { name: 'Shop COD' })).id
    driver = data(await A.post('/drivers', { firstName: 'Hedi', lastName: 'Livreur', phone: '97123456' })).id
    const s = data(await A.post('/shipments', shipmentBody({ clientId: client })))
    ship = s.id; tracking = s.trackingNumber
    expect(tracking).toMatch(/^WSL-\d{6}-[A-Z2-9]{6}$/)
    expect((await A.post(`/shipments/${ship}/assign`, { driverId: driver })).status).toBe(201)
  })
  it('refuse les transitions invalides, accepte les valides', async () => {
    expect((await A.post(`/shipments/${ship}/status`, { newStatus: 'DELIVERED' })).status).toBe(400)
    expect((await A.post(`/shipments/${ship}/status`, { newStatus: 'PICKED_UP' })).status).toBe(201)
    expect((await A.post(`/shipments/${ship}/status`, { newStatus: 'OUT_FOR_DELIVERY' })).status).toBe(201)
    expect((await A.post(`/shipments/${ship}/status`, { newStatus: 'DELIVERY_FAILED' })).status).toBe(400) // motif requis
  })
  it('idempotence : la mÃªme action rejouÃ©e ne crÃ©e quâ€™un enregistrement', async () => {
    const key = 'idem-key-delivery-1'
    const r1 = await A.post(`/shipments/${ship}/status`, { newStatus: 'DELIVERED', idempotencyKey: key })
    const r2 = await A.post(`/shipments/${ship}/status`, { newStatus: 'DELIVERED', idempotencyKey: key })
    expect(r1.status).toBe(201); expect(r2.status).toBe(201); expect(data(r2).replayed).toBe(true)
    const detail = data(await A.get(`/shipments/${ship}`))
    expect(detail.events.filter((e: any) => e.newStatus === 'DELIVERED')).toHaveLength(1)
    const tx = data(await A.get('/finance/cod-transactions'))
    expect(tx.filter((t: any) => t.shipmentId === ship)).toHaveLength(1)
  })
  it('COD RECIPIENT : encaissÃ© 108 DT, net boutique 100 DT, sociÃ©tÃ© garde 8 DT', async () => {
    const t = data(await A.get('/finance/cod-transactions')).find((x: any) => x.shipmentId === ship)
    expect(t.amountCollected).toBe(108_000); expect(t.netDueClient).toBe(100_000); expect(t.companyKept).toBe(8_000)
  })
  it('COD SENDER : encaissÃ© = COD, net = COD âˆ’ frais', async () => {
    const s = data(await A.post('/shipments', shipmentBody({ clientId: client, feePayer: 'SENDER' })))
    await A.post(`/shipments/${s.id}/assign`, { driverId: driver })
    for (const st of ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED']) await A.post(`/shipments/${s.id}/status`, { newStatus: st })
    const t = data(await A.get('/finance/cod-transactions')).find((x: any) => x.shipmentId === s.id)
    expect(t.amountCollected).toBe(100_000); expect(t.netDueClient).toBe(92_000)
  })
})

describe('6-9. Caisse, rÃ¨glements, contre-Ã©criture', () => {
  let driver: string, client: string, txIds: string[], settlement: string

  beforeAll(async () => {
    const txs = data(await A.get('/finance/cod-transactions?status=COLLECTED'))
    txIds = txs.map((t: any) => t.id); driver = txs[0].driverId; client = txs[0].clientId
  })

  it('remise de caisse avec Ã©cart : attendu calculÃ© par le serveur', async () => {
    const res = await A.post('/finance/cash-collections', { driverId: driver, transactionIds: txIds, receivedAmount: 200_000, note: 'Ã‰cart test' })
    expect(res.status).toBe(201)
    expect(data(res).expectedAmount).toBe(208_000); expect(data(res).variance).toBe(-8_000)
    const again = await A.post('/finance/cash-collections', { driverId: driver, transactionIds: txIds, receivedAmount: 208_000 })
    expect(again.status).toBe(400) // dÃ©jÃ  remis
  })
  it('une remise validÃ©e nâ€™est plus modifiable (mÃªme directement en base)', async () => {
    const id = data(await A.get('/finance/cash-collections'))[0].id
    await expect(appRole.query('UPDATE cash_collections SET received_amount = 1 WHERE id = $1', [id])).rejects.toThrow()
    await expect(admin.query('UPDATE cash_collections SET received_amount = 1 WHERE id = $1', [id])).rejects.toThrow(/criture seule/)
    await expect(admin.query('DELETE FROM financial_ledger_entries')).rejects.toThrow(/criture seule/)
  })
  it('rÃ¨glement partiel puis total dâ€™une boutique', async () => {
    const res = await A.post('/finance/settlements', { clientId: client, transactionIds: txIds })
    expect(res.status).toBe(201); settlement = data(res).id; expect(data(res).netDue).toBe(192_000)
    const p1 = await A.post(`/finance/settlements/${settlement}/payments`, { amount: 100_000, mode: 'CASH' })
    expect(data(p1)).toMatchObject({ status: 'PARTIAL', remaining: 92_000 })
    expect((await A.post(`/finance/settlements/${settlement}/payments`, { amount: 100_000, mode: 'CASH' })).status).toBe(400) // dÃ©passement
    const p2 = await A.post(`/finance/settlements/${settlement}/payments`, { amount: 92_000, mode: 'TRANSFER', reference: 'VIR-1' })
    expect(data(p2)).toMatchObject({ status: 'PAID', remaining: 0 })
    expect((await A.get(`/finance/settlements/${settlement}/statement.pdf`)).status).toBe(200)
  })
  it('contre-Ã©criture Ã  la place dâ€™une modification', async () => {
    const entry = data(await A.get('/finance/ledger')).find((e: any) => e.kind === 'CASH_REMITTED')
    const rev = await A.post(`/finance/ledger/${entry.id}/reverse`, { reason: 'Erreur de saisie' })
    expect(rev.status).toBe(201); expect(data(rev).amount).toBe(-entry.amount)
    expect((await A.post(`/finance/ledger/${entry.id}/reverse`, { reason: 'Encore' })).status).toBe(400)
  })
  it('le journal dâ€™une sociÃ©tÃ© nâ€™est pas visible par lâ€™autre', async () => {
    expect(data(await B.get('/finance/ledger'))).toHaveLength(0)
  })
})

describe('10-11. Suppression logique et corbeille', () => {
  it('supprime logiquement, retrouve en corbeille, restaure ; aucun DELETE physique', async () => {
    const s = data(await A.post('/shipments', shipmentBody()))
    expect((await A.del(`/shipments/${s.id}`)).status).toBe(200)
    expect((await A.get(`/shipments/${s.id}`)).status).toBe(404)
    const trash = data(await A.get('/trash')); expect(trash.some((t: any) => t.id === s.id)).toBe(true)
    expect((await A.post(`/trash/shipments/${s.id}/restore`)).status).toBe(201)
    expect((await A.get(`/shipments/${s.id}`)).status).toBe(200)
    await expect(appRole.query('DELETE FROM shipments')).rejects.toThrow()
    await expect(admin.query('DELETE FROM shipments')).rejects.toThrow(/Suppression physique interdite/)
  })
})

describe('12. Permissions par rÃ´le', () => {
  let driverClient: ApiClient, otherShipment: string, myShipment: string

  it('un livreur ne voit que ses colis et nâ€™accÃ¨de pas Ã  la finance', async () => {
    const drv = data(await A.post('/drivers', { firstName: 'Karim', lastName: 'Mobile', phone: '96123456', email: 'karim@alpha.tn', password: PASSWORD }))
    driverClient = new ApiClient(app.getHttpServer())
    expect((await driverClient.post('/auth/login', { email: 'karim@alpha.tn', password: PASSWORD })).status).toBe(200)
    myShipment = data(await A.post('/shipments', shipmentBody({ recipientName: 'Pour Karim' }))).id
    otherShipment = data(await A.post('/shipments', shipmentBody({ recipientName: 'Pas pour Karim' }))).id
    await A.post(`/shipments/${myShipment}/assign`, { driverId: drv.id })
    const list = data(await driverClient.get('/shipments'))
    expect(list.data.map((s: any) => s.id)).toEqual([myShipment])
    expect((await driverClient.get(`/shipments/${otherShipment}`)).status).toBe(404)
    expect((await driverClient.get('/finance/ledger')).status).toBe(403)
    expect((await driverClient.get('/clients')).status).toBe(403)
    expect((await driverClient.post('/shipments', shipmentBody())).status).toBe(403)
    expect((await driverClient.post(`/shipments/${otherShipment}/status`, { newStatus: 'PICKED_UP' })).status).toBe(404)
    expect((await driverClient.post(`/shipments/${myShipment}/status`, { newStatus: 'CANCELLED' })).status).toBe(403)
  })
  it('un compte boutique ne voit que ses colis', async () => {
    const shop = data(await A.post('/clients', { name: 'Shop Portail', email: 'shop@alpha.tn', password: PASSWORD }))
    const c = new ApiClient(app.getHttpServer())
    expect((await c.post('/auth/login', { email: 'shop@alpha.tn', password: PASSWORD })).status).toBe(200)
    const created = data(await c.post('/shipments', shipmentBody({ recipientName: 'Via boutique' })))
    expect(created.clientId).toBe(shop.id)
    expect(data(await c.get('/shipments')).total).toBe(1)
    expect((await c.post('/shipments', shipmentBody({ clientId: data(await A.get('/clients'))[1].id }))).status).toBe(403)
    expect((await c.get('/finance/ledger')).status).toBe(403)
    expect(data(await c.get('/finance/my-cod'))).toMatchObject({ pending: 0 })
  })
})

describe('13. Suivi public', () => {
  it('renvoie le statut sans donnÃ©e sensible et refuse les formats invalides', async () => {
    const s = data(await A.post('/shipments', shipmentBody({ codAmount: 55_000 })))
    const anon = new ApiClient(app.getHttpServer())
    const res = await anon.get(`/tracking?trackingNumber=${s.trackingNumber}`)
    expect(res.status).toBe(200)
    const body = JSON.stringify(res.body)
    expect(data(res).status).toBe('CREATED'); expect(data(res).events.length).toBeGreaterThan(0)
    for (const forbidden of ['55000', 'codAmount', 'driver', 'client', 'recipientPhone', 'Ahmed']) expect(body).not.toContain(forbidden)
    expect((await anon.get('/tracking?trackingNumber=;DROP')).status).toBe(400)
    expect((await anon.get('/tracking?trackingNumber=WSL-999999-AAAAAA')).status).toBe(404)
  })
  it('limite le nombre de recherches par IP', async () => {
    const anon = new ApiClient(app.getHttpServer())
    const codes: number[] = []
    for (let i = 0; i < 30; i += 1) codes.push((await anon.get('/tracking?trackingNumber=WSL-000000-ZZZZZZ')).status)
    expect(codes).toContain(429)
  })
})

describe('Fonctions IA', () => {
  it('score de risque : Â« donnÃ©es insuffisantes Â» sans historique rÃ©el', async () => {
    const s = data(await A.post('/shipments', shipmentBody({ governorate: 'Tataouine' })))
    const r = data(await A.get(`/ai/risk-score/${s.id}`))
    expect(r.level).toBe('INSUFFICIENT'); expect(r.score).toBeNull()
  })
  it('lecture dâ€™adresse : sans clÃ© LLM, aucune suggestion inventÃ©e', async () => {
    const r = data(await A.post('/ai/parse-address', { address: 'rue hbib bourguiba sousse' }))
    expect(r.configured).toBe(false); expect(r.suggestion).toBeNull()
  })
})

describe('Tableau de bord et import', () => {
  it('statistiques rÃ©elles', async () => {
    const d = data(await A.get('/dashboard/stats?range=month'))
    expect(d.kpi.total).toBeGreaterThan(5); expect(d.kpi.delivered).toBe(2); expect(d.cod).toHaveProperty('payableToClients')
  })
  it('import CSV : aperÃ§u avec lignes rejetÃ©es puis import', async () => {
    const csv = 'recipient_name,recipient_phone,governorate,address,cod_amount,delivery_fee,fee_payer\nSami,22333444,Sousse,Rue du Port 5,45.500,7,RECIPIENT\n,123,,,abc,,\n'
    const prev = await (require('supertest')(app.getHttpServer()).post('/api/import/shipments/preview')
      .set('Cookie', `session=${(A as any).cookies.session}`).set('x-csrf-token', A.csrf).set('Cookie', `session=${(A as any).cookies.session}; csrf_token=${A.csrf}`)
      .attach('file', Buffer.from(csv), 'colis.csv'))
    expect(prev.status).toBe(201)
    expect(data(prev)).toMatchObject({ total: 2, validCount: 1 }); expect(data(prev).rejected[0].line).toBe(3)
  })
})

describe('Planning des livreurs, GPS et visibilitÃ© boutique', () => {
  const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10) // J+2 : toujours dans le futur, quel que soit le fuseau
  let drv: ApiClient, shop: ApiClient, driverId: string, s1: string, s2: string, other: string, itemId: string

  beforeAll(async () => {
    const d = data(await A.post('/drivers', { firstName: 'Planner', lastName: 'Driver', phone: '95123456', email: 'plan@alpha.tn', password: PASSWORD }))
    driverId = d.id
    drv = new ApiClient(app.getHttpServer()); await drv.post('/auth/login', { email: 'plan@alpha.tn', password: PASSWORD })
    const client = data(await A.post('/clients', { name: 'Shop Plan', email: 'shopplan@alpha.tn', password: PASSWORD }))
    shop = new ApiClient(app.getHttpServer()); await shop.post('/auth/login', { email: 'shopplan@alpha.tn', password: PASSWORD })
    s1 = data(await A.post('/shipments', shipmentBody({ clientId: client.id, recipientName: 'Plan 1' }))).id
    s2 = data(await A.post('/shipments', shipmentBody({ clientId: client.id, recipientName: 'Plan 2' }))).id
    other = data(await A.post('/shipments', shipmentBody({ recipientName: 'Pas Ã  lui' }))).id
    await A.post('/shipments/bulk-assign', { shipmentIds: [s1, s2], driverId })
  })

  it('le livreur voit ses colis disponibles et les planifie via le Â« + Â»', async () => {
    const avail = data(await drv.get('/planning/available'))
    expect(avail.map((x: any) => x.id).sort()).toEqual([s1, s2].sort())
    const res = await drv.post('/planning', { shipmentIds: [s1, s2], date: tomorrow })
    expect(res.status).toBe(201); expect(data(res).added).toBe(2)
    expect(data(await drv.get('/planning/available'))).toHaveLength(0)
    itemId = data(await drv.get(`/planning/day?date=${tomorrow}`))[0].id
    expect(data(await drv.get(`/planning/calendar?month=${tomorrow.slice(0, 7)}`)).some((c: any) => c.day === tomorrow)).toBe(true)
  })
  it('refuse : colis dâ€™un autre livreur, jour passÃ©, doublon', async () => {
    expect((await drv.post('/planning', { shipmentIds: [other], date: tomorrow })).status).toBe(400)
    expect((await drv.post('/planning', { shipmentIds: [s1], date: '2020-01-01' })).status).toBe(400)
    expect((await drv.post('/planning', { shipmentIds: [s1], date: tomorrow })).status).toBe(400)
  })
  it('la sociÃ©tÃ© voit le planning de tous les livreurs, la sociÃ©tÃ© B ne voit rien', async () => {
    const day = data(await A.get(`/planning/day?date=${tomorrow}`))
    expect(day).toHaveLength(2); expect(day[0].driverName).toContain('Planner'); expect(day[0].addedByName).toContain('Planner')
    expect(data(await B.get(`/planning/day?date=${tomorrow}`))).toHaveLength(0)
  })
  it('retirer une ligne garde la trace (qui, quand) ; lâ€™historique la montre', async () => {
    expect((await drv.del(`/planning/${itemId}`)).status).toBe(200)
    expect(data(await A.get(`/planning/day?date=${tomorrow}`))).toHaveLength(1)
    const hist = data(await A.get(`/planning/day?date=${tomorrow}&history=1`))
    const removed = hist.find((h: any) => h.id === itemId)
    expect(removed.removedAt).toBeTruthy(); expect(removed.removedByName).toContain('Planner')
    await expect(admin.query('DELETE FROM driver_plan_items')).rejects.toThrow()
    expect((await B.del(`/planning/${itemId}`)).status).toBe(404)
  })

  it('GPS : le livreur envoie sa position (limitÃ©e Ã  1/10 s), la sociÃ©tÃ© la voit, le livreur ne voit pas la flotte', async () => {
    expect((await drv.post('/fleet/locations', { lat: 36.8065, lng: 10.1815 })).status).toBe(409) // hors service : refusÃ©
    expect(data(await drv.post('/fleet/shift/start')).onDuty).toBe(true)
    expect(data(await drv.post('/fleet/locations', { lat: 36.8065, lng: 10.1815, accuracy: 12 })).recorded).toBe(true)
    expect(data(await drv.post('/fleet/locations', { lat: 36.81, lng: 10.19 })).recorded).toBe(false)
    expect((await drv.post('/fleet/locations', { lat: 200, lng: 10 })).status).toBe(400)
    const fleet = data(await A.get('/fleet/drivers')).find((f: any) => f.id === driverId)
    expect(fleet.lat).toBeCloseTo(36.8065, 3); expect(fleet.lastSeen).toBeTruthy()
    expect((await drv.get('/fleet/drivers')).status).toBe(403)
    expect(data(await B.get('/fleet/drivers'))).toHaveLength(0)
    await expect(appRole.query('UPDATE driver_locations SET lat = 0')).rejects.toThrow()
  })

  it('traÃ§abilitÃ© : position enregistrÃ©e au changement de statut ; la boutique voit le motif mais ni GPS ni livreur', async () => {
    expect(data(await drv.get('/fleet/shift')).onDuty).toBe(true)
    await drv.post(`/shipments/${s2}/status`, { newStatus: 'PICKED_UP', location: { lat: 36.8, lng: 10.18 } })
    await drv.post(`/shipments/${s2}/status`, { newStatus: 'OUT_FOR_DELIVERY', location: { lat: 36.81, lng: 10.19 } })
    const failed = await drv.post(`/shipments/${s2}/status`, { newStatus: 'DELIVERY_FAILED', reason: 'CLIENT_ABSENT', comment: 'Porte fermÃ©e, voisin informÃ©', location: { lat: 36.82, lng: 10.2 } })
    expect(failed.status).toBe(201)

    const staff = data(await A.get(`/shipments/${s2}`))
    expect(staff.driverName).toContain('Planner'); expect(staff.events.find((e: any) => e.newStatus === 'DELIVERY_FAILED').lat).toBeCloseTo(36.82, 2)
    const trail = data(await A.get(`/fleet/drivers/${driverId}/trail`)) // sans date : Â« aujourd'hui Â» en heure de Tunis
    expect(trail.stops.length).toBeGreaterThanOrEqual(3)

    const seen = data(await shop.get(`/shipments/${s2}`))
    expect(seen.status).toBe('DELIVERY_FAILED')
    const ev = seen.events.find((e: any) => e.newStatus === 'DELIVERY_FAILED')
    expect(ev.reason).toBe('CLIENT_ABSENT'); expect(ev.comment).toBe('Porte fermÃ©e, voisin informÃ©')
    expect(seen.driverName).toBeNull(); expect(seen.driverPhone).toBeNull(); expect(ev.lat).toBeNull(); expect(ev.userName).toBeNull()
    const list = data(await shop.get('/shipments?status=DELIVERY_FAILED')).data
    expect(list[0]).toMatchObject({ lastFailureReason: 'CLIENT_ABSENT', driverName: null })
    expect(list[0].lastFailureNote).toContain('voisin')
  })
})


describe('Types de compte, approbation, service du livreur, alertes, logo', () => {
  let slug: string, drv: ApiClient, driverId: string

  beforeAll(async () => {
    slug = data(await A.get('/auth/me')).companySlug
    driverId = data(await A.get('/drivers')).find((d: any) => d.email === 'plan@alpha.tn').id
    drv = new ApiClient(app.getHttpServer()); await drv.post('/auth/login', { email: 'plan@alpha.tn', password: PASSWORD })
  })

  it('un livreur sâ€™inscrit avec le code de la sociÃ©tÃ© : en attente, connexion refusÃ©e avec un message clair', async () => {
    const c = new ApiClient(app.getHttpServer())
    const res = await c.post('/auth/register', { accountType: 'DRIVER', companyCode: slug, firstName: 'Nouveau', lastName: 'Livreur', phone: '97000111', email: 'nouveau.livreur@alpha.tn', password: PASSWORD })
    expect(res.status).toBe(201); expect(data(res).pending).toBe(true)
    expect(res.headers['set-cookie']).toBeUndefined()
    const login = await c.post('/auth/login', { email: 'nouveau.livreur@alpha.tn', password: PASSWORD })
    expect(login.status).toBe(403); expect(login.body.code).toBe('ACCOUNT_PENDING')
    expect((await c.post('/auth/login', { email: 'nouveau.livreur@alpha.tn', password: 'faux' })).status).toBe(401) // pas de fuite sans bon mot de passe
  })
  it('code de sociÃ©tÃ© inconnu et e-mail dÃ©jÃ  pris refusÃ©s', async () => {
    const c = new ApiClient(app.getHttpServer())
    expect((await c.post('/auth/register', { accountType: 'SHOP', companyCode: 'nexiste-pas', shopName: 'X Shop', phone: '22000111', email: 'x@x.tn', password: PASSWORD })).status).toBe(404)
    expect((await c.post('/auth/register', { accountType: 'SHOP', companyCode: slug, shopName: 'Dup', phone: '22000111', email: 'admin@alpha.tn', password: PASSWORD })).status).toBe(409)
  })
  it('une boutique sâ€™inscrit ; lâ€™administration voit les demandes, approuve, puis la boutique peut se connecter', async () => {
    const c = new ApiClient(app.getHttpServer())
    expect((await c.post('/auth/register', { accountType: 'SHOP', companyCode: slug, shopName: 'Eline Store', phone: '22000111', email: 'eline@alpha.tn', password: PASSWORD, city: 'Sousse' })).status).toBe(201)
    const pending = data(await A.get('/users/pending'))
    expect(pending.map((p: any) => p.email).sort()).toEqual(['eline@alpha.tn', 'nouveau.livreur@alpha.tn'])
    expect(pending.find((p: any) => p.email === 'eline@alpha.tn').shopName).toBe('Eline Store')
    expect(data(await B.get('/users/pending'))).toHaveLength(0)                       // isolation
    expect(data(await A.get('/clients')).some((x: any) => x.name === 'Eline Store')).toBe(false) // pas visible avant approbation
    for (const p of pending) expect((await A.post(`/users/${p.id}/${p.email.startsWith('eline') ? 'approve' : 'reject'}`)).status).toBe(201)
    expect((await c.post('/auth/login', { email: 'eline@alpha.tn', password: PASSWORD })).status).toBe(200)
    expect(data(await A.get('/clients')).some((x: any) => x.name === 'Eline Store')).toBe(true)
    const rej = await new ApiClient(app.getHttpServer()).post('/auth/login', { email: 'nouveau.livreur@alpha.tn', password: PASSWORD })
    expect(rej.status).toBe(403); expect(rej.body.code).toBe('ACCOUNT_REJECTED')
    expect((await drv.post('/users/x/approve')).status).toBe(403)                      // un livreur ne valide rien
  })
  it('tableau de bord boutique : uniquement ses colis', async () => {
    const shopC = new ApiClient(app.getHttpServer()); await shopC.post('/auth/login', { email: 'eline@alpha.tn', password: PASSWORD })
    await shopC.post('/shipments', shipmentBody({ recipientName: 'Colis Eline' }))
    const d = data(await shopC.get('/dashboard/shop'))
    expect(d.kpi.total).toBe(1); expect(d.kpi.inProgress).toBe(1)
    expect((await A.get('/dashboard/shop')).status).toBe(403)
    expect((await shopC.get('/dashboard/stats')).status).toBe(403)
  })

  it('fin de service : le GPS est refusÃ© et la position du changement de statut nâ€™est plus conservÃ©e', async () => {
    expect(data(await drv.post('/fleet/shift/end')).onDuty).toBe(false)
    expect((await drv.post('/fleet/locations', { lat: 36.9, lng: 10.3 })).status).toBe(409)
    const s = data(await A.post('/shipments', shipmentBody({ recipientName: 'Hors service' })))
    await A.post(`/shipments/${s.id}/assign`, { driverId })
    await drv.post(`/shipments/${s.id}/status`, { newStatus: 'PICKED_UP', location: { lat: 36.9, lng: 10.3 } })
    const ev = data(await A.get(`/shipments/${s.id}`)).events.find((e: any) => e.newStatus === 'PICKED_UP')
    expect(ev.lat).toBeNull()
    expect(data(await A.get('/fleet/drivers')).find((f: any) => f.id === driverId).shiftStarted).toBeNull()
  })

  it('alertes : livreur sans livraison aprÃ¨s lâ€™heure limite â†’ critique pour le dispatch ; traitement tracÃ© ; isolation', async () => {
    await admin.query(`UPDATE company_settings SET idle_alert_hour = 0 WHERE company_id = (SELECT id FROM companies WHERE slug = $1)`, [slug])
    const list = data(await A.get('/alerts')).alerts
    const idle = list.find((a: any) => a.type === 'DRIVER_IDLE' && a.driverId === driverId)
    expect(idle.severity).toBe('critical'); expect(idle.message).toContain('aucun colis')
    expect(list[0].severity).toBe('critical')                                         // les critiques d'abord
    expect(data(await B.get('/alerts')).alerts.some((a: any) => a.type === 'DRIVER_IDLE')).toBe(false)
    expect((await drv.get('/alerts')).status).toBe(403)
    expect((await A.post('/alerts/ack', { key: idle.key })).status).toBe(200)
    expect(data(await A.get('/alerts')).alerts.some((a: any) => a.key === idle.key)).toBe(false)
    expect(data(await A.get('/alerts?all=1')).alerts.some((a: any) => a.key === idle.key)).toBe(true)
    expect(data(await A.get('/alerts/summary')).configured).toBe(false)               // pas de clÃ© LLM : aucune synthÃ¨se inventÃ©e
  })

  it('logo : PNG acceptÃ©, faux fichier refusÃ©, servi publiquement, rÃ©servÃ© Ã  lâ€™administration', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
    const up = (cl: ApiClient, buf: Buffer, name: string) => require('supertest')(app.getHttpServer()).post('/api/companies/me/logo')
      .set('Cookie', `session=${(cl as any).cookies.session}; csrf_token=${cl.csrf}`).set('x-csrf-token', cl.csrf).attach('file', buf, name)
    const ok = await up(A, png, 'logo.png'); expect(ok.status).toBe(201); expect(data(ok).logoUrl).toContain(`/companies/public/${slug}/logo`)
    expect((await up(A, Buffer.from('<svg onload=alert(1)>'), 'x.png')).status).toBe(400)
    const pub = await require('supertest')(app.getHttpServer()).get(`/api/companies/public/${slug}/logo`)
    expect(pub.status).toBe(200); expect(pub.headers['content-type']).toBe('image/png')
    expect((await require('supertest')(app.getHttpServer()).get('/api/companies/public/societe-beta/logo')).status).toBe(404)
    expect(data(await A.get('/auth/me')).branding.logoUrl).toContain('/logo')
    expect((await up(drv, png, 'logo.png')).status).toBe(403)
  })
})
