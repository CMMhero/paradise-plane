import type { Rect } from "./board.ts";
import type { Point } from "./lobby-motion.ts";
import { z } from "zod";

/**
 * Rack Run: the warehouse both sides agree on (the floor, the bins, the truck's outline) and what the
 * browser gets to see. The rules that turn a load into its bin stay on the server
 * (`apps/server/src/modules/games/rack-run/`). Lengths are in floor units, 34 to a metre.
 */

/** This many wrong places end the shift. A shift begun before 2.48 keeps the 3 it started with. */
export const RACK_RUN_MISTAKES = 5;
export const RACK_RUN_OLD_MISTAKES = 3;
export const RACK_RUN_LEVELS = 3;

export const RackRunKind = z.enum(["flange", "elbow", "tee", "cap", "valve", "pipe"]);
export type RackRunKind = z.infer<typeof RackRunKind>;
export const RackRunMaterial = z.enum(["carbon", "stainless", "lowtemp", "alloy"]);
export type RackRunMaterial = z.infer<typeof RackRunMaterial>;

/** Goods as their tag reads. `grade` is the material in words ("A105 carbon steel"). */
const goods = {
  name: z.string(),
  kind: RackRunKind,
  material: RackRunMaterial,
  grade: z.string(),
  size: z.string(),
  rating: z.string(),
  /** The card picture of this very product (`static/cards`), when there is one. Not kept with the puzzle. */
  art: z.string().nullish(),
};
export const RackRunGoods = z.object(goods);
export type RackRunGoods = z.infer<typeof RackRunGoods>;

/** A pallet already in the warehouse: `lot` is the day it was received. */
export const RackRunStock = z.object({ ...goods, bin: z.string(), weight: z.int().positive(), lot: z.iso.date() });
export type RackRunStock = z.infer<typeof RackRunStock>;

/** The warehouse practice behind a bin, and what a wrong move broke. */
export const RackRunLesson = z.enum(["hold", "long", "zone", "bay", "level", "fifo", "order"]);
export type RackRunLesson = z.infer<typeof RackRunLesson>;

/** `hint` shows the moment a move is wrong, `why` on the end screen. */
export const RACK_RUN_LESSONS: Record<RackRunLesson, { hint: string; why: string }> = {
  hold: {
    hint: "Only goods with a HOLD tag go to Quality, and they all do.",
    why: "Goods on hold wait in the quality area until inspection releases them, so nobody ships them by accident.",
  },
  long: {
    hint: "Only pipe goes on rack E, the cantilever.",
    why: "Pipe lies on cantilever arms: it is held along its length, stays straight and comes out from the front.",
  },
  zone: {
    hint: "Wrong rack. Its sign says other goods.",
    why: "Stainless stays apart from carbon steel, because iron dust from carbon steel makes stainless rust. One kind of goods per rack also stops mix-ups.",
  },
  bay: {
    hint: "Right rack, wrong bay. Match the size.",
    why: "Bays run in size order, so a picker walks straight to the size on the order.",
  },
  level: {
    hint: "Right bay, wrong level. Match the weight.",
    why: "Heavy goods go low: the rack stays stable, the upper beams are not overloaded and the truck does not tip.",
  },
  fifo: {
    hint: "The other lot is older. First in, first out.",
    why: "First in, first out: the oldest lot ships first, so stock and its certificates do not get old on the shelf.",
  },
  order: {
    hint: "Only ordered goods go to an OUT lane.",
    why: "Ordered goods wait in the OUT lane for the truck. Anything else there gets shipped by mistake.",
  },
};

/** Which floor today is: mirrored or not, a passage through the middle racks, building columns. */
export const RackRunFloor = z.object({
  flip: z.boolean(),
  /** The bay (2 to 5) the middle racks leave open as a passage, or null. */
  gap: z.int().min(2).max(5).nullable(),
  columns: z.int().min(0).max(5),
});
export type RackRunFloor = z.infer<typeof RackRunFloor>;

export const RackRunLoad = z.object({
  ...goods,
  id: z.string(),
  /** `in`: from the inbound dock to a bin. `out`: a customer order, from the rack to an OUT lane. */
  dir: z.enum(["in", "out"]),
  /** Null on an order: any weight will do, the oldest lot goes. */
  weight: z.int().positive().nullable(),
  /** The quality hold tag, if there is one. */
  hold: z.string().nullable(),
  /** A put-away slip that prints the bin code. */
  slip: z.string().nullable(),
  /** Which inbound pad it stands on. */
  pad: z.int().nonnegative().nullable(),
  /** Where it was put, once it is right. */
  placed: z.string().nullable(),
  /** Null until the play ends: the bin (for an order, the bin of the oldest lot) and the practice behind it. */
  answer: z.string().nullable(),
  lesson: RackRunLesson.nullable(),
});
export type RackRunLoad = z.infer<typeof RackRunLoad>;

/** The game's own part of `RackRunToday` (`games.ts`). */
export const rackRunShape = {
  floor: RackRunFloor,
  /** The signs: what each rack A to D holds, the size on each bay, the pipe size on each cantilever slot. */
  signs: z.object({ racks: z.array(z.string()).length(4), bays: z.array(z.string()), slots: z.array(z.string()) }),
  /** Level 1 is for more than `heavy` kg, level 3 for less than `light` kg, level 2 for between. */
  limits: z.object({ heavy: z.int().positive(), light: z.int().positive() }),
  loads: z.array(RackRunLoad),
  stock: z.array(RackRunStock),
  /** Only in a shift begun before 2.48, when the player drove: what was on the forks. */
  carrying: z.string().nullable(),
  /** The jobs given to the truck and not done yet, in order. `from` is the bin of an ordered pallet, null at the dock. */
  jobs: z.array(z.object({ load: z.string(), from: z.string().nullable(), bin: z.string() })).default([]),
  /** Wrong places this shift allows. */
  allowed: z.int().positive().default(RACK_RUN_OLD_MISTAKES),
  /** For tabs from before 2.48, which accept no other number. `allowed` counts. */
  max_mistakes: z.literal(RACK_RUN_OLD_MISTAKES),
  mistakes: z.array(z.object({ load: z.string(), bin: z.string(), why: RackRunLesson })),
  /** Only in a shift begun before 2.48: hard hits, five seconds each. */
  knocks: z.int().nonnegative(),
  /** Seconds a good run takes, in the best order with time to think. */
  par: z.int().positive(),
  /** The first job given. The clock runs from there to the last set-down. */
  started_at: z.iso.datetime().nullable(),
  seconds: z.int().nonnegative().nullable(),
  /** After the play: the shortest order to do the loads in, and the seconds of extra driving in the order used. */
  plan: z.object({ best: z.array(z.string()), extra_s: z.int().nonnegative() }).nullable(),
};

/**
 * `send` gives the truck a job and is judged at once: `from` is the bin an ordered pallet comes out of.
 * `undo` takes a job back that the truck has not begun. `done` says the load stands in its place, `ago`
 * milliseconds before it was sent (a slow line or a tab in the background costs no time).
 */
export const RackRunMove = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("send"),
    load: z.string().max(12),
    from: z.string().max(12).nullable(),
    bin: z.string().max(12),
  }),
  z.object({ type: z.literal("undo"), load: z.string().max(12) }),
  z.object({ type: z.literal("done"), load: z.string().max(12), ago: z.int().min(0).max(3_600_000) }),
]);
export type RackRunMove = z.infer<typeof RackRunMove>;

export const FLOOR_W = 1000;
export const FLOOR_H = 640;
/** The truck's top speed, floor units a second. */
export const TRUCK_SPEED = 300;

/** The middle of the front axle and the heading (0 is right, a quarter turn is down). */
export type Pose = Point & { h: number };
/** A box fixed to the truck: `cx` ahead of the front axle, half length and half width. */
export type Box = { cx: number; hl: number; hw: number };

export const TRUCK_BODY: Box = { cx: -24, hl: 38, hw: 19.5 };
/** Where the middle of a load sits on the forks. */
export const FORK_REACH = 40;
export const loadBox = (long: boolean): Box => ({ cx: FORK_REACH, hl: long ? 16 : 22, hw: long ? 62 : 22 });

export type BayZone = "rack" | "cantilever" | "quality" | "out";
/** One bay: a place on the floor with one bin per level. `h` is the heading that faces into it. */
export type Bay = {
  /** `A-03`, `E-02`, `Q-1`, `OUT-2`. A rack bin adds the level: `A-03-2`. */
  code: string;
  zone: BayZone;
  /** The rack letter, and the bay's place in it from 0. */
  rack: string;
  index: number;
  levels: number;
  rect: Rect;
  /** Where a load's middle rests. */
  at: Point;
  h: number;
};
export type Warehouse = { bays: Bay[]; solids: Rect[]; columns: Rect[]; racks: { rack: string; rect: Rect }[] };

const UP = -Math.PI / 2;
const DOWN = Math.PI / 2;
export const RACK_DEPTH = 56;
export const BAY_W = 80;
const RACK_X = 270;
const BAYS = 6;
const SLOTS = 4;
const MIDDLE_TOP = 262;
const COLUMN = 22;
/** The building's columns by the floor's `columns` number: at the block's ends and in the cross aisle's corners. */
const COLUMN_SETS: readonly (readonly Point[])[] = [
  [],
  [{ x: 250, y: 320 }],
  [{ x: 770, y: 320 }],
  [
    { x: 250, y: 320 },
    { x: 770, y: 320 },
  ],
  [
    { x: 250, y: 274 },
    { x: 250, y: 366 },
  ],
  [
    { x: 770, y: 274 },
    { x: 250, y: 366 },
  ],
];
export const COLUMN_SET_COUNT = COLUMN_SETS.length;

/** The heading out of a flipped floor. */
const mirrorHeading = (h: number) => Math.atan2(Math.sin(h), -Math.cos(h));

/** Racks A to D with six bays, the cantilever E, two quality spots and two OUT lanes, all on one floor. */
export function buildWarehouse(floor: RackRunFloor): Warehouse {
  const bays: Bay[] = [];
  const racks: { rack: string; rect: Rect }[] = [];
  const add = (code: string, zone: BayZone, rack: string, index: number, levels: number, rect: Rect, h: number) =>
    bays.push({ code, zone, rack, index, levels, rect, at: { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }, h });

  for (const [rack, y, h] of [
    ["A", 0, UP],
    ["B", MIDDLE_TOP, DOWN],
    ["C", MIDDLE_TOP + RACK_DEPTH + 4, UP],
    ["D", FLOOR_H - RACK_DEPTH, DOWN],
  ] as const) {
    const open = rack === "B" || rack === "C" ? floor.gap : null;
    for (let i = 0; i < BAYS; i++)
      if (i + 1 !== open)
        add(
          `${rack}-0${i + 1}`,
          "rack",
          rack,
          i,
          RACK_RUN_LEVELS,
          { x: RACK_X + i * BAY_W, y, w: BAY_W, h: RACK_DEPTH },
          h,
        );
    const parts: [number, number][] =
      open === null
        ? [[0, BAYS]]
        : [
            [0, open - 1],
            [open, BAYS],
          ];
    for (const [from, to] of parts)
      racks.push({ rack, rect: { x: RACK_X + from * BAY_W, y, w: (to - from) * BAY_W, h: RACK_DEPTH } });
  }
  const slotH = FLOOR_H / SLOTS;
  for (let i = 0; i < SLOTS; i++)
    add(
      `E-0${i + 1}`,
      "cantilever",
      "E",
      i,
      RACK_RUN_LEVELS,
      { x: FLOOR_W - RACK_DEPTH, y: i * slotH, w: RACK_DEPTH, h: slotH },
      0,
    );
  racks.push({ rack: "E", rect: { x: FLOOR_W - RACK_DEPTH, y: 0, w: RACK_DEPTH, h: FLOOR_H } });
  for (let i = 0; i < 2; i++) {
    add(`OUT-${i + 1}`, "out", "OUT", i, 1, { x: 104 + i * 74, y: 0, w: 70, h: RACK_DEPTH }, UP);
    add(`Q-${i + 1}`, "quality", "Q", i, 1, { x: 104 + i * 74, y: FLOOR_H - RACK_DEPTH, w: 70, h: RACK_DEPTH }, DOWN);
  }
  const columns = COLUMN_SETS[floor.columns]!.map(({ x, y }) => ({
    x: x - COLUMN / 2,
    y: y - COLUMN / 2,
    w: COLUMN,
    h: COLUMN,
  }));

  const flipRect = (r: Rect): Rect => (floor.flip ? { ...r, x: FLOOR_W - r.x - r.w } : r);
  const flipped = bays.map((bay) =>
    floor.flip
      ? { ...bay, rect: flipRect(bay.rect), at: { x: FLOOR_W - bay.at.x, y: bay.at.y }, h: mirrorHeading(bay.h) }
      : bay,
  );
  const rackRects = racks.map(({ rack, rect }) => ({ rack, rect: flipRect(rect) }));
  const T = 60;
  return {
    bays: flipped,
    racks: rackRects,
    columns: columns.map(flipRect),
    solids: [
      ...rackRects.map(({ rect }) => rect),
      ...columns.map(flipRect),
      { x: -T, y: -T, w: FLOOR_W + 2 * T, h: T },
      { x: -T, y: FLOOR_H, w: FLOOR_W + 2 * T, h: T },
      { x: -T, y: 0, w: T, h: FLOOR_H },
      { x: FLOOR_W, y: 0, w: T, h: FLOOR_H },
    ],
  };
}

export type Pad = { at: Point; h: number; long: boolean };
const PAD_TOP = 84;
const PAD_BOTTOM = FLOOR_H - 84;

/** The inbound pads along the dock wall, top to bottom, spread evenly; `long` ones hold a pipe bundle. */
export function inboundPads(floor: RackRunFloor, long: readonly boolean[]): Pad[] {
  const lengths = long.map((isLong) => (isLong ? 124 : 44));
  const space = (PAD_BOTTOM - PAD_TOP - lengths.reduce((a, b) => a + b, 0)) / long.length;
  let y = PAD_TOP + space / 2;
  return long.map((isLong, i) => {
    const at = { x: floor.flip ? FLOOR_W - 48 : 48, y: y + lengths[i]! / 2 };
    y += lengths[i]! + space;
    return { at, h: floor.flip ? 0 : Math.PI, long: isLong };
  });
}

/** A load standing on the floor: a bundle lies across the way in. */
export function floorRect({ at, h }: { at: Point; h: number }, long: boolean): Rect {
  const box = loadBox(long);
  const sideways = Math.abs(Math.sin(h)) > 0.5;
  const [w, d] = sideways ? [box.hw * 2, box.hl * 2] : [box.hl * 2, box.hw * 2];
  return { x: at.x - w / 2, y: at.y - d / 2, w, h: d };
}

/** Where the truck stands when the forks hold a load at `at`, backed off by `back`. */
export const dockPose = ({ at, h }: { at: Point; h: number }, back = 0): Pose => ({
  x: at.x - Math.cos(h) * (FORK_REACH + back),
  y: at.y - Math.sin(h) * (FORK_REACH + back),
  h,
});

/** Where a shift starts: by the dock, facing the deliveries, clear of every column. */
export const spawnPose = (floor: RackRunFloor): Pose => ({
  x: floor.flip ? FLOOR_W - 138 : 138,
  y: FLOOR_H / 2,
  h: floor.flip ? 0 : Math.PI,
});

/** `A-03-2` is bay `A-03`, level 2. Floor spots have one level and no suffix. */
export const binCode = (bay: Bay, level: number) => (bay.levels > 1 ? `${bay.code}-${level}` : bay.code);
export function findBin(bays: readonly Bay[], code: string): { bay: Bay; level: number } | null {
  for (const bay of bays)
    for (let level = 1; level <= bay.levels; level++) if (binCode(bay, level) === code) return { bay, level };
  return null;
}

/**
 * How far a box on the truck is inside `rect`: the shortest push that gets it out, or null when they
 * are apart. Separating axes: the floor's two and the box's two.
 */
export function overlap(pose: Pose, box: Box, rect: Rect): Point | null {
  const cos = Math.cos(pose.h);
  const sin = Math.sin(pose.h);
  const rw = rect.w / 2;
  const rh = rect.h / 2;
  const dx = pose.x + cos * box.cx - (rect.x + rw);
  const dy = pose.y + sin * box.cx - (rect.y + rh);
  const far = box.hl + box.hw;
  if (Math.abs(dx) >= rw + far || Math.abs(dy) >= rh + far) return null;
  const ac = Math.abs(cos);
  const as = Math.abs(sin);
  let best = Infinity;
  let px = 0;
  let py = 0;
  for (let axis = 0; axis < 4; axis++) {
    const ax = axis === 0 ? 1 : axis === 1 ? 0 : axis === 2 ? cos : -sin;
    const ay = axis === 0 ? 0 : axis === 1 ? 1 : axis === 2 ? sin : cos;
    const mine =
      axis === 0 ? ac * box.hl + as * box.hw : axis === 1 ? as * box.hl + ac * box.hw : axis === 2 ? box.hl : box.hw;
    const theirs = Math.abs(ax) * rw + Math.abs(ay) * rh;
    const d = dx * ax + dy * ay;
    const depth = mine + theirs - Math.abs(d);
    if (depth <= 0) return null;
    if (depth < best) {
      best = depth;
      const s = d < 0 ? -1 : 1;
      px = ax * s * depth;
      py = ay * s * depth;
    }
  }
  return { x: px, y: py };
}
