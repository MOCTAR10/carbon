/**
 * Local-only demo reset for the Attestation de Validation workflow.
 *
 * Usage: npm run db:seed-ministry-demo   (the npm script adds --confirm)
 *
 * Replaces the local test dataset with clean companies, sites, bilans and dossiers at every
 * stage of the new workflow:
 *   1. Attestation delivered + Ministry Avis de Conformité (sealed dossier)
 *   2. Attestation delivered, awaiting the Ministry seal
 *   3. Field audit done, attestation to be issued
 *   4. Field audit planned
 *   5. Request received
 *   6. Request refused
 *
 * Accounts created (password in parentheses):
 *   admin@hyra.carbontrack.test   (Hyra@2026!)   Hyra Carbone admin
 *   agent@hyra.carbontrack.test   (Hyra@2026!)   Hyra Carbone field agent
 *   demo1..demo6@carbontrack.test (Demo@2026!)   company users
 * The Ministry account is preserved (see scripts/seed-ministry.js).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Client } from 'pg'
import bcrypt from 'bcryptjs'
import { jsPDF } from 'jspdf'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')

for (const line of fs.readFileSync(path.join(ROOT, '.env.local'), 'utf8').split(/\r?\n/)) {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
  if (match) process.env[match[1]] = match[2].replace(/^["']|["']$/g, '')
}

if (!process.argv.includes('--confirm')) {
  console.error('Refus : ce seed remplace toutes les entreprises locales. Ajoutez --confirm pour continuer.')
  process.exit(1)
}

if (!process.env.DATABASE_URL) {
  const { PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE, PGSSLMODE } = process.env
  if (PGHOST && PGUSER && PGDATABASE) {
    const ssl = PGSSLMODE === 'require' ? '?sslmode=require' : ''
    process.env.DATABASE_URL = `postgresql://${encodeURIComponent(PGUSER)}:${encodeURIComponent(PGPASSWORD || '')}@${PGHOST}:${PGPORT || 5432}/${PGDATABASE}${ssl}`
  }
}

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL ou PGHOST/PGUSER/PGDATABASE manquant dans .env.local')
  process.exit(1)
}

const NUM = (n) => Math.round(n).toLocaleString('fr-FR')
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Lightweight placeholder PDF used for the signed attestation / ministry avis scans. */
function writePdf(file, title, lines, footer) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  doc.setFillColor(12, 45, 36)
  doc.rect(0, 0, 595, 96, 'F')
  doc.setTextColor(226, 190, 106)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text('HYRA CARBONE - GREENLEAVES', 48, 38)
  doc.setFontSize(18)
  doc.text(title, 48, 66)
  doc.setTextColor(30, 40, 38)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(11)
  let y = 140
  for (const line of lines) {
    doc.text(line, 48, y)
    y += 22
  }
  doc.setDrawColor(210, 180, 106)
  doc.line(48, y + 10, 547, y + 10)
  doc.setFontSize(9)
  doc.setTextColor(110, 120, 116)
  doc.text(footer, 48, y + 30)
  fs.writeFileSync(file, Buffer.from(doc.output('arraybuffer')))
}

// Real factors from the emission_factors library: the bilan editor only accepts rows whose
// emission_factor_id exists there. Quantities are derived from each scope total so the
// assessment totals stay exact.
const EMISSION_POSTS = {
  1: [
    { factorId: 'diesel_mobile', share: 0.34, month: 1 },
    { factorId: 'off_road_diesel', share: 0.18, month: 4 },
    { factorId: 'natural_gas_fr_2015', share: 0.21, month: 7 },
    { factorId: 'r134a', share: 0.14, month: 10 },
    { factorId: 'gasoline_mobile', share: 0.08, month: 2 },
    { factorId: 'propane_fr', share: 0.05, month: 11 },
  ],
  2: [
    { factorId: 'elec_ember_gabon', share: 0.52, month: 1 },
    { factorId: 'elec_ember_monde', share: 0.22, month: 3 },
    { factorId: 'steam_fr', share: 0.16, month: 6 },
    { factorId: 'elec_fr_transport', share: 0.1, month: 9 },
  ],
  3: [
    { factorId: 'paper_fr', share: 0.27, month: 2 },
    { factorId: 'defra24_container_ship_tkm', share: 0.22, month: 4 },
    { factorId: 'plane_medium', share: 0.12, month: 5 },
    { factorId: 'waste_plastic', share: 0.09, month: 7 },
    { factorId: 'concrete_fr', share: 0.11, month: 8 },
    { factorId: 'bus_fr', share: 0.07, month: 10 },
    { factorId: 'defra24_mineral_oil_t', share: 0.08, month: 12 },
    { factorId: 'defra24_tyres_t', share: 0.04, month: 11 },
  ],
}

function buildEmissionEntries(assessmentId, scopeTotals, year, companyIndex, factors) {
  const rows = []
  for (const scope of [1, 2, 3]) {
    const posts = EMISSION_POSTS[scope]
    let used = 0
    posts.forEach((post, index) => {
      const factor = factors.get(post.factorId)
      if (!factor) throw new Error(`Facteur d'émission introuvable : ${post.factorId}`)
      if (Number(factor.scope) !== scope) throw new Error(`Facteur ${post.factorId} hors du scope ${scope}`)
      const factorTotal = Number(factor.factor_total)
      const totalCo2eq = index === posts.length - 1
        ? scopeTotals[scope] - used
        : Math.round(scopeTotals[scope] * post.share)
      used += totalCo2eq
      const quantity = Math.round((totalCo2eq / factorTotal) * 10000) / 10000
      // Same GHG Protocol split as lib/scope-split: the upstream (well-to-tank) part of a
      // scope 1/2 factor belongs to scope 3. Without it, stored totals disagree with the editor.
      const upstreamPerUnit = scope === 3 ? 0 : Math.min(Number(factor.factor_upstream) || 0, factorTotal)
      rows.push({
        assessment_id: assessmentId,
        category: factor.category,
        subcategory: factor.subcategory,
        emission_factor_id: factor.id,
        factor_name: factor.name_fr,
        quantity,
        unit: factor.unit,
        factor_value: factorTotal,
        total_co2eq: totalCo2eq,
        scope,
        ghg_category: factor.ghg_category,
        iso_category: factor.iso_category,
        description: `${factor.name_fr} — bilan ${year}`,
        source_characterization: 'Base Carbone ADEME et sources reconnues',
        month: ((post.month - 1 + companyIndex) % 12) + 1,
        year,
        upstream_value: upstreamPerUnit,
        upstream_co2eq: upstreamPerUnit * quantity,
      })
    })
  }
  return rows
}

const companies = [
  {
    name: 'Okoumé Transport & Logistique SA', nif: 'NIF-2026-0101', rccm: 'RC-GA-2026-0101',
    sector: 'Transport & logistique', email: 'contact@okoume-transport.ga', phone: '+241 06 12 34 56',
    contactFirst: 'Aline', contactLast: 'Nguema', annualAmount: 3000000,
    category: 'grande', access: 'active', payment: 'paid', base: 821117, stage: 'sealed',
  },
  {
    name: 'Ayum Forestière SA', nif: 'NIF-2026-0103', rccm: 'RC-GA-2026-0103',
    sector: 'Foresterie & bois', email: 'direction@ayum-forestiere.ga', phone: '+241 06 34 56 78',
    contactFirst: 'Marc', contactLast: 'Bouassa', annualAmount: 2750000,
    category: 'grande', access: 'active', payment: 'paid', base: 612300, stage: 'attested',
  },
  {
    name: 'Oceanic Énergies & Utilities', nif: 'NIF-2026-0104', rccm: 'RC-GA-2026-0104',
    sector: 'Énergie & utilities', email: 'contact@oceanic-energies.ga', phone: '+241 06 45 67 89',
    contactFirst: 'Sylvie', contactLast: 'Mba', annualAmount: 2400000,
    category: 'moyenne', access: 'active', payment: 'paid', base: 318640, stage: 'audited',
  },
  {
    name: 'AgroValley Gabon', nif: 'NIF-2026-0106', rccm: 'RC-GA-2026-0106',
    sector: 'Agro-industrie', email: 'contact@agrovalley.ga', phone: '+241 06 67 89 01',
    contactFirst: 'Paul', contactLast: 'Ekoué', annualAmount: 1500000,
    category: 'pme_plus', access: 'active', payment: 'paid', base: 142870, stage: 'planned',
  },
  {
    name: 'Horizon Bâtiment SARL', nif: 'NIF-2026-0105', rccm: 'RC-GA-2026-0105',
    sector: 'Construction & BTP', email: 'accueil@horizon-batiment.ga', phone: '+241 06 56 78 90',
    contactFirst: 'Nadia', contactLast: 'Obame', annualAmount: 900000,
    category: 'pme', access: 'active', payment: 'unpaid', base: 184290, stage: 'requested',
  },
  {
    name: 'Santé Horizon Conseil', nif: 'NIF-2026-0107', rccm: 'RC-GA-2026-0107',
    sector: 'Services & santé', email: 'contact@sante-horizon.ga', phone: '+241 06 78 90 12',
    contactFirst: 'Yann', contactLast: 'Moussavou', annualAmount: 450000,
    category: 'micro', access: 'pending', payment: 'unpaid', base: 38450, stage: 'rejected',
  },
]

const rules = [
  { code: 'micro', days1: 120, days2: 240, amount: 250000, legal: 'Ordonnance n°019/PR/2021 — seuil non assujetti' },
  { code: 'pme', days1: 90, days2: 180, amount: 500000, legal: 'Ordonnance n°019/PR/2021 — suivi simplifié' },
  { code: 'pme_plus', days1: 90, days2: 180, amount: 750000, legal: 'Ordonnance n°019/PR/2021, art. 31' },
  { code: 'moyenne', days1: 90, days2: 180, amount: 1000000, legal: 'Ordonnance n°019/PR/2021, art. 31' },
  { code: 'grande', days1: 60, days2: 120, amount: 2500000, legal: 'Ordonnance n°019/PR/2021, art. 24-31' },
]

const client = new Client({ connectionString: process.env.DATABASE_URL })
await client.connect()

try {
  await client.query('BEGIN')

  const ministry = await client.query(
    "SELECT id FROM users WHERE role LIKE 'ministry%' ORDER BY id LIMIT 1"
  )
  const ministryId = ministry.rows[0]?.id || null
  if (!ministryId) throw new Error('Aucun utilisateur Ministère trouvé — lancez scripts/seed-ministry.js.')

  // ── Clean every demo row (companies, company users, staff demo accounts) ──
  await client.query('DELETE FROM notifications')
  await client.query('DELETE FROM rag_query_logs')
  await client.query('UPDATE vvb_verifications SET assigned_by = NULL')
  await client.query('DELETE FROM compliance_events')
  await client.query('DELETE FROM company_payments')
  await client.query('DELETE FROM registry_access_requests')
  await client.query('DELETE FROM certification_documents')
  await client.query('DELETE FROM certification_requests')
  await client.query('DELETE FROM audit_documents')
  await client.query('DELETE FROM assessment_profiles')
  await client.query('DELETE FROM assessment_factor_settings')
  await client.query('DELETE FROM emission_entries')
  await client.query('DELETE FROM assessments')
  await client.query('DELETE FROM compliance_rules')
  await client.query('DELETE FROM subscriptions')
  await client.query('DELETE FROM registry_accounts WHERE company_id IS NOT NULL')
  await client.query('DELETE FROM carbon_transactions WHERE company_id IS NOT NULL')
  await client.query('DELETE FROM sites')
  await client.query('DELETE FROM users WHERE company_id IS NOT NULL')
  await client.query(
    `DELETE FROM users WHERE email IN (
       'admin@qa.carbontrack.test', 'expert@qa.carbontrack.test',
       'admin@demo.carbontrack.test', 'expert@demo.carbontrack.test',
       'admin@hyra.carbontrack.test', 'agent@hyra.carbontrack.test'
     )`
  )
  await client.query('DELETE FROM companies')

  for (const seq of [
    'companies_id_seq', 'sites_id_seq', 'assessments_id_seq', 'certification_requests_id_seq',
    'certification_documents_id_seq', 'company_payments_id_seq', 'compliance_events_id_seq',
    'compliance_rules_id_seq', 'registry_access_requests_id_seq', 'subscriptions_id_seq',
  ]) {
    await client.query(`ALTER SEQUENCE IF EXISTS ${seq} RESTART WITH 1`)
  }

  // ── Staff accounts ──
  const staffHash = await bcrypt.hash('Hyra@2026!', 10)
  const admin = await client.query(
    `INSERT INTO users (email, password_hash, first_name, last_name, role)
     VALUES ('admin@hyra.carbontrack.test', $1, 'Patrick', 'Ondo', 'admin')
     RETURNING id`,
    [staffHash]
  )
  const adminId = admin.rows[0].id
  const agent = await client.query(
    `INSERT INTO users (email, password_hash, first_name, last_name, role)
     VALUES ('agent@hyra.carbontrack.test', $1, 'Mireille', 'Nzé', 'expert')
     RETURNING id`,
    [staffHash]
  )
  const agentId = agent.rows[0].id
  const agentName = 'Mireille Nzé'
  const agentEmail = 'agent@hyra.carbontrack.test'

  // ── Categories & compliance rules ──
  for (const rule of rules) {
    await client.query(
      `INSERT INTO compliance_rules
         (category_code, warning_1_days, warning_2_days, sanction_after_warning_2, sanction_amount,
          sanction_recurrence, variance_threshold, legal_reference, mode, is_active, updated_by)
       VALUES ($1, $2, $3, TRUE, $4, 'monthly', 30, $5, 'execution', TRUE, $6)`,
      [rule.code, rule.days1, rule.days2, rule.amount, rule.legal, ministryId]
    )
  }

  // ── Companies, users, sites, bilans ──
  const passwordHash = await bcrypt.hash('Demo@2026!', 10)
  const companyIds = []
  const userIds = []
  const siteIds = []

  for (const [index, company] of companies.entries()) {
    const inserted = await client.query(
      `INSERT INTO companies
         (name, nif, rccm, sector, contact_email, phone, category_code, logo_url, registry_status, access_status, payment_status, annual_amount)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, 'registered', $8, $9, $10)
       RETURNING id`,
      [company.name, company.nif, company.rccm, company.sector, company.email, company.phone,
        company.category, company.access, company.payment, company.annualAmount]
    )
    companyIds.push(inserted.rows[0].id)

    const user = await client.query(
      `INSERT INTO users (email, password_hash, first_name, last_name, company_id, role, phone)
       VALUES ($1, $2, $3, $4, $5, 'user', $6)
       RETURNING id`,
      [`demo${index + 1}@carbontrack.test`, passwordHash, company.contactFirst, company.contactLast, companyIds[index], company.phone]
    )
    userIds.push(user.rows[0].id)

    const site = await client.query(
      `INSERT INTO sites (company_id, name, type, address, description, country)
       VALUES ($1, $2, 'bureau', $3, $4, 'Gabon')
       RETURNING id`,
      [companyIds[index], `Siège — ${company.name.split(' ')[0]}`, 'Libreville, Gabon', 'Site principal du bilan GES.']
    )
    siteIds.push(site.rows[0].id)
  }

  const factorRows = await client.query(
    `SELECT id, category, subcategory, name_fr, unit, factor_total, factor_upstream, scope, ghg_category, iso_category
     FROM emission_factors`
  )
  const FACTORS = new Map(factorRows.rows.map(f => [f.id, f]))

  const assessmentIds = []
  for (const [index, company] of companies.entries()) {
    const total = Math.round(company.base)
    const scope1 = Math.round(total * 0.42)
    const scope2 = Math.round(total * 0.31)
    const scope3 = total - scope1 - scope2
    const inserted = await client.query(
      `INSERT INTO assessments
         (site_id, name, year, approach, status, total_co2eq, scope1_co2eq, scope2_co2eq, scope3_co2eq, created_by, start_month, end_month)
       VALUES ($1, $2, 2026, 'operational_control', 'completed', $3, $4, $5, $6, $7, 1, 12)
       RETURNING id`,
      [siteIds[index], 'Bilan GES 2026', total, scope1, scope2, scope3, userIds[index]]
    )
    const assessmentId = inserted.rows[0].id
    assessmentIds.push(assessmentId)

    const rows = buildEmissionEntries(assessmentId, { 1: scope1, 2: scope2, 3: scope3 }, 2026, index, FACTORS)
    for (const row of rows) {
      await client.query(
        `INSERT INTO emission_entries
           (assessment_id, category, subcategory, emission_factor_id, factor_name, quantity, unit,
            factor_value, total_co2eq, scope, ghg_category, iso_category, description,
            source_characterization, month, year, upstream_value, upstream_co2eq)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
        [row.assessment_id, row.category, row.subcategory, row.emission_factor_id, row.factor_name,
          row.quantity, row.unit, row.factor_value, row.total_co2eq, row.scope, row.ghg_category,
          row.iso_category, row.description, row.source_characterization, row.month, row.year,
          row.upstream_value, row.upstream_co2eq]
      )
    }

    // Stored scope totals must use the same GHG Protocol split as the editor (upstream → scope 3)
    await client.query(
      `UPDATE assessments a
       SET total_co2eq = t.total, scope1_co2eq = t.scope1, scope2_co2eq = t.scope2,
           scope3_co2eq = t.scope3, updated_at = NOW()
       FROM (
         SELECT
           COALESCE(SUM(total_co2eq), 0) AS total,
           COALESCE(SUM(total_co2eq - COALESCE(upstream_co2eq, 0)) FILTER (WHERE scope = 1), 0) AS scope1,
           COALESCE(SUM(total_co2eq - COALESCE(upstream_co2eq, 0)) FILTER (WHERE scope = 2), 0) AS scope2,
           COALESCE(SUM(total_co2eq) FILTER (WHERE scope = 3), 0)
             + COALESCE(SUM(upstream_co2eq) FILTER (WHERE scope IN (1, 2)), 0) AS scope3
         FROM emission_entries WHERE assessment_id = $1
       ) t
       WHERE a.id = $1`,
      [assessmentId]
    )
  }

  // ── Dossiers at every stage of the Attestation de Validation workflow ──
  const now = new Date()
  const day = (s) => new Date(`${s}T09:00:00`)

  const insertDossier = async ({ index, status, requestedAt, scheduledAt, auditAt, attestationAt, rejectionReason, reference }) => {
    const auditLocation = 'Libreville, Gabon — site principal'
    const res = await client.query(
      `INSERT INTO certification_requests
         (assessment_id, company_id, status, expert_user_id, expert_name, expert_email,
          audit_scheduled_date, audit_location, inspection_date,
          attestation_at, requested_at, updated_at, rejection_reason, reference,
          audit_checklist)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb)
       RETURNING id`,
      [
        assessmentIds[index], companyIds[index], status,
        ['assigned', 'in_progress', 'audit_done', 'attestation_issued'].includes(status) ? agentId : null,
        ['assigned', 'in_progress', 'audit_done', 'attestation_issued'].includes(status) ? agentName : null,
        ['assigned', 'in_progress', 'audit_done', 'attestation_issued'].includes(status) ? agentEmail : null,
        scheduledAt ?? null,
        scheduledAt ? auditLocation : null,
        auditAt ?? null,
        attestationAt ?? null,
        day(requestedAt),
        attestationAt ? day(attestationAt) : day(requestedAt),
        rejectionReason ?? null,
        reference,
        JSON.stringify({
          eligibility: { threshold_applicable: true, legal_entity_verified: true, previous_declaration_exists: true },
          data_quality: { activity_data_documented: true, emission_factors_sourced: true },
          calculations: { methodology_followed: true, scope1_verified: true, scope2_verified: true, scope3_verified: true },
          site_visit: { visit_conducted: true, visit_date: auditAt ?? null, visit_location: auditLocation },
          ogec_compliance: { art24_applicable: true, art25_applicable: true, art26_applicable: true },
          opinion: { overall_opinion: 'favorable', certification_recommended: true, reservations: [] },
        }),
      ]
    )
    return res.rows[0].id
  }

  const writeCertDoc = async (certId, assessmentId, docType, originalName, title, lines, footer) => {
    const filename = `${docType}_${certId}_${Date.now()}.pdf`
    const filePath = path.join(ROOT, 'uploads', String(assessmentId), filename)
    writePdf(filePath, title, lines, footer)
    const size = fs.statSync(filePath).size
    await client.query(
      `INSERT INTO certification_documents (certification_id, doc_type, filename, original_name, file_size, mime_type, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, 'application/pdf', $6)`,
      [certId, docType, filename, originalName, size, docType === 'ministry_avis' ? ministryId : adminId]
    )
  }

  const stages = companies.map(c => c.stage)

  // 1 — Sealed dossier (attestation + ministry avis)
  {
    const i = 0
    const ref = 'CT-2026-2001'
    const total = companies[i].base
    const certId = await insertDossier({
      index: i, status: 'attestation_issued', reference: ref,
      requestedAt: '2026-08-18', scheduledAt: '2026-09-08', auditAt: '2026-09-08', attestationAt: '2026-09-15',
    })
    await writeCertDoc(certId, assessmentIds[i], 'attestation', `attestation-${ref}.pdf`,
      `ATTESTATION DE VALIDATION ${ref}`,
      [
        `Entreprise : ${companies[i].name}`,
        `N° de dossier : ${ref}`,
        `Exercice : 2026`,
        `Émissions validées : ${NUM(total)} kg éq. CO2`,
        `Délivrée le : 15 septembre 2026`,
        `Audit terrain réalisé par ${agentName} (Hyra Carbone).`,
      ],
      'Document de démonstration — Attestation de Validation signée et tamponnée.')
    await client.query(
      `UPDATE certification_requests
       SET ministry_avis_number = $1, ministry_avis_date = $2, ministry_avis_at = $3, ministry_avis_by = $4,
           ministry_avis_notes = $5
       WHERE id = $6`,
      ['AVC-2026-0042', '2026-09-30', day('2026-09-30'), ministryId, 'Dossier vérifié et conforme.', certId]
    )
    await writeCertDoc(certId, assessmentIds[i], 'ministry_avis', 'avis-conformite-AVC-2026-0042.pdf',
      'AVIS DE CONFORMITE AVC-2026-0042',
      [
        `Entreprise : ${companies[i].name}`,
        `N° de dossier : ${ref}`,
        `Exercice : 2026`,
        `Émissions validées : ${NUM(total)} kg éq. CO2`,
        `Émis le : 30 septembre 2026`,
        'Sceau national — Ministère de l’Environnement & Climat.',
      ],
      'Document de démonstration — Avis de Conformité du Ministère.')
  }

  // 2 — Attestation delivered, awaiting the Ministry seal
  {
    const i = 1
    const ref = 'CT-2026-2002'
    const total = companies[i].base
    const certId = await insertDossier({
      index: i, status: 'attestation_issued', reference: ref,
      requestedAt: '2026-09-02', scheduledAt: '2026-09-22', auditAt: '2026-09-22', attestationAt: '2026-09-29',
    })
    await writeCertDoc(certId, assessmentIds[i], 'attestation', `attestation-${ref}.pdf`,
      `ATTESTATION DE VALIDATION ${ref}`,
      [
        `Entreprise : ${companies[i].name}`,
        `N° de dossier : ${ref}`,
        `Exercice : 2026`,
        `Émissions validées : ${NUM(total)} kg éq. CO2`,
        `Délivrée le : 29 septembre 2026`,
        `Audit terrain réalisé par ${agentName} (Hyra Carbone).`,
      ],
      'Document de démonstration — Attestation de Validation signée et tamponnée.')
  }

  // 3 — Audit done, attestation to be issued
  {
    const i = 2
    await insertDossier({
      index: i, status: 'audit_done', reference: 'CT-2026-2003',
      requestedAt: '2026-10-06', scheduledAt: '2026-10-22', auditAt: '2026-10-22',
    })
  }

  // 4 — Field audit planned
  {
    const i = 3
    await insertDossier({
      index: i, status: 'assigned', reference: 'CT-2026-2004',
      requestedAt: '2026-11-20', scheduledAt: '2026-12-15',
    })
  }

  // 5 — Request received
  {
    const i = 4
    await insertDossier({
      index: i, status: 'pending', reference: 'CT-2026-2005',
      requestedAt: '2026-12-01',
    })
  }

  // 6 — Refused request
  {
    const i = 5
    await insertDossier({
      index: i, status: 'rejected', reference: 'CT-2026-2006',
      requestedAt: '2026-11-05',
      rejectionReason: 'Justificatifs manquants pour les sources d’émissions du scope 3. Complétez le bilan puis soumettez une nouvelle demande.',
    })
  }

  // ── Subscriptions / payments / compliance events (dashboard variety) ──
  const settingValue = async (key, fallback) => {
    const row = await client.query(`SELECT value FROM platform_settings WHERE key = $1`, [key])
    return String(row.rows[0]?.value || fallback)
  }
  const planCycle = await settingValue('default_plan_cycle', 'annual')
  const annual = planCycle !== 'monthly'
  const accessDuration = Number(await settingValue(annual ? 'annual_duration_days' : 'subscription_duration_days', annual ? 365 : 30))

  const payments = [
    { company: 0, reason: 'subscription', amount: companies[0].annualAmount, date: '2026-09-01', period: annual ? '2026' : 'Septembre 2026' },
    { company: 1, reason: 'subscription', amount: companies[1].annualAmount, date: '2026-09-05', period: annual ? '2026' : 'Septembre 2026' },
    { company: 2, reason: 'subscription', amount: companies[2].annualAmount, date: '2026-09-12', period: annual ? '2026' : 'Septembre 2026' },
    { company: 3, reason: 'sanction', amount: 750000, date: '2026-10-15', period: 'Octobre 2026' },
  ]
  for (const [index, payment] of payments.entries()) {
    const reference = `PAY-2026-${String(index + 1).padStart(4, '0')}`
    const paidAt = `${payment.date}T08:30:00`
    await client.query(
      `INSERT INTO company_payments
         (company_id, amount, currency, method, reference, period_label, reason, status, recorded_by, paid_at)
       VALUES ($1, $2, 'FCFA', 'virement', $3, $4, $5, 'recorded', $6, $7)`,
      [companyIds[payment.company], payment.amount, reference, payment.period, payment.reason, ministryId, paidAt]
    )
    if (payment.reason === 'subscription') {
      const startsAt = new Date(paidAt)
      const expiresAt = new Date(startsAt.getTime() + accessDuration * 86_400_000)
      await client.query(
        `INSERT INTO subscriptions
           (company_id, plan, amount, currency, payment_method, payment_ref, status, starts_at, expires_at)
         VALUES ($1, $2, $3, 'FCFA', 'virement', $4, 'active', $5, $6)`,
        [companyIds[payment.company], planCycle, companies[payment.company].annualAmount, reference, startsAt, expiresAt]
      )
    }
  }

  await client.query(
    `UPDATE companies c
     SET subscription_status = 'active', subscription_status_updated_at = NOW()
     WHERE EXISTS (
       SELECT 1 FROM subscriptions s
       WHERE s.company_id = c.id AND s.status = 'active' AND s.expires_at > NOW()
     )`
  )

  await client.query(
    `INSERT INTO compliance_events
       (company_id, assessment_id, event_type, severity, infraction_type, amount, recurrence, due_at,
        status, legal_reference, detail, created_by)
     VALUES ($1, $2, 'sanction', 'warning', 'retard_bilan', 750000, 'monthly', $3, 'open', $4, $5, $6)`,
    [companyIds[3], assessmentIds[3], '2026-12-31T17:00:00', 'Ordonnance n°019/PR/2021, art. 31',
      'Bilan 2026 non encore transmis pour attestation.', ministryId]
  )

  // Registry access requests (a pending claim + an approved one)
  const requests = [
    { company: 4, kind: 'new', status: 'pending', first: 'Aline', last: 'Nguema' },
    { company: 1, kind: 'claim', status: 'approved', first: 'Marc', last: 'Bouassa' },
  ]
  for (const request of requests) {
    const company = companies[request.company]
    let idPath = null, idName = null, rccmPath = null, rccmName = null
    if (request.kind === 'claim') {
      const stem = `registry/demo-${slug(request.first)}`
      idPath = `${stem}-identite.pdf`
      rccmPath = `${stem}-rccm.pdf`
      idName = `piece-identite-${slug(request.first)}.pdf`
      rccmName = `rccm-${slug(request.first)}.pdf`
      writePdf(path.join(ROOT, 'uploads', idPath), `Piece d'identite - ${request.first} ${request.last}`, [
        `Demandeur : ${request.first} ${request.last}`,
        `Entreprise : ${company.name}`,
        `NIF : ${company.nif || 'non renseigne'}`,
        'Document de demonstration - verifiable dans le dossier de demande.',
      ], 'Document de démonstration.')
      writePdf(path.join(ROOT, 'uploads', rccmPath), `RCCM - ${request.first} ${request.last}`, [
        `Entreprise : ${company.name}`,
        `RCCM : ${company.rccm || 'non renseigne'}`,
        `Secteur : ${company.sector}`,
        'Document de demonstration - verifiable dans le dossier de demande.',
      ], 'Document de démonstration.')
    }
    await client.query(
      `INSERT INTO registry_access_requests
         (company_id, email, phone, password_hash, status, first_name, last_name, kind, requested_at,
          reviewed_by, reviewed_at, id_document_path, id_document_name, rccm_document_path, rccm_document_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), $9, $10, $11, $12, $13, $14)`,
      [companyIds[request.company], `demo.${slug(request.first)}@carbontrack.test`, company.phone, passwordHash,
        request.status, request.first, request.last, request.kind,
        request.status === 'approved' ? ministryId : null,
        request.status === 'approved' ? '2026-10-02T10:00:00' : null,
        idPath, idName, rccmPath, rccmName]
    )
  }

  const summary = await client.query(
    `SELECT
       (SELECT COUNT(*)::int FROM companies) companies,
       (SELECT COUNT(*)::int FROM sites) sites,
       (SELECT COUNT(*)::int FROM assessments) assessments,
       (SELECT COUNT(*)::int FROM certification_requests) dossiers,
       (SELECT COUNT(*)::int FROM certification_requests WHERE status = 'attestation_issued') attestations_delivrees,
       (SELECT COUNT(*)::int FROM certification_requests WHERE ministry_avis_number IS NOT NULL) avis_conformite,
       (SELECT COUNT(*)::int FROM certification_documents WHERE doc_type = 'attestation') attestations_pdf,
       (SELECT COUNT(*)::int FROM users WHERE role = 'admin') admins,
       (SELECT COUNT(*)::int FROM users WHERE role = 'expert') agents`
  )

  await client.query('COMMIT')
  console.log('Seed Attestation de Validation terminé :', JSON.stringify(summary.rows[0], null, 2))
  console.log('')
  console.log('Connexions :')
  console.log('  Hyra Carbone admin : admin@hyra.carbontrack.test / Hyra@2026!  → /admin')
  console.log('  Agent terrain      : agent@hyra.carbontrack.test / Hyra@2026!  → /expert')
  console.log('  Entreprises        : demo1..demo6@carbontrack.test / Demo@2026! → /dashboard')
  console.log('  Ministère          : compte existant (voir scripts/seed-ministry.js) → /ministry')
  console.log('')
  console.log(`Stages : ${stages.join(', ')}`)
} catch (error) {
  await client.query('ROLLBACK')
  console.error('Seed Attestation annulé :', error.message)
  console.error(error.stack)
  process.exitCode = 1
} finally {
  await client.end()
}
