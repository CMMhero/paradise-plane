import {
  LOBBY_AURAS,
  LOBBY_BEARDS,
  LOBBY_BROWS,
  LOBBY_CHEEKS,
  LOBBY_COLORS,
  LOBBY_EARS,
  LOBBY_EMOJI,
  LOBBY_EYE_COLORS,
  LOBBY_EXTRAS,
  LOBBY_EYES,
  LOBBY_GLASSES,
  LOBBY_HAIR_COLORS,
  LOBBY_HAIR_STYLES,
  LOBBY_HATS,
  LOBBY_MOUTHS,
  LOBBY_NOSES,
  LOBBY_OUTFITS,
  LOBBY_PANTS,
  LOBBY_PET_COATS,
  LOBBY_PETS,
  LOBBY_SHOES,
  LOBBY_SKINS,
  LobbyShape,
  type LobbyAvatar,
  type LobbyFace,
} from "./lobby.ts";
import { FREE_CONTEXT, unlockedFilter, type PartFilter } from "./lobby-unlocks.ts";

/** A random number in [0, 1). `Math.random` in a browser, `seededRandom` on the server. */
export type Rand = () => number;

/** A small deterministic generator (mulberry32) seeded from a string, so a person's default look is stable. */
export function seededRandom(seed: string): Rand {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(rand: Rand, list: readonly T[]): T => list[Math.floor(rand() * list.length)]!;

/**
 * How many entries each list had before phase 3 added more. `lookFor` picks from these only, so a
 * person who never chose a look keeps the default they had (same seed, same lists, same picks).
 */
const LEGACY: Record<string, number> = {
  outfit: 16,
  hat: 24,
  glasses: 7,
  extra: 9,
  skin: 8,
  hair: 12,
  hair_color: 12,
  eyes: 8,
  brows: 5,
  nose: 4,
  mouth: 7,
  cheeks: 3,
  beard: 5,
  pants: 7,
  shoes: 6,
  // Before the p243 looks pack: the newer pets and auras must not reshuffle default looks.
  pet: 9,
  aura: 8,
};

/**
 * A whole random character: skin, hair, a drawn face, clothes, shoes and sometimes a hat, pet or
 * aura. Used by the Randomise button (`Math.random`) and as the default for people who have not
 * picked a look yet (`lookFor`). With `canPhoto` the face may be the profile photo. `allow` keeps
 * the picks to what the person has unlocked (see `lobby-unlocks.ts`); every list keeps at least
 * its free first entries, so it never runs dry.
 */
export function randomLook(rand: Rand, canPhoto = false, allow: PartFilter = () => true, legacy = false): LobbyAvatar {
  const open = <F extends Parameters<PartFilter>[0], T extends string>(field: F, all: readonly T[]): T[] => {
    const list = legacy && LEGACY[field] !== undefined ? all.slice(0, LEGACY[field]) : all;
    const kept = list.filter((value) => allow(field, value as never));
    return kept.length > 0 ? kept : [list[0]!];
  };
  /** The first entry is "none": it comes up `odds` of the time, so most looks stay wearable. */
  const mostly = <T extends string>(list: readonly T[], odds: number): T =>
    rand() < odds || list.length === 1 ? list[0]! : pick(rand, list);
  /** Skip the first ("none") entry when anything else is open. */
  const real = <T extends string>(list: readonly T[]): T => pick(rand, list.length > 1 ? list.slice(1) : list);

  const roll = rand();
  const emoji = open("face", LOBBY_EMOJI);
  const face: LobbyFace =
    roll < 0.78 ? "drawn" : roll < 0.86 ? "initials" : roll < 0.94 || !canPhoto ? pick(rand, emoji) : "photo";
  const drawn = face === "drawn";
  const colors = open("color", LOBBY_COLORS);
  const outfitColors = open("outfit_color", LOBBY_COLORS);
  const pantsColors = open("pants_color", LOBBY_COLORS);
  const shoesColors = open("shoes_color", LOBBY_COLORS);
  const look: LobbyAvatar = {
    color: pick(rand, colors),
    shape: rand() < 0.65 ? "circle" : pick(rand, open("shape", LobbyShape.options)),
    face,
    outfit: pick(rand, open("outfit", LOBBY_OUTFITS)),
    outfit_color: rand() < 0.25 ? null : pick(rand, outfitColors),
    hat: mostly(open("hat", LOBBY_HATS), 0.75),
    glasses: mostly(open("glasses", LOBBY_GLASSES), 0.7),
    extra: mostly(open("extra", LOBBY_EXTRAS), 0.65),
    pet: mostly(open("pet", LOBBY_PETS), 0.85),
    aura: mostly(open("aura", LOBBY_AURAS), 0.85),
    skin: drawn ? pick(rand, open("skin", LOBBY_SKINS)) : null,
    hair: drawn ? mostly(open("hair", LOBBY_HAIR_STYLES), 0.1) : "none",
    hair_color: pick(rand, open("hair_color", LOBBY_HAIR_COLORS)),
    eyes: pick(rand, open("eyes", LOBBY_EYES)),
    brows: pick(rand, open("brows", LOBBY_BROWS)),
    nose: pick(rand, open("nose", LOBBY_NOSES)),
    mouth: pick(rand, open("mouth", LOBBY_MOUTHS)),
    cheeks: pick(rand, open("cheeks", LOBBY_CHEEKS)),
    beard: drawn ? mostly(open("beard", LOBBY_BEARDS), 0.8) : "none",
    pants: real(open("pants", LOBBY_PANTS)),
    pants_color: rand() < 0.4 ? null : pick(rand, pantsColors),
    shoes: real(open("shoes", LOBBY_SHOES)),
    shoes_color: rand() < 0.4 ? null : pick(rand, shoesColors),
    eye_color: null,
    ears: "round",
    pet_coat: "natural",
    pet_tint: null,
    pet_extra: "none",
    pet_size: "normal",
    pet_name: null,
  };
  if (legacy) return look;
  // Drawn after the original fields, so the rolls above stay in the same order.
  look.eye_color = rand() < 0.35 ? null : pick(rand, open("eye_color", LOBBY_EYE_COLORS));
  look.ears = rand() < 0.75 ? "round" : pick(rand, open("ears", LOBBY_EARS));
  if (look.pet !== "none") look.pet_coat = pick(rand, open("pet_coat", LOBBY_PET_COATS));
  return look;
}

/**
 * The look a person has until they pick their own: random, but the same every time for the same
 * `sub`. Never the photo, and only free (level 1) parts, so saving it as-is always passes.
 */
export const lookFor = (sub: string): LobbyAvatar =>
  randomLook(seededRandom(`plaza-look:${sub}`), false, unlockedFilter(FREE_CONTEXT), true);
