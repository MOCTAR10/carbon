"""Build the landscape A4 guide for the company space (Espace entreprise).

Inputs:
  - %TEMP%/opencode/ent-capture.json : fresh screenshots metadata + numbered pins
  - docs/entreprise-guide-assets/<id>.jpg : the screenshots themselves
  - scripts/entreprise-guide-content.json : French copy, one entry per screen id

Output:
  - docs/Hyra-Carbone-Guide-Espace-Entreprise.html (rendered to PDF by Playwright)
"""

from __future__ import annotations

import html
import json
import os
import re
from pathlib import Path

from PIL import Image

APP = Path(__file__).resolve().parents[1]
CAPTURE = Path(os.environ.get("TEMP", "")) / "opencode" / "ent-capture.json"
CONTENT = Path(__file__).with_name("entreprise-guide-content.json")
ASSETS = APP / "docs" / "entreprise-guide-assets"
OUT_HTML = APP / "docs" / "Hyra-Carbone-Guide-Espace-Entreprise.html"

GUIDE_NAME = "Hyra Carbone · Guide de l’espace entreprise"
DOC_TITLE = "Hyra Carbone — Guide de l’espace entreprise"

TITLE_OVERRIDES = {
    "registre-public": "L’annuaire des entreprises enregistrées",
}

# Reading order: section key -> (divider title, divider subtitle, [page ids])
SECTIONS: list[tuple[str, str, str, list[str]]] = [
    (
        "Démarrer",
        "Démarrer",
        "Connexion, annuaire des entreprises et vérification d’un avis.",
        [
            "login-email",
            "login-password",
            "register-top",
            "register-bottom",
            "register-send",
            "registre-public",
            "verify-top",
            "verify-bottom",
        ],
    ),
    (
        "Repères",
        "Se repérer dans l’espace",
        "Le menu replié, puis le menu ouvert et épinglé.",
        ["menu-rail", "menu-pinned"],
    ),
    (
        "Pilotage",
        "Pilotage",
        "Tableau de bord : empreinte, accès, conformité et prochaine étape.",
        ["dashboard-top", "dashboard-bottom"],
    ),
    (
        "Outils",
        "Outils",
        "Notifications et recherche rapide, disponibles sur toutes les pages.",
        ["notifications", "command-palette"],
    ),
    (
        "Sites",
        "Sites & entités",
        "Déclarer le périmètre : un site, puis un bilan par site et par exercice.",
        ["sites-list", "sites-modal"],
    ),
    (
        "Bilans carbone",
        "Bilans carbone",
        "Créer un bilan, saisir chaque catégorie, joindre les justificatifs.",
        [
            "assessments-list",
            "assessments-create",
            "assessment-top",
            "assessment-synthese",
            "saisie-energie",
            "saisie-non-energy",
            "saisie-inputs",
            "saisie-freight",
            "saisie-transport",
            "saisie-waste",
            "saisie-capital",
            "search-source",
            "all-factors",
            "save-bar",
            "documents",
            "assessment-method",
        ],
    ),
    (
        "Copilote carbone",
        "Le Copilote carbone",
        "Profil, collecte, scope 3, contrôles et analyse.",
        [
            "copilot-profile",
            "copilot-collect",
            "copilot-scope3",
            "copilot-checks",
            "copilot-analysis",
        ],
    ),
    (
        "Avis & certification",
        "Avis & certification",
        "Demander un avis, suivre l’audit, consulter l’attestation délivrée.",
        ["request-avis", "avis-list", "avis-detail"],
    ),
    (
        "Conformité",
        "Conformité & accès",
        "Contrôles d’accès, alertes ouvertes et journal des décisions.",
        ["conformite"],
    ),
    (
        "Finances",
        "Finances",
        "Abonnement, preuve de paiement et historique des opérations.",
        ["paiements", "paiements-preuve"],
    ),
    (
        "Rapports",
        "Rapports",
        "Vue d’ensemble, mensuel, GHG Protocol, ISO 14064, export PDF et bilan généré.",
        [
            "reports-overview",
            "reports-monthly",
            "reports-ghg",
            "reports-iso",
            "reports-posts",
            "reports-download",
            "bilan-pdf-cover",
            "bilan-pdf-synthese",
            "bilan-pdf-postes",
            "bilan-pdf-methode",
        ],
    ),
    (
        "Compte",
        "Votre compte",
        "Profil, identité de l’entreprise, sécurité et conformité.",
        ["settings-top", "settings-security"],
    ),
    (
        "Sur téléphone",
        "Sur téléphone",
        "Le même espace, adapté à l’écran : tableau de bord, menu et bilan.",
        ["mobile-dashboard", "mobile-menu", "mobile-assessment"],
    ),
]


def e(value: object) -> str:
    return html.escape(str(value), quote=True)


def image_size(path: Path) -> tuple[int, int]:
    try:
        with Image.open(path) as im:
            return im.width, im.height
    except Exception:
        return 1440, 900


def pastille_html(points: list[dict]) -> str:
    out = ""
    for i, p in enumerate(points, start=1):
        try:
            x = max(1.5, min(98.5, float(p.get("x", 50))))
            y = max(1.5, min(98.5, float(p.get("y", 30))))
        except (TypeError, ValueError):
            continue
        out += f'<span class="pastille" style="left:{x:.2f}%;top:{y:.2f}%">{i}</span>'
    return out


def point_list(points: list[dict]) -> str:
    out = ""
    for i, point in enumerate(points, start=1):
        out += (
            f'<li><span class="num">{i:02d}</span><div><strong>{e(point.get("label", ""))}</strong>'
            f'<p>{e(point.get("text", ""))}</p></div></li>'
        )
    return out


def screen_page(page: dict, content: dict) -> str:
    file = f"{page['id']}.jpg"
    path = ASSETS / file
    width, height = image_size(path)
    markers = pastille_html(page.get("points", []))
    sizing = "width:100%;" if width >= height else "height:100%;"
    title = TITLE_OVERRIDES.get(page["id"], page.get("title", ""))
    section = page.get("section", "")
    route = page.get("path", "")
    demo = content.get("demo", "")
    intro = content.get("intro", "")
    notes = ""
    if page["id"] == "paiements":
        notes = (
            '<div class="note-inline"><b>Comptabilité.</b> '
            "L’intégration de la comptabilité SYSCOHADA est prévue ultérieurement.</div>"
        )
    elif page["id"] in {"verify-top", "avis-list"}:
        notes = (
            '<div class="note-inline"><b>Numéro d’avis.</b> '
            "La référence affichée ici est celle de l’application Hyra Carbone. Lorsque l’avis papier officiel est disponible, "
            "le Ministère génère son propre numéro d’avis et le publie dans le système : c’est cette référence extérieure, "
            "hors application, qui fait foi.</div>"
        )
    return f"""
    <section class="page screen">
      <div class="left">
        <header><div class="eyebrow"><span>Espace entreprise</span><i></i><span>{e(section)}</span></div>
          <h2>{e(title)}</h2><div class="route">{e(route)}</div></header>
        <div class="shots"><figure><div class="shot-frame" style="aspect-ratio:{width}/{height};{sizing}">
          <img src="entreprise-guide-assets/{e(file)}" alt="{e(title)}" />
          <div class="markers">{markers}</div>
        </div><figcaption>Capture réelle · {len(page.get('points', []))} repères</figcaption></figure></div>
        <div class="demo"><span>Exemple démo</span><p>{e(demo)}</p></div>
        {notes}
      </div>
      <aside class="right">
        <div class="intro"><span>En clair</span><p>{e(intro)}</p></div>
        <ol class="points">{point_list(content.get('points', []))}</ol>
      </aside>
      <footer class="footer"><span>{e(GUIDE_NAME)}</span><span><!--PAGE--></span></footer>
    </section>
    """


def static_page(inner: str, dark: bool = False) -> str:
    cls = "page static dark" if dark else "page static"
    return (
        f'<section class="{cls}">{inner}'
        f'<footer class="footer"><span>{e(GUIDE_NAME)}</span><span><!--PAGE--></span></footer></section>'
    )


def divider_page(index: int, title: str, subtitle: str) -> str:
    return static_page(
        f"""
      <div class="divider"><span>{index:02d}</span><div><p>{e(title)}</p><h2>{e(title)}</h2><small>{e(subtitle)}</small></div></div>
    """,
        dark=True,
    )


CSS = """
@page { size: A4 landscape; margin: 0; }
* { box-sizing: border-box; }
html, body { margin:0; padding:0; background:#e9e6df; }
body { font-family:"Segoe UI",Arial,sans-serif; color:#123A28; }
.page { position:relative; width:297mm; height:210mm; margin:0 auto 8mm; background:#FDFCF8; overflow:hidden; page-break-after:always; }
.page:last-child { page-break-after:auto; }
.footer { position:absolute; left:12mm; right:12mm; bottom:5mm; display:flex; justify-content:space-between; font-size:7.5pt; color:#6E736C; border-top:1px solid #EAE4D6; padding-top:2mm; }
.footer span:last-child { color:#C99A4A; font-weight:700; }
.dark .footer { color:#AFCBB9; border-color:rgba(175,203,185,.25); }

.cover { position:relative; width:100%; height:100%; padding:18mm 16mm 14mm; background:#123A28; color:#FDFCF8; }
.cover::before { content:""; position:absolute; inset:0; background:repeating-linear-gradient(135deg,rgba(226,190,126,.045) 0 1px,transparent 1px 26px); }
.cover > * { position:relative; z-index:1; }
.cover-mark { font-size:8pt; letter-spacing:.28em; color:#D7E5DC; }
.cover-rule { width:22mm; height:1mm; background:#D4A85A; margin:8mm 0 9mm; }
.cover-main { display:grid; grid-template-columns:1fr 82mm; gap:12mm; align-items:center; }
.cover-kicker { margin:0 0 2mm; font-size:8.5pt; letter-spacing:.18em; text-transform:uppercase; color:#E2BE7E; }
.cover h1 { margin:0; font-family:Georgia,serif; font-size:38pt; font-weight:400; letter-spacing:-.02em; }
.cover h1 em { color:#E2BE7E; font-style:italic; }
.cover h2 { margin:2mm 0 0; font-family:Georgia,serif; font-size:23pt; font-weight:400; line-height:1.14; }
.cover-lead { margin:6mm 0 0; max-width:150mm; font-size:10pt; line-height:1.5; color:#D7E5DC; }
.cover-facts { display:flex; gap:6mm; margin-top:7mm; }
.cover-facts div { padding-left:4mm; border-left:.8mm solid #D4A85A; }
.cover-facts span { display:block; font-size:7pt; letter-spacing:.16em; text-transform:uppercase; color:#E2BE7E; }
.cover-facts strong { display:block; margin-top:1mm; font-family:Georgia,serif; font-size:11pt; font-weight:400; }
.cover-example { padding:5mm 6mm; border-left:1mm solid #D4A85A; background:rgba(255,255,255,.05); }
.cover-example span { display:block; font-size:7pt; letter-spacing:.16em; text-transform:uppercase; color:#E2BE7E; }
.cover-example strong { display:block; margin-top:2mm; font-family:Georgia,serif; font-size:13pt; font-weight:400; }
.cover-example small { display:block; margin-top:1.5mm; font-size:8pt; color:#AFCBB9; }
.cover-bottom { position:absolute!important; left:16mm; right:16mm; bottom:9mm; display:flex; justify-content:space-between; font-size:7pt; color:#AFCBB9; }

.kicker { margin:0 0 2mm; font-size:8pt; font-weight:700; letter-spacing:.22em; color:#C99A4A; }
.static-inner { padding:18mm 16mm 14mm; height:100%; }
.static-inner h1 { margin:0 0 7mm; font-family:Georgia,serif; font-size:26pt; font-weight:400; line-height:1.1; }
.toc-cols { display:grid; grid-template-columns:repeat(3,1fr); gap:6mm; }
.toc-cols ol { margin:0; padding:0; list-style:none; }
.toc-cols li { display:flex; justify-content:space-between; gap:2mm; padding:.55mm 0; border-bottom:1px solid #EAE4D6; font-size:7.2pt; }
.toc-cols li b { color:#C99A4A; }
.toc-cols li.sect { border-bottom:1px solid #D8D2C2; }
.toc-cols li.sect span { font-weight:700; color:#123A28; }
.steps { display:grid; grid-template-columns:1fr 1fr; gap:3mm 5mm; }
.steps article { padding:3.5mm 4mm; background:#EEF4F0; border-top:1mm solid #4E9A72; }
.steps article span { font-family:Georgia,serif; font-size:14pt; color:#C99A4A; }
.steps article h3 { margin:1mm 0; font-size:10pt; }
.steps article p { margin:0; font-size:8pt; line-height:1.4; color:#5E635C; }
.note { margin-top:5mm; padding:3.5mm 4mm; background:#FAF5EC; border-left:1mm solid #D4A85A; font-size:8.5pt; line-height:1.45; }
.two-cols { display:grid; grid-template-columns:1fr 1fr; gap:10mm; align-items:start; }
.legend-example { position:relative; height:48mm; background:#123A28; border:1px solid #EAE4D6; overflow:hidden; }
.legend-example .pastille { width:6mm; height:6mm; font-size:7.4pt; }
.legend-list { margin:4mm 0 0; padding:0; list-style:none; }
.legend-list li { display:flex; gap:2mm; align-items:flex-start; padding:1.4mm 0; font-size:8pt; line-height:1.35; color:#5E635C; }
.legend-list b { color:#123A28; }
.demo-grid { display:grid; grid-template-columns:1fr 1fr; gap:2mm 8mm; }
.demo-grid div { padding:2mm 0; border-bottom:1px solid #EAE4D6; }
.demo-grid span { display:block; font-size:7pt; text-transform:uppercase; letter-spacing:.12em; color:#6E736C; }
.demo-grid strong { display:block; margin-top:.8mm; font-size:9.5pt; }
.privacy { display:grid; grid-template-columns:1fr 1fr 1fr; gap:4mm; }
.privacy article { padding:4mm; border-top:1mm solid #4E9A72; background:#EEF4F0; }
.privacy article h3 { margin:0 0 1mm; font-size:10pt; }
.privacy article p { margin:0; font-size:8pt; line-height:1.45; color:#5E635C; }

.divider { position:relative; width:100%; height:100%; padding:38mm 16mm 14mm; background:#0B2519; color:#FDFCF8; display:flex; gap:12mm; align-items:center; }
.divider::before { content:""; position:absolute; inset:0; background:repeating-linear-gradient(135deg,rgba(226,190,126,.04) 0 1px,transparent 1px 24px); }
.divider > * { position:relative; z-index:1; }
.divider > span { font-family:Georgia,serif; font-size:70pt; color:rgba(226,190,126,.45); }
.divider p { margin:0 0 2mm; font-size:8pt; letter-spacing:.22em; text-transform:uppercase; color:#E2BE7E; }
.divider h2 { margin:0; font-family:Georgia,serif; font-size:27pt; font-weight:400; line-height:1.1; }
.divider small { display:block; margin-top:6mm; font-size:9pt; color:#AFCBB9; }

.screen { display:grid; grid-template-columns:181mm 1fr; gap:8mm; padding:9mm 12mm 12mm; }
.left, .right { min-width:0; }
.left header { display:flex; align-items:flex-end; justify-content:space-between; gap:4mm; margin-bottom:2mm; }
.eyebrow { display:flex; align-items:center; gap:2mm; font-size:6.5pt; text-transform:uppercase; letter-spacing:.12em; color:#6E736C; }
.eyebrow i { width:5mm; height:1px; background:#D4A85A; }
.left h2 { margin:0; font-family:Georgia,serif; font-size:16pt; font-weight:400; line-height:1.05; }
.route { font-family:Consolas,monospace; font-size:6.2pt; color:#6E736C; text-align:right; max-width:62mm; }
.shots { position:relative; display:grid; grid-template-columns:1fr; height:139mm; }
.shots figure { position:relative; min-width:0; min-height:0; margin:0; overflow:hidden; border:1px solid #EAE4D6; background:#F4F0E6; display:flex; align-items:center; justify-content:center; }
.shots .shot-frame { position:relative; overflow:hidden; max-width:100%; max-height:100%; }
.shots img { width:100%; height:100%; display:block; object-fit:contain; object-position:center; background:#FDFCF8; }
.shots figcaption { position:absolute; right:1.5mm; bottom:1mm; padding:.4mm 1.2mm; background:rgba(11,37,25,.78); color:#FDFCF8; font-size:5.6pt; letter-spacing:.04em; }
.shots .markers { position:absolute; inset:0; pointer-events:none; }
.pastille { position:absolute; transform:translate(-50%,-50%); width:5mm; height:5mm; border-radius:50%; background:#123A28; color:#fff; border:.5mm solid #E2BE7E; display:flex; align-items:center; justify-content:center; font-size:6.8pt; font-weight:700; box-shadow:0 .5mm 2mm rgba(0,0,0,.35); }
.demo { display:flex; gap:2mm; align-items:flex-start; margin-top:2mm; padding:2mm 2.5mm; background:#FAF5EC; border-left:.8mm solid #D4A85A; }
.demo span { flex:0 0 auto; font-size:6.2pt; font-weight:700; text-transform:uppercase; letter-spacing:.1em; color:#7F6237; }
.demo p { margin:0; font-size:7.4pt; line-height:1.35; color:#5E635C; }
.note-inline { margin-top:1.5mm; padding:1.8mm 2.5mm; background:#EEF4F0; border-left:.8mm solid #4E9A72; font-size:7pt; line-height:1.3; color:#1C5136; }
.intro { padding:2.5mm 0 2.5mm; border-bottom:1px solid #EAE4D6; }
.intro span { font-size:6.5pt; font-weight:700; letter-spacing:.2em; text-transform:uppercase; color:#C99A4A; }
.intro p { margin:1.5mm 0 0; font-size:8.6pt; line-height:1.45; }
.points { margin:2mm 0 0; padding:0; list-style:none; }
.points li { display:flex; gap:2mm; align-items:flex-start; padding:1.6mm 0; border-bottom:1px solid #F4F0E6; }
.num { flex:0 0 auto; width:5mm; height:5mm; border-radius:50%; background:#1C5136; color:#fff; font-size:6.2pt; font-weight:700; display:flex; align-items:center; justify-content:center; }
.points strong { display:block; font-size:8pt; color:#123A28; }
.points p { margin:.4mm 0 0; font-size:7.3pt; line-height:1.35; color:#5E635C; }
.closing { background:#123A28; color:#FDFCF8; height:100%; padding:22mm 16mm 14mm; }
.closing h1 { font-family:Georgia,serif; font-size:27pt; font-weight:400; line-height:1.1; margin:0 0 6mm; }
.closing > p:not(.kicker) { max-width:210mm; font-size:10pt; line-height:1.55; color:#D7E5DC; }
.closing-brand { margin-top:14mm; font-family:Georgia,serif; font-size:25pt; }
.closing-brand em { color:#E2BE7E; }
.closing small { display:block; margin-top:3mm; font-size:8pt; color:#AFCBB9; }
@media screen { body { padding:8mm 0; } .page { box-shadow:0 3mm 12mm rgba(18,37,25,.18); } }
"""


def build() -> None:
    capture = json.loads(CAPTURE.read_text(encoding="utf-8"))
    content = json.loads(CONTENT.read_text(encoding="utf-8"))
    pages_by_id = {p["id"]: p for p in capture["pages"]}

    missing = [pid for _, _, _, ids in SECTIONS for pid in ids if pid not in pages_by_id]
    if missing:
        raise SystemExit(f"Captures manquantes : {', '.join(missing)}")
    unused = [p["id"] for p in capture["pages"] if p["id"] not in content]
    if unused:
        raise SystemExit(f"Contenu manquant pour : {', '.join(unused)}")

    pages: list[str] = []
    toc: list[tuple[str, int, bool]] = []
    number = 0

    def add(part: str, label: str | None = None, section: bool = False) -> None:
        nonlocal number
        number += 1
        pages.append(part)
        if label:
            toc.append((label, number, section))

    add(
        static_page(
            """
      <div class="cover">
        <div class="cover-mark">RÉPUBLIQUE GABONAISE · SERVICE RT-GES</div><div class="cover-rule"></div>
        <div class="cover-main"><div>
          <p class="cover-kicker">Guide de l’espace entreprise · Édition démonstration</p>
          <h1>Hyra <em>Carbone</em></h1>
          <h2>Mesurer, saisir,<br />faire certifier.</h2>
          <p class="cover-lead">Tous les écrans de l’espace entreprise, un par un : la connexion et l’annuaire, le tableau de bord, les sites, la saisie du bilan, le Copilote, l’avis du Ministère, la conformité, les paiements et les rapports.</p>
          <div class="cover-facts">
            <div><span>Écrans détaillés</span><strong>58 captures réelles</strong></div>
            <div><span>Repères</span><strong>Numérotés sur chaque capture</strong></div>
            <div><span>Référentiels</span><strong>GHG Protocol · ISO 14064-1</strong></div>
          </div>
        </div><div class="cover-example">
          <span>Deux dossiers de démonstration</span>
          <strong>Blue Mangrove Conservatoire</strong>
          <small>en cours · demo10@carbontrack.test</small>
          <strong style="margin-top:3mm">Okoumé Transport &amp; Logistique SA</strong>
          <small>certifié · demo1@carbontrack.test</small>
          <small>Mot de passe : Demo@2026!</small>
        </div></div>
        <div class="cover-bottom"><span>Propulsé par GreenLeaves Gabon</span><span>© 2026 Hyra Carbone. Tous droits réservés.</span></div>
      </div>
    """,
            dark=True,
        )
    )

    number += 1
    toc_placeholder = "<!--TOC-->"
    pages.append(toc_placeholder)

    add(
        static_page(
            """
      <div class="static-inner"><p class="kicker">DONNÉES DE DÉMONSTRATION</p>
        <h1>Les dossiers utilisés dans ce guide</h1>
        <div class="demo-grid">
          <div><span>Entreprise en cours</span><strong>Blue Mangrove Conservatoire</strong></div>
          <div><span>Compte</span><strong>demo10@carbontrack.test / Demo@2026!</strong></div>
          <div><span>Entreprise certifiée</span><strong>Okoumé Transport &amp; Logistique SA</strong></div>
          <div><span>Compte</span><strong>demo1@carbontrack.test / Demo@2026!</strong></div>
          <div><span>Empreinte 2026 (en cours)</span><strong>20,24 tCO₂e · 8 sources</strong></div>
          <div><span>Empreinte certifiée</span><strong>673,32 tCO₂e · exercice 2026</strong></div>
          <div><span>Avis de démonstration</span><strong>AVS-2026-0147 · suivi CT-2026-1001</strong></div>
          <div><span>Recherche publique</span><strong>« Okoumé »</strong></div>
        </div>
        <p class="note">Les montants, dates et documents visibles dans les captures sont fictifs. Les écrans sont ceux de la plateforme de démonstration, capturés à l’identique.</p>
      </div>
    """
        )
    )

    for index, (key, title, subtitle, ids) in enumerate(SECTIONS, start=1):
        add(divider_page(index, title, subtitle), title, section=True)
        for pid in ids:
            page = pages_by_id[pid]
            add(screen_page(page, content[pid]), TITLE_OVERRIDES.get(pid, page["title"]))

    add(
        static_page(
            """
      <div class="closing"><p class="kicker">POUR ALLER PLUS LOIN</p>
        <h1>De la saisie mensuelle à l’avis vérifiable.</h1>
        <p>L’espace entreprise couvre toute la chaîne : déclarer le périmètre, saisir les données avec leurs justificatifs, laisser le Copilote contrôler le dossier, demander l’audit, puis publier un avis que chacun peut vérifier. Les fonctions de conformité et de paiement restent séparées du bilan, avec un journal des décisions.</p>
        <p>Les chiffres de ce guide viennent de deux dossiers de démonstration : Blue Mangrove Conservatoire, en cours, et Okoumé Transport &amp; Logistique SA, certifiée. Tous les écrans ont été capturés sur la plateforme réelle.</p>
        <div class="closing-brand">Hyra <em>Carbone</em></div>
        <small>Guide de l’espace entreprise · © 2026 Hyra Carbone · Propulsé par GreenLeaves Gabon</small>
      </div>
    """,
            dark=True,
        ),
        "Conclusion",
    )

    toc_rows = ""
    per_column = (len(toc) + 2) // 3
    for start in range(0, len(toc), per_column):
        column = toc[start:start + per_column]
        toc_rows += "<div><ol>" + "".join(
            f'<li class="{"sect" if is_section else ""}"><span>{e(label)}</span><b>{n:02d}</b></li>'
            for label, n, is_section in column
        ) + "</ol></div>"

    toc_html = (
        '<div class="static-inner"><p class="kicker">SOMMAIRE</p>'
        "<h1>Le guide en un coup d’œil</h1>"
        f'<div class="toc-cols">{toc_rows}</div></div>'
    )
    toc_page = (
        f'<section class="page static">{toc_html}'
        f'<footer class="footer"><span>{e(GUIDE_NAME)}</span><span><!--PAGE--></span></footer></section>'
    )

    for i, part in enumerate(pages, start=1):
        pages[i - 1] = part.replace("<!--PAGE-->", f"{i:02d}")

    document = (
        '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8" />'
        f"<title>{e(DOC_TITLE)}</title><style>{CSS}</style></head><body>"
        + "".join(pages).replace(toc_placeholder, toc_page)
        + "</body></html>"
    )
    OUT_HTML.write_text(document, encoding="utf-8")
    print(f"HTML   : {OUT_HTML}")
    print(f"Assets : {ASSETS}")
    print(f"Pages  : {len(pages)}  (couverture + sommaire + 3 pages + {len(SECTIONS)} sections + 58 écrans + conclusion)")
    print(f"TOC    : {len(toc)} entrées")


if __name__ == "__main__":
    build()
