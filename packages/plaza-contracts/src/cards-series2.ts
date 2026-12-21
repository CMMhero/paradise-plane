// Paradise TCG, Series 2 "Desk & Office": everyday office items. Same generator shape as Series 1, so a card's
// id and number never change once shipped: never reorder or delete rows, new cards go into a later series.
// Only types come from ./cards.ts (erased at runtime), so there is no import cycle.
import type { CardDef, CardMove, Rarity } from "./cards.ts";

/** The Series 2 collections, in book order. Ids are part of the stored data once shipped. */
export const SERIES_2_COLLECTIONS = [
  { id: "deskgear", name: "Desk Gear" },
  { id: "stationery", name: "Stationery" },
  { id: "paperwork", name: "Paper & Filing" },
  { id: "tools", name: "Tools & Workshop" },
  { id: "safety", name: "Safety & Workwear" },
  { id: "breakroom", name: "Break Room" },
  { id: "deskfun", name: "Toys & Desk Fun" },
] as const;
type Col = (typeof SERIES_2_COLLECTIONS)[number]["id"];

type Extra = { n?: string; g?: string; first?: boolean };
/** [art material, name tag, stat value, rarity, flavor, extras]. `n` replaces the whole name, `g` the grade badge. */
type Row = readonly [mat: string, tag: string, stat: string, rarity: Rarity, flavor: string, x?: Extra];
type MoveSrc = readonly [icon: string, name: string, text: string, base: number];
type Fam = {
  col: Col;
  model: string;
  name: string;
  type: string;
  label: string;
  grade: string;
  moves: readonly [MoveSrc, MoveSrc];
  rows: readonly Row[];
};

// Move values grow with rarity, same ladder as Series 1: 30 / 60 / 75 / 105 / 180 / 300 for a base of 30.
const VALUE_MULT: Record<Rarity, number> = { common: 1, uncommon: 2, rare: 2.5, epic: 3.5, legendary: 6, mythic: 10 };

const FAMILIES: readonly Fam[] = [
  // ---- Desk Gear ----
  {
    col: "deskgear",
    model: "s2-keyboard",
    name: "Mechanical Keyboard",
    type: "Desk Gear · Keyboard · 87 keys · hot-swap switches",
    label: "SWITCH",
    grade: "ABS",
    moves: [
      ["◎", "Clack", "Types the report at 120 words a minute", 30],
      ["▲", "Rage Type", "Ten fingers, zero patience", 15],
    ],
    rows: [
      ["black", "Black", "Blue", "common", "Loud enough to be heard in the next meeting room.", { first: true }],
      ["cream", "Cream", "Brown", "common", "Quiet-ish. The neighbours forgive you, mostly."],
      ["rgb", "RGB", "Red", "uncommon", "Sixteen million colours. Typing speed unchanged.", { g: "PBT" }],
      [
        "split",
        "Split Ergo",
        "Silent",
        "rare",
        "Two halves, one tired wrist and a very long onboarding.",
        { g: "PBT" },
      ],
      [
        "gold",
        "Gold",
        "Gold",
        "legendary",
        "Nobody has typed on it. It lives behind glass in the lobby.",
        { g: "24K PLATED" },
      ],
    ],
  },
  {
    col: "deskgear",
    model: "s2-mouse",
    name: "Mouse",
    type: "Desk Gear · Pointing device · optical · USB receiver",
    label: "DPI",
    grade: "ABS",
    moves: [
      ["◎", "Double Click", "Opens it twice, just to be sure", 30],
      ["■", "Scroll Wheel", "Skips ahead to the last page of the PDF", 15],
    ],
    rows: [
      ["black", "Black", "1000", "common", "The pointer shakes a little. So does everyone before a demo."],
      ["white", "White", "1200", "common", "Was white once. Now it is the colour of every desk."],
      [
        "ergo",
        "Ergonomic",
        "1600",
        "uncommon",
        "Held like a handshake. Wrist pain filed under legacy.",
        { g: "SOFT TOUCH" },
      ],
      ["rgb", "Gaming RGB", "16000", "rare", "Seven buttons for a job that needs one.", { g: "ABS + LED" }],
    ],
  },
  {
    col: "deskgear",
    model: "s2-mousepad",
    name: "Mousepad",
    type: "Desk Gear · Mat · non-slip rubber base",
    label: "SIZE",
    grade: "CLOTH",
    moves: [
      ["■", "Glide", "The mouse finally goes where you point it", 30],
      ["▲", "Coaster", "Holds the cup nobody should put there", 15],
    ],
    rows: [
      ["black", "Basic", "22x18cm", "common", "Printed with a bank logo from a 2016 giveaway."],
      ["xl", "XL Desk", "90x40cm", "uncommon", "Covers the whole desk, including the crumbs.", { g: "STITCHED" }],
      ["rgb", "RGB Edge", "80x30cm", "rare", "Glows in the dark. HR asked it to calm down.", { g: "LED EDGE" }],
    ],
  },
  {
    col: "deskgear",
    model: "s2-monitor",
    name: "Monitor",
    type: "Desk Gear · Display · IPS · HDMI",
    label: "SIZE",
    grade: "IPS",
    moves: [
      ["◎", "Second Screen", "One screen for work, one for the other tab", 30],
      ["▲", "Blue Light", "Burns exactly one retina at 5 p.m.", 15],
    ],
    rows: [
      ["basic", "22 inch", "22in", "common", "Has a sticky note stuck to the corner since 2018."],
      ["portrait", "Portrait", "24in", "uncommon", "Turned sideways for code. Nobody asks why. Everyone looks."],
      ["curved", "Curved", "27in", "rare", "Wraps around you. Hugs harder than your manager."],
      [
        "ultrawide",
        "Ultrawide",
        "34in",
        "epic",
        "Fits sixteen spreadsheets and one tiny, forgotten email.",
        { g: "OLED" },
      ],
    ],
  },
  {
    col: "deskgear",
    model: "s2-headphones",
    name: "Headphones",
    type: "Desk Gear · Audio · over-ear · 3.5 mm",
    label: "DRIVER",
    grade: "ABS",
    moves: [
      ["◎", "Do Not Disturb", "Keeps a coworker at arm's length", 30],
      ["▲", "Focus Mode", "Lo-fi beats, three hours of deep work", 15],
    ],
    rows: [
      ["black", "Wired", "40mm", "common", "The cable is tangled. It is always tangled. Science cannot explain."],
      ["white", "Wireless", "40mm", "uncommon", "Battery at two percent right when the meeting starts."],
      [
        "anc",
        "Noise Cancelling",
        "50mm",
        "rare",
        "Cancels the open office. Cannot cancel the Monday meeting.",
        { g: "ANC" },
      ],
    ],
  },
  {
    col: "deskgear",
    model: "s2-laptop",
    name: "Office Laptop",
    type: "Desk Gear · Notebook computer · 14 inch",
    label: "RAM",
    grade: "ALUMINIUM",
    moves: [
      ["◎", "Boot Up", "Ready in two minutes, if it feels like it", 30],
      ["▲", "Update Later", "Postponed again. The restart survives", 15],
    ],
    rows: [
      ["grey", "Basic", "8GB", "common", "Fan sounds like a tiny helicopter. Warms the lap and the budget."],
      ["silver", "Slim", "16GB", "uncommon", "Thin enough to forget in the taxi. Ask me how I know."],
      ["gamer", "Gamer", "32GB", "rare", "Bought for spreadsheets. Totally. The RGB is for accessibility."],
    ],
  },
  {
    col: "deskgear",
    model: "s2-printer",
    name: "Printer",
    type: "Desk Gear · Printer · A4 · network",
    label: "PPM",
    grade: "TONER",
    moves: [
      ["◎", "Print", "Prints page one. Jams on page two", 30],
      ["■", "Paper Jam", "Stops the whole floor, no warning", 15],
    ],
    rows: [
      ["inkjet", "Inkjet", "8ppm", "common", "The cartridge is empty. The error says it is not."],
      ["laser", "Laser", "30ppm", "uncommon", "Prints fast. Jams faster. Smells like a hot Tuesday."],
      [
        "copier",
        "Copier",
        "45ppm",
        "rare",
        "Scans, faxes, copies and judges. The only fax machine left.",
        { g: "ALL-IN-ONE" },
      ],
      [
        "last",
        "",
        "1ppm",
        "mythic",
        "It prints on the first try. Nobody has dared to touch it since.",
        { n: "The Last Working Printer", g: "BLESSED" },
      ],
    ],
  },
  {
    col: "deskgear",
    model: "s2-desk",
    name: "Desk",
    type: "Desk Gear · Furniture · work desk · cable tray",
    label: "WIDTH",
    grade: "LAMINATE",
    moves: [
      ["■", "Cover", "Hides the snacks from the manager", 30],
      ["◎", "Drawer", "Holds the cable you will need in 2031", 15],
    ],
    rows: [
      ["wood", "Wood Top", "120cm", "common", "Knocked, scratched and signed by three generations of interns."],
      ["white", "White", "140cm", "common", "Clean for one hour a week. Fridays, right before the visit."],
      [
        "standing",
        "Standing",
        "160cm",
        "uncommon",
        "Goes up to stand. Stays down to sit. Mostly stays down.",
        { g: "MOTORISED" },
      ],
      ["corner", "Corner L", "180cm", "rare", "Two desks in one. Space for a plant and a small ego.", { g: "OAK" }],
    ],
  },
  {
    col: "deskgear",
    model: "s2-chair",
    name: "Office Chair",
    type: "Desk Gear · Seating · swivel · gas lift",
    label: "LOAD",
    grade: "FABRIC",
    moves: [
      ["▲", "Swivel", "Spins to face the person who said meeting", 30],
      ["■", "Lean Back", "Rests the spine, loses the argument", 15],
    ],
    rows: [
      ["task", "Task", "100kg", "common", "Squeaks on every spin. It has been telling you something."],
      ["mesh", "Mesh", "120kg", "uncommon", "Airy. Keeps the back cool and the budget warm.", { g: "MESH" }],
      ["boss", "Boss", "150kg", "epic", "Leather and chrome. Reclines exactly as far as the budget.", { g: "LEATHER" }],
    ],
  },
  {
    col: "deskgear",
    model: "s2-lamp",
    name: "Desk Lamp",
    type: "Desk Gear · Lighting · LED · adjustable arm",
    label: "WATT",
    grade: "ALUMINIUM",
    moves: [
      ["◎", "Spotlight", "Lights the page and the guilt", 30],
      ["▲", "Warm Glow", "Makes midnight work look cosy", 15],
    ],
    rows: [
      ["led", "LED", "9W", "common", "Bright enough to proofread. Not enough to find the pen."],
      [
        "banker",
        "Banker",
        "25W",
        "uncommon",
        "Green glass, brass chain. Every signed contract looks richer.",
        { g: "BRASS" },
      ],
      ["ring", "Ring Light", "18W", "rare", "For video calls. The one tie in the closet is thankful."],
    ],
  },
  {
    col: "deskgear",
    model: "s2-fan",
    name: "Mini Fan",
    type: "Desk Gear · Cooling · USB powered · 3 speeds",
    label: "SPEED",
    grade: "ABS",
    moves: [
      ["▲", "Breeze", "Cools one person and moves every paper", 30],
      ["◎", "Oscillate", "Sweeps the desk, forgets the cable", 15],
    ],
    rows: [
      ["white", "USB", "3-speed", "common", "Spins at a whisper. Blows papers off the desk, quietly."],
      ["blue", "Clip-On", "2-speed", "uncommon", "Clipped to the monitor. Has never once pointed at you."],
      [
        "turbo",
        "Turbo",
        "5-speed",
        "rare",
        "Louder than the air-con. Cools a face and ruins a call.",
        { g: "METAL BLADE" },
      ],
    ],
  },

  {
    col: "deskgear",
    model: "s2-earphones",
    name: "Earphones",
    type: "Desk Gear · Audio · in-ear · 10 mm driver",
    label: "DRIVER",
    grade: "SILICONE",
    moves: [
      ["◎", "Bass Drop", "Mutes the open office, mostly", 30],
      ["▲", "Pairing", "Connects to the wrong phone on try one", 15],
    ],
    rows: [
      ["wired", "Wired", "10mm", "common", "The cable knots itself in a pocket overnight. Nobody saw it happen."],
      ["buds", "Wireless", "11mm", "uncommon", "One bud is always in the other pocket. The case is on the desk."],
      ["pro", "Pro Case", "12mm", "rare", "Cancels noise and, for a minute, the whole meeting.", { g: "ANC" }],
    ],
  },
  {
    col: "deskgear",
    model: "s2-speaker",
    name: "Bluetooth Speaker",
    type: "Desk Gear · Audio · portable · 12 h battery",
    label: "WATT",
    grade: "FABRIC",
    moves: [
      ["▲", "Bass Boost", "Shakes the cups in the pantry", 30],
      ["◎", "Pair Up", "Plays the playlist nobody chose", 15],
    ],
    rows: [
      ["box", "Pocket", "5W", "common", "Small, loud and always at one percent. Rescued by a stray cable."],
      ["tube", "Tube", "20W", "uncommon", "Stands up like a thermos and sings off-key at lunch."],
      [
        "rugged",
        "Rugged",
        "40W",
        "rare",
        "Waterproof, shockproof, pantry-proof. Karaoke-proof, so far.",
        { g: "RUBBER" },
      ],
    ],
  },

  // ---- Stationery ----
  {
    col: "stationery",
    model: "s2-pen",
    name: "Pen",
    type: "Stationery · Writing · 0.7 mm tip",
    label: "TIP",
    grade: "PLASTIC",
    moves: [
      ["◎", "Sign", "One signature. Nobody checks it", 30],
      ["■", "Click", "Clicks in meetings, loud and proud", 15],
    ],
    rows: [
      ["blue", "Blue", "0.7mm", "common", "Chewed on both ends. Still the best pen in the building."],
      ["black", "Black", "0.5mm", "common", "Borrowed in 2021, never to return."],
      ["gel", "Gel", "0.38mm", "uncommon", "Writes smooth. Smudges on the left hand, always.", { g: "GEL INK" }],
      [
        "fountain",
        "Fountain",
        "Fine",
        "epic",
        "For signing contracts. Leaks on the one white shirt.",
        { g: "GOLD NIB" },
      ],
    ],
  },
  {
    col: "stationery",
    model: "s2-pencil",
    name: "Pencil",
    type: "Stationery · Writing · graphite · wood case",
    label: "LEAD",
    grade: "WOOD",
    moves: [
      ["◎", "Sketch", "Draws the idea, then draws it again", 30],
      ["■", "Sharpen", "Gets shorter, gets sharper, gets lost", 15],
    ],
    rows: [
      ["hb", "HB", "HB", "common", "Chewed, sharpened and abandoned. The circle of life, in yellow."],
      ["black", "2B", "2B", "common", "For exams, drafts and very confident mistakes."],
      ["mech", "Mechanical", "0.5mm", "uncommon", "Clicks in meetings. The lead breaks every time.", { g: "METAL" }],
    ],
  },
  {
    col: "stationery",
    model: "s2-notebook",
    name: "Notebook",
    type: "Stationery · Paper · A5 · ruled pages",
    label: "PAGES",
    grade: "PAPER",
    moves: [
      ["◎", "Take Notes", "Writes it down, never reads it again", 30],
      ["■", "To-Do", "A list longer than the notebook", 15],
    ],
    rows: [
      ["blue", "Spiral", "80", "common", "Full of meeting notes, doodles and one lunch order."],
      ["red", "Paradise", "100", "common", "Red, with the logo. Handed out in the first week. Used for grocery lists."],
      ["black", "Hardcover", "160", "uncommon", "Looks serious. Contains a drawing of a fish.", { g: "HARDCOVER" }],
      ["brown", "Leather", "200", "rare", "For the person who writes ideas that never get done.", { g: "LEATHER" }],
    ],
  },
  {
    col: "stationery",
    model: "s2-sticky",
    name: "Sticky Notes",
    type: "Stationery · Memo pad · repositionable adhesive",
    label: "SHEETS",
    grade: "PAPER",
    moves: [
      ["◎", "Remind", "Sticks to the monitor, stays forever", 30],
      ["■", "Passive Note", "Leaves a message that says please", 15],
    ],
    rows: [
      ["yellow", "Yellow", "100", "common", "Stuck to the monitor. Says call back. Nobody knows who."],
      ["pink", "Pink", "100", "common", "For the important stuff, or just the pretty stuff."],
      ["neon", "Neon", "150", "uncommon", "Glows. Everything urgent glows, and so does the stress."],
      [
        "cube",
        "Memo Cube",
        "400",
        "rare",
        "A whole cube of paper. Enough for every reminder you will ignore.",
        { g: "PAD" },
      ],
    ],
  },
  {
    col: "stationery",
    model: "s2-scissors",
    name: "Scissors",
    type: "Stationery · Cutting · stainless blades · 18 cm",
    label: "BLADE",
    grade: "STEEL",
    moves: [
      ["◎", "Snip", "Cuts the paper, and the cable you needed", 30],
      ["■", "Open Parcel", "Opens the box, then the argument", 15],
    ],
    rows: [
      ["red", "Red", "18cm", "common", "Dull, but the only pair on the floor. Guarded by finance."],
      [
        "black",
        "Heavy Duty",
        "21cm",
        "uncommon",
        "Cuts cardboard, cable ties and the odd long weekend.",
        { g: "TITANIUM" },
      ],
      ["blue", "Left-Handed", "18cm", "rare", "Nobody has seen it used. A minority holds the secret.", { g: "SS 420" }],
    ],
  },
  {
    col: "stationery",
    model: "s2-stapler",
    name: "Stapler",
    type: "Stationery · Fastener · 24/6 staples · 20 sheets",
    label: "SHEETS",
    grade: "STEEL",
    moves: [
      ["■", "Clamp", "Binds the report to the nearest thumb", 30],
      ["◎", "Jam", "Misfires at the worst deadline", 15],
    ],
    rows: [
      ["black", "Black", "20", "common", "Runs out of staples at the last page of the contract.", { first: true }],
      ["red", "Red", "20", "common", "Somebody wrote their name on it. Nobody has ever found theirs."],
      ["mini", "Mini", "10", "uncommon", "Small, cute and gone from the desk by Wednesday."],
      [
        "steel",
        "Heavy Duty",
        "60",
        "rare",
        "Punches through a whole contract and a small fortune.",
        { g: "CAST IRON" },
      ],
      [
        "gold",
        "Golden",
        "1000",
        "legendary",
        "Awarded for ten years of service. Has never been out of staples.",
        { n: "Golden Stapler", g: "24K PLATED" },
      ],
    ],
  },

  {
    col: "stationery",
    model: "s2-ruler",
    name: "Ruler",
    type: "Stationery · Measuring · 30 cm · metric and inch",
    label: "LENGTH",
    grade: "PLASTIC",
    moves: [
      ["◎", "Measure", "Draws a line almost as straight as the plan", 30],
      ["■", "Edge", "Doubles as a letter opener and a back scratcher", 15],
    ],
    rows: [
      ["plastic", "Plastic", "30cm", "common", "Clear, scratched and missing its first centimetre since 2017."],
      [
        "steel",
        "Steel",
        "30cm",
        "uncommon",
        "Cold, straight and sharp enough to cut the meeting short.",
        { g: "STEEL" },
      ],
      ["wood", "Wooden", "30cm", "common", "School-days wood, chewed at one end. It was never actually 30 cm."],
    ],
  },
  {
    col: "stationery",
    model: "s2-geometry",
    name: "Geometry Set",
    type: "Stationery · Drawing · geometry tools",
    label: "TYPE",
    grade: "PLASTIC",
    moves: [
      ["◎", "Draw", "Finds the angle, not the answer", 30],
      ["■", "Trace", "Copies the shape, the mistake and the coffee ring", 15],
    ],
    rows: [
      [
        "square",
        "",
        "45-90",
        "common",
        "A triangle for the one drawing that needed it, in a drawer ever since.",
        { n: "Set Square" },
      ],
      [
        "protractor",
        "",
        "180deg",
        "common",
        "Measures an angle. Nobody has asked for an angle since school.",
        { n: "Protractor" },
      ],
      [
        "compass",
        "",
        "12cm",
        "uncommon",
        "Draws a perfect circle, then pokes the one finger holding it.",
        { n: "Compass", g: "STEEL" },
      ],
    ],
  },
  {
    col: "stationery",
    model: "s2-tapedisp",
    name: "Tape Dispenser",
    type: "Stationery · Tape · desktop · 19 mm",
    label: "TAPE",
    grade: "ABS",
    moves: [
      ["■", "Seal", "Closes the box, and the argument", 30],
      ["◎", "Lost End", "Hides the tape end for a full ten minutes", 15],
    ],
    rows: [
      ["black", "Desktop", "19mm", "common", "The end of the tape is always lost. The roll is always almost full."],
      [
        "heavy",
        "Heavy",
        "25mm",
        "uncommon",
        "A heavy base so it stays put while the tape fights back.",
        { g: "CAST IRON" },
      ],
    ],
  },
  {
    col: "stationery",
    model: "s2-highlighter",
    name: "Highlighter",
    type: "Stationery · Marker · chisel tip · fluorescent",
    label: "INK",
    grade: "PLASTIC",
    moves: [
      ["◎", "Mark It", "Turns the whole page yellow, then no line stands out", 30],
      ["■", "Bleed", "Goes through to the next page, and the one after", 15],
    ],
    rows: [
      ["yellow", "Yellow", "4mm", "common", "Every important line is now yellow. So nothing is, again."],
      ["pink", "Pink", "4mm", "common", "Pink for the second reading. The first reading is a rumour."],
    ],
  },
  {
    col: "stationery",
    model: "s2-eraser",
    name: "Eraser",
    type: "Stationery · Eraser · vinyl · dust-free",
    label: "SIZE",
    grade: "VINYL",
    moves: [
      ["■", "Rub Out", "Removes the mistake, leaves a grey smudge", 30],
      ["◎", "Crumbs", "Leaves a little pile of regrets on the desk", 15],
    ],
    rows: [
      ["white", "White", "4cm", "common", "Rubbed down to a stub, thanks to a long afternoon of corrections."],
      ["kneaded", "Kneaded", "5cm", "uncommon", "Squishy grey putty. Fidget toy first, eraser second.", { g: "PUTTY" }],
    ],
  },
  {
    col: "stationery",
    model: "s2-sharpener",
    name: "Pencil Sharpener",
    type: "Stationery · Sharpener · metal · single hole",
    label: "HOLE",
    grade: "METAL",
    moves: [
      ["■", "Sharpen", "One point, perfectly sharp, three centimetres shorter", 30],
      ["◎", "Shavings", "A neat spiral for the bin, and one for the carpet", 15],
    ],
    rows: [["metal", "", "8mm", "common", "Gets the pencil sharp and the bin full. The blade has not been changed."]],
  },
  {
    col: "stationery",
    model: "s2-marker",
    name: "Whiteboard Marker",
    type: "Stationery · Marker · bullet tip · dry-erase",
    label: "INK",
    grade: "PLASTIC",
    moves: [
      ["◎", "Brainstorm", "Draws one box, six arrows and a lot of hope", 30],
      ["■", "Dry Out", "Dies the second the meeting really starts", 15],
    ],
    rows: [
      ["black", "Black", "2mm", "common", "Half dry, and the cap lands under the sofa every single meeting."],
      [
        "set",
        "Four Colours",
        "4pc",
        "uncommon",
        "Four colours, one still wet. Never the red one. Never the red.",
        { g: "DRY-ERASE" },
      ],
    ],
  },
  {
    col: "stationery",
    model: "s2-holepunch",
    name: "Hole Punch",
    type: "Stationery · Punch · 2 holes · 12 sheets",
    label: "SHEETS",
    grade: "STEEL",
    moves: [
      ["■", "Punch", "Two neat holes and one pile of confetti", 30],
      ["◎", "Align", "Lines up every page but the last", 15],
    ],
    rows: [["grey", "", "12", "uncommon", "Its tray is full of little paper moons from last year's audit."]],
  },
  {
    col: "stationery",
    model: "s2-gluestick",
    name: "Glue Stick",
    type: "Stationery · Adhesive · acid-free · 21 g",
    label: "WEIGHT",
    grade: "PVA",
    moves: [
      ["■", "Stick", "Holds the form to the form", 30],
      ["◎", "Dry Out", "The cap was left off, as always", 15],
    ],
    rows: [["purple", "", "21g", "common", "Goes on purple, dries clear. Works until the cap goes missing."]],
  },
  {
    col: "stationery",
    model: "s2-correction",
    name: "Correction Tape",
    type: "Stationery · Correction · 5 mm x 8 m",
    label: "LENGTH",
    grade: "PLASTIC",
    moves: [
      ["■", "Cover Up", "Hides the typo, and keeps the secret", 30],
      ["◎", "Snap", "The tape breaks halfway through the line", 15],
    ],
    rows: [["white", "", "8m", "uncommon", "Wipes away the wrong date, then the right one. Repeat on Friday."]],
  },
  {
    col: "stationery",
    model: "s2-pushpins",
    name: "Push Pins",
    type: "Stationery · Fasteners · board pins · box of 50",
    label: "QTY",
    grade: "STEEL",
    moves: [
      ["■", "Pin Up", "Posts the memo, then the memo's memo", 30],
      ["◎", "Barefoot", "A lone pin under the chair finds a heel", 15],
    ],
    rows: [["colour", "", "50", "common", "Fifty in the box, five on the board, forty-five under the carpet."]],
  },
  {
    col: "stationery",
    model: "s2-rubberbands",
    name: "Rubber Bands",
    type: "Stationery · Elastic · natural rubber · assorted",
    label: "QTY",
    grade: "RUBBER",
    moves: [
      ["■", "Bundle", "Gathers the receipts in one snappy hug", 30],
      ["◎", "Ping", "Flies across the room, lands in the boss's coffee", 15],
    ],
    rows: [["yellow", "", "100", "common", "A hundred in a bag. Ninety-nine will snap the day you need them."]],
  },

  // ---- Paper & Filing ----
  {
    col: "paperwork",
    model: "s2-bizcard",
    name: "Business Cards",
    type: "Paper & Filing · Cards · 90 x 55 mm · 350 gsm",
    label: "QTY",
    grade: "350 GSM",
    moves: [
      ["◎", "Network", "Swaps one card for a promise to call", 30],
      ["■", "Pocket", "Gets lost in a jacket and found at a wedding", 15],
    ],
    rows: [
      ["stack", "Stack", "100", "common", "A hundred cards, ninety-nine of them still waiting for a handshake."],
      [
        "holder",
        "Holder",
        "20",
        "uncommon",
        "A steel case for twenty cards. Opens with a very important click.",
        { g: "STEEL" },
      ],
    ],
  },
  {
    col: "paperwork",
    model: "s2-paperclips",
    name: "Paper Clips",
    type: "Paper & Filing · Clips · wire · box of 100",
    label: "QTY",
    grade: "STEEL",
    moves: [
      ["■", "Clip", "Holds three pages and a nervous breakdown", 30],
      ["◎", "Unbend", "Becomes a tiny tool for every locked drawer", 15],
    ],
    rows: [
      ["steel", "Steel", "100", "common", "Starts as a clip, ends as a straight wire in a desk drawer."],
      [
        "colour",
        "Colour",
        "100",
        "uncommon",
        "Colour-coded by someone who then left for another company.",
        { g: "COATED" },
      ],
    ],
  },
  {
    col: "paperwork",
    model: "s2-binder",
    name: "Ring Binder",
    type: "Paper & Filing · Binder · A4 · 2 rings · spine label",
    label: "RINGS",
    grade: "PVC",
    moves: [
      ["■", "File Away", "Gives every paper a home, then forgets which", 30],
      ["◎", "Heavy", "Weighs the same as the whole quarter", 15],
    ],
    rows: [
      ["blue", "Blue", "2", "common", "Its spine says Misc. It has never been mislabelled."],
      [
        "black",
        "Black",
        "4",
        "uncommon",
        "Four rings of important things nobody has opened since March.",
        { g: "HARDBOARD" },
      ],
    ],
  },
  {
    col: "paperwork",
    model: "s2-folder",
    name: "Folder",
    type: "Paper & Filing · Folder · A4 · tabbed",
    label: "TAB",
    grade: "PAPER",
    moves: [
      ["■", "Contain", "Keeps the contract out of the rain", 30],
      ["◎", "Misfile", "Hides in the wrong drawer for a decade", 15],
    ],
    rows: [
      ["manila", "Manila", "A4", "common", "The colour of every office since 1950. Smells like the archive room."],
      [
        "plastic",
        "Plastic",
        "A4",
        "uncommon",
        "Clear and bendy, with a button. Holds the lunch receipt and the plan.",
        { g: "PP" },
      ],
    ],
  },
  {
    col: "paperwork",
    model: "s2-envelope",
    name: "Envelope",
    type: "Paper & Filing · Mail · C6 · gummed flap",
    label: "SIZE",
    grade: "PAPER",
    moves: [
      ["◎", "Seal", "Licks the flap, tastes the fine print", 30],
      ["■", "Deliver", "Arrives a week after the deadline", 15],
    ],
    rows: [
      ["white", "White", "C6", "common", "Holds a letter that says see attached. Nothing is attached."],
      [
        "red",
        "Red Packet",
        "9cm",
        "uncommon",
        "Lucky red, gold trim. Opened with more hope than the payslip.",
        { g: "RED PAPER" },
      ],
    ],
  },
  {
    col: "paperwork",
    model: "s2-datestamp",
    name: "Date Stamp",
    type: "Paper & Filing · Stamp · self-inking · rotating date",
    label: "INK",
    grade: "RUBBER",
    moves: [
      ["■", "Received", "Thump. It's official now, and also late", 30],
      ["◎", "Back-Date", "Turns the dial. The calendar does not mind", 15],
    ],
    rows: [
      ["black", "Received", "BLACK", "common", "Always stuck on the day somebody started this job."],
      ["red", "Paid", "RED", "uncommon", "Red, round and the only thing in finance that smiles."],
    ],
  },
  {
    col: "paperwork",
    model: "s2-inkpad",
    name: "Ink Pad",
    type: "Paper & Filing · Stamp pad · 8 x 5 cm · tin",
    label: "INK",
    grade: "TIN",
    moves: [
      ["■", "Re-ink", "Soaks the stamp, stains the thumb", 30],
      ["◎", "Dry Out", "Needs a drop of water and a lot of faith", 15],
    ],
    rows: [["blue", "", "BLUE", "common", "Blue thumb, blue shirt, blue contract. Everything is official now."]],
  },
  {
    col: "paperwork",
    model: "s2-organizer",
    name: "Desk Organizer",
    type: "Paper & Filing · Tidy · pen cups · tray · tiered",
    label: "SLOTS",
    grade: "MESH",
    moves: [
      ["■", "Sort", "A place for everything, except the tape", 30],
      ["◎", "Cover", "Hides the clutter under a tidy lid", 15],
    ],
    rows: [
      ["mesh", "Mesh", "5", "common", "Five slots, four of them for pens that no longer write."],
      ["wood", "Wood", "7", "uncommon", "Wooden and calm. It makes the mess look like a choice.", { g: "BAMBOO" }],
    ],
  },

  // ---- Tools & Workshop ----
  {
    col: "tools",
    model: "s2-screwdriver",
    name: "Screwdriver",
    type: "Tools & Workshop · Hand tool · insulated handle",
    label: "TIP",
    grade: "STEEL",
    moves: [
      ["■", "Turn", "Tightens one screw, strips the next", 30],
      ["◎", "Pry", "Opens the paint can it was never meant to open", 15],
    ],
    rows: [
      ["flat", "Flat", "5.5mm", "common", "Used on every screw but the one it was bought for."],
      ["phillips", "Phillips", "PH2", "common", "Strips the screw politely, then asks for a bigger one."],
      [
        "set",
        "",
        "12pc",
        "uncommon",
        "Twelve tips, nine in the right slot, and three gone since the last move.",
        { n: "Screwdriver Set", g: "CR-V" },
      ],
    ],
  },
  {
    col: "tools",
    model: "s2-toolbox",
    name: "Toolbox",
    type: "Tools & Workshop · Storage · carry handle · tray",
    label: "SIZE",
    grade: "STEEL",
    moves: [
      ["■", "Carry", "Carries every tool but the one needed", 30],
      ["◎", "Rattle", "Announces the maintenance guy from two floors away", 15],
    ],
    rows: [
      ["red", "Red", "16in", "common", "Red, dented, with a half-finished plan to organise it on the lid."],
      [
        "plastic",
        "Plastic",
        "19in",
        "uncommon",
        "Clicks shut, pops open, and nothing inside has been the same since.",
        { g: "HDPE" },
      ],
      [
        "chest",
        "Chest",
        "26in",
        "rare",
        "Rolling chest of drawers. Holds every tool and one lonely sandwich.",
        { g: "STEEL" },
      ],
    ],
  },
  {
    col: "tools",
    model: "s2-pliers",
    name: "Pliers",
    type: "Tools & Workshop · Hand tool · 8 inch · insulated grip",
    label: "JAW",
    grade: "CR-V",
    moves: [
      ["■", "Grip", "Holds the wire, the nut and the bad mood", 30],
      ["◎", "Cut", "Snips the one cable that mattered", 15],
    ],
    rows: [
      ["combo", "Combination", "8in", "common", "Grips, bends, cuts and loses itself in the toolbox every other week."],
      [
        "needle",
        "Needle-Nose",
        "6in",
        "uncommon",
        "Reaches into the tiny places where the screw fell and stayed.",
        { g: "CR-V" },
      ],
    ],
  },
  {
    col: "tools",
    model: "s2-wrench",
    name: "Adjustable Wrench",
    type: "Tools & Workshop · Hand tool · 10 inch · slide jaw",
    label: "JAW",
    grade: "CR-V",
    moves: [
      ["■", "Torque", "Turns the stubborn nut with one dramatic grunt", 30],
      ["◎", "Slip", "Rounds the bolt off at the very last quarter turn", 15],
    ],
    rows: [
      ["steel", "Steel", "30mm", "common", "Adjusts to every size except the one actually needed."],
      [
        "chrome",
        "Chrome",
        "34mm",
        "uncommon",
        "Shiny enough to check your hair in. Still rounds the corners.",
        { g: "CHROME" },
      ],
      [
        "gold",
        "",
        "36mm",
        "legendary",
        "Presented to the plumber who fixed the main pipe without once swearing.",
        { n: "Golden Wrench", g: "24K PLATED" },
      ],
    ],
  },
  {
    col: "tools",
    model: "s2-hammer",
    name: "Hammer",
    type: "Tools & Workshop · Hand tool · 16 oz · claw",
    label: "WEIGHT",
    grade: "STEEL",
    moves: [
      ["■", "Strike", "One nail in, two thumbs out", 30],
      ["◎", "Claw", "Pulls the nail you just hammered in", 15],
    ],
    rows: [
      ["claw", "Claw", "16oz", "common", "Hangs a picture in five seconds. The wall needs another ten days."],
      [
        "mallet",
        "Rubber Mallet",
        "12oz",
        "uncommon",
        "Bangs without leaving a mark, apart from one neighbour complaint.",
        { g: "RUBBER" },
      ],
    ],
  },
  {
    col: "tools",
    model: "s2-knife",
    name: "Utility Knife",
    type: "Tools & Workshop · Cutter · snap-off blade · 18 mm",
    label: "BLADE",
    grade: "STEEL",
    moves: [
      ["■", "Slice", "Opens the box, the tape and the sticker you wanted to keep", 30],
      ["◎", "Snap Off", "A new edge every time, and one more lost blade", 15],
    ],
    rows: [
      ["yellow", "", "18mm", "common", "Extends, retracts and always cuts the cardboard, never the thumb. Almost."],
    ],
  },
  {
    col: "tools",
    model: "s2-drill",
    name: "Drill",
    type: "Tools & Workshop · Power tool · chuck 13 mm · keyless",
    label: "POWER",
    grade: "STEEL",
    moves: [
      ["■", "Bore", "Makes a hole in the wall and a bigger one in the plan", 30],
      ["▲", "Hammer Mode", "Wakes the whole floor, and the dog next door", 15],
    ],
    rows: [
      ["corded", "Corded", "600W", "common", "The cable is always two metres short. It always has been."],
      [
        "cordless",
        "Cordless",
        "18V",
        "rare",
        "Cuts the cord, and the battery lasts exactly one wall.",
        { g: "LI-ION" },
      ],
      [
        "pro",
        "",
        "20V",
        "epic",
        "Brushless, two batteries, a bag of bits. Drills through the budget.",
        { n: "Cordless Drill Pro", g: "LI-ION" },
      ],
    ],
  },
  {
    col: "tools",
    model: "s2-level",
    name: "Spirit Level",
    type: "Tools & Workshop · Measuring · 60 cm · 3 vials",
    label: "LENGTH",
    grade: "ALUMINIUM",
    moves: [
      ["◎", "Level", "Proves the shelf is straight. The floor disagrees", 30],
      ["■", "Bubble", "Sits dead centre. Never yours", 15],
    ],
    rows: [
      ["yellow", "Yellow", "60cm", "common", "The bubble says straight. The wall says it knows better."],
      [
        "alu",
        "Aluminium",
        "120cm",
        "uncommon",
        "Long, true and always leaned against the one wobbly door.",
        { g: "ALUMINIUM" },
      ],
    ],
  },
  {
    col: "tools",
    model: "s2-multimeter",
    name: "Multimeter",
    type: "Tools & Workshop · Electrical · digital · CAT III",
    label: "VOLT",
    grade: "ABS",
    moves: [
      ["◎", "Probe", "Finds the dead wire, and one live surprise", 30],
      ["▲", "Beep", "Beeps at continuity and at a very long silence", 15],
    ],
    rows: [
      [
        "digital",
        "Digital",
        "600V",
        "rare",
        "Tells you the socket is dead. Always check twice, always.",
        { g: "CAT III" },
      ],
    ],
  },
  {
    col: "tools",
    model: "s2-crimper",
    name: "Cable Tools",
    type: "Tools & Workshop · Cable tools · nylon ties · crimp tool",
    label: "QTY",
    grade: "NYLON",
    moves: [
      ["■", "Bundle", "Tames the cables. The cables remember", 30],
      ["◎", "Crimp", "Squeezes the plug on, and the finger too", 15],
    ],
    rows: [
      [
        "ties",
        "",
        "100",
        "common",
        "A hundred ties, fifty spent on the first bundle, one wasted.",
        { n: "Cable Ties" },
      ],
      [
        "crimper",
        "",
        "RJ45",
        "uncommon",
        "Clamps eight tiny wires into place, and then the network is blamed.",
        { n: "Cable Crimper", g: "STEEL" },
      ],
    ],
  },
  {
    col: "tools",
    model: "s2-hexkeys",
    name: "Hex Key Set",
    type: "Tools & Workshop · Hand tool · L-keys · 9 sizes",
    label: "SIZE",
    grade: "CR-V",
    moves: [
      ["■", "Allen", "Assembles the flat-pack furniture, mostly", 30],
      ["◎", "Wrong Size", "Always the one size missing from the pouch", 15],
    ],
    rows: [
      [
        "set",
        "",
        "9pc",
        "uncommon",
        "Came with the desk, outlived the desk and still opens the wrong bolt.",
        { n: "Hex Key Set", g: "CR-V" },
      ],
    ],
  },

  // ---- Safety & Workwear ----
  {
    col: "safety",
    model: "s2-sandals",
    name: "Sandals",
    type: "Safety & Workwear · Footwear · rubber sole",
    label: "SIZE",
    grade: "RUBBER",
    moves: [
      ["▲", "Step", "Quiet on the carpet, loud on the tiles", 30],
      ["◎", "Squeak", "Announces every arrival at the back door", 15],
    ],
    rows: [
      [
        "slide",
        "",
        "42",
        "common",
        "Slide on, slide out. Worn to the meeting that was supposed to be a call.",
        { n: "Slide Sandals" },
      ],
      [
        "flip",
        "",
        "41",
        "common",
        "Thong-style and loud on the stairs. A holiday for two out of five days.",
        { n: "Flip-Flops" },
      ],
      [
        "safety",
        "",
        "43",
        "uncommon",
        "Steel toe, rubber sole, buckle. Office-approved in every way but one.",
        { n: "Safety Sandals", g: "STEEL TOE" },
      ],
    ],
  },
  {
    col: "safety",
    model: "s2-vest",
    name: "Hi-Vis Vest",
    type: "Safety & Workwear · High-visibility · reflective tape",
    label: "SIZE",
    grade: "POLYESTER",
    moves: [
      ["◎", "Be Seen", "Stands out in any hall, and every photo", 30],
      ["■", "Zip", "Zips up, and the bag of snacks inside", 15],
    ],
    rows: [
      ["yellow", "Yellow", "L", "common", "Bright enough to find in the dark, which is rather the point."],
      [
        "orange",
        "Orange",
        "XL",
        "uncommon",
        "Safety orange. The only colour never lost in the warehouse.",
        { g: "CLASS 2" },
      ],
    ],
  },
  {
    col: "safety",
    model: "s2-mask",
    name: "Dust Mask",
    type: "Safety & Workwear · Respiratory · FFP2 · ear loops",
    label: "RATING",
    grade: "FFP2",
    moves: [
      ["■", "Filter", "Stops the dust, and the small talk", 30],
      ["◎", "Fog Up", "Fogs the glasses at the first deep breath", 15],
    ],
    rows: [
      ["paper", "FFP2", "FFP2", "common", "Folds nicely, fits badly and makes every sneeze a private matter."],
      [
        "resp",
        "Respirator",
        "P100",
        "uncommon",
        "Twin filters, a rubber face and the look of an unemployed scientist.",
        { g: "P100" },
      ],
    ],
  },
  {
    col: "safety",
    model: "s2-flashlight",
    name: "Flashlight",
    type: "Safety & Workwear · Lighting · LED · rechargeable",
    label: "LUMEN",
    grade: "ALUMINIUM",
    moves: [
      ["◎", "Beam", "Lights the dark, and the one thing you wanted hidden", 30],
      ["■", "Flicker", "Dies the second the power cut ends", 15],
    ],
    rows: [
      ["black", "Black", "300lm", "common", "Last used in a blackout. The batteries have been dead since."],
      [
        "tactical",
        "Tactical",
        "1200lm",
        "rare",
        "A beam that reaches the end of the corridor and the end of a long shift.",
        { g: "6061 ALU" },
      ],
    ],
  },
  {
    col: "safety",
    model: "s2-cones",
    name: "Safety Cones",
    type: "Safety & Workwear · Traffic · PVC · reflective collar",
    label: "HEIGHT",
    grade: "PVC",
    moves: [
      ["■", "Block", "Closes the lane, and the parking space too", 30],
      ["◎", "Stack", "Nests in the corner until the next flood", 15],
    ],
    rows: [
      ["single", "Single", "45cm", "common", "Marks the wet floor, and the spot where someone once slipped."],
      [
        "stack",
        "Stack",
        "70cm",
        "uncommon",
        "A tower of cones. Somebody on the team treats it as a trophy.",
        { g: "NESTED" },
      ],
    ],
  },
  {
    col: "safety",
    model: "s2-eyewash",
    name: "Eyewash Station",
    type: "Safety & Workwear · First aid · wall-mount · 16 L",
    label: "VOL",
    grade: "ABS",
    moves: [
      ["▲", "Rinse", "Fifteen minutes of calm clean water", 30],
      ["◎", "Test Run", "Has not moved since the last drill, until the drill", 15],
    ],
    rows: [
      ["green", "", "16L", "rare", "Hung by the door, tested once a month, hoped for none at all.", { g: "ANSI Z358" }],
    ],
  },

  // ---- Break Room ----
  {
    col: "breakroom",
    model: "s2-tumbler",
    name: "Tumbler",
    type: "Break Room · Drinkware · insulated · lid and straw",
    label: "VOL",
    grade: "STEEL",
    moves: [
      ["▲", "Stay Cold", "Ice lasts until the 5 p.m. exit", 30],
      ["◎", "Sip", "A little one for every slide", 15],
    ],
    rows: [
      ["black", "Matte Black", "500ml", "common", "Lost under the desk. Found by the cleaning crew, every time."],
      ["pink", "Pastel", "500ml", "common", "Matches the sticky notes. Everything on the desk is a set."],
      ["steel", "Steel", "750ml", "uncommon", "Stainless and dented. Survived two drops and one reorg."],
      [
        "big",
        "Big 40oz",
        "1200ml",
        "rare",
        "Half a litre of cold water and a whole personality.",
        { g: "DOUBLE WALL" },
      ],
    ],
  },
  {
    col: "breakroom",
    model: "s2-mug",
    name: "Desk Mug",
    type: "Break Room · Drinkware · ceramic · 300 ml",
    label: "VOL",
    grade: "CERAMIC",
    moves: [
      ["▲", "Top Up", "Warm refill, 10 a.m. meeting", 30],
      ["■", "Coaster", "Leaves one more ring on the contract", 15],
    ],
    rows: [
      ["white", "White", "300ml", "common", "Stained brown inside. A map of every Monday."],
      [
        "enamel",
        "Enamel",
        "350ml",
        "uncommon",
        "Camping style. Has never been camping, has been to Monday.",
        { g: "ENAMEL" },
      ],
      [
        "okayest",
        "",
        "300ml",
        "rare",
        "A gift from the team. Honest, at least. Slightly cracked.",
        { n: "Okayest Employee Mug" },
      ],
    ],
  },
  {
    col: "breakroom",
    model: "s2-cup",
    name: "Plastic Cup",
    type: "Break Room · Disposable · PP plastic · 220 ml",
    label: "VOL",
    grade: "PP",
    moves: [
      ["▲", "Quick Sip", "Cold water, fast, no dishes to wash", 30],
      ["■", "Squish", "Crunches in a nervous grip", 15],
    ],
    rows: [
      ["clear", "Clear", "220ml", "common", "Used once, then somehow lives on the desk for a month."],
      ["red", "Red", "220ml", "common", "Party colour. Only appears at the farewell snack."],
      ["stack", "Stack", "50pc", "uncommon", "A tower of cups. One pull and the whole pantry watches.", { g: "BULK" }],
    ],
  },

  // ---- Toys & Desk Fun ----
  {
    col: "deskfun",
    model: "s2-speedcube",
    name: "Speedcube",
    type: "Toys & Desk Fun · Puzzle · 3x3 · magnetic · stickerless tiles",
    label: "SIZE",
    grade: "ABS",
    moves: [
      ["◎", "Turn", "Cuts the corners, loses the minute", 30],
      ["▲", "Solve", "Done in twelve seconds, then a long silence", 15],
    ],
    rows: [
      [
        "rs3m",
        "",
        "3x3",
        "common",
        "Stickerless, magnetic and quietly judged by everyone who still owns the old one.",
        { n: "RS3M Speedcube", first: true },
      ],
      [
        "pastel",
        "",
        "3x3",
        "common",
        "Pastel tiles. Solved on the third coffee, and then scrambled again.",
        { n: "RS3M Pastel Speedcube" },
      ],
      [
        "v100",
        "",
        "3x3",
        "uncommon",
        "Black body, bright tiles, the sound of a very small thunderstorm.",
        { n: "V100 Speedcube", g: "MAGLEV" },
      ],
      [
        "neon",
        "",
        "3x3",
        "rare",
        "Neon tiles. The one coworker solves it faster than the kettle boils.",
        { n: "V100 Neon Speedcube", g: "MAGLEV" },
      ],
      [
        "limited",
        "",
        "3x3",
        "epic",
        "Limited run, numbered by hand and never once scrambled.",
        { n: "V100 Limited Speedcube", g: "MAGLEV" },
      ],
    ],
  },
  {
    col: "deskfun",
    model: "s2-toycar",
    name: "Toy Car",
    type: "Toys & Desk Fun · Die-cast model · 1:64",
    label: "SCALE",
    grade: "DIE-CAST",
    moves: [
      ["▲", "Zoom", "Rolls off the desk, onto a meeting", 30],
      ["◎", "Park", "Takes the spot nobody wanted", 15],
    ],
    rows: [
      ["red", "Red", "1:64", "common", "Pushed across the keyboard in every dull meeting."],
      ["taxi", "Taxi", "1:64", "common", "Always late. Always the only one you can find in the rain."],
      ["police", "Police", "1:64", "uncommon", "Keeps the desk safe from the open-door snack thieves."],
      [
        "super",
        "Supercar",
        "1:43",
        "rare",
        "Costs more than the desk. Parked beside the stapler.",
        { g: "ZINC ALLOY" },
      ],
    ],
  },
  {
    col: "deskfun",
    model: "s2-plant",
    name: "Desk Plant",
    type: "Toys & Desk Fun · Greenery · potted · low light",
    label: "POT",
    grade: "CERAMIC",
    moves: [
      ["▲", "Photosynthesis", "Turns the desk lamp into good vibes", 30],
      ["■", "Overwater", "Drowns slowly, out of kindness", 15],
    ],
    rows: [
      ["cactus", "Cactus", "8cm", "common", "Needs no water. Same as most of the staff on Mondays."],
      [
        "bamboo",
        "Lucky Bamboo",
        "12cm",
        "uncommon",
        "Brings luck, they said. So far brings only more pots.",
        { g: "BAMBOO" },
      ],
      ["bonsai", "Bonsai", "20cm", "rare", "A tiny tree, a slow temper and a very long trim.", { g: "JUNIPER" }],
    ],
  },
  // ---- Desk Gear: fans (appended, so earlier ids stay put) ----
  {
    col: "deskgear",
    model: "s2-handheld",
    name: "Handheld Fan",
    type: "Desk Gear · Cooling · rechargeable · USB-C",
    label: "SPEED",
    grade: "ABS",
    moves: [
      ["▲", "Quick Breeze", "Cools one face on the walk to the pantry", 30],
      ["◎", "Low Battery", "Dies the moment the lift gets crowded", 15],
    ],
    rows: [
      ["pocket", "Pocket", "3-speed", "common", "Fits in a pocket. Gets forgotten there until the next heatwave."],
      ["pink", "Pastel Pink", "3-speed", "common", "Matches nothing in the office and is borrowed daily anyway."],
      ["blue", "Pastel Blue", "3-speed", "uncommon", "Always at 4 percent. Charges only while you are in a meeting."],
      [
        "uchiwa",
        "",
        "Manual",
        "uncommon",
        "No battery, no cable. The only fan here that never asks for a charger.",
        { n: "Folding Hand Fan", g: "WOOD" },
      ],
      [
        "turbo",
        "Turbo LED",
        "7-speed",
        "uncommon",
        "The display shows 88. Nobody knows the unit, but the meeting did go quiet.",
        { g: "METAL BLADE" },
      ],
    ],
  },
  {
    col: "deskgear",
    model: "s2-neckfan",
    name: "Neck Fan",
    type: "Desk Gear · Cooling · bladeless · wearable",
    label: "SPEED",
    grade: "ABS",
    moves: [
      ["▲", "Neck Chill", "Blows on the collar and the dress code", 30],
      ["◎", "Hair Tangle", "Eats a stray strand, never the lanyard", 15],
    ],
    rows: [
      ["white", "White", "3-speed", "common", "Worn like headphones. Looks like a very small, very calm life jacket."],
      ["mint", "Mint", "3-speed", "common", "Soft colour, hard fight with the lanyard around the same neck."],
      ["black", "Black LED", "4-speed", "uncommon", "Glows on call. Makes the stand-up look like a night shift."],
      ["sport", "Sport", "5-speed", "uncommon", "Built for the gym. Used mostly in the car park at lunch."],
    ],
  },
  {
    col: "deskgear",
    model: "s2-deskfan",
    name: "Desk Fan",
    type: "Desk Gear · Cooling · oscillating · cage guard",
    label: "SPEED",
    grade: "ABS",
    moves: [
      ["▲", "Full Sweep", "Turns every paper into a paper plane", 30],
      ["◎", "Rattle", "A cage ring that hums the whole afternoon", 15],
    ],
    rows: [
      ["white", "Classic White", "3-speed", "common", "Swings left and right like it is saying no to every request."],
      [
        "retro",
        "Retro Metal",
        "2-speed",
        "rare",
        "Heavy, green and loud. Survived three renovations and one fire drill.",
        { n: "Retro Metal Desk Fan", g: "STEEL" },
      ],
      ["tripod", "Tripod", "4-speed", "uncommon", "Folds up, tips over, and goes back to the same corner."],
      [
        "tower",
        "Tower Bladeless",
        "9-speed",
        "epic",
        "No blades, no rattle. Costs a monthly salary and gets used as a coat stand.",
        { n: "Tower Bladeless Fan", g: "ALUMINIUM" },
      ],
    ],
  },
];

const pad = (n: number, w = 3) => String(n).padStart(w, "0");

function build(): { cards: CardDef[]; specs: Record<string, { model: string; mat: string }> } {
  const cards: CardDef[] = [];
  const specs: Record<string, { model: string; mat: string }> = {};
  let no = 0;
  for (const fam of FAMILIES) {
    for (const [mat, tag, stat, rarity, flavor, x] of fam.rows) {
      no += 1;
      const mult = VALUE_MULT[rarity];
      const move = ([icon, name, text, base]: MoveSrc): CardMove => ({
        icon,
        name,
        text,
        value: Math.round((base * mult) / 5) * 5,
      });
      const art = `${fam.model}-${mat}.webp`;
      specs[art] = { model: fam.model, mat };
      cards.push({
        id: `S2-${pad(no)}`,
        no,
        collection: fam.col,
        name: x?.n ?? (tag ? `${fam.name} ${tag}` : fam.name),
        rarity,
        material: x?.g ?? fam.grade,
        stat: { label: fam.label, value: stat },
        typeLine: fam.type,
        moves: [move(fam.moves[0]), move(fam.moves[1])],
        flavor,
        art,
        ...(x?.first ? { firstEdition: true } : {}),
      });
    }
  }
  return { cards, specs };
}

const built = build();
export const SERIES_2: readonly CardDef[] = built.cards;
/** Which model and material each Series 2 art file is rendered from (the build-time pipeline reads this). */
export const ART_SPECS_2: Readonly<Record<string, { model: string; mat: string }>> = built.specs;
