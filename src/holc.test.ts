import { describe, it, expect } from "vitest";
import type { FeatureCollection, Geometry } from "geojson";
import baltimoreHeat from "../public/data/baltimore-heat.geojson?raw";
import baltimoreHolc from "../public/data/baltimore-holc.geojson?raw";
import { CITIES } from "./city";
import { findFeatureContainingPoint } from "./geocode";
import { holcAreaTitle, surveyorEntries, type HolcAreaProperties } from "./holc";
import type { NeighborhoodProperties } from "./neighborhood";

const holcAreas = JSON.parse(baltimoreHolc) as FeatureCollection<Geometry, HolcAreaProperties>;
const neighborhoods = JSON.parse(baltimoreHeat) as FeatureCollection<Geometry, NeighborhoodProperties>;

function area(overrides: Partial<HolcAreaProperties>): HolcAreaProperties {
  return {
    label: "D4",
    grade: "D",
    category: "Hazardous",
    residents: null,
    favorable: null,
    detrimental: null,
    trend: null,
    remarks: null,
    ...overrides,
  };
}

describe("surveyorEntries", () => {
  it("names each field as the form does, in the form's order", () => {
    const entries = surveyorEntries(area({ trend: "Downward", favorable: "Central location." }));
    expect(entries).toEqual([
      { label: "Favorable influences", text: '"Central location."' },
      { label: "Trend of desirability", text: '"Downward"' },
    ]);
  });

  it("is empty for an area with no written description", () => {
    expect(surveyorEntries(area({}))).toEqual([]);
  });
});

describe("holcAreaTitle", () => {
  it("gives the area number and grade, with HOLC's category in quotation marks", () => {
    expect(holcAreaTitle(area({}))).toBe('Area D4 · Graded D, "Hazardous"');
  });

  it("doesn't present a bare grade letter as an area number", () => {
    expect(holcAreaTitle(area({ label: "D" }))).toBe('Unnumbered area · Graded D, "Hazardous"');
  });
});

describe("Baltimore's 1930s map data", () => {
  it("is what the city config points to", () => {
    const baltimore = CITIES.find((c) => c.id === "baltimore")!;
    expect(baltimore.holcMap?.dataUrl).toBe("/data/baltimore-holc.geojson");
  });

  it("has only graded areas, nearly all with the surveyors' text", () => {
    const { features } = holcAreas;
    expect(features.every((f) => ["A", "B", "C", "D"].includes(f.properties.grade))).toBe(true);
    const withText = features.filter((f) => surveyorEntries(f.properties).length > 0);
    expect(withText.length).toBeGreaterThanOrEqual(features.length - 3);
  });

  it("connects a point in today's Sandtown-Winchester to the surveyors' area D4", () => {
    // A point inside a Sandtown-Winchester block group (245101501001).
    const point = neighborhoodCenter("245101501001");
    const match = findFeatureContainingPoint(point[0], point[1], holcAreas);
    expect(match?.properties.label).toBe("D4");
    expect(match?.properties.detrimental).toContain("Obsolescence");
  });
});

function neighborhoodCenter(geoid: string): [number, number] {
  const feature = neighborhoods.features.find((f) => f.properties.GEOID === geoid)!;
  const geometry = feature.geometry;
  const ring = geometry.type === "MultiPolygon" ? geometry.coordinates[0][0] : (geometry as { coordinates: number[][][] }).coordinates[0];
  const sum = ring.reduce(([x, y], [lon, lat]) => [x + lon, y + lat], [0, 0]);
  return [sum[0] / ring.length, sum[1] / ring.length];
}
