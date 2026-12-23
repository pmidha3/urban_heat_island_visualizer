"""Add who-lives-there fields to every city's data file from American Forests'
national Tree Equity Score data.

Usage:
    python3 scripts/add_demographics.py path/to/national_geojson.zip

The zip (https://tes-app-data-share.s3.amazonaws.com/national/national_geojson.zip)
is read in place, one block group per line, without unzipping its ~1 GB
GeoJSON. Only the fields below are added, matched by block group GEOID, so
every value already in the app (heat, canopy, poverty, scores, HOLC grades)
stays exactly as it was even if the national file has been updated since.
"""

import glob
import io
import json
import sys
import zipfile

# Both are 0-1 fractions in the national data, like pctpov.
FIELDS = [
    "pctpoc",  # share of residents who are people of color
    # Share of residents who are children or seniors. Its map layer was
    # dropped (it barely tracks heat), but the field stays in the data so the
    # layer is easy to bring back.
    "dep_perc",
]


def read_national_fields(zip_path, wanted_geoids):
    found = {}
    with zipfile.ZipFile(zip_path) as archive:
        name = next(n for n in archive.namelist() if n.endswith(".geojson"))
        with io.TextIOWrapper(archive.open(name), encoding="utf-8") as national:
            for line in national:
                line = line.strip().rstrip(",")
                if not line.startswith('{ "type": "Feature"'):
                    continue
                # The GEOID is near the start of each line, so most block
                # groups can be skipped without parsing the whole feature.
                geoid = line.split('"GEOID": "', 1)[1][:12]
                if geoid not in wanted_geoids:
                    continue
                properties = json.loads(line)["properties"]
                found[geoid] = {field: properties[field] for field in FIELDS}
    return found


def main(zip_path):
    paths = sorted(glob.glob("public/data/*-heat.geojson"))
    cities = {path: json.load(open(path)) for path in paths}
    wanted = {f["properties"]["GEOID"] for data in cities.values() for f in data["features"]}
    found = read_national_fields(zip_path, wanted)

    for path, data in cities.items():
        missing = 0
        for feature in data["features"]:
            values = found.get(feature["properties"]["GEOID"])
            if values is None:
                missing += 1
            for field in FIELDS:
                feature["properties"][field] = values[field] if values else None
        with open(path, "w") as f:
            json.dump(data, f, separators=(",", ":"))
        print(f"{path}: {len(data['features']) - missing} of {len(data['features'])} block groups matched")


if __name__ == "__main__":
    main(sys.argv[1])
