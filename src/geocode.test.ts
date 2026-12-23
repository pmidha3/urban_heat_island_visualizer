import { describe, it, expect, vi, afterEach } from "vitest";
import {
  findFeatureContainingPoint,
  geocodeAddress,
  missingHouseNumberMessage,
  numberNotZipCodeMessage,
  shortPlaceName,
} from "./geocode";
import type { FeatureCollection } from "geojson";

const SQUARE_FEATURE_COLLECTION: FeatureCollection<
  import("geojson").Geometry,
  { name: string }
> = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { name: "square" },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [0, 0],
            [0, 10],
            [10, 10],
            [10, 0],
            [0, 0],
          ],
        ],
      },
    },
  ],
};

describe("findFeatureContainingPoint", () => {
  it("finds the feature when the point is inside it", () => {
    const match = findFeatureContainingPoint(5, 5, SQUARE_FEATURE_COLLECTION);
    expect(match?.properties.name).toBe("square");
  });

  it("returns null when the point is outside every feature", () => {
    const match = findFeatureContainingPoint(50, 50, SQUARE_FEATURE_COLLECTION);
    expect(match).toBeNull();
  });
});

describe("geocodeAddress", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns null for an empty query without making a request", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await geocodeAddress("   ", [-86, 38.4, -85.4, 38]);
    expect(result).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns null when Nominatim finds no matches", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => [] }),
    );
    const result = await geocodeAddress("somewhere that doesn't exist", [-86, 38.4, -85.4, 38]);
    expect(result).toBeNull();
  });

  it("returns the parsed coordinates for a successful match", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [{ lat: "38.25", lon: "-85.75", display_name: "Louisville, KY" }],
      }),
    );
    const result = await geocodeAddress("Louisville, KY", [-86, 38.4, -85.4, 38]);
    expect(result).toEqual({ lat: 38.25, lon: -85.75, displayName: "Louisville, KY" });
  });

  it("throws when the request fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(geocodeAddress("Louisville, KY", [-86, 38.4, -85.4, 38])).rejects.toThrow();
  });

  describe("when the search starts with a house number", () => {
    const stubMatch = (match: object) =>
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: true,
          json: async () => [{ lat: "39.3", lon: "-76.6", display_name: "Somewhere, Baltimore", ...match }],
        }),
      );

    it("flags a fake number on a real street, because the match is only the street", async () => {
      stubMatch({ class: "highway", address: { road: "North Charles Street" } });
      const result = await geocodeAddress("99999 North Charles Street", [-76.7, 39.4, -76.5, 39.2]);
      expect(result?.missingHouseNumber).toEqual({ houseNumber: "99999", street: "North Charles Street" });
    });

    it("doesn't flag a real address, whose match includes the number", async () => {
      stubMatch({ class: "building", address: { house_number: "1", road: "North Charles Street" } });
      const result = await geocodeAddress("1 North Charles Street", [-76.7, 39.4, -76.5, 39.2]);
      expect(result?.missingHouseNumber).toBeUndefined();
    });

    it("doesn't mistake a numbered street for a house number", async () => {
      stubMatch({ class: "highway", address: { road: "West 42nd Street" } });
      const result = await geocodeAddress("42nd Street", [-76.7, 39.4, -76.5, 39.2]);
      expect(result?.missingHouseNumber).toBeUndefined();
    });

    it("doesn't flag a place whose name starts with a number", async () => {
      stubMatch({ class: "place", address: { neighbourhood: "Five Points" } });
      const result = await geocodeAddress("5 Points", [-76.7, 39.4, -76.5, 39.2]);
      expect(result?.missingHouseNumber).toBeUndefined();
    });

    it("asks the geocoder for address details, which the check depends on", async () => {
      stubMatch({ class: "building", address: { house_number: "1" } });
      await geocodeAddress("1 North Charles Street", [-76.7, 39.4, -76.5, 39.2]);
      const requestedUrl = vi.mocked(fetch).mock.calls[0][0] as string;
      expect(requestedUrl).toContain("addressdetails=1");
    });
  });
});

describe("geocodeAddress, when the search is only a number", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const BALTIMORE_BBOX: [number, number, number, number] = [-76.71, 39.37, -76.53, 39.2];
  const stubMatch = (match: object) =>
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [{ lat: "39.3", lon: "-76.6", display_name: "Somewhere, Baltimore", ...match }],
      }),
    );

  it("flags a match that isn't a ZIP code, such as the bus stop numbered 12345", async () => {
    stubMatch({ class: "highway", type: "bus_stop" });
    const result = await geocodeAddress("12345", BALTIMORE_BBOX);
    expect(result?.numberNotZipCode).toBe("12345");
  });

  it("accepts a real ZIP code in the city", async () => {
    stubMatch({ class: "place", type: "postcode" });
    const result = await geocodeAddress("21217", BALTIMORE_BBOX);
    expect(result?.numberNotZipCode).toBeUndefined();
  });

  it("doesn't flag a search that has words as well as a number", async () => {
    stubMatch({ class: "highway", type: "residential", address: { road: "West 42nd Street" } });
    const result = await geocodeAddress("42nd Street", BALTIMORE_BBOX);
    expect(result?.numberNotZipCode).toBeUndefined();
  });
});

describe("numberNotZipCodeMessage", () => {
  it("treats five digits as a ZIP code", () => {
    expect(numberNotZipCodeMessage("12345", "Baltimore")).toBe(
      "Couldn't find ZIP code 12345 in Baltimore. To search an address, add the street name after the number.",
    );
  });

  it("treats any other number as the start of an address", () => {
    expect(numberNotZipCodeMessage("7", "Baltimore")).toBe(
      "To search an address, add the street name after 7, or try a ZIP code or neighborhood name.",
    );
  });
});

describe("missingHouseNumberMessage", () => {
  it("names the number and street, and says what to try next", () => {
    expect(missingHouseNumberMessage({ houseNumber: "99999", street: "North Charles Street" })).toBe(
      "Couldn't find house number 99999 on North Charles Street. Check the number, or search the street or neighborhood name.",
    );
  });
});

describe("shortPlaceName", () => {
  it("keeps just the first two parts, so a visitor can see what their search matched", () => {
    expect(shortPlaceName("Mathews Avenue, Saint Denis, Louisville, Jefferson County, Kentucky, 40216, United States")).toBe(
      "Mathews Avenue, Saint Denis",
    );
  });

  it("handles a result with only one part", () => {
    expect(shortPlaceName("Louisville")).toBe("Louisville");
  });
});
