/**
 * Small, physically inspired motion helpers for the lobby's props: springs, critically damped
 * smoothing, spinning things with inertia and friction, pendulums, drifting blobs, settling flakes,
 * flutter, sway and sweeps. Everything is pure maths over plain numbers: no canvas, no clock of its
 * own, deterministic for the same input. The stateful helpers mutate a small state object the
 * caller keeps (one per prop), and the per-particle ones write into an `out` the caller owns, so a
 * frame allocates nothing.
 *
 * Time is in seconds unless a name says otherwise. `dt` is capped at 0.1 s so a tab coming back
 * from the background does not fling a spring across the room.
 */

const TAU = Math.PI * 2;
const MAX_DT = 0.1;

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const clamp01 = (v: number): number => clamp(v, 0, 1);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const safeDt = (dt: number): number => clamp(Number.isFinite(dt) ? dt : 0, 0, MAX_DT);

// ---------------------------------------------------------------------------------------------
// Easing (0..1 in, 0..1 out)
// ---------------------------------------------------------------------------------------------

export const smoothstep = (t: number): number => {
  const k = clamp01(t);
  return k * k * (3 - 2 * k);
};
export const easeOutCubic = (t: number): number => 1 - (1 - clamp01(t)) ** 3;
export const easeInCubic = (t: number): number => clamp01(t) ** 3;
export const easeInOutCubic = (t: number): number => {
  const k = clamp01(t);
  return k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
};
export const easeInOutSine = (t: number): number => -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;
/** Overshoots a little past 1 and settles back: a flag popping up, a key springing back. */
export const easeOutBack = (t: number, overshoot = 1.70158): number => {
  const k = clamp01(t) - 1;
  return 1 + (overshoot + 1) * k * k * k + overshoot * k * k;
};

/** 0 → 1 → 0 over one period, eased at both ends (a camera that sweeps and dwells). */
export function pingPong(t: number): number {
  const k = t - Math.floor(t);
  return easeInOutSine(k < 0.5 ? k * 2 : 2 - k * 2);
}

// ---------------------------------------------------------------------------------------------
// Noise
// ---------------------------------------------------------------------------------------------

/** A stable 0..1 value per integer (and seed). */
export function hash1(n: number, seed = 0): number {
  const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Smooth 1-D value noise in -1..1: neighbours blended with a smoothstep. */
export function noise1(x: number, seed = 0): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const a = hash1(i, seed);
  const b = hash1(i + 1, seed);
  return (a + (b - a) * u) * 2 - 1;
}

/** Two octaves of noise: a slow drift with a quicker shiver on it, -1..1. */
export const fbm1 = (x: number, seed = 0): number => noise1(x, seed) * 0.67 + noise1(x * 2.7 + 13.1, seed + 7) * 0.33;

/** Paper or cloth in a draught: 0..1 lift that grows with `strength` and never repeats. */
export const flutter = (t: number, seed: number, strength: number): number =>
  clamp01(strength) * (0.55 + 0.45 * fbm1(t * (2 + strength * 6), seed));

/** A cord, chain or hanging sign swaying a little around rest, in radians. */
export const sway = (t: number, seed: number, amplitude: number, period = 3): number =>
  amplitude * (Math.sin((t * TAU) / period + seed * 2.1) * 0.7 + noise1(t / period + seed, seed) * 0.3);

/** A breathing light, 0..1, never fully dark: LEDs on standby. */
export const breathe = (t: number, period = 3, seed = 0): number =>
  0.5 - 0.5 * Math.cos(((t + seed * 0.37 * period) * TAU) / period);

/** A camera or radar sweeping between -range and +range, dwelling a moment at each end. */
export const sweep = (t: number, period: number, range: number, seed = 0): number =>
  (pingPong(t / period + seed) * 2 - 1) * range;

// ---------------------------------------------------------------------------------------------
// Springs and smoothing (stateful: the caller keeps the state)
// ---------------------------------------------------------------------------------------------

export type Spring = { x: number; v: number };
export const spring = (x = 0): Spring => ({ x, v: 0 });

/**
 * A damped spring pulled toward `target`: `stiffness` (1/s²) and `damping` (1/s). The damping
 * ratio is damping / (2·√stiffness): below 1 it overshoots and wobbles, 1 settles fastest without
 * overshoot. Semi-implicit Euler in steps of at most 1/120 s, so it is stable at 30 or 144 fps.
 */
export function stepSpring(s: Spring, target: number, stiffness: number, damping: number, dt: number): Spring {
  let left = safeDt(dt);
  while (left > 1e-6) {
    const h = left < 1 / 120 ? left : 1 / 120;
    s.v += (-stiffness * (s.x - target) - damping * s.v) * h;
    s.x += s.v * h;
    left -= h;
  }
  return s;
}

/**
 * Critically damped smoothing toward `target`: reaches it in about `smoothTime` seconds without
 * overshoot, carrying its velocity across target changes (a closed form, exact at any frame rate).
 */
export function smoothDamp(s: Spring, target: number, smoothTime: number, dt: number): Spring {
  const step = safeDt(dt);
  const omega = 2 / Math.max(1e-4, smoothTime);
  const x = omega * step;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = s.x - target;
  const temp = (s.v + omega * change) * step;
  s.v = (s.v - omega * temp) * decay;
  s.x = target + (change + temp) * decay;
  return s;
}

/** Exponential approach: covers `1 - e^(-dt/tau)` of the gap each step. */
export const approach = (current: number, target: number, tau: number, dt: number): number =>
  target + (current - target) * Math.exp(-safeDt(dt) / Math.max(1e-4, tau));

// ---------------------------------------------------------------------------------------------
// Spinning things: fans, spinners, globes, wheels
// ---------------------------------------------------------------------------------------------

export type Spin = { angle: number; speed: number };
export const spinState = (): Spin => ({ angle: 0, speed: 0 });

/**
 * A motor-driven rotor with inertia. Powered, it spins up toward `maxSpeed` (rad/s) with time
 * constant `tauUp`; unpowered it coasts down under air drag (`drag`, 1/s, proportional to speed)
 * and bearing friction (`friction`, rad/s², constant) until it stops. The angle integrates the
 * average speed over the step.
 */
export function stepSpin(
  s: Spin,
  powered: boolean,
  maxSpeed: number,
  tauUp: number,
  drag: number,
  friction: number,
  dt: number,
): Spin {
  const step = safeDt(dt);
  const before = s.speed;
  if (powered) s.speed = maxSpeed + (s.speed - maxSpeed) * Math.exp(-step / Math.max(1e-4, tauUp));
  else s.speed = coastSpeed(s.speed, step, drag, friction);
  s.angle = (s.angle + ((before + s.speed) / 2) * step) % TAU;
  return s;
}

/** Speed after coasting `t` seconds from `w0` under drag and friction (never below 0). */
export function coastSpeed(w0: number, t: number, drag: number, friction: number): number {
  if (w0 <= 0) return 0;
  if (drag <= 1e-9) return Math.max(0, w0 - friction * t);
  const c = friction / drag;
  const w = (w0 + c) * Math.exp(-drag * t) - c;
  return w > 0 ? w : 0;
}

/** When a coast from `w0` stops, in seconds (Infinity without friction). */
export function coastStopsAt(w0: number, drag: number, friction: number): number {
  if (w0 <= 0) return 0;
  if (friction <= 1e-9) return Infinity;
  if (drag <= 1e-9) return w0 / friction;
  const c = friction / drag;
  return Math.log((w0 + c) / c) / drag;
}

/**
 * A flick and a coast, in closed form: where a fidget spinner flicked to `w0` rad/s points after
 * `t` seconds, and how fast it still turns. Writes into `out`.
 */
export function coast(out: Spin, t: number, w0: number, drag: number, friction: number): Spin {
  const stop = coastStopsAt(w0, drag, friction);
  const k = clamp(t, 0, stop);
  if (drag <= 1e-9) out.angle = w0 * k - 0.5 * friction * k * k;
  else {
    const c = friction / drag;
    out.angle = ((w0 + c) / drag) * (1 - Math.exp(-drag * k)) - c * k;
  }
  out.speed = coastSpeed(w0, k, drag, friction);
  return out;
}

/**
 * How many ghost copies a rotor needs to look blurred at `speed` (rad/s) over one frame of `dt`
 * seconds with `blades` blades, 1 when slow. The copies spread across the angle swept in a frame.
 */
export function blurSteps(speed: number, dt: number, blades: number, maxSteps = 5): number {
  const swept = Math.abs(speed) * clamp(dt, 1 / 144, 1 / 20);
  const gap = TAU / Math.max(1, blades);
  return clamp(Math.ceil((swept / gap) * maxSteps * 1.5), 1, maxSteps);
}

// ---------------------------------------------------------------------------------------------
// Pendulums
// ---------------------------------------------------------------------------------------------

/** A damped pendulum let go at `a0` radians: a0·e^(-t/decay)·cos(2πt/period). */
export const pendulum = (t: number, a0: number, period: number, decay: number): number =>
  a0 * Math.exp(-Math.max(0, t) / decay) * Math.cos((TAU * t) / period);

/** Period of a simple pendulum of length `length` (metres) under gravity, in seconds. */
export const pendulumPeriod = (length: number, g = 9.81): number => TAU * Math.sqrt(length / g);

/**
 * A Newton's cradle `t` seconds after the first ball was pulled to `a0` radians and let go. Writes
 * each ball's angle into `out` (left to right, negative swings left). The end balls take turns:
 * one swings out for half a period while the rest stay put, and each collision passes on nearly all
 * of the energy. What is lost goes into the whole row swaying together a little, as real cradles
 * do, and the motion dies away over `decay` seconds. Energy never grows: every angle stays within
 * a0·e^(-t/decay). Before 0 everything hangs still.
 */
export function cradle(out: Float32Array | number[], t: number, a0: number, period: number, decay: number): void {
  const n = out.length;
  for (let i = 0; i < n; i++) out[i] = 0;
  if (t <= 0 || n === 0) return;
  // The first quarter period is the pulled ball falling back from a0 to the row.
  const fall = period / 4;
  const amp = a0 * Math.exp(-t / decay);
  if (t < fall) {
    out[0] = -a0 * Math.cos(((t / fall) * Math.PI) / 2) * Math.exp(-t / decay);
    return;
  }
  const after = t - fall;
  const half = period / 2;
  const swing = Math.floor(after / half);
  const k = (after - swing * half) / half;
  // The share of energy lost to the row swaying as one: grows from nothing, never all of it.
  const leak = 0.35 * (1 - Math.exp(-t / (decay * 0.45)));
  const ends = amp * (1 - leak);
  const lift = Math.sin(k * Math.PI);
  if (swing % 2 === 0) out[n - 1] = ends * lift;
  else out[0] = -ends * lift;
  // The whole row drifts together, out of phase with the end swings.
  const row = amp * leak * Math.sin((TAU * after) / period);
  for (let i = 0; i < n; i++) {
    const total = out[i]! + row;
    // Balls touch: a swinging end ball never passes back through its neighbour.
    out[i] = clamp(total, -amp, amp);
  }
}

// ---------------------------------------------------------------------------------------------
// Particles in a jar: lava blobs and snow-globe flakes
// ---------------------------------------------------------------------------------------------

export type Blob = { x: number; y: number; r: number };

/**
 * Lava-lamp blob `i` of a lamp at time `t`: x and y in 0..1 of the glass (y 0 is the top), radius
 * as a share of the glass width. Warmed at the bottom it rises, cools near the top and sinks again;
 * each blob runs its own slow, uneven cycle (rising slower than falling) and stretches as it
 * moves. Writes into `out`.
 */
export function lavaBlob(out: Blob, i: number, t: number, seed = 0): Blob {
  const period = 14 + hash1(i, seed + 3) * 10;
  const phase = t / period + hash1(i, seed + 5) + noise1(t / 9 + i * 3.1, seed + i) * 0.08;
  const k = phase - Math.floor(phase);
  // Rise for 62% of the cycle, fall for the rest; eased at both turns.
  const rise = 0.62;
  const h = k < rise ? easeInOutSine(k / rise) : 1 - easeInOutSine((k - rise) / (1 - rise));
  out.y = 0.9 - h * 0.78;
  out.x = 0.5 + noise1(t / 6 + i * 2.3, seed + 11) * 0.18;
  // Bigger blobs near the bottom pool, smaller ones near the cool top.
  out.r = (0.2 + hash1(i, seed + 9) * 0.12) * (1 - h * 0.25);
  return out;
}

export type Flake = { x: number; y: number; settled: number };

/**
 * Snow-globe flake `i` `t` seconds after a shake: thrown up and swirling, then drifting down under
 * drag and settling on the floor of the globe. x and y are 0..1 of the globe (y 0 the top);
 * `settled` is 1 once it lies on the floor. Writes into `out`.
 */
export function snowFlake(out: Flake, i: number, t: number, seed = 0): Flake {
  const restX = 0.15 + hash1(i, seed + 1) * 0.7;
  const restY = 0.88 - hash1(i, seed + 2) * 0.06;
  if (t <= 0) {
    out.x = restX;
    out.y = restY;
    out.settled = 1;
    return out;
  }
  // The shake throws it to a random height; drag lets it sink at its own rate.
  const startY = 0.1 + hash1(i, seed + 3) * 0.45;
  const sink = 1.4 + hash1(i, seed + 4) * 2.2;
  const fall = 1 - Math.exp(-t / sink);
  out.y = startY + (restY - startY) * fall;
  // The swirl dies away as the water calms.
  const swirl = Math.exp(-t / 1.6) * 0.3 + 0.04 * (1 - fall);
  out.x = clamp(restX + Math.sin(t * (2.2 + hash1(i, seed + 6) * 1.5) + i * 1.7) * swirl, 0.08, 0.92);
  out.settled = clamp01((fall - 0.9) / 0.09);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Gliding paper
// ---------------------------------------------------------------------------------------------

export type Glide = { along: number; height: number; pitch: number; roll: number };

/**
 * A paper plane at `k` (0..1) of its flight: `along` the share of the ground distance covered
 * (fast at launch, slowing as drag bleeds speed), `height` above the floor in units of the launch
 * height (lift trades with sink in a gentle phugoid bob, touching down at 1), `pitch` the nose angle
 * and `roll` a small bank from the seeded drift. Writes into `out`.
 */
export function glide(out: Glide, k: number, seed = 0, drag = 1.6): Glide {
  const t = clamp01(k);
  out.along = (1 - Math.exp(-drag * t)) / (1 - Math.exp(-drag));
  // Sink steadily, with a lift bob that fades out: up a little after launch, then a soft flare.
  const bob = Math.sin(t * Math.PI * 2.2) * 0.22 * (1 - t);
  out.height = clamp((1 - t) * (1 - t * 0.35) + bob * (1 - t) + Math.sin(t * Math.PI) * 0.18, 0, 2);
  out.pitch = Math.cos(t * Math.PI * 2.2) * 0.25 * (1 - t) - 0.08;
  out.roll = sway(t * 3, seed, 0.35, 1.4) * (1 - t * 0.6);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Characters: two-bone IK, a pose crossfade and a walk cycle that keeps its phase
// ---------------------------------------------------------------------------------------------

/** Where a two-bone limb ends up: the elbow (or knee), the hand (or foot) and how far it reached. */
export type Limb = { ex: number; ey: number; hx: number; hy: number; reach: number };
export const limb = (): Limb => ({ ex: 0, ey: 0, hx: 0, hy: 0, reach: 0 });

/**
 * A two-bone limb from the root (sx, sy) toward (tx, ty) with bones `upper` and `lower` long. The
 * middle joint bends toward the side of `bendX, bendY` (an elbow out, a knee forward). A target out
 * of reach is reached by stretching the bones up to `stretch` times their length (a cartoon arm),
 * then the hand stops short on the line to it; a target too close folds the limb as far as it goes.
 * `reach` is the distance to the target over the limb's rest length. Writes into `out`.
 */
export function twoBoneIK(
  out: Limb,
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  upper: number,
  lower: number,
  bendX: number,
  bendY: number,
  stretch = 1,
): Limb {
  let dx = tx - sx;
  let dy = ty - sy;
  let dist = Math.sqrt(dx * dx + dy * dy);
  const rest = upper + lower;
  out.reach = rest > 0 ? dist / rest : 0;
  if (dist < 1e-6) {
    // On the root: hang the limb along the bend side.
    const b = Math.sqrt(bendX * bendX + bendY * bendY) || 1;
    dx = bendX / b;
    dy = bendY / b;
    dist = 0;
  } else {
    dx /= dist;
    dy /= dist;
  }
  // Stretch toward a far target, never past `stretch`.
  const k = dist > rest ? Math.min(dist / rest, Math.max(1, stretch)) : 1;
  const a = upper * k;
  const b = lower * k;
  const d = clamp(dist, Math.abs(a - b) + 1e-6, a + b - 1e-6);
  // Law of cosines: how far along the line the joint's foot is, and how far off the line it bends.
  const along = (a * a - b * b + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, a * a - along * along));
  // The perpendicular on the bend side.
  let px = -dy;
  let py = dx;
  if (px * bendX + py * bendY < 0) {
    px = -px;
    py = -py;
  }
  out.ex = sx + dx * along + px * off;
  out.ey = sy + dy * along + py * off;
  out.hx = sx + dx * d;
  out.hy = sy + dy * d;
  return out;
}

/**
 * A crossfade between poses, each a short list of numbers. Feed it the target pose every frame;
 * when its id changes, what was shown that frame becomes the start of a blend to the new pose over
 * `durMs`, eased in and out. A change mid-blend starts from wherever the blend had got to, so the
 * output never jumps: on the frame of a switch it equals the previous frame's output.
 */
export type PoseBlend = {
  id: string | number | null;
  from: Float32Array;
  out: Float32Array;
  start: number;
  dur: number;
};

export const poseBlend = (size: number): PoseBlend => ({
  id: null,
  from: new Float32Array(size),
  out: new Float32Array(size),
  start: 0,
  dur: 0,
});

/** Blends toward `target` (pose `id`) at `now` ms; returns `b.out`. `durMs` 0 (reduced motion) snaps. */
export function blendPose(
  b: PoseBlend,
  id: string | number,
  target: ArrayLike<number>,
  now: number,
  durMs: number,
): Float32Array {
  const n = b.out.length;
  if (b.id === null) {
    b.id = id;
    for (let i = 0; i < n; i++) b.out[i] = target[i] ?? 0;
    b.dur = 0;
    return b.out;
  }
  if (id !== b.id) {
    b.id = id;
    b.from.set(b.out);
    b.start = now;
    b.dur = Math.max(0, durMs);
  }
  const k = b.dur > 0 ? easeInOutSine((now - b.start) / b.dur) : 1;
  for (let i = 0; i < n; i++) b.out[i] = lerp(b.from[i]!, target[i] ?? 0, k);
  return b.out;
}

/**
 * A walk cycle that keeps its phase: the phase (radians) only ever moves forward, at a cadence
 * that follows the speed, so starting and stopping never resets the legs. `amount` (0..1) fades the
 * stride in and out; stopping lets the cycle run on to the next moment both feet are together
 * (phase a multiple of π), so the feet plant instead of snapping back.
 */
export type Gait = { phase: number; amount: Spring };
export const gait = (phase = 0): Gait => ({ phase, amount: spring(0) });

/** The slowest and quickest stride, radians per second (a stroll to a hurry). */
export const GAIT_MIN = 7;
export const GAIT_MAX = 16;

export function stepGait(g: Gait, speed: number, moving: boolean, dt: number, unitsPerRadian = 26): Gait {
  const step = safeDt(dt);
  const cadence = clamp(Math.abs(speed) / Math.max(1e-3, unitsPerRadian), GAIT_MIN, GAIT_MAX);
  smoothDamp(g.amount, moving ? 1 : 0, moving ? 0.06 : 0.09, step);
  if (g.amount.x < 1e-3 && !moving) {
    g.amount.x = 0;
    g.amount.v = 0;
  }
  if (moving) g.phase += cadence * step;
  else {
    // Run on to the next footfall and hold there.
    const rest = Math.ceil(g.phase / Math.PI - 1e-9) * Math.PI;
    g.phase = Math.min(rest, g.phase + cadence * step);
  }
  // Keep the number small without a jump in sin/cos (whole turns only).
  if (g.phase > 1e4) g.phase -= Math.floor(g.phase / TAU) * TAU;
  return g;
}

// ---------------------------------------------------------------------------------------------
// Motion settings
// ---------------------------------------------------------------------------------------------

/** The clock decorative motion runs on: frozen at 0 under reduced motion, else seconds. */
export const motionClock = (nowMs: number, reduced: boolean): number => (reduced ? 0 : nowMs / 1000);
