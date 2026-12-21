import { clamp } from "./procedural";

/**
 * The few easing helpers every moving thing in the lobby shares (pets, companions, NPC paths):
 * frame-rate independent, finite for any input, and tiny. `procedural.ts` has the springs and the
 * stride; this adds what it lacked: a clamped frame time, angles that turn the short way, and a
 * critically damped point that follows a moving target.
 *
 * Time is milliseconds here unless a name says seconds (the callers hold `dtMs`).
 */

const TAU = Math.PI * 2;

/** The longest frame any motion integrates: a tab coming back from the background is not a leap. */
export const MAX_DT_MS = 100;

/** `dtMs` made safe: finite, never negative, never above `MAX_DT_MS`. */
export const clampDt = (dtMs: number): number => (Number.isFinite(dtMs) ? clamp(dtMs, 0, MAX_DT_MS) : 0);

/** Exponential approach, `rate` per second: the same curve at 30 and 144 frames a second. */
export const dampTo = (current: number, target: number, rate: number, dtMs: number): number =>
  target + (current - target) * Math.exp((-Math.max(0, rate) * clampDt(dtMs)) / 1000);

/** The signed way round from `from` to `to`, in (-π, π]: the short way. */
export function angleDiff(from: number, to: number): number {
  const d = (((to - from) % TAU) + TAU + Math.PI) % TAU;
  return d - Math.PI;
}

/** `from` turned toward `to` by the short way, closing `1 - e^(-rate·t)` of the gap. */
export const dampAngle = (from: number, to: number, rate: number, dtMs: number): number =>
  from + angleDiff(from, to) * (1 - Math.exp((-Math.max(0, rate) * clampDt(dtMs)) / 1000));

/** A point that follows a target critically damped: it carries its velocity, so it never kinks. */
export type Follower = { x: number; y: number; vx: number; vy: number };
export const follower = (x = 0, y = 0): Follower => ({ x, y, vx: 0, vy: 0 });

/**
 * Moves `f` toward (tx, ty), arriving in about `smoothTime` seconds without overshoot (the same
 * closed form as `smoothDamp`, in two axes). `maxSpeed` caps the pace, units per second.
 */
export function followTo(f: Follower, tx: number, ty: number, smoothTime: number, dtMs: number, maxSpeed = Infinity) {
  const dt = clampDt(dtMs) / 1000;
  if (dt <= 0) return f;
  const omega = 2 / Math.max(1e-4, smoothTime);
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  let cx = f.x - tx;
  let cy = f.y - ty;
  const limit = maxSpeed * smoothTime;
  const len = Math.hypot(cx, cy);
  let ox = tx;
  let oy = ty;
  if (len > limit) {
    // Clamp the pull, keep the remainder as the target offset: the pace tops out at `maxSpeed`.
    cx = (cx / len) * limit;
    cy = (cy / len) * limit;
    ox = f.x - cx;
    oy = f.y - cy;
  }
  const tmpX = (f.vx + omega * cx) * dt;
  const tmpY = (f.vy + omega * cy) * dt;
  f.vx = (f.vx - omega * tmpX) * decay;
  f.vy = (f.vy - omega * tmpY) * decay;
  f.x = ox + (cx + tmpX) * decay;
  f.y = oy + (cy + tmpY) * decay;
  return f;
}

/** The follower's speed, units per second. */
export const speedOf = (f: Follower): number => Math.hypot(f.vx, f.vy);

/**
 * A walk cycle tied to the ground covered: the phase (radians) advances `distance / stride` of a
 * full turn, so feet never slide whatever the speed or frame rate. Returns the new phase.
 */
export const gaitPhase = (phase: number, distance: number, strideLength: number): number => {
  const next = phase + (Math.max(0, distance) / Math.max(1e-3, strideLength)) * TAU;
  return next > 1e4 ? next % TAU : next;
};

/** A turn that does not flicker: the facing only changes when the move is longer than `min`. */
export const moveHeading = (dx: number, dy: number, current: number, min = 0.35): number =>
  dx * dx + dy * dy < min * min ? current : Math.atan2(dy, dx);
