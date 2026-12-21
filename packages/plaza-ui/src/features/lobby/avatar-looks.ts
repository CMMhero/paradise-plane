import { isUnlocked, UNLOCK_FIELDS, type LobbyAvatar, type UnlockContext, type UnlockField } from "@plaza/contracts";

/**
 * Whole outfits the customiser applies in one tap: clothes and accessories only, so the person's
 * face, skin, hair and head stay their own. Every part is a real look value; a preset with a part
 * the person has not opened yet applies the rest and says what it left out.
 */
export type LookPreset = { id: string; label: string; parts: Partial<LobbyAvatar> };

export const LOOK_PRESETS: readonly LookPreset[] = [
  {
    id: "office",
    label: "Office",
    parts: {
      outfit: "shirt",
      outfit_color: "#3c64b1",
      pants: "trousers",
      pants_color: null,
      shoes: "loafers",
      shoes_color: null,
      hat: "none",
      extra: "lanyard",
    },
  },
  {
    id: "casual",
    label: "Casual Friday",
    parts: {
      outfit: "stripes",
      outfit_color: "#1e3a8a",
      pants: "jeans",
      pants_color: null,
      shoes: "sneakers",
      shoes_color: null,
      hat: "none",
      extra: "tote",
    },
  },
  {
    id: "sporty",
    label: "Sporty",
    parts: {
      outfit: "jersey",
      outfit_color: "#c81e2c",
      pants: "joggers",
      pants_color: null,
      shoes: "runners",
      shoes_color: null,
      hat: "snapback",
      extra: "none",
    },
  },
  {
    id: "batik",
    label: "Batik day",
    parts: {
      outfit: "batik",
      outfit_color: "#8a5a2b",
      pants: "trousers",
      pants_color: null,
      shoes: "loafers",
      shoes_color: null,
      extra: "none",
    },
  },
  {
    id: "rainy",
    label: "Rainy day",
    parts: {
      outfit: "raincoat",
      outfit_color: "#e9b824",
      pants: "jeans",
      pants_color: null,
      shoes: "rainboots",
      shoes_color: null,
      hat: "bucket",
      extra: "none",
    },
  },
  {
    id: "cosy",
    label: "Cosy",
    parts: {
      outfit: "cardigan",
      outfit_color: "#b45309",
      pants: "wide",
      pants_color: null,
      shoes: "flats",
      shoes_color: null,
      extra: "scarf",
    },
  },
  {
    id: "chef",
    label: "Chef",
    parts: {
      outfit: "apron",
      outfit_color: "#4b5563",
      pants: "trousers",
      pants_color: null,
      shoes: "oxfords",
      shoes_color: null,
      hat: "chef",
      extra: "none",
    },
  },
  {
    id: "graduate",
    label: "Graduate",
    parts: {
      outfit: "suit",
      outfit_color: "#1f2937",
      pants: "trousers",
      pants_color: null,
      shoes: "oxfords",
      shoes_color: null,
      hat: "grad",
      extra: "medal",
    },
  },
  {
    id: "party",
    label: "Party",
    parts: {
      outfit: "dress",
      outfit_color: "#b2477d",
      pants: "none",
      shoes: "heels",
      shoes_color: null,
      hat: "party",
      extra: "pearls",
    },
  },
];

/**
 * `look` with the preset's open parts applied. `skipped` lists the parts left out because they
 * are still locked (`isOpen` decides; the customiser passes its own lock check).
 */
export function applyPreset(
  look: LobbyAvatar,
  preset: LookPreset,
  isOpen: (field: UnlockField, value: string) => boolean,
): { look: LobbyAvatar; skipped: UnlockField[] } {
  const next = { ...look } as Record<string, unknown>;
  const skipped: UnlockField[] = [];
  for (const [key, value] of Object.entries(preset.parts)) {
    const field = key as UnlockField;
    if (value !== null && (UNLOCK_FIELDS as readonly string[]).includes(field) && !isOpen(field, String(value))) {
      skipped.push(field);
      continue;
    }
    next[key] = value;
  }
  return { look: next as LobbyAvatar, skipped };
}

/** A lock check from an unlock context alone (tests and callers without a server lock list). */
export const openFor =
  (ctx: UnlockContext) =>
  (field: UnlockField, value: string): boolean =>
    isUnlocked(field, value as never, ctx);
