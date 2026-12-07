import { request } from '@playwright/test'
import { test, expect, registerCompany } from '../support/fixtures'
import { QA_DOMAIN, fakeIp, uid } from '../support/data'
import { db, one } from '../support/db'
import { deleteCompanies } from '../support/cleanup'

// Public registration no longer creates an account: it queues a Ministry add-request.
// The body mirrors what /register sends (sector, exact site count, both declarations).
const valid = () => ({
  companyName: `QA ${uid()}`,
  sector: 'Pétrole & gaz',
  sitesCount: 2,
  firstName: 'Clara',
  lastName: 'Test',
  email: `${uid()}@${QA_DOMAIN}`,
  phone: '+241 77 00 00 00',
  acceptedTerms: true,
  acceptedAccuracy: true,
  acceptedTermsVersion: '1.0',
})

async function companyIdByName(name: string) {
  const row = await one<{ id: number }>('SELECT id FROM companies WHERE name = $1', [name])
  return row?.id
}

async function cleanupByName(names: string[]) {
  const ids: number[] = []
  for (const name of names) {
    const id = await companyIdByName(name)
    if (id) ids.push(id)
  }
  await deleteCompanies(ids)
}

test.describe('Inscription', () => {
  for (const [label, patch] of [
    ['email invalide', { email: 'pas-un-email' }],
    ['raison sociale manquante', { companyName: '' }],
    ['secteur manquant', { sector: '' }],
    ['nombre de sites absent ou invalide', { sitesCount: 0 }],
    ['CGU non acceptées', { acceptedTerms: false }],
    ['déclaration d’exactitude non acceptée', { acceptedAccuracy: false }],
  ] as const) {
    test(`refuse : ${label}`, async ({ baseURL }) => {
      const api = await request.newContext({ baseURL, extraHTTPHeaders: { 'X-Real-IP': fakeIp() } })
      const res = await api.post('/api/auth/register', { data: { ...valid(), ...patch } })
      expect(res.status()).toBe(400)
      expect((await res.json()).error).toBeTruthy()
      await api.dispose()
    })
  }

  test('crée une demande en attente, normalise l’email et enregistre le consentement — sans ouvrir de session', async ({ baseURL }) => {
    const api = await request.newContext({ baseURL, extraHTTPHeaders: { 'X-Real-IP': fakeIp() } })
    const body = { ...valid(), email: `${uid()}@${QA_DOMAIN}`.toUpperCase() }
    const res = await api.post('/api/auth/register', { data: body })
    expect(res.status(), await res.text()).toBe(200)
    expect(await res.json()).toMatchObject({ success: true, status: 'pending' })
    expect(res.headers()['set-cookie']).toBeFalsy()

    const c = await one<{
      access_status: string; registry_status: string; sector: string; sites_count: number; declaration_accepted_at: Date
    }>(
      `SELECT access_status, registry_status, sector, sites_count, declaration_accepted_at
       FROM companies WHERE name = $1`, [body.companyName])
    expect(c).toMatchObject({
      access_status: 'pending', registry_status: 'registered', sector: body.sector, sites_count: body.sitesCount,
    })
    expect(c.declaration_accepted_at).toBeTruthy()

    const req = await one<{
      status: string; kind: string; email: string; terms_version: string; terms_accepted_at: Date; sites_count: number
    }>(
      `SELECT r.status, r.kind, r.email, r.terms_version, r.terms_accepted_at, r.sites_count
       FROM registry_access_requests r JOIN companies c ON c.id = r.company_id
       WHERE c.name = $1`, [body.companyName])
    expect(req).toMatchObject({
      status: 'pending', kind: 'new', terms_version: '1.0', sites_count: body.sitesCount,
    })
    expect(req.email).toBe(body.email.toLowerCase())
    expect(req.terms_accepted_at).toBeTruthy()
    // No account is usable before Ministry activation.
    expect((await api.post('/api/auth/login', { data: { email: body.email, password: 'x' } })).status()).toBe(401)

    await api.dispose()
    await cleanupByName([body.companyName])
  })

  test('doublon (casse incluse) : nouvelle demande liée à l’entreprise existante, jamais un second dossier', async ({ baseURL }) => {
    const api = await request.newContext({ baseURL, extraHTTPHeaders: { 'X-Real-IP': fakeIp() } })
    const first = valid()
    const created = await api.post('/api/auth/register', { data: first })
    expect(created.status(), await created.text()).toBe(200)
    const companyId = (await created.json()).companyId as number

    const dup = await api.post('/api/auth/register', {
      data: { ...valid(), companyName: first.companyName.toUpperCase(), rccm: 'GA-QA-DUP-1' },
    })
    expect(dup.status(), await dup.text()).toBe(200)
    expect(await dup.json()).toMatchObject({ success: true, status: 'pending_review', companyId })

    const { rows } = await db.query<{ status: string; review_note: string }>(
      'SELECT status, review_note FROM registry_access_requests WHERE company_id = $1 ORDER BY id', [companyId])
    expect(rows).toHaveLength(2)
    expect(rows.every(r => r.status === 'pending')).toBe(true)
    expect(rows[1].review_note).toContain('doublon')
    expect((await db.query('SELECT 1 FROM companies WHERE name = $1', [first.companyName])).rowCount).toBe(1)

    await api.dispose()
    await cleanupByName([first.companyName])
  })

  test('limite les demandes répétées depuis une même IP', async ({ baseURL }) => {
    test.skip(!process.env.TEST_PROD_SERVER, 'Le limiteur en mémoire est réinitialisé par les recompilations de next dev : testé sur le build de production (CI).')
    const api = await request.newContext({ baseURL, extraHTTPHeaders: { 'X-Real-IP': fakeIp() } })
    const names: string[] = []
    let last = 0
    for (let i = 0; i < 9; i++) {
      const body = valid()
      const res = await api.post('/api/auth/register', { data: body })
      last = res.status()
      if (res.ok()) names.push(body.companyName)
      if (i < 8) expect(res.status(), `demande ${i + 1}`).toBe(200)
    }
    expect(last).toBe(429)
    expect(Number((await api.post('/api/auth/register', { data: valid() })).headers()['retry-after'])).toBeGreaterThan(0)

    await api.dispose()
    await cleanupByName(names)
  })
})

test.describe('Connexion', () => {
  test('email insensible à la casse ; session valide sur /api/auth/me', async ({ company, baseURL }) => {
    const api = await request.newContext({ baseURL, extraHTTPHeaders: { 'X-Real-IP': fakeIp() } })
    const res = await api.post('/api/auth/login', { data: { email: company.email.toUpperCase(), password: company.password } })
    expect(res.status()).toBe(200)
    const me = await api.get('/api/auth/me')
    expect(me.status()).toBe(200)
    expect(JSON.stringify(await me.json())).toContain(company.email)
  })

  test('mauvais mot de passe → 401 sans indiquer si le compte existe', async ({ company, baseURL }) => {
    const api = await request.newContext({ baseURL, extraHTTPHeaders: { 'X-Real-IP': fakeIp() } })
    const wrong = await api.post('/api/auth/login', { data: { email: company.email, password: 'mauvais-mdp' } })
    const unknown = await api.post('/api/auth/login', { data: { email: `inconnu@${QA_DOMAIN}`, password: 'mauvais-mdp' } })
    expect(wrong.status()).toBe(401)
    expect(unknown.status()).toBe(401)
    expect((await wrong.json()).error).toBe((await unknown.json()).error)
  })

  test('bloque après des échecs répétés (429), même avec le bon mot de passe', async ({ company, baseURL }) => {
    test.skip(!process.env.TEST_PROD_SERVER, 'Le limiteur en mémoire est réinitialisé par les recompilations de next dev : testé sur le build de production (CI).')
    const api = await request.newContext({ baseURL, extraHTTPHeaders: { 'X-Real-IP': fakeIp() } })
    for (let i = 0; i < 8; i++) await api.post('/api/auth/login', { data: { email: company.email, password: 'x' } })
    const res = await api.post('/api/auth/login', { data: { email: company.email, password: company.password } })
    expect(res.status()).toBe(429)
  })

  test('étape e-mail : nom et entreprise, rien de sensible ; adresse inconnue → 404', async ({ company, baseURL }) => {
    const api = await request.newContext({ baseURL, extraHTTPHeaders: { 'X-Real-IP': fakeIp() } })
    const res = await api.post('/api/auth/lookup', { data: { email: company.email.toUpperCase() } })
    expect(res.status()).toBe(200)
    const who = await res.json()
    expect(who.space).toBe(company.name)
    expect(Object.keys(who).sort()).toEqual(['firstName', 'lastName', 'logoUrl', 'space'])
    expect((await api.post('/api/auth/lookup', { data: { email: `inconnu@${QA_DOMAIN}` } })).status()).toBe(404)
    expect((await api.post('/api/auth/lookup', { data: { email: 'pas-un-email' } })).status()).toBe(400)
  })

  test('déconnexion : la session n’est plus acceptée', async ({ company }) => {
    expect((await company.api.get('/api/sites')).status()).toBe(200)
    await company.api.post('/api/auth/logout')
    expect((await company.api.get('/api/sites')).status()).toBe(401)
  })
})

test.describe('Cloisonnement des portails', () => {
  test('sans session : APIs 401, pages redirigées vers /login', async ({ baseURL }) => {
    const api = await request.newContext({ baseURL })
    for (const p of ['/api/sites', '/api/assessments', '/api/dashboard/stats', '/api/certifications', '/api/account/profile']) {
      expect((await api.get(p)).status(), p).toBe(401)
    }
    const page = await api.get('/dashboard', { maxRedirects: 0 })
    expect([302, 303, 307, 308]).toContain(page.status())
    expect(page.headers()['location']).toContain('/login')
  })

  test('une entreprise n’accède pas aux APIs admin ni expert', async ({ company }) => {
    for (const p of ['/api/admin/certifications', '/api/admin/companies', '/api/admin/users', '/api/expert/certifications']) {
      expect([401, 403], p).toContain((await company.api.get(p)).status())
    }
  })

  test('un expert n’accède pas aux APIs admin ni aux données entreprise', async ({ expert }) => {
    expect([401, 403]).toContain((await expert.get('/api/admin/certifications')).status())
    expect((await expert.get('/api/sites')).status()).toBe(401)
  })

  test('JWT forgé (mauvaise signature) refusé', async ({ baseURL, company }) => {
    const forged = 'eyJhbGciOiJIUzI1NiJ9.' +
      Buffer.from(JSON.stringify({ userId: company.userId, companyId: company.companyId, role: 'user' })).toString('base64url') + '.c2lnbmF0dXJl'
    const api = await request.newContext({ baseURL, extraHTTPHeaders: { Cookie: `token=${forged}` } })
    expect((await api.get('/api/sites')).status()).toBe(401)
  })
})

test('une entreprise active peut utiliser son espace', async ({ baseURL }) => {
  const c = await registerCompany(baseURL!)
  try {
    expect((await c.api.get('/api/sites')).status()).toBe(200)
    const stats = await (await c.api.get('/api/dashboard/stats')).json()
    expect(stats).toBeTruthy()
  } finally {
    await deleteCompanies([c.companyId])
  }
})
