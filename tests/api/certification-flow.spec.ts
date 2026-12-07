import { request, type APIRequestContext } from '@playwright/test'
import { test, expect, bilanWithData, createSite, createAssessment, requestCertification, saveEntries, YEAR } from '../support/fixtures'
import { EXPERT, FILES } from '../support/data'
import { one } from '../support/db'

// The product's core journey: company request → Hyra Carbone plans the audit → field agent
// audits → Hyra Carbone delivers the Attestation de Validation → the dossier is complete and
// publicly verifiable. The Ministry seal is tested separately (optional national confirmation).

type CompanyCert = {
  id: number; status: string; adminNotes: unknown; inspectionNotes: unknown; expertReportPdfUrl: unknown
  reference: string | null; attestationAt: string | null
  ministryAvisNumber: string | null
  documents: Array<{ docType: string }>
}

async function companyView(api: APIRequestContext, certId: number) {
  const list: CompanyCert[] = await (await api.get('/api/certifications')).json()
  return list.find(c => c.id === certId)!
}

const expertAction = (expert: APIRequestContext, id: number, data: Record<string, unknown>) =>
  expert.patch(`/api/expert/certifications/${id}`, { data })

test.describe('Parcours Attestation de Validation', () => {
  test('un bilan vide ne peut pas être soumis', async ({ company }) => {
    const site = await createSite(company.api)
    const asmt = await createAssessment(company.api, site.id)
    const res = await company.api.post('/api/certifications', { data: { assessmentId: asmt.id } })
    expect(res.status()).toBe(400)
  })

  test('de la demande à l’Attestation de Validation, avec verrouillage et confidentialité', async ({ company, admin, expert, baseURL }) => {
    test.setTimeout(120_000)
    const { asmt } = await bilanWithData(company.api)

    // ── 1. Demande ──
    const cert = await requestCertification(company.api, asmt.id)
    expect(cert.status).toBe('pending')
    // Unique dossier number, assigned at request time
    const reference = (await companyView(company.api, cert.id)).reference!
    expect(reference).toMatch(/^CT-\d{4}-\d{5,}$/)
    expect(reference).toBe(`CT-${new Date().getFullYear()}-${String(cert.id).padStart(5, '0')}`)
    expect((await company.api.post('/api/certifications', { data: { assessmentId: asmt.id } })).status()).toBe(409)

    // ── 2. Verrouillage des données dès la demande ──
    const a = await (await company.api.get(`/api/assessments/${asmt.id}`)).json()
    expect(a.certification_lock).toBe('pending')
    expect((await saveEntries(company.api, asmt.id, [{ emissionFactorId: 'butane_fr', quantity: 99, month: 1, year: YEAR }])).status()).toBe(409)
    expect((await company.api.patch(`/api/assessments/${asmt.id}`, { data: { status: 'completed' } })).status()).toBe(409)
    expect((await company.api.delete(`/api/assessments/${asmt.id}`)).status()).toBe(409)
    const upload = await company.api.post('/api/documents', {
      multipart: { file: { name: 'f.pdf', mimeType: 'application/pdf', buffer: FILES.pdf }, assessmentId: String(asmt.id), factorId: 'butane_fr', year: String(YEAR), month: '1' },
    })
    expect(upload.status()).toBe(409)

    // ── 3. Hyra Carbone voit la demande et planifie l'audit ──
    const adminList = await (await admin.get('/api/admin/certifications')).json()
    expect(JSON.stringify(adminList)).toContain(`"id":${cert.id}`)
    const expertId = (await one<{ id: number }>('SELECT id FROM users WHERE email = $1', [EXPERT.email])).id
    const assign = await admin.patch(`/api/admin/certifications/${cert.id}`, {
      data: { action: 'assign', expertUserId: expertId, inspectionDate: `${YEAR}-06-15`, auditLocation: 'Libreville', adminNotes: 'NOTE-INTERNE-CONFIDENTIELLE' },
    })
    expect(assign.status(), await assign.text()).toBe(200)

    let view = await companyView(company.api, cert.id)
    expect(view.status).toBe('assigned')
    expect(view.adminNotes).toBeNull()
    expect(JSON.stringify(await (await company.api.get('/api/certifications')).json())).not.toContain('NOTE-INTERNE')
    expect(JSON.stringify(await (await company.api.get(`/api/certifications/${asmt.id}`)).json())).not.toContain('NOTE-INTERNE')
    const notifs = await (await company.api.get('/api/notifications')).json()
    expect(notifs.notifications.some((n: { type: string }) => n.type === 'cert_assigned')).toBe(true)

    // ── 4. Agent : audit terrain ──
    const expertList = await (await expert.get('/api/expert/certifications')).json()
    expect(JSON.stringify(expertList)).toContain(`"id":${cert.id}`)
    const dossier = await expert.get(`/api/expert/certifications/${cert.id}`)
    expect(dossier.status()).toBe(200)

    expect((await expertAction(expert, cert.id, { action: 'set_date', auditDate: `${YEAR}-06-15`, auditLocation: 'Libreville' })).status()).toBe(200)
    // Report not visible to the company before the audit is validated
    expect((await companyView(company.api, cert.id)).expertReportPdfUrl).toBeNull()
    expect((await company.api.post(`/api/admin/certifications/${cert.id}/generate-pdf`)).status()).toBe(403)

    expect((await expertAction(expert, cert.id, { action: 'start_review' })).status()).toBe(200)
    expect((await companyView(company.api, cert.id)).status).toBe('in_progress')
    const done = await expertAction(expert, cert.id, { action: 'audit_done', inspectionNotes: 'NOTES-TERRAIN-EXPERT', auditChecklist: { ok: true } })
    expect(done.status(), await done.text()).toBe(200)

    view = await companyView(company.api, cert.id)
    expect(view.status).toBe('audit_done')
    expect(view.expertReportPdfUrl).not.toBeNull()
    expect(view.inspectionNotes).toBeNull()
    expect(view.attestationAt).toBeNull()
    // No dossier number verification before the attestation is delivered
    const anonEarly = await request.newContext({ baseURL })
    expect((await anonEarly.get(`/api/verify/${reference}`)).status()).toBe(404)

    // ── 5. Hyra Carbone délivre l'Attestation de Validation ──
    const early = await admin.post(`/api/admin/certifications/${cert.id}/attestation`, {
      multipart: { file: { name: 'attestation.pdf', mimeType: 'application/pdf', buffer: FILES.pdf }, attestationDate: `${YEAR}-07-01` },
    })
    expect(early.status(), await early.text()).toBe(200)

    view = await companyView(company.api, cert.id)
    expect(view.status).toBe('attestation_issued')
    expect(view.attestationAt).toBeTruthy()
    expect(view.reference).toBe(reference)
    expect(view.ministryAvisNumber).toBeNull()
    expect(view.documents.some(d => d.docType === 'attestation')).toBe(true)

    // Still locked once the dossier is complete
    expect((await saveEntries(company.api, asmt.id, [{ emissionFactorId: 'butane_fr', quantity: 1, month: 1, year: YEAR }])).status()).toBe(409)

    // ── 6. Vérification publique (sans session) ──
    const anon = await request.newContext({ baseURL })
    const verify = await anon.get(`/api/verify/${reference}`)
    expect(verify.status()).toBe(200)
    const v = await verify.json()
    expect(v.status).toBe('attestation_issued')
    expect(v.reference).toBe(reference)
    expect(JSON.stringify(v)).not.toContain('NOTE-INTERNE')
    expect(JSON.stringify(v)).not.toContain('NOTES-TERRAIN')
    expect((await anon.get('/api/verify/NUMERO-INEXISTANT')).status()).toBe(404)
  })

  test('refus par l’admin : motif visible, bilan de nouveau modifiable, nouvelle demande possible', async ({ company, admin }) => {
    const { asmt } = await bilanWithData(company.api)
    const cert = await requestCertification(company.api, asmt.id)
    const rej = await admin.patch(`/api/admin/certifications/${cert.id}`, { data: { action: 'reject', rejectionReason: 'Justificatifs manquants', adminNotes: 'interne' } })
    expect(rej.status(), await rej.text()).toBe(200)

    const view = await companyView(company.api, cert.id)
    expect(view.status).toBe('rejected')
    expect(JSON.stringify(view)).toContain('Justificatifs manquants')
    expect(view.adminNotes).toBeNull()

    const a = await (await company.api.get(`/api/assessments/${asmt.id}`)).json()
    expect(a.certification_lock).toBeNull()
    expect((await saveEntries(company.api, asmt.id, [{ emissionFactorId: 'butane_fr', quantity: 20, month: 1, year: YEAR }])).status()).toBe(201)
    const again = await company.api.post('/api/certifications', { data: { assessmentId: asmt.id } })
    expect(again.status(), await again.text()).toBe(200)
    // A closed request can't be rejected twice
    expect((await admin.patch(`/api/admin/certifications/${cert.id}`, { data: { action: 'reject' } })).status()).toBe(400)
  })

  test('une entreprise ne peut pas piloter les actions agent/admin', async ({ company }) => {
    const { asmt } = await bilanWithData(company.api)
    const cert = await requestCertification(company.api, asmt.id)
    expect([401, 403]).toContain((await company.api.patch(`/api/admin/certifications/${cert.id}`, { data: { action: 'reject' } })).status())
    expect([401, 403]).toContain((await company.api.patch(`/api/expert/certifications/${cert.id}`, { data: { action: 'audit_done' } })).status())
    expect((await companyView(company.api, cert.id)).status).toBe('pending')
  })
})
