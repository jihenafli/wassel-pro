import { ROLE_KEYS, ROLE_LABELS, ROLE_PERMISSIONS, type RoleKey } from '@wassel/shared'

/** Sous-ensemble de pg.PoolClient nécessaire (évite d'imposer pg aux consommateurs). */
export interface Queryable {
  query(sql: string, params?: any[]): Promise<{ rows: any[] }>
}

export interface BootstrapCompanyInput {
  companyId: string
  name: string
  slug: string
  email?: string | null
  phone?: string | null
  admin: { email: string; passwordHash: string; firstName: string; lastName: string; phone?: string | null }
}

/**
 * Initialise une société complète : fiche, paramètres, séquence de numérotation, rôles système,
 * permissions de chaque rôle et administrateur. À appeler dans une transaction dont
 * `app.current_company_id` est déjà positionné sur `companyId` (RLS).
 * Utilisé par l'inscription publique ET par le seed : une seule définition de ce qu'est une société prête à l'emploi.
 */
export async function bootstrapCompany(tx: Queryable, input: BootstrapCompanyInput): Promise<{ adminUserId: string; roleIds: Record<RoleKey, string> }> {
  const { companyId } = input
  await tx.query(
    `INSERT INTO companies (id, name, slug, email, phone) VALUES ($1, $2, $3, $4, $5)`,
    [companyId, input.name, input.slug, input.email ?? null, input.phone ?? null],
  )
  await tx.query(`INSERT INTO company_settings (company_id) VALUES ($1)`, [companyId])
  await tx.query(`INSERT INTO number_sequences (company_id, name, prefix, current) VALUES ($1, 'shipment_tracking', 'WSL', 0)`, [companyId])

  const roleIds = {} as Record<RoleKey, string>
  for (const key of ROLE_KEYS) {
    const { rows } = await tx.query(`INSERT INTO roles (company_id, key, label) VALUES ($1, $2, $3) RETURNING id`, [companyId, key, ROLE_LABELS[key]])
    roleIds[key] = rows[0].id
    await tx.query(
      `INSERT INTO role_permissions (company_id, role_id, permission_id)
       SELECT $1, $2, p.id FROM permissions p WHERE p.key = ANY($3::text[])`,
      [companyId, rows[0].id, ROLE_PERMISSIONS[key]],
    )
  }

  const a = input.admin
  const { rows: users } = await tx.query(
    `INSERT INTO users (company_id, email, password_hash, first_name, last_name, phone)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [companyId, a.email.toLowerCase(), a.passwordHash, a.firstName, a.lastName, a.phone ?? null],
  )
  await tx.query(`INSERT INTO user_roles (company_id, user_id, role_id) VALUES ($1, $2, $3)`, [companyId, users[0].id, roleIds.COMPANY_ADMIN])
  return { adminUserId: users[0].id, roleIds }
}
