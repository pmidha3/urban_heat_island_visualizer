export interface NeighborhoodProperties {
  GEOID: string;
  tes: number | null;
  pctpov: number | null;
  temp_diff: number | null;
  treecanopy: number | null;
  neighborhood: string | null;
  holc_grade: string | null;
  // Share (0-1) of residents who are people of color (see scripts/add_demographics.py).
  pctpoc: number | null;
  // Other official neighborhoods that cover a good share of this block group,
  // or that it holds a good share of (see scripts/add_city_names.py). Missing
  // for cities named another way (Louisville, Chicago, New York).
  also_includes?: string[] | null;
}

export interface LegendEntry {
  color: string;
  label: string;
}

// Most layers are numeric (temp, %, score); the HOLC layer is a letter grade.
export type LayerValue = number | string | null;

export interface LayerDef {
  key: string;
  label: string;
  description: string;
  getValue: (props: NeighborhoodProperties) => LayerValue;
  getColor: (value: LayerValue) => string;
  legend: LegendEntry[];
}

export const NO_DATA_COLOR = "#cccccc";

// Diverging scale centered on 0: blue = cooler than the urban average,
// red = hotter. Thresholds chosen from the real data's range (-15 to +20).
export function colorForTempDiff(v: LayerValue): string {
  if (typeof v !== "number") return NO_DATA_COLOR;
  if (v > 15) return "#67000d";
  if (v > 10) return "#a50f15";
  if (v > 5) return "#de2d26";
  if (v > 0) return "#fb6a4a";
  if (v > -5) return "#9ecae1";
  if (v > -10) return "#4292c6";
  return "#084594";
}

// Sequential green scale: more canopy = darker green.
export function colorForCanopy(v: LayerValue): string {
  if (typeof v !== "number") return NO_DATA_COLOR;
  if (v > 35) return "#00441b";
  if (v > 25) return "#1b7837";
  if (v > 15) return "#5aae61";
  if (v > 10) return "#a6dba0";
  if (v > 5) return "#d9f0d3";
  return "#f7fcf5";
}

// Sequential pink/purple scale: more poverty = darker.
export function colorForPoverty(v: LayerValue): string {
  if (typeof v !== "number") return NO_DATA_COLOR;
  const pct = v * 100;
  if (pct > 60) return "#7a0177";
  if (pct > 40) return "#c51b8a";
  if (pct > 25) return "#f768a1";
  if (pct > 15) return "#fbb4b9";
  if (pct > 5) return "#feebe2";
  return "#fff7f3";
}

// Sequential blue-purple scale: a larger share of people of color = darker.
// Kept clear of the reds (heat) and pinks (poverty) used by other layers.
export function colorForPeopleOfColor(v: LayerValue): string {
  if (typeof v !== "number") return NO_DATA_COLOR;
  const pct = v * 100;
  if (pct > 90) return "#6e016b";
  if (pct > 75) return "#88419d";
  if (pct > 50) return "#8c6bb1";
  if (pct > 25) return "#8c96c6";
  if (pct > 10) return "#bfd3e6";
  return "#edf8fb";
}

// Brown (bare ground) to teal (leafy). Kept clear of the reds and blues used
// by heat and the green used by canopy, and readable with red-green
// colorblindness. From lowest score to highest.
const EQUITY_COLORS = ["#8c510a", "#d8b365", "#f6e8c3", "#c7eae5", "#5ab4ac", "#01665e"];

// Equity score: higher is better, so low scores (worse equity) are brown.
export function colorForEquityScore(v: LayerValue): string {
  if (typeof v !== "number") return NO_DATA_COLOR;
  if (v < 60) return EQUITY_COLORS[0];
  if (v < 70) return EQUITY_COLORS[1];
  if (v < 80) return EQUITY_COLORS[2];
  if (v < 90) return EQUITY_COLORS[3];
  if (v < 95) return EQUITY_COLORS[4];
  return EQUITY_COLORS[5];
}

// The historic colors used on the original 1930s HOLC "redlining" maps.
export const HOLC_LABELS: Record<string, string> = {
  // In quotation marks because these are HOLC's judgments, not the app's.
  A: '"Best"',
  B: '"Still Desirable"',
  C: '"Definitely Declining"',
  D: '"Hazardous" (redlined)',
};

// False for a city with no 1930s HOLC map in the data at all (not just a
// city where some areas fall outside the surveyed zone).
export function hasHolcGrades(features: Array<{ properties: Pick<NeighborhoodProperties, "holc_grade"> }>): boolean {
  return features.some((f) => f.properties.holc_grade !== null);
}

// Close to the original map's green, blue, yellow, and red, but with D much
// darker than A so the two ends stay apart with red-green colorblindness.
const HOLC_COLORS: Record<string, string> = { A: "#5fb04f", B: "#6fb8d6", C: "#f7f09c", D: "#8e1b2b" };

export function colorForHolcGrade(v: LayerValue): string {
  if (typeof v !== "string") return NO_DATA_COLOR;
  return HOLC_COLORS[v] ?? NO_DATA_COLOR;
}

export const LAYERS: LayerDef[] = [
  {
    key: "temp_diff",
    label: "Heat vs. city average",
    description:
      "How much hotter or cooler each neighborhood runs compared to its city's average, based on surface temperature readings. Red means hotter than average; blue means cooler.",
    getValue: (p) => p.temp_diff,
    getColor: colorForTempDiff,
    legend: [
      { color: colorForTempDiff(15.01), label: ">15°F" },
      { color: colorForTempDiff(10.01), label: "10–15°F" },
      { color: colorForTempDiff(5.01), label: "5–10°F" },
      { color: colorForTempDiff(0.01), label: "0–5°F" },
      { color: colorForTempDiff(-4.99), label: "-5–0°F" },
      { color: colorForTempDiff(-9.99), label: "-10–-5°F" },
      { color: colorForTempDiff(-10.01), label: "<-10°F" },
    ],
  },
  {
    key: "treecanopy",
    label: "Tree canopy coverage",
    description:
      "The share of each neighborhood's land covered by tree canopy, estimated from 2019 aerial imagery. Darker green means more tree cover.",
    getValue: (p) => p.treecanopy,
    getColor: colorForCanopy,
    legend: [
      { color: colorForCanopy(35.01), label: ">35%" },
      { color: colorForCanopy(25.01), label: "25–35%" },
      { color: colorForCanopy(15.01), label: "15–25%" },
      { color: colorForCanopy(10.01), label: "10–15%" },
      { color: colorForCanopy(5.01), label: "5–10%" },
      { color: colorForCanopy(0), label: "0–5%" },
    ],
  },
  {
    key: "pctpov",
    label: "Poverty rate",
    description:
      "The share of residents in each neighborhood living below the poverty line, from U.S. Census data. Darker pink/purple means a higher poverty rate.",
    getValue: (p) => p.pctpov,
    getColor: colorForPoverty,
    legend: [
      { color: colorForPoverty(0.6001), label: ">60%" },
      { color: colorForPoverty(0.4001), label: "40–60%" },
      { color: colorForPoverty(0.2501), label: "25–40%" },
      { color: colorForPoverty(0.1501), label: "15–25%" },
      { color: colorForPoverty(0.0501), label: "5–15%" },
      { color: colorForPoverty(0), label: "0–5%" },
    ],
  },
  {
    key: "pctpoc",
    label: "People of color",
    description:
      "The share of residents in each neighborhood who are people of color (any race or ethnicity other than non-Hispanic white), from U.S. Census estimates. Darker purple means a larger share.",
    getValue: (p) => p.pctpoc,
    getColor: colorForPeopleOfColor,
    legend: [
      { color: colorForPeopleOfColor(0.9001), label: ">90%" },
      { color: colorForPeopleOfColor(0.7501), label: "75–90%" },
      { color: colorForPeopleOfColor(0.5001), label: "50–75%" },
      { color: colorForPeopleOfColor(0.2501), label: "25–50%" },
      { color: colorForPeopleOfColor(0.1001), label: "10–25%" },
      { color: colorForPeopleOfColor(0), label: "0–10%" },
    ],
  },
  {
    key: "holc_grade",
    label: "1930s HOLC grade (redlining)",
    description:
      "The grade assigned to each area in the 1930s by the federal Home Owners' Loan Corporation, from A (\"Best\") to D (\"Hazardous\") — a practice known as redlining that shaped decades of lending and investment. Gray areas fell outside the original survey.",
    getValue: (p) => p.holc_grade,
    getColor: colorForHolcGrade,
    legend: [
      { color: colorForHolcGrade("A"), label: `A — ${HOLC_LABELS.A}` },
      { color: colorForHolcGrade("B"), label: `B — ${HOLC_LABELS.B}` },
      { color: colorForHolcGrade("C"), label: `C — ${HOLC_LABELS.C}` },
      { color: colorForHolcGrade("D"), label: `D — ${HOLC_LABELS.D}` },
      { color: NO_DATA_COLOR, label: "Not mapped in 1930s survey" },
    ],
  },
  {
    key: "tes",
    label: "Tree Equity Score",
    description:
      "American Forests' combined 0–100 score estimating how well tree cover in each neighborhood matches its need, based on heat, income, and demographics. Lower scores (brown) indicate greater need for tree investment; higher scores (teal) mean tree cover already matches need.",
    getValue: (p) => p.tes,
    getColor: colorForEquityScore,
    legend: [
      { color: colorForEquityScore(95), label: "95–100" },
      { color: colorForEquityScore(90), label: "90–95" },
      { color: colorForEquityScore(80), label: "80–90" },
      { color: colorForEquityScore(70), label: "70–80" },
      { color: colorForEquityScore(60), label: "60–70" },
      { color: colorForEquityScore(0), label: "<60" },
    ],
  },
];

// LOJIC's historic-neighborhood names come back in all caps (e.g. "PORTLAND").
// Names already in mixed case (e.g. Chicago's "McKinley Park", "O'Hare") are
// kept as written, since re-casing them would lose the inner capitals.
const LOWERCASE_WORDS = new Set(["of", "the", "and"]);
export function titleCase(text: string): string {
  if (text !== text.toUpperCase()) return text;
  return text
    .toLowerCase()
    .split(" ")
    .map((word, i) => (i > 0 && LOWERCASE_WORDS.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");
}

// Where no official neighborhood covers this block group, fall back
// honestly to the census block group ID rather than guessing a name.
export function neighborhoodTitle(props: NeighborhoodProperties, areaLabel: string): string {
  if (props.neighborhood) return titleCase(props.neighborhood);
  const alsoIncludes = (props.also_includes ?? []).map(titleCase).join(", ");
  return alsoIncludes ? `Parts of ${alsoIncludes}` : `${areaLabel} block group ${props.GEOID}`;
}

// highlightKey (a LayerDef.key, e.g. "temp_diff") bolds the one row that
// matches whichever layer is currently coloring the map, so a viewer can
// immediately tell which number the color they're looking at comes from.
// areaLabel names the city/county shown when a block group has no named
// neighborhood (e.g. "Jefferson County"), so this works for any city.
export function describeNeighborhood(
  props: NeighborhoodProperties,
  highlightKey?: string,
  areaLabel = "Jefferson County",
): string {
  const temp = props.temp_diff !== null ? `${props.temp_diff.toFixed(1)}°F` : "no data";
  const canopy = props.treecanopy !== null ? `${props.treecanopy.toFixed(0)}%` : "no data";
  const percent = (v: number | null) => (v !== null ? `${(v * 100).toFixed(0)}%` : "no data");
  const poverty = percent(props.pctpov);
  const equityScore = props.tes !== null ? props.tes.toFixed(0) : "no data";
  const holc = props.holc_grade
    ? `${props.holc_grade}, ${HOLC_LABELS[props.holc_grade] ?? "unknown"}`
    : "not mapped in 1930s survey";

  const rows: Array<{ key: string; line: string }> = [
    { key: "temp_diff", line: `Heat differential: ${temp}` },
    { key: "treecanopy", line: `Tree canopy: ${canopy}` },
    { key: "pctpov", line: `Poverty rate: ${poverty}` },
    { key: "pctpoc", line: `People of color: ${percent(props.pctpoc)}` },
    { key: "holc_grade", line: `1930s HOLC grade: ${holc}` },
    { key: "tes", line: `Tree Equity Score: ${equityScore} / 100` },
  ];

  const alsoIncludes = (props.also_includes ?? []).map(titleCase).join(", ");
  const title = neighborhoodTitle(props, areaLabel);
  const alsoLine = props.neighborhood && alsoIncludes ? `<em>Also includes parts of ${alsoIncludes}</em><br>` : "";

  const rowsHtml = rows
    .map((row) => (row.key === highlightKey ? `<strong>${row.line}</strong>` : row.line))
    .join("<br>");

  return `<strong>${title}</strong><br>${alsoLine}${rowsHtml}`;
}

function normalizeName(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// A name plus the separate neighborhoods packed into it, so "Woodley Park"
// finds DC's "Cleveland Park, Woodley Park, ..." cluster and "Little Haiti"
// finds Miami's "Lemon City/Little Haiti".
function nameParts(name: string): string[] {
  return [name, ...name.split(/[,/]/)].map((part) => part.trim()).filter(Boolean);
}

export interface NeighborhoodMatch<F> {
  label: string;
  features: F[];
}

// More loose matches than this means the search was too vague to guess
// (e.g. "park"), so it's left to the address geocoder instead.
const MAX_LOOSE_MATCHES = 3;

// Finds the block groups making up the neighborhood a visitor searched for:
// an exact name first ("mission" -> Mission, not Mission Bay), otherwise up
// to a few names starting with the search ("harlem" -> Harlem (North) and
// Harlem (South)). Null when no neighborhood name fits.
export function findNeighborhood<F extends { properties: NeighborhoodProperties }>(
  query: string,
  features: F[],
): NeighborhoodMatch<F> | null {
  const wanted = normalizeName(query);
  if (!wanted) return null;

  const names = new Set<string>();
  for (const f of features) {
    if (f.properties.neighborhood) names.add(f.properties.neighborhood);
    for (const name of f.properties.also_includes ?? []) names.add(name);
  }

  const matchedPart = (name: string, fits: (part: string) => boolean) =>
    nameParts(name).find((part) => fits(normalizeName(part)));

  let matches = [...names].filter((name) => matchedPart(name, (part) => part === wanted));
  let labels = matches.map((name) => matchedPart(name, (part) => part === wanted)!);
  if (matches.length === 0) {
    const startsWith = (part: string) => part.startsWith(`${wanted} `);
    matches = [...names].filter((name) => matchedPart(name, startsWith));
    if (matches.length === 0 || matches.length > MAX_LOOSE_MATCHES) return null;
    labels = matches.map((name) => matchedPart(name, startsWith)!);
  }

  const matchSet = new Set(matches);
  return {
    label: [...new Set(labels.map(titleCase))].join(", "),
    features: features.filter(
      (f) =>
        (f.properties.neighborhood !== null && matchSet.has(f.properties.neighborhood)) ||
        (f.properties.also_includes ?? []).some((name) => matchSet.has(name)),
    ),
  };
}
