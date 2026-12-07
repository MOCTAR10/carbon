from __future__ import annotations

import base64
import hashlib
import html
import io
import json
import re
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
APP = ROOT / "carbon-app"
CAPTURE = Path(r"C:\Users\user\AppData\Local\Temp\opencode\guide_capture_v4.json")
CONTENT = Path(__file__).with_name("hyra-guide-content-v4.json")
ASSETS = APP / "docs" / "guide-assets"
OUT_HTML = APP / "docs" / "Hyra-Carbone-Guide-Espaces.html"

SECTIONS = {
    ("entreprise", "Démarrer"): ("Démarrer", "Compte, connexion et registre public."),
    ("entreprise", "Repères"): ("Se repérer dans l’espace", "Le menu compact, ouvert et épinglé."),
    ("entreprise", "Pilotage"): ("Pilotage", "Tableau de bord, sites et bilans carbone."),
    ("entreprise", "Facteurs d’émission"): ("Facteurs d’émission", "Catégories de sources, facteurs et justificatifs."),
    ("entreprise", "Copilote carbone"): ("Le Copilote carbone", "Profil, collecte, scope 3, contrôles et analyse."),
    ("entreprise", "Conformité"): ("Conformité", "Avis délivrés, signalements et sanctions."),
    ("entreprise", "Finances"): ("Finances", "Abonnement, paiements et suivi financier."),
    ("entreprise", "Rapports"): ("Rapports", "Synthèse, export et documents générés."),
    ("entreprise", "Compte"): ("Votre compte", "Profil, entreprise et sécurité."),
    ("entreprise", "Outils"): ("Outils", "Notifications et recherche rapide."),
    ("ministere", "Accès"): ("Espace ministère · accès", "Accès institutionnel réservé aux agents habilités."),
    ("ministere", "Pilotage"): ("Espace ministère · pilotage", "Vue consolidée et registre national."),
    ("ministere", "Conformité"): ("Espace ministère · conformité", "Demandes, règles, sanctions et avis."),
    ("ministere", "Finances"): ("Espace ministère · finances", "Journal des recettes du dispositif."),
    ("mobile", "Sur téléphone"): ("Sur téléphone", "Le même espace, adapté à l’écran."),
}

DOC_PAGES = [
    {
        "title": "Le bilan généré — page 1",
        "file": "bilan-genere-01.jpg",
        "intro": "Le rapport PDF reprend l’identité de l’entreprise, le site, l’exercice et le périmètre de consolidation. Sa structure suit le GHG Protocol et l’ISO 14064-1.",
        "demo": "Rapport annuel du Bilan GES 2026 d’Okoumé Transport & Logistique SA.",
        "points": [
            {"label": "Page de garde", "text": "Raison sociale, logo et exercice couvert."},
            {"label": "Périmètre", "text": "Site et approche de consolidation."},
            {"label": "Référentiels", "text": "GHG Protocol, ISO 14064-1 et ISO 14069."},
        ],
    },
    {
        "title": "Le bilan généré — page 2",
        "file": "bilan-genere-02.jpg",
        "intro": "La synthèse présente le total des émissions et la répartition par scopes. Les valeurs sont celles du bilan certifié.",
        "demo": "673,32 tCO₂e · Scope 1 282,79 · Scope 2 208,73 · Scope 3 181,8 tCO₂e.",
        "points": [
            {"label": "Total", "text": "Émissions annuelles exprimées en tCO₂e."},
            {"label": "Scopes", "text": "Direct, énergie indirecte et autres indirectes."},
            {"label": "Comparaison", "text": "L’évolution avec l’exercice précédent est rappelée."},
        ],
    },
    {
        "title": "Le bilan généré — page 3",
        "file": "bilan-genere-03.jpg",
        "intro": "Le détail par catégorie montre où se concentrent les émissions et comment chaque source contribue au total.",
        "demo": "Énergie 451,93 tCO₂e,Capital 20,00 tCO₂e, Fret 39,99 tCO₂e.",
        "points": [
            {"label": "Catégories", "text": "Énergie, intrants, fret, transport, déchets, immobilisations."},
            {"label": "Classement", "text": "Les postes les plus émetteurs apparaissent en premier."},
            {"label": "Unités", "text": "Quantités d’origine et résultats en CO₂e."},
        ],
    },
    {
        "title": "Le bilan généré — page 4",
        "file": "bilan-genere-04.jpg",
        "intro": "Le rapport détaille les calculs : source, quantité, unité, facteur d’émission et résultat. Chaque ligne est traçable.",
        "demo": "Électricité réseau, diesel, fret maritime, réfrigérant R134a, travaux publics…",
        "points": [
            {"label": "Source", "text": "Nom exact du facteur appliqué."},
            {"label": "Facteur", "text": "Valeur conservée pour le bilan certifié."},
            {"label": "Résultat", "text": "Émission calculée en kgCO₂e."},
        ],
    },
    {
        "title": "Le bilan généré — page 5",
        "file": "bilan-genere-05.jpg",
        "intro": "La dernière page rappelle la méthodologie et le QR code de vérification de l’avis délivré par le Ministère.",
        "demo": "Numéro de suivi CT-2026-1001 — avis AVS-2026-0147.",
        "points": [
            {"label": "Méthodologie", "text": "Normes et facteurs utilisés pour le calcul."},
            {"label": "QR code", "text": "Ouvre la page publique de vérification."},
            {"label": "Traçabilité", "text": "Le lien fonctionne dès la délivrance de l’avis."},
        ],
    },
    {
        "title": "L’avis délivré — document généré",
        "file": "avis-genere-01.jpg",
        "intro": "L’avis du Ministère reprend l’identité de l’entreprise, l’exercice, les émissions certifiées et la référence de délivrance.",
        "demo": "AVS-2026-0147 · Okoumé Transport & Logistique SA · délivré le 12 novembre 2026.",
        "points": [
            {"label": "Autorité", "text": "En-tête républicain et référence de l’avis."},
            {"label": "Entreprise", "text": "Raison sociale, RCCM et site concerné."},
            {"label": "Résultats", "text": "Total et répartition par scope repris du bilan."},
        ],
    },
]


def e(value: object) -> str:
    return html.escape(str(value), quote=True)


def slug(value: str) -> str:
    value = value.lower().replace("’", "-").replace("'", "-")
    return re.sub(r"[^a-z0-9]+", "-", value).strip("-")


def key_of(page: dict) -> str:
    return f"{page['space']}|{page['title']}"


def point_list(points: list[dict]) -> str:
    out = ""
    for i, point in enumerate(points[:6], start=1):
        out += (
            f'<li><span class="num">{i}</span><div><strong>{e(point.get("label", ""))}</strong>'
            f'<p>{e(point.get("text", ""))}</p></div></li>'
        )
    return out


def image_size(path: Path) -> tuple[int, int]:
    try:
        with Image.open(path) as im:
            return im.width, im.height
    except Exception:
        return 1280, 800


def image_fingerprint(data: str) -> tuple[str, tuple[bool, ...] | None]:
    """Return an exact digest and a small perceptual hash for one screenshot."""
    raw = base64.b64decode(data or "")
    digest = hashlib.md5(raw).hexdigest()
    try:
        with Image.open(io.BytesIO(raw)) as im:
            gray = im.convert("L").resize((17, 16), Image.Resampling.LANCZOS)
            px = list(gray.getdata())
        bits = tuple(
            px[y * 17 + x] > px[y * 17 + x + 1]
            for y in range(16)
            for x in range(16)
        )
    except Exception:
        bits = None
    return digest, bits


def is_duplicate(data: str, seen: list[tuple[str, tuple[bool, ...] | None]]) -> bool:
    digest, bits = image_fingerprint(data)
    for old_digest, old_bits in seen:
        if digest == old_digest:
            return True
        if bits and old_bits and sum(a != b for a, b in zip(bits, old_bits)) <= 3:
            return True
    seen.append((digest, bits))
    return False


def pastille_html(pastilles: list[dict], count: int) -> str:
    # Coordinates come from the DOM at capture time and are already relative
    # to this exact screenshot. Do not rescale them: the frame below has the
    # same aspect ratio as the capture.
    out = ""
    for i, p in enumerate(pastilles[:count], start=1):
        x = max(3, min(97, float(p.get("x", 50))))
        y = max(3, min(97, float(p.get("y", 30))))
        out += f'<span class="pastille" style="left:{x:.2f}%;top:{y:.2f}%">{i}</span>'
    return out


def screen_page(entry: dict, number: int, data: dict, content: dict) -> str:
    images = (entry.get("images") or [])[:1]
    if not images:
        images = [{"label": "Capture", "data": ""}]
    n = len(images)
    points = data.get("points", [])
    shots = ""
    for i, img in enumerate(images):
        label = img.get("label", "Capture")
        file = img.get("file", "")
        caption = f'<figcaption>{i + 1}/{n} · {e(label)}</figcaption>'
        if n == 1:
            width, height = image_size(ASSETS / file)
            sizing = "width:100%;" if width >= height else "height:100%;"
            markers = pastille_html(entry.get("pastilles", []), len(points)) if n == 1 else ""
            shots += (
                f'<figure><div class="shot-frame" style="aspect-ratio:{width}/{height};{sizing}">'
                f'<img src="guide-assets/{e(file)}" alt="{e(label)}" />'
                f'<div class="markers">{markers}</div></div>{caption}</figure>'
            )
        else:
            shots += (
                f'<figure><img src="guide-assets/{e(file)}" alt="{e(label)}" />{caption}</figure>'
            )
    intro = data.get("intro", "")
    demo = data.get("demo", "")
    accounting = ""
    if "paiement" in entry["title"].lower() or entry["title"] == "Les paiements":
        accounting = (
            '<div class="note-inline"><b>Comptabilité.</b> '
            "L’intégration de la comptabilité SYSCOHADA est prévue ultérieurement.</div>"
        )
    route = entry["path"]
    space = {"entreprise": "Espace entreprise", "ministere": "Espace ministère", "mobile": "Sur téléphone"}[entry["space"]]
    return f"""
    <section class="page screen">
      <div class="left">
        <header><div class="eyebrow"><span>{e(space)}</span><i></i><span>{e(entry['section'])}</span></div>
          <h2>{e(entry['title'])}</h2><div class="route">{e(route)}</div></header>
        <div class="shots shots-{n}">{shots}</div>
        <div class="demo"><span>Exemple démo</span><p>{e(demo)}</p></div>
        {accounting}
      </div>
      <aside class="right">
        <div class="intro"><span>En clair</span><p>{e(intro)}</p></div>
        <ol class="points">{point_list(points)}</ol>
      </aside>
      <footer class="footer"><span>Hyra Carbone · Guide complet des espaces</span><span><!--PAGE--></span></footer>
    </section>
    """


def doc_page(doc: dict, number: int) -> str:
    return f"""
    <section class="page screen doc">
      <div class="left">
        <header><div class="eyebrow"><span>Rapports</span><i></i><span>Document généré</span></div>
          <h2>{e(doc['title'])}</h2><div class="route">PDF · Bilan GES 2026 · Okoumé Transport &amp; Logistique SA</div></header>
        <div class="shots shots-1"><figure class="docfigure"><img src="guide-assets/{e(doc['file'])}" alt="{e(doc['title'])}" /><figcaption>Document généré par la plateforme</figcaption></figure></div>
        <div class="demo"><span>Exemple démo</span><p>{e(doc['demo'])}</p></div>
      </div>
      <aside class="right">
        <div class="intro"><span>En clair</span><p>{e(doc['intro'])}</p></div>
        <ol class="points">{point_list(doc['points'])}</ol>
      </aside>
      <footer class="footer"><span>Hyra Carbone · Guide complet des espaces</span><span><!--PAGE--></span></footer>
    </section>
    """


def static_page(number: int, inner: str, dark: bool = False) -> str:
    cls = "page static dark" if dark else "page static"
    return f"""<section class="{cls}">{inner}<footer class="footer"><span>Hyra Carbone · Guide complet des espaces</span><span><!--PAGE--></span></footer></section>"""


def divider_page(number: int, index: int, title: str, subtitle: str, dark: bool = True) -> str:
    return static_page(number, f"""
      <div class="divider"><span>{index:02d}</span><div><p>{e(title)}</p><h2>{e(title)}</h2><small>{e(subtitle)}</small></div></div>
    """, dark)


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
.cover-main { display:grid; grid-template-columns:1fr 76mm; gap:12mm; align-items:center; }
.cover-kicker { margin:0 0 2mm; font-size:8.5pt; letter-spacing:.18em; text-transform:uppercase; color:#E2BE7E; }
.cover h1 { margin:0; font-family:Georgia,serif; font-size:38pt; font-weight:400; letter-spacing:-.02em; }
.cover h1 em { color:#E2BE7E; font-style:italic; }
.cover h2 { margin:2mm 0 0; font-family:Georgia,serif; font-size:21pt; font-weight:400; line-height:1.14; }
.cover-lead { margin:6mm 0 0; max-width:150mm; font-size:10pt; line-height:1.5; color:#D7E5DC; }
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
.toc-cols li { display:flex; justify-content:space-between; gap:2mm; padding:.65mm 0; border-bottom:1px solid #EAE4D6; font-size:7.5pt; }
.toc-cols li b { color:#C99A4A; }
.steps { display:grid; grid-template-columns:1fr 1fr; gap:3mm 5mm; }
.steps article { padding:3.5mm 4mm; background:#EEF4F0; border-top:1mm solid #4E9A72; }
.steps article span { font-family:Georgia,serif; font-size:14pt; color:#C99A4A; }
.steps article h3 { margin:1mm 0; font-size:10pt; }
.steps article p { margin:0; font-size:8pt; line-height:1.4; color:#5E635C; }
.note { margin-top:5mm; padding:3.5mm 4mm; background:#FAF5EC; border-left:1mm solid #D4A85A; font-size:8.5pt; line-height:1.45; }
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
.shots { position:relative; display:grid; grid-template-columns:1fr; gap:1.6mm; height:139mm; }
.shots figure { position:relative; min-width:0; min-height:0; margin:0; overflow:hidden; border:1px solid #EAE4D6; background:#F4F0E6; }
.shots img { width:100%; height:100%; display:block; object-fit:contain; object-position:center; background:#FDFCF8; }
.shots figcaption { position:absolute; right:1.5mm; bottom:1mm; padding:.4mm 1.2mm; background:rgba(11,37,25,.78); color:#FDFCF8; font-size:5.6pt; letter-spacing:.04em; }
.shots .markers { position:absolute; inset:0; pointer-events:none; }
.shots-1 figure { grid-column:1; grid-row:1; display:flex; align-items:center; justify-content:center; }
.shots-1 .shot-frame { position:relative; overflow:hidden; }
.shots-1 .shot-frame img { width:100%; height:100%; display:block; object-fit:contain; background:#FDFCF8; }
.shots-1 .shot-frame .markers { position:absolute; inset:0; pointer-events:none; }
.shots-2 { grid-template-columns:1fr 1fr; }
.shots-3 { grid-template-columns:1fr 1fr; grid-template-rows:1.05fr .95fr; }
.shots-3 figure:first-child { grid-column:1 / -1; }
.doc .shots { display:block; }
.doc .shots figure { height:100%; display:flex; align-items:center; justify-content:center; }
.doc .shots img { width:auto; height:100%; object-fit:contain; }
.pastille { position:absolute; transform:translate(-50%,-50%); width:5mm; height:5mm; border-radius:50%; background:#123A28; color:#fff; border:.5mm solid #E2BE7E; display:flex; align-items:center; justify-content:center; font-size:6.8pt; font-weight:700; box-shadow:0 .5mm 2mm rgba(0,0,0,.35); }
.demo { display:flex; gap:2mm; align-items:flex-start; margin-top:2mm; padding:2mm 2.5mm; background:#FAF5EC; border-left:.8mm solid #D4A85A; }
.demo span { flex:0 0 auto; font-size:6.2pt; font-weight:700; text-transform:uppercase; letter-spacing:.1em; color:#7F6237; }
.demo p { margin:0; font-size:7.4pt; line-height:1.35; color:#5E635C; }
.note-inline { margin-top:1.5mm; padding:1.8mm 2.5mm; background:#EEF4F0; border-left:.8mm solid #4E9A72; font-size:7pt; line-height:1.3; color:#1C5136; }
.intro { padding:2.5mm 0 2.5mm; border-bottom:1px solid #EAE4D6; }
.intro span { font-size:6.5pt; font-weight:700; letter-spacing:.2em; text-transform:uppercase; color:#C99A4A; }
.intro p { margin:1.5mm 0 0; font-size:8.6pt; line-height:1.45; }
.points { margin:2mm 0 0; padding:0; list-style:none; }
.points li { display:flex; gap:2mm; align-items:flex-start; padding:1.7mm 0; border-bottom:1px solid #F4F0E6; }
.num { flex:0 0 auto; width:4.8mm; height:4.8mm; border-radius:50%; background:#1C5136; color:#fff; font-size:6.6pt; font-weight:700; display:flex; align-items:center; justify-content:center; }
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
    candidates = [p for p in capture["pages"] if not p.get("error") and p.get("images")]
    seen_images: list[tuple[str, tuple[bool, ...] | None]] = []
    entries = []
    duplicates: list[str] = []
    for entry in candidates:
        screenshot = (entry["images"][0] or {}).get("data", "")
        if is_duplicate(screenshot, seen_images):
            duplicates.append(entry["title"])
            continue
        entries.append(entry)
    ASSETS.mkdir(parents=True, exist_ok=True)

    pages: list[str] = []
    toc: list[tuple[str, int]] = []
    seen_sections: set[tuple[str, str]] = set()
    expected_assets = {doc["file"] for doc in DOC_PAGES}
    number = 0

    def add(part: str, label: str | None = None) -> None:
        nonlocal number
        number += 1
        pages.append(part)
        if label:
            toc.append((label, number))

    add(static_page(1, """
      <div class="cover">
        <div class="cover-mark">RÉPUBLIQUE GABONAISE</div><div class="cover-rule"></div>
        <div class="cover-main"><div>
          <p class="cover-kicker">Guide complet · Édition démonstration</p>
          <h1>Hyra <em>Carbone</em></h1>
          <h2>Espace entreprise<br />&amp; espace ministère</h2>
          <p class="cover-lead">Chaque écran, chaque formulaire et chaque document généré, pas à pas, avec des repères numérotés et des données de démonstration.</p>
        </div><div class="cover-example">
          <span>Deux dossiers fictifs</span>
          <strong>Blue Mangrove Conservatoire</strong>
          <small>en cours · demo10@carbontrack.test</small>
          <strong style="margin-top:3mm">Okoumé Transport &amp; Logistique SA</strong>
          <small>certifié · demo1@carbontrack.test</small>
          <small>Ministère : ministre@environnement.ga</small>
        </div></div>
        <div class="cover-bottom"><span>Propulsé par GreenLeaves Gabon</span><span>© 2026 Hyra Carbone. Tous droits réservés.</span></div>
      </div>
    """, dark=True))

    number += 1
    toc_placeholder = "<!--TOC-->"
    pages.append(toc_placeholder)

    add(static_page(number + 1, """
      <div class="static-inner"><p class="kicker">VUE D’ENSEMBLE</p>
        <h1>Un parcours clair, de la donnée à l’avis</h1>
        <div class="steps">
          <article><span>01</span><h3>Registre &amp; accès</h3><p>L’entreprise est recherchée dans le registre public, puis se connecte avec son compte professionnel.</p></article>
          <article><span>02</span><h3>Bilan GES</h3><p>Les sites sont déclarés. Les consommations sont saisies mois par mois avec leurs facteurs et justificatifs.</p></article>
          <article><span>03</span><h3>Audit &amp; avis</h3><p>Le Copilote prépare l’audit, un expert vérifie le dossier et le Ministère délivre l’avis.</p></article>
          <article><span>04</span><h3>Rapports &amp; conformité</h3><p>Le bilan généré est téléchargeable. Règles, sanctions et paiements restent trois écrans distincts.</p></article>
        </div>
        <div class="note"><b>Confidentialité.</b> Le public ne voit que l’identité de l’entreprise et son avis.<br />
        <b>Comptabilité.</b> L’intégration de la comptabilité SYSCOHADA sera disponible ultérieurement.</div>
      </div>
    """))

    add(static_page(number + 1, """
      <div class="static-inner"><p class="kicker">CONFIDENTIALITÉ</p>
        <h1>Vos données restent les vôtres</h1>
        <div class="privacy">
          <article><h3>GreenLeaves Gabon</h3><p>Opère la plateforme, mais ne consulte pas les données de bilans ni les justificatifs.</p></article>
          <article><h3>L’expert accrédité</h3><p>Seul l’expert assigné au dossier consulte les données, pour réaliser l’audit terrain.</p></article>
          <article><h3>Le public</h3><p>Ne voit que la page de vérification de l’avis, sans e-mail, téléphone ni paiement.</p></article>
        </div>
      </div>
    """))

    add(static_page(number + 1, """
      <div class="static-inner"><p class="kicker">DONNÉES DE DÉMONSTRATION</p>
        <h1>Les dossiers utilisés dans ce guide</h1>
        <div class="demo-grid">
          <div><span>Entreprise en cours</span><strong>Blue Mangrove Conservatoire</strong></div>
          <div><span>Compte</span><strong>demo10@carbontrack.test / Demo@2026!</strong></div>
          <div><span>Entreprise certifiée</span><strong>Okoumé Transport &amp; Logistique SA</strong></div>
          <div><span>Compte</span><strong>demo1@carbontrack.test / Demo@2026!</strong></div>
          <div><span>Avis délivré</span><strong>AVS-2026-0147 · CT-2026-1001</strong></div>
          <div><span>Empreinte certifiée</span><strong>673,32 tCO₂e · exercice 2026</strong></div>
          <div><span>Ministère</span><strong>ministre@environnement.ga / Ministere@2026!</strong></div>
          <div><span>Recherche publique</span><strong>« Okoumé »</strong></div>
        </div>
        <p class="note">Les montants, dates et documents visibles dans les captures sont fictifs. Les écrans sont ceux de la plateforme locale de démonstration.</p>
      </div>
    """))

    for entry in entries:
        section_key = (entry["space"], entry["section"])
        if section_key not in seen_sections:
            seen_sections.add(section_key)
            title, subtitle = SECTIONS.get(section_key, (entry["section"], ""))
            add(divider_page(0, len(toc) + 1, title, subtitle), f"{title}")
        data = content.get(key_of(entry), {})
        image_files = []
        for i, img in enumerate(entry["images"][:1], start=1):
            name = f"v4-{len(pages):02d}-{i:02d}-{slug(entry['title'])}.jpg"
            if img.get("data"):
                (ASSETS / name).write_bytes(base64.b64decode(img["data"]))
            expected_assets.add(name)
            image_files.append(name)
        for img, name in zip(entry["images"], image_files):
            img["file"] = name
        add(screen_page(entry, 0, data, content), entry["title"])

        if entry["space"] == "entreprise" and entry["section"] == "Rapports" and entry["title"] == "Télécharger le rapport PDF":
            for doc in DOC_PAGES:
                add(doc_page(doc, 0), doc["title"])

    for stale in ASSETS.glob("v4-*.jpg"):
        if stale.name not in expected_assets:
            stale.unlink()

    add(static_page(0, """
      <div class="closing"><p class="kicker">POUR ALLER PLUS LOIN</p>
        <h1>Un seul référentiel, deux espaces complémentaires.</h1>
        <p>L’entreprise pilote ses données, son avis et sa conformité. Le Ministère instruit les dossiers, arrête les règles et suit l’exécution. Les deux espaces partagent le même vocabulaire : avis, attestation, sanction et paiement.</p>
        <p>L’intégration de la comptabilité SYSCOHADA viendra compléter ultérieurement le volet financier, sans modifier la séparation entre conformité et paiements.</p>
        <div class="closing-brand">Hyra <em>Carbone</em></div>
        <small>Document de démonstration · © 2026 Hyra Carbone · Propulsé par GreenLeaves Gabon</small>
      </div>
    """, dark=True), "Conclusion")

    toc_rows = ""
    per_column = (len(toc) + 2) // 3
    for start in range(0, len(toc), per_column):
        column = toc[start:start + per_column]
        toc_rows += "<div><ol>" + "".join(
            f'<li><span>{e(label)}</span><b>{n:02d}</b></li>' for label, n in column
        ) + "</ol></div>"

    toc_html = f'<div class="static-inner"><p class="kicker">SOMMAIRE</p><h1>Le guide en un coup d’œil</h1><div class="toc-cols">{toc_rows}</div></div>'
    toc_page = f'<section class="page static">{toc_html}<footer class="footer"><span>Hyra Carbone · Guide complet des espaces</span><span><!--PAGE--></span></footer></section>'

    for i, part in enumerate(pages, start=1):
        part = part.replace("<!--PAGE-->", f"{i:02d}")
        pages[i - 1] = part

    doc = f"""<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8" />
    <title>Hyra Carbone — Guide complet des espaces</title><style>{CSS}</style></head><body>
    {''.join(pages).replace(toc_placeholder, toc_page)}
    </body></html>"""
    OUT_HTML.write_text(doc, encoding="utf-8")
    print(f"HTML: {OUT_HTML}")
    print(f"Assets: {ASSETS}")
    print(f"Pages: {len(pages)}")
    print(f"Entries: {len(entries)} (failed/skipped: {len(capture['pages']) - len(entries)})")
    print(f"Duplicate screenshots removed: {len(duplicates)} — {', '.join(duplicates) or 'none'}")


if __name__ == "__main__":
    build()
