import { describe, it, expect } from "vitest";
import {
  describeNeighborhood,
  findNeighborhood,
  titleCase,
  colorForTempDiff,
  colorForCanopy,
  colorForPeopleOfColor,
  colorForEquityScore,
  colorForHolcGrade,
  hasHolcGrades,
  NO_DATA_COLOR,
  LAYERS,
  type NeighborhoodProperties,
} from "./neighborhood";

function makeProps(overrides: Partial<NeighborhoodProperties> = {}): NeighborhoodProperties {
  return {
    GEOID: "211110002011",
    tes: 87,
    pctpov: 0.6,
    temp_diff: 11.7,
    treecanopy: 15,
    neighborhood: "PORTLAND",
    holc_grade: "D",
    pctpoc: 0.72,
    ...overrides,
  };
}

describe("titleCase", () => {
  it("title-cases an all-caps name", () => {
    expect(titleCase("PORTLAND")).toBe("Portland");
  });

  it("keeps small words like 'of' lowercase, except the first word", () => {
    expect(titleCase("REMAINDER OF CITY")).toBe("Remainder of City");
  });

  it("leaves an already mixed-case name untouched", () => {
    expect(titleCase("McKinley Park")).toBe("McKinley Park");
    expect(titleCase("O'Hare")).toBe("O'Hare");
  });
});

describe("describeNeighborhood", () => {
  it("shows the real neighborhood name and all four values when present", () => {
    const html = describeNeighborhood(makeProps());
    expect(html).toContain("Portland");
    expect(html).toContain("11.7°F");
    expect(html).toContain("15%");
    expect(html).toContain("60%");
    expect(html).toContain("87 / 100");
  });

  it("falls back to the GEOID when there's no named neighborhood", () => {
    const html = describeNeighborhood(makeProps({ neighborhood: null }));
    expect(html).toContain("Jefferson County block group 211110002011");
  });

  it("uses the given city label in that fallback, for cities other than Louisville", () => {
    const html = describeNeighborhood(makeProps({ neighborhood: null }), undefined, "Chicago, IL");
    expect(html).toContain("Chicago, IL block group 211110002011");
    expect(html).not.toContain("Jefferson County");
  });

  it("shows 'no data' for any missing value instead of crashing or showing blank", () => {
    const html = describeNeighborhood(
      makeProps({ temp_diff: null, treecanopy: null, pctpov: null, tes: null }),
    );
    const noDataCount = html.split("no data").length - 1;
    expect(noDataCount).toBe(4);
  });

  it("shows the HOLC grade with its historic label", () => {
    const html = describeNeighborhood(makeProps({ holc_grade: "D" }));
    expect(html).toContain('D, "Hazardous" (redlined)');
  });

  it("says a block group wasn't mapped when it has no HOLC grade", () => {
    const html = describeNeighborhood(makeProps({ holc_grade: null }));
    expect(html).toContain("not mapped in 1930s survey");
  });

  it("bolds the row matching the highlighted layer, and no other row", () => {
    const html = describeNeighborhood(makeProps(), "treecanopy");
    expect(html).toContain("<strong>Tree canopy: 15%</strong>");
    expect(html).not.toContain("<strong>Heat differential: 11.7°F</strong>");
  });

  it("bolds nothing when no layer is highlighted", () => {
    const html = describeNeighborhood(makeProps());
    expect(html).not.toContain("<strong>Heat differential");
    expect(html).not.toContain("<strong>Tree canopy");
  });

  it("shows the share of residents who are people of color", () => {
    const html = describeNeighborhood(makeProps());
    expect(html).toContain("People of color: 72%");
  });

  it("lists smaller neighborhoods inside a named block group", () => {
    const html = describeNeighborhood(
      makeProps({ neighborhood: "Locust Point Industrial Area", also_includes: ["Locust Point"] }),
    );
    expect(html).toContain("<strong>Locust Point Industrial Area</strong>");
    expect(html).toContain("Also includes parts of Locust Point");
  });

  it("titles a block group with no majority neighborhood by the ones it contains, not its ID", () => {
    const html = describeNeighborhood(
      makeProps({ neighborhood: null, also_includes: ["Inner Harbor", "Little Italy"] }),
      undefined,
      "Baltimore, MD",
    );
    expect(html).toContain("<strong>Parts of Inner Harbor, Little Italy</strong>");
    expect(html).not.toContain("block group");
  });
});

describe("colorForPeopleOfColor", () => {
  it("shades a larger share of people of color darker", () => {
    expect(colorForPeopleOfColor(0.95)).not.toBe(colorForPeopleOfColor(0.05));
    expect(colorForPeopleOfColor(0.95)).toBe("#6e016b");
  });

  it("uses the no-data color when the share is missing", () => {
    expect(colorForPeopleOfColor(null)).toBe(NO_DATA_COLOR);
  });
});

describe("findNeighborhood", () => {
  function feature(geoid: string, neighborhood: string | null, alsoIncludes: string[] | null = null) {
    return { properties: makeProps({ GEOID: geoid, neighborhood, also_includes: alsoIncludes }) };
  }
  const features = [
    feature("1", "Mission"),
    feature("2", "Mission"),
    feature("3", "Mission Bay"),
    feature("4", "Cleveland Park, Woodley Park, Massachusetts Avenue Heights"),
    feature("5", "Harlem (North)"),
    feature("6", "Harlem (South)"),
    feature("7", null, ["Inner Harbor", "Little Italy"]),
    feature("8", "Lemon City/Little Haiti"),
    feature("9", "FLAMINGO PARK"),
  ];
  const geoids = (match: ReturnType<typeof findNeighborhood>) => match?.features.map((f) => f.properties.GEOID);

  it("finds every block group of an exactly named neighborhood, ignoring case", () => {
    const match = findNeighborhood("mission", features);
    expect(match?.label).toBe("Mission");
    expect(geoids(match)).toEqual(["1", "2"]);
  });

  it("finds one neighborhood packed into a longer name", () => {
    expect(findNeighborhood("Woodley Park", features)?.label).toBe("Woodley Park");
    expect(geoids(findNeighborhood("little haiti", features))).toEqual(["8"]);
  });

  it("finds a small neighborhood that only appears in also_includes", () => {
    expect(geoids(findNeighborhood("Little Italy", features))).toEqual(["7"]);
  });

  it("combines a few names that start with the search", () => {
    const match = findNeighborhood("harlem", features);
    expect(match?.label).toBe("Harlem (North), Harlem (South)");
    expect(geoids(match)).toEqual(["5", "6"]);
  });

  it("title-cases all-caps names in its label", () => {
    expect(findNeighborhood("flamingo park", features)?.label).toBe("Flamingo Park");
  });

  it("returns null for an address or unknown place, so search falls back to the geocoder", () => {
    expect(findNeighborhood("123 Main St", features)).toBeNull();
    expect(findNeighborhood("Ironbound", features)).toBeNull();
    expect(findNeighborhood("   ", features)).toBeNull();
  });
});

describe("colorForTempDiff", () => {
  it("returns the no-data color for null", () => {
    expect(colorForTempDiff(null)).toBe(NO_DATA_COLOR);
  });

  it("returns different colors for a hot neighborhood and a cool one", () => {
    expect(colorForTempDiff(18)).not.toBe(colorForTempDiff(-12));
  });
});

describe("colorForCanopy", () => {
  it("returns the no-data color for null", () => {
    expect(colorForCanopy(null)).toBe(NO_DATA_COLOR);
  });

  it("returns different colors for high and low canopy coverage", () => {
    expect(colorForCanopy(44)).not.toBe(colorForCanopy(2));
  });
});

describe("LAYERS", () => {
  it("gives every layer a non-empty plain-language description", () => {
    for (const layer of LAYERS) {
      expect(layer.description.length).toBeGreaterThan(20);
    }
  });
});

describe("colorForHolcGrade", () => {
  it("returns the no-data color for null (not mapped in the 1930s survey)", () => {
    expect(colorForHolcGrade(null)).toBe(NO_DATA_COLOR);
  });

  it("returns a different color for each of the four grades", () => {
    const colors = ["A", "B", "C", "D"].map(colorForHolcGrade);
    expect(new Set(colors).size).toBe(4);
  });
});

describe("colorblind-friendly colors", () => {
  const legendColors = (key: string) => LAYERS.find((layer) => layer.key === key)!.legend.map((entry) => entry.color);

  it("runs the Tree Equity Score from brown to teal, clear of heat's red and blue", () => {
    expect(colorForEquityScore(50)).toBe("#8c510a");
    expect(colorForEquityScore(95)).toBe("#01665e");
  });

  it("makes HOLC grade D much darker than A", () => {
    expect(colorForHolcGrade("A")).toBe("#5fb04f");
    expect(colorForHolcGrade("D")).toBe("#8e1b2b");
  });

  it("keeps the legends matching the map", () => {
    expect(legendColors("tes")[0]).toBe(colorForEquityScore(95));
    expect(legendColors("holc_grade")[3]).toBe(colorForHolcGrade("D"));
  });

  it("gives every step a different color", () => {
    expect(new Set(legendColors("tes")).size).toBe(6);
    expect(new Set(["A", "B", "C", "D"].map(colorForHolcGrade)).size).toBe(4);
  });

  it("still shows no-data areas in gray", () => {
    expect(colorForEquityScore(null)).toBe(NO_DATA_COLOR);
    expect(colorForHolcGrade(null)).toBe(NO_DATA_COLOR);
  });
});

describe("hasHolcGrades", () => {
  it("is false for a city with no 1930s map at all (e.g. Washington, DC)", () => {
    expect(hasHolcGrades([{ properties: { holc_grade: null } }, { properties: { holc_grade: null } }])).toBe(false);
  });

  it("is true when even some areas were graded", () => {
    expect(hasHolcGrades([{ properties: { holc_grade: null } }, { properties: { holc_grade: "D" } }])).toBe(true);
  });
});
