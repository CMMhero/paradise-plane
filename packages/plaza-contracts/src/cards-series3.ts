// Paradise TCG, Series 3 "Exotic Service": the two tiers above mythic. The cards file under the
// Series 1 collections, so there are no new collections and no new pack categories. Ids and numbers
// never change once shipped: new cards go at the end or into a later series.
// Only types come from ./cards.ts (erased at runtime), so there is no import cycle.
import type { CardDef, CollectionId, Rarity } from "./cards.ts";

type MoveSrc = readonly [icon: string, name: string, text: string, value: number];
type Row = readonly [
  model: string,
  mat: string,
  col: CollectionId,
  name: string,
  rarity: Extract<Rarity, "exotic" | "class2500">,
  badge: string,
  stat: readonly [label: string, value: string],
  typeLine: string,
  moves: readonly [MoveSrc, MoveSrc],
  flavor: string,
];

const ROWS: readonly Row[] = [
  [
    "wn",
    "hastelloy",
    "flanges",
    "WN Flange Hastelloy",
    "exotic",
    "C-276",
    ["CLASS", "1500#"],
    "Flanges · Weld neck · ASTM B564 · nickel alloy",
    [
      ["◎", "Acid Proof", "Shrugs off what eats stainless for lunch", 480],
      ["▲", "Long Lead", "Arrives after the project has a new name", 240],
    ],
    "Twenty-six weeks from the mill and worth none of the reminders.",
  ],
  [
    "ball",
    "tantalum",
    "valves",
    "Ball Valve Tantalum",
    "exotic",
    "TANTALUM",
    ["CLASS", "600#"],
    "Valves · Lined ball valve · hot acid service",
    [
      ["◎", "Inert", "Nothing sticks, not even blame", 480],
      ["■", "Quarter Turn", "Shuts off with one tired wrist", 240],
    ],
    "Priced per gram, installed by someone holding their breath.",
  ],
  [
    "gate",
    "hastelloy",
    "valves",
    "Gate Valve Hastelloy",
    "exotic",
    "C-22",
    ["CLASS", "900#"],
    "Valves · Wedge gate · API 600 · nickel alloy",
    [
      ["■", "Isolate", "Ends the argument upstream", 480],
      ["▲", "Rising Stem", "Shows everyone exactly how open it is", 240],
    ],
    "The quote had a typo. It did not.",
  ],
  [
    "elbow90",
    "zirconium",
    "fittings",
    "Elbow 90° LR Zirconium",
    "exotic",
    "ZR 702",
    ["SCH", "80S"],
    "Fittings · Butt weld · ASTM B658",
    [
      ["◎", "Sharp Turn", "Changes direction without changing character", 480],
      ["▲", "Purge Weld", "One breath of air and it is scrap", 240],
    ],
    "Welded in a tent full of argon by the calmest person on site.",
  ],
  [
    "tee",
    "hastelloy",
    "fittings",
    "Tee Hastelloy",
    "exotic",
    "C-276",
    ["SCH", "40S"],
    "Fittings · Butt weld · ASTM B366",
    [
      ["■", "Split Flow", "Gives each branch the same bad news", 480],
      ["◎", "No Pitting", "Sits in chlorides and looks bored", 240],
    ],
    "Three ends, three certificates, one very nervous storeman.",
  ],
  [
    "stud",
    "hastelloy",
    "sealing",
    "Stud Bolt C-276",
    "exotic",
    "C-276",
    ["SIZE", "7/8 in"],
    "Sealing & Bolting · Stud with two heavy hex nuts",
    [
      ["◎", "Hold Fast", "Keeps the joint shut through the weekend", 480],
      ["▲", "Galled", "Never comes off again. Ever", 240],
    ],
    "Counted out one by one, and counted back in.",
  ],
  [
    "pipe",
    "tantalum",
    "pipe",
    "Line Pipe Tantalum",
    "exotic",
    "TANTALUM",
    ["SCH", "10S"],
    "Pipe & OCTG · Seamless tube · ASTM B521",
    [
      ["■", "Contain", "Carries what nothing else will", 480],
      ["▲", "Handle Gently", "Lifted with slings, gloves and prayers", 240],
    ],
    "The whole six metres has its own insurance.",
  ],
  [
    "forgering",
    "zirconium",
    "plate",
    "Forged Ring Zirconium",
    "exotic",
    "ZR 705",
    ["OD", "600mm"],
    "Plate & Bar · Rolled forged ring · ASTM B493",
    [
      ["◎", "Seamless", "Has no weak point to complain about", 480],
      ["■", "Heavy Lift", "Needs the crane and a meeting about the crane", 240],
    ],
    "Forged once. Photographed forty times.",
  ],
  [
    "wnrtj",
    "forged",
    "flanges",
    "RTJ Flange 2500#",
    "class2500",
    "F22 FORGED",
    ["CLASS", "2500#"],
    "Flanges · Weld neck RTJ · ASME B16.5 top rating",
    [
      ["■", "Full Rating", "Holds everything the code can ask", 750],
      ["▲", "Ring Seal", "Metal on metal, no second chances", 375],
    ],
    "Top of the pressure chart, and it knows it.",
  ],
  [
    "gate",
    "forged",
    "valves",
    "Pressure Seal Gate 2500#",
    "class2500",
    "F91 FORGED",
    ["CLASS", "2500#"],
    "Valves · Pressure seal gate · steam service",
    [
      ["■", "Self Seal", "The harder you push, the tighter it shuts", 750],
      ["◎", "Handwheel", "Takes two people and a long bar", 375],
    ],
    "Weighs more than the car that came to inspect it.",
  ],
  [
    "ball",
    "forged",
    "valves",
    "Trunnion Ball 2500#",
    "class2500",
    "F51 FORGED",
    ["CLASS", "2500#"],
    "Valves · Trunnion ball · API 6D · double block",
    [
      ["■", "Block and Bleed", "Proves it is shut, then proves it again", 750],
      ["▲", "Fire Safe", "Still closed after everyone has left", 375],
    ],
    "Passed hydrotest at a pressure nobody wanted to stand near.",
  ],
  [
    "rtj",
    "forged",
    "sealing",
    "Ring Gasket BX 2500#",
    "class2500",
    "825 FORGED",
    ["RING", "BX-156"],
    "Sealing & Bolting · Octagonal ring joint · API 6A",
    [
      ["◎", "One Use", "Crushes once, seals for decades", 750],
      ["■", "Groove Fit", "Accepts no scratch and no excuses", 375],
    ],
    "Small, round, and the reason the whole line holds.",
  ],
  [
    "blindrtj",
    "forged",
    "flanges",
    "Blind Flange 2500#",
    "class2500",
    "F316 FORGED",
    ["CLASS", "2500#"],
    "Flanges · Blind RTJ · ASME B16.5 top rating",
    [
      ["■", "Full Stop", "Nothing gets past. Nothing", 750],
      ["▲", "Dead Weight", "Stays exactly where the crane left it", 375],
    ],
    "The last word at the end of the highest pressure line.",
  ],
];

const pad = (n: number, w = 3) => String(n).padStart(w, "0");

function build(): { cards: CardDef[]; specs: Record<string, { model: string; mat: string }> } {
  const specs: Record<string, { model: string; mat: string }> = {};
  const cards = ROWS.map(([model, mat, collection, name, rarity, badge, stat, typeLine, moves, flavor], i): CardDef => {
    const art = `${model}-${mat}.webp`;
    specs[art] = { model, mat };
    const [a, b] = moves.map(([icon, move, text, value]) => ({ icon, name: move, text, value }));
    return {
      id: `S3-${pad(i + 1)}`,
      no: i + 1,
      collection,
      name,
      rarity,
      material: badge,
      stat: { label: stat[0], value: stat[1] },
      typeLine,
      moves: [a!, b!],
      flavor,
      art,
    };
  });
  return { cards, specs };
}

const built = build();
export const SERIES_3: readonly CardDef[] = built.cards;
export const ART_SPECS_3: Readonly<Record<string, { model: string; mat: string }>> = built.specs;
