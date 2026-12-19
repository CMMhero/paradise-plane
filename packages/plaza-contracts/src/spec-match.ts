import { z } from "zod";

/**
 * Spec Match's catalog of what can be ordered: items, sizes, ratings, material grades and ends,
 * and which combinations are valid. Shared so the browser offers only valid picks and the server
 * refuses anything else. These are game rules built on common ASME and ASTM practice, kept
 * narrower than the standards; docs/minigames.md lists every claim for the product team to check.
 */

export const SPEC_FIELDS = ["item", "size", "rating", "material", "end"] as const;
export type SpecField = (typeof SPEC_FIELDS)[number];

export type ItemFamily = "valve" | "flange" | "fitting" | "pipe";
/** How the part is made, which decides the ASTM grade: a valve body is cast, a flange forged. */
export type ProductForm = "forged" | "cast" | "wrought" | "pipe";
export type SteelFamily = "carbon" | "stainless" | "low-temp";
export type RatingKind = "class" | "forged-class" | "schedule";
export type JointKind = "bolted" | "welded" | "threaded" | "between-flanges";

export const SIZES = ["1/2", "3/4", "1", "1-1/2", "2", "3", "4", "6", "8", "10", "12", "16", "20", "24"] as const;
export type SpecSize = (typeof SIZES)[number];
const sizeIndex = (size: SpecSize) => SIZES.indexOf(size);
const SMALL_BORE_MAX: SpecSize = "1-1/2";
export const isSmallBore = (size: SpecSize) => sizeIndex(size) <= sizeIndex(SMALL_BORE_MAX);
const sizesFrom = (from: SpecSize, to: SpecSize) => SIZES.slice(sizeIndex(from), sizeIndex(to) + 1);

export const RATINGS = {
  cl150: { label: "Class 150", kind: "class", rank: 0 },
  cl300: { label: "Class 300", kind: "class", rank: 1 },
  cl600: { label: "Class 600", kind: "class", rank: 2 },
  cl900: { label: "Class 900", kind: "class", rank: 3 },
  cl1500: { label: "Class 1500", kind: "class", rank: 4 },
  cl2500: { label: "Class 2500", kind: "class", rank: 5 },
  cl3000: { label: "Class 3000", kind: "forged-class", rank: 0 },
  cl6000: { label: "Class 6000", kind: "forged-class", rank: 1 },
  sch10s: { label: "SCH 10S", kind: "schedule", rank: 0 },
  sch40: { label: "SCH 40", kind: "schedule", rank: 1 },
  sch40s: { label: "SCH 40S", kind: "schedule", rank: 1 },
  sch80: { label: "SCH 80", kind: "schedule", rank: 2 },
  sch80s: { label: "SCH 80S", kind: "schedule", rank: 2 },
  sch160: { label: "SCH 160", kind: "schedule", rank: 3 },
} as const satisfies Record<string, { label: string; kind: RatingKind; rank: number }>;
export type SpecRating = keyof typeof RATINGS;
const CLASSES: readonly SpecRating[] = ["cl150", "cl300", "cl600", "cl900", "cl1500", "cl2500"];

export const MATERIALS = {
  a105: { label: "A105", spec: "ASTM A105", family: "carbon", form: "forged" },
  f316l: { label: "A182 F316L", spec: "ASTM A182 F316L", family: "stainless", form: "forged" },
  lf2: { label: "A350 LF2", spec: "ASTM A350 LF2", family: "low-temp", form: "forged" },
  wcb: { label: "A216 WCB", spec: "ASTM A216 WCB", family: "carbon", form: "cast" },
  cf8m: { label: "A351 CF8M", spec: "ASTM A351 CF8M", family: "stainless", form: "cast" },
  lcb: { label: "A352 LCB", spec: "ASTM A352 LCB", family: "low-temp", form: "cast" },
  wpb: { label: "A234 WPB", spec: "ASTM A234 WPB", family: "carbon", form: "wrought" },
  wp316l: { label: "A403 WP316L", spec: "ASTM A403 WP316L", family: "stainless", form: "wrought" },
  wpl6: { label: "A420 WPL6", spec: "ASTM A420 WPL6", family: "low-temp", form: "wrought" },
  a106b: { label: "A106 Gr B", spec: "ASTM A106 Grade B", family: "carbon", form: "pipe" },
  tp316l: { label: "A312 TP316L", spec: "ASTM A312 TP316L", family: "stainless", form: "pipe" },
  a333g6: { label: "A333 Gr 6", spec: "ASTM A333 Grade 6", family: "low-temp", form: "pipe" },
} as const satisfies Record<string, { label: string; spec: string; family: SteelFamily; form: ProductForm }>;
export type SpecMaterial = keyof typeof MATERIALS;

export const ENDS = {
  rf: { label: "Raised face (RF)", kind: "bolted" },
  ff: { label: "Flat face (FF)", kind: "bolted" },
  rtj: { label: "Ring joint (RTJ)", kind: "bolted" },
  bw: { label: "Butt weld (BW)", kind: "welded" },
  sw: { label: "Socket weld (SW)", kind: "welded" },
  pe: { label: "Plain end (PE)", kind: "welded" },
  npt: { label: "Threaded (NPT)", kind: "threaded" },
  wafer: { label: "Wafer", kind: "between-flanges" },
  lug: { label: "Lug", kind: "between-flanges" },
} as const satisfies Record<string, { label: string; kind: JointKind }>;
export type SpecEnd = keyof typeof ENDS;

type ItemDef = {
  label: string;
  family: ItemFamily;
  sizes: readonly SpecSize[];
  /** Ratings for class-rated items (valves, flanges). Fittings and pipe derive theirs from size and steel. */
  classes?: readonly SpecRating[];
  /** Ends for valves and flanges. Fittings and pipe derive theirs from size. */
  ends?: readonly SpecEnd[];
};

const BOLTED_VALVE: readonly SpecEnd[] = ["rf", "rtj", "bw"];
const FLANGE_FACES: readonly SpecEnd[] = ["rf", "ff", "rtj"];

export const ITEMS = {
  "gate-valve": {
    label: "Gate valve",
    family: "valve",
    sizes: sizesFrom("2", "24"),
    classes: CLASSES,
    ends: BOLTED_VALVE,
  },
  "globe-valve": {
    label: "Globe valve",
    family: "valve",
    sizes: sizesFrom("2", "12"),
    classes: CLASSES,
    ends: BOLTED_VALVE,
  },
  "ball-valve": {
    label: "Ball valve",
    family: "valve",
    sizes: sizesFrom("2", "12"),
    classes: ["cl150", "cl300", "cl600"],
    ends: BOLTED_VALVE,
  },
  "check-valve": {
    label: "Swing check valve",
    family: "valve",
    sizes: sizesFrom("2", "24"),
    classes: CLASSES,
    ends: BOLTED_VALVE,
  },
  "butterfly-valve": {
    label: "Butterfly valve",
    family: "valve",
    sizes: sizesFrom("3", "24"),
    classes: ["cl150", "cl300"],
    ends: ["wafer", "lug"],
  },
  "weld-neck-flange": {
    label: "Weld neck flange",
    family: "flange",
    sizes: sizesFrom("1/2", "24"),
    classes: CLASSES,
    ends: FLANGE_FACES,
  },
  "slip-on-flange": {
    label: "Slip-on flange",
    family: "flange",
    sizes: sizesFrom("1/2", "24"),
    classes: ["cl150", "cl300", "cl600"],
    ends: ["rf", "ff"],
  },
  "blind-flange": {
    label: "Blind flange",
    family: "flange",
    sizes: sizesFrom("1/2", "24"),
    classes: CLASSES,
    ends: FLANGE_FACES,
  },
  elbow: { label: "90° elbow", family: "fitting", sizes: sizesFrom("1/2", "24") },
  tee: { label: "Equal tee", family: "fitting", sizes: sizesFrom("1/2", "24") },
  cap: { label: "Cap", family: "fitting", sizes: sizesFrom("1/2", "24") },
  pipe: { label: "Seamless pipe", family: "pipe", sizes: sizesFrom("1/2", "24") },
} as const satisfies Record<string, ItemDef>;
export type SpecItem = keyof typeof ITEMS;

export const SpecGuess = z.object({
  item: z.enum(Object.keys(ITEMS) as [SpecItem, ...SpecItem[]]),
  size: z.enum(SIZES),
  rating: z.enum(Object.keys(RATINGS) as [SpecRating, ...SpecRating[]]),
  material: z.enum(Object.keys(MATERIALS) as [SpecMaterial, ...SpecMaterial[]]),
  end: z.enum(Object.keys(ENDS) as [SpecEnd, ...SpecEnd[]]),
});
export type SpecGuess = z.infer<typeof SpecGuess>;

/** The product form an item is made in at a size. Valves here are all cast (NPS 2 and up). */
export function formOf(item: SpecItem, size: SpecSize): ProductForm {
  const { family } = ITEMS[item];
  if (family === "valve") return "cast";
  if (family === "flange") return "forged";
  if (family === "pipe") return "pipe";
  return isSmallBore(size) ? "forged" : "wrought";
}

/** Schedules by steel: stainless takes the S schedules of ASME B36.19M, carbon steels those of B36.10M. */
const SCHEDULES: Record<SteelFamily, readonly SpecRating[]> = {
  carbon: ["sch40", "sch80", "sch160"],
  "low-temp": ["sch40", "sch80", "sch160"],
  stainless: ["sch10s", "sch40s", "sch80s"],
};

/** Every value of `field` that some valid spec has, given the fields already chosen. */
export function optionsFor<F extends SpecField>(field: F, chosen: Partial<SpecGuess>): SpecGuess[F][] {
  return VALID_SPECS.filter((spec) =>
    SPEC_FIELDS.every((other) => other === field || chosen[other] === undefined || chosen[other] === spec[other]),
  )
    .map((spec) => spec[field])
    .filter((value, i, all) => all.indexOf(value) === i);
}

function ratingsFor(item: SpecItem, size: SpecSize, family: SteelFamily): readonly SpecRating[] {
  const def: ItemDef = ITEMS[item];
  if (def.classes) {
    // ASME B16.5 lists Class 2500 flanges only up to NPS 12.
    return def.classes.filter((rating) => rating !== "cl2500" || sizeIndex(size) <= sizeIndex("12"));
  }
  if (def.family === "fitting" && isSmallBore(size)) return ["cl3000", "cl6000"];
  // Stainless S schedules are kept to NPS 12 and smaller here.
  if (family === "stainless" && sizeIndex(size) > sizeIndex("12")) return [];
  return SCHEDULES[family];
}

function endsFor(item: SpecItem, size: SpecSize, rating: SpecRating): readonly SpecEnd[] {
  const def: ItemDef = ITEMS[item];
  if (def.family === "fitting") return isSmallBore(size) ? ["sw", "npt"] : ["bw"];
  if (def.family === "pipe") return isSmallBore(size) ? ["pe"] : ["bw"];
  const rank = RATINGS[rating].rank;
  return (def.ends ?? []).filter(
    // Game rule: ring joints from Class 600 up, flat face only at Class 150.
    (end) => (end !== "rtj" || rank >= RATINGS.cl600.rank) && (end !== "ff" || rating === "cl150"),
  );
}

/** Every valid spec, in catalog order. About two thousand rows; built once. */
export const VALID_SPECS: readonly SpecGuess[] = (Object.keys(ITEMS) as SpecItem[]).flatMap((item) =>
  ITEMS[item].sizes.flatMap((size) => {
    const form = formOf(item, size);
    return (Object.keys(MATERIALS) as SpecMaterial[])
      .filter((material) => MATERIALS[material].form === form)
      .flatMap((material) =>
        ratingsFor(item, size, MATERIALS[material].family).flatMap((rating) =>
          endsFor(item, size, rating).map((end) => ({ item, size, rating, material, end })),
        ),
      );
  }),
);

const specKey = (spec: SpecGuess) => SPEC_FIELDS.map((field) => spec[field]).join("|");
const VALID_KEYS: ReadonlySet<string> = new Set(VALID_SPECS.map(specKey));
export const isValidSpec = (spec: SpecGuess) => VALID_KEYS.has(specKey(spec));

export const sizeLabel = (size: SpecSize) => `NPS ${size}`;

export const valueLabel = (field: SpecField, value: string): string => {
  if (field === "item") return ITEMS[value as SpecItem].label;
  if (field === "size") return sizeLabel(value as SpecSize);
  if (field === "rating") return RATINGS[value as SpecRating].label;
  if (field === "material") return MATERIALS[value as SpecMaterial].label;
  return ENDS[value as SpecEnd].label;
};

export const SpecMark = z.enum(["match", "close", "wrong"]);
export type SpecMark = z.infer<typeof SpecMark>;
/** `up`: the answer is larger than the guess (bigger size, higher rating). */
export const SpecFieldMark = z.object({ mark: SpecMark, dir: z.enum(["up", "down"]).nullable() });
export type SpecFieldMark = z.infer<typeof SpecFieldMark>;
export const SpecMarks = z.object({
  item: SpecFieldMark,
  size: SpecFieldMark,
  rating: SpecFieldMark,
  material: SpecFieldMark,
  end: SpecFieldMark,
});
export type SpecMarks = z.infer<typeof SpecMarks>;

/**
 * Per-field feedback. Close means: an item of the same family, the neighbouring size, a rating
 * of the same kind, the same steel in another product form, or a joint of the same kind.
 */
export function markSpec(guess: SpecGuess, answer: SpecGuess): SpecMarks {
  const same = <F extends SpecField>(field: F) => guess[field] === answer[field];
  const mark = (match: boolean, close: boolean, dir: "up" | "down" | null = null): SpecFieldMark => ({
    mark: match ? "match" : close ? "close" : "wrong",
    dir: match ? null : dir,
  });
  const sizeGap = sizeIndex(answer.size) - sizeIndex(guess.size);
  const g = RATINGS[guess.rating];
  const a = RATINGS[answer.rating];
  const ratingDir = g.kind === a.kind && a.rank !== g.rank ? (a.rank > g.rank ? "up" : "down") : null;
  return {
    item: mark(same("item"), ITEMS[guess.item].family === ITEMS[answer.item].family),
    size: mark(same("size"), Math.abs(sizeGap) === 1, sizeGap > 0 ? "up" : "down"),
    rating: mark(same("rating"), g.kind === a.kind, ratingDir),
    material: mark(same("material"), MATERIALS[guess.material].family === MATERIALS[answer.material].family),
    end: mark(same("end"), ENDS[guess.end].kind === ENDS[answer.end].kind),
  };
}

/** What the customer asks for, one phrase per value. `docs/minigames.md` shows the key to players. */
export const CLUE_PHRASES = {
  item: {
    "gate-valve": "Isolate the line with a multi-turn valve that sits fully open or fully shut",
    "globe-valve": "Regulate (throttle) the flow",
    "ball-valve": "Shut the line off with a quarter turn",
    "check-valve": "Stop the flow running backwards, with a hinged disc",
    "butterfly-valve": "A slim valve whose disc turns a quarter turn in the bore",
    "weld-neck-flange": "A flange with a long tapered hub, butt-welded to the pipe",
    "slip-on-flange": "A flange the pipe slides into, welded in place",
    "blind-flange": "Close off a flanged end so it can be opened again later",
    elbow: "Turn the line through 90 degrees",
    tee: "Take a same-size branch off the line",
    cap: "Close the end of the line for good",
    pipe: "Straight seamless pipe for the run",
  },
  rating: {
    cl150: "Low-pressure duty",
    cl300: "Moderate-pressure duty",
    cl600: "High-pressure duty",
    cl900: "Very high-pressure duty",
    cl1500: "Severe-pressure duty",
    cl2500: "Extreme-pressure duty",
    cl3000: "Small-bore part, normal rating",
    cl6000: "Small-bore part, heavy rating",
    sch10s: "Light wall",
    sch40: "Medium wall",
    sch40s: "Medium wall",
    sch80: "Heavy wall",
    sch80s: "Heavy wall",
    sch160: "Very heavy wall",
  },
  family: {
    carbon: "Plain carbon steel",
    stainless: "316-type stainless steel",
    "low-temp": "Carbon steel for low-temperature service",
  },
  end: {
    rf: "Bolted joint, raised-face flanges",
    ff: "Bolted to a flat-faced mating flange",
    rtj: "Bolted joint with a metal ring gasket",
    bw: "Butt-welded in",
    sw: "Socket-welded in",
    pe: "Plain ends, to go into socket-weld fittings",
    npt: "Screwed in (taper thread)",
    wafer: "Clamped between two flanges by the line bolts",
    lug: "Bolted to its own threaded lugs, so one side can come off",
  },
} as const satisfies {
  item: Record<SpecItem, string>;
  rating: Record<SpecRating, string>;
  family: Record<SteelFamily, string>;
  end: Record<SpecEnd, string>;
};

/** The clue lines for a spec, in reveal order. The size line is the plain size. */
export function clueLines(spec: SpecGuess, service: string): { field: SpecField; text: string }[] {
  return [
    { field: "item", text: `${service}. ${CLUE_PHRASES.item[spec.item]}.` },
    { field: "size", text: `${spec.size}-inch line (${sizeLabel(spec.size)}).` },
    { field: "rating", text: `${CLUE_PHRASES.rating[spec.rating]}.` },
    { field: "material", text: `${CLUE_PHRASES.family[MATERIALS[spec.material].family]}.` },
    { field: "end", text: `${CLUE_PHRASES.end[spec.end]}.` },
  ];
}
