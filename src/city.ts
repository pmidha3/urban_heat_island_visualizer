export interface CityDef {
  id: string;
  label: string;
  // [minLon, maxLat, maxLon, minLat] — Nominatim's bbox order, matches geocode.ts.
  bbox: [number, number, number, number];
  dataUrl: string;
  // Precomputed redliningHeatGap (see national.ts) of this city's data, so
  // the national map doesn't have to download every city's file to color
  // its dots. city.test.ts recomputes it from the data to keep it in sync.
  redliningHeatGap: number | null;
  // Climate Central's 2024 Urban Heat Island Index for the city: the average
  // extra heat (°F) its built environment adds, per resident. Copied from
  // their published city spreadsheet; it's what picked the top-10 cities.
  heatIslandIndex: number;
  // The city's 1930s HOLC map (scripts/extract_holc.py). A city with one gets
  // the time dial; year is when its map was made. hasSurveyorText is false
  // where Mapping Inequality has no transcribed area descriptions.
  holcMap?: { dataUrl: string; year: number; hasSurveyorText: boolean };
}

export const CITIES: CityDef[] = [
  {
    id: "louisville",
    label: "Louisville, KY",
    bbox: [-85.94412, 38.37342, -85.40735, 38.00165],
    dataUrl: "/data/jefferson-heat.geojson",
    redliningHeatGap: 6.9,
    heatIslandIndex: 8.08,
    // The map's legend reads "March 12, 1938."
    holcMap: { dataUrl: "/data/louisville-holc.geojson", year: 1938, hasSurveyorText: false },
  },
  {
    id: "chicago",
    label: "Chicago, IL",
    // Computed from the extracted Chicago block groups themselves (the city
    // of Chicago proper, not the wider metro area), same approach as
    // Louisville's bbox.
    bbox: [-87.959242, 42.023135, -87.524165, 41.644286],
    dataUrl: "/data/chicago-heat.geojson",
    redliningHeatGap: 0.5,
    heatIslandIndex: 8.71,
  },
  // The rest of Climate Central's top 10 US urban heat islands (2024 Urban
  // Heat Island Index, by average extra heat per resident), extracted by
  // scripts/extract_cities.py, which also printed these bboxes.
  {
    id: "newyork",
    label: "New York, NY",
    bbox: [-74.25571, 40.91528, -73.70017, 40.49604],
    dataUrl: "/data/newyork-heat.geojson",
    redliningHeatGap: 1.4,
    heatIslandIndex: 9.65,
  },
  {
    id: "sanfrancisco",
    label: "San Francisco, CA",
    bbox: [-122.51495, 37.83232, -122.32792, 37.70807],
    dataUrl: "/data/sanfrancisco-heat.geojson",
    redliningHeatGap: 6.5,
    heatIslandIndex: 9.14,
  },
  {
    id: "newark",
    label: "Newark, NJ",
    bbox: [-74.25136, 40.78827, -74.11279, 40.67437],
    dataUrl: "/data/newark-heat.geojson",
    redliningHeatGap: 3.6,
    heatIslandIndex: 9.04,
  },
  {
    id: "philadelphia",
    label: "Philadelphia, PA",
    bbox: [-75.30471, 40.14394, -74.94676, 39.85841],
    dataUrl: "/data/philadelphia-heat.geojson",
    redliningHeatGap: 3.2,
    heatIslandIndex: 8.49,
  },
  {
    id: "washington",
    label: "Washington, DC",
    bbox: [-77.11976, 38.99585, -76.90939, 38.79165],
    dataUrl: "/data/washington-heat.geojson",
    redliningHeatGap: null,
    heatIslandIndex: 8.49,
  },
  {
    id: "westpalmbeach",
    label: "West Palm Beach, FL",
    bbox: [-80.21639, 26.81193, -80.04288, 26.64437],
    dataUrl: "/data/westpalmbeach-heat.geojson",
    redliningHeatGap: null,
    heatIslandIndex: 8.47,
  },
  {
    id: "boston",
    label: "Boston, MA",
    bbox: [-71.19125, 42.3974, -70.95303, 42.22798],
    dataUrl: "/data/boston-heat.geojson",
    redliningHeatGap: 7.3,
    heatIslandIndex: 8.42,
  },
  {
    id: "miami",
    label: "Miami, FL",
    bbox: [-80.31861, 25.85579, -80.13908, 25.70037],
    dataUrl: "/data/miami-heat.geojson",
    redliningHeatGap: 9.2,
    heatIslandIndex: 8.38,
  },
  {
    id: "baltimore",
    label: "Baltimore, MD",
    bbox: [-76.71152, 39.37221, -76.52945, 39.19721],
    dataUrl: "/data/baltimore-heat.geojson",
    redliningHeatGap: 9.2,
    heatIslandIndex: 8.36,
    holcMap: { dataUrl: "/data/baltimore-holc.geojson", year: 1937, hasSurveyorText: true },
  },
];

export const DEFAULT_CITY = CITIES[0];

export const APP_NAME = "Tree Equity Map";

// City first, so it's still readable when the browser shortens a narrow tab.
export function pageTitle(city: CityDef): string {
  return `${city.label} · ${APP_NAME}`;
}

// The city alone, without its state: "Chicago" from "Chicago, IL".
export function cityName(city: CityDef): string {
  return city.label.split(",")[0];
}

function normalizeCityText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// The other mapped city a search names, if any ("chicago" or "Chicago, IL"
// while viewing Baltimore). The geocoder only searches inside the current
// city, so it would otherwise land on a look-alike such as Chicago Alley.
export function findOtherCity(query: string, current: CityDef): CityDef | null {
  const wanted = normalizeCityText(query);
  if (!wanted) return null;
  return (
    CITIES.find(
      (city) =>
        city.id !== current.id &&
        (normalizeCityText(cityName(city)) === wanted || normalizeCityText(city.label) === wanted),
    ) ?? null
  );
}
