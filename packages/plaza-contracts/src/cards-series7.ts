// Paradise TCG, Series 7 "Shop & Spares": the goods in stock that had no card yet. Valve spares, workshop tools,
// small fasteners, and the fittings, covers and sections between them.
// Texts are for the product team to read before a release (docs/cards.md).
// Ids and numbers never change once shipped: new cards go at the end or into a later series.
// Only types come from ./cards.ts (erased at runtime), so there is no import cycle.
import type { CardDef, CardMove, CollectionId, Rarity } from "./cards.ts";

/** The collection Series 7 adds; the rest of its cards file under the older ones. */
export const SERIES_7_COLLECTIONS = [{ id: "spares", name: "Shop & Spares" }] as const;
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
  // ---------------------------------------------------------------- fittings
  {
    col: "fittings",
    model: "s7-boss",
    type: "Fittings · Threaded · Class 3000",
    label: "NPT",
    moves: [
      ["◎", "Weld and Tap", "Turns a bare pipe wall into a port", 20],
      ["▲", "Deep Thread", "Room for the whole gauge nipple", 15],
    ],
    rows: [
      [
        "cs",
        "Threaded Boss",
        "A105N",
        '1/2"',
        "common",
        "A thick collar you weld on. Then the pipe has somewhere to put a gauge.",
      ],
      [
        "ss",
        "Threaded Boss 316L",
        "A182 F316L",
        '1/2"',
        "uncommon",
        "Same collar, no rust. Weld it with a 316L rod, not with whatever is open.",
      ],
    ],
  },
  {
    col: "fittings",
    model: "s7-sqplug",
    type: "Fittings · Threaded · ASME B16.11",
    label: "NPT",
    moves: [
      ["◎", "Four Flats", "An open spanner always finds a side", 20],
      ["▲", "Taper Seal", "The threads wedge tight as it turns", 15],
    ],
    rows: [
      [
        "cs",
        "Square Head Plug",
        "A105N",
        '3/4"',
        "common",
        "Closes a threaded hole. The square is so you can open it again one day.",
      ],
      [
        "ss",
        "Square Head Plug 316L",
        "A182 F316L",
        '3/4"',
        "uncommon",
        "Grease the thread first. Stainless on stainless likes to stay together.",
      ],
    ],
  },
  {
    col: "fittings",
    model: "s7-redcoupling",
    type: "Fittings · Threaded · Class 3000",
    label: "SIZE",
    moves: [
      ["◎", "Two Sizes", "Big thread one end, small the other", 20],
      ["▲", "Straight Through", "Fewer joints than a bushing and a nipple", 15],
    ],
    rows: [
      [
        "cs",
        "Reducing Coupling",
        "A105N",
        '3/4" x 1/2"',
        "common",
        "Introduces a big pipe to a small one and holds them both to it.",
      ],
      [
        "ss",
        "Reducing Coupling 316L",
        "A182 F316L",
        '3/4" x 1/2"',
        "uncommon",
        "The large size is always written first. So is the more expensive end.",
      ],
      [
        "ecc",
        "Eccentric Reducing Coupling",
        "A105N",
        '1" x 1/2"',
        "rare",
        "Flat along one side, so a level line drains instead of keeping a puddle.",
      ],
    ],
  },
  {
    col: "fittings",
    model: "s7-barredtee",
    type: "Fittings · Butt weld · For pigged lines",
    label: "SCH",
    moves: [
      ["◎", "Mind the Gap", "Bars keep the pig out of the branch", 25],
      ["▲", "Smooth Run", "Flush bars, so the scraper glides past", 15],
    ],
    rows: [
      [
        "cs",
        "Barred Tee",
        "A234 WPB",
        "40",
        "rare",
        "The bars are not for keeping people in. They stop a cleaning pig turning left.",
      ],
    ],
  },
  // ---------------------------------------------------------------- flanges
  {
    col: "flanges",
    model: "s7-closure",
    type: "Closure · Pig launchers and filters",
    label: "SIZE",
    moves: [
      ["◎", "Quarter Turn", "Open without undoing a single bolt", 30],
      ["▲", "Bleed First", "The warning screw must come out first", 20],
    ],
    rows: [
      [
        "red",
        "Quarter-Turn Closure",
        "A105",
        '12"',
        "epic",
        "A big door for a pressure vessel. It will not open until the pressure is gone.",
      ],
    ],
  },
  {
    col: "flanges",
    model: "s7-flangeprotector",
    type: "Protection · Plastic flange cover",
    label: "FITS",
    moves: [
      ["◎", "Clean Face", "Keeps grit off the gasket surface", 10],
      ["▲", "Push In", "Pegs hold in the bolt holes, no tools", 10],
    ],
    rows: [
      [
        "blue",
        "Flange Protector Blue",
        "LDPE",
        '6" 150#',
        "common",
        "Take it off before you bolt up. It has happened. More than once.",
      ],
      [
        "yellow",
        "Flange Protector Yellow",
        "LDPE",
        '6" 150#',
        "common",
        "One scratch across a gasket face is a leak. This is what stands in the way.",
      ],
    ],
  },
  // ---------------------------------------------------------------- valves
  {
    col: "valves",
    model: "s7-manifold",
    type: "Valve · Instrument manifold",
    label: "BAR",
    moves: [
      ["◎", "Isolate", "Two blue valves cut off the process", 25],
      ["▲", "Equalize", "The red one makes both sides the same", 20],
    ],
    rows: [
      [
        "ss",
        "Three-Valve Manifold",
        "316",
        "420",
        "rare",
        "Lets you take a pressure transmitter out while the line keeps running.",
      ],
    ],
  },
  // ---------------------------------------------------------------- spares
  {
    col: "spares",
    model: "s7-stem",
    type: "Valve spare · Gate and globe",
    label: "TRIM",
    moves: [
      ["◎", "T Head", "Slides into the slot of the wedge", 15],
      ["▲", "Back Seat", "Shoulder seals when fully open", 15],
    ],
    rows: [
      [
        "cr13",
        "Valve Stem 13Cr",
        "AISI 410",
        "1",
        "common",
        "Turns a spin of the handwheel into a straight pull. Keep the thread greased.",
      ],
      [
        "ss",
        "Valve Stem 316",
        "AISI 316",
        "10",
        "uncommon",
        "The polished part runs through the packing. A scratch there is a leak later.",
      ],
    ],
  },
  {
    col: "spares",
    model: "s7-seatring",
    type: "Valve spare · Gate and globe",
    label: "SEAT",
    moves: [
      ["◎", "Hard Face", "A welded layer much harder than steel", 20],
      ["▲", "Two Lugs", "For the spanner that screws it home", 10],
    ],
    rows: [
      [
        "hf",
        "Valve Seat Ring",
        "13CR + HF",
        "Hard faced",
        "uncommon",
        "The wedge closes on this ring thousands of times. The hard face does not mind.",
      ],
    ],
  },
  {
    col: "spares",
    model: "s7-bonnet",
    type: "Valve spare · Raw casting",
    label: "GRADE",
    moves: [
      ["◎", "Sand Skin", "Straight from the mold, not yet cut", 10],
      ["▲", "Riser Mark", "Where the extra metal was cut off", 10],
    ],
    rows: [
      [
        "wcb",
        "Rough Bonnet Casting",
        "A216 WCB",
        "WCB",
        "common",
        "The top half of a valve before the machine shop has had a word with it.",
      ],
    ],
  },
  {
    col: "spares",
    model: "s7-yoke",
    type: "Valve spare · Bolted yoke",
    label: "NUT",
    moves: [
      ["◎", "Bronze Nut", "Steel stem on bronze, so it never seizes", 20],
      ["▲", "Open View", "You can see how far the stem is out", 15],
    ],
    rows: [
      [
        "blue",
        "Valve Yoke",
        "A216 WCB",
        "Bronze",
        "uncommon",
        "Holds the handwheel above the packing, so you can reach the gland bolts.",
      ],
    ],
  },
  {
    col: "spares",
    model: "s7-gland",
    type: "Valve spare · Stuffing box",
    label: "PARTS",
    moves: [
      ["◎", "Even Pull", "Tighten both nuts a little at a time", 15],
      ["▲", "Follower", "The bushing pushes the packing down", 10],
    ],
    rows: [
      [
        "ss",
        "Gland & Gland Flange",
        "316 / A105",
        "4 pcs",
        "common",
        "A dripping stem? A quarter turn on both nuts, then look again.",
      ],
    ],
  },
  {
    col: "spares",
    model: "s7-handwheel",
    type: "Valve spare · Handwheel",
    label: "SPOKES",
    moves: [
      ["◎", "Clockwise", "Closes, on nearly every valve there is", 10],
      ["▲", "Dished Spokes", "Room for your knuckles, mostly", 10],
    ],
    rows: [
      [
        "red",
        "Handwheel Red",
        "DUCTILE IRON",
        "5",
        "common",
        "Turn it by hand. If it needs a pipe on the rim, something else is wrong.",
      ],
      [
        "blue",
        "Handwheel Blue",
        "DUCTILE IRON",
        "5",
        "common",
        "Same wheel, different color. Two technicians still argue about which is faster.",
      ],
      [
        "gilded-red",
        "Golden Handwheel",
        "24K LOOK",
        "5",
        "legendary",
        "Opens nothing in particular. Everyone gives it one turn anyway.",
      ],
    ],
  },
  {
    col: "spares",
    model: "s7-wedge",
    type: "Valve spare · Gate valve",
    label: "TYPE",
    moves: [
      ["◎", "Flex", "A slot round the edge lets it bend a little", 25],
      ["▲", "Guided", "Slides on rails, never on its seats", 15],
    ],
    rows: [
      [
        "hf",
        "Flexible Wedge",
        "13CR + HF",
        "Flexible",
        "rare",
        "Bends just enough not to jam when a hot valve cools down closed.",
      ],
    ],
  },
  {
    col: "spares",
    model: "s7-gearop",
    type: "Valve spare · Worm gear",
    label: "RATIO",
    moves: [
      ["◎", "Forty to One", "Small wheel, very large opinion", 25],
      ["▲", "Stays Put", "The worm will not run backwards", 15],
    ],
    rows: [
      [
        "grey",
        "Gear Operator",
        "DUCTILE IRON",
        "40:1",
        "epic",
        "Forty turns for you, one for the shaft. A large valve then moves with two fingers.",
      ],
    ],
  },
  {
    col: "spares",
    model: "s7-ball",
    type: "Valve spare · Trunnion ball valve",
    label: "FINISH",
    moves: [
      ["◎", "Full Bore", "The hole matches the pipe inside", 25],
      ["▲", "Two Pins", "Held top and bottom, so it turns easily", 20],
    ],
    rows: [
      [
        "enp",
        "Trunnion Ball ENP",
        "A105 + ENP",
        "Nickel",
        "rare",
        "Carbon steel under a thin, even coat of nickel. Round to a hair's width.",
      ],
      [
        "ss",
        "Trunnion Ball 316",
        "AISI 316",
        "Mirror",
        "epic",
        "Polished until it seals. Fingerprints are visible from across the workshop.",
      ],
      [
        "prism-ss",
        "The Disco Ball",
        "AISI 316",
        "Party",
        "legendary",
        "Failed its final inspection for being too shiny. Now it does Fridays.",
      ],
    ],
  },
  {
    col: "spares",
    model: "s7-insert",
    type: "Machine shop · Indexable carbide",
    label: "GRADE",
    moves: [
      ["◎", "New Edge", "Turn it round and cut again", 20],
      ["▲", "Chip Breaker", "The groove curls the chip and snaps it", 15],
    ],
    rows: [
      [
        "tin",
        "Carbide Insert Set",
        "TIN COATED",
        "P25",
        "rare",
        "Small, golden and harder than anything you will ask it to cut. Do not drop it.",
      ],
      [
        "prism-tin",
        "The Insert That Never Chipped",
        "MYTH",
        "P25",
        "mythic",
        "Found in a drawer, still sharp after ten thousand flanges. Nobody dares use it.",
      ],
    ],
  },
  {
    col: "spares",
    model: "s7-holder",
    type: "Machine shop · Turning tool",
    label: "SHANK",
    moves: [
      ["◎", "Rigid", "A thick shank, clamped short", 20],
      ["▲", "95 Degrees", "Turns and faces without a tool change", 15],
    ],
    rows: [
      [
        "steel",
        "Turning Tool Holder",
        "ALLOY STEEL",
        "25 x 25",
        "uncommon",
        "Holds the insert steady while the steel comes off in long blue curls.",
      ],
    ],
  },
  {
    col: "spares",
    model: "s7-bandsaw",
    type: "Machine shop · Saw blade",
    label: "TPI",
    moves: [
      ["◎", "Hooked Teeth", "Pulls itself into thick bar", 20],
      ["▲", "Set", "Teeth lean left and right to clear the cut", 15],
    ],
    rows: [
      [
        "m42",
        "Bi-Metal Bandsaw Blade",
        "M42 COBALT",
        "3/4",
        "uncommon",
        "Cobalt teeth on a spring steel back. Uncoil it slowly, it has been waiting.",
      ],
    ],
  },
  // ---------------------------------------------------------------- sealing
  {
    col: "sealing",
    model: "s7-socketscrew",
    type: "Bolting · ISO 4762",
    label: "CLASS",
    moves: [
      ["◎", "Hex Key", "Tightens where a spanner cannot go", 20],
      ["▲", "Knurled Head", "Starts with two fingers", 10],
    ],
    rows: [
      [
        "black",
        "Socket Cap Screw 12.9",
        "ALLOY STEEL",
        "12.9",
        "common",
        "1200 MPa tensile. The first number tells you that, times one hundred.",
      ],
      [
        "ss",
        "Socket Cap Screw A4",
        "AISI 316",
        "A4-80",
        "uncommon",
        "A4 is the 316 family. Same hex key, much better at the seaside.",
      ],
    ],
  },
  {
    col: "sealing",
    model: "s7-springwasher",
    type: "Bolting · DIN 127",
    label: "SIZE",
    moves: [
      ["◎", "Spring Back", "Pushes against the nut all day", 10],
      ["▲", "Sharp Ends", "Bite if the nut turns the wrong way", 10],
    ],
    rows: [
      [
        "ss",
        "Spring Washer",
        "AISI 304",
        "M16",
        "common",
        "A ring with a gap and a grudge. One per bolt, under the nut.",
      ],
    ],
  },
  {
    col: "sealing",
    model: "s7-lockwasher",
    type: "Bolting · DIN 6797",
    label: "SIZE",
    moves: [
      ["◎", "Teeth", "Dig into both faces at once", 10],
      ["▲", "Earth Contact", "Cuts through paint for a good ground", 10],
    ],
    rows: [
      [
        "zinc",
        "Tooth Lock Washer",
        "ZINC PLATED",
        "M16",
        "common",
        "Teeth outside for big faces, teeth inside when it has to look tidy.",
      ],
    ],
  },
  {
    col: "sealing",
    model: "s7-thrustwasher",
    type: "Bearing · Flat thrust",
    label: "LAYER",
    moves: [
      ["◎", "Slides", "Takes the push between two turning faces", 20],
      ["▲", "Oil Pockets", "Grooves keep grease where it works", 10],
    ],
    rows: [
      [
        "bronze",
        "Thrust Washer Bronze",
        "BRONZE + PTFE",
        "PTFE",
        "uncommon",
        "Sits between two parts that turn against each other and keeps the peace.",
      ],
    ],
  },
  {
    col: "sealing",
    model: "s7-splitpin",
    type: "Fastener · ISO 1234",
    label: "SIZE",
    moves: [
      ["◎", "Bend to Lock", "One leg up, one leg down", 10],
      ["▲", "Single Use", "Straightened pins break. Take a new one", 10],
    ],
    rows: [
      [
        "cs",
        "Split Pin",
        "ZINC PLATED",
        "5 x 50",
        "common",
        "The cheapest part on the machine, and the one that keeps the wheel on.",
      ],
    ],
  },
  {
    col: "sealing",
    model: "s7-parallelpin",
    type: "Fastener · ISO 2338",
    label: "FIT",
    moves: [
      ["◎", "Lines Up", "Two parts, always back in one place", 10],
      ["▲", "Ground", "True to a few thousandths of a millimeter", 10],
    ],
    rows: [
      [
        "cs",
        "Parallel Pin",
        "C45 GROUND",
        "20 m6",
        "common",
        "Bolts hold things together. Pins make sure they are in the right place.",
      ],
    ],
  },
  {
    col: "sealing",
    model: "s7-packing",
    type: "Packing · Cut and formed rings",
    label: "TEMP",
    moves: [
      ["◎", "Staggered Cuts", "Turn each joint away from the last", 15],
      ["▲", "White and Clean", "PTFE does not react with the product", 10],
    ],
    rows: [
      [
        "ptfe",
        "Packing Ring Set PTFE",
        "PTFE BRAID",
        "260 °C",
        "uncommon",
        "Four rings, joints a quarter turn apart. That is the whole secret.",
      ],
    ],
  },
  // ---------------------------------------------------------------- plate
  {
    col: "plate",
    model: "s7-shs",
    type: "Section · Square tube",
    label: "WALL",
    moves: [
      ["◎", "Four Equal Sides", "Just as stiff whichever way it stands", 15],
      ["▲", "Weld Flat", "Meets the next tube with no notch", 10],
    ],
    rows: [
      [
        "cs",
        "Square Hollow Section",
        "A500 GR.B",
        "6 mm",
        "common",
        "Pipe racks, stairs and gates start here. Cap the ends or the rain moves in.",
      ],
      [
        "galv",
        "Square Hollow Section HDG",
        "A500 + ZINC",
        "6 mm",
        "uncommon",
        "Dipped whole, so it is gray inside too. The vent holes are there for a reason.",
      ],
    ],
  },
  {
    col: "plate",
    model: "s7-grating",
    type: "Walkway · Bar grating",
    label: "BAR",
    moves: [
      ["◎", "See Through", "Rain, light and dropped nuts pass", 15],
      ["▲", "Know Your Way", "Bearing bars must span the gap", 15],
    ],
    rows: [
      [
        "galv",
        "Steel Grating",
        "HDG",
        "30 x 5",
        "uncommon",
        "Strong in one direction only. Lay the tall bars from support to support.",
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
        id: `S7-${pad(no)}`,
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
export const SERIES_7: readonly CardDef[] = built.cards;
export const ART_SPECS_7: Readonly<Record<string, { model: string; mat: string }>> = built.specs;
