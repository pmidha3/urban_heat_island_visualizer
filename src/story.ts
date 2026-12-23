// The time dial's three stops.
export type Era = "then" | "today" | "whatif";

export interface StorySource {
  label: string;
  url: string;
}

// An archival image shown with a stop. src is a path under public/.
export interface StoryImage {
  src: string;
  alt: string;
  // The gallery placard: what it is, when it was made, and where.
  title: string;
  date: string;
  place: string;
  credit: string;
  // The archive's own page for the image, listed on the Sources screen.
  sourceUrl: string;
  // Which part of the scan the preview strip shows (CSS object-position).
  focus: string;
  // A smaller copy for the story card and Sources thumbnail, when src is too
  // big to load quickly on a phone. Clicking the image still opens src.
  preview?: string;
}

// The most an image shown on a story card may weigh, so stories load quickly
// on a phone. A bigger scan needs a preview.
export const MAX_STORY_CARD_BYTES = 400_000;

export function storyCardSrc(image: StoryImage): string {
  return image.preview ?? image.src;
}

export interface StoryStop {
  // The dial stop this part of the story is on.
  era: Era;
  // Where the dial's selection goes: a point inside both the neighborhood and
  // its 1930s area, so Then, Now, and What if all land on the same place. Null
  // shows both places at once.
  place: { lat: number; lng: number } | null;
  // The layer coloring the map on Now.
  layerKey?: string;
  // Tree cover the What if slider starts at.
  addedCanopy?: number;
  caption: string;
  sources: StorySource[];
  // One archival image, or two shown side by side to compare.
  images?: StoryImage[];
}

// One of the two neighborhoods a story follows.
export interface StoryPlace {
  geoid: string;
  holcLabel: string;
  place: { lat: number; lng: number };
}

export interface Story {
  cityId: string;
  title: string;
  pair: [StoryPlace, StoryPlace];
  stops: StoryStop[];
}

export const SANDTOWN: StoryPlace = { geoid: "245101501001", holcLabel: "D4", place: { lat: 39.30841, lng: -76.6427 } };
export const ROLAND_PARK: StoryPlace = { geoid: "245102713003", holcLabel: "B1", place: { lat: 39.35757, lng: -76.64016 } };

export const MAPPING_INEQUALITY: StorySource = {
  label: "Mapping Inequality",
  url: "https://dsl.richmond.edu/panorama/redlining/",
};
// A historian of the Roland Park Company, writing for Harvard's Center for
// History and Economics.
export const GLOTZER_HARVARD: StorySource = {
  label: "Glotzer, Harvard",
  url: "https://histecon.fas.harvard.edu/invisible-histories/captions/suburban/index.html",
};
const POWER_1983: StorySource = {
  label: "Power 1983",
  url: "https://digitalcommons.law.umaryland.edu/fac_pubs/184",
};
const BALTIMORE_HERITAGE: StorySource = {
  label: "Baltimore Heritage",
  url: "https://baltimoreheritage.github.io/tours/2012/11/02/upton-old-west-baltimore",
};
// The scans are public domain (National Archives, City Survey Files,
// 1935–1940), digitized by Mapping Inequality.
const ARCHIVE_CREDIT = "Home Owners' Loan Corporation. National Archives, via Mapping Inequality.";
// U.S. government photographs, no known restrictions.
const HABS_CREDIT = "Historic American Buildings Survey. Library of Congress.";

export const TREE_EQUITY_SCORE: StorySource = { label: "Tree Equity Score data", url: "https://www.treeequityscore.org/" };

// Numbers are real values from the app's own data, checked by story.test.ts.
// History is from the sources listed with each stop; see PLAN.md for what was
// checked and what's still open.
export const BALTIMORE_STORY: StoryStop[] = [
  {
    era: "then",
    place: null,
    caption:
      "Sandtown-Winchester and Roland Park are about 3½ miles apart in Baltimore. In 1937, federal surveyors graded both, as they graded neighborhoods across the city by mortgage risk. Every area here is traced from their original 1937 redlining map.",
    sources: [MAPPING_INEQUALITY],
    images: [
      {
        src: "archives/baltimore-1937-map.jpg",
        preview: "archives/previews/baltimore-1937-map.jpg",
        alt: "The Home Owners' Loan Corporation's 1937 Residential Security Map of Baltimore, with neighborhoods shaded green, blue, yellow, and red by grade, and each area labeled with its grade and number.",
        title: "Residential Security Map",
        date: "Dated May 1, 1937",
        place: "Baltimore",
        credit: ARCHIVE_CREDIT,
        sourceUrl: "https://dsl.richmond.edu/panorama/redlining/map/MD/Baltimore",
        focus: "center 40%",
      },
    ],
  },
  {
    era: "then",
    place: ROLAND_PARK.place,
    caption:
      'Surveyors graded this part of Roland Park B, "Still Desirable," noting its "large homes well restricted." Restricted meant deed rules controlling who could buy. The Roland Park Company used them, including minimum home costs, and in Guilford, which it opened nearby in 1913, its deeds barred Black people from owning homes.',
    sources: [MAPPING_INEQUALITY, GLOTZER_HARVARD],
    images: [
      {
        src: "archives/baltimore-2004-roland-park-stores.jpg",
        alt: "Roland Park Stores, a long Tudor-style row of shops with half-timbered gables and dormers, behind a parking lot, with bare tree branches overhead.",
        title: "Roland Park Stores, 4800 Roland Avenue",
        date: "Photographed 2004 by James W. Rosenthal",
        place: "Roland Park, inside 1937 area B1",
        credit: HABS_CREDIT,
        sourceUrl: "https://www.loc.gov/pictures/item/md1619/",
        focus: "center 55%",
      },
    ],
  },
  {
    era: "then",
    place: SANDTOWN.place,
    caption:
      'They graded this part of Sandtown-Winchester D, "Hazardous," listing "Negro concentration" as a reason. That concentration was itself made by segregation: Baltimore\'s 1910–1913 ordinances were the first laws in the nation aimed directly at segregating Black and white homeowners, and Old West Baltimore, including Sandtown, was one of the few areas open to Black residents.',
    sources: [MAPPING_INEQUALITY, POWER_1983, BALTIMORE_HERITAGE],
    images: [
      {
        src: "archives/baltimore-1937-form-D4.jpg",
        alt: "The surveyors' typed Area Description form for Baltimore area D4, security grade D, dated May 4, 1937. Under detrimental influences it reads: Obsolescence. Negro concentration. Excessive ground rents in many cases.",
        title: "The surveyors' form for area D4",
        date: "Dated May 4, 1937",
        place: "Sandtown-Winchester, area D4",
        credit: ARCHIVE_CREDIT,
        sourceUrl: "https://dsl.richmond.edu/panorama/redlining/map/MD/Baltimore",
        // The "Detrimental influences" line the caption quotes.
        focus: "center 18.5%",
      },
    ],
  },
  {
    era: "today",
    place: null,
    layerKey: "temp_diff",
    caption:
      "Today, this part of Sandtown-Winchester runs 16°F hotter than Baltimore's average surface temperature, with 11% tree cover. This part of Roland Park runs 4.8°F cooler, with 64% tree cover: a 21°F gap.",
    sources: [TREE_EQUITY_SCORE],
    images: [
      {
        src: "archives/baltimore-1990-barber-shop-1404-laurens.jpg",
        alt: "Brick rowhouses on Laurens Street with boarded-up storefronts. At right, the barber shop: a low one-story addition built onto the front of an older house, its windows boarded, with trees growing behind it.",
        title: "Harry Davis Barber Shop, 1404 Laurens Street",
        date: "An 1870s rowhouse, photographed 1990 by Mohamed El-Menshawy",
        place: "Sandtown-Winchester, inside 1937 area D4",
        credit: HABS_CREDIT,
        sourceUrl: "https://www.loc.gov/pictures/item/md1227/",
        focus: "center 60%",
      },
    ],
  },
  {
    era: "today",
    place: null,
    layerKey: "pctpoc",
    caption:
      "In this part of Sandtown-Winchester, 94% of residents are people of color and 43% live in poverty. In this part of Roland Park, it's 18% and 6%. This pair shows the pattern starkly, but Baltimore as a whole is more mixed: some of its hottest areas, like Canton, are mostly white today.",
    sources: [TREE_EQUITY_SCORE],
  },
  {
    era: "whatif",
    place: SANDTOWN.place,
    addedCanopy: 20,
    caption:
      "What if Sandtown-Winchester had more trees? The panel shows what research suggests for 20% more tree cover; try the slider. Even then, tree cover here would be 31%, about half of Roland Park's, and young trees take years to grow.",
    sources: [],
  },
];

export const BALTIMORE: Story = {
  cityId: "baltimore",
  title: "Baltimore's story",
  pair: [SANDTOWN, ROLAND_PARK],
  stops: BALTIMORE_STORY,
};

// --- Louisville: part of Russell (1938 area D13, "Hazardous") and part of
// Cherokee Gardens (area A3, "Best"). Louisville has no transcribed surveyors'
// text, so its Then stops rest on the map itself and sourced local history.
// The story runs from the 1938 line, through how it was enforced and what
// Russell lost, to what the heat costs today and what trees could save. ---

export const RUSSELL: StoryPlace = { geoid: "211110024012", holcLabel: "D13", place: { lat: 38.24969, lng: -85.79801 } };
export const CHEROKEE_GARDENS: StoryPlace = {
  geoid: "211110087003",
  holcLabel: "A3",
  place: { lat: 38.243, lng: -85.68751 },
};

// The Supreme Court's opinion, from the Library of Congress's U.S. Reports.
const BUCHANAN_V_WARLEY: StorySource = {
  label: "Buchanan v. Warley (1917)",
  url: "https://tile.loc.gov/storage-services/service/ll/usrep/usrep245/usrep245060/usrep245060.pdf",
};
const UOFL_RACIAL_LOGICS: StorySource = {
  label: "UofL Archives, Uncovering Racial Logics",
  url: "https://library.louisville.edu/archives/racial-logics/housing",
};
const UOFL_BLACK_BUSINESS: StorySource = {
  label: "UofL Archives, Black business history",
  url: "https://library.louisville.edu/archives/black-business-history",
};

const LPM_WALNUT_STREET: StorySource = {
  label: "Louisville Public Media",
  url: "https://lpm.org/news/2016-12-13/remember-walnut-street-russell-plan-includes-big-arts-and-culture-district",
};
const UOFL_URBAN_RENEWAL: StorySource = {
  label: "UofL Archives, urban renewal",
  url: "https://library.louisville.edu/archives/racial-logics/urban-renewal",
};
const WADE_HOUSE: StorySource = {
  label: "Kentucky Historical Society, the Wades",
  url: "https://explorekyhistory.ky.gov/items/show/298",
};
const HABS_RUSSELL: StorySource = {
  label: "Historic American Buildings Survey, Russell (1993)",
  url: "https://www.loc.gov/item/ky0318/",
};
// Stone et al. 2019, Journal of Planning Education and Research: modeled
// heat deaths in Louisville for May–September 2012. Estimates, not counts.
export const STONE_HEAT_DEATHS: StorySource = {
  label: "Stone et al. (2019), heat deaths in Louisville",
  url: "https://doi.org/10.1177/0739456X19879214",
};

export const LOUISVILLE_STORY: StoryStop[] = [
  {
    era: "then",
    place: null,
    caption:
      "Russell and Cherokee Gardens are about 6 miles apart in Louisville. In 1938, federal surveyors graded both, as they graded much of the city by mortgage risk. Every area here is traced from their original map. Their written descriptions of Louisville aren't available, so this story follows the map and the city's history.",
    sources: [MAPPING_INEQUALITY],
    images: [
      {
        src: "archives/louisville-1938-map.jpg",
        preview: "archives/previews/louisville-1938-map.jpg",
        alt: "The Home Owners' Loan Corporation's Residential Security Map of Louisville, dated March 12, 1938, printed over a street map, with neighborhoods shaded green, blue, yellow, and red by grade. Red areas cover much of the West End and the blocks around downtown; green areas lie in the East End.",
        title: "Residential Security Map",
        date: "Dated March 12, 1938",
        place: "Louisville",
        credit: ARCHIVE_CREDIT,
        sourceUrl: "https://dsl.richmond.edu/panorama/redlining/map/KY/Louisville",
        focus: "center 40%",
      },
    ],
  },
  {
    era: "then",
    place: CHEROKEE_GARDENS.place,
    caption:
      'Surveyors graded this part of Cherokee Gardens A, "Best," their top grade. The grades steered lending: redlining kept federally backed mortgages from Black families, and private deed covenants barred home sales to them.',
    sources: [MAPPING_INEQUALITY, UOFL_RACIAL_LOGICS],
  },
  {
    era: "then",
    place: RUSSELL.place,
    caption:
      'They graded this part of Russell D, "Hazardous." Before redlining, Louisville had segregation written into law: a city ordinance barred Black residents from moving onto majority-white blocks, until the Supreme Court struck it down in Buchanan v. Warley (1917). Redlining and deed covenants then kept much of that segregation in place without a law, and violence enforced it too. For example, in 1954, when Andrew Wade, a Black Korean War veteran, moved his family into a traditionally white part of the city, their home was shot at, a cross was burned in the yard, and the house was bombed.',
    sources: [MAPPING_INEQUALITY, BUCHANAN_V_WARLEY, UOFL_RACIAL_LOGICS, WADE_HOUSE],
  },
  {
    era: "then",
    place: RUSSELL.place,
    caption:
      "Russell lost more after 1938. Urban renewal in the 1950s and 1960s cleared mostly Black neighborhoods, including much of nearby Walnut Street, the heart of Black Louisville's business district. In 1993, a federal survey titled \"Russell Urban Renewal Impact Area\" photographed nearby Cedar Street: a few houses still standing, and beside them, empty lots.",
    sources: [UOFL_URBAN_RENEWAL, UOFL_BLACK_BUSINESS, LPM_WALNUT_STREET, HABS_RUSSELL],
    images: [
      {
        src: "archives/louisville-1993-cedar-street-1903-1911.jpg",
        alt: "Across a grassy vacant lot, a row of one- and two-story frame houses on Cedar Street, with a bare tree at right and utility poles along the street.",
        title: "Still standing: 1903–1911 Cedar Street",
        date: "Photographed 1993 by Danny Drake",
        place: "Russell, inside 1938 area D13",
        credit: HABS_CREDIT,
        sourceUrl: "https://www.loc.gov/pictures/item/ky0318.photos.037458p/",
        focus: "center 55%",
      },
      {
        src: "archives/louisville-1993-cedar-street-1900-block.jpg",
        alt: "Looking north across Cedar Street at a row of vacant lots, mostly bare ground and patchy grass with a few leafless trees, a parked car, and scattered houses and a brick building in the distance.",
        title: "Cleared: the lots just west, 1900 block",
        date: "Photographed 1993 by Danny Drake",
        place: "Russell, inside 1938 area D13",
        credit: HABS_CREDIT,
        sourceUrl: "https://www.loc.gov/pictures/item/ky0318.photos.037459p/",
        focus: "center 55%",
      },
    ],
  },
  {
    era: "today",
    place: null,
    layerKey: "temp_diff",
    caption:
      "Today, this part of Russell runs 11.9°F hotter than Louisville's average surface temperature, with 14% tree cover. This part of Cherokee Gardens runs 2.8°F cooler, with 31% tree cover: a gap of nearly 15°F.",
    sources: [TREE_EQUITY_SCORE],
  },
  {
    era: "today",
    place: null,
    layerKey: "pctpoc",
    caption:
      "The map now shades each neighborhood by the share of residents who are people of color. In this part of Russell, 99% of residents are people of color and 82% live in poverty. In this part of Cherokee Gardens, it's 2% and 8%. Across the city, neighborhoods where most residents are people of color average about 6°F hotter than the rest. That heat costs lives: researchers estimated that heat killed 86 people in Louisville from May to September 2012, 53 of them because of the city's heat island, with the highest toll in neighborhoods west of downtown.",
    sources: [TREE_EQUITY_SCORE, STONE_HEAT_DEATHS],
  },
  {
    era: "whatif",
    place: RUSSELL.place,
    addedCanopy: 20,
    caption:
      "What if Russell had more trees? The same researchers estimated that more trees, with cooler roofs and pavement, would have cut the heat island's toll that summer from 53 deaths to 42. Try the slider: 20% more tree cover would bring this part of Russell to 34%, a little more than Cherokee Gardens has today, though young trees take years to grow.",
    sources: [STONE_HEAT_DEATHS],
  },
];

export const LOUISVILLE: Story = {
  cityId: "louisville",
  title: "Louisville's story",
  pair: [RUSSELL, CHEROKEE_GARDENS],
  stops: LOUISVILLE_STORY,
};

export const STORIES: Story[] = [BALTIMORE, LOUISVILLE];
