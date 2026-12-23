import { describe, it, expect } from "vitest";
import { CITIES } from "./city";
import { OPENING_NOW, explorerButtonLabel } from "./opening";

describe("the opening screen's claims", () => {
  it('says formerly "Hazardous" areas run hotter in all nine cities, which matches the data', () => {
    const citiesWithMaps = CITIES.filter((city) => city.redliningHeatGap !== null);
    expect(citiesWithMaps).toHaveLength(9);
    expect(citiesWithMaps.every((city) => city.redliningHeatGap! > 0)).toBe(true);
    expect(OPENING_NOW.text).toContain("in all nine cities here with these maps");
  });

  it("keeps HOLC's grade name in quotation marks and says surfaces, not air", () => {
    expect(OPENING_NOW.text).toContain('"Hazardous"');
    expect(OPENING_NOW.text).toContain("hotter surfaces");
  });

  it("counts the explorer's cities from the data", () => {
    expect(explorerButtonLabel(CITIES.length)).toBe("Explore 11 cities");
  });
});
