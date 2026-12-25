// Paradise TCG, Series 8 "Known by Shape": phones, foldables and mice drawn after real ones you can tell apart by their
// outline alone. The model designation may be on the card, a maker's name or sign never is (docs/cards.md).
// Texts are for the product team to read before a release (docs/cards.md).
// Ids and numbers never change once shipped: new cards go at the end or into a later series.
// Only types come from ./cards.ts (erased at runtime), so there is no import cycle.
import type { CardDef, CardMove, CollectionId, Rarity } from "./cards.ts";

type MoveSrc = readonly [icon: string, name: string, text: string, base: number];
/** [art material, card name, grade badge, stat value, rarity, flavor]. */
type Row = readonly [mat: string, name: string, badge: string, stat: string, rarity: Rarity, flavor: string];
type Fam = {
  col: CollectionId;
  model: string;
  type: string;
  label: string;
  moves: readonly [MoveSrc, MoveSrc];
  rows: readonly Row[];
};

const VALUE_MULT: Record<Rarity, number> = {
  common: 1,
  uncommon: 2,
  rare: 2.5,
  epic: 3.5,
  legendary: 6,
  mythic: 10,
  exotic: 16,
  class2500: 25,
};

const FAMILIES: readonly Fam[] = [
  {
    col: "gadgets",
    model: "s4-phone",
    type: "Gadgets & Power · Smartphone · 5G",
    label: "SCREEN",
    moves: [
      ["◎", "Do Not Disturb", "Works on everyone except the boss", 30],
      ["▲", "Zoom In", "Reads the drawing number from the gate", 15],
    ],
    rows: [
      [
        "fifteen",
        "Smartphone 15",
        "ALUMINUM",
        "6.1in",
        "common",
        "Two cameras set corner to corner. The port finally fits everyone's cable.",
      ],
      [
        "s26",
        "S26 Smartphone",
        "ALUMINUM",
        "6.3in",
        "common",
        "Three lenses in one tidy column. 167 grams, or 300 with the case Mom bought.",
      ],
      [
        "ultra26",
        "S26 Ultra Smartphone",
        "ALUMINUM",
        "6.9in",
        "uncommon",
        "The pen lives inside the phone. Everyone clicks it, nobody writes with it.",
      ],
      [
        "max18",
        "Smartphone 18 Pro Max",
        "ALUMINUM",
        "6.9in",
        "rare",
        "The cameras got their own shelf, from one edge to the other. So did the price.",
      ],
    ],
  },
  {
    col: "gadgets",
    model: "s4-fold",
    type: "Gadgets & Power · Foldable phone · OLED",
    label: "OPEN",
    moves: [
      ["■", "Half Open", "Stands up by itself for the video call", 30],
      ["◎", "Show the Hinge", "Opens it again for whoever just walked in", 15],
    ],
    rows: [
      [
        "flip8",
        "Z Flip 8",
        "FLEX OLED",
        "6.9in",
        "uncommon",
        "Folds to the size of a coaster. Please do not test that with coffee.",
      ],
      [
        "fold8",
        "Z Fold 8",
        "FLEX OLED",
        "7.6in",
        "uncommon",
        "Short and wide shut, a small tablet open. The whole drawing fits, sideways.",
      ],
      [
        "ultra8",
        "Z Fold 8 Ultra",
        "FLEX OLED",
        "8.0in",
        "rare",
        "4.1 mm thin when open. Thinner than the gasket and a lot dearer.",
      ],
      [
        "duo",
        "Duo Foldable",
        "FLEX OLED",
        "7.6in",
        "epic",
        "The shape of a passport, and just as bad to leave in a taxi.",
      ],
    ],
  },
  {
    col: "deskgear",
    model: "s2-mouse",
    type: "Desk Gear · Wireless mouse",
    label: "WEIGHT",
    moves: [
      ["◎", "Precise Click", "Hits the small x on the first try", 30],
      ["■", "Long Scroll", "Reaches row 40,000 and forgets why", 15],
    ],
    rows: [
      [
        "pink",
        "G Pro X Mouse",
        "MATTE ABS",
        "60 g",
        "common",
        "Made for winning matches. Here it drags cells, extremely fast.",
      ],
      [
        "pale",
        "MX Master 4",
        "SOFT GRIP",
        "150 g",
        "common",
        "Two wheels, a thumb rest that buzzes, and a sheet with 90 columns to use them on.",
      ],
    ],
  },
];

const pad = (n: number) => String(n).padStart(3, "0");

function build(): { cards: CardDef[]; specs: Record<string, { model: string; mat: string }> } {
  const specs: Record<string, { model: string; mat: string }> = {};
  const cards: CardDef[] = [];
  for (const fam of FAMILIES) {
    for (const [mat, name, material, stat, rarity, flavor] of fam.rows) {
      const no = cards.length + 1;
      const move = ([icon, move, text, base]: MoveSrc): CardMove => ({
        icon,
        name: move,
        text,
        value: Math.round((base * VALUE_MULT[rarity]) / 5) * 5,
      });
      const art = `${fam.model}-${mat}.webp`;
      specs[art] = { model: fam.model, mat };
      cards.push({
        id: `S8-${pad(no)}`,
        no,
        collection: fam.col,
        name,
        rarity,
        material,
        stat: { label: fam.label, value: stat },
        typeLine: fam.type,
        moves: [move(fam.moves[0]), move(fam.moves[1])],
        flavor,
        art,
      });
    }
  }
  return { cards, specs };
}

const built = build();
export const SERIES_8: readonly CardDef[] = built.cards;
export const ART_SPECS_8: Readonly<Record<string, { model: string; mat: string }>> = built.specs;
