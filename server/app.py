#!/usr/bin/env python3
"""
THE RATIONAL BASIS REVIEW — API Server
========================================
Lightweight FastAPI server that serves data from Parquet files via DuckDB.

Usage:
  cd server
  python3 -m uvicorn app:app --reload --port 8000

Or simply:
  python3 app.py
"""

import json
from pathlib import Path
from typing import Optional

import duckdb
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"

app = FastAPI(title="The Rational Basis Review API", version="1.0")

# Allow the HTML frontend to call the API from file:// or localhost
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db():
    """Get a DuckDB connection with all Parquet files registered."""
    con = duckdb.connect()

    wb_path = DATA_DIR / "wb_data.parquet"
    if wb_path.exists():
        con.execute(f"CREATE VIEW wb AS SELECT * FROM read_parquet('{wb_path}')")

    vdem_path = DATA_DIR / "vdem_data.parquet"
    if vdem_path.exists():
        con.execute(f"CREATE VIEW vdem AS SELECT * FROM read_parquet('{vdem_path}')")

    chron_path = DATA_DIR / "ccp_chronology.parquet"
    if chron_path.exists():
        con.execute(f"CREATE VIEW ccp_chron AS SELECT * FROM read_parquet('{chron_path}')")

    char_path = DATA_DIR / "ccp_characteristics.parquet"
    if char_path.exists():
        con.execute(f"CREATE VIEW ccp_char AS SELECT * FROM read_parquet('{char_path}')")

    return con


# ── Search Index (loaded once) ──
_search_index = None
def get_search_index():
    global _search_index
    if _search_index is None:
        idx_path = DATA_DIR / "search_index.json"
        if idx_path.exists():
            with open(idx_path) as f:
                _search_index = json.load(f)
        else:
            _search_index = []
    return _search_index


_country_meta = None
def get_country_meta():
    global _country_meta
    if _country_meta is None:
        meta_path = DATA_DIR / "countries.json"
        if meta_path.exists():
            with open(meta_path) as f:
                _country_meta = json.load(f)
        else:
            _country_meta = {}
    return _country_meta


# ═══════════════════════════════════════════════════════════
# API ENDPOINTS
# ═══════════════════════════════════════════════════════════

@app.get("/api/search")
def search_variables(q: str = Query(..., min_length=1), limit: int = 50):
    """Search across all variables from all datasets."""
    index = get_search_index()
    q_lower = q.lower()
    terms = q_lower.split()

    results = []
    for var in index:
        searchable = f"{var['name']} {var['category']} {var['source']} {var['id']}".lower()
        # Score: how many terms match
        score = sum(1 for t in terms if t in searchable)
        if score > 0:
            results.append({**var, "_score": score})

    results.sort(key=lambda x: (-x["_score"], x["name"]))
    # Remove internal score
    for r in results:
        del r["_score"]

    return {"results": results[:limit], "total": len(results)}


@app.get("/api/countries")
def list_countries():
    """List all known countries with metadata."""
    return get_country_meta()


@app.get("/api/data")
def get_data(
    indicators: str = Query(..., description="Comma-separated indicator IDs"),
    countries: Optional[str] = Query(None, description="Comma-separated ISO3 codes (all if omitted)"),
    year_min: int = Query(1960, description="Start year"),
    year_max: int = Query(2025, description="End year"),
):
    """Fetch data for specified indicators and countries.

    Returns data in long format: [{iso3, year, indicator, value}, ...]
    """
    ind_list = [i.strip() for i in indicators.split(",") if i.strip()]
    country_list = [c.strip() for c in countries.split(",") if c.strip()] if countries else None

    con = get_db()
    all_results = []

    # Determine which dataset each indicator belongs to
    index = get_search_index()
    ind_datasets = {}
    for var in index:
        if var["id"] in ind_list:
            ind_datasets[var["id"]] = var["dataset"]

    # Query World Bank
    wb_inds = [i for i in ind_list if ind_datasets.get(i) == "wb"]
    if wb_inds:
        try:
            placeholders = ",".join(f"'{i}'" for i in wb_inds)
            country_filter = ""
            if country_list:
                country_filter = " AND iso3 IN (" + ",".join(f"'{c}'" for c in country_list) + ")"

            rows = con.execute(f"""
                SELECT iso3, year, indicator, value FROM wb
                WHERE indicator IN ({placeholders})
                AND year BETWEEN {year_min} AND {year_max}
                {country_filter}
                ORDER BY iso3, year
            """).fetchall()
            all_results.extend([{"iso3": r[0], "year": r[1], "indicator": r[2], "value": r[3]} for r in rows])
        except Exception as e:
            print(f"WB query error: {e}")

    # Query V-Dem
    vdem_inds = [i for i in ind_list if ind_datasets.get(i) == "vdem"]
    if vdem_inds:
        try:
            placeholders = ",".join(f"'{i}'" for i in vdem_inds)
            country_filter = ""
            if country_list:
                country_filter = " AND iso3 IN (" + ",".join(f"'{c}'" for c in country_list) + ")"

            rows = con.execute(f"""
                SELECT iso3, year, indicator, value FROM vdem
                WHERE indicator IN ({placeholders})
                AND year BETWEEN {year_min} AND {year_max}
                {country_filter}
                ORDER BY iso3, year
            """).fetchall()
            all_results.extend([{"iso3": r[0], "year": r[1], "indicator": r[2], "value": r[3]} for r in rows])
        except Exception as e:
            print(f"V-Dem query error: {e}")

    # Query CCP characteristics (these are in wide format, need special handling)
    ccp_inds = [i for i in ind_list if ind_datasets.get(i) == "ccp_char"]
    if ccp_inds:
        try:
            cols = ", ".join(ccp_inds)
            country_filter = ""
            if country_list:
                # CCP uses COW codes — we need reverse lookup
                # For now, filter by country name or skip
                pass

            rows = con.execute(f"""
                SELECT cowcode, country, year, {cols} FROM ccp_char
                WHERE year BETWEEN {year_min} AND {year_max}
            """).fetchall()

            # Need to map COW to ISO3 and unpivot
            from build_data import COW_TO_ISO3
            for row in rows:
                cow = int(row[0]) if row[0] else None
                iso3 = COW_TO_ISO3.get(cow)
                if not iso3:
                    continue
                if country_list and iso3 not in country_list:
                    continue
                year = int(row[2]) if row[2] else None
                if not year:
                    continue
                for j, ind in enumerate(ccp_inds):
                    val = row[3 + j]
                    if val is not None:
                        try:
                            all_results.append({"iso3": iso3, "year": year, "indicator": ind, "value": float(val)})
                        except (ValueError, TypeError):
                            pass
        except Exception as e:
            print(f"CCP query error: {e}")

    con.close()
    return {"data": all_results, "count": len(all_results)}


@app.get("/api/amendments")
def get_amendments(
    countries: Optional[str] = Query(None, description="Comma-separated ISO3 codes"),
    year_min: int = Query(1700, description="Start year"),
    year_max: int = Query(2025, description="End year"),
):
    """Get constitutional events (amendments, new constitutions, etc.)."""
    con = get_db()
    try:
        country_filter = ""
        if countries:
            country_list = [c.strip() for c in countries.split(",")]
            country_filter = " AND iso3 IN (" + ",".join(f"'{c}'" for c in country_list) + ")"

        rows = con.execute(f"""
            SELECT iso3, year, country_name, event_type, event_id, system_id
            FROM ccp_chron
            WHERE year BETWEEN {year_min} AND {year_max}
            {country_filter}
            ORDER BY iso3, year
        """).fetchall()

        results = [{"iso3": r[0], "year": r[1], "country_name": r[2], "event_type": r[3], "event_id": r[4], "system_id": r[5]} for r in rows]
    except Exception as e:
        print(f"Amendments query error: {e}")
        results = []
    finally:
        con.close()

    return {"amendments": results, "count": len(results)}


@app.get("/api/stats")
def get_stats():
    """Get dataset statistics."""
    con = get_db()
    stats = {}

    try:
        stats["wb"] = {"rows": con.execute("SELECT COUNT(*) FROM wb").fetchone()[0]}
    except:
        stats["wb"] = {"rows": 0}
    try:
        stats["vdem"] = {"rows": con.execute("SELECT COUNT(*) FROM vdem").fetchone()[0]}
    except:
        stats["vdem"] = {"rows": 0}
    try:
        stats["ccp_chron"] = {"rows": con.execute("SELECT COUNT(*) FROM ccp_chron").fetchone()[0]}
    except:
        stats["ccp_chron"] = {"rows": 0}
    try:
        stats["ccp_char"] = {"rows": con.execute("SELECT COUNT(*) FROM ccp_char").fetchone()[0]}
    except:
        stats["ccp_char"] = {"rows": 0}

    stats["search_index"] = {"variables": len(get_search_index())}

    con.close()
    return stats


# ── Serve the frontend ──
@app.get("/")
def serve_frontend():
    """Serve the main HTML dashboard."""
    html_path = BASE_DIR / "index.html"
    if html_path.exists():
        return FileResponse(html_path)
    return {"error": "index.html not found"}


# Serve static files (data directory for direct access if needed)
if (BASE_DIR / "data").exists():
    app.mount("/data", StaticFiles(directory=str(BASE_DIR / "data")), name="data")


if __name__ == "__main__":
    import uvicorn
    print("\n" + "=" * 50)
    print("THE RATIONAL BASIS REVIEW")
    print("Starting server at http://localhost:8000")
    print("=" * 50 + "\n")
    uvicorn.run(app, host="0.0.0.0", port=8000)
