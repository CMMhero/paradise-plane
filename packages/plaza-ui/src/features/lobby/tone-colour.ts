/** Chip tints by tone: card rarities and the tier words. */
const TONES: Record<string, string> = {
  common: "#aab2bd",
  uncommon: "#4fae7a",
  rare: "#4b8fe0",
  epic: "#a46be8",
  legendary: "#f0b94a",
  mythic: "#ff9ad5",
  exotic: "#2fd6c3",
  class2500: "#ff5a36",
  bronze: "#c98a55",
  silver: "#b9c2cf",
  gold: "#f2c14e",
};
export const toneColour = (tone: string): string => TONES[tone] ?? "#8f98a6";
