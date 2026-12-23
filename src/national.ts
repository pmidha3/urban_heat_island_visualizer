import type { NeighborhoodProperties } from "./neighborhood";

type GapInput = Array<{ properties: Pick<NeighborhoodProperties, "holc_grade" | "temp_diff"> }>;

// How much hotter a city's formerly redlined (HOLC grade D) neighborhoods run
// than its formerly well-rated ones (A "Best" and B "Still Desirable"), in °F
// of surface temperature. Both sides are averages of temp_diff, which is
// already measured against that city's own urban-area average, so this is a
// measure of inequality *within* the city, not of how hot the city is.
// A and B are combined because some cities have only a handful of A-graded
// block groups — too few to average on their own.
// Returns null for a city with no 1930s HOLC map (or no D or A/B areas).
export function redliningHeatGap(features: GapInput): number | null {
  const redlined: number[] = [];
  const wellRated: number[] = [];
  for (const { properties } of features) {
    if (properties.temp_diff === null) continue;
    if (properties.holc_grade === "D") redlined.push(properties.temp_diff);
    if (properties.holc_grade === "A" || properties.holc_grade === "B") wellRated.push(properties.temp_diff);
  }
  if (redlined.length === 0 || wellRated.length === 0) return null;
  return average(redlined) - average(wellRated);
}

function average(values: number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export const NO_HOLC_MAP_COLOR = "#bdbdbd";

// Sequential pale-yellow-to-dark-red steps; the gaps across the top-10
// cities run from about 0 to 9°F. A negative gap (redlined areas cooler)
// falls into the lowest step.
export const HEAT_GAP_STEPS: Array<{ min: number; color: string; label: string }> = [
  { min: 8, color: "#993404", label: "8°F or more" },
  { min: 6, color: "#d95f0e", label: "6–8°F" },
  { min: 4, color: "#fe9929", label: "4–6°F" },
  { min: 2, color: "#fec44f", label: "2–4°F" },
  { min: -Infinity, color: "#fee391", label: "under 2°F" },
];

export function colorForHeatGap(gap: number | null): string {
  if (gap === null) return NO_HOLC_MAP_COLOR;
  return HEAT_GAP_STEPS.find((step) => gap >= step.min)!.color;
}

export function describeHeatGap(gap: number | null): string {
  if (gap === null) return "No 1930s redlining map is available for this city.";
  const direction = gap >= 0 ? "hotter" : "cooler";
  return `Formerly redlined areas run ${Math.abs(gap).toFixed(1)}°F ${direction} (surface temperature) than formerly well-rated ones.`;
}

export function describeHeatIsland(index: number): string {
  return `Buildings and pavement add ${index.toFixed(1)}°F of heat for the average resident (Climate Central, 2024).`;
}

// Largest value first; cities with no value (e.g. no 1930s map for the
// redlining gap) go last, in their given order.
export function rankByValue<T>(cities: T[], valueOf: (city: T) => number | null): T[] {
  return [...cities].sort((a, b) => {
    const va = valueOf(a);
    const vb = valueOf(b);
    if (va === null) return vb === null ? 0 : 1;
    if (vb === null) return -1;
    return vb - va;
  });
}
