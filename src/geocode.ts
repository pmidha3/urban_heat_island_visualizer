import type { Feature, FeatureCollection, Geometry, Position } from "geojson";

function pointInRing(x: number, y: number, ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function pointInGeometry(x: number, y: number, geometry: Geometry): boolean {
  if (geometry.type === "Polygon") {
    const [exterior, ...holes] = geometry.coordinates;
    return pointInRing(x, y, exterior) && !holes.some((hole) => pointInRing(x, y, hole));
  }
  if (geometry.type === "MultiPolygon") {
    return geometry.coordinates.some(([exterior, ...holes]) => {
      return pointInRing(x, y, exterior) && !holes.some((hole) => pointInRing(x, y, hole));
    });
  }
  return false;
}

// Finds which feature in a polygon/multipolygon FeatureCollection contains
// a given point, if any — e.g. which neighborhood a searched address falls in.
export function findFeatureContainingPoint<P>(
  lon: number,
  lat: number,
  data: FeatureCollection<Geometry, P>,
): Feature<Geometry, P> | null {
  for (const feature of data.features) {
    if (feature.geometry && pointInGeometry(lon, lat, feature.geometry)) {
      return feature;
    }
  }
  return null;
}

export interface MissingHouseNumber {
  houseNumber: string;
  street: string;
}

export interface GeocodeResult {
  lat: number;
  lon: number;
  displayName: string;
  // Set when the search named a house number but only the street was found,
  // so this point is just somewhere along the street, not the address.
  missingHouseNumber?: MissingHouseNumber;
  // Set when the search was only a number and the match isn't a ZIP code
  // area: Nominatim also matches numbers against things like bus stop IDs.
  numberNotZipCode?: string;
}

interface NominatimMatch {
  lat: string;
  lon: string;
  display_name: string;
  class?: string;
  type?: string;
  address?: { house_number?: string; road?: string };
}

// A leading number followed by more words, as in "99999 North Charles Street".
// Ordinal street names like "42nd Street" don't fit, since "nd" isn't one letter.
const LEADING_HOUSE_NUMBER = /^(\d+[a-z]?)\s+\S/i;

function findMissingHouseNumber(query: string, match: NominatimMatch): MissingHouseNumber | undefined {
  const typedNumber = LEADING_HOUSE_NUMBER.exec(query)?.[1];
  // Nominatim files roads under the class "highway". Other classes, such as a
  // place named "5 Points", can legitimately match without a house number.
  if (!typedNumber || match.class !== "highway" || match.address?.house_number) return undefined;
  return { houseNumber: typedNumber, street: match.address?.road ?? shortPlaceName(match.display_name) };
}

// Says "couldn't find" rather than "doesn't exist": OpenStreetMap doesn't list
// every house number, so a real address can end up here too.
export function missingHouseNumberMessage({ houseNumber, street }: MissingHouseNumber): string {
  return `Couldn't find house number ${houseNumber} on ${street}. Check the number, or search the street or neighborhood name.`;
}

const ONLY_A_NUMBER = /^\d+$/;

function findNumberNotZipCode(query: string, match: NominatimMatch): string | undefined {
  return ONLY_A_NUMBER.test(query) && match.type !== "postcode" ? query : undefined;
}

// A five-digit number was probably meant as a ZIP code; any other bare
// number was probably the start of an address.
export function numberNotZipCodeMessage(number: string, cityName: string): string {
  if (number.length === 5) {
    return `Couldn't find ZIP code ${number} in ${cityName}. To search an address, add the street name after the number.`;
  }
  return `To search an address, add the street name after ${number}, or try a ZIP code or neighborhood name.`;
}

// Looks up an address or place name using Nominatim (OpenStreetMap's free
// geocoder — no API key needed), restricted to the given bounding box.
export async function geocodeAddress(
  query: string,
  bbox: [number, number, number, number],
): Promise<GeocodeResult | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const params = new URLSearchParams({
    format: "json",
    q: trimmed,
    viewbox: bbox.join(","),
    bounded: "1",
    limit: "1",
    addressdetails: "1",
  });

  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`);
  if (!response.ok) {
    throw new Error(`Geocoding request failed with status ${response.status}`);
  }

  const results = (await response.json()) as NominatimMatch[];
  if (results.length === 0) return null;

  const [result] = results;
  return {
    lat: parseFloat(result.lat),
    lon: parseFloat(result.lon),
    displayName: result.display_name,
    missingHouseNumber: findMissingHouseNumber(trimmed, result),
    numberNotZipCode: findNumberNotZipCode(trimmed, result),
  };
}

// Nominatim's display_name runs from most to least specific ("Mathews
// Avenue, Saint Denis, Louisville, Jefferson County, Kentucky, ...") — the
// first two parts are enough to tell a visitor what their search matched.
export function shortPlaceName(displayName: string): string {
  return displayName.split(",").slice(0, 2).map((part) => part.trim()).join(", ");
}
