// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeImageViewer, openImageViewer, type ImageViewerOptions } from "./imageViewer";
import { LOUISVILLE } from "./story";

// The first archival image in Louisville's story (the 1938 map).
const image = LOUISVILLE.stops.flatMap((stop) => stop.images ?? [])[0];

let story: HTMLElement;
let opener: HTMLButtonElement;
let inertCalls: boolean[];
let options: ImageViewerOptions;

beforeEach(() => {
  // A stand-in for the story box: the stop the visitor is on, and the image
  // they click.
  story = document.createElement("div");
  story.textContent = "1 of 7";
  opener = document.createElement("button");
  story.appendChild(opener);
  document.body.appendChild(story);
  opener.focus();
  inertCalls = [];
  options = { container: document.body, setBackgroundInert: (inert) => inertCalls.push(inert), baseUrl: "/" };
});

afterEach(() => {
  closeImageViewer();
  document.body.innerHTML = "";
});

const viewer = () => document.querySelector<HTMLElement>(".image-viewer");

describe("archival image viewer", () => {
  // Regression: the image used to open in a new tab, which some browsers
  // (Claude's preview pane) opened in the same tab, so going back reloaded
  // the app at the opening screen and lost the visitor's place in the story.
  it("opens the image on the page itself, with no link that leaves it", () => {
    openImageViewer(image, options);
    const img = viewer()!.querySelector("img")!;
    expect(img.alt).toBe(image.alt);
    const links = [...viewer()!.querySelectorAll("a")];
    // The only link is the optional "Open original", which never replaces the app.
    expect(links).toHaveLength(1);
    expect(links[0].target).toBe("_blank");
    expect(links[0].getAttribute("href")).toBe(`/${image.src}`);
  });

  it("shows the image's placard: title, date and place, and credit", () => {
    openImageViewer(image, options);
    const text = viewer()!.textContent!;
    expect(text).toContain(image.title);
    expect(text).toContain(`${image.date} · ${image.place}`);
    expect(text).toContain(image.credit);
  });

  it("closes with the ✕ button and leaves the story on the same stop", () => {
    openImageViewer(image, options);
    viewer()!.querySelector<HTMLButtonElement>(".image-viewer-close")!.click();
    expect(viewer()).toBeNull();
    expect(story.isConnected).toBe(true);
    expect(story.textContent).toBe("1 of 7");
  });

  it("closes with Escape", () => {
    openImageViewer(image, options);
    viewer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(viewer()).toBeNull();
  });

  it("closes on a click on the dark background, but not on the image", () => {
    openImageViewer(image, options);
    viewer()!.querySelector("img")!.click();
    expect(viewer()).not.toBeNull();
    viewer()!.click();
    expect(viewer()).toBeNull();
  });

  it("locks the map while open and unlocks it after, returning focus to the image clicked", () => {
    openImageViewer(image, options);
    expect(inertCalls).toEqual([true]);
    closeImageViewer();
    expect(inertCalls).toEqual([true, false]);
    expect(document.activeElement).toBe(opener);
  });
});
