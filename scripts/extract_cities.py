"""Extract per-city data files from American Forests' national Tree Equity Score data.

Usage:
    python3 scripts/extract_cities.py path/to/national_tes.geojson

The national file (~1 GB unzipped) comes from
https://tes-app-data-share.s3.amazonaws.com/national/national_geojson.zip and
has one block group per line, so it's streamed rather than loaded whole.
Writes public/data/<id>-heat.geojson for each city in CITIES below, keeping
only the fields the app uses, and prints each city's bounding box in the
[minLon, maxLat, maxLon, minLat] order src/city.ts expects.

Neighborhood names start out empty; Chicago's and Louisville's were added
afterward by separate spatial joins (see PLAN.md).
"""

import json
import sys

# (id used in file names and src/city.ts, "place" value in the national data, state)
CITIES = [
    ("newyork", "New York", "NY"),
    ("sanfrancisco", "San Francisco", "CA"),
    ("newark", "Newark", "NJ"),
    ("philadelphia", "Philadelphia", "PA"),
    ("washington", "Washington", "DC"),
    ("westpalmbeach", "West Palm Beach", "FL"),
    ("boston", "Boston", "MA"),
    ("miami", "Miami", "FL"),
    ("baltimore", "Baltimore", "MD"),
]

# ~1 m precision, plenty for block-group boundaries, and much smaller files.
COORD_DECIMALS = 5
HOLC_GRADES = {"A", "B", "C", "D"}


def round_coords(coords):
    if isinstance(coords[0], (int, float)):
        return [round(c, COORD_DECIMALS) for c in coords]
    return [round_coords(c) for c in coords]


def slim_properties(p):
    canopy = p["treecanopy"]
    return {
        "GEOID": p["GEOID"],
        "tes": p["tes"],
        "pctpov": p["pctpov"],
        "temp_diff": p["temp_diff"],
        # The national data stores canopy as a 0-1 fraction; the app expects a percent.
        "treecanopy": round(canopy * 100, 2) if canopy is not None else None,
        "neighborhood": None,
        # A handful of NYC block groups carry an "E" grade, which isn't one of
        # HOLC's four grades; treat anything outside A-D as ungraded.
        "holc_grade": p["holc_grade"] if p["holc_grade"] in HOLC_GRADES else None,
    }


def main(national_path):
    wanted = {(place, state): city_id for city_id, place, state in CITIES}
    features = {city_id: [] for city_id, _, _ in CITIES}
    with open(national_path) as national:
        for line in national:
            line = line.strip().rstrip(",")
            if not line.startswith('{ "type": "Feature"'):
                continue
            feature = json.loads(line)
            p = feature["properties"]
            city_id = wanted.get((p["place"], p["state_abbr"]))
            if city_id is None:
                continue
            features[city_id].append(
                {
                    "type": "Feature",
                    "properties": slim_properties(p),
                    "geometry": {
                        "type": feature["geometry"]["type"],
                        "coordinates": round_coords(feature["geometry"]["coordinates"]),
                    },
                }
            )

    for city_id, city_features in features.items():
        path = f"public/data/{city_id}-heat.geojson"
        with open(path, "w") as out:
            json.dump({"type": "FeatureCollection", "features": city_features}, out, separators=(",", ":"))
        lons, lats = [], []
        for f in city_features:
            polygons = [f["geometry"]["coordinates"]] if f["geometry"]["type"] == "Polygon" else f["geometry"]["coordinates"]
            for polygon in polygons:
                for lon, lat in polygon[0]:
                    lons.append(lon)
                    lats.append(lat)
        bbox = [min(lons), max(lats), max(lons), min(lats)]
        print(f"{city_id}: {len(city_features)} block groups, bbox {bbox}")


if __name__ == "__main__":
    main(sys.argv[1])
