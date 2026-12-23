# Saved: start-here tour

The "Take the 2-minute tour" button on the national map was removed from the app on 2026-12-07. The guided stories (Baltimore and Louisville) replaced it, and having both could confuse a first-time visitor about where to begin. Its captions are kept here because they hold useful facts and the app's plainest explanation of environmental injustice, which could be reused in a story, the opening, or a demo video. The code that ran it is in git history: `git show e28454es were computed from the app's own data files when written (see the comment at the top of that file); recheck them before reusing.

## Stop 1

- Where: National map (all 11 cities)

> Environmental injustice is when pollution, heat, and other hazards fall hardest on low-income communities and communities of color, often because of decisions made for them. Heat is one of its clearest and least visible forms. In each of these 11 cities, buildings and pavement add 8–10°F of heat for the average resident, but that heat isn't shared equally. Let's zoom in.

## Stop 2

- Where: louisville, whole city, layer `temp_diff`

> This is Louisville, Kentucky, colored by surface temperature compared to the city average: red is hotter, blue is cooler. The suburb of Anchorage, to the east, runs 10°F cooler. The Limerick neighborhood, just south of downtown, runs 20°F hotter: a 30°F gap within one city.

## Stop 3

- Where: louisville, whole city, layer `treecanopy`

> Here is the same map colored by tree cover. The green areas line up with the cool ones. Neighborhoods with under 10% tree cover average 6.5°F hotter than the city; those with 40% or more average 7.1°F cooler.

## Stop 4

- Where: louisville, whole city, layer `pctpov`

> Color it by poverty rate, and a similar pattern appears. Louisville's poorest quarter of neighborhoods averages 7.6°F hotter than the city, with 14% tree cover. The wealthiest quarter averages 1.5°F cooler, with 21%.

## Stop 5

- Where: louisville, whole city, layer `pctpoc`

> Race tells a similar story. In Louisville, neighborhoods where most residents are people of color average about 6°F hotter than mostly white neighborhoods, with less tree cover (14% vs. 18%).

## Stop 6

- Where: louisville, whole city, layer `holc_grade`

> History adds another interesting layer. In 1938, federal surveyors graded neighborhoods from A ("Best") to D ("Hazardous"), steering investment away from D areas, often because of who lived there. Today, D areas are 48% people of color and average 9.2°F hotter than the city, while A areas are 5% people of color and about average.

## Stop 7

- Where: baltimore, whole city, layer `holc_grade`

> It's not just Louisville. In Baltimore, Maryland, formerly redlined areas run 9.2°F hotter than formerly well-rated ones, tied with Miami for the largest gap of these 11 cities.

## Stop 8

- Where: baltimore, block group 245101501001, layer `temp_diff`

> This part of Sandtown-Winchester, graded D, has 11% tree cover and runs 16°F hotter than average. A few miles north, part of Roland Park, graded B, has 64% tree cover and runs 4.8°F cooler: a 21°F gap.

## Stop 9

- Where: National map (all 11 cities)

> However, the gap isn't the same everywhere. In Chicago it's just 0.5°F: much of the city is hot whatever its grade, and Lake Michigan cools its shore. Keep exploring: pick a city, try each layer, search a neighborhood, or take the in-depth Louisville and Chicago tours.

