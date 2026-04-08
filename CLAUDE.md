# The Rational Basis Review

Constitutional & Economic Data Explorer — a locally-hosted webapp for cross-referencing
economic indicators, democracy metrics, and constitutional history across countries.

## Architecture

```
The Fine Print/
├── index.html                  # Main frontend (vanilla JS + D3.js, served by FastAPI)
├── rational-basis-review.jsx   # Original React/Recharts version (NOT currently used)
├── start.command               # macOS double-click launcher (installs deps, starts server)
│
├── server/
│   ├── app.py                  # FastAPI server — serves frontend + JSON API on port 8000
│   └── build_data.py           # Data pipeline — fetches/processes all datasets into Parquet
│
├── data/                       # Generated artifacts (Parquet + JSON, built by build_data.py)
│   ├── wb_data.parquet         # World Bank indicators (~25 economic metrics)
│   ├── vdem_data.parquet       # V-Dem democracy/governance indices (~20 key variables)
│   ├── ccp_chronology.parquet  # CCP constitutional events (amendments, new constitutions)
│   ├── ccp_characteristics.parquet  # CCP constitutional features (500+ columns)
│   ├── search_index.json       # Unified variable search index across all datasets
│   ├── countries.json          # Country metadata (name, region, ISO3)
│   ├── vdem_columns.json       # V-Dem column index for search
│   └── ccp_columns.json        # CCP column index for search
│
├── Databases/                  # Raw source data (large, gitignored)
│   ├── V-Dem-CY-FullOthers-v16_csv/   # V-Dem Country-Year dataset
│   ├── V-Dem-Coder-Level-v16_csv/      # V-Dem Coder-Level dataset
│   ├── Constitutional Chronology - Comparitive Constitutions/   # CCP chronology v6
│   └── Constitutional Characteristics - Comparitive Constitutions/  # CCP characteristics v5
│
└── Chart Examples/             # Reference screenshots for chart styling
    └── Economist Charts.png    # Target aesthetic (Economist-style charts)
```

## Tech Stack

- **Backend:** Python 3, FastAPI, DuckDB (in-memory queries on Parquet), uvicorn
- **Data pipeline:** wbgapi (World Bank API), pyarrow, duckdb, csv
- **Frontend:** Vanilla JavaScript, D3.js v7 (no build step, no bundler)
- **Data format:** Apache Parquet (columnar, efficient for analytical queries)

## Data Sources

| Dataset | Source | Key Variables | Format in DB |
|---------|--------|---------------|--------------|
| World Bank | wbgapi API | GDP, Gini, trade, fiscal, social (~25) | Long format: iso3, year, indicator, value |
| V-Dem v16 | CSV download | Democracy indices, rule of law, corruption (~20 key) | Long format: iso3, year, indicator, value |
| CCP Chronology v6 | CSV | Constitutional events (amendments, new constitutions) | iso3, year, event_type, event_id |
| CCP Characteristics v5 | CSV | 500+ constitutional features | Wide format (one column per feature) |

All country codes harmonized to ISO3. CCP uses COW codes mapped via `COW_TO_ISO3` in build_data.py.

## API Endpoints

| Endpoint | Purpose |
|----------|---------|
| `GET /` | Serves index.html |
| `GET /api/search?q=` | Search variables across all datasets |
| `GET /api/data?indicators=&countries=&year_min=&year_max=` | Fetch indicator data |
| `GET /api/amendments?countries=&year_min=&year_max=` | Constitutional events |
| `GET /api/countries` | Country metadata |
| `GET /api/stats` | Dataset row counts |

## Frontend Tabs

1. **Chart Explorer** — Line/area/bar charts for selected variables x countries
2. **Cross-Plot** — Scatter plot (variable X vs Y at a chosen year)
3. **Democracy Heatmap** — Heatmap of democracy scores across countries
4. **Constitutional Timeline** — Country-level amendment/constitution history
5. **Constitutional Texts** — Preambles and key constitutional articles

## Themes

Three visual themes matching publication styles:
- **Economist** (default) — white bg, red accent, serif fonts
- **Financial Times** — cream bg, teal accent
- **Bloomberg** — dark bg, orange accent, sans-serif

## Running Locally

```bash
# Option 1: Double-click start.command in Finder

# Option 2: Manual
cd server
python3 -m pip install duckdb fastapi uvicorn pyarrow wbgapi
python3 app.py
# Open http://localhost:8000
```

## Rebuilding Data

```bash
cd server
python3 build_data.py            # Full rebuild (fetches World Bank data)
python3 build_data.py --skip-wb  # Skip World Bank fetch, use cached parquet
```

## Known Issues

- Frontend currently uses synthetic data generator (`generateCountryData()`) as fallback
  rather than calling the API endpoints — needs to be wired up
- Chart X-axis tick labels render without spacing (numbers concatenated)
- The JSX file is a parallel React implementation that is not integrated
