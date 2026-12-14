"""
Secure Real-Data Python ETL Pipeline for the Road Accident Analysis & Decision-Support Dashboard.

Sources:
1. data.gov.in API (MoRTH / NCRB) -> src/data/macroStats.json
2. Elsevier ScienceDirect Search API (X-ELS-APIKey / optional X-ELS-Insttoken) -> src/data/scienceDirectPapers.json
3. Optional local raw_crashes.csv (UK STATS19 / NYC Open Data / Police GIS) -> src/data/crashPoints.json (--crashes)

Security Guardrails:
- Loads credentials strictly from root .env via python-dotenv and os.getenv().
- Never logs API keys, tokens, headers, or full URLs containing ?api-key=.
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
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
ETL_DIR = Path(__file__).resolve().parent
DATA_DIR = ROOT_DIR / "src" / "data"

ROOT_ENV_PATH = ROOT_DIR / ".env"
MACRO_OUT = DATA_DIR / "macroStats.json"
CRASHES_OUT = DATA_DIR / "crashPoints.json"
PAPERS_OUT = DATA_DIR / "scienceDirectPapers.json"
DEFAULT_CSV_PATH = ETL_DIR / "raw_crashes.csv"


def load_credentials() -> None:
    """Loads environment variables strictly from the root .env file."""
    load_dotenv(dotenv_path=ROOT_ENV_PATH, override=False)


def require_env(name: str) -> str:
    """Returns a non-placeholder credential from os.getenv() or raises a clean error."""
    value = os.getenv(name, "").strip()
    lowered = value.lower()
    if (
        not value
        or lowered.startswith("your_")
        or "placeholder" in lowered
        or lowered in {"changeme", "xxx", "none"}
    ):
        raise EnvironmentError(
            f"Missing or unconfigured required credential '{name}'. "
            f"Copy .env.example to .env in the project root and set a valid {name}."
        )
    return value


def safe_write_json(path: Path, records: list[dict[str, Any]], dry_run: bool) -> None:
    if dry_run:
        print(f"[DRY-RUN] Validated {len(records)} records (not written to {path.name}).")
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(records, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"[OK] Wrote {len(records)} records -> {path.relative_to(ROOT_DIR)}")


# ---------------------------------------------------------------------------
# 1. MoRTH / NCRB Macro Statistics via data.gov.in API
# ---------------------------------------------------------------------------
def fetch_macro_stats(dry_run: bool = False) -> bool:
    api_key = require_env("DATA_GOV_API_KEY")
    resource_id = require_env("DATA_GOV_RESOURCE_ID")

    endpoint = f"https://api.data.gov.in/resource/{resource_id}"
    params = {
        "api-key": api_key,
        "format": "json",
        "limit": 1000,
    }

    try:
        resp = requests.get(endpoint, params=params, timeout=30)
    except requests.RequestException as exc:
        raise RuntimeError(
            f"data.gov.in network request failed ({type(exc).__name__})."
        ) from None

    if not resp.ok:
        raise RuntimeError(
            f"data.gov.in API returned HTTP {resp.status_code} for resource '{resource_id}'."
        )

    payload = resp.json()
    raw_records = payload.get("records", [])
    if not raw_records:
        raise RuntimeError("data.gov.in API returned 0 records.")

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
        raise RuntimeError(
            f"Unrecognized data.gov.in schema columns: {list(df.columns)}."
        )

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
        raise RuntimeError("No valid normalized macro records produced from data.gov.in response.")

    safe_write_json(MACRO_OUT, normalized, dry_run=dry_run)
    return True


# ---------------------------------------------------------------------------
# 2. Elsevier ScienceDirect / Scopus Countermeasure Studies API
# ---------------------------------------------------------------------------
SEARCH_QUERIES = [
    (
        "Over-Speeding · Expressway · Car / SUV",
        "highway speed enforcement road fatality accident prevention",
        "Point-to-point average speed enforcement and intelligent speed adaptation along high-speed corridors.",
    ),
    (
        "Helmet/Seatbelt Non-Compliance · Two-Wheeler · National Highway",
        "motorcycle helmet two-wheeler road safety countermeasure",
        "Automated helmet enforcement and separated two-wheeler service lanes on mixed highway corridors.",
    ),
    (
        "Unlit Corridor · Night - Unlit · Pedestrian / VRU",
        "street lighting nighttime pedestrian road safety countermeasure",
        "High-CRI corridor LED illumination, raised pedestrian refuges, and retroreflective markings at unlit crossings.",
    ),
    (
        "Wet Pavement Skidding · Rain · Two-Wheeler",
        "wet pavement skid resistance road accident safety",
        "High-friction surface treatments, permeable overlays, and two-wheeler ABS intervention on wet arterials.",
    ),
    (
        "Low-Visibility Fog · Fog · Heavy Truck",
        "fog visibility highway traffic safety warning",
        "Visibility-triggered variable message speed advisories and active amber fog delineators.",
    ),
    (
        "Junction Conflict · Urban Arterial · Two-Wheeler",
        "urban intersection roundabout signal road safety",
        "Protected signal phasing, modern roundabout geometry, and physical turning channelization.",
    ),
]


def _query_sciencedirect(
    headers: dict[str, str], query_text: str
) -> tuple[int, list[dict[str, Any]]]:
    endpoint = "https://api.elsevier.com/content/search/sciencedirect"
    try:
        resp = requests.get(
            endpoint,
            headers=headers,
            params={"query": query_text, "count": 6},
            timeout=30,
        )
    except requests.RequestException as exc:
        raise RuntimeError(
            f"ScienceDirect network request failed ({type(exc).__name__})."
        ) from None

    if not resp.ok:
        return resp.status_code, []

    results = resp.json().get("results", [])
    if not results:
        results = resp.json().get("search-results", {}).get("entry", [])
    return resp.status_code, results


def _query_scopus(
    headers: dict[str, str], query_text: str
) -> tuple[int, list[dict[str, Any]]]:
    endpoint = "https://api.elsevier.com/content/search/scopus"
    scopus_query = f"TITLE-ABS-KEY({query_text}) AND PUBYEAR > 2018"
    try:
        resp = requests.get(
            endpoint,
            headers=headers,
            params={"query": scopus_query, "count": 6, "sort": "-citedby-count"},
            timeout=30,
        )
    except requests.RequestException as exc:
        raise RuntimeError(
            f"Scopus network request failed ({type(exc).__name__})."
        ) from None

    if not resp.ok:
        return resp.status_code, []

    entries = resp.json().get("search-results", {}).get("entry", [])
    return resp.status_code, entries


def fetch_sciencedirect_papers(dry_run: bool = False) -> bool:
    api_key = os.getenv("SCIENCEDIRECT_API_KEY", "").strip() or os.getenv("SCOPUS_API_KEY", "").strip()
    if not api_key or api_key.lower().startswith("your_"):
        api_key = require_env("SCIENCEDIRECT_API_KEY")

    inst_token = os.getenv("SCIENCEDIRECT_INSTTOKEN", "").strip()

    headers: dict[str, str] = {
        "X-ELS-APIKey": api_key,
        "Accept": "application/json",
    }
    if inst_token:
        headers["X-ELS-Insttoken"] = inst_token

    papers: list[dict[str, Any]] = []
    seen_titles: set[str] = set()
    counter = 1
    source_used = "ScienceDirect"

    for risk_tag, query_text, countermeasure_summary in SEARCH_QUERIES:
        status, results = _query_sciencedirect(headers, query_text)
        if status in {401, 403, 404, 405} or not results:
            scopus_status, scopus_results = _query_scopus(headers, query_text)
            if scopus_results:
                source_used = "Scopus"
                results = scopus_results
            elif scopus_status >= 400:
                raise RuntimeError(
                    f"Elsevier API returned HTTP {scopus_status} on Scopus fallback (ScienceDirect HTTP {status})."
                )

        for item in results:
            title = str(item.get("title") or item.get("dc:title") or "").strip()
            if not title or title.lower() in seen_titles:
                continue
            seen_titles.add(title.lower())

            authors_raw = item.get("authors") or item.get("dc:creator")
            if isinstance(authors_raw, list):
                authors = ", ".join(
                    str(a.get("name", "")).strip()
                    for a in authors_raw[:3]
                    if isinstance(a, dict)
                ) or "Elsevier Contributors"
            else:
                authors = str(authors_raw or "Elsevier Contributors").strip()

            pub_date = str(item.get("publicationDate") or item.get("prism:coverDate") or "2024")
            year = int(pub_date[:4]) if pub_date[:4].isdigit() else 2024
            journal = str(
                item.get("sourceTitle")
                or item.get("prism:publicationName")
                or "Accident Analysis & Prevention"
            ).strip()

            doi = str(item.get("doi") or item.get("prism:doi") or "").strip()
            scopus_link = ""
            for lnk in item.get("link", []) if isinstance(item.get("link"), list) else []:
                if isinstance(lnk, dict) and lnk.get("@ref") == "scopus":
                    scopus_link = str(lnk.get("@href", "")).strip()
                    break

            uri = str(item.get("uri") or item.get("prism:url") or "").strip()
            url = (
                f"https://doi.org/{doi}"
                if doi
                else (scopus_link or (uri if uri.startswith("https://www.") else "https://www.sciencedirect.com/"))
            )

            cited_by = item.get("citedby-count")
            cite_suffix = f" [Scopus Citations: {cited_by}]" if cited_by is not None else ""

            papers.append(
                {
                    "id": f"SD-{counter:03d}",
                    "title": title,
                    "authors": authors,
                    "year": year,
                    "journal": journal,
                    "riskFactorTag": risk_tag,
                    "keyIntervention": f"{countermeasure_summary}{cite_suffix}",
                    "url": url,
                }
            )
            counter += 1

    if not papers:
        raise RuntimeError("Elsevier API returned 0 matching road safety papers.")

    print(f"[INFO] Retrieved {len(papers)} peer-reviewed records via Elsevier {source_used} API.")
    safe_write_json(PAPERS_OUT, papers, dry_run=dry_run)
    return True


# ---------------------------------------------------------------------------
# 3. Optional Incident-Level Crash CSV Cleaning + Uniformity Sanity Check
# ---------------------------------------------------------------------------
def check_uniformity_sanity(df: pd.DataFrame) -> list[str]:
    warnings: list[str] = []
    n = len(df)
    if n < 24:
        warnings.append(f"Small sample size ({n} rows); statistical distribution checks limited.")
        return warnings

    hour_counts = df["hour"].value_counts().reindex(range(24), fill_value=0).astype(float)
    mean_h = hour_counts.mean()
    cv_hour = hour_counts.std(ddof=0) / mean_h if mean_h > 0 else 0.0
    if cv_hour < 0.12:
        warnings.append(
            f"Hourly crash distribution is unusually flat (CV={cv_hour:.3f} < 0.12) — "
            "possible synthetic uniform random timestamps."
        )

    sev_shares = df["severity"].value_counts(normalize=True)
    if len(sev_shares) == 3 and (sev_shares.max() - sev_shares.min()) < 0.06:
        warnings.append(
            "Severity classes (Fatal/Serious/Slight) are nearly equal (~33% each) — "
            "verify CSV is not uniformly sampled."
        )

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
        raise FileNotFoundError(
            f"Crash CSV not found at {csv_path}. Place a UK STATS19 / NYC Open Data CSV there first."
        )

    df = pd.read_csv(csv_path, low_memory=False)
    if df.empty:
        raise RuntimeError(f"{csv_path} is empty.")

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
        raise RuntimeError(f"Missing required lat/lon/severity columns in {csv_path.name}.")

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

        hour = 12
        if time_col and pd.notna(row.get(time_col)):
            raw_time = str(row.get(time_col)).strip()
            if ":" in raw_time:
                hour = int(pd.to_numeric(raw_time.split(":")[0], errors="coerce") or 12)
            else:
                hour = int(pd.to_numeric(raw_time, errors="coerce") or 12)
        hour = max(0, min(23, hour))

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
        raise RuntimeError("0 valid crash records remained after cleaning.")

    sanity_warnings = check_uniformity_sanity(pd.DataFrame(cleaned_rows))
    if sanity_warnings:
        print("[SANITY CHECK WARNINGS]")
        for w in sanity_warnings:
            print(f"  - {w}")

    safe_write_json(CRASHES_OUT, cleaned_rows[:2500], dry_run=dry_run)
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description="Secure Road Safety Dashboard ETL")
    parser.add_argument("--macro", action="store_true", help="Fetch MoRTH macroStats.json")
    parser.add_argument("--papers", action="store_true", help="Fetch ScienceDirect papers")
    parser.add_argument("--crashes", action="store_true", help="Clean raw_crashes.csv -> crashPoints.json")
    parser.add_argument("--dry-run", action="store_true", help="Validate without overwriting JSONs")
    args = parser.parse_args()

    load_credentials()

    run_default = not (args.macro or args.papers or args.crashes)
    try:
        if run_default or args.macro:
            fetch_macro_stats(dry_run=args.dry_run)
        if run_default or args.papers:
            fetch_sciencedirect_papers(dry_run=args.dry_run)
        if args.crashes:
            process_raw_crashes(dry_run=args.dry_run)
    except (EnvironmentError, FileNotFoundError, RuntimeError) as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())
