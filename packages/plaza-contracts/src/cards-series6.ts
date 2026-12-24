// Paradise TCG, Series 6 "Everyday & Raw Steel": the small things every office owns (stools, remotes, tissue, name tags) and
// what steel is before it is a product (ore, scrap, ingot, billet, slab, coil, blanks and castings).
// Ids and numbers never change once shipped: new cards go at the end or into a later series.
// Only types come from ./cards.ts (erased at runtime), so there is no import cycle.
import type { CardDef, CardMove, Rarity } from "./cards.ts";

/** The Series 6 collections, in book order. Ids are part of the stored data once shipped. */
export const SERIES_6_COLLECTIONS = [
  { id: "everyday", name: "Everyday Things" },
  { id: "rawstock", name: "Raw & Semi-Finished" },
] as const;
type Col = (typeof SERIES_6_COLLECTIONS)[number]["id"];

type MoveSrc = readonly [icon: string, name: string, text: string, base: number];
/** [art look, card name, stat value, grade badge, rarity, flavor]. */
type Row = readonly [look: string, name: string, stat: string, grade: string, rarity: Rarity, flavor: string];
type Fam = {
  col: Col;
  model: string;
  type: string;
  label: string;
  moves: readonly [MoveSrc, MoveSrc];
  rows: readonly Row[];
};

// Move values grow with rarity, the same ladder as every other series.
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
  // ---- Everyday Things ----
  {
    col: "everyday",
    model: "s6-stool",
    type: "Everyday · Plastic stool · no back rest",
    label: "HEIGHT",
    moves: [
      ["■", "Pull Up a Seat", "Two seconds from stack to table", 25],
      ["▲", "Stack It", "Ten people leave, one tower stays", 15],
    ],
    rows: [
      [
        "red",
        "Plastic Stool Red",
        "45 cm",
        "PP",
        "common",
        "No back rest, no lumbar support, no complaints. The bakso is good.",
      ],
      [
        "blue",
        "Plastic Stool Blue",
        "45 cm",
        "PP",
        "common",
        "The slot in the seat is a handle. It also lets go of the one below.",
      ],
      [
        "stack",
        "Plastic Stool Tower",
        "×6",
        "PP",
        "uncommon",
        "Pull the top one, never the middle one. Everybody learns this once.",
      ],
    ],
  },
  {
    col: "everyday",
    model: "s6-trainchair",
    type: "Everyday · Training chair · folding tablet arm",
    label: "TABLET",
    moves: [
      ["◎", "Take Notes", "Holds one notebook or one elbow", 25],
      ["▲", "Swing Down", "Folds away when the trainer says break", 15],
    ],
    rows: [
      [
        "open",
        "Training Chair Tablet Open",
        "A4",
        "PLY + PU",
        "uncommon",
        "Room for a notebook, a pen or a snack box. Choose two.",
      ],
      [
        "folded",
        "Training Chair Tablet Down",
        "FOLDED",
        "PLY + PU",
        "common",
        "The tablet is always on the right. Left-handers have opinions.",
      ],
    ],
  },
  {
    col: "everyday",
    model: "s6-nametag",
    type: "Everyday · Name tag",
    label: "FORMAT",
    moves: [
      ["◎", "Read the Chest", "Saves asking the name a third time", 20],
      ["▲", "Face Forward", "It always turns to the blank side", 15],
    ],
    rows: [
      [
        "lanyard",
        "Staff Name Tag",
        "CR80",
        "PVC",
        "common",
        "The photo is from the first day. The smile has been restructured.",
      ],
      [
        "pin",
        "Name Badge Magnetic",
        "70×25",
        "BRUSHED",
        "uncommon",
        "The magnet goes behind the shirt. No holes, no pins, no blood.",
      ],
      ["hello", "The Misspelled Name Tag", "STICKER", "HANDWRITTEN", "epic", "Corrected twice. Still not his name."],
    ],
  },
  {
    col: "everyday",
    model: "s6-qrscanner",
    type: "Everyday · Handheld 2D imager · QR and bar codes",
    label: "READS",
    moves: [
      ["◎", "Good Read", "One beep, and stock is where it says", 25],
      ["▲", "Any Angle", "A camera reads a QR code upside down", 15],
    ],
    rows: [
      [
        "cradle",
        "QR Scanner Cordless",
        "2D + 1D",
        "IMAGER",
        "uncommon",
        "Three corner squares tell it which way is up. Nobody told the box.",
      ],
      [
        "rugged",
        "QR Scanner Rugged",
        "2D + 1D",
        "IP65",
        "rare",
        "Survives a drop to concrete. The person who dropped it is less sure.",
      ],
    ],
  },
  {
    col: "everyday",
    model: "s6-pda",
    type: "Everyday · Rugged handheld computer",
    label: "SCAN",
    moves: [
      ["◎", "Bin to Bin", "Scan the pipe, scan the rack, move on", 25],
      ["▲", "Glove Mode", "Keys big enough for a cold thumb", 15],
    ],
    rows: [
      [
        "grip",
        "Warehouse PDA",
        "2D + 1D",
        "IP67",
        "rare",
        "It knows where the flange is. It does not know who moved it.",
      ],
    ],
  },
  {
    col: "everyday",
    model: "s6-whiteboard",
    type: "Everyday · Whiteboard · magnetic steel",
    label: "SIZE",
    moves: [
      ["■", "Draw a Box", "Every plan starts with one", 25],
      ["▲", "Wipe Clean", "Monday erases Friday", 15],
    ],
    rows: [
      ["wall", "Wall Whiteboard", "120×90", "ENAMEL", "common", "Every arrow points at the box called system."],
      [
        "stand",
        "Whiteboard on Wheels",
        "180×90",
        "ENAMEL",
        "uncommon",
        "It flips. The other side still has last year's targets.",
      ],
      [
        "keep",
        "DO NOT ERASE",
        "SINCE 2019",
        "SACRED",
        "mythic",
        "Nobody remembers what it means. Everybody walks around it.",
      ],
    ],
  },
  {
    col: "everyday",
    model: "s6-eraser",
    type: "Everyday · Whiteboard eraser",
    label: "PAD",
    moves: [
      ["■", "Wipe", "Takes off the plan, leaves the ghost", 20],
      ["▲", "Stick", "The magnet holds it where you forget it", 15],
    ],
    rows: [
      [
        "magnet",
        "Whiteboard Eraser Magnetic",
        "FELT",
        "MAGNET",
        "common",
        "Peel off a dirty layer and there is a clean one under it.",
      ],
      [
        "wood",
        "Whiteboard Eraser Wood Grip",
        "FELT",
        "BEECH",
        "uncommon",
        "Smells of solvent and of a meeting that could have been a message.",
      ],
    ],
  },
  {
    col: "everyday",
    model: "s6-acremote",
    type: "Everyday · Air conditioner remote",
    label: "SET TO",
    moves: [
      ["◎", "Two Degrees Down", "Somebody reaches for a jacket", 25],
      ["▲", "Swing", "The breeze visits everyone in turn", 15],
    ],
    rows: [
      [
        "cold",
        "AC Remote 16 Degrees",
        "16 °C",
        "IR",
        "common",
        "Sixteen does not cool faster than twenty-four. It just never stops.",
      ],
      [
        "hostage",
        "AC Remote Held Hostage",
        "24 °C",
        "TAPED",
        "epic",
        "The note says do not change it. The tape has been changed four times.",
      ],
    ],
  },
  {
    col: "everyday",
    model: "s6-tvremote",
    type: "Everyday · Television remote",
    label: "KEYS",
    moves: [
      ["◎", "Input 2", "Then input 1, then input 2 again", 20],
      ["▲", "New Batteries", "Turn the old ones round first", 15],
    ],
    rows: [
      ["black", "TV Remote", "46", "IR", "common", "Forty-six buttons. The meeting needs one and cannot find it."],
      [
        "wrapped",
        "TV Remote Still Wrapped",
        "46",
        "IN PLASTIC",
        "uncommon",
        "The plastic stays on. That is why it is still new after six years.",
      ],
    ],
  },
  {
    col: "everyday",
    model: "s6-tissue",
    type: "Everyday · Tissue",
    label: "SHEETS",
    moves: [
      ["◎", "Pull One", "Three come out", 20],
      ["▲", "Lunch Duty", "Plate, table, forehead", 15],
    ],
    rows: [
      [
        "box",
        "Tissue Box",
        "2-PLY",
        "PULP",
        "common",
        "Each sheet is folded into the next, so one always waits its turn.",
      ],
      [
        "roll",
        "Tissue Roll",
        "2-PLY",
        "PULP",
        "common",
        "Over or under is the only policy this office never put in writing.",
      ],
      [
        "dispenser",
        "Tissue Roll Dispenser",
        "CENTRE PULL",
        "PP",
        "uncommon",
        "A toilet roll on the dining table. It has never been a problem here.",
      ],
    ],
  },
  {
    col: "everyday",
    model: "s6-clippers",
    type: "Everyday · Nail clippers",
    label: "LEVER",
    moves: [
      ["▲", "Click", "Heard in every room on the floor", 20],
      ["■", "File Down", "Folds out, does very little", 15],
    ],
    rows: [
      [
        "small",
        "Nail Clippers",
        "2ND CLASS",
        "CHROME",
        "common",
        "Two levers in one tool. Most of the force is free. The noise is too.",
      ],
      ["large", "Nail Clippers with File", "2ND CLASS", "CHROME", "uncommon", "Lent on Monday. Last seen on Monday."],
    ],
  },
  {
    col: "everyday",
    model: "s6-bandball",
    type: "Everyday · Rubber band ball",
    label: "BANDS",
    moves: [
      ["▲", "Bounce", "Higher than you planned", 20],
      ["■", "One More", "Around it goes, and it never comes off", 15],
    ],
    rows: [
      ["colour", "Rubber Band Ball", "180", "NR", "uncommon", "Started with one band and a slow afternoon."],
      [
        "tan",
        "The One-Kilo Band Ball",
        "1.0 kg",
        "NR",
        "epic",
        "There is a second, older ball inside. We do not discuss the core.",
      ],
    ],
  },
  {
    col: "everyday",
    model: "s6-tray",
    type: "Everyday · Desk tray",
    label: "HOLDS",
    moves: [
      ["■", "Next in Line", "New on top, urgent at the bottom", 20],
      ["▲", "Straighten Up", "Tap twice and it looks like progress", 15],
    ],
    rows: [
      ["mesh", "Desk Tray Mesh", "A4", "STEEL MESH", "common", "Paper goes in flat. It comes out as a deadline."],
      ["inout", "In and Out Trays", "2 × A4", "ACRYLIC", "uncommon", "IN is full. OUT is a theory."],
    ],
  },
  {
    col: "everyday",
    model: "s6-tote",
    type: "Everyday · Tote bag",
    label: "LOAD",
    moves: [
      ["■", "Carry Everything", "Laptop, lunch, umbrella, a flange", 20],
      ["▲", "No Plastic Bag", "The cashier nods with respect", 15],
    ],
    rows: [
      [
        "canvas",
        "Canvas Tote Bag",
        "10 kg",
        "12 OZ COTTON",
        "common",
        "Two handles and one big pocket where keys go to disappear.",
      ],
      [
        "event",
        "Tote Bag from a Seminar",
        "10 kg",
        "COTTON",
        "uncommon",
        "The slides are forgotten. The bag buys vegetables every Sunday.",
      ],
      ["bags", "Tote Bag of Tote Bags", "×23", "COTTON", "rare", "For the environment. Twenty-three times."],
    ],
  },
  {
    col: "everyday",
    model: "s6-bag",
    type: "Everyday · Laptop bag",
    label: "FITS",
    moves: [
      ["■", "Pack Up", "Zipped at 16:59 and thirty seconds", 25],
      ["▲", "Side Pocket", "One pen, two receipts, old candy", 15],
    ],
    rows: [
      [
        "brief",
        "Laptop Bag",
        "14 inch",
        "NYLON",
        "common",
        "Carries the work home. Carries it back in the morning, untouched.",
      ],
      [
        "back",
        "Laptop Backpack",
        "15.6 inch",
        "NYLON",
        "uncommon",
        "Two straps share the load. One strap looks cooler and costs a massage.",
      ],
    ],
  },
  {
    col: "everyday",
    model: "s6-firstaid",
    type: "Everyday · First aid",
    label: "FOR",
    moves: [
      ["♥", "Patch Up", "Plaster first, incident report second", 25],
      ["▲", "Check the Date", "Someone restocks it, someone is a hero", 15],
    ],
    rows: [
      [
        "box",
        "First Aid Box Portable",
        "25 PEOPLE",
        "ABS",
        "common",
        "Rinse with clean water first. Then the plaster. Then the story.",
      ],
      [
        "cabinet",
        "First Aid Wall Cabinet",
        "50 PEOPLE",
        "STEEL",
        "rare",
        "White cross on green means first aid. It should never be locked.",
      ],
    ],
  },
  {
    col: "everyday",
    model: "s6-lapstand",
    type: "Everyday · Laptop stand",
    label: "LIFT",
    moves: [
      ["▲", "Eye Level", "The neck says thank you around Thursday", 20],
      ["◎", "Air Flow", "The fan finally gets some air", 15],
    ],
    rows: [
      [
        "fold",
        "Laptop Stand Folding",
        "15 cm",
        "ALUMINIUM",
        "common",
        "Raise the screen to your eyes. Then buy a keyboard, which is the plan.",
      ],
      [
        "riser",
        "Laptop Stand Riser",
        "20 cm",
        "ALUMINIUM",
        "uncommon",
        "One bent plate, one hinge, and the double chin leaves the video call.",
      ],
    ],
  },
  {
    col: "everyday",
    model: "s6-phonestand",
    type: "Everyday · Phone stand",
    label: "ANGLE",
    moves: [
      ["◎", "Lean Back", "Holds the phone so your hand can hold food", 20],
      ["▲", "Notify", "You see it at once. That was the problem", 15],
    ],
    rows: [
      ["desk", "Phone Stand", "70°", "ALUMINIUM", "common", "For watching the group chat without looking like it."],
    ],
  },
  {
    col: "everyday",
    model: "s6-deskphone",
    type: "Everyday · Desk phone",
    label: "LINES",
    moves: [
      ["◎", "Ring Ring", "Everyone looks at someone else", 25],
      ["▲", "Transfer", "Press, dial, lose the caller", 15],
    ],
    rows: [
      [
        "basic",
        "Desk Phone",
        "1",
        "ANALOGUE",
        "common",
        "The number is on a sticker. The sticker is from the old office.",
      ],
      [
        "exec",
        "Desk Phone Multi-Line",
        "16",
        "VOIP",
        "rare",
        "Sixteen line keys. Fifteen are the same person calling back.",
      ],
      ["five", "The Phone at 16:59", "1", "HOTLINE", "legendary", "It rings once a day. It always knows."],
    ],
  },
  {
    col: "everyday",
    model: "s6-plant",
    type: "Everyday · Desk plant",
    label: "WATER",
    moves: [
      ["♥", "Photosynthesis", "Works all day, asks for a window", 20],
      ["▲", "New Leaf", "The only growth chart that is alive", 15],
    ],
    rows: [
      [
        "succulent",
        "Desk Succulent Trio",
        "2 WEEKS",
        "IN CLAY",
        "common",
        "More of them drown than dry out. Put the watering can down.",
      ],
      [
        "spider",
        "Desk Spider Plant",
        "1 WEEK",
        "IN CONCRETE",
        "uncommon",
        "It sends out babies on long stems. Nobody asked, everybody gets one.",
      ],
      [
        "anthurium",
        "Desk Anthurium",
        "1 WEEK",
        "IN CERAMIC",
        "rare",
        "The red part is a leaf. The flowers are the tiny bumps on the spike.",
      ],
    ],
  },
  // ---- Raw & Semi-Finished ----
  {
    col: "rawstock",
    model: "s6-pellets",
    type: "Raw material · For iron making",
    label: "Fe",
    moves: [
      ["●", "Feed the Furnace", "Round, so the hot gas can pass between", 25],
      ["▲", "Oxygen Out", "Carbon or hydrogen takes the oxygen away", 15],
    ],
    rows: [
      [
        "ore",
        "Iron Ore Pellets",
        "65%",
        "HEMATITE",
        "common",
        "Fine ore rolled into balls and baked hard, or it would blow away.",
      ],
    ],
  },
  {
    col: "rawstock",
    model: "s6-scrap",
    type: "Raw material · For the electric arc furnace",
    label: "GRADE",
    moves: [
      ["■", "Second Life", "An old car door on its way to rebar", 25],
      ["▲", "Magnet Lift", "The crane picks it up without asking", 15],
    ],
    rows: [
      [
        "bale",
        "Steel Scrap Bale",
        "PRESSED",
        "CARBON",
        "common",
        "Steel can be melted again and again. Copper mixed in stays in, though.",
      ],
    ],
  },
  {
    col: "rawstock",
    model: "s6-electrode",
    type: "Consumable · Electric arc furnace",
    label: "DIA",
    moves: [
      ["◎", "Strike the Arc", "Hotter than anything it melts", 25],
      ["▲", "Three of Them", "One per phase, all very loud", 15],
    ],
    rows: [
      [
        "uhp",
        "Graphite Electrode",
        "600 mm",
        "UHP GRAPHITE",
        "rare",
        "It is slowly eaten by its own arc, so a new piece is screwed on top.",
      ],
    ],
  },
  {
    col: "rawstock",
    model: "s6-alloy",
    type: "Raw material · Alloying addition",
    label: "CONTENT",
    moves: [
      ["●", "Add to Ladle", "A few shovels decide the grade", 25],
      ["▲", "Name the Price", "The surcharge moves with this one", 15],
    ],
    rows: [
      [
        "npi",
        "Nickel Pig Iron",
        "Ni 10%",
        "FeNi",
        "uncommon",
        "Smelted from laterite, which Indonesia has plenty of. Goes into stainless.",
      ],
      [
        "nickel",
        "Nickel Cathode Squares",
        "Ni 99.8%",
        "ELECTROLYTIC",
        "rare",
        "Grown on a sheet by electrolysis. Nickel keeps stainless tough when cold.",
      ],
      [
        "fecr",
        "Ferrochrome Lumps",
        "Cr 60%",
        "HIGH CARBON",
        "common",
        "From about 10.5% chromium on, steel grows its own skin and is stainless.",
      ],
      [
        "femo",
        "Ferromolybdenum Lumps",
        "Mo 65%",
        "FeMo",
        "rare",
        "Two percent of this is why 316 resists salt better than 304 does.",
      ],
    ],
  },
  {
    col: "rawstock",
    model: "s6-sponge",
    type: "Raw material · For titanium melting",
    label: "Ti",
    moves: [
      ["●", "Press and Melt", "Squeezed into a bar, then melted in vacuum", 25],
      ["▲", "Light Load", "The same size as steel, not much over half the weight", 15],
    ],
    rows: [
      [
        "ti",
        "Titanium Sponge",
        "99.6%",
        "KROLL",
        "epic",
        "No bubbles were blown in. The pores are where the salt used to be.",
      ],
    ],
  },
  {
    col: "rawstock",
    model: "s6-zinc",
    type: "Raw material · For hot-dip galvanizing",
    label: "Zn",
    moves: [
      ["●", "Into the Bath", "Melts at 420 °C, far below steel", 25],
      ["▲", "Go First", "Corrodes so the steel does not", 15],
    ],
    rows: [
      [
        "shg",
        "Zinc Ingot SHG",
        "99.995%",
        "SHG",
        "uncommon",
        "Special High Grade. The bath is about 450 °C and the pipe goes swimming.",
      ],
    ],
  },
  {
    col: "rawstock",
    model: "s6-ingot",
    type: "Semi-finished · Ingot · becomes forgings",
    label: "WEIGHT",
    moves: [
      ["■", "Cool Slowly", "Freezes from the outside to the middle", 30],
      ["▲", "Crop the Top", "The shrinkage hole goes back to scrap", 15],
    ],
    rows: [
      [
        "carbon",
        "Steel Ingot",
        "8 t",
        "CARBON",
        "uncommon",
        "It shrinks as it freezes. The top stays hot so the hole ends up there.",
      ],
      [
        "var",
        "VAR Ingot Alloy 625",
        "3 t",
        "VACUUM REMELT",
        "legendary",
        "Melted once to get it right, then again drop by drop in a vacuum.",
      ],
      [
        "perfect",
        "The Perfect Heat",
        "1 st TRY",
        "IN SPEC",
        "mythic",
        "Every element in the middle of its range. The lab checked it twice.",
      ],
    ],
  },
  {
    col: "rawstock",
    model: "s6-billet",
    type: "Semi-finished · Continuous cast · rolled further",
    label: "SIZE",
    moves: [
      ["■", "Reheat", "Back to about 1,200 °C before it rolls", 30],
      ["▲", "Cut to Length", "A torch rides along with the moving strand", 15],
    ],
    rows: [
      [
        "bloom",
        "Cast Bloom",
        "250 SQ",
        "CARBON",
        "common",
        "The big brother of the billet: over about 200 mm square, call it a bloom.",
      ],
      [
        "square",
        "Square Billet",
        "150 SQ",
        "CARBON",
        "common",
        "Becomes bar, wire rod and small sections. Mostly it becomes rebar.",
      ],
      [
        "round",
        "Round Billet",
        "Ø210",
        "A106 B",
        "common",
        "Heated, pierced and rolled into seamless pipe. The hole comes later.",
      ],
    ],
  },
  {
    col: "rawstock",
    model: "s6-slab",
    type: "Semi-finished · Slab · becomes plate and coil",
    label: "THICK",
    moves: [
      ["■", "Roll Flat", "230 mm in, 6 mm out, and very long", 30],
      ["▲", "Torch Cut", "The wavy lines on the end are the flame", 15],
    ],
    rows: [
      [
        "oxide",
        "Cast Slab",
        "230 mm",
        "S275",
        "common",
        "That red-brown skin is scale. It is blasted off with water before rolling.",
      ],
      [
        "glow",
        "Slab Still Glowing",
        "900 °C",
        "S355",
        "legendary",
        "Rolled while still hot from the caster, it saves the fuel of heating twice.",
      ],
    ],
  },
  {
    col: "rawstock",
    model: "s6-coil",
    type: "Semi-finished · Flat rolled coil",
    label: "THICK",
    moves: [
      ["■", "Uncoil", "Becomes sheet, or a pipe with a seam", 30],
      ["▲", "Mind the Band", "A cut strap lets go all at once", 15],
    ],
    rows: [
      [
        "hrc",
        "Hot Rolled Coil",
        "6.0 mm",
        "SS400",
        "common",
        "Slit, formed round and welded, this is the start of ERW pipe.",
      ],
      [
        "crc",
        "Cold Rolled Coil 304",
        "1.5 mm",
        "304 2B",
        "rare",
        "2B: cold rolled, annealed, pickled, then one light pass for the smooth face.",
      ],
    ],
  },
  {
    col: "rawstock",
    model: "s6-wirerod",
    type: "Semi-finished · Hot rolled wire rod",
    label: "DIA",
    moves: [
      ["●", "Draw Down", "Pulled through dies, thinner each time", 25],
      ["▲", "Loose Loops", "Laid on a conveyor to cool in rings", 15],
    ],
    rows: [
      [
        "carbon",
        "Wire Rod Coil",
        "5.5 mm",
        "SAE 1008",
        "common",
        "5.5 mm is about as thin as hot rolling goes. Thinner wire is pulled cold.",
      ],
    ],
  },
  {
    col: "rawstock",
    model: "s6-hollow",
    type: "Semi-finished · Seamless hollow · to be drawn",
    label: "OD",
    moves: [
      ["◎", "Cold Draw", "Over a plug, through a die, thinner wall", 30],
      ["▲", "No Seam", "It never had two edges to weld", 15],
    ],
    rows: [
      [
        "mother",
        "Pipe Mother Hollow",
        "Ø168",
        "A106 B",
        "uncommon",
        "One mother hollow, many sizes. Cold drawing decides which.",
      ],
    ],
  },
  {
    col: "rawstock",
    model: "s6-blank",
    type: "Semi-finished · Blank before machining",
    label: "SHAPE",
    moves: [
      ["■", "Allow for It", "A few mm extra, for the lathe to take", 25],
      ["▲", "Trace the Heat", "The number is stamped on before the cut", 15],
    ],
    rows: [
      [
        "plate",
        "Cut Plate Blank",
        "DISC",
        "A516-70",
        "common",
        "Flame cutting hardens the edge. That edge is machined or ground away.",
      ],
      [
        "ring",
        "Forged Ring Blank",
        "ROLLED",
        "F316L",
        "uncommon",
        "Pierced, then rolled bigger. The grain runs round the ring, never across.",
      ],
      [
        "flange",
        "Rough Flange Blank",
        "FORGED",
        "A105",
        "common",
        "Hub up, no bolt holes yet, and wearing a few mm it will lose on the lathe.",
      ],
      [
        "f51",
        "Flange Blank F51 Quenched",
        "FORGED",
        "F51 DUPLEX",
        "rare",
        "Duplex is water quenched from over 1,000 °C. Cool it slowly and it turns brittle.",
      ],
      [
        "elbow",
        "Elbow Blank Unbevelled",
        "PUSHED",
        "WPB",
        "common",
        "Pipe pushed hot over a curved mandrel. The bevel is cut last.",
      ],
    ],
  },
  {
    col: "rawstock",
    model: "s6-bar",
    type: "Semi-finished · Bar stock · becomes shafts and studs",
    label: "DIA",
    moves: [
      ["■", "Chuck It", "One end in the lathe, chips on the floor", 25],
      ["▲", "Straighten", "Rolled true before anyone measures", 15],
    ],
    rows: [
      [
        "peeled",
        "Peeled Bar Bundle",
        "Ø60",
        "4140 QT",
        "uncommon",
        "The scale and the small surface cracks are shaved off. What is left shines.",
      ],
    ],
  },
  {
    col: "rawstock",
    model: "s6-casting",
    type: "Semi-finished · Valve body as cast",
    label: "SIZE",
    moves: [
      ["■", "Fettle", "Saw off the risers, grind the stubs", 30],
      ["▲", "To the Machinist", "Faces, seats and bolt holes come next", 15],
    ],
    rows: [
      [
        "wcb",
        "Gate Valve Casting",
        "6 inch",
        "A216 WCB",
        "uncommon",
        "The stub on top was a riser. It fed the casting while the metal shrank.",
      ],
      [
        "cf8m",
        "Ball Valve Casting CF8M",
        "4 inch",
        "A351 CF8M",
        "rare",
        "CF8M is the cast cousin of 316. Same job, different paperwork.",
      ],
    ],
  },
  {
    col: "rawstock",
    model: "s6-spool",
    type: "Consumable · Welding wire spool",
    label: "WIRE",
    moves: [
      ["●", "Feed", "Metres a minute, until the tip clogs", 25],
      ["▲", "Match the Base", "The filler must suit the steel it joins", 15],
    ],
    rows: [
      [
        "er70",
        "Welding Wire ER70S-6",
        "1.2 mm",
        "ER70S-6",
        "common",
        "70 is the strength in ksi. The thin copper skin helps the current through.",
      ],
      [
        "er625",
        "Welding Wire ERNiCrMo-3",
        "1.2 mm",
        "ALLOY 625",
        "epic",
        "The filler for 625. Also laid inside carbon steel valves as a lining.",
      ],
    ],
  },
  {
    col: "rawstock",
    model: "s6-lollipop",
    type: "Sample · Taken from liquid steel",
    label: "READY IN",
    moves: [
      ["◎", "Spark Test", "Light from the spark names every element", 25],
      ["▲", "Wait for the Lab", "The ladle stays until the numbers land", 15],
    ],
    rows: [
      [
        "steel",
        "Lollipop Sample",
        "3 min",
        "SPECTROMETER",
        "uncommon",
        "Dipped into the ladle, cooled, ground and sparked. Do not lick it.",
      ],
    ],
  },
  // ---- Everyday Things: access, water, coffee, radios ----
  {
    col: "everyday",
    model: "s6-fingerprint",
    type: "Everyday · Access control · fingerprint",
    label: "UNLOCKS",
    moves: [
      ["◎", "Press Here", "Press again. Now wipe. Now press again", 25],
      ["▲", "Code Instead", "The backup everybody uses", 15],
    ],
    rows: [
      [
        "wall",
        "Fingerprint Access Reader",
        "0.5 s",
        "OPTICAL",
        "common",
        "It never forgets a finger, unless the finger has been eating gorengan.",
      ],
      [
        "door",
        "Fingerprint Door Maglock",
        "280 kg",
        "MAGLOCK",
        "uncommon",
        "The magnet holds only while it has power. No power, the door lets go.",
      ],
    ],
  },
  {
    col: "everyday",
    model: "s6-faceid",
    type: "Everyday · Access control · face recognition",
    label: "CHECK",
    moves: [
      ["◎", "Look Here", "Chin up, hat off, no smiling", 25],
      ["▲", "Live or Photo", "Infrared tells skin from a printed picture", 15],
    ],
    rows: [
      [
        "pole",
        "Face Recognition Terminal",
        "0.3 s",
        "DUAL CAMERA",
        "uncommon",
        "It measures the face and compares numbers. It has no opinion on the hair.",
      ],
      [
        "turnstile",
        "Face Recognition Turnstile",
        "0.3 s",
        "GLASS WINGS",
        "rare",
        "Opens for one person at a time. The second one gets a gentle hug.",
      ],
      [
        "fail",
        "Face Not Recognised",
        "TRY AGAIN",
        "BEFORE COFFEE",
        "epic",
        "Monday, 07:59. It has never seen this person before.",
      ],
    ],
  },
  {
    col: "everyday",
    model: "s6-water",
    type: "Everyday · Filtered water · no gallon to lift",
    label: "STAGES",
    moves: [
      ["◎", "Pour", "Hot, room or cold, and nobody carries 19 litres", 25],
      ["▲", "Change the Filter", "The light has been orange since March", 15],
    ],
    rows: [
      [
        "floor",
        "Water Filter Dispenser",
        "4",
        "PLUMBED IN",
        "uncommon",
        "Drinks from the pipe, so the meeting about who lifts the gallon is over.",
      ],
      [
        "counter",
        "Countertop Water Filter",
        "3",
        "TANK 3 L",
        "common",
        "Heats only the cup you ask for. The queue behind you hopes it is small.",
      ],
      [
        "filters",
        "Filter Cartridge Set",
        "3",
        "CUT OPEN",
        "rare",
        "Sand stops first, carbon takes the chlorine, the membrane takes the rest.",
      ],
    ],
  },
  {
    col: "everyday",
    model: "s6-coffee",
    type: "Everyday · Coffee maker",
    label: "PRESSURE",
    moves: [
      ["♥", "First Cup", "The office starts now, not at eight", 25],
      ["▲", "Steam", "Loud enough to end a phone call", 15],
    ],
    rows: [
      ["espresso", "Espresso Machine", "9 bar", "STEEL", "rare", "Nine bar of water, thirty seconds, one queue."],
      [
        "bean",
        "Bean-to-Cup Machine",
        "15 bar",
        "ONE TOUCH",
        "epic",
        "Grinds, presses, pours, then asks you to empty the tray. Nobody does.",
      ],
      [
        "drip",
        "Drip Coffee Maker",
        "GRAVITY",
        "1.2 L",
        "common",
        "The last cup has been on the hotplate since the morning meeting.",
      ],
      [
        "moka",
        "Moka Pot",
        "1.5 bar",
        "ALUMINIUM",
        "uncommon",
        "Steam pushes the water up through the coffee. A boiler with good manners.",
      ],
    ],
  },
  {
    col: "everyday",
    model: "s6-ht",
    type: "Everyday · Handy talky · UHF",
    label: "CHANNEL",
    moves: [
      ["◎", "Push to Talk", "Wait one second, or they miss the first word", 25],
      ["▲", "Over", "Say it, or everybody talks at once", 15],
    ],
    rows: [
      ["yard", "HT Yard Radio", "7", "UHF 4 W", "common", "Copy, copy. Nobody knows what was copied."],
      [
        "mic",
        "HT with Shoulder Mic",
        "7",
        "SPEAKER MIC",
        "uncommon",
        "Both hands stay free for pointing at the crane.",
      ],
      [
        "charger",
        "HT Six-Bay Charger",
        "×6",
        "MULTI CHARGER",
        "rare",
        "Five radios, six bays. The sixth is still in someone's car.",
      ],
    ],
  },
];

function build(): { cards: CardDef[]; specs: Record<string, { model: string; mat: string }> } {
  const specs: Record<string, { model: string; mat: string }> = {};
  const cards: CardDef[] = [];
  for (const fam of FAMILIES) {
    for (const [mat, name, stat, material, rarity, flavor] of fam.rows) {
      const no = cards.length + 1;
      const move = ([icon, title, text, base]: MoveSrc): CardMove => ({
        icon,
        name: title,
        text,
        value: Math.round((base * VALUE_MULT[rarity]) / 5) * 5,
      });
      const art = `${fam.model}-${mat}.webp`;
      specs[art] = { model: fam.model, mat };
      cards.push({
        id: `S6-${String(no).padStart(3, "0")}`,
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
export const SERIES_6: readonly CardDef[] = built.cards;
export const ART_SPECS_6: Readonly<Record<string, { model: string; mat: string }>> = built.specs;
