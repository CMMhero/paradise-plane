import {
  formOf,
  ITEMS,
  MATERIALS,
  RATINGS,
  SIZES,
  VALID_SPECS,
  type ProductForm,
  type SpecEnd,
  type SpecField,
  type SpecGuess,
  type SpecItem,
  type SpecMaterial,
  type SpecRating,
  type SpecSize,
  type SteelFamily,
} from "./spec-match.ts";

/**
 * How people write what they want to buy, and what it means: outside diameters, DN, walls in millimeters, STD and
 * XS, short names for steels and ends. Spec Match builds its inquiries from this table, its lookup card shows it,
 * and `tests/spec-notation.test.ts` checks it against the standards' own numbers. Everything here has to be
 * technically true: ASME B36.10M and B36.19M (diameters and walls), B16.5 (classes), B16.9 and B16.11 (fittings), and
 * the ASTM grades. PN is left out on purpose, because it has no exact match in B16.5.
 */

/** DN and the outside diameter in mm of steel pipe, ASME B36.10M. */
export const PIPE_SIZES: Record<SpecSize, { dn: number; od: number }> = {
  "1/2": { dn: 15, od: 21.3 },
  "3/4": { dn: 20, od: 26.7 },
  "1": { dn: 25, od: 33.4 },
  "1-1/2": { dn: 40, od: 48.3 },
  "2": { dn: 50, od: 60.3 },
  "3": { dn: 80, od: 88.9 },
  "4": { dn: 100, od: 114.3 },
  "6": { dn: 150, od: 168.3 },
  "8": { dn: 200, od: 219.1 },
  "10": { dn: 250, od: 273 },
  "12": { dn: 300, od: 323.8 },
  "16": { dn: 400, od: 406.4 },
  "20": { dn: 500, od: 508 },
  "24": { dn: 600, od: 610 },
};

type Wall = Extract<SpecRating, `sch${string}`>;
/** Walls in mm by size, in the order of `SIZES`: B36.10M, and B36.19M for the S schedules (to NPS 12 here). */
export const WALLS: Record<Wall, readonly number[]> = {
  sch10s: [2.11, 2.11, 2.77, 2.77, 2.77, 3.05, 3.05, 3.4, 3.76, 4.19, 4.57],
  sch40: [2.77, 2.87, 3.38, 3.68, 3.91, 5.49, 6.02, 7.11, 8.18, 9.27, 10.31, 12.7, 15.09, 17.48],
  sch40s: [2.77, 2.87, 3.38, 3.68, 3.91, 5.49, 6.02, 7.11, 8.18, 9.27, 9.53],
  sch80: [3.73, 3.91, 4.55, 5.08, 5.54, 7.62, 8.56, 10.97, 12.7, 15.09, 17.48, 21.44, 26.19, 30.96],
  sch80s: [3.73, 3.91, 4.55, 5.08, 5.54, 7.62, 8.56, 10.97, 12.7, 12.7, 12.7],
  sch160: [4.78, 5.56, 6.35, 7.14, 8.74, 11.13, 13.49, 18.26, 23.01, 28.58, 33.32, 40.49, 50.01, 59.54],
};
const at = (size: SpecSize) => SIZES.indexOf(size);
/** The wall in mm, or null for a rating that is no wall. */
export const wallOf = (size: SpecSize, rating: SpecRating): number | null => WALLS[rating as Wall]?.[at(size)] ?? null;

/** STD is SCH 40 up to NPS 10 and XS is SCH 80 up to NPS 8. Above that the walls part ways. */
export const STD_MAX: SpecSize = "10";
export const XS_MAX: SpecSize = "8";
/** STD stays 9.53 mm above NPS 10, XS 12.70 mm above NPS 8. */
export const STD_ABOVE = 9.53;
export const XS_ABOVE = 12.7;
export const stdWall = (size: SpecSize) => (at(size) <= at(STD_MAX) ? WALLS.sch40[at(size)]! : STD_ABOVE);
export const xsWall = (size: SpecSize) => (at(size) <= at(XS_MAX) ? WALLS.sch80[at(size)]! : XS_ABOVE);

export const STEEL_NAME: Record<SteelFamily, string> = {
  carbon: "carbon steel",
  stainless: "stainless steel",
  "low-temp": "low-temperature carbon steel",
};
export const FORM_NAME: Record<ProductForm, string> = {
  forged: "Flanges and forged fittings",
  cast: "Cast valve bodies",
  wrought: "Butt-weld fittings",
  pipe: "Pipe",
};
export const gradeOf = (family: SteelFamily, form: ProductForm): SpecMaterial =>
  (Object.keys(MATERIALS) as SpecMaterial[]).find(
    (key) => MATERIALS[key].family === family && MATERIALS[key].form === form,
  )!;

/** What a piece of writing says about an item, each part to be met. */
export type Says = {
  item?: SpecItem;
  size?: SpecSize;
  rating?: SpecRating;
  /** A wall in mm. */
  wall?: number;
  family?: SteelFamily;
  material?: SpecMaterial;
  end?: SpecEnd;
};
export const agrees = (spec: SpecGuess, says: Says): boolean =>
  (says.item === undefined || says.item === spec.item) &&
  (says.size === undefined || says.size === spec.size) &&
  (says.rating === undefined || says.rating === spec.rating) &&
  (says.wall === undefined || wallOf(spec.size, spec.rating) === says.wall) &&
  (says.family === undefined || MATERIALS[spec.material].family === says.family) &&
  (says.material === undefined || says.material === spec.material) &&
  (says.end === undefined || says.end === spec.end);

/** One way to write one or two pieces of an item. */
export type Notation = {
  text: string;
  says: Says;
  /** 1 reads itself, 2 is everyday trade shorthand, 3 has to be translated. */
  level: 1 | 2 | 3;
  /** Why it means that, in one line, for each piece it gives. */
  tells: Partial<Record<SpecField, string>>;
};

const nps = (size: SpecSize) => `NPS ${size}`;
const mm = (value: number, digits: number) => value.toFixed(digits);
/** 60.3, 508, 610: as they are printed on a table. */
export const odText = (size: SpecSize) => {
  const { od } = PIPE_SIZES[size];
  return Number.isInteger(od) ? String(od) : mm(od, 1);
};
const DECIMAL: Partial<Record<SpecSize, string>> = { "1/2": "0.5", "3/4": "0.75", "1-1/2": "1.5" };

function sizeWays(size: SpecSize): Notation[] {
  const says = { size };
  const way = (text: string, level: Notation["level"], tell: string): Notation => ({
    text,
    says,
    level,
    tells: { size: tell },
  });
  const inch = `${size} inch is ${nps(size)}.`;
  const { dn } = PIPE_SIZES[size];
  const od = `${odText(size)} mm is the outside diameter of ${nps(size)}.`;
  return [
    way(`${size}"`, 1, inch),
    way(`${size} in`, 1, inch),
    way(`${size}in`, 1, inch),
    way(`${size} inch`, 1, inch),
    ...(DECIMAL[size] ? [way(`${DECIMAL[size]}"`, 2, `${DECIMAL[size]} inch is ${nps(size)}.`)] : []),
    way(`DN ${dn}`, 2, `DN ${dn} is ${nps(size)}.`),
    way(`DN${dn}`, 2, `DN ${dn} is ${nps(size)}.`),
    way(`${odText(size)} mm OD`, 3, od),
    way(`OD ${odText(size)} mm`, 3, od),
  ];
}

function ratingWays({ size, rating }: SpecGuess): Notation[] {
  const { kind, label } = RATINGS[rating];
  const way = (text: string, level: Notation["level"], tell: string, says: Says = { rating }): Notation => ({
    text,
    says,
    level,
    tells: { rating: tell },
  });
  if (kind !== "schedule") {
    const n = label.replace("Class ", "");
    const tell = `${n}#, CL${n} and ${n} lb all mean Class ${n}.`;
    return [
      way(`Class ${n}`, 1, tell),
      way(`CL${n}`, 1, tell),
      way(`${n}#`, 2, tell),
      way(`#${n}`, 2, tell),
      way(`${n} lb`, 2, tell),
      ...(kind === "forged-class" ? [way(`${n[0]}M`, 3, `${n[0]}M is short for Class ${n}: M is a thousand.`)] : []),
    ];
  }
  const s = label.replace("SCH ", "");
  const wall = wallOf(size, rating)!;
  const tell = `${s} is the schedule, the wall thickness: SCH ${s}.`;
  const walled = `${mm(wall, 2)} mm is the wall of SCH ${s} at ${nps(size)}.`;
  return [
    way(`SCH ${s}`, 1, tell),
    way(`sch${s.toLowerCase()}`, 1, tell),
    way(`S-${s}`, 2, tell),
    way(`${mm(wall, 2)} mm wall`, 3, walled, { wall }),
    ...(rating === "sch40" && at(size) <= at(STD_MAX)
      ? [way("STD", 3, `STD is the same wall as SCH 40 up to ${nps(STD_MAX)}.`, { wall })]
      : []),
    ...(rating === "sch80" && at(size) <= at(XS_MAX)
      ? [way("XS", 3, `XS is the same wall as SCH 80 up to ${nps(XS_MAX)}.`, { wall })]
      : []),
  ];
}

/** "114.3 x 6.02": diameter and wall at once. */
function odByWall({ size, rating }: SpecGuess): Notation[] {
  const wall = wallOf(size, rating);
  if (wall === null) return [];
  const { label } = RATINGS[rating];
  const tells = {
    size: `${odText(size)} mm is the outside diameter of ${nps(size)}.`,
    rating: `${mm(wall, 2)} mm is the wall of ${label} at ${nps(size)}.`,
  };
  return [`${odText(size)} x ${mm(wall, 2)}`, `${odText(size)} x ${mm(wall, 2)} mm`].map((text) => ({
    text,
    says: { size, wall },
    level: 3,
    tells,
  }));
}

/** Short names for a grade that leave no doubt which one it is. */
const GRADE_WAYS: Record<SpecMaterial, readonly string[]> = {
  a105: ["A105", "ASTM A105"],
  f316l: ["A182 F316L", "F316L"],
  lf2: ["A350 LF2", "LF2"],
  wcb: ["A216 WCB", "WCB"],
  cf8m: ["A351 CF8M", "CF8M"],
  lcb: ["A352 LCB", "LCB"],
  wpb: ["A234 WPB", "WPB"],
  wp316l: ["A403 WP316L", "WP316L"],
  wpl6: ["A420 WPL6", "WPL6"],
  a106b: ["A106 Gr B", "A106 B", "A106-B"],
  tp316l: ["A312 TP316L", "TP316L"],
  a333g6: ["A333 Gr 6", "A333-6"],
};
/** Names of the steel only: the form of the part decides the grade. 316L is never said of a cast body, whose 316L is CF3M. */
const STEEL_WAYS: Record<SteelFamily, readonly { text: string; tell: string; notCast?: true; level: 2 | 3 }[]> = {
  carbon: [
    { text: "carbon steel", tell: "Plain carbon steel", level: 2 },
    { text: "CS", tell: "CS is carbon steel", level: 2 },
  ],
  stainless: [
    { text: "SS316L", tell: "SS is stainless steel", notCast: true, level: 2 },
    { text: "316L", tell: "316L is a stainless steel", notCast: true, level: 2 },
    { text: "SS316", tell: "316 is a stainless steel", level: 3 },
    { text: "316", tell: "316 is a stainless steel", level: 3 },
    { text: "stainless", tell: "Stainless steel", level: 3 },
  ],
  "low-temp": [
    { text: "LTCS", tell: "LTCS is low-temperature carbon steel", level: 3 },
    { text: "low temp carbon steel", tell: "Carbon steel for low temperature", level: 2 },
  ],
};
function materialWays({ item, size, material }: SpecGuess): Notation[] {
  const { family, label } = MATERIALS[material];
  const form = formOf(item, size);
  return [
    ...GRADE_WAYS[material].map((text): Notation => ({
      text,
      says: { material },
      level: text === GRADE_WAYS[material][0] ? 1 : 2,
      tells: { material: `${text} is ${label}: ${STEEL_NAME[family]}, for ${FORM_NAME[form].toLowerCase()}.` },
    })),
    ...STEEL_WAYS[family]
      .filter(({ notCast }) => !notCast || form !== "cast")
      .map(({ text, tell, level }): Notation => ({
        text,
        says: { family },
        level,
        tells: {
          material: `${tell}. ${FORM_NAME[form]} in that steel ${form === "pipe" ? "is" : "are"} ${label} here.`,
        },
      })),
  ];
}

type ItemWay = { text: string; tell: string; level: Notation["level"] };
const plain = (text: string, name: string): ItemWay => ({ text, tell: `That is a ${name}.`, level: 1 });
const ITEM_WAYS: Record<SpecItem, readonly ItemWay[]> = {
  "gate-valve": [plain("gate valve", "gate valve"), { text: "gate vlv", tell: "Vlv is short for valve.", level: 2 }],
  "globe-valve": [
    plain("globe valve", "globe valve"),
    { text: "globe vlv", tell: "Vlv is short for valve.", level: 2 },
  ],
  "ball-valve": [plain("ball valve", "ball valve"), { text: "ball vlv", tell: "Vlv is short for valve.", level: 2 }],
  "check-valve": [
    plain("swing check valve", "swing check valve"),
    { text: "swing check", tell: "A swing check is a check valve with a hinged disc.", level: 2 },
    { text: "swing type NRV", tell: "NRV is non-return valve, another name for a check valve.", level: 3 },
  ],
  "butterfly-valve": [
    plain("butterfly valve", "butterfly valve"),
    { text: "BFV", tell: "BFV is short for butterfly valve.", level: 3 },
  ],
  "weld-neck-flange": [
    plain("weld neck flange", "weld neck flange"),
    { text: "WN flange", tell: "WN is weld neck.", level: 2 },
    { text: "flg WN", tell: "Flg is flange, WN is weld neck.", level: 3 },
  ],
  "slip-on-flange": [
    plain("slip-on flange", "slip-on flange"),
    { text: "SO flange", tell: "SO is slip-on.", level: 2 },
    { text: "flg SO", tell: "Flg is flange, SO is slip-on.", level: 3 },
  ],
  "blind-flange": [
    plain("blind flange", "blind flange"),
    { text: "BL flange", tell: "BL is blind.", level: 2 },
    { text: "flg blind", tell: "Flg is short for flange.", level: 2 },
  ],
  elbow: [
    plain("90 deg elbow", "90° elbow"),
    { text: "elbow 90", tell: "The 90 is the angle: a 90° elbow.", level: 1 },
    { text: "ell 90", tell: "Ell is short for elbow.", level: 2 },
  ],
  tee: [
    plain("equal tee", "tee with three equal ends"),
    { text: "tee", tell: "A tee with one size is an equal tee.", level: 1 },
    { text: "straight tee", tell: "A straight tee has three equal ends.", level: 2 },
  ],
  cap: [plain("cap", "cap"), { text: "end cap", tell: "An end cap closes the end of a pipe.", level: 1 }],
  pipe: [
    plain("seamless pipe", "seamless pipe"),
    { text: "smls pipe", tell: "Smls is short for seamless.", level: 2 },
    { text: "pipe SMLS", tell: "Smls is short for seamless.", level: 2 },
  ],
};
/** LR is long radius, which only the butt-weld elbows of B16.9 come in. */
const LR90: ItemWay = { text: "LR 90", tell: "LR 90 is a long-radius 90° elbow.", level: 3 };
const itemWays = ({ item, size }: SpecGuess): Notation[] =>
  [...ITEM_WAYS[item], ...(item === "elbow" && formOf(item, size) === "wrought" ? [LR90] : [])].map(
    ({ text, tell, level }) => ({ text, says: { item }, level, tells: { item: tell } }),
  );

const END_WAYS: Record<SpecEnd, readonly [text: string, tell: string, level: Notation["level"]][]> = {
  rf: [
    ["raised face", "RF is raised face.", 1],
    ["RF", "RF is raised face.", 1],
  ],
  ff: [
    ["flat face", "FF is flat face.", 1],
    ["FF", "FF is flat face.", 2],
  ],
  rtj: [
    ["RTJ", "RTJ is ring type joint: a metal ring in a groove.", 2],
    ["ring joint", "Ring joint is RTJ.", 2],
  ],
  bw: [
    ["butt weld", "BW is butt weld.", 1],
    ["BW", "BW is butt weld.", 2],
  ],
  sw: [
    ["socket weld", "SW is socket weld.", 1],
    ["SW", "SW is socket weld.", 2],
  ],
  pe: [
    ["plain end", "PE is plain end.", 1],
    ["PE", "PE is plain end.", 2],
  ],
  npt: [
    ["threaded", "Threaded ends are NPT, the tapered pipe thread.", 1],
    ["NPT", "NPT is the tapered pipe thread.", 2],
    ["THD", "THD is short for threaded, which is NPT.", 3],
  ],
  wafer: [["wafer type", "A wafer valve is clamped between two flanges.", 1]],
  lug: [
    ["lug type", "A lug valve has threaded lugs for the bolts.", 1],
    ["lugged", "Lugged means lug type.", 2],
  ],
};
const endWays = ({ end }: SpecGuess): Notation[] =>
  END_WAYS[end].map(([text, tell, level]) => ({ text, says: { end }, level, tells: { end: tell } }));

const FLANGE_SHORT = { "weld-neck-flange": "WN", "slip-on-flange": "SO", "blind-flange": "BL" } as const;
/** "WNRF": the flange and its face in one word. */
function flangeWithFace({ item, end }: SpecGuess): Notation[] {
  const short = FLANGE_SHORT[item as keyof typeof FLANGE_SHORT];
  if (!short) return [];
  const face = end.toUpperCase();
  const name = ITEMS[item].label.toLowerCase();
  return [
    {
      text: `${short}${face} flange`,
      says: { item, end },
      level: 2,
      tells: { item: `${short} is ${name.replace(" flange", "")}.`, end: END_WAYS[end][0]![1] },
    },
  ];
}

/** Every way this table can write an item, by the pieces each gives. */
export const waysToWrite = (spec: SpecGuess) => ({
  item: itemWays(spec),
  size: sizeWays(spec.size),
  rating: ratingWays(spec),
  material: materialWays(spec),
  end: endWays(spec),
  itemEnd: flangeWithFace(spec),
  sizeRating: odByWall(spec),
});

/** The items a set of notations can mean. An inquiry is fair when this is exactly one. */
export const readingsOf = (says: readonly Says[]): SpecGuess[] =>
  VALID_SPECS.filter((spec) => says.every((one) => agrees(spec, one)));

/** Our clean item line. */
export const itemLine = (spec: SpecGuess): string =>
  [
    ITEMS[spec.item].label,
    nps(spec.size),
    RATINGS[spec.rating].label,
    MATERIALS[spec.material].spec,
    spec.end === "wafer" || spec.end === "lug" ? spec.end : spec.end.toUpperCase(),
  ].join(", ");
