import type { Rect } from "./board.ts";
import type { Point } from "./lobby-motion.ts";
import {
  dockPose,
  FLOOR_W,
  floorRect,
  FORK_REACH,
  loadBox,
  overlap,
  spawnPose,
  TRUCK_BODY,
  TRUCK_SPEED,
  type Bay,
  type Box,
  type Pad,
  type Pose,
  type RackRunFloor,
  type Warehouse,
} from "./rack-run.ts";

/**
 * How the Rack Run truck gets from one stop to the next, and how long it takes. A leg backs straight out
 * of a stop, swings the tail into a lane, follows the lanes and drives straight into the next stop: only
 * straight lines and quarter turns, so the truck is always square to the racks. The browser plays a leg,
 * the server times it: both use this file.
 */

export type LoadSize = "none" | "pallet" | "long";
/** A place the forks go into. `deep` is how far the goods or the rack reach out from `at` toward the truck. */
export type Stop = { key: string; at: Point; h: number; deep: number; own: Rect | null };

/** One stretch in one gear, sampled every few units. `k` is the curvature going forward, `cap` the speed limit there. */
export type Run = {
  gear: 1 | -1;
  length: number;
  s: number[];
  x: number[];
  y: number[];
  h: number[];
  k: number[];
  cap: number[];
};
export type Leg = {
  runs: Run[];
  load: LoadSize;
  /** The straight way in at the end, from where the forks or the load still are in front of the stop. */
  clear: number;
};

const RACK_FRONT = 28;
const FORK_TIP = 59;
/** Room between the goods and what they were taken from before the truck turns. */
const GAP = 4;

export const bayStop = (bay: Bay, warehouse: Warehouse): Stop => ({
  key: bay.code,
  at: bay.at,
  h: bay.h,
  deep: bay.levels > 1 ? RACK_FRONT : 22,
  own:
    bay.levels > 1
      ? (warehouse.racks.find(({ rack, rect }) => rack === bay.rack && bay.at.x > rect.x && bay.at.x < rect.x + rect.w)
          ?.rect ?? null)
      : floorRect(bay, false),
});
export const padStop = (key: string, pad: Pad): Stop => ({
  key,
  at: pad.at,
  h: pad.h,
  deep: loadBox(pad.long).hl,
  own: floorRect(pad, pad.long),
});
export function spawnStop(floor: RackRunFloor): Stop {
  const pose = spawnPose(floor);
  return {
    key: "spawn",
    at: { x: pose.x + Math.cos(pose.h) * FORK_REACH, y: pose.y },
    h: pose.h,
    deep: -FORK_TIP,
    own: null,
  };
}

/** How far to back away from a stop until the load, or the empty forks, are out of it. */
export const clearOf = (stop: Stop, load: LoadSize) =>
  Math.max(0, (load === "none" ? FORK_TIP : FORK_REACH + loadBox(load === "long").hl) - FORK_REACH + stop.deep + GAP);

/** A quarter turn whose curvature grows and shrinks evenly: the steering wheel never jumps. Unit peak curvature. */
const TURN = (() => {
  const ramp = 0.75;
  const total = Math.PI / 2 + ramp;
  const n = 36;
  const fine = 40;
  const points = [{ s: 0, x: 0, y: 0, h: 0, k: 0 }];
  let [x, y, h] = [0, 0, 0];
  const bend = (s: number) => Math.min(1, s / ramp, (total - s) / ramp);
  for (let i = 0; i < n * fine; i++) {
    const ds = total / (n * fine);
    const k = bend((i + 0.5) * ds);
    x += Math.cos(h + (k * ds) / 2) * ds;
    y += Math.sin(h + (k * ds) / 2) * ds;
    h += k * ds;
    if ((i + 1) % fine === 0) points.push({ s: (i + 1) * ds, x, y, h, k: Math.max(0, bend((i + 1) * ds)) });
  }
  return { reach: x, length: total, points };
})();
/** How far before the corner a turn starts. Wide ones first, tight ones where there is no room. */
const REACHES = [46, 39, 33] as const;

const TOP: Record<LoadSize, number> = { none: TRUCK_SPEED, pallet: TRUCK_SPEED * 0.88, long: TRUCK_SPEED * 0.76 };
const YAW: Record<LoadSize, number> = { none: 3, pallet: 2.7, long: 2.1 };
const REVERSE = 0.62;
const CREEP = 135;
const ACCEL = 340;
const BRAKE = 360;
const JERK = 2200;
/** The last bit before a stop is taken gently: this many units a second for every unit left. A gear change is brisker. */
const SETTLE = 9;
const SETTLE_GEAR = 15;
const CRAWL = 9;
/** A breath between forward and reverse, while the wheels turn. */
export const GEAR_S = 0.12;

const shiftLength = (side: number) => Math.sqrt(5.8 * Math.abs(side) * 36);
const MAX_SHIFT = 95;
const MAX_MORE = 240;

type Sample = { x: number; y: number; h: number; k: number };

class Builder {
  runs: { gear: 1 | -1; points: Sample[] }[] = [];
  pieces: Sample[][] = [];
  private put(gear: 1 | -1, samples: Sample[]) {
    this.pieces.push(samples);
    const last = this.runs.at(-1);
    if (last?.gear === gear) last.points.push(...samples.slice(1));
    else this.runs.push({ gear, points: [...samples] });
  }
  straight(from: Point, h: number, distance: number) {
    if (Math.abs(distance) < 0.01) return;
    const n = Math.max(1, Math.ceil(Math.abs(distance) / 6));
    this.put(
      distance > 0 ? 1 : -1,
      Array.from({ length: n + 1 }, (_, i) => ({
        x: from.x + (Math.cos(h) * distance * i) / n,
        y: from.y + (Math.sin(h) * distance * i) / n,
        h,
        k: 0,
      })),
    );
  }
  /** A gentle S along heading `h`, ending `side` units to the right of where it began. */
  shift(from: Point, h: number, side: number) {
    const length = shiftLength(side);
    const [cos, sin] = [Math.cos(h), Math.sin(h)];
    const n = Math.ceil(length / 4);
    this.put(
      1,
      Array.from({ length: n + 1 }, (_, i) => {
        const u = i / n;
        const across = side * u ** 3 * (10 - 15 * u + 6 * u * u);
        const slope = (side * 30 * (u * (1 - u)) ** 2) / length;
        const bend = (side * 60 * u * (1 - u) * (1 - 2 * u)) / length ** 2;
        return {
          x: from.x + cos * u * length - sin * across,
          y: from.y + sin * u * length + cos * across,
          h: h + Math.atan(slope),
          k: bend / (1 + slope * slope) ** 1.5,
        };
      }),
    );
  }
  /** Round the corner `c`, from heading `a` to heading `b`; in reverse the same curve is driven backwards, from `b` to `a`. */
  turn(gear: 1 | -1, c: Point, a: number, b: number, reach: number) {
    const scale = reach / TURN.reach;
    const side = Math.sin(b - a) > 0 ? 1 : -1;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const points = TURN.points.map((p) => {
      const along = p.x * scale - reach;
      const across = p.y * scale * side;
      return {
        x: c.x + cos * along - sin * across,
        y: c.y + sin * along + cos * across,
        h: a + p.h * side,
        k: (p.k / scale) * side,
      };
    });
    this.put(gear, gear === 1 ? points : points.reverse());
  }
}

/** Speed limits along a run: the bends, the way in and out of a stop, and the braking distance to its end. */
function finish(runs: Builder["runs"], load: LoadSize, slowOut: number, slowIn: number): Run[] {
  return runs.map(({ gear, points }, index) => {
    const s = [0];
    for (let i = 1; i < points.length; i++)
      s.push(s[i - 1]! + Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y));
    const length = s.at(-1)!;
    // One unbroken heading: the pieces may count a full turn more or less, and a pose between two samples would spin.
    const h = [points[0]!.h];
    for (let i = 1; i < points.length; i++) {
      const turn = points[i]!.h - h[i - 1]!;
      h.push(h[i - 1]! + turn - Math.round(turn / (2 * Math.PI)) * 2 * Math.PI);
    }
    const top = TOP[load] * (gear < 0 ? REVERSE : 1);
    const cap = points.map((p, i) => {
      let limit = Math.min(top, YAW[load] / Math.max(1e-6, Math.abs(p.k)));
      if (index === 0 && s[i]! < slowOut) limit = Math.min(limit, CREEP);
      if (index === runs.length - 1 && length - s[i]! < slowIn) limit = Math.min(limit, CREEP);
      return Math.min(limit, CRAWL + (length - s[i]!) * (index === runs.length - 1 ? SETTLE : SETTLE_GEAR));
    });
    for (let i = cap.length - 2; i >= 0; i--)
      cap[i] = Math.min(cap[i]!, Math.sqrt(cap[i + 1]! ** 2 + 2 * BRAKE * (s[i + 1]! - s[i]!)));
    return {
      gear,
      length,
      s,
      x: points.map((p) => p.x),
      y: points.map((p) => p.y),
      h,
      k: points.map((p) => p.k),
      cap,
    };
  });
}

const FORKS: Box = { cx: 39, hl: 20, hw: 12 };
/** Room kept to everything, in floor units. A pipe bundle nearly fills the lanes, so it gets less. */
const grown = (box: Box, by = 2): Box => ({ cx: box.cx, hl: box.hl + by, hw: box.hw + by });
const BOXES: Record<LoadSize, readonly Box[]> = {
  none: [grown(TRUCK_BODY), grown(FORKS)],
  pallet: [grown(TRUCK_BODY), grown(loadBox(false))],
  long: [grown(TRUCK_BODY), grown(loadBox(true), 0.75)],
};
export const boxesOf = (load: LoadSize) => BOXES[load];

const spot = (p: Sample) => `${p.x.toFixed(1)},${p.y.toFixed(1)},${p.h.toFixed(2)}`;

/** In the straight way in or out of a stop: on its line, square to it, and no further off than `reach`. */
export function isIn(p: Pose, dock: Pose, reach: number): boolean {
  const [dx, dy] = [p.x - dock.x, p.y - dock.y];
  const aside = Math.abs(dy * Math.cos(dock.h) - dx * Math.sin(dock.h));
  return Math.hypot(dx, dy) < reach + 0.5 && aside < 0.5 && Math.abs(Math.sin((p.h - dock.h) / 2)) < 0.01;
}

/** The test for "does this way stay clear". In the straight way out of and into a stop, the stop itself is not in the way. */
function checker(load: LoadSize, from: Stop, to: Stop, out: number, into: number, solids: readonly Rect[]) {
  const start = dockPose(from);
  const goal = dockPose(to);
  const known = new Map<string, boolean>();
  const clear = (p: Sample) => {
    const own = isIn(p, start, out) ? from.own : null;
    const aim = isIn(p, goal, into) ? to.own : null;
    for (const rect of solids) {
      if (rect === own || rect === aim) continue;
      if (p.x < rect.x - 92 || p.x > rect.x + rect.w + 92 || p.y < rect.y - 92 || p.y > rect.y + rect.h + 92) continue;
      for (const box of BOXES[load]) if (overlap(p, box, rect)) return false;
    }
    return true;
  };
  /** Ways are built from the same turns and straights over and over: each is checked once. */
  return ({ pieces }: Builder) =>
    pieces.every((points) => {
      const id = `${spot(points[0]!)}>${spot(points[points.length >> 1]!)}>${spot(points.at(-1)!)}`;
      let fine = known.get(id);
      if (fine === undefined) known.set(id, (fine = points.every(clear)));
      return fine;
    });
}

const AISLES = [159, 153, 166, 481, 487, 474] as const;
const DOCK_LANES = [172, 162, 182, 192] as const;
const FAR_LANES = [848, 838, 860] as const;

type Way = {
  cost: number;
  reach: number;
  corners: Point[];
  headings: number[];
  back: number;
  /** Comes along a lane beside the goal's line and eases over to it: how far to the right, and after how many units. `more` is backing up further first, for the room. */
  shift?: { side: number; after: number; more: number };
};

/**
 * The quickest free way from `from` to `to`. `backed` is how far the truck already stands behind `from`.
 * Null only when the solids leave none: never on a real floor (`tests/rack-run-path.test.ts` drives them all).
 */
export function planLeg(
  floor: RackRunFloor,
  from: Stop,
  to: Stop,
  load: LoadSize,
  solids: readonly Rect[],
  backed = 0,
): Leg | null {
  const start = dockPose(from);
  const goal = dockPose(to);
  const out = Math.max(backed, clearOf(from, load));
  const into = clearOf(to, load);
  const f = { x: Math.round(Math.cos(from.h)), y: Math.round(Math.sin(from.h)) };
  const g = { x: Math.round(Math.cos(to.h)), y: Math.round(Math.sin(to.h)) };
  const free = checker(load, from, to, out, into, solids);
  const leg = (runs: Builder["runs"]): Leg => ({ runs: finish(runs, load, out, into), load, clear: into });

  const across = f.x ? goal.y - start.y : goal.x - start.x;
  if (f.x === g.x && f.y === g.y && Math.abs(across) < 1) {
    // Straight ahead, or back out and in again at another level.
    const ahead = (goal.x - start.x) * f.x + (goal.y - start.y) * f.y;
    const build = new Builder();
    const back = from.deep < 0 ? 0 : Math.max(out, into - ahead);
    build.straight(start, from.h, -back);
    build.straight({ x: start.x - f.x * back, y: start.y - f.y * back }, from.h, ahead + back);
    if (ahead + back >= into && free(build)) return leg(build.runs);
  }

  const mirror = (x: number) => (floor.flip ? FLOOR_W - x : x);
  const lanes = [
    ...DOCK_LANES,
    ...(floor.gap === null || load === "long" ? [] : [270 + (floor.gap - 0.5) * 80]),
    ...FAR_LANES,
  ].map(mirror);
  const ways: Way[] = [];

  /** Lines alternate between lanes (vertical) and aisles (horizontal), from the start's own line to the goal's. */
  const consider = (middle: readonly number[]) => {
    const n = middle.length;
    // Corner i is where line i meets line i + 1; the start's line is 0, the goal's n + 1.
    const line = (i: number) =>
      i === 0 ? (f.x ? start.y : start.x) : i === n + 1 ? (g.x ? goal.y : goal.x) : middle[i - 1]!;
    const corners: Point[] = [];
    for (let i = 0; i <= n; i++) {
      const flat = (i % 2 === 0) === (f.x !== 0);
      corners.push(flat ? { x: line(i + 1), y: line(i) } : { x: line(i), y: line(i + 1) });
    }
    const first = corners[0]!;
    const back = (start.x - first.x) * f.x + (start.y - first.y) * f.y;
    if (back < out) return;
    const last = corners[n]!;
    const run = (goal.x - last.x) * g.x + (goal.y - last.y) * g.y;
    for (const [tight, reach] of REACHES.entries()) {
      if (back - reach < out) continue;
      if (run - reach * (n === 0 ? -1 : 1) < into) continue;
      if (n === 0) {
        const cost = (back + reach) / 100 + (run + reach) / 190 + tight * 0.15;
        ways.push({ cost, reach, corners, headings: [to.h], back });
        continue;
      }
      let cost = back / 100 + tight * 0.15 + n * 0.25;
      const headings: number[] = [];
      let fine = true;
      for (let i = 1; i < n && fine; i++) {
        const dx = corners[i + 1]!.x - corners[i]!.x;
        const dy = corners[i + 1]!.y - corners[i]!.y;
        const length = Math.abs(dx) + Math.abs(dy);
        fine = length >= reach * 2;
        cost += length / 190;
        headings.push(Math.atan2(dy, dx));
      }
      if (!fine) continue;
      cost += run / 190;
      const [c0, c1] = [corners[0]!, corners[1]!];
      const base = f.x ? Math.PI / 2 : 0;
      for (const h of [base, base + Math.PI]) {
        const ahead = (c1.x - c0.x) * Math.cos(h) + (c1.y - c0.y) * Math.sin(h);
        const way = cost + (ahead >= 0 ? ahead / 190 : -ahead / 95 + 0.35);
        ways.push({ cost: way, reach, corners, headings: [h, ...headings, to.h], back });
      }
    }
  };

  const vertical = f.x === 0;
  const same = vertical === (g.x === 0);
  if (same) {
    const near = vertical ? AISLES : lanes;
    const far = vertical ? lanes : AISLES;
    for (const a of near) {
      consider([a]);
      for (const b of far) for (const c of near) if (a !== c) consider([a, b, c]);
    }
  } else {
    consider([]);
    for (const lane of vertical ? AISLES : lanes) ease(lane);
    for (const a of vertical ? AISLES : lanes) for (const b of vertical ? lanes : AISLES) consider([a, b]);
  }

  /** Out onto `lane` heading the goal's way, then over to the goal's own line. */
  function ease(lane: number) {
    const c = vertical ? { x: start.x, y: lane } : { x: lane, y: start.y };
    const side = (goal.y - c.y) * g.x - (goal.x - c.x) * g.y;
    if (Math.abs(side) < 1 || Math.abs(side) > MAX_SHIFT) return;
    const back = (start.x - c.x) * f.x + (start.y - c.y) * f.y;
    const run = (goal.x - c.x) * g.x + (goal.y - c.y) * g.y;
    for (const [tight, reach] of REACHES.entries()) {
      const room = run + reach - into - shiftLength(side);
      const more = Math.max(0, -room);
      const spare = Math.max(0, room);
      if (back - reach < out || more > MAX_MORE) continue;
      const cost = (back + reach + more) / 100 + (run + reach + more) / 190 + tight * 0.15 + 0.2;
      for (const after of spare > 20 ? [0, spare / 2, spare] : [spare])
        ways.push({
          cost: cost + (after === 0 ? 0 : 0.02),
          reach,
          corners: [c],
          headings: [to.h],
          back,
          shift: { side, after, more },
        });
    }
  }

  ways.sort((a, b) => a.cost - b.cost);
  for (const way of ways) {
    const { reach, corners, headings } = way;
    const build = new Builder();
    build.straight(start, from.h, -(way.back - reach));
    build.turn(-1, corners[0]!, headings[0]!, from.h, reach);
    /** Where the truck is after the turn at corner `i`, as a distance from that corner. */
    let at = -reach;
    for (let i = 1; i < corners.length; i++) {
      const [c, h] = [corners[i - 1]!, headings[i - 1]!];
      const length = (corners[i]!.x - c.x) * Math.cos(h) + (corners[i]!.y - c.y) * Math.sin(h);
      build.straight({ x: c.x + Math.cos(h) * at, y: c.y + Math.sin(h) * at }, h, length - reach - at);
      build.turn(1, corners[i]!, h, headings[i]!, reach);
      at = reach;
    }
    const c = corners.at(-1)!;
    const run = (goal.x - c.x) * g.x + (goal.y - c.y) * g.y;
    const along = (d: number) => ({ x: c.x + g.x * d, y: c.y + g.y * d });
    if (way.shift) {
      const { side, after, more } = way.shift;
      build.straight(along(at), to.h, -more);
      at -= more;
      build.straight(along(at), to.h, after);
      build.shift(along(at + after), to.h, side);
      const done = at + after + shiftLength(side);
      build.straight({ x: goal.x - g.x * (run - done), y: goal.y - g.y * (run - done) }, to.h, run - done);
    } else build.straight(along(at), to.h, run - at);
    if (free(build)) return leg(build.runs);
  }
  return null;
}

/** Straight back out of a stop, to wait in front of it. */
export function backOut(from: Stop, load: LoadSize): Leg {
  const build = new Builder();
  const distance = clearOf(from, load) + 2;
  build.straight(dockPose(from), from.h, -distance);
  return { runs: finish(build.runs, load, distance, 0), load, clear: 0 };
}

/** Where a truck is on its leg. `v` is never negative here; the run's gear says which way it goes. */
export type Motion = { run: number; s: number; v: number; a: number; rest: number };
export const newMotion = (s = 0, v = 0): Motion => ({ run: 0, s, v, a: 0, rest: 0 });

function indexAt(run: Run, s: number): number {
  let low = 0;
  let high = run.s.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (run.s[mid]! <= s) low = mid;
    else high = mid;
  }
  return low;
}
const between = (values: number[], i: number, t: number) => values[i]! + (values[i + 1]! - values[i]!) * t;

/** The pose at `s` along a run, written into `into`. */
export function poseAt(run: Run, s: number, into: Pose & { k: number }): void {
  const i = indexAt(run, s);
  const t = Math.max(0, Math.min(1, (s - run.s[i]!) / (run.s[i + 1]! - run.s[i]!)));
  into.x = between(run.x, i, t);
  into.y = between(run.y, i, t);
  into.h = between(run.h, i, t);
  into.k = between(run.k, i, t);
}

/** One step along the leg. True once it has arrived. `hold` stops it short of the way in, for forks still going up. */
export function advance(leg: Leg, motion: Motion, dt: number, hold = false): boolean {
  const run = leg.runs[motion.run]!;
  if (motion.rest > 0) {
    motion.rest -= dt;
    return false;
  }
  const i = indexAt(run, motion.s);
  const t = Math.max(0, Math.min(1, (motion.s - run.s[i]!) / (run.s[i + 1]! - run.s[i]!)));
  let cap = between(run.cap, i, t);
  if (hold && motion.run === leg.runs.length - 1) {
    const left = Math.max(0, run.length - leg.clear - motion.s);
    cap = Math.min(cap, Math.sqrt(2 * BRAKE * left), left * SETTLE);
  }
  motion.a = Math.min(ACCEL, motion.a + JERK * dt);
  const v = motion.v + motion.a * dt;
  if (v > cap) motion.a = 0;
  motion.v = Math.min(v, Math.max(cap, motion.v - BRAKE * 1.6 * dt));
  motion.s += motion.v * dt;
  if (motion.s < run.length - 0.15) return false;
  motion.s = run.length;
  motion.v = motion.a = 0;
  if (motion.run === leg.runs.length - 1) return true;
  motion.run++;
  motion.s = 0;
  motion.rest = GEAR_S;
  return false;
}

/** Seconds the truck needs for a leg. */
export function legSeconds(leg: Leg): number {
  const motion = newMotion();
  const dt = 1 / 60;
  let seconds = 0;
  while (!advance(leg, motion, dt) && seconds < 60) seconds += dt;
  return seconds;
}

/** Lifting a load off its place, and setting one down. */
export const LIFT_S = 0.5;
export const SET_S = 0.55;

/** Everything a truck can hit with every pad and floor spot full: the tightest the day can be. */
export const fullFloor = (warehouse: Warehouse, stops: readonly Stop[]): Rect[] => [
  ...warehouse.solids,
  ...stops.flatMap((stop) => (stop.own && !warehouse.solids.includes(stop.own) ? [stop.own] : [])),
];

/** Pick up at `from` and set down at `to`, coming from `at`. */
export function tripSeconds(
  floor: RackRunFloor,
  at: Stop,
  from: Stop,
  to: Stop,
  load: LoadSize,
  solids: readonly Rect[],
): number {
  const empty = planLeg(floor, at, from, "none", solids);
  const full = planLeg(floor, from, to, load, solids);
  return (empty ? legSeconds(empty) : 0) + LIFT_S + (full ? legSeconds(full) : 0) + SET_S;
}
