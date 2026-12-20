import {
  LOBBY_AURAS,
  LOBBY_BEARDS,
  LOBBY_BROWS,
  LOBBY_CHEEKS,
  LOBBY_COLORS,
  LOBBY_EMOJI,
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
  LOBBY_PETS,
  LOBBY_SHOES,
  LOBBY_SKINS,
  LobbyShape,
  type LobbyAvatar,
  type LobbyFace,
} from "./lobby.ts";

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
/** The first entry is "none": it comes up `odds` of the time, so most looks stay wearable. */
const mostly = <T>(rand: Rand, list: readonly T[], odds: number): T => (rand() < odds ? list[0]! : pick(rand, list));
/** Skip the first ("none") entry. */
const real = <T>(rand: Rand, list: readonly T[]): T => pick(rand, list.slice(1));

/**
 * A whole random character: skin, hair, a drawn face, clothes, shoes and sometimes a hat, pet or
 * aura. Used by the Randomise button (`Math.random`) and as the default for people who have not
 * picked a look yet (`lookFor`). With `canPhoto` the face may be the profile photo.
 */
export function randomLook(rand: Rand, canPhoto = false): LobbyAvatar {
  const roll = rand();
  const face: LobbyFace =
    roll < 0.78 ? "drawn" : roll < 0.86 ? "initials" : roll < 0.94 || !canPhoto ? pick(rand, LOBBY_EMOJI) : "photo";
  const drawn = face === "drawn";
  return {
    color: pick(rand, LOBBY_COLORS),
    shape: rand() < 0.65 ? "circle" : pick(rand, LobbyShape.options),
    face,
    outfit: pick(rand, LOBBY_OUTFITS),
    outfit_color: rand() < 0.25 ? null : pick(rand, LOBBY_COLORS),
    hat: mostly(rand, LOBBY_HATS, 0.75),
    glasses: mostly(rand, LOBBY_GLASSES, 0.7),
    extra: mostly(rand, LOBBY_EXTRAS, 0.65),
    pet: mostly(rand, LOBBY_PETS, 0.85),
    aura: mostly(rand, LOBBY_AURAS, 0.85),
    skin: drawn ? pick(rand, LOBBY_SKINS) : null,
    hair: drawn ? mostly(rand, LOBBY_HAIR_STYLES, 0.1) : "none",
    hair_color: pick(rand, LOBBY_HAIR_COLORS),
    eyes: pick(rand, LOBBY_EYES),
    brows: pick(rand, LOBBY_BROWS),
    nose: pick(rand, LOBBY_NOSES),
    mouth: pick(rand, LOBBY_MOUTHS),
    cheeks: pick(rand, LOBBY_CHEEKS),
    beard: drawn ? mostly(rand, LOBBY_BEARDS, 0.8) : "none",
    pants: real(rand, LOBBY_PANTS),
    pants_color: rand() < 0.4 ? null : pick(rand, LOBBY_COLORS),
    shoes: real(rand, LOBBY_SHOES),
    shoes_color: rand() < 0.4 ? null : pick(rand, LOBBY_COLORS),
  };
}

/** The look a person has until they pick their own: random, but the same every time for the same `sub`. Never the photo. */
export const lookFor = (sub: string): LobbyAvatar => randomLook(seededRandom(`plaza-look:${sub}`), false);
