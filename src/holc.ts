// One graded area from a city's 1930s HOLC map, with what the surveyors wrote
// about it (see scripts/extract_holc.py). The text is kept as transcribed.
export interface HolcAreaProperties {
  label: string;
  grade: string;
  category: string;
  residents: string | null;
  favorable: string | null;
  detrimental: string | null;
  trend: string | null;
  remarks: string | null;
}

// Named as they are on the surveyors' form, in the form's order.
const SURVEY_FIELDS: Array<{ key: keyof HolcAreaProperties; label: string }> = [
  { key: "favorable", label: "Favorable influences" },
  { key: "detrimental", label: "Detrimental influences" },
  { key: "residents", label: "Occupation of residents" },
  { key: "trend", label: "Trend of desirability" },
  { key: "remarks", label: "Clarifying remarks" },
];

// Only the fields the surveyors (or the transcription) actually filled in.
// Quoted, so their words can't be read as the app's own.
export function surveyorEntries(area: HolcAreaProperties): Array<{ label: string; text: string }> {
  return SURVEY_FIELDS.flatMap(({ key, label }) => {
    const text = area[key];
    return text ? [{ label, text: `"${text}"` }] : [];
  });
}

// A few areas on the original maps have a grade but no number, so the data
// labels them with the bare letter; those shouldn't read as "Area D".
export function holcAreaTitle(area: HolcAreaProperties): string {
  const hasAreaNumber = area.label !== area.grade;
  return `${hasAreaNumber ? `Area ${area.label}` : "Unnumbered area"} · Graded ${area.grade}, "${area.category}"`;
}
