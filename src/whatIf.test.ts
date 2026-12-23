import { describe, it, expect } from "vitest";
import type { FeatureCollection, Geometry } from "geojson";
import baltimoreHeat from "../public/data/baltimore-heat.geojson?raw";
import type { NeighborhoodProperties } from "./neighborhood";
import {
  canopyHeatTrend,
  describeLocalPattern,
  describeResearchRange,
  estimateWithMoreTrees,
  WHAT_RESEARCH_SAYS,
} from "./whatIf";

const neighborhoods = JSON.parse(baltimoreHeat) as FeatureCollection<Geometry, NeighborhoodProperties>;
const allProperties = neighborhoods.features.map((feature) => feature.properties);

function place(treecanopy: number | null, temp_diff: number | null) {
  return { treecanopy, temp_diff };
}

describe("canopyHeatTrend", () => {
  it("finds the slope of a known straight line", () => {
    const trend = canopyHeatTrend([place(10, 8), place(20, 6), place(30, 4)]);
    expect(trend?.degreesPerCanopyPoint).toBeCloseTo(-0.2);
    expect(trend?.neighborhoodCount).toBe(3);
  });

  it("skips neighborhoods with no data, including the -1 the source uses for missing values", () => {
    const trend = canopyHeatTrend([place(10, 8), place(null, 100), place(20, null), place(-1, 100), place(30, 4)]);
    expect(trend?.degreesPerCanopyPoint).toBeCloseTo(-0.2);
    expect(trend?.neighborhoodCount).toBe(2);
  });

  it("gives no trend when there isn't enough data to draw a line", () => {
    expect(canopyHeatTrend([])).toBeNull();
    expect(canopyHeatTrend([place(10, 8)])).toBeNull();
    expect(canopyHeatTrend([place(10, 8), place(10, 5)])).toBeNull();
  });

  it("shows more tree cover going with cooler surfaces across Baltimore's real data", () => {
    const trend = canopyHeatTrend(allProperties);
    expect(trend?.degreesPerCanopyPoint).toBeCloseTo(-0.37, 2);
    expect(trend?.neighborhoodCount).toBe(618);
  });
});

describe("estimateWithMoreTrees", () => {
  const trend = { degreesPerCanopyPoint: -0.2, neighborhoodCount: 3 };

  it("adds tree cover and lowers the temperature along the trend", () => {
    const estimate = estimateWithMoreTrees(place(10, 8), 10, trend);
    expect(estimate?.canopyAfter).toBe(20);
    expect(estimate?.tempDiffChange).toBeCloseTo(-2);
    expect(estimate?.tempDiffAfter).toBeCloseTo(6);
  });

  it("changes nothing when no trees are added", () => {
    const estimate = estimateWithMoreTrees(place(10, 8), 0, trend);
    expect(estimate?.canopyAfter).toBe(10);
    expect(estimate?.tempDiffChange).toBeCloseTo(0);
    expect(estimate?.tempDiffAfter).toBeCloseTo(8);
  });

  it("can't take a neighborhood past 100% tree cover", () => {
    const estimate = estimateWithMoreTrees(place(95, 1), 20, trend);
    expect(estimate?.canopyAfter).toBe(100);
    expect(estimate?.tempDiffChange).toBeCloseTo(-1);
  });

  it("gives no estimate for a neighborhood with missing data", () => {
    expect(estimateWithMoreTrees(place(null, 8), 10, trend)).toBeNull();
    expect(estimateWithMoreTrees(place(10, null), 10, trend)).toBeNull();
    expect(estimateWithMoreTrees(place(-1, 8), 10, trend)).toBeNull();
  });
});

describe("describeResearchRange", () => {
  it("gives ranges for surfaces and air, not one exact number", () => {
    expect(describeResearchRange(20)).toEqual({
      surface: "About 0.8–12°F cooler surfaces",
      air: "About 1–5°F cooler air",
    });
  });

  it("matches the per-10% figures cited in the research section", () => {
    expect(describeResearchRange(10)).toEqual({
      surface: "About 0.4–6°F cooler surfaces",
      air: "About 0.5–2.5°F cooler air",
    });
  });

  it("keeps small amounts readable instead of rounding them to zero", () => {
    expect(describeResearchRange(1)).toEqual({
      surface: "About 0.04–0.6°F cooler surfaces",
      air: "About 0.05–0.3°F cooler air",
    });
  });

  it("shows nothing before any trees are added", () => {
    expect(describeResearchRange(0)).toBeNull();
  });
});

describe("describeLocalPattern", () => {
  it("names the number as the city's own pattern, and says the map uses it", () => {
    expect(describeLocalPattern(-3.74, "Baltimore, MD")).toBe(
      "Baltimore's own pattern points to about 3.7°F cooler surfaces. The map color uses that number.",
    );
  });

  it("shows nothing before any trees are added", () => {
    expect(describeLocalPattern(0, "Baltimore, MD")).toBeNull();
  });
});

describe("WHAT_RESEARCH_SAYS", () => {
  const text = WHAT_RESEARCH_SAYS.map((point) => point.text).join(" ");

  it("gives ranges for both surface and air temperature", () => {
    expect(text).toContain("0.4–6°F cooler surfaces");
    expect(text).toContain("0.5–2.5°F cooler air");
  });

  it("says the comparison isn't proof and that young trees take time", () => {
    expect(text).toContain("doesn't prove trees alone caused the difference");
    expect(text).toContain("Young trees take years");
  });

  it("links every source over HTTPS", () => {
    const sources = WHAT_RESEARCH_SAYS.flatMap((point) => point.sources);
    expect(sources.length).toBeGreaterThan(0);
    for (const source of sources) {
      expect(source.label).not.toBe("");
      expect(new URL(source.url).protocol).toBe("https:");
    }
  });
});
