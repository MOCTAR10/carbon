import { NextRequest, NextResponse } from "next/server"
import fs from "fs/promises"
import path from "path"
import { randomUUID } from "crypto"
import { getSession } from "@/lib/auth"
import { query } from "@/lib/db"
import { checkUpload, EVIDENCE_EXTENSIONS, EVIDENCE_MAX_BYTES } from "@/lib/uploads"
import { notifyCompanyUsers } from "@/lib/notifications"
import { type SubscriptionStatus } from "@/lib/subscription-status"

export const dynamic = "force-dynamic"

const UPLOAD_DIR = path.join(process.cwd(), "uploads", "admin-subscriptions")
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "")

async function requireAdmin() {
  const session = await getSession("admin")
  if (!session) return null
  const result = await query("SELECT role FROM users WHERE id = $1", [session.userId])
  if (result.rows.length === 0 || result.rows[0].role !== "admin") return null
  return session
}

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const admin = await requireAdmin()
    if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 })

    const companyId = parseInt(params.id, 10)
    if (!Number.isInteger(companyId) || companyId <= 0) return NextResponse.json({ error: "Entreprise invalide" }, { status: 400 })

    const companyRes = await query("SELECT id, name, subscription_status FROM companies WHERE id = $1", [companyId])
    if (companyRes.rows.length === 0) return NextResponse.json({ error: "Entreprise introuvable" }, { status: 404 })

    const form = await request.formData()
    const action = str(form.get("action"), 40)
    const note = str(form.get("note"), 500)

    if (action === "request_payment") {
      await query("UPDATE companies SET subscription_status='pending', subscription_status_updated_at=NOW(), subscription_status_updated_by=$2, subscription_status_note=NULLIF($3,''), updated_at=NOW() WHERE id=$1", [companyId, admin.userId, note])
      await notifyCompanyUsers(companyId, "system", "Demande de paiement", "L’administration vous invite à régulariser votre abonnement annuel à la plateforme. Votre accès reste disponible pendant la régularisation.", "/dashboard").catch(() => {})
      return NextResponse.json({ success: true, status: "pending" as SubscriptionStatus })
    }

    if (action === "suspend") {
      await query("UPDATE companies SET subscription_status='suspended', subscription_status_updated_at=NOW(), subscription_status_updated_by=$2, subscription_status_note=NULLIF($3,''), updated_at=NOW() WHERE id=$1", [companyId, admin.userId, note])
      await notifyCompanyUsers(companyId, "system", "Accès suspendu temporairement", "Votre accès à la plateforme a été temporairement suspendu par l’administration. Contactez l’administration pour plus d’informations.", "/dashboard").catch(() => {})
      return NextResponse.json({ success: true, status: "suspended" as SubscriptionStatus })
    }

    if (action === "reactivate" || action === "set_pending") {
      const resolved: SubscriptionStatus = "pending"
      await query("UPDATE companies SET subscription_status=$2, subscription_status_updated_at=NOW(), subscription_status_updated_by=$3, subscription_status_note=NULLIF($4,''), updated_at=NOW() WHERE id=$1", [companyId, resolved, admin.userId, note])
      await notifyCompanyUsers(companyId, "system", "Accès rétabli", "Votre accès à la plateforme a été rétabli. Le statut de votre abonnement est en cours de régularisation.", "/dashboard").catch(() => {})
      return NextResponse.json({ success: true, status: resolved })
    }

    if (action === "activate") {
      const file = form.get("proof")
      let proofPath: string
      let proofName: string
      let reference = str(form.get("reference"), 120)
      let paidAt: Date | null = null
      let amount: number | null = null
      let paymentId: number | null = null

      if (file instanceof File && file.size > 0) {
        const checked = await checkUpload(file, EVIDENCE_EXTENSIONS, EVIDENCE_MAX_BYTES)
        if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: 400 })

        const paidAtRaw = str(form.get("paidAt"), 30)
        const amountRaw = str(form.get("amount"), 30)
        amount = amountRaw ? Number(amountRaw.replace(/\s/g, "").replace(",", ".")) : null
        paidAt = paidAtRaw ? new Date(paidAtRaw) : null
        if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
          return NextResponse.json({ error: "Montant invalide." }, { status: 400 })
        }
        if (paidAt && Number.isNaN(paidAt.getTime())) {
          return NextResponse.json({ error: "Date de paiement invalide." }, { status: 400 })
        }

        await fs.mkdir(UPLOAD_DIR, { recursive: true })
        const safeName = `sub-${companyId}-${randomUUID()}.${checked.ext}`
        await fs.writeFile(path.join(UPLOAD_DIR, safeName), checked.buffer)
        proofPath = `/admin-subscriptions/${safeName}`
        proofName = file.name.slice(0, 255)
      } else {
        // No admin upload: use the proof the company submitted from its Conformité page.
        const pending = await query(
          `SELECT id, amount, reference, paid_at, proof_path, proof_name
           FROM company_payments
           WHERE company_id = $1 AND status = 'submitted' AND proof_path IS NOT NULL
           ORDER BY paid_at DESC, id DESC LIMIT 1`,
          [companyId]
        )
        if (pending.rows.length === 0) {
          return NextResponse.json({ error: "Aucune preuve de paiement à vérifier. Demandez à l’entreprise de téléverser son justificatif." }, { status: 400 })
        }
        const p = pending.rows[0]
        paymentId = p.id
        proofPath = p.proof_path
        proofName = p.proof_name || 'preuve-paiement'
        reference = p.reference || reference
        paidAt = p.paid_at ? new Date(p.paid_at) : new Date()
        amount = p.amount == null ? null : Number(p.amount)
      }

      if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
        return NextResponse.json({ error: "Montant invalide." }, { status: 400 })
      }

      const companyAmount = await query(`SELECT annual_amount FROM companies WHERE id = $1`, [companyId])
      const annual = companyAmount.rows[0]?.annual_amount
      const effectiveAmount = amount ?? (annual == null ? null : Number(annual))

      await query(
        `UPDATE companies
         SET subscription_status='active', subscription_status_updated_at=NOW(), subscription_status_updated_by=$2, subscription_status_note=NULLIF($3,''),
             subscription_activated_at=NOW(), subscription_activated_by=$2, subscription_proof_path=$4, subscription_proof_name=$5,
             subscription_proof_reference=NULLIF($6,''), subscription_proof_paid_at=$7::timestamp, subscription_proof_amount=$8,
             annual_amount = COALESCE(annual_amount, $8), payment_status='paid', updated_at=NOW()
         WHERE id=$1`,
        [companyId, admin.userId, note, proofPath, proofName, reference, paidAt ? paidAt.toISOString() : null, effectiveAmount]
      )

      if (paymentId != null) {
        await query(`UPDATE company_payments SET status='verified' WHERE id=$1`, [paymentId])
      }

      const startsAt = paidAt ?? new Date()
      const expiresAt = new Date(startsAt)
      expiresAt.setFullYear(expiresAt.getFullYear() + 1)
      await query(`UPDATE subscriptions SET status='expired' WHERE company_id=$1 AND status='active'`, [companyId])
      await query(
        `INSERT INTO subscriptions
           (company_id, plan, amount, currency, payment_method, payment_ref, status, starts_at, expires_at)
         VALUES ($1, 'annual', $2, 'FCFA', 'virement', NULLIF($3,''), 'active', $4, $5)`,
        [companyId, effectiveAmount ?? 0, reference, startsAt, expiresAt]
      )

      await notifyCompanyUsers(companyId, "system", "Abonnement actif", "Votre paiement a été vérifié par l’administration. Votre abonnement annuel est actif.", "/dashboard").catch(() => {})
      return NextResponse.json({ success: true, status: "active" as SubscriptionStatus })
    }

    return NextResponse.json({ error: "Action invalide" }, { status: 400 })
  } catch (error) {
    console.error("Admin subscription status error:", error)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}
