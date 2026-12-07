import { request } from '@playwright/test'
import { test, expect } from '../support/fixtures'

// The deploy script and external uptime monitors depend on this endpoint:
// public, no cache, and an honest database check.
test.describe('Santé du service', () => {
  test('GET /api/health : public, sans cache, base joignable', async ({ baseURL }) => {
    const api = await request.newContext({ baseURL: baseURL! })
    const res = await api.get('/api/health')

    expect(res.status(), await res.text()).toBe(200)
    expect(res.headers()['cache-control']).toContain('no-store')

    const body = await res.json()
    expect(body).toMatchObject({
      status: 'ok',
      service: 'hyra-carbone-web',
      db: 'ok',
      uptimeSeconds: expect.any(Number),
      checkedAt: expect.any(String),
    })
    expect(body.commit === null || typeof body.commit === 'string').toBe(true)
    expect(Number.isNaN(Date.parse(body.checkedAt))).toBe(false)

    await api.dispose()
  })
})
