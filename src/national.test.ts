import { describe, it, expect } from "vitest";
import {
  colorForHeatGap,
  describeHeatGap,
  describeHeatIsland,
  NO_HOLC_MAP_COLOR,
  rankByValue,
  redliningHeatGap,
} from "./national";

function bg(holc_grade: string | null, temp_diff: number | null) {
  return { properties: { holc_grade, temp_diff } };
}

describe("redliningHeatGap", () => {
  it("compares D-graded areas against A and B together", () => {
    const features = [bg("A", 0), bg("B", 2), bg("C", 50), bg("D", 7), bg("D", 9)];
    // D averages 8, A/B average 1; C is ignored.
    expect(redliningHeatGap(features)).toBe(7);
  });

  it("skips block groups with no heat data", () => {
    expect(redliningHeatGap([bg("A", 1), bg("D", 5), bg("D", null)])).toBe(4);
  });

  it("is null for a city with no 1930s map", () => {
    expect(redliningHeatGap([bg(null, 3), bg(null, 4)])).toBeNull();
  });

  it("is null when there are no D areas, or no A/B areas, to compare", () => {
    expect(redliningHeatGap([bg("A", 1), bg("C", 5)])).toBeNull();
    expect(redliningHeatGap([bg("C", 1), bg("D", 5)])).toBeNull();
  });
});

describe("colorForHeatGap", () => {
  it("uses gray for a city with no 1930s map", () => {
    expect(colorForHeatGap(null)).toBe(NO_HOLC_MAP_COLOR);
  });

  it("gets darker as the gap grows, and still colors a negative gap", () => {
    const colors = [-1, 1, 3, 5, 7, 9].map(colorForHeatGap);
    expect(colors[0]).toBe(colors[1]);
    expect(new Set(colors.slice(1)).size).toBe(5);
  });
});

describe("describeHeatGap", () => {
  it("says hotter or cooler, labeled as surface temperature", () => {
    expect(describeHeatGap(9.24)).toBe(
      "Formerly redlined areas run 9.2°F hotter (surface temperature) than formerly well-rated ones.",
    );
    expect(describeHeatGap(-2)).toContain("2.0°F cooler");
  });

  it("explains a missing 1930s map", () => {
    expect(describeHeatGap(null)).toContain("No 1930s redlining map");
  });
});

describe("describeHeatIsland", () => {
  it("states the citywide extra heat and its source", () => {
    expect(describeHeatIsland(8.71)).toBe(
      "Buildings and pavement add 8.7°F of heat for the average resident (Climate Central, 2024).",
    );
  });
});

describe("rankByValue", () => {
  it("puts the biggest value first and cities without one last", () => {
    const ranked = rankByValue(
      [
        { id: "a", gap: 1 },
        { id: "none", gap: null },
        { id: "b", gap: 9 },
        { id: "c", gap: 4 },
      ],
      (c) => c.gap,
    );
    expect(ranked.map((c) => c.id)).toEqual(["b", "c", "a", "none"]);
  });
});
