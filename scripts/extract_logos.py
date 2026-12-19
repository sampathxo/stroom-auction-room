"""
Extracts the original embedded logo artwork from each of the 10 pages of
`reference/STROOM_The_Auction_Room_10_Team_Logos.pdf` (or root fallback
`STROOM_The_Auction_Room_10_Team_Logos.pdf`) without redesigning, redrawing,
or altering colours/typography.

Saves optimized 1024x1024 1:1 PNG assets in `public/assets/teams/` using
stable team IDs in the official 1-10 order.
"""

from __future__ import annotations

import io
from pathlib import Path
from PIL import Image
import pymupdf

OFFICIAL_TEAMS_IN_PDF_ORDER = [
    ("hyderabad", "Hyderabad"),
    ("chennai", "Chennai"),
    ("bengaluru", "Bengaluru"),
    ("kolkata", "Kolkata"),
    ("mumbai", "Mumbai"),
    ("lucknow", "Lucknow"),
    ("rajasthan", "Rajasthan"),
    ("delhi", "Delhi"),
    ("punjab", "Punjab"),
    ("gujarat", "Gujarat"),
]

TARGET_SIZE = (1024, 1024)


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    ref_pdf = root / "reference" / "STROOM_The_Auction_Room_10_Team_Logos.pdf"
    root_pdf = root / "STROOM_The_Auction_Room_10_Team_Logos.pdf"
    pdf_path = ref_pdf if ref_pdf.exists() else root_pdf
    if not pdf_path.exists():
        raise FileNotFoundError(f"Logos PDF not found at {ref_pdf} or {root_pdf}")

    out_dir = root / "public" / "assets" / "teams"
    out_dir.mkdir(parents=True, exist_ok=True)

    doc = pymupdf.open(pdf_path)
    if len(doc) != len(OFFICIAL_TEAMS_IN_PDF_ORDER):
        raise RuntimeError(
            f"Expected {len(OFFICIAL_TEAMS_IN_PDF_ORDER)} pages in {pdf_path.name}, found {len(doc)}"
        )

    for idx, (team_id, team_name) in enumerate(OFFICIAL_TEAMS_IN_PDF_ORDER):
        page = doc[idx]
        images = page.get_images(full=True)
        if images:
            # Extract the original embedded lossless raster artwork directly
            xref = images[0][0]
            extracted = doc.extract_image(xref)
            img = Image.open(io.BytesIO(extracted["image"])).convert("RGBA")
        else:
            # Fallback to lossless high-DPI page render only if no embedded image object exists
            scale = TARGET_SIZE[0] / page.rect.width
            pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
            img = Image.open(io.BytesIO(pix.tobytes("png"))).convert("RGBA")

        if img.size != TARGET_SIZE:
            img = img.resize(TARGET_SIZE, Image.Resampling.LANCZOS)

        target = out_dir / f"{team_id}.png"
        img.save(target, format="PNG", optimize=True, compress_level=9)
        print(
            f"{idx + 1:02d}. {team_name:10s} -> public/assets/teams/{target.name} "
            f"({img.size[0]}x{img.size[1]}, {target.stat().st_size // 1024} KB)"
        )


if __name__ == "__main__":
    main()
