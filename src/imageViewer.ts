import type { StoryImage } from "./story";

// Shows a story's archival image large, on top of the story, instead of
// leaving the page. Opening it in a new tab lost the visitor's place in
// browsers that open such links in the same tab (Claude's preview pane, some
// phone apps): going back reloaded the app at the opening screen.

export interface ImageViewerOptions {
  // Where the viewer is added, so it covers the map and its panels.
  container: HTMLElement;
  // Turned on while the viewer is open, so keyboard focus can't wander to the
  // map underneath, and off again when it closes.
  setBackgroundInert: (inert: boolean) => void;
  // Prefixed to image paths, as the rest of the app does (Vite's BASE_URL).
  baseUrl: string;
}

let openViewer: { element: HTMLElement; opener: HTMLElement | null; options: ImageViewerOptions } | null = null;

function paragraph(className: string, text: string): HTMLParagraphElement {
  const p = document.createElement("p");
  p.className = className;
  p.textContent = text;
  return p;
}

export function closeImageViewer() {
  if (!openViewer) return;
  const { element, opener, options } = openViewer;
  openViewer = null;
  element.remove();
  options.setBackgroundInert(false);
  opener?.focus();
}

export function openImageViewer(image: StoryImage, options: ImageViewerOptions) {
  closeImageViewer();
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const backdrop = document.createElement("div");
  backdrop.className = "image-viewer";
  backdrop.setAttribute("role", "dialog");
  backdrop.setAttribute("aria-modal", "true");
  backdrop.setAttribute("aria-label", image.title);
  // A click on the dark background closes it; clicks on the image or its
  // placard don't.
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) closeImageViewer();
  });
  backdrop.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeImageViewer();
  });

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "image-viewer-close";
  closeButton.setAttribute("aria-label", "Close image");
  closeButton.textContent = "✕";
  closeButton.addEventListener("click", closeImageViewer);

  // The small preview is already loaded, so it shows at once; the full-size
  // scan replaces it when it arrives. If the full one fails, the preview stays.
  const img = document.createElement("img");
  img.className = "image-viewer-img";
  img.alt = image.alt;
  const fullSrc = `${options.baseUrl}${image.src}`;
  if (image.preview) {
    img.src = `${options.baseUrl}${image.preview}`;
    backdrop.classList.add("loading");
    const full = new Image();
    full.addEventListener("load", () => {
      img.src = fullSrc;
      backdrop.classList.remove("loading");
    });
    full.addEventListener("error", () => backdrop.classList.remove("loading"));
    full.src = fullSrc;
  } else {
    img.src = fullSrc;
  }

  const placard = document.createElement("div");
  placard.className = "image-viewer-placard";
  const original = document.createElement("a");
  original.href = fullSrc;
  original.target = "_blank";
  original.rel = "noopener";
  original.textContent = "Open original to zoom ↗";
  placard.append(
    paragraph("image-viewer-title", image.title),
    paragraph("image-viewer-when", `${image.date} · ${image.place}`),
    paragraph("image-viewer-credit", image.credit),
    original,
  );

  backdrop.append(closeButton, img, placard);
  options.container.appendChild(backdrop);
  options.setBackgroundInert(true);
  openViewer = { element: backdrop, opener, options };
  closeButton.focus();
}
