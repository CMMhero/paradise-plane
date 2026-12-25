import {
  FINISHES,
  RARITIES,
  SERIAL_RUN,
  type CardDef,
  type CollectionId,
  type Finish,
  type Rarity,
} from "@plaza/contracts";

export type { CardDef, CollectionId, Finish, Rarity };

/** Rarity names and the glyph on the card foot, in reveal order (common first). */
export const RARITY_ORDER: readonly Rarity[] = RARITIES;
export const RARITY_INFO: Record<Rarity, { label: string; glyph: string; color: string; material: string }> = {
  common: { label: "Common", glyph: "●", color: "#aab2bd", material: "Carbon steel" },
  uncommon: { label: "Uncommon", glyph: "◆", color: "#4fae7a", material: "Stainless" },
  rare: { label: "Rare", glyph: "★", color: "#4b8fe0", material: "Duplex" },
  epic: { label: "Epic", glyph: "★★", color: "#a46be8", material: "Super duplex" },
  legendary: { label: "Legendary", glyph: "★★★", color: "#f0b94a", material: "Inconel" },
  mythic: { label: "Mythic", glyph: "✦", color: "#ff9ad5", material: "Titanium" },
  exotic: { label: "Exotic", glyph: "◈", color: "#2fd6c3", material: "Exotic alloy" },
  class2500: { label: "Class 2500", glyph: "⬢", color: "#ff5a36", material: "Forged, top rating" },
};

export const FINISH_ORDER: readonly Finish[] = FINISHES;
export const FINISH_NAME: Record<Finish, string> = {
  standard: "Standard",
  foil: "Foil",
  holo: "Holo",
  special: "Special Edition · full art",
  rainbow: "Rainbow",
  heat: "Heat Tint",
  xray: "Radiograph",
};

const FINISH_TAG: Record<Finish, string> = {
  standard: "",
  foil: "FOIL",
  holo: "HOLO",
  rainbow: "RAINBOW",
  special: "SE",
  heat: "HEAT",
  xray: "X-RAY",
};

/** `12/50`: a print's number in its run. */
export const serialText = (finish: Finish, serial: number) =>
  `${String(serial).padStart(2, "0")}/${SERIAL_RUN[finish] ?? "?"}`;

/** The label in the card's footer pill. A numbered print shows its serial, `SE 07/50`. */
export function finishLabel(finish: Finish, serial?: number | null): string {
  return serial && SERIAL_RUN[finish] ? `${FINISH_TAG[finish]} ${serialText(finish, serial)}` : FINISH_TAG[finish];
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
  deskgear:
    '<rect x="3" y="5" width="18" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M8 20h8M12 16v4" stroke="currentColor" stroke-width="2.5"/>',
  stationery: '<path d="M4 20l1-5L17 3l4 4L9 19z" fill="currentColor"/>',
  paperwork: '<path d="M3 8h7l2 2h9v10H3z" fill="none" stroke="currentColor" stroke-width="2.5"/>',
  tools: '<path d="M14 4a5 5 0 0 0-4 7L3 18l3 3 7-7a5 5 0 0 0 7-4l-3 3-3-1-1-3z" fill="currentColor"/>',
  safety:
    '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2.5"/>',
  breakroom:
    '<path d="M5 8h12v7a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z" fill="currentColor"/><path d="M17 10h2a2 2 0 0 1 0 5h-2" fill="none" stroke="currentColor" stroke-width="2.5"/>',
  gadgets:
    '<rect x="6" y="2.5" width="12" height="19" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M13 7l-3.5 5.5h5L11 18" fill="none" stroke="currentColor" stroke-width="2"/>',
  handtools:
    '<path d="M3 5h9l3 2v2l-3 2H3z" fill="currentColor"/><path d="M15 8h6" stroke="currentColor" stroke-width="2.5"/><path d="M4 11h5l1.5 10h-5z" fill="currentColor"/>',
  vehicles:
    '<path d="M2 16v-4l3-1 3-4h8l3 4 3 1v4z" fill="currentColor"/><circle cx="7" cy="17" r="3" fill="currentColor" stroke="#fff" stroke-width="1.4"/><circle cx="17" cy="17" r="3" fill="currentColor" stroke="#fff" stroke-width="1.4"/>',
  facility:
    '<path d="M5 22V6h14M5 10l5-4M3 22h4" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M17 6v7" stroke="currentColor" stroke-width="2"/><path d="M12.5 13h9v7h-9z" fill="currentColor"/>',
  everyday:
    '<path d="M6 4h12l1 3H5z" fill="currentColor"/><path d="M7 7L4.5 21M17 7l2.5 14M6 13h12" fill="none" stroke="currentColor" stroke-width="2.5"/>',
  rawstock:
    '<path d="M2 10l6-4h14l-6 4z" fill="currentColor"/><path d="M2 12h13v7H2zM17 11.5l5-3.5v7l-5 4z" fill="currentColor"/>',
  spares:
    '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/><path d="M12 12V4M12 12l7 4M12 12l-7 4" stroke="currentColor" stroke-width="2.2"/>',
  deskfun:
    '<rect x="4" y="4" width="16" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M4 12h16M12 4v16" stroke="currentColor" stroke-width="2"/>',
  certs:
    '<path d="M4 3h16v12H4z" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M7 7h7M7 11h4" stroke="currentColor" stroke-width="2"/><circle cx="16" cy="15" r="3.5" fill="currentColor"/><path d="M14 17v5l2-1.5 2 1.5v-5z" fill="currentColor"/>',
  labels:
    '<path d="M3 12V4h8l10 10-8 8z" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="8" cy="9" r="1.8" fill="currentColor"/>',
};

/** The colour the pack stage glows for a rare pull; mythic cycles through the rainbow. */
export const RARE_GLOW: Partial<Record<Rarity, string | readonly string[]>> = {
  rare: "#4b8fe0",
  epic: "#a46be8",
  legendary: "#f0b94a",
  mythic: ["#ff6b9a", "#ffc46b", "#6bffb8", "#6bd3ff", "#9a6bff"],
  exotic: ["#2fd6c3", "#e8c36a", "#8a5ad6", "#2f7fe0"],
  class2500: ["#ff5a36", "#ffb020", "#fff3c4", "#ff5a36"],
};
