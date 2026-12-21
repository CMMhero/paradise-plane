import { GOLF_MAX_STROKES, GOLF_PAR_TOTAL, GOLF_PARS, type LobbyFacing } from "@plaza/contracts";

/**
 * Mini golf on the roof garden: the three holes and the ball's physics. Pure: no canvas, no clock
 * of its own, no network, so the same shot always rolls the same way (tests rely on it).
 *
 * Physics runs on a fixed step (`STEP_MS`, 120 a second) whatever the frame rate. The ball slows by
 * a constant rolling friction plus a little drag (much more in sand), bounces off rails with
 * restitution, gets a kick from round bumpers, and is stopped at the windmill's tunnel while a blade
 * hangs down in front of it. The cup takes it when it arrives slowly enough; a little faster and it
 * lips out, faster still and it runs over. Water and leaving the course are out of bounds.
 *
 * Every hole is a closed outline of rails (the fairway is inside), plus extra rails (the windmill's
 * house), bumpers, sand and water. Lobby units; the course sits in the garden's east strip
 * (`GOLF_COURSE` in contracts).
 */

export type Vec = { x: number; y: number };
/** A rail. `half` is the visible rail's half thickness: the ball's edge meets the drawn rail, not its centre line. */
export type Seg = { ax: number; ay: number; bx: number; by: number; half?: number };
export type Rect = { x: number; y: number; w: number; h: number };
export type Bumper = { x: number; y: number; r: number };

export type Windmill = {
  /** The blades' hub, on the house's front face. */
  hub: Vec;
  /** The house: solid apart from the tunnel through it. */
  house: Rect;
  /** The tunnel's mouth on the tee side: a rail while a blade hangs in front of it. */
  gate: Seg;
  blade: number;
};

export type GolfHole = {
  index: number;
  name: string;
  par: number;
  tee: Vec;
  cup: Vec;
  /** The fairway's outline, clockwise; each edge is a rail. */
  outline: readonly Vec[];
  /** Rails besides the outline. */
  walls: readonly Seg[];
  bumpers: readonly Bumper[];
  sand: readonly Rect[];
  water: readonly Rect[];
  windmill: Windmill | null;
};

// ---- Sizes (v2.39: ball 4.5 -> 2.9 = 64%, cup 7.5 -> 12.5 = 1.67x). One place; drawing, collision and the
// cup all read these, so what you see is what the physics uses: no hidden padding anywhere.
/** The ball's radius, drawn and physical. */
export const BALL_R = 2.9;
/** The cup's radius, drawn and physical: the ball drops when its centre is inside it (and slow enough). */
export const CUP_R = 12.5;
/** Half the drawn rail's width (the 7 unit dark stroke): the ball bounces off the rail's visible edge. */
export const RAIL_HALF = 3.5;
export const RAIL_WIDTH = RAIL_HALF * 2;

// ---- Physics (fixed step; same numbers for the aim guide, the shot and the tests).
export const STEP_MS = 1000 / 120;
/** Ball speed of a full-power putt, units a second. Speed is exactly `power * MAX_SPEED`. */
export const MAX_SPEED = 460;
/** Constant rolling friction (units a second, per second) and drag (per second): v' = -(FRICTION + DRAG v). */
export const FRICTION = 90;
export const DRAG = 0.35;
/** Sand multiplies both (was 5: a dead zone; now 2). */
export const SAND_FACTOR = 2;
export const WALL_RESTITUTION = 0.8;
export const BUMPER_RESTITUTION = 0.8;
/** Bumpers push back this much extra speed along their normal (was 40). */
export const BUMPER_KICK = 15;
/** Below this speed the ball is at rest (was 5): it rolls nearly to a standstill, never stalls early. */
export const STOP_SPEED = 3;
/** A ball over the cup's middle drops at this speed or slower; over its rim, at 55% of it (was 170). */
export const CAPTURE_SPEED = 230;
/** Between the capture speed and this many times it, the ball lips out; faster, it runs over (was 1.8). */
export const LIP_FACTOR = 1.35;
/** Windmill: radians a second (was 1.6), and how far either side of straight down a blade blocks the tunnel (was 0.3). */
export const WINDMILL_SPEED = 1.3;
export const GATE_HALF = 0.2;
/** A ball is never left rolling longer than this (a safety net: friction ends every roll in seconds). */
export const MAX_ROLL_MS = 20_000;
/** A resting ball is moved this far clear of rails and bumpers it touches (the unstick rule). */
export const UNSTICK_PAD = 3;

const seg = (ax: number, ay: number, bx: number, by: number): Seg => ({ ax, ay, bx, by });

/** The windmill hole's house: rails round it with the tunnel left open on both faces. */
function houseRails(house: Rect, tunnel: { y0: number; y1: number }): Seg[] {
  const { x, y, w, h } = house;
  const r = x + w;
  const b = y + h;
  return [
    seg(x, y, r, y),
    seg(x, b, r, b),
    seg(x, y, x, tunnel.y0),
    seg(x, tunnel.y1, x, b),
    seg(r, y, r, tunnel.y0),
    seg(r, tunnel.y1, r, b),
    seg(x, tunnel.y0, r, tunnel.y0),
    seg(x, tunnel.y1, r, tunnel.y1),
  ];
}

const MILL_HOUSE: Rect = { x: 1780, y: 704, w: 64, h: 100 };
const MILL_TUNNEL = { y0: 734, y1: 774 };

/*
 * v2.39 layout: every fairway is about 20% wider (hole 1: 110 -> 130, the dog-leg's corridor 100 ->
 * 128 and its leg 110 -> 150, hole 3: 264 -> 272 tall with a 40 wide tunnel, was 32), the bumpers are
 * fewer and sit off the line, sand and water are smaller and tucked into corners.
 */
export const GOLF_HOLES: readonly GolfHole[] = [
  {
    index: 0,
    name: "The Straight",
    par: GOLF_PARS[0],
    tee: { x: 1646, y: 151 },
    cup: { x: 2004, y: 151 },
    outline: [
      { x: 1606, y: 86 },
      { x: 2050, y: 86 },
      { x: 2050, y: 216 },
      { x: 1606, y: 216 },
    ],
    walls: [],
    // Two soft bumpers off the middle lane (it is 64 wide between them).
    bumpers: [
      { x: 1828, y: 112, r: 7 },
      { x: 1828, y: 190, r: 7 },
    ],
    sand: [],
    water: [],
    windmill: null,
  },
  {
    index: 1,
    name: "The Dog-leg",
    par: GOLF_PARS[1],
    tee: { x: 1646, y: 312 },
    cup: { x: 1975, y: 530 },
    // Right along the top, then down: the cut corner banks a firm putt round the bend.
    outline: [
      { x: 1606, y: 248 },
      { x: 2000, y: 248 },
      { x: 2050, y: 298 },
      { x: 2050, y: 580 },
      { x: 1900, y: 580 },
      { x: 1900, y: 376 },
      { x: 1606, y: 376 },
    ],
    walls: [],
    // A small round post that softens the inner corner.
    bumpers: [{ x: 1900, y: 376, r: 6 }],
    sand: [],
    water: [],
    windmill: null,
  },
  {
    index: 2,
    name: "The Windmill",
    par: GOLF_PARS[2],
    tee: { x: 1646, y: 754 },
    cup: { x: 2008, y: 754 },
    outline: [
      { x: 1606, y: 618 },
      { x: 2050, y: 618 },
      { x: 2050, y: 890 },
      { x: 1606, y: 890 },
    ],
    walls: houseRails(MILL_HOUSE, MILL_TUNNEL),
    bumpers: [],
    sand: [{ x: 1890, y: 820, w: 90, h: 40 }],
    water: [{ x: 1900, y: 632, w: 80, h: 40 }],
    windmill: {
      hub: { x: MILL_HOUSE.x - 2, y: 754 },
      house: MILL_HOUSE,
      gate: seg(MILL_HOUSE.x, MILL_TUNNEL.y0, MILL_HOUSE.x, MILL_TUNNEL.y1),
      blade: 46,
    },
  },
];

/** The outline's rails carry the drawn rail's thickness; extra walls (the windmill house) are bare edges. */
export const holeRails = (hole: GolfHole): Seg[] => {
  const rails: Seg[] = [];
  const n = hole.outline.length;
  for (let i = 0; i < n; i++) {
    const a = hole.outline[i]!;
    const b = hole.outline[(i + 1) % n]!;
    rails.push({ ...seg(a.x, a.y, b.x, b.y), half: RAIL_HALF });
  }
  return rails.concat(hole.walls);
};

const RAILS = GOLF_HOLES.map(holeRails);

// ---------------------------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------------------------

const inRect = (r: Rect, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/** Whether `p` is inside the polygon `poly` (even-odd). */
export function inPolygon(poly: readonly Vec[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** On the playing surface: inside the outline and not inside the windmill's solid house. */
export function onFairway(hole: GolfHole, x: number, y: number): boolean {
  if (!inPolygon(hole.outline, x, y)) return false;
  const mill = hole.windmill;
  if (mill && inRect(mill.house, x, y)) {
    const tunnel = { y0: mill.gate.ay, y1: mill.gate.by };
    return y > tunnel.y0 && y < tunnel.y1;
  }
  return true;
}

function closest(s: Seg, x: number, y: number): Vec {
  const dx = s.bx - s.ax;
  const dy = s.by - s.ay;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / len));
  return { x: s.ax + dx * t, y: s.ay + dy * t };
}

// ---------------------------------------------------------------------------------------------
// The windmill
// ---------------------------------------------------------------------------------------------

/** The blades' turn at time `t` (ms on any shared clock). Held still, open, under reduced motion. */
export const windmillAngle = (t: number, still: boolean): number =>
  still ? Math.PI / 4 : ((((t / 1000) * WINDMILL_SPEED) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

/** Whether a blade hangs in front of the tunnel at time `t` (four blades, canvas y down). */
export function gateClosed(t: number, still: boolean): boolean {
  const angle = windmillAngle(t, still);
  for (let k = 0; k < 4; k++) {
    const a = (angle + (k * Math.PI) / 2) % (Math.PI * 2);
    if (Math.abs(a - Math.PI / 2) <= GATE_HALF) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------------------------
// The ball
// ---------------------------------------------------------------------------------------------

export type Ball = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Shared-clock time of this state, ms (the windmill turns on it). */
  t: number;
  /** Over the cup last step: the lip is judged once per pass. */
  overCup: boolean;
  /** Lipped out on this pass: it cannot drop until it leaves the cup. */
  lipped: boolean;
};

export type BallEvent = "wall" | "bumper" | "blade" | "lip" | "sink" | "water" | "out" | "stop";

export const restingBall = (at: Vec, t = 0): Ball => ({
  x: at.x,
  y: at.y,
  vx: 0,
  vy: 0,
  t,
  overCup: false,
  lipped: false,
});

export const speedOf = (ball: Pick<Ball, "vx" | "vy">): number => Math.hypot(ball.vx, ball.vy);

/** A putt: the ball leaves at `power` (0 to 1) of full speed along `angle` (radians, canvas axes). */
export function strike(ball: Ball, angle: number, power: number): Ball {
  const speed = Math.max(0, Math.min(1, power)) * MAX_SPEED;
  return { ...ball, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, overCup: false, lipped: false };
}

/** The ball bounces off a rail it overlaps; true when it hit. */
function bounceSeg(b: Ball, s: Seg, restitution: number): boolean {
  const c = closest(s, b.x, b.y);
  let nx = b.x - c.x;
  let ny = b.y - c.y;
  const d = Math.hypot(nx, ny);
  const reach = BALL_R + (s.half ?? 0);
  if (d >= reach) return false;
  if (d === 0) {
    // Dead on the line: push out along the rail's normal.
    const len = Math.hypot(s.bx - s.ax, s.by - s.ay) || 1;
    nx = -(s.by - s.ay) / len;
    ny = (s.bx - s.ax) / len;
  } else {
    nx /= d;
    ny /= d;
  }
  b.x = c.x + nx * reach;
  b.y = c.y + ny * reach;
  const vn = b.vx * nx + b.vy * ny;
  if (vn >= 0) return false;
  b.vx -= (1 + restitution) * vn * nx;
  b.vy -= (1 + restitution) * vn * ny;
  // A little grip along the rail.
  const tx = -ny;
  const ty = nx;
  const vt = b.vx * tx + b.vy * ty;
  b.vx -= vt * 0.04 * tx;
  b.vy -= vt * 0.04 * ty;
  return true;
}

function bounceBumper(b: Ball, bumper: Bumper): boolean {
  let nx = b.x - bumper.x;
  let ny = b.y - bumper.y;
  const d = Math.hypot(nx, ny);
  const reach = BALL_R + bumper.r;
  if (d >= reach) return false;
  if (d === 0) {
    nx = 1;
    ny = 0;
  } else {
    nx /= d;
    ny /= d;
  }
  b.x = bumper.x + nx * reach;
  b.y = bumper.y + ny * reach;
  const vn = b.vx * nx + b.vy * ny;
  if (vn >= 0) return false;
  b.vx += (-(1 + BUMPER_RESTITUTION) * vn + BUMPER_KICK) * nx;
  b.vy += (-(1 + BUMPER_RESTITUTION) * vn + BUMPER_KICK) * ny;
  const s = speedOf(b);
  if (s > MAX_SPEED) {
    b.vx *= MAX_SPEED / s;
    b.vy *= MAX_SPEED / s;
  }
  return true;
}

/** The cup's limit for a ball `d` from its middle: slower than this, it drops. */
export const captureLimit = (d: number): number => CAPTURE_SPEED * (1 - 0.45 * Math.min(1, d / CUP_R));

/**
 * One fixed step. Returns the new ball and what happened. A ball that sank, went out or stopped
 * comes back still (`vx`, `vy` 0); `sink` leaves it on the cup.
 */
export function stepBall(hole: GolfHole, ball: Ball, still = false): { ball: Ball; event: BallEvent | null } {
  const dt = STEP_MS / 1000;
  const b: Ball = { ...ball, t: ball.t + STEP_MS };
  let event: BallEvent | null = null;

  // Friction and drag, heavier in sand.
  const s0 = speedOf(b);
  const sandy = hole.sand.some((r) => inRect(r, b.x, b.y));
  const k = sandy ? SAND_FACTOR : 1;
  const s1 = Math.max(0, s0 - (FRICTION * k + DRAG * k * s0) * dt);
  const vx0 = b.vx;
  const vy0 = b.vy;
  if (s0 > 0) {
    b.vx *= s1 / s0;
    b.vy *= s1 / s0;
  }
  // Trapezoid position update: the distance rolled matches the analytic `rolloutDistance`.
  b.x += ((vx0 + b.vx) / 2) * dt;
  b.y += ((vy0 + b.vy) / 2) * dt;

  for (const rail of RAILS[hole.index] ?? holeRails(hole)) if (bounceSeg(b, rail, WALL_RESTITUTION)) event = "wall";
  for (const bumper of hole.bumpers) if (bounceBumper(b, bumper)) event = "bumper";
  if (hole.windmill && gateClosed(b.t, still) && bounceSeg(b, hole.windmill.gate, 0.5)) event = "blade";

  if (hole.water.some((r) => inRect(r, b.x, b.y))) return { ball: { ...b, vx: 0, vy: 0 }, event: "water" };
  if (!onFairway(hole, b.x, b.y)) return { ball: { ...b, vx: 0, vy: 0 }, event: "out" };

  // The cup: judged as the ball arrives over it; once lipped it cannot drop on the same pass.
  const d = Math.hypot(b.x - hole.cup.x, b.y - hole.cup.y);
  const speed = speedOf(b);
  if (d < CUP_R) {
    const limit = captureLimit(d);
    if (!b.lipped && speed <= limit) {
      return { ball: { ...b, x: hole.cup.x, y: hole.cup.y, vx: 0, vy: 0, overCup: true }, event: "sink" };
    }
    if (!b.overCup && !b.lipped && speed <= limit * LIP_FACTOR) {
      // Lip out: the rim turns the ball away from the middle and takes most of its pace.
      const side = b.vx * (hole.cup.y - b.y) - b.vy * (hole.cup.x - b.x) > 0 ? -1 : 1;
      const turn = side * (0.5 + 0.5 * (1 - d / CUP_R));
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      const vx = (b.vx * cos - b.vy * sin) * 0.75;
      const vy = (b.vx * sin + b.vy * cos) * 0.75;
      b.vx = vx;
      b.vy = vy;
      b.lipped = true;
      event = "lip";
    } else if (!b.overCup && !b.lipped) {
      // Too fast: it hops the hole and loses a little pace.
      b.vx *= 0.92;
      b.vy *= 0.92;
    }
    b.overCup = true;
  } else {
    b.overCup = false;
    b.lipped = false;
  }

  if (speedOf(b) < STOP_SPEED) {
    // Coming to rest inside the cup drops it, lipped or not.
    if (d < CUP_R) return { ball: { ...b, x: hole.cup.x, y: hole.cup.y, vx: 0, vy: 0 }, event: "sink" };
    return { ball: { ...b, vx: 0, vy: 0 }, event: "stop" };
  }
  return { ball: b, event };
}

export const isFinal = (event: BallEvent | null): boolean =>
  event === "sink" || event === "water" || event === "out" || event === "stop";

/**
 * The unstick rule: a ball that comes to rest touching a rail, a corner or a bumper is moved
 * `UNSTICK_PAD` clear of them, so no aim is ever blocked by the ball sitting in the wood. A ball
 * on open turf is returned as it is. Never moves it onto water, out of the fairway or into a wall.
 */
export function unstick(hole: GolfHole, at: Vec): Vec {
  const rails = RAILS[hole.index] ?? holeRails(hole);
  let { x, y } = at;
  let moved = false;
  for (let pass = 0; pass < 6; pass++) {
    let pushed = false;
    for (const rail of rails) {
      const reach = BALL_R + (rail.half ?? 0) + UNSTICK_PAD;
      const c = closest(rail, x, y);
      const d = Math.hypot(x - c.x, y - c.y);
      if (d >= reach - 1e-9) continue;
      const len = Math.hypot(rail.bx - rail.ax, rail.by - rail.ay) || 1;
      const nx = d === 0 ? -(rail.by - rail.ay) / len : (x - c.x) / d;
      const ny = d === 0 ? (rail.bx - rail.ax) / len : (y - c.y) / d;
      x = c.x + nx * reach;
      y = c.y + ny * reach;
      pushed = true;
    }
    for (const bumper of hole.bumpers) {
      const reach = BALL_R + bumper.r + UNSTICK_PAD;
      const d = Math.hypot(x - bumper.x, y - bumper.y);
      if (d >= reach - 1e-9) continue;
      const nx = d === 0 ? 1 : (x - bumper.x) / d;
      const ny = d === 0 ? 0 : (y - bumper.y) / d;
      x = bumper.x + nx * reach;
      y = bumper.y + ny * reach;
      pushed = true;
    }
    if (!pushed) break;
    moved = true;
  }
  if (!moved) return { x: at.x, y: at.y };
  const free = onFairway(hole, x, y) && !hole.water.some((r) => inRect(r, x, y));
  return free ? { x, y } : { x: at.x, y: at.y };
}

/** A ball that has stopped, settled by the unstick rule. */
export const restBall = (hole: GolfHole, ball: Ball): Ball => ({ ...ball, ...unstick(hole, ball), vx: 0, vy: 0 });

/** Runs a putt to its end (or `maxMs`): the final ball (settled), the last event and every event on the way. */
export function simulate(
  hole: GolfHole,
  start: Ball,
  options: { still?: boolean; maxMs?: number } = {},
): { ball: Ball; end: BallEvent; events: BallEvent[]; steps: number } {
  let ball = start;
  const events: BallEvent[] = [];
  const max = Math.ceil((options.maxMs ?? MAX_ROLL_MS) / STEP_MS);
  for (let i = 0; i < max; i++) {
    const next = stepBall(hole, ball, options.still);
    ball = next.ball;
    if (next.event) events.push(next.event);
    if (isFinal(next.event))
      return { ball: next.event === "stop" ? restBall(hole, ball) : ball, end: next.event!, events, steps: i + 1 };
  }
  return { ball: restBall(hole, { ...ball, vx: 0, vy: 0 }), end: "stop", events, steps: max };
}

/** Kinetic energy, per unit mass (for tests: it never grows except off a bumper). */
export const energyOf = (ball: Ball): number => (ball.vx * ball.vx + ball.vy * ball.vy) / 2;

// ---------------------------------------------------------------------------------------------
// Aiming
// ---------------------------------------------------------------------------------------------

/**
 * The power model, in one place. Power is a whole percent, 0 to 1 in steps of 0.01 (`quantizePower`);
 * every input (mouse or touch drag, held Space, the tests) produces that same number, the shot
 * leaves at exactly `power * MAX_SPEED`, and the guide and the power readout show the same number.
 * Distances are world (room) units, so camera zoom and the screen's pixel ratio change nothing.
 */
export const MIN_POWER = 0.05;
export const quantizePower = (power: number): number => Math.round(Math.max(0, Math.min(1, power)) * 100) / 100;
/** Speed a putt of `power` leaves at: linear in power. */
export const shotSpeed = (power: number): number => quantizePower(power) * MAX_SPEED;

/**
 * How far a ball rolls from speed `speed` on flat turf (`k` 1; sand 2) before it stops: the integral
 * of v' = -(F + D v) from `speed` to 0, which is speed/D - (F/D^2) ln(1 + D speed / F).
 */
export function rolloutDistance(speed: number, k = 1): number {
  if (speed <= 0) return 0;
  const f = FRICTION * k;
  const d = DRAG * k;
  return speed / d - (f / (d * d)) * Math.log(1 + (d * speed) / f);
}

/** How far a putt of `power` rolls on flat ground: the length the aim line shows. */
export const shotRange = (power: number): number => rolloutDistance(shotSpeed(power));
/** The range of a full-power putt: the aim line's longest. */
export const MAX_RANGE = shotRange(1);

/** The power (whole percent) whose flat range is closest to `distance`, 0 when it needs less than the minimum. */
export function powerForRange(distance: number): number {
  let lo = 0;
  let hi = 100;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (shotRange(mid / 100) < distance) lo = mid + 1;
    else hi = mid;
  }
  const best = lo > 0 && distance - shotRange((lo - 1) / 100) < shotRange(lo / 100) - distance ? lo - 1 : lo;
  return best / 100;
}

/** Tick marks along the aim line every this many units, and the readout's text. */
export const TICK_UNITS = 40;
export const powerLabel = (power: number): string =>
  quantizePower(power) >= 1 ? "MAX" : `${Math.round(quantizePower(power) * 100)}%`;

/** Slingshot: world distance pulled back that makes full power (was 150 screen px). */
export const DRAG_FULL_WORLD = 110;
/** Shortest pull that aims anything: exactly the minimum power's length. */
export const DRAG_DEAD_WORLD = MIN_POWER * DRAG_FULL_WORLD;

/** CSS pixels to world units at camera `scale` (room units per CSS pixel are 1 / scale). */
export const pxToWorld = (px: number, scale: number): number => px / (scale > 0 ? scale : 1);

/**
 * Slingshot: dragging back from where you pressed aims the other way, harder the longer the pull.
 * `dx`, `dy` are the drag in WORLD units. A pull that comes back to the start (under the minimum
 * power) aims nothing: null cancels the shot.
 */
export function aimFromDrag(
  dx: number,
  dy: number,
  full = DRAG_FULL_WORLD,
): { angle: number; power: number; max: boolean } | null {
  const len = Math.hypot(dx, dy);
  const power = quantizePower(len / full);
  if (power < MIN_POWER) return null;
  return { angle: Math.atan2(-dy, -dx), power, max: len >= full };
}

/** Keyboard aim: radians a second while an arrow or A/D is held. */
export const AIM_TURN_PER_S = 1.6;
export const rotateAim = (angle: number, dir: -1 | 0 | 1, dtMs: number): number =>
  normalAngle(angle + dir * AIM_TURN_PER_S * (dtMs / 1000));

export const normalAngle = (a: number): number => {
  const tau = Math.PI * 2;
  const n = (((a + Math.PI) % tau) + tau) % tau;
  return n - Math.PI;
};

/** Hold to charge: the power climbs to full and falls back, over and over, until released. */
export const CHARGE_CYCLE_MS = 1800;
export function chargePower(heldMs: number): number {
  const phase = ((heldMs % CHARGE_CYCLE_MS) + CHARGE_CYCLE_MS) % CHARGE_CYCLE_MS;
  const half = CHARGE_CYCLE_MS / 2;
  return quantizePower(phase <= half ? phase / half : 2 - phase / half);
}

export const angleTo = (from: Vec, to: Vec): number => Math.atan2(to.y - from.y, to.x - from.x);

export type GuidePath = {
  /** The line to draw, from the ball. */
  points: Vec[];
  /** Distance along the line at each point (world units). */
  at: number[];
  /** Total length: with the guide off, exactly `shotRange(power)`. */
  length: number;
  /** Where the first bounce is, an index into `points`, or null. */
  bounce: number | null;
  /** The line's last point is where the ball would stop (true), or only where the guide ends. */
  rests: boolean;
};

/**
 * The aim line. With the beginner aim guide off it is the straight flat-ground range of the power:
 * `shotRange(power)` long, ticks every `TICK_UNITS`. With it on, it is the real roll (the same
 * physics, blades held open) up to the end of the first bounce off a rail or bumper, so a bank shot
 * is visible; its length along the line still counts the same units.
 */
export function guidePath(hole: GolfHole, from: Vec, angle: number, power: number, assist: boolean): GuidePath {
  const dir = { x: Math.cos(angle), y: Math.sin(angle) };
  const range = shotRange(power);
  if (!assist || range <= 0) {
    const to = { x: from.x + dir.x * range, y: from.y + dir.y * range };
    return { points: [from, to], at: [0, range], length: range, bounce: null, rests: true };
  }
  const points: Vec[] = [{ x: from.x, y: from.y }];
  const at: number[] = [0];
  let ball = strike(restingBall(from), angle, power);
  let length = 0;
  let bounces = 0;
  let bounce: number | null = null;
  let rests = false;
  const push = () => {
    const last = points[points.length - 1]!;
    const d = Math.hypot(ball.x - last.x, ball.y - last.y);
    if (d < 1e-9) return;
    length += d;
    points.push({ x: ball.x, y: ball.y });
    at.push(length);
  };
  for (let i = 0; i < 2_400; i++) {
    const next = stepBall(hole, ball, true);
    ball = next.ball;
    const hit = next.event === "wall" || next.event === "bumper" || next.event === "blade";
    if (hit) {
      bounces += 1;
      push();
      if (bounces === 1) bounce = points.length - 1;
    } else if (i % 4 === 3) push();
    if (isFinal(next.event)) {
      push();
      rests = next.event === "stop" || next.event === "sink";
      break;
    }
    if (bounces >= 2) break;
  }
  return { points, at, length, bounce, rests };
}

/** The point `d` along a guide path, and the direction there (for ticks). */
export function pointAlong(path: GuidePath, d: number): { x: number; y: number; dx: number; dy: number } | null {
  if (d < 0 || d > path.length) return null;
  for (let i = 1; i < path.points.length; i++) {
    if (d > path.at[i]!) continue;
    const a = path.points[i - 1]!;
    const b = path.points[i]!;
    const span = path.at[i]! - path.at[i - 1]!;
    const k = span === 0 ? 0 : (d - path.at[i - 1]!) / span;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, dx: (b.x - a.x) / len, dy: (b.y - a.y) / len };
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// The putting stance and the swing
// ---------------------------------------------------------------------------------------------

/** Where the feet go for a putt: across the line, so the ball sits by the toes. */
export function stanceFor(ball: Vec, angle: number): { x: number; y: number; facing: LobbyFacing } {
  const across = Math.abs(Math.cos(angle)) >= Math.abs(Math.sin(angle));
  // Putting along x: stand above the ball facing down. Along y: stand left of it facing right.
  return across ? { x: ball.x, y: ball.y - 26, facing: "down" } : { x: ball.x - 16, y: ball.y - 17, facing: "right" };
}

/** Swing timing: backswing, then the strike (the ball leaves), then the follow-through. */
export const BACKSWING_MS = 300;
export const STRIKE_MS = 360;
export const SWING_MS = 560;

/**
 * Where the putter head sits along the line, units from the ball (negative is behind it), `ms`
 * into a swing of `power`. Before a swing (`ms` null) it rests just behind the ball.
 */
export function clubOffset(ms: number | null, power: number): number {
  const rest = -(BALL_R + 3);
  if (ms === null || ms < 0) return rest;
  const back = rest - 4 - power * 16;
  if (ms < BACKSWING_MS) {
    const k = ms / BACKSWING_MS;
    return rest + (back - rest) * (1 - (1 - k) * (1 - k));
  }
  if (ms < STRIKE_MS) {
    const k = (ms - BACKSWING_MS) / (STRIKE_MS - BACKSWING_MS);
    return back + (-BALL_R - back) * k * k;
  }
  const k = Math.min(1, (ms - STRIKE_MS) / (SWING_MS - STRIKE_MS));
  return -BALL_R + (6 + power * 8) * (1 - (1 - k) * (1 - k));
}

/** The figure's hands and the putter head, relative to the feet, for a putt along `angle`. */
export function puttPose(
  stance: { x: number; y: number; facing: LobbyFacing },
  ball: Vec,
  angle: number,
  offset: number,
): { grip: Vec; head: Vec } {
  const head = {
    x: ball.x - stance.x + Math.cos(angle) * offset,
    y: ball.y - stance.y + Math.sin(angle) * offset,
  };
  // The hands swing with the head, a third as far (a pendulum from the shoulders).
  const base = stance.facing === "down" ? { x: 0, y: 7 } : { x: 6, y: 5 };
  return { grip: { x: base.x + Math.cos(angle) * offset * 0.3, y: base.y + Math.sin(angle) * offset * 0.3 }, head };
}

// ---------------------------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------------------------

export type ScoreTone = "ace" | "good" | "par" | "bad";

/** The word for `strokes` on a hole of `par`, and how it feels. */
export function scoreLabel(strokes: number, par: number): { label: string; tone: ScoreTone } {
  if (strokes === 1) return { label: "Hole in one!", tone: "ace" };
  if (strokes >= GOLF_MAX_STROKES) return { label: "Picked up", tone: "bad" };
  const diff = strokes - par;
  if (diff <= -3) return { label: "Albatross!", tone: "ace" };
  if (diff === -2) return { label: "Eagle!", tone: "good" };
  if (diff === -1) return { label: "Birdie!", tone: "good" };
  if (diff === 0) return { label: "Par", tone: "par" };
  if (diff === 1) return { label: "Bogey", tone: "bad" };
  if (diff === 2) return { label: "Double bogey", tone: "bad" };
  return { label: `+${diff}`, tone: "bad" };
}

/** A score against par as golfers write it: E, +2, −1. */
export function toPar(strokes: number, par: number): string {
  const diff = strokes - par;
  return diff === 0 ? "E" : diff > 0 ? `+${diff}` : `−${-diff}`;
}

export const roundTotal = (strokes: readonly number[]): number => strokes.reduce((sum, n) => sum + n, 0);

/** A finished round's verdict: under par, holes in one. */
export function roundSummary(strokes: readonly number[]): {
  total: number;
  toPar: string;
  aces: number;
  under: boolean;
} {
  const total = roundTotal(strokes);
  return {
    total,
    toPar: toPar(total, GOLF_PAR_TOTAL),
    aces: strokes.filter((n) => n === 1).length,
    under: total < GOLF_PAR_TOTAL,
  };
}

// ---------------------------------------------------------------------------------------------
// Personal bests (kept per account in this browser; see world-play.ts)
// ---------------------------------------------------------------------------------------------

export type GolfBests = { holes: (number | null)[]; round: number | null; rounds: number };

export const NO_BESTS: GolfBests = { holes: GOLF_PARS.map(() => null), round: null, rounds: 0 };

/** The bests after a finished hole (`round` null) or a finished round: lower is better. */
export function updateBests(bests: GolfBests, hole: number, strokes: number, round: number | null): GolfBests {
  const holes = GOLF_PARS.map((_, i) => bests.holes[i] ?? null);
  const old = holes[hole];
  if (old === null || old === undefined || strokes < old) holes[hole] = strokes;
  if (round === null) return { ...bests, holes };
  return { holes, round: bests.round === null || round < bests.round ? round : bests.round, rounds: bests.rounds + 1 };
}
