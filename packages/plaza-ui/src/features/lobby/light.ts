import type { LobbyRoomDef, RoomObject, Seat } from "@plaza/contracts";
import type { Sky } from "./sky";

/**
 * The lobby's one light model, as pure maths: where the sun stands and what it does on the floor,
 * where a lamp's shadow falls, and how tall things are. light-bake.ts paints still shadows and
 * light with it, light-frame.ts the shadows of whoever moves.
 *
 * Everything is in room units. A shadow is a vector per unit of height: something `h` above the
 * floor at P throws its shadow on P + v * h. The windows are in the top wall, so the sun is always
 * behind it and shadows always come down the screen; morning sun leans them right, evening left.
 */

type Point = { x: number; y: number };
type Box = { x: number; y: number; w: number; h: number };

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

// ---------------------------------------------------------------------------------------------
// The sun
// ---------------------------------------------------------------------------------------------

export type Sun = {
  /** Where a shadow falls, per unit of height. `y` is always positive. */
  x: number;
  y: number;
  /** 0 to 1 after cloud and rain. */
  strength: number;
  colour: string;
};

/** The longest a low sun throws a shadow, per unit of height: past this it only looks like a smear. */
const LONGEST = 1.7;
const MOON = 0.16;
const MOONLIGHT = "#a9bcff";

/** The sun over the office, or the moon at night, faint. None under rain. */
export function sunOf(
  sky: Pick<Sky, "dayT" | "sunAngle" | "sunStrength" | "sunColor" | "night" | "cloud" | "rain">,
): Sun {
  if (sky.sunAngle > 0) {
    const long = Math.min(LONGEST, 1 / Math.tan(Math.max(0.05, sky.sunAngle)));
    return {
      x: Math.cos(Math.PI * sky.dayT) * long,
      y: 0.48 + 0.32 * long,
      strength: sky.sunStrength,
      colour: sky.sunColor,
    };
  }
  return { x: 0.45, y: 0.75, strength: sky.night * MOON * (1 - sky.cloud) * (1 - sky.rain), colour: MOONLIGHT };
}

/** Under this the sun throws no patch and no shadow of its own. */
export const FAINT = 0.03;

// ---------------------------------------------------------------------------------------------
// Windows and the light they let onto the floor
// ---------------------------------------------------------------------------------------------

/** One pane of glass: across the wall from `x0` to `x1`, `lo` to `hi` above the floor. */
export type Pane = { x0: number; x1: number; lo: number; hi: number };

/** The wall is drawn foreshortened, so its windows count as reaching lower than they are painted. */
const SILL = 0.42;

/** The two panes of a window whose wall meets the floor at `floor`. */
export function panesOf(win: Box, floor: number): Pane[] {
  const hi = floor - win.y - 4;
  const lo = (floor - win.y - win.h + 4) * SILL;
  const mid = win.x + win.w / 2;
  return [
    { x0: win.x + 5, x1: mid - 2.5, lo, hi },
    { x0: mid + 2.5, x1: win.x + win.w - 5, lo, hi },
  ];
}

/** The patch a pane throws on the floor, corner by corner: `[x, y, x, y, ...]`, from the wall side round. */
export function patchOf(pane: Pane, floor: number, sun: Pick<Sun, "x" | "y">): number[] {
  const { x0, x1, lo, hi } = pane;
  const near = floor + sun.y * lo;
  const far = floor + sun.y * hi;
  return [x0 + sun.x * lo, near, x1 + sun.x * lo, near, x1 + sun.x * hi, far, x0 + sun.x * hi, far];
}

/** How far inside the edges of a patch the light is full, so nobody pops into it. */
const EDGE = 9;

/** How much window light reaches the floor at (`x`, `y`), 0 to 1, soft at the patch's edges. */
export function sunAt(panes: readonly Pane[], floor: number, sun: Pick<Sun, "x" | "y">, x: number, y: number): number {
  const up = (y - floor) / sun.y;
  const across = x - sun.x * up;
  let most = 0;
  for (let i = 0; i < panes.length; i++) {
    const p = panes[i]!;
    const inX = Math.min(across - p.x0, p.x1 - across) / EDGE + 0.5;
    const inY = (Math.min(up - p.lo, p.hi - up) * sun.y) / EDGE + 0.5;
    const k = clamp01(inX) * clamp01(inY);
    if (k > most) most = k;
  }
  return most;
}

/** A point on the ray that enters at `u` across the wall, `up` above the floor, after falling `fall`: where it is drawn. */
export function beamPoint(
  floor: number,
  sun: Pick<Sun, "x" | "y">,
  u: number,
  up: number,
  fall: number,
  out: Point,
): Point {
  out.x = u + sun.x * fall;
  out.y = floor + sun.y * fall - (up - fall);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Lamps
// ---------------------------------------------------------------------------------------------

/** A light in the room. `h` is how high it hangs; `r` its pool; a ceiling light goes out with the switch. */
export type Lamp = { x: number; y: number; h: number; r: number; power: number; colour: string; ceiling: boolean };

export const CEILING_H = 150;
const LAMP_H = 46;
/** A pool this wide comes from the ceiling, not from a lamp on a table. */
const WIDE = 90;
/** The furthest a lamp leans a shadow, per unit of height. */
const LEAN = 0.95;

export const lampFrom = (x: number, y: number, r: number, colour: string, power: number): Lamp => {
  const ceiling = r >= WIDE;
  return { x, y, r, colour, power, h: ceiling ? CEILING_H : LAMP_H, ceiling };
};

/** A plain grid of ceiling lights over the floor, for a room whose art hangs none. */
export function ceilingGrid(room: Pick<LobbyRoomDef, "walk">): Lamp[] {
  const { minX, maxX, minY, maxY } = room.walk;
  const across = Math.max(1, Math.round((maxX - minX) / 330));
  const down = Math.max(1, Math.round((maxY - minY) / 300));
  const out: Lamp[] = [];
  for (let j = 0; j < down; j++)
    for (let i = 0; i < across; i++)
      out.push({
        x: minX + ((i + 0.5) / across) * (maxX - minX),
        y: minY + ((j + 0.5) / down) * (maxY - minY),
        h: CEILING_H,
        r: 170,
        power: 0.2,
        colour: "#fff3d6",
        ceiling: true,
      });
  return out;
}

export type Cast = { x: number; y: number; strength: number };

/**
 * The shadow the lamps throw at (`x`, `y`): away from each, shorter the higher it hangs, the near
 * ones counting most. A weighted sum of all of them, so it swings as you walk past one and never
 * jumps from lamp to lamp. `ceiling` is how lit the ceiling lights are, 0 (switched off) to 1.
 */
export function lampCast(lamps: readonly Lamp[], x: number, y: number, ceiling: number, out: Cast): Cast {
  let sx = 0;
  let sy = 0;
  let sum = 0;
  for (let i = 0; i < lamps.length; i++) {
    const lamp = lamps[i]!;
    const dx = x - lamp.x;
    const dy = y - lamp.y;
    const reach = lamp.ceiling ? 190 : lamp.r * 0.8 + 24;
    const near = 1 / (1 + (dx * dx + dy * dy) / (reach * reach));
    // Cubed: the nearest light wins, but the others still hand over smoothly.
    const w = near * near * near * (lamp.ceiling ? ceiling : 0.9);
    sx += (dx / lamp.h) * w;
    sy += (dy / lamp.h) * w;
    sum += w;
  }
  if (sum <= 1e-4) {
    out.x = out.y = out.strength = 0;
    return out;
  }
  sx /= sum;
  sy /= sum;
  // A soft limit, so far from every lamp a shadow stays short.
  // It also grows from nothing as the first faint light arrives, so the edge of the lamps' reach is no line.
  const soft = sum / (sum + 2e-3) / (1 + Math.hypot(sx, sy) / LEAN);
  out.x = sx * soft;
  out.y = sy * soft;
  out.strength = sum / (sum + 0.12);
  return out;
}

// ---------------------------------------------------------------------------------------------
// How tall things are
// ---------------------------------------------------------------------------------------------

/** Heights by an object's `bind`, then by its kind. 0 hangs on the wall. Anything else: `heightOf`. */
const HEIGHTS: Readonly<Record<string, number>> = {
  // By kind.
  vending: 74,
  water: 50,
  filter: 74,
  facescan: 58,
  fingerprint: 0,
  // Whole bays: their posts and cars throw their own.
  evcharger: 0,
  carwash: 0,
  carlift: 0,
  vacuum: 0,
  espresso: 18,
  coffee: 18,
  microwave: 16,
  shelf: 58,
  bookshelf: 66,
  terminal: 38,
  tv: 40,
  aquarium: 46,
  meetingpodium: 38,
  sharescreen: 12,
  exercise: 34,
  play: 26,
  doodle: 46,
  screen: 46,
  clock: 0,
  camera: 0,
  toggle: 0,
  umbrella: 70,
  lift: 0,
  // By bind, where it stands out from its kind.
  "cctv-wall": 40,
  "server-rack": 58,
  "work-console": 22,
  "server-console": 22,
  albumshelf: 54,
  arcade: 58,
  benchpress: 20,
  cabinet: 56,
  dumbbells: 18,
  feeder: 46,
  fern: 26,
  filecabinet: 44,
  fishtank: 34,
  golfcard: 46,
  jukebox: 54,
  kettlebell: 9,
  locker: 80,
  packbox: 26,
  photobooth: 82,
  piano: 30,
  planter: 18,
  pondfeed: 20,
  printer: 36,
  punchbag: 60,
  rower: 14,
  sanitizerstand: 36,
  shoerack: 38,
  "shoerack-small": 26,
  squat: 24,
  vane: 58,
  vitrine: 54,
  wudhu: 34,
  // Flat on the floor, or drawn live over a big plan of floor: no block of shade.
  compactor: 0,
  sink: 0,
  stalldoor: 0,
  urinal: 0,
  bathduck: 0,
  minigolf: 0,
  rccar: 0,
  reception: 0,
  cashier: 0,
  gokiosk: 44,
  "mascot-pipo": 0,
  yoga: 0,
};

/** Things on a pole: only the pole's foot is on the floor. */
const POLES: ReadonlySet<string> = new Set(["feeder", "vane", "sanitizerstand", "punchbag", "pondfeed", "gokiosk"]);
export const onPole = (o: Pick<RoomObject, "kind" | "bind">): boolean =>
  o.kind === "facescan" || o.kind === "umbrella" || (o.bind !== undefined && POLES.has(o.bind));

const SEAT_HEIGHTS: Readonly<Record<Seat["kind"], number>> = {
  desk: 22,
  sofa: 20,
  stool: 13,
  bench: 24,
  chair: 20,
  bed: 14,
  hammock: 16,
  podium: 34,
  stall: 0,
  urinal: 0,
};

/** How tall a thing with no height of its own stands: most of what is drawn of it is its front. */
const guess = (h: number) => Math.max(6, Math.min(44, h * 0.6));

export const heightOf = (o: Pick<RoomObject, "kind" | "bind" | "h">): number =>
  (o.bind !== undefined ? HEIGHTS[o.bind] : undefined) ?? HEIGHTS[o.kind] ?? guess(o.h);
export const seatHeight = (kind: Seat["kind"]): number => SEAT_HEIGHTS[kind];

// ---------------------------------------------------------------------------------------------
// Still shadows
// ---------------------------------------------------------------------------------------------

/**
 * How a thing meets its shadow. `solid`: a body from the floor up. `table`: a top on legs, with
 * light under it. `bench`: the same, lower, with a back up behind (or in front of) the seat.
 * `column`: a bowl or a sign on a stem.
 */
export type Form = "solid" | "table" | "bench" | "column";

/** Something that stands on the floor: the box drawn, the strip of it on the floor, and its height. */
export type Caster = { box: Box; base: Box; height: number; round: boolean; form?: Form };

/** What stands on legs or a stem, by bind or kind. */
const FORMS: Readonly<Record<string, Form>> = {
  play: "table",
  // A screen on a post.
  stock: "column",
  piano: "table",
  benchpress: "table",
  golfcard: "column",
  "garden-links": "column",
  "archive-index": "table",
  "work-console": "table",
  "server-console": "table",
};
export const formOf = (o: Pick<RoomObject, "kind" | "bind" | "h">): Form =>
  // The garden's drinking fountain is a bowl on a stem; the dispensers indoors are tall boxes.
  o.kind === "water"
    ? o.h < 80
      ? "column"
      : "solid"
    : ((o.bind ? FORMS[o.bind] : undefined) ?? FORMS[o.kind] ?? "solid");

/** The part of a drawn box that touches the floor: what is left of it once its front is taken off. */
export function baseOf(box: Box, height: number): Box {
  const depth = Math.min(box.h, Math.max(6, box.h * 0.3, box.h - height));
  return { x: box.x, y: box.y + box.h - depth, w: box.w, h: depth };
}

/** The outline of `points` (`[x, y, ...]`), clockwise on screen, as a flat list. */
export function hull(points: readonly number[]): number[] {
  const order: [number, number][] = [];
  for (let i = 0; i < points.length; i += 2) order.push([points[i]!, points[i + 1]!]);
  order.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: readonly [number, number][]) => {
    const out: [number, number][] = [];
    for (const p of list) {
      while (out.length > 1) {
        const a = out[out.length - 2]!;
        const b = out[out.length - 1]!;
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(order), ...half([...order].reverse())].flat();
}

/** The floor a standing thing shades: its base swept along the shadow of its height. */
export function shadowOf({ base, height, round }: Pick<Caster, "base" | "height" | "round">, v: Point): number[] {
  const dx = v.x * height;
  const dy = v.y * height;
  const points: number[] = [];
  if (round) {
    const rx = base.w / 2;
    const ry = base.h / 2;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const px = base.x + rx + Math.cos(a) * rx;
      const py = base.y + ry + Math.sin(a) * ry;
      points.push(px, py, px + dx, py + dy);
    }
  } else
    for (const px of [base.x, base.x + base.w])
      for (const py of [base.y, base.y + base.h]) points.push(px, py, px + dx, py + dy);
  return hull(points);
}

const boxAt = (b: Box, dx: number, dy: number): number[] => [
  b.x + dx,
  b.y + dy,
  b.x + b.w + dx,
  b.y + dy,
  b.x + b.w + dx,
  b.y + b.h + dy,
  b.x + dx,
  b.y + b.h + dy,
];

const LEG = 4;

/** The same by the shape of the thing: a table's top and its legs apart, so light falls between them. */
export function shadowParts(c: Pick<Caster, "base" | "height" | "round" | "form">, v: Point): number[][] {
  const { base, height } = c;
  const form = c.form ?? "solid";
  if (form === "solid") return [shadowOf(c, v)];
  if (form === "column") {
    const stem = { x: base.x + base.w * 0.36, y: base.y + base.h * 0.4, w: base.w * 0.28, h: base.h * 0.4 };
    const bowl = { x: base.x, y: base.y + base.h * 0.2, w: base.w, h: Math.min(base.h * 0.8, base.w * 0.6) };
    return [
      shadowOf({ base: stem, height, round: true }, v),
      shadowOf({ base: shifted(bowl, v, height * 0.8), height: height * 0.2, round: true }, v),
    ];
  }
  // The seat of a bench is half its height; a table's top is all of it.
  const top = form === "bench" ? height * 0.55 : height;
  const parts = [hull(boxAt(base, v.x * top, v.y * top))];
  for (const x of [base.x + 1, base.x + base.w - LEG - 1])
    for (const y of [base.y + 1, base.y + base.h - LEG - 1])
      parts.push(shadowOf({ base: { x, y, w: LEG, h: LEG }, height: top, round: false }, v));
  if (form === "bench") {
    const long = base.w >= base.h;
    const back = long ? { x: base.x, y: base.y, w: base.w, h: 4 } : { x: base.x, y: base.y, w: 4, h: base.h };
    parts.push(shadowOf({ base: shifted(back, v, top), height: height - top, round: false }, v));
  }
  return parts;
}

const shifted = (b: Box, v: Point, height: number): Box => ({ ...b, x: b.x + v.x * height, y: b.y + v.y * height });

/** Boxes that touch are joined into the box round both, until none do: what is left can be copied piece by piece. */
export function apart(boxes: readonly Box[]): Box[] {
  const out: Box[] = [];
  for (const one of boxes) {
    let box = one;
    for (let i = out.length - 1; i >= 0; i--) {
      const o = out[i]!;
      if (o.x > box.x + box.w || box.x > o.x + o.w || o.y > box.y + box.h || box.y > o.y + o.h) continue;
      const x = Math.min(o.x, box.x);
      const y = Math.min(o.y, box.y);
      box = { x, y, w: Math.max(o.x + o.w, box.x + box.w) - x, h: Math.max(o.y + o.h, box.y + box.h) - y };
      out.splice(i, 1);
      // Grown, it may reach one already passed.
      i = out.length;
    }
    out.push(box);
  }
  return out;
}

/** The box round a flat list of corners, `pad` wider on every side. */
export function boundsOf(points: readonly number[], pad: number): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < points.length; i += 2) {
    x0 = Math.min(x0, points[i]!);
    x1 = Math.max(x1, points[i]!);
    y0 = Math.min(y0, points[i + 1]!);
    y1 = Math.max(y1, points[i + 1]!);
  }
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
}
