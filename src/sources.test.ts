import { describe, it, expect } from "vitest";
import { sourceSections } from "./sources";
import { STORIES, storyCardSrc } from "./story";
import { WHAT_RESEARCH_SAYS } from "./whatIf";

const entries = sourceSections().flatMap((section) => section.entries);
const listedUrls = new Set(entries.map((entry) => entry.url));

describe("the Sources screen", () => {
  it("lists every source cited in both stories", () => {
    const cited = STORIES.flatMap((story) => story.stops.flatMap((stop) => stop.sources.map((source) => source.url)));
    expect(cited.length).toBeGreaterThan(0);
    cited.forEach((url) => expect(listedUrls).toContain(url));
  });

  it("lists every source cited in What if", () => {
    const cited = WHAT_RESEARCH_SAYS.flatMap((point) => point.sources.map((source) => source.url));
    cited.forEach((url) => expect(listedUrls).toContain(url));
  });

  it("credits every archival image with a thumbnail and a link to its archive page", () => {
    const images = STORIES.flatMap((story) => story.stops.flatMap((stop) => stop.images ?? []));
    expect(images).toHaveLength(7);
    images.forEach((image) => {
      const entry = entries.find((e) => e.thumbnail === storyCardSrc(image));
      expect(entry?.url).toBe(image.sourceUrl);
      expect(entry?.rights).toBeTruthy();
    });
  });

  it("points the Roland Park photo at its Library of Congress record", () => {
    const rolandPark = entries.find((entry) => entry.title.startsWith("Roland Park Stores"));
    expect(rolandPark?.url).toBe("https://www.loc.gov/pictures/item/md1619/");
    expect(rolandPark?.usedFor).toContain("stop 2");
  });

  it("says where each history source is used, without listing a source twice", () => {
    const glotzer = entries.find((entry) => entry.title === "Glotzer, Harvard");
    expect(glotzer?.usedFor).toBe("Baltimore's story, stop 2.");
    const racialLogics = entries.find((entry) => entry.title === "UofL Archives, Uncovering Racial Logics");
    expect(racialLogics?.usedFor).toBe("Louisville's story, stops 2 and 3.");
    const mappingInequality = entries.filter((entry) => entry.url === "https://dsl.richmond.edu/panorama/redlining/");
    expect(mappingInequality).toHaveLength(1);
    // Each city has a "Residential Security Map", and Baltimore's map and form
    // share an archive page, so only the two together are unique.
    const keys = entries.map((entry) => `${entry.title} ${entry.url}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("uses only HTTPS links", () => {
    entries.forEach((entry) => {
      if (entry.url) expect(entry.url).toMatch(/^https:\/\//);
    });
  });
});
