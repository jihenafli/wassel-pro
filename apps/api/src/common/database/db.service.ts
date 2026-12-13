import { Global, Injectable, Module, OnModuleDestroy } from '@nestjs/common'
import { Pool, PoolClient, types } from 'pg'
import { env } from '../../config/env'

// bigint (COUNT, SUM) et numeric reviennent en nombres ; date reste une chaîne YYYY-MM-DD.
types.setTypeParser(20, (v) => Number(v))
types.setTypeParser(1700, (v) => parseFloat(v))
types.setTypeParser(1082, (v) => v)

export type Row = Record<string, any>
export type Tx = PoolClient

const camel = (key: string) => key.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase())

export function toCamel<T = Row>(row: Row | undefined | null): T {
  if (!row) return row as T
  const out: Row = {}
  for (const [key, value] of Object.entries(row)) out[camel(key)] = value
  return out as T
}
export const toCamelRows = <T = Row>(rows: Row[]): T[] => rows.map((r) => toCamel<T>(r))

/**
 * Accès PostgreSQL. L'API se connecte avec le rôle `wassel_app`, soumis à la Row Level Security :
 * toute requête métier passe par `tenant()` / `query()` qui positionnent `app.current_company_id`
 * (valable pour la transaction seulement). Sans contexte société, une requête métier ne renvoie rien.
 */
@Injectable()
export class DbService implements OnModuleDestroy {
  readonly pool = new Pool({ connectionString: env.DATABASE_URL, max: 20, idleTimeoutMillis: 30_000 })

  /** Transaction scopée à une société. Valide (COMMIT) si `fn` réussit, sinon annule (ROLLBACK). */
  async tenant<T>(companyId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      await client.query("SELECT set_config('app.current_company_id', $1, true)", [companyId])
      const result = await fn(client)
      await client.query('COMMIT')
      return result
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined)
      throw error
    } finally {
      client.release()
    }
  }

  /** Requête de lecture/écriture simple dans le contexte d'une société. */
  async query<T = Row>(companyId: string, sql: string, params: any[] = []): Promise<T[]> {
    return this.tenant(companyId, async (tx) => toCamelRows<T>((await tx.query(sql, params)).rows))
  }

  async one<T = Row>(companyId: string, sql: string, params: any[] = []): Promise<T | undefined> {
    return (await this.query<T>(companyId, sql, params))[0]
  }

  /** Hors contexte société : uniquement pour les fonctions SECURITY DEFINER et login_attempts. */
  async system<T = Row>(sql: string, params: any[] = []): Promise<T[]> {
    return toCamelRows<T>((await this.pool.query(sql, params)).rows)
  }

  async onModuleDestroy() {
    await this.pool.end()
  }
}

@Global()
@Module({ providers: [DbService], exports: [DbService] })
export class DatabaseModule {}
