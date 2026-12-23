export const OPENING_HEADLINE = "Then. Now. What if.";

// The opening screen is split in two: the 1930s map on one side, today on the
// other. Each half has a short heading and one sentence; the stories and the
// explorer do the rest of the explaining.
export const OPENING_THEN = {
  tag: "Then · 1930s",
  title: "The lines they drew",
  text: "Federal surveyors graded neighborhoods by mortgage risk, often because of who lived there.",
};

export const OPENING_NOW = {
  tag: "Now · today",
  title: "The heat that stayed",
  text: 'The places marked "Hazardous" have hotter surfaces on average, in all nine cities here with these maps.',
};

export const explorerButtonLabel = (cityCount: number) => `Explore ${cityCount} cities`;
