import type { APIRequestContext } from '@playwright/test'
import { test, expect, bilanWithData, requestCertification, YEAR } from '../support/fixtures'
import { EXPERT, FILES } from '../support/data'
import { one } from '../support/db'
import { expectNoHorizontalOverflow, toast, watchErrors } from './helpers'

/** Drive a bilan to a complete dossier (Attestation de Validation delivered); returns its reference. */
async function attest(company: APIRequestContext, admin: APIRequestContext, expert: APIRequestContext, assessmentId: number) {
  const cert = await requestCertification(company, assessmentId)
  const expertId = (await one<{ id: number }>('SELECT id FROM users WHERE email = $1', [EXPERT.email])).id
  const steps: [APIRequestContext, string, Record<string, unknown>][] = [
    [admin, `/api/admin/certifications/${cert.id}`, { action: 'assign', expertUserId: expertId, inspectionDate: `${YEAR}-06-15`, auditLocation: 'Libreville' }],
    [expert, `/api/expert/certifications/${cert.id}`, { action: 'set_date', auditDate: `${YEAR}-06-15`, auditLocation: 'Libreville' }],
    [expert, `/api/expert/certifications/${cert.id}`, { action: 'start_review' }],
    [expert, `/api/expert/certifications/${cert.id}`, { action: 'audit_done', inspectionNotes: 'RAS' }],
  ]
  for (const [api, url, data] of steps) {
    const res = await api.patch(url, { data })
    expect(res.status(), `${data.action}: ${await res.text()}`).toBe(200)
  }
  const up = await admin.post(`/api/admin/certifications/${cert.id}/attestation`, {
    multipart: { file: { name: 'attestation.pdf', mimeType: 'application/pdf', buffer: FILES.pdf }, attestationDate: `${YEAR}-07-01` },
  })
  expect(up.status(), await up.text()).toBe(200)
  const list = await (await company.get('/api/certifications')).json()
  return list.find((c: { id: number }) => c.id === cert.id).reference as string
}

test.describe('Attestation de Validation (interface)', () => {
  test('tableau de bord, attestations et bilan affichent le dossier complet', async ({ companyPage: page, company, admin, expert }) => {
    test.setTimeout(120_000)
    const errors = watchErrors(page)
    const { asmt } = await bilanWithData(company.api)
    const reference = await attest(company.api, admin, expert, asmt.id)

    // ── Tableau de bord : bandeau or avec le numéro de dossier ──
    await page.goto('/dashboard')
    const band = page.getByRole('region', { name: 'Attestation de Validation' })
    await expect(band).toBeVisible()
    await expect(band).toContainText(`N° de dossier ${reference}`)
    await expect(band.getByRole('link', { name: /Voir l’attestation/ })).toBeVisible()
    await expectNoHorizontalOverflow(page)

    // ── Attestations : carte délivrée, puis détail avec téléchargement ──
    await band.getByRole('link', { name: /Voir l’attestation/ }).click()
    await expect(page).toHaveURL(/\/dashboard\/attestations/)
    await expect(page.getByRole('heading', { name: 'Attestations de Validation' })).toBeVisible()
    const card = page.getByRole('button', { name: new RegExp(`N° de dossier ${reference}`) })
    await expect(card).toBeVisible()
    await card.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText(`N° de dossier ${reference}`)
    await expect(dialog).toContainText('Attestation délivrée')
    const download = dialog.getByRole('button', { name: /Télécharger l’attestation/ })
    await expect(download).toBeVisible()
    const [file] = await Promise.all([page.waitForEvent('download'), download.click()])
    expect(file.suggestedFilename()).toMatch(/\.pdf$/i)
    await expectNoHorizontalOverflow(page)
    await page.keyboard.press('Escape')

    // ── Bilan : bandeau « Attestation délivrée », lecture seule ──
    await page.goto(`/dashboard/assessments/${asmt.id}`)
    await expect(page.getByText('Attestation de Validation délivrée', { exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('textbox', { name: /Quantité en/ })).toHaveCount(0)
    errors.check()
  })

  test('lien de vérification : copié depuis le tableau de bord @desktop-only', async ({ companyPage: page, company, admin, expert, context }) => {
    const { asmt } = await bilanWithData(company.api)
    const reference = await attest(company.api, admin, expert, asmt.id)
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.goto('/dashboard')
    await page.getByRole('region', { name: 'Attestation de Validation' }).getByRole('button', { name: /Lien de vérification/ }).click()
    await expect(toast(page, 'Lien de vérification copié')).toBeVisible()
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied).toMatch(new RegExp(`/verify/${encodeURIComponent(reference)}$`))
  })

  test('page publique de vérification, sans session', async ({ browser, company, admin, expert, baseURL }) => {
    const { asmt } = await bilanWithData(company.api)
    const reference = await attest(company.api, admin, expert, asmt.id)
    const anon = await browser.newContext({ baseURL })
    const page = await anon.newPage()
    const errors = watchErrors(page)
    await page.goto(`/verify/${encodeURIComponent(reference)}`)
    await expect(page.getByRole('heading', { name: 'Attestation de Validation' })).toBeVisible()
    await expect(page.getByRole('heading', { name: company.name })).toBeVisible()
    await expect(page.getByText(`N° de dossier ${reference}`)).toBeVisible()
    await expectNoHorizontalOverflow(page)
    errors.check()

    await page.goto('/verify/NUMERO-INEXISTANT')
    await expect(page.getByRole('heading', { name: 'Attestation introuvable' })).toBeVisible()
    await anon.close()
  })
})
