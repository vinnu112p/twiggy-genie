import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import pg from 'pg'
import type { PGlite, Transaction } from '@electric-sql/pglite'

export type Query = <T>(sql: string, values?: unknown[]) => Promise<T[]>
export interface Database {
  query: Query
  transaction<T>(work: (query: Query) => Promise<T>): Promise<T>
  close(): Promise<void>
}

export function requiredDatabaseUrl(env: NodeJS.ProcessEnv) {
  const url = env.DATABASE_URL?.trim()
  if (!url || !/^postgres(ql)?:\/\//.test(url))
    throw new Error(
      'Set DATABASE_URL to the PostgreSQL connection string in the service environment.',
    )
  return url
}

export async function connect(url?: string, folder = '.data'): Promise<Database> {
  if (!url) {
    const { PGlite } = await import('@electric-sql/pglite')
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

  const pool = new pg.Pool({ connectionString: url, max: 8, connectionTimeoutMillis: 15000 })
  pool.on('error', (err) => console.warn('Idle PostgreSQL connection closed:', err.name))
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

async function migrate(query: Query) {
  await query('CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY)')
  for (const name of ['001_accounts.sql']) {
    const claimed = await query(
      'INSERT INTO schema_migrations(version) VALUES ($1) ON CONFLICT DO NOTHING RETURNING version',
      [name],
    )
    if (!claimed.length) continue
    const sql = await readFile(new URL('./migrations/' + name, import.meta.url), 'utf8')
    for (const statement of sql.split(';').filter((s) => s.trim())) await query(statement)
  }
}

export async function prepare(db: Database, folder = process.env.DATASET_DIR ?? 'twiggy_genie_v1') {
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8')
  const restaurants = await readFile(join(folder, 'restaurants.json'), 'utf8')
  const dishes = await readFile(join(folder, 'dishes.json'), 'utf8')
  await db.transaction(async (query) => {
    for (const sql of schema.split(';').filter((s) => s.trim())) await query(sql)
    await migrate(query)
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
    await verifyCatalogue(query)
  })
}

export async function verifyCatalogue(query: Query) {
  const [row] = await query<{ restaurants: number; dishes: number }>(
    'SELECT (SELECT count(*)::int FROM restaurants) restaurants, count(*)::int dishes FROM dishes',
  )
  if (row.restaurants !== 120 || row.dishes !== 3000)
    throw new Error(
      'Unexpected catalogue size. Check the database and run npm run db:seed locally.',
    )
}

export async function openDatabase(env: NodeJS.ProcessEnv) {
  const hosted = env.RENDER === 'true' || env.NODE_ENV === 'production'
  const url = hosted ? requiredDatabaseUrl(env) : env.DATABASE_URL?.trim()
  const db = await connect(url)
  try {
    // Production boots from the persistent database. The dataset stays off GitHub.
    if (hosted) {
      await verifyCatalogue(db.query)
      await db.transaction(migrate)
    } else await prepare(db, env.DATASET_DIR)
    return db
  } catch (error) {
    await db.close()
    if ((error as NodeJS.ErrnoException).code === '42P01')
      throw new Error(
        'Catalogue tables missing. Run npm run db:seed locally with the same DATABASE_URL.',
      )
    throw error
  }
}
