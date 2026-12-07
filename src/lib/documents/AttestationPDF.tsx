import React from 'react'
import { Document, Page, Text, View, Image, StyleSheet, pdf } from '@react-pdf/renderer'

// Attestation de Validation — the official document delivered by Hyra Carbone / GreenLeaves
// once the field audit is complete. It is generated here, printed, signed and stamped, then
// the scanned copy is uploaded to the company dossier (that upload makes the dossier complete).

export interface AttestationData {
  /** Unique dossier number (CT-YYYY-NNNNN) — the only tracking number printed on the document */
  reference: string
  companyName: string
  companyRccm: string
  companyNif: string
  companySector: string
  siteName: string
  siteAddress: string
  assessmentName: string
  assessmentYear: number
  approach: string
  /** kgCO2e, as stored on the assessment */
  totalCo2eq: number
  scope1: number
  scope2: number
  scope3: number
  agentName: string | null
  auditDate: string | null
  auditLocation: string | null
  attestationDate: string
  /** Public verification URL + pre-rendered QR (optional) */
  verifyUrl: string | null
  qrDataUrl: string | null
  generatedAt: string
}

const C = {
  forest: '#0c2d24',
  forestMid: '#14532d',
  gold: '#b8863b',
  goldLight: '#e2be6a',
  ink: '#1f2a27',
  gray: '#5f6b66',
  light: '#f5f2ea',
  border: '#d9d2c3',
  white: '#ffffff',
}

const s = StyleSheet.create({
  page: {
    fontFamily: 'Helvetica',
    backgroundColor: C.white,
    paddingTop: 42,
    paddingHorizontal: 48,
    paddingBottom: 42,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.45,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 2,
    borderBottomColor: C.forest,
    paddingBottom: 14,
  },
  brandBlock: { flexDirection: 'column' },
  brand: { fontSize: 15, fontFamily: 'Helvetica-Bold', color: C.forest, letterSpacing: 0.6 },
  brandSub: { fontSize: 7.5, color: C.gray, marginTop: 2, letterSpacing: 0.8, textTransform: 'uppercase' },
  republic: { alignItems: 'flex-end' },
  republicLine: { fontSize: 7.5, color: C.gray, textTransform: 'uppercase', letterSpacing: 0.7 },
  republicStrong: { fontSize: 8.5, fontFamily: 'Helvetica-Bold', color: C.forest, marginTop: 2 },

  titleWrap: { marginTop: 26, marginBottom: 20, alignItems: 'center' },
  eyebrow: { fontSize: 8, letterSpacing: 3, color: C.gold, fontFamily: 'Helvetica-Bold', textTransform: 'uppercase' },
  title: { fontSize: 24, fontFamily: 'Helvetica-Bold', color: C.forest, marginTop: 8, textAlign: 'center' },
  subtitle: { fontSize: 10, color: C.gray, marginTop: 6, textAlign: 'center' },
  refPill: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.light,
    borderRadius: 3,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  refLabel: { fontSize: 6.5, color: C.gray, textTransform: 'uppercase', letterSpacing: 1.2, textAlign: 'center' },
  refValue: { fontSize: 12, fontFamily: 'Helvetica-Bold', color: C.ink, textAlign: 'center', marginTop: 2 },

  sectionTitle: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: C.forestMid,
    textTransform: 'uppercase',
    letterSpacing: 1.4,
    marginTop: 18,
    marginBottom: 7,
  },
  row2: { flexDirection: 'row', gap: 16 },
  col: { flex: 1 },
  field: { marginBottom: 7 },
  label: { fontSize: 6.8, color: C.gray, textTransform: 'uppercase', letterSpacing: 0.8 },
  value: { fontSize: 9.5, color: C.ink, fontFamily: 'Helvetica-Bold', marginTop: 1 },

  results: { flexDirection: 'row', gap: 6, marginTop: 4 },
  resultCell: {
    flex: 1,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.light,
    borderRadius: 3,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  resultLabel: { fontSize: 6.5, color: C.gray, textTransform: 'uppercase', letterSpacing: 0.8 },
  resultValue: { fontSize: 12, fontFamily: 'Helvetica-Bold', color: C.forest, marginTop: 3 },
  resultTotal: { backgroundColor: C.forest, borderColor: C.forest },
  resultTotalLabel: { color: C.goldLight },
  resultTotalValue: { color: C.white },

  paragraph: { fontSize: 9.5, color: C.ink, marginTop: 4, textAlign: 'justify' },
  bold: { fontFamily: 'Helvetica-Bold', color: C.forest },

  signRow: { flexDirection: 'row', gap: 18, marginTop: 26 },
  signBox: {
    flex: 1,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 3,
    minHeight: 108,
    padding: 10,
  },
  signTitle: { fontSize: 7.5, fontFamily: 'Helvetica-Bold', color: C.forestMid, textTransform: 'uppercase', letterSpacing: 1 },
  signHint: { fontSize: 7.2, color: C.gray, marginTop: 5 },
  stampPlaceholder: {
    marginTop: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: C.border,
    borderRadius: 60,
    height: 62,
    width: 62,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stampText: { fontSize: 6, color: C.gray, textAlign: 'center' },

  verifyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 22, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 12 },
  qr: { width: 64, height: 64 },
  verifyText: { flex: 1 },
  verifyTitle: { fontSize: 7, fontFamily: 'Helvetica-Bold', color: C.forestMid, textTransform: 'uppercase', letterSpacing: 0.8 },
  verifyUrl: { fontSize: 7.5, color: C.gray, marginTop: 2 },

  footer: {
    position: 'absolute',
    bottom: 24,
    left: 48,
    right: 48,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 6.5,
    color: C.gray,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 7,
  },
})

function fmtDate(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })
}

/** Emissions are stored in kgCO2e; the attestation reports tonnes. */
function fmtT(kg: number) {
  return `${(kg / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 }).replace(/\u202f|\u00a0/g, ' ')} tCO₂e`
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <Text style={s.value}>{value || '—'}</Text>
    </View>
  )
}

function AttestationDocument({ d }: { d: AttestationData }) {
  return (
    <Document
      title={`Attestation de Validation ${d.reference}`}
      author="Hyra Carbone — GreenLeaves"
      subject={`Bilan GES ${d.assessmentYear} — ${d.companyName}`}
    >
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          <View style={s.brandBlock}>
            <Text style={s.brand}>HYRA CARBONE</Text>
            <Text style={s.brandSub}>GreenLeaves · Plateforme nationale du bilan carbone</Text>
          </View>
          <View style={s.republic}>
            <Text style={s.republicLine}>République gabonaise</Text>
            <Text style={s.republicStrong}>Ministère de l’Environnement &amp; Climat</Text>
          </View>
        </View>

        <View style={s.titleWrap}>
          <Text style={s.eyebrow}>Document officiel</Text>
          <Text style={s.title}>ATTESTATION DE VALIDATION</Text>
          <Text style={s.subtitle}>Bilan des émissions de gaz à effet de serre</Text>
          <View style={s.refPill}>
            <Text style={s.refLabel}>N° de dossier</Text>
            <Text style={s.refValue}>{d.reference}</Text>
          </View>
        </View>

        <Text style={s.sectionTitle}>Entité déclarante</Text>
        <View style={s.row2}>
          <View style={s.col}>
            <Field label="Raison sociale" value={d.companyName} />
            <Field label="RCCM" value={d.companyRccm} />
          </View>
          <View style={s.col}>
            <Field label="NIF" value={d.companyNif} />
            <Field label="Secteur d’activité" value={d.companySector} />
          </View>
        </View>
        <View style={s.row2}>
          <View style={s.col}>
            <Field label="Site audité" value={d.siteName} />
          </View>
          <View style={s.col}>
            <Field label="Adresse" value={d.siteAddress} />
          </View>
        </View>

        <Text style={s.sectionTitle}>Périmètre de la validation</Text>
        <View style={s.row2}>
          <View style={s.col}>
            <Field label="Bilan" value={d.assessmentName} />
            <Field label="Exercice" value={String(d.assessmentYear)} />
          </View>
          <View style={s.col}>
            <Field label="Approche" value={d.approach || 'Contrôle opérationnel'} />
            <Field label="Date de délivrance" value={fmtDate(d.attestationDate)} />
          </View>
        </View>

        <Text style={s.sectionTitle}>Émissions validées</Text>
        <View style={s.results}>
          <View style={s.resultCell}>
            <Text style={s.resultLabel}>Scope 1</Text>
            <Text style={s.resultValue}>{fmtT(d.scope1)}</Text>
          </View>
          <View style={s.resultCell}>
            <Text style={s.resultLabel}>Scope 2</Text>
            <Text style={s.resultValue}>{fmtT(d.scope2)}</Text>
          </View>
          <View style={s.resultCell}>
            <Text style={s.resultLabel}>Scope 3</Text>
            <Text style={s.resultValue}>{fmtT(d.scope3)}</Text>
          </View>
          <View style={[s.resultCell, s.resultTotal]}>
            <Text style={[s.resultLabel, s.resultTotalLabel]}>Total</Text>
            <Text style={[s.resultValue, s.resultTotalValue]}>{fmtT(d.totalCo2eq)}</Text>
          </View>
        </View>

        <Text style={s.paragraph}>
          La présente attestation certifie que le bilan des émissions de gaz à effet de serre de{' '}
          <Text style={s.bold}>{d.companyName}</Text> pour l’exercice <Text style={s.bold}>{d.assessmentYear}</Text>, portant sur le
          site <Text style={s.bold}>{d.siteName}</Text>, a fait l’objet d’un audit terrain réalisé par un agent de Hyra Carbone.
          Les données déclarées, les facteurs d’émission appliqués et les justificatifs fournis par l’entreprise ont été
          contrôlés. Les émissions validées s’élèvent à <Text style={s.bold}>{fmtT(d.totalCo2eq)}</Text>.
        </Text>
        <Text style={s.paragraph}>
          Cette attestation valide le dossier de l’exercice concerné et le rend complet au sens du dispositif national.
          Elle est établie en un original, revêtu de la signature et du cachet de Hyra Carbone, et téléversée au dossier
          de l’entreprise sur la plateforme. Sa validité peut être vérifiée en ligne à partir du numéro de dossier.
        </Text>

        <Text style={s.sectionTitle}>Audit terrain</Text>
        <View style={s.row2}>
          <View style={s.col}>
            <Field label="Agent auditeur" value={d.agentName ?? '—'} />
            <Field label="Date de l’audit" value={fmtDate(d.auditDate)} />
          </View>
          <View style={s.col}>
            <Field label="Lieu de l’audit" value={d.auditLocation ?? '—'} />
            <Field label="N° de dossier" value={d.reference} />
          </View>
        </View>

        <View style={s.signRow}>
          <View style={s.signBox}>
            <Text style={s.signTitle}>Pour Hyra Carbone</Text>
            <Text style={s.signHint}>Nom, fonction et signature de l’agent habilité</Text>
          </View>
          <View style={s.signBox}>
            <Text style={s.signTitle}>Cachet de l’organisme</Text>
            <View style={s.stampPlaceholder}>
              <Text style={s.stampText}>Cachet{'\n'}Hyra Carbone</Text>
            </View>
          </View>
        </View>

        {d.verifyUrl && (
          <View style={s.verifyRow}>
            {/* react-pdf <Image> has no alt attribute */}
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            {d.qrDataUrl ? <Image src={d.qrDataUrl} style={s.qr} /> : null}
            <View style={s.verifyText}>
              <Text style={s.verifyTitle}>Vérification d’authenticité</Text>
              <Text style={s.verifyUrl}>{d.verifyUrl}</Text>
            </View>
          </View>
        )}

        <View style={s.footer} fixed>
          <Text>Hyra Carbone — Attestation de Validation · N° {d.reference}</Text>
          <Text>Générée le {fmtDate(d.generatedAt)}</Text>
        </View>
      </Page>
    </Document>
  )
}

export async function generateAttestationPDF(data: AttestationData): Promise<Buffer> {
  const blob = await pdf(<AttestationDocument d={data} />).toBlob()
  return Buffer.from(await blob.arrayBuffer())
}
