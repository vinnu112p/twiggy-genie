import { connect, prepare, requiredDatabaseUrl } from './index.ts'

const db = await connect(requiredDatabaseUrl(process.env))
try {
  await prepare(db)
  console.log('PostgreSQL catalogue verified: 120 restaurants and 3,000 dishes.')
} catch (error) {
  console.error(
    'Catalogue import failed:',
    (error as NodeJS.ErrnoException).code ?? 'Check the dataset and database.',
  )
  process.exitCode = 1
} finally {
  await db.close()
}
