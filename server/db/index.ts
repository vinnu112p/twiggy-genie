import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import pg from 'pg'
import { PGlite, type Transaction } from '@electric-sql/pglite'

export type Query = <T>(sql: string, values?: unknown[]) => Promise<T[]>
export interface Database {
  query: Query
  transaction<T>(work: (query: Query) => Promise<T>): Promise<T>
  close(): Promise<void>
}

export async function connect(url?: string, folder = '.data'): Promise<Database> {
  if (!url) {
    const db = new PGlite(folder)
    await db.waitReady
    const adapter =
      (client: PGlite | Transaction): Query =>
      async <T>(sql: string, params?: unknown[]) =>
        (await client.query<T>(sql, params)).rows
    return {
      query: adapter(db),
      transaction: (work) => db.transaction((tx) => work(adapter(tx))),
      close: () => db.close(),
    }
  }

  const pool = new pg.Pool({ connectionString: url, max: 8 })
  return {
    query: async (sql, params) => (await pool.query(sql, params)).rows,
    async transaction(work) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const result = await work(async (sql, params) => (await client.query(sql, params)).rows)
        await client.query('COMMIT')
        return result
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    },
    close: () => pool.end(),
  }
}

export async function prepare(db: Database, folder = process.env.DATASET_DIR ?? 'twiggy_genie_v1') {
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8')
  const restaurants = await readFile(join(folder, 'restaurants.json'), 'utf8')
  const dishes = await readFile(join(folder, 'dishes.json'), 'utf8')
  await db.transaction(async (query) => {
    for (const sql of schema.split(';').filter((s) => s.trim())) await query(sql)
    // PostgreSQL only imports columns declared in the table. Omit free-text descriptions.
    await query(
      `INSERT INTO restaurants SELECT * FROM jsonb_populate_recordset(NULL::restaurants, $1)
      ON CONFLICT (id) DO NOTHING`,
      [restaurants],
    )
    await query(
      `INSERT INTO dishes SELECT * FROM jsonb_populate_recordset(NULL::dishes, $1)
      ON CONFLICT (id) DO NOTHING`,
      [dishes],
    )
    const [row] = await query<{ restaurants: number; dishes: number }>(
      'SELECT (SELECT count(*)::int FROM restaurants) restaurants, count(*)::int dishes FROM dishes',
    )
    if (row.restaurants !== 120 || row.dishes !== 3000) throw Error('Unexpected catalogue size')
  })
}
