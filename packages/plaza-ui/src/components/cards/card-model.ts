import type { CardDef, CollectionId, Finish, Rarity } from "@plaza/contracts";

export type { CardDef, CollectionId, Finish, Rarity };

/** Rarity names and the glyph on the card foot, in reveal order (common first). */
export const RARITY_ORDER: readonly Rarity[] = ["common", "uncommon", "rare", "epic", "legendary", "mythic"];
export const RARITY_INFO: Record<Rarity, { label: string; glyph: string; color: string; material: string }> = {
  common: { label: "Common", glyph: "●", color: "#aab2bd", material: "Carbon steel" },
  uncommon: { label: "Uncommon", glyph: "◆", color: "#4fae7a", material: "Stainless" },
  rare: { label: "Rare", glyph: "★", color: "#4b8fe0", material: "Duplex" },
  epic: { label: "Epic", glyph: "★★", color: "#a46be8", material: "Super duplex" },
  legendary: { label: "Legendary", glyph: "★★★", color: "#f0b94a", material: "Inconel" },
  mythic: { label: "Mythic", glyph: "✦", color: "#ff9ad5", material: "Titanium" },
};

export const FINISH_ORDER: readonly Finish[] = ["standard", "foil", "holo", "special", "rainbow"];
export const FINISH_NAME: Record<Finish, string> = {
  standard: "Standard",
  foil: "Foil",
  holo: "Holo",
  special: "Special Edition · full art",
  rainbow: "Rainbow",
};

/** The label in the card's footer pill. A Special Edition shows its serial, `SE 07/50`. */
export function finishLabel(finish: Finish, serial?: number | null, editionSize = 50): string {
  switch (finish) {
    case "standard":
      return "";
    case "foil":
      return "FOIL";
    case "holo":
      return "HOLO";
    case "rainbow":
      return "RAINBOW";
    case "special":
      return serial ? `SE ${String(serial).padStart(2, "0")}/${editionSize}` : "SE";
  }
}

/** `14` → `014`, the number printed on the card and in an empty pocket. */
export const cardNumber = (no: number) => String(no).padStart(3, "0");

/** Small icon in the card footer, drawn on a 24 × 24 grid. */
export const COLLECTION_ICON: Record<CollectionId, string> = {
  fittings: '<path d="M4 20V10a6 6 0 0 1 6-6h10" fill="none" stroke="currentColor" stroke-width="4"/>',
  flanges:
    '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
  valves:
    '<path d="M3 7l9 5-9 5zM21 7l-9 5 9 5z" fill="currentColor"/><path d="M12 12V3M8 3h8" stroke="currentColor" stroke-width="2.5"/>',
  sealing: '<path d="M12 2l3 5h-6zM9 8h6v14H9z" fill="currentColor"/>',
  pipe: '<rect x="3" y="8" width="18" height="8" rx="2" fill="currentColor"/>',
  plate: '<path d="M3 8l4-3h14l-4 3zM3 8h14v10H3z" fill="currentColor"/>',
  yard: '<path d="M3 6h18v12H3z" fill="none" stroke="currentColor" stroke-width="3"/><path d="M8 6v12M13 6v12M18 6v12" stroke="currentColor" stroke-width="1.6"/>',
  office:
    '<path d="M5 3h10l4 4v14H5z" fill="none" stroke="currentColor" stroke-width="3"/><path d="M8 12h8M8 16h6" stroke="currentColor" stroke-width="2"/>',
};

/** The colour the pack stage glows for a rare pull; mythic cycles through the rainbow. */
export const RARE_GLOW: Partial<Record<Rarity, string | readonly string[]>> = {
  rare: "#4b8fe0",
  epic: "#a46be8",
  legendary: "#f0b94a",
  mythic: ["#ff6b9a", "#ffc46b", "#6bffb8", "#6bd3ff", "#9a6bff"],
};
