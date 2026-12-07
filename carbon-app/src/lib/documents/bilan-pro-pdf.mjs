/**
 * Bilan GES "Pro Premium" — serveur / Node compatible.
 *
 * Port du template PDF du portail entreprise (report-pdf.ts) sans canvas navigateur :
 * les graphiques sont dessinés en primitives vectorielles jsPDF (réseau, donut, barres,
 * cumul). Utilisé par le seed de démonstration et disponible pour une génération à la
 * demande côté API. Palette Forest & Ivory, scopes GHG Protocol, QR de vérification.
 */
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import QRCode from 'qrcode'
import fs from 'node:fs'
import path from 'node:path'

const FOREST = [26, 64, 44]
const FOREST_DARK = [15, 42, 29]
const GOLD = [184, 147, 90]
const GOLD_LIGHT = [211, 178, 124]
const IVORY = [244, 240, 230]
const IVORY_SOFT = [250, 248, 243]
const LINE = [234, 228, 214]
const INK = [35, 38, 34]
const INK_MID = [94, 99, 92]
const INK_LIGHT = [138, 143, 135]
const WHITE = [255, 255, 255]
const SCOPE_RGB = [[28, 81, 54], [201, 154, 74], [125, 187, 151]]
const SCOPE_HEX = ['#1C5136', '#C99A4A', '#7DBB97']
const SERIES = ['#1C5136', '#C99A4A', '#7DBB97', '#2F7A55', '#D3B27C', '#8A8F87', '#123A28', '#AFCBB9']
const UNIT_DIV = { kg: 1, t: 1000, kt: 1000000 }
const UNIT_PDF = { kg: 'kgCO2e', t: 'tCO2e', kt: 'ktCO2e' }
const MONTHS = ['', 'Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.']

const CAT_FR = {
  energy: 'Énergie', non_energy: 'Hors énergie', inputs: 'Intrants', freight: 'Fret',
  transport: 'Déplacements', waste: 'Déchets', capital: 'Immobilisations', upstream: 'Amont énergie',
}
const ISO_FR = {
  '1-1': 'Combustion fixe', '1-2': 'Combustion mobile', '1-3': 'Procédés', '1-4': 'Émissions fugitives',
  '1-5': 'Biomasse (sols et forêts)', '2-1': 'Consommation d’électricité', '2-2': 'Vapeur, chaleur et froid',
  '3-1': 'Achats de biens et services', '3-2': 'Immobilisations', '3-3': 'Énergie (hors scopes 1 et 2)',
  '3-4': 'Transport de marchandises amont', '3-5': 'Déchets', '3-6': 'Déplacements professionnels',
  '3-7': 'Déplacements domicile-travail', '3-8': 'Actifs en leasing amont',
}

const catLabel = c => CAT_FR[c] || c || 'Autre'
const isoLabel = c => (ISO_FR[c] ? `${c} · ${ISO_FR[c]}` : c || 'Autre')
const N = v => (typeof v === 'number' ? v : parseFloat(String(v ?? ''))) || 0
const unitFor = kg => (Math.abs(kg) < 1000 ? 'kg' : Math.abs(kg) < 1000000 ? 't' : 'kt')
/** WinAnsi-safe: standard PDF fonts reject narrow spaces, subscripts and curly punctuation. */
const safe = s => String(s ?? '')
  .replace(/[\u00a0\u202f\u2009]/g, ' ')
  .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
  .replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...')
  .replace(/\u2082/g, '2').replace(/\u2083/g, '3')
const num = (v, d = 2) => safe((N(v)).toLocaleString('fr-FR', { maximumFractionDigits: d }))
const co2 = (kg, u) => num(N(kg) / UNIT_DIV[u], u === 'kg' ? 0 : 2)
const co2Text = (kg, u) => `${co2(kg, u)} ${UNIT_PDF[u]}`
const pct = (part, whole) => (whole ? `${num((N(part) / whole) * 100, 1)} %` : '-')
const clip = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '...' : String(s))

// ── Vector charts ───────────────────────────────────────────────────────────

function donut(doc, x, y, w, h, items, u) {
  const total = items.reduce((s, i) => s + N(i.value), 0)
  if (!total) return
  const cx = x + Math.min(w * 0.32, 34), cy = y + h / 2
  const r = Math.min(h * 0.4, 26)
  let a0 = -Math.PI / 2
  items.forEach(it => {
    const a1 = a0 + (N(it.value) / total) * Math.PI * 2
    const steps = Math.max(3, Math.ceil((a1 - a0) / 0.12))
    const rgb = it.color.startsWith('#')
      ? [parseInt(it.color.slice(1, 3), 16), parseInt(it.color.slice(3, 5), 16), parseInt(it.color.slice(5, 7), 16)]
      : FOREST
    doc.setFillColor(...rgb)
    for (let i = 0; i < steps; i++) {
      const p0 = a0 + ((a1 - a0) * i) / steps
      const p1 = a0 + ((a1 - a0) * (i + 1)) / steps
      doc.triangle(cx, cy, cx + r * Math.cos(p0), cy + r * Math.sin(p0), cx + r * Math.cos(p1), cy + r * Math.sin(p1), 'F')
    }
    a0 = a1
  })
  doc.setFillColor(...WHITE); doc.circle(cx, cy, r * 0.62, 'F')
  doc.setFontSize(11); doc.setTextColor(...FOREST_DARK); doc.text(safe(num(total / UNIT_DIV[u], 1)), cx, cy - 1, { align: 'center' })
  doc.setFontSize(6); doc.setTextColor(...INK_MID); doc.text(UNIT_PDF[u], cx, cy + 5, { align: 'center' })
  const lx = x + Math.min(w * 0.58, 76)
  items.forEach((it, i) => {
    const ly = y + 12 + i * 11
    const rgb = it.color.startsWith('#')
      ? [parseInt(it.color.slice(1, 3), 16), parseInt(it.color.slice(3, 5), 16), parseInt(it.color.slice(5, 7), 16)]
      : FOREST
    doc.setFillColor(...rgb); doc.circle(lx, ly - 1.5, 1.6, 'F')
    doc.setFontSize(7); doc.setTextColor(...INK); doc.text(safe(clip(it.label, 24)), lx + 5, ly)
    doc.setFontSize(6.5); doc.setTextColor(...INK_MID)
    doc.text(safe(`${co2Text(it.value, u)} - ${pct(it.value, total)}`), lx + 5, ly + 4)
  })
}

function hBars(doc, x, y, w, h, items, u, labelMax = 28) {
  if (!items.length) return
  const max = Math.max(...items.map(i => N(i.value)), 1)
  const labelW = Math.min(58, w * 0.42)
  const valueW = 24
  const barMax = w - labelW - valueW - 2
  const gap = 2
  const ih = Math.min(5, Math.max(2.2, (h - 4) / items.length - gap))
  items.forEach((it, i) => {
    const by = y + 3 + i * (ih + gap)
    doc.setFontSize(6.2); doc.setTextColor(...INK); doc.text(safe(clip(it.label, labelMax)), x + labelW - 2, by + ih / 2 + 0.5, { align: 'right' })
    doc.setFillColor(...IVORY); doc.roundedRect(x + labelW, by, barMax, ih, 0.8, 0.8, 'F')
    const bw = Math.max(0.7, (N(it.value) / max) * barMax)
    const rgb = it.color.startsWith('#')
      ? [parseInt(it.color.slice(1, 3), 16), parseInt(it.color.slice(3, 5), 16), parseInt(it.color.slice(5, 7), 16)]
      : FOREST
    doc.setFillColor(...rgb); doc.roundedRect(x + labelW, by, bw, ih, 0.8, 0.8, 'F')
    doc.setFontSize(6); doc.setTextColor(...INK_MID); doc.text(safe(co2(it.value, u)), x + labelW + bw + 2, by + ih / 2 + 0.5)
  })
}

function monthChart(doc, x, y, w, h, months, u) {
  const max = Math.max(...months.map(m => N(m.total)), 1)
  const pad = { l: 17, r: 3, t: 4, b: 11 }
  const cw = w - pad.l - pad.r, ch = h - pad.t - pad.b
  doc.setDrawColor(...LINE); doc.setLineWidth(0.15)
  for (let i = 0; i <= 4; i++) {
    const gy = y + pad.t + (ch / 4) * i
    doc.line(x + pad.l, gy, x + w - pad.r, gy)
    doc.setFontSize(5.4); doc.setTextColor(...INK_LIGHT)
    doc.text(safe(co2(max - (max / 4) * i, u)), x + pad.l - 1.5, gy + 1.2, { align: 'right' })
  }
  const slot = cw / months.length
  const bw = Math.min(9, slot - 2)
  months.forEach((m, i) => {
    const bx = x + pad.l + i * slot + (slot - bw) / 2
    let sy = y + pad.t + ch
    ;[N(m.scope1), N(m.scope2), N(m.scope3)].forEach((v, si) => {
      if (v <= 0) return
      const sh = (v / max) * ch
      sy -= sh
      doc.setFillColor(...SCOPE_RGB[si]); doc.rect(bx, sy, bw, sh, 'F')
    })
    doc.setFontSize(5.4); doc.setTextColor(...INK_MID)
    doc.text(safe(String(i + 1)), bx + bw / 2, y + h - 3, { align: 'center' })
  })
  // Legend sits at the top-right of the plot area: the bottom band is reserved
  // for month numbers, so placing it there used to overlap the axis labels.
  let lx = x + w - 46
  ;['Scope 1', 'Scope 2', 'Scope 3'].forEach((label, i) => {
    doc.setFillColor(...SCOPE_RGB[i]); doc.rect(lx, y + 1.2, 2.5, 2.5, 'F')
    doc.setFontSize(5.4); doc.setTextColor(...INK); doc.text(label, lx + 3.5, y + 3.2)
    lx += 15
  })
}

function cumulative(doc, x, y, w, h, months, u) {
  let cum = 0
  const vals = months.map(m => (cum += N(m.total)))
  // The curve is cumulative: scale it by the final total, never by the largest
  // single month. Using a month maximum pushed the curve above its card and
  // over the charts on the row above.
  const max = Math.max(vals[vals.length - 1] || 0, 1)
  const pad = { l: 17, r: 4, t: 4, b: 10 }
  const cw = w - pad.l - pad.r, ch = h - pad.t - pad.b
  doc.setDrawColor(...LINE); doc.setLineWidth(0.15)
  for (let i = 0; i <= 4; i++) {
    const gy = y + pad.t + (ch / 4) * i
    doc.line(x + pad.l, gy, x + w - pad.r, gy)
    doc.setFontSize(5.4); doc.setTextColor(...INK_LIGHT)
    doc.text(safe(co2(max - (max / 4) * i, u)), x + pad.l - 1.5, gy + 1.2, { align: 'right' })
  }
  const step = cw / Math.max(1, months.length - 1)
  const pts = vals.map((v, i) => ({ x: x + pad.l + i * step, y: y + pad.t + ch - (N(v) / max) * ch }))
  doc.setFillColor(...IVORY)
  doc.triangle(pts[0].x, y + pad.t + ch, pts[0].x, pts[0].y, pts[1]?.x ?? pts[0].x, pts[1]?.y ?? pts[0].y, 'F')
  for (let i = 1; i < pts.length - 1; i++) {
    doc.triangle(pts[0].x, y + pad.t + ch, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, 'F')
  }
  doc.setDrawColor(...FOREST); doc.setLineWidth(0.7)
  pts.forEach((p, i) => (i ? doc.line(pts[i - 1].x, pts[i - 1].y, p.x, p.y) : null))
  pts.forEach(p => { doc.setFillColor(...FOREST); doc.circle(p.x, p.y, 0.8, 'F') })
  doc.setFontSize(5.4); doc.setTextColor(...INK_MID)
  months.forEach((_, i) => doc.text(safe(String(i + 1)), x + pad.l + i * step, y + h - 2.5, { align: 'center' }))
}

// ── Report ──────────────────────────────────────────────────────────────────

/**
 * @param {object} d
 * @param {{name:string,sector?:string,rccm?:string,nif?:string,category?:string,id?:number}} d.company
 * @param {{name:string,year:number,total:number,scope1:number,scope2:number,scope3:number,start_month?:number,end_month?:number,site_name?:string}} d.assessment
 * @param {Array<object>} d.entries  emission_entries (kgCO2e)
 * @param {string} d.reference  numéro de dossier Hyra Carbone
 * @param {string} [d.ministryAvisNumber]  numéro de l'Avis de Conformité du Ministère (facultatif)
 * @param {string} [d.attestationDate]  date de délivrance de l'Attestation de Validation
 * @param {string} [d.auditDate]  date de l'audit terrain
 * @param {string} [d.agentName]  agent Hyra Carbone ayant réalisé l'audit
 * @param {string} [d.ministryAvisDate]  date de l'Avis de Conformité
 * @param {'yearly'|'monthly'} [d.mode]  rapport annuel ou mensuel détaillé
 * @returns {Promise<Buffer>}
 */
export async function buildBilanProPdf(d) {
  const { jsPDF: PDF } = await import('jspdf')
  const { default: table } = await import('jspdf-autotable')
  const QR = (await import('qrcode')).default

  const a = d.assessment, c = d.company
  const mode = d.mode === 'monthly' ? 'monthly' : 'yearly'
  const entries = (d.entries || []).filter(e => N(e.total_co2eq) > 0)
  const total = N(a.total) || entries.reduce((s, e) => s + N(e.total_co2eq), 0)
  const scopes = [N(a.scope1), N(a.scope2), N(a.scope3)]
  const u = unitFor(total)
  const start = Math.min(Math.max(N(a.start_month) || 1, 1), 12)
  const end = Math.min(Math.max(N(a.end_month) || 12, start), 12)
  const period = start === 1 && end === 12 ? `Année ${a.year}` : `${MONTHS[start]} - ${MONTHS[end]} ${a.year}`
  const today = new Date().toLocaleDateString('fr-FR')
  const doc = new PDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight()
  const m = 16, cw = pw - 2 * m
  const T = (s, x, y, opt) => doc.text(safe(s), x, y, opt)
  const rows = r => r.map(cells => cells.map(safe))

  const tbl = {
    theme: 'striped',
    headStyles: { fillColor: FOREST, textColor: WHITE, fontSize: 7.5, fontStyle: 'bold', cellPadding: 2 },
    footStyles: { fillColor: IVORY, textColor: FOREST_DARK, fontSize: 7.5, fontStyle: 'bold', cellPadding: 2 },
    bodyStyles: { fontSize: 6.8, textColor: INK, cellPadding: 1.7 },
    alternateRowStyles: { fillColor: IVORY_SOFT },
    styles: { lineColor: LINE, lineWidth: 0.12 },
    margin: { left: m, right: m },
  }
  const tab = opts => table(doc, {
    ...opts,
    didParseCell: info => {
      if (info.section === 'body') return
      const cs = (opts.columnStyles || {})[info.column.index]
      if (cs?.halign) info.cell.styles.halign = cs.halign
    },
  })
  const lastY = () => doc.lastAutoTable?.finalY ?? 0

  let logo = null
  try {
    const p = path.join(process.cwd(), 'public', 'logos', `company-${c.id}.png`)
    if (c.id && fs.existsSync(p)) logo = `data:image/png;base64,${fs.readFileSync(p).toString('base64')}`
  } catch { /* optional */ }

  let pageNo = 1
  let y = 22
  const header = () => {
    doc.setFillColor(...GOLD); doc.rect(0, 0, pw, 1.4, 'F')
    let hx = m
    if (logo) {
      try { doc.addImage(logo, m, 4.5, 10, 9, undefined, 'FAST'); hx = m + 13 } catch { /* skip */ }
    }
    doc.setFontSize(6.8); doc.setTextColor(...INK_MID)
    T(`${c.name} | ${period}`, hx, 10)
    T(`N° de dossier ${d.reference || '-'}`, pw - m, 10, { align: 'right' })
    doc.setDrawColor(...LINE); doc.line(m, 15, pw - m, 15)
  }
  const footer = () => {
    doc.setDrawColor(...LINE); doc.line(m, ph - 11, pw - m, ph - 11)
    doc.setFontSize(6); doc.setTextColor(...INK_LIGHT)
    T(`Hyra Carbone · Bilan carbone | ${c.name}`, m, ph - 6.5)
    T(today, pw / 2, ph - 6.5, { align: 'center' })
    T(`Page ${pageNo}`, pw - m, ph - 6.5, { align: 'right' })
  }
  const newPage = () => { footer(); doc.addPage(); pageNo++; header(); y = 22 }
  const check = n => { if (y + n > ph - 18) newPage() }
  const section = title => {
    doc.setFontSize(11.5); doc.setTextColor(...FOREST_DARK); T(title, m, y + 4)
    doc.setFillColor(...GOLD); doc.rect(m, y + 7, 26, 0.7, 'F')
    y += 13
  }

  // ── Page 1 — couverture ──
  const top = FOREST_DARK, bottom = [53, 106, 76]
  for (let i = 0; i < 70; i++) {
    const t = i / 69
    doc.setFillColor(...top.map((v, k) => Math.round(v + (bottom[k] - v) * t * t)))
    doc.rect(0, (ph / 70) * i, pw, ph / 70 + 0.5, 'F')
  }
  doc.setFillColor(...GOLD); doc.rect(0, 0, pw, 2, 'F')

  // Clean cover: gradient only, no frame or diagonal grain

  // Dossier badge: the Ministry receives a complete validation dossier
  doc.setFillColor(...GOLD); doc.roundedRect(pw - m - 42, 25, 42, 6.5, 3, 3, 'F')
  doc.setFontSize(5.6); doc.setTextColor(...FOREST_DARK)
  T('DOSSIER DE VALIDATION', pw - m - 21, 29.4, { align: 'center' })
  try {
    if (logo) {
      doc.setFillColor(...WHITE); doc.roundedRect((pw - 34) / 2 - 3, 52, 40, 40, 3, 3, 'F')
      doc.addImage(logo, (pw - 34) / 2, 55, 34, 34, undefined, 'FAST')
    } else {
      doc.setFillColor(...GOLD); doc.roundedRect((pw - 26) / 2, 55, 26, 26, 5, 5, 'F')
      doc.setDrawColor(...FOREST_DARK); doc.setLineWidth(1.3)
      doc.line((pw - 26) / 2 + 7, 74, (pw - 26) / 2 + 19, 62)
      doc.line((pw - 26) / 2 + 7, 74, (pw - 26) / 2 + 11, 74)
    }
  } catch { /* skip */ }
  doc.setFontSize(8.5); doc.setTextColor(...GOLD_LIGHT)
  T('HYRA CARBONE  ·  GREENLEAVES', pw / 2, 96, { align: 'center' })
  doc.setFontSize(8); doc.setTextColor(...GOLD_LIGHT)
  T(mode === 'monthly' ? 'RAPPORT MENSUEL DÉTAILLÉ' : 'RAPPORT ANNUEL', pw / 2, 103, { align: 'center' })
  doc.setFontSize(26); doc.setTextColor(...WHITE)
  T('Bilan carbone', pw / 2, 115, { align: 'center' })
  doc.setFontSize(12.5); doc.setTextColor(232, 226, 210)
  T(c.name, pw / 2, 127, { align: 'center' })
  doc.setFontSize(9); doc.setTextColor(200, 214, 204)
  T(`${a.name} | ${a.site_name || c.sector || 'Secteur non renseigné'} | ${period}`, pw / 2, 135, { align: 'center' })

  const badges = ['ISO 14064-1:2018', 'ISO 14069:2013', 'GHG Protocol']
  const bw = 40, gap = 4
  const bx0 = (pw - (badges.length * bw + (badges.length - 1) * gap)) / 2
  doc.setDrawColor(...GOLD_LIGHT); doc.setLineWidth(0.25); doc.setFontSize(6.4); doc.setTextColor(...WHITE)
  badges.forEach((b, i) => {
    const bx = bx0 + i * (bw + gap)
    doc.roundedRect(bx, 143, bw, 8, 4, 4, 'S')
    T(b, bx + bw / 2, 148.5, { align: 'center' })
  })

  doc.setFillColor(...FOREST); doc.roundedRect(m, 160, cw, 26, 2, 2, 'F')
  doc.setFillColor(...GOLD); doc.rect(m, 163.5, 1.2, 19, 'F')
  doc.setFontSize(7.5); doc.setTextColor(...GOLD_LIGHT); T('TOTAL DES ÉMISSIONS', m + 6, 168)
  doc.setFontSize(18); doc.setTextColor(...WHITE); T(co2Text(total, u), m + 6, 179)
  doc.setFontSize(7); doc.setTextColor(200, 214, 204)
  T(`${entries.length} postes d'émission | contrôlé par le Ministère`, pw - m - 6, 175, { align: 'right' })

  const chipW = (cw - 6) / 3
  scopes.forEach((v, i) => {
    const cx = m + i * (chipW + 3)
    doc.setFillColor(...SCOPE_RGB[i]); doc.roundedRect(cx, 190, chipW, 16, 2, 2, 'F')
    doc.setFontSize(7.5); doc.setTextColor(...WHITE); T(`Scope ${i + 1}`, cx + 4, 197)
    doc.setFontSize(9.5); T(co2Text(v, u), cx + 4, 203)
    doc.setFontSize(7); T(pct(v, total), cx + chipW - 4, 203, { align: 'right' })
  })

  if (d.reference) {
    try {
      const base = process.env.NEXT_PUBLIC_APP_URL || 'https://carbontrack.greenleaves.ga'
      const qr = await QR.toDataURL(`${base}/verify/${encodeURIComponent(d.reference)}`, {
        width: 300, margin: 1, color: { dark: '#0F2A1D', light: '#FFFFFF' },
      })
      doc.setFillColor(...WHITE); doc.roundedRect((pw - 40) / 2, 212, 40, 40, 2, 2, 'F')
      doc.addImage(qr, 'PNG', (pw - 36) / 2, 214, 36, 36, undefined, 'FAST')
      doc.setFontSize(7); doc.setTextColor(...GOLD_LIGHT)
      T(`N° de dossier ${d.reference}`, pw / 2, 258, { align: 'center' })
      doc.setFontSize(6.2); doc.setTextColor(200, 214, 204)
      T("Scannez pour vérifier l'attestation", pw / 2, 263, { align: 'center' })
    } catch { /* QR non bloquant */ }
  }
  doc.setFontSize(6); doc.setTextColor(200, 214, 204)
  T(`${c.name} | Document confidentiel | ${today}`, pw / 2, ph - 10, { align: 'center' })

  // ── Page 2 — synthèse & graphiques ──
  doc.addPage(); pageNo++; header(); y = 22
  section('Synthèse du bilan carbone')
  doc.setFillColor(...IVORY_SOFT); doc.roundedRect(m, y, cw, 24, 2, 2, 'F')
  doc.setDrawColor(...LINE); doc.roundedRect(m, y, cw, 24, 2, 2, 'S')
  const info = [
    { l: 'ENTREPRISE', v: c.name }, { l: 'SITE', v: d.assessment.site_name || 'Siège' },
    { l: 'RCCM', v: c.rccm || '-' },
    { l: 'CATÉGORIE', v: c.category || '-' },
    { l: 'ATTESTATION', v: d.attestationDate || '-' },
  ]
  const iw = cw / info.length
  info.forEach((it, i) => {
    const cx = m + i * iw + 3
    doc.setFontSize(5.6); doc.setTextColor(...INK_MID); T(it.l, cx, y + 8)
    doc.setFontSize(6.8); doc.setTextColor(...INK)
    // Explicit baselines: jsPDF's default multi-line spacing made adjacent
    // lines touch inside these compact header cards.
    doc.splitTextToSize(safe(it.v), iw - 5).slice(0, 2).forEach((line, li) => {
      T(line, cx, y + 14 + li * 5)
    })
    if (i < info.length - 1) { doc.setDrawColor(...LINE); doc.line(m + (i + 1) * iw, y + 3, m + (i + 1) * iw, y + 21) }
  })
  y += 30

  // Hyra dossier band — the report is also the Ministry's validation dossier
  if (d.attestationDate || d.agentName) {
    doc.setFillColor(...IVORY); doc.roundedRect(m, y, cw, 14, 2, 2, 'F')
    doc.setFillColor(...GOLD); doc.rect(m, y + 2.5, 1.2, 9, 'F')
    doc.setFontSize(6.4); doc.setTextColor(...FOREST_DARK); T('DOSSIER DE VALIDATION', m + 4, y + 5)
    doc.setFontSize(6.4); doc.setTextColor(...INK)
    T(`Attestation délivrée le ${d.attestationDate || '-'} | Audit du ${d.auditDate || '-'}`, m + 4, y + 10.5)
    doc.setTextColor(...INK_MID)
    const seal = d.ministryAvisNumber
      ? `Avis de Conformité n° ${d.ministryAvisNumber}${d.ministryAvisDate ? ` du ${d.ministryAvisDate}` : ''}`
      : `Agent ${d.agentName || '-'}`
    T(seal, pw - m - 4, y + 10.5, { align: 'right' })
    y += 18
  }

  doc.setFillColor(...FOREST_DARK); doc.roundedRect(m, y, cw, 19, 2, 2, 'F')
  doc.setFillColor(...GOLD); doc.rect(m, y + 3, 1.2, 13, 'F')
  doc.setFontSize(7); doc.setTextColor(...GOLD_LIGHT); T('ÉMISSIONS TOTALES', m + 6, y + 7.5)
  doc.setFontSize(15); doc.setTextColor(...WHITE); T(co2Text(total, u), m + 6, y + 14.5)
  doc.setFontSize(6.8); doc.setTextColor(200, 214, 204)
  T(`${a.name} | ${period}`, pw - m - 5, y + 11, { align: 'right' })
  y += 24

  const scopeCards = (cw - 6) / 3
  scopes.forEach((v, i) => {
    const cx = m + i * (scopeCards + 3)
    doc.setFillColor(...SCOPE_RGB[i].map(rgb => Math.round(rgb + (255 - rgb) * 0.86))); doc.roundedRect(cx, y, scopeCards, 18, 2, 2, 'F')
    doc.setFillColor(...SCOPE_RGB[i]); doc.rect(cx, y, scopeCards, 1.5, 'F')
    doc.setFontSize(7.5); doc.setTextColor(...FOREST_DARK); T(`Scope ${i + 1}`, cx + 3.5, y + 7)
    doc.setFontSize(9.5); doc.setTextColor(...INK); T(co2Text(v, u), cx + 3.5, y + 13.5)
    doc.setFontSize(6.5); doc.setTextColor(...INK_MID); T(pct(v, total), cx + scopeCards - 3.5, y + 13.5, { align: 'right' })
  })
  y += 24

  const half = (cw - 4) / 2
  const ch = 56
  doc.setFillColor(...IVORY_SOFT); doc.roundedRect(m, y, half, ch, 2, 2, 'F')
  doc.setFontSize(7.5); doc.setTextColor(...FOREST_DARK); T('Répartition par scope', m + 3, y + 7)
  donut(doc, m + 2, y + 9, half - 4, ch - 12, scopes.map((v, i) => ({ label: `Scope ${i + 1}`, value: v, color: SCOPE_HEX[i] })).filter(s => s.value > 0), u)

  const byCat = {}
  entries.forEach(e => { const k = e.category || 'Autre'; byCat[k] = (byCat[k] || 0) + N(e.total_co2eq) })
  const cats = Object.entries(byCat).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
  doc.setFillColor(...IVORY_SOFT); doc.roundedRect(m + half + 4, y, half, ch, 2, 2, 'F')
  doc.setFontSize(7.5); doc.setTextColor(...FOREST_DARK); T('Émissions par catégorie', m + half + 7, y + 7)
  hBars(doc, m + half + 6, y + 9, half - 4, ch - 12, cats.slice(0, 8).map(([k, v], i) => ({ label: catLabel(k), value: v, color: SERIES[i % SERIES.length] })), u, 18)
  y += ch + 6

  const byMonth = Array.from({ length: 12 }, (_, i) => {
    const mes = entries.filter(e => N(e.month) === i + 1)
    return {
      month: i + 1, total: mes.reduce((s, e) => s + N(e.total_co2eq), 0),
      scope1: mes.filter(e => N(e.scope) === 1).reduce((s, e) => s + N(e.total_co2eq), 0),
      scope2: mes.filter(e => N(e.scope) === 2).reduce((s, e) => s + N(e.total_co2eq), 0),
      scope3: mes.filter(e => N(e.scope) === 3).reduce((s, e) => s + N(e.total_co2eq), 0),
    }
  })
  const hasMonthly = byMonth.some(x => x.total > 0)
  if (hasMonthly) {
    check(50)
    const mh = 38
    doc.setFillColor(...IVORY_SOFT); doc.roundedRect(m, y, half, mh + 10, 2, 2, 'F')
    doc.setFontSize(7.5); doc.setTextColor(...FOREST_DARK); T('Suivi mensuel par scope', m + 3, y + 7)
    monthChart(doc, m + 2, y + 9, half - 4, mh - 2, byMonth, u)
    doc.setFillColor(...IVORY_SOFT); doc.roundedRect(m + half + 4, y, half, mh + 10, 2, 2, 'F')
    doc.setFontSize(7.5); doc.setTextColor(...FOREST_DARK); T('Cumul des émissions', m + half + 7, y + 7)
    cumulative(doc, m + half + 6, y + 9, half - 4, mh - 2, byMonth, u)
    y += mh + 14
  }

  // ── Page 3 — postes d'émissions ──
  newPage()
  section('Postes d’émissions par scope')
  doc.setFontSize(7); doc.setTextColor(...INK_MID)
  T(`${entries.length} lignes de calcul | quantités, facteurs d'émission et résultats en ${UNIT_PDF[u]}`, m, y + 1)
  y += 5
  const sorted = entries.slice().sort((x, z) => N(x.scope) - N(z.scope) || String(x.category).localeCompare(String(z.category)) || N(x.month) - N(z.month))
  tab({
    ...tbl, startY: y,
    head: rows([['Source d’émission', 'Catégorie', 'Sc.', 'Quantité', 'Unité', 'FE', `Émissions (${UNIT_PDF[u]})`]]),
    body: rows(sorted.map(e => [
      clip(e.factor_name || e.description || '-', 36), catLabel(e.category), String(N(e.scope)),
      num(e.quantity, 2), String(e.unit || '').replace('kgCO2eq/', ''), num(e.factor_value, 3), co2(e.total_co2eq, u),
    ])),
    foot: rows([[`Total (${sorted.length} postes)`, '', '', '', '', '', co2(total, u)]]),
    columnStyles: { 0: { cellWidth: 56 }, 2: { cellWidth: 10, halign: 'center' }, 3: { halign: 'right', cellWidth: 20 }, 4: { cellWidth: 18 }, 5: { halign: 'right', cellWidth: 16 }, 6: { halign: 'right' } },
  })
  y = lastY() + 10

  // ── Catégories GHG / ISO ──
  check(40)
  const byGhg = {}
  const byIso = {}
  entries.forEach(e => {
    const g = e.ghg_category || 'Autre'; byGhg[g] = (byGhg[g] || 0) + N(e.total_co2eq)
    const i = e.iso_category || 'Autre'
    byIso[i] ??= { total: 0, scope: N(e.scope), count: 0 }
    byIso[i].total += N(e.total_co2eq); byIso[i].count++
  })
  const ghg = Object.entries(byGhg).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
  if (ghg.length) {
    section('Catégories GHG Protocol')
    tab({
      ...tbl, startY: y,
      head: rows([['Catégorie GHG', `Émissions (${UNIT_PDF[u]})`, 'Part']]),
      body: rows(ghg.map(([k, v]) => [clip(k, 58), co2(v, u), pct(v, total)])),
      foot: rows([['Total', co2(total, u), '100 %']]),
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right', cellWidth: 22 } },
    })
    y = lastY() + 10
  }
  const iso = Object.entries(byIso).filter(([, v]) => v.total > 0).sort((a, b) => a[0].localeCompare(b[0]))
  if (iso.length) {
    check(40)
    section('Postes ISO 14064-1 / ISO 14069')
    tab({
      ...tbl, startY: y,
      head: rows([['Poste ISO', 'Scope', 'Lignes', `Émissions (${UNIT_PDF[u]})`, 'Part']]),
      body: rows(iso.map(([k, v]) => [clip(isoLabel(k), 42), `Scope ${v.scope}`, String(v.count), co2(v.total, u), pct(v.total, total)])),
      foot: rows([['Total', '', String(entries.length), co2(total, u), '100 %']]),
      columnStyles: { 2: { halign: 'right', cellWidth: 16 }, 3: { halign: 'right' }, 4: { halign: 'right', cellWidth: 20 } },
    })
    y = lastY() + 10
  }

  // ── Suivi mensuel + principales sources ──
  if (mode === 'monthly' && hasMonthly) {
    check(38)
    section('Suivi mensuel des émissions')
    tab({
      ...tbl, startY: y,
      head: rows([['Mois', `Scope 1 (${UNIT_PDF[u]})`, `Scope 2 (${UNIT_PDF[u]})`, `Scope 3 (${UNIT_PDF[u]})`, `Total (${UNIT_PDF[u]})`]]),
      body: rows(byMonth.map(mo => [MONTHS[mo.month], co2(mo.scope1, u), co2(mo.scope2, u), co2(mo.scope3, u), co2(mo.total, u)])),
      foot: rows([['Total', co2(scopes[0], u), co2(scopes[1], u), co2(scopes[2], u), co2(total, u)]]),
      showFoot: 'lastPage',
      columnStyles: { 0: { cellWidth: 24 }, 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
    })
    y = lastY() + 10
  }

  const srcMap = {}
  entries.forEach(e => {
    const k = e.factor_name || 'Source'
    srcMap[k] ??= { name: k, total: 0, scope: N(e.scope), category: e.category, quantity: 0, unit: e.unit }
    srcMap[k].total += N(e.total_co2eq); srcMap[k].quantity += N(e.quantity)
  })
  const sources = Object.values(srcMap).sort((a, b) => b.total - a.total).slice(0, 10)
  if (sources.length) {
    check(44)
    section('Principales sources d’émissions')
    const sh = Math.max(30, Math.min(60, sources.length * 4.5 + 6))
    doc.setFillColor(...IVORY_SOFT); doc.roundedRect(m, y, cw, sh, 2, 2, 'F')
    hBars(doc, m + 3, y + 2, cw - 6, sh - 4, sources.map(s => ({ label: s.name, value: s.total, color: SCOPE_HEX[Math.min(Math.max(s.scope, 1), 3) - 1] })), u, 44)
    y += sh + 4
    tab({
      ...tbl, startY: y,
      head: rows([['#', 'Source', 'Catégorie', 'Scope', 'Quantité', `Émissions (${UNIT_PDF[u]})`]]),
      body: rows(sources.map((s, i) => [String(i + 1), clip(s.name, 44), catLabel(s.category), `Scope ${s.scope}`, num(s.quantity, 1), co2(s.total, u)])),
      columnStyles: { 0: { cellWidth: 8, halign: 'center' }, 1: { cellWidth: 60 }, 3: { cellWidth: 16 }, 4: { halign: 'right', cellWidth: 22 }, 5: { halign: 'right' } },
    })
    y = lastY() + 10
  }

  // ── Méthodologie ──
  check(62)
  section('Méthodologie et références')
  doc.setFillColor(...IVORY_SOFT); doc.roundedRect(m, y, cw, 45, 2, 2, 'F')
  doc.setFontSize(7.2); doc.setTextColor(...INK)
  const lines = [
    'Bilan réalisé conformément aux référentiels suivants :',
    '  - GHG Protocol Corporate Standard (WRI/WBCSD)',
    '  - ISO 14064-1:2018 - Quantification et déclaration des émissions de GES',
    '  - ISO 14069:2013 - Guide d’application de l’ISO 14064-1',
    '',
    `Facteurs d’émission : Base Carbone ADEME et sources reconnues. Résultats en ${UNIT_PDF[u]}.`,
    'Scope 1 : émissions directes. Scope 2 : énergie achetée. Scope 3 : autres émissions indirectes.',
    `Périmètre : ${start === 1 && end === 12 ? '12 mois' : `${end - start + 1} mois`} | N° de dossier ${d.reference || '-'}`,
  ]
  let ly = y + 7
  for (const line of lines) { T(line, m + 4, ly); ly += 5 }
  doc.setFontSize(6); doc.setTextColor(...INK_LIGHT)
  T('Bilan réalisé par l’entreprise et validé par Hyra Carbone. Document officiel du dossier de validation.', m, y + 51)
  footer()

  return Buffer.from(doc.output('arraybuffer'))
}

export default buildBilanProPdf
