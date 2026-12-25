import type { LobbyRoomDef } from "./lobby.ts";
import { blocksUnderfoot, type Point } from "./lobby-motion.ts";

/**
 * The robot vacuums (v2.48): one in the lobby, one in the office. Where one is follows from the server's
 * clock alone, so every browser shows it in the same place and nothing is sent while it drives. It leaves
 * its dock every `VACUUM_CYCLE_MS`, cleans for a few minutes and charges until the next round.
 *
 * Its round is worked out once from the room's own floor: the walkable area without the blocks, doors,
 * seats and things on the floor. Move furniture and the round changes with it. Everything here uses whole
 * and rounded numbers, so each browser and the server work out the very same round.
 *
 * People can pat it, call it home or send it out (`vacuumUse`). Those orders are the object's shared use
 * (lobby-objects.ts): its `choice` says when they were given, it is kept in memory only, and it always ends
 * with the robot on its dock, where the timetable takes over again.
 */

/** Half its width, and half its depth on the floor (the lobby's things are seen from above at a slant). */
export const VACUUM_R = 13;
/** From the middle of its body to whoever stands beside it. */
const REACH = 26;
/** The dock's place against the back wall, by room. */
export const VACUUM_DOCKS: Readonly<Record<string, number>> = { hallway: 1700, office: 1272 };

export const VACUUM_CYCLE_MS = 330_000;
/** It heads home after cleaning this long. */
const CLEAN_MS = 175_000;
/** On the dock at least this long before the timetable takes over again. */
const REST_MS = 30_000;
/** One order a minute, whoever gives it. */
export const VACUUM_ORDER_MS = 60_000;
export const VACUUM_PAT_MS = 2_600;
/** Units per second, on the floor and backing onto the dock, and how long a full turn takes. */
const PACE = 44;
const BACK_PACE = 16;
const SPIN_MS = 2_600;
/** Different rounds, taken in turn. */
const ROUNDS = 3;

export const VACUUM_CHOICES = [
  { id: "pat", label: "Pat it", emoji: "🤚", busyMs: VACUUM_PAT_MS },
  { id: "go", label: "Send home", emoji: "🏠", busyMs: VACUUM_PAT_MS },
] as const;

type Room = Pick<LobbyRoomDef, "id" | "walk" | "blocks" | "seats" | "doors" | "objects">;

/** Straight on, bumping into something, backing off, turning on the spot, or backing onto the dock. */
export type VacuumMove = "drive" | "bump" | "back" | "turn" | "park";
/** One piece of a round, from `t` for `ms`. `dir` is a heading in 32nds of a turn: 0 right, 8 down. */
export type VacuumLeg = {
  move: VacuumMove;
  t: number;
  ms: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  dir0: number;
  /** Turned on the way, in 32nds, clockwise when positive. */
  spin: number;
};
export type VacuumRound = { legs: readonly VacuumLeg[]; ms: number };

// ---------------------------------------------------------------------------------------------
// The floor
// ---------------------------------------------------------------------------------------------

const DIRS = 32;
/** Headings as whole thousandths: the same in every browser. */
const COS = [1000, 981, 924, 831, 707, 556, 383, 195, 0];
const cos = (dir: number): number => {
  const d = ((dir % DIRS) + DIRS) % DIRS;
  const q = d % 16;
  const v = q <= 8 ? COS[q]! : -COS[16 - q]!;
  return (d < 16 ? v : -v) / 1000;
};
const sin = (dir: number): number => cos(dir - 8);
const round1 = (v: number) => Math.round(v * 10) / 10;
const apart = (ax: number, ay: number, bx: number, by: number) =>
  Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));

type Rect = { x0: number; y0: number; x1: number; y1: number };
type Floor = {
  walk: Rect;
  cols: number;
  rows: number;
  /** 1 where the middle of the robot may be, by cell. */
  open: Uint8Array;
  dock: Point;
  front: Point;
};
const CELL = 4;

/** Where the robot stands on its dock and where it turns before backing in, or null in a room without one. */
export function vacuumDock(room: Pick<LobbyRoomDef, "id" | "walk">): { dock: Point; front: Point } | null {
  const x = VACUUM_DOCKS[room.id];
  if (x === undefined) return null;
  return { dock: { x, y: room.walk.minY + 12 }, front: { x, y: room.walk.minY + 48 } };
}

/** What the robot keeps out of, grown so its body stays clear. */
function keepOut(room: Room): Rect[] {
  const out: Rect[] = [];
  const add = (x: number, y: number, w: number, h: number, by: number) =>
    out.push({ x0: x - by, y0: y - by, x1: x + w + by, y1: y + h + by });
  for (const b of blocksUnderfoot(room)) add(b.x, b.y, b.w, b.h, VACUUM_R + 2);
  for (const d of room.doors) add(d.x, d.y, d.w, d.h, VACUUM_R + 14);
  for (const s of room.seats) {
    add(s.x, s.y, 0, 0, 30);
    // A desk stands before its chair.
    if (s.kind === "desk") add(s.x - 48, s.y - 20, 96, 62, VACUUM_R);
  }
  // A row of waiting chairs round a low table is one place.
  const wait = room.seats.filter((s) => s.id.startsWith("wait-") || s.id.startsWith("breakout-"));
  if (wait.length > 0) {
    const xs = wait.map((s) => s.x);
    const ys = wait.map((s) => s.y);
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    add(x, y, Math.max(...xs) - x, Math.max(Math.max(...ys) - y, 90), 34);
  }
  for (const o of room.objects) {
    // What hangs on the wall has no foot on the floor.
    if (o.kind === "vacuum" || o.y + o.h < room.walk.minY + 6) continue;
    const top = Math.max(o.y, o.y + o.h - 40);
    add(o.x, top, o.w, o.y + o.h - top, VACUUM_R + 2);
  }
  return out;
}

const floors = new WeakMap<object, Floor | null>();
function floorOf(room: Room): Floor | null {
  const known = floors.get(room);
  if (known !== undefined) return known;
  const home = vacuumDock(room);
  if (!home) {
    floors.set(room, null);
    return null;
  }
  const m = VACUUM_R + 6;
  const walk = {
    x0: room.walk.minX + m,
    y0: room.walk.minY + m,
    x1: room.walk.maxX - m,
    y1: room.walk.maxY - m,
  };
  const cols = Math.floor((walk.x1 - walk.x0) / CELL) + 1;
  const rows = Math.floor((walk.y1 - walk.y0) / CELL) + 1;
  const open = new Uint8Array(cols * rows);
  const floor: Floor = { walk, cols, rows, open, ...home };
  open.fill(1);
  for (const r of keepOut(room)) {
    const c0 = Math.max(0, Math.ceil((r.x0 - walk.x0) / CELL));
    const c1 = Math.min(cols - 1, Math.floor((r.x1 - walk.x0) / CELL));
    const r1 = Math.min(rows - 1, Math.floor((r.y1 - walk.y0) / CELL));
    if (c1 >= c0)
      for (let row = Math.max(0, Math.ceil((r.y0 - walk.y0) / CELL)); row <= r1; row++)
        open.fill(0, row * cols + c0, row * cols + c1 + 1);
  }
  floors.set(room, floor);
  return floor;
}

function isOpen({ walk, cols, rows, open }: Floor, x: number, y: number): boolean {
  const c = Math.round((x - walk.x0) / CELL);
  const r = Math.round((y - walk.y0) / CELL);
  return c >= 0 && r >= 0 && c < cols && r < rows && open[r * cols + c] === 1;
}
/** Whether the robot's middle may be at `p`: free floor, clear of doors, seats and things. Its dock and the way in count. */
export function vacuumMayStand(room: Room, p: Point): boolean {
  const floor = floorOf(room);
  if (!floor) return false;
  const { dock, front } = floor;
  return isOpen(floor, p.x, p.y) || (p.x === dock.x && p.y >= dock.y && p.y <= front.y);
}

const STEP = 4;
/** How often a line is looked at for how clean it is already. */
const STRIDE = 12;
/** How far it can go from `x`, `y` that way before something is in its way, at most `most`. */
function reachOf(floor: Floor, x: number, y: number, dir: number, most: number): number {
  const [dx, dy] = [cos(dir), sin(dir)];
  let far = 0;
  while (far + STEP <= most && isOpen(floor, x + dx * (far + STEP), y + dy * (far + STEP))) far += STEP;
  return far;
}
function sees(floor: Floor, ax: number, ay: number, bx: number, by: number): boolean {
  const n = Math.ceil(apart(ax, ay, bx, by) / STEP);
  for (let i = 1; i <= n; i++) if (!isOpen(floor, ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n)) return false;
  return true;
}

// ---------------------------------------------------------------------------------------------
// The way home
// ---------------------------------------------------------------------------------------------

/** Steps from the dock's front to every cell, once per room: the way home from anywhere is downhill. */
const homeward = new WeakMap<Floor, Int32Array>();
function fieldOf(floor: Floor): Int32Array {
  let field = homeward.get(floor);
  if (field) return field;
  const { cols, rows, open, walk, front } = floor;
  field = new Int32Array(cols * rows).fill(-1);
  const queue = new Int32Array(cols * rows);
  let tail = 0;
  // The front may be off the grid by less than a cell: every open cell in sight of it is a start.
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const [x, y] = [walk.x0 + c * CELL, walk.y0 + r * CELL];
      if (open[r * cols + c] && apart(x, y, front.x, front.y) < CELL * 2 && sees(floor, front.x, front.y, x, y)) {
        field[r * cols + c] = 0;
        queue[tail++] = r * cols + c;
      }
    }
  for (let head = 0; head < tail; head++) {
    const i = queue[head]!;
    const c = i % cols;
    for (const j of [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, i - cols, i + cols])
      if (j >= 0 && j < field.length && open[j] && field[j] === -1) {
        field[j] = field[i]! + 1;
        queue[tail++] = j;
      }
  }
  homeward.set(floor, field);
  return field;
}
/** Whether it could drive from there to its dock. */
function reaches(floor: Floor, x: number, y: number): number {
  const field = fieldOf(floor);
  const c0 = Math.floor((x - floor.walk.x0) / CELL);
  const r0 = Math.floor((y - floor.walk.y0) / CELL);
  let best = -1;
  for (const [c, r] of [
    [c0, r0],
    [c0 + 1, r0],
    [c0, r0 + 1],
    [c0 + 1, r0 + 1],
  ] as const) {
    if (c < 0 || r < 0 || c >= floor.cols || r >= floor.rows) continue;
    const i = r * floor.cols + c;
    if (field[i]! < 0 || (best >= 0 && field[i]! >= field[best]!)) continue;
    if (sees(floor, x, y, floor.walk.x0 + c * CELL, floor.walk.y0 + r * CELL)) best = i;
  }
  return best;
}
/** Straight legs from `x`, `y` to the front of the dock, or null when it is walled in. */
function wayHome(floor: Floor, x: number, y: number): Point[] | null {
  const { cols, walk, front } = floor;
  const field = fieldOf(floor);
  let i = reaches(floor, x, y);
  if (i < 0) return null;
  const cells: Point[] = [];
  for (;;) {
    cells.push({ x: walk.x0 + (i % cols) * CELL, y: walk.y0 + Math.floor(i / cols) * CELL });
    if (field[i] === 0) break;
    const c = i % cols;
    let next = -1;
    for (const j of [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, i - cols, i + cols])
      if (
        j >= 0 &&
        j < field.length &&
        field[j]! >= 0 &&
        field[j]! < field[i]! &&
        (next < 0 || field[j]! < field[next]!)
      )
        next = j;
    i = next;
  }
  cells.push(front);
  const out: Point[] = [];
  let at = { x, y };
  let k = 0;
  while (k < cells.length) {
    // The furthest one in plain sight.
    let far = k;
    for (let j = k + 1; j < cells.length; j++) if (sees(floor, at.x, at.y, cells[j]!.x, cells[j]!.y)) far = j;
    at = cells[far]!;
    out.push(at);
    k = far + 1;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// A round
// ---------------------------------------------------------------------------------------------

const ANGLE_STEP = Math.PI / 16;
/** The heading, in 32nds and rounded to a hundredth, from one point to another. */
const towards = (dx: number, dy: number): number => Math.round((Math.atan2(dy, dx) / ANGLE_STEP) * 100) / 100;

class Driver {
  legs: VacuumLeg[] = [];
  t = 0;
  x: number;
  y: number;
  dir: number;
  constructor(x: number, y: number, dir: number) {
    this.x = x;
    this.y = y;
    this.dir = dir;
  }
  private add(move: VacuumMove, ms: number, x1: number, y1: number, spin = 0) {
    const whole = Math.max(1, Math.round(ms));
    this.legs.push({ move, t: this.t, ms: whole, x0: this.x, y0: this.y, x1, y1, dir0: this.dir, spin });
    this.t += whole;
    this.x = x1;
    this.y = y1;
    this.dir = (((this.dir + spin) % DIRS) + DIRS) % DIRS;
  }
  turnTo(dir: number) {
    let spin = (((dir - this.dir) % DIRS) + DIRS) % DIRS;
    if (spin > DIRS / 2) spin -= DIRS;
    if (Math.abs(spin) > 0.05) this.add("turn", 160 + (Math.abs(spin) / DIRS) * SPIN_MS, this.x, this.y, spin);
  }
  to(x: number, y: number, move: VacuumMove = "drive", pace = PACE) {
    const far = apart(this.x, this.y, x, y);
    if (far < 0.5) return;
    // Getting going and stopping take a moment (`along`).
    this.add(move, (far / pace) * 1000 + 220, x, y);
  }
  ahead(far: number) {
    this.to(round1(this.x + cos(this.dir) * far), round1(this.y + sin(this.dir) * far));
  }
  bump() {
    this.add("bump", 190, this.x, this.y);
    const back = 7;
    this.add("back", 420, round1(this.x - cos(this.dir) * back), round1(this.y - sin(this.dir) * back));
  }
}

/** Whole random numbers, the same everywhere (mulberry32). */
function dice(seed: number): (below: number) => number {
  let a = seed | 0;
  return (below) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * below);
  };
}

/** Drives home from where it is and backs onto the dock. */
function goHome(d: Driver, floor: Floor) {
  const { dock } = floor;
  const way = wayHome(floor, d.x, d.y);
  for (const p of way ?? []) {
    if (apart(d.x, d.y, p.x, p.y) < 0.5) continue;
    d.turnTo(towards(p.x - d.x, p.y - d.y));
    d.to(p.x, p.y);
  }
  // Its back to the wall, then slowly in.
  d.turnTo(8);
  d.to(dock.x, dock.y, "park", BACK_PACE);
}

function planRound(floor: Floor, seed: number): VacuumRound {
  const roll = dice(seed);
  const { cols, rows, walk, dock, front } = floor;
  const BIG = 6;
  const wide = Math.ceil(cols / BIG);
  const been = new Uint16Array(wide * Math.ceil(rows / BIG));
  const cellAt = (x: number, y: number) =>
    Math.floor((y - walk.y0) / (CELL * BIG)) * wide + Math.floor((x - walk.x0) / (CELL * BIG));
  const d = new Driver(dock.x, dock.y, 8);
  d.to(front.x, front.y, "drive", BACK_PACE * 1.6);
  let idle = 0;
  let along = 0;
  while (d.t < CLEAN_MS && idle < 6) {
    let best = -1;
    let bestDir = 0;
    let bestFar = 0;
    let blocked = true;
    for (let i = 0; i < DIRS; i++) {
      // Along a wall it keeps to the room's own lines; elsewhere those come first too.
      const straight = i % 8 === 0;
      if (along > 0 && !straight) continue;
      const far = reachOf(floor, d.x, d.y, i, straight ? 760 : 460);
      if (far < 36) continue;
      let fresh = 0;
      let last = -1;
      for (let s = STRIDE; s <= far; s += STRIDE) {
        const cell = cellAt(d.x + cos(i) * s, d.y + sin(i) * s);
        if (cell === last) continue;
        last = cell;
        fresh += been[cell] === 0 ? 9 : been[cell] === 1 ? 3 : 0;
      }
      const turned = Math.min((i - Math.round(d.dir) + 64) % DIRS, (Math.round(d.dir) - i + 64) % DIRS);
      const score = fresh * (straight ? 5 : 3) + roll(60) + (turned > 13 ? 0 : 25) + (i % 4 === 0 ? 12 : 0);
      if (score > best) {
        best = score;
        bestDir = i;
        bestFar = far;
        blocked = reachOf(floor, d.x, d.y, i, far + STEP * 2) < far + STEP * 2;
      }
    }
    if (best < 0) {
      idle++;
      along = 0;
      continue;
    }
    along = along > 0 ? along - 1 : roll(5) === 0 ? 2 : 0;
    // Mostly right up to what is there; now and then it thinks better of it on the way.
    const early = bestFar > 160 && roll(4) === 0;
    const far = early ? Math.round(bestFar * (45 + roll(40)) * 0.01) : bestFar;
    d.turnTo(bestDir);
    const [x0, y0] = [d.x, d.y];
    d.ahead(far);
    if (!isOpen(floor, d.x, d.y) || reaches(floor, d.x, d.y) < 0) {
      // Rounding put it a hair over the line, or into a corner with no way back: undo the leg.
      const leg = d.legs.pop()!;
      d.t = leg.t;
      d.x = x0;
      d.y = y0;
      been[cellAt(x0 + cos(bestDir) * CELL, y0 + sin(bestDir) * CELL)]! += 4;
      idle++;
      continue;
    }
    idle = 0;
    for (let s = 0; s <= far; s += STRIDE) been[cellAt(x0 + cos(bestDir) * s, y0 + sin(bestDir) * s)]!++;
    if (blocked && !early) d.bump();
  }
  goHome(d, floor);
  return { legs: d.legs, ms: d.t };
}

const rounds = new WeakMap<object, (VacuumRound | undefined)[]>();
/** Round `n` (0 to 2) of a room's robot, worked out once. Null in a room without one. */
export function vacuumRound(room: Room, n: number): VacuumRound | null {
  const floor = floorOf(room);
  if (!floor) return null;
  let known = rounds.get(room);
  if (!known) rounds.set(room, (known = []));
  return (known[n] ??= planRound(floor, 7_919 * (n + 1) + room.id.length * 131));
}

// ---------------------------------------------------------------------------------------------
// The timetable, and orders on top of it
// ---------------------------------------------------------------------------------------------

/** What people told it: sent out at `start`, called home at `home`, patted at `pat` (server time, ms). */
export type VacuumOrders = { start?: number; home?: number; pat?: number };

const stamp = (key: string, at: number | undefined) => (at === undefined ? "" : `${key}${at.toString(36)}`);
export const writeOrders = (o: VacuumOrders): string =>
  [stamp("s", o.start), stamp("h", o.home), stamp("p", o.pat)].filter(Boolean).join(".");
export function readOrders(choice: string | undefined): VacuumOrders {
  const out: VacuumOrders = {};
  for (const part of (choice ?? "").split(".")) {
    if (!/^[shp][0-9a-z]{1,10}$/.test(part)) continue;
    const at = Number.parseInt(part.slice(1), 36);
    out[part[0] === "s" ? "start" : part[0] === "h" ? "home" : "pat"] = at;
  }
  return out;
}

const cycleOf = (t: number) => Math.floor(t / VACUUM_CYCLE_MS);
const roundOf = (start: number) => ((cycleOf(start) % ROUNDS) + ROUNDS) % ROUNDS;
/** When the round under way at `t` began: sent out by someone, else by the timetable. */
const startOf = (t: number, orders: VacuumOrders) =>
  orders.start !== undefined && t >= orders.start ? orders.start : cycleOf(t) * VACUUM_CYCLE_MS;

export type VacuumState = {
  x: number;
  y: number;
  /** Heading, radians. */
  angle: number;
  /** `docked` charges; the others are what it does on the floor. */
  move: VacuumMove | "docked";
  /** Called home, or done. */
  homing: boolean;
  /** 0 to 1 through the leg it is on. */
  k: number;
  /** 0 to 1. */
  battery: number;
};
const blank = (): VacuumState => ({ x: 0, y: 0, angle: 0, move: "docked", homing: false, k: 0, battery: 1 });

const smooth = (k: number) => k * k * (3 - 2 * k);
/** How far along a leg of `ms`: it gets going and stops within a moment, even in between. */
function along(k: number, ms: number): number {
  const ramp = Math.min(0.5, 220 / ms);
  const whole = 1 - ramp;
  if (k < ramp) return (k * k) / (2 * ramp) / whole;
  if (k > 1 - ramp) return 1 - ((1 - k) * (1 - k)) / (2 * ramp) / whole;
  return (k - ramp / 2) / whole;
}
function legAt(legs: readonly VacuumLeg[], t: number): VacuumLeg {
  let lo = 0;
  let hi = legs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (legs[mid]!.t <= t) lo = mid;
    else hi = mid - 1;
  }
  return legs[lo]!;
}
function sample(legs: readonly VacuumLeg[], t: number, out: VacuumState) {
  const leg = legAt(legs, t);
  const k = Math.min(1, Math.max(0, (t - leg.t) / leg.ms));
  const go = leg.move === "back" ? smooth(k) : along(k, leg.ms);
  out.x = leg.x0 + (leg.x1 - leg.x0) * go;
  out.y = leg.y0 + (leg.y1 - leg.y0) * go;
  out.angle = (leg.dir0 + leg.spin * smooth(k)) * ANGLE_STEP;
  out.move = leg.move;
  out.k = k;
}

const DRAIN = 0.82;
/** Trips home from where someone called it, the last few. */
const trips = new Map<string, VacuumRound>();
function tripHome(room: Room, floor: Floor, n: number, into: number): VacuumRound {
  const key = `${room.id}:${n}:${into}`;
  let trip = trips.get(key);
  if (trip) return trip;
  const from = blank();
  sample(vacuumRound(room, n)!.legs, into, from);
  const d = new Driver(from.x, from.y, Math.round((from.angle / ANGLE_STEP) * 100) / 100);
  goHome(d, floor);
  trip = { legs: d.legs, ms: d.t };
  if (trips.size > 12) trips.clear();
  trips.set(key, trip);
  return trip;
}
const rested = blank();

/**
 * Where the robot of `room` is at server time `t`, into `out`. False in a room without one. Costs a
 * search through one round's legs; the rounds are worked out the first time they are needed.
 */
export function vacuumAt(room: Room, t: number, orders: VacuumOrders, out: VacuumState): boolean {
  const floor = floorOf(room);
  if (!floor) return false;
  const start = startOf(t, orders);
  const n = roundOf(start);
  const round = vacuumRound(room, n)!;
  const called =
    orders.home !== undefined && t >= orders.home && orders.home >= start && orders.home < start + round.ms;
  const trip = called ? tripHome(room, floor, n, orders.home! - start) : null;
  const legs = trip ? trip.legs : round.legs;
  const from = trip ? orders.home! : start;
  const spent = trip ? orders.home! - start + trip.ms : round.ms;
  const ran = t - from;
  const length = trip ? trip.ms : round.ms;
  if (ran < length) {
    sample(legs, ran, out);
    out.homing = trip !== null || t - start > CLEAN_MS;
    out.battery = 1 - DRAIN * Math.min(1, (t - start) / (CLEAN_MS + 30_000));
    return true;
  }
  out.x = floor.dock.x;
  out.y = floor.dock.y;
  out.angle = Math.PI / 2;
  out.move = "docked";
  out.homing = false;
  out.k = 0;
  const low = 1 - DRAIN * Math.min(1, spent / (CLEAN_MS + 30_000));
  out.battery = Math.min(1, low + (ran - length) / 110_000);
  return true;
}

/** When orders given by `at` end: the first start of the timetable after it is back and rested. */
function endOf(room: Room, orders: VacuumOrders, at: number): number {
  if (orders.start === undefined && orders.home === undefined) return at;
  const start = orders.start ?? startOf(orders.home!, {});
  const n = roundOf(start);
  const floor = floorOf(room)!;
  const back =
    orders.home !== undefined && orders.home >= start
      ? orders.home + tripHome(room, floor, n, orders.home - start).ms
      : start + vacuumRound(room, n)!.ms;
  return Math.ceil((back + REST_MS) / VACUUM_CYCLE_MS) * VACUUM_CYCLE_MS;
}

/** What "go" would do now: call it home, send it out, or nothing (it is on its way home already). */
export function vacuumGo(room: Room, t: number, orders: VacuumOrders): "home" | "out" | null {
  if (!vacuumAt(room, t, orders, rested)) return null;
  return rested.move === "docked" ? "out" : rested.homing ? null : "home";
}

/**
 * Someone at the robot picked `pick`: the new shared use, or why not. `running` is the use before it
 * (its orders go on). Null: this room has no robot, or there is no such pick.
 */
export function vacuumUse(
  room: Room,
  running: { until: number; choice?: string } | undefined,
  pick: string | undefined,
  now: number,
): { choice: string; until: number } | "cooldown" | null {
  if (!floorOf(room)) return null;
  const at = Math.round(now);
  const had = running && running.until > now ? readOrders(running.choice) : {};
  const orders: VacuumOrders = { start: had.start, home: had.home };
  if (pick === undefined || pick === "pat") orders.pat = at;
  else if (pick === "go") {
    const last = Math.max(had.start ?? 0, had.home ?? 0);
    if (at - last < VACUUM_ORDER_MS) return "cooldown";
    const go = vacuumGo(room, at, orders);
    if (!go) return "cooldown";
    if (go === "out") {
      orders.start = at;
      orders.home = undefined;
    } else orders.home = at;
  } else return null;
  return { choice: writeOrders(orders), until: Math.max(at + VACUUM_PAT_MS, endOf(room, orders, at)) };
}

/** How close (to where the server has it) someone must be to use it: it waits for people on their screens. */
export const VACUUM_RANGE = 360;
/** The box and the spot beside it, as a room object at `x`, `y` (its middle on the floor). */
export const vacuumBox = (x: number, y: number) => ({
  x: x - VACUUM_R - 1,
  y: y - 13,
  w: VACUUM_R * 2 + 2,
  h: 22,
  stand: { x, y: y + REACH },
});
