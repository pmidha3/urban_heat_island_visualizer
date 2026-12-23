# Tree Equity Map

An interactive map of 11 US cities with some of the most intense or fastest-growing urban heat islands. It shows how heat, tree cover, poverty, race, and 1930s redlining line up, neighborhood by neighborhood. It's for residents who want to learn more about their city, and for urban planners and policymakers thinking about environmental justice.

![Four maps of Louisville side by side, colored by tree cover, heat compared with the city average, poverty rate, and 1930s redlining grade.](docs/screenshot.webp)

*Louisville in four layers: tree cover, surface heat, poverty rate, and 1930s redlining grades. Gray areas have no grade in the data.*

## Try it

Open **https://tree-equity-map.netlify.app**. There's nothing to install and no account to make.

- **Follow a story.** Choose Baltimore or Louisville for a short guided comparison of two neighborhoods.
- **Explore a city.** Search for an address, click a neighborhood to see its numbers, or compare two or four map layers side by side.
- **Move the dial** (Baltimore and Louisville only). *Then* shows the 1930s redlining map, *Now* shows today, and *What if* gives a rough estimate of how much cooler a neighborhood's surfaces might be with more trees.

The heat data is surface temperature, not air temperature. The 1930s records contain racist language, shown unchanged after a warning.

## Why I made it

I'm from Louisville, Kentucky, where the heat is intense and tree cover is far from equal, and I've always wanted to understand that better. While I was developing the project, it grew to include redlining: in the 1930s, federal surveyors graded neighborhoods by mortgage risk, often because of who lived there. In all nine cities here with those maps, the areas graded lowest (D) have hotter surfaces today, on average, than those graded highest (A and B). The gap ranges from 0.5°F in Chicago to 9.2°F in Baltimore and Miami, and the maps alone don't prove what caused it.

## Run it from the code

You need [Node.js](https://nodejs.org) and an internet connection for the map background and address search.

```bash
npm install
npm run dev
```

Then open the address it prints, usually `http://localhost:5173`. To open it on a phone on the same Wi-Fi, run `npm run dev -- --host` and use the `Network:` address.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run build` | Builds the site into `dist/` |
| `npm run deploy` | Builds and publishes to the live site (owner only) |

Before the first deploy on a new computer, run `npx netlify-cli login`, then `npx netlify-cli link --name tree-equity-map`.

## Built with

TypeScript, [Vite](https://vite.dev), and [Leaflet](https://leafletjs.com), with [Vitest](https://vitest.dev) for tests. The map background comes from OpenStreetMap, and address search uses Nominatim. Python scripts prepared the data, and Netlify hosts the site.

## How I made it

I built this by directing Claude Code. Claude wrote the code, and I decided on the features, the look, and the direction of the app. [PLAN.md](PLAN.md) records the decisions along the way.

## Credits

- **Heat, tree cover, poverty, race, and Tree Equity Scores:** [American Forests, Tree Equity Score](https://www.treeequityscore.org/).
- **1930s boundaries and surveyors' text:** Robert K. Nelson, LaDale Winling, et al., "[Mapping Inequality](https://dsl.richmond.edu/panorama/redlining/)," American Panorama, ed. Robert K. Nelson and Edward L. Ayers. The `public/data/*-holc.geojson` files are built from it and shared under the same license, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) (non-commercial).
- **1930s map and form scans:** Home Owners' Loan Corporation, National Archives, digitized by Mapping Inequality. Public domain, resized for the web.
- **Photographs:** Historic American Buildings Survey, Library of Congress. Mohamed El-Menshawy (1990), Danny Drake (1993), and James W. Rosenthal (2004).

The app's Sources screen lists everything else, including the history and research behind the stories.
