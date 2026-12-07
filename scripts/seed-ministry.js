// Creates (or updates) the first sovereign Ministry account.
// Usage: MINISTRY_EMAIL=... MINISTRY_PASSWORD=... node scripts/seed-ministry.js
// Loads DATABASE_URL / PG* from .env.local when present (see migrate.mjs conventions).
const fs = require('fs')
const path = require('path')
const pg = require('pg')
const bcrypt = require('bcryptjs')

const envFile = path.join(__dirname, '..', '.env.local')
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
}

const email = (process.env.MINISTRY_EMAIL || '').trim().toLowerCase()
const password = process.env.MINISTRY_PASSWORD || ''

if (!email || password.length < 8) {
  console.error('Renseignez MINISTRY_EMAIL et MINISTRY_PASSWORD (8 caractères minimum).')
  process.exit(1)
}

;(async () => {
  const client = new pg.Client(
    process.env.DATABASE_URL
      ? { connectionString: process.env.DATABASE_URL }
      : {
          host: process.env.PGHOST || '127.0.0.1',
          port: Number(process.env.PGPORT || 5432),
          user: process.env.PGUSER || 'postgres',
          password: process.env.PGPASSWORD || '',
          database: process.env.PGDATABASE || 'carbontrack',
        }
  )
  await client.connect()
  const hash = await bcrypt.hash(password, 12)
  await client.query(
    `INSERT INTO users (email, password_hash, first_name, last_name, role)
     VALUES ($1, $2, 'Ministère', 'Environnement & Climat', 'ministry_admin')
     ON CONFLICT (email) DO UPDATE SET password_hash = $2, role = 'ministry_admin', updated_at = NOW()`,
    [email, hash]
  )
  await client.end()
  console.log(`Compte Ministère prêt : ${email} — connexion sur /ministry/login`)
})().catch(e => { console.error('Échec :', e.message); process.exit(1) })
