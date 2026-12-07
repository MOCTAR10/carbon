"""Render the demo bilan and avis PDFs as images for the Hyra Carbone guide."""
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parents[2]
APP = ROOT / "carbon-app"
UPLOADS = APP / "public" / "uploads"
ASSETS = APP / "docs" / "guide-assets"

DOCS = [
    ("bilans/bilan-okoume-transport-logistique-sa-2026.pdf", "bilan-genere"),
    ("avis/avis-2026-0147.pdf", "avis-genere"),
]


def build() -> None:
    ASSETS.mkdir(parents=True, exist_ok=True)
    for source, prefix in DOCS:
        doc = pymupdf.open(UPLOADS / source)
        for index, page in enumerate(doc, start=1):
            pix = page.get_pixmap(matrix=pymupdf.Matrix(1.6, 1.6), alpha=False)
            target = ASSETS / f"{prefix}-{index:02d}.jpg"
            pix.save(target)
            print(f"{target.name} {pix.width}x{pix.height}")


if __name__ == "__main__":
    build()
