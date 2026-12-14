"""
Real-Data Python ETL Pipeline for the Road Accident Analysis & Decision-Support Dashboard.

Sources:
1. data.gov.in API (MoRTH / NCRB) -> src/data/macroStats.json
2. Local raw_crashes.csv (UK STATS19 / NYC Open Data / Police GIS) -> src/data/crashPoints.json
3. Elsevier ScienceDirect Search API (X-ELS-APIKey) -> src/data/scienceDirectPapers.json

Usage:
    python etl/fetch_real_data.py --all
    python etl/fetch_real_data.py --macro --crashes --papers
    python etl/fetch_real_data.py --all --dry-run
"""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
from pathlib import Path
from typing import Any

import pandas as pd
import requests

ROOT_DIR = Path(__file__).resolve().parent.parent
ETL_DIR = Path(__file__).resolve().parent
DATA_DIR = ROOT_DIR / "src" / "data"

MACRO_OUT = DATA_DIR / "macroStats.json"
CRASHES_OUT = DATA_DIR / "crashPoints.json"
PAPERS_OUT = DATA_DIR / "scienceDirectPapers.json"

DEFAULT_CSV_PATH = ETL_DIR / "raw_crashes.csv"


def load_env_file(env_path: Path) -> None:
    """Loads key=value pairs from etl/.env without requiring python-dotenv."""
    try:
        from dotenv import load_dotenv  # type: ignore

        load_dotenv(env_path)
        return
    except ImportError:
        pass

    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def is_configured(value: str | None) -> bool:
    if not value:
        return False
    lowered = value.lower()
    return not (
        "your_" in lowered
        or "placeholder" in lowered
        or lowered in {"changeme", "xxx", "none"}
    )


def safe_write_json(path: Path, records: list[dict[str, Any]], dry_run: bool) -> None:
    if dry_run:
        print(f"[DRY-RUN] Would write {len(records)} records to {path}")
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(records, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"[OK] Wrote {len(records)} records -> {path}")


# ---------------------------------------------------------------------------
# 1. MoRTH / NCRB Macro Statistics via data.gov.in API
# ---------------------------------------------------------------------------
def fetch_macro_stats(dry_run: bool = False) -> bool:
    api_key = os.getenv("DATA_GOV_API_KEY")
    resource_id = os.getenv("DATA_GOV_RESOURCE_ID")

    if not is_configured(api_key) or not is_configured(resource_id):
        print(
            "[SKIP] Macro Stats: Set DATA_GOV_API_KEY and DATA_GOV_RESOURCE_ID in etl/.env "
            "to overwrite src/data/macroStats.json."
        )
        return False

    url = f"https://api.data.gov.in/resource/{resource_id}"
    params = {
        "api-key": api_key,
        "format": "json",
        "limit": 1000,
    }
    resp = requests.get(url, params=params, timeout=30)
    resp.raise_for_status()
    payload = resp.json()
    raw_records = payload.get("records", [])
    if not raw_records:
        print("[WARN] data.gov.in API returned 0 records; retaining starter macroStats.json.")
        return False

    df = pd.DataFrame(raw_records)
    col_map = {c.lower().strip(): c for c in df.columns}

    def pick(*candidates: str) -> str | None:
        for cand in candidates:
            for norm_col, orig_col in col_map.items():
                if cand in norm_col:
                    return orig_col
        return None

    state_col = pick("state", "ut", "region")
    year_col = pick("year")
    total_col = pick("total_accidents", "total accidents", "accidents", "cases")
    fatal_col = pick("fatal", "killed", "deaths")
    serious_col = pick("grievous", "serious", "major")
    slight_col = pick("minor", "slight", "simple")
    highway_col = pick("highway", "nh_share")

    if not state_col or not total_col or not fatal_col:
        print(
            f"[WARN] Unrecognized data.gov.in schema columns: {list(df.columns)}. "
            "Retaining starter macroStats.json."
        )
        return False

    normalized: list[dict[str, Any]] = []
    for _, row in df.iterrows():
        state = str(row.get(state_col, "")).strip()
        if not state or state.lower() in {"total", "all india", "nan"}:
            continue

        total_acc = int(pd.to_numeric(row.get(total_col), errors="coerce") or 0)
        fatal = int(pd.to_numeric(row.get(fatal_col), errors="coerce") or 0)
        serious = int(
            pd.to_numeric(row.get(serious_col), errors="coerce") or round(total_acc * 0.42)
        )
        slight = int(
            pd.to_numeric(row.get(slight_col), errors="coerce")
            or max(0, total_acc - fatal - serious)
        )
        year_val = int(pd.to_numeric(row.get(year_col), errors="coerce") or 2024)
        highway_pct = float(pd.to_numeric(row.get(highway_col), errors="coerce") or 55.0)

        if total_acc <= 0:
            continue

        normalized.append(
            {
                "year": year_val,
                "state": state,
                "totalAccidents": total_acc,
                "fatal": fatal,
                "serious": serious,
                "slight": slight,
                "highwaySharePct": round(highway_pct, 1),
            }
        )

    if not normalized:
        print("[WARN] No valid normalized macro records produced.")
        return False

    safe_write_json(MACRO_OUT, normalized, dry_run=dry_run)
    return True


# ---------------------------------------------------------------------------
# 2. Incident-Level Crash CSV Cleaning + Synthetic-Uniformity Sanity Check
# ---------------------------------------------------------------------------
def check_uniformity_sanity(df: pd.DataFrame) -> list[str]:
    """
    Flags suspiciously uniform synthetic distributions across hour-of-day,
    severity mix, and spatial coordinates so analysts notice fake/placeholder CSVs.
    """
    warnings: list[str] = []
    n = len(df)
    if n < 24:
        warnings.append(f"Small sample size ({n} rows); statistical distribution checks limited.")
        return warnings

    # 1. Hour-of-day uniformity check via Coefficient of Variation
    hour_counts = df["hour"].value_counts().reindex(range(24), fill_value=0).astype(float)
    mean_h = hour_counts.mean()
    std_h = hour_counts.std(ddof=0)
    cv_hour = std_h / mean_h if mean_h > 0 else 0.0
    if cv_hour < 0.12:
        warnings.append(
            f"Hourly crash distribution is unusually flat (CV={cv_hour:.3f} < 0.12) — "
            "possible synthetic uniform random timestamps."
        )

    # 2. Severity mix check (real-world crashes are strongly skewed: Slight/Serious >> Fatal)
    sev_shares = df["severity"].value_counts(normalize=True)
    if len(sev_shares) == 3 and (sev_shares.max() - sev_shares.min()) < 0.06:
        warnings.append(
            "Severity classes (Fatal/Serious/Slight) are nearly equal (~33% each) — "
            "verify CSV is not uniformly sampled."
        )

    # 3. Spatial grid uniformity check (2D dispersion across 4x4 bounding-box bins)
    lat_bins = pd.qcut(df["lat"], q=4, labels=False, duplicates="drop")
    lon_bins = pd.qcut(df["lon"], q=4, labels=False, duplicates="drop")
    grid_counts = pd.crosstab(lat_bins, lon_bins).values.flatten()
    if len(grid_counts) >= 8:
        g_mean = grid_counts.mean()
        g_cv = grid_counts.std(ddof=0) / g_mean if g_mean > 0 else 0.0
        if g_cv < 0.15:
            warnings.append(
                f"Spatial coordinates appear uniformly gridded (CV={g_cv:.3f} < 0.15) "
                "rather than clustered along road corridors."
            )

    return warnings


def normalize_severity(raw: Any) -> str | None:
    text = str(raw).strip().lower()
    if text in {"1", "fatal", "killed", "death"}:
        return "Fatal"
    if text in {"2", "serious", "grievous", "severe", "injured"}:
        return "Serious"
    if text in {"3", "slight", "minor", "property damage", "pdo"}:
        return "Slight"
    return None


def process_raw_crashes(dry_run: bool = False) -> bool:
    csv_path = Path(os.getenv("RAW_CRASHES_CSV_PATH", str(DEFAULT_CSV_PATH)))
    if not csv_path.is_absolute():
        csv_path = ROOT_DIR / csv_path

    if not csv_path.exists():
        print(
            f"[SKIP] Incident Crashes: {csv_path} not found. Place a UK STATS19 / NYC Open Data "
            "CSV there to overwrite src/data/crashPoints.json."
        )
        return False

    df = pd.read_csv(csv_path, low_memory=False)
    if df.empty:
        print(f"[WARN] {csv_path} is empty.")
        return False

    col_map = {c.lower().strip(): c for c in df.columns}

    def pick(*candidates: str) -> str | None:
        for cand in candidates:
            for norm_col, orig_col in col_map.items():
                if cand == norm_col or cand in norm_col:
                    return orig_col
        return None

    lat_col = pick("latitude", "lat")
    lon_col = pick("longitude", "lon", "lng")
    sev_col = pick("accident_severity", "severity", "casualty_severity")
    time_col = pick("time", "crash_time", "hour")
    date_col = pick("date", "crash_date", "day_of_week")
    weather_col = pick("weather", "weather_conditions")
    light_col = pick("light", "lighting", "light_conditions")
    road_col = pick("road_type", "roadtype", "road_class")
    veh_col = pick("vehicle_type", "vehicletype", "vehicle")
    risk_col = pick("risk_factor", "contributing_factor", "cause")
    id_col = pick("accident_index", "collision_id", "id")

    if not lat_col or not lon_col or not sev_col:
        print(
            f"[WARN] {csv_path} missing required lat/lon/severity columns. Found: {list(df.columns)}"
        )
        return False

    cleaned_rows: list[dict[str, Any]] = []
    for idx, row in df.iterrows():
        lat = pd.to_numeric(row.get(lat_col), errors="coerce")
        lon = pd.to_numeric(row.get(lon_col), errors="coerce")
        if pd.isna(lat) or pd.isna(lon) or not (-90 <= lat <= 90 and -180 <= lon <= 180):
            continue
        if math.isclose(lat, 0.0, abs_tol=1e-4) and math.isclose(lon, 0.0, abs_tol=1e-4):
            continue

        severity = normalize_severity(row.get(sev_col))
        if not severity:
            continue

        # Parse hour 0-23
        hour = 12
        if time_col and pd.notna(row.get(time_col)):
            raw_time = str(row.get(time_col)).strip()
            if ":" in raw_time:
                hour = int(pd.to_numeric(raw_time.split(":")[0], errors="coerce") or 12)
            else:
                hour = int(pd.to_numeric(raw_time, errors="coerce") or 12)
        hour = max(0, min(23, hour))

        # Parse weekend flag
        is_weekend = False
        if date_col and pd.notna(row.get(date_col)):
            dt = pd.to_datetime(row.get(date_col), errors="coerce")
            if pd.notna(dt):
                is_weekend = dt.dayofweek >= 5
            else:
                dow_str = str(row.get(date_col)).lower()
                is_weekend = any(d in dow_str for d in ("sat", "sun", "1", "7"))

        weather = str(row.get(weather_col, "Clear")).strip() if weather_col and pd.notna(row.get(weather_col)) else "Clear"
        lighting = str(row.get(light_col, "Daylight")).strip() if light_col and pd.notna(row.get(light_col)) else (
            "Night - Unlit" if hour >= 19 or hour < 5 else "Daylight"
        )
        road_type = str(row.get(road_col, "National Highway")).strip() if road_col and pd.notna(row.get(road_col)) else "National Highway"
        vehicle_type = str(row.get(veh_col, "Two-Wheeler")).strip() if veh_col and pd.notna(row.get(veh_col)) else "Two-Wheeler"
        risk_factor = str(row.get(risk_col, "Over-Speeding")).strip() if risk_col and pd.notna(row.get(risk_col)) else "Over-Speeding"
        rec_id = str(row.get(id_col)).strip() if id_col and pd.notna(row.get(id_col)) else f"CR-{idx + 1:04d}"

        cleaned_rows.append(
            {
                "id": rec_id,
                "lat": round(float(lat), 5),
                "lon": round(float(lon), 5),
                "severity": severity,
                "hour": hour,
                "isWeekend": bool(is_weekend),
                "weather": weather,
                "lighting": lighting,
                "roadType": road_type,
                "vehicleType": vehicle_type,
                "riskFactor": risk_factor,
            }
        )

    if not cleaned_rows:
        print("[WARN] 0 valid crash records remained after cleaning.")
        return False

    cleaned_df = pd.DataFrame(cleaned_rows)
    sanity_warnings = check_uniformity_sanity(cleaned_df)
    if sanity_warnings:
        print("[SANITY CHECK WARNINGS]")
        for w in sanity_warnings:
            print(f"  - {w}")
    else:
        print(f"[SANITY CHECK PASSED] Distribution across {len(cleaned_rows)} crashes looks non-uniform/realistic.")

    safe_write_json(CRASHES_OUT, cleaned_rows[:2500], dry_run=dry_run)
    return True


# ---------------------------------------------------------------------------
# 3. Elsevier ScienceDirect Countermeasure Studies API
# ---------------------------------------------------------------------------
SEARCH_QUERIES = [
    ("Over-Speeding · Expressway", "highway speed enforcement road fatality accident prevention"),
    ("Helmet/Seatbelt Non-Compliance · Two-Wheeler", "motorcycle helmet two-wheeler road safety countermeasure"),
    ("Unlit Corridor · Night - Unlit", "street lighting nighttime pedestrian road safety countermeasure"),
    ("Wet Pavement Skidding · Rain", "wet pavement skid resistance road accident safety"),
    ("Low-Visibility Fog · Heavy Truck", "fog visibility highway traffic safety warning"),
    ("Junction Conflict · Urban Arterial", "urban intersection roundabout signal road safety"),
]


def fetch_sciencedirect_papers(dry_run: bool = False) -> bool:
    api_key = os.getenv("SCIENCEDIRECT_API_KEY")
    if not is_configured(api_key):
        print(
            "[SKIP] ScienceDirect Papers: Set SCIENCEDIRECT_API_KEY in etl/.env "
            "to overwrite src/data/scienceDirectPapers.json."
        )
        return False

    headers = {
        "X-ELS-APIKey": api_key or "",
        "Accept": "application/json",
        "Content-Type": "application/json",
    }
    endpoint = "https://api.elsevier.com/content/search/sciencedirect"

    papers: list[dict[str, Any]] = []
    seen_titles: set[str] = set()
    counter = 1

    for risk_tag, query_text in SEARCH_QUERIES:
        resp = requests.put(
            endpoint,
            headers=headers,
            json={"qs": query_text, "display": {"offset": 0, "show": 6}},
            timeout=30,
        )
        resp.raise_for_status()
        results = resp.json().get("results", [])

        for item in results:
            title = str(item.get("title", "")).strip()
            if not title or title.lower() in seen_titles:
                continue
            seen_titles.add(title.lower())

            authors_list = item.get("authors", [])
            if isinstance(authors_list, list):
                authors = ", ".join(
                    str(a.get("name", "")).strip() for a in authors_list[:3] if isinstance(a, dict)
                ) or "ScienceDirect Contributors"
            else:
                authors = str(authors_list or "ScienceDirect Contributors")

            pub_date = str(item.get("publicationDate", "2024"))
            year = int(pub_date[:4]) if pub_date[:4].isdigit() else 2024
            journal = str(item.get("sourceTitle", "Accident Analysis & Prevention")).strip()
            doi = str(item.get("doi", "")).strip()
            uri = str(item.get("uri", "")).strip()
            url = f"https://doi.org/{doi}" if doi else (uri or "https://www.sciencedirect.com/")

            papers.append(
                {
                    "id": f"SD-{counter:03d}",
                    "title": title,
                    "authors": authors,
                    "year": year,
                    "journal": journal,
                    "riskFactorTag": risk_tag,
                    "keyIntervention": f"Evidence-based countermeasure indexed for {risk_tag} ({journal}, {year}).",
                    "url": url,
                }
            )
            counter += 1

    if not papers:
        print("[WARN] ScienceDirect API returned 0 papers; retaining starter scienceDirectPapers.json.")
        return False

    safe_write_json(PAPERS_OUT, papers, dry_run=dry_run)
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description="Road Safety Dashboard Real-Data ETL")
    parser.add_argument("--all", action="store_true", help="Run all three ETL pipelines")
    parser.add_argument("--macro", action="store_true", help="Fetch MoRTH/NCRB macroStats.json")
    parser.add_argument("--crashes", action="store_true", help="Clean raw_crashes.csv -> crashPoints.json")
    parser.add_argument("--papers", action="store_true", help="Fetch ScienceDirect papers")
    parser.add_argument("--dry-run", action="store_true", help="Validate without overwriting JSONs")
    args = parser.parse_args()

    load_env_file(ETL_DIR / ".env")

    run_all = args.all or not (args.macro or args.crashes or args.papers)
    if run_all or args.macro:
        fetch_macro_stats(dry_run=args.dry_run)
    if run_all or args.crashes:
        process_raw_crashes(dry_run=args.dry_run)
    if run_all or args.papers:
        fetch_sciencedirect_papers(dry_run=args.dry_run)

    return 0


if __name__ == "__main__":
    sys.exit(main())
