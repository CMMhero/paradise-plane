import type { RoomObject } from "@plaza/contracts";
import { SHOULDER_Y } from "./figure-draw";
import { benchAt, bikeAt, crossAt, pullupAt, rowerAt, squatAt } from "./gym-geometry";
import { breathe, clamp01, easeInCubic, easeOutCubic, lerp, smoothstep, stepSpring, sway } from "./procedural";
import {
  cycle,
  drawStationBase,
  effort,
  PIVOT,
  registerStation,
  SOLE,
  toRoom,
  turnRig,
  type Beat,
  type Rig,
  type Session,
  type Station,
  type StationPose,
} from "./stations";
import type { ObjectHandler, registerObjectHandler } from "./world-objects";

/**
 * The gym (v2.46): for each machine, where the person using it is, what their body does there, and
 * the parts that move with them. stations.ts places people, blends them on and off and keeps one
 * `Rig` per machine; the numbers here feed both the body and the machine, so the bar is where the
 * hands are, the pedal under the foot and the belt runs at the speed of the shoe on it.
 *
 * Positions come from gym-geometry.ts, shared with the still art. Reps have the pace of real ones:
 * weight goes down under control, stops, and comes up fighting through a sticking point.
 */

type Ctx = CanvasRenderingContext2D;
type Point = { x: number; y: number };
const TAU = Math.PI * 2;
const STEEL = "#d8dde1";
const INK = "#1e1f22";

// ---------------------------------------------------------------------------------------------
// Pace
// ---------------------------------------------------------------------------------------------

/** Pushing a weight up, 0..1: off the chest quickly, nearly stalling half way, then locking out. */
export function grind(v: number): number {
  const u = clamp01(v);
  const stall = u < 0.42 ? 0.5 * easeOutCubic(u / 0.42) : 0.5 + 0.5 * smoothstep((u - 0.42) / 0.58);
  return 0.55 * stall + 0.45 * smoothstep(u);
}
/** How close to the sticking point a push is, 0..1. */
const strain = (v: number): number => Math.max(0, 1 - Math.abs(v - 0.42) / 0.22);

/** Height of a loaded rep through its cycle `u`: 1 locked out, down under control, a pause, 0 at the bottom, up. */
export function press(u: number): number {
  if (u < 0.08) return 1;
  if (u < 0.44) return 1 - smoothstep((u - 0.08) / 0.36);
  if (u < 0.5) return 0;
  return u < 0.92 ? grind((u - 0.5) / 0.42) : 1;
}
const pressStrain = (u: number) => strain((u - 0.5) / 0.42);

const BENCH_S = 3.1;
const SQUAT_S = 3.3;
const PULL_S = 2.9;
const CURL_S = 2.7;
const ROW_S = 2.3;
const SWING_S = 1.75;

// ---------------------------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------------------------

function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, width: number, colour: string) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}
function disc(ctx: Ctx, x: number, y: number, rx: number, ry: number, colour: string) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

/** A turning wheel: three spokes, and a bright mark so the speed reads. */
function wheel(ctx: Ctx, x: number, y: number, r: number, angle: number) {
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = angle + (i * TAU) / 3;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.stroke();
  disc(ctx, x, y, 1.8, 1.8, "#f4f1ea");
}

/**
 * A loaded barbell, centred on (x, y). `grip` leaves a gap where each hand is, so the fingers show
 * round the bar. `depth` swells it a little as it comes towards us.
 */
function barbell(ctx: Ctx, x: number, y: number, half: number, plate: number, colour: string, grip = 0, depth = 1) {
  ctx.fillStyle = STEEL;
  const h = 2.6 * depth;
  if (grip > 0) {
    ctx.fillRect(x - half, y - h / 2, half - grip - 2.3, h);
    ctx.fillRect(x - grip + 2.3, y - h / 2, grip * 2 - 4.6, h);
    ctx.fillRect(x + grip + 2.3, y - h / 2, half - grip - 2.3, h);
  } else ctx.fillRect(x - half, y - h / 2, half * 2, h);
  for (const side of [-1, 1]) {
    const px = x + side * (half - 5);
    disc(ctx, px + side * 3.4, y, 2.4 * depth, plate * 0.72 * depth, INK);
    disc(ctx, px, y, 3.2 * depth, plate * depth, colour);
    disc(ctx, px - side * 0.5, y - plate * 0.18, 1.3 * depth, plate * 0.55 * depth, "rgba(255,255,255,0.16)");
    disc(ctx, px, y, 1.2, 2.6, STEEL);
  }
}

const both = (p: StationPose, x: number, y: number) => {
  p.hands = true;
  p.lx = -x;
  p.rx = x;
  p.ly = p.ry = y;
};
const plant = (p: StationPose, lx: number, rx: number, ly = SOLE, ry = SOLE) => {
  p.feet = true;
  p.lfx = lx;
  p.rfx = rx;
  p.lfy = ly;
  p.rfy = ry;
};
const at = (x: number, y: number) => [{ x, y }];

// ---------------------------------------------------------------------------------------------
// Cardio
// ---------------------------------------------------------------------------------------------

/** The runner's stride (rad/s) and the share of it each shoe is on the belt. */
export const RUN_RATE = 12.6;
const STANCE = 0.4;
/** Half the way a shoe travels on the belt. */
const REACH = 5.2;
/** Belt per stride: a shoe covers `2 * REACH` in `STANCE` of it, so the belt runs exactly under it. */
export const BELT_PER_STRIDE = (REACH * 2) / STANCE;

const foot = { y: 0, up: 0 };
/** A running foot at stride phase `f` (0..1, landing at 0): how far back it is and how high. */
export function runningFoot(f: number): { y: number; up: number } {
  if (f < STANCE) {
    foot.y = -REACH + BELT_PER_STRIDE * f;
    foot.up = 0;
    return foot;
  }
  // The swing: off the belt at its speed, forward and down onto it at its speed again (a Hermite curve).
  const span = 1 - STANCE;
  const w = (f - STANCE) / span;
  const m = BELT_PER_STRIDE * span;
  const w2 = w * w;
  const w3 = w2 * w;
  foot.y = (2 * w3 - 3 * w2 + 1) * REACH + (w3 - 2 * w2 + w) * m + (-2 * w3 + 3 * w2) * -REACH + (w3 - w2) * m;
  foot.up = Math.sin(Math.PI * w) ** 1.4 * 6;
  return foot;
}

const beltOf = (rig: Rig) => (rig.angle / TAU) * BELT_PER_STRIDE;

const treadmill: Station = {
  spots: (o) => at(o.x + o.w / 2, o.y + 48),
  step: (rig, _o, b) => turnRig(rig, RUN_RATE, effort(rig), b, 0.45),
  pose(p, s, rig) {
    const e = s.e.x;
    const f = cycle(rig.angle, TAU);
    p.facing = "up";
    p.legStretch = 1.9;
    // Both feet leave the belt between steps: up in flight, down as a leg takes the weight.
    const flight = 0.5 - 0.5 * Math.cos(f * TAU * 2 - 0.9);
    p.lift = e * flight * 2;
    p.turn = Math.sin(f * TAU) * 0.03 * e;
    const l = runningFoot(f);
    const ly = l.y;
    const lup = l.up;
    const r = runningFoot(cycle(f + 0.5, 1));
    plant(p, -3.6, 3.6, SOLE + (ly - lup) * e, SOLE + (r.y - r.up) * e);
    // Elbows bent, each arm against its own leg.
    const swing = Math.sin(f * TAU) * 3.4 * e;
    p.hands = true;
    p.handsOnBody = true;
    p.lx = -11.2 + Math.abs(swing) * 0.4;
    p.rx = 11.2 - Math.abs(swing) * 0.4;
    p.ly = lerp(4, 0.4, e) + swing;
    p.ry = lerp(4, 0.4, e) - swing;
  },
  base(ctx, o, rig, b) {
    const on = effort(rig);
    const x = o.x + 10;
    const w = o.w - 20;
    const y0 = o.y + 18;
    const y1 = o.y + o.h - 8;
    const shift = cycle(beltOf(rig), 10) * 10;
    ctx.fillStyle = "rgba(255,255,255,0.09)";
    for (let y = y0 + shift; y < y1 - 1; y += 10) ctx.fillRect(x, y, w, 1.4);
    // One seam comes round with the belt.
    const seam = y0 + cycle(beltOf(rig), 80) * 80;
    if (seam < y1 - 2) {
      ctx.fillStyle = "rgba(255,255,255,0.26)";
      ctx.fillRect(x, seam, w, 1.6);
    }
    ctx.fillStyle = "#3fe08e";
    ctx.globalAlpha = 0.25 + on * (0.5 + 0.25 * breathe(b.t, 1.2));
    ctx.fillRect(o.x + o.w / 2 - 8, o.y + 4, 16, 3);
    ctx.globalAlpha = 1;
  },
};

const nearSides = new WeakMap<StationPose, (ctx: Ctx) => void>();
/** The parts between the rider's legs, painted in room units from inside the figure (made once per rider). */
function nearSide(p: StationPose, o: RoomObject, rig: Rig, draw: (ctx: Ctx, o: RoomObject, rig: Rig) => void) {
  let painter = nearSides.get(p);
  if (!painter) {
    painter = (ctx) => {
      ctx.save();
      ctx.translate(0, PIVOT);
      ctx.rotate(-p.turn);
      ctx.translate(-p.x, p.lift - PIVOT - p.y);
      draw(ctx, o, rig);
      ctx.restore();
    };
    nearSides.set(p, painter);
  }
  return painter;
}

const BIKE_RATE = 8.6;
const CRANK = 3.8;
const bikeSole = (o: RoomObject, rig: Rig, side: 0 | 1) => {
  const { cx, cy } = bikeAt(o);
  const a = rig.angle + (side ? 0 : Math.PI);
  return { x: cx + Math.cos(a) * CRANK, y: cy + Math.sin(a) * CRANK };
};
function crank(ctx: Ctx, o: RoomObject, rig: Rig, side: 0 | 1) {
  const { cx, cy } = bikeAt(o);
  const { x, y } = bikeSole(o, rig, side);
  line(ctx, cx, cy, x, y, 1.8, side ? "#c4cad0" : "#7d868e");
  line(ctx, x - 2.4, y + 0.6, x + 2.4, y + 0.6, 1.8, INK);
}
function chaincase(ctx: Ctx, o: RoomObject, rig: Rig) {
  const { cx, cy } = bikeAt(o);
  disc(ctx, cx, cy, 4.2, 4.2, "#c8432f");
  disc(ctx, cx, cy, 1.6, 1.6, STEEL);
  crank(ctx, o, rig, 1);
}

const bike: Station = {
  spots: (o) => {
    const { cx, gy } = bikeAt(o);
    return at(cx - 6.5, gy - SOLE);
  },
  step: (rig, _o, b) => turnRig(rig, BIKE_RATE, effort(rig), b, 0.9),
  pose(p, s, rig) {
    const { cx, cy } = bikeAt(s.object);
    const e = s.e.x;
    p.facing = "right";
    p.legStretch = 1.7;
    p.armStretch = 1.7;
    // Hips on the saddle, back leaning to the bars, rocking a touch over each stroke.
    p.lift = 12.4 + Math.sin(rig.angle * 2) * 0.35 * e;
    p.turn = 0.13 + Math.sin(rig.angle) * 0.022 * e;
    const far = bikeSole(s.object, rig, 0);
    const near = bikeSole(s.object, rig, 1);
    plant(p, far.x - p.x, near.x - p.x, far.y - p.y, near.y - p.y);
    p.hands = true;
    p.lx = cx + 13 - p.x;
    p.ly = cy - 20.5 - p.y;
    p.rx = p.lx - 0.6;
    p.ry = p.ly + 0.8;
    p.between = nearSide(p, s.object, rig, chaincase);
  },
  base(ctx, o, rig) {
    const { wx, wy } = bikeAt(o);
    // Geared up from the pedals.
    wheel(ctx, wx, wy, 7, rig.angle * 2);
    crank(ctx, o, rig, 0);
    if (!rig.users[0]) chaincase(ctx, o, rig);
  },
};

const CROSS_RATE = 6.4;
const crossSole = (o: RoomObject, rig: Rig, side: 0 | 1) => {
  const { cx, cy } = crossAt(o);
  const a = rig.angle + (side ? 0 : Math.PI);
  return { x: cx + Math.cos(a) * 6.4, y: cy + Math.sin(a) * 2.8 };
};
/** The moving arm on one side: its foot of the lever at the base, its grip swinging against the foot. */
const crossGrip = (o: RoomObject, rig: Rig, side: 0 | 1) => {
  const { cx, gy } = crossAt(o);
  const s = Math.cos(rig.angle + (side ? Math.PI : 0));
  return { x: cx + 9.5 + s * 4.2, y: gy - 36 + s * 0.8 };
};
function crossSide(ctx: Ctx, o: RoomObject, rig: Rig, side: 0 | 1) {
  const { wx, wy, gy } = crossAt(o);
  const f = crossSole(o, rig, side);
  const g = crossGrip(o, rig, side);
  const a = rig.angle + (side ? 0 : Math.PI);
  const steel = side ? "#b5bcc1" : "#7d868e";
  // The foot rail to the wheel's crank, the plate under the shoe, the lever.
  line(ctx, f.x, f.y + 1.4, wx + Math.cos(a) * 5, wy + Math.sin(a) * 5, 2.4, steel);
  line(ctx, f.x - 4.6, f.y + 1.2, f.x + 4.8, f.y + 1.2, 2.6, INK);
  line(ctx, wx - 13, gy - 9, g.x, g.y - 3, 2.6, steel);
  line(ctx, g.x, g.y - 3.4, g.x + (wx - 13 - g.x) * 0.16, g.y + (gy - g.y) * 0.14, 3.4, INK);
}
const nearRail = (ctx: Ctx, o: RoomObject, rig: Rig) => crossSide(ctx, o, rig, 1);
const crosstrainer: Station = {
  spots: (o) => {
    const { cx, gy } = crossAt(o);
    return at(cx - 1, gy - SOLE);
  },
  step: (rig, _o, b) => turnRig(rig, CROSS_RATE, effort(rig), b, 0.6),
  pose(p, s, rig) {
    const e = s.e.x;
    p.facing = "right";
    p.legStretch = 1.6;
    p.armStretch = 1.7;
    p.lift = 9.5 + Math.abs(Math.sin(rig.angle)) * 0.9 * e;
    p.turn = 0.03 + Math.cos(rig.angle) * 0.03 * e;
    const far = crossSole(s.object, rig, 0);
    const near = crossSole(s.object, rig, 1);
    plant(p, far.x - p.x, near.x - p.x, far.y - p.y, near.y - p.y);
    const gf = crossGrip(s.object, rig, 0);
    const gn = crossGrip(s.object, rig, 1);
    p.hands = true;
    p.lx = gf.x - p.x;
    p.ly = gf.y - p.y;
    p.rx = gn.x - p.x;
    p.ry = gn.y - p.y;
    p.between = nearSide(p, s.object, rig, nearRail);
  },
  base(ctx, o, rig) {
    const { wx, wy } = crossAt(o);
    wheel(ctx, wx, wy, 8, rig.angle);
    crossSide(ctx, o, rig, 0);
    if (!rig.users[0]) crossSide(ctx, o, rig, 1);
  },
};

/** The rower's stroke at cycle `u`, each 0 at the catch and 1 at the finish: legs, then back, then arms; home in reverse. */
export const stroke = (u: number) => ({
  legs: u < 0.42 ? smoothstep((u - 0.02) / 0.24) : 1 - smoothstep((u - 0.62) / 0.36),
  back: u < 0.46 ? smoothstep((u - 0.12) / 0.22) : 1 - smoothstep((u - 0.52) / 0.26),
  arms: u < 0.42 ? smoothstep((u - 0.18) / 0.2) : 1 - smoothstep((u - 0.42) / 0.18),
});
const rowNow = (t: number, e: number) => {
  const s = stroke(cycle(t, ROW_S));
  // Still, they sit part way out with the handle in their lap.
  return { legs: lerp(0.25, s.legs, e), back: lerp(0.35, s.back, e), arms: lerp(0.3, s.arms, e) };
};
const rower: Station = {
  spots: (o) => {
    const { foot: plate, gy } = rowerAt(o);
    return at(plate - 7, gy - SOLE);
  },
  step(rig, _o, b) {
    // The fan speeds up on each drive and coasts through the recovery.
    const e = effort(rig);
    const u = cycle(b.t, ROW_S);
    const driving = e > 0.3 && u > 0.04 && u < 0.36;
    if (b.still) return;
    rig.speed += (driving ? 60 * e * b.dt : 0) - rig.speed * b.dt * 0.9;
    rig.angle = (rig.angle + rig.speed * b.dt) % TAU;
  },
  pose(p, s, _rig, b) {
    const { foot: plate, rail } = rowerAt(s.object);
    const r = rowNow(b.t, s.e.x);
    p.facing = "right";
    p.legStretch = 2.6;
    p.armStretch = 1.8;
    // The seat slides back as the legs push.
    p.x = plate - 7 - r.legs * 12;
    p.lift = p.y + 6 - (rail - 2.5);
    p.turn = lerp(0.24, -0.26, r.back);
    plant(p, plate + 1 - p.x, plate + 2.4 - p.x, rail + 4 - p.y, rail + 5 - p.y);
    p.hands = true;
    const hx = lerp(plate + 7, p.x + 5, clamp01(r.legs * 0.3 + r.back * 0.25 + r.arms * 0.45));
    p.lx = hx - p.x;
    p.rx = hx - p.x - 0.6;
    p.ly = rail - 13 - r.arms * 1.5 - p.y;
    p.ry = p.ly + 0.8;
    p.floor = 0.5;
  },
  base(ctx, o, rig) {
    const { foot: plate, rail, wx, wy } = rowerAt(o);
    wheel(ctx, wx, wy, 9, rig.angle);
    const s = rig.users[0];
    const seat = s ? lerp(plate - 10, s.pose.x, s.pose.hold) : plate - 10 - rig.a.x;
    disc(ctx, seat - 3, rail + 3.6, 1.7, 1.7, INK);
    disc(ctx, seat + 3, rail + 3.6, 1.7, 1.7, INK);
    ctx.fillStyle = "#2f343b";
    ctx.beginPath();
    ctx.roundRect(seat - 7, rail - 1.5, 14, 4, 2);
    ctx.fill();
    if (!s) handle(ctx, plate + 9, rail - 5, wx, wy);
  },
  over(ctx, s, rig) {
    const { foot: plate, rail, wx, wy } = rowerAt(s.object);
    const h = toRoom(s.pose, s.pose.rx, s.pose.ry);
    handle(ctx, lerp(plate + 9, h.x, rig.grip), lerp(rail - 5, h.y, rig.grip), wx, wy);
  },
};
/** The rower's handle and its chain into the fan. */
function handle(ctx: Ctx, x: number, y: number, wx: number, wy: number) {
  line(ctx, x + 1, y, wx - 9, wy - 3, 0.9, "#c4cad0");
  line(ctx, x + 0.4, y - 3.4, x + 0.4, y + 3.2, 2, INK);
}

// ---------------------------------------------------------------------------------------------
// Weights
// ---------------------------------------------------------------------------------------------

/** Hands on the bench's bar (from the middle), and its height on the body at lockout and at the chest. */
const BENCH_GRIP = 14.5;
const BENCH_TOP = SHOULDER_Y - 8.4;
const BENCH_CHEST = SHOULDER_Y + 5.4;

/** Where the bar is: with the hands, or easing home to the hooks at `rack` (`b.x` keeps where it was let go). */
function barY(rig: Rig, rack: number): number {
  const s = rig.users[0];
  if (s) rig.b.x = toRoom(s.pose, s.pose.rx, s.pose.ry).y;
  return lerp(rack, rig.b.x, smoothstep(rig.grip));
}

const benchpress: Station = {
  spots: (o) => at(o.x + o.w / 2, o.y + 39),
  mountMs: 1150,
  leaveMs: 620,
  pose(p, s, _rig, b) {
    const u = cycle(b.t, BENCH_S);
    const e = s.e.x;
    const up = lerp(1, press(u), e);
    p.facing = "down";
    p.armStretch = 2;
    p.legStretch = 2.4;
    const shake = b.still ? 0 : Math.sin(b.now / 23) * 0.3 * pressStrain(u) * e;
    p.handsOnBody = true;
    both(p, BENCH_GRIP, lerp(BENCH_CHEST, BENCH_TOP, up));
    p.ly += shake;
    p.ry -= shake;
    // On their back along the pad: knees over the end, shoes flat on the floor either side.
    plant(p, -10.5, 10.5, SOLE + 7.5, SOLE + 7.5);
    p.floor = 0;
  },
  mount(p, s, from) {
    // Turn round at the foot of the bench, sit on its end, then lie back under the bar.
    if (s.k >= 1 || s.dropped) return;
    const spot = s.object.y + 39;
    const end = spot + 17;
    p.x = lerp(from.x, s.object.x + s.object.w / 2, smoothstep(s.k / 0.3));
    const back = smoothstep((s.k - 0.45) / 0.4);
    p.y = lerp(lerp(from.y, end, smoothstep(s.k / 0.35)), spot, back);
    p.sit = smoothstep((s.k - 0.18) / 0.2) * (1 - smoothstep((s.k - 0.5) / 0.2));
    p.hold = Math.min(p.hold, smoothstep((s.k - 0.55) / 0.4));
    p.floor = 1 - smoothstep((s.k - 0.15) / 0.3);
  },
  base(ctx, o, rig) {
    if (rig.users[0]) return;
    const { cx, rack } = benchAt(o);
    barbell(ctx, cx, barY(rig, rack), 57, 11, "#3a3f46");
  },
  over(ctx, s, rig) {
    const { cx, rack } = benchAt(s.object);
    const y = barY(rig, rack);
    const held = rig.grip > 0.9;
    const depth = 1 + (held ? 0.05 * clamp01((BENCH_CHEST - s.pose.ry) / (BENCH_CHEST - BENCH_TOP)) : 0);
    barbell(ctx, cx, y, 57, 11, "#3a3f46", held ? BENCH_GRIP : 0, depth);
  },
};

/**
 * Fetching a weight: up to the rack at `pick`, hands on it (`l`, `r`), and back to the spot with it; the
 * same way round to put it back. Runs on `s.k`, so it can turn round anywhere.
 */
function fetch(p: StationPose, s: Session, from: Point, pick: Point, l: Point, r: Point) {
  if (s.k >= 1 || s.dropped) return;
  const there = smoothstep(s.k / 0.34);
  const back = smoothstep((s.k - 0.5) / 0.46);
  const spot = s.def.spots(s.object)[0]!;
  p.x = lerp(lerp(from.x, pick.x, there), spot.x, back);
  p.y = lerp(lerp(from.y, pick.y, there), spot.y, back);
  if (back < 0.12) p.facing = "up";
  const { hold } = p;
  p.hold = smoothstep((s.k - 0.24) / 0.2);
  p.grip = s.k > 0.46 ? 1 : 0;
  // The blend by `hold` is over long before they are back: ease the work pose in by `back` instead.
  const undo = hold > 0 ? back / hold : 0;
  p.turn *= undo;
  p.lift *= undo;
  p.crouch *= undo;
  p.lx = lerp(l.x - p.x, p.lx, back);
  p.ly = lerp(l.y - p.y, p.ly, back);
  p.rx = lerp(r.x - p.x, p.rx, back);
  p.ry = lerp(r.y - p.y, p.ry, back);
  p.armStretch = Math.max(p.armStretch, 2);
  p.feet = false;
}

const SQUAT_GRIP = 15;
const squat: Station = {
  spots: (o) => at(o.x + o.w / 2, o.y + 72),
  mountMs: 700,
  pose(p, s, _rig, b) {
    const u = cycle(b.t, SQUAT_S);
    const down = (1 - press(u)) * s.e.x;
    const shake = b.still ? 0 : Math.sin(b.now / 27) * 0.2 * pressStrain(u) * s.e.x;
    p.facing = "down";
    p.crouch = down * 6.2 + shake;
    p.turn = shake * 0.03;
    p.handsOnBody = true;
    both(p, SQUAT_GRIP, SHOULDER_Y - 0.6 + p.crouch);
    // Feet a little wider than the shoulders and flat; the knees go out over them.
    plant(p, -7, 7);
    p.legStretch = 1.4;
  },
  base(ctx, o, rig) {
    if (rig.users[0]) return;
    const { cx, rack } = squatAt(o);
    barbell(ctx, cx, barY(rig, rack), 52, 12.5, "#3c64b1");
  },
  // Across the back of the neck: behind the head and the shoulders.
  under(ctx, s, rig) {
    const { cx, rack } = squatAt(s.object);
    barbell(ctx, cx, barY(rig, rack), 52, 12.5, "#3c64b1");
  },
};

const PULL_GRIP = 15;
/** The bar over the feet of someone hanging from it: how far up the arms go, and how far a rep lifts them. */
const HANG = 17.5;
const PULL = 13;
const pullup: Station = {
  spots: (o) => at(o.x + o.w / 2, o.y + 64),
  mountMs: 620,
  leaveMs: 380,
  pose(p, s, _rig, b) {
    const { bar } = pullupAt(s.object);
    const u = cycle(b.t, PULL_S);
    const up = (1 - press(cycle(u + 0.5, 1))) * s.e.x;
    // Hanging still, then up until the chin is over the bar.
    p.lift = p.y - bar - HANG + up * PULL;
    p.facing = "up";
    p.armStretch = 1.95;
    const swing = b.still ? 0 : Math.sin(b.t * 2.1) * 0.025 * s.e.x;
    p.turn = swing;
    both(p, PULL_GRIP, bar - p.y);
    // Ankles crossed behind, trailing the body.
    p.feetOnBody = true;
    const trail = Math.sin(b.t * 2.1 - 0.7) * 1.4 * s.e.x;
    plant(p, -2.2 + trail, 2.6 + trail, SOLE - 1.5 - up * 1.5, SOLE + 0.6 - up);
  },
  mount(p, s) {
    if (s.k >= 1) return;
    // Dip, then jump for it.
    p.crouch += (s.on ? 5 : 3) * Math.sin(Math.PI * clamp01(s.k / 0.55));
  },
};

/** The bells' arc: hanging back between the legs, up to the chest. */
const SWING_BACK = -0.75;
const SWING_UP = 1.5;
const KETTLE = "#e9b824";
function bell(ctx: Ctx, x: number, y: number, a: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-a);
  ctx.strokeStyle = "#8a6a10";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 2.4, 3, 3, 0, 0, TAU);
  ctx.stroke();
  disc(ctx, 0, 8, 5.4, 5.2, KETTLE);
  disc(ctx, -1.6, 6.4, 1.7, 1.5, "rgba(255,255,255,0.35)");
  ctx.fillStyle = "#b98f16";
  ctx.fillRect(-3, 12, 6, 1.4);
  ctx.restore();
}
const kettlebell: Station = {
  spots: (o) => at(o.x + 22, o.y + 58),
  mountMs: 1050,
  leaveMs: 900,
  pose(p, s, _rig, b) {
    // A pendulum the hips drive: quick through the bottom, floating at the top.
    const c = Math.cos(cycle(b.t, SWING_S) * TAU);
    const k = lerp(0.18, (1 - c) / 2, s.e.x);
    const a = lerp(SWING_BACK, SWING_UP, k);
    s.pose.facing = "right";
    p.turn = lerp(0.36, -0.05, smoothstep(k * 1.5));
    p.crouch = (1 - smoothstep(k * 1.6)) * 2.6;
    p.armStretch = 1.5;
    p.legStretch = 1.4;
    p.handsOnBody = true;
    p.hands = true;
    const reach = 10.4;
    const sy = SHOULDER_Y + p.crouch;
    // The arc is the room's, not the leaning body's.
    p.lx = Math.sin(a + p.turn) * reach;
    p.ly = sy + Math.cos(a + p.turn) * reach;
    p.rx = p.lx - 0.4;
    p.ry = p.ly + 0.5;
    plant(p, 3.2, -3.4);
  },
  mount(p, s, from) {
    const h = { x: s.object.x + 10, y: s.object.y + 11 };
    fetch(p, s, from, { x: h.x - 1, y: s.object.y + 17 }, h, h);
  },
  base(ctx, o, rig) {
    if (rig.grip >= 1) return;
    ctx.globalAlpha = 1 - rig.grip;
    bell(ctx, o.x + 10, o.y + 11, 0);
    ctx.globalAlpha = 1;
  },
  under: (ctx, s, rig, b) => s.pose.facing === "up" && heldBell(ctx, s, rig, b),
  over: (ctx, s, rig, b) => s.pose.facing !== "up" && heldBell(ctx, s, rig, b),
};
/** The bell in their hands: behind them while they face the rack. */
function heldBell(ctx: Ctx, s: Session, rig: Rig, b: Beat) {
  if (rig.grip <= 0) return;
  const h = toRoom(s.pose, s.pose.rx, s.pose.ry);
  const c = Math.cos(cycle(b.t, SWING_S) * TAU);
  const a = lerp(SWING_BACK, SWING_UP, lerp(0.18, (1 - c) / 2, s.e.x)) * smoothstep((s.k - 0.5) / 0.4);
  ctx.globalAlpha = rig.grip;
  bell(ctx, h.x, h.y - 1.5, a);
  ctx.globalAlpha = 1;
}

function dumbbell(ctx: Ctx, x: number, y: number, k: number) {
  line(ctx, x - 5, y, x + 5, y, 1.9, STEEL);
  for (const side of [-1, 1]) {
    disc(ctx, x + side * 6, y, 1.6, 3.6 * k, "#5f6870");
    disc(ctx, x + side * 4.4, y, 1.9, 4.8 * k, "#8d969e");
    disc(ctx, x + side * 4.1, y - 1.2, 0.7, 2.2 * k, "rgba(255,255,255,0.35)");
  }
}
/** One arm's curl through the cycle: up, a squeeze, and slowly down while the other works. */
const curl = (u: number): number => (u < 0.24 ? smoothstep(u / 0.24) : u < 0.3 ? 1 : 1 - smoothstep((u - 0.3) / 0.3));
const RACKED = [
  { x: 15, y: 8 },
  { x: 33, y: 8 },
] as const;
const dumbbells: Station = {
  spots: (o) => at(o.x - 14, o.y + 50),
  mountMs: 1100,
  leaveMs: 950,
  pose(p, s, _rig, b) {
    const u = cycle(b.t, CURL_S);
    const l = curl(u) * s.e.x;
    const r = curl(cycle(u + 0.5, 1)) * s.e.x;
    p.facing = "down";
    p.turn = (l - r) * 0.025;
    p.lift = Math.max(l, r) * 0.4;
    p.handsOnBody = true;
    p.hands = true;
    // Elbows at the ribs, the hand coming up through a small arc in front.
    p.lx = -lerp(12.6, 10.4, l) - Math.sin(l * Math.PI) * 1.2;
    p.rx = lerp(12.6, 10.4, r) + Math.sin(r * Math.PI) * 1.2;
    p.ly = lerp(5.6, -4.6, l);
    p.ry = lerp(5.6, -4.6, r);
    plant(p, -5, 5);
  },
  mount(p, s, from) {
    const { x, y } = s.object;
    fetch(p, s, from, { x: x + 24, y: y + 24 }, { x: x + 15, y: y + 8 }, { x: x + 33, y: y + 8 });
  },
  base(ctx, o, rig) {
    if (rig.grip >= 1) return;
    ctx.globalAlpha = 1 - rig.grip;
    for (const spot of RACKED) dumbbell(ctx, o.x + spot.x, o.y + spot.y, 1);
    ctx.globalAlpha = 1;
  },
  under: (ctx, s, rig) => s.pose.facing === "up" && heldPair(ctx, s, rig),
  over: (ctx, s, rig) => s.pose.facing !== "up" && heldPair(ctx, s, rig),
};
/** The pair in their hands. */
function heldPair(ctx: Ctx, s: Session, rig: Rig) {
  if (rig.grip <= 0) return;
  ctx.globalAlpha = rig.grip;
  for (let i = 0; i < 2; i++) {
    const y = i ? s.pose.ry : s.pose.ly;
    const h = toRoom(s.pose, i ? s.pose.rx : s.pose.lx, y);
    // A touch bigger half way up, where it is nearest to us.
    dumbbell(ctx, h.x, h.y, 1 + Math.sin(clamp01((5.6 - y) / 10) * Math.PI) * 0.12);
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------------------------
// The bag
// ---------------------------------------------------------------------------------------------

/** A round on the bag: when each punch lands (seconds), which hand (0 the lead), how hard. */
const COMBO_S = 3.6;
const COMBO = [
  { at: 0.35, hand: 0, power: 0.6 },
  { at: 0.72, hand: 1, power: 1 },
  { at: 1.5, hand: 0, power: 0.55 },
  { at: 1.74, hand: 0, power: 0.6 },
  { at: 2.08, hand: 1, power: 1 },
  { at: 2.4, hand: 0, power: 0.9 },
] as const;
const WIND = 0.12;
const RETURN = 0.26;
/** How far out a hand is at `t` seconds into the round: a small draw back, a snap, and home. */
export function punch(t: number, hand: 0 | 1): number {
  let out = 0;
  for (const hit of COMBO) {
    if (hit.hand !== hand) continue;
    const d = t - hit.at;
    if (d < -WIND * 2 || d > RETURN) continue;
    const v =
      d < -WIND
        ? -0.16 * Math.sin((Math.PI / 2) * ((d + WIND * 2) / WIND))
        : d < 0
          ? lerp(-0.16, 1, easeInCubic((d + WIND) / WIND))
          : 1 - smoothstep(d / RETURN);
    if (Math.abs(v) > Math.abs(out)) out = v;
  }
  return out;
}
/** The bag's length. */
const BAG_LEN = 58;
const punchbag: Station = {
  spots: (o) => at(o.x + o.w / 2 - 29, o.y + 62),
  step(rig, _o, b) {
    if (b.still) return void (rig.a.x = 0);
    const e = effort(rig);
    const round = Math.floor(b.t / COMBO_S);
    const t = b.t - round * COMBO_S;
    let landed = -1;
    for (let i = 0; i < COMBO.length; i++) if (COMBO[i]!.at <= t) landed = i;
    const mark = round * COMBO.length + landed;
    // Each landed punch drives it away; it swings back as a heavy pendulum losing its energy.
    if (rig.mark >= 0 && mark > rig.mark && landed >= 0 && e > 0.5) {
      rig.a.v -= 0.85 * COMBO[landed]!.power;
      rig.b.v += 9 * COMBO[landed]!.power;
    }
    rig.mark = mark;
    stepSpring(rig.a, sway(b.t, 3, 0.012, 5), 30, 3.4, b.dt);
    stepSpring(rig.b, 0, 260, 16, b.dt);
  },
  pose(p, s, _rig, b) {
    const t = cycle(b.t, COMBO_S) * COMBO_S;
    const e = s.e.x;
    const lead = punch(t, 0) * e;
    const cross = punch(t, 1) * e;
    p.facing = "right";
    p.armStretch = 1.7;
    p.legStretch = 1.5;
    p.x += (lead * 1.2 + cross * 2.6) * (lead + cross > 0 ? 1 : 0.4);
    // On the balls of the feet, dropping into the punches.
    const bounce = b.still ? 0 : Math.abs(Math.sin(b.t * 5.2)) * 1.1 * e;
    p.crouch = 1.4 + Math.max(0, lead, cross) * 0.9;
    p.lift = bounce;
    p.turn = 0.04 + cross * 0.09 + lead * 0.03;
    p.hands = true;
    p.handsOnBody = true;
    // Guard up; the fist goes straight out from the shoulder.
    p.lx = lerp(8, 14.5, lead);
    p.ly = lerp(-4.4, -3.4, lead) + p.crouch;
    p.rx = lerp(5.4, 14.5, cross);
    p.ry = lerp(-2.8, -4, cross) + p.crouch;
    // Lead foot forward; the back heel comes round with the cross.
    plant(p, 5.4, -5.2 + cross * 1.6, SOLE - bounce * 0.6, SOLE - cross * 0.8);
  },
  base(ctx, o, rig) {
    const px = o.x + o.w / 2;
    const py = o.y - 4;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rig.a.x);
    ctx.strokeStyle = "#8d959c";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      ctx.moveTo(0.9, 3 + i * 3.4);
      ctx.ellipse(0, 3 + i * 3.4, 0.9, 1.9, 0, 0, TAU);
    }
    ctx.stroke();
    // A hit dents and wobbles it for a moment.
    const dent = clamp01(rig.b.x * 1.2) * 0.12;
    const w = o.w * (1 - dent);
    const x = -w / 2 + dent * 8;
    ctx.fillStyle = "#a0161f";
    ctx.beginPath();
    ctx.roundRect(x, 20, w, BAG_LEN, w / 2.6);
    ctx.fill();
    ctx.fillStyle = "#c81e2c";
    ctx.beginPath();
    ctx.roundRect(x + 2, 21, w - 7, BAG_LEN - 2, w / 2.8);
    ctx.fill();
    ctx.fillStyle = "#1b1b1f";
    ctx.fillRect(x, 29, w, 3);
    ctx.fillRect(x, 68, w, 3);
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.beginPath();
    ctx.roundRect(x + 5, 35, 3.4, 28, 1.7);
    ctx.fill();
    ctx.restore();
  },
};

// ---------------------------------------------------------------------------------------------
// The mat
// ---------------------------------------------------------------------------------------------

/** hands (l, r), soles (l, r), crouch, turn. */
type Asana = readonly [number, number, number, number, number, number, number, number, number, number];
const PALMS: Asana = [-1.5, 1.6, 1.5, 1.6, -3.8, SOLE, 3.8, SOLE, 0, 0];
const SKY: Asana = [-15.5, -18.5, 15.5, -18.5, -3.8, SOLE, 3.8, SOLE, 0, 0];
const WARRIOR: Asana = [-18.5, -3.2, 18.5, -3.2, -12, SOLE + 0.4, 8.5, SOLE, 3.2, 0];
const TRIANGLE: Asana = [-13, 7.5, 16.5, -17, -11, SOLE, 10, SOLE, 2.2, -0.26];
const TRIANGLE_R: Asana = [-16.5, -17, 13, 7.5, -10, SOLE, 11, SOLE, 2.2, 0.26];
const TREE: Asana = [-1.5, 1.2, 1.5, 1.2, 1.4, SOLE - 6.2, 1.8, SOLE, 0, 0];
const FLOW: readonly Asana[] = [PALMS, SKY, WARRIOR, SKY, TRIANGLE, TRIANGLE_R, SKY, PALMS, TREE];
const HOLD_S = 3.4;
const MOVE_S = 1.3;
const asana = new Float32Array(10);
const yoga: Station = {
  spots: (o) => at(o.x + o.w / 2, o.y + 48),
  pose(p, s, _rig, b) {
    const beat = b.t / HOLD_S;
    const i = Math.floor(beat);
    const n = FLOW.length;
    const from = FLOW[(((i - 1) % n) + n) % n]!;
    const to = FLOW[((i % n) + n) % n]!;
    const k = b.still ? 1 : smoothstep(((beat - i) * HOLD_S) / MOVE_S);
    for (let j = 0; j < 10; j++) asana[j] = lerp(from[j]!, to[j]!, k);
    // Held still, they breathe; on one leg they find their balance.
    const breath = b.still ? 0 : Math.sin(b.t * 1.7) * 0.5;
    const oneLeg = (to === TREE ? k : 0) + (from === TREE ? 1 - k : 0);
    p.facing = "down";
    p.armStretch = 1.8;
    p.legStretch = 1.9;
    p.hands = true;
    p.handsOnBody = true;
    p.lx = asana[0]!;
    p.ly = asana[1]! + breath * 0.6 + asana[8]!;
    p.rx = asana[2]!;
    p.ry = asana[3]! + breath * 0.6 + asana[8]!;
    plant(p, asana[4]!, asana[6]!, asana[5]!, asana[7]!);
    p.crouch = asana[8]!;
    p.turn = asana[9]! + (b.still ? 0 : sway(b.t, 5, 0.045, 2.3) * oneLeg);
    p.lift = Math.max(0, breath) * 0.5;
    void s;
  },
};

// ---------------------------------------------------------------------------------------------

const STATIONS: Record<string, Station> = {
  treadmill,
  bike,
  crosstrainer,
  rower,
  benchpress,
  squat,
  pullup,
  punchbag,
  kettlebell,
  dumbbells,
  yoga,
};
const VERBS: Record<string, string> = {
  treadmill: "Run on the treadmill",
  bike: "Ride the bike",
  crosstrainer: "Use the cross-trainer",
  rower: "Row a few strokes",
  benchpress: "Do a few bench presses",
  squat: "Do some squats",
  pullup: "Do pull-ups",
  punchbag: "Punch the bag",
  kettlebell: "Swing a kettlebell",
  dumbbells: "Curl the dumbbells",
  yoga: "Do some yoga",
};

export function gymHandlers(): Record<string, ObjectHandler> {
  return Object.fromEntries(
    Object.entries(VERBS).map(([bind, verb]) => [`exercise:${bind}`, { verb: () => verb, draw: drawStationBase }]),
  );
}

/** Plugs the gym's handlers in through `register` (no run-time import of the registry). */
export function registerGymHandlers(register: typeof registerObjectHandler): () => void {
  for (const [bind, station] of Object.entries(STATIONS)) registerStation(`exercise:${bind}`, station);
  const offs = Object.entries(gymHandlers()).map(([key, handler]) =>
    register(key as Parameters<typeof registerObjectHandler>[0], handler),
  );
  return () => offs.forEach((off) => off());
}
