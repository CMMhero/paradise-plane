// Paradise TCG, Series 5 "Stock & Paperwork": the variants a real yard holds (galvanized, low-temperature,
// chrome-moly, dual grade, high yield), valve trims, and the certificates, labels, trucks and office supplies round them.
// Ids and numbers never change once shipped: new cards go at the end or into a later series.
// Only types come from ./cards.ts (erased at runtime), so there is no import cycle.
import type { CardDef, CardMove, CollectionId, Rarity } from "./cards.ts";

/** The collections Series 5 adds; the rest of its cards file under the older ones. */
export const SERIES_5_COLLECTIONS = [
  { id: "certs", name: "Certificates & Papers" },
  { id: "labels", name: "Labels & Markings" },
] as const;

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
    model: "s5-elbow90",
    type: "Fittings · Butt weld · ASME B16.9",
    label: "SCH",
    moves: [
      ["◎", "Long Radius", "Turns in one and a half pipe sizes", 25],
      ["▲", "Bevel Ready", "Arrives with its edges already cut", 15],
    ],
    rows: [
      [
        "galv",
        "Elbow 90° LR Galvanized",
        "WPB HDG",
        "40",
        "common",
        "Zinc rusts first so the steel does not have to. A very loyal coat.",
      ],
      ["frost", "Elbow 90° LR WPL6", "A420 WPL6", "80", "uncommon", "Impact tested at minus 46. The forklift is not."],
      [
        "moly",
        "Elbow 90° LR WP11",
        "A234 WP11",
        "80",
        "rare",
        "One and a quarter chrome, half moly, and preheat before every weld.",
      ],
      [
        "carbon-xxs",
        "Elbow 90° LR XXS",
        "A234 WPB",
        "XXS",
        "common",
        "Seventeen millimetres of wall at NPS 4. The hole is mostly a formality.",
      ],
      [
        "ss",
        "Elbow 90° LR 304/304L",
        "WP304/304L",
        "10S",
        "uncommon",
        "One heat, two grades: low carbon like 304L, strong like 304.",
      ],
    ],
  },
  {
    col: "fittings",
    model: "s5-elbow45",
    type: "Fittings · Butt weld · 45 degree bend",
    label: "SCH",
    moves: [
      ["◎", "Gentle Turn", "Half the bend, less pressure drop", 20],
      ["■", "Offset", "Two of them dodge any column", 15],
    ],
    rows: [
      ["galv", "Elbow 45° Galvanized", "WPB HDG", "40", "common", "Dipped at 450 degrees, so the spangle was free."],
      [
        "carbon-hy",
        "Elbow 45° WPHY 65",
        "A860 WPHY 65",
        "80",
        "rare",
        "The 65 is its yield in ksi. Matches X65 pipe and nobody's budget.",
      ],
    ],
  },
  {
    col: "fittings",
    model: "s5-tee",
    type: "Fittings · Butt weld · ASME B16.9 equal tee",
    label: "SCH",
    moves: [
      ["■", "Fair Share", "Gives the branch as much as the run", 20],
      ["▲", "Smooth Crotch", "The radius there carries the stress", 20],
    ],
    rows: [
      [
        "galv",
        "Tee Galvanized",
        "WPB HDG",
        "40",
        "common",
        "Coated inside and out. Weld it and you must patch the zinc.",
      ],
    ],
  },
  {
    col: "fittings",
    model: "s5-teered",
    type: "Fittings · Butt weld · reducing tee",
    label: "SCH",
    moves: [
      ["■", "Small Branch", "Sends a little of it sideways", 20],
      ["◎", "One Piece", "No branch weld to worry about", 20],
    ],
    rows: [
      [
        "frost",
        "Reducing Tee WPL6",
        "A420 WPL6",
        "80",
        "uncommon",
        "The L is for low temperature. The 6 is for the A333 pipe it marries.",
      ],
    ],
  },
  {
    col: "fittings",
    model: "s5-concred",
    type: "Fittings · Butt weld · concentric reducer",
    label: "SCH",
    moves: [
      ["◎", "Narrow Down", "From big talk to small talk", 20],
      ["▲", "Centred", "Keeps both ends on one line", 15],
    ],
    rows: [
      ["galv", "Con. Reducer Galvanized", "WPB HDG", "40", "common", "Smaller at one end, shiny at both."],
      [
        "moly-22",
        "Con. Reducer WP22",
        "A234 WP22",
        "160",
        "rare",
        "Two and a quarter chrome, one moly. The pressure cooker of reducers.",
      ],
      [
        "ss-347",
        "Con. Reducer 347",
        "A403 WP347",
        "40S",
        "epic",
        "Niobium holds the carbon, so weld heat cannot start corrosion.",
      ],
    ],
  },
  {
    col: "fittings",
    model: "s5-eccred",
    type: "Fittings · Butt weld · eccentric reducer",
    label: "SCH",
    moves: [
      ["◎", "Flat Side Up", "Leaves no air pocket at the pump", 20],
      ["■", "Heavy Wall", "Thick where it matters, which is everywhere", 20],
    ],
    rows: [
      [
        "frost-160",
        "Ecc. Reducer WPL6",
        "A420 WPL6",
        "160",
        "uncommon",
        "One straight side, one sloped, both happy in the cold.",
      ],
    ],
  },
  {
    col: "fittings",
    model: "s5-cap",
    type: "Fittings · Butt weld · ellipsoidal cap",
    label: "SCH",
    moves: [
      ["■", "Dead End", "The line stops here, politely", 20],
      ["◎", "Domed", "A curve holds more than a flat plate", 15],
    ],
    rows: [["frost-xxs", "Pipe Cap WPL6", "A420 WPL6", "XXS", "uncommon", "A very thick hat for a very cold pipe."]],
  },
  {
    col: "fittings",
    model: "s5-bend",
    type: "Pipe bend · Induction bent · coated",
    label: "RADIUS",
    moves: [
      ["◎", "Easy Curve", "Lets the cleaning pig pass", 25],
      ["▲", "Cutback", "Bare ends, kept clean for the weld", 20],
    ],
    rows: [
      [
        "3lpe",
        "Pipe Bend 5D 3LPE",
        "X52 + 3LPE",
        "5D",
        "rare",
        "Epoxy, glue, polyethylene. Dressed for a life underground.",
      ],
    ],
  },
  {
    col: "fittings",
    model: "s5-olet",
    type: "Fittings · Branch outlet · MSS SP-97",
    label: "RATING",
    moves: [
      ["■", "Self Reinforced", "Brings its own metal to the hole", 25],
      ["◎", "Saddle Fit", "Curved to sit on one header size", 15],
    ],
    rows: [
      [
        "weld-frost",
        "Weldolet LF2",
        "A350 LF2",
        "S160",
        "uncommon",
        "A forging that turns a hole in a pipe into a branch.",
      ],
      [
        "sock-frost",
        "Sockolet LF2",
        "A350 LF2",
        "3000#",
        "uncommon",
        "Pull the pipe back 1.6 mm before you weld. It needs room to grow.",
      ],
      ["nipo-xxs", "Nipolet XXS", "A105", "XXS", "common", "Olet and nipple in one forging. One less weld to test."],
    ],
  },
  {
    col: "fittings",
    model: "s5-union",
    type: "Fittings · Threaded union · MSS SP-83",
    label: "CLASS",
    moves: [
      ["◎", "Come Apart", "Opens without turning the pipe", 20],
      ["▲", "Ground Seat", "Metal to metal, no gasket", 20],
    ],
    rows: [
      [
        "frost",
        "Union LF2",
        "A350 LF2",
        "3000#",
        "uncommon",
        "Three pieces that agree to stay together until maintenance.",
      ],
    ],
  },
  {
    col: "fittings",
    model: "s5-hammer",
    type: "Fittings · Wing union · quick make-up",
    label: "CWP",
    moves: [
      ["▲", "Three Lugs", "Tightened by hitting it, on purpose", 25],
      ["◎", "Fast Joint", "Made up before the coffee is", 15],
    ],
    rows: [
      [
        "blue",
        "Hammer Union Fig 206",
        "FORGED",
        "2000 psi",
        "uncommon",
        "The only fitting whose manual asks for a hammer.",
      ],
    ],
  },
  {
    col: "fittings",
    model: "s5-swage",
    type: "Fittings · Swage nipple · MSS SP-95",
    label: "SCH",
    moves: [
      ["◎", "Step Down", "Reduces small bore in one short piece", 15],
      ["■", "Thick Neck", "Leaves metal to cut a thread in", 20],
    ],
    rows: [
      [
        "carbon-ecc",
        "Ecc. Swage Nipple XXS",
        "A234 WPB",
        "XXS",
        "common",
        "Off centre by design. Do not try to straighten it.",
      ],
    ],
  },
  // ---------------------------------------------------------------- flanges
  {
    col: "flanges",
    model: "s5-flange",
    type: "Flanges · ASME B16.5",
    label: "CLASS",
    moves: [
      ["■", "Bolt Up", "Cross pattern, three passes, no shortcuts", 30],
      ["◎", "Face Finish", "Fine grooves that grip the gasket", 15],
    ],
    rows: [
      [
        "so-galv",
        "Slip-On Flange Galvanized",
        "A105 HDG",
        "150#",
        "common",
        "Slides over the pipe, then takes two fillet welds to stay.",
      ],
      [
        "blind-galv",
        "Blind Flange Galvanized",
        "A105 HDG",
        "150#",
        "common",
        "Ends the line and keeps the rain off. Zinc on every side.",
      ],
      [
        "wn-frost",
        "WN Flange LF2 300#",
        "A350 LF2",
        "300#",
        "uncommon",
        "A105 stops at minus 29. This one carries on to minus 46.",
      ],
      [
        "wnrtj-frost",
        "WN Flange RTJ LF2 1500#",
        "A350 LF2",
        "1500#",
        "uncommon",
        "Cold outside, high pressure inside, one steel ring between.",
      ],
      [
        "wn-moly",
        "WN Flange F11 600#",
        "A182 F11 CL2",
        "600#",
        "rare",
        "Turns straw colour in the furnace and keeps the tan.",
      ],
      [
        "wn-moly22",
        "WN Flange F22 1500#",
        "A182 F22 CL3",
        "1500#",
        "rare",
        "For hot hydrogen, where plain carbon steel quietly falls apart.",
      ],
      [
        "wn-f52",
        "WN Flange F52 600#",
        "A694 F52",
        "600#",
        "uncommon",
        "High yield, so it can match thin X52 pipe wall for wall.",
      ],
      [
        "wn-f65",
        "WN Flange F65 900#",
        "A694 F65",
        "900#",
        "rare",
        "Sixty-five ksi before it yields. Longer than most negotiators.",
      ],
      [
        "sw-xxs",
        "SW Flange XXS 1500#",
        "A105",
        "1500#",
        "common",
        "Bored to match XXS pipe. Check the bore, not only the class.",
      ],
      [
        "wnrtj-moly",
        "WN Flange F11 2500#",
        "A182 F11 CL2",
        "2500#",
        "class2500",
        "One pair of these and the pallet files a complaint.",
      ],
    ],
  },
  {
    col: "flanges",
    model: "s5-spacer",
    type: "Flanges · Line blank set · ASME B16.48",
    label: "CLASS",
    moves: [
      ["■", "Swap Over", "Ring for flow, blank for safety", 15],
      ["◎", "Handle Out", "Shows from the walkway which one is in", 15],
    ],
    rows: [
      [
        "carbon",
        "Paddle Blank & Spacer",
        "A516 70",
        "300#",
        "common",
        "Same thickness, so the pipe never has to move for either.",
      ],
    ],
  },
  // ---------------------------------------------------------------- valves
  {
    col: "valves",
    model: "s5-forged",
    type: "Valves · Forged small bore · API 602",
    label: "CLASS",
    moves: [
      ["■", "Shut Off", "Many turns, one clear answer", 25],
      ["◎", "OS&Y", "The stem rises, so you can see it is open", 15],
    ],
    rows: [
      [
        "globe-carbon",
        "Globe Valve SW 800#",
        "A105",
        "800#",
        "common",
        "Built to throttle. Read the arrow before you weld it in.",
      ],
      [
        "gate-weld",
        "Gate Valve Welded Bonnet",
        "A105N",
        "800#",
        "uncommon",
        "The bonnet is welded on. One leak path less, no way back in.",
      ],
      [
        "gate-frost",
        "Gate Valve LF2 800#",
        "A350 LF2",
        "800#",
        "uncommon",
        "Bolted bonnet, four studs, and no fear of frost.",
      ],
    ],
  },
  {
    col: "valves",
    model: "s5-check",
    type: "Valves · Swing check · bolted cover",
    label: "CLASS",
    moves: [
      ["◎", "One Way", "Lets it through, never lets it back", 25],
      ["▲", "Slam", "Everyone hears when the pump trips", 15],
    ],
    rows: [["lcc", "Swing Check LCC", "A352 LCC", "300#", "rare", "The cast answer to LF2. Same cold, more curves."]],
  },
  {
    col: "valves",
    model: "s5-trunnion",
    type: "Valves · Trunnion mounted ball · API 6D",
    label: "CLASS",
    moves: [
      ["■", "Fixed Ball", "The seats move, the ball stays put", 25],
      ["▲", "Gearbox", "Forty turns of the wheel for one quarter", 15],
    ],
    rows: [
      [
        "lcc",
        "Trunnion Ball LCC",
        "A352 LCC",
        "600#",
        "epic",
        "Held top and bottom, so pressure cannot lean on the seat.",
      ],
    ],
  },
  {
    col: "valves",
    model: "s5-trim",
    type: "Valve trim · API 600 trim number",
    label: "TRIM",
    moves: [
      ["◎", "Seat Tight", "Wedge and rings, lapped to match", 20],
      ["▲", "Hard Faced", "Cobalt chrome takes the wear", 20],
    ],
    rows: [
      [
        "8",
        "Gate Trim 8",
        "13CR + CoCr",
        "8",
        "common",
        "13Cr wedge, hard-faced seats. The trim you get when nobody asks.",
      ],
      ["5", "Gate Trim 5", "13CR FULL HF", "5", "uncommon", "Hard facing on both sides of the argument."],
      ["10", "Gate Trim 10", "316", "10", "uncommon", "All 316, no hard facing. Clean service, light duty."],
      ["12", "Gate Trim 12", "316 + CoCr", "12", "rare", "316 with hard-faced seats: a rain coat and steel toes."],
      ["16", "Gate Trim 16", "316 FULL HF", "16", "epic", "316 underneath, cobalt chrome wherever it touches."],
    ],
  },
  // ---------------------------------------------------------------- sealing and bolting
  {
    col: "sealing",
    model: "s5-spiral",
    type: "Gasket · Spiral wound · ASME B16.20",
    label: "CLASS",
    moves: [
      ["◎", "Spring Back", "V-shaped strip that keeps pushing", 20],
      ["■", "Outer Ring", "Centres it and stops the crushing", 15],
    ],
    rows: [
      [
        "ptfe",
        "Spiral Gasket 304/PTFE",
        "304/PTFE",
        "150#",
        "uncommon",
        "Yellow edge, white stripes: 304 winding, PTFE filler. It is a code.",
      ],
      [
        "321",
        "Spiral Gasket 321",
        "321/GRAPH",
        "600#",
        "rare",
        "Turquoise edge means 321. Now you can read gaskets at parties.",
      ],
    ],
  },
  {
    col: "sealing",
    model: "s5-rtj",
    type: "Ring joint gasket · ASME B16.20",
    label: "RING",
    moves: [
      ["■", "Metal Seal", "Softer than the groove, always", 25],
      ["◎", "Single Use", "Squeezed once, then scrap", 15],
    ],
    rows: [
      [
        "f5",
        "RTJ Gasket F5",
        "F5 130 HBW",
        "R37",
        "rare",
        "Kept softer than the flange, so the cheap part takes the dent.",
      ],
    ],
  },
  {
    col: "sealing",
    model: "s5-sheet",
    type: "Gasket · Full face sheet · ASME B16.21",
    label: "CLASS",
    moves: [
      ["◎", "Soft Touch", "Seals with very little bolt load", 15],
      ["▲", "Holes Included", "Lines itself up on the bolts", 15],
    ],
    rows: [
      [
        "nbr",
        "Full Face Gasket NBR",
        "NBR 70",
        "150#",
        "common",
        "Loves water and oil. Hates steam, sunlight and Mondays.",
      ],
    ],
  },
  {
    col: "sealing",
    model: "s5-packing",
    type: "Valve packing · Braided graphite",
    label: "SIZE",
    moves: [
      ["◎", "Gland Squeeze", "Snug it down until the drip stops", 20],
      ["▲", "Staggered Cuts", "No two ring joints in one line", 15],
    ],
    rows: [
      ["graphite", "Graphite Gland Packing", "GRAPHITE", "12 mm", "uncommon", "The rope that keeps the stem honest."],
    ],
  },
  {
    col: "sealing",
    model: "s5-stud",
    type: "Stud bolt · Two heavy hex nuts",
    label: "GRADE",
    moves: [
      ["■", "Stretch", "A good bolt is a stiff spring", 25],
      ["◎", "Coated Thread", "Comes off again next shutdown", 15],
    ],
    rows: [
      [
        "hdg",
        "Stud Bolt B7 HDG",
        "B7 + A153",
        "B7",
        "common",
        "Zinc makes the thread fatter, so the nut is tapped oversize.",
      ],
      [
        "zinc",
        "Stud Bolt B7 Zinc Yellow",
        "B7 + ZINC",
        "B7",
        "common",
        "A thin plating with a bright colour. Pretty, but not for the sea.",
      ],
      [
        "ptfe",
        "Stud Bolt B7 PTFE Blue",
        "B7 + PTFE",
        "B7",
        "uncommon",
        "Slippery, so the same torque pulls much harder. Use the right table.",
      ],
      [
        "b16",
        "Stud Bolt B16",
        "A193 B16",
        "B16",
        "rare",
        "Vanadium keeps it tight where B7 slowly lets go of the heat.",
      ],
    ],
  },
  {
    col: "sealing",
    model: "s5-eyebolt",
    type: "Bolting · Swing eye bolt · gland and hatch",
    label: "GRADE",
    moves: [
      ["◎", "Swing Clear", "Loosen, flip aside, lose nothing", 15],
      ["■", "Pin Joint", "Holds by the eye, pulls by the nut", 15],
    ],
    rows: [
      ["b7", "Eye Bolt B7", "A193 B7", "3/4 in", "common", "For swinging glands and covers. Not for lifting your car."],
    ],
  },
  // ---------------------------------------------------------------- pipe
  {
    col: "pipe",
    model: "s5-pipe",
    type: "Pipe · Real stock grades",
    label: "SCH",
    moves: [
      ["■", "Straight Run", "Six metres of not complaining", 25],
      ["◎", "Read The Stencil", "Grade, size and heat along its side", 15],
    ],
    rows: [
      [
        "galv",
        "Galvanized Pipe",
        "A53 B HDG",
        "40",
        "common",
        "Grind the zinc off before welding. The fumes give you a fever.",
      ],
      [
        "galv-tbe",
        "Galvanized Pipe Threaded",
        "A53 B HDG",
        "40",
        "common",
        "Threaded both ends, with one coupling along for the ride.",
      ],
      [
        "carbon-160",
        "Line Pipe Sch 160",
        "A106 B",
        "160",
        "common",
        "Same outside as Sch 40. All the extra steel went inwards.",
      ],
      [
        "carbon-xxs",
        "Line Pipe XXS",
        "A106 B",
        "XXS",
        "common",
        "Double extra strong. Somebody asked for a stronger word.",
      ],
      [
        "frost-a333",
        "Line Pipe A333 Gr.6",
        "A333 GR.6",
        "80",
        "uncommon",
        "Proved tough at minus 45, then shipped to the tropics.",
      ],
      [
        "ss-dual",
        "Line Pipe 316/316L",
        "TP316/316L",
        "40S",
        "uncommon",
        "Two to three percent moly. That is the whole difference from 304.",
      ],
      [
        "epoxy",
        "Line Pipe FBE Coated",
        "GR.B + FBE",
        "40",
        "uncommon",
        "Powder on hot steel turns to glass-smooth green. Do not drag it.",
      ],
      [
        "3lpe",
        "Line Pipe 3LPE Coated",
        "X52 + 3LPE",
        "80",
        "rare",
        "Three layers against the soil and one yellow line of text.",
      ],
      [
        "moly-p11",
        "Line Pipe P11",
        "A335 P11",
        "80",
        "rare",
        "The first step up from carbon steel when steam gets serious.",
      ],
      [
        "moly-p22",
        "Line Pipe P22",
        "A335 P22",
        "160",
        "rare",
        "Doubles the chrome of P11 and the patience of the welder.",
      ],
      [
        "ss-321",
        "Line Pipe 321",
        "A312 TP321",
        "80S",
        "rare",
        "Titanium in the mix ties up the carbon before the weld can.",
      ],
      [
        "carbon-efw",
        "EFW Pipe A671",
        "CC70 CL22",
        "40",
        "rare",
        "Rolled from plate. Class 22: heat treated, X-rayed, then hydrotested.",
      ],
      ["p91-p9", "Line Pipe P9", "A335 P9", "80", "epic", "Nine chrome, one moly. Furnace tubes ask for it by name."],
      [
        "p91-p91",
        "Line Pipe P91",
        "A335 P91",
        "160",
        "epic",
        "P9 plus vanadium and nerves. One bad heat treatment and it is scrap.",
      ],
      [
        "nickel-825",
        "Line Pipe Alloy 825",
        "B423 N08825",
        "80S",
        "legendary",
        "Nickel, iron, chrome, copper. It has met acid and was not impressed.",
      ],
    ],
  },
  // ---------------------------------------------------------------- certificates and papers
  {
    col: "certs",
    model: "s5-doc",
    type: "Paperwork · Kept with the order for years",
    label: "FORM",
    moves: [
      ["◎", "Traceable", "Leads one piece back to one melt", 20],
      ["▲", "Copy Please", "Requested again by someone in cc", 15],
    ],
    rows: [
      [
        "tr22",
        "Test Report 2.2",
        "EN 10204",
        "2.2",
        "common",
        "Typical values from similar goods. True, just not about these ones.",
      ],
      [
        "dim",
        "Dimensional Report",
        "ASME B16.5",
        "DIM",
        "common",
        "Nominal, found, tolerance. The caliper has no friends.",
      ],
      [
        "packing",
        "Packing List",
        "4 CRATES",
        "PL",
        "common",
        "Net, gross, and the four pieces that were in the other crate.",
      ],
      ["suratjalan", "Surat Jalan", "3 COPIES", "SJ", "common", "White, pink, yellow. No signature, no invoice."],
      [
        "heatlog",
        "Heat Number Log",
        "BOOK 07",
        "LOG",
        "common",
        "One pen, one book, and the memory of the whole warehouse.",
      ],
      [
        "mtclt",
        "MTC 3.1 Low Temperature",
        "EN 10204",
        "3.1",
        "uncommon",
        "Three Charpy numbers at the bottom are the reason you paid more.",
      ],
      [
        "mtcdual",
        "MTC 3.1 Dual Grade",
        "316/316L",
        "3.1",
        "uncommon",
        "Carbon low enough for the L, strength high enough without it.",
      ],
      ["pmi", "PMI Report", "XRF", "PMI", "uncommon", "The gun sees chrome, nickel and moly. It cannot see carbon."],
      ["hydro", "Hydrotest Chart", "155 BAR", "HT", "uncommon", "A flat line for one hour. The best kind of boring."],
      [
        "ut",
        "Ultrasonic Report",
        "ASME V",
        "UT",
        "uncommon",
        "Sound goes in. If it comes back early, there is a problem.",
      ],
      [
        "coo",
        "Certificate of Origin",
        "HS CH. 73",
        "COO",
        "uncommon",
        "Tells customs where the steel was born and what duty it pays.",
      ],
      [
        "release",
        "Release Note",
        "ITP CLOSED",
        "RN",
        "uncommon",
        "The sheet the truck has been waiting for since seven.",
      ],
      [
        "pwht",
        "PWHT Chart",
        "705 °C",
        "PWHT",
        "rare",
        "Heat slowly, hold, cool slowly. Rushing it shows on the chart.",
      ],
      ["charpy", "Charpy Test Report", "ASTM A370", "CVN", "rare", "A notch, a hammer, and how many joules it took."],
      [
        "nace",
        "Sour Service Statement",
        "NACE MR0175",
        "22 HRC",
        "rare",
        "Hydrogen sulphide cracks hard steel, so soft is the safe answer.",
      ],
      [
        "mtc32",
        "MTC 3.2 Countersigned",
        "EN 10204",
        "3.2",
        "epic",
        "The mill signs, then someone who does not work there signs too.",
      ],
      [
        "first",
        "Approved First Time",
        "CODE 1",
        "REV 0",
        "mythic",
        "Submitted once. No comments. People came to look at it.",
      ],
    ],
  },
  {
    col: "certs",
    model: "s5-film",
    type: "NDT · Radiograph on the light box",
    label: "FORM",
    moves: [
      ["◎", "See Through", "Shows what the welder hoped it would not", 20],
      ["▲", "Read The Wires", "The thinnest one you see is the score", 15],
    ],
    rows: [
      [
        "weld",
        "Weld Radiograph Film",
        "RT FILM",
        "RT",
        "epic",
        "Pores show dark, because less steel stood in the way.",
      ],
    ],
  },
  {
    col: "certs",
    model: "s5-mdr",
    type: "Paperwork · Every certificate, one binder",
    label: "FORM",
    moves: [
      ["■", "Full Dossier", "MTC, NDT, hydro, release, in that order", 25],
      ["▲", "Heavy Reading", "Weighs more than the valve it describes", 15],
    ],
    rows: [
      [
        "gold",
        "The Complete MDR",
        "VOLUME 1/1",
        "MDR",
        "legendary",
        "Nothing missing, nothing upside down. Legend says it was also on time.",
      ],
    ],
  },
  // ---------------------------------------------------------------- labels and markings
  {
    col: "labels",
    model: "s5-marked",
    type: "Marking · Painted straight on the pipe",
    label: "MARK",
    moves: [
      ["◎", "Say It Once", "Spec, size, wall and heat in one line", 15],
      ["▲", "From Afar", "Readable from the seat of the forklift", 15],
    ],
    rows: [
      ["stencil", "Pipe Stencil", "WHITE PAINT", "TEXT", "common", "If it is not on the pipe, it is a rumour."],
      [
        "bands",
        "Colour Code Bands",
        "GRADE CODE",
        "BAND",
        "uncommon",
        "Everybody has a chart for the colours. No two charts agree.",
      ],
    ],
  },
  {
    col: "labels",
    model: "s5-roll",
    type: "Label · Stickers on a roll",
    label: "STICKER",
    moves: [
      ["◎", "Peel and Stick", "Clean the steel first or it walks away", 15],
      ["▲", "Second Roll", "The first one is always nearly empty", 10],
    ],
    rows: [
      [
        "heat",
        "Heat Number Sticker",
        "VINYL",
        "HEAT",
        "common",
        "One melt of steel, one number, for the rest of its life.",
      ],
      [
        "barcode",
        "Barcode Label",
        "THERMAL",
        "CODE",
        "common",
        "Beeps once for yes. Silence means wipe it and try again.",
      ],
      [
        "accept",
        "ACCEPT Sticker",
        "QC GREEN",
        "OK",
        "common",
        "Green, signed and dated. Two of the three is not enough.",
      ],
      ["hold", "HOLD Sticker", "QC YELLOW", "HOLD", "common", "Not bad, not good. Waiting for a piece of paper."],
      ["reject", "REJECT Sticker", "QC RED", "NO", "uncommon", "Goes in the red cage and does not come out by itself."],
      ["pmi", "PMI OK Sticker", "XRF TESTED", "PMI", "uncommon", "Proof that the shiny one is really the 316."],
      ["qr", "QR Tracking Label", "THERMAL", "QR", "uncommon", "A thousand little squares that all mean row seven."],
      ["holo", "Hologram QC Seal", "FOIL", "SEAL", "epic", "Tilt it. Tilt it again. Nobody has ever tilted it once."],
    ],
  },
  {
    col: "labels",
    model: "s5-carton",
    type: "Label · Handling mark · ISO 780 symbols",
    label: "SIGN",
    moves: [
      ["◎", "Plain Picture", "No language needed", 15],
      ["▲", "Hope", "Asks nicely and expects little", 10],
    ],
    rows: [
      [
        "fragile",
        "FRAGILE Label",
        "PAPER",
        "GLASS",
        "common",
        "The glass is a symbol. The contents are a pressure gauge.",
      ],
      ["up", "THIS WAY UP Label", "PAPER", "ARROWS", "common", "Two arrows, one direction, and still a discussion."],
      ["dry", "KEEP DRY Label", "PAPER", "RAIN", "common", "An umbrella printed on something that melts in the rain."],
    ],
  },
  {
    col: "labels",
    model: "s5-crate",
    type: "Marking · Stencilled on the export crate",
    label: "SIGN",
    moves: [
      ["◎", "Lift Here", "Under the skids, on both marks", 15],
      ["■", "Port To Port", "Survives the sea and three stevedores", 15],
    ],
    rows: [
      [
        "fork",
        "Forklift Point Mark",
        "PINE",
        "LIFT",
        "common",
        "Two marks show where the balance is. Between them is hope.",
      ],
      [
        "mark",
        "Export Shipping Mark",
        "PINE",
        "2 / 4",
        "uncommon",
        "A diamond, a port and a crate number. The other three left already.",
      ],
    ],
  },
  {
    col: "labels",
    model: "s5-tag",
    type: "Label · Card tag on tie wire",
    label: "TAG",
    moves: [
      ["■", "Do Not Ship", "Stops a truck with a piece of card", 20],
      ["◎", "Wired On", "Glue lets go, wire does not", 15],
    ],
    rows: [
      [
        "hold",
        "Hold Tag",
        "CARD + WIRE",
        "HOLD",
        "uncommon",
        "The flange is fine. Its certificate is in somebody's inbox.",
      ],
    ],
  },
  {
    col: "labels",
    model: "s5-seal",
    type: "Security · High-security bolt seal · ISO 17712",
    label: "SEAL",
    moves: [
      ["■", "One Time", "Clicks shut once, opens with bolt cutters", 20],
      ["◎", "Matching Number", "Must agree with the shipping papers", 15],
    ],
    rows: [
      [
        "bolt",
        "Container Bolt Seal",
        "STEEL + ABS",
        "H",
        "rare",
        "It cannot stop a thief. It can prove there was one.",
      ],
    ],
  },
  {
    col: "labels",
    model: "s5-stampset",
    type: "Marking · Stamped into the steel",
    label: "MARK",
    moves: [
      ["◎", "Low Stress", "Round dots leave no place for a crack", 20],
      ["▲", "Permanent", "Paint fades, dots stay", 20],
    ],
    rows: [
      [
        "low",
        "Low-Stress Stamp Set",
        "DOT MATRIX",
        "0 to 9",
        "rare",
        "One digit is always missing. Here it is the 3, and it is on the floor.",
      ],
      [
        "gold",
        "Heat Number 88888",
        "GILDED",
        "88888",
        "legendary",
        "The luckiest melt in the log. Nobody will let it be cut.",
      ],
    ],
  },
  // ---------------------------------------------------------------- trucks
  {
    col: "yard",
    model: "s5-light",
    type: "Vehicle · Light delivery truck",
    label: "LOAD",
    moves: [
      ["▲", "City Run", "Fits where the big ones cannot", 20],
      ["◎", "Quick Drop", "Unloaded before the parking runs out", 15],
    ],
    rows: [
      [
        "bed",
        "CDD Drop-Side Truck",
        "DIESEL",
        "5 t",
        "common",
        "Three sides fold down. The fourth is the driver's opinion.",
      ],
      [
        "engkel",
        "Engkel Box Truck",
        "DIESEL",
        "2 t",
        "uncommon",
        "Engkel means single: one wheel each side at the back.",
      ],
      [
        "cdd",
        "CDD Box Truck",
        "DIESEL",
        "5 t",
        "uncommon",
        "Two wheels each side at the back, and twice the confidence.",
      ],
    ],
  },
  {
    col: "yard",
    model: "s5-dump",
    type: "Vehicle · Tipping body",
    label: "LOAD",
    moves: [
      ["■", "Tip It", "One long cylinder does the unloading", 20],
      ["▲", "Look Up", "Lower the body before the first bridge", 15],
    ],
    rows: [
      [
        "yellow",
        "Dump Truck",
        "DIESEL",
        "20 t",
        "uncommon",
        "Delivers everything at once, whether you are ready or not.",
      ],
    ],
  },
  {
    col: "yard",
    model: "s5-wingbox",
    type: "Vehicle · Side-opening box truck",
    label: "LOAD",
    moves: [
      ["◎", "Spread Wing", "The whole side lifts for the forklift", 25],
      ["▲", "Rain Ready", "Closes faster than the clouds do", 15],
    ],
    rows: [
      [
        "blue",
        "Wing Box Truck",
        "DIESEL",
        "12 t",
        "rare",
        "The closest thing to a butterfly that weighs twelve tonnes.",
      ],
    ],
  },
  {
    col: "yard",
    model: "s5-crane",
    type: "Vehicle · Truck with telescopic crane",
    label: "LIFT",
    moves: [
      ["■", "Legs Down", "Outriggers first, hook second", 25],
      ["▲", "Self Service", "Brings its own crane to a site with none", 15],
    ],
    rows: [
      [
        "orange",
        "Crane Truck",
        "HYDRAULIC",
        "8 t",
        "epic",
        "The longer the boom, the less it lifts. The chart is not a suggestion.",
      ],
    ],
  },
  {
    col: "yard",
    model: "s5-semi",
    type: "Vehicle · Tractor and semi-trailer",
    label: "LOAD",
    moves: [
      ["■", "Long Haul", "Leaves at night, arrives with the gate", 25],
      ["◎", "Tied Down", "Straps over, stakes at the side", 15],
    ],
    rows: [
      [
        "flatbed",
        "Flatbed Semi-Trailer",
        "DIESEL",
        "25 t",
        "rare",
        "Twelve metres of deck for twelve metres of pipe. Measured twice.",
      ],
      [
        "container",
        "Container Truck",
        "DIESEL",
        "40 ft",
        "rare",
        "Four twist locks hold the whole box. Check all four.",
      ],
      [
        "tanker",
        "Tanker Truck",
        "304 BARREL",
        "20 kL",
        "rare",
        "Clean water for the hydrotest. The baffles stop it surfing.",
      ],
      [
        "lowbed",
        "Low-Bed Vessel Move",
        "STEEL",
        "60 t",
        "epic",
        "Sits low so the tall thing passes under the bridge. Usually.",
      ],
    ],
  },
  {
    col: "yard",
    model: "s5-early",
    type: "Vehicle · Seen once at the gate",
    label: "ARRIVED",
    moves: [
      ["◎", "Before Time", "Papers ready, straps off, engine cold", 20],
      ["▲", "Disbelief", "Security called twice to be sure", 15],
    ],
    rows: [
      [
        "dawn",
        "The Truck That Came Early",
        "DIESEL",
        "06:45",
        "mythic",
        "It was there before the gate opened. Nobody knew what to do.",
      ],
    ],
  },
  // ---------------------------------------------------------------- office supplies
  {
    col: "paperwork",
    model: "s5-selfink",
    type: "Desk item · Self-inking stamp",
    label: "PRINTS",
    moves: [
      ["◎", "Click", "Flips, inks and prints in one push", 15],
      ["▲", "Satisfying", "One more, just to check it works", 10],
    ],
    rows: [
      ["blue", "Self-Inking Stamp", "ABS", "10,000", "common", "The pad is hidden inside, so only the shirt gets ink."],
    ],
  },
  {
    col: "paperwork",
    model: "s5-receipts",
    type: "Office paper · Numbered book with carbon copy",
    label: "SHEETS",
    moves: [
      ["◎", "In Words", "The amount is written out, so no zero grows", 15],
      ["■", "Carbon Copy", "One for them, one for the audit", 15],
    ],
    rows: [
      [
        "kwitansi",
        "Kwitansi Book",
        "CARBONLESS",
        "2 x 50",
        "common",
        "Press harder. Page two is reading over your shoulder.",
      ],
    ],
  },
  {
    col: "paperwork",
    model: "s5-trays",
    type: "Desk item · Letter trays, three levels",
    label: "LEVELS",
    moves: [
      ["◎", "Sorted", "In, today, and later", 15],
      ["▲", "Geology", "The bottom layer is from last year", 10],
    ],
    rows: [["mesh", "Letter Tray Tower", "STEEL MESH", "3", "common", "Paper flows down through it like groundwater."]],
  },
  {
    col: "paperwork",
    model: "s5-clipboard",
    type: "Desk item · Board with a lever clip",
    label: "SIZE",
    moves: [
      ["◎", "Tick The Box", "Six checks before the straps go on", 15],
      ["▲", "Look Official", "Works in any building, any country", 10],
    ],
    rows: [["wood", "Loading Clipboard", "HARDBOARD", "A4", "common", "Carry it and walk fast, and every door opens."]],
  },
  {
    col: "paperwork",
    model: "s5-lanyard",
    type: "Access · Lanyard with visitor card",
    label: "ACCESS",
    moves: [
      ["◎", "Show It", "Front side out, please", 15],
      ["▲", "Snag Proof", "The clip lets go before you do", 15],
    ],
    rows: [
      ["red", "Visitor Lanyard", "POLYESTER", "1 day", "common", "Always hangs with the name facing the wrong way."],
    ],
  },
  {
    col: "stationery",
    model: "s5-clip",
    type: "Stationery · Spring steel clip",
    label: "HOLDS",
    moves: [
      ["■", "Bite", "Grips two hundred pages and one finger", 15],
      ["◎", "Fold Flat", "The handles tuck away on both sides", 10],
    ],
    rows: [
      [
        "black",
        "Binder Clips",
        "SPRING STEEL",
        "200",
        "common",
        "Also a phone stand, a bag closer and a cable holder.",
      ],
      [
        "gold",
        "The Golden Binder Clip",
        "24K PLATED",
        "All",
        "legendary",
        "Holds the contract that holds everything else.",
      ],
    ],
  },
  {
    col: "stationery",
    model: "s5-punch",
    type: "Stationery · Lever punch, two holes",
    label: "SHEETS",
    moves: [
      ["■", "Long Lever", "Sixty-five pages, one push", 15],
      ["▲", "Confetti", "The tray opens when you least expect it", 15],
    ],
    rows: [
      [
        "heavy",
        "Lever Punch Heavy Duty",
        "CAST STEEL",
        "65",
        "uncommon",
        "Eighty millimetres between the holes. Every binder agrees on that one.",
      ],
    ],
  },
  {
    col: "stationery",
    model: "s5-cutter",
    type: "Stationery · Guillotine paper cutter",
    label: "CUT",
    moves: [
      ["■", "Clean Edge", "One stroke, straight as the grid", 20],
      ["▲", "Mind Your Hand", "The guard is there for a story", 15],
    ],
    rows: [
      [
        "green",
        "Paper Cutter",
        "TOOL STEEL",
        "36 cm",
        "uncommon",
        "Makes labels out of paper and silence out of the room.",
      ],
    ],
  },
  {
    col: "deskgear",
    model: "s5-calculator",
    type: "Desk gear · Twelve-digit desk calculator",
    label: "DIGITS",
    moves: [
      ["◎", "Grand Total", "Adds up the adding up", 15],
      ["▲", "Percent Key", "Used daily, trusted by nobody", 10],
    ],
    rows: [["grey", "Desk Calculator", "ABS + SOLAR", "12", "common", "Used to check the spreadsheet. Won twice."]],
  },
  {
    col: "deskgear",
    model: "s5-labelprinter",
    type: "Desk gear · Thermal label printer",
    label: "WIDTH",
    moves: [
      ["◎", "No Ink", "Heat writes on the paper itself", 20],
      ["▲", "Feed", "One blank label before every real one", 15],
    ],
    rows: [
      [
        "grey",
        "Label Printer",
        "THERMAL",
        "4 in",
        "uncommon",
        "Leave a label in the sun and it forgets everything it knew.",
      ],
    ],
  },
  {
    col: "deskgear",
    model: "s5-laminator",
    type: "Desk gear · Hot roller laminator",
    label: "WIDTH",
    moves: [
      ["◎", "Warm Rollers", "Seals the page in for good", 20],
      ["▲", "Green Light", "Wait for it. Wait for it", 15],
    ],
    rows: [["white", "Laminator", "HOT ROLL", "A4", "uncommon", "Nothing is final until it is laminated."]],
  },
  {
    col: "deskgear",
    model: "s5-scanner",
    type: "Desk gear · Handheld scanner on a cradle",
    label: "READS",
    moves: [
      ["◎", "Beep", "Reads it before you finish pointing", 20],
      ["▲", "Red Line", "Across every bar, at any height", 15],
    ],
    rows: [
      ["grey", "Barcode Scanner", "LASER", "1D", "rare", "It reads the gaps too. The white bars are half the message."],
    ],
  },
  {
    col: "deskgear",
    model: "s5-shredder",
    type: "Desk gear · Cross-cut shredder",
    label: "CUT",
    moves: [
      ["■", "Cross Cut", "Strips can be glued. Confetti cannot", 20],
      ["▲", "Reverse", "The button for the page you needed", 15],
    ],
    rows: [
      [
        "black",
        "Paper Shredder",
        "CROSS CUT",
        "P-4",
        "rare",
        "Fed with drafts one to fourteen. Number fifteen was final. So was sixteen.",
      ],
    ],
  },
  // ---------------------------------------------------------------- the room: screens, clocks, calendars, plants
  {
    col: "deskgear",
    model: "s5-tv",
    type: "Desk gear · 16:9 screen for a room",
    label: "SCREEN",
    moves: [
      ["◎", "Big Picture", "Readable from the back row", 20],
      ["▲", "Wrong Input", "HDMI 2. It is always HDMI 2", 15],
    ],
    rows: [
      ["wall", "Wall TV", "LED", "55 in", "uncommon", "The remote went missing the day it was installed."],
      [
        "stand",
        "Meeting TV on Wheels",
        "LED + CASTERS",
        "50 in",
        "rare",
        "Goes to any room. The extension cord decides which one.",
      ],
      ["board", "Dashboard TV", "LED", "50 in", "rare", "Four numbers and a line going up. Visitors nod at it."],
    ],
  },
  {
    col: "deskgear",
    model: "s5-projector",
    type: "Desk gear · Projector",
    label: "LIGHT",
    moves: [
      ["◎", "Lens Shift", "Straight picture from a crooked spot", 20],
      ["▲", "Cool Down", "Let the fan finish before you unplug", 15],
    ],
    rows: [
      [
        "pocket",
        "Portable Projector",
        "LED",
        "500 lm",
        "uncommon",
        "Turns any wall into a cinema, if you close the curtains first.",
      ],
      [
        "ceiling",
        "Ceiling Projector",
        "LASER",
        "4000 lm",
        "rare",
        "Hangs upside down and flips the picture so nobody notices.",
      ],
    ],
  },
  {
    col: "deskgear",
    model: "s5-screen",
    type: "Desk gear · Spring-roller projection screen",
    label: "WIDTH",
    moves: [
      ["◎", "Matte White", "Spreads the light evenly to every seat", 15],
      ["▲", "Snap Back", "Let go too early and it is gone", 15],
    ],
    rows: [
      ["white", "Pull-Down Screen", "MATTE PVC", "150 cm", "common", "Stops anywhere except the height you wanted."],
    ],
  },
  {
    col: "deskgear",
    model: "s5-calc",
    type: "Desk gear · Calculator with a job",
    label: "DIGITS",
    moves: [
      ["◎", "Check Twice", "The second answer is the honest one", 15],
      ["▲", "Order First", "Multiply before you add", 15],
    ],
    rows: [
      [
        "scientific",
        "Scientific Calculator",
        "ABS + SOLAR",
        "10 + 2",
        "common",
        "Check that it says DEG before you blame the elbow.",
      ],
      [
        "printing",
        "Printing Calculator",
        "PAPER ROLL",
        "12",
        "uncommon",
        "Prints every step, so the mistake has a line number.",
      ],
    ],
  },
  {
    col: "deskfun",
    model: "s5-clock",
    type: "Wall item · Clock",
    label: "SHOWS",
    moves: [
      ["◎", "On The Dot", "Agrees with one phone in ten", 15],
      ["▲", "Slow Friday", "The last hour has ninety minutes", 15],
    ],
    rows: [
      [
        "round",
        "Office Wall Clock",
        "ABS + GLASS",
        "10:09",
        "common",
        "Ten past ten, the pose every clock saves for the camera.",
      ],
      [
        "led",
        "LED Wall Clock",
        "RED LED",
        "07:25",
        "uncommon",
        "Each digit is seven little bars. The eight uses all of them.",
      ],
      [
        "flip",
        "Factory Flip Clock",
        "ENAMEL STEEL",
        "16:59",
        "rare",
        "One more leaf has to fall. Everybody is watching it.",
      ],
      [
        "gold",
        "Golden Five O'Clock",
        "24K PLATED",
        "17:00",
        "legendary",
        "It is always time to go home somewhere. Here, it is here.",
      ],
    ],
  },
  {
    col: "paperwork",
    model: "s5-calendar",
    type: "Office paper · Calendar",
    label: "SHOWS",
    moves: [
      ["◎", "Red Sunday", "The colour everyone looks for first", 15],
      ["▲", "Deadline", "It was always this close", 10],
    ],
    rows: [
      [
        "tearoff",
        "Tear-Off Calendar",
        "365 SHEETS",
        "1 day",
        "common",
        "Tear one a day. Forget a week and enjoy the catching up.",
      ],
      [
        "desk",
        "Triangle Desk Calendar",
        "WIRE-O",
        "1 month",
        "common",
        "A gift from somebody, every single year, whether you asked or not.",
      ],
      [
        "planner",
        "Year Planner Board",
        "MAGNETIC",
        "12 months",
        "uncommon",
        "The whole year at once. Three magnets hold all the hope.",
      ],
    ],
  },
  {
    col: "deskfun",
    model: "s5-plant",
    type: "Office plant · Floor or hanging pot",
    label: "HEIGHT",
    moves: [
      ["◎", "New Leaf", "One a month, if you leave it alone", 15],
      ["▲", "Overwatered", "Loved by four people on the same day", 10],
    ],
    rows: [
      [
        "snake",
        "Snake Plant",
        "SANSEVIERIA",
        "60 cm",
        "common",
        "Survives dark corners, long holidays and cold coffee.",
      ],
      [
        "pothos",
        "Hanging Pothos",
        "EPIPREMNUM",
        "1 m",
        "common",
        "Cut below a knot in the vine, put it in water, own two.",
      ],
      [
        "rubber",
        "Rubber Plant",
        "FICUS ELASTICA",
        "110 cm",
        "uncommon",
        "Wipe the leaves. It eats light, and dust is in the way.",
      ],
      ["palm", "Areca Palm", "DYPSIS", "100 cm", "uncommon", "Makes any corner look like a lobby with a waiting list."],
      [
        "monstera",
        "Monstera",
        "DELICIOSA",
        "90 cm",
        "rare",
        "Young leaves are whole. The splits come with age and good light.",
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
        id: `S5-${pad(no)}`,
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
export const SERIES_5: readonly CardDef[] = built.cards;
export const ART_SPECS_5: Readonly<Record<string, { model: string; mat: string }>> = built.specs;
