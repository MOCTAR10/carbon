import { request, type APIRequestContext } from '@playwright/test'
import { test, expect } from '../support/fixtures'
import { MINISTRY, QA_DOMAIN, fakeIp } from '../support/data'

async function ministryLogin(baseURL: string, email = MINISTRY.email, password: string = MINISTRY.password) {
  const api = await request.newContext({ baseURL, extraHTTPHeaders: { 'X-Real-IP': fakeIp() } })
  const res = await api.post('/api/auth/ministry-login', { data: { email, password } })
  return { api, res }
}

function expectSessionCookie(res: { headers(): Record<string, string> }, name: string) {
  expect(res.headers()['set-cookie']).toContain(`${name}=`)
}

test.describe('Espace Ministère', () => {
  test('sans session : portail redirigé et APIs refusées', async ({ baseURL }) => {
    const page = await request.newContext({ baseURL: baseURL!, maxRedirects: 0 })
    const portal = await page.get('/ministry')
    expect([302, 303, 307, 308]).toContain(portal.status())
    expect(portal.headers()['location']).toContain('/ministry/login')
    expect((await page.get('/api/ministry/dashboard')).status()).toBe(401)
    expect((await page.get('/api/ministry/dossiers')).status()).toBe(403)
    await page.dispose()
  })

  test('connexion réservée aux comptes Ministère ; le cookie mst_token ouvre le portail', async ({ baseURL }) => {
    const wrong = await ministryLogin(baseURL!, MINISTRY.email, 'mauvais-mot-de-passe')
    expect(wrong.res.status()).toBe(401)
    expect((await wrong.res.json()).error).toBe('Email ou mot de passe incorrect')
    await wrong.api.dispose()

    const unknown = await ministryLogin(baseURL!, `inconnu@${QA_DOMAIN}`, MINISTRY.password)
    expect(unknown.res.status()).toBe(401)
    await unknown.api.dispose()

    const { api, res } = await ministryLogin(baseURL!)
    expect(res.status(), await res.text()).toBe(200)
    expect(await res.json()).toMatchObject({ success: true, role: 'ministry_admin' })
    expectSessionCookie(res, 'mst_token')

    const dashboard = await api.get('/api/ministry/dashboard')
    expect(dashboard.status()).toBe(200)
    const body = await dashboard.json()
    expect(body.metrics).toMatchObject({
      complete: expect.any(Number),
      sealed: expect.any(Number),
      pendingSeal: expect.any(Number),
      thisYear: expect.any(Number),
      totalCo2eq: expect.any(Number),
    })
    expect(Array.isArray(body.recent)).toBe(true)

    const dossiers = await api.get('/api/ministry/dossiers')
    expect(dossiers.status()).toBe(200)
    const d = await dossiers.json()
    expect(Array.isArray(d.items)).toBe(true)
    expect(d.items.every((i: { companyName?: string }) => typeof i.companyName === 'string')).toBe(true)
    await api.dispose()
  })

  test('un compte entreprise ne peut pas se connecter au portail Ministère', async ({ baseURL, company }) => {
    const { api, res } = await ministryLogin(baseURL!, company.email, company.password)
    expect(res.status()).toBe(403)
    expect((await res.json()).error).toContain('accès à l’espace Ministère')
    expect(res.headers()['set-cookie'] ?? '').not.toContain('mst_token=')
    await api.dispose()
  })

  test('cloisonnement : le Ministère n’accède ni aux APIs entreprise ni aux APIs admin', async ({ baseURL }) => {
    const { api } = await ministryLogin(baseURL!)
    for (const p of ['/api/sites', '/api/assessments', '/api/dashboard/stats', '/api/account/profile']) {
      expect([401, 403], p).toContain((await api.get(p)).status())
    }
    for (const p of ['/api/admin/companies', '/api/admin/certifications', '/api/admin/users']) {
      expect([401, 403], p).toContain((await api.get(p)).status())
    }
    await api.dispose()
  })

  test('le cookie Ministère ne donne aucun accès à l’espace entreprise', async ({ baseURL }) => {
    const { api } = await ministryLogin(baseURL!)
    const state = await api.storageState()
    const mst = state.cookies.find(c => c.name === 'mst_token')
    expect(mst).toBeTruthy()

    const forged: APIRequestContext = await request.newContext({
      baseURL: baseURL!,
      extraHTTPHeaders: { Cookie: `token=${mst!.value}` },
    })
    expect((await forged.get('/api/sites')).status()).toBe(401)
    expect((await forged.get('/dashboard', { maxRedirects: 0 })).status()).toBe(307)
    await forged.dispose()
    await api.dispose()
  })
})
