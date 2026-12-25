import type { LobbyAvatar, LobbyRoomDef } from "@plaza/contracts";
import { underUmbrella } from "./umbrella";
import { between, up, type Body, type Point } from "./act-body";
import { registerActRule, registerActs, roll, stepAct, type Act, type ActFrame, type Who } from "./act";
import { figureSeed, type FigurePose } from "./figure-draw";
import { outOfBed } from "./figure-anim";
import { railHand } from "./stairs";
import { jumpAge, jumpingAs, jumpNow, JUMP_MS, LAND_MS } from "./jump";
import { HOP } from "./jump-moves";
import { clamp, clamp01, hash1, noise1, smoothstep, spring, stepSpring, type Spring } from "./procedural";
import { currentWeather, rainAmount } from "./weather";

/**
 * How a body moves between the things it does: the push of the first step, the lean into a run and out of a
 * stop, the give in the knees, what trails behind (the head, a bag, the name tag), how carrying someone, a
 * train, slippers or a wet garden change the walk, and what standing still looks like.
 *
 * It only reads where someone is drawn and how that changes, so every screen sees the same walk. The place
 * itself, hit boxes, trains and following never hear of it.
 *
 * The legs are short: at full speed a planted foot cannot keep up with the floor, so quick steps leave it
 * for a moment (a trot) and slow ones are longer and flat, and neither looks like sliding.
 */

const FULL = 234;
/** Under this many units a second someone who walks is up against something. */
const STUCK = 14;
const FORGET_MS = 10_000;

export type Mover = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  walking: boolean;
  /** When walking last began or ended, this browser's clock. */
  since: number;
  lean: Spring;
  trail: Spring;
  sink: Spring;
  seen: number;
  phase: number;
};
const movers = new Map<string, Mover>();
let sweepAt = 0;

/** How the way they walk differs: `reach` of a step, how `high` the feet come, how much they `sway`, `low` in the knees. */
type Style = { reach: number; high: number; sway: number; low: number };
const EASY: Style = { reach: 1, high: 1, sway: 0, low: 0 };
const LADEN: Style = { reach: 0.78, high: 0.7, sway: 0.045, low: 1.5 };
const SHUFFLE: Style = { reach: 0.72, high: 0.3, sway: 0.015, low: 0.3 };
const WARY: Style = { reach: 0.7, high: 0.8, sway: 0.03, low: 1 };
const LOOSE_SHOES: ReadonlySet<string> = new Set([
  "slippers",
  "bunny-slippers",
  "sandals",
  "flipflops",
  "geta",
  "guest",
]);

export type MoveFrame = {
  sub: string;
  x: number;
  y: number;
  walking: boolean;
  seated: boolean;
  carrying: boolean;
  avatar: LobbyAvatar;
  room: LobbyRoomDef;
  now: number;
  dt: number;
  reduced: boolean;
};
function styleOf(f: MoveFrame): Style {
  if (f.carrying) return LADEN;
  if (wetUnder(f.room, f)) return WARY;
  return LOOSE_SHOES.has(f.avatar.shoes) ? SHUFFLE : EASY;
}

const out = { lean: 0, lift: 0 };
/**
 * Advances `f.sub` a frame and puts their walk into `pose` (after `animateFigure`). Returns the lean about the
 * feet and how far off the floor they are; the object is reused.
 */
export function stepMove(f: MoveFrame, pose: FigurePose): typeof out {
  let m = movers.get(f.sub);
  if (!m) {
    m = {
      x: f.x, y: f.y, vx: 0, vy: 0, walking: f.walking, since: f.now - 60_000,
      lean: spring(0), trail: spring(0), sink: spring(0), seen: f.now, phase: 0,
    }; // prettier-ignore
    movers.set(f.sub, m);
  }
  const dt = clamp(f.dt, 0.001, 0.1);
  const dx = f.x - m.x;
  const dy = f.y - m.y;
  const jumped = Math.abs(dx) > 40 || Math.abs(dy) > 40;
  const k = 1 - Math.exp(-dt / 0.07);
  const was = m.vx;
  m.vx += ((jumped ? 0 : dx / dt) - m.vx) * k;
  m.vy += ((jumped ? 0 : dy / dt) - m.vy) * k;
  const speed = Math.hypot(m.vx, m.vy);
  if (f.walking !== m.walking) {
    // Off: down into the push. Stopping from a run: the weight comes down on the last step.
    if (f.walking) m.sink.v += 30;
    else if (speed > 110) m.sink.v += 34;
    m.walking = f.walking;
    m.since = f.now;
  }
  m.x = f.x;
  m.y = f.y;
  m.seen = f.now;
  if (f.now >= sweepAt) {
    sweepAt = f.now + FORGET_MS / 2;
    for (const [key, one] of movers) if (f.now - one.seen > FORGET_MS) movers.delete(key);
  }
  if (f.reduced) {
    m.lean.x = m.lean.v = m.trail.x = m.trail.v = m.sink.x = m.sink.v = 0;
    out.lean = out.lift = 0;
    return out;
  }
  const s = clamp01(speed / FULL);
  // Into the way they go, more while they pick up speed; past upright and back as they stop.
  stepSpring(m.lean, f.seated ? 0 : clamp(m.vx / FULL, -1, 1) * 0.1, 95, 10, dt);
  // What is loose lags behind a change of speed.
  m.trail.v -= clamp((m.vx - was) * 0.012, -1.2, 1.2);
  stepSpring(m.trail, 0, 80, 6.5, dt);
  m.trail.x = clamp(m.trail.x, -0.35, 0.35);
  stepSpring(m.sink, 0, 190, 15, dt);

  out.lean = m.lean.x;
  out.lift = 0;
  if (f.seated) {
    out.lift = -Math.max(-0.8, Math.min(1.6, m.sink.x));
    return out;
  }
  pose.crouch += Math.max(0, m.sink.x);
  const style = styleOf(f);
  const stride = pose.stride;
  if (stride > 0.001) {
    // Up against a wall the feet mark time instead of running on.
    const going = smoothstep((speed - STUCK) / 40);
    pose.stride = stride * (0.12 + 0.88 * going);
    pose.reach2 = style.reach * (0.8 + 0.5 * s);
    pose.high = style.high * (0.6 + 0.7 * s);
    const step = Math.sin(pose.phase);
    // Off the floor between two quick steps.
    const air = Math.max(0, Math.abs(step) - 0.35) * 2.6 * s * s * style.high;
    out.lift = air * stride;
    pose.crouch += (style.low + 0.5 * s * Math.max(0, 0.5 - Math.abs(step))) * stride;
    out.lean += style.sway * Math.sin(pose.phase) * stride;
    // The head leads the way up or down the screen.
    pose.lookY = (pose.lookY ?? 0) + clamp(m.vy / FULL, -1, 1) * 0.7 * stride;
  }
  pose.trail = m.trail.x;
  pose.tilt = (pose.tilt ?? 0) + m.trail.x * 0.35;
  return out;
}
/** How far the name tag of `sub` lags to the side, units. */
export const tagLag = (sub: string): number => (movers.get(sub)?.trail.x ?? 0) * -14;
/** How long `sub` has stood still, ms. */
export function stoodFor(sub: string, now: number): number {
  const m = movers.get(sub);
  return m && !m.walking ? now - m.since : 0;
}
export const resetMovers = () => movers.clear();

// ---------------------------------------------------------------------------------------------
// Arms the walk itself asks for
// ---------------------------------------------------------------------------------------------

/** Someone being walked along in a train: hands on the shoulders in front. On a wet lawn: arms out for balance. */
export function walkArms(b: Body, how: "train" | "wet" | "stairs" | null, now: number) {
  if (how === "stairs") return railHand(b);
  if (how === "train") {
    if (b.toe === 0) b.both(0, b.back ? -3 : 2, 6.4, 0.9);
    else {
      b.hand(16, -3 + Math.sin(now / 90) * 0.4, 0.95);
      b.off(18, -3 - Math.sin(now / 90) * 0.4, 0.95);
    }
  } else if (how === "wet") b.both(0, 2.4 + Math.sin(now / 120) * 1.2, 13, 0.7);
}
/** Whether somebody at `at` gets rained on: outdoors, and not under an open umbrella. */
export const wetUnder = (room: LobbyRoomDef, at: Point): boolean =>
  room.id === "garden" && rainAmount(currentWeather()) > 0.25 && !underUmbrella(room, at.x, at.y);

// ---------------------------------------------------------------------------------------------
// Standing
// ---------------------------------------------------------------------------------------------

/** Weight from one leg to the other, slowly, each person in their own time. */
export function standing(b: Body, sub: string, now: number, ear: Point | null) {
  const seed = figureSeed(sub) % 997;
  const t = now / 1000;
  const calm = b.seated ? 0.4 : 1;
  b.lean(0.034 * noise1(t * 0.16 + seed, 3) * calm);
  b.look(noise1(t * 0.11 + seed, 5) * 12, -12 + noise1(t * 0.09 + seed, 7) * 7, 0.6);
  if (ear) b.lookAt(ear, 0.9);
}

/** Who is worth a look: the last one to speak near `at`, else whoever walks past closest. */
export function earFor(
  sub: string,
  at: Point,
  others: readonly { sub: string; pos: Point; spoke: number; walking: boolean }[],
): Point | null {
  let best: Point | null = null;
  let score = 0;
  for (const one of others) {
    if (one.sub === sub) continue;
    const d = Math.hypot(one.pos.x - at.x, one.pos.y - at.y);
    if (d > 230) continue;
    const s = one.spoke > 0 ? 3 - one.spoke / 4_000 : one.walking && d < 110 ? 1 - d / 110 : 0;
    if (s > score) {
      score = s;
      best = one.pos;
    }
  }
  return best;
}

const idle = (ms: number, body: Act["body"], still = ms / 2): Act => ({ ms, still, body });
const IDLES: Record<string, Act> = {
  stretch: idle(2_600, (b, t) => {
    const k = between(t, 0, 520, 1_700, 2_350);
    b.both(0, b.headY - 14 - 1.6 * up(t, 520, 1_100), 12.6, k);
    b.nod(-1.2 * k);
    b.lean(0.05 * Math.sin((t - 500) / 330) * between(t, 600, 900, 1_500, 1_800));
    b.hop(1.4 * between(t, 700, 1_050, 1_500, 1_800));
    if (t > 500 && t < 1_700) b.shut = true;
  }),
  watch: idle(2_000, (b, t) => {
    const k = between(t, 0, 320, 1_300, 1_700);
    b.off(-1.6, -1.4, k);
    b.hand(4.6, 1, 0.7 * k);
    b.look(-3, 5, k);
    b.nod(0.7 * between(t, 950, 1_030, 1_050, 1_200));
  }),
  hat: idle(1_700, (b, t) => {
    const k = between(t, 0, 320, 1_000, 1_400);
    b.hand(9, b.headY - 9 - 1.2 * between(t, 420, 520, 640, 760), k);
    b.nod(0.8 * between(t, 420, 540, 640, 820));
  }),
  glasses: idle(1_400, (b, t) => {
    const k = between(t, 0, 300, 720, 1_100);
    b.hand(2.6, b.headY + 3.4 - 1.4 * between(t, 380, 460, 560, 700), k);
    b.nod(-0.5 * k);
  }),
  hair: idle(1_800, (b, t) => {
    const k = between(t, 0, 340, 1_050, 1_450);
    b.hand(10.4, b.headY - 3 + 4 * up(t, 420, 900), k);
    b.tilt(-0.09 * k * b.dir);
  }),
  scratch: idle(1_700, (b, t) => {
    const k = between(t, 0, 300, 1_050, 1_400);
    b.hand(10 + Math.sin(t / 46) * 1.1, b.headY - 6.4, k);
    b.tilt(0.08 * k * b.dir);
    b.look(-8, -14, 0.5 * k);
  }),
  around: idle(2_800, (b, t) => {
    const one = between(t, 0, 260, 900, 1_150);
    const two = between(t, 1_250, 1_500, 2_250, 2_600);
    if (one > 0) b.lookAt({ x: b.px - 80, y: b.py - 30 }, one);
    else if (two > 0) b.lookAt({ x: b.px + 80, y: b.py - 30 }, two);
    b.lean(0.03 * (two - one));
  }),
  heels: idle(2_200, (b, t) => {
    const k = between(t, 0, 260, 1_850, 2_200);
    const w = Math.sin((t / 540) * Math.PI * 2);
    b.hop(1.3 * Math.max(0, w) * k);
    b.lean(0.03 * w * k);
    b.both(0, 6.4, 2.6, 0.8 * k);
  }),
  sleeve: idle(1_600, (b, t) => {
    const k = between(t, 0, 280, 1_050, 1_400);
    b.hand(-6.4, 1 + Math.abs(Math.sin(t / 70)) * 2.4, k);
    b.look(-6, 4, k);
  }),
  yawn: idle(2_200, (b, t) => {
    const k = between(t, 200, 520, 1_350, 1_700);
    b.hand(3, b.headY + 7, k);
    b.nod(-1.1 * k + 0.8 * between(t, 1_500, 1_700, 1_800, 2_100));
    if (k > 0.5) b.mood = "munch";
    b.shut = t > 420 && t < 1_600;
  }),
};
for (const id in IDLES) registerActs({ [`idle:${id}`]: IDLES[id]! });

/** One chance to do something small in every stretch of this long. */
const SLOT_MS = 13_000;
/** ...after standing this long. */
const SETTLED_MS = 5_000;
export function idleRule({ person, now, walking, seated }: Who) {
  if (walking || person.idle || person.focus) return null;
  if (stoodFor(person.sub, now) < SETTLED_MS) return null;
  const seed = figureSeed(person.sub);
  const shifted = now + (seed % SLOT_MS);
  const slot = Math.floor(shifted / SLOT_MS);
  // Not every time, and not at the same moment of it.
  if (hash1(slot, seed % 91) > 0.62) return null;
  const at = slot * SLOT_MS - (seed % SLOT_MS) + hash1(slot, 11 + (seed % 7)) * (SLOT_MS - 3_200);
  const { avatar } = person;
  const list = ["watch", "around", "scratch", "sleeve"];
  if (!seated) list.push("stretch", "heels");
  if (avatar.hat !== "none") list.push("hat", "hat");
  else if (avatar.hair !== "none") list.push("hair");
  if (avatar.glasses !== "none") list.push("glasses", "glasses");
  const hour = new Date(now).getHours();
  if (hour >= 14 || hour < 6) list.push("yawn");
  const pick = list[Math.floor(hash1(slot, 23 + (seed % 53)) * list.length)] ?? "around";
  return { id: `idle:${pick}`, at, seed: `${slot}` };
}
registerActRule(90, idleRule);
// Out of bed and nowhere to be: one good stretch. Walking off drops it.
registerActRule(88, ({ person, now, walking, seated }) => {
  const up = walking || seated ? 0 : outOfBed(person.sub);
  if (up === 0 || now - up > 3_600) return null;
  const at = Math.max(up, now - stoodFor(person.sub, now)) + 260;
  return now < at ? null : { id: "idle:stretch", at, seed: "bed" };
});

// ---------------------------------------------------------------------------------------------
// Jumping
// ---------------------------------------------------------------------------------------------

registerActs({
  "move:jump": {
    ms: JUMP_MS + LAND_MS + 160,
    walks: true,
    still: 200,
    body(b, t, a) {
      const air = between(t, 0, 90, JUMP_MS - 90, JUMP_MS);
      // The arms throw the body up, spread at the top, and come down after it; the knees come along.
      const wide = 12.4 + 1.6 * roll(a, 1);
      b.both(
        0,
        -2 - 11 * between(t, 20, 170, 240, JUMP_MS + 40),
        wide,
        between(t, 0, 110, JUMP_MS - 20, JUMP_MS + 190),
      );
      b.crouch(2.6 * between(t, 60, 200, 290, JUMP_MS - 20));
      b.crouch(2 * between(t, JUMP_MS - 10, JUMP_MS + 50, JUMP_MS + 70, JUMP_MS + 240));
      b.nod(-0.8 * air);
      if (t > 60 && t < JUMP_MS) b.mood = "happy";
    },
  },
});
registerActs({
  // Lifted by what they wear (jump-moves.ts): the arms go with it, the legs trail and tuck.
  "move:leap": {
    ms: 3_000,
    walks: true,
    still: 0,
    body(b, _t, a) {
      const hop = jumpNow(a.sub, b.now, b.reduced);
      if (!hop) return;
      const { wind, fly, rise, land, move } = hop;
      const k = Math.min(1, wind + fly);
      const climb = Math.max(0, rise);
      const down = Math.max(0, -rise);
      const sway = Math.sin(hop.ms / 170) * fly;
      switch (move.arms) {
        case "fly": // Thumbs on the straps, then out to the sides to steady.
          b.both(0, -1 + 3 * climb - 2.5 * down + sway * 0.8, 12.6 - 2.4 * climb + 1.6 * down, k);
          break;
        case "hang": // Both hands up on the bar or the slings, either side of the head.
          b.both(0, -14.5 + sway * 0.4, 14.5, k);
          break;
        case "raise":
          b.both(0, -13 - 3 * climb + 3 * down, 10.5, k);
          break;
        case "ride": // Knees soft, arms out like on a board.
          b.both(0, 0.5 - 2 * climb + sway, 14, k);
          break;
        case "spread":
          b.both(0, -5 - 4 * climb + 1.5 * down, 14.2, k);
          break;
        default:
          b.both(0, -12 + 4 * down, 12.6, k);
      }
      // Down into it, and down into the landing.
      b.crouch(3.6 * wind + 3.2 * Math.sin(land * Math.PI) * (0.4 + move.thud));
      b.crouch((move.arms === "ride" ? 2.6 : 1.1) * fly);
      b.nod(-1 * climb + 0.9 * down - 0.5 * wind);
      if (hop.fly > 0) b.mood = "happy";
    },
  },
});
/** `stepAct` for a preview: imported from here, the bundler keeps the acts above (a bare import of this file is dropped). */
export const stepAirborne = (f: ActFrame) => stepAct(f);
registerActRule(5, ({ person, now }) => {
  const age = jumpAge(person.sub, now);
  const id = jumpingAs(person.sub) === HOP ? "move:jump" : "move:leap";
  return age === null ? null : { id, at: now - age, seed: String(Math.round((now - age) / 50)) };
});
