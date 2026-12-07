from __future__ import annotations

import base64
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
APP = ROOT / "carbon-app"
CAPTURE = Path(r"C:\Users\user\AppData\Local\Temp\opencode\guide_capture.json")
CONTENT = Path(__file__).with_name("hyra-guide-content.json")
ASSETS = APP / "docs" / "guide-assets"
OUT_HTML = APP / "docs" / "Hyra-Carbone-Guide-Espaces.html"

GROUPS = {
    "Connexion entreprise|entreprise": "Accès",
    "Registre public|entreprise": "Registre public",
    "Tableau de bord|entreprise": "Pilotage",
    "Avis délivrés|entreprise": "Conformité",
    "Conformité & accès|entreprise": "Conformité",
    "Paiements|entreprise": "Finances",
    "Sites|entreprise": "Pilotage",
    "Bilans carbone|entreprise": "Pilotage",
    "Détail d’un bilan|entreprise": "Pilotage",
    "Copilote carbone|entreprise": "Pilotage",
    "Rapports|entreprise": "Pilotage",
    "Paramètres|entreprise": "Compte",
    "Connexion ministère|ministere": "Accès",
    "Vue d’ensemble|ministere": "Pilotage",
    "Avis|ministere": "Conformité",
    "Demandes|ministere": "Conformité",
    "Règles|ministere": "Conformité",
    "Sanctions|ministere": "Conformité",
    "Paiements|ministere": "Finances",
    "Registre|ministere": "Pilotage",
    "Catégories|ministere": "Pilotage",
    "Événements|ministere": "Pilotage",
}


def e(value: object) -> str:
    return html.escape(str(value), quote=True)


def slug(value: str) -> str:
    value = value.lower().replace("’", "-").replace("'", "-")
    return re.sub(r"[^a-z0-9]+", "-", value).strip("-")


def content_key(page: dict) -> str:
    title = page["title"]
    if page["space"] == "ministere" and title in {"Avis", "Paiements", "Registre"}:
        return f"{title} — ministère"
    return title


def page_block(page: dict, number: int, image_name: str, content: dict) -> str:
    key = content_key(page)
    data = content.get(key, {})
    intro = data.get("intro", "")
    demo = data.get("demo", "")
    points = data.get("points", [])
    pastilles = page.get("pastilles", [])
    group = GROUPS.get(f"{page['title']}|{page['space']}", "Espace")
    space_label = "Espace entreprise" if page["space"] == "entreprise" else "Espace ministère"

    pastille_html = ""
    for i, p in enumerate(pastilles[:6], start=1):
        pastille_html += (
            f'<span class="pastille" style="left:{p["x"]:.2f}%;top:{p["y"]:.2f}%">{i}</span>'
        )

    points_html = ""
    for i, point in enumerate(points[:6], start=1):
        label = e(point.get("label", ""))
        text = e(point.get("text", ""))
        points_html += (
            f'<li><span class="point-num">{i}</span><div><strong>{label}</strong><p>{text}</p></div></li>'
        )

    accounting = ""
    if page["title"] == "Paiements":
        accounting = (
            '<div class="compta"><b>Comptabilité</b> — '
            'l’intégration de la comptabilité SYSCOHADA est prévue ultérieurement.</div>'
        )

    return f"""
    <section class="page screen-page">
      <div class="screen-left">
        <header class="screen-header">
          <div class="screen-eyebrow"><span>{e(space_label)}</span><i></i><span>{e(group)}</span></div>
          <h2>{e(page['title'])}</h2>
          <div class="route">{e(page['path'])}</div>
        </header>
        <div class="shot">
          <img src="guide-assets/{e(image_name)}" alt="Capture de l’écran {e(page['title'])}" />
          {pastille_html}
        </div>
        <div class="demo"><span>Exemple démo</span><p>{e(demo)}</p></div>
        {accounting}
      </div>
      <aside class="screen-right">
        <div class="right-head">
          <span>Repères</span>
          <p>{e(intro)}</p>
        </div>
        <ol class="points">{points_html}</ol>
      </aside>
      <footer class="footer"><span>Hyra Carbone · Guide des espaces</span><span>{number:02d}</span></footer>
    </section>
    """


def static_page(number: int, inner: str, dark: bool = False) -> str:
    cls = "page static-page dark" if dark else "page static-page"
    return f"""
    <section class="{cls}">
      {inner}
      <footer class="footer"><span>Hyra Carbone · Guide des espaces</span><span>{number:02d}</span></footer>
    </section>
    """


def build() -> None:
    capture = json.loads(CAPTURE.read_text(encoding="utf-8"))
    content = json.loads(CONTENT.read_text(encoding="utf-8"))
    pages = capture["pages"]
    ASSETS.mkdir(parents=True, exist_ok=True)

    disabled = {"Marché carbone", "Assistant IA", "Partenaires", "Carte partenaire"}
    company = [
        p for p in pages
        if p["space"] == "entreprise" and p["title"] not in disabled
    ]
    ministry = [p for p in pages if p["space"] == "ministere"]
    if len(company) != 12 or len(ministry) != 10:
        raise SystemExit(f"Capture incomplète: {len(company)} entreprise, {len(ministry)} ministère")

    images: list[str] = []
    for i, page in enumerate(pages, start=1):
        if not page.get("image"):
            raise SystemExit(f"Capture sans image: {page['title']}")
        name = f"page-{i:02d}-{slug(page['title'])}.jpg"
        (ASSETS / name).write_bytes(base64.b64decode(page["image"]))
        images.append(name)

    company_titles = [p["title"] for p in company]
    ministry_titles = [p["title"] for p in ministry]

    cover_n, toc_n, overview_n, demo_n = 1, 2, 3, 4
    div1_n, div2_n, closing_n = 5, 18, 29
    company_numbers = list(range(6, 18))
    ministry_numbers = list(range(19, 29))

    toc_company = "".join(
        f'<li><span>{title}</span><b>{n:02d}</b></li>'
        for title, n in zip(company_titles, company_numbers)
    )
    toc_ministry = "".join(
        f'<li><span>{title}</span><b>{n:02d}</b></li>'
        for title, n in zip(ministry_titles, ministry_numbers)
    )

    parts: list[str] = []

    parts.append(static_page(cover_n, """
      <div class="cover">
        <div class="cover-mark">RÉPUBLIQUE GABONAISE</div>
        <div class="cover-rule"></div>
        <div class="cover-main">
          <div>
            <p class="cover-kicker">Guide des espaces · Édition démonstration</p>
            <h1>Hyra <em>Carbone</em></h1>
            <h2>Espace entreprise<br />&amp; espace ministère</h2>
            <p class="cover-lead">Chaque écran, pas à pas, avec les données de démonstration et des repères numérotés.</p>
          </div>
          <div class="cover-example">
            <span>Exemple fictif</span>
            <strong>Blue Mangrove Conservatoire</strong>
            <small>Compte démo · demo10@carbontrack.test</small>
            <small>Espace ministère · ministre@environnement.ga</small>
          </div>
        </div>
        <div class="cover-bottom">
          <span>Propulsé par GreenLeaves Gabon</span>
          <span>© 2026 Hyra Carbone. Tous droits réservés.</span>
        </div>
      </div>
    """, dark=True))

    parts.append(static_page(toc_n, f"""
      <div class="toc">
        <p class="section-kicker">SOMMAIRE</p>
        <h1>Le guide en un coup d’œil</h1>
        <div class="toc-cols">
          <div>
            <h3><b>01</b> Espace entreprise</h3>
            <ol>{toc_company}</ol>
          </div>
          <div>
            <h3><b>02</b> Espace ministère</h3>
            <ol>{toc_ministry}</ol>
          </div>
        </div>
      </div>
    """))

    parts.append(static_page(overview_n, """
      <div class="overview">
        <p class="section-kicker">VUE D’ENSEMBLE</p>
        <h1>Un parcours clair, de la donnée à l’avis</h1>
        <div class="steps">
          <article><span>01</span><h3>Registre &amp; accès</h3><p>L’entreprise est recherchée dans le registre public, puis se connecte avec son compte professionnel.</p></article>
          <article><span>02</span><h3>Bilan GES</h3><p>Les sites sont déclarés, puis le bilan carbone est renseigné par scopes avec ses justificatifs.</p></article>
          <article><span>03</span><h3>Audit &amp; avis</h3><p>Un expert vérifie le dossier ; le Ministère délivre l’avis de conformité et l’attestation.</p></article>
          <article><span>04</span><h3>Conformité &amp; finances</h3><p>Règles, sanctions et paiements restent trois écrans distincts mais reposent sur la même logique.</p></article>
        </div>
        <div class="note"><b>Confidentialité.</b> Le registre public affiche l’identité de l’entreprise et son avis ; il ne révèle ni e-mail, ni téléphone, ni paiement.<br /><b>Comptabilité.</b> L’intégration de la comptabilité SYSCOHADA sera disponible ultérieurement.</div>
      </div>
    """))

    parts.append(static_page(demo_n, """
      <div class="demo-sheet">
        <p class="section-kicker">DONNÉES DE DÉMONSTRATION</p>
        <h1>Le dossier utilisé dans ce guide</h1>
        <div class="demo-grid">
          <div><span>Entreprise</span><strong>Blue Mangrove Conservatoire</strong></div>
          <div><span>Compte entreprise</span><strong>demo10@carbontrack.test</strong></div>
          <div><span>Mot de passe entreprise</span><strong>Demo@2026!</strong></div>
          <div><span>Accès</span><strong>Abonnement annuel actif</strong></div>
          <div><span>Conformité</span><strong>Une sanction ouverte</strong></div>
          <div><span>Recherche registre</span><strong>« Blue »</strong></div>
          <div><span>Compte ministère</span><strong>ministre@environnement.ga</strong></div>
          <div><span>Mot de passe ministère</span><strong>Ministere@2026!</strong></div>
        </div>
        <p class="demo-foot">Les montants et dates visibles dans les captures sont fictifs. Ils servent uniquement à illustrer le parcours.</p>
      </div>
    """))

    parts.append(static_page(div1_n, """
      <div class="divider">
        <span>01</span>
        <div><p>Espace entreprise</p><h2>De la connexion à l’avis de conformité</h2><small>12 écrans commentés</small></div>
      </div>
    """, dark=True))

    for i, page in enumerate(company):
        parts.append(page_block(page, company_numbers[i], images[pages.index(page)], content))

    parts.append(static_page(div2_n, """
      <div class="divider">
        <span>02</span>
        <div><p>Espace ministère</p><h2>Instruire, décider, suivre le dispositif</h2><small>10 écrans commentés</small></div>
      </div>
    """, dark=True))

    for i, page in enumerate(ministry):
        parts.append(page_block(page, ministry_numbers[i], images[pages.index(page)], content))

    parts.append(static_page(closing_n, """
      <div class="closing">
        <p class="section-kicker">POUR ALLER PLUS LOIN</p>
        <h1>Un seul référentiel, deux espaces complémentaires.</h1>
        <p>L’entreprise pilote ses données et sa conformité. Le Ministère instruit les dossiers, arrête les règles et suit l’exécution. Les deux espaces partagent le même vocabulaire : avis, attestation, sanction et paiement. La comptabilité SYSCOHADA viendra compléter ultérieurement le volet financier.</p>
        <div class="closing-brand">Hyra <em>Carbone</em></div>
        <small>Document de démonstration · © 2026 Hyra Carbone</small>
      </div>
    """, dark=True))

    css = """
    @page { size: A4 landscape; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #e9e6df; }
    body { font-family: "Segoe UI", Arial, sans-serif; color: #123A28; }
    .page { position: relative; width: 297mm; height: 210mm; margin: 0 auto 8mm; background: #FDFCF8; overflow: hidden; page-break-after: always; }
    .page:last-child { page-break-after: auto; }
    .footer { position: absolute; left: 14mm; right: 14mm; bottom: 6mm; display: flex; justify-content: space-between; font-size: 8pt; color: #6E736C; border-top: 1px solid #EAE4D6; padding-top: 2.5mm; }
    .footer span:last-child { color: #C99A4A; font-weight: 700; }
    .dark .footer { color: #AFCBB9; border-color: rgba(175,203,185,.25); }

    .cover { position: relative; width: 100%; height: 100%; padding: 20mm 18mm 16mm; background: #123A28; color: #FDFCF8; }
    .cover::before { content:""; position:absolute; inset:0; background: repeating-linear-gradient(135deg, rgba(226,190,126,.045) 0 1px, transparent 1px 26px); }
    .cover::after { content:""; position:absolute; left:18mm; right:18mm; top:0; height:1px; background:linear-gradient(90deg,transparent,#D4A85A,transparent); }
    .cover > * { position: relative; z-index:1; }
    .cover-mark { font-size: 8.5pt; letter-spacing:.28em; color:#D7E5DC; }
    .cover-rule { width:22mm; height:1mm; background:#D4A85A; margin:8mm 0 10mm; }
    .cover-main { display:grid; grid-template-columns:1fr 78mm; gap:14mm; align-items:center; }
    .cover-kicker { margin:0 0 3mm; font-size:9pt; letter-spacing:.18em; text-transform:uppercase; color:#E2BE7E; }
    .cover h1 { margin:0; font-family: Georgia, serif; font-size:40pt; font-weight:400; letter-spacing:-.02em; }
    .cover h1 em { color:#E2BE7E; font-style:italic; }
    .cover h2 { margin:3mm 0 0; font-family: Georgia, serif; font-size:23pt; font-weight:400; line-height:1.14; color:#FDFCF8; }
    .cover-lead { margin:7mm 0 0; max-width:150mm; font-size:11pt; line-height:1.55; color:#D7E5DC; }
    .cover-example { padding:6mm 7mm; border-left:1mm solid #D4A85A; background:rgba(255,255,255,.05); }
    .cover-example span { display:block; font-size:7.5pt; letter-spacing:.16em; text-transform:uppercase; color:#E2BE7E; }
    .cover-example strong { display:block; margin-top:2mm; font-family:Georgia,serif; font-size:14pt; font-weight:400; }
    .cover-example small { display:block; margin-top:1.5mm; font-size:8.5pt; color:#AFCBB9; }
    .cover-bottom { position:absolute!important; left:18mm; right:18mm; bottom:10mm; display:flex; justify-content:space-between; font-size:7.5pt; color:#AFCBB9; }

    .section-kicker { margin:0 0 3mm; font-size:8.5pt; font-weight:700; letter-spacing:.22em; color:#C99A4A; }
    .toc, .overview, .demo-sheet, .closing { padding:20mm 18mm 16mm; }
    .toc h1, .overview h1, .demo-sheet h1, .closing h1 { margin:0 0 8mm; font-family:Georgia,serif; font-size:27pt; font-weight:400; line-height:1.1; }
    .toc-cols { display:grid; grid-template-columns:1fr 1fr; gap:12mm; }
    .toc-cols h3 { margin:0 0 3mm; font-size:11pt; color:#1C5136; }
    .toc-cols h3 b { color:#C99A4A; margin-right:3mm; }
    .toc-cols ol { margin:0; padding:0; list-style:none; }
    .toc-cols li { display:flex; justify-content:space-between; gap:4mm; padding:1.5mm 0; border-bottom:1px solid #EAE4D6; font-size:8.8pt; }
    .toc-cols li b { color:#C99A4A; font-size:8pt; }

    .steps { display:grid; grid-template-columns:1fr 1fr; gap:4mm 6mm; }
    .steps article { padding:4mm 5mm; background:#EEF4F0; border-top:1mm solid #4E9A72; }
    .steps article span { font-family:Georgia,serif; font-size:15pt; color:#C99A4A; }
    .steps article h3 { margin:1mm 0 1mm; font-size:10.5pt; }
    .steps article p { margin:0; font-size:8.6pt; line-height:1.45; color:#5E635C; }
    .note { margin-top:6mm; padding:4mm 5mm; background:#FAF5EC; border-left:1mm solid #D4A85A; font-size:9pt; line-height:1.5; }

    .demo-grid { display:grid; grid-template-columns:1fr 1fr; gap:2.5mm 8mm; }
    .demo-grid div { padding:2.5mm 0; border-bottom:1px solid #EAE4D6; }
    .demo-grid span { display:block; font-size:7.5pt; text-transform:uppercase; letter-spacing:.12em; color:#6E736C; }
    .demo-grid strong { display:block; margin-top:1mm; font-size:10pt; color:#123A28; }
    .demo-foot { margin-top:7mm; font-size:8.5pt; color:#6E736C; font-style:italic; }

    .divider { position:relative; width:100%; height:100%; padding:42mm 18mm 16mm; background:#0B2519; color:#FDFCF8; display:flex; gap:14mm; align-items:center; }
    .divider::before { content:""; position:absolute; inset:0; background:repeating-linear-gradient(135deg,rgba(226,190,126,.04) 0 1px,transparent 1px 24px); }
    .divider > * { position:relative; z-index:1; }
    .divider > span { font-family:Georgia,serif; font-size:76pt; color:rgba(226,190,126,.45); }
    .divider p { margin:0 0 2mm; font-size:9pt; letter-spacing:.24em; text-transform:uppercase; color:#E2BE7E; }
    .divider h2 { margin:0; font-family:Georgia,serif; font-size:30pt; font-weight:400; line-height:1.12; }
    .divider small { display:block; margin-top:7mm; font-size:9.5pt; color:#AFCBB9; }

    .screen-page { display:grid; grid-template-columns:181mm 1fr; gap:8mm; padding:11mm 14mm 14mm; }
    .screen-left, .screen-right { min-width:0; }
    .screen-header { display:flex; align-items:flex-end; justify-content:space-between; gap:5mm; margin-bottom:3mm; }
    .screen-eyebrow { display:flex; align-items:center; gap:2.5mm; font-size:7pt; text-transform:uppercase; letter-spacing:.14em; color:#6E736C; }
    .screen-eyebrow i { width:6mm; height:1px; background:#D4A85A; }
    .screen-header h2 { margin:0; font-family:Georgia,serif; font-size:18pt; font-weight:400; line-height:1.08; }
    .route { font-family:Consolas,monospace; font-size:6.8pt; color:#6E736C; text-align:right; max-width:68mm; }
    .shot { position:relative; width:100%; height:112mm; overflow:hidden; border:1px solid #EAE4D6; box-shadow:0 2mm 6mm rgba(18,58,40,.10); background:#F4F0E6; }
    .shot img { width:100%; height:100%; object-fit:contain; object-position:top center; display:block; background:#FDFCF8; }
    .pastille { position:absolute; transform:translate(-50%,-50%); width:6mm; height:6mm; border-radius:50%; background:#123A28; color:#fff; border:.55mm solid #E2BE7E; display:flex; align-items:center; justify-content:center; font-size:7.5pt; font-weight:700; box-shadow:0 .6mm 2mm rgba(0,0,0,.35); }
    .demo { display:flex; gap:2.5mm; align-items:flex-start; margin-top:3mm; padding:2.5mm 3mm; background:#FAF5EC; border-left:.8mm solid #D4A85A; }
    .demo span { flex:0 0 auto; font-size:6.8pt; font-weight:700; text-transform:uppercase; letter-spacing:.1em; color:#7F6237; padding-top:.4mm; }
    .demo p { margin:0; font-size:8pt; line-height:1.4; color:#5E635C; }
    .compta { margin-top:2mm; padding:2mm 3mm; background:#EEF4F0; border-left:.8mm solid #4E9A72; font-size:7.8pt; line-height:1.35; color:#1C5136; }
    .compta b { color:#123A28; }

    .right-head { padding:3mm 0 3mm; border-bottom:1px solid #EAE4D6; }
    .right-head span { font-size:7pt; font-weight:700; letter-spacing:.2em; text-transform:uppercase; color:#C99A4A; }
    .right-head p { margin:2mm 0 0; font-size:9pt; line-height:1.5; color:#123A28; }
    .points { display:block; margin:3mm 0 0; padding:0; list-style:none; }
    .points li { display:flex; gap:2.5mm; align-items:flex-start; padding:2.2mm 0; border-bottom:1px solid #F4F0E6; }
    .point-num { flex:0 0 auto; width:5.2mm; height:5.2mm; border-radius:50%; background:#1C5136; color:#fff; font-size:7pt; font-weight:700; display:flex; align-items:center; justify-content:center; }
    .points strong { display:block; font-size:8.4pt; color:#123A28; }
    .points p { margin:.5mm 0 0; font-size:7.8pt; line-height:1.4; color:#5E635C; }

    .closing { background:#123A28; color:#FDFCF8; height:100%; }
    .closing h1 { color:#FDFCF8; }
    .closing > p:not(.section-kicker) { max-width:210mm; font-size:10.5pt; line-height:1.6; color:#D7E5DC; }
    .closing-brand { margin-top:14mm; font-family:Georgia,serif; font-size:26pt; }
    .closing-brand em { color:#E2BE7E; }
    .closing small { display:block; margin-top:3mm; font-size:8pt; color:#AFCBB9; }

    @media screen {
      body { padding:10mm 0; }
      .page { box-shadow:0 3mm 12mm rgba(18,37,25,.18); }
    }
    """

    doc = f"""<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8" />
<title>Hyra Carbone — Guide des espaces entreprise et ministère</title>
<style>{css}</style></head><body>
{''.join(parts)}
</body></html>"""

    OUT_HTML.write_text(doc, encoding="utf-8")
    print(f"HTML: {OUT_HTML}")
    print(f"Assets: {ASSETS} ({len(images)} images)")
    print(f"Pages: {len(parts)}")


if __name__ == "__main__":
    build()
