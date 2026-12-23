# Saved: Chicago tour

The city tour for Chicago was removed from the app on 2026-11-09, along with Louisville's, because the guided stories replaced the city tours. I asked to keep Chicago's content here in case it's useful later, for example as the start of a Chicago story. The code that ran it is also in git history: `src/tour.ts` as of commit 2125f22 (`git show 2125f22:src/tour.ts`).

Each stop zoomed to a block group (GEOID) in `public/data/chicago-heat.geojson` and colored the map by a layer. Numbers were real values from the app's data when written; recheck them before reusing.

## Why the tour said what it did

Chicago's pattern is messier than Louisville's: grades B, C, and D now average about the same heat, and Lake Michigan cools redlined lakefront areas, so the tour said so rather than overstating the redlining link.

## Stops

### 1. Opening: Chicago's 1940 grades

- Block group: whole city
- Map layer: `holc_grade`

> In 1940, federal surveyors graded Chicago's neighborhoods from A ("Best") to D ("Hazardous") to guide mortgage lending — a practice known as redlining. Only about 4% of the city was graded A, while most of the South Side and the city's core was marked D, often because of who lived there. Let's see what those places look like today.

### 2. Forest Glen (graded A)

- Block group: 170311201001
- Map layer: `temp_diff`

> Forest Glen, on the Northwest Side, was one of the few areas graded A, "Best." Today this part of it has 34% tree canopy and a surface temperature 2.1°F cooler than Chicago's average.

### 3. Ashburn (graded D)

- Block group: 170317003022
- Map layer: `temp_diff`

> Ashburn, on the Southwest Side, was graded D, "Hazardous." Today this part of it has under 5% tree canopy and a surface temperature 19.7°F hotter than average — a 22°F surface temperature gap between two neighborhoods in the same city.

### 4. Kenwood and Lake Michigan

- Block group: 170313903002
- Map layer: `temp_diff`

> However, in Chicago, there are other factors at play. Kenwood, on the lakefront, was largely graded D, yet this part of it has a surface temperature 3.6°F cooler than average today — Lake Michigan cools the neighborhoods along its shore. Across the city, areas once graded B, C, and D now run about equally hot; the sharpest contrast is between the rare A-graded areas and everywhere else.

### 5. The 1995 heat wave: North Lawndale and Little Village

- Block group: 170312922003
- Map layer: `temp_diff`

> During Chicago's 1995 heat wave, which caused over 700 extra deaths in one week, North Lawndale's death rate was about 10 times higher than neighboring Little Village's, even though both get equally hot. Heat isn't only about temperature: decades of isolation and disinvestment can make the same heat far deadlier for some communities.

### 6. Closing

- Block group: whole city
- Map layer: `holc_grade`

> Heat in Chicago follows redlining, Lake Michigan, and much more. Explore the map yourself: search your own address, or switch between the layers above, to see how these patterns play out across the city.

## Sources for stop 5

- 739 excess deaths, July 14–20, 1995: Whitman et al., *American Journal of Public Health*, 1997.
- The roughly 10 times higher death rate in North Lawndale than Little Village: Eric Klinenberg, *Heat Wave: A Social Autopsy of Disaster in Chicago*.
- Living alone and lacking daily social contact raised the risk of dying: Semenza et al., *New England Journal of Medicine*, 1996, a study of the same heat wave.
