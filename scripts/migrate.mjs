// Apply the schema: init-db.sql, then every migrate-*.sql in filename alpha order.
// There is no version table — every script must stay idempotent (IF NOT EXISTS, ON CONFLICT…).
// Usage: node scripts/migrate.mjs    (npm run db:migrate)
//
// Loads .env.local / .env like the Next app before connecting, so a plain `npm run db:migrate`
// works without exporting PG* (Jenkins runs it from the release dir, where .env.local is the
// shared production file). Shell environment always wins over the file.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

try {
  const mod = await import('@next/env')
  const loadEnvConfig = mod.loadEnvConfig ?? mod.default?.loadEnvConfig
  if (typeof loadEnvConfig === 'function') loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production')
} catch {
  // No @next/env (or no .env file): rely on the environment already provided.
}

const dir = path.dirname(fileURLToPath(import.meta.url))
const files = ['init-db.sql', ...fs.readdirSync(dir).filter(f => /^migrate-.*\.sql$/.test(f)).sort()]

// Same SSL switch as src/lib/db.ts: off by default, PGSSLMODE=require for managed databases.
const sslMode = (process.env.PGSSLMODE || '').toLowerCase()
const ssl = sslMode === 'require' || sslMode === 'no-verify'
  ? { rejectUnauthorized: sslMode === 'require' }
  : undefined

const client = new pg.Client(
  process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL, ssl }
    : {
        host: process.env.PGHOST || '127.0.0.1',
        port: Number(process.env.PGPORT || 5432),
        user: process.env.PGUSER || 'postgres',
        password: process.env.PGPASSWORD || 'postgres',
        database: process.env.PGDATABASE || 'carbontrack',
        ssl,
      },
)

await client.connect()
client.on('notice', n => console.log(`   notice: ${n.message}`))
try {
  for (const f of files) {
    process.stdout.write(`-> ${f}\n`)
    await client.query(fs.readFileSync(path.join(dir, f), 'utf8'))
  }
  console.log(`OK: ${files.length} scripts applied`)
} catch (err) {
  console.error(`FAILED: ${err.message}`)
  process.exitCode = 1
} finally {
  await client.end()
}
