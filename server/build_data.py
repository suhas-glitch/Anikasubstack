#!/usr/bin/env python3
"""
THE RATIONAL BASIS REVIEW — Data Build Pipeline
=================================================
Run this script to:
  1. Fetch ~25 World Bank indicators via API
  2. Process V-Dem Country-Year dataset (if present)
  3. Process CCP Constitutional Chronology & Characteristics
  4. Harmonize all country codes to ISO3
  5. Build a unified search index across all variables
  6. Write everything to Parquet files in data/

Usage:
  python3 build_data.py
  python3 build_data.py --skip-wb    # Skip World Bank fetch (use cached)
"""

import os
import sys
import json
import time
import csv
import glob
import argparse
from pathlib import Path

import duckdb
import pyarrow as pa
import pyarrow.parquet as pq

# Paths
BASE_DIR = Path(__file__).resolve().parent.parent
DB_DIR = BASE_DIR / "Databases"
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(exist_ok=True)

# ═══════════════════════════════════════════════════════════
# COUNTRY CODE HARMONIZATION
# ═══════════════════════════════════════════════════════════

# COW (Correlates of War) numeric code → ISO3 mapping
# This covers the CCP datasets
COW_TO_ISO3 = {
    2:"USA",20:"CAN",31:"BHS",40:"CUB",41:"HTI",42:"DOM",51:"JAM",52:"TTO",
    53:"BRB",54:"DMA",55:"GRD",56:"LCA",57:"VCT",58:"ATG",60:"KNA",70:"MEX",
    80:"BLZ",90:"GTM",91:"HND",92:"SLV",93:"NIC",94:"CRI",95:"PAN",100:"COL",
    101:"VEN",110:"GUY",115:"SUR",130:"ECU",135:"PER",140:"BRA",145:"BOL",
    150:"PRY",155:"CHL",160:"ARG",165:"URY",200:"GBR",205:"IRL",210:"NLD",
    211:"BEL",212:"LUX",220:"FRA",225:"CHE",230:"ESP",235:"PRT",240:"HAN",
    245:"BAV",255:"DEU",260:"DEU",265:"DDR",267:"BAD",269:"SAX",271:"WRT",
    273:"HSE",275:"HSG",280:"MKL",290:"POL",300:"AUT",305:"AUT",310:"HUN",
    315:"CZE",316:"CZE",317:"SVK",325:"ITA",327:"PAP",329:"SIC",331:"SMR",
    332:"TOS",335:"MOD",337:"PRM",338:"LCA",339:"LOM",340:"SRB",341:"MNE",
    343:"MKD",344:"HRV",345:"BIH",346:"SVN",347:"KOS",349:"SRB",350:"GRC",
    352:"CYP",355:"BGR",359:"MDA",360:"ROU",365:"RUS",366:"EST",367:"LVA",
    368:"LTU",369:"UKR",370:"BLR",371:"ARM",372:"GEO",373:"AZE",375:"FIN",
    380:"SWE",385:"NOR",390:"DNK",395:"ISL",396:"ABK",397:"TKM",
    400:"MNG",402:"TUR",403:"TUR",404:"TUR",411:"AFG",
    420:"SAU",432:"YEM",433:"YEM",434:"YEM",435:"OMN",
    436:"ARE",437:"BHR",438:"QAT",439:"KWT",450:"IRQ",451:"IRQ",452:"IRQ",
    461:"JOR",471:"SYR",475:"ISR",481:"PSE",482:"PSE",483:"LBN",
    490:"IRN",500:"UGA",501:"KEN",510:"TZA",511:"ZNZ",516:"BDI",
    517:"RWA",520:"SOM",522:"DJI",530:"ETH",531:"ERI",540:"AGO",
    541:"MOZ",550:"ZMB",551:"ZWE",552:"MWI",553:"ZAF",560:"ZAF",
    565:"NAM",570:"LSO",571:"BWA",572:"SWZ",580:"MDG",581:"COM",
    590:"MUS",591:"SYC",600:"MAR",615:"DZA",616:"TUN",620:"LBY",
    625:"SDN",626:"SSD",630:"IRN",640:"TUR",
    645:"IRQ",651:"EGY",652:"SYR",660:"LBN",
    663:"JOR",666:"ISR",670:"SAU",678:"YEM",
    679:"YEM",680:"YEM",690:"KWT",692:"BHR",
    694:"QAT",696:"ARE",698:"OMN",700:"AFG",
    701:"TKM",702:"TJK",703:"KGZ",704:"UZB",705:"KAZ",
    710:"CHN",711:"TWN",712:"MNG",713:"TWN",730:"KOR",731:"PRK",732:"KOR",
    740:"JPN",750:"IND",760:"BTN",770:"PAK",771:"BGD",
    775:"MMR",780:"LKA",781:"MDV",790:"NPL",800:"THA",
    811:"KHM",812:"LAO",816:"VNM",817:"VNM",818:"VNM",
    820:"MYS",830:"SGP",835:"BRN",840:"PHL",850:"IDN",
    860:"TLS",900:"AUS",910:"PNG",920:"NZL",935:"VUT",
    940:"SLB",946:"KIR",947:"TUV",950:"FJI",955:"TON",
    970:"WSM",983:"MHL",986:"PLW",987:"FSM",990:"MNR",
}

# V-Dem country_text_id is already ISO3 (3-letter codes)
# World Bank also uses ISO3

# Country metadata
COUNTRY_META = {
    "USA": {"name": "United States", "region": "North America"},
    "GBR": {"name": "United Kingdom", "region": "Europe"},
    "FRA": {"name": "France", "region": "Europe"},
    "DEU": {"name": "Germany", "region": "Europe"},
    "IND": {"name": "India", "region": "South Asia"},
    "CHN": {"name": "China", "region": "East Asia"},
    "JPN": {"name": "Japan", "region": "East Asia"},
    "BRA": {"name": "Brazil", "region": "Latin America"},
    "ZAF": {"name": "South Africa", "region": "Sub-Saharan Africa"},
    "KOR": {"name": "South Korea", "region": "East Asia"},
    "TWN": {"name": "Taiwan", "region": "East Asia"},
    "RUS": {"name": "Russia", "region": "Europe & Central Asia"},
    "NGA": {"name": "Nigeria", "region": "Sub-Saharan Africa"},
    "ARG": {"name": "Argentina", "region": "Latin America"},
    "TUR": {"name": "Turkey", "region": "Europe & Central Asia"},
    "IDN": {"name": "Indonesia", "region": "Southeast Asia"},
    "MEX": {"name": "Mexico", "region": "Latin America"},
    "SWE": {"name": "Sweden", "region": "Europe"},
    "SGP": {"name": "Singapore", "region": "Southeast Asia"},
    "CHL": {"name": "Chile", "region": "Latin America"},
    "CAN": {"name": "Canada", "region": "North America"},
    "AUS": {"name": "Australia", "region": "Oceania"},
    "NZL": {"name": "New Zealand", "region": "Oceania"},
    "NOR": {"name": "Norway", "region": "Europe"},
    "DNK": {"name": "Denmark", "region": "Europe"},
    "FIN": {"name": "Finland", "region": "Europe"},
    "CHE": {"name": "Switzerland", "region": "Europe"},
    "AUT": {"name": "Austria", "region": "Europe"},
    "NLD": {"name": "Netherlands", "region": "Europe"},
    "BEL": {"name": "Belgium", "region": "Europe"},
    "ESP": {"name": "Spain", "region": "Europe"},
    "PRT": {"name": "Portugal", "region": "Europe"},
    "ITA": {"name": "Italy", "region": "Europe"},
    "GRC": {"name": "Greece", "region": "Europe"},
    "POL": {"name": "Poland", "region": "Europe"},
    "CZE": {"name": "Czechia", "region": "Europe"},
    "HUN": {"name": "Hungary", "region": "Europe"},
    "ROU": {"name": "Romania", "region": "Europe"},
    "UKR": {"name": "Ukraine", "region": "Europe"},
    "EGY": {"name": "Egypt", "region": "Middle East & North Africa"},
    "ISR": {"name": "Israel", "region": "Middle East"},
    "SAU": {"name": "Saudi Arabia", "region": "Middle East"},
    "IRN": {"name": "Iran", "region": "Middle East"},
    "THA": {"name": "Thailand", "region": "Southeast Asia"},
    "MYS": {"name": "Malaysia", "region": "Southeast Asia"},
    "PHL": {"name": "Philippines", "region": "Southeast Asia"},
    "VNM": {"name": "Vietnam", "region": "Southeast Asia"},
    "BGD": {"name": "Bangladesh", "region": "South Asia"},
    "PAK": {"name": "Pakistan", "region": "South Asia"},
    "KEN": {"name": "Kenya", "region": "Sub-Saharan Africa"},
    "ETH": {"name": "Ethiopia", "region": "Sub-Saharan Africa"},
    "GHA": {"name": "Ghana", "region": "Sub-Saharan Africa"},
    "COL": {"name": "Colombia", "region": "Latin America"},
    "PER": {"name": "Peru", "region": "Latin America"},
    "VEN": {"name": "Venezuela", "region": "Latin America"},
    "ECU": {"name": "Ecuador", "region": "Latin America"},
    "URY": {"name": "Uruguay", "region": "Latin America"},
    "CRI": {"name": "Costa Rica", "region": "Latin America"},
    "PAN": {"name": "Panama", "region": "Latin America"},
    "DOM": {"name": "Dominican Republic", "region": "Latin America"},
    "CUB": {"name": "Cuba", "region": "Latin America"},
    "IRQ": {"name": "Iraq", "region": "Middle East"},
    "SYR": {"name": "Syria", "region": "Middle East"},
    "LBN": {"name": "Lebanon", "region": "Middle East"},
    "JOR": {"name": "Jordan", "region": "Middle East"},
    "ARE": {"name": "UAE", "region": "Middle East"},
    "QAT": {"name": "Qatar", "region": "Middle East"},
    "KWT": {"name": "Kuwait", "region": "Middle East"},
    "MMR": {"name": "Myanmar", "region": "Southeast Asia"},
    "LKA": {"name": "Sri Lanka", "region": "South Asia"},
    "NPL": {"name": "Nepal", "region": "South Asia"},
}


# ═══════════════════════════════════════════════════════════
# 1. WORLD BANK DATA
# ═══════════════════════════════════════════════════════════

# ~25 expanded indicators with display metadata
WB_INDICATORS = {
    # Core economic
    "NY.GDP.PCAP.CD":       {"name": "GDP per Capita",             "cat": "Output",       "unit": "current US$",  "format": "$,.0f",  "scale": "log",    "sidebar_cat": "economic"},
    "NY.GDP.PCAP.PP.CD":    {"name": "GDP per Capita (PPP)",       "cat": "Output",       "unit": "intl $",       "format": "$,.0f",  "scale": "log",    "sidebar_cat": "economic"},
    "NY.GDP.MKTP.KD.ZG":    {"name": "GDP Growth",                 "cat": "Output",       "unit": "annual %",     "format": "+.1f",   "scale": "linear", "sidebar_cat": "economic"},
    "SI.POV.GINI":          {"name": "Gini Index",                  "cat": "Inequality",   "unit": "index",        "format": ".1f",    "scale": "linear", "sidebar_cat": "social"},
    # Expenditure decomposition
    "NE.CON.PRVT.ZS":       {"name": "Household Consumption",      "cat": "Demand",       "unit": "% of GDP",     "format": ".1f",    "scale": "linear", "sidebar_cat": "economic"},
    "NE.GDI.TOTL.ZS":       {"name": "Gross Capital Formation",    "cat": "Investment",   "unit": "% of GDP",     "format": ".1f",    "scale": "linear", "sidebar_cat": "economic"},
    "NE.EXP.GNFS.ZS":       {"name": "Exports",                    "cat": "Trade",        "unit": "% of GDP",     "format": ".1f",    "scale": "linear", "sidebar_cat": "economic"},
    "NE.IMP.GNFS.ZS":       {"name": "Imports",                    "cat": "Trade",        "unit": "% of GDP",     "format": ".1f",    "scale": "linear", "sidebar_cat": "economic"},
    "NE.CON.GOVT.ZS":       {"name": "Government Consumption",     "cat": "Fiscal",       "unit": "% of GDP",     "format": ".1f",    "scale": "linear", "sidebar_cat": "economic"},
    # Fiscal
    "GC.TAX.TOTL.GD.ZS":    {"name": "Tax Revenue",                "cat": "Fiscal",       "unit": "% of GDP",     "format": ".1f",    "scale": "linear", "sidebar_cat": "economic"},
    "GC.XPN.TOTL.GD.ZS":    {"name": "Government Expenditure",     "cat": "Fiscal",       "unit": "% of GDP",     "format": ".1f",    "scale": "linear", "sidebar_cat": "economic"},
    "GC.DOD.TOTL.GD.ZS":    {"name": "Central Govt Debt",          "cat": "Fiscal",       "unit": "% of GDP",     "format": ".1f",    "scale": "linear", "sidebar_cat": "economic"},
    # Labor & productivity
    "SL.GDP.PCAP.EM.KD":    {"name": "GDP per Person Employed",    "cat": "Productivity", "unit": "constant PPP $","format": "$,.0f", "scale": "linear", "sidebar_cat": "economic"},
    "SL.UEM.TOTL.ZS":       {"name": "Unemployment Rate",          "cat": "Labor",        "unit": "%",            "format": ".1f",    "scale": "linear", "sidebar_cat": "social"},
    "SL.TLF.ACTI.ZS":       {"name": "Labor Force Participation",  "cat": "Labor",        "unit": "%",            "format": ".1f",    "scale": "linear", "sidebar_cat": "social"},
    # Prices & money
    "FP.CPI.TOTL.ZG":       {"name": "Inflation (CPI)",            "cat": "Prices",       "unit": "annual %",     "format": "+.1f",   "scale": "linear", "sidebar_cat": "economic"},
    # Trade & investment
    "BN.CAB.XOKA.GD.ZS":    {"name": "Current Account Balance",    "cat": "Trade",        "unit": "% of GDP",     "format": "+.1f",   "scale": "linear", "sidebar_cat": "economic"},
    "BX.KLT.DINV.WD.GD.ZS": {"name": "Foreign Direct Investment",  "cat": "Investment",   "unit": "% of GDP",     "format": ".2f",    "scale": "linear", "sidebar_cat": "economic"},
    # Social
    "SP.DYN.LE00.IN":       {"name": "Life Expectancy",            "cat": "Social",       "unit": "years",        "format": ".1f",    "scale": "linear", "sidebar_cat": "social"},
    "SE.XPD.TOTL.GD.ZS":    {"name": "Education Spending",         "cat": "Social",       "unit": "% of GDP",     "format": ".1f",    "scale": "linear", "sidebar_cat": "social"},
    "SH.XPD.CHEX.GD.ZS":    {"name": "Health Expenditure",         "cat": "Social",       "unit": "% of GDP",     "format": ".1f",    "scale": "linear", "sidebar_cat": "social"},
    "MS.MIL.XPND.GD.ZS":    {"name": "Military Expenditure",       "cat": "Security",     "unit": "% of GDP",     "format": ".2f",    "scale": "linear", "sidebar_cat": "social"},
    # Population
    "SP.POP.TOTL":           {"name": "Total Population",           "cat": "Demographics", "unit": "people",       "format": ",.0f",   "scale": "log",    "sidebar_cat": "social"},
    "SP.URB.TOTL.IN.ZS":    {"name": "Urban Population",           "cat": "Demographics", "unit": "%",            "format": ".1f",    "scale": "linear", "sidebar_cat": "social"},
    # Technology
    "IT.NET.USER.ZS":        {"name": "Internet Users",             "cat": "Technology",   "unit": "% of pop.",    "format": ".1f",    "scale": "linear", "sidebar_cat": "social"},
}


def fetch_world_bank(skip=False):
    """Fetch World Bank indicators and save as Parquet."""
    cache_path = DATA_DIR / "wb_data.parquet"
    if skip and cache_path.exists():
        print("  [World Bank] Using cached data")
        return

    import wbgapi as wb

    print(f"  [World Bank] Fetching {len(WB_INDICATORS)} indicators...")

    all_rows = []
    for code, meta in WB_INDICATORS.items():
        try:
            print(f"    Fetching {code} ({meta['name']})...", end=" ", flush=True)
            data = wb.data.DataFrame(code, time=range(1960, 2025), labels=False, skipBlanks=True, numericTimeKeys=True)
            if data.empty:
                print("empty")
                continue

            # data has countries as rows, years as columns
            count = 0
            for country_iso3, row in data.iterrows():
                for year, value in row.items():
                    if value is not None and str(value) != 'nan':
                        try:
                            all_rows.append({
                                "iso3": str(country_iso3),
                                "year": int(year),
                                "indicator": code,
                                "value": float(value),
                            })
                            count += 1
                        except (ValueError, TypeError):
                            pass
            print(f"{count} values")
            time.sleep(0.3)  # Be nice to the API
        except Exception as e:
            print(f"error: {e}")
            continue

    print(f"  [World Bank] Total: {len(all_rows)} data points")

    # Convert to DuckDB and write Parquet
    con = duckdb.connect()
    con.execute("CREATE TABLE wb AS SELECT * FROM (VALUES " +
                ",".join(f"('{r['iso3']}', {r['year']}, '{r['indicator']}', {r['value']})" for r in all_rows) +
                ") AS t(iso3, year, indicator, value)")
    # Actually, let's use a more efficient approach
    con.close()

    # Write directly with pyarrow
    table = pa.table({
        "iso3": [r["iso3"] for r in all_rows],
        "year": [r["year"] for r in all_rows],
        "indicator": [r["indicator"] for r in all_rows],
        "value": [r["value"] for r in all_rows],
    })
    pq.write_table(table, cache_path)
    print(f"  [World Bank] Saved to {cache_path} ({cache_path.stat().st_size // 1024}KB)")


# ═══════════════════════════════════════════════════════════
# 2. V-DEM DATA
# ═══════════════════════════════════════════════════════════

# Key V-Dem indices we want to extract — all 0-1 scale, governance sidebar
VDEM_KEY_VARS = {
    "v2x_libdem":        {"name": "Liberal Democracy Index",          "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2x_polyarchy":     {"name": "Electoral Democracy Index",        "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2x_partipdem":     {"name": "Participatory Democracy Index",    "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2x_delibdem":      {"name": "Deliberative Democracy Index",     "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2x_egaldem":       {"name": "Egalitarian Democracy Index",      "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2x_liberal":       {"name": "Liberal Component Index",          "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2x_rule":          {"name": "Rule of Law",                      "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2x_jucon":         {"name": "Judicial Constraints on Executive","cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2x_corr":          {"name": "Political Corruption Index",       "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2x_freexp_altinf": {"name": "Freedom of Expression",            "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2x_frassoc_thick": {"name": "Freedom of Association",            "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2x_suffr":         {"name": "Suffrage Extent",                  "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2x_elecoff":       {"name": "Elected Officials Index",          "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2x_civlib":        {"name": "Civil Liberties Index",            "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2x_clphy":         {"name": "Physical Violence Index",          "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2x_clpol":         {"name": "Political Civil Liberties",        "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2xcl_rol":         {"name": "Rigorous & Impartial Public Admin","cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2x_genpp":         {"name": "Women Political Participation",    "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2xps_party":       {"name": "Party Institutionalization",       "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
    "v2x_neopat":        {"name": "Neopatrimonialism Index",          "cat": "Governance", "unit": "0–1", "format": ".2f", "scale": "linear", "sidebar_cat": "governance"},
}


def process_vdem():
    """Process V-Dem Country-Year dataset if available."""
    # Look for Country-Year dataset (not coder-level)
    vdem_patterns = [
        DB_DIR / "V-Dem-CY*" / "*.csv",
        DB_DIR / "Country_Year*" / "*.csv",
        DB_DIR / "*V-Dem*Country*Year*.csv",
        DB_DIR / "V-Dem*" / "V-Dem-CY*.csv",
    ]

    vdem_file = None
    for pattern in vdem_patterns:
        matches = glob.glob(str(pattern))
        for m in matches:
            # Skip coder-level
            if "coder" in m.lower() or "Coder" in m:
                continue
            vdem_file = m
            break
        if vdem_file:
            break

    # Also check for a file directly in Databases/
    if not vdem_file:
        for f in glob.glob(str(DB_DIR / "*.csv")):
            if "v-dem" in f.lower() and "coder" not in f.lower():
                vdem_file = f
                break

    if not vdem_file:
        print("  [V-Dem] Country-Year dataset not found.")
        print("  [V-Dem] Please download from: https://v-dem.net/data/the-v-dem-dataset/")
        print("  [V-Dem] Choose: 'Country-Year: V-Dem Full+Others' → CSV format")
        print("  [V-Dem] Place the CSV in the Databases/ folder")
        print("  [V-Dem] Skipping for now — will use placeholder data.")
        return False

    print(f"  [V-Dem] Found: {vdem_file}")
    print(f"  [V-Dem] Reading (this may take a moment)...")

    # Use DuckDB to efficiently read and filter
    con = duckdb.connect()

    # First, check what columns exist
    cols = con.execute(f"SELECT column_name FROM (DESCRIBE SELECT * FROM read_csv_auto('{vdem_file}', sample_size=100))").fetchall()
    col_names = [c[0] for c in cols]

    # Find which of our key vars exist
    available_vars = [v for v in VDEM_KEY_VARS if v in col_names]
    print(f"  [V-Dem] Found {len(available_vars)} of {len(VDEM_KEY_VARS)} key variables")

    # Also grab ALL variables for the search index
    all_vdem_cols = [c for c in col_names if c.startswith('v2') or c.startswith('e_')]
    print(f"  [V-Dem] Total indexable variables: {len(all_vdem_cols)}")

    # Extract key variables
    var_cols = ", ".join(available_vars)
    query = f"""
        SELECT country_text_id AS iso3, year, {var_cols}
        FROM read_csv_auto('{vdem_file}', sample_size=1000)
        WHERE year >= 1900
    """

    result = con.execute(query).fetchall()

    # Reshape to long format
    all_rows = []
    for row in result:
        iso3, year = row[0], row[1]
        for i, var in enumerate(available_vars):
            val = row[2 + i]
            if val is not None:
                all_rows.append({"iso3": iso3, "year": year, "indicator": var, "value": float(val)})

    # Write Parquet
    table = pa.table({
        "iso3": [r["iso3"] for r in all_rows],
        "year": [r["year"] for r in all_rows],
        "indicator": [r["indicator"] for r in all_rows],
        "value": [r["value"] for r in all_rows],
    })
    out_path = DATA_DIR / "vdem_data.parquet"
    pq.write_table(table, out_path)
    print(f"  [V-Dem] Saved {len(all_rows)} data points to {out_path}")

    # Save column index for search
    col_index = [{"id": c, "source": "vdem"} for c in all_vdem_cols]
    with open(DATA_DIR / "vdem_columns.json", "w") as f:
        json.dump(col_index, f)

    con.close()
    return True


# ═══════════════════════════════════════════════════════════
# 3. CCP DATA
# ═══════════════════════════════════════════════════════════

def process_ccp():
    """Process Comparative Constitutions Project data."""

    # -- Constitutional Chronology --
    chron_file = DB_DIR / "Constitutional Chronology - Comparitive Constitutions" / "ccpcce" / "ccpcce_v6.csv"
    if chron_file.exists():
        print(f"  [CCP Chronology] Processing...")
        rows = []
        with open(chron_file) as f:
            reader = csv.DictReader(f)
            for row in reader:
                cow = int(row["cowcode"]) if row["cowcode"].isdigit() else None
                iso3 = COW_TO_ISO3.get(cow) if cow else None
                if not iso3:
                    continue
                evnt = row.get("evnttype", "").strip()
                if evnt in ("non-event", ""):
                    continue
                rows.append({
                    "iso3": iso3,
                    "year": int(row["year"]) if row["year"].isdigit() else None,
                    "country_name": row["country"],
                    "event_type": evnt,
                    "event_id": row.get("evntid", ""),
                    "system_id": row.get("systid", ""),
                })

        rows = [r for r in rows if r["year"]]
        table = pa.table({k: [r[k] for r in rows] for k in rows[0].keys()})
        out_path = DATA_DIR / "ccp_chronology.parquet"
        pq.write_table(table, out_path)
        print(f"  [CCP Chronology] {len(rows)} constitutional events saved")
    else:
        print(f"  [CCP Chronology] Not found at {chron_file}")

    # -- Constitutional Characteristics --
    char_file = DB_DIR / "Constitutional Characteristics - Comparitive Constitutions" / "ccpcnc" / "ccpcnc_v5_small.csv"
    if not char_file.exists():
        char_file = DB_DIR / "Constitutional Characteristics - Comparitive Constitutions" / "ccpcnc" / "ccpcnc_v5.csv"

    if char_file.exists():
        print(f"  [CCP Characteristics] Processing {char_file.name}...")

        con = duckdb.connect()
        # Get column info
        cols = con.execute(f"SELECT column_name FROM (DESCRIBE SELECT * FROM read_csv_auto('{char_file}', sample_size=100))").fetchall()
        col_names = [c[0] for c in cols]

        # Key constitutional feature columns (skip metadata)
        meta_cols = {'cowcode','country','year','wg','sample_deviation_type','syst','systid',
                     'systyear','evnt','evntid','evntyear','evnttype','multiple','c_inforce',
                     'coding_available','coding_imputed','imputed_evntid','imputed_evntyear',
                     'imputation_type','source','langsrce','translat','doctit','model','length','docs'}
        feature_cols = [c for c in col_names if c not in meta_cols]
        print(f"  [CCP Characteristics] {len(feature_cols)} constitutional features")

        # Save the full file as parquet (DuckDB can do this efficiently)
        # Use all_varchar=true to avoid type inference issues with mixed data
        con.execute(f"""
            COPY (SELECT * FROM read_csv_auto('{char_file}', sample_size=-1, all_varchar=true))
            TO '{DATA_DIR}/ccp_characteristics.parquet' (FORMAT PARQUET)
        """)
        print(f"  [CCP Characteristics] Saved to parquet")

        # Build feature index for search
        feature_index = [{"id": c, "source": "ccp_char"} for c in feature_cols]
        with open(DATA_DIR / "ccp_columns.json", "w") as f:
            json.dump(feature_index, f)

        con.close()
    else:
        print(f"  [CCP Characteristics] Not found")


# ═══════════════════════════════════════════════════════════
# 4. VARIABLE REGISTRY (replaces old search index for frontend)
# ═══════════════════════════════════════════════════════════

def build_variable_registry():
    """Build enriched variable registry with live stats from parquet data.

    Queries wb_data.parquet and vdem_data.parquet to get per-indicator
    year_min, year_max, and country_count. Merges with display metadata.
    Writes data/variable_registry.json (used by the frontend).
    """
    print("  [Variable Registry] Building...")

    con = duckdb.connect()
    registry = []

    # World Bank indicators
    wb_path = DATA_DIR / "wb_data.parquet"
    if wb_path.exists():
        con.execute(f"CREATE VIEW wb AS SELECT * FROM read_parquet('{wb_path}')")
        for code, meta in WB_INDICATORS.items():
            try:
                row = con.execute(f"""
                    SELECT MIN(year), MAX(year), COUNT(DISTINCT iso3)
                    FROM wb WHERE indicator = '{code}'
                """).fetchone()
                year_min, year_max, country_count = row if row[0] else (None, None, 0)
            except Exception:
                year_min, year_max, country_count = None, None, 0

            registry.append({
                "id": code,
                "name": meta["name"],
                "unit": meta["unit"],
                "format": meta["format"],
                "scale": meta["scale"],
                "sidebar_cat": meta["sidebar_cat"],
                "sub_cat": meta["cat"],
                "source": "World Bank",
                "dataset": "wb",
                "year_min": year_min,
                "year_max": year_max,
                "country_count": country_count,
            })

    # V-Dem indicators
    vdem_path = DATA_DIR / "vdem_data.parquet"
    if vdem_path.exists():
        con.execute(f"CREATE VIEW vdem AS SELECT * FROM read_parquet('{vdem_path}')")
        for code, meta in VDEM_KEY_VARS.items():
            try:
                row = con.execute(f"""
                    SELECT MIN(year), MAX(year), COUNT(DISTINCT iso3)
                    FROM vdem WHERE indicator = '{code}'
                """).fetchone()
                year_min, year_max, country_count = row if row[0] else (None, None, 0)
            except Exception:
                year_min, year_max, country_count = None, None, 0

            registry.append({
                "id": code,
                "name": meta["name"],
                "unit": meta["unit"],
                "format": meta["format"],
                "scale": meta["scale"],
                "sidebar_cat": meta["sidebar_cat"],
                "sub_cat": meta["cat"],
                "source": "V-Dem v16",
                "dataset": "vdem",
                "year_min": year_min,
                "year_max": year_max,
                "country_count": country_count,
            })

    con.close()

    with open(DATA_DIR / "variable_registry.json", "w") as f:
        json.dump(registry, f, indent=2)

    print(f"  [Variable Registry] {len(registry)} variables registered")
    print(f"    Economic: {sum(1 for v in registry if v['sidebar_cat']=='economic')}")
    print(f"    Governance: {sum(1 for v in registry if v['sidebar_cat']=='governance')}")
    print(f"    Social: {sum(1 for v in registry if v['sidebar_cat']=='social')}")


# ═══════════════════════════════════════════════════════════
# 5. COUNTRY METADATA
# ═══════════════════════════════════════════════════════════

# Predefined country groups
COUNTRY_GROUPS = {
    "G7": ["USA", "GBR", "FRA", "DEU", "ITA", "JPN", "CAN"],
    "BRICS": ["BRA", "RUS", "IND", "CHN", "ZAF"],
    "OECD": ["USA", "GBR", "FRA", "DEU", "ITA", "JPN", "CAN", "AUS", "AUT", "BEL",
             "CHL", "COL", "CRI", "CZE", "DNK", "EST", "FIN", "GRC", "HUN", "ISL",
             "IRL", "ISR", "KOR", "LVA", "LTU", "LUX", "MEX", "NLD", "NZL", "NOR",
             "POL", "PRT", "SVK", "SVN", "ESP", "SWE", "CHE", "TUR"],
    "EU": ["AUT", "BEL", "BGR", "HRV", "CYP", "CZE", "DNK", "EST", "FIN", "FRA",
           "DEU", "GRC", "HUN", "IRL", "ITA", "LVA", "LTU", "LUX", "MLT", "NLD",
           "POL", "PRT", "ROU", "SVK", "SVN", "ESP", "SWE"],
    "Nordic": ["SWE", "NOR", "DNK", "FIN", "ISL"],
    "ASEAN": ["IDN", "THA", "MYS", "PHL", "SGP", "VNM", "MMR", "KHM", "LAO", "BRN"],
    "MENA": ["EGY", "SAU", "ARE", "ISR", "TUR", "IRN", "IRQ", "JOR", "LBN", "SYR",
             "KWT", "QAT", "BHR", "OMN", "YEM", "DZA", "TUN", "LBY", "MAR"],
    "Global South": ["IND", "CHN", "BRA", "ZAF", "NGA", "IDN", "MEX", "ARG", "TUR",
                     "THA", "EGY", "COL", "PHL", "PAK", "BGD", "VNM", "ETH", "KEN",
                     "GHA", "PER"],
}

# WB aggregate codes to exclude (regional/income groups, not real countries)
WB_AGGREGATES = {
    "AFE", "AFW", "ARB", "CEB", "CSS", "EAP", "EAR", "EAS", "ECA", "ECS",
    "EMU", "EUU", "FCS", "HIC", "HPC", "IBD", "IBT", "IDA", "IDB", "IDX",
    "INX", "LAC", "LCN", "LDC", "LIC", "LMC", "LMY", "LTE", "MEA", "MIC",
    "MNA", "NAC", "OED", "OSS", "PRE", "PSS", "PST", "SAS", "SSA", "SSF",
    "SST", "TEA", "TEC", "TLA", "TMN", "TSA", "TSS", "UMC", "WLD",
}


def build_country_meta():
    """Build country metadata with all real countries from the data + group definitions."""
    # Start with our curated list
    countries = dict(COUNTRY_META)

    con = duckdb.connect()

    # Add countries from WB data (excluding aggregates)
    wb_path = DATA_DIR / "wb_data.parquet"
    if wb_path.exists():
        result = con.execute(f"SELECT DISTINCT iso3 FROM read_parquet('{wb_path}')").fetchall()
        for (iso3,) in result:
            if iso3 not in countries and iso3 not in WB_AGGREGATES and len(iso3) == 3:
                countries[iso3] = {"name": iso3, "region": "Unknown"}

    # Add countries from V-Dem data
    vdem_path = DATA_DIR / "vdem_data.parquet"
    if vdem_path.exists():
        result = con.execute(f"SELECT DISTINCT iso3 FROM read_parquet('{vdem_path}')").fetchall()
        for (iso3,) in result:
            if iso3 not in countries and len(iso3) == 3:
                countries[iso3] = {"name": iso3, "region": "Unknown"}

    # Enrich names from CCP chronology where we only have ISO3 codes
    chron_path = DATA_DIR / "ccp_chronology.parquet"
    if chron_path.exists():
        result = con.execute(f"""
            SELECT DISTINCT iso3, country_name
            FROM read_parquet('{chron_path}')
        """).fetchall()
        for iso3, name in result:
            if iso3 in countries and countries[iso3]["name"] == iso3:
                countries[iso3]["name"] = name
            elif iso3 not in countries:
                countries[iso3] = {"name": name, "region": "Unknown"}

    con.close()

    output = {
        "countries": countries,
        "groups": COUNTRY_GROUPS,
    }

    with open(DATA_DIR / "countries.json", "w") as f:
        json.dump(output, f, indent=2)

    print(f"  [Countries] {len(countries)} countries catalogued")
    print(f"  [Countries] {len(COUNTRY_GROUPS)} groups defined")


# ═══════════════════════════════════════════════════════════
# MAIN
# ═══════════════════════════════════════════════════════════

def main():
    parser = argparse.ArgumentParser(description="Build data for The Rational Basis Review")
    parser.add_argument("--skip-wb", action="store_true", help="Skip World Bank fetch (use cached)")
    args = parser.parse_args()

    print("=" * 60)
    print("THE RATIONAL BASIS REVIEW — Data Build Pipeline")
    print("=" * 60)

    print("\n[1/5] World Bank Data")
    fetch_world_bank(skip=args.skip_wb)

    print("\n[2/5] V-Dem Data")
    process_vdem()

    print("\n[3/5] CCP Constitutional Data")
    process_ccp()

    print("\n[4/5] Variable Registry")
    build_variable_registry()

    print("\n[5/5] Country Metadata")
    build_country_meta()

    print("\n" + "=" * 60)
    print("BUILD COMPLETE")
    print(f"Data files in: {DATA_DIR}")
    for f in sorted(DATA_DIR.iterdir()):
        if f.name != '.DS_Store':
            size = f.stat().st_size
            unit = "KB" if size < 1024*1024 else "MB"
            val = size/1024 if unit == "KB" else size/1024/1024
            print(f"  {f.name:40s} {val:.1f} {unit}")
    print("=" * 60)


if __name__ == "__main__":
    main()
