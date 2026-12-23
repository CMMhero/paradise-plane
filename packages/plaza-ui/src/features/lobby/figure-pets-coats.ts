import type { LobbyPet, LobbyPetCoat } from "@plaza/contracts";
import { lighten, shade } from "./figure-kit";

/** The colours a companion is drawn in. `accent` is the species' second colour: a beak, a mane, gills. */
export type Coat = { body: string; belly: string; dark: string; accent: string; stars: boolean };
type Named = readonly [name: string, body: string, belly: string, dark: string, accent: string];
type Species = Exclude<LobbyPet, "none">;

/** Each species' own four coats, in the order of `LOBBY_PET_COATS`: natural first. */
const COATS: Record<Species, readonly [Named, Named, Named, Named]> = {
  cat: [
    ["Ginger", "#ef9a45", "#fbe0b8", "#c4691f", "#f2a3b3"],
    ["Tuxedo", "#33313d", "#fbfaf6", "#1f1d26", "#f2a3b3"],
    ["Grey tabby", "#a3acb8", "#eef1f5", "#6d7786", "#f2a3b3"],
    ["Siamese", "#f1e2cb", "#fffaf0", "#6b4b3a", "#8fc7ef"],
  ],
  dog: [
    ["Brown", "#b98049", "#f0d6ad", "#7a4a24", "#e8606f"],
    ["Golden", "#eebb62", "#fff1d2", "#c98a2e", "#e8606f"],
    ["Black", "#3b3842", "#cfa06c", "#24222a", "#e8606f"],
    ["Dalmatian", "#fbfaf6", "#ffffff", "#33313d", "#e8606f"],
  ],
  duck: [
    ["Yellow", "#fbd84a", "#fff0a8", "#e0ad1c", "#f58b2a"],
    ["White", "#fbfaf6", "#ffffff", "#d5dae3", "#f58b2a"],
    ["Mallard", "#a58a6c", "#e6d8c4", "#2f8a5b", "#f2b72e"],
    ["Blue", "#8fbfe0", "#e2f2fb", "#5b8fb8", "#f58b2a"],
  ],
  bot: [
    ["Steel", "#aeb8c4", "#d5dce5", "#66717f", "#3ad2f5"],
    ["Orange", "#ff9147", "#ffd2ab", "#b8541a", "#fff27a"],
    ["White", "#f4f6fa", "#ffffff", "#8a93a3", "#7cf2a8"],
    ["Black", "#3a3f4c", "#5a6172", "#1f2430", "#ff5d6c"],
  ],
  rabbit: [
    ["White", "#f7f3ec", "#ffffff", "#d3c9ba", "#f2a3b3"],
    ["Brown", "#b98a62", "#f3e2cd", "#87603d", "#f2a3b3"],
    ["Grey", "#a9b0bb", "#eff2f6", "#767f8d", "#f2a3b3"],
    ["Black", "#3b3842", "#b9b3c4", "#24222a", "#f2a3b3"],
  ],
  fox: [
    ["Red", "#ee7a2e", "#fdf3e2", "#47291a", "#f2a3b3"],
    ["Arctic", "#eef3f8", "#ffffff", "#9fb0c4", "#f2a3b3"],
    ["Silver", "#6c7482", "#e3e7ee", "#2b2f3a", "#f2a3b3"],
    ["Fennec", "#f2cf9a", "#fffaf0", "#b98a52", "#f2a3b3"],
  ],
  penguin: [
    ["Classic", "#2d3546", "#fbfaf6", "#171c28", "#ffa02e"],
    ["Emperor", "#25303f", "#fdf6df", "#141a24", "#ffc93c"],
    ["Fairy blue", "#5d8fc4", "#fbfaf6", "#3a6596", "#f7a1b3"],
    ["Chocolate", "#7a5742", "#fbf1e2", "#513627", "#ffa02e"],
  ],
  slime: [
    ["Green", "#6dd07a", "#b9f0b8", "#3a9a52", "#2e6e3a"],
    ["Blue", "#5fb6f2", "#c1e6fd", "#2f7fc0", "#1f5b8f"],
    ["Pink", "#ff95bd", "#ffd6e6", "#d65a8a", "#a33a66"],
    ["Honey", "#ffc34a", "#ffe9ae", "#d98e1a", "#9a5f0c"],
  ],
  frog: [
    ["Green", "#74c152", "#eaf5b4", "#478f2f", "#f58ca3"],
    ["Tomato", "#ee6a4a", "#ffe0c2", "#b53f28", "#ffb199"],
    ["Blue dart", "#3d86e0", "#bfe0ff", "#1f3f8f", "#1c2140"],
    ["Honey", "#e6b84a", "#fff2c6", "#ad7f1c", "#f58ca3"],
  ],
  turtle: [
    ["Olive", "#9ace74", "#e4f2c4", "#9b6632", "#d9ad5a"],
    ["Sea", "#6cc4b4", "#d9f4ec", "#2f7f86", "#9be0cf"],
    ["Sand", "#e6cf9a", "#fbf1d6", "#8a7a52", "#d6bd84"],
    ["Ruby", "#8fb870", "#e4f2c4", "#a83c3c", "#e88a6a"],
  ],
  owl: [
    ["Brown", "#9c7048", "#f3e0bb", "#6d4a2c", "#ffc22e"],
    ["Snowy", "#f7f5f0", "#ffffff", "#b9b4ab", "#ffc22e"],
    ["Barn", "#e0a964", "#fff6e6", "#a8733a", "#33313d"],
    ["Night", "#4b4f78", "#c9cbea", "#30335a", "#ffd86b"],
  ],
  ghost: [
    ["Pale", "#eaf0ff", "#ffffff", "#b4c0e8", "#f7a9c0"],
    ["Mint", "#d2f7e6", "#f4fffa", "#8fd3b6", "#f7a9c0"],
    ["Peach", "#ffe0d0", "#fff6f0", "#edab8e", "#f58ca3"],
    ["Lilac", "#e2d6ff", "#f7f2ff", "#b09be6", "#f7a9c0"],
  ],
  dragon: [
    ["Red", "#e2574a", "#ffdca0", "#a83246", "#ffc53a"],
    ["Jade", "#3fb48a", "#e2f6c4", "#1f7a66", "#ffd166"],
    ["Frost", "#7fc0ee", "#eaf7ff", "#3f7fc0", "#ffffff"],
    ["Shadow", "#4c4666", "#cbbdf0", "#2d2942", "#c58bff"],
  ],
  snail: [
    ["Coral", "#e2cdb0", "#f5e8d4", "#e07f5e", "#fbd0b0"],
    ["Blue shell", "#d9d2c4", "#f2eee4", "#4f8fcf", "#bfe0f7"],
    ["Mint shell", "#e8d8bc", "#f8efdc", "#4fb58c", "#c9f0dc"],
    ["Candy shell", "#f1d3c8", "#fbeae2", "#d6568f", "#ffd0e4"],
  ],
  chick: [
    ["Yellow", "#ffe05a", "#fff3b0", "#eab92a", "#f58b2a"],
    ["Brown", "#c8945a", "#f2dcb8", "#8f6233", "#f2a53a"],
    ["Black", "#4a4650", "#d9d3c8", "#2f2c36", "#f2a53a"],
    ["Pink", "#ffb3cb", "#ffe2ec", "#e07a9e", "#f58b2a"],
  ],
  hamster: [
    ["Golden", "#eeae66", "#fdf1df", "#bd7a37", "#f2a3b3"],
    ["Cream", "#f8e6c6", "#fffaf0", "#d6b987", "#f2a3b3"],
    ["Grey", "#aab0ba", "#f4f6f9", "#7a828f", "#f2a3b3"],
    ["Cocoa", "#8c6246", "#f0dcc4", "#5f3f2b", "#f2a3b3"],
  ],
  hedgehog: [
    ["Brown", "#ecd6b4", "#fbf0dd", "#84603f", "#f2a3b3"],
    ["Snow", "#f7e8d6", "#fffaf2", "#cfc4b6", "#f2a3b3"],
    ["Dark", "#dcbf9a", "#f3e2c8", "#433c42", "#f2a3b3"],
    ["Rose", "#fbe0d2", "#fff5ee", "#c8708a", "#f58ca3"],
  ],
  capybara: [
    ["Brown", "#ad7a4e", "#cf9f72", "#7a5231", "#ff8a24"],
    ["Honey", "#d0a062", "#eac694", "#97703a", "#ff8a24"],
    ["Dark", "#7a5a44", "#a07d63", "#523a2b", "#ff8a24"],
    ["Red", "#bb6a45", "#dd9a72", "#83432a", "#8fc93a"],
  ],
  axolotl: [
    ["Pink", "#ffb0cc", "#ffe0ec", "#ea7fa6", "#f0487f"],
    ["Wild", "#7d7a5c", "#b9b590", "#565339", "#a0553f"],
    ["Golden", "#ffd46a", "#fff0c0", "#dba72c", "#ff8f5a"],
    ["Blue", "#8fb4e8", "#d9e8fb", "#5a80bd", "#5a4fd0"],
  ],
  jellyfish: [
    ["Lilac", "#dccffd", "#f4eeff", "#a48be8", "#b79cf5"],
    ["Aqua", "#b8f0f2", "#e8fdfd", "#5fc4cc", "#7adfe4"],
    ["Rose", "#ffc6da", "#ffecf3", "#e587a8", "#ff9fc0"],
    ["Amber", "#ffd9a0", "#fff3dd", "#e2a24c", "#ffbf6a"],
  ],
  phoenix: [
    ["Fire", "#f4552f", "#ffc65a", "#c4302f", "#ffd84a"],
    ["Blue flame", "#3f8ff0", "#a8e4ff", "#2557b8", "#d2f6ff"],
    ["Violet", "#9a56e0", "#efb8ff", "#6431a8", "#ffd0f4"],
    ["Emerald", "#26b07a", "#c4f7b8", "#157a5c", "#f2ff9a"],
  ],
  corgi: [
    ["Red", "#eda04e", "#fffaf0", "#c4742a", "#f2a3b3"],
    ["Tricolour", "#3d3a44", "#fbfaf6", "#25232b", "#d98a45"],
    ["Sable", "#c27a42", "#fff1dc", "#6e4327", "#f2a3b3"],
    ["Fawn", "#f4cf95", "#fffaf0", "#cd9c58", "#f2a3b3"],
  ],
  lamb: [
    ["White", "#fbf8f1", "#ffffff", "#4b4450", "#f2a3b3"],
    ["Cream", "#f7e6c4", "#fff6e2", "#a57a52", "#f2a3b3"],
    ["Black", "#4a4650", "#6a6472", "#e8d5bd", "#f2a3b3"],
    ["Strawberry", "#ffc6d6", "#ffe6ee", "#8f4f62", "#f58ca3"],
  ],
  raccoon: [
    ["Grey", "#98a1ae", "#eff2f6", "#3a3f4b", "#f2a3b3"],
    ["Brown", "#a98a6a", "#f3e6d4", "#4f3b2c", "#f2a3b3"],
    ["Blonde", "#e6cc9e", "#fffaf0", "#9b7a4c", "#f2a3b3"],
    ["Dark", "#5f6472", "#d4d9e2", "#23262f", "#f2a3b3"],
  ],
  "red-panda": [
    ["Russet", "#cf5f30", "#fff4e4", "#47251a", "#f4b07a"],
    ["Copper", "#e58a3c", "#fff6e8", "#6b3519", "#ffd09a"],
    ["Plum", "#9d4a5c", "#fbeaea", "#3d1c2a", "#e2a0a8"],
    ["Snow", "#eee3d6", "#ffffff", "#7a5a48", "#f0c8a0"],
  ],
  panda: [
    ["Classic", "#fbfaf6", "#ffffff", "#2b2932", "#f2a3b3"],
    ["Brown", "#fbf2e2", "#ffffff", "#7a5238", "#f2a3b3"],
    ["Indigo", "#f4f4fc", "#ffffff", "#3a4390", "#f2a3b3"],
    ["Rose", "#fff6f6", "#ffffff", "#b84e70", "#f58ca3"],
  ],
  otter: [
    ["Brown", "#96694a", "#ecd5b8", "#694530", "#7fc4e8"],
    ["River", "#6f5a4e", "#d9cabb", "#493a32", "#7fc4e8"],
    ["Cream", "#dcc3a0", "#fbf3e4", "#a98a62", "#7fc4e8"],
    ["Slate", "#6d7a8c", "#dbe3ec", "#465161", "#7fc4e8"],
  ],
  bee: [
    ["Honey", "#ffc93c", "#fff0b8", "#33291f", "#e8f6ff"],
    ["Bumble", "#f2a02e", "#fff6e0", "#231f1c", "#e8f6ff"],
    ["Berry", "#f7a1c4", "#ffe4ef", "#5a2745", "#fbeaff"],
    ["Sky", "#8fd0f5", "#e6f7ff", "#24405f", "#ffffff"],
  ],
  komodo: [
    ["Earth", "#8a8a5e", "#d6cfa0", "#5c5b3c", "#f2607a"],
    ["Sand", "#cfae72", "#f2e2ba", "#93763f", "#f2607a"],
    ["Slate", "#6f7f86", "#c7d3d6", "#48565c", "#f2607a"],
    ["Jungle", "#5f9e5a", "#d8eab0", "#3a6b3a", "#f2607a"],
  ],
  forklift: [
    ["Yellow", "#ffc12e", "#ffe08a", "#2f333d", "#e2574a"],
    ["Orange", "#ff7f32", "#ffb98a", "#2f333d", "#3a86ff"],
    ["Blue", "#3f7fdc", "#9cc2f5", "#262b36", "#ffc12e"],
    ["Green", "#3fae6a", "#a4e0ba", "#26322c", "#ffc12e"],
  ],
  "paradise-bird": [
    ["Lesser", "#9a4a2e", "#ffd447", "#5f2a1c", "#2fae78"],
    ["Red", "#c0392f", "#ff8a6a", "#7a1f22", "#ffd447"],
    ["Blue", "#2a6fc8", "#8fd0ff", "#173f7f", "#f7f7ff"],
    ["King", "#d4371f", "#fff3e4", "#8c1c18", "#3aa0e0"],
  ],
};

const COAT_AT: Partial<Record<LobbyPetCoat, 0 | 1 | 2 | 3>> = { natural: 0, second: 1, third: 2, fourth: 3 };

/** What a coat is called on this species. */
export function coatName(pet: Species, coat: LobbyPetCoat): string {
  const at = COAT_AT[coat];
  return at === undefined ? (coat === "candy" ? "Candyfloss" : "Galaxy") : COATS[pet][at][0];
}

const cache = new Map<string, Coat>();

/** The colours of `pet` in `coat`, with `tint` (a #rrggbb) dyeing the coat if set. Cached: a frame allocates nothing. */
export function coatOf(pet: Species, coat: LobbyPetCoat, tint: string | null): Coat {
  // Untinted natural coats are nearly every pet, so their key is the plain name.
  const key = tint === null && coat === "natural" ? pet : `${pet}|${coat}|${tint ?? ""}`;
  let out = cache.get(key);
  if (out) return out;
  const [, body, belly, dark, accent] = COATS[pet][COAT_AT[coat] ?? 0];
  out = { body, belly, dark, accent, stars: false };
  if (coat === "candy") out = { body: "#ffb7dc", belly: "#fff2fb", dark: "#a48cf0", accent: "#6fdfe6", stars: false };
  if (coat === "galaxy") out = { body: "#47379c", belly: "#9a7cf0", dark: "#251c5e", accent: "#ffd76a", stars: true };
  if (tint !== null) out = { ...out, body: tint, belly: lighten(tint, 0.66), dark: shade(tint, -0.24) };
  if (cache.size > 400) cache.clear();
  cache.set(key, out);
  return out;
}

/** The colours shown on a coat's chip in the customiser. */
export const coatSwatch = (pet: Species, coat: LobbyPetCoat): readonly [string, string, string] => {
  const c = coatOf(pet, coat, null);
  return [c.body, c.belly, c.dark];
};
