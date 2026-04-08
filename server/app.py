#!/usr/bin/env python3
"""
THE FINE PRINT — API Server
============================
FastAPI server serving pivoted data from Parquet files via DuckDB.

Endpoints:
  GET /                  → serves index.html
  GET /api/variables     → variable registry + country metadata
  GET /api/data          → pivoted indicator data (rows = country+year)
  GET /api/events        → constitutional events for chart annotations

Usage:
  cd server && python3 app.py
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

app = FastAPI(title="The Fine Print API", version="2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ═══════════════════════════════════════════════════════════
# METADATA (loaded once at startup)
# ═══════════════════════════════════════════════════════════

_registry = []
_countries = {}
_indicator_dataset = {}  # indicator_id -> "wb" or "vdem"


def _load_metadata():
    global _registry, _countries, _indicator_dataset

    registry_path = DATA_DIR / "variable_registry.json"
    if registry_path.exists():
        with open(registry_path) as f:
            _registry = json.load(f)
        _indicator_dataset = {v["id"]: v["dataset"] for v in _registry}

    countries_path = DATA_DIR / "countries.json"
    if countries_path.exists():
        with open(countries_path) as f:
            _countries = json.load(f)


_load_metadata()


def _get_db():
    """Create a DuckDB connection with parquet views."""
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
    return con


# ═══════════════════════════════════════════════════════════
# API ENDPOINTS
# ═══════════════════════════════════════════════════════════

@app.get("/api/variables")
def get_variables():
    """Return variable registry + country metadata. Called once on page load."""
    return {
        "variables": _registry,
        "countries": _countries,
    }


@app.get("/api/data")
def get_data(
    indicators: str = Query(..., description="Comma-separated indicator IDs"),
    countries: str = Query(..., description="Comma-separated ISO3 codes"),
    year_min: int = Query(1960),
    year_max: int = Query(2025),
):
    """Fetch indicator data, pivoted: each row = (iso3, year, ind1, ind2, ...).

    This is the shape D3 needs for charting.
    """
    ind_list = [i.strip() for i in indicators.split(",") if i.strip()]
    country_list = [c.strip() for c in countries.split(",") if c.strip()]

    if not ind_list or not country_list:
        return {"data": [], "indicators": ind_list, "countries": country_list}

    con = _get_db()

    # Split indicators by source dataset
    wb_inds = [i for i in ind_list if _indicator_dataset.get(i) == "wb"]
    vdem_inds = [i for i in ind_list if _indicator_dataset.get(i) == "vdem"]

    # Build parameterized UNION query
    country_ph = ",".join(f"'{c}'" for c in country_list)
    parts = []

    if wb_inds:
        ind_ph = ",".join(f"'{i}'" for i in wb_inds)
        parts.append(
            f"SELECT iso3, year, indicator, value FROM wb "
            f"WHERE indicator IN ({ind_ph}) AND iso3 IN ({country_ph}) "
            f"AND year BETWEEN {year_min} AND {year_max}"
        )

    if vdem_inds:
        ind_ph = ",".join(f"'{i}'" for i in vdem_inds)
        parts.append(
            f"SELECT iso3, year, indicator, value FROM vdem "
            f"WHERE indicator IN ({ind_ph}) AND iso3 IN ({country_ph}) "
            f"AND year BETWEEN {year_min} AND {year_max}"
        )

    if not parts:
        con.close()
        return {"data": [], "indicators": ind_list, "countries": country_list}

    union_sql = " UNION ALL ".join(parts)

    # Pivot: GROUP BY iso3, year with CASE WHEN per indicator
    case_clauses = ", ".join(
        f"MAX(CASE WHEN indicator = '{ind}' THEN value END) AS \"{ind}\""
        for ind in ind_list
    )

    pivot_sql = f"""
        SELECT iso3, year, {case_clauses}
        FROM ({union_sql})
        GROUP BY iso3, year
        ORDER BY iso3, year
    """

    try:
        result = con.execute(pivot_sql).fetchall()
        columns = ["iso3", "year"] + ind_list
        data = [dict(zip(columns, row)) for row in result]
    except Exception as e:
        print(f"Query error: {e}")
        data = []
    finally:
        con.close()

    return {"data": data, "indicators": ind_list, "countries": country_list}


@app.get("/api/events")
def get_events(
    countries: str = Query(..., description="Comma-separated ISO3 codes"),
    year_min: int = Query(1700),
    year_max: int = Query(2025),
):
    """Get constitutional events (amendments, new constitutions, etc.) for annotation overlay."""
    country_list = [c.strip() for c in countries.split(",") if c.strip()]
    if not country_list:
        return {"events": []}

    country_ph = ",".join(f"'{c}'" for c in country_list)

    con = _get_db()
    try:
        rows = con.execute(f"""
            SELECT iso3, year, country_name, event_type
            FROM ccp_chron
            WHERE iso3 IN ({country_ph}) AND year BETWEEN {year_min} AND {year_max}
            ORDER BY year
        """).fetchall()
        events = [
            {"iso3": r[0], "year": r[1], "country_name": r[2], "event_type": r[3]}
            for r in rows
        ]
    except Exception as e:
        print(f"Events query error: {e}")
        events = []
    finally:
        con.close()

    return {"events": events}


# ═══════════════════════════════════════════════════════════
# STATIC FILE SERVING
# ═══════════════════════════════════════════════════════════

@app.get("/")
def serve_frontend():
    html_path = BASE_DIR / "index.html"
    if html_path.exists():
        return FileResponse(html_path)
    return {"error": "index.html not found"}


if (BASE_DIR / "data").exists():
    app.mount("/data", StaticFiles(directory=str(BASE_DIR / "data")), name="data")


if __name__ == "__main__":
    import uvicorn
    print("\n" + "=" * 50)
    print("THE FINE PRINT")
    print("Starting server at http://localhost:8000")
    print("=" * 50 + "\n")
    uvicorn.run(app, host="0.0.0.0", port=8000)
