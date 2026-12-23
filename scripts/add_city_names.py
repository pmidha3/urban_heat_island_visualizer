"""Fill in neighborhood names for cities whose official neighborhoods aren't
built from census geography (so, unlike New York, there's no exact lookup).

Usage:
    python3 scripts/add_city_names.py            # every city below
    python3 scripts/add_city_names.py boston     # just one

Each block group gets the official neighborhood that covers most of its area,
estimated by sampling a grid of points inside it (the same shortcut used for
Louisville's canopy and names). A block group whose winning neighborhood
covers less than half of it keeps no name, so the app falls back honestly to
its block group ID instead of guessing.

Some cities' neighborhoods (Baltimore's, Miami's) are often smaller than a
block group, so they'd never win one and would disappear from the map and
search. So each block group also lists, in "also_includes", any other
neighborhood that covers a good share of it or that it holds a good share of.
"""

import json
import re
import sys
import urllib.request
from collections import Counter

GRID_SIZE = 12
MIN_SHARE = 0.5
# Big enough to skip slivers where two boundaries are drawn slightly apart.
ALSO_INCLUDES_SHARE = 0.25


def arcgis_query(layer_url):
    return f"{layer_url}/query?where=1%3D1&outFields=*&outSR=4326&f=geojson"


def clean_association_name(name):
    """West Palm Beach's layer is the city's registered neighborhood
    associations, so "FLAMINGO PARK NEIGHBORHOOD ASSOCIATION" -> "FLAMINGO PARK"."""
    name = re.sub(r",?\s*(INC\.?|THE)$", "", name.strip())
    name = re.sub(
        r"\s+((MASTER\s+)?(HOMEOWNERS|HOMEWNERS|PROPERTY OWNERS|NEIGHBORHOOD|NEIGHBOHOOD)\s+)?ASSOCIATION(\s+OF NEIGHBORS)?$",
        "",
        name,
    )
    name = re.sub(r"\s+(HISTORIC\s+)?NEIGHBORHOOD$", "", name)
    return re.sub(r"\s+", " ", name)


# city id -> (boundary GeoJSON URL, name property, optional name cleaner)
SOURCES = {
    # DataSF "Analysis Neighborhoods" (41), the city's standard for reporting.
    "sanfrancisco": ("https://data.sfgov.org/api/geospatial/j2bu-swwd?method=export&format=GeoJSON", "nhood", None),
    # City of Newark (NewGIN) "Newark Geographies" neighborhoods (20).
    "newark": (
        arcgis_query("https://services1.arcgis.com/WAUuvHqqP3le2PMh/arcgis/rest/services/Newark_Geographies/FeatureServer/0"),
        "name",
        None,
    ),
    # OpenDataPhilly's standard Philadelphia neighborhoods map (159).
    "philadelphia": (
        "https://raw.githubusercontent.com/opendataphilly/open-geo-data/master/philadelphia-neighborhoods/philadelphia-neighborhoods.geojson",
        "MAPNAME",
        None,
    ),
    # DC Office of Planning "Neighborhood Clusters" (46). DC has no official
    # neighborhood lines; each cluster lists the neighborhoods it contains.
    "washington": (
        arcgis_query("https://maps2.dcgis.dc.gov/DCGIS/rest/services/DCGIS_DATA/Administrative_Other_Boundaries/MapServer/17"),
        "NBH_NAMES",
        None,
    ),
    # City of West Palm Beach registered neighborhood associations (59); they
    # don't cover the whole city.
    "westpalmbeach": (
        arcgis_query("https://wpbgisportal.wpb.org/server/rest/services/MayorOffice/WPB_Neighborhoods/FeatureServer/0"),
        "Name",
        clean_association_name,
    ),
    # Boston Planning & Development Agency neighborhoods, built from 2020 block groups (24).
    "boston": (
        arcgis_query("https://gis.bostonplans.org/hosting/rest/services/Hosted/Neighborhoods_BG20/FeatureServer/0"),
        "blockgr2020_ctr_neighb_name",
        None,
    ),
    # City of Miami Public Works / Planning "Miami Neighborhoods" (104).
    "miami": (arcgis_query("https://gis.miami.gov/gis/rest/services/PublicWorks/RPW_Neighborhood/MapServer/0"), "LABEL", None),
    # Baltimore Department of Planning Neighborhood Statistical Areas (278).
    "baltimore": (
        arcgis_query("https://services1.arcgis.com/mVFRs7NF4iFitgbY/ArcGIS/rest/services/DataPoints/FeatureServer/38"),
        "Name",
        None,
    ),
}


def polygons_of(geometry):
    if geometry["type"] == "Polygon":
        return [geometry["coordinates"]]
    if geometry["type"] == "MultiPolygon":
        return geometry["coordinates"]
    return []


def point_in_ring(x, y, ring):
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def point_in_polygons(x, y, polygons):
    return any(point_in_ring(x, y, p[0]) and not any(point_in_ring(x, y, hole) for hole in p[1:]) for p in polygons)


def bbox_of(polygons):
    xs = [pt[0] for p in polygons for pt in p[0]]
    ys = [pt[1] for p in polygons for pt in p[0]]
    return min(xs), min(ys), max(xs), max(ys)


def sample_points(polygons):
    min_x, min_y, max_x, max_y = bbox_of(polygons)
    points = []
    for i in range(GRID_SIZE):
        for j in range(GRID_SIZE):
            x = min_x + (i + 0.5) * (max_x - min_x) / GRID_SIZE
            y = min_y + (j + 0.5) * (max_y - min_y) / GRID_SIZE
            if point_in_polygons(x, y, polygons):
                points.append((x, y))
    return points


def load_neighborhoods(url, name_field, clean):
    request = urllib.request.Request(url, headers={"User-Agent": "tree-equity-map data script"})
    with urllib.request.urlopen(request) as response:
        data = json.load(response)
    neighborhoods = []
    for feature in data["features"]:
        name = (feature["properties"].get(name_field) or "").strip()
        polygons = polygons_of(feature["geometry"]) if feature["geometry"] else []
        if not name or not polygons:
            continue
        neighborhoods.append({"name": clean(name) if clean else name, "polygons": polygons, "bbox": bbox_of(polygons)})
    return neighborhoods


def neighborhood_at(x, y, neighborhoods):
    for n in neighborhoods:
        min_x, min_y, max_x, max_y = n["bbox"]
        if min_x <= x <= max_x and min_y <= y <= max_y and point_in_polygons(x, y, n["polygons"]):
            return n["name"]
    return None


def block_group_at(x, y, block_groups):
    for bg in block_groups:
        min_x, min_y, max_x, max_y = bg["bbox"]
        if min_x <= x <= max_x and min_y <= y <= max_y and point_in_polygons(x, y, bg["polygons"]):
            return bg
    return None


def name_block_groups(city_id):
    url, name_field, clean = SOURCES[city_id]
    neighborhoods = load_neighborhoods(url, name_field, clean)
    path = f"public/data/{city_id}-heat.geojson"
    with open(path) as f:
        data = json.load(f)

    block_groups = []
    for feature in data["features"]:
        polygons = polygons_of(feature["geometry"])
        block_groups.append({"props": feature["properties"], "polygons": polygons, "bbox": bbox_of(polygons), "also": set()})

    # Which neighborhoods cover each block group.
    for bg in block_groups:
        points = sample_points(bg["polygons"])
        votes = Counter(neighborhood_at(x, y, neighborhoods) for x, y in points)
        votes.pop(None, None)
        name = None
        if votes:
            winner, count = votes.most_common(1)[0]
            if count / len(points) >= MIN_SHARE:
                name = winner
        bg["props"]["neighborhood"] = name
        bg["also"].update(n for n, c in votes.items() if c / len(points) >= ALSO_INCLUDES_SHARE)

    # Which block groups hold each (possibly much smaller) neighborhood.
    for n in neighborhoods:
        points = sample_points(n["polygons"])
        holders = Counter(id(bg) for bg in (block_group_at(x, y, block_groups) for x, y in points) if bg)
        for bg in block_groups:
            if points and holders[id(bg)] / len(points) >= ALSO_INCLUDES_SHARE:
                bg["also"].add(n["name"])

    for bg in block_groups:
        bg["also"].discard(bg["props"]["neighborhood"])
        bg["props"]["also_includes"] = sorted(bg["also"]) or None

    with open(path, "w") as f:
        json.dump(data, f, separators=(",", ":"))

    all_names = {n["name"] for n in neighborhoods}
    findable = {bg["props"]["neighborhood"] for bg in block_groups} | {a for bg in block_groups for a in bg["also"]}
    named = sum(1 for bg in block_groups if bg["props"]["neighborhood"])
    print(
        f"{city_id}: named {named} of {len(block_groups)} block groups; "
        f"{len(all_names & findable)} of {len(all_names)} neighborhoods on the map; missing: {sorted(all_names - findable)}"
    )


def main(city_ids):
    for city_id in city_ids or SOURCES:
        name_block_groups(city_id)


if __name__ == "__main__":
    main(sys.argv[1:])
