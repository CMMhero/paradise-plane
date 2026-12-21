import type { LobbyFacing, RoomObject } from "@plaza/contracts";
import { HAND_REST_X, HAND_REST_Y, PEDAL_R, PEDAL_Y, SHOULDER_X, SHOULDER_Y } from "./figure-draw";
import type { HandTargets } from "./figure-anim";
import { spinState, stepSpin, type Spin } from "./procedural";
import { playFrame } from "./world-play";
import type { ObjectHandler, registerObjectHandler } from "./world-objects";

/**
 * The gym's machines (v2.35): what E says on each, what moves on the machine while someone uses it,
 * and the body motion of the person using it (`gymMotion`, read by world-fx.ts's `activityMotion`).
 * The punching bag's swing and the treadmill's belt keep their art in world-gadgets.ts.
 *
 * Body and machine run off one clock: every rep, stroke and pedal turn is a pure function of the
 * time (`now`, ms), so a bar is always where the hands are and the pedals where the feet are, and a
 * hold that chains one use into the next never restarts a rep. The person's hands, feet and crouch
 * are targets in figure space (feet at the origin) that the figure reaches with two-bone IK; the
 * machine is drawn at the same points, placed on the machine's stand spot. Reps ease in and out
 * (cosine), nothing is stepped, and the animation layer (figure-anim.ts) blends the pose in and out
 * when a set starts and ends.
 */

const TAU = Math.PI * 2;

/** How someone on a machine moves: the body's lift and turn, and optionally hands, crouch and feet. */
export type GymMotion = {
  lift: number;
  turn: number;
  /** The way they face on this machine (the treadmill's console, the bag), or none to keep theirs. */
  facing?: LobbyFacing;
  hands?: HandTargets;
  crouch?: number;
  /** Feet on pedals: the crank's phase, radians. */
  pedal?: number;
  /** Running in place: the stride's cadence, radians per second. */
  run?: number;
};

/** Pedal cadence on the bike (rad/s, about 86 rpm) and on the cross-trainer. */
const BIKE_RATE = 9;
const CROSS_RATE = 7;
/** Running on the treadmill: the stride's cadence (rad/s); about five steps a second. */
export const TREADMILL_CADENCE = 15.5;
const PRESS_MS = 1800;
const SQUAT_MS = 2000;
const ROW_MS = 1600;
const BELL_MS = 1800;
const PULLUP_MS = 2600;

/** 0 at the bottom of a rep, 1 at the top, eased at both turns (a cosine), starting at the bottom. */
const rep = (now: number, period: number): number => (1 - Math.cos((now / period) * TAU)) / 2;

const both = (x: number, y: number): HandTargets => ({ lx: -x, ly: y, rx: x, ry: y });

/**
 * The body motion of someone on a machine, `bind` being its kind, at `now` ms. Null for anything
 * else (world-fx.ts falls back to its own table).
 */
export function gymMotion(bind: string | undefined, now: number): GymMotion | null {
  switch (bind) {
    case "bike": {
      const a = (now / 1000) * BIKE_RATE;
      // Out of the saddle: a small rock from side to side with each pedal stroke.
      return {
        lift: Math.abs(Math.sin(a)) * 0.8,
        turn: Math.sin(a) * 0.035,
        facing: "up",
        pedal: a,
        hands: both(SHOULDER_X + 0.6, SHOULDER_Y + 4.2),
      };
    }
    case "crosstrainer": {
      const a = (now / 1000) * CROSS_RATE;
      const s = Math.sin(a);
      // The handles push and pull against the feet.
      return {
        lift: Math.abs(s) * 1.2,
        turn: s * 0.04,
        facing: "up",
        pedal: a,
        hands: {
          lx: -(SHOULDER_X + 1),
          ly: SHOULDER_Y + 2.5 + s * 2.4,
          rx: SHOULDER_X + 1,
          ry: SHOULDER_Y + 2.5 - s * 2.4,
        },
      };
    }
    case "rower": {
      // Catch (crouched, arms out) to finish (legs straight, handle at the chest).
      const k = rep(now, ROW_MS);
      return {
        lift: 0,
        turn: -k * 0.12,
        facing: "right",
        crouch: (1 - k) * 4.5,
        hands: {
          lx: 9.5 - k * 6.5,
          ly: SHOULDER_Y + 4 + (1 - k) * 2,
          rx: 9.5 - k * 6.5,
          ry: SHOULDER_Y + 4 + (1 - k) * 2,
        },
      };
    }
    case "benchpress": {
      // A standing press: the bar from the shoulders to overhead, the body rising a touch with it.
      const k = rep(now, PRESS_MS);
      return { lift: k * 0.8, turn: 0, hands: both(SHOULDER_X + 2.4, pressY(k)) };
    }
    case "squat": {
      // The bar on the shoulders; the hips drop and the knees bend, feet flat.
      const crouch = rep(now, SQUAT_MS) * 5.5;
      return { lift: 0, turn: 0, crouch, hands: both(SHOULDER_X + 2, SHOULDER_Y - 1 + crouch) };
    }
    case "kettlebell": {
      // A one-arm swing on the right: the bell hangs low, swings up to the chest and drops back.
      const a = Math.sin((now / BELL_MS) * TAU);
      const up = Math.abs(a);
      return {
        lift: Math.max(0, a) * 1.5,
        turn: a * 0.05,
        crouch: (1 - up) * 2.4,
        hands: { lx: -HAND_REST_X, ly: HAND_REST_Y, rx: SHOULDER_X + 2 + a * 2, ry: SHOULDER_Y + 8 - up * 11 },
      };
    }
    case "treadmill":
    case "jog":
      // The stride itself (figure-anim.ts's gait at this cadence) bobs the body; a touch of spring on top.
      return { lift: 0.6, turn: 0, facing: "up", run: TREADMILL_CADENCE };
    case "punchbag": {
      // Jabs left and right, about two a second (world-gadgets.ts kicks the bag on the same beat).
      const a = (now / 1000) * 2.1 * Math.PI;
      const s = Math.sin(a);
      const jabR = Math.max(0, s) ** 2;
      const jabL = Math.max(0, -s) ** 2;
      return {
        lift: 0,
        turn: s * 0.06,
        facing: "up",
        hands: {
          lx: -(SHOULDER_X - 1.5),
          ly: SHOULDER_Y + 1 - jabL * 8,
          rx: SHOULDER_X - 1.5,
          ry: SHOULDER_Y + 1 - jabR * 8,
        },
      };
    }
    case "pullup": {
      // Hands stay on the bar while the body rises to it and lowers again.
      const lift = rep(now, PULLUP_MS) * 10;
      return { lift, turn: 0, facing: "up", hands: both(SHOULDER_X + 0.5, SHOULDER_Y - 9 + lift) };
    }
    case "yoga": {
      const lift = Math.max(0, Math.sin(now / 900)) * 3;
      return { lift, turn: Math.sin(now / 1400) * 0.3, hands: both(3, SHOULDER_Y - 11) };
    }
    default:
      return null;
  }
}

/** The press's hand height (figure space) at rep `k`: from just above the shoulders to overhead. */
const pressY = (k: number) => SHOULDER_Y - 1.5 - k * 9;

/** How far into a running use the object is (ms since it started), or null when idle. */
function inUse(object: RoomObject, now: number): number | null {
  const frame = playFrame();
  const use = frame?.objects?.get(object.id);
  if (!use || use.until <= now) return null;
  return 8_000 - (use.until - now);
}

const still = () => playFrame()?.reducedMotion ?? false;

/** Flywheels with inertia, one per machine: they spin up when a use starts and coast down after. */
const wheels = new Map<string, { spin: Spin; at: number }>();
function wheel(object: RoomObject, now: number, powered: boolean, speed: number): number {
  let w = wheels.get(object.id);
  if (!w) {
    w = { spin: spinState(), at: now };
    wheels.set(object.id, w);
  }
  const dt = Math.max(0, now - w.at) / 1000;
  w.at = now;
  if (still()) w.spin.speed = 0;
  else stepSpin(w.spin, powered, speed, 0.5, 0.8, 2, dt);
  return w.spin.angle;
}

/** A spinning wheel: spokes turned by `angle`, a coloured rim. */
function spinner(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, angle: number, rim: string) {
  ctx.strokeStyle = rim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = angle + (i * TAU) / 3;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.stroke();
}

const drawBike = (ctx: CanvasRenderingContext2D, o: RoomObject, now: number) => {
  const on = inUse(o, now) !== null;
  // Geared up from the pedals: twice the crank's speed, with inertia either side of a ride.
  spinner(ctx, o.x + o.w * 0.72, o.y + o.h * 0.62, 7, wheel(o, now, on, BIKE_RATE * 2), "#ff7a5c");
  if (!on || still()) return;
  // The cranks under the rider's feet, turning with them.
  const a = (now / 1000) * BIKE_RATE;
  const cx = o.stand.x;
  const cy = o.stand.y + PEDAL_Y;
  ctx.strokeStyle = "#9aa3ab";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    const ay = Math.sin(a + (side < 0 ? Math.PI : 0)) * PEDAL_R;
    ctx.moveTo(cx + side * 4.5, cy);
    ctx.lineTo(cx + side * 4.5, cy + ay);
  }
  ctx.stroke();
};

const drawRower = (ctx: CanvasRenderingContext2D, o: RoomObject, now: number) => {
  const on = inUse(o, now) !== null && !still();
  const stroke = on ? rep(now, ROW_MS) : 0;
  spinner(ctx, o.x + o.w - 14, o.y + o.h / 2, 8, wheel(o, now, on, 9), "#4f9fd6");
  // The seat slides with the stroke and the handle's cord pays out to the hands.
  const seatX = o.x + 18 + stroke * 34;
  ctx.fillStyle = "#1b1f27";
  ctx.beginPath();
  ctx.roundRect(seatX, o.y + o.h / 2 - 7, 20, 10, 4);
  ctx.fill();
  if (on) {
    const m = gymMotion("rower", now)!;
    ctx.strokeStyle = "#9aa3ab";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(o.x + o.w - 28, o.y + o.h / 2);
    ctx.lineTo(o.stand.x + m.hands!.rx, o.stand.y + m.hands!.ry - m.lift);
    ctx.stroke();
  }
};

/** A loaded bar in the hands (press and squat): drawn where `gymMotion` puts the hands. */
const drawBar = (bind: "benchpress" | "squat") => (ctx: CanvasRenderingContext2D, o: RoomObject, now: number) => {
  if (inUse(o, now) === null) return;
  const m = gymMotion(bind, still() ? 0 : now)!;
  const y = o.stand.y + m.hands!.ry - m.lift - 1.5;
  const x = o.stand.x;
  const half = SHOULDER_X + 9;
  ctx.fillStyle = "#d8dde1";
  ctx.fillRect(x - half, y, half * 2, 3);
  ctx.fillStyle = "#1e1f22";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + side * (half - 2), y + 1.5, 2.6, 7, 0, 0, TAU);
    ctx.fill();
  }
};

const drawKettlebell = (ctx: CanvasRenderingContext2D, o: RoomObject, now: number) => {
  if (inUse(o, now) === null) return;
  // The bell hangs from the swinging hand.
  const m = gymMotion("kettlebell", still() ? 0 : now)!;
  const x = o.stand.x + m.hands!.rx;
  const y = o.stand.y + m.hands!.ry - m.lift + 4;
  ctx.fillStyle = "#e9b824";
  ctx.beginPath();
  ctx.arc(x, y, 4.2, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "#8a6a10";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y - 3.4, 1.8, Math.PI, 0);
  ctx.stroke();
};

const drawCross = (ctx: CanvasRenderingContext2D, o: RoomObject, now: number) => {
  if (inUse(o, now) === null) return;
  // The handles run from their pivots at the base up through the hands.
  const m = gymMotion("crosstrainer", still() ? 0 : now)!;
  const h = m.hands!;
  const baseY = o.y + o.h - 30;
  ctx.strokeStyle = "#d8dde1";
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const [hx, hy] of [
    [h.lx, h.ly],
    [h.rx, h.ry],
  ] as const) {
    const x = o.stand.x + hx;
    const y = o.stand.y + hy - m.lift;
    ctx.moveTo(o.stand.x + hx * 0.6, baseY);
    ctx.lineTo(x, y - 3);
  }
  ctx.stroke();
};

export function gymHandlers() {
  return {
    "exercise:bike": { verb: () => "Ride the bike", draw: drawBike },
    "exercise:crosstrainer": { verb: () => "Use the cross-trainer", draw: drawCross },
    "exercise:rower": { verb: () => "Row a few strokes", draw: drawRower },
    "exercise:benchpress": { verb: () => "Do a few bench presses", draw: drawBar("benchpress") },
    "exercise:squat": { verb: () => "Do some squats", draw: drawBar("squat") },
    "exercise:kettlebell": { verb: () => "Swing a kettlebell", draw: drawKettlebell },
  } satisfies Record<string, ObjectHandler>;
}

/** Plugs the gym's handlers in through `register` (no run-time import of the registry). */
export function registerGymHandlers(register: typeof registerObjectHandler): () => void {
  const offs = Object.entries(gymHandlers()).map(([key, handler]) =>
    register(key as Parameters<typeof registerObjectHandler>[0], handler),
  );
  return () => offs.forEach((off) => off());
}
