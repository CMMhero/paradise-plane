import { WAREHOUSE_CATEGORY_INFO, type WarehouseCategory } from "./warehouse.ts";

/**
 * Which 3D picture a Live Stock line shows: the card art of the same product, in the same kind of material when
 * there is one. The type (`classify.ts`, from the item code) names the product, the description refines it
 * (`TEE` + "BARRED", `BALL` + "3PC") and names the material. A line whose product is unknown gets the picture of its
 * category, marked `exact: false`; a product is never shown as another product.
 */

/** Kinds of material that look different. */
export type StockMaterial =
  | "carbon"
  | "lowtemp"
  | "highyield"
  | "chromemoly"
  | "galvanized"
  | "stainless"
  | "duplex"
  | "superduplex"
  | "nickel"
  | "titanium";

const MATERIAL_NAME: Record<StockMaterial, string> = {
  carbon: "carbon steel",
  lowtemp: "low-temperature steel",
  highyield: "high-yield steel",
  chromemoly: "chrome-moly steel",
  galvanized: "galvanized steel",
  stainless: "stainless steel",
  duplex: "duplex steel",
  superduplex: "super duplex steel",
  nickel: "nickel alloy",
  titanium: "titanium",
};

/** What stands in when a product has no picture in a material: the nearest look, carbon steel last. */
const NEAREST: Record<StockMaterial, readonly StockMaterial[]> = {
  carbon: [],
  lowtemp: ["carbon"],
  highyield: ["carbon"],
  chromemoly: ["carbon"],
  galvanized: ["carbon"],
  stainless: ["duplex"],
  duplex: ["stainless", "superduplex"],
  superduplex: ["duplex", "stainless"],
  nickel: ["stainless"],
  titanium: ["stainless"],
};

type Pictures = Partial<Record<StockMaterial, string>>;
type Product = { name: string; art: Pictures };

/** `family("tee", "cs ss duplex")`: the art files of one model, by the alloy keys the card catalog uses. */
const ALLOY_KEYS: Record<string, StockMaterial> = {
  cs: "carbon",
  ss: "stainless",
  duplex: "duplex",
  sduplex: "superduplex",
  inconel: "nickel",
  ti: "titanium",
};
const family = (model: string, keys: string, more: Pictures = {}): Pictures => ({
  ...Object.fromEntries(keys.split(" ").map((key) => [ALLOY_KEYS[key]!, `${model}-${key}`])),
  ...more,
});
const only = (art: string): Pictures => ({ carbon: art });

/** Every product with a picture. Art is the file name without `.webp`. */
export const STOCK_PRODUCTS = {
  // pipe and tube
  pipe: {
    name: "Pipe",
    art: family("pipe", "cs ss duplex sduplex inconel ti", {
      lowtemp: "s5-pipe-frost-a333",
      chromemoly: "s5-pipe-moly-p11",
      galvanized: "s5-pipe-galv",
    }),
  },
  pipeGrade91: { name: "Grade 9 and 91 pipe", art: only("s5-pipe-p91-p91") },
  pipeWelded: { name: "Welded pipe", art: only("s5-pipe-carbon-efw") },
  pipe3lpe: { name: "3LPE coated pipe", art: only("s5-pipe-3lpe") },
  pipeEpoxy: { name: "Epoxy coated pipe", art: only("s5-pipe-epoxy") },
  mechTube: { name: "Mechanical tube", art: family("mechtube", "cs ss duplex") },
  motherPipe: { name: "Mother pipe", art: only("s6-hollow-mother") },
  tubing: { name: "Tubing", art: { carbon: "tubing-l80", stainless: "tubing-cr13" } },
  casing: { name: "Casing", art: { carbon: "casing-l80", stainless: "casing-cr13" } },
  tubingCoupling: { name: "Tubing or casing coupling", art: only("tcoupling-l80") },
  pupJoint: { name: "Pup joint", art: { carbon: "pupjoint-l80", stainless: "pupjoint-cr13" } },
  threadProtector: { name: "Thread protector", art: only("protector-red") },
  endCap: { name: "End cap", art: only("endcap-yellow") },
  // elbows and bends
  elbow90: {
    name: "90° elbow",
    art: family("elbow90", "cs ss duplex sduplex inconel ti", {
      lowtemp: "s5-elbow90-frost",
      chromemoly: "s5-elbow90-moly",
      galvanized: "s5-elbow90-galv",
    }),
  },
  elbow90sr: { name: "90° short-radius elbow", art: family("elbow90sr", "cs ss") },
  elbow45: {
    name: "45° elbow",
    art: family("elbow45", "cs ss duplex", { galvanized: "s5-elbow45-galv", highyield: "s5-elbow45-carbon-hy" }),
  },
  elbow180: { name: "180° return bend", art: family("elbow180", "cs ss") },
  elbowForged: { name: "Forged 90° elbow", art: family("elbowsw", "cs ss") },
  bend: { name: "Bend", art: family("bend", "cs ss") },
  // butt-weld fittings
  tee: { name: "Equal tee", art: family("tee", "cs ss duplex sduplex inconel", { galvanized: "s5-tee-galv" }) },
  teeReducing: { name: "Reducing tee", art: family("teered", "cs ss duplex", { lowtemp: "s5-teered-frost" }) },
  cross: { name: "Cross", art: family("cross", "cs ss") },
  lateral: { name: "Lateral", art: family("lateral", "cs ss") },
  reducerConcentric: {
    name: "Concentric reducer",
    art: family("concred", "cs ss duplex sduplex", {
      galvanized: "s5-concred-galv",
      chromemoly: "s5-concred-moly-22",
    }),
  },
  reducerEccentric: {
    name: "Eccentric reducer",
    art: family("eccred", "cs ss duplex", { lowtemp: "s5-eccred-frost-160" }),
  },
  cap: { name: "Pipe cap", art: family("cap", "cs ss duplex", { lowtemp: "s5-cap-frost-xxs" }) },
  stubEnd: { name: "Stub end", art: family("stubend", "cs ss duplex") },
  // forged fittings
  coupling: { name: "Full coupling", art: family("coupling", "cs ss") },
  couplingHalf: { name: "Half coupling", art: family("halfcoupling", "cs ss") },
  union: { name: "Union", art: family("union", "cs ss", { lowtemp: "s5-union-frost" }) },
  unionHammer: { name: "Hammer union", art: only("s5-hammer-blue") },
  bushing: { name: "Bushing", art: family("bushing", "cs ss duplex") },
  hexNipple: { name: "Hex nipple", art: family("hexnipple", "cs ss") },
  pipeNipple: { name: "Pipe nipple", art: family("pipenipple", "cs ss") },
  swage: { name: "Concentric swage", art: family("swage", "cs ss duplex") },
  swageEccentric: { name: "Eccentric swage", art: only("s5-swage-carbon-ecc") },
  plugHex: { name: "Hex head plug", art: family("hexplug", "cs ss duplex") },
  plugRound: { name: "Round head plug", art: family("roundplug", "cs ss") },
  plugBull: { name: "Bull plug", art: family("bullplug", "cs ss") },
  weldolet: {
    name: "Weldolet",
    art: family("weldolet", "cs ss duplex sduplex inconel", { lowtemp: "s5-olet-weld-frost" }),
  },
  sockolet: { name: "Sockolet", art: family("sockolet", "cs ss", { lowtemp: "s5-olet-sock-frost" }) },
  threadolet: { name: "Threadolet", art: family("threadolet", "cs ss") },
  latrolet: { name: "Latrolet", art: family("latrolet", "cs ss") },
  elbolet: { name: "Elbolet", art: family("elbolet", "cs ss") },
  nipolet: { name: "Nipolet", art: family("nipolet", "cs ss") },
  sweepolet: { name: "Sweepolet", art: family("sweepolet", "cs ss") },
  // flanges and line blanks
  flangeWn: {
    name: "Welding neck flange",
    art: family("wn", "cs ss duplex sduplex inconel ti", {
      lowtemp: "s5-flange-wn-frost",
      chromemoly: "s5-flange-wn-moly",
      highyield: "s5-flange-wn-f52",
    }),
  },
  flangeWnRtj: {
    name: "Welding neck flange, ring joint",
    art: family("wnrtj", "cs ss inconel", { lowtemp: "s5-flange-wnrtj-frost", chromemoly: "s5-flange-wnrtj-moly" }),
  },
  flangeLwn: { name: "Long welding neck flange", art: family("lwn", "cs ss") },
  flangeSo: { name: "Slip-on flange", art: family("so", "cs ss duplex", { galvanized: "s5-flange-so-galv" }) },
  flangeSw: { name: "Socket weld flange", art: family("sw", "cs ss") },
  flangeThreaded: { name: "Threaded flange", art: family("screwed", "cs ss") },
  flangeLapJoint: { name: "Lap joint flange", art: family("lapjoint", "cs ss duplex") },
  flangeReducing: { name: "Reducing flange", art: family("redflange", "cs ss") },
  flangeOrifice: { name: "Orifice flange", art: family("orifice", "cs ss duplex") },
  flangeBlind: {
    name: "Blind flange",
    art: family("blind", "cs ss duplex sduplex inconel", { galvanized: "s5-flange-blind-galv" }),
  },
  flangeBlindRtj: { name: "Blind flange, ring joint", art: family("blindrtj", "cs ss duplex inconel") },
  spectacle: { name: "Spectacle blind", art: family("spectacle", "cs ss duplex") },
  paddleBlank: { name: "Paddle blank", art: family("spade", "cs ss") },
  paddleSpacer: { name: "Paddle spacer and blank", art: only("s5-spacer-carbon") },
  // valves
  valveGate: { name: "Gate valve", art: family("gate", "cs ss duplex sduplex inconel") },
  valveGateForged: { name: "Forged gate valve", art: family("gatesw", "cs ss", { lowtemp: "s5-forged-gate-frost" }) },
  valveGlobe: { name: "Globe valve", art: family("globe", "cs ss duplex") },
  valveGlobeForged: { name: "Forged globe valve", art: only("s5-forged-globe-carbon") },
  valveCheck: { name: "Check valve", art: family("check", "cs ss duplex sduplex", { lowtemp: "s5-check-lcc" }) },
  valveCheckWafer: { name: "Wafer check valve", art: family("wafercheck", "cs ss duplex") },
  valveBall: { name: "Ball valve", art: family("ball", "cs ss duplex sduplex inconel ti") },
  valveBall3pc: { name: "Three-piece ball valve", art: family("ball3pc", "cs ss") },
  valveBallTrunnion: { name: "Trunnion ball valve", art: only("s5-trunnion-lcc") },
  valveButterfly: { name: "Butterfly valve", art: family("butterfly", "cs ss duplex sduplex") },
  valveDbb: { name: "Double block and bleed valve", art: family("dbb", "cs ss duplex sduplex inconel") },
  valveNeedle: { name: "Needle valve", art: family("needle", "cs ss duplex inconel") },
  valveAngle: { name: "Angle valve", art: family("anglevalve", "cs ss duplex") },
  valveFoot: { name: "Foot valve", art: family("footvalve", "cs ss") },
  valvePlug: { name: "Plug valve", art: family("plugvalve", "cs ss duplex") },
  valveRelief: { name: "Safety relief valve", art: family("prv", "cs ss") },
  strainer: { name: "Y strainer", art: family("strainer", "cs ss duplex sduplex") },
  // gaskets and bolting
  gasketSpiral: { name: "Spiral wound gasket", art: family("spiral", "ss duplex inconel", { carbon: "spiral-ss" }) },
  gasketSpiralPtfe: { name: "Spiral wound gasket, PTFE filler", art: only("s5-spiral-ptfe") },
  gasketRing: { name: "Ring joint gasket", art: family("rtj", "cs ss inconel", { chromemoly: "s5-rtj-f5" }) },
  gasketSheet: { name: "Sheet gasket", art: only("sheetring-cnaf") },
  gasketGraphite: { name: "Graphite sheet gasket", art: only("sheetring-graph") },
  gasketPtfe: { name: "PTFE sheet gasket", art: only("sheetring-ptfe") },
  gasketRubber: { name: "Rubber gasket", art: only("s5-sheet-nbr") },
  gasketKammprofile: {
    name: "Kammprofile gasket",
    art: family("kamm", "ss duplex inconel", { carbon: "kamm-ss" }),
  },
  isolationKit: { name: "Flange isolation kit", art: family("isokit", "ss duplex", { carbon: "isokit-ss" }) },
  oring: { name: "O-ring", art: only("oring-viton") },
  packing: { name: "Braided gland packing", art: only("s5-packing-graphite") },
  studBolt: {
    name: "Stud bolt",
    art: {
      carbon: "stud-black",
      stainless: "stud-ss",
      nickel: "stud-inconel",
      titanium: "stud-ti",
      galvanized: "s5-stud-hdg",
    },
  },
  studBoltPtfe: { name: "PTFE coated stud bolt", art: only("s5-stud-ptfe") },
  studBoltZinc: { name: "Zinc plated stud bolt", art: only("s5-stud-zinc") },
  hexBolt: { name: "Hex bolt", art: { carbon: "hexbolt-black", stainless: "hexbolt-ss", nickel: "hexbolt-inconel" } },
  eyeBolt: { name: "Eye bolt", art: only("s5-eyebolt-b7") },
  uBolt: { name: "U-bolt", art: family("ubolt", "cs ss") },
  anchorBolt: { name: "Anchor bolt", art: only("anchor-cs") },
  threadedRod: { name: "Threaded rod", art: { carbon: "threadrod-black", stainless: "threadrod-ss" } },
  nut: { name: "Heavy hex nut", art: { carbon: "nut-black", stainless: "nut-ss", nickel: "nut-inconel" } },
  washer: { name: "Flat washer", art: family("washer", "cs ss") },
  // plate, bar and sections
  plate: { name: "Plate", art: family("plate", "cs ss duplex sduplex inconel ti") },
  plateChecker: { name: "Checkered plate", art: family("checker", "cs ss") },
  barRound: { name: "Round bar", art: family("roundbar", "cs ss duplex inconel") },
  barFlat: { name: "Flat bar", art: family("flatbar", "cs ss duplex") },
  barSquare: { name: "Square bar", art: family("squarebar", "cs ss") },
  barHex: { name: "Hex bar", art: family("hexbar", "cs ss") },
  barHollow: { name: "Hollow bar", art: family("hollowbar", "cs ss duplex") },
  angle: { name: "Angle bar", art: family("angle", "cs ss") },
  channel: { name: "Channel", art: family("channel", "cs ss") },
  beam: { name: "H-beam", art: only("beam-cs") },
  forgedRing: { name: "Forged ring", art: family("forgering", "cs ss inconel") },
  // rough and raw
  billet: { name: "Billet", art: only("s6-billet-round") },
  roughFlange: { name: "Rough flange forging", art: only("s6-blank-flange") },
  roughElbow: { name: "Rough elbow", art: only("s6-blank-elbow") },
  roughRing: { name: "Rough ring forging", art: only("s6-blank-ring") },
  roughBody: { name: "Rough valve body", art: only("s6-casting-wcb") },
  // Series 7: fittings and covers, spares, small fasteners, the workshop
  boss: { name: "Threaded boss", art: family("s7-boss", "cs ss") },
  plugSquare: { name: "Square head plug", art: family("s7-sqplug", "cs ss") },
  couplingReducing: { name: "Reducing coupling", art: family("s7-redcoupling", "cs ss") },
  couplingEccentric: { name: "Eccentric reducing coupling", art: only("s7-redcoupling-ecc") },
  teeBarred: { name: "Barred tee", art: only("s7-barredtee-cs") },
  closure: { name: "Quarter-turn closure", art: only("s7-closure-red") },
  flangeProtector: { name: "Flange protector", art: only("s7-flangeprotector-yellow") },
  valveManifold: { name: "Instrument manifold", art: { stainless: "s7-manifold-ss" } },
  stem: { name: "Valve stem", art: { carbon: "s7-stem-cr13", stainless: "s7-stem-ss" } },
  seatRing: { name: "Valve seat ring", art: only("s7-seatring-hf") },
  roughBonnet: { name: "Rough valve bonnet", art: only("s7-bonnet-wcb") },
  yoke: { name: "Valve yoke", art: only("s7-yoke-blue") },
  gland: { name: "Gland and gland flange", art: only("s7-gland-ss") },
  handwheel: { name: "Handwheel", art: only("s7-handwheel-red") },
  wedge: { name: "Valve wedge", art: only("s7-wedge-hf") },
  gearOperator: { name: "Gear operator", art: only("s7-gearop-grey") },
  valveBallPart: { name: "Trunnion ball", art: { carbon: "s7-ball-enp", stainless: "s7-ball-ss" } },
  socketScrew: {
    name: "Socket head cap screw",
    art: { carbon: "s7-socketscrew-black", stainless: "s7-socketscrew-ss" },
  },
  springWasher: { name: "Spring washer", art: only("s7-springwasher-ss") },
  lockWasher: { name: "Tooth lock washer", art: only("s7-lockwasher-zinc") },
  thrustWasher: { name: "Thrust washer", art: only("s7-thrustwasher-bronze") },
  splitPin: { name: "Split pin", art: only("s7-splitpin-cs") },
  parallelPin: { name: "Parallel pin", art: only("s7-parallelpin-cs") },
  packingPtfe: { name: "PTFE gland packing rings", art: only("s7-packing-ptfe") },
  hollowSection: { name: "Square hollow section", art: { carbon: "s7-shs-cs", galvanized: "s7-shs-galv" } },
  grating: { name: "Steel grating", art: only("s7-grating-galv") },
  cuttingInsert: { name: "Carbide cutting insert", art: only("s7-insert-tin") },
  toolHolder: { name: "Turning tool holder", art: only("s7-holder-steel") },
  bandsawBlade: { name: "Bandsaw blade", art: only("s7-bandsaw-m42") },
  weldWire: { name: "Welding wire", art: { carbon: "s6-spool-er70", nickel: "s6-spool-er625" } },
} as const satisfies Record<string, Product>;
export type StockProductId = keyof typeof STOCK_PRODUCTS;

/** The picture of a line whose product is not known: something typical of its category. */
export const STOCK_CATEGORY_ART: Record<WarehouseCategory, string> = {
  pipes: "pipe-cs",
  flanges: "wn-cs",
  elbows: "elbow90-cs",
  fittings: "tee-cs",
  valves: "gate-cs",
  gaskets: "spiral-ss",
  other: "crate-wood",
};

type Rule = readonly [RegExp, StockProductId | null];
/** The first rule that matches. `null` means "a known product without a picture": the category picture, no guess. */
const firstOf = (d: string, rules: readonly Rule[]): StockProductId | null | undefined =>
  rules.find(([pattern]) => pattern.test(d))?.[1];

/** Threaded or socket ends, or the pressure classes only forged fittings come in. */
const FORGED_ENDS = /\bSW\b|\bNPT\b|\bTHD\b|\bTHR(?:EADED)?\b|\bSCREWED\b|\bSCRD\b|\b[369]000\s*#|#\s*[369]000\b/;
const RING_JOINT = /\bRTJ\b|\bRJ\b|RING JOINT/;

const FITTING_RULES: readonly Rule[] = [
  [/HAMMER UNION/, "unionHammer"],
  [/\bUNION\b/, "union"],
  [/SWAGE.*\bECC|\bECC.*SWAGE/, "swageEccentric"],
  [/SWAGE/, "swage"],
  [/WELD-?O-?LET|\bW-O-L\b/, "weldolet"],
  [/SOCK-?O-?LET|\bS-O-L\b/, "sockolet"],
  [/THREAD-?O-?LET|\bT-O-L\b/, "threadolet"],
  [/LATR-?O-?LET|\bL-O-L\b/, "latrolet"],
  [/ELB?-?O-?LET|\bE-O-L\b/, "elbolet"],
  [/NIP-?O-?LET|\bN-O-L\b/, "nipolet"],
  [/SWEEP-?O-?LET/, "sweepolet"],
  [/HALF C/, "couplingHalf"],
  [/\bECC\w*\.?\b.*COUPLING/, "couplingEccentric"],
  [/\bRED\w*\.? ?C(?:OUPLING|PLG)|COUPLING RED/, "couplingReducing"],
  [/COUPLING|\bCPLG\b/, "coupling"],
  [/BUSH/, "bushing"],
  [/HEX\w* NIPPLE|DBL ?\/? ?HEX/, "hexNipple"],
  [/NIPPLE/, "pipeNipple"],
  [/BULL PLUG/, "plugBull"],
  [/ROUND (?:HEAD )?PLUG/, "plugRound"],
  [/\bSQ(?:UARE|\.)? ?(?:HEAD )?PLUG/, "plugSquare"],
  [/\bPLUG\b/, "plugHex"],
  [/\bBOSS\b/, "boss"],
  [/MALE CONNECTOR/, null],
  [/STUB ?END/, "stubEnd"],
  [/\bTEE\b.*\bRED|\bRED\w*\.? TEE\b|\bT\.? ?RED\b/, "teeReducing"],
  [/\bTEE\b/, "tee"],
  [/\bCROSS\b/, "cross"],
  [/\bLATERAL\b/, "lateral"],
  [/\bECC\w*\.? ?RED|^E\.? ?RED\b|\bRED\w*\.? ECC/, "reducerEccentric"],
  [/\bCON\w*\.? ?RED|^C\.? ?RED\b|\bREDUCER\b|\bRED\b/, "reducerConcentric"],
  [/\bCAP\b/, "cap"],
  [/\bBEND\b/, "bend"],
];
const FLANGE_RULES: readonly Rule[] = [
  [/ORIFICE/, "flangeOrifice"],
  [/\bSPECT|FIG(?:URE)?\.? ?8/, "spectacle"],
  [/SPACER/, "paddleSpacer"],
  [/PADDLE|SPADE/, "paddleBlank"],
  [/LAP ?-?JOINT|\bLJ\b/, "flangeLapJoint"],
  [/\bLWN\b|LONG W/, "flangeLwn"],
  [/\bRED\w*\.? FL|\bFL(?:G|ANGE) RED/, "flangeReducing"],
  [/\bBLIND\b|\bBL\b/, "flangeBlind"],
  [/\bWN\b|WELD(?:ING)? ?NECK/, "flangeWn"],
  [/\bSO\b|SLIP ?-?ON/, "flangeSo"],
  [/^SW\b|\bSW FL|SOCKET/, "flangeSw"],
  [/SCREWED|THREADED|\bSC FLG\b|\bNPT\b/, "flangeThreaded"],
];
const VALVE_RULES: readonly Rule[] = [
  [/MANIFOLD/, "valveManifold"],
  [/^DBB\b|DOUBLE BLOCK/, "valveDbb"],
  [/BUTTERFLY|\bBUTT V/, "valveButterfly"],
  [/\bNEEDLE\b/, "valveNeedle"],
  [/STRAINER/, "strainer"],
  [/\bGATE\b/, "valveGate"],
  [/\bGLOBE\b/, "valveGlobe"],
  [/\bCHECK\b/, "valveCheck"],
  [/\bANGLE V/, "valveAngle"],
  [/\bFOOT V/, "valveFoot"],
  [/\bPLUG V/, "valvePlug"],
  [/\bRELIEF\b|\bSAFETY V|\bPSV\b|\bPRV\b/, "valveRelief"],
  [/\bBALL V/, "valveBall"],
];
const GASKET_RULES: readonly Rule[] = [
  [/KAMM/, "gasketKammprofile"],
  [/ISOLAT|INSULAT/, "isolationKit"],
  [/O-?RING\b/, "oring"],
  [/RING JOINT|\bRTJ\b|\bRJ\b|OCTAGONAL|OVAL RING/, "gasketRing"],
  [/SPIRAL|\bSPW\b|\bSWG\b/, "gasketSpiral"],
  [/PACKING.*(?:PTFE|TEFLON)|(?:PTFE|TEFLON).*PACKING/, "packingPtfe"],
  [/PACKING/, "packing"],
  [/PTFE|TEFLON/, "gasketPtfe"],
  [/\bNBR\b|RUBBER|NEOPRENE|EPDM|VITON/, "gasketRubber"],
  [/GRAPH/, "gasketGraphite"],
  [/ASBESTOS|CNAF|KLINGER|SHEET|\bNON ASB/, "gasketSheet"],
];
const BOLTING_RULES: readonly Rule[] = [
  [/SPRING WASHER/, "springWasher"],
  [/LOCK ?WASHER/, "lockWasher"],
  [/THRUST WASHER/, "thrustWasher"],
  [/SOCKET (?:HEAD )?(?:CAP )?SCREW|\bCAP SCREW|ALLEN/, "socketScrew"],
  [/SPLIT PIN|COTTER/, "splitPin"],
  [/PARALLEL PIN|DOWEL/, "parallelPin"],
  [/\bSTUD\b|\bSTB\b|\bSTUD BOLT/, "studBolt"],
  [/\bEYE ?BOLT/, "eyeBolt"],
  [/\bU-?BOLT/, "uBolt"],
  [/\bANCHOR/, "anchorBolt"],
  [/THREAD(?:ED)? ROD|LONG DRAT/, "threadedRod"],
  [/\bBOLTS?\b/, "hexBolt"],
  [/\bNUTS?\b/, "nut"],
  [/\bWASHERS?\b/, "washer"],
];
const OTHER_RULES: readonly Rule[] = [
  [/\bWASHER|\bPIN\b|\bSCREW\b/, null],
  [/GRATING/, "grating"],
  [/HOLLOW SECTION|\bSHS\b/, "hollowSection"],
  [/FL(?:AN)?GE?.*PROTECTOR/, "flangeProtector"],
  [/END CAP/, "endCap"],
  [/PROTECTOR/, "threadProtector"],
  [/PUP ?JOINT/, "pupJoint"],
  [/PACKING/, "packing"],
  [/CHECKER|CHEQUER/, "plateChecker"],
  [/\bPLATE\b|\bPLAT\b/, "plate"],
  [/HOLLOW BAR/, "barHollow"],
  [/ROUND BAR/, "barRound"],
  [/FLAT BAR/, "barFlat"],
  [/SQ(?:UARE)? BAR/, "barSquare"],
  [/HEX\w* BAR/, "barHex"],
  [/ANGLE BAR|\bL-?BAR\b/, "angle"],
  [/CHANN?EL|\bUNP\b|\bCNP\b/, "channel"],
  [/\b[HI]-?BEAM\b|\bWF\b/, "beam"],
  [/MOTHER PIPE/, "motherPipe"],
  [/MECHANICAL TUBE/, "mechTube"],
  [/BILLET/, "billet"],
];

/** The type names `classify.ts` gives, for lines whose description says no more than the code does. */
const TYPE_PRODUCT: Record<string, StockProductId | null> = {
  PIPE: "pipe",
  BEND: "bend",
  TEE: "tee",
  "TEE RED": "teeReducing",
  RED: "reducerConcentric",
  "CONC REDUCER": "reducerConcentric",
  "ECC REDUCER": "reducerEccentric",
  CAP: "cap",
  COUPLING: "coupling",
  "HALF COUPLING": "couplingHalf",
  "RED COUPLING": "couplingReducing",
  "ECC RED COUPLING": "couplingEccentric",
  UNION: "union",
  SWAGE: "swage",
  "ECC SWAGE": "swageEccentric",
  "HEX NIPPLE": "hexNipple",
  NIPPLE: "pipeNipple",
  "STUB END": "stubEnd",
  BUSHING: "bushing",
  BOSS: "boss",
  PLUG: "plugHex",
  "HEX PLUG": "plugHex",
  "ROUND PLUG": "plugRound",
  "SQUARE PLUG": "plugSquare",
  "BULL PLUG": "plugBull",
  "MALE CONNECTOR": null,
  WELDOLET: "weldolet",
  SOCKOLET: "sockolet",
  THREADOLET: "threadolet",
  LATROLET: "latrolet",
  ELBOLET: "elbolet",
  NIPOLET: "nipolet",
  WN: "flangeWn",
  SO: "flangeSo",
  BLIND: "flangeBlind",
  SW: "flangeSw",
  "LAP JOINT": "flangeLapJoint",
  "SPECTACLE BLIND": "spectacle",
  SPACER: "paddleSpacer",
  "PADDLE BLANK": "paddleBlank",
  ORIFICE: "flangeOrifice",
  SCREWED: "flangeThreaded",
  GATE: "valveGate",
  GLOBE: "valveGlobe",
  CHECK: "valveCheck",
  BALL: "valveBall",
  BUTTERFLY: "valveButterfly",
  DBB: "valveDbb",
  NEEDLE: "valveNeedle",
  ANGLE: "valveAngle",
  FOOT: "valveFoot",
  STRAINER: "strainer",
  MANIFOLD: "valveManifold",
  // Goods without a rack, and spare parts.
  TUBING: "tubing",
  CASING: "casing",
  "TUBING COUPLING": "tubingCoupling",
  "PUP JOINT": "pupJoint",
  "THREAD PROTECTOR": "threadProtector",
  "END CAP": "endCap",
  "FLANGE PROTECTOR": "flangeProtector",
  "ROUGH FORGING": "roughFlange",
  "MOTHER PIPE": "motherPipe",
  "MECHANICAL TUBE": "mechTube",
  "CUTTING INSERT": "cuttingInsert",
  "TOOL HOLDER": "toolHolder",
  "BANDSAW BLADE": "bandsawBlade",
  PLATE: "plate",
  "CHECKERED PLATE": "plateChecker",
  GRATING: "grating",
  "HOLLOW SECTION": "hollowSection",
  "ROUND BAR": "barRound",
  "FLAT BAR": "barFlat",
  "SQUARE BAR": "barSquare",
  "HEX BAR": "barHex",
  "HOLLOW BAR": "barHollow",
  "ANGLE BAR": "angle",
  CHANNEL: "channel",
  BEAM: "beam",
  BILLET: "billet",
  PACKING: "packing",
  "WELDING WIRE": "weldWire",
  STEM: "stem",
  "SEAT RING": "seatRing",
  BONNET: "roughBonnet",
  "VALVE BODY": "roughBody",
  YOKE: "yoke",
  GLAND: "gland",
  "GLAND FLANGE": "gland",
  HANDWHEEL: "handwheel",
  WEDGE: "wedge",
  "GEAR OPERATOR": "gearOperator",
  "VALVE BALL": "valveBallPart",
  CLOSURE: "closure",
  "SOCKET SCREW": "socketScrew",
  "SPRING WASHER": "springWasher",
  "LOCK WASHER": "lockWasher",
  "THRUST WASHER": "thrustWasher",
  "SPLIT PIN": "splitPin",
  "PARALLEL PIN": "parallelPin",
};

/** Details in the description that make a more precise product of the one the code names. */
function refine(id: StockProductId, d: string): StockProductId | null {
  switch (id) {
    case "pipe":
      if (/\b3LPE\b|\b3LPP\b/.test(d)) return "pipe3lpe";
      if (/\bFBE\b|EPOXY/.test(d)) return "pipeEpoxy";
      if (/\bP91?\b/.test(d)) return "pipeGrade91";
      return /\bEFW\b|\bLSAW\b|\bSAWL\b/.test(d) && !/\bSS\b|\b3(?:04|16|21)/.test(d) ? "pipeWelded" : id;
    case "elbow90":
    case "elbow90sr":
      return FORGED_ENDS.test(d) ? "elbowForged" : id;
    case "tee":
      if (/\bBARR?ED\b/.test(d)) return "teeBarred";
      return /\bTEE\b.*\bRED|\bRED\w*\.? TEE\b|\bT\.? ?RED\b/.test(d) ? "teeReducing" : id;
    case "coupling":
      if (/HALF C/.test(d)) return "couplingHalf";
      if (/\bECC/.test(d)) return "couplingEccentric";
      return /\bRED/.test(d) ? "couplingReducing" : id;
    case "swage":
      return /\bECC/.test(d) ? "swageEccentric" : id;
    case "plugHex":
      if (/\bSQ(?:UARE)?\b/.test(d)) return "plugSquare";
      return /BULL/.test(d) ? "plugBull" : /ROUND/.test(d) ? "plugRound" : id;
    case "roughFlange":
      if (/ELBOW/.test(d)) return "roughElbow";
      return /\bRING\b/.test(d) ? "roughRing" : /BODY|BONNET/.test(d) ? "roughBody" : /BILLET/.test(d) ? "billet" : id;
    case "union":
      return /HAMMER/.test(d) ? "unionHammer" : id;
    case "flangeWn":
      if (/\bLWN\b|LONG W/.test(d)) return "flangeLwn";
      return RING_JOINT.test(d) ? "flangeWnRtj" : id;
    case "flangeBlind":
      return RING_JOINT.test(d) ? "flangeBlindRtj" : id;
    case "valveGate":
      return FORGED_ENDS.test(d) || /\b(?:800|1500|2500)\s*#|\bA105|\bLF2\b/.test(d) ? "valveGateForged" : id;
    case "valveGlobe":
      return FORGED_ENDS.test(d) || /\b800\s*#|\bA105/.test(d) ? "valveGlobeForged" : id;
    case "valveCheck":
      return /WAFER|DUAL PLATE/.test(d) ? "valveCheckWafer" : id;
    case "valveBall":
      if (/BUTTERFLY|\bBUTT V/.test(d)) return "valveButterfly";
      if (/TRUNNION|\bTRUN\b/.test(d)) return "valveBallTrunnion";
      return /\b3 ?-?PC\b|THREE PIECE/.test(d) || FORGED_ENDS.test(d) ? "valveBall3pc" : id;
    case "hollowSection":
      // Only the square one has a picture; a rectangular or round section is another shape.
      return /\bRHS\b|\bCHS\b|RECTANG|ROUND HOLLOW/.test(d) ? null : id;
    case "packing":
      return /PTFE|TEFLON/.test(d) ? "packingPtfe" : id;
    case "gasketSpiral":
      return /PTFE|TEFLON/.test(d) ? "gasketSpiralPtfe" : id;
    case "studBolt":
      if (/PTFE|XYLAN|TEFLON/.test(d)) return "studBoltPtfe";
      return /ZINC|\bZN\b|\bZP\b/.test(d) ? "studBoltZinc" : id;
    default:
      return id;
  }
}

const ELBOW_TYPE = /^(ELBOW|RETURN)(?: (\d+))?(?: ([LS]R))?$/;
const RULES: Record<WarehouseCategory, readonly Rule[]> = {
  pipes: [[/./, "pipe"]],
  elbows: [],
  fittings: FITTING_RULES,
  flanges: FLANGE_RULES,
  valves: VALVE_RULES,
  gaskets: [...GASKET_RULES, ...BOLTING_RULES],
  other: OTHER_RULES,
};

const FLANGE_CODES: ReadonlySet<string> = new Set(["WN", "SO", "SW"]);

export type StockLine = { category: WarehouseCategory; type: string | null; description: string };

/** The product a stock line is, or null when it has no picture of its own. */
export function stockProduct({ category, type, description }: StockLine): StockProductId | null {
  const d = description.toUpperCase();
  const elbow = type ? ELBOW_TYPE.exec(type) : null;
  if (elbow)
    return refine(
      elbow[1] === "RETURN"
        ? "elbow180"
        : (elbow[2] ?? "90") !== "90"
          ? "elbow45"
          : elbow[3] === "SR"
            ? "elbow90sr"
            : "elbow90",
      d,
    );
  // `RED`, `OLET`, `GASKET` and `BOLT` name a group: only the description says which one.
  const group = type === "RED" || type === "OLET" || type === "GASKET" || type === "BOLT";
  // A two-letter type is the code itself when `classify.ts` does not know it: `SW` is a flange only among the flanges.
  const foreign = type !== null && FLANGE_CODES.has(type) && category !== "flanges";
  if (type && !group && !foreign && type in TYPE_PRODUCT) {
    const id = TYPE_PRODUCT[type]!;
    return id && refine(id, d);
  }
  if (type === "BOLT") {
    const id = firstOf(d, BOLTING_RULES);
    return id === undefined ? "studBolt" : id && refine(id, d);
  }
  const id = firstOf(d, RULES[category]);
  if (id === undefined) return type === "RED" ? "reducerConcentric" : null;
  return id && refine(id, d);
}

/** Trim, ball and seat materials (`BALL:316`, `B:316`) are not what the body is made of. */
const PART_MATERIAL = /\b(?:BALL|B|BODY TRIM|TRIM|DISC|SEAT|STEM)\s*:\s*\S+/g;
const GRADES: readonly (readonly [RegExp, StockMaterial])[] = [
  [/\b(?:F53|F55|2507|S?327[56]0)\b/, "superduplex"],
  [/\bA?694\b|\bF(?:42|46|52|56|65|70)\b|\bWPHY\b/, "highyield"],
  [/\b(?:F51|F60|2205|S?3180[35]|S?32205)\b|(?<!SUPER )\bDUPLEX\b/, "duplex"],
  [/SUPER DUPLEX/, "superduplex"],
  [/\bINCO(?:NEL|LOY)?\b|\bN0(?:6625|8825|6600|4400)\b|\bALLOY ?(?:625|825|600|400)\b|\bMONEL\b/, "nickel"],
  [/\bTITANIUM\b|\bTI ?GR/, "titanium"],
  [/\b(?:WP|F|P)(?:5|9|11|12|22|91)\b|\bA335\b/, "chromemoly"],
  [/\bLF[23]\b|\bWPL ?[36]\b|\bLC[BC]\b|\bA(?:333|350|420)\b/, "lowtemp"],
  [
    /\b(?:F|WP|TP|CF)?3(?:04|16|21|47|10)(?:\/?L)?(?:\/L?[SW]?)?(?=\W|$)|\bCF[38]M?\b|\bSS\b|STAINLESS|\bB8M?\b/,
    "stainless",
  ],
  [/\bGALV|\bHDG\b/, "galvanized"],
  // A bare number is a grade only when it is not a size or a rating (`105 "`, `36"`).
  [/\bA(?:105N?|106|234|36|516|53|193)\b|\b10[56]N?\b(?!["'#.])|\bWPB\b|\bWCB\b|\b5L\b/, "carbon"],
];

/** The kind of material a description names; carbon steel when it names none. A coating (galvanized) wins over the steel. */
export function stockMaterial(description: string): StockMaterial {
  const d = description.toUpperCase().replace(PART_MATERIAL, " ");
  if (/\bGALV|\bHDG\b/.test(d)) return "galvanized";
  // `F60` is duplex as a forging (A182) and high-yield as a pipeline flange (A694).
  if (/\bA?694\b/.test(d)) return "highyield";
  let best: { at: number; material: StockMaterial } | null = null;
  for (const [pattern, material] of GRADES) {
    const at = pattern.exec(d)?.index;
    if (at !== undefined && (!best || at < best.at)) best = { at, material };
  }
  return best?.material ?? "carbon";
}

export type StockPicture = {
  /** The card art file (`tee-ss.webp`): `cardThumbUrl` for the row, `cardArtUrl` for the large view. */
  art: string;
  /** What the picture shows: `Reducing tee, stainless steel`. */
  name: string;
  /** False when it is only typical of the category, because the product has no picture or is not known. */
  exact: boolean;
};

/** The picture of a stock line. Always answers something; see `exact`. */
export function stockPicture(line: StockLine): StockPicture {
  const id = stockProduct(line);
  if (!id)
    return {
      art: `${STOCK_CATEGORY_ART[line.category]}.webp`,
      name: WAREHOUSE_CATEGORY_INFO[line.category].label,
      exact: false,
    };
  const { name, art }: Product = STOCK_PRODUCTS[id];
  const wanted = stockMaterial(line.description);
  const shown = [wanted, ...NEAREST[wanted], "carbon" as const].find((material) => art[material]);
  const file = shown ? art[shown]! : Object.values(art)[0]!;
  const many = Object.keys(art).length > 1;
  return { art: `${file}.webp`, name: many && shown ? `${name}, ${MATERIAL_NAME[shown]}` : name, exact: true };
}
