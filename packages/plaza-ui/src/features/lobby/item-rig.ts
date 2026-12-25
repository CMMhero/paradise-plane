import type { InventoryItemDef, LobbyFacing, LobbyRoomDef } from "@plaza/contracts";
import { drawnHands, FEET_Y, HAND_REST_X, HAND_REST_Y, type FigurePose } from "./figure-draw";
import type { HandTargets } from "./figure-anim";
import { onCanvasReset, releaseCanvas } from "./canvas-reset";
import { celShadow } from "./cel";
import { smoothDamp, spring, stepSpring, type Spring } from "./procedural";

/**
 * What every inventory item in a hand shares (item-moves.ts and item-toys.ts hold the items
 * themselves): one `Rig` per person, with the press that is playing, a frame clock, springs, the
 * pose it asks of the figure and where the hands really are.
 *
 * A frame goes: `step` (physics, from the press and the frame time), `pose` (where the hands, head
 * and body should be), the figure is drawn with that pose, then `draw` paints the toy at the hands
 * as they were drawn. A press only ever adds energy or changes a target; nothing restarts, so
 * presses in a row flow into each other. Everyone runs the same rig from the same presses (item,
 * seed, count and time), which is what makes an onlooker see the same play.
 *
 * Coordinates are figure space (feet at the origin, `FEET_Y` the floor). A toy thinks from the
 * front: x right, hands at about +-11. `put` and `px` fold that plane for someone seen side on.
 */

export type Ctx = CanvasRenderingContext2D;
export type Point = { x: number; y: number };
export const TAU = Math.PI * 2;
/** The standard size of an item in a hand, in room units (its art is a 24-unit box). */
export const SIZE = 13;

/** What a press's count `n` means for a toy played in rhythm: `step` presses in a row, `level`, `grade`. */
export type Combo = { step: number; level: number; grade: number };
/** `grade`: the press was off (0), in time (1). */
export const packCombo = ({ step, level, grade }: Combo): number =>
  Math.min(998, Math.max(1, step)) * 100 + Math.min(9, Math.max(0, level)) * 10 + Math.min(9, Math.max(0, grade));
const FIRST: Combo = { step: 1, level: 1, grade: 1 };
/** No count, or an older browser's: a first, good press. */
export const readCombo = (n: number | undefined): Combo =>
  n === undefined || n < 100 ? FIRST : { step: Math.floor(n / 100), level: Math.floor(n / 10) % 10, grade: n % 10 };

/** A press as every browser knows it. */
export type Press = {
  /** This browser's clock. */
  at: number;
  n: number | undefined;
  /** `sub:seed`: rebuilds every random choice. */
  key: string;
  facing: LobbyFacing;
};

export class Rig {
  // The person this frame.
  /** Which way the figure is drawn: -1 left, 1 right, 0 front or back. */
  toe: -1 | 0 | 1 = 0;
  back = false;
  walking = false;
  /** Feet in the room. */
  x = 0;
  y = 0;
  /** The figure's lift this frame (a hop, a bounce): the floor is this much lower in figure space. */
  lift = 0;
  /** Smoothed walking velocity, units a second. */
  readonly vx: Spring = spring(0);
  readonly vy: Spring = spring(0);
  now = 0;
  dt = 0;
  reduced = false;
  /** How loud this person's toy is here (item-sound.ts). */
  loud = 0;
  /** The room and the facing they have, and the way the toy turns them (null: as they face). */
  room: LobbyRoomDef | null = null;
  facing: LobbyFacing = "down";
  face: LobbyFacing | null = null;

  // The play.
  press: Press | null = null;
  combo: Combo = FIRST;
  /** When the run of presses began, this browser's clock. */
  start = 0;
  /** Where and how that first press was made: a lap or a flight is the same on every screen. */
  readonly origin: Point = { x: 0, y: 0 };
  originKey = "";
  originFacing: LobbyFacing = "down";
  /** When they last held the item up. */
  shownAt = -Infinity;
  /** The play is on until then. */
  until = 0;
  /** 0 idle in the hand .. 1 playing. */
  readonly on: Spring = spring(0);
  /** The toy's own state (its `make`). */
  state: unknown = null;
  /** A line to say once the play is this many seconds in (the coin has landed, the ball has settled). */
  word: { at: number; text: string; ms: number } | null = null;

  // The pose asked of the figure, and the hands as last drawn.
  readonly hands: HandTargets = { lx: 0, ly: 0, rx: 0, ry: 0 };
  readonly L: Point = { x: -HAND_REST_X, y: HAND_REST_Y };
  readonly R: Point = { x: HAND_REST_X, y: HAND_REST_Y };
  bodyLift = 0;
  crouch = 0;
  turn = 0;
  lookX = 0;
  lookY = 0;
  tilt = 0;
  /** How far a face mask is out of the way of something at the mouth, 0..1 (figure-masks.ts). */
  maskDown = 0;
  kick = 0;
  /** The figure's pose object (its stride moves the hands and the body's bob). */
  pose: FigurePose | null = null;
  skin = "#e8b98f";
  /** How far something loose in the hand swings back as the person sets off and stops. */
  readonly swing: Spring = spring(0);

  readonly sub: string;
  readonly item: InventoryItemDef;
  constructor(sub: string, item: InventoryItemDef) {
    this.sub = sub;
    this.item = item;
  }

  /** Seconds since the last press (large when there was none). */
  get since(): number {
    return this.press ? Math.max(0, this.now - this.press.at) / 1000 : 1e6;
  }
  /** Seconds since this run of presses began. */
  get time(): number {
    return this.press ? Math.max(0, this.now - this.start) / 1000 : 0;
  }
  get playing(): boolean {
    return this.now < this.until;
  }
  /** 1 or -1: which way "out" is for something that swings or flies beside the figure. */
  get dir(): 1 | -1 {
    return this.toe === -1 ? -1 : 1;
  }
  /** The floor in figure space. */
  get floor(): number {
    return FEET_Y + this.lift;
  }

  /** A front-on x as it is seen from the way the figure faces. */
  px(x: number): number {
    return this.toe === 0 ? x : this.toe * (4.8 + x * 0.36);
  }
  private get step(): number {
    return this.pose && this.pose.stride > 0.001 ? Math.sin(this.pose.phase) * this.pose.stride : 0;
  }
  /** How far the walk's bob and a crouch move the shoulders. */
  get bob(): number {
    return this.crouch - Math.abs(this.step) * 1.5;
  }
  /** Moves the hand of `slot` (0 screen left from the front, 1 right) toward a front-on point, `k` of the way. */
  put(slot: 0 | 1, x: number, y: number, k = 1): void {
    if (k <= 0) return;
    const h = this.hands;
    const tx = this.px(x);
    const ty = y + this.bob;
    if (slot === 0) {
      h.lx += (tx - h.lx) * k;
      h.ly += (ty - h.ly) * k;
    } else {
      h.rx += (tx - h.rx) * k;
      h.ry += (ty - h.ry) * k;
    }
  }
  /** The head follows a front-on point; `k` 0..1. */
  look(x: number, y: number, k = 1): void {
    const dx = Math.max(-1, Math.min(1, x / 24)) * 1.5;
    const dy = Math.max(-0.5, Math.min(1, (y + 12) / 26)) * 1.3;
    this.lookX += ((this.toe === 0 ? dx : 0) - this.lookX) * k;
    this.lookY += (dy - this.lookY) * k;
    this.tilt += (Math.max(-1, Math.min(1, x / 24)) * 0.05 * (this.toe === 0 ? 1 : 0) - this.tilt) * k;
  }

  /** Both hands where they hang without anything to hold, swinging with the walk (figure-draw.ts). */
  private rest(): void {
    const s = this.step;
    const dy = this.bob;
    const h = this.hands;
    if (this.toe === 0) {
      const l = Math.max(0, s);
      const r = Math.max(0, -s);
      h.lx = -(HAND_REST_X - l * 0.8);
      h.ly = HAND_REST_Y + dy - l * 1.8;
      h.rx = HAND_REST_X - r * 0.8;
      h.ry = HAND_REST_Y + dy - r * 1.8;
    } else {
      const base = -this.toe * 0.5;
      h.lx = base - 1.5 + this.toe * s * 5;
      h.rx = base + 1.5 - this.toe * s * 5;
      h.ly = h.ry = HAND_REST_Y + dy - Math.abs(s) * 0.6;
    }
  }

  /** Starts the frame's pose from an arm at rest and a level head. */
  resetPose(): void {
    this.bodyLift = this.crouch = this.turn = this.lookX = this.lookY = this.tilt = this.kick = this.maskDown = 0;
    this.rest();
  }

  /** The frame clock, the person's velocity and how far into the play they are. */
  tick(x: number, y: number, now: number, reduced: boolean, still: boolean): void {
    const raw = this.now === 0 ? 0 : (now - this.now) / 1000;
    this.dt = Math.min(0.1, Math.max(0, raw));
    if (this.dt > 0) {
      const jumped = Math.hypot(x - this.x, y - this.y) > 40;
      const vx = jumped ? 0 : (x - this.x) / this.dt;
      const vy = jumped ? 0 : (y - this.y) / this.dt;
      const before = this.vx.x;
      smoothDamp(this.vx, vx, 0.12, this.dt);
      smoothDamp(this.vy, vy, 0.12, this.dt);
      this.swing.v -= (this.vx.x - before) * 0.03;
      stepSpring(this.swing, -this.vx.x * 0.0012, 70, 5, this.dt);
    }
    this.x = x;
    this.y = y;
    this.now = now;
    this.reduced = reduced;
    const target = this.playing && !(still && this.walking) ? 1 : 0;
    if (reduced) {
      this.on.x = 0;
      this.on.v = 0;
    } else {
      smoothDamp(this.on, target, target ? 0.13 : 0.2, this.dt);
      if (target === 0 && this.on.x < 0.002) this.on.x = this.on.v = 0;
    }
  }

  /** Reads back where the figure's hands were drawn (`heldHands` below). */
  see(): void {
    heldHands(this.L, this.R);
    this.skin = drawnHands.skin;
  }

  /** Fingers closed over whatever was just drawn at the hand of `slot`. */
  grip(ctx: Ctx, slot: 0 | 1, r = 2.1): void {
    const p = slot === 0 ? this.L : this.R;
    ctx.fillStyle = this.skin;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 0.5, r, r * 0.82, 0, 0, TAU);
    ctx.fill();
  }
}

/**
 * The one place that knows where the hands are: `drawnHands` (figure-draw.ts, the arms as they were
 * just drawn) with the body's squash, lean and turn applied, as `drawFigure` applies them. To follow
 * another hand anchor, change this function only.
 */
export function heldHands(left: Point, right: Point): void {
  const { x, y, lean, squash, turnX } = drawnHands;
  const c = Math.cos(lean);
  const s = Math.sin(lean);
  const sx = 1 / Math.sqrt(squash);
  for (const [slot, out] of [
    [0, left],
    [1, right],
  ] as const) {
    const px = x[slot] * sx;
    const py = (y[slot] - FEET_Y) * squash;
    out.x = (px * c - py * s) * turnX;
    out.y = px * s + py * c + FEET_Y;
  }
}

/** An item's play. `S` is its own state, made once per person and kept while they carry it. */
export type ToyDef<S> = {
  make(): S;
  /** How long the play stays on after a press, ms. */
  ms: number;
  /** A press within this many ms of the last one continues the run (default: while it plays). */
  chain?: number;
  /** Your own presses are at least this many ms apart, when the usual gap is too short for it. */
  gap?: number;
  /** Turns to the room while it is played standing (default true); false keeps the way you face. */
  front?: boolean;
  /** Played standing only: walking puts it back in the hand. */
  still?: boolean;
  /** What the next press counts as, when it is more than one more in a row. Only your own browser asks. */
  next?(rig: Rig, s: S, now: number): Combo;
  /** The whole count, for a toy whose `n` is not a combo (the bubbles popped so far). */
  count?(rig: Rig, s: S): number;
  /** Whether a press at `now` is in time, for a toy with a beat of its own: E held down presses then (interact-hold.ts). */
  due?(rig: Rig, s: S, now: number): boolean;
  /** The press itself: energy, sound, and `rig.word` for a line of its own. */
  onPress?(rig: Rig, s: S): void;
  step?(rig: Rig, s: S): void;
  /** Under reduced motion while playing: put the state where it shows what happened. */
  hold?(rig: Rig, s: S): void;
  pose(rig: Rig, s: S): void;
  draw(ctx: Ctx, rig: Rig, s: S): void;
};
export type Toy = ToyDef<unknown>;
export const toy = <S>(def: ToyDef<S>): Toy => def as unknown as Toy;

// ---------------------------------------------------------------------------------------------
// Little curves
// ---------------------------------------------------------------------------------------------

/** 0 → 1 over a..b, smooth at both ends. */
export const ramp = (t: number, a: number, b: number): number => {
  const k = t <= a ? 0 : t >= b ? 1 : (t - a) / (b - a);
  return k * k * (3 - 2 * k);
};
/** Up over a..b and down again over c..d. */
export const hump = (t: number, a: number, b: number, c: number, d: number): number =>
  ramp(t, a, b) * (1 - ramp(t, c, d));
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

// ---------------------------------------------------------------------------------------------
// Stamps: a part painted once, then blitted
// ---------------------------------------------------------------------------------------------

/** Pixels across a stamp's 24-unit box: the first that covers the size it is shown at. */
const STAMP_STEPS = [48, 80, 112, 160, 224, 320, 448, 640] as const;
/** All stamps together, in pixels. */
const STAMPS_MOST = 6_000_000;
const stamps = new Map<string, HTMLCanvasElement | null>();
let stampPixels = 0;
export const clearStamps = (): void => {
  stamps.clear();
  stampPixels = 0;
};
onCanvasReset(clearStamps);

function stampOf(key: string, paint: (ctx: Ctx) => void, shown: number): HTMLCanvasElement | null {
  const px = STAMP_STEPS.find((step) => shown <= step) ?? STAMP_STEPS.at(-1)!;
  const id = `${key}@${px}`;
  const kept = stamps.get(id);
  if (kept !== undefined) return kept;
  if (stampPixels > STAMPS_MOST) clearStamps();
  let canvas: HTMLCanvasElement | null = null;
  try {
    if (typeof document !== "undefined") {
      canvas = document.createElement("canvas");
      canvas.width = canvas.height = px;
      // Painted at double size and scaled down, like the tiles (avatar-thumbs.ts): 1:1 the clipped edges are jagged.
      const twice = px <= 224;
      const fine = twice ? document.createElement("canvas") : canvas;
      const side = twice ? px * 2 : px;
      if (twice) fine.width = fine.height = side;
      const ctx = canvas.getContext("2d");
      const big = fine.getContext("2d");
      if (ctx && big) {
        big.translate(side / 2, side / 2);
        big.scale(side / 24, side / 24);
        paint(big);
        if (twice) {
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(fine, 0, 0, px, px);
          releaseCanvas(fine);
        }
        stampPixels += px * px;
      } else canvas = null;
    }
  } catch {
    canvas = null;
  }
  stamps.set(id, canvas);
  return canvas;
}

/** Blits the 24-unit art `key` at (x, y), `size` units across, turned and stretched. */
export function stamp(
  ctx: Ctx,
  key: string,
  paint: (ctx: Ctx) => void,
  x: number,
  y: number,
  size: number,
  rot = 0,
  sx = 1,
  sy = 1,
): void {
  const m = typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
  const shown = size * Math.max(Math.abs(sx), Math.abs(sy)) * (m ? Math.hypot(m.a, m.b) || 4 : 4);
  const image = stampOf(key, paint, shown);
  ctx.save();
  ctx.translate(x, y);
  if (rot !== 0) ctx.rotate(rot);
  if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
  if (image) {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(image, -size / 2, -size / 2, size, size);
  } else {
    ctx.scale(size / 24, size / 24);
    paint(ctx);
  }
  ctx.restore();
}

/** Live art in the same 24-unit box. */
export function live(
  ctx: Ctx,
  x: number,
  y: number,
  size: number,
  rot: number,
  paint: () => void,
  sx = 1,
  sy = 1,
): void {
  ctx.save();
  ctx.translate(x, y);
  if (rot !== 0) ctx.rotate(rot);
  ctx.scale((size / 24) * sx, (size / 24) * sy);
  paint();
  ctx.restore();
}

/** A cord from (x, y) to (tx, ty), hanging `slack` units in its middle. */
export function cord(
  ctx: Ctx,
  x: number,
  y: number,
  tx: number,
  ty: number,
  slack: number,
  colour = "#f1ede2",
  w = 0.6,
): void {
  ctx.strokeStyle = colour;
  ctx.lineWidth = w;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo((x + tx) / 2, (y + ty) / 2 + slack, tx, ty);
  ctx.stroke();
}

/** The shadow of something `h` units over the floor. */
export function floorShadow(ctx: Ctx, x: number, floor: number, r: number, h: number): void {
  const k = Math.max(0.25, 1 - h / 70);
  const w = r * (0.6 + 0.4 * k);
  celShadow(ctx, x, floor, w, w * 0.36, 0.22 * k, r * 1.4, h);
}

// ---------------------------------------------------------------------------------------------
// Motes: small loose things (bubbles, confetti, notes, hearts), in room coordinates so they stay
// behind when their owner walks on
// ---------------------------------------------------------------------------------------------

export type Mote = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  /** Size, turn, and what it looks like. */
  r: number;
  a: number;
  kind: number;
  /** Where it lands (room y); Infinity never lands. */
  ground: number;
};

export class Motes {
  readonly list: Mote[] = [];
  private used = 0;
  readonly max: number;
  constructor(max: number) {
    this.max = max;
  }
  get count(): number {
    return this.used;
  }
  /** Hands out a mote to fill in; the oldest is reused when all are flying. */
  add(): Mote {
    let mote: Mote;
    if (this.used < this.max) {
      mote = this.list[this.used] ??= {
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        age: 0,
        life: 1,
        r: 1,
        a: 0,
        kind: 0,
        ground: Infinity,
      };
      this.used++;
    } else {
      mote = this.list[0]!;
      this.list.copyWithin(0, 1);
      this.list[this.used - 1] = mote;
    }
    mote.age = 0;
    mote.ground = Infinity;
    return mote;
  }
  /** `gravity` units/s², `drag` 1/s, `drift` how much each wanders. */
  step(dt: number, gravity: number, drag: number, drift: number): void {
    const keep = Math.exp(-drag * dt);
    for (let i = this.used - 1; i >= 0; i--) {
      const m = this.list[i]!;
      m.age += dt;
      if (m.age >= m.life) {
        this.used--;
        this.list[i] = this.list[this.used]!;
        this.list[this.used] = m;
        continue;
      }
      if (m.y >= m.ground) continue;
      m.vy = (m.vy + gravity * dt) * keep;
      m.vx = m.vx * keep + Math.sin(m.age * (3 + (m.a % 3)) + m.a * 7) * drift * dt;
      m.x += m.vx * dt;
      m.y = Math.min(m.ground, m.y + m.vy * dt);
    }
  }
}
