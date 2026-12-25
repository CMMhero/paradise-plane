import type { LobbyFacing } from "@plaza/contracts";
import { FEET_Y, headY, type FigureMood, type FigurePose } from "./figure-draw";
import { heldHands } from "./item-rig";
import { clamp, clamp01, easeInOutSine, lerp, smoothstep } from "./procedural";

/**
 * The body an act moves (act.ts). An act says each frame where the hands, the head and the trunk should
 * be; this turns those wishes into motion. Every channel is a damped spring: a hand arrives with a little
 * follow-through, a trunk leans with weight, and whatever changes or stops half way (walking off, a
 * second act, someone else's turn) goes on from where the body is, never from where it should have been.
 *
 * Acts write in front-on body units: feet at the origin, x to the right as we see it, the mouth and the
 * eyes by name. The same lines serve all four directions: side on, x becomes "forward". Points in the room
 * (a button, a bin) go through `at`, points on the body through `hand`.
 *
 * The working hand is `main`: the right one as we see it, or the other when that one holds something.
 */

export type Ctx = CanvasRenderingContext2D;
export type Point = { x: number; y: number };
export type Slot = 0 | 1;

// Channels: each hand's place and how far the arm has left its rest, then head and trunk.
const X0 = 0;
const Y0 = 1;
const K0 = 2;
const X1 = 3;
const Y1 = 4;
const K1 = 5;
const LOOK_X = 6;
const LOOK_Y = 7;
const TILT = 8;
const CROUCH = 9;
const LIFT = 10;
const TURN = 11;
const LEAN = 12;
const MASK = 13;
const HEAD = 14;
const N = 15;

/** Three feels: a hand (quick, a touch of overshoot), the head (softer), the trunk (heavy). */
type Feel = { w: number; z: number; dt: number; e: number; c: number; s: number; d: number };
const feel = (w: number, z: number): Feel => ({ w, z, dt: -1, e: 1, c: 1, s: 0, d: w * Math.sqrt(1 - z * z) });
const HAND = feel(27, 0.8);
const SOFT = feel(17, 0.86);
const HEAVY = feel(13, 0.8);
const FEEL: readonly Feel[] = [
  HAND, HAND, SOFT, HAND, HAND, SOFT, SOFT, SOFT, SOFT, HEAVY, HAND, HEAVY, HEAVY, SOFT, SOFT,
]; // prettier-ignore
/** The exact step of a damped spring over `dt`, the same at 20 and 120 frames a second; worked out once per frame time. */
function tune(f: Feel, dt: number) {
  if (f.dt === dt) return;
  f.dt = dt;
  f.e = Math.exp(-f.z * f.w * dt);
  f.c = Math.cos(f.d * dt);
  f.s = Math.sin(f.d * dt);
}

/** The mouth and the eyes from the head's centre, front on. */
const MOUTH_Y = 6.2;
const EYES_Y = 0.4;
/** A hand this near the head goes in front of it. */
const OVER_Y = 5;

export class Body {
  readonly x = new Float64Array(N);
  readonly v = new Float64Array(N);
  readonly goal = new Float64Array(N);
  /** Where the hands were just drawn (figure space), for what they hold. */
  readonly L: Point = { x: 0, y: 0 };
  readonly R: Point = { x: 0, y: 0 };
  toe: -1 | 0 | 1 = 0;
  /** We see their back: what they hold in front is behind them. */
  back = false;
  seated = false;
  walking = false;
  reduced = false;
  lite = false;
  /** The ground point in the room, this frame. */
  px = 0;
  py = 0;
  main: Slot = 1;
  mood: FigureMood | null = null;
  /** Eyes shut for a moment. */
  shut = false;
  /** Which way the head turns, with `HEAD` for how far. */
  headTo: LobbyFacing | null = null;
  /** Which way the whole figure faces while the act lasts; null leaves it. */
  face: LobbyFacing | null = null;
  now = 0;
  seen = 0;
  live = false;
  /** A hand is out at something in the room: seen from behind it is past them, drawn over. */
  far = false;
  private bob = 0;

  /** Starts a frame: every wish back to rest. */
  begin(f: {
    x: number;
    y: number;
    facing: LobbyFacing;
    seated: boolean;
    walking: boolean;
    now: number;
    reduced: boolean;
    lite: boolean;
    pose: FigurePose | null;
  }) {
    this.goal.fill(0);
    // A hand going home keeps its last place: the arm's own weight takes it down.
    this.goal[X0] = this.x[X0]!;
    this.goal[Y0] = this.x[Y0]!;
    this.goal[X1] = this.x[X1]!;
    this.goal[Y1] = this.x[Y1]!;
    this.toe = f.facing === "left" ? -1 : f.facing === "right" ? 1 : 0;
    this.back = f.facing === "up";
    this.seated = f.seated;
    this.walking = f.walking;
    this.reduced = f.reduced;
    this.lite = f.lite;
    this.px = f.x;
    this.py = f.y;
    this.now = f.now;
    this.mood = null;
    this.shut = false;
    this.face = null;
    this.far = false;
    this.bob = f.pose && f.pose.stride > 0.001 ? Math.abs(Math.sin(f.pose.phase) * f.pose.stride) * 1.5 : 0;
  }

  // -------------------------------------------------------------------------------------------
  // What an act says

  /** The head's centre, body units. */
  get headY(): number {
    return headY(this.seated, this.bob);
  }
  /** How much lower a seated body is than a standing one. */
  private get drop(): number {
    return headY(this.seated, 0) - headY(false, 0);
  }
  /** Front-on `x` as seen from the way they face. */
  sx(x: number): number {
    return this.toe === 0 ? x : this.toe * (5.4 + x * 0.36);
  }
  private want(slot: Slot, x: number, y: number, k: number) {
    if (k <= 0) return;
    const i = slot === 0 ? X0 : X1;
    const g = this.goal;
    const had = g[i + 2]!;
    // Two wishes in one frame blend by weight, the later one on top.
    const u = had <= 0 ? 1 : clamp01(k);
    g[i] = lerp(g[i]!, x, u);
    g[i + 1] = lerp(g[i + 1]!, y, u);
    g[i + 2] = Math.max(had, clamp01(k));
  }
  /** The hand of `slot` (the main one by default) goes to a front-on point of the body, `k` of the way. */
  hand(x: number, y: number, k = 1, slot: Slot = this.main) {
    const side = slot === 1 ? 1 : -1;
    // Written for the right hand: mirrored for the left, side on both reach forward.
    const at = this.toe === 0 ? x * side : this.sx(slot === this.main ? x : x - 3);
    this.want(slot, at, y + (y > this.headY + 9 ? this.drop : 0) - this.bob, k);
  }
  /** The other hand, same frame. */
  off(x: number, y: number, k = 1) {
    this.hand(x, y, k, this.main === 1 ? 0 : 1);
  }
  /** Both hands, `apart` from the middle. */
  both(x: number, y: number, apart: number, k = 1) {
    for (const slot of [0, 1] as const) {
      const side = slot === 1 ? 1 : -1;
      const at = this.toe === 0 ? x + apart * side : this.toe * (7.4 + (slot === 1 ? 0.8 : -0.8) + x * 0.36);
      this.want(slot, at, y + this.drop - this.bob, k);
    }
  }
  /** To a point in the room, given as such. */
  at(p: Point, k = 1, slot: Slot = this.main) {
    if (k > 0.35) this.far = true;
    this.want(slot, p.x - this.px, p.y - this.py + this.goal[LIFT]!, k);
  }
  /** Something of height `up` (hand to its top) brought to the mouth. */
  mouth(k = 1, up = 0, slot: Slot = this.main) {
    const y = this.headY + MOUTH_Y + up;
    if (this.toe === 0) this.want(slot, (slot === 1 ? 1 : -1) * 3.6, y, k);
    else this.want(slot, this.toe * 10.6, y - 0.6, k);
  }
  /** Something held up to look at. */
  eyes(k = 1, up = 0, slot: Slot = this.main) {
    const y = this.headY + EYES_Y + up;
    if (this.toe === 0) this.want(slot, (slot === 1 ? 1 : -1) * 6.4, y + 4, k);
    else this.want(slot, this.toe * 14, y + 1, k);
  }
  /** The head goes after a front-on body point. */
  look(x: number, y: number, k = 1) {
    const g = this.goal;
    g[LOOK_X] = lerp(g[LOOK_X]!, this.toe === 0 ? clamp(x / 24, -1, 1) * 1.6 : 0, k);
    g[LOOK_Y] = lerp(g[LOOK_Y]!, clamp((y + 12) / 26, -0.7, 1) * 1.5, k);
    g[TILT] = lerp(g[TILT]!, this.toe === 0 ? clamp(x / 24, -1, 1) * 0.06 : 0, k);
  }
  /** ...after a point in the room: far to one side, the whole head turns. */
  lookAt(p: Point, k = 1) {
    const dx = p.x - this.px;
    const dy = p.y - (this.py + this.headY);
    this.look(dx, dy - 12, k);
    if (this.toe === 0 && Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy) * 0.8)
      this.turnHead(dx > 0 ? "right" : "left", k);
  }
  turnHead(to: LobbyFacing, k = 1) {
    this.headTo = to;
    this.goal[HEAD] = k;
  }
  tilt(a: number) {
    this.goal[TILT]! += this.toe === 0 ? a : a * 0.6;
  }
  nod(y: number) {
    this.goal[LOOK_Y]! += y;
  }
  crouch(u: number) {
    if (!this.seated) this.goal[CROUCH]! += u;
  }
  hop(u: number) {
    if (!this.seated) this.goal[LIFT]! += u;
  }
  /** The whole body turned about its middle, radians: to the right as we see it, or forward side on. */
  sway(a: number) {
    this.goal[TURN]! += this.toe === 0 ? a : a * this.toe;
  }
  /** Weight onto one leg: leaning about the feet, which stay where they are. */
  lean(a: number) {
    this.goal[LEAN]! += this.toe === 0 ? a : a * this.toe;
  }
  /** A face mask down to the chin. */
  bare(k = 1) {
    this.goal[MASK] = Math.max(this.goal[MASK]!, k);
  }

  // -------------------------------------------------------------------------------------------
  // Motion

  /** Moves everything towards this frame's wishes. */
  step(dt: number) {
    const { x, v, goal } = this;
    // An arm that was at rest starts from where it hangs, so only its weight has to come up.
    for (const i of [X0, X1])
      if (x[i + 2]! < 0.02 && goal[i + 2]! > 0) {
        x[i] = goal[i]!;
        x[i + 1] = goal[i + 1]!;
        v[i] = v[i + 1] = 0;
      }
    if (this.reduced) {
      x.set(goal);
      v.fill(0);
    } else {
      tune(HAND, dt);
      tune(SOFT, dt);
      tune(HEAVY, dt);
      for (let i = 0; i < N; i++) {
        const f = FEEL[i]!;
        const e = x[i]! - goal[i]!;
        const was = v[i]!;
        if (e === 0 && was === 0) continue;
        x[i] = goal[i]! + f.e * (e * f.c + ((was + f.z * f.w * e) / f.d) * f.s);
        v[i] = f.e * (was * f.c - ((f.z * f.w * was + f.w * f.w * e) / f.d) * f.s);
      }
    }
    let rest = true;
    for (let i = 0; i < N; i++) {
      if (i === X0 || i === Y0 || i === X1 || i === Y1) continue;
      if (goal[i] !== 0 || Math.abs(x[i]!) > 0.004) rest = false;
    }
    if (rest) for (let i = 0; i < N; i++) if (i !== X0 && i !== Y0 && i !== X1 && i !== Y1) x[i] = v[i] = 0;
    this.live = !rest;
  }

  /** Puts the body into the figure's pose, on top of what is there; `holding`: the hands have a pose of their own. */
  write(pose: FigurePose, holding = false) {
    const { x } = this;
    const k0 = clamp01(x[K0]!);
    const k1 = clamp01(x[K1]!);
    if (k0 > 0.001 || k1 > 0.001) {
      if (holding) {
        // The hands already have a pose (a cup, a toy at rest): blend over it.
        pose.lx = lerp(pose.lx, x[X0]!, k0);
        pose.ly = lerp(pose.ly, x[Y0]!, k0);
        pose.rx = lerp(pose.rx, x[X1]!, k1);
        pose.ry = lerp(pose.ry, x[Y1]!, k1);
      } else {
        pose.reach = 1;
        pose.lx = x[X0]!;
        pose.ly = x[Y0]!;
        pose.rx = x[X1]!;
        pose.ry = x[Y1]!;
        pose.lk = k0;
        pose.rk = k1;
      }
      pose.armStretch = Math.max(pose.armStretch, 3.2);
      const high = this.headY + OVER_Y + 6;
      pose.over = (k0 > 0.3 && x[Y0]! < high) || (k1 > 0.3 && x[Y1]! < high);
      if (this.back && !this.far) {
        pose.armsFar = pose.over || Math.abs(x[this.main === 1 ? X1 : X0]!) < 9;
        if (pose.armsFar) pose.over = false;
      }
    }
    pose.crouch += Math.max(0, x[CROUCH]!);
    pose.lookX = (pose.lookX ?? 0) + x[LOOK_X]!;
    pose.lookY = (pose.lookY ?? 0) + x[LOOK_Y]!;
    pose.tilt = (pose.tilt ?? 0) + x[TILT]!;
    pose.maskDown = Math.max(pose.maskDown ?? 0, clamp01(x[MASK]!));
    if (x[HEAD]! > 0.02 && this.headTo && !pose.look) {
      pose.look = this.headTo;
      pose.lookK = clamp01(x[HEAD]!);
    }
    if (this.shut) pose.shut = true;
  }
  get lift(): number {
    return this.x[LIFT]!;
  }
  get turn(): number {
    return this.x[TURN]!;
  }
  get leaning(): number {
    return this.x[LEAN]!;
  }
  /** How far the main arm is up from rest, 0..1. */
  get held(): number {
    return clamp01(this.x[this.main === 1 ? K1 : K0]!);
  }
  /** Reads where `drawFigure` just put the hands. */
  see() {
    heldHands(this.L, this.R);
  }
  /** The main hand and the other one, as drawn. */
  get H(): Point {
    return this.main === 1 ? this.R : this.L;
  }
  get O(): Point {
    return this.main === 1 ? this.L : this.R;
  }
  /** 1 or -1: the side the main hand is on, or the way they face. */
  get dir(): 1 | -1 {
    return this.toe !== 0 ? this.toe : this.main === 1 ? 1 : -1;
  }
  /** The floor and the mouth in figure space. */
  get floor(): number {
    return FEET_Y + this.lift;
  }
  mouthAt(out: Point): Point {
    out.x = this.toe === 0 ? 0 : this.toe * 7.4;
    out.y = this.headY + MOUTH_Y;
    return out;
  }

  /** Everything still, as if nothing had been going on (a new person, a new room). */
  reset() {
    this.x.fill(0);
    this.v.fill(0);
    this.live = false;
  }
}

// ---------------------------------------------------------------------------------------------
// Timing: `t` is ms into the act
// ---------------------------------------------------------------------------------------------

/** 0 → 1 over `a`..`b`, eased. */
export const up = (t: number, a: number, b: number): number => smoothstep((t - a) / Math.max(1, b - a));
/** Up over `a`..`b`, down again over `c`..`d`. */
export const between = (t: number, a: number, b: number, c: number, d: number): number =>
  up(t, a, b) * (1 - up(t, c, d));
/** 0..1..0 on every beat of `period`. */
export const beat = (t: number, period: number): number => 0.5 - 0.5 * Math.cos((t / period) * Math.PI * 2);
/** From `a` to `b` along an arc that rises `high` in the middle: how a thing is carried or thrown. */
export function arc(out: Point, a: Point, b: Point, k: number, high: number): Point {
  const e = easeInOutSine(clamp01(k));
  out.x = lerp(a.x, b.x, e);
  out.y = lerp(a.y, b.y, e) - 4 * high * e * (1 - e);
  return out;
}
/** ...thrown: even across, falling. */
export function toss(out: Point, a: Point, b: Point, k: number, high: number): Point {
  const e = clamp01(k);
  out.x = lerp(a.x, b.x, e);
  out.y = lerp(a.y, b.y, e) - 4 * high * e * (1 - e);
  return out;
}

/**
 * A mouthful that went in at `from` and is swallowed at `to`: the jaw goes in slowing bites, the head nods with
 * it, and dips once as it goes down.
 */
export function chew(b: Body, t: number, from: number, to: number) {
  if (t < from || t > to + 260) return;
  if (t < to) {
    const s = (t - from) / 1000;
    const bite = Math.sin(s * 17 - s * s * 1.6);
    b.mood = bite > -0.25 ? "chew" : "munch";
    b.nod(0.28 * bite);
    b.tilt(0.02 * Math.sin(s * 5));
  } else b.nod(0.9 * between(t, to, to + 90, to + 120, to + 260));
}
