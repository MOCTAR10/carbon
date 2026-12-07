import { test, expect } from '../support/fixtures'
import { QA_DOMAIN, uid } from '../support/data'
import { db } from '../support/db'
import { deleteCompanies } from '../support/cleanup'
import { isolateIp, watchErrors } from './helpers'

test.describe('Inscription (interface)', () => {
  const emails: string[] = []
  test.afterEach(async () => {
    if (!emails.length) return
    const { rows } = await db.query<{ id: number }>(
      'SELECT id FROM companies WHERE lower(contact_email) = ANY($1)',
      [emails.splice(0).map(e => e.toLowerCase())])
    await deleteCompanies(rows.map(r => r.id))
  })

  test('envoie une demande d’ajout et affiche la confirmation, sans ouvrir de compte', async ({ page }) => {
    const errors = watchErrors(page)
    await isolateIp(page)
    const email = `${uid('ui')}@${QA_DOMAIN}`
    const companyName = `QA ${uid('ui')}`
    emails.push(email)

    await page.goto('/register')
    await page.getByLabel('Prénom').fill('Clara')
    await page.getByLabel('Nom', { exact: true }).fill('Test')
    await page.getByLabel('Raison sociale').fill(companyName)
    await page.getByLabel('Secteur d’activité').click()
    await page.getByRole('option', { name: 'Pétrole & gaz' }).click()
    await page.getByLabel('Nombre exact de sites').fill('2')
    await page.getByLabel('Email professionnel').fill(email)
    await page.getByLabel('Téléphone').fill('+241 77 00 00 00')

    // Both declarations are mandatory — the button stays disabled until each one is checked.
    const submit = page.getByRole('button', { name: /Envoyer ma demande/ })
    await expect(submit).toBeDisabled()
    const boxes = page.getByRole('checkbox')
    await boxes.nth(0).check()
    await expect(submit).toBeDisabled()
    await boxes.nth(1).check()
    await expect(submit).toBeEnabled()
    await submit.click()

    await expect(page.getByText('Demande envoyée', { exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText(/Ministère vérifie la demande/)).toBeVisible()
    await expect(page).toHaveURL(/\/register/)
    // No session is opened: the company space remains inaccessible.
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login/)
    errors.check()
  })

  test('validation en ligne : champs requis et confirmations obligatoires', async ({ page }) => {
    await isolateIp(page)
    await page.goto('/register')

    const submit = page.getByRole('button', { name: /Envoyer ma demande/ })
    await expect(submit).toBeDisabled()
    await page.getByRole('checkbox').nth(0).check()
    await page.getByRole('checkbox').nth(1).check()
    await expect(submit).toBeEnabled()

    // Company, sector and email are missing: the form refuses to send and explains why.
    await submit.click()
    await expect(page.getByRole('alert').filter({ hasText: 'Renseignez la raison sociale' }))
      .toContainText('Renseignez la raison sociale, le secteur et un email professionnel valide.')
    await expect(page).toHaveURL(/\/register/)

    // Exact site count is validated too.
    await page.getByLabel('Raison sociale').fill(`QA ${uid('ui')}`)
    await page.getByLabel('Secteur d’activité').click()
    await page.getByRole('option', { name: 'Autre secteur' }).click()
    await page.getByLabel('Email professionnel').fill(`${uid('ui')}@${QA_DOMAIN}`)
    await page.getByLabel('Nombre exact de sites').fill('0')
    await submit.click()
    await expect(page.getByRole('alert').filter({ hasText: 'Indiquez le nombre exact de sites' }))
      .toContainText('Indiquez le nombre exact de sites')
  })

  test('entreprise déjà connue : la demande est signalée pour vérification par le Ministère', async ({ page, company }) => {
    await isolateIp(page)
    await page.goto('/register')
    await page.getByLabel('Prénom').fill('Clara')
    await page.getByLabel('Nom', { exact: true }).fill('Test')
    await page.getByLabel('Raison sociale').fill(company.name.toUpperCase())
    await page.getByLabel('Secteur d’activité').click()
    await page.getByRole('option', { name: 'Pétrole & gaz' }).click()
    await page.getByLabel('Nombre exact de sites').fill('1')
    await page.getByLabel('Email professionnel').fill(`${uid('ui')}@${QA_DOMAIN}`)
    await page.getByLabel('Téléphone').fill('+241 77 00 00 00')
    await page.getByRole('checkbox').nth(0).check()
    await page.getByRole('checkbox').nth(1).check()
    await page.getByRole('button', { name: /Envoyer ma demande/ }).click()
    await expect(page.getByText(/Un dossier similaire existe déjà/)).toBeVisible({ timeout: 30_000 })
    await expect(page).toHaveURL(/\/register/)
  })
})

test.describe('Connexion (interface)', () => {
  test('mauvais mot de passe : erreur affichée, on reste sur /login', async ({ page, company }) => {
    await isolateIp(page)
    await page.goto('/login')
    await page.getByLabel('Adresse email').fill(company.email)
    await page.getByRole('button', { name: /Continuer/ }).click()
    await expect(page.getByText(company.name)).toBeVisible()
    await page.getByLabel('Mot de passe', { exact: true }).fill('mauvais-mot-de-passe')
    await page.getByRole('button', { name: /Se connecter/ }).click()
    await expect(page.getByText('Mot de passe incorrect.')).toBeVisible()
    await expect(page).toHaveURL(/\/login/)
  })

  test('bon mot de passe : arrivée sur le tableau de bord', async ({ page, company }) => {
    const errors = watchErrors(page)
    await isolateIp(page)
    await page.goto('/login')
    await page.getByLabel('Adresse email').fill(company.email)
    await page.getByRole('button', { name: /Continuer/ }).click()
    await expect(page.getByText(company.name)).toBeVisible()
    await page.getByLabel('Mot de passe', { exact: true }).fill(company.password)
    await page.getByRole('button', { name: /Se connecter/ }).click()
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 })
    await expect(page.getByRole('heading', { level: 1, name: company.name })).toBeVisible()
    errors.check()
  })

  test('sans session, une page de l’espace entreprise renvoie vers /login', async ({ page }) => {
    await page.goto('/dashboard/sites')
    await expect(page).toHaveURL(/\/login/)
    await expect(page.getByLabel('Adresse email')).toBeVisible()
    await expect(page.getByRole('button', { name: /Continuer/ })).toBeVisible()
  })
})
