"""
STROOM – THE AUCTION ROOM
Official 400-Player Catalogue Extraction, Validation & Export Pipeline.

Reads `reference/STROOM_Final_Auction_Catalogue_400.pdf` (or root fallback
`STROOM_Final_Auction_Catalogue_400.pdf`), extracts all 26 auction sets and all
400 players preserving exact set labels, original order, integer INR base
prices, and original UI display prices, and writes:
  - exports/stroom_players_400.csv
  - exports/stroom_players_400.json
  - exports/stroom_validation_report.json
  - exports/stroom_import_review_report.json
  - src/data/catalogue.json
  - src/data/validation-report.json
  - src/data/import-review-report.json
"""

from __future__ import annotations

import csv
import json
import re
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
import pymupdf

SET_CODE_RE = re.compile(r"^(M\d+|BA\d+|AR\d+|WK\d+|BO\d+|UBA\d+|UAR\d+|UWK\d+|UBO\d+)$")
VALID_ROLES = {"Batsman", "Bowler", "All-Rounder", "Wicketkeeper"}
VALID_COUNTRIES = {
    "India",
    "Australia",
    "South Africa",
    "Sri Lanka",
    "West Indies",
    "New Zealand",
    "England",
    "Afghanistan",
    "Bangladesh",
    "Zimbabwe",
}
VALID_POINTS = {10, 9.5, 9, 8.5, 8, 7.5, 7, 6}


def normalize_ws(text: str | None) -> str:
    if not text:
        return ""
    cleaned = text.replace("-\n", "-")
    return re.sub(r"\s+", " ", cleaned.replace("\n", " ")).strip()


def parse_base_price(raw: str) -> tuple[str, int, int] | None:
    """
    Parses base price without guessing.
    Returns (originalDisplay, integerInr, integerLakhs) or None if unclear.
    """
    cleaned = normalize_ws(raw)
    if not cleaned:
        return None
    cr_match = re.fullmatch(r"₹\s*([\d.]+)\s*Cr", cleaned, re.IGNORECASE)
    if cr_match:
        crores = float(cr_match.group(1))
        inr = int(round(crores * 10_000_000))
        lakhs = int(round(crores * 100))
        return cleaned, inr, lakhs
    lakh_match = re.fullmatch(r"₹\s*([\d.]+)\s*Lakh", cleaned, re.IGNORECASE)
    if lakh_match:
        lakhs_val = float(lakh_match.group(1))
        inr = int(round(lakhs_val * 100_000))
        lakhs = int(round(lakhs_val))
        return cleaned, inr, lakhs
    return None


def parse_matches_and_span(raw: str) -> tuple[int | None, str]:
    cleaned = normalize_ws(raw)
    if not cleaned:
        return None, ""
    parts = [p.strip() for p in cleaned.split("·", 1)]
    digits = re.sub(r"[^\d]", "", parts[0])
    matches = int(digits) if digits else None
    span = parts[1].replace(" ", "") if len(parts) > 1 else ""
    return matches, span


def extract_sets(doc: pymupdf.Document) -> list[dict]:
    """
    Extracts all set rows from pages 2 and 3 preserving the EXACT set labels
    found in the source document (never merging, removing, or renaming).
    """
    sets: list[dict] = []
    for page_idx in (1, 2):
        tables = doc[page_idx].find_tables().tables
        for table in tables:
            rows = table.extract()
            if not rows or normalize_ws(rows[0][0]) != "Set":
                continue
            for row in rows[1:]:
                code = normalize_ws(row[0])
                if not SET_CODE_RE.match(code):
                    continue
                exact_set_name = normalize_ws(row[1])
                parts = [p.strip() for p in exact_set_name.split("—", 1)]
                subtitle = parts[1] if len(parts) > 1 else ""
                tier = normalize_ws(row[2])
                total_players = int(normalize_ws(row[3]))
                ind_os = normalize_ws(row[4]).split("/")
                ind_count = int(ind_os[0].strip())
                os_count = int(ind_os[1].strip())
                avg_points = float(normalize_ws(row[5]))
                sets.append(
                    {
                        "code": code,
                        "name": exact_set_name,
                        "subtitle": subtitle,
                        "tier": tier,
                        "order": len(sets) + 1,
                        "totalPlayers": total_players,
                        "indCount": ind_count,
                        "osCount": os_count,
                        "avgPoints": avg_points,
                    }
                )
    return sets


def extract_players_and_review(
    doc: pymupdf.Document, set_lookup: dict[str, dict]
) -> tuple[list[dict], list[dict]]:
    players: list[dict] = []
    review_items: list[dict] = []
    current_set_code: str | None = None

    for page_idx in range(2, len(doc)):
        page_num = page_idx + 1
        page = doc[page_idx]
        words = [w for w in page.get_text("words") if 30 <= w[1] <= 795]

        # Page 3 contains both the remainder of the schedule table and the start of M1
        if page_idx == 2:
            m1_words = [w for w in words if w[4] == "M1" and w[0] < 100]
            if not m1_words:
                review_items.append(
                    {
                        "severity": "error",
                        "page": page_num,
                        "reason": "Missing M1 set banner anchor on Page 3.",
                    }
                )
                continue
            min_y = m1_words[0][1] - 5
            words = [w for w in words if w[1] >= min_y]

        anchors: list[tuple[float, str, str]] = []
        for w in words:
            x0, y0, _, _, text, *_ = w
            if 35 <= x0 <= 70:
                if SET_CODE_RE.match(text) and text in set_lookup:
                    anchors.append((y0, "SET", text))
                elif text.isdigit() and 1 <= int(text) <= 25:
                    anchors.append((y0, "PLAYER", text))

        anchors.sort(key=lambda a: a[0])

        for idx, (y_anchor, kind, value) in enumerate(anchors):
            if kind == "SET":
                current_set_code = value
                continue

            if current_set_code is None or current_set_code not in set_lookup:
                review_items.append(
                    {
                        "severity": "error",
                        "page": page_num,
                        "serial": value,
                        "reason": "Player row encountered without a valid active auction set.",
                    }
                )
                continue

            prev_y = anchors[idx - 1][0] if idx > 0 else y_anchor - 20
            next_y = anchors[idx + 1][0] if idx + 1 < len(anchors) else y_anchor + 24
            top_y = max(y_anchor - 14, (prev_y + y_anchor) / 2.0)
            bot_y = min(y_anchor + 16, (y_anchor + next_y) / 2.0)

            row_words = [w for w in words if top_y <= w[1] <= bot_y and w[0] >= 65]

            def col_text(x_min: float, x_max: float) -> str:
                cw = [w for w in row_words if x_min <= w[0] < x_max]
                cw.sort(key=lambda w: (round(w[1] / 6.0), w[0]))
                return normalize_ws(" ".join(w[4] for w in cw))

            raw_name = col_text(65, 220)
            raw_points = col_text(220, 275)
            role = col_text(275, 355)
            country = col_text(355, 425)
            base_price_raw = col_text(425, 495)
            mat_span_raw = col_text(495, 620)

            is_deccan = "★" in raw_name
            clean_name = raw_name.replace("★", "").strip()
            serial_in_set = int(value)
            global_index = len(players) + 1

            # Parse points strictly without guessing
            points: int | float | None = None
            try:
                pts_float = float(raw_points)
                parsed_pts = int(pts_float) if pts_float.is_integer() else pts_float
                if parsed_pts in VALID_POINTS:
                    points = parsed_pts
            except ValueError:
                points = None

            parsed_price = parse_base_price(base_price_raw)
            matches, span = parse_matches_and_span(mat_span_raw)

            # Flag any unclear field into import-review report instead of guessing
            row_issues: list[str] = []
            if not clean_name:
                row_issues.append("Missing player name")
            if points is None:
                row_issues.append(f"Invalid STROOM points: {raw_points!r}")
            if role not in VALID_ROLES:
                row_issues.append(f"Invalid playing role: {role!r}")
            if country not in VALID_COUNTRIES:
                row_issues.append(f"Unrecognized country: {country!r}")
            if parsed_price is None:
                row_issues.append(f"Unparseable base price: {base_price_raw!r}")
            if matches is None:
                row_issues.append(f"Unparseable matches count: {mat_span_raw!r}")

            if row_issues:
                review_items.append(
                    {
                        "severity": "error",
                        "page": page_num,
                        "setCode": current_set_code,
                        "serialInSet": serial_in_set,
                        "playerName": clean_name or raw_name,
                        "issues": row_issues,
                        "raw": {
                            "name": raw_name,
                            "points": raw_points,
                            "role": role,
                            "country": country,
                            "basePrice": base_price_raw,
                            "matSpan": mat_span_raw,
                        },
                    }
                )
                continue

            base_price_display, base_price_inr, base_price_lakhs = parsed_price  # type: ignore[misc]
            set_meta = set_lookup[current_set_code]
            slug = re.sub(r"[^a-z0-9]+", "-", clean_name.lower()).strip("-")
            player_id = f"{current_set_code.lower()}-{serial_in_set:02d}-{slug}"
            is_overseas = country != "India"

            players.append(
                {
                    "id": player_id,
                    "globalIndex": global_index,
                    "serialInSet": serial_in_set,
                    "setCode": current_set_code,
                    "setName": set_meta["name"],
                    "tier": set_meta["tier"],
                    "name": clean_name,
                    "points": points,
                    "role": role,
                    "country": country,
                    "nationalityClass": "Overseas" if is_overseas else "Indian",
                    "isOverseas": is_overseas,
                    "basePriceDisplay": base_price_display,
                    "basePriceInr": base_price_inr,
                    "basePriceLakhs": base_price_lakhs,
                    "matches": matches,
                    "span": span,
                    "isPinnedDeccanLegend": is_deccan,
                }
            )

    return players, review_items


def build_validation_report(
    source_file: str,
    sets: list[dict],
    players: list[dict],
    review_items: list[dict],
) -> dict:
    id_counts = Counter(p["id"] for p in players)
    name_counts = Counter(p["name"].strip().lower() for p in players)
    record_sig_counts = Counter(
        (
            p["name"].strip().lower(),
            p["country"],
            p["role"],
        )
        for p in players
    )

    duplicate_ids = [pid for pid, cnt in id_counts.items() if cnt > 1]
    duplicate_names = [
        p["name"]
        for p in players
        if name_counts[p["name"].strip().lower()] > 1
    ]
    duplicate_records = [
        p["id"]
        for p in players
        if record_sig_counts[(p["name"].strip().lower(), p["country"], p["role"])] > 1
    ]

    set_lookup = {s["code"]: s for s in sets}
    set_counts_actual = Counter(p["setCode"] for p in players)
    set_mismatches: list[dict] = []
    for s in sets:
        actual = set_counts_actual.get(s["code"], 0)
        if actual != s["totalPlayers"]:
            set_mismatches.append(
                {
                    "setCode": s["code"],
                    "setName": s["name"],
                    "expected": s["totalPlayers"],
                    "actual": actual,
                }
            )

    unassigned_or_invalid_set = [
        p["id"] for p in players if p["setCode"] not in set_lookup
    ]

    checks = {
        "expectedTotal400": len(players) == 400,
        "uniqueIds": len(duplicate_ids) == 0 and len(id_counts) == len(players),
        "noDuplicateNames": len(duplicate_names) == 0,
        "noDuplicateRecords": len(duplicate_records) == 0,
        "singleValidSetMembership": len(unassigned_or_invalid_set) == 0,
        "validRolesAndCountries": all(
            p["role"] in VALID_ROLES and p["country"] in VALID_COUNTRIES
            for p in players
        ),
        "validBasePrices": all(
            isinstance(p["basePriceInr"], int)
            and p["basePriceInr"] > 0
            and bool(p["basePriceDisplay"])
            for p in players
        ),
        "setCountsMatchCatalogue": len(set_mismatches) == 0,
        "zeroUnclearRows": len(review_items) == 0,
    }

    ind_count = sum(1 for p in players if p["nationalityClass"] == "Indian")
    os_count = sum(1 for p in players if p["nationalityClass"] == "Overseas")
    deccan_count = sum(1 for p in players if p["isPinnedDeccanLegend"])

    return {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "sourcePdf": source_file,
        "passed": all(checks.values()),
        "checks": checks,
        "summary": {
            "totalPlayers": len(players),
            "expectedTotalPlayers": 400,
            "totalSets": len(sets),
            "indianPlayers": ind_count,
            "overseasPlayers": os_count,
            "deccanLegendsCount": deccan_count,
            "duplicateIdsCount": len(duplicate_ids),
            "duplicateNamesCount": len(duplicate_names),
            "duplicateRecordsCount": len(duplicate_records),
            "setMismatchesCount": len(set_mismatches),
            "reviewItemsCount": len(review_items),
        },
        "duplicateIds": duplicate_ids,
        "duplicateNames": sorted(set(duplicate_names)),
        "duplicateRecords": duplicate_records,
        "setMismatches": set_mismatches,
        "unassignedSetPlayerIds": unassigned_or_invalid_set,
    }


def write_players_csv(csv_path: Path, players: list[dict]) -> None:
    fieldnames = [
        "id",
        "globalIndex",
        "serialInSet",
        "setCode",
        "setName",
        "tier",
        "name",
        "points",
        "role",
        "country",
        "nationalityClass",
        "isOverseas",
        "basePriceDisplay",
        "basePriceInr",
        "basePriceLakhs",
        "matches",
        "span",
        "isPinnedDeccanLegend",
    ]
    with csv_path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for p in players:
            writer.writerow({k: p[k] for k in fieldnames})


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    ref_pdf = root / "reference" / "STROOM_Final_Auction_Catalogue_400.pdf"
    root_pdf = root / "STROOM_Final_Auction_Catalogue_400.pdf"
    pdf_path = ref_pdf if ref_pdf.exists() else root_pdf
    if not pdf_path.exists():
        raise FileNotFoundError(
            f"Catalogue PDF not found at {ref_pdf} or {root_pdf}"
        )

    exports_dir = root / "exports"
    src_data_dir = root / "src" / "data"
    exports_dir.mkdir(parents=True, exist_ok=True)
    src_data_dir.mkdir(parents=True, exist_ok=True)

    doc = pymupdf.open(pdf_path)
    sets = extract_sets(doc)
    set_lookup = {s["code"]: s for s in sets}
    players, review_items = extract_players_and_review(doc, set_lookup)

    validation_report = build_validation_report(
        str(pdf_path.relative_to(root)), sets, players, review_items
    )
    review_report = {
        "generatedAt": validation_report["generatedAt"],
        "sourcePdf": validation_report["sourcePdf"],
        "unclearRecordsCount": len(review_items),
        "items": review_items,
    }

    catalogue_payload = {
        "meta": {
            "totalPlayers": len(players),
            "totalSets": len(sets),
            "indiaCount": validation_report["summary"]["indianPlayers"],
            "overseasCount": validation_report["summary"]["overseasPlayers"],
            "deccanLegendsCount": validation_report["summary"]["deccanLegendsCount"],
        },
        "sets": sets,
        "players": players,
    }

    # Write CSV + JSON deliverables in exports/
    write_players_csv(exports_dir / "stroom_players_400.csv", players)
    (exports_dir / "stroom_players_400.json").write_text(
        json.dumps(catalogue_payload, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    (exports_dir / "stroom_validation_report.json").write_text(
        json.dumps(validation_report, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    (exports_dir / "stroom_import_review_report.json").write_text(
        json.dumps(review_report, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    # Write app-bundled JSONs in src/data/
    (src_data_dir / "catalogue.json").write_text(
        json.dumps(catalogue_payload, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    (src_data_dir / "validation-report.json").write_text(
        json.dumps(validation_report, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    (src_data_dir / "import-review-report.json").write_text(
        json.dumps(review_report, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    if not validation_report["passed"]:
        print("VALIDATION WARNINGS/FAILURES DETECTED:")
        print(json.dumps(validation_report, indent=2, ensure_ascii=False))
        raise SystemExit(1)

    print(
        f"SUCCESS: Extracted & validated {len(players)} players across {len(sets)} sets "
        f"({validation_report['summary']['indianPlayers']} Indian / "
        f"{validation_report['summary']['overseasPlayers']} Overseas, "
        f"{validation_report['summary']['deccanLegendsCount']} Deccan Legends)."
    )
    print("Generated:")
    print(f"  - {exports_dir / 'stroom_players_400.csv'}")
    print(f"  - {exports_dir / 'stroom_players_400.json'}")
    print(f"  - {exports_dir / 'stroom_validation_report.json'}")
    print(f"  - {exports_dir / 'stroom_import_review_report.json'}")
    print(f"  - {src_data_dir / 'catalogue.json'}")


if __name__ == "__main__":
    main()
