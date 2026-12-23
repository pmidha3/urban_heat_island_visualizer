# Tree Equity Map

"Then. Now. What if." An interactive web map of urban heat and tree equity in 11 US cities. It overlays heat, tree cover, poverty, people of color, 1930s redlining (HOLC) grades, and Tree Equity Scores by census block group, so visitors can see how they relate.

- **Then:** the 1930s graded maps, with the surveyors' own words where they exist.
- **Now:** today's layers, for all 11 cities.
- **What if:** add tree cover to a neighborhood and see estimated cooling.
- Baltimore and Louisville have the Then/Now/What if dial and a guided story each. The other cities are in the explorer.

This is my personal project. It comes from my interest in environmental justice, earlier research on urban heat islands, and GIS. It started as a Louisville-only map.

Live at https://tree-equity-map.netlify.app

## Stack

- Static web app: TypeScript, Vite, and Leaflet. No framework, backend, or API keys.
- OpenStreetMap for map tiles, Nominatim for address search.
- Vitest for tests, with happy-dom for tests that click through a page.
- Python scripts in `scripts/` prepare the data offline.
- Hosted on Netlify. Deploys are manual.

## Commands

```bash
npm install
npm run dev      # local dev server
npm test         # run all tests once
npm run build    # type-check, then build to dist/
npm run deploy   # build and publish to the live site
```

See `README.md` for phone testing and first-time Netlify setup.

## Layout

- `src/main.ts`: wires up the maps, panels, and buttons. No tests cover it, so check changes to it in the browser.
- Other `src/*.ts` files: logic kept apart from `main.ts` so it can be tested, each with a `.test.ts` beside it.
- `src/city.ts`: per-city settings, including the redlining heat gaps shown on the national map.
- `src/story.ts`, `src/whatIf.ts`: story text and What if estimates, with their citations. The Sources screen (`src/sources.ts`) builds its history, research, and image lists from these.
- `public/data/`: one `<city>-heat.geojson` per city, plus `*-holc.geojson` for the 1930s maps. Louisville's heat file is `jefferson-heat.geojson`.
- `public/archives/`: archival scans and photographs.
- `design/`, `docs/`: sketches and saved content that the app doesn't use.

## Conventions

**Data and claims**
- Every number shown comes from the app's data or a cited source. Tests recompute key figures from the data files; keep that up when adding claims.
- Cite sources you have actually read, and prefer primary or scholarly ones over Wikipedia.
- Say "surface temperature" for the heat data. It is not air temperature.
- Describe correlations without implying cause, and include cases that don't fit the pattern.
- When a neighborhood has no name or a value is missing, say so. Don't guess.
- To add a field, merge it by GEOID. Don't re-extract the cities, since newer source data would shift the numbers the stories cite.

**Wording**
- Layer descriptions explain the measure and leave conclusions to the visitor.
- Show the surveyors' words unchanged, behind the "Before you read" note. Check each new city's text for slurs before adding it.
- Keep language about race respectful and accurate. Avoid "colored" in the app's own text, including for map areas.
- Keep captions short. Each story stands on its own, with no comparisons to the other.

**Design**
- The map comes first: keep the header small and avoid adding floating boxes.
- Colors must work for red-green colorblind visitors, and layers shouldn't be easy to confuse with each other.
- Phone-only changes go under the 600px breakpoint, shared by `style.css` and `NARROW_SCREEN_QUERY` in `main.ts`. Leave the desktop layout alone.
- What if shows heat only, so it doesn't suggest that trees reduce poverty.

**Images and licenses**
- Confirm the rights to every image before adding it, and credit it.
- The `*-holc.geojson` files come from Mapping Inequality and stay under CC BY-NC-SA 4.0 (non-commercial).
- Story-card images stay under 400 KB. The full scan opens in the viewer.

## Working with me

- You write the code. Explain what you're implementing and why as you go.
- After each change I can test on my end, ask me a question about it.

## PLAN.md

`PLAN.md` holds the project's history, next steps, decisions with reasons, and past problems. Read it at the start of a session, and update it when any of those change. Keep entries short and dated, and don't invent progress or reasons.

## Standing corrections

None yet.
