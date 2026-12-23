"""Build a city's 1930s map file: each HOLC-graded area's boundary, joined to
what the surveyors wrote about it.

Usage:
    python3 scripts/extract_holc.py path/to/mappinginequality.json path/to/ad_data.json

Both inputs come from Mapping Inequality (University of Richmond) and aren't
committed:
  https://dsl.richmond.edu/panorama/redlining/static/mappinginequality.json
  https://raw.githubusercontent.com/americanpanorama/HOLC_Area_Description_Data/master/ad_data.json

The two are joined by area_id. The surveyors' text is kept exactly as
transcribed, including its racist language and any transcription errors.
"""

import json
import sys

# Mapping Inequality's city name -> our data file.
CITIES = {
    "Baltimore": "public/data/baltimore-holc.geojson",
    # Louisville has no transcribed surveyors' text, so its areas carry only
    # their label and grade.
    "Louisville": "public/data/louisville-holc.geojson",
}

# The written fields worth reading, in our names. Most of the form is prices
# and rents, which would bury these.
TEXT_FIELDS = {
    "residents": "occupation_or_type",
    "favorable": "favorable_influences",
    "detrimental": "detrimental_influences",
    "trend": "trend_of_desirability",
    "remarks": "clarifying_remarks",
}


def round_coordinates(value):
    if isinstance(value, float):
        return round(value, 5)  # about 1 m, same as extract_cities.py
    return [round_coordinates(item) for item in value]


def build_feature(feature, description):
    properties = feature["properties"]
    area = {
        "label": properties["label"],
        "grade": properties["grade"].strip(),
        "category": properties["category"],
    }
    for name, source in TEXT_FIELDS.items():
        area[name] = (description.get(source) or "").strip() or None
    return {
        "type": "Feature",
        "properties": area,
        "geometry": {
            "type": feature["geometry"]["type"],
            "coordinates": round_coordinates(feature["geometry"]["coordinates"]),
        },
    }


def main(map_path, descriptions_path):
    with open(map_path, encoding="utf-8") as map_file:
        areas = json.load(map_file)["features"]
    with open(descriptions_path, encoding="utf-8") as descriptions_file:
        descriptions = {row["area_id"]: row for row in json.load(descriptions_file)}

    for city, output_path in CITIES.items():
        # Areas without a grade are the map's commercial and industrial zones.
        graded = [
            area
            for area in areas
            if area["properties"]["city"] == city and area["properties"]["grade"] and area["geometry"]
        ]
        features = [build_feature(area, descriptions.get(area["properties"]["area_id"], {})) for area in graded]
        with open(output_path, "w", encoding="utf-8") as output:
            json.dump({"type": "FeatureCollection", "features": features}, output, separators=(",", ":"))
        with_text = sum(1 for f in features if f["properties"]["detrimental"] or f["properties"]["remarks"])
        print(f"{city}: {len(features)} graded areas, {with_text} with surveyors' text -> {output_path}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
