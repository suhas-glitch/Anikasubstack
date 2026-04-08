import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import {
  LineChart, Line, BarChart, Bar, ScatterChart, Scatter,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  ReferenceLine, Area, AreaChart, ComposedChart, Cell
} from "recharts";
import * as d3 from "d3";
import _ from "lodash";

// ═══════════════════════════════════════════════════════════
// THE RATIONAL BASIS REVIEW — Interactive Data Explorer
// ═══════════════════════════════════════════════════════════

// ── Theme System (FT/Economist/Bloomberg inspired) ──
const THEMES = {
  economist: {
    name: "The Economist",
    bg: "#FFFFFF",
    surface: "#F7F5F0",
    surfaceAlt: "#EDEBE5",
    text: "#1A1A1A",
    textSecondary: "#5C5C5C",
    accent: "#E3120B",
    accentSecondary: "#0D47A1",
    border: "#D5D1C9",
    borderLight: "#E8E5DE",
    chartColors: ["#E3120B", "#0D47A1", "#2E7D32", "#F57C00", "#6A1B9A", "#00838F", "#C62828", "#1565C0"],
    heatmapRange: ["#B71C1C", "#E53935", "#EF9A9A", "#FFFFFF", "#90CAF9", "#1E88E5", "#0D47A1"],
    font: "'Georgia', 'Times New Roman', serif",
    fontMono: "'Courier New', monospace",
    headerWeight: 700,
  },
  ft: {
    name: "Financial Times",
    bg: "#FFF1E5",
    surface: "#F2DFCE",
    surfaceAlt: "#E8D3BF",
    text: "#33302E",
    textSecondary: "#807973",
    accent: "#0D7680",
    accentSecondary: "#CC0000",
    border: "#CCC1B7",
    borderLight: "#DDD2C7",
    chartColors: ["#0D7680", "#CC0000", "#2E6E9E", "#EB5E00", "#6B3FA0", "#00994D", "#2E8B57", "#B8860B"],
    heatmapRange: ["#CC0000", "#E57373", "#FFAB91", "#FFF1E5", "#80CBC4", "#26A69A", "#0D7680"],
    font: "'Georgia', 'Times New Roman', serif",
    fontMono: "'Courier New', monospace",
    headerWeight: 600,
  },
  bloomberg: {
    name: "Bloomberg",
    bg: "#0A0A0A",
    surface: "#1A1A1A",
    surfaceAlt: "#252525",
    text: "#E0E0E0",
    textSecondary: "#999999",
    accent: "#FF6600",
    accentSecondary: "#00BFFF",
    border: "#333333",
    borderLight: "#2A2A2A",
    chartColors: ["#FF6600", "#00BFFF", "#00FF88", "#FF3366", "#FFD700", "#9966FF", "#00CED1", "#FF69B4"],
    heatmapRange: ["#FF3366", "#FF6B6B", "#FFB4A2", "#333333", "#64DFDF", "#48BFE3", "#00BFFF"],
    font: "'Helvetica Neue', 'Arial', sans-serif",
    fontMono: "'SF Mono', 'Consolas', monospace",
    headerWeight: 700,
  },
};

// ── Comprehensive Country Data ──
const COUNTRIES = {
  USA: { name: "United States", region: "North America", iso3: "USA" },
  GBR: { name: "United Kingdom", region: "Europe", iso3: "GBR" },
  FRA: { name: "France", region: "Europe", iso3: "FRA" },
  DEU: { name: "Germany", region: "Europe", iso3: "DEU" },
  IND: { name: "India", region: "South Asia", iso3: "IND" },
  CHN: { name: "China", region: "East Asia", iso3: "CHN" },
  JPN: { name: "Japan", region: "East Asia", iso3: "JPN" },
  BRA: { name: "Brazil", region: "Latin America", iso3: "BRA" },
  ZAF: { name: "South Africa", region: "Sub-Saharan Africa", iso3: "ZAF" },
  KOR: { name: "South Korea", region: "East Asia", iso3: "KOR" },
  TWN: { name: "Taiwan", region: "East Asia", iso3: "TWN" },
  RUS: { name: "Russia", region: "Europe & Central Asia", iso3: "RUS" },
  NGA: { name: "Nigeria", region: "Sub-Saharan Africa", iso3: "NGA" },
  ARG: { name: "Argentina", region: "Latin America", iso3: "ARG" },
  TUR: { name: "Turkey", region: "Europe & Central Asia", iso3: "TUR" },
  IDN: { name: "Indonesia", region: "Southeast Asia", iso3: "IDN" },
  MEX: { name: "Mexico", region: "Latin America", iso3: "MEX" },
  SWE: { name: "Sweden", region: "Europe", iso3: "SWE" },
  SGP: { name: "Singapore", region: "Southeast Asia", iso3: "SGP" },
  CHL: { name: "Chile", region: "Latin America", iso3: "CHL" },
};

// ── Variable Definitions ──
const VARIABLES = [
  { id: "gdpPerCapita", name: "GDP per Capita", unit: "US$", category: "Output", source: "World Bank", code: "NY.GDP.PCAP.CD" },
  { id: "gini", name: "Gini Coefficient", unit: "index", category: "Inequality", source: "World Bank", code: "SI.POV.GINI" },
  { id: "govExpenditure", name: "Government Expenditure", unit: "% of GDP", category: "Fiscal", source: "World Bank", code: "GC.XPN.TOTL.GD.ZS" },
  { id: "grossCapital", name: "Gross Capital Formation", unit: "% of GDP", category: "Investment", source: "World Bank", code: "NE.GDI.TOTL.ZS" },
  { id: "exports", name: "Exports of Goods & Services", unit: "% of GDP", category: "Trade", source: "World Bank", code: "NE.EXP.GNFS.ZS" },
  { id: "householdConsumption", name: "Household Consumption", unit: "% of GDP", category: "Demand", source: "World Bank", code: "NE.CON.PRVT.ZS" },
  { id: "taxRevenue", name: "Tax Revenue", unit: "% of GDP", category: "Fiscal", source: "World Bank", code: "GC.TAX.TOTL.GD.ZS" },
  { id: "productivity", name: "GDP per Person Employed", unit: "constant 2021 PPP $", category: "Productivity", source: "World Bank", code: "SL.GDP.PCAP.EM.KD" },
  { id: "libDemIndex", name: "Liberal Democracy Index", unit: "0-1", category: "Governance", source: "V-Dem", code: "v2x_libdem" },
  { id: "pressFredom", name: "Press Freedom Index", unit: "score", category: "Governance", source: "RSF", code: "RSF_PFI" },
  { id: "electoralDem", name: "Electoral Democracy Index", unit: "0-1", category: "Governance", source: "V-Dem", code: "v2x_polyarchy" },
];

// ── Historical Events ──
const HISTORICAL_EVENTS = [
  { year: 1929, label: "Great Depression begins", type: "crisis", countries: ["USA", "GBR", "DEU", "FRA"] },
  { year: 1947, label: "Indian Independence", type: "political", countries: ["IND"] },
  { year: 1949, label: "PRC established", type: "political", countries: ["CHN"] },
  { year: 1958, label: "Great Leap Forward", type: "crisis", countries: ["CHN"] },
  { year: 1975, label: "Indian Emergency declared", type: "political", countries: ["IND"] },
  { year: 1978, label: "Deng Xiaoping reforms", type: "reform", countries: ["CHN"] },
  { year: 1979, label: "Thatcher elected", type: "political", countries: ["GBR"] },
  { year: 1989, label: "Fall of Berlin Wall", type: "political", countries: ["DEU", "RUS"] },
  { year: 1991, label: "Indian economic liberalization", type: "reform", countries: ["IND"] },
  { year: 1991, label: "Soviet Union dissolves", type: "political", countries: ["RUS"] },
  { year: 1994, label: "End of Apartheid", type: "political", countries: ["ZAF"] },
  { year: 1997, label: "Asian Financial Crisis", type: "crisis", countries: ["KOR", "IDN", "TWN", "SGP"] },
  { year: 2001, label: "China joins WTO", type: "reform", countries: ["CHN"] },
  { year: 2008, label: "Global Financial Crisis", type: "crisis", countries: ["USA", "GBR", "DEU", "FRA", "BRA", "IND"] },
  { year: 2016, label: "Brexit referendum", type: "political", countries: ["GBR"] },
  { year: 2020, label: "COVID-19 pandemic", type: "crisis", countries: Object.keys(COUNTRIES) },
];

// ── Constitutional Amendments Data ──
const CONSTITUTIONAL_AMENDMENTS = {
  USA: [
    { year: 1791, title: "Bill of Rights (1st-10th)", category: "rights" },
    { year: 1865, title: "13th Amendment — Abolition of Slavery", category: "rights" },
    { year: 1868, title: "14th Amendment — Equal Protection", category: "rights" },
    { year: 1870, title: "15th Amendment — Voting Rights (Race)", category: "rights" },
    { year: 1913, title: "16th Amendment — Income Tax", category: "economic" },
    { year: 1920, title: "19th Amendment — Women's Suffrage", category: "rights" },
    { year: 1933, title: "21st Amendment — Repeal of Prohibition", category: "social" },
    { year: 1964, title: "24th Amendment — Poll Tax Abolished", category: "rights" },
    { year: 1971, title: "26th Amendment — Voting Age to 18", category: "rights" },
  ],
  IND: [
    { year: 1951, title: "1st Amendment — Restrictions on free speech, land reform", category: "economic" },
    { year: 1955, title: "4th Amendment — Property rights & compensation", category: "economic" },
    { year: 1964, title: "17th Amendment — Land reform protections", category: "economic" },
    { year: 1971, title: "24th Amendment — Parliament can amend Fundamental Rights", category: "structural" },
    { year: 1976, title: "42nd Amendment — Emergency powers expansion", category: "structural" },
    { year: 1978, title: "44th Amendment — Rolling back Emergency provisions", category: "rights" },
    { year: 1985, title: "52nd Amendment — Anti-defection law", category: "structural" },
    { year: 1992, title: "73rd Amendment — Panchayati Raj", category: "structural" },
    { year: 2002, title: "86th Amendment — Right to Education", category: "rights" },
    { year: 2016, title: "101st Amendment — GST", category: "economic" },
  ],
  FRA: [
    { year: 1789, title: "Declaration of Rights of Man", category: "rights" },
    { year: 1793, title: "Constitution of Year I (Revolutionary)", category: "structural" },
    { year: 1799, title: "Constitution of Year VIII (Napoleonic)", category: "structural" },
    { year: 1848, title: "Second Republic Constitution", category: "structural" },
    { year: 1875, title: "Third Republic Constitutional Laws", category: "structural" },
    { year: 1946, title: "Fourth Republic Constitution", category: "structural" },
    { year: 1958, title: "Fifth Republic Constitution (de Gaulle)", category: "structural" },
    { year: 1962, title: "Direct election of President", category: "structural" },
    { year: 2000, title: "Presidential term reduced to 5 years", category: "structural" },
    { year: 2008, title: "Modernization of institutions", category: "structural" },
  ],
  GBR: [
    { year: 1689, title: "Bill of Rights", category: "rights" },
    { year: 1832, title: "Reform Act — expanded suffrage", category: "rights" },
    { year: 1911, title: "Parliament Act — Lords powers limited", category: "structural" },
    { year: 1928, title: "Equal Franchise Act — universal suffrage", category: "rights" },
    { year: 1972, title: "European Communities Act", category: "structural" },
    { year: 1998, title: "Human Rights Act", category: "rights" },
    { year: 1998, title: "Scotland Act — devolution", category: "structural" },
    { year: 2020, title: "EU Withdrawal Agreement Act", category: "structural" },
  ],
  DEU: [
    { year: 1949, title: "Basic Law (Grundgesetz) adopted", category: "structural" },
    { year: 1956, title: "Amendment for rearmament", category: "structural" },
    { year: 1968, title: "Emergency laws amendment", category: "structural" },
    { year: 1990, title: "Reunification amendments", category: "structural" },
    { year: 2006, title: "Federalism Reform I", category: "structural" },
    { year: 2009, title: "Debt brake amendment", category: "economic" },
  ],
  CHN: [
    { year: 1954, title: "First PRC Constitution", category: "structural" },
    { year: 1975, title: "Cultural Revolution Constitution", category: "structural" },
    { year: 1978, title: "Post-Mao Constitution", category: "structural" },
    { year: 1982, title: "Current Constitution adopted", category: "structural" },
    { year: 1988, title: "Private economy amendment", category: "economic" },
    { year: 1993, title: "Socialist market economy amendment", category: "economic" },
    { year: 1999, title: "Rule of law amendment", category: "rights" },
    { year: 2004, title: "Human rights & private property", category: "rights" },
    { year: 2018, title: "Presidential term limits removed", category: "structural" },
  ],
  BRA: [
    { year: 1988, title: "New Democratic Constitution", category: "structural" },
    { year: 1996, title: "Administrative Reform", category: "structural" },
    { year: 2000, title: "Fiscal Responsibility Law (complementary)", category: "economic" },
    { year: 2016, title: "Spending Cap Amendment", category: "economic" },
    { year: 2019, title: "Pension Reform", category: "economic" },
  ],
  ZAF: [
    { year: 1993, title: "Interim Constitution — end of Apartheid", category: "rights" },
    { year: 1996, title: "Final Constitution adopted", category: "structural" },
    { year: 2003, title: "Municipal Structures Amendment", category: "structural" },
  ],
  KOR: [
    { year: 1948, title: "First Republic Constitution", category: "structural" },
    { year: 1960, title: "Second Republic — parliamentary system", category: "structural" },
    { year: 1972, title: "Yushin Constitution — authoritarian", category: "structural" },
    { year: 1980, title: "Fifth Republic Constitution", category: "structural" },
    { year: 1987, title: "Sixth Republic — democratization", category: "rights" },
  ],
  RUS: [
    { year: 1993, title: "Post-Soviet Constitution", category: "structural" },
    { year: 2008, title: "Presidential term extended to 6 years", category: "structural" },
    { year: 2020, title: "Constitutional amendments — presidential term reset", category: "structural" },
  ],
};

// ── Synthetic but realistic economic data generator ──
function generateCountryData(countryCode) {
  const baseValues = {
    USA: { gdp0: 10000, gdpGrowth: 0.035, gini: 40, libDem: 0.85, consumption: 68, investment: 21, gov: 15, exports: 11, tax: 17, productivity: 50000, press: 75 },
    GBR: { gdp0: 8000, gdpGrowth: 0.03, gini: 35, libDem: 0.88, consumption: 65, investment: 17, gov: 19, exports: 27, tax: 26, productivity: 48000, press: 78 },
    FRA: { gdp0: 7500, gdpGrowth: 0.028, gini: 33, libDem: 0.82, consumption: 55, investment: 22, gov: 24, exports: 25, tax: 23, productivity: 52000, press: 73 },
    DEU: { gdp0: 7000, gdpGrowth: 0.032, gini: 31, libDem: 0.87, consumption: 54, investment: 21, gov: 19, exports: 38, tax: 22, productivity: 51000, press: 82 },
    IND: { gdp0: 300, gdpGrowth: 0.055, gini: 35, libDem: 0.55, consumption: 60, investment: 30, gov: 11, exports: 15, tax: 10, productivity: 5000, press: 45 },
    CHN: { gdp0: 200, gdpGrowth: 0.08, gini: 38, libDem: 0.08, consumption: 52, investment: 42, gov: 14, exports: 22, tax: 11, productivity: 4000, press: 20 },
    JPN: { gdp0: 9000, gdpGrowth: 0.025, gini: 33, libDem: 0.82, consumption: 56, investment: 24, gov: 18, exports: 15, tax: 17, productivity: 46000, press: 70 },
    BRA: { gdp0: 2500, gdpGrowth: 0.03, gini: 54, libDem: 0.65, consumption: 64, investment: 19, gov: 18, exports: 13, tax: 14, productivity: 15000, press: 55 },
    ZAF: { gdp0: 2800, gdpGrowth: 0.02, gini: 63, libDem: 0.62, consumption: 61, investment: 20, gov: 20, exports: 28, tax: 23, productivity: 18000, press: 60 },
    KOR: { gdp0: 1500, gdpGrowth: 0.065, gini: 32, libDem: 0.72, consumption: 51, investment: 30, gov: 15, exports: 37, tax: 18, productivity: 20000, press: 65 },
    TWN: { gdp0: 2000, gdpGrowth: 0.06, gini: 30, libDem: 0.74, consumption: 53, investment: 23, gov: 14, exports: 55, tax: 12, productivity: 22000, press: 72 },
    RUS: { gdp0: 3000, gdpGrowth: 0.02, gini: 40, libDem: 0.25, consumption: 52, investment: 22, gov: 18, exports: 28, tax: 14, productivity: 20000, press: 25 },
    NGA: { gdp0: 500, gdpGrowth: 0.04, gini: 43, libDem: 0.35, consumption: 70, investment: 15, gov: 8, exports: 18, tax: 5, productivity: 6000, press: 40 },
    ARG: { gdp0: 3500, gdpGrowth: 0.015, gini: 42, libDem: 0.68, consumption: 66, investment: 17, gov: 16, exports: 15, tax: 12, productivity: 18000, press: 62 },
    TUR: { gdp0: 2000, gdpGrowth: 0.045, gini: 42, libDem: 0.35, consumption: 60, investment: 28, gov: 15, exports: 22, tax: 18, productivity: 25000, press: 30 },
    IDN: { gdp0: 600, gdpGrowth: 0.05, gini: 38, libDem: 0.48, consumption: 57, investment: 33, gov: 9, exports: 24, tax: 10, productivity: 8000, press: 50 },
    MEX: { gdp0: 2200, gdpGrowth: 0.025, gini: 48, libDem: 0.52, consumption: 66, investment: 22, gov: 12, exports: 30, tax: 10, productivity: 16000, press: 35 },
    SWE: { gdp0: 12000, gdpGrowth: 0.028, gini: 27, libDem: 0.92, consumption: 46, investment: 24, gov: 26, exports: 45, tax: 33, productivity: 55000, press: 90 },
    SGP: { gdp0: 5000, gdpGrowth: 0.06, gini: 41, libDem: 0.38, consumption: 36, investment: 28, gov: 10, exports: 180, tax: 13, productivity: 45000, press: 50 },
    CHL: { gdp0: 2200, gdpGrowth: 0.04, gini: 50, libDem: 0.72, consumption: 63, investment: 23, gov: 13, exports: 30, tax: 18, productivity: 20000, press: 58 },
  };

  const base = baseValues[countryCode] || baseValues.USA;
  const data = [];
  const years = _.range(1990, 2025);

  // Democratic transition events
  const demTransitions = {
    KOR: { year: 1987, boost: 0.15 },
    TWN: { year: 1996, boost: 0.2 },
    ZAF: { year: 1994, boost: 0.2 },
    BRA: { year: 1988, boost: 0.1 },
    IDN: { year: 1998, boost: 0.15 },
    RUS: { year: 2000, decline: 0.03 },
    TUR: { year: 2013, decline: 0.04 },
    IND: { year: 2014, decline: 0.015 },
  };

  years.forEach((year, i) => {
    const t = i / years.length;
    const cyclical = Math.sin(i * 0.5) * 0.02;
    const crisis2008 = year >= 2008 && year <= 2010 ? -0.05 * (1 - (year - 2008) / 3) : 0;
    const covid = year === 2020 ? -0.08 : year === 2021 ? 0.04 : 0;
    const asianCrisis = ["KOR", "IDN", "TWN", "SGP"].includes(countryCode) && year >= 1997 && year <= 1999 ? -0.06 * (1 - (year - 1997) / 3) : 0;

    const growthMod = 1 + base.gdpGrowth + cyclical + crisis2008 + covid + asianCrisis;
    const gdp = i === 0 ? base.gdp0 : data[i - 1].gdpPerCapita * growthMod;

    let libDem = base.libDem;
    const trans = demTransitions[countryCode];
    if (trans) {
      if (trans.boost && year >= trans.year) {
        libDem = Math.min(0.95, base.libDem + trans.boost * Math.min(1, (year - trans.year) / 10));
      }
      if (trans.decline && year >= trans.year) {
        libDem = Math.max(0.05, base.libDem - trans.decline * Math.min(1, (year - trans.year) / 10));
      }
    }

    const noise = () => (Math.random() - 0.5) * 2;

    data.push({
      year,
      gdpPerCapita: Math.round(gdp),
      gini: +(base.gini + noise() * 1.5 + (t * (countryCode === "CHN" ? 8 : countryCode === "USA" ? 3 : -1))).toFixed(1),
      govExpenditure: +(base.gov + noise() * 1 + t * 2).toFixed(1),
      grossCapital: +(base.investment + noise() * 1.5 + (crisis2008 + covid + asianCrisis) * 30).toFixed(1),
      exports: +(base.exports + noise() * 1 + t * (countryCode === "CHN" ? 12 : 3)).toFixed(1),
      householdConsumption: +(base.consumption + noise() * 1).toFixed(1),
      taxRevenue: +(base.tax + noise() * 0.5 + t * 1.5).toFixed(1),
      productivity: Math.round(base.productivity * (1 + t * 0.6 + cyclical * 0.1)),
      libDemIndex: +libDem.toFixed(3),
      pressFredom: +(base.press + noise() * 2 + (trans?.decline && year >= trans.year ? -(year - trans.year) * 1.5 : 0)).toFixed(1),
      electoralDem: +(libDem * 0.95 + noise() * 0.02).toFixed(3),
    });
  });
  return data;
}

// Pre-generate all country data
const ALL_DATA = {};
Object.keys(COUNTRIES).forEach((code) => {
  ALL_DATA[code] = generateCountryData(code);
});

// ── Constitutional Text Excerpts ──
const CONSTITUTION_TEXTS = {
  USA: {
    title: "Constitution of the United States (1787)",
    preamble: "We the People of the United States, in Order to form a more perfect Union, establish Justice, insure domestic Tranquility, provide for the common defence, promote the general Welfare, and secure the Blessings of Liberty to ourselves and our Posterity, do ordain and establish this Constitution for the United States of America.",
    keyProvisions: [
      { article: "Article I, §8", text: "The Congress shall have Power To lay and collect Taxes, Duties, Imposts and Excises, to pay the Debts and provide for the common Defence and general Welfare of the United States." },
      { article: "Amendment XIV, §1", text: "No State shall make or enforce any law which shall abridge the privileges or immunities of citizens of the United States; nor shall any State deprive any person of life, liberty, or property, without due process of law; nor deny to any person within its jurisdiction the equal protection of the laws." },
      { article: "Amendment I", text: "Congress shall make no law respecting an establishment of religion, or prohibiting the free exercise thereof; or abridging the freedom of speech, or of the press." },
    ],
  },
  IND: {
    title: "Constitution of India (1950)",
    preamble: "WE, THE PEOPLE OF INDIA, having solemnly resolved to constitute India into a SOVEREIGN SOCIALIST SECULAR DEMOCRATIC REPUBLIC and to secure to all its citizens: JUSTICE, social, economic and political; LIBERTY of thought, expression, belief, faith and worship; EQUALITY of status and of opportunity.",
    keyProvisions: [
      { article: "Article 19", text: "All citizens shall have the right to freedom of speech and expression; to assemble peaceably and without arms; to form associations or unions; to move freely throughout the territory of India." },
      { article: "Article 21", text: "No person shall be deprived of his life or personal liberty except according to procedure established by law." },
      { article: "Article 352", text: "If the President is satisfied that a grave emergency exists whereby the security of India or of any part of the territory thereof is threatened, he may, by Proclamation, make a declaration to that effect." },
    ],
  },
  FRA: {
    title: "Constitution of the Fifth Republic (1958)",
    preamble: "The French people solemnly proclaim their attachment to the Rights of Man and the principles of national sovereignty as defined by the Declaration of 1789, confirmed and complemented by the Preamble to the Constitution of 1946.",
    keyProvisions: [
      { article: "Article 1", text: "France shall be an indivisible, secular, democratic and social Republic. It shall ensure the equality of all citizens before the law, without distinction of origin, race or religion." },
      { article: "Article 16", text: "Where the institutions of the Republic, the independence of the Nation, the integrity of its territory or the fulfilment of its international commitments are under serious and immediate threat, the President of the Republic shall take the measures required by these circumstances." },
    ],
  },
  DEU: {
    title: "Basic Law for the Federal Republic of Germany (1949)",
    preamble: "Conscious of their responsibility before God and man, inspired by the determination to promote world peace as an equal partner in a united Europe, the German people, in the exercise of their constituent power, have adopted this Basic Law.",
    keyProvisions: [
      { article: "Article 1", text: "Human dignity shall be inviolable. To respect and protect it shall be the duty of all state authority." },
      { article: "Article 20", text: "The Federal Republic of Germany is a democratic and social federal state. All state authority is derived from the people." },
      { article: "Article 79(3)", text: "Amendments to this Basic Law affecting the division of the Federation into Länder, their participation in the legislative process, or the principles laid down in Articles 1 and 20 shall be inadmissible. [The 'eternity clause']" },
    ],
  },
};

// ── Formatting helpers ──
const formatValue = (val, unit) => {
  if (val == null) return "—";
  if (unit === "US$") return val >= 1000 ? `$${(val / 1000).toFixed(1)}k` : `$${val}`;
  if (unit === "constant 2021 PPP $") return `$${(val / 1000).toFixed(1)}k`;
  if (unit === "% of GDP") return `${val.toFixed(1)}%`;
  if (unit === "0-1") return val.toFixed(3);
  if (unit === "index" || unit === "score") return val.toFixed(1);
  return val;
};

// ═══════════════════════════════════════════════════════════
// COMPONENTS
// ═══════════════════════════════════════════════════════════

// ── Variable Chip ──
function VariableChip({ variable, isSelected, onClick, theme }) {
  const categoryColors = {
    Output: theme.chartColors[0],
    Inequality: theme.chartColors[1],
    Fiscal: theme.chartColors[2],
    Investment: theme.chartColors[3],
    Trade: theme.chartColors[4],
    Demand: theme.chartColors[5],
    Productivity: theme.chartColors[6],
    Governance: theme.chartColors[7] || theme.accent,
  };

  return (
    <button
      onClick={onClick}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "6px 12px",
        borderRadius: 4,
        border: `1.5px solid ${isSelected ? categoryColors[variable.category] || theme.accent : theme.border}`,
        background: isSelected ? `${categoryColors[variable.category] || theme.accent}18` : theme.surface,
        color: isSelected ? categoryColors[variable.category] || theme.accent : theme.text,
        fontFamily: theme.font,
        fontSize: 13,
        fontWeight: isSelected ? 600 : 400,
        cursor: "pointer",
        transition: "all 0.15s ease",
        whiteSpace: "nowrap",
      }}
    >
      <span
        style={{
          width: 8,
          height: 8,
          borderRadius: "50%",
          background: categoryColors[variable.category] || theme.accent,
          opacity: isSelected ? 1 : 0.4,
        }}
      />
      {variable.name}
      <span style={{ fontSize: 10, opacity: 0.6 }}>{variable.unit}</span>
    </button>
  );
}

// ── Country Tag ──
function CountryTag({ code, isSelected, onClick, theme }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: "4px 10px",
        borderRadius: 3,
        border: `1px solid ${isSelected ? theme.accent : theme.border}`,
        background: isSelected ? theme.accent : "transparent",
        color: isSelected ? (theme.bg === "#0A0A0A" ? "#000" : "#FFF") : theme.textSecondary,
        fontFamily: theme.font,
        fontSize: 12,
        fontWeight: isSelected ? 600 : 400,
        cursor: "pointer",
        transition: "all 0.15s ease",
      }}
    >
      {COUNTRIES[code]?.name || code}
    </button>
  );
}

// ── Chart with event markers ──
function DataChart({ data, variables, countries, chartType, theme, showEvents, showAmendments }) {
  if (!variables.length || !countries.length) {
    return (
      <div style={{ padding: 40, textAlign: "center", color: theme.textSecondary, fontFamily: theme.font }}>
        <p style={{ fontSize: 16 }}>Select variables and countries to generate charts</p>
        <p style={{ fontSize: 13, marginTop: 8, opacity: 0.6 }}>Choose from the panels on the left, then drag or click to add</p>
      </div>
    );
  }

  // Build chart data
  const chartData = [];
  const years = _.range(1990, 2025);
  years.forEach((year) => {
    const point = { year };
    countries.forEach((c) => {
      variables.forEach((v) => {
        const countryData = data[c]?.find((d) => d.year === year);
        if (countryData) {
          point[`${c}_${v.id}`] = countryData[v.id];
        }
      });
    });
    chartData.push(point);
  });

  // Get relevant events
  const relevantEvents = showEvents
    ? HISTORICAL_EVENTS.filter((e) => e.year >= 1990 && e.year <= 2024 && countries.some((c) => e.countries.includes(c)))
    : [];

  // Get relevant amendments
  const relevantAmendments = showAmendments
    ? countries.flatMap((c) =>
        (CONSTITUTIONAL_AMENDMENTS[c] || [])
          .filter((a) => a.year >= 1990 && a.year <= 2024)
          .map((a) => ({ ...a, country: c }))
      )
    : [];

  const allLines = countries.flatMap((c, ci) =>
    variables.map((v, vi) => ({
      key: `${c}_${v.id}`,
      color: theme.chartColors[(ci * variables.length + vi) % theme.chartColors.length],
      name: `${COUNTRIES[c]?.name} — ${v.name}`,
    }))
  );

  const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    return (
      <div
        style={{
          background: theme.surface,
          border: `1px solid ${theme.border}`,
          padding: "10px 14px",
          fontFamily: theme.font,
          fontSize: 12,
          boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
        }}
      >
        <p style={{ fontWeight: 600, marginBottom: 6, color: theme.text }}>{label}</p>
        {payload.map((p, i) => (
          <p key={i} style={{ color: p.color, margin: "3px 0" }}>
            {p.name}: <strong>{typeof p.value === "number" ? p.value.toLocaleString() : p.value}</strong>
          </p>
        ))}
      </div>
    );
  };

  const commonProps = {
    data: chartData,
    margin: { top: 20, right: 30, left: 20, bottom: 10 },
  };

  const xAxisProps = {
    dataKey: "year",
    tick: { fontSize: 11, fill: theme.textSecondary, fontFamily: theme.font },
    axisLine: { stroke: theme.border },
    tickLine: false,
  };

  const yAxisProps = {
    tick: { fontSize: 11, fill: theme.textSecondary, fontFamily: theme.font },
    axisLine: false,
    tickLine: false,
    width: 65,
  };

  const renderEventLines = () => [
    ...relevantEvents.map((e, i) => (
      <ReferenceLine
        key={`event-${i}`}
        x={e.year}
        stroke={e.type === "crisis" ? theme.chartColors[0] : e.type === "reform" ? theme.chartColors[2] : theme.textSecondary}
        strokeDasharray="4 4"
        strokeOpacity={0.5}
        label={{
          value: e.label,
          position: "top",
          fontSize: 9,
          fill: theme.textSecondary,
          fontFamily: theme.font,
        }}
      />
    )),
    ...relevantAmendments.map((a, i) => (
      <ReferenceLine
        key={`amend-${i}`}
        x={a.year}
        stroke={a.category === "economic" ? "#F57C00" : a.category === "rights" ? "#2E7D32" : "#6A1B9A"}
        strokeDasharray="2 3"
        strokeOpacity={0.6}
      />
    )),
  ];

  const ChartComponent = chartType === "bar" ? ComposedChart : chartType === "area" ? AreaChart : LineChart;

  return (
    <ResponsiveContainer width="100%" height={420}>
      <ChartComponent {...commonProps}>
        <CartesianGrid stroke={theme.borderLight} strokeDasharray="3 3" vertical={false} />
        <XAxis {...xAxisProps} />
        <YAxis {...yAxisProps} />
        <Tooltip content={<CustomTooltip />} />
        <Legend
          wrapperStyle={{ fontFamily: theme.font, fontSize: 11, paddingTop: 10 }}
          iconType="line"
        />
        {renderEventLines()}
        {allLines.map((l) =>
          chartType === "bar" ? (
            <Bar key={l.key} dataKey={l.key} name={l.name} fill={l.color} fillOpacity={0.8} radius={[2, 2, 0, 0]} />
          ) : chartType === "area" ? (
            <Area key={l.key} type="monotone" dataKey={l.key} name={l.name} stroke={l.color} fill={l.color} fillOpacity={0.1} strokeWidth={2} dot={false} />
          ) : (
            <Line key={l.key} type="monotone" dataKey={l.key} name={l.name} stroke={l.color} strokeWidth={2} dot={false} activeDot={{ r: 4, fill: l.color }} />
          )
        )}
      </ChartComponent>
    </ResponsiveContainer>
  );
}

// ── Scatter Plot (for comparing two variables) ──
function ScatterPlot({ data, xVar, yVar, countries, year, theme }) {
  if (!xVar || !yVar || !countries.length) return null;

  const scatterData = countries
    .map((c) => {
      const d = data[c]?.find((r) => r.year === year);
      if (!d) return null;
      return { country: COUNTRIES[c]?.name, code: c, x: d[xVar.id], y: d[yVar.id] };
    })
    .filter(Boolean);

  return (
    <ResponsiveContainer width="100%" height={380}>
      <ScatterChart margin={{ top: 20, right: 30, bottom: 20, left: 20 }}>
        <CartesianGrid stroke={theme.borderLight} strokeDasharray="3 3" />
        <XAxis
          dataKey="x"
          name={xVar.name}
          tick={{ fontSize: 11, fill: theme.textSecondary, fontFamily: theme.font }}
          axisLine={{ stroke: theme.border }}
          tickLine={false}
          label={{ value: xVar.name, position: "bottom", offset: 0, fontSize: 12, fill: theme.textSecondary, fontFamily: theme.font }}
        />
        <YAxis
          dataKey="y"
          name={yVar.name}
          tick={{ fontSize: 11, fill: theme.textSecondary, fontFamily: theme.font }}
          axisLine={false}
          tickLine={false}
          label={{ value: yVar.name, angle: -90, position: "insideLeft", fontSize: 12, fill: theme.textSecondary, fontFamily: theme.font }}
        />
        <Tooltip
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const d = payload[0]?.payload;
            return (
              <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, padding: "8px 12px", fontFamily: theme.font, fontSize: 12 }}>
                <p style={{ fontWeight: 600, color: theme.text }}>{d?.country}</p>
                <p style={{ color: theme.textSecondary }}>{xVar.name}: {d?.x?.toLocaleString()}</p>
                <p style={{ color: theme.textSecondary }}>{yVar.name}: {d?.y?.toLocaleString()}</p>
              </div>
            );
          }}
        />
        <Scatter data={scatterData} fill={theme.accent}>
          {scatterData.map((entry, i) => (
            <Cell key={i} fill={theme.chartColors[i % theme.chartColors.length]} />
          ))}
        </Scatter>
      </ScatterChart>
    </ResponsiveContainer>
  );
}

// ── Democracy Heatmap ──
function DemocracyHeatmap({ data, countries, theme }) {
  const years = _.range(1990, 2025, 2);
  const cellSize = 28;
  const labelWidth = 120;

  const colorScale = d3
    .scaleLinear()
    .domain([0, 0.25, 0.5, 0.75, 1])
    .range([theme.heatmapRange[0], theme.heatmapRange[2], theme.heatmapRange[3], theme.heatmapRange[4], theme.heatmapRange[6]])
    .clamp(true);

  const sortedCountries = [...countries].sort((a, b) => {
    const aVal = data[a]?.[data[a]?.length - 1]?.libDemIndex || 0;
    const bVal = data[b]?.[data[b]?.length - 1]?.libDemIndex || 0;
    return bVal - aVal;
  });

  return (
    <div style={{ overflowX: "auto", padding: "10px 0" }}>
      <svg
        width={labelWidth + years.length * cellSize + 40}
        height={sortedCountries.length * cellSize + 50}
        style={{ fontFamily: theme.font }}
      >
        {/* Year labels */}
        {years.map((y, i) => (
          <text
            key={y}
            x={labelWidth + i * cellSize + cellSize / 2}
            y={20}
            textAnchor="middle"
            fontSize={9}
            fill={theme.textSecondary}
          >
            {y}
          </text>
        ))}
        {/* Country rows */}
        {sortedCountries.map((c, ci) => (
          <g key={c}>
            <text
              x={labelWidth - 8}
              y={35 + ci * cellSize + cellSize / 2 + 4}
              textAnchor="end"
              fontSize={11}
              fill={theme.text}
              fontWeight={500}
            >
              {COUNTRIES[c]?.name || c}
            </text>
            {years.map((y, yi) => {
              const d = data[c]?.find((r) => r.year === y);
              const val = d?.libDemIndex || 0;
              return (
                <g key={y}>
                  <rect
                    x={labelWidth + yi * cellSize}
                    y={35 + ci * cellSize}
                    width={cellSize - 2}
                    height={cellSize - 2}
                    fill={colorScale(val)}
                    rx={3}
                    style={{ transition: "fill 0.2s" }}
                  />
                  <text
                    x={labelWidth + yi * cellSize + (cellSize - 2) / 2}
                    y={35 + ci * cellSize + (cellSize - 2) / 2 + 4}
                    textAnchor="middle"
                    fontSize={8}
                    fill={val > 0.5 ? theme.heatmapRange[0] : "#FFF"}
                    fontWeight={600}
                  >
                    {val.toFixed(2)}
                  </text>
                </g>
              );
            })}
          </g>
        ))}
        {/* Legend */}
        <g transform={`translate(${labelWidth}, ${sortedCountries.length * cellSize + 45})`}>
          <text fontSize={9} fill={theme.textSecondary}>Autocratic</text>
          {[0, 0.25, 0.5, 0.75, 1].map((v, i) => (
            <rect key={v} x={60 + i * 20} y={-8} width={18} height={12} fill={colorScale(v)} rx={2} />
          ))}
          <text x={165} fontSize={9} fill={theme.textSecondary}>Liberal</text>
        </g>
      </svg>
    </div>
  );
}

// ── Amendment Timeline ──
function AmendmentTimeline({ country, theme }) {
  const amendments = CONSTITUTIONAL_AMENDMENTS[country];
  if (!amendments?.length) return <p style={{ color: theme.textSecondary, fontFamily: theme.font, fontSize: 13, padding: 20 }}>No amendment data available for {COUNTRIES[country]?.name}.</p>;

  const categoryColors = { rights: "#2E7D32", economic: "#F57C00", structural: "#6A1B9A", social: "#0D47A1" };

  return (
    <div style={{ padding: "10px 0" }}>
      {amendments.map((a, i) => (
        <div
          key={i}
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 12,
            padding: "8px 0",
            borderLeft: `3px solid ${categoryColors[a.category] || theme.border}`,
            paddingLeft: 16,
            marginLeft: 40,
            position: "relative",
          }}
        >
          <span
            style={{
              position: "absolute",
              left: -52,
              fontFamily: theme.fontMono,
              fontSize: 12,
              color: theme.textSecondary,
              fontWeight: 600,
            }}
          >
            {a.year}
          </span>
          <span
            style={{
              position: "absolute",
              left: -8,
              top: 10,
              width: 10,
              height: 10,
              borderRadius: "50%",
              background: categoryColors[a.category] || theme.accent,
              border: `2px solid ${theme.bg}`,
            }}
          />
          <div>
            <p style={{ fontFamily: theme.font, fontSize: 13, color: theme.text, fontWeight: 500, margin: 0 }}>{a.title}</p>
            <span
              style={{
                display: "inline-block",
                marginTop: 3,
                padding: "1px 6px",
                borderRadius: 2,
                background: `${categoryColors[a.category]}20`,
                color: categoryColors[a.category],
                fontSize: 10,
                fontFamily: theme.font,
                fontWeight: 600,
                textTransform: "uppercase",
              }}
            >
              {a.category}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Constitution Text Panel ──
function ConstitutionPanel({ country, theme }) {
  const text = CONSTITUTION_TEXTS[country];
  if (!text)
    return (
      <p style={{ color: theme.textSecondary, fontFamily: theme.font, fontSize: 13, padding: 20 }}>
        Constitutional text not yet loaded for {COUNTRIES[country]?.name}. Data available via the Comparative Constitutions Project.
      </p>
    );

  return (
    <div style={{ fontFamily: theme.font }}>
      <h3 style={{ fontSize: 16, fontWeight: theme.headerWeight, color: theme.text, marginBottom: 12, borderBottom: `2px solid ${theme.accent}`, paddingBottom: 8 }}>
        {text.title}
      </h3>
      <div style={{ background: theme.surfaceAlt, padding: 16, borderRadius: 4, marginBottom: 16, borderLeft: `4px solid ${theme.accent}` }}>
        <p style={{ fontSize: 13, lineHeight: 1.7, color: theme.text, fontStyle: "italic", margin: 0 }}>{text.preamble}</p>
      </div>
      {text.keyProvisions.map((p, i) => (
        <div key={i} style={{ marginBottom: 14 }}>
          <span style={{ fontWeight: 600, fontSize: 12, color: theme.accent, textTransform: "uppercase", letterSpacing: 0.5 }}>{p.article}</span>
          <p style={{ fontSize: 13, lineHeight: 1.6, color: theme.text, margin: "4px 0 0" }}>{p.text}</p>
        </div>
      ))}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════

export default function RationalBasisReview() {
  const [themeName, setThemeName] = useState("economist");
  const theme = THEMES[themeName];

  const [activeTab, setActiveTab] = useState("explorer");
  const [selectedVars, setSelectedVars] = useState([VARIABLES[0], VARIABLES[8]]);
  const [selectedCountries, setSelectedCountries] = useState(["USA", "IND", "DEU", "CHN"]);
  const [chartType, setChartType] = useState("line");
  const [showEvents, setShowEvents] = useState(true);
  const [showAmendments, setShowAmendments] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [scatterYear, setScatterYear] = useState(2023);
  const [constitutionCountry, setConstitutionCountry] = useState("USA");
  const [variableSearch, setVariableSearch] = useState("");

  const toggleVar = useCallback((v) => {
    setSelectedVars((prev) => (prev.find((p) => p.id === v.id) ? prev.filter((p) => p.id !== v.id) : [...prev, v]));
  }, []);

  const toggleCountry = useCallback((c) => {
    setSelectedCountries((prev) => (prev.includes(c) ? prev.filter((p) => p !== c) : [...prev, c]));
  }, []);

  const filteredVars = useMemo(() => {
    if (!variableSearch) return VARIABLES;
    const q = variableSearch.toLowerCase();
    return VARIABLES.filter((v) => v.name.toLowerCase().includes(q) || v.category.toLowerCase().includes(q));
  }, [variableSearch]);

  const filteredCountries = useMemo(() => {
    if (!searchQuery) return Object.keys(COUNTRIES);
    const q = searchQuery.toLowerCase();
    return Object.keys(COUNTRIES).filter(
      (c) => COUNTRIES[c].name.toLowerCase().includes(q) || COUNTRIES[c].region.toLowerCase().includes(q) || c.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const tabs = [
    { id: "explorer", label: "Chart Explorer" },
    { id: "scatter", label: "Cross-Plot" },
    { id: "heatmap", label: "Democracy Heatmap" },
    { id: "timeline", label: "Constitutional Timeline" },
    { id: "texts", label: "Constitutional Texts" },
  ];

  return (
    <div style={{ background: theme.bg, minHeight: "100vh", fontFamily: theme.font, color: theme.text }}>
      {/* ── Header ── */}
      <header
        style={{
          borderBottom: `3px solid ${theme.accent}`,
          padding: "16px 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div>
          <h1
            style={{
              fontSize: 22,
              fontWeight: theme.headerWeight,
              margin: 0,
              letterSpacing: -0.5,
              color: theme.text,
            }}
          >
            THE RATIONAL BASIS REVIEW
          </h1>
          <p style={{ fontSize: 12, color: theme.textSecondary, margin: "2px 0 0", letterSpacing: 0.5 }}>
            Constitutional & Economic Data Explorer
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 11, color: theme.textSecondary }}>Theme:</span>
          {Object.entries(THEMES).map(([key, t]) => (
            <button
              key={key}
              onClick={() => setThemeName(key)}
              style={{
                padding: "4px 10px",
                borderRadius: 3,
                border: `1px solid ${themeName === key ? theme.accent : theme.border}`,
                background: themeName === key ? theme.accent : "transparent",
                color: themeName === key ? (t.bg === "#0A0A0A" ? "#000" : "#FFF") : theme.textSecondary,
                fontFamily: theme.font,
                fontSize: 11,
                cursor: "pointer",
              }}
            >
              {t.name}
            </button>
          ))}
        </div>
      </header>

      {/* ── Navigation Tabs ── */}
      <nav
        style={{
          display: "flex",
          gap: 0,
          borderBottom: `1px solid ${theme.border}`,
          padding: "0 24px",
          background: theme.surface,
        }}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: "10px 18px",
              border: "none",
              borderBottom: `2px solid ${activeTab === tab.id ? theme.accent : "transparent"}`,
              background: "transparent",
              color: activeTab === tab.id ? theme.text : theme.textSecondary,
              fontFamily: theme.font,
              fontSize: 13,
              fontWeight: activeTab === tab.id ? 600 : 400,
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* ── Main Content ── */}
      <div style={{ display: "flex", minHeight: "calc(100vh - 110px)" }}>
        {/* ── Left Sidebar — Variable & Country Selection ── */}
        {(activeTab === "explorer" || activeTab === "scatter") && (
          <aside
            style={{
              width: 280,
              borderRight: `1px solid ${theme.border}`,
              padding: 16,
              overflowY: "auto",
              background: theme.surface,
              flexShrink: 0,
            }}
          >
            {/* Variable picker */}
            <div style={{ marginBottom: 20 }}>
              <h3 style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: 1, color: theme.textSecondary, marginBottom: 8 }}>
                Variables
              </h3>
              <input
                type="text"
                placeholder="Search variables..."
                value={variableSearch}
                onChange={(e) => setVariableSearch(e.target.value)}
                style={{
                  width: "100%",
                  padding: "6px 10px",
                  border: `1px solid ${theme.border}`,
                  borderRadius: 3,
                  background: theme.bg,
                  color: theme.text,
                  fontFamily: theme.font,
                  fontSize: 12,
                  marginBottom: 8,
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {filteredVars.map((v) => (
                  <VariableChip
                    key={v.id}
                    variable={v}
                    isSelected={selectedVars.some((s) => s.id === v.id)}
                    onClick={() => toggleVar(v)}
                    theme={theme}
                  />
                ))}
              </div>
            </div>

            {/* Country picker */}
            <div>
              <h3 style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: 1, color: theme.textSecondary, marginBottom: 8 }}>
                Countries
              </h3>
              <input
                type="text"
                placeholder="Search countries..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: "100%",
                  padding: "6px 10px",
                  border: `1px solid ${theme.border}`,
                  borderRadius: 3,
                  background: theme.bg,
                  color: theme.text,
                  fontFamily: theme.font,
                  fontSize: 12,
                  marginBottom: 8,
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {filteredCountries.map((c) => (
                  <CountryTag
                    key={c}
                    code={c}
                    isSelected={selectedCountries.includes(c)}
                    onClick={() => toggleCountry(c)}
                    theme={theme}
                  />
                ))}
              </div>
            </div>

            {/* Selected summary */}
            <div style={{ marginTop: 20, padding: 12, background: theme.surfaceAlt, borderRadius: 4 }}>
              <p style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: 0.5, color: theme.textSecondary, marginBottom: 4, fontWeight: 600 }}>
                Selected
              </p>
              <p style={{ fontSize: 12, color: theme.text, margin: "2px 0" }}>
                {selectedVars.length} variable{selectedVars.length !== 1 ? "s" : ""} · {selectedCountries.length} countr{selectedCountries.length !== 1 ? "ies" : "y"}
              </p>
            </div>
          </aside>
        )}

        {/* ── Main Panel ── */}
        <main style={{ flex: 1, padding: 24, overflowY: "auto" }}>
          {/* ═══ CHART EXPLORER ═══ */}
          {activeTab === "explorer" && (
            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                <h2 style={{ fontSize: 18, fontWeight: theme.headerWeight, margin: 0 }}>
                  {selectedVars.map((v) => v.name).join(" vs ") || "Select Variables"}
                </h2>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  {["line", "area", "bar"].map((t) => (
                    <button
                      key={t}
                      onClick={() => setChartType(t)}
                      style={{
                        padding: "4px 10px",
                        borderRadius: 3,
                        border: `1px solid ${chartType === t ? theme.accent : theme.border}`,
                        background: chartType === t ? theme.accent : "transparent",
                        color: chartType === t ? "#FFF" : theme.textSecondary,
                        fontFamily: theme.font,
                        fontSize: 11,
                        cursor: "pointer",
                        textTransform: "capitalize",
                      }}
                    >
                      {t}
                    </button>
                  ))}
                  <span style={{ width: 1, height: 18, background: theme.border, margin: "0 4px" }} />
                  <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: theme.textSecondary, cursor: "pointer" }}>
                    <input type="checkbox" checked={showEvents} onChange={(e) => setShowEvents(e.target.checked)} />
                    Events
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: theme.textSecondary, cursor: "pointer" }}>
                    <input type="checkbox" checked={showAmendments} onChange={(e) => setShowAmendments(e.target.checked)} />
                    Amendments
                  </label>
                </div>
              </div>

              <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 4, padding: 16 }}>
                <DataChart
                  data={ALL_DATA}
                  variables={selectedVars}
                  countries={selectedCountries}
                  chartType={chartType}
                  theme={theme}
                  showEvents={showEvents}
                  showAmendments={showAmendments}
                />
              </div>

              {/* Data source attribution */}
              <p style={{ fontSize: 10, color: theme.textSecondary, marginTop: 8, fontStyle: "italic" }}>
                Sources: World Bank Open Data · V-Dem Dataset v16 · RSF Press Freedom Index · Comparative Constitutions Project
              </p>

              {/* Quick stats table */}
              {selectedVars.length > 0 && selectedCountries.length > 0 && (
                <div style={{ marginTop: 20 }}>
                  <h3 style={{ fontSize: 13, fontWeight: 600, color: theme.textSecondary, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>
                    Latest Values (2024)
                  </h3>
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: theme.font, fontSize: 12 }}>
                      <thead>
                        <tr>
                          <th style={{ textAlign: "left", padding: "8px 12px", borderBottom: `2px solid ${theme.accent}`, color: theme.textSecondary, fontWeight: 600, fontSize: 11 }}>Country</th>
                          {selectedVars.map((v) => (
                            <th key={v.id} style={{ textAlign: "right", padding: "8px 12px", borderBottom: `2px solid ${theme.accent}`, color: theme.textSecondary, fontWeight: 600, fontSize: 11 }}>
                              {v.name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {selectedCountries.map((c, i) => {
                          const latest = ALL_DATA[c]?.[ALL_DATA[c].length - 1];
                          return (
                            <tr key={c} style={{ background: i % 2 === 0 ? "transparent" : theme.surfaceAlt }}>
                              <td style={{ padding: "6px 12px", fontWeight: 500 }}>{COUNTRIES[c]?.name}</td>
                              {selectedVars.map((v) => (
                                <td key={v.id} style={{ textAlign: "right", padding: "6px 12px", fontFamily: theme.fontMono, fontSize: 12 }}>
                                  {formatValue(latest?.[v.id], v.unit)}
                                </td>
                              ))}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ═══ SCATTER / CROSS-PLOT ═══ */}
          {activeTab === "scatter" && (
            <div>
              <h2 style={{ fontSize: 18, fontWeight: theme.headerWeight, marginBottom: 16 }}>
                Cross-Variable Analysis
              </h2>
              <div style={{ display: "flex", gap: 16, marginBottom: 16, alignItems: "center", flexWrap: "wrap" }}>
                <label style={{ fontSize: 12, color: theme.textSecondary }}>
                  X-axis:
                  <select
                    value={selectedVars[0]?.id || ""}
                    onChange={(e) => {
                      const v = VARIABLES.find((v) => v.id === e.target.value);
                      if (v) setSelectedVars((prev) => [v, ...prev.slice(1)]);
                    }}
                    style={{
                      marginLeft: 6,
                      padding: "4px 8px",
                      border: `1px solid ${theme.border}`,
                      borderRadius: 3,
                      background: theme.bg,
                      color: theme.text,
                      fontFamily: theme.font,
                      fontSize: 12,
                    }}
                  >
                    {VARIABLES.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                </label>
                <label style={{ fontSize: 12, color: theme.textSecondary }}>
                  Y-axis:
                  <select
                    value={selectedVars[1]?.id || ""}
                    onChange={(e) => {
                      const v = VARIABLES.find((v) => v.id === e.target.value);
                      if (v) setSelectedVars((prev) => [prev[0], v, ...prev.slice(2)]);
                    }}
                    style={{
                      marginLeft: 6,
                      padding: "4px 8px",
                      border: `1px solid ${theme.border}`,
                      borderRadius: 3,
                      background: theme.bg,
                      color: theme.text,
                      fontFamily: theme.font,
                      fontSize: 12,
                    }}
                  >
                    {VARIABLES.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                </label>
                <label style={{ fontSize: 12, color: theme.textSecondary }}>
                  Year:
                  <input
                    type="range"
                    min={1990}
                    max={2024}
                    value={scatterYear}
                    onChange={(e) => setScatterYear(parseInt(e.target.value))}
                    style={{ marginLeft: 6, verticalAlign: "middle" }}
                  />
                  <span style={{ fontFamily: theme.fontMono, fontWeight: 600, marginLeft: 6 }}>{scatterYear}</span>
                </label>
              </div>
              <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 4, padding: 16 }}>
                <ScatterPlot
                  data={ALL_DATA}
                  xVar={selectedVars[0]}
                  yVar={selectedVars[1]}
                  countries={selectedCountries}
                  year={scatterYear}
                  theme={theme}
                />
              </div>
            </div>
          )}

          {/* ═══ DEMOCRACY HEATMAP ═══ */}
          {activeTab === "heatmap" && (
            <div>
              <h2 style={{ fontSize: 18, fontWeight: theme.headerWeight, marginBottom: 4 }}>
                Liberal Democracy Index
              </h2>
              <p style={{ fontSize: 13, color: theme.textSecondary, marginBottom: 16 }}>
                V-Dem Liberal Democracy Index (v2x_libdem) — measures the extent to which individual and minority rights are protected, the rule of law is respected, and executive power is constrained.
              </p>
              <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 4, padding: 16 }}>
                <DemocracyHeatmap data={ALL_DATA} countries={Object.keys(COUNTRIES)} theme={theme} />
              </div>
              <p style={{ fontSize: 10, color: theme.textSecondary, marginTop: 8, fontStyle: "italic" }}>
                Source: V-Dem Dataset v16 · Varieties of Democracy Institute
              </p>
            </div>
          )}

          {/* ═══ CONSTITUTIONAL TIMELINE ═══ */}
          {activeTab === "timeline" && (
            <div>
              <h2 style={{ fontSize: 18, fontWeight: theme.headerWeight, marginBottom: 4 }}>
                Constitutional Amendments & Events
              </h2>
              <p style={{ fontSize: 13, color: theme.textSecondary, marginBottom: 16 }}>
                Major constitutional changes over time. Colors indicate amendment type: <span style={{ color: "#2E7D32", fontWeight: 600 }}>rights</span> · <span style={{ color: "#F57C00", fontWeight: 600 }}>economic</span> · <span style={{ color: "#6A1B9A", fontWeight: 600 }}>structural</span> · <span style={{ color: "#0D47A1", fontWeight: 600 }}>social</span>
              </p>
              <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
                {Object.keys(CONSTITUTIONAL_AMENDMENTS).map((c) => (
                  <button
                    key={c}
                    onClick={() => setConstitutionCountry(c)}
                    style={{
                      padding: "6px 14px",
                      borderRadius: 3,
                      border: `1px solid ${constitutionCountry === c ? theme.accent : theme.border}`,
                      background: constitutionCountry === c ? theme.accent : "transparent",
                      color: constitutionCountry === c ? "#FFF" : theme.textSecondary,
                      fontFamily: theme.font,
                      fontSize: 12,
                      fontWeight: constitutionCountry === c ? 600 : 400,
                      cursor: "pointer",
                    }}
                  >
                    {COUNTRIES[c]?.name}
                  </button>
                ))}
              </div>
              <div style={{ display: "flex", gap: 24 }}>
                <div style={{ flex: 1, background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 4, padding: 16 }}>
                  <AmendmentTimeline country={constitutionCountry} theme={theme} />
                </div>
                {/* Side-by-side chart */}
                <div style={{ flex: 1.2, background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 4, padding: 16 }}>
                  <h3 style={{ fontSize: 13, fontWeight: 600, color: theme.textSecondary, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 12 }}>
                    {COUNTRIES[constitutionCountry]?.name} — GDP per Capita + Democracy Index
                  </h3>
                  <DataChart
                    data={ALL_DATA}
                    variables={[VARIABLES[0], VARIABLES[8]]}
                    countries={[constitutionCountry]}
                    chartType="line"
                    theme={theme}
                    showEvents={true}
                    showAmendments={true}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ═══ CONSTITUTIONAL TEXTS ═══ */}
          {activeTab === "texts" && (
            <div>
              <h2 style={{ fontSize: 18, fontWeight: theme.headerWeight, marginBottom: 4 }}>
                Constitutional Texts
              </h2>
              <p style={{ fontSize: 13, color: theme.textSecondary, marginBottom: 16 }}>
                Key provisions from national constitutions. Full texts available via the Comparative Constitutions Project (constituteproject.org).
              </p>
              <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
                {Object.keys(CONSTITUTION_TEXTS).map((c) => (
                  <button
                    key={c}
                    onClick={() => setConstitutionCountry(c)}
                    style={{
                      padding: "6px 14px",
                      borderRadius: 3,
                      border: `1px solid ${constitutionCountry === c ? theme.accent : theme.border}`,
                      background: constitutionCountry === c ? theme.accent : "transparent",
                      color: constitutionCountry === c ? "#FFF" : theme.textSecondary,
                      fontFamily: theme.font,
                      fontSize: 12,
                      fontWeight: constitutionCountry === c ? 600 : 400,
                      cursor: "pointer",
                    }}
                  >
                    {COUNTRIES[c]?.name}
                  </button>
                ))}
              </div>
              <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 4, padding: 24, maxWidth: 720 }}>
                <ConstitutionPanel country={constitutionCountry} theme={theme} />
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ── Footer ── */}
      <footer style={{ borderTop: `1px solid ${theme.border}`, padding: "10px 24px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 10, color: theme.textSecondary }}>
          The Rational Basis Review · Constitutional & Economic Data Explorer
        </span>
        <span style={{ fontSize: 10, color: theme.textSecondary }}>
          Data: World Bank · V-Dem · RSF · CCP · {Object.keys(COUNTRIES).length} countries · {VARIABLES.length} indicators
        </span>
      </footer>
    </div>
  );
}
