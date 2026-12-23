// Paradise TCG, Series 1: the card list. A deterministic generator over item families, so a card's
// id and number never change once shipped, so never reorder or delete rows: new cards go into a later series.
// Types only come from ./cards.ts (erased at runtime), so there is no import cycle.
import type { CardDef, CardMove, CollectionId, Rarity } from "./cards.ts";

type Extra = { g?: string; r?: Rarity; t?: string; first?: boolean };
/** [art material, name tag, stat value, flavor, extras]. An empty tag on a non-carbon row becomes the material's tag. */
type Row = readonly [mat: string, tag: string, stat: string, flavor: string, x?: Extra];
type MoveSrc = readonly [icon: string, name: string, text: string, base: number];
type Fam = {
  col: CollectionId;
  model: string;
  name: string;
  type: string;
  label: string;
  grades: Record<string, string>;
  moves: readonly [MoveSrc, MoveSrc];
  rows: readonly Row[];
};

const rows =
  (mat: string) =>
  (tag: string, stat: string, flavor: string, x?: Extra): Row => [mat, tag, stat, flavor, x];
const cs = rows("cs");
const ss = rows("ss");
const dx = rows("duplex");
const sd = rows("sduplex");
const ix = rows("inconel");
const ti = rows("ti");
const mx = (mat: string) => rows(mat);

// Rarity follows material (product rule). Anything else states its own rarity in the row.
const MAT_RARITY: Record<string, Rarity> = {
  cs: "common",
  black: "common",
  ss: "uncommon",
  duplex: "rare",
  sduplex: "epic",
  inconel: "legendary",
  ti: "mythic",
};
const MAT_TAG: Record<string, string> = {
  ss: "316L",
  duplex: "Duplex",
  sduplex: "Super Duplex",
  inconel: "Inconel",
  ti: "Titanium",
};
// Move values grow with rarity: 20 / 40 / 50 / 70 / 120 / 200 for a base of 20.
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

const BW = {
  cs: "A234 WPB",
  ss: "A403 WP316L",
  duplex: "A815 S31803",
  sduplex: "A815 S32750",
  inconel: "B366 N06625",
  ti: "B363 WPT2",
};
const FORG = {
  cs: "A105",
  ss: "A182 F316L",
  duplex: "A182 F51",
  sduplex: "A182 F53",
  inconel: "B564 N06625",
  ti: "B381 F2",
};
const CAST = {
  cs: "A216 WCB",
  ss: "A351 CF8M",
  duplex: "A995 4A",
  sduplex: "A995 5A",
  inconel: "A494 CW6MC",
  ti: "B367 C-2",
};
const PIPE = {
  cs: "A106 B",
  ss: "A312 TP316L",
  duplex: "A790 S31803",
  sduplex: "A790 S32750",
  inconel: "B444 N06625",
  ti: "B861 Gr.2",
};
const PLATE = {
  cs: "A516 70",
  ss: "A240 316L",
  duplex: "A240 S31803",
  sduplex: "A240 S32750",
  inconel: "B443 N06625",
  ti: "B265 Gr.2",
};
const NONE = {};
// Badge for items that are not graded steel (yard and office), by model. A row can still state its own grade.
const MISC_GRADE: Record<string, string> = {
  container20: "CORTEN",
  container40: "CORTEN",
  pallet: "HT PINE",
  crate: "PLYWOOD",
  bundle: "A106 B",
  forklift: "DIESEL",
  reachtruck: "ELECTRIC",
  palletjack: "MANUAL",
  gantry: "STEEL",
  truck: "DIESEL",
  trailer: "STEEL",
  drum: "STEEL",
  scale: "LOAD CELL",
  floorscale: "LOAD CELL",
  shackle: "G-2130",
  gauge: "SS 316",
  testpump: "HYDRO",
  welder: "INVERTER",
  hardhat: "HDPE",
  shoes: "LEATHER",
  glasses: "PC LENS",
  earmuffs: "ABS",
  gloves: "NITRILE",
  extinguisher: "ABC POWDER",
  firstaid: "ABS",
  mtc: "EN 10204",
  stamp: "RUBBER",
  mug: "CERAMIC",
  caliper: "SS 420",
  tape: "STEEL",
  laptop: "ALUMINIUM",
};
const MISC_MAT_GRADE: Record<string, string> = {
  wood: "HT PINE",
  plastic: "HDPE",
  ply: "PLYWOOD",
  steel: "STEEL",
  co2: "CO2",
  ti: "TI GR.2",
  cs: "A106 B",
  ss: "A312 316L",
  duplex: "A790 S31803",
  brass: "BRASS",
};

const FAMILIES: readonly Fam[] = [
  // ============================ FITTINGS ============================
  {
    col: "fittings",
    model: "elbow90",
    name: "Elbow 90° LR",
    type: "Fitting · Butt-weld · B16.9 · 1.5D long radius",
    label: "SCH",
    grades: BW,
    moves: [
      ["↻", "Smooth Turn", "Turns the line 90° without the drama", 20],
      ["⚙", "Bevel End", "Ready to weld, 37.5° bevel", 10],
    ],
    rows: [
      cs("", "40", "Every line in the yard has one somewhere. Usually more than one.", { first: true }),
      cs("Sch 80", "80", "Thicker walls, same attitude. Corners are where pressure gets opinions."),
      ss("", "40S", "Polished so well the forklift driver checks the mirror."),
      dx("", "40S", "Twice the strength, half the rust, quietly smug about both."),
      sd("", "80S", "Seawater walks in confident and leaves humbled."),
      ix("", "80", "Made for the line nobody is allowed to shut down."),
      ti("", "10S", "Light as a rumour and nearly as hard to find."),
    ],
  },
  {
    col: "fittings",
    model: "elbow90sr",
    name: "Elbow 90° SR",
    type: "Fitting · Butt-weld · B16.9 · 1.0D short radius",
    label: "SCH",
    grades: BW,
    moves: [
      ["↻", "Tight Corner", "Turns in a radius equal to its own size", 20],
      ["■", "Space Saver", "Fits where the long radius won’t", 10],
    ],
    rows: [
      cs("", "40", "Short radius, short patience. Fine on a crowded skid."),
      ss("", "10S", "For the pump room where every centimetre has an owner."),
    ],
  },
  {
    col: "fittings",
    model: "elbow45",
    name: "Elbow 45°",
    type: "Fitting · Butt-weld · B16.9 · long radius",
    label: "SCH",
    grades: BW,
    moves: [
      ["↻", "Gentle Bend", "Eases the flow round a corner", 20],
      ["⚙", "Offset Maker", "A pair makes a tidy jog in the line", 10],
    ],
    rows: [
      cs("", "40", "Half a corner, twice as polite to the flow."),
      cs("Sch 80", "80", "The one pipefitters grab when the drawing says ‘about here’."),
      ss("", "40S", "Takes the long way round and looks good doing it."),
      dx("", "40S", "Bends the flow, never the spec."),
    ],
  },
  {
    col: "fittings",
    model: "elbow180",
    name: "Return Bend 180°",
    type: "Fitting · Butt-weld · B16.9 · 180° long radius",
    label: "SCH",
    grades: BW,
    moves: [
      ["↻", "U-Turn", "Sends the flow back where it came from", 20],
      ["◎", "Coil Maker", "Stack them and you have a heat exchanger", 10],
    ],
    rows: [
      cs("", "40", "Goes out and comes right back, like a cat."),
      ss("", "10S", "Heat exchangers love it. It never asks why."),
    ],
  },
  {
    col: "fittings",
    model: "elbowsw",
    name: "SW Elbow 90°",
    type: "Fitting · Socket weld · B16.11 · forged",
    label: "CL",
    grades: FORG,
    moves: [
      ["↻", "Socket Turn", "Pipe slides in, one fillet weld seals it", 20],
      ["▲", "Small Bore", "Instrument lines and sample points", 10],
    ],
    rows: [
      cs("", "3000#", "A small corner for small lines and small tempers."),
      cs("6000#", "6000#", "Pocket-sized, but it has seen pressure you wouldn’t believe."),
      ss("", "3000#", "Lives on the sample line. Knows everyone’s secrets."),
    ],
  },
  {
    col: "fittings",
    model: "tee",
    name: "Tee",
    type: "Fitting · Butt-weld · B16.9 · equal",
    label: "SCH",
    grades: BW,
    moves: [
      ["▲", "Branch Out", "Splits one line into a run and a branch", 20],
      ["◎", "Equal Share", "Same bore on all three ends", 10],
    ],
    rows: [
      cs("", "40", "The yard’s most popular fitting. It does not let that go to its head."),
      cs("Sch 80", "80", "Three ends, three welds, zero complaints."),
      ss("", "40S", "A branch line with good taste."),
      dx("", "40S", "Where the flow splits, this one holds."),
      sd("", "80S", "Chlorides took one look and rerouted."),
      ix("", "80", "The kind of tee that gets its own crate and a paper trail."),
    ],
  },
  {
    col: "fittings",
    model: "teered",
    name: "Reducing Tee",
    type: "Fitting · Butt-weld · B16.9 · reducing branch",
    label: "SCH",
    grades: BW,
    moves: [
      ["▲", "Smaller Branch", "Branch is a size or two below the run", 20],
      ["⚙", "Cut Fewer Welds", "Saves a reducer and an afternoon", 10],
    ],
    rows: [
      cs("", "40", "Big run, small branch, one clean fitting. Saves an afternoon."),
      ss("", "40S", "Proof that the small side branch deserves nice things too."),
      dx("", "40S", "Takes the big flow and hands out the small portion."),
    ],
  },
  {
    col: "fittings",
    model: "cross",
    name: "Cross",
    type: "Fitting · Butt-weld · B16.9 · equal cross",
    label: "SCH",
    grades: BW,
    moves: [
      ["▲", "Four Ways", "Four ends, one body", 20],
      ["■", "Crossroads", "Where two lines meet and shake hands", 10],
    ],
    rows: [
      cs("", "40", "Rare in real plants. Engineers avoid it, buyers get it anyway."),
      ss("", "40S", "Four welds in one fitting, and a story for each."),
    ],
  },
  {
    col: "fittings",
    model: "lateral",
    name: "Lateral 45°",
    type: "Fitting · Butt-weld · 45° branch",
    label: "SCH",
    grades: BW,
    moves: [
      ["▲", "Slant Branch", "Joins the run at 45° for low turbulence", 20],
      ["↻", "Slurry Friendly", "Smooth path for thick fluids", 10],
    ],
    rows: [
      cs("", "40", "A Y with ambitions. Flow merges without elbowing anyone."),
      ss("", "40S", "Takes the side road on purpose, at a nice angle."),
    ],
  },
  {
    col: "fittings",
    model: "concred",
    name: "Con. Reducer",
    type: "Fitting · Butt-weld · B16.9 · concentric",
    label: "SCH",
    grades: BW,
    moves: [
      ["◎", "Step Down", "Shrinks the bore, keeps the centreline", 20],
      ["▲", "Pump Side", "Speeds the flow toward the nozzle", 10],
    ],
    rows: [
      cs("", "40", "Makes a big pipe fit a small attitude."),
      cs("Sch 80", "80", "The shortest way to go from large to small."),
      ss("", "40S", "A smooth ramp for stainless that is late for something."),
      dx("", "40S", "Narrowing down without losing strength."),
      sd("", "80S", "Used on seawater lines where nothing is allowed to pit."),
    ],
  },
  {
    col: "fittings",
    model: "eccred",
    name: "Ecc. Reducer",
    type: "Fitting · Butt-weld · B16.9 · eccentric",
    label: "SCH",
    grades: BW,
    moves: [
      ["◎", "Flat Side", "One side stays level, so no air pockets", 20],
      ["▲", "Pump Suction", "Keeps the pump from gulping air", 10],
    ],
    rows: [
      cs("", "40", "Lopsided on purpose. Pumps appreciate that kind of honesty."),
      ss("", "40S", "Flat on top or flat on bottom. It has strong views on which."),
      dx("", "40S", "The off-centre one that keeps the line draining."),
    ],
  },
  {
    col: "fittings",
    model: "cap",
    name: "Pipe Cap",
    type: "Fitting · Butt-weld · B16.9 · ellipsoidal",
    label: "SCH",
    grades: BW,
    moves: [
      ["■", "Dead End", "Seals the end of a line for good", 20],
      ["◎", "Dome Shape", "Spreads pressure evenly across the head", 10],
    ],
    rows: [
      cs("", "40", "The end of the line, and proud of it."),
      ss("", "40S", "Last in line, first in shine."),
      dx("", "40S", "A hat for the pipe, rated for storms."),
    ],
  },
  {
    col: "fittings",
    model: "bend",
    name: "Pipe Bend 5D",
    type: "Fitting · Induction bend · 5D · 90°",
    label: "SCH",
    grades: PIPE,
    moves: [
      ["↻", "Long Sweep", "Five diameters of smooth, gradual turn", 20],
      ["▲", "Pig Friendly", "Scrapers glide through without a fuss", 10],
    ],
    rows: [
      cs("", "40", "Bent with induction and a lot of patience."),
      ss("", "10S", "A wide, relaxed corner. No rush, no wrinkle."),
    ],
  },
  {
    col: "fittings",
    model: "stubend",
    name: "Stub End",
    type: "Fitting · Butt-weld · MSS SP-43 · long pattern",
    label: "SCH",
    grades: BW,
    moves: [
      ["⚙", "Lap Collar", "Gives a loose flange something to hold", 20],
      ["◎", "Easy Align", "Rotates the flange to hit every hole", 10],
    ],
    rows: [
      cs("", "40", "Wears a collar so the flange doesn’t have to be welded."),
      ss("", "10S", "Does the wet part. The flange only does the heavy lifting."),
      dx("", "40S", "A flared lip and a very good attitude."),
    ],
  },
  {
    col: "fittings",
    model: "coupling",
    name: "Coupling",
    type: "Fitting · Threaded · B16.11 · full coupling",
    label: "CL",
    grades: FORG,
    moves: [
      ["⚙", "Screw Together", "Joins two pipes with a single thread", 20],
      ["■", "Tight Fit", "Seals with a bit of tape and a good wrench", 10],
    ],
    rows: [
      cs("", "3000#", "The handshake of two small pipes."),
      cs("6000#", "6000#", "Little brother is no longer little."),
      ss("", "3000#", "Brings two stainless pipes together. They will never leave."),
    ],
  },
  {
    col: "fittings",
    model: "halfcoupling",
    name: "Half Coupling",
    type: "Fitting · Threaded · B16.11 · weld-on",
    label: "CL",
    grades: FORG,
    moves: [
      ["⚙", "Weld-On", "Welds to a pipe or vessel wall", 20],
      ["▲", "Tap Point", "Opens a port for a gauge or sensor", 10],
    ],
    rows: [
      cs("", "3000#", "Half a coupling, all the usefulness."),
      ss("", "3000#", "Drilled into a vessel, never to be thanked."),
    ],
  },
  {
    col: "fittings",
    model: "union",
    name: "Union",
    type: "Fitting · Threaded · B16.11 · ground seat",
    label: "CL",
    grades: FORG,
    moves: [
      ["↻", "Quick Break", "Opens without turning the whole pipe", 20],
      ["■", "Seat Tight", "Ground seat seals metal to metal", 10],
    ],
    rows: [
      cs("", "3000#", "Lets maintenance undo the line without cursing."),
      ss("", "3000#", "Three parts, one nut, endless future favours."),
    ],
  },
  {
    col: "fittings",
    model: "swage",
    name: "Swage Nipple",
    type: "Fitting · Bevel × thread · BS 3799 · concentric",
    label: "SCH",
    grades: BW,
    moves: [
      ["◎", "Taper Down", "Adapts one pipe size to the next", 20],
      ["⚙", "Mixed Ends", "Bevel on one side, thread on the other", 10],
    ],
    rows: [
      cs("", "80", "Cone-shaped and unbothered."),
      ss("", "80S", "Slims down the line one size at a time."),
      dx("", "80S", "An adapter that never apologises."),
    ],
  },
  {
    col: "fittings",
    model: "pipenipple",
    name: "Pipe Nipple",
    type: "Fitting · Threaded both ends · 100 mm close/short",
    label: "SCH",
    grades: PIPE,
    moves: [
      ["⚙", "Both Ends", "Male threads on each side", 20],
      ["▲", "Spacer", "Puts a little distance between two fittings", 10],
    ],
    rows: [
      cs("", "80", "The shortest pipe in the yard, and very serious about it."),
      ss("", "40S", "Short, threaded and quite shiny."),
    ],
  },
  {
    col: "fittings",
    model: "hexnipple",
    name: "Hex Nipple",
    type: "Fitting · Threaded · hex body · A105",
    label: "CL",
    grades: FORG,
    moves: [
      ["⚙", "Wrench Flat", "Hex centre gives the spanner a grip", 20],
      ["■", "Close Joint", "Brings two ports nearly face to face", 10],
    ],
    rows: [
      cs("", "3000#", "Six sides of pure wrench-friendly honesty."),
      ss("", "3000#", "The hex was made for a 24 mm spanner. Everyone has a 24."),
    ],
  },
  {
    col: "fittings",
    model: "weldolet",
    name: "Weldolet",
    type: "Fitting · Branch · MSS SP-97 · butt-weld outlet",
    label: "SCH",
    grades: FORG,
    moves: [
      ["▲", "Branch Out", "A strong reinforced outlet on the header", 20],
      ["◎", "No Tee Needed", "Cuts a hole instead of a joint", 10],
    ],
    rows: [
      cs("", "40", "Reinforces the hole it makes. Rare self-awareness."),
      ss("", "40S", "A bump on the header that costs more than the pipe."),
      dx("", "40S", "A branch that holds its own."),
      sd("", "80S", "Cut once, welded once, hopes to be forgotten for 25 years."),
      ix("", "80", "Looks small. Cost more than the lunch for the whole yard."),
    ],
  },
  {
    col: "fittings",
    model: "sockolet",
    name: "Sockolet",
    type: "Fitting · Branch · MSS SP-97 · socket weld",
    label: "CL",
    grades: FORG,
    moves: [
      ["▲", "Socket Outlet", "Small pipe slips straight into the cup", 20],
      ["⚙", "Fillet Seal", "One fillet weld finishes it", 10],
    ],
    rows: [
      cs("", "3000#", "The small branch with the deep cup."),
      ss("", "3000#", "A little socket for a lot of questions."),
    ],
  },
  {
    col: "fittings",
    model: "threadolet",
    name: "Threadolet",
    type: "Fitting · Branch · MSS SP-97 · threaded outlet",
    label: "CL",
    grades: FORG,
    moves: [
      ["⚙", "Thread On", "Gauges and valves screw right in", 20],
      ["▲", "Quick Tap", "Adds a branch with no extra pipe", 10],
    ],
    rows: [
      cs("", "3000#", "Where the pressure gauge goes to live."),
      ss("", "3000#", "Threads clean, sits clean, and gets stolen for the weekend."),
    ],
  },
  {
    col: "fittings",
    model: "latrolet",
    name: "Latrolet",
    type: "Fitting · Branch · MSS SP-97 · 45° outlet",
    label: "SCH",
    grades: FORG,
    moves: [
      ["▲", "Slant Outlet", "Takes a 45° branch off the header", 20],
      ["↻", "Smooth Merge", "Drains and flows with less turbulence", 10],
    ],
    rows: [
      cs("", "40", "A weldolet on a diagonal. Slightly rebellious."),
      ss("", "40S", "Meets the run at an angle, as all good ideas do."),
    ],
  },
  {
    col: "fittings",
    model: "elbolet",
    name: "Elbolet",
    type: "Fitting · Branch · MSS SP-97 · for elbows",
    label: "SCH",
    grades: FORG,
    moves: [
      ["▲", "Elbow Tap", "Adds an outlet on the outer curve", 20],
      ["◎", "Drain Point", "Low-point drains hide here", 10],
    ],
    rows: [
      cs("", "40", "Saddle shaped for the outside of a bend. Very specific, very useful."),
      ss("", "40S", "Built for one spot on one elbow. It likes the exclusivity."),
    ],
  },
  {
    col: "fittings",
    model: "nipolet",
    name: "Nipolet",
    type: "Fitting · Branch · MSS SP-97 · nipple outlet",
    label: "SCH",
    grades: FORG,
    moves: [
      ["▲", "Long Neck", "A built-in nipple for the next valve", 20],
      ["■", "Instrument Ready", "Hands over a clean flange point", 10],
    ],
    rows: [
      cs("", "160", "A weldolet that grew a neck for the instrument guys."),
      ss("", "80S", "Skips one fitting and one weld. Everyone is happy."),
    ],
  },
  {
    col: "fittings",
    model: "sweepolet",
    name: "Sweepolet",
    type: "Fitting · Branch · MSS SP-97 · contoured outlet",
    label: "SCH",
    grades: FORG,
    moves: [
      ["◎", "Smooth Sweep", "Contoured blend spreads stress wide", 20],
      ["▲", "Heavy Duty", "For high-cycle and high-pressure headers", 10],
    ],
    rows: [
      cs("", "80", "Wide shoulders on the header and a clean sweep to the branch."),
      ss("", "80S", "The fancy outlet, for those with a fatigue budget."),
    ],
  },
  {
    col: "fittings",
    model: "hexplug",
    name: "Hex Plug",
    type: "Fitting · Threaded · B16.11 · hex head",
    label: "CL",
    grades: FORG,
    moves: [
      ["■", "Seal Off", "Closes a threaded port", 20],
      ["⚙", "Hex Head", "A spanner is all it takes", 10],
    ],
    rows: [
      cs("", "3000#", "Plugs the hole. Asks no questions."),
      ss("", "3000#", "Seen at every drain point since the plant began."),
      dx("", "3000#", "A plug that will outlive the pump."),
    ],
  },
  {
    col: "fittings",
    model: "roundplug",
    name: "Round Plug",
    type: "Fitting · Threaded · B16.11 · round head",
    label: "CL",
    grades: FORG,
    moves: [
      ["■", "Seal Off", "Closes a threaded port", 20],
      ["◎", "Low Profile", "Sits flush, snags nothing", 10],
    ],
    rows: [cs("", "3000#", "Round head, round personality."), ss("", "3000#", "Domed and dependable.")],
  },
  {
    col: "fittings",
    model: "bullplug",
    name: "Bull Plug",
    type: "Fitting · Threaded · bullnose · B16.11",
    label: "CL",
    grades: FORG,
    moves: [
      ["■", "End Stop", "Caps a nipple at the end of a line", 20],
      ["▲", "Bullnose", "Round nose clears the neighbours", 10],
    ],
    rows: [
      cs("", "3000#", "Looks like a bullet. Acts like a full stop."),
      ss("", "3000#", "Ends the line with style."),
    ],
  },
  {
    col: "fittings",
    model: "bushing",
    name: "Hex Bushing",
    type: "Fitting · Threaded · B16.11 · reducing",
    label: "CL",
    grades: FORG,
    moves: [
      ["◎", "Thread Down", "Steps a big thread down to a small one", 20],
      ["⚙", "Hex Head", "Grip it and go", 10],
    ],
    rows: [
      cs("", "3000#", "Why buy a new fitting when a bushing will do?"),
      ss("", "3000#", "Male outside, female inside, helpful everywhere."),
      dx("", "3000#", "Small part, big sea-water tolerance."),
    ],
  },

  // ============================ FLANGES ============================
  {
    col: "flanges",
    model: "wn",
    name: "WN Flange",
    type: "Flange · Weld neck RF · ASME B16.5",
    label: "CL",
    grades: FORG,
    moves: [
      ["◎", "Raised Face", "Seats the gasket square every time", 20],
      ["⚙", "Bolt Circle", "Eight holes, one tidy pattern", 10],
    ],
    rows: [
      cs("", "150#", "Its hub carries the stress so the weld doesn’t have to.", { first: true }),
      cs("300#", "300#", "Tapered hub, steady nerve."),
      cs("600#", "600#", "Heavy enough that nobody lifts it alone twice."),
      cs("1500#", "1500#", "A flange with real weight and a bigger sense of purpose."),
      ss("SS 300#", "300#", "Looks like a mirror and bolts like a bulldog."),
      dx("Duplex 600#", "600#", "Gets the job where carbon steel taps out."),
      sd("900#", "900#", "It sees seawater and just says ‘OK’."),
      ix("Inconel 1500#", "1500#", "Each of these comes with a certificate thicker than a menu."),
      ti("Ti 2500#", "2500#", "Grade 2 titanium. The yard keeps it locked up and talks about it."),
    ],
  },
  {
    col: "flanges",
    model: "wnrtj",
    name: "WN Flange RTJ",
    type: "Flange · Weld neck RTJ · ASME B16.5",
    label: "CL",
    grades: FORG,
    moves: [
      ["◎", "Ring Groove", "Metal ring seats in a machined groove", 20],
      ["▲", "High Pressure", "Seals where gaskets give up", 10],
    ],
    rows: [
      cs("", "900#", "The groove is hand-checked. It knows it is being watched."),
      ss("", "900#", "A metal ring seal, because this one means business."),
      ix("", "1500#", "Subsea, deep, and very expensive. Treat it nicely."),
    ],
  },
  {
    col: "flanges",
    model: "lwn",
    name: "Long WN Flange",
    type: "Flange · Long weld neck · nozzle · B16.5",
    label: "CL",
    grades: FORG,
    moves: [
      ["▲", "Long Neck", "Reaches through a vessel’s insulation", 20],
      ["◎", "Nozzle Duty", "Strong enough to carry the pipe’s weight", 10],
    ],
    rows: [
      cs("", "300#", "A long hub for tall nozzles. Gets noticed in line-ups."),
      ss("", "300#", "Reaches out, so the weld doesn’t have to."),
    ],
  },
  {
    col: "flanges",
    model: "so",
    name: "Slip-On Flange",
    type: "Flange · Slip-on RF · ASME B16.5",
    label: "CL",
    grades: FORG,
    moves: [
      ["⚙", "Slide On", "Pipe slips in, two fillet welds finish it", 20],
      ["▲", "Budget Pick", "Cheaper than weld neck, works fine at low pressure", 10],
    ],
    rows: [
      cs("", "150#", "Slides over the pipe like it was always there."),
      cs("300#", "300#", "Two fillet welds, one happy yard."),
      cs("600#", "600#", "Still a slip-on, still doing its thing."),
      ss("", "150#", "Water lines love it. So does the accountant."),
      dx("", "300#", "Slips over duplex pipe and stays calm."),
    ],
  },
  {
    col: "flanges",
    model: "sw",
    name: "SW Flange",
    type: "Flange · Socket weld RF · ASME B16.5",
    label: "CL",
    grades: FORG,
    moves: [
      ["⚙", "Socket Seat", "Pipe stops at the shoulder with a gap", 20],
      ["▲", "Small Bore", "For lines two inches and under", 10],
    ],
    rows: [
      cs("", "150#", "A tidy little flange with a tiny shelf inside."),
      cs("300#", "300#", "Small bore, big opinions about expansion gaps."),
      cs("600#", "600#", "A tiny flange that can survive a big pressure day."),
      ss("", "300#", "Gaps the pipe by 1.6 mm and sleeps well."),
      ss("SS 600#", "600#", "Bright, small and always on the sample rack."),
    ],
  },
  {
    col: "flanges",
    model: "blind",
    name: "Blind Flange",
    type: "Flange · Blind RF · ASME B16.5",
    label: "CL",
    grades: FORG,
    moves: [
      ["■", "Seal Shut", "Closes the end of a line, no questions", 20],
      ["◎", "Future Tie-in", "Waits quietly for the next expansion", 10],
    ],
    rows: [
      cs("", "150#", "Does absolutely nothing, and that is its whole job."),
      cs("300#", "300#", "Stays shut so the rest of the plant can keep running."),
      cs("600#", "600#", "Hold the line. Literally."),
      cs("900#", "900#", "A heavy disc that guards the end of a loud line."),
      ss("", "300#", "No holes where it doesn’t belong."),
      dx("", "600#", "A solid disc, which still needs a certificate."),
      sd("", "900#", "Solid, silent and very hard to impress."),
      ix("", "1500#", "A blank with an invoice that gets people’s attention."),
    ],
  },
  {
    col: "flanges",
    model: "blindrtj",
    name: "Blind Flange RTJ",
    type: "Flange · Blind RTJ · ASME B16.5",
    label: "CL",
    grades: FORG,
    moves: [
      ["■", "Ring Seal", "Sits on a metal ring in a deep groove", 20],
      ["▲", "Pressure Cap", "Closes a high-pressure branch", 10],
    ],
    rows: [
      cs("", "900#", "A grooved lid for a high-pressure pot."),
      ss("", "900#", "The ring groove has been cleaned twice. Don’t touch it."),
      dx("", "1500#", "Closes the line and the discussion."),
      ix("", "2500#", "It is a lid. A really, really good lid."),
    ],
  },
  {
    col: "flanges",
    model: "lapjoint",
    name: "Lap Joint Flange",
    type: "Flange · Lap joint · ASME B16.5 · with stub end",
    label: "CL",
    grades: FORG,
    moves: [
      ["↻", "Free Spin", "Turns loose to line up the bolt holes", 20],
      ["◎", "Stub Partner", "Rides on the stub end’s collar", 10],
    ],
    rows: [
      cs("", "150#", "Spins freely. Pipefitters adore it for the last hole."),
      ss("", "150#", "The loose ring that never touches the process."),
      dx("", "300#", "Saves the expensive metal for the stub end."),
    ],
  },
  {
    col: "flanges",
    model: "screwed",
    name: "Screwed Flange",
    type: "Flange · Threaded RF · ASME B16.5",
    label: "CL",
    grades: FORG,
    moves: [
      ["⚙", "No Weld", "Threads on, no welding permit needed", 20],
      ["■", "Small Lines", "For utility, air and water", 10],
    ],
    rows: [
      cs("", "150#", "Screws on where hot work is not allowed."),
      ss("", "300#", "Twist, tighten, done. The hot-work permit stays in the drawer."),
    ],
  },
  {
    col: "flanges",
    model: "orifice",
    name: "Orifice Flange",
    type: "Flange · Orifice pair · RF · with taps",
    label: "CL",
    grades: FORG,
    moves: [
      ["◎", "Flow Tap", "Pressure taps on each side measure flow", 20],
      ["▲", "Plate Holder", "Clamps the orifice plate tight", 10],
    ],
    rows: [
      cs("", "300#", "Measures flow. Never complains about anything."),
      cs("600#", "600#", "Two taps, two readings, one calculation."),
      ss("", "300#", "Counts every barrel and doesn’t lose its place."),
      dx("", "600#", "Sits on the sales line and shows exactly what you sold."),
    ],
  },
  {
    col: "flanges",
    model: "spectacle",
    name: "Spectacle Blind",
    type: "Flange · Figure-8 blind · ASME B16.48",
    label: "CL",
    grades: FORG,
    moves: [
      ["■", "Flip Shut", "Swing the solid side in to isolate", 20],
      ["◎", "Open Eye", "Swing the ring side in to flow", 10],
    ],
    rows: [
      cs("", "150#", "One eye open, one eye shut. Maintenance’s favourite."),
      ss("", "300#", "Looks like glasses. Reads like a safety procedure."),
      dx("", "600#", "Figure-8 and figure-it-out later."),
    ],
  },
  {
    col: "flanges",
    model: "spade",
    name: "Paddle Blank",
    type: "Flange · Spade blank · B16.48 · with handle",
    label: "CL",
    grades: FORG,
    moves: [
      ["■", "Hard Isolation", "Clamps between flanges to stop everything", 20],
      ["▲", "Tagged Out", "Handle shows it is in the line", 10],
    ],
    rows: [
      cs("", "150#", "The solid proof that this line is really dead."),
      ss("", "300#", "A paddle that every turnaround needs and nobody wants."),
    ],
  },
  {
    col: "flanges",
    model: "redflange",
    name: "Reducing Flange",
    type: "Flange · Reducing WN · ASME B16.5",
    label: "CL",
    grades: FORG,
    moves: [
      ["◎", "Bore Down", "Big flange face, small pipe behind it", 20],
      ["⚙", "Skip a Reducer", "Saves a fitting and a weld", 10],
    ],
    rows: [
      cs("", "300#", "Big face, small bore. Plays the long game."),
      ss("", "300#", "Matches a big nozzle to a small ambition."),
    ],
  },
  {
    col: "flanges",
    model: "expander",
    name: "Expander Flange",
    type: "Flange · Expander · WN with flare · B16.5",
    label: "CL",
    grades: FORG,
    moves: [
      ["◎", "Flare Out", "Widens the bore on the way through", 20],
      ["▲", "Pump Tie-in", "Meets a pump nozzle halfway", 10],
    ],
    rows: [
      cs("", "300#", "A flange that widens its horizons."),
      ss("", "300#", "Opens up the line and the conversation."),
    ],
  },

  // ============================ VALVES ============================
  {
    col: "valves",
    model: "gate",
    name: "Gate Valve",
    type: "Valve · Gate · Full bore · API 600 · flanged",
    label: "CL",
    grades: CAST,
    moves: [
      ["▲", "Shut-Off", "Full bore and zero leak once it seats", 30],
      ["↻", "Handwheel", "28 turns from open to shut", 15],
    ],
    rows: [
      cs("", "150#", "Ordered for one project. Became the yard’s favourite.", { first: true }),
      cs("300#", "300#", "Red paint, solid iron and 30 years of reputation."),
      cs("600#", "600#", "Gate goes down, argument ends."),
      cs("1500#", "1500#", "Takes two people and a pallet jack to move."),
      ss("", "300#", "Open for business, as long as there is no chloride."),
      dx("", "600#", "Strong, silent, and slightly overbuilt."),
      sd("", "900#", "Do not drop. It has nicer paperwork than the yard manager."),
      ix("", "1500#", "A valve that has its own insurance."),
    ],
  },
  {
    col: "valves",
    model: "gatesw",
    name: "Gate Valve SW",
    type: "Valve · Gate · Forged · API 602 · socket weld",
    label: "CL",
    grades: FORG,
    moves: [
      ["▲", "Compact Shut", "Small body, tight seat", 30],
      ["⚙", "Bolted Bonnet", "Bonnet bolts on, repairs stay simple", 15],
    ],
    rows: [
      cs("", "800#", "A small forged valve with a big appetite for pressure."),
      cs("1500#", "1500#", "Forged in one piece, nothing to leak but the budget."),
      ss("", "800#", "A stainless mini that lives on the instrument rack."),
    ],
  },
  {
    col: "valves",
    model: "globe",
    name: "Globe Valve",
    type: "Valve · Globe · BS 1873 · flanged",
    label: "CL",
    grades: CAST,
    moves: [
      ["◎", "Throttle", "Fine control of the flow rate", 30],
      ["▲", "Tight Seat", "Plug seals against the seat ring", 15],
    ],
    rows: [
      cs("", "150#", "Throttles like a pro. Pressure drop is its love language."),
      cs("300#", "300#", "Round belly, steady hand."),
      cs("800#", "800#", "Smaller and sharper than the flanged ones."),
      ss("", "300#", "Fine tuning with a stainless soul."),
      dx("", "600#", "Controls the flow without losing the plot."),
    ],
  },
  {
    col: "valves",
    model: "anglevalve",
    name: "Angle Valve",
    type: "Valve · Angle globe · flanged",
    label: "CL",
    grades: CAST,
    moves: [
      ["↻", "Corner Control", "Turns the line 90° and throttles at once", 30],
      ["▲", "Drain Duty", "Sits at low points and vessel bottoms", 15],
    ],
    rows: [
      cs("", "150#", "Saves an elbow and sorts out the flow."),
      ss("", "300#", "Takes a corner and a decision in the same breath."),
      dx("", "600#", "Controls flow around the bend. Literally."),
    ],
  },
  {
    col: "valves",
    model: "check",
    name: "Swing Check",
    type: "Valve · Swing check · API 6D · flanged",
    label: "CL",
    grades: CAST,
    moves: [
      ["▲", "One Way", "Flow passes, backflow slams the flap shut", 30],
      ["◎", "Self Acting", "Needs no hands, no power, no manual", 15],
    ],
    rows: [
      cs("", "150#", "Lets it go one way. Never both."),
      cs("300#", "300#", "A flap with strong principles."),
      cs("600#", "600#", "Takes pressure from one side and none from the other."),
      ss("", "300#", "The bouncer for stainless lines."),
      dx("", "600#", "Closes with authority. Water hammer apologises later."),
      sd("", "900#", "Opens easy, closes firm, stays out of trouble."),
    ],
  },
  {
    col: "valves",
    model: "wafercheck",
    name: "Wafer Check Valve",
    type: "Valve · Dual plate · API 594 · wafer",
    label: "CL",
    grades: CAST,
    moves: [
      ["▲", "Dual Plate", "Two spring-loaded plates snap shut", 30],
      ["■", "Slim Body", "Fits between flanges with almost no space", 15],
    ],
    rows: [
      cs("", "150#", "Thin as a sandwich, strong as the bread."),
      ss("", "300#", "Two plates, one spring and no regrets."),
      dx("", "300#", "Squeezes in where a swing check would not fit."),
    ],
  },
  {
    col: "valves",
    model: "ball",
    name: "Ball Valve",
    type: "Valve · Ball · Trunnion · API 6D · flanged",
    label: "CL",
    grades: CAST,
    moves: [
      ["↻", "Quarter Turn", "Fully open to fully shut in 90°", 30],
      ["◎", "Full Bore", "Pigs and pressure pass without a fuss", 15],
    ],
    rows: [
      cs("", "150#", "A ball in a body, and the lever tells the story."),
      cs("300#", "300#", "Quarter turn and the discussion is over."),
      cs("600#", "600#", "Bright red, because someone has to be easy to find."),
      ss("", "300#", "Stainless balls do not rust. They do get fingerprints."),
      dx("", "600#", "Handles sour service without a headache."),
      sd("", "900#", "Does subsea. Did not ask for combat pay."),
      ix("", "1500#", "Sealing hot acid is a good day for this one."),
      ti("", "2500#", "Two exist in the yard. Both are spoken for."),
    ],
  },
  {
    col: "valves",
    model: "ball3pc",
    name: "Ball Valve 3-Piece",
    type: "Valve · Ball · 3-piece · threaded · 1000 WOG",
    label: "CL",
    grades: FORG,
    moves: [
      ["↻", "Quarter Turn", "Handle open, handle shut", 30],
      ["⚙", "Serviceable", "Take the middle out and the pipes stay", 15],
    ],
    rows: [
      cs("", "1000", "A utility valve. The yard owns a thousand of them."),
      ss("", "1000", "Lever at the ready. Everyone’s first valve."),
    ],
  },
  {
    col: "valves",
    model: "butterfly",
    name: "Butterfly Valve",
    type: "Valve · Butterfly · API 609 · wafer",
    label: "CL",
    grades: CAST,
    moves: [
      ["↻", "Disc Swing", "A disc turns 90° to shut the flow", 30],
      ["◎", "Light Weight", "Half the weight of a gate valve", 15],
    ],
    rows: [
      cs("", "150#", "Light on its feet, fast on its disc."),
      ss("", "150#", "Does cooling water with a very sharp lever."),
      dx("", "300#", "A butterfly with a thick skin."),
      sd("", "300#", "Looks delicate. Holds a sea of water at bay."),
    ],
  },
  {
    col: "valves",
    model: "plugvalve",
    name: "Plug Valve",
    type: "Valve · Plug · Lubricated · API 599 · flanged",
    label: "CL",
    grades: CAST,
    moves: [
      ["↻", "Quarter Turn", "A tapered plug turns 90°", 30],
      ["◎", "Sealant Fed", "Grease keeps the seal slick", 15],
    ],
    rows: [
      cs("", "150#", "A wrench on top, a plug inside, a long history behind."),
      ss("", "300#", "Fits the gas line. Takes the grease with a smile."),
      dx("", "600#", "Old technology, new alloy, same wrench."),
    ],
  },
  {
    col: "valves",
    model: "needle",
    name: "Needle Valve",
    type: "Valve · Needle · Forged · instrument · NPT",
    label: "CL",
    grades: FORG,
    moves: [
      ["◎", "Fine Control", "Fine thread, fine flow", 30],
      ["■", "Hold Tight", "Seals to 6000 psi on a pinprick seat", 15],
    ],
    rows: [
      cs("", "6000#", "Little valve, finest control. Lives on the gauge panel."),
      ss("", "6000#", "Meters the flow with a very small, very serious knob."),
      dx("", "6000#", "A needle that will not bend under pressure."),
      ix("", "10000#", "Rated higher than your car’s tyre. And your bank balance."),
    ],
  },
  {
    col: "valves",
    model: "dbb",
    name: "DBB Valve",
    type: "Valve · Double block & bleed · API 6D",
    label: "CL",
    grades: CAST,
    moves: [
      ["■", "Double Seal", "Two seats block, the bleed proves it", 30],
      ["▲", "Safe Isolation", "Isolation you can verify, not just trust", 15],
    ],
    rows: [
      cs("", "300#", "Two ball valves and a bleed. Safety loves a belt and braces."),
      ss("", "600#", "Blocks twice, bleeds once, trusts nobody."),
      dx("", "900#", "The permit-to-work’s favourite appliance."),
      sd("", "1500#", "Perfect isolation for the line that scares the inspector."),
      ix("", "2500#", "Isolation so thorough it makes pipefitters emotional."),
    ],
  },
  {
    col: "valves",
    model: "strainer",
    name: "Y-Strainer",
    type: "Valve · Y-strainer · flanged · mesh screen",
    label: "CL",
    grades: CAST,
    moves: [
      ["◎", "Catch Debris", "Mesh screen traps weld slag and rust", 30],
      ["⚙", "Blow-Off", "Unplug the cap to flush the basket", 15],
    ],
    rows: [
      cs("", "150#", "Catches all the junk that your commissioning team left behind."),
      ss("", "300#", "Pulls the weld bead out before it reaches the pump."),
      dx("", "300#", "Strains the flow and saves the pump."),
      sd("", "600#", "Sits upstream and judges everything that passes."),
    ],
  },
  {
    col: "valves",
    model: "footvalve",
    name: "Foot Valve",
    type: "Valve · Foot valve · strainer · flanged",
    label: "CL",
    grades: CAST,
    moves: [
      ["▲", "Keep Prime", "Holds the water in the suction line", 30],
      ["◎", "Bottom Screen", "Screens out the pond’s opinions", 15],
    ],
    rows: [
      cs("", "150#", "Sits at the bottom of the well and keeps the pump from gulping air."),
      ss("", "150#", "Shiny feet in murky water."),
    ],
  },
  {
    col: "valves",
    model: "prv",
    name: "Relief Valve",
    type: "Valve · Pressure relief · API 526 · flanged",
    label: "SET",
    grades: CAST,
    moves: [
      ["▲", "Pop Off", "Opens at set pressure and lets the extra out", 30],
      ["■", "Last Defence", "The final guard before the vessel complains", 15],
    ],
    rows: [
      cs("", "10 bar", "Does one thing, once a year, loudly."),
      ss("", "40 bar", "The most responsible member of the plant."),
    ],
  },

  // ============================ SEALING & BOLTING ============================
  {
    col: "sealing",
    model: "spiral",
    name: "Spiral Gasket",
    type: "Gasket · Spiral wound · ASME B16.20 · inner + outer ring",
    label: "CL",
    grades: { ss: "316/GRAPH", duplex: "S31803/GR", inconel: "625/GRAPH" },
    moves: [
      ["◎", "Wound Tight", "Steel and graphite laid in a spiral", 30],
      ["▲", "Hot Seal", "Holds up to 450 °C", 15],
    ],
    rows: [
      ss("150#", "150#", "A green outer ring means 316. You can read it from the rack.", { r: "common", first: true }),
      ss("300#", "300#", "Wound by machine, checked by hand, crushed by a bolt.", { r: "common" }),
      ss("600#", "600#", "Thicker winding for a pressure that bites.", { r: "uncommon" }),
      ss("900#", "900#", "Seals the flange pair. Gets scrapped on the next opening.", { r: "uncommon" }),
      dx("", "600#", "A spiral for sour service, and the guys know it.", { r: "rare" }),
      ix("", "1500#", "Winding in Inconel, filler in graphite, bill in dollars.", { r: "legendary" }),
    ],
  },
  {
    col: "sealing",
    model: "kamm",
    name: "Kamm Gasket",
    type: "Gasket · Grooved metal core · graphite faces",
    label: "CL",
    grades: { ss: "316/GRAPH", duplex: "S31803/GR", inconel: "625/GRAPH" },
    moves: [
      ["◎", "Grooved Core", "Concentric grooves bite into the face", 30],
      ["■", "Reusable-ish", "Better at second tries than a spiral", 15],
    ],
    rows: [
      ss("", "300#", "Teeth on the core, softness on the face.", { r: "uncommon" }),
      dx("", "600#", "Heat exchanger covers rely on this one.", { r: "rare" }),
      ix("", "900#", "A grooved ring with a very short supplier list.", { r: "epic" }),
    ],
  },
  {
    col: "sealing",
    model: "rtj",
    name: "RTJ Gasket",
    type: "Gasket · Ring joint · API 6A · oval / octagonal",
    label: "RING",
    grades: { cs: "SOFT IRON", ss: "A182 F316", inconel: "B564 N06625" },
    moves: [
      ["◎", "Metal Seal", "Crushes slightly to seal into the groove", 30],
      ["▲", "High Pressure", "Rated for 15,000 psi", 15],
    ],
    rows: [
      cs("R-Oval", "R37", "Soft iron on purpose. The flange is harder than it."),
      cs("R-Octagonal", "R49", "Eight sides and one chance."),
      ss("", "R50", "Stainless ring, for chloride and for show."),
      ix("", "RX54", "Pressure-energised, cold-blooded, and priced like a watch."),
    ],
  },
  {
    col: "sealing",
    model: "sheetring",
    name: "Sheet Gasket",
    type: "Gasket · Non-asbestos sheet · ASME B16.21",
    label: "CL",
    grades: { cnaf: "CNAF", ptfe: "PTFE", graph: "GRAFOIL" },
    moves: [
      ["◎", "Soft Seal", "Compresses into the flange surface", 30],
      ["■", "Cheap Fix", "Cut to size from a roll", 15],
    ],
    rows: [
      mx("cnaf")("CNAF", "150#", "Cut from a sheet and done in a minute.", { r: "common" }),
      mx("ptfe")("PTFE", "150#", "White, slick and not impressed by acid.", { r: "uncommon" }),
      mx("graph")("Graphite", "300#", "Black as night, tough as nails, flexible as yoga.", { r: "rare" }),
    ],
  },
  {
    col: "sealing",
    model: "isokit",
    name: "Isolation Kit",
    type: "Gasket · Insulating kit · G10 sleeves & washers",
    label: "CL",
    grades: { ss: "G10/316", duplex: "G10/S31803" },
    moves: [
      ["■", "Break Current", "Stops cathodic protection from leaking away", 30],
      ["◎", "Full Set", "Gasket, sleeves and washers in one bag", 15],
    ],
    rows: [
      ss("", "150#", "Keeps electric current out of the party.", { r: "uncommon" }),
      ss("300#", "300#", "Four sleeves, two washers, one very clean flange.", { r: "uncommon" }),
      dx("", "600#", "Insulates two flanges that need some space.", { r: "rare" }),
    ],
  },
  {
    col: "sealing",
    model: "stud",
    name: "Stud Bolt + 2H",
    type: "Bolting · A193 stud with A194 nuts",
    label: "GR",
    grades: { black: "A193 B7", xylan: "XYLAN", ss: "A193 B8M", inconel: "B637 N07718", ti: "B348 Gr.5" },
    moves: [
      ["⚙", "Torque Up", "Spreads load evenly across the flange", 30],
      ["◎", "Anti-Seize", "The coating keeps it coming off clean", 15],
    ],
    rows: [
      mx("black")("B7", "B7", "Black oxide and a hundred sticky lead-ins. Standard issue.", { r: "common" }),
      mx("black")("B7M", "B7M", "A little softer, for sour wells.", { r: "common" }),
      mx("black")("L7", "L7", "Tested at minus 100. It did not flinch.", { r: "rare" }),
      mx("xylan")("B7 Xylan", "B7", "Blue so offshore can tell it apart from across the deck.", { r: "uncommon" }),
      mx("xylan")("B7M Xylan", "B7M", "Coated to dodge the rust and the grinder.", { r: "uncommon" }),
      ss("B8M", "B8M", "Stainless stud, stainless mood.", { r: "uncommon" }),
      ix("718", "718", "Inconel stud for places that melt lesser steel.", { r: "legendary" }),
      ti("Gr.5", "Gr.5", "A titanium stud. Light, strong and unreasonably expensive.", {}),
    ],
  },
  {
    col: "sealing",
    model: "hexbolt",
    name: "Hex Bolt",
    type: "Bolting · Hex head cap screw · ASME B18.2.1",
    label: "GR",
    grades: { black: "A307 B", ss: "A320 B8M", inconel: "B637 N07718" },
    moves: [
      ["⚙", "Torque Up", "Clamps with a well-set torque wrench", 30],
      ["■", "Hold Fast", "Threads bite and stay put", 15],
    ],
    rows: [
      mx("black")("", "A307", "Plain and honest. The pipe rack is built of these.", { r: "common" }),
      ss("", "B8M", "Shiny, threaded and lonely without a nut.", { r: "uncommon" }),
      ix("", "718", "One bolt, one price tag, zero tolerance for stripping.", { r: "epic" }),
    ],
  },
  {
    col: "sealing",
    model: "nut",
    name: "Heavy Hex Nut",
    type: "Bolting · A194 heavy hex nut · ASME B18.2.2",
    label: "GR",
    grades: { black: "A194 2H", xylan: "XYLAN 2HM", ss: "A194 8M", inconel: "B637 N07718" },
    moves: [
      ["⚙", "Tighten Up", "Turns on the thread and holds forever", 30],
      ["◎", "Heavy Hex", "Wide flats to carry big torque", 15],
    ],
    rows: [
      mx("black")("2H", "2H", "Sold by the thousand and missing by the hundred.", { r: "common" }),
      mx("xylan")("2H Xylan", "2H", "Blue and slippery. Every nut wants to be one.", { r: "uncommon" }),
      ss("8M", "8M", "Stainless nut on a stainless bolt. Marriage of equals.", { r: "uncommon" }),
      ix("718", "718", "The most expensive nut on the whole rack.", { r: "epic" }),
    ],
  },
  {
    col: "sealing",
    model: "washer",
    name: "Flat Washer",
    type: "Bolting · Flat washer · ASME B18.22.1",
    label: "SIZE",
    grades: { cs: "A29 1045", ss: "A276 316" },
    moves: [
      ["◎", "Spread Load", "Spreads the bolt’s grip across the flange", 30],
      ["■", "Anti-Gall", "Keeps the nut from chewing the surface", 15],
    ],
    rows: [
      cs("", "M20", "A bolt’s best friend and the world’s most lost part."),
      cs("M30", "M30", "Washer so big it could pass for a gasket."),
      ss("", "M20", "Round, flat and polished. A tiny mirror."),
    ],
  },
  {
    col: "sealing",
    model: "threadrod",
    name: "Threaded Rod",
    type: "Bolting · All-thread rod · 1 m · ASTM A193",
    label: "GR",
    grades: { black: "A193 B7", ss: "A193 B8", xylan: "XYLAN" },
    moves: [
      ["⚙", "Cut to Fit", "Hack-saw it to any length you need", 30],
      ["▲", "Pipe Support", "Hangers rely on it all day", 15],
    ],
    rows: [
      mx("black")("", "B7", "A metre of thread, a thousand uses.", { r: "common" }),
      ss("", "B8", "Hung from a ceiling and holding up three floors of pipe.", { r: "uncommon" }),
      mx("xylan")("Xylan", "B7", "Blue rod for people who like to be seen.", { r: "uncommon" }),
    ],
  },
  {
    col: "sealing",
    model: "ubolt",
    name: "U-Bolt",
    type: "Bolting · U-bolt · pipe clamp · with nuts",
    label: "SIZE",
    grades: { cs: "A307 GALV", ss: "A276 316" },
    moves: [
      ["■", "Pipe Hug", "Clamps a pipe to a beam", 30],
      ["⚙", "Two Nuts", "Tighten both sides evenly", 15],
    ],
    rows: [
      cs("", '4"', "Hugs the pipe so the support doesn’t have to."),
      ss("", '4"', "The shape of a clamp and the shine of a trophy."),
    ],
  },
  {
    col: "sealing",
    model: "anchor",
    name: "Anchor Bolt",
    type: "Bolting · J-hook anchor · F1554 Gr.36",
    label: "GR",
    grades: { cs: "F1554 36" },
    moves: [
      ["▲", "Foundation", "Embedded in concrete to hold a column", 30],
      ["■", "J-Hook", "Hook grips the concrete like a fist", 15],
    ],
    rows: [cs("", "36", "Buried and forgotten. Holds everything up anyway.")],
  },
  {
    col: "sealing",
    model: "oring",
    name: "O-Ring",
    type: "Seal · Elastomer O-ring · AS568",
    label: "SIZE",
    grades: { viton: "FKM", kalrez: "FFKM" },
    moves: [
      ["◎", "Squeeze Seal", "Compressed between two faces", 30],
      ["■", "Round Cross", "Same section all the way round", 15],
    ],
    rows: [
      mx("viton")("Viton", "-214", "Black, round and the last line before a leak.", { r: "common" }),
      mx("kalrez")("Kalrez", "-214", "White, rare and costs more than the pump.", { r: "epic" }),
    ],
  },

  // ============================ PIPE & OCTG ============================
  {
    col: "pipe",
    model: "pipe",
    name: "Line Pipe",
    type: "Pipe · Seamless · ASME B36.10 · 6 m random length",
    label: "SCH",
    grades: PIPE,
    moves: [
      ["▲", "Long Haul", "Carries the flow from A to B", 30],
      ["◎", "Beveled End", "Ready for butt-welding", 15],
    ],
    rows: [
      cs("Sch 40", "40", "The stuff the whole yard is made of.", { first: true }),
      cs("Sch 80", "80", "Same pipe, thicker coat, deeper pockets."),
      cs("API 5L X52", "40", "A pipeline grade. Walks long miles without grumbling."),
      cs("API 5L X65", "40", "High-strength, low-drama, long distance."),
      ss("304L", "10S", "Thin walls for clean food and clean thoughts."),
      ss("316L", "40S", "A shiny pipe, whisper-quiet in a corrosive world."),
      dx("", "40S", "Strong enough to lift the chloride budget."),
      sd("", "80S", "Used where seawater bubbles up and no one blinks."),
      ix("", "80", "Clad in glory, priced in gold."),
      ti("", "10S", "Titanium pipe. It would float away if the yard allowed it."),
    ],
  },
  {
    col: "pipe",
    model: "casing",
    name: "Casing",
    type: "OCTG · Casing · API 5CT · BTC coupling",
    label: "GR",
    grades: {
      j55: "API 5CT J55",
      n80: "API 5CT N80",
      l80: "API 5CT L80",
      p110: "API 5CT P110",
      cr13: "API 5CT 13Cr",
      scr13: "API 5CT S13Cr",
    },
    moves: [
      ["▲", "Down Hole", "Lines the well so it doesn’t collapse", 30],
      ["■", "Coupled", "Joint and coupling in one piece", 15],
    ],
    rows: [
      mx("j55")("J55", "J55", "Green bands and a sense of humour about gravity.", { r: "common" }),
      mx("n80")("N80", "N80", "Red band, red flag if it goes missing.", { r: "common" }),
      mx("l80")("L80", "L80", "Soured wells nod at it with respect.", { r: "uncommon" }),
      mx("p110")("P110", "P110", "White band, high yield and a stern look.", { r: "rare" }),
      mx("cr13")("13Cr", "13Cr", "Resists CO2 and a bad day.", { r: "epic" }),
      mx("scr13")("Super 13Cr", "S13Cr", "Casing that cost more than the drilling bit.", { r: "legendary" }),
    ],
  },
  {
    col: "pipe",
    model: "tubing",
    name: "Tubing",
    type: "OCTG · Tubing · API 5CT · EUE",
    label: "GR",
    grades: {
      j55: "API 5CT J55",
      l80: "API 5CT L80",
      p110: "API 5CT P110",
      cr13: "API 5CT 13Cr",
      scr13: "API 5CT S13Cr",
      cr25: "API 5CT 25Cr",
    },
    moves: [
      ["▲", "Production", "Brings the oil up the middle", 30],
      ["◎", "Upset End", "Thickened ends carry the thread", 15],
    ],
    rows: [
      mx("j55")("J55", "J55", "The smaller pipe inside the bigger one. Cosy.", { r: "common" }),
      mx("l80")("L80", "L80", "Takes the sour and keeps its temper.", { r: "uncommon" }),
      mx("p110")("P110", "P110", "Strong enough to hang a mile of itself.", { r: "rare" }),
      mx("cr13")("13Cr", "13Cr", "Handles CO2 for breakfast.", { r: "epic" }),
      mx("scr13")("Super 13Cr", "S13Cr", "Gold-standard tubing for hot and nasty wells.", { r: "epic" }),
      mx("cr25")("25Cr", "25Cr", "For wells where the rest of the pipes gave up.", { r: "legendary" }),
    ],
  },
  {
    col: "pipe",
    model: "pupjoint",
    name: "Pup Joint",
    type: "OCTG · Pup joint · API 5CT · 3 m",
    label: "GR",
    grades: { n80: "API 5CT N80", l80: "API 5CT L80", cr13: "API 5CT 13Cr", scr13: "API 5CT S13Cr" },
    moves: [
      ["◎", "Space Out", "Short joint to fix the string length", 30],
      ["⚙", "Threaded", "Pin and box ends", 15],
    ],
    rows: [
      mx("n80")("N80", "N80", "Short joint, long list of things it can fix.", { r: "common" }),
      mx("l80")("L80", "L80", "It makes the string fit the rig. Rig loves it.", { r: "uncommon" }),
      mx("cr13")("13Cr", "13Cr", "Short and corrosion-resistant.", { r: "rare" }),
      mx("scr13")("Super 13Cr", "S13Cr", "A joint that closes gaps, and budgets.", { r: "epic" }),
    ],
  },
  {
    col: "pipe",
    model: "tcoupling",
    name: "Coupling Stock",
    type: "OCTG · API coupling · 5CT · BTC / LTC",
    label: "GR",
    grades: { n80: "API 5CT N80", l80: "API 5CT L80", p110: "API 5CT P110" },
    moves: [
      ["⚙", "Join Two", "Screws two joints into a string", 30],
      ["■", "Stock Piece", "Machined into couplings at the mill", 15],
    ],
    rows: [
      mx("n80")("N80", "N80", "Wide collar, thick personality.", { r: "common" }),
      mx("l80")("L80", "L80", "A ring that holds two long pipes together.", { r: "uncommon" }),
      mx("p110")("P110", "P110", "The strongest hug in a well.", { r: "rare" }),
    ],
  },
  {
    col: "pipe",
    model: "protector",
    name: "Thread Protector",
    type: "OCTG · Thread protector · plastic / steel",
    label: "TYPE",
    grades: { blue: "PLASTIC", red: "PLASTIC", steel: "STEEL" },
    moves: [
      ["■", "Cover Up", "Keeps threads clean on the truck", 30],
      ["◎", "Easy Off", "Twist it free at the rig", 15],
    ],
    rows: [
      mx("blue")("Blue", "PIN", "Shields the threads. Rarely thanked, often thrown.", { r: "common" }),
      mx("red")("Red", "BOX", "Colour-coded, because someone had to.", { r: "common" }),
      mx("steel")("Steel", "HEAVY", "A steel hat for a steel pin.", { r: "uncommon" }),
    ],
  },
  {
    col: "pipe",
    model: "endcap",
    name: "End Cap",
    type: "Pipe · Bevel protector · plastic",
    label: "TYPE",
    grades: { yellow: "PLASTIC", black: "PLASTIC" },
    moves: [
      ["■", "Guard Bevel", "Keeps the bevel clean and the fingers safe", 30],
      ["◎", "Colour Code", "Colour tells the grade at a glance", 15],
    ],
    rows: [
      mx("yellow")("Yellow", "BEVEL", "A yellow hat for the pipe’s sharp end.", { r: "common" }),
      mx("black")("Black", "BEVEL", "A black hat for night shifts.", { r: "common" }),
    ],
  },
  {
    col: "pipe",
    model: "mechtube",
    name: "Mechanical Tube",
    type: "Pipe · Honed tube · A519 · cylinder",
    label: "OD",
    grades: { cs: "A519 1026", ss: "A511 316", duplex: "A789 S31803" },
    moves: [
      ["◎", "Honed Bore", "Mirror smooth inside for pistons", 30],
      ["■", "Precise", "Tolerance is measured in microns", 15],
    ],
    rows: [
      cs("", "100", "Honed so smooth that the piston asks for a coat."),
      ss("", "100", "Bright, round and drilled to be perfect."),
      dx("", "100", "Mechanical tube for mechanical minds."),
    ],
  },
  {
    col: "pipe",
    model: "drillpipe",
    name: "Drill Pipe",
    type: "OCTG · Drill pipe · API 5DP · tool joint",
    label: "GR",
    grades: { e75: "API 5DP E75", s135: "API 5DP S135" },
    moves: [
      ["↻", "Turn the Bit", "Spins the bit a mile below", 30],
      ["▲", "Heavy Ends", "Tool joints carry the torque", 15],
    ],
    rows: [
      mx("e75")("E75", "E75", "Spends its life going round in circles. Deep ones.", { r: "uncommon" }),
      mx("s135")("S135", "S135", "High strength for deep wells and long days.", { r: "rare" }),
    ],
  },

  // ============================ PLATE & BAR ============================
  {
    col: "plate",
    model: "plate",
    name: "Plate",
    type: "Plate · Hot rolled · 2000 × 6000 mm",
    label: "THK",
    grades: PLATE,
    moves: [
      ["■", "Cut to Shape", "Plasma, laser or waterjet, your pick", 30],
      ["◎", "Flat Out", "Flatness within a whisker", 15],
    ],
    rows: [
      cs("A36", "10 mm", "Piles of it in the yard. Always one sheet short.", { first: true }),
      cs("A516-70", "20 mm", "Pressure vessel grade, with mill test paper to match."),
      ss("304L", "6 mm", "Brushed, bright and always slightly warm in the sun."),
      ss("316L", "10 mm", "A plate that survives acid and fingerprints."),
      dx("", "12 mm", "A plate that is tough and slightly smug."),
      sd("", "15 mm", "Made for offshore decks and big expectations."),
      ix("", "8 mm", "Cladding steel. Cheaper to buy a boat."),
      ti("", "6 mm", "Grade 2 titanium sheet. The shiniest rumour in the yard."),
    ],
  },
  {
    col: "plate",
    model: "checker",
    name: "Checker Plate",
    type: "Plate · Chequered · EN 10025 · diamond pattern",
    label: "THK",
    grades: { cs: "A786", ss: "A240 304" },
    moves: [
      ["▲", "Grip", "Raised diamonds for boots in the rain", 30],
      ["■", "Walkway", "Stairs, ramps and trailer decks", 15],
    ],
    rows: [cs("", "5 mm", "The floor of every ramp in the yard."), ss("", "3 mm", "A bright floor for bright people.")],
  },
  {
    col: "plate",
    model: "roundbar",
    name: "Round Bar",
    type: "Bar · Round · hot rolled · 6 m",
    label: "DIA",
    grades: { cs: "A29 1045", ss: "A276 316", duplex: "A276 S31803", inconel: "B446 N06625" },
    moves: [
      ["◎", "Turn Me", "Machines on a lathe to any shape", 30],
      ["⚙", "Shaft Stock", "Shafts, pins and bushings start here", 15],
    ],
    rows: [
      cs("1045", "50 mm", "The machinist’s bread and butter."),
      cs("4140", "80 mm", "Quenched, tempered and a little cranky."),
      ss("316", "40 mm", "Turns clean and bright under the lathe."),
      ss("17-4PH", "30 mm", "Hardens when you ask nicely and warms up."),
      dx("", "60 mm", "Machining it is slow. The part lasts forever."),
      ix("625", "50 mm", "Costs per kilo what other bars cost per tonne."),
    ],
  },
  {
    col: "plate",
    model: "flatbar",
    name: "Flat Bar",
    type: "Bar · Flat · hot rolled · 6 m",
    label: "SIZE",
    grades: { cs: "A36", ss: "A276 304", duplex: "A276 S31803" },
    moves: [
      ["■", "Strip Out", "Cut into straps, braces and base plates", 30],
      ["◎", "Lay Flat", "Stacks neatly on the rack", 15],
    ],
    rows: [
      cs("", "50×6", "Straps, tabs, braces, and a thousand small fixes."),
      ss("", "40×5", "Flat, bright and perfect for trim."),
      dx("", "50×8", "A flat bar with a lot to prove."),
    ],
  },
  {
    col: "plate",
    model: "angle",
    name: "Angle Bar",
    type: "Bar · Equal angle · EN 10056 · 6 m",
    label: "SIZE",
    grades: { cs: "A36", ss: "A276 304" },
    moves: [
      ["▲", "Right Angle", "Perfect 90° for frames and braces", 30],
      ["■", "Bracing", "Supports from the corner", 15],
    ],
    rows: [
      cs("L50", "50×5", "Right angle and right at home."),
      cs("L75", "75×8", "The skeleton of half the shelving in the yard."),
      ss("", "40×4", "A stainless corner for the clean room crowd."),
    ],
  },
  {
    col: "plate",
    model: "beam",
    name: "H-Beam",
    type: "Bar · Wide flange · EN 10034 · 12 m",
    label: "SIZE",
    grades: { cs: "A36", cs2: "A572 50" },
    moves: [
      ["▲", "Load Bearing", "Carries the roof and the weight of it", 30],
      ["◎", "Span", "Long, straight and sure", 15],
    ],
    rows: [
      cs("H200", "200", "An I-beam that has seen every single gantry."),
      cs("H300", "300", "The backbone of the new warehouse."),
      cs("H400", "400", "Taller than most of the yard crew."),
      cs("A572", "A572", "High-strength, low-alloy, and a little stubborn.", { g: "A572 50" }),
    ],
  },
  {
    col: "plate",
    model: "channel",
    name: "Channel",
    type: "Bar · U channel · UNP · 6 m",
    label: "SIZE",
    grades: { cs: "A36", ss: "A276 304" },
    moves: [
      ["■", "Frame Up", "Makes skids, rails and racks", 30],
      ["◎", "Open Side", "Easy to weld and easy to drill", 15],
    ],
    rows: [
      cs("UNP100", "100", "Every skid in the yard is built on one."),
      cs("UNP160", "160", "The channel that holds the heavy things."),
      cs("UNP200", "200", "Wide mouth, strong spine."),
      ss("", "100", "A stainless channel with excellent posture."),
    ],
  },
  {
    col: "plate",
    model: "hollowbar",
    name: "Hollow Bar",
    type: "Bar · Hollow · thick wall · honed",
    label: "OD",
    grades: { cs: "A519 4140", ss: "A511 316", duplex: "A276 S31803" },
    moves: [
      ["◎", "Saves Chips", "Pre-bored, so the lathe does less", 30],
      ["⚙", "Sleeve Stock", "Rings, sleeves and bearings", 15],
    ],
    rows: [
      cs("", "120", "Pre-drilled, pre-loved."),
      ss("", "100", "Hollow doesn’t mean empty. Never tell it that."),
      dx("", "100", "Thick walls and thicker skin."),
    ],
  },
  {
    col: "plate",
    model: "hexbar",
    name: "Hex Bar",
    type: "Bar · Hexagon · cold drawn · 3 m",
    label: "AF",
    grades: { cs: "A108 1018", ss: "A276 303" },
    moves: [
      ["⚙", "Six Sides", "Machined into nuts, fittings and plugs", 30],
      ["◎", "Cold Drawn", "Tight tolerance, bright finish", 15],
    ],
    rows: [
      cs("", "30 mm", "Hex stock. Turns into things that fit a wrench."),
      ss("", "24 mm", "Six sides of bright stainless."),
    ],
  },
  {
    col: "plate",
    model: "squarebar",
    name: "Square Bar",
    type: "Bar · Square · hot rolled · 6 m",
    label: "SIZE",
    grades: { cs: "A36", ss: "A276 304" },
    moves: [
      ["■", "Four Square", "Equal on all four sides", 30],
      ["⚙", "Forge Stock", "Bends and forges into anything", 15],
    ],
    rows: [cs("", "25 mm", "Squared away. Mostly."), ss("", "20 mm", "A bar with four corners and zero excuses.")],
  },
  {
    col: "plate",
    model: "forgering",
    name: "Forged Ring",
    type: "Forging · Rough ring · A105 · as forged",
    label: "OD",
    grades: { cs: "A105", ss: "A182 F316L", inconel: "B564 N06625" },
    moves: [
      ["◎", "As Forged", "Dark scale, waiting for the lathe", 30],
      ["■", "Heavy Stock", "Turned into flanges and rings", 15],
    ],
    rows: [
      cs("", "500", "A rough disc with a big future as a flange."),
      ss("", "400", "Rough on the outside, golden once machined."),
      ix("", "350", "It goes through the lathe like a rumour goes round the yard."),
    ],
  },

  // ============================ YARD & LOGISTICS ============================
  {
    col: "yard",
    model: "container20",
    name: "Container 20'",
    type: "Yard · ISO container · 22G1 · general purpose",
    label: "VOL",
    grades: NONE,
    moves: [
      ["■", "Full Load", "28 t payload, door to door", 30],
      ["↻", "Twistlock", "Corner castings lock it to the ship", 15],
    ],
    rows: [
      mx("orange")("Orange", "33m³", "Arrives full, leaves empty, and gets weighed both ways.", { r: "uncommon" }),
      mx("blue")("Blue", "33m³", "Blue box, blue sky, red tape at customs.", { r: "uncommon" }),
      mx("grey")("Grey", "33m³", "A discreet 20-footer that has seen a few oceans.", { r: "uncommon" }),
      mx("red")("Red", "33m³", "Red box, red tape, and a very long wait at the port.", { r: "uncommon" }),
    ],
  },
  {
    col: "yard",
    model: "container40",
    name: "Container 40' HC",
    type: "Yard · ISO container · 45G1 · high cube",
    label: "VOL",
    grades: NONE,
    moves: [
      ["■", "Full Load", "26.5 t payload, door to door", 30],
      ["↻", "Twistlock", "Stacks nine high on the ship", 15],
    ],
    rows: [
      mx("orange")("Orange", "76m³", "Forty feet of pure patience.", { r: "rare", first: true }),
      mx("blue")("Blue", "76m³", "A blue high-cube. The yard’s tallest wall.", { r: "rare" }),
      mx("red")("Red", "76m³", "Red steel, red line on the ship’s manifest.", { r: "epic" }),
    ],
  },
  {
    col: "yard",
    model: "pallet",
    name: "Wooden Pallet",
    type: "Yard · Pallet · 1200 × 1000 · ISPM-15",
    label: "LOAD",
    grades: NONE,
    moves: [
      ["▲", "Forklift Ready", "4-way entry, any truck can take it", 30],
      ["■", "Strapped Tight", "Two straps, nothing slides", 15],
    ],
    rows: [
      mx("wood")("", "1.5t", "Nobody notices a pallet until there isn’t one.", { r: "common", first: true }),
      mx("plastic")("Plastic", "2.0t", "Blue, washable and never splinters.", { r: "common" }),
      mx("steel")("Steel", "2.5t", "A steel pallet. Nobody has ever lost one, and nobody has ever lifted one.", {
        r: "uncommon",
      }),
    ],
  },
  {
    col: "yard",
    model: "crate",
    name: "Shipping Crate",
    type: "Yard · Export crate · plywood · ISPM-15",
    label: "LOAD",
    grades: NONE,
    moves: [
      ["■", "Sealed Box", "Packed, strapped and stamped", 30],
      ["▲", "Fragile", "Do not stack. Everyone stacks it", 15],
    ],
    rows: [
      mx("ply")("Plywood", "1.0t", "Everything inside is fine. The crate took all the bumps.", { r: "common" }),
      mx("wood")("Slatted", "1.2t", "Open slats so the customs officer can have a peek.", { r: "common" }),
      mx("steel")("Steel", "3.0t", "A steel box for steel things.", { r: "uncommon" }),
    ],
  },
  {
    col: "yard",
    model: "bundle",
    name: "Pipe Bundle",
    type: "Yard · Pipe bundle · dunnage · 6 m",
    label: "WT",
    grades: NONE,
    moves: [
      ["■", "Bundled Up", "Strapped on three dunnage blocks", 30],
      ["▲", "Crane Lift", "Lifts with two slings at the quarter points", 15],
    ],
    rows: [
      mx("cs")("Carbon", "4.2t", "Eighteen pipes holding hands.", { r: "common" }),
      mx("ss")("Stainless", "3.8t", "Eighteen shiny pipes, one big hug.", { r: "uncommon" }),
      mx("duplex")("Duplex", "4.0t", "Tight bundle, tighter budget.", { r: "rare" }),
    ],
  },
  {
    col: "yard",
    model: "forklift",
    name: "Forklift",
    type: "Yard · Counterbalance forklift · diesel · 3 t",
    label: "LIFT",
    grades: NONE,
    moves: [
      ["▲", "Lift Up", "Raises a pallet to the top rack", 30],
      ["↻", "Reverse Beep", "Never goes backwards quietly", 15],
    ],
    rows: [
      mx("yellow")("Yellow", "3t", "Beeps when it backs up. Beeps when it moves forward too.", { r: "uncommon" }),
      mx("orange")("Orange", "5t", "The five-tonner. Handles the heavy flange crates.", { r: "rare" }),
      mx("red")("Red", "10t", "Does the container-sized jobs. Hates the potholes.", { r: "epic" }),
      mx("gold")("Gold", "10t", "Presented after ten thousand pallets. Still beeps in reverse.", { r: "legendary" }),
    ],
  },
  {
    col: "yard",
    model: "reachtruck",
    name: "Reach Truck",
    type: "Yard · Reach truck · electric · 1.6 t",
    label: "LIFT",
    grades: NONE,
    moves: [
      ["▲", "High Rack", "Lifts to the sixth level without a fuss", 30],
      ["◎", "Narrow Aisle", "Turns in the width of a pallet", 15],
    ],
    rows: [
      mx("blue")("Blue", "1.6t", "Quiet, electric and annoyingly good at parking.", { r: "rare" }),
      mx("yellow")("Yellow", "2.0t", "Reaches the top rack so you don’t have to.", { r: "rare" }),
    ],
  },
  {
    col: "yard",
    model: "palletjack",
    name: "Pallet Jack",
    type: "Yard · Manual pallet truck · 2.5 t",
    label: "LOAD",
    grades: NONE,
    moves: [
      ["▲", "Pump Up", "Three pumps lift the pallet off the floor", 30],
      ["↻", "Tight Turn", "Spins in its own length", 15],
    ],
    rows: [
      mx("red")("Red", "2.5t", "Pumped by hand, praised by nobody.", { r: "common" }),
      mx("blue")("Blue", "2.5t", "A pallet jack with a bad wheel and a good heart.", { r: "common" }),
    ],
  },
  {
    col: "yard",
    model: "gantry",
    name: "Gantry Crane",
    type: "Yard · Gantry crane · 20 t · rail mounted",
    label: "LIFT",
    grades: NONE,
    moves: [
      ["▲", "Lift Off", "Hoists a full pipe bundle in one go", 30],
      ["↻", "Rail Run", "Rolls the length of the yard", 15],
    ],
    rows: [
      mx("yellow")("Yellow", "20t", "Can lift a house. Mostly lifts pipes.", { r: "epic" }),
      mx("red")("Red", "32t", "Raised above the yard like a very polite giant.", { r: "epic" }),
      mx("blue")("Blue", "50t", "The tallest thing in the yard, and it knows it.", { r: "legendary" }),
    ],
  },
  {
    col: "yard",
    model: "truck",
    name: "Flatbed Truck",
    type: "Yard · Rigid truck · flatbed · 10 t",
    label: "LOAD",
    grades: NONE,
    moves: [
      ["■", "Deliver", "Pipes on the back, customer at the gate", 30],
      ["▲", "Long Haul", "Drives all night to make the delivery", 15],
    ],
    rows: [
      mx("white")("White", "10t", "Arrives at 6 a.m., leaves at 6:05.", { r: "uncommon" }),
      mx("red")("Red", "10t", "The yard’s own, with a Paradise mark on the door.", { r: "uncommon" }),
      mx("blue")("Blue", "12t", "A 6-wheeler that has never seen a pothole it liked.", { r: "rare" }),
    ],
  },
  {
    col: "yard",
    model: "trailer",
    name: "Low-Bed Trailer",
    type: "Yard · Trailer · low-bed · 40 t",
    label: "LOAD",
    grades: NONE,
    moves: [
      ["■", "Heavy Haul", "Carries oversized loads on low wheels", 30],
      ["◎", "Low Deck", "Clears the bridge by a hair", 15],
    ],
    rows: [
      mx("grey")("Grey", "40t", "Carries the big stuff slowly and calmly.", { r: "rare" }),
      mx("blue")("Blue", "60t", "The one that moves the tank vessel. Everyone steps back.", { r: "epic" }),
    ],
  },
  {
    col: "yard",
    model: "drum",
    name: "Steel Drum",
    type: "Yard · Drum · 200 L · closed head",
    label: "VOL",
    grades: NONE,
    moves: [
      ["■", "Sealed", "Closed head with two bungs", 30],
      ["▲", "Rolling Hoop", "Rolls across the yard faster than it should", 15],
    ],
    rows: [
      mx("blue")("Blue", "200L", "Holds 200 litres of something with a warning label.", { r: "common" }),
      mx("red")("Red", "200L", "Red drum, flammable, and aware of it.", { r: "common" }),
      mx("steel")("Steel", "200L", "Bare steel drum. Hasn’t been painted since the first release.", { r: "uncommon" }),
    ],
  },
  {
    col: "yard",
    model: "scale",
    name: "Weighbridge",
    type: "Yard · Weighbridge · 60 t · truck scale",
    label: "CAP",
    grades: NONE,
    moves: [
      ["◎", "Weigh In", "Gets the truck’s number to the kilo", 30],
      ["■", "Weigh Out", "Gets the empty number too", 15],
    ],
    rows: [
      mx("steel")("60t", "60t", "Every truck stops and tells it the truth."),
      mx("steel")("100t", "100t", "The yard’s last honest witness."),
    ],
  },
  {
    col: "yard",
    model: "floorscale",
    name: "Floor Scale",
    type: "Yard · Floor scale · 3 t · indicator",
    label: "CAP",
    grades: NONE,
    moves: [
      ["◎", "Weigh", "Weighs a pallet in a second", 30],
      ["■", "Tare", "Zero out the pallet and just weigh the load", 15],
    ],
    rows: [
      mx("yellow")("Yellow", "3t", "Tells the truth about your pallet.", { r: "common" }),
      mx("steel")("Steel", "6t", "Weighs a pallet. Weighs a point.", { r: "uncommon" }),
    ],
  },
  {
    col: "yard",
    model: "shackle",
    name: "Bow Shackle",
    type: "Yard · Bow shackle · G-2130 · lifting",
    label: "WLL",
    grades: NONE,
    moves: [
      ["▲", "Lift Point", "Connects the sling to the load", 30],
      ["■", "Pin Locked", "Screw pin and a cotter for peace of mind", 15],
    ],
    rows: [
      mx("red")("Red", "9.5t", "Anchors the sling to the lift. Rated and wrapped in paperwork.", { r: "common" }),
      mx("galv")("Galvanized", "4.75t", "Zinc-plated, light-hearted, always in a pocket.", { r: "common" }),
    ],
  },
  {
    col: "yard",
    model: "gauge",
    name: "Pressure Gauge",
    type: "Yard · Test gauge · 0 – 400 bar · glycerine",
    label: "RANGE",
    grades: NONE,
    moves: [
      ["◎", "Read Out", "Shows hydro-test pressure to 0.5%", 30],
      ["■", "Calibrated", "Sticker says last month. Nobody checks", 15],
    ],
    rows: [
      mx("steel")("100 mm", "400b", "The needle that decides if the pressure test passes.", { r: "uncommon" }),
      mx("black")("Black", "600b", "Black dial for a very high stakes test.", { r: "rare" }),
    ],
  },
  {
    col: "yard",
    model: "testpump",
    name: "Hydrotest Pump",
    type: "Yard · Hydrostatic test pump · manual · 700 bar",
    label: "MAX",
    grades: NONE,
    moves: [
      ["▲", "Pump Up", "Fills the line and builds the pressure", 30],
      ["◎", "Hold", "Holds for 30 minutes, tests the nerves", 15],
    ],
    rows: [
      mx("blue")("Manual", "700b", "Pumps water and anxiety in equal parts.", { r: "rare" }),
      mx("red")("Electric", "1000b", "Does the pumping so the hydro crew can drink coffee.", { r: "epic" }),
    ],
  },
  {
    col: "yard",
    model: "welder",
    name: "Welding Machine",
    type: "Yard · Inverter welder · 400 A · MMA / TIG",
    label: "AMP",
    grades: NONE,
    moves: [
      ["▲", "Strike Arc", "Lights up the joint with a blue-white flash", 30],
      ["⚙", "Duty Cycle", "Works 60% of the time, like most of us", 15],
    ],
    rows: [
      mx("red")("Red", "400A", "Hums through a double shift and smells like a pizza oven.", { r: "uncommon" }),
      mx("blue")("Blue", "500A", "Carries the bevelled pipe until the final pass.", { r: "rare" }),
    ],
  },

  // ============================ OFFICE & SAFETY ============================
  {
    col: "office",
    model: "hardhat",
    name: "Hard Hat",
    type: "Safety · Helmet · EN 397 · ratchet harness",
    label: "TYPE",
    grades: NONE,
    moves: [
      ["■", "Head Safe", "Takes the knock instead of your head", 30],
      ["◎", "Ratchet Fit", "One-hand adjust, rain or shine", 15],
    ],
    rows: [
      mx("white")("White", "VISIT", "White is for engineers and visitors. Both get lost.", {
        r: "common",
        first: true,
      }),
      mx("yellow")("Yellow", "WORK", "The yard’s default. Dented by experience.", { r: "common" }),
      mx("red")("Red", "FIRE", "Red for fire wardens and for people in a hurry.", { r: "uncommon" }),
      mx("blue")("Blue", "TECH", "Blue for electricians and whoever borrowed it.", { r: "uncommon" }),
      mx("gold")("Gold", "VIP", "Awarded for 1,000 days with no incident. Polished daily.", { r: "mythic" }),
      mx("black")("Black", "SAFE", "Worn by the safety officer, and by whoever lost the draw.", { r: "rare" }),
    ],
  },
  {
    col: "office",
    model: "shoes",
    name: "Safety Shoes",
    type: "Safety · Steel toe boot · EN ISO 20345 S3",
    label: "SIZE",
    grades: NONE,
    moves: [
      ["■", "Steel Toe", "Survives a dropped flange. Mostly", 30],
      ["▲", "Sole Grip", "Oil-resistant sole for a wet yard", 15],
    ],
    rows: [
      mx("brown")("Brown", "42", "Steel toe, good soul, very squeaky on the office floor.", { r: "common" }),
      mx("black")("Black", "43", "Black boots, black humour, brown mud.", { r: "common" }),
      mx("esd")("ESD", "44", "Anti-static for the control room, still muddy.", { r: "uncommon" }),
      mx("gold")("Gold Toe", "45", "Gold-plated toe cap. The steel one was feeling underdressed.", { r: "epic" }),
    ],
  },
  {
    col: "office",
    model: "glasses",
    name: "Safety Glasses",
    type: "Safety · Eye protection · EN 166 · anti-fog",
    label: "TYPE",
    grades: NONE,
    moves: [
      ["◎", "Clear View", "Wraparound lens, anti-fog coat", 30],
      ["■", "Impact", "Stops flying slag and bad ideas", 15],
    ],
    rows: [
      mx("clear")("Clear", "CLEAR", "Worn on the forehead more than on the eyes.", { r: "common" }),
      mx("tint")("Tinted", "SMOKE", "For sunny days and cool looks.", { r: "uncommon" }),
    ],
  },
  {
    col: "office",
    model: "earmuffs",
    name: "Ear Muffs",
    type: "Safety · Hearing protection · EN 352 · 30 dB",
    label: "NRR",
    grades: NONE,
    moves: [
      ["■", "Quiet", "Takes the grinder down to a hum", 30],
      ["◎", "Foam Seal", "Cushions the ears all shift", 15],
    ],
    rows: [mx("yellow")("", "30dB", "Silence is golden. Pipe cutting is loud.", { r: "common" })],
  },
  {
    col: "office",
    model: "gloves",
    name: "Work Gloves",
    type: "Safety · Cut resistant · EN 388 · nitrile palm",
    label: "SIZE",
    grades: NONE,
    moves: [
      ["■", "Cut Guard", "Level 5 protection from sharp plate edges", 30],
      ["◎", "Grip", "Handles oily pipe all day", 15],
    ],
    rows: [
      mx("grey")("Grey", "L", "Level five cut resistance and level one for the owner’s memory.", { r: "common" }),
      mx("orange")("Hi-Vis", "XL", "Bright enough to be found when dropped.", { r: "common" }),
    ],
  },
  {
    col: "office",
    model: "extinguisher",
    name: "Fire Extinguisher",
    type: "Safety · Dry powder · 6 kg · ABC",
    label: "SIZE",
    grades: NONE,
    moves: [
      ["▲", "Pull Pin", "Pull, aim, squeeze, sweep", 30],
      ["■", "Checked", "Tag says the inspection is current. Maybe", 15],
    ],
    rows: [
      mx("red")("6 kg", "6kg", "Hangs on the wall all year and is the star of one drill.", { r: "common" }),
      mx("co2")("CO2", "5kg", "Black horn for the control room’s sake.", { r: "uncommon" }),
    ],
  },
  {
    col: "office",
    model: "firstaid",
    name: "First Aid Kit",
    type: "Safety · First aid box · 25 persons",
    label: "SIZE",
    grades: NONE,
    moves: [
      ["■", "Patch Up", "Plasters, bandage and a lot of hope", 30],
      ["◎", "Restocked", "Restocked after the last report", 15],
    ],
    rows: [mx("white")("", "25P", "Green cross, white box. Mostly plasters and snacks.", { r: "common" })],
  },
  {
    col: "office",
    model: "mtc",
    name: "Mill Test Certificate",
    type: "Office · MTC · EN 10204 · inspection certificate",
    label: "TYPE",
    grades: NONE,
    moves: [
      ["◎", "Proof", "Chemistry and mechanicals, on paper", 30],
      ["■", "Traceable", "Links the pipe to the melt", 15],
    ],
    rows: [
      mx("a31")("3.1", "3.1", "The paper that tells you what the steel is actually made of.", {
        r: "common",
        first: true,
      }),
      mx("a32")("3.2", "3.2", "Witnessed by a third party. Takes three weeks and a lot of coffee.", { r: "rare" }),
      mx("nace")("NACE", "NACE", "Passed the sour test. Proof stapled to the pallet.", { r: "uncommon" }),
    ],
  },
  {
    col: "office",
    model: "stamp",
    name: "Company Stamp",
    type: "Office · Rubber stamp · self-inking",
    label: "INK",
    grades: NONE,
    moves: [
      ["■", "Approved", "One thump, one signature", 30],
      ["◎", "Wet Ink", "Takes a moment to dry. And a moment to explain", 15],
    ],
    rows: [
      mx("red")("Red", "RED", "Gives every paper the feeling of being important.", { r: "common" }),
      mx("blue")("Blue", "BLUE", "Makes every delivery note official.", { r: "common" }),
      mx("gold")("Gold", "GOLD", "Only used on the paper that finally gets paid.", { r: "epic" }),
    ],
  },
  {
    col: "office",
    model: "heattag",
    name: "Heat Number Tag",
    type: "Office · Metal tag · heat / lot no. · wire loop",
    label: "HEAT",
    grades: NONE,
    moves: [
      ["◎", "Trace", "Goes back to the melt shop", 30],
      ["■", "Wired On", "Twisted to the pipe with a little bit of wire", 15],
    ],
    rows: [
      mx("cs")("Steel", "A1042", "A little tag that explains where the whole pipe came from.", {
        r: "common",
        g: "STEEL",
      }),
      mx("ss")("Stainless", "B2231", "Hung on stainless so it can’t lie about its origin.", {
        r: "uncommon",
        g: "SS 316",
      }),
      mx("brass")("Brass", "C7708", "Engraved, not stamped. Someone cared.", { r: "rare" }),
    ],
  },
  {
    col: "office",
    model: "mug",
    name: "Coffee Mug",
    type: "Office · Ceramic mug · 350 ml · dishwasher safe",
    label: "VOL",
    grades: NONE,
    moves: [
      ["▲", "Refill", "Restores 20 energy at the 10 a.m. slump", 30],
      ["◎", "Warm Hands", "Warms cold fingers in the air-con", 15],
    ],
    rows: [
      mx("white")("White", "350ml", "Has a ring from every Monday since 2019.", { r: "common" }),
      mx("red")("Red", "350ml", "Paradise red. Hot coffee, hotter takes.", { r: "common" }),
      mx("black")("Black", "350ml", "Black coffee in a black mug. Nothing to see here.", { r: "uncommon" }),
      ti("Camp", "450ml", "Titanium camping mug. It has never been near a campfire.", {}),
      mx("gold")("Golden", "350ml", "Employee of the month. Nobody has seen the actual month.", { r: "legendary" }),
    ],
  },
  {
    col: "office",
    model: "caliper",
    name: "Vernier Caliper",
    type: "Office · Measuring tool · 0 – 150 mm · 0.02",
    label: "RANGE",
    grades: NONE,
    moves: [
      ["◎", "Measure Twice", "Reads wall thickness to a hundredth", 30],
      ["■", "Cut Once", "Because the pipe is already cut", 15],
    ],
    rows: [
      mx("steel")("Steel", "150mm", "Always lost in someone else’s pocket.", { r: "uncommon" }),
      mx("black")("Digital", "200mm", "Digital, eats batteries and tells no lies.", { r: "rare" }),
    ],
  },
  {
    col: "office",
    model: "tape",
    name: "Tape Measure",
    type: "Office · Steel tape · 5 m · magnetic tip",
    label: "LEN",
    grades: NONE,
    moves: [
      ["◎", "Mark It", "Measures to the millimetre", 30],
      ["■", "Auto-Lock", "Locks at the length you need", 15],
    ],
    rows: [mx("yellow")("", "5m", "Always borrowed. Never returned.", { r: "common" })],
  },
  {
    col: "office",
    model: "laptop",
    name: "Laptop",
    type: "Office · Notebook computer · quotes and stock",
    label: "RAM",
    grades: NONE,
    moves: [
      ["◎", "Quote Fast", "Spec text in, price out in seconds", 30],
      ["▲", "Stock Check", "Warehouse numbers on one screen", 15],
    ],
    rows: [
      mx("grey")("", "16GB", "Fourteen tabs, one mug of cold coffee and a spreadsheet.", { r: "uncommon" }),
      mx("black")("Rugged", "32GB", "Survived a coffee, a forklift and a long weekend.", { r: "rare" }),
    ],
  },
];

const pad = (n: number, w = 3) => String(n).padStart(w, "0");

function build(): { cards: CardDef[]; specs: Record<string, { model: string; mat: string }> } {
  const cards: CardDef[] = [];
  const specs: Record<string, { model: string; mat: string }> = {};
  let no = 0;
  for (const fam of FAMILIES) {
    for (const [mat, tag, stat, flavor, x] of fam.rows) {
      no += 1;
      const rarity = x?.r ?? MAT_RARITY[mat] ?? "common";
      const autoTag = mat === "cs" ? "" : (MAT_TAG[mat] ?? "");
      const nameTag = tag === "" ? autoTag : tag;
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
        id: `S1-${pad(no)}`,
        no,
        collection: fam.col,
        name: nameTag ? `${fam.name} ${nameTag}` : fam.name,
        rarity,
        material: x?.g ?? fam.grades[mat] ?? MISC_MAT_GRADE[mat] ?? MISC_GRADE[fam.model] ?? "",
        stat: { label: fam.label, value: stat },
        typeLine: x?.t ?? fam.type,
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
export const SERIES_1: readonly CardDef[] = built.cards;
/** Which model and material each art file is rendered from (the build-time pipeline reads this). */
export const ART_SPECS: Readonly<Record<string, { model: string; mat: string }>> = built.specs;
