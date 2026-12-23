import { describe, it, expect } from "vitest";
import chicagoData from "../public/data/chicago-heat.geojson?raw";
import louisvilleData from "../public/data/jefferson-heat.geojson?raw";
import newYorkData from "../public/data/newyork-heat.geojson?raw";
import { CITIES, DEFAULT_CITY, cityName, findOtherCity, pageTitle } from "./city";
import { redliningHeatGap } from "./national";

describe("CITIES", () => {
  it("gives every city a non-empty id, label, and data URL", () => {
    for (const city of CITIES) {
      expect(city.id.length).toBeGreaterThan(0);
      expect(city.label.length).toBeGreaterThan(0);
      expect(city.dataUrl.length).toBeGreaterThan(0);
    }
  });

  it("has a unique id and data URL per city, so switching never mixes up two cities", () => {
    const ids = CITIES.map((c) => c.id);
    const urls = CITIES.map((c) => c.dataUrl);
    expect(new Set(ids).size).toBe(CITIES.length);
    expect(new Set(urls).size).toBe(CITIES.length);
  });

  it("gives every city a bbox where west/south are actually less than east/north", () => {
    for (const city of CITIES) {
      const [west, north, east, south] = city.bbox;
      expect(west).toBeLessThan(east);
      expect(south).toBeLessThan(north);
    }
  });

  it("includes DEFAULT_CITY in the CITIES list", () => {
    expect(CITIES).toContain(DEFAULT_CITY);
  });
});

describe("pageTitle", () => {
  it("puts the city first so it survives a narrow browser tab", () => {
    const chicago = CITIES.find((c) => c.id === "chicago")!;
    expect(pageTitle(chicago)).toBe("Chicago, IL · Tree Equity Map");
  });
});

// Reads the real data files, so a future re-extraction that drops the
// neighborhood names (e.g. rebuilt from the raw Tree Equity Score download)
// fails here instead of quietly turning popups back into block group IDs.
describe("neighborhood names in the city data", () => {
  function namedShare(rawGeoJson: string): number {
    const data = JSON.parse(rawGeoJson) as {
      features: Array<{ properties: { neighborhood: string | null } }>;
    };
    const named = data.features.filter((f) => f.properties.neighborhood).length;
    return named / data.features.length;
  }

  it("names every Chicago block group by its community area", () => {
    expect(namedShare(chicagoData)).toBe(1);
  });

  it("names every New York block group by its Neighborhood Tabulation Area", () => {
    expect(namedShare(newYorkData)).toBe(1);
  });

  it("names most Louisville block groups (old-city neighborhoods, small cities, suburban communities)", () => {
    expect(namedShare(louisvilleData)).toBeGreaterThan(0.7);
  });
});

// Every city's data file, keyed by the URL path the app fetches it from.
const DATA_FILES = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>("../public/data/*.geojson", { query: "?raw", import: "default", eager: true }),
  ).map(([path, raw]) => [path.replace("../public", ""), raw]),
);

// Cities named by scripts/add_city_names.py. West Palm Beach is lower because
// its only official layer is neighborhood associations, which leave gaps.
const NAMED_SHARE_BY_CITY: Record<string, number> = {
  sanfrancisco: 0.95,
  newark: 0.95,
  philadelphia: 0.95,
  washington: 0.95,
  boston: 0.95,
  miami: 0.85,
  baltimore: 0.9,
  westpalmbeach: 0.4,
};

describe("neighborhood names from scripts/add_city_names.py", () => {
  for (const [cityId, minShare] of Object.entries(NAMED_SHARE_BY_CITY)) {
    it(`names at least ${minShare * 100}% of ${cityId} block groups`, () => {
      const data = JSON.parse(DATA_FILES[`/data/${cityId}-heat.geojson`]) as {
        features: Array<{ properties: { neighborhood: string | null; also_includes?: string[] | null } }>;
      };
      const named = data.features.filter((f) => f.properties.neighborhood || f.properties.also_includes).length;
      expect(named / data.features.length).toBeGreaterThanOrEqual(minShare);
    });
  }
});

// Added by scripts/add_demographics.py; a few block groups dropped out of the
// newer national file, so this checks for "nearly all", not every one.
describe("people of color in the city data", () => {
  for (const city of CITIES) {
    it(`covers nearly every ${city.label} block group`, () => {
      const data = JSON.parse(DATA_FILES[city.dataUrl]) as {
        features: Array<{ properties: { pctpoc?: number | null } }>;
      };
      const withShare = data.features.filter((f) => typeof f.properties.pctpoc === "number").length;
      expect(withShare / data.features.length).toBeGreaterThan(0.95);
    });
  }
});

describe("each city's data file", () => {
  for (const city of CITIES) {
    it(`exists for ${city.label}, with usable block groups inside its bbox`, () => {
      const raw = DATA_FILES[city.dataUrl];
      expect(raw).toBeDefined();
      const data = JSON.parse(raw) as {
        features: Array<{ properties: { GEOID: string; holc_grade: string | null }; geometry: { coordinates: unknown } }>;
      };
      expect(data.features.length).toBeGreaterThan(0);
      const [west, north, east, south] = city.bbox;
      for (const feature of data.features) {
        expect(feature.properties.GEOID).toMatch(/^\d{12}$/);
        // Only HOLC's four grades (or none) — the app has no color for anything else.
        expect([null, "A", "B", "C", "D"]).toContain(feature.properties.holc_grade);
        const [lon, lat] = firstPoint(feature.geometry.coordinates);
        expect(lon).toBeGreaterThanOrEqual(west);
        expect(lon).toBeLessThanOrEqual(east);
        expect(lat).toBeGreaterThanOrEqual(south);
        expect(lat).toBeLessThanOrEqual(north);
      }
    });

    // The national map colors dots from the stored value, so it must match
    // what the data actually says.
    it(`stores ${city.label}'s redlining heat gap to match its data`, () => {
      const computed = redliningHeatGap(JSON.parse(DATA_FILES[city.dataUrl]).features);
      if (computed === null) expect(city.redliningHeatGap).toBeNull();
      else expect(city.redliningHeatGap).toBeCloseTo(computed, 1);
    });
  }
});

function firstPoint(coordinates: unknown): [number, number] {
  let current = coordinates;
  while (Array.isArray(current) && Array.isArray(current[0])) current = current[0];
  return current as [number, number];
}

describe("findOtherCity", () => {
  const baltimore = CITIES.find((c) => c.id === "baltimore")!;

  it("recognizes another mapped city's name, so Baltimore's Chicago Alley isn't the answer", () => {
    expect(findOtherCity("Chicago", baltimore)?.id).toBe("chicago");
  });

  it("ignores case, punctuation, and a trailing state", () => {
    expect(findOtherCity("  new york, NY ", baltimore)?.id).toBe("newyork");
    expect(findOtherCity("chicago il", baltimore)?.id).toBe("chicago");
  });

  it("leaves the current city's own name to the geocoder", () => {
    expect(findOtherCity("Baltimore", baltimore)).toBeNull();
  });

  it("doesn't catch a street that only starts with a city's name", () => {
    expect(findOtherCity("Boston Street", baltimore)).toBeNull();
    expect(findOtherCity("", baltimore)).toBeNull();
  });
});

describe("cityName", () => {
  it("drops the state", () => {
    expect(cityName(CITIES.find((c) => c.id === "chicago")!)).toBe("Chicago");
  });
});
