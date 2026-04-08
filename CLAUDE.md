# The Fine Print

Global Legal & Economic Analysis — a locally-hosted webapp for cross-referencing
economic indicators, democracy metrics, and constitutional history across countries.
Publication-quality data visualization inspired by the Financial Times and The Economist.

## Architecture

```
The Fine Print/
├── index.html                  # Main frontend (vanilla JS + D3.js + Tailwind, served by FastAPI)
├── start.command               # macOS double-click launcher (installs deps, starts server)
│
├── server/
│   ├── app.py                  # FastAPI server — 3 API endpoints + static serving on port 8000
│   └── build_data.py           # Data pipeline — fetches WB via API, processes V-Dem/CCP CSVs → Parquet
│
├── data/                       # Generated artifacts (Parquet + JSON, built by build_data.py)
│   ├── wb_data.parquet         # World Bank indicators (~25 economic metrics, long format)
│   ├── vdem_data.parquet       # V-Dem democracy/governance indices (~20 key variables, long format)
│   ├── ccp_chronology.parquet  # CCP constitutional events (amendments, new constitutions)
│   ├── ccp_characteristics.parquet  # CCP constitutional features (500+ columns)
│   ├── variable_registry.json  # 45 curated variables with display metadata + live stats
│   └── countries.json          # Country metadata + group definitions (G7, BRICS, OECD, etc.)
│
├── Databases/                  # Raw source data (large, gitignored)
│   ├── V-Dem-CY-FullOthers-v16_csv/
│   ├── V-Dem-Coder-Level-v16_csv/
│   ├── Constitutional Chronology - Comparitive Constitutions/
│   └── Constitutional Characteristics - Comparitive Constitutions/
│
└── Chart Examples/             # Reference screenshots for chart styling
    └── Economist Charts.png
```

## Tech Stack

- **Backend:** Python 3, FastAPI, DuckDB (in-memory queries on Parquet), uvicorn
- **Data pipeline:** wbgapi (World Bank API), pyarrow, duckdb, csv
- **Frontend:** Vanilla JavaScript, D3.js v7, Tailwind CSS (CDN), no build step
- **Fonts:** Newsreader (serif headlines), Work Sans (body), Inter (data labels)
- **Data format:** Apache Parquet (columnar, efficient for analytical queries)

## Data Sources

| Dataset | Source | Variables | Format |
|---------|--------|-----------|--------|
| World Bank | wbgapi API | 25 economic/social indicators | Long: iso3, year, indicator, value |
| V-Dem v16 | CSV download | 20 democracy/governance indices | Long: iso3, year, indicator, value |
| CCP Chronology v6 | CSV | Constitutional events | iso3, year, event_type, country_name |
| CCP Characteristics v5 | CSV | 500+ constitutional features | Wide format |

All country codes harmonized to ISO3. CCP uses COW codes mapped via `COW_TO_ISO3` in build_data.py.

## API Endpoints

| Endpoint | Purpose |
|----------|---------|
| `GET /` | Serves index.html |
| `GET /api/variables` | Variable registry + country metadata (called once on page load) |
| `GET /api/data?indicators=X,Y&countries=A,B&year_min=&year_max=` | Pivoted indicator data (rows = country+year, columns = values) |
| `GET /api/events?countries=&year_min=&year_max=` | Constitutional events for chart annotations |

### Pivoted Data Shape

The `/api/data` endpoint returns data pivoted for D3 consumption:
```json
{"data": [
  {"iso3": "USA", "year": 2020, "NY.GDP.PCAP.CD": 63543.58, "v2x_polyarchy": 0.87},
  {"iso3": "USA", "year": 2021, "NY.GDP.PCAP.CD": 69288.0, "v2x_polyarchy": 0.85}
]}
```
DuckDB handles the pivot via `GROUP BY iso3, year` with `CASE WHEN` per indicator, joining across WB and V-Dem with `UNION ALL`.

## Variable Registry

45 curated variables across 3 categories:
- **Economic** (15): GDP, GNI, trade, fiscal, employment, inflation, FDI, etc.
- **Social** (10): Life expectancy, education, poverty, Gini, health spending, etc.
- **Governance** (20): V-Dem indices — polyarchy, liberal democracy, rule of law, corruption, etc.

Each variable has display metadata:
```json
{
  "id": "NY.GDP.PCAP.CD", "name": "GDP per Capita",
  "unit": "current US$", "format": "$,.0f", "scale": "log",
  "sidebar_cat": "economic", "dataset": "wb",
  "year_min": 1960, "year_max": 2023, "country_count": 217
}
```

## Country Groups

8 predefined groups for quick selection:
- G7, BRICS, OECD, EU, Nordic, ASEAN, MENA, Global South

236 countries total (WB aggregates excluded).

## Frontend Design

### Layout
- **Header:** "The Fine Print" (Newsreader, navy) + tagline (Work Sans, gold)
- **Left sidebar** (280px): 4 collapsible sections — Economic, Governance, Social indicators + Countries
- **Main area:** Year range inputs → primary chart (full width) → scrollable alt chart strip

### Interaction Flow
1. Toggle indicator/country pills in sidebar
2. Debounce 250ms → parallel fetch `/api/data` + `/api/events`
3. Auto-select chart type based on (N indicators × M countries)
4. Render primary chart + alt thumbnails
5. Click alt card → swap into main slot

### Chart Type Auto-Selection
| Selection | Primary Chart |
|-----------|--------------|
| 1 indicator, 1-4 countries | Spaghetti (highlight) |
| 1 indicator, 5+ countries | Small multiples |
| 2 indicators, any countries | Scatter |
| 3+ indicators | Small multiples |

### 9 Chart Renderers
1. **Spaghetti + highlight** — colored focus lines, gray context, direct end labels
2. **Small multiples** — grid of mini line charts, shared Y scale
3. **Slope chart** — two time points connected, labels both ends
4. **Scatter** — X vs Y indicator, dot per country
5. **Ranked horizontal bar** — latest year values, sorted descending
6. **Dual-axis** — two indicators with left/right Y axes
7. **Diverging bar** — change from baseline year
8. **Lollipop** — thin line + dot per country
9. **Connected scatter** — X vs Y over time with arrows

### Design Language
- **Brand colors:** Navy (#2C4A6E), Gold (#B8924A)
- **Chart palette:** Navy, Gold, Teal, Terracotta, Sage, Dusty Purple, Deep Red, Deep Green
- **Context gray** for non-focus elements
- **Direct labels** — no legend boxes
- **Horizontal gridlines only** — no vertical grid
- **Opinionated headlines** (Newsreader 18px) auto-generated from data
- **Source attribution** bottom-left (Inter 10px gray)
- **End-of-line dots** on spaghetti charts
- **Cream background** (#FDF8F0), white chart cards
- **Constitutional events** as vertical dashed annotation lines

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
python3 build_data.py            # Full rebuild (fetches World Bank data via API)
python3 build_data.py --skip-wb  # Skip WB fetch, rebuild from cached parquet
```

## Known Issues / Next Steps

- Chart quality needs improvement to match FT/Economist caliber
- Legends needed at top of each chart
- Axis titles missing
- Spaghetti chart with 2+ indicators is confusing (different scales on same axis)
- Slope chart scale and label placement needs work
- Label collision detection needed for direct labels
- Consider expanding to 10+ chart types (area, waterfall, bump, ridge, etc.)
