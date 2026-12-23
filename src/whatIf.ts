import type { NeighborhoodProperties } from "./neighborhood";

type CanopyAndHeat = Pick<NeighborhoodProperties, "treecanopy" | "temp_diff">;

export interface CanopyHeatTrend {
  degreesPerCanopyPoint: number;
  neighborhoodCount: number;
}

export interface WhatIfEstimate {
  canopyAfter: number;
  tempDiffChange: number;
  tempDiffAfter: number;
}

// The source data marks some missing values with -1 instead of leaving them empty.
function hasCanopyAndHeat(place: CanopyAndHeat): place is { treecanopy: number; temp_diff: number } {
  return place.treecanopy !== null && place.treecanopy >= 0 && place.temp_diff !== null;
}

// A straight-line (least squares) fit of surface temperature against tree cover
// across one city's neighborhoods. It describes how the two line up today, so
// an estimate built on it is a pattern in the data, not a measured planting effect.
export function canopyHeatTrend(places: CanopyAndHeat[]): CanopyHeatTrend | null {
  const usable = places.filter(hasCanopyAndHeat);
  if (usable.length < 2) return null;

  const meanCanopy = usable.reduce((sum, place) => sum + place.treecanopy, 0) / usable.length;
  const meanHeat = usable.reduce((sum, place) => sum + place.temp_diff, 0) / usable.length;
  let covariance = 0;
  let canopyVariance = 0;
  for (const place of usable) {
    covariance += (place.treecanopy - meanCanopy) * (place.temp_diff - meanHeat);
    canopyVariance += (place.treecanopy - meanCanopy) ** 2;
  }
  if (canopyVariance === 0) return null;

  return { degreesPerCanopyPoint: covariance / canopyVariance, neighborhoodCount: usable.length };
}

export function estimateWithMoreTrees(
  place: CanopyAndHeat,
  addedCanopyPoints: number,
  trend: CanopyHeatTrend,
): WhatIfEstimate | null {
  if (!hasCanopyAndHeat(place)) return null;
  const canopyAfter = Math.min(100, place.treecanopy + addedCanopyPoints);
  const tempDiffChange = (canopyAfter - place.treecanopy) * trend.degreesPerCanopyPoint;
  return { canopyAfter, tempDiffChange, tempDiffAfter: place.temp_diff + tempDiffChange };
}

export function describeLocalPattern(tempDiffChange: number, cityLabel: string): string | null {
  if (tempDiffChange === 0) return null;
  const cityName = cityLabel.split(",")[0];
  return `${cityName}'s own pattern points to about ${Math.abs(tempDiffChange).toFixed(1)}°F cooler surfaces. The map color uses that number.`;
}

// °F per 1% more tree cover, from the per-10% figures in WHAT_RESEARCH_SAYS (which
// explains where they come from), so a visitor's own arithmetic on them agrees.
const SURFACE_COOLING_PER_POINT = { low: 0.04, high: 0.6 };
const AIR_COOLING_PER_POINT = { low: 0.05, high: 0.25 };

function formatDegrees(degrees: number): string {
  if (degrees < 0.1) return String(Number(degrees.toFixed(2)));
  return String(Number(degrees.toFixed(degrees < 10 ? 1 : 0)));
}

function coolingRange(range: { low: number; high: number }, addedCanopyPoints: number): string {
  return `${formatDegrees(range.low * addedCanopyPoints)}–${formatDegrees(range.high * addedCanopyPoints)}°F`;
}

export function describeResearchRange(addedCanopyPoints: number): { surface: string; air: string } | null {
  if (addedCanopyPoints <= 0) return null;
  return {
    surface: `About ${coolingRange(SURFACE_COOLING_PER_POINT, addedCanopyPoints)} cooler surfaces`,
    air: `About ${coolingRange(AIR_COOLING_PER_POINT, addedCanopyPoints)} cooler air`,
  };
}

export interface ResearchPoint {
  text: string;
  sources: Array<{ label: string; url: string }>;
}

const LI_2026 = { label: "Li et al. 2026", url: "https://doi.org/10.48044/jauf.2026.003" };
const KRAYENHOFF_2021 = { label: "Krayenhoff et al. 2021", url: "https://doi.org/10.1088/1748-9326/abdcf1" };
const WRI = { label: "World Resources Institute", url: "https://www.wri.org/insights/urban-trees-cooling-potential" };

// Figures converted to °F per 10% more tree cover, assuming a straight line:
// - Surface: Li et al.'s review reports 0.02-0.34°C per 1% for Baltimore City.
// - Air: about 0.3°C per 10% in Krayenhoff et al.'s review (mostly simulations),
//   and 0.14°C per 1% in a Phoenix neighborhood, as reported by Li et al.
export const WHAT_RESEARCH_SAYS: ResearchPoint[] = [
  {
    text: "Surface: citywide estimates for Baltimore put 10% more tree cover at about 0.4–6°F cooler surfaces.",
    sources: [LI_2026],
  },
  {
    text: "Air: simulations and a study in Phoenix suggest about 0.5–2.5°F cooler air for 10% more tree cover. Air temperature is closer to what people feel than surface temperature.",
    sources: [KRAYENHOFF_2021, LI_2026],
  },
  {
    text: "Comparing neighborhoods doesn't prove trees alone caused the difference.",
    sources: [],
  },
  {
    text: "Young trees take years of care to establish, so new planting wouldn't bring this cooling right away.",
    sources: [WRI],
  },
];
