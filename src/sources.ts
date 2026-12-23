import { MAPPING_INEQUALITY, STORIES, storyCardSrc, TREE_EQUITY_SCORE, type StorySource } from "./story";
import { WHAT_RESEARCH_SAYS } from "./whatIf";

// One entry on the Sources screen: what the source is, what the app uses it
// for, and where to find it.
export interface SourceEntry {
  title: string;
  usedFor: string;
  // Missing only for an entry that gathers several sources.
  url?: string;
  // License or rights, where the source states one.
  rights?: string;
  // A path under public/ for a small preview, for archival images.
  thumbnail?: string;
}

export interface SourceSection {
  heading: string;
  entries: SourceEntry[];
}

const DATA_ON_THE_MAP: SourceEntry[] = [
  {
    title: "Tree Equity Score, American Forests",
    usedFor:
      "Heat, tree cover, poverty, people of color, and Tree Equity Scores for every neighborhood in all 11 cities, and the numbers in both stories.",
    url: TREE_EQUITY_SCORE.url,
  },
  {
    title: "Mapping Inequality, University of Richmond",
    usedFor:
      "The 1930s redlining grades, boundaries, and the surveyors' own words. Robert K. Nelson, LaDale Winling, et al., American Panorama.",
    url: MAPPING_INEQUALITY.url,
    rights: "CC BY-NC-SA 4.0",
  },
  {
    title: "Louisville/Jefferson County Information Consortium (LOJIC)",
    usedFor: "Louisville's tree cover, from its 2019 Urban Tree Canopy Study, and Louisville's neighborhood names.",
    url: "https://www.lojic.org/",
  },
  {
    title: "Neighborhood names from each city",
    usedFor:
      "The names shown in popups and search, from each city's own boundaries: Chicago, New York, Baltimore, Boston, Miami, Newark, Philadelphia, San Francisco, Washington, and West Palm Beach. Louisville's suburbs are named from the U.S. Census Bureau's incorporated places.",
  },
];

const MAP_AND_SEARCH: SourceEntry[] = [
  {
    title: "OpenStreetMap contributors",
    usedFor: "The street map under every city.",
    url: "https://www.openstreetmap.org/copyright",
    rights: "ODbL",
  },
  {
    title: "Nominatim",
    usedFor: "Turning a searched address into a place on the map.",
    url: "https://nominatim.org/",
  },
  {
    title: "Leaflet",
    usedFor: "The interactive map itself.",
    url: "https://leafletjs.com/",
    rights: "BSD-2-Clause",
  },
];

// The city tours' outside facts, each checked against the source listed.
const CITY_TOURS: SourceEntry[] = [
  {
    title: "Stone on Louisville's urban heat island, Georgia Tech (2012)",
    usedFor: "Louisville tour: Louisville is one of the fastest-warming US cities.",
    url: "https://hg.gatech.edu/node/140451",
  },
  {
    title: "Louisville Urban Heat Management Study (Stone, 2016)",
    usedFor: "Louisville tour: heat-related deaths each year and how many could be prevented.",
    url: "https://louisvilleky.gov/government/sustainability/urban-heat-island-project",
  },
  {
    title: "Whitman et al. 1997, American Journal of Public Health",
    usedFor: "Chicago tour: 739 excess deaths in the worst week of the 1995 heat wave.",
    url: "https://doi.org/10.2105/AJPH.87.9.1515",
  },
  {
    title: "Klinenberg, Heat Wave: A Social Autopsy of Disaster in Chicago",
    usedFor: "Chicago tour: North Lawndale's and Little Village's death rates.",
    url: "https://press.uchicago.edu/ucp/books/book/chicago/H/bo20809880.html",
  },
];

function addUse(uses: Map<string, { source: StorySource; places: string[] }>, source: StorySource, place: string) {
  const entry = uses.get(source.url) ?? { source, places: [] };
  if (!entry.places.includes(place)) entry.places.push(place);
  uses.set(source.url, entry);
}

function listInWords(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

// ["Louisville's story, stop 2", "Louisville's story, stop 3"] ->
// "Louisville's story, stops 2 and 3"
function describeStoryStops(places: string[]): string {
  const stopsByStory = new Map<string, string[]>();
  for (const place of places) {
    const [story, stop] = place.split(", stop ");
    stopsByStory.set(story, [...(stopsByStory.get(story) ?? []), stop]);
  }
  return [...stopsByStory]
    .map(([story, stops]) => `${story}, ${stops.length > 1 ? "stops" : "stop"} ${listInWords(stops)}`)
    .join("; ");
}

// Built from the story and What if themselves, so a source added there shows
// up here too, with where it's used.
function historyAndResearch(): SourceEntry[] {
  const uses = new Map<string, { source: StorySource; places: string[] }>();
  for (const story of STORIES) {
    story.stops.forEach((stop, i) => {
      stop.sources.forEach((source) => addUse(uses, source, `${story.title}, stop ${i + 1}`));
    });
  }
  WHAT_RESEARCH_SAYS.forEach((point) => point.sources.forEach((source) => addUse(uses, source, "What if")));
  return [...uses.values()]
    .filter(({ source }) => source.url !== MAPPING_INEQUALITY.url && source.url !== TREE_EQUITY_SCORE.url)
    .map(({ source, places }) => ({
      title: source.label,
      usedFor: places.every((place) => place === "What if")
        ? "What if: what research says about trees and heat."
        : `${describeStoryStops(places)}.`,
      url: source.url,
    }));
}

function archivesAndPhotographs(): SourceEntry[] {
  return STORIES.flatMap((story) =>
    story.stops.flatMap((stop, i) =>
      (stop.images ?? []).map((image) => ({
        title: image.title,
        usedFor: `${image.date}. ${image.credit} ${story.title}, stop ${i + 1}.`,
        url: image.sourceUrl,
        rights: image.credit.includes("Library of Congress") ? "No known restrictions" : "Public domain",
        thumbnail: storyCardSrc(image),
      })),
    ),
  );
}

export function sourceSections(): SourceSection[] {
  return [
    { heading: "Data on the map", entries: DATA_ON_THE_MAP },
    { heading: "Archives and photographs", entries: archivesAndPhotographs() },
    { heading: "History and research", entries: [...historyAndResearch(), ...CITY_TOURS] },
    { heading: "Map and search", entries: MAP_AND_SEARCH },
  ];
}
