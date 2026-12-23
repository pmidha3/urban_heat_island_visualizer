"""Fill in neighborhood names for New York City block groups.

Usage:
    python3 scripts/add_nyc_names.py

NYC's official neighborhoods (2020 Neighborhood Tabulation Areas, "NTAs")
are built out of whole 2020 census tracts, and NYC Open Data publishes the
tract -> NTA table ("2020 Census Tracts", dataset 63ge-mke6). A block
group's 12-digit GEOID starts with its tract's 11-digit GEOID, so every
block group gets its neighborhood by an exact lookup, with no spatial join.
"""

import json
import urllib.request
from collections import Counter

TRACTS_URL = "https://data.cityofnewyork.us/resource/63ge-mke6.json?$select=geoid,ntaname&$limit=5000"
DATA_PATH = "public/data/newyork-heat.geojson"


def main():
    with urllib.request.urlopen(TRACTS_URL) as response:
        tracts = json.load(response)
    name_by_tract = {t["geoid"]: t["ntaname"] for t in tracts}

    with open(DATA_PATH) as f:
        data = json.load(f)

    missing = []
    for feature in data["features"]:
        props = feature["properties"]
        name = name_by_tract.get(props["GEOID"][:11])
        props["neighborhood"] = name
        if name is None:
            missing.append(props["GEOID"])

    with open(DATA_PATH, "w") as f:
        json.dump(data, f, separators=(",", ":"))

    names = Counter(f["properties"]["neighborhood"] for f in data["features"])
    print(f"{len(tracts)} tracts; named {len(data['features']) - len(missing)} of {len(data['features'])} block groups")
    print(f"{len(names) - (1 if missing else 0)} distinct neighborhoods; unmatched block groups: {missing[:10]}")


if __name__ == "__main__":
    main()
