import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./style.css";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import {
  HOLC_LABELS,
  LAYERS,
  colorForHolcGrade,
  describeNeighborhood,
  findNeighborhood,
  hasHolcGrades,
  neighborhoodTitle,
  titleCase,
  type LayerDef,
  type NeighborhoodProperties,
} from "./neighborhood";
import {
  findFeatureContainingPoint,
  geocodeAddress,
  missingHouseNumberMessage,
  numberNotZipCodeMessage,
  shortPlaceName,
} from "./geocode";
import { APP_NAME, CITIES, DEFAULT_CITY, cityName, findOtherCity, pageTitle, type CityDef } from "./city";
import { holcAreaTitle, surveyorEntries, type HolcAreaProperties } from "./holc";
import { openImageViewer } from "./imageViewer";
import {
  WHAT_RESEARCH_SAYS,
  canopyHeatTrend,
  describeLocalPattern,
  describeResearchRange,
  estimateWithMoreTrees,
} from "./whatIf";
import {
  colorForHeatGap,
  describeHeatGap,
  describeHeatIsland,
  HEAT_GAP_STEPS,
  NO_HOLC_MAP_COLOR,
  rankByValue,
} from "./national";
import { OPENING_HEADLINE, OPENING_NOW, OPENING_THEN, explorerButtonLabel } from "./opening";
import { popupMoveToClearBoxes } from "./popupPan";
import { buildSearchForm } from "./searchForm";
import { sourceSections, type SourceEntry } from "./sources";
import { BALTIMORE, LOUISVILLE, storyCardSrc, type Era, type Story, type StoryImage, type StoryStop } from "./story";

// A city's bbox is [minLon, maxLat, maxLon, minLat] (Nominatim's order, from
// city.ts); Leaflet bounds want [[south, west], [north, east]]. Fitting to
// the real city/county extent, rather than a fixed center/zoom, fills the
// map properly regardless of screen size.
function cityBounds(city: CityDef): L.LatLngBounds {
  return L.latLngBounds([city.bbox[3], city.bbox[0]], [city.bbox[1], city.bbox[2]]);
}
// A little padding so the city/county border doesn't touch the viewport edges.
const CITY_VIEW_OPTIONS: L.FitBoundsOptions = { padding: [20, 20] };
const SEARCH_ZOOM = 15;
const TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const MAX_PANES = 4;
// Matches the phone-layout @media rule in style.css — keep the two in sync.
const NARROW_SCREEN_QUERY = "(max-width: 600px)";
function isNarrowScreen(): boolean {
  return window.matchMedia(NARROW_SCREEN_QUERY).matches;
}

type PaneCount = 2 | 4;
// 4-pane uses short Roman numerals (also shown as an on-map badge on each
// pane) rather than "top-left/top-right/..." — easier to tell apart at a
// glance in both the dropdown list and the grid itself. 2-pane keeps
// Left/Right since that's already unambiguous without a labeling scheme.
const PANE_LABELS: Record<PaneCount, string[]> = {
  2: ["Left", "Right"],
  4: ["I", "II", "III", "IV"],
};

// On a phone, 2 panes stack top/bottom instead of side by side (see
// style.css), so their names follow.
function paneLabels(count: PaneCount): string[] {
  if (count === 2 && isNarrowScreen()) return ["Top", "Bottom"];
  return PANE_LABELS[count];
}
// Growing from 2 to 4 panes keeps the first two choices (canopy/heat, same
// as the plain 2-pane default) and adds these for the new slots. Looked up
// by key, not array position, so reordering LAYERS can't silently change
// which layers these defaults mean.
const DEFAULT_PANE_LAYERS: LayerDef[] = ["treecanopy", "temp_diff", "pctpov", "holc_grade"].map(
  (key) => LAYERS.find((l) => l.key === key)!,
);

let activeLayer: LayerDef = LAYERS[0];
let currentCity: CityDef = DEFAULT_CITY;
// True while the app shows the zoomed-out national map of every city
// instead of one city's neighborhoods. currentCity keeps its last value.
let nationalView = false;
let geoJsonLayer: L.GeoJSON<NeighborhoodProperties> | null = null;
let heatData: FeatureCollection<Geometry, NeighborhoodProperties> | null = null;
let layerByGeoid = new Map<string, L.Polygon>();
let searchMarker: L.Marker | null = null;
// Outlines every block group of a neighborhood found by name search.
let searchOutline: L.GeoJSON | null = null;
// Tracks whatever popup is currently open, so changing the active layer can
// refresh its bolded row immediately instead of waiting for the next open.
let singleModeOpenLayer: L.Polygon | null = null;
let compareOpenLayers: (L.Polygon | null)[] = [null, null, null, null];

let compareMode = false;
let comparePaneCount: PaneCount = 2;
let compareLayers: LayerDef[] = DEFAULT_PANE_LAYERS.slice(0, 2);
let compareMaps: (L.Map | null)[] = [null, null, null, null];
let compareGeoJsons: (L.GeoJSON<NeighborhoodProperties> | null)[] = [null, null, null, null];
let layerByGeoidPerPane: Map<string, L.Polygon>[] = [new Map(), new Map(), new Map(), new Map()];
let syncingCompareMaps = false;
// The geographic rectangle compare panes should show, kept independent of
// any one pane's own rendered bounds. fitBounds() on a narrow/short pane
// can legitimately need to show more area than the exact target (to avoid
// cropping), so reading a sibling pane's post-fit bounds back out as the
// input for the next rebuild compounds that slack every time the pane
// count changes. This is set once on entering compare mode (or by a real
// user pan/zoom — see the "move" listener in buildComparePane) and reused
// as-is for every pane, so rebuilding never widens the view further.
let compareTargetBounds: L.LatLngBounds = cityBounds(DEFAULT_CITY);

// Quarter-step zooms let fitBounds fill the screen much more tightly than
// Leaflet's default whole steps — e.g. the national view would otherwise be
// stuck showing half the continent, and a city small on a phone.
const map = L.map("map", { zoomSnap: 0.25 });
map.fitBounds(cityBounds(currentCity), CITY_VIEW_OPTIONS);

L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 19 }).addTo(map);

// Leaflet's own auto-pan only keeps a popup inside the map's edges; it doesn't
// know about our floating boxes, which can hide a popup (especially on a phone,
// where they span the whole width). Running both moved the map twice, so this
// map's popups turn auto-pan off (POPUP_OPTIONS) and this does all the moving.
const POPUP_OPTIONS: L.PopupOptions = { autoPan: false };
map.on("popupopen", (event) => {
  // What if closes a neighborhood's popup right away and uses its side panel
  // instead, so there's no popup to make room for.
  if (era === "whatif") return;
  const popupRect = event.popup.getElement()?.getBoundingClientRect();
  if (!popupRect) return;
  const boxes = [...document.querySelectorAll<HTMLElement>(".ui-topleft > *, .ui-topright > *")].map((box) =>
    box.getBoundingClientRect(),
  );
  const move = popupMoveToClearBoxes(popupRect, boxes, map.getContainer().getBoundingClientRect());
  if (move.x !== 0 || move.y !== 0) map.panBy([-move.x, -move.y]);
});

// The floating UI (search, color-by, legend, story) lives in a plain overlay
// above either the single map or the compare-mode panes, rather than
// belonging to any one Leaflet map instance — so it stays in place and
// keeps working no matter which view is showing. Since these boxes are DOM
// siblings of the map containers (not descendants), clicks/drags on them
// never reach Leaflet's map-dragging handlers, so no extra plumbing is
// needed to stop the map from panning when you interact with a control.
type UIPosition = "topleft" | "topright" | "bottomleft" | "bottomcenter" | "bottomright";

function addUIBox(position: UIPosition, className: string): HTMLDivElement {
  const container = document.querySelector(`.ui-${position}`) as HTMLDivElement;
  const div = document.createElement("div");
  div.className = `info-box ${className}`;
  container.appendChild(div);
  return div;
}

// The app title and one-line context share a box with the search form
// (added once data loads), rather than adding another floating box. Built
// right away so a visitor sees what the app is even while data loads.
//
// The city dropdown lives here too: with a dozen cities, a list of radio
// buttons would be a tall box over the map.
//
// Viewing a city, the box is one slim row — mark, app name, city dropdown,
// and a 🔍 button that reveals the search form on demand — so it covers as
// little of the map as possible; most visitors don't live in these cities,
// so search doesn't need to be open all the time. The one-line description
// only shows on the national view (see style.css), where it introduces the
// app and there's open space for it.
const headerBox = addUIBox("topleft", "header-box search-box");

// Keeps Leaflet's +/- buttons just below the header however tall it gets, so a
// long search message can't cover them (see .leaflet-top.leaflet-left in style.css).
new ResizeObserver(() => {
  document.documentElement.style.setProperty("--header-bottom", `${headerBox.getBoundingClientRect().bottom}px`);
}).observe(headerBox);

const headerRow = document.createElement("div");
headerRow.className = "header-row";
headerBox.appendChild(headerRow);

// The app's mark is the favicon file itself, so the header and the browser
// tab always show the same drawing. Empty alt: it's decoration beside the
// app name, which screen readers already announce.
const headerMark = document.createElement("img");
headerMark.className = "header-mark";
headerMark.src = `${import.meta.env.BASE_URL}favicon.svg`;
headerMark.alt = "";
headerRow.appendChild(headerMark);

const headerTitle = document.createElement("h1");
headerTitle.textContent = APP_NAME;
headerRow.appendChild(headerTitle);

const headerCitySelect = document.createElement("select");
headerCitySelect.className = "header-city-select";
headerCitySelect.setAttribute("aria-label", "City");
const NATIONAL_OPTION_VALUE = "us";
headerCitySelect.add(new Option("All cities (US)", NATIONAL_OPTION_VALUE));
for (const city of CITIES) {
  headerCitySelect.add(new Option(city.label, city.id));
}
headerCitySelect.addEventListener("change", () => {
  if (headerCitySelect.value === NATIONAL_OPTION_VALUE) {
    showNationalView();
    return;
  }
  const city = CITIES.find((c) => c.id === headerCitySelect.value);
  if (city) void switchCity(city);
});
headerRow.appendChild(headerCitySelect);

const searchToggle = document.createElement("button");
searchToggle.type = "button";
searchToggle.className = "search-toggle";
searchToggle.textContent = "🔍";
searchToggle.setAttribute("aria-label", "Show search");
searchToggle.addEventListener("click", () => {
  const open = headerBox.classList.toggle("search-open");
  searchToggle.setAttribute("aria-label", open ? "Hide search" : "Show search");
  if (open) headerBox.querySelector("input")?.focus();
});
headerRow.appendChild(searchToggle);

const headerTagline = document.createElement("p");
headerTagline.className = "tagline";
headerTagline.textContent = "How heat, tree cover, poverty, and 1930s redlining line up by neighborhood.";
headerBox.appendChild(headerTagline);

// Keeps the city dropdown and browser tab showing the current city.
function updateCityTitle() {
  headerCitySelect.value = nationalView ? NATIONAL_OPTION_VALUE : currentCity.id;
  document.title = nationalView ? APP_NAME : pageTitle(currentCity);
}

const statusBox = addUIBox("topright", "");
statusBox.id = "status-box";
statusBox.textContent = "Loading neighborhood data…";

// Recreates the box if it was previously removed — switching cities needs
// to show (and later clear) a loading status more than once, not just on
// the very first load.
function setStatus(message: string | null) {
  let box = document.getElementById("status-box");
  if (message === null) {
    box?.remove();
    return;
  }
  if (!box) {
    box = addUIBox("topright", "");
    box.id = "status-box";
  }
  box.textContent = message;
}

function styleNeighborhood(feature?: Feature<Geometry, NeighborhoodProperties>): L.PathOptions {
  const value = feature ? activeLayer.getValue(feature.properties) : null;
  return {
    fillColor: activeLayer.getColor(value),
    weight: 1,
    opacity: 1,
    color: "white",
    fillOpacity: 0.75,
  };
}

function styleForLayer(layer: LayerDef) {
  return (feature?: Feature<Geometry, NeighborhoodProperties>): L.PathOptions => {
    const value = feature ? layer.getValue(feature.properties) : null;
    return {
      fillColor: layer.getColor(value),
      weight: 1,
      opacity: 1,
      color: "white",
      fillOpacity: 0.75,
    };
  };
}

// A compact horizontal color strip rather than the old stacked swatch list —
// folded directly into the "Color by" panel (single mode) or next to each
// pane's dropdown (compare mode) instead of a separate floating legend box.
// Each swatch's title attribute carries the exact range as a native tooltip,
// so precision isn't lost, it's just not taking up permanent space.
function buildCompactLegend(layer: LayerDef): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "compact-legend";

  const strip = document.createElement("div");
  strip.className = "compact-legend-strip";
  for (const entry of layer.legend) {
    const swatch = document.createElement("span");
    swatch.style.background = entry.color;
    swatch.title = entry.label;
    strip.appendChild(swatch);
  }
  wrap.appendChild(strip);

  const labels = document.createElement("div");
  labels.className = "compact-legend-labels";
  const first = document.createElement("span");
  first.textContent = layer.legend[0]?.label ?? "";
  const last = document.createElement("span");
  last.textContent = layer.legend[layer.legend.length - 1]?.label ?? "";
  labels.appendChild(first);
  labels.appendChild(last);
  wrap.appendChild(labels);

  return wrap;
}

// Some cities (e.g. Washington, DC) have no 1930s HOLC map in the data, so
// that layer is entirely gray there — say so, rather than leave a visitor
// wondering whether the map failed to load.
function renderLayerDescription(container: HTMLElement) {
  container.textContent = activeLayer.description;
  if (activeLayer.key === "holc_grade" && heatData && !hasHolcGrades(heatData.features)) {
    container.textContent += ` No 1930s HOLC map is available for ${currentCity.label}, so every area shows as not mapped.`;
  }
}

function renderSingleLegend() {
  const legendSlot = document.getElementById("single-legend-slot");
  if (legendSlot) {
    legendSlot.innerHTML = "";
    legendSlot.appendChild(buildCompactLegend(activeLayer));
  }
}

// Shared by the "Color by" radio buttons and the guided stories, so both stay
// in sync with the map's actual state instead of duplicating this logic.
function selectLayer(layer: LayerDef) {
  activeLayer = layer;
  geoJsonLayer?.setStyle(styleNeighborhood as L.StyleFunction);
  // The popup's content function only re-runs when it (re)opens, so an
  // already-open popup would otherwise keep showing the old bolded row.
  singleModeOpenLayer?.getPopup()?.update();

  renderSingleLegend();

  const descriptionBox = document.getElementById("layer-description");
  if (descriptionBox) renderLayerDescription(descriptionBox);

  const radio = document.getElementById(`layer-${layer.key}`) as HTMLInputElement | null;
  if (radio) radio.checked = true;
}

function buildLayerSelect(id: string, selected: LayerDef, onChange: (layer: LayerDef) => void): HTMLSelectElement {
  const select = document.createElement("select");
  select.id = id;
  for (const layer of LAYERS) {
    const option = document.createElement("option");
    option.value = layer.key;
    option.textContent = layer.label;
    option.selected = layer.key === selected.key;
    select.appendChild(option);
  }
  select.addEventListener("change", () => {
    const layer = LAYERS.find((l) => l.key === select.value);
    if (layer) onChange(layer);
  });
  return select;
}

function renderCompareDropdowns() {
  const container = document.getElementById("compare-pane-selects");
  if (!container) return;
  container.innerHTML = "";
  const labels = paneLabels(comparePaneCount);
  for (let i = 0; i < comparePaneCount; i++) {
    const paneBlock = document.createElement("div");
    paneBlock.className = "compare-pane-block";

    const label = document.createElement("label");
    label.textContent = `${labels[i]}: `;
    label.appendChild(
      buildLayerSelect(`compare-select-${i}`, compareLayers[i], (layer) => {
        compareLayers[i] = layer;
              compareGeoJsons[i]?.setStyle(styleForLayer(layer) as L.StyleFunction);
        compareOpenLayers[i]?.getPopup()?.update();
        updatePaneBadge(i);
        const legendSlot = document.getElementById(`compare-legend-slot-${i}`);
        if (legendSlot) {
          legendSlot.innerHTML = "";
          legendSlot.appendChild(buildCompactLegend(layer));
        }
      }),
    );
    paneBlock.appendChild(label);

    const legendSlot = document.createElement("div");
    legendSlot.id = `compare-legend-slot-${i}`;
    legendSlot.appendChild(buildCompactLegend(compareLayers[i]));
    paneBlock.appendChild(legendSlot);

    container.appendChild(paneBlock);
  }
}

function addLayerSwitcher() {
  const div = addUIBox("topright", "layer-switcher");

  const header = document.createElement("div");
  header.className = "panel-header";
  const title = document.createElement("strong");
  title.textContent = "Color by";
  const collapseButton = document.createElement("button");
  collapseButton.className = "collapse-toggle";
  collapseButton.type = "button";
  collapseButton.textContent = "▾";
  collapseButton.setAttribute("aria-label", "Collapse panel");
  header.appendChild(title);
  header.appendChild(collapseButton);
  div.appendChild(header);

  const body = document.createElement("div");
  body.id = "layer-switcher-body";
  const setCollapsed = (collapsed: boolean) => {
    body.hidden = collapsed;
    collapseButton.textContent = collapsed ? "▸" : "▾";
    collapseButton.setAttribute("aria-label", collapsed ? "Expand panel" : "Collapse panel");
  };
  collapseButton.addEventListener("click", () => setCollapsed(!body.hidden));
  // On a phone the open panel covers half the map, so start it collapsed
  // there: the map comes first, and one tap shows the layers.
  setCollapsed(isNarrowScreen());

  const modeToggle = document.createElement("div");
  modeToggle.className = "mode-toggle";
  const singleModeLabel = document.createElement("label");
  const singleModeInput = document.createElement("input");
  singleModeInput.type = "radio";
  singleModeInput.name = "mode";
  singleModeInput.id = "mode-single";
  singleModeInput.checked = true;
  singleModeInput.addEventListener("change", () => setCompareMode(false));
  singleModeLabel.appendChild(singleModeInput);
  singleModeLabel.append(" Single layer");
  const compareModeLabel = document.createElement("label");
  const compareModeInput = document.createElement("input");
  compareModeInput.type = "radio";
  compareModeInput.name = "mode";
  compareModeInput.id = "mode-compare";
  compareModeInput.addEventListener("change", () => setCompareMode(true));
  compareModeLabel.appendChild(compareModeInput);
  compareModeLabel.append(" Compare layers");
  modeToggle.appendChild(singleModeLabel);
  modeToggle.appendChild(compareModeLabel);
  body.appendChild(modeToggle);

  const singleControls = document.createElement("div");
  singleControls.id = "single-layer-controls";
  for (const layer of LAYERS) {
    const id = `layer-${layer.key}`;
    const label = document.createElement("label");
    label.htmlFor = id;
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "layer";
    input.id = id;
    input.value = layer.key;
    input.checked = layer.key === activeLayer.key;
    input.addEventListener("change", () => selectLayer(layer));
    label.appendChild(input);
    label.append(` ${layer.label}`);
    singleControls.appendChild(label);
    singleControls.appendChild(document.createElement("br"));
  }
  const description = document.createElement("p");
  description.id = "layer-description";
  renderLayerDescription(description);
  singleControls.appendChild(description);
  const singleLegendSlot = document.createElement("div");
  singleLegendSlot.id = "single-legend-slot";
  singleLegendSlot.appendChild(buildCompactLegend(activeLayer));
  singleControls.appendChild(singleLegendSlot);
  body.appendChild(singleControls);

  const compareControls = document.createElement("div");
  compareControls.id = "compare-layer-controls";
  compareControls.hidden = true;

  const paneCountToggle = document.createElement("div");
  paneCountToggle.className = "pane-count-toggle";
  for (const count of [2, 4] as const) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "panecount";
    input.id = `panecount-${count}`;
    input.checked = count === comparePaneCount;
    input.addEventListener("change", () => setComparePaneCount(count));
    label.appendChild(input);
    label.append(` ${count} panes`);
    paneCountToggle.appendChild(label);
  }
  compareControls.appendChild(paneCountToggle);

  const paneSelects = document.createElement("div");
  paneSelects.id = "compare-pane-selects";
  compareControls.appendChild(paneSelects);

  const compareHint = document.createElement("p");
  compareHint.className = "layer-hint";
  compareHint.textContent = "Each pane shows a full map — pan or zoom any one and the others follow.";
  compareControls.appendChild(compareHint);
  body.appendChild(compareControls);

  div.appendChild(body);

  renderCompareDropdowns();
}

// Shows which layer each pane is currently colored by, right on the map —
// needed because the "Color by" panel (where that's otherwise shown) can be
// collapsed, and the dropdown list isn't visible then.
function updatePaneBadge(index: number) {
  const pane = document.getElementById(`compare-pane-${index}`);
  const badge = pane?.querySelector(".pane-badge") as HTMLDivElement | null;
  if (!badge) return;
  badge.textContent = `${paneLabels(comparePaneCount)[index]}: ${compareLayers[index].label}`;

  // The last pane sits in the same screen corner as a fixed UI element. In
  // 4-pane mode that's only the bottom-right quadrant (the story box), so
  // moving the badge to the pane's own top clears it. In 2-pane mode the
  // "Right" pane spans the full height, so both its top ("Color by") and
  // bottom (story box) are contested — only the vertical middle is clear.
  // On a phone neither applies: the story box is hidden in compare mode
  // there, so every badge keeps its default bottom-left spot.
  const isLastPane = index === comparePaneCount - 1 && !isNarrowScreen();
  badge.classList.toggle("pane-badge-top-right", isLastPane && comparePaneCount === 4);
  badge.classList.toggle("pane-badge-mid-right", isLastPane && comparePaneCount === 2);
}

// Which neighborhood is currently highlighted across the compare panes (see
// setCompareHighlight below), so we know what to un-highlight when it changes.
let activeCompareGeoid: string | null = null;
let settingCompareHighlight = false;

const COMPARE_HIGHLIGHT_STYLE: L.PathOptions = { weight: 3, color: "#222" };

// Clicking a neighborhood opens its full popup only in the pane you clicked
// — showing the same 5-line popup in every pane at once (the original
// design) got repetitive fast, especially with 4 panes open. Every other
// pane instead outlines that same neighborhood, so you can still see where
// it is on each coloring without a wall of near-identical popups.
function setCompareHighlight(geoid: string | null) {
  if (settingCompareHighlight || activeCompareGeoid === geoid) return;
  settingCompareHighlight = true;

  if (activeCompareGeoid) {
    // Only one full popup should ever be open across the panes — if the
    // previous neighborhood's popup is still open somewhere (because a
    // different pane just became the new one), close it too.
    for (let i = 0; i < comparePaneCount; i++) {
      const openLayer = compareOpenLayers[i];
      if (openLayer && layerByGeoidPerPane[i].get(activeCompareGeoid) === openLayer) {
        openLayer.closePopup();
      }
    }
    for (let i = 0; i < comparePaneCount; i++) {
      const layer = layerByGeoidPerPane[i].get(activeCompareGeoid);
      if (layer) compareGeoJsons[i]?.resetStyle(layer);
    }
  }

  activeCompareGeoid = geoid;

  if (geoid) {
    for (let i = 0; i < comparePaneCount; i++) {
      const layer = layerByGeoidPerPane[i].get(geoid);
      if (!layer) continue;
      layer.setStyle(COMPARE_HIGHLIGHT_STYLE);
      layer.bringToFront();
    }
  }

  settingCompareHighlight = false;
}

// fitBounds alone always picks the zoom that's guaranteed not to crop the
// bounds in EITHER dimension — for a pane whose shape doesn't match the
// bounds' own aspect ratio (a tall, narrow 2-pane showing a short, wide
// county), that means zooming out far more than the binding dimension
// needs, just to satisfy the other one, leaving a lot of unused margin.
// To fix that without reintroducing cropping, measure how much extra
// margin fitBounds left in each dimension and zoom in by the average of
// the two (in zoom-doubles-the-detail terms, i.e. log2 of the margin
// ratio) — splitting the difference keeps whichever dimension is still
// short of a tight fit close to it, while only lightly cropping the other.
function fitComparePane(paneMap: L.Map, bounds: L.LatLngBounds) {
  const containZoom = paneMap.getBoundsZoom(bounds, false);
  paneMap.setView(bounds.getCenter(), containZoom, { animate: false });
  const shown = paneMap.getBounds();
  const lonRatio = (shown.getEast() - shown.getWest()) / (bounds.getEast() - bounds.getWest());
  const latRatio = (shown.getNorth() - shown.getSouth()) / (bounds.getNorth() - bounds.getSouth());
  const balancedOffset = Math.round((Math.log2(lonRatio) + Math.log2(latRatio)) / 2);
  paneMap.setZoom(containZoom + balancedOffset, { animate: false });
}

function buildComparePane(index: number, bounds: L.LatLngBounds) {
  if (!heatData || compareMaps[index]) return;

  const showAttribution = index === 0;
  const paneMap = L.map(`compare-pane-${index}`, { attributionControl: showAttribution });
  fitComparePane(paneMap, bounds);
  L.tileLayer(TILE_URL, showAttribution ? { attribution: TILE_ATTRIBUTION, maxZoom: 19 } : { maxZoom: 19 }).addTo(
    paneMap,
  );

  const paneContainer = document.getElementById(`compare-pane-${index}`)!;
  const badge = document.createElement("div");
  badge.className = "pane-badge";
  paneContainer.appendChild(badge);
  updatePaneBadge(index);

  const geoJson = L.geoJSON(heatData, {
    style: styleForLayer(compareLayers[index]) as L.StyleFunction,
    onEachFeature: (feature, layer) => {
      const geoid = feature.properties.GEOID;
      // A function (not a fixed string) so the bolded row stays correct
      // after the user changes which layer colors this pane.
      layer.bindPopup(() => describeNeighborhood(feature.properties, compareLayers[index].key, currentCity.label));
      layerByGeoidPerPane[index].set(geoid, layer as L.Polygon);
      layer.on("popupopen", () => {
        compareOpenLayers[index] = layer as L.Polygon;
        setCompareHighlight(geoid);
      });
      layer.on("popupclose", () => {
        if (compareOpenLayers[index] === layer) compareOpenLayers[index] = null;
        if (activeCompareGeoid === geoid) setCompareHighlight(null);
      });
    },
  }).addTo(paneMap);

  paneMap.on("move", () => {
    if (syncingCompareMaps) return;
    // A real user drag/zoom, not one of our own programmatic fits (those
    // run with syncingCompareMaps true) — remember it as the new target so
    // a later pane-count change keeps showing this area instead of
    // snapping back to whatever was last fit from scratch.
    compareTargetBounds = paneMap.getBounds();
    syncingCompareMaps = true;
    for (let i = 0; i < comparePaneCount; i++) {
      if (i === index) continue;
      compareMaps[i]?.setView(paneMap.getCenter(), paneMap.getZoom(), { animate: false });
    }
    syncingCompareMaps = false;
  });

  compareMaps[index] = paneMap;
  compareGeoJsons[index] = geoJson;
}

function buildComparePanes(bounds: L.LatLngBounds) {
  for (let i = 0; i < comparePaneCount; i++) {
    buildComparePane(i, bounds);
  }
}

function setComparePaneCount(count: PaneCount) {
  comparePaneCount = count;

  while (compareLayers.length < count) {
    compareLayers.push(DEFAULT_PANE_LAYERS[compareLayers.length]);
  }
  compareLayers.length = count;

  const wrapper = document.getElementById("compare-wrapper")!;
  wrapper.classList.toggle("panes-2", count === 2);
  wrapper.classList.toggle("panes-4", count === 4);
  for (let i = 0; i < MAX_PANES; i++) {
    const pane = document.getElementById(`compare-pane-${i}`) as HTMLDivElement;
    pane.hidden = i >= count;
  }

  if (compareMode) {
    // Always rebuild from the one tracked target, never from a sibling
    // pane's own getBounds() — see the comment on compareTargetBounds.
    buildComparePanes(compareTargetBounds);
    // Each pane already has a "move" listener (from buildComparePane) that
    // copies its view onto every other pane. Without this guard, resizing
    // pane 0 here fires that listener mid-loop and pushes pane 0's
    // not-yet-fully-settled view onto panes 1-3 before their own
    // invalidateSize/fitBounds below ever runs, undoing this loop's work.
    syncingCompareMaps = true;
    for (let i = 0; i < count; i++) {
      const paneMap = compareMaps[i];
      if (paneMap) {
        paneMap.invalidateSize();
        fitComparePane(paneMap, compareTargetBounds);
      }
      compareGeoJsons[i]?.setStyle(styleForLayer(compareLayers[i]) as L.StyleFunction);
      updatePaneBadge(i); // prefix (Left/Right vs. I/II/III/IV) depends on count
    }
    syncingCompareMaps = false;
  }

  const panes2Input = document.getElementById("panecount-2") as HTMLInputElement | null;
  const panes4Input = document.getElementById("panecount-4") as HTMLInputElement | null;
  if (panes2Input) panes2Input.checked = count === 2;
  if (panes4Input) panes4Input.checked = count === 4;

  renderCompareDropdowns();
}

function setCompareMode(enabled: boolean) {
  compareMode = enabled;
  // Lets the phone layout hide the story box, which would cover the
  // bottom pane's label (starting a story leaves compare mode anyway).
  document.body.classList.toggle("comparing", enabled);

  const mapEl = document.getElementById("map")!;
  const compareWrapper = document.getElementById("compare-wrapper")!;

  if (enabled) {
    // The real city/county extent, not map.getBounds() — the single map's
    // own view already has its own padding and aspect ratio baked in (from
    // fitting it into whatever shape the full-screen map happens to be),
    // which would throw off fitComparePane's own per-pane balance
    // calculation for a differently-shaped pane.
    compareTargetBounds = cityBounds(currentCity);
    mapEl.hidden = true;
    compareWrapper.hidden = false;
    buildComparePanes(compareTargetBounds);
    // See the matching guard in setComparePaneCount: without it, this loop's
    // own invalidateSize/fitBounds calls fire each pane's cross-pane "move"
    // sync listener, racing with the rest of the loop.
    syncingCompareMaps = true;
    for (let i = 0; i < comparePaneCount; i++) {
      const paneMap = compareMaps[i];
      if (paneMap) {
        paneMap.invalidateSize();
        fitComparePane(paneMap, compareTargetBounds);
      }
    }
    syncingCompareMaps = false;
  } else {
    const bounds = compareMaps[0]?.getBounds();
    compareWrapper.hidden = true;
    mapEl.hidden = false;
    map.invalidateSize();
    if (bounds) map.fitBounds(bounds, { animate: false });
  }

  const singleControls = document.getElementById("single-layer-controls");
  const compareControls = document.getElementById("compare-layer-controls");
  if (singleControls) singleControls.hidden = enabled;
  if (compareControls) compareControls.hidden = !enabled;

  const singleModeInput = document.getElementById("mode-single") as HTMLInputElement | null;
  const compareModeInput = document.getElementById("mode-compare") as HTMLInputElement | null;
  if (singleModeInput) singleModeInput.checked = !enabled;
  if (compareModeInput) compareModeInput.checked = enabled;
}

interface SearchStatusAction {
  label: string;
  onClick: () => void;
}

// An action, when given, appears as a button after the message, for a next
// step the visitor would otherwise have to find themselves.
function setSearchStatus(message: string | null, action?: SearchStatusAction) {
  const box = document.getElementById("search-status");
  if (!box) return;
  box.textContent = message ?? "";
  if (message && action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "search-status-action";
    button.textContent = action.label;
    button.addEventListener("click", action.onClick);
    box.append(" ", button);
  }
}

function clearSearchResult() {
  searchMarker?.remove();
  searchMarker = null;
  searchOutline?.remove();
  searchOutline = null;
}

const SEARCH_OUTLINE_STYLE: L.PathOptions = { color: "#1a1a1a", weight: 3, fill: false };

// Search results open today's neighborhood popups, so only a search that found
// something moves the visitor off Then or What if.
function showTodayForSearchResult() {
  selectedPlace = null;
  setEra("today");
  clearSearchResult();
}

// Removes the previous result, so its pin and numbers can't be mistaken for
// the answer to the search that just failed. The map and dial stay put.
function showSearchFailure(message: string, action?: SearchStatusAction) {
  clearSearchResult();
  map.closePopup();
  setSearchStatus(message, action);
}

async function handleSearch(query: string) {
  // An official neighborhood name is answered from the city's own data, so
  // it outlines the whole neighborhood instead of one geocoded point in it.
  const neighborhood = heatData ? findNeighborhood(query, heatData.features) : null;
  if (neighborhood) {
    showTodayForSearchResult();
    map.closePopup();
    searchOutline = L.geoJSON({ type: "FeatureCollection", features: neighborhood.features } as FeatureCollection, {
      style: SEARCH_OUTLINE_STYLE,
      interactive: false,
    }).addTo(map);
    map.fitBounds(searchOutline.getBounds(), { maxZoom: SEARCH_ZOOM, padding: [40, 40] });
    setSearchStatus(`Showing: ${neighborhood.label} (outlined). Click inside it for details.`);
    return;
  }

  // The geocoder only searches inside the current city, so another mapped
  // city's name would land on a look-alike street (Chicago Alley in Baltimore).
  const otherCity = findOtherCity(query, currentCity);
  if (otherCity) {
    showSearchFailure(`${cityName(otherCity)} is another city in this map.`, {
      label: `Switch to ${cityName(otherCity)}`,
      onClick: () => void switchCity(otherCity),
    });
    return;
  }

  setSearchStatus("Searching…");
  try {
    const result = await geocodeAddress(query, currentCity.bbox);
    if (!result) {
      showSearchFailure(`No matching address or neighborhood found in ${currentCity.label}.`);
      return;
    }
    if (result.missingHouseNumber) {
      showSearchFailure(missingHouseNumberMessage(result.missingHouseNumber));
      return;
    }
    if (result.numberNotZipCode) {
      showSearchFailure(numberNotZipCodeMessage(result.numberNotZipCode, cityName(currentCity)));
      return;
    }

    showTodayForSearchResult();
    searchMarker = L.marker([result.lat, result.lon]).addTo(map);
    map.setView([result.lat, result.lon], SEARCH_ZOOM);

    const match = heatData ? findFeatureContainingPoint(result.lon, result.lat, heatData) : null;
    if (match) {
      layerByGeoid.get(match.properties.GEOID)?.openPopup();
      // Says what the search actually matched, so a misspelling that lands
      // on a different place (e.g. "st mathews" → Mathews Avenue) is obvious.
      setSearchStatus(`Showing: ${shortPlaceName(result.displayName)}`);
    } else {
      setSearchStatus("Found the location, but it's outside the mapped neighborhoods.");
    }
  } catch (error) {
    console.error("Address search failed:", error);
    showSearchFailure("Something went wrong searching for that address. Try again.");
  }
}

function addSearchControl() {
  const form = buildSearchForm({
    onSearch: (query) => {
      if (compareMode) setCompareMode(false);
      void handleSearch(query);
    },
    onBlank: setSearchStatus,
  });
  headerBox.appendChild(form);
  const status = document.createElement("p");
  status.id = "search-status";
  headerBox.appendChild(status);
}

// --- Time dial: moves a city with a 1930s map between that map, with what the
// surveyors wrote about each area, and today's layers. The place you clicked
// carries across, so the two can be read as one neighborhood's history ---

const ERA_STOPS: Era[] = ["then", "today", "whatif"];
let era: Era = "today";
let holcData: FeatureCollection<Geometry, HolcAreaProperties> | null = null;
let holcLayer: L.GeoJSON<HolcAreaProperties> | null = null;
let selectedPlace: L.LatLng | null = null;
let selectedHolcLayer: L.Path | null = null;
// Marks the 1930s area on today's map, so its old boundary stays visible.
let holcOutline: L.GeoJSON | null = null;

const HOLC_AREA_SELECTED_STYLE: L.PathOptions = { weight: 3, color: "#111" };
const HOLC_OUTLINE_STYLE: L.PathOptions = { color: "#111", weight: 2, dashArray: "6 5", fill: false };
const HEAT_LAYER = LAYERS.find((l) => l.key === "temp_diff")!;

const eraDial = addUIBox("bottomcenter", "era-dial");
eraDial.hidden = true;
const eraDialSlider = document.createElement("input");
eraDialSlider.type = "range";
eraDialSlider.min = "0";
eraDialSlider.max = "2";
eraDialSlider.step = "1";
eraDialSlider.setAttribute("aria-label", "Then, now, or what if");
eraDialSlider.addEventListener("input", () => setEra(ERA_STOPS[Number(eraDialSlider.value)]));
// One circle per stop, drawn behind the slider, so it's clear where it can land.
const eraDialTrack = document.createElement("div");
eraDialTrack.className = "era-dial-track";
const eraDialStops = document.createElement("div");
eraDialStops.className = "era-dial-stops";
for (let stop = 0; stop < ERA_STOPS.length; stop++) {
  eraDialStops.appendChild(document.createElement("span"));
}
eraDialTrack.append(eraDialStops, eraDialSlider);
eraDial.appendChild(eraDialTrack);
const eraDialLabels = document.createElement("div");
eraDialLabels.className = "era-dial-labels";
eraDial.appendChild(eraDialLabels);
const eraThenYear = addEraDialLabel("Then", () => setEra("then"));
addEraDialLabel("Now", () => setEra("today"));
addEraDialLabel("What if", () => setEra("whatif"));

// Returns the label's smaller second line, for Then's year.
function addEraDialLabel(text: string, onClick: () => void): HTMLSpanElement {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  const detail = document.createElement("span");
  detail.className = "era-dial-detail";
  button.appendChild(detail);
  button.addEventListener("click", onClick);
  eraDialLabels.appendChild(button);
  return detail;
}

// The panel beside the dial: the 1930s legend and surveyors' notes, or What
// if. Its title bar stays put while the body below it is rebuilt. On a phone
// during the story, the body folds away so the map shows; see
// setSurveyorPanelCollapsed.
const surveyorPanel = addUIBox("topright", "surveyor-panel");
surveyorPanel.hidden = true;
const surveyorPanelHeader = document.createElement("div");
surveyorPanelHeader.className = "panel-header surveyor-panel-header";
const surveyorPanelTitle = document.createElement("strong");
const surveyorPanelToggle = document.createElement("button");
surveyorPanelToggle.type = "button";
surveyorPanelToggle.className = "collapse-toggle surveyor-panel-toggle";
surveyorPanelHeader.append(surveyorPanelTitle, surveyorPanelToggle);
const surveyorPanelBody = document.createElement("div");
surveyorPanelBody.className = "surveyor-panel-body";
surveyorPanel.append(surveyorPanelHeader, surveyorPanelBody);

function setSurveyorPanelCollapsed(collapsed: boolean) {
  surveyorPanel.classList.toggle("collapsed", collapsed);
  // Words, not just an arrow, so a first-time visitor sees the bar opens.
  surveyorPanelToggle.textContent = collapsed ? "Show ▸" : "Hide ▾";
  surveyorPanelToggle.setAttribute("aria-expanded", String(!collapsed));
  surveyorPanelToggle.setAttribute("aria-label", collapsed ? "Expand panel" : "Collapse panel");
}
setSurveyorPanelCollapsed(false);
// The whole title bar is the tap target, since the arrow alone is small.
surveyorPanelHeader.addEventListener("click", () =>
  setSurveyorPanelCollapsed(!surveyorPanel.classList.contains("collapsed")),
);

// Sets the panel's title and empties its body, returning the body to fill.
function resetSurveyorPanel(title: string): HTMLElement {
  surveyorPanelTitle.textContent = title;
  surveyorPanelBody.innerHTML = "";
  return surveyorPanelBody;
}

// Only shown once today's data has loaded, since "Today" needs it.
function updateEraDial() {
  const year = currentCity.holcMap?.year;
  eraDial.hidden = year === undefined;
  if (year !== undefined) eraThenYear.textContent = String(year);
  syncEraDial();
}

function syncEraDial() {
  eraDialSlider.value = String(ERA_STOPS.indexOf(era));
  eraDial.dataset.era = era;
  document.body.classList.toggle("what-if-view", era === "whatif");
}

// Shown once per visit, the first time someone moves to the 1930s records, so
// they know what's in them and can choose before seeing any of it.
let holcNoteAcknowledged = false;
const holcNote = document.createElement("div");
holcNote.className = "holc-note-backdrop";
holcNote.hidden = true;
const holcNoteDialog = document.createElement("div");
holcNoteDialog.className = "holc-note info-box";
holcNoteDialog.setAttribute("role", "dialog");
holcNoteDialog.setAttribute("aria-modal", "true");
holcNoteDialog.setAttribute("aria-labelledby", "holc-note-title");
const holcNoteTitle = document.createElement("h2");
holcNoteTitle.id = "holc-note-title";
holcNoteTitle.textContent = "Before you read";
holcNoteDialog.appendChild(holcNoteTitle);
for (const text of [
  "These records were written by federal surveyors in the 1930s. They contain racist language and judgments about Black and immigrant residents, including outdated terms.",
  "They appear here unchanged because they are evidence of how racism was written into housing policy. They reveal the surveyors' prejudice. We do not condone this language and include it only for historical accuracy.",
]) {
  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  holcNoteDialog.appendChild(paragraph);
}
const holcNoteButtons = document.createElement("div");
holcNoteButtons.className = "holc-note-buttons";
const holcNoteStay = document.createElement("button");
holcNoteStay.type = "button";
holcNoteStay.textContent = "Stay on today's map";
holcNoteStay.addEventListener("click", closeHolcNote);
const holcNoteContinue = document.createElement("button");
holcNoteContinue.type = "button";
holcNoteContinue.className = "holc-note-continue";
holcNoteContinue.textContent = "Continue to the 1930s map";
holcNoteContinue.addEventListener("click", () => {
  holcNoteAcknowledged = true;
  closeHolcNote();
  setEra("then");
});
holcNoteButtons.append(holcNoteStay, holcNoteContinue);
holcNoteDialog.appendChild(holcNoteButtons);
holcNote.appendChild(holcNoteDialog);
holcNote.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeHolcNote();
});
document.getElementById("map-wrapper")!.appendChild(holcNote);

// inert keeps keyboard focus inside a full-screen message while it's open.
function setMapInert(inert: boolean) {
  document.getElementById("map")!.inert = inert;
  document.getElementById("ui-overlay")!.inert = inert;
}

function showHolcNote() {
  holcNote.hidden = false;
  setMapInert(true);
  holcNoteContinue.focus();
}

function closeHolcNote() {
  holcNote.hidden = true;
  setMapInert(false);
  eraDialSlider.focus();
}

function setEra(next: Era) {
  if (next === era) return;
  if (next === "then" && !holcNoteAcknowledged && currentCity.holcMap?.hasSurveyorText) {
    syncEraDial(); // The dial stays on Today until they choose to continue.
    showHolcNote();
    return;
  }
  era = next;
  syncEraDial();
  if (era === "then") {
    void showThenView();
  } else if (era === "today") {
    showTodayView();
  } else {
    showWhatIfView();
  }
}

function holcAreaStyle(feature?: Feature<Geometry, HolcAreaProperties>): L.PathOptions {
  return {
    fillColor: colorForHolcGrade(feature?.properties.grade ?? null),
    color: "#333",
    weight: 1,
    fillOpacity: 0.6,
  };
}

async function showThenView() {
  document.body.classList.add("then-view");
  if (geoJsonLayer) map.removeLayer(geoJsonLayer);
  map.closePopup();
  clearSearchResult();
  holcOutline?.remove();
  holcOutline = null;
  surveyorPanel.hidden = false;
  resetSurveyorPanel("Loading the 1930s map…");

  const city = currentCity;
  try {
    if (!holcData) {
      const response = await fetch(city.holcMap!.dataUrl);
      if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
      const data = (await response.json()) as FeatureCollection<Geometry, HolcAreaProperties>;
      // The visitor may have moved on while this was downloading.
      if (city !== currentCity || era !== "then") return;
      holcData = data;
    }
  } catch (error) {
    console.error("Failed to load the 1930s map:", error);
    resetSurveyorPanel("Couldn't load the 1930s map. Move the dial to Now and back to try again.");
    return;
  }

  // Moving the dial away and back during a download gets here twice.
  removeHolcLayer();
  const layersByArea = new Map<HolcAreaProperties, L.Path>();
  holcLayer = L.geoJSON(holcData, {
    style: holcAreaStyle,
    onEachFeature: (feature, layer) => {
      layersByArea.set(feature.properties, layer as L.Path);
      layer.bindTooltip(holcAreaTitle(feature.properties), { sticky: true });
      layer.on("click", (event: L.LeafletMouseEvent) => {
        selectedPlace = event.latlng;
        selectHolcArea(feature.properties, layer as L.Path);
      });
    },
  }).addTo(map);

  const area = selectedPlace && findFeatureContainingPoint(selectedPlace.lng, selectedPlace.lat, holcData);
  if (area) {
    selectHolcArea(area.properties, layersByArea.get(area.properties)!);
  } else {
    renderSurveyorIntro(selectedPlace !== null);
  }
}

// Today's heat map, with the 1930s boundary of the chosen place dashed on it.
// Returns the neighborhood at that place, if there is one.
function showHeatMap(): Feature<Geometry, NeighborhoodProperties> | null {
  document.body.classList.remove("then-view");
  surveyorPanel.hidden = true;
  removeHolcLayer();
  map.closePopup();
  geoJsonLayer?.addTo(map);
  selectLayer(HEAT_LAYER);
  holcOutline?.remove();
  holcOutline = null;

  if (!selectedPlace) return null;
  const area = holcData && findFeatureContainingPoint(selectedPlace.lng, selectedPlace.lat, holcData);
  if (area) {
    holcOutline = L.geoJSON(area, { style: HOLC_OUTLINE_STYLE, interactive: false }).addTo(map);
  }
  return heatData && findFeatureContainingPoint(selectedPlace.lng, selectedPlace.lat, heatData);
}

function showTodayView() {
  const neighborhood = showHeatMap();
  if (neighborhood && selectedPlace) layerByGeoid.get(neighborhood.properties.GEOID)?.openPopup(selectedPlace);
}

const MAX_ADDED_CANOPY_POINTS = 30;
const WHAT_IF_SELECTED_STYLE: L.PathOptions = { weight: 3, color: "#111" };

function showWhatIfView() {
  const neighborhood = showHeatMap();
  surveyorPanel.hidden = false;
  if (neighborhood) {
    selectWhatIfNeighborhood(neighborhood);
  } else {
    renderWhatIfIntro();
  }
}

function renderWhatIfIntro() {
  const panelBody = resetSurveyorPanel(`What if: ${currentCity.label}`);
  panelBody.appendChild(
    surveyorParagraph("surveyor-intro", "Click a neighborhood, then add tree cover to estimate how its surface temperature could change."),
  );
  panelBody.appendChild(buildWhatIfLegend());
}

// The "Color by" panel, which normally holds the legend, is hidden on What if.
function buildWhatIfLegend(): HTMLElement {
  const legend = document.createElement("div");
  legend.className = "what-if-legend";
  legend.append("Map colors: surface temperature compared with the city average", buildCompactLegend(HEAT_LAYER));
  return legend;
}

function buildResearchSection(): HTMLElement {
  const section = document.createElement("section");
  section.className = "what-if-research";
  const heading = document.createElement("strong");
  heading.textContent = "What research says";
  const list = document.createElement("ul");
  for (const point of WHAT_RESEARCH_SAYS) {
    const item = document.createElement("li");
    item.textContent = point.text;
    point.sources.forEach((source, i) => {
      item.append(i === 0 ? " (" : ", ");
      const link = document.createElement("a");
      link.href = source.url;
      link.textContent = source.label;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      item.appendChild(link);
      if (i === point.sources.length - 1) item.append(")");
    });
    list.appendChild(item);
  }
  section.append(heading, list);
  return section;
}

function selectWhatIfNeighborhood(neighborhood: Feature<Geometry, NeighborhoodProperties>) {
  geoJsonLayer?.setStyle(styleNeighborhood as L.StyleFunction);
  const layer = layerByGeoid.get(neighborhood.properties.GEOID);
  layer?.setStyle(WHAT_IF_SELECTED_STYLE);
  layer?.bringToFront();

  const props = neighborhood.properties;
  const trend = heatData && canopyHeatTrend(heatData.features.map((feature) => feature.properties));
  const panelBody = resetSurveyorPanel(neighborhoodTitle(props, currentCity.label));

  if (!trend || !estimateWithMoreTrees(props, 0, trend)) {
    panelBody.appendChild(
      surveyorParagraph("surveyor-intro", "There isn't enough tree cover and heat data here to make an estimate. Try another neighborhood."),
    );
    panelBody.appendChild(buildWhatIfLegend());
    return;
  }

  const sliderLabel = document.createElement("label");
  sliderLabel.className = "what-if-slider";
  const sliderText = document.createElement("span");
  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = "0";
  slider.max = String(MAX_ADDED_CANOPY_POINTS);
  slider.step = "1";
  slider.value = "0";
  sliderLabel.append(sliderText, slider);
  panelBody.appendChild(sliderLabel);

  const canopyRow = surveyorParagraph("what-if-row", "");
  const heatRow = surveyorParagraph("what-if-row", "");
  const rangeLabelRow = surveyorParagraph("what-if-range-label", "");
  const surfaceRangeRow = surveyorParagraph("what-if-change", "");
  const airRangeRow = surveyorParagraph("what-if-change", "");
  const patternRow = surveyorParagraph("what-if-pattern", "");
  panelBody.append(canopyRow, heatRow, rangeLabelRow, surfaceRangeRow, airRangeRow, patternRow, buildWhatIfLegend());
  panelBody.appendChild(
    surveyorParagraph(
      "surveyor-note",
      `The pattern comes from comparing ${trend.neighborhoodCount} neighborhoods as they are today: each extra 1% of tree cover goes with about ${Math.abs(trend.degreesPerCanopyPoint).toFixed(2)}°F cooler surfaces. Neighborhoods also differ in other ways, such as pavement, so planting trees alone could change less. This is a rough estimate.`,
    ),
  );
  panelBody.appendChild(buildResearchSection());

  const signedDegrees = (value: number) => `${value > 0 ? "+" : ""}${value.toFixed(1)}°F`;
  const update = () => {
    const estimate = estimateWithMoreTrees(props, Number(slider.value), trend)!;
    sliderText.textContent = `Add tree cover: +${slider.value}%`;
    canopyRow.textContent = `Tree cover: ${props.treecanopy!.toFixed(0)}% → ${estimate.canopyAfter.toFixed(0)}%`;
    heatRow.textContent = `Surface temperature today: ${signedDegrees(props.temp_diff!)} compared with the city average`;
    const range = describeResearchRange(estimate.canopyAfter - props.treecanopy!);
    rangeLabelRow.textContent = range ? "Research suggests:" : "";
    surfaceRangeRow.textContent = range?.surface ?? "No change yet";
    airRangeRow.textContent = range?.air ?? "";
    patternRow.textContent = describeLocalPattern(estimate.tempDiffChange, currentCity.label) ?? "";
    layer?.setStyle({ fillColor: HEAT_LAYER.getColor(estimate.tempDiffAfter) });
  };
  slider.addEventListener("input", update);
  update();
}

function removeHolcLayer() {
  holcLayer?.remove();
  holcLayer = null;
  selectedHolcLayer = null;
}

function selectHolcArea(area: HolcAreaProperties, layer: L.Path) {
  if (selectedHolcLayer) holcLayer?.resetStyle(selectedHolcLayer);
  selectedHolcLayer = layer;
  layer.setStyle(HOLC_AREA_SELECTED_STYLE);
  layer.bringToFront();
  renderSurveyorEntry(area);
}

function surveyorParagraph(className: string, text: string): HTMLParagraphElement {
  const paragraph = document.createElement("p");
  paragraph.className = className;
  paragraph.textContent = text;
  return paragraph;
}

function surveyorCredit(): HTMLParagraphElement {
  const credit = surveyorParagraph("surveyor-credit", "Source: ");
  const link = document.createElement("a");
  link.href = "https://dsl.richmond.edu/panorama/redlining/";
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = "Mapping Inequality";
  credit.appendChild(link);
  return credit;
}

function surveyorIntroText(placeWasOutsideMap: boolean, hasSurveyorText: boolean): string {
  if (!hasSurveyorText) {
    return placeWasOutsideMap
      ? "The spot you chose wasn't graded on this map. Click a graded area to see its grade."
      : "Federal surveyors graded neighborhoods here by mortgage risk. No written descriptions of this city's areas are available, but you can click a graded area to see its grade.";
  }
  return placeWasOutsideMap
    ? "The spot you chose wasn't graded on this map. Click a graded area to read what federal surveyors wrote about it."
    : "Federal surveyors graded neighborhoods here by mortgage risk. Click a graded area to read what they wrote about it.";
}

function renderSurveyorIntro(placeWasOutsideMap: boolean) {
  const { label, holcMap } = currentCity;
  const panelBody = resetSurveyorPanel(`${label}, ${holcMap!.year}`);
  panelBody.appendChild(surveyorParagraph("surveyor-intro", surveyorIntroText(placeWasOutsideMap, holcMap!.hasSurveyorText)));
  const legend = document.createElement("div");
  legend.className = "surveyor-legend";
  for (const grade of Object.keys(HOLC_LABELS)) {
    const entry = document.createElement("span");
    const swatch = document.createElement("span");
    swatch.className = "surveyor-swatch";
    swatch.dataset.grade = grade;
    swatch.style.background = colorForHolcGrade(grade);
    entry.appendChild(swatch);
    entry.append(`${grade}: ${HOLC_LABELS[grade]}`);
    legend.appendChild(entry);
  }
  panelBody.appendChild(legend);
  panelBody.appendChild(surveyorCredit());
}

function renderSurveyorEntry(area: HolcAreaProperties) {
  const panelBody = resetSurveyorPanel(holcAreaTitle(area));

  const neighborhood =
    selectedPlace && heatData && findFeatureContainingPoint(selectedPlace.lng, selectedPlace.lat, heatData);
  const name = neighborhood ? neighborhood.properties.neighborhood : null;
  if (name) panelBody.appendChild(surveyorParagraph("surveyor-place", `You clicked in today's ${titleCase(name)}`));

  const entries = surveyorEntries(area);
  if (entries.length === 0) {
    const why = currentCity.holcMap?.hasSurveyorText ? "this area" : `${currentCity.label}'s areas`;
    panelBody.appendChild(surveyorParagraph("surveyor-intro", `No written description is available for ${why}.`));
  } else {
    panelBody.appendChild(
      surveyorParagraph(
        "surveyor-note",
        `Written by federal surveyors, ${currentCity.holcMap!.year}. Their language is shown unchanged.`,
      ),
    );
  }
  for (const entry of entries) {
    panelBody.appendChild(surveyorParagraph("surveyor-field-label", entry.label));
    panelBody.appendChild(surveyorParagraph("surveyor-field-text", entry.text));
  }
  panelBody.appendChild(surveyorParagraph("surveyor-next", "Move the dial to Now to see this place today."));
  panelBody.appendChild(surveyorCredit());
}

function resetEraDial() {
  era = "today";
  document.body.classList.remove("then-view", "what-if-view");
  removeHolcLayer();
  holcOutline?.remove();
  holcOutline = null;
  holcData = null;
  selectedPlace = null;
  surveyorPanel.hidden = true;
  eraDial.hidden = true;
}

// True once the city-independent UI (layer switcher, search, story box) has been built, so switching cities only reloads the
// city-dependent data and doesn't duplicate those controls.
let uiControlsBuilt = false;

async function loadHeatData(city: CityDef) {
  setStatus("Loading neighborhood data…");
  try {
    const response = await fetch(city.dataUrl);
    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`);
    }
    const data = (await response.json()) as FeatureCollection<Geometry, NeighborhoodProperties>;
    // The visitor may have picked another city (or the national map) while
    // this one was downloading — drop it rather than draw it over the wrong view.
    if (city !== currentCity || nationalView) return;

    if (!data.features || data.features.length === 0) {
      setStatus(`No neighborhood data was found for ${city.label}.`);
      return;
    }

    heatData = data;
    geoJsonLayer = L.geoJSON(data, {
      style: styleNeighborhood as L.StyleFunction,
      onEachFeature: (feature, layer) => {
        // A function (not a fixed string) so the bolded row stays correct
        // after the user switches which layer is coloring the map.
        layer.bindPopup(() => describeNeighborhood(feature.properties, activeLayer.key, currentCity.label), POPUP_OPTIONS);
        layerByGeoid.set(feature.properties.GEOID, layer as L.Polygon);
        layer.on("popupopen", () => {
          singleModeOpenLayer = layer as L.Polygon;
        });
        layer.on("popupclose", () => {
          if (singleModeOpenLayer === layer) singleModeOpenLayer = null;
        });
        layer.on("click", (event: L.LeafletMouseEvent) => {
          selectedPlace = event.latlng;
          holcOutline?.remove();
          holcOutline = null;
          if (era === "whatif") {
            map.closePopup();
            selectWhatIfNeighborhood(feature);
          }
        });
      },
    }).addTo(map);

    setStatus(null);
    const descriptionBox = document.getElementById("layer-description");
    if (descriptionBox) renderLayerDescription(descriptionBox);
    if (!uiControlsBuilt) {
      addLayerSwitcher();
      addSearchControl();
      uiControlsBuilt = true;
    }
    updateEraDial();
  } catch (error) {
    console.error("Failed to load neighborhood data:", error);
    setStatus(`Couldn't load neighborhood data for ${city.label}. Try reloading the page.`);
  }
}

// Tears down everything tied to the current city's data (compare panes,
// the single map's layer, search marker, story state) — compare mode in
// particular can't just keep its panes, since they hold GeoJSON layers and
// popups built from that city's features.
function tearDownCityView() {
  if (compareMode) {
    for (const paneMap of compareMaps) paneMap?.remove();
    compareMaps = [null, null, null, null];
    compareGeoJsons = [null, null, null, null];
    layerByGeoidPerPane = [new Map(), new Map(), new Map(), new Map()];
    compareOpenLayers = [null, null, null, null];
    activeCompareGeoid = null;
    compareMode = false;
      document.body.classList.remove("comparing");

    document.getElementById("compare-wrapper")!.hidden = true;
    document.getElementById("map")!.hidden = false;
    const singleModeInput = document.getElementById("mode-single") as HTMLInputElement | null;
    const compareModeInput = document.getElementById("mode-compare") as HTMLInputElement | null;
    if (singleModeInput) singleModeInput.checked = true;
    if (compareModeInput) compareModeInput.checked = false;
    const singleControls = document.getElementById("single-layer-controls");
    const compareControls = document.getElementById("compare-layer-controls");
    if (singleControls) singleControls.hidden = false;
    if (compareControls) compareControls.hidden = true;
  }

  if (geoJsonLayer) {
    map.removeLayer(geoJsonLayer);
    geoJsonLayer = null;
  }
  layerByGeoid = new Map();
  singleModeOpenLayer = null;
  heatData = null;

  clearSearchResult();
  setSearchStatus(null);
  resetEraDial();

  if (!drivingStory) endStory();
  setStatus(null);
}

// Resolves once the city's data has loaded (or failed to), so a story
// can wait for it before pointing at a neighborhood.
function switchCity(city: CityDef): Promise<void> {
  if (city.id === currentCity.id && !nationalView) return Promise.resolve();

  if (nationalView) {
    nationalView = false;
    document.body.classList.remove("national");
    nationalLayer.remove();
    map.closePopup();
  } else {
    tearDownCityView();
  }

  currentCity = city;
  updateCityTitle();
  compareTargetBounds = cityBounds(city);
  map.fitBounds(compareTargetBounds, CITY_VIEW_OPTIONS);

  return loadHeatData(city);
}

// --- National view: one dot per city, colored by a chosen measure ---

function cityCenter(city: CityDef): L.LatLng {
  return cityBounds(city).getCenter();
}

// Dots are colored by redlining gap, but the popup also gives the heat island
// index, so a visitor can see a densely built city (Chicago) is an intense
// heat island with a small gap, because even its well-rated areas are hot.
function buildCityPopup(city: CityDef): HTMLElement {
  const content = document.createElement("div");
  const name = document.createElement("strong");
  name.textContent = city.label;
  content.appendChild(name);
  content.appendChild(popupFact("Heat island", describeHeatIsland(city.heatIslandIndex)));
  content.appendChild(popupFact("Redlining gap", describeHeatGap(city.redliningHeatGap)));
  const explore = document.createElement("button");
  explore.type = "button";
  explore.className = "national-explore";
  explore.textContent = `Explore ${city.label} →`;
  explore.addEventListener("click", () => void switchCity(city));
  content.appendChild(explore);
  return content;
}

function popupFact(label: string, text: string): HTMLElement {
  const fact = document.createElement("p");
  fact.className = "national-popup-fact";
  const strong = document.createElement("strong");
  strong.textContent = `${label}: `;
  fact.appendChild(strong);
  fact.append(text);
  return fact;
}

// Tapping a dot opens a popup (name, both measures, "Explore" button)
// instead of jumping straight in: phones have no hover to show a city's name
// first, and nearby cities (New York and Newark) overlap at this zoom.
const nationalMarkers = new Map(
  CITIES.map((city) => [
    city,
    L.circleMarker(cityCenter(city), {
      radius: 9,
      color: "#fff",
      weight: 2,
      fillColor: colorForHeatGap(city.redliningHeatGap),
      fillOpacity: 0.95,
    })
      .bindTooltip(city.label)
      .bindPopup(() => buildCityPopup(city), POPUP_OPTIONS),
  ]),
);
const nationalLayer = L.layerGroup([...nationalMarkers.values()]);

const nationalLegend = addUIBox("bottomleft", "national-legend");

// The legend doubles as a ranked, clickable list of every city — the way to
// reach cities whose dots overlap, and a quick read on the comparison itself.
function renderNationalLegend() {
  const title = document.createElement("h2");
  title.className = "national-legend-title";
  title.textContent = "Redlining heat gap";
  nationalLegend.appendChild(title);

  const explanation = document.createElement("p");
  explanation.className = "national-explanation";
  explanation.textContent =
    "Each dot is a US city with one of the most intense or fastest-growing urban heat islands. Its color shows how much hotter, in surface temperature, neighborhoods redlined (graded D) in the 1930s run today than ones graded A or B. A pale dot means a small gap. Tap a city to explore it.";
  nationalLegend.appendChild(explanation);

  const steps = document.createElement("div");
  steps.className = "national-steps";
  for (const step of [...HEAT_GAP_STEPS].reverse()) {
    steps.appendChild(legendSwatch(step.color, step.label));
  }
  steps.appendChild(legendSwatch(NO_HOLC_MAP_COLOR, "no 1930s map"));
  nationalLegend.appendChild(steps);

  const list = document.createElement("ol");
  list.className = "national-ranking";
  for (const city of rankByValue(CITIES, (c) => c.redliningHeatGap)) {
    const gap = city.redliningHeatGap;
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.appendChild(legendSwatch(colorForHeatGap(gap), city.label));
    const valueText = document.createElement("span");
    valueText.className = "national-gap-value";
    valueText.textContent = gap === null ? "—" : `${gap.toFixed(1)}°F`;
    button.appendChild(valueText);
    button.addEventListener("click", () => void switchCity(city));
    item.appendChild(button);
    list.appendChild(item);
  }
  nationalLegend.appendChild(list);
}

function legendSwatch(color: string, label: string): HTMLElement {
  const wrap = document.createElement("span");
  wrap.className = "national-swatch";
  const dot = document.createElement("span");
  dot.className = "national-swatch-dot";
  dot.style.background = color;
  wrap.appendChild(dot);
  wrap.append(label);
  return wrap;
}

function showNationalView() {
  if (nationalView) return;
  tearDownCityView();
  nationalView = true;
  document.body.classList.add("national");
  updateCityTitle();
  nationalLayer.addTo(map);
  fitNationalView();
}

// Fits all the city dots into whatever part of the map the header and
// legend leave uncovered. On a wide screen the legend is a column down the
// left, so the dots go to its right; on a phone it spans the bottom, so the
// dots go above it.
function fitNationalView() {
  const points = L.latLngBounds(CITIES.map(cityCenter));
  const mapRect = map.getContainer().getBoundingClientRect();
  const header = document.querySelector(".ui-topleft")!.getBoundingClientRect();
  const legend = document.querySelector(".national-legend")!.getBoundingClientRect();
  const pad = 30;
  const legendSpansWidth = legend.width > mapRect.width / 2;
  map.fitBounds(points, {
    paddingTopLeft: [legendSpansWidth ? pad : legend.right - mapRect.left + pad, header.bottom - mapRect.top + pad],
    paddingBottomRight: [pad, legendSpansWidth ? mapRect.bottom - legend.top + pad : pad],
  });
}

// --- The guided stories: each a path through the dial for one pair of
// neighborhoods in one city (see story.ts). Each stop sets the dial and the dial's selected
// place, so the story shows exactly what a visitor exploring on their own would
// see, and they can take over at any point. ---

let currentStory: Story = BALTIMORE;
let storyIndex = -1; // -1 means the story isn't running
// True while the story itself is switching to its city, so that switch doesn't
// count as the visitor leaving (which ends the story).
let drivingStory = false;
let storyOutline: L.GeoJSON | null = null;
const STORY_OUTLINE_STYLE: L.PathOptions = { color: "#111", weight: 3, fill: false, dashArray: "6 4" };
const ERA_NAMES: Record<Era, string> = { then: "Then", today: "Now", whatif: "What if" };

const storyBox = addUIBox("bottomright", "tour-box story-box");
storyBox.hidden = true;
// Lets the side panel stop above the story box (see .surveyor-panel in style.css).
new ResizeObserver(() => {
  document.documentElement.style.setProperty("--story-box-height", `${storyBox.offsetHeight}px`);
}).observe(storyBox);

function storyCity(story: Story): CityDef {
  return CITIES.find((c) => c.id === story.cityId)!;
}

function startStory(story: Story) {
  endStory();
  currentStory = story;
  storyIndex = 0;
  void goToStoryStop(0);
}

function endStory() {
  if (storyIndex === -1) return;
  storyIndex = -1;
  storyOutline?.remove();
  storyOutline = null;
  setSurveyorPanelCollapsed(false);
  renderStoryBox();
}

// setEra does nothing when the dial is already on that stop, but a new story
// stop on the same era still needs that view redrawn for its own place.
function showEra(next: Era) {
  if (next !== era) {
    setEra(next);
  } else if (era === "then") {
    void showThenView();
  } else if (era === "today") {
    showTodayView();
  } else {
    showWhatIfView();
  }
}

// A new bounds object: a polygon's getBounds() returns its own stored bounds,
// so extending that would quietly change the neighborhood's outline extent.
function storyPairBounds(): L.LatLngBounds | null {
  const bounds = currentStory.pair.map((pair) => layerByGeoid.get(pair.geoid)?.getBounds());
  if (bounds.some((b) => !b)) return null;
  return L.latLngBounds(bounds.flatMap((b) => [b!.getSouthWest(), b!.getNorthEast()]));
}

// Padding that keeps a fitted area clear of the floating panels. A panel
// spanning most of the width (on a phone) only takes space from the top.
function paddingClearOfPanels(): L.FitBoundsOptions {
  const mapRect = map.getContainer().getBoundingClientRect();
  const PAD = 20;
  let top = mapRect.top;
  let right = mapRect.right;
  let bottom = mapRect.bottom;
  const visible = (selector: string) =>
    [...document.querySelectorAll<HTMLElement>(selector)]
      .map((box) => box.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.height > 0);
  for (const rect of visible(".ui-topleft > *")) top = Math.max(top, rect.bottom);
  for (const rect of visible(".ui-topright > *")) {
    if (rect.width > mapRect.width / 2) top = Math.max(top, rect.bottom);
    else right = Math.min(right, rect.left);
  }
  for (const rect of visible(".ui-bottomcenter > *, .ui-bottomright > *")) bottom = Math.min(bottom, rect.top);
  return {
    paddingTopLeft: [PAD, top - mapRect.top + PAD],
    paddingBottomRight: [mapRect.right - right + PAD, mapRect.bottom - bottom + PAD],
  };
}

async function goToStoryStop(index: number) {
  const stop: StoryStop = currentStory.stops[index];
  const city = storyCity(currentStory);
  // On a phone, the panel starts folded, since the caption already says what
  // matters and the map needs the room. What if is the exception: its caption
  // says to try the slider, which is in the panel.
  setSurveyorPanelCollapsed(stop.era !== "whatif");
  renderStoryBox();
  if (nationalView || currentCity.id !== city.id) {
    drivingStory = true;
    try {
      await switchCity(city);
    } finally {
      drivingStory = false;
    }
  }
  // The visitor may have pressed Next, Back, or Exit while the city loaded.
  if (storyIndex !== index || !heatData) return;
  if (compareMode) setCompareMode(false);
  clearSearchResult();

  if (!storyOutline) {
    const pairFeatures = heatData.features.filter((f) =>
      currentStory.pair.some((place) => place.geoid === f.properties.GEOID),
    );
    storyOutline = L.geoJSON({ type: "FeatureCollection", features: pairFeatures } as FeatureCollection, {
      style: STORY_OUTLINE_STYLE,
      interactive: false,
    }).addTo(map);
  }

  selectedPlace = stop.place ? L.latLng(stop.place.lat, stop.place.lng) : null;
  showEra(stop.era);
  if (era === "today") {
    const layer = LAYERS.find((l) => l.key === stop.layerKey);
    if (layer) selectLayer(layer);
  }
  if (era === "whatif" && stop.addedCanopy) {
    const slider = surveyorPanel.querySelector<HTMLInputElement>(".what-if-slider input");
    if (slider) {
      slider.value = String(stop.addedCanopy);
      slider.dispatchEvent(new Event("input"));
    }
  }
  storyOutline.bringToFront();

  const pairBounds = storyPairBounds();
  const placeLayer = stop.place && heatData && findFeatureContainingPoint(stop.place.lng, stop.place.lat, heatData);
  const target = placeLayer ? layerByGeoid.get(placeLayer.properties.GEOID)?.getBounds() : pairBounds;
  if (target) map.fitBounds(target, { maxZoom: 14, ...paddingClearOfPanels() });
}

function storyParagraph(className: string, text: string): HTMLParagraphElement {
  const paragraph = document.createElement("p");
  paragraph.className = className;
  paragraph.textContent = text;
  return paragraph;
}

// An archival image hung like a museum print: a matted frame, then a placard
// with the title, when and where, and the credit. Clicking the image opens it
// large in the image viewer, on top of the story, so the visitor never leaves
// the page and keeps their place.
function buildStoryImage(image: StoryImage): HTMLElement {
  const figure = document.createElement("figure");
  figure.className = "story-image";
  const frame = document.createElement("button");
  frame.type = "button";
  frame.className = "story-image-frame";
  frame.setAttribute("aria-label", `${image.title}: enlarge`);
  frame.addEventListener("click", () =>
    openImageViewer(image, {
      container: document.getElementById("map-wrapper")!,
      setBackgroundInert: setMapInert,
      baseUrl: import.meta.env.BASE_URL,
    }),
  );
  const img = document.createElement("img");
  img.src = `${import.meta.env.BASE_URL}${storyCardSrc(image)}`;
  img.alt = image.alt;
  img.style.objectPosition = image.focus;
  frame.appendChild(img);
  const placard = document.createElement("figcaption");
  placard.className = "story-placard";
  // The credit is its own element so a pair can drop it on a phone and still
  // say the image opens.
  const credit = storyParagraph("story-placard-credit", "Click the image to enlarge.");
  const creditSource = document.createElement("span");
  creditSource.className = "story-placard-source";
  creditSource.textContent = `${image.credit} `;
  credit.prepend(creditSource);
  placard.append(
    storyParagraph("story-placard-title", image.title),
    storyParagraph("story-placard-when", `${image.date} · ${image.place}`),
    credit,
  );
  figure.append(frame, placard);
  return figure;
}

function renderStoryBox() {
  const telling = storyIndex !== -1;
  document.body.classList.toggle("storytelling", telling);
  storyBox.hidden = !telling;
  storyBox.innerHTML = "";
  if (!telling) return;

  const { stops, title } = currentStory;
  const stop = stops[storyIndex];
  storyBox.append(
    storyParagraph("tour-progress", `${title} · ${ERA_NAMES[stop.era]} · ${storyIndex + 1} of ${stops.length}`),
    storyParagraph("tour-caption", stop.caption),
  );
  if (stop.images && stop.images.length > 0) {
    // Two images sit side by side so the stop can compare them.
    const gallery = document.createElement("div");
    gallery.className = stop.images.length > 1 ? "story-gallery story-gallery-pair" : "story-gallery";
    gallery.append(...stop.images.map(buildStoryImage));
    storyBox.appendChild(gallery);
  }
  if (stop.sources.length > 0) {
    const sources = storyParagraph("story-sources", "Sources: ");
    stop.sources.forEach((source, i) => {
      if (i > 0) sources.append(", ");
      const link = document.createElement("a");
      link.href = source.url;
      link.textContent = source.label;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      sources.appendChild(link);
    });
    storyBox.appendChild(sources);
  }

  const controls = document.createElement("div");
  controls.className = "tour-controls";
  const exitButton = document.createElement("button");
  exitButton.textContent = "Exit story";
  exitButton.addEventListener("click", endStory);
  controls.appendChild(exitButton);

  const stepButtons = document.createElement("div");
  stepButtons.className = "story-steps";
  if (storyIndex > 0) {
    const backButton = document.createElement("button");
    backButton.textContent = "Back";
    backButton.addEventListener("click", () => {
      storyIndex -= 1;
      void goToStoryStop(storyIndex);
    });
    stepButtons.appendChild(backButton);
  }
  const isLastStop = storyIndex === stops.length - 1;
  const nextButton = document.createElement("button");
  nextButton.textContent = isLastStop ? "Explore on your own" : "Next";
  nextButton.addEventListener("click", () => {
    if (isLastStop) {
      endStory();
      return;
    }
    storyIndex += 1;
    void goToStoryStop(storyIndex);
  });
  stepButtons.appendChild(nextButton);
  controls.appendChild(stepButtons);
  storyBox.appendChild(controls);
}

// --- Opening screen: the app's idea, split into Then (the 1938 map) and Now
// (a faint map of Louisville today), with the ways in: a story or the
// explorer. ---

function closeOpeningScreen() {
  document.getElementById("opening-screen")?.remove();
  setMapInert(false);
}

function openingParagraph(className: string, text: string): HTMLParagraphElement {
  const paragraph = document.createElement("p");
  paragraph.className = className;
  paragraph.textContent = text;
  return paragraph;
}

function openingButton(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  button.addEventListener("click", () => {
    closeOpeningScreen();
    onClick();
  });
  return button;
}

// Pictures behind the text are decoration, so screen readers skip them.
function openingArt(className: string, path: string): HTMLImageElement {
  const image = document.createElement("img");
  image.className = className;
  image.src = `${import.meta.env.BASE_URL}${path}`;
  image.alt = "";
  return image;
}

function buildOpeningHalf(
  className: string,
  copy: { tag: string; title: string; text: string },
  art: HTMLImageElement[],
  actions: HTMLElement[],
): HTMLElement {
  const half = document.createElement("section");
  half.className = `opening-half ${className}`;
  const text = document.createElement("div");
  text.className = "opening-half-text";
  const heading = document.createElement("h2");
  heading.textContent = copy.title;
  const actionRow = document.createElement("div");
  actionRow.className = "opening-actions";
  actionRow.append(...actions);
  text.append(openingParagraph("opening-tag", copy.tag), heading, openingParagraph("opening-half-body", copy.text), actionRow);
  half.append(...art, text);
  return half;
}

function showOpeningScreen() {
  const screen = document.createElement("div");
  screen.id = "opening-screen";

  const title = document.createElement("div");
  title.className = "opening-title";
  const headline = document.createElement("h1");
  headline.textContent = OPENING_HEADLINE;
  title.append(openingParagraph("opening-app-name", APP_NAME), headline);

  const storyButtons = [BALTIMORE, LOUISVILLE].map((story, i) =>
    openingButton(
      `Start in ${storyCity(story).label.split(",")[0]}`,
      i === 0 ? "opening-button solid" : "opening-button",
      () => startStory(story),
    ),
  );
  const then = buildOpeningHalf(
    "opening-then",
    OPENING_THEN,
    [openingArt("opening-art opening-then-map", "art/opening-louisville-1938.jpg")],
    storyButtons,
  );

  const sourcesLink = document.createElement("button");
  sourcesLink.type = "button";
  sourcesLink.className = "opening-sources-link";
  sourcesLink.textContent = "Sources: where the data, archives, and photographs come from";
  sourcesLink.addEventListener("click", showSourcesScreen);
  const now = buildOpeningHalf(
    "opening-now",
    OPENING_NOW,
    [
      openingArt("opening-art opening-today-map", "art/louisville-today.svg"),
      openingArt("opening-art opening-canopy", "art/opening-canopy.svg"),
    ],
    [openingButton(explorerButtonLabel(CITIES.length), "opening-button solid", showNationalView)],
  );
  now.querySelector(".opening-half-text")!.appendChild(sourcesLink);

  const seam = document.createElement("div");
  seam.className = "opening-seam";
  seam.setAttribute("aria-hidden", "true");

  screen.append(title, then, seam, now);
  document.getElementById("map-wrapper")!.appendChild(screen);
  setMapInert(true);
  storyButtons[0].focus();
}

// --- Sources screen: every dataset, archive, photograph, and study the app
// draws on, reachable from the opening screen and the map header. It sits on
// top of whatever was open, so closing it returns the visitor there. ---

function buildSourceEntry(entry: SourceEntry): HTMLLIElement {
  const item = document.createElement("li");
  item.className = "source-entry";
  if (entry.thumbnail) {
    const img = document.createElement("img");
    img.className = "source-thumbnail";
    img.src = `${import.meta.env.BASE_URL}${entry.thumbnail}`;
    img.alt = "";
    img.loading = "lazy";
    item.appendChild(img);
  }
  const text = document.createElement("div");
  const title = document.createElement(entry.url ? "a" : "strong");
  title.className = "source-title";
  title.textContent = entry.title;
  if (title instanceof HTMLAnchorElement && entry.url) {
    title.href = entry.url;
    title.target = "_blank";
    title.rel = "noopener noreferrer";
  }
  text.append(title, openingParagraph("source-used-for", entry.usedFor));
  if (entry.rights) text.appendChild(openingParagraph("source-rights", entry.rights));
  item.appendChild(text);
  return item;
}

function closeSourcesScreen() {
  const screen = document.getElementById("sources-screen");
  if (!screen) return;
  screen.remove();
  document.getElementById("opening-screen")?.removeAttribute("inert");
  // The opening screen keeps the map inert underneath; otherwise the map is back.
  if (!document.getElementById("opening-screen")) setMapInert(false);
  sourcesOpener?.focus();
}

let sourcesOpener: HTMLElement | null = null;

function showSourcesScreen() {
  if (document.getElementById("sources-screen")) return;
  sourcesOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const screen = document.createElement("div");
  screen.id = "sources-screen";
  screen.setAttribute("role", "dialog");
  screen.setAttribute("aria-modal", "true");
  screen.setAttribute("aria-labelledby", "sources-heading");
  screen.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeSourcesScreen();
  });

  const inner = document.createElement("div");
  inner.className = "sources-inner";
  const top = document.createElement("div");
  top.className = "sources-top";
  const heading = document.createElement("h1");
  heading.id = "sources-heading";
  heading.textContent = "Sources";
  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "sources-close";
  closeButton.textContent = "Close";
  closeButton.addEventListener("click", closeSourcesScreen);
  top.append(heading, closeButton);
  inner.append(
    top,
    openingParagraph(
      "sources-intro",
      "Everything this app shows comes from the sources below. Each link opens in a new tab. Numbers in the stories are real values from this data.",
    ),
  );

  for (const section of sourceSections()) {
    const sectionHeading = document.createElement("h2");
    sectionHeading.textContent = section.heading;
    const list = document.createElement("ul");
    list.className = "source-list";
    section.entries.forEach((entry) => list.appendChild(buildSourceEntry(entry)));
    inner.append(sectionHeading, list);
  }

  screen.appendChild(inner);
  document.getElementById("map-wrapper")!.appendChild(screen);
  // The opening screen, if open, sits under this one; keep it out of reach too.
  document.getElementById("opening-screen")?.setAttribute("inert", "");
  setMapInert(true);
  closeButton.focus();
}

// Starts fresh, so the doors behave the same however a visitor got back here.
function goHome() {
  showNationalView();
  showOpeningScreen();
}

const homeButton = document.createElement("button");
homeButton.type = "button";
homeButton.className = "home-button";
homeButton.textContent = "Home";
homeButton.addEventListener("click", goHome);
headerCitySelect.before(homeButton);

const sourcesButton = document.createElement("button");
sourcesButton.type = "button";
sourcesButton.className = "sources-button";
sourcesButton.textContent = "Sources";
sourcesButton.addEventListener("click", showSourcesScreen);
headerCitySelect.before(sourcesButton);

renderNationalLegend();
showNationalView();
showOpeningScreen();
