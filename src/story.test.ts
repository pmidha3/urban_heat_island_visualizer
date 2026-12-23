import { describe, it, expect } from "vitest";
import type { FeatureCollection, Geometry } from "geojson";
import baltimoreHeat from "../public/data/baltimore-heat.geojson?raw";
import baltimoreHolc from "../public/data/baltimore-holc.geojson?raw";
import { findFeatureContainingPoint } from "./geocode";
import type { HolcAreaProperties } from "./holc";
import type { NeighborhoodProperties } from "./neighborhood";
import louisvilleHeat from "../public/data/jefferson-heat.geojson?raw";
import louisvilleHolc from "../public/data/louisville-holc.geojson?raw";
import { CITIES } from "./city";
import {
  BALTIMORE_STORY,
  CHEROKEE_GARDENS,
  LOUISVILLE_STORY,
  MAX_STORY_CARD_BYTES,
  ROLAND_PARK,
  RUSSELL,
  SANDTOWN,
  STONE_HEAT_DEATHS,
  STORIES,
  storyCardSrc,
} from "./story";

const heat = JSON.parse(baltimoreHeat) as FeatureCollection<Geometry, NeighborhoodProperties>;
const holc = JSON.parse(baltimoreHolc) as FeatureCollection<Geometry, HolcAreaProperties>;
const byGeoid = (geoid: string) => heat.features.find((f) => f.properties.GEOID === geoid)!.properties;
const area = (label: string) => holc.features.find((f) => f.properties.label === label)!.properties;
const captions = BALTIMORE_STORY.map((stop) => stop.caption).join(" ");

function milesBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(toRadians(b.lat - a.lat) / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(toRadians(b.lng - a.lng) / 2) ** 2;
  return 2 * 3958.8 * Math.asin(Math.sqrt(h));
}

describe("Baltimore story", () => {
  it.each([SANDTOWN, ROLAND_PARK])("puts $holcLabel's point inside both the neighborhood and its 1930s area", (pair) => {
    const { lat, lng } = pair.place;
    expect(findFeatureContainingPoint(lng, lat, heat)?.properties.GEOID).toBe(pair.geoid);
    expect(findFeatureContainingPoint(lng, lat, holc)?.properties.label).toBe(pair.holcLabel);
  });

  it("quotes the surveyors' own words", () => {
    expect(area(ROLAND_PARK.holcLabel).favorable).toContain("large homes well restricted");
    expect(area(SANDTOWN.holcLabel).detrimental).toContain("Negro concentration");
    expect(captions).toContain('B, "Still Desirable');
    expect(captions).toContain('D, "Hazardous');
    expect(area(ROLAND_PARK.holcLabel).category).toBe("Still Desirable");
    expect(area(SANDTOWN.holcLabel).category).toBe("Hazardous");
  });

  it("gives today's numbers as they are in the data", () => {
    const sandtown = byGeoid(SANDTOWN.geoid);
    const rolandPark = byGeoid(ROLAND_PARK.geoid);
    expect(captions).toContain(`${sandtown.temp_diff!.toFixed(0)}°F hotter`);
    expect(captions).toContain(`${sandtown.treecanopy!.toFixed(0)}% tree cover`);
    expect(captions).toContain(`${Math.abs(rolandPark.temp_diff!).toFixed(1)}°F cooler`);
    expect(captions).toContain(`${rolandPark.treecanopy!.toFixed(0)}% tree cover`);
    expect(captions).toContain(`${(sandtown.temp_diff! - rolandPark.temp_diff!).toFixed(0)}°F gap`);
    expect(captions).toContain(`${(sandtown.pctpoc! * 100).toFixed(0)}% of residents are people of color`);
    expect(captions).toContain(`${(sandtown.pctpov! * 100).toFixed(0)}% live in poverty`);
    expect(captions).toContain(`it's ${(rolandPark.pctpoc! * 100).toFixed(0)}% and ${(rolandPark.pctpov! * 100).toFixed(0)}%`);
  });

  it("does the What if arithmetic from the data", () => {
    const stop = BALTIMORE_STORY.find((s) => s.era === "whatif")!;
    const after = byGeoid(SANDTOWN.geoid).treecanopy! + stop.addedCanopy!;
    expect(stop.caption).toContain(`would be ${after.toFixed(0)}%`);
    expect(after / byGeoid(ROLAND_PARK.geoid).treecanopy!).toBeCloseTo(0.5, 1);
  });

  it("says Canton is hot and mostly white, as the data shows", () => {
    const canton = heat.features.map((f) => f.properties).filter((p) => p.neighborhood === "Canton");
    expect(canton.length).toBeGreaterThan(0);
    expect(canton.every((p) => p.temp_diff! > 10 && p.pctpoc! < 0.5)).toBe(true);
  });

  it("gives the distance between the two places", () => {
    const miles = milesBetween(SANDTOWN.place, ROLAND_PARK.place);
    expect(miles).toBeGreaterThan(3.25);
    expect(miles).toBeLessThan(3.75);
    expect(captions).toContain("about 3½ miles apart");
  });
});

describe("both stories", () => {
  it("shows archival images that exist in the project, each described, dated, placed, and credited", () => {
    const archiveFiles = Object.keys(import.meta.glob("../public/archives/*"));
    const images = STORIES.flatMap((story) => story.stops.flatMap((stop) => stop.images ?? []));
    expect(images.length).toBeGreaterThan(0);
    for (const image of images) {
      expect(archiveFiles).toContain(`../public/${image.src}`);
      expect(image.alt.length).toBeGreaterThan(40);
      expect(image.date).toMatch(/\b(19|20)\d\d\b/);
      expect(image.place.length).toBeGreaterThan(0);
      expect(image.credit).toMatch(/National Archives|Library of Congress/);
    }
  });

  it("keeps every image a story card shows small enough to load quickly on a phone", () => {
    // Vite inlines each file as base64, so its size can be read back here.
    const inlined = import.meta.glob<string>("../public/archives/**/*.jpg", {
      query: "?inline",
      import: "default",
      eager: true,
    });
    const bytes = (path: string) => {
      const dataUrl = inlined[`../public/${path}`];
      expect(dataUrl, `${path} is missing`).toBeDefined();
      return (dataUrl.length - dataUrl.indexOf(",") - 1) * 0.75;
    };
    const images = STORIES.flatMap((story) => story.stops.flatMap((stop) => stop.images ?? []));
    for (const image of images) {
      bytes(image.src);
      expect(bytes(storyCardSrc(image)), `${storyCardSrc(image)} is too big for a phone`).toBeLessThan(
        MAX_STORY_CARD_BYTES,
      );
    }
  });

  it("links every source over HTTPS", () => {
    for (const source of STORIES.flatMap((story) => story.stops.flatMap((stop) => stop.sources))) {
      expect(new URL(source.url).protocol).toBe("https:");
    }
  });
});

const lvHeat = JSON.parse(louisvilleHeat) as FeatureCollection<Geometry, NeighborhoodProperties>;
const lvHolc = JSON.parse(louisvilleHolc) as FeatureCollection<Geometry, HolcAreaProperties>;
const lvByGeoid = (geoid: string) => lvHeat.features.find((f) => f.properties.GEOID === geoid)!.properties;
const lvCaptions = LOUISVILLE_STORY.map((stop) => stop.caption).join(" ");

describe("Louisville story", () => {
  it.each([RUSSELL, CHEROKEE_GARDENS])("puts $holcLabel's point inside both the neighborhood and its 1938 area", (pair) => {
    const { lat, lng } = pair.place;
    expect(findFeatureContainingPoint(lng, lat, lvHeat)?.properties.GEOID).toBe(pair.geoid);
    expect(findFeatureContainingPoint(lng, lat, lvHolc)?.properties.label).toBe(pair.holcLabel);
  });

  it("names the neighborhoods and grades as the data has them", () => {
    expect(lvByGeoid(RUSSELL.geoid).neighborhood).toBe("RUSSELL");
    expect(lvByGeoid(CHEROKEE_GARDENS.geoid).neighborhood).toBe("CHEROKEE GARDENS");
    const area = (label: string) => lvHolc.features.find((f) => f.properties.label === label)!.properties;
    expect(area(RUSSELL.holcLabel).category).toBe("Hazardous");
    expect(area(CHEROKEE_GARDENS.holcLabel).category).toBe("Best");
    expect(lvCaptions).toContain('D, "Hazardous."');
    expect(lvCaptions).toContain('A, "Best,"');
  });

  it("dates the map 1938, matching the city's map and never 1937", () => {
    expect(CITIES.find((c) => c.id === "louisville")!.holcMap!.year).toBe(1938);
    expect(lvCaptions).toContain("In 1938");
    expect(lvCaptions).not.toContain("1937");
  });

  it("gives today's numbers as they are in the data", () => {
    const russell = lvByGeoid(RUSSELL.geoid);
    const cherokee = lvByGeoid(CHEROKEE_GARDENS.geoid);
    expect(lvCaptions).toContain(`${russell.temp_diff!.toFixed(1)}°F hotter`);
    expect(lvCaptions).toContain(`with ${russell.treecanopy!.toFixed(0)}% tree cover`);
    expect(lvCaptions).toContain(`${Math.abs(cherokee.temp_diff!).toFixed(1)}°F cooler`);
    expect(lvCaptions).toContain(`with ${cherokee.treecanopy!.toFixed(0)}% tree cover`);
    const gap = russell.temp_diff! - cherokee.temp_diff!;
    expect(gap).toBeGreaterThan(14.5);
    expect(gap).toBeLessThan(15);
    expect(lvCaptions).toContain("nearly 15°F");
    expect(lvCaptions).toContain(`${(russell.pctpoc! * 100).toFixed(0)}% of residents are people of color`);
    expect(lvCaptions).toContain(`${(russell.pctpov! * 100).toFixed(0)}% live in poverty`);
    expect(lvCaptions).toContain(`it's ${(cherokee.pctpoc! * 100).toFixed(0)}% and ${(cherokee.pctpov! * 100).toFixed(0)}%`);
  });

  it("says majority-people-of-color neighborhoods average about 6°F hotter, as the data shows", () => {
    const rows = lvHeat.features.map((f) => f.properties).filter((p) => p.pctpoc !== null && p.temp_diff !== null);
    const average = (list: typeof rows) => list.reduce((sum, p) => sum + p.temp_diff!, 0) / list.length;
    const difference = average(rows.filter((p) => p.pctpoc! > 0.5)) - average(rows.filter((p) => p.pctpoc! <= 0.5));
    expect(difference).toBeGreaterThan(5.5);
    expect(difference).toBeLessThan(6.5);
    expect(lvCaptions).toContain("about 6°F hotter than the rest");
  });

  it("does the What if arithmetic from the data", () => {
    const stop = LOUISVILLE_STORY.find((s) => s.era === "whatif")!;
    expect(stop.place).toEqual(RUSSELL.place);
    const after = lvByGeoid(RUSSELL.geoid).treecanopy! + stop.addedCanopy!;
    expect(stop.caption).toContain(`to ${after.toFixed(0)}%`);
    expect(after).toBeGreaterThan(lvByGeoid(CHEROKEE_GARDENS.geoid).treecanopy!);
    expect(stop.caption).toContain("a little more than Cherokee Gardens");
  });

  it("stands on its own, without comparing Louisville to Baltimore", () => {
    expect(lvCaptions).not.toContain("Baltimore");
  });

  it("cites the heat-death estimates to the study, as estimates", () => {
    const deaths = LOUISVILLE_STORY.find((stop) => stop.caption.includes("86 people"))!;
    expect(deaths.caption).toContain("estimated");
    expect(deaths.caption).toContain("53 of them");
    expect(deaths.sources).toContain(STONE_HEAT_DEATHS);
    const whatIf = LOUISVILLE_STORY.find((stop) => stop.era === "whatif")!;
    expect(whatIf.caption).toContain("from 53 deaths to 42");
    expect(whatIf.sources).toContain(STONE_HEAT_DEATHS);
  });

  it("compares what still stood with what was cleared, side by side", () => {
    const renewal = LOUISVILLE_STORY.find((stop) => stop.caption.includes("Urban renewal"))!;
    expect(renewal.images?.map((image) => image.title)).toEqual([
      "Still standing: 1903–1911 Cedar Street",
      "Cleared: the lots just west, 1900 block",
    ]);
  });

  it("gives the distance between the two places", () => {
    const miles = milesBetween(RUSSELL.place, CHEROKEE_GARDENS.place);
    expect(miles).toBeGreaterThan(5.75);
    expect(miles).toBeLessThan(6.25);
    expect(lvCaptions).toContain("about 6 miles apart");
  });
});
