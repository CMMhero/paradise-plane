import {
  AVATAR_RADIUS,
  type LobbyPet,
  type LobbyPetCoat,
  type LobbyPetExtra,
  type LobbyPetSize,
} from "@plaza/contracts";
import { CEL_CONTACT } from "./cel";
import { clampDt, dampTo, follower, followTo, speedOf, type Follower } from "./ease";
import { coatOf } from "./figure-pets-coats";
import { drawPetExtra } from "./figure-pets-wear";
import { PETS, type PetPose } from "./figure-pets-draw";
import { canvasFont } from "./lobby-font";
import { clamp01, hash1, smoothstep, spring, stepSpring, type Spring } from "./procedural";

/**
 * The companion pet: where it is, what it is doing, and how that becomes a pose. The species are
 * drawn in `figure-pets-draw.ts`, their coats are in `figure-pets-coats.ts` and what they wear in
 * `figure-pets-wear.ts`.
 *
 * A pet keeps a little state per person (`seed`): a critically damped follower, so it trails a step
 * behind while its owner walks and crosses behind them when they turn, a gait whose phase never
 * resets, and springs that drag its ears and tail after its body. When the owner stops it sits; then,
 * on a beat every screen shares (the clock and the seed), it looks about, sniffs, scratches, or gets up
 * for a stretch. If the owner sits or stands about long enough it lies down and naps, and gets up with a
 * start when they leave. Without a `seed` (the customiser's thumbnails) it is stateless and shows its
 * settled pose. Reduced motion shows it sitting still, except for the kept blink.
 */

type Ctx = CanvasRenderingContext2D;
type Species = Exclude<LobbyPet, "none">;
const R = AVATAR_RADIUS;
const TAU = Math.PI * 2;
/** Where the floor is in figure space, under the feet (matches `FEET_Y`). */
const GROUND = R * 0.92;

/** One quick bump (0..1, `ms` long) in each `every` ms slot, at a random moment of the slot. */
function bump(t: number, seed: number, every: number, ms: number, salt: number): number {
  const at = t + seed * 977;
  const slot = Math.floor(at / every);
  const age = at - slot * every - hash1(slot, seed + salt) * (every - ms);
  return age > 0 && age < ms ? Math.sin((age / ms) * Math.PI) : 0;
}

/** Blink: 0 open .. 1 shut, a 140 ms close every few seconds, offset by the seed. */
export const blinkAmount = (t: number, seed: number): number => bump(t, seed, 3800, 140, 1);

/** An ear twitch, 0..1, a 200 ms bump every few seconds. */
export const twitch = (t: number, seed: number): number => bump(t, seed, 4300, 200, 3);

// ---------------------------------------------------------------------------------------------
// What it does when its owner stands about

export const IDLE_ACTS = ["look", "sniff", "scratch", "stretch", "none"] as const;
export type IdleAct = (typeof IDLE_ACTS)[number];
/** One act at most in each of these. */
export const ACT_EVERY_MS = 5200;
const ACT_MS: Record<IdleAct, number> = { look: 2400, sniff: 2300, scratch: 1500, stretch: 2600, none: 1 };

/** The act `seed`'s pet is in at `t`, and how far through it (0..1). The same on every screen. */
export function idleActAt(t: number, seed: number, out: { act: IdleAct; k: number }): { act: IdleAct; k: number } {
  out.act = "none";
  out.k = 0;
  if (!(t > 0)) return out;
  const at = t + hash1(seed, 11) * ACT_EVERY_MS;
  const slot = Math.floor(at / ACT_EVERY_MS);
  const roll = hash1(slot, seed + 17);
  const act: IdleAct =
    roll < 0.3 ? "look" : roll < 0.52 ? "sniff" : roll < 0.68 ? "scratch" : roll < 0.84 ? "stretch" : "none";
  const k = (at - slot * ACT_EVERY_MS - 600) / ACT_MS[act];
  if (k <= 0 || k >= 1) return out;
  out.act = act;
  out.k = k;
  return out;
}

/** In and out of an act: up over its first fifth, down over its last quarter. */
export const actEnvelope = (k: number): number => smoothstep(k / 0.2) * smoothstep((1 - k) / 0.25);

// ---------------------------------------------------------------------------------------------
// State

/**
 * The floor under the pet, seen from its owner's own space: `drop` below (they hop, hang from a bar), `dx` beside,
 * turned back by `turn` (they bend over). `stride` set: they are on someone's back and it trots at the carrier's pace,
 * behind the carrier's own pet.
 */
export type PetGround = { drop: number; dx: number; turn: number; stride: number | null };

export type Companion = {
  pet: Species;
  /** Which side of the owner it settles on: -1 left, 1 right (the owner's facing mirrored). */
  side: -1 | 1;
  /** Clock in ms; 0 under reduced motion. */
  t: number;
  /** The owner's real clock, for dt (the blink keeps running under reduced motion). */
  now: number;
  seed: number;
  /** The owner's stride, 0..1 (from the animation layer). */
  stride: number;
  seated: boolean;
  floor?: PetGround;
  reducedMotion: boolean;
  coat?: LobbyPetCoat;
  tint?: string | null;
  extra?: LobbyPetExtra;
  size?: LobbyPetSize;
  name?: string | null;
  font?: string;
};

export type State = {
  pos: Follower;
  /** -1..1, eased: the way it faces on screen (through 0 it is turning). */
  face: number;
  /** 0 up .. 1 sitting. */
  sit: number;
  /** 0 awake .. 1 asleep. */
  nap: number;
  /** Seconds the owner has been still. */
  still: number;
  phase: number;
  /** Ears and tail trailing the body: along (behind it is positive) and up and down. */
  drag: Spring;
  bounce: Spring;
  /** The settling squash as it sits, lands or wakes. */
  squash: Spring;
  /** The name tag's opacity. */
  tag: number;
  last: number;
  seen: number;
};

const states = new Map<number, State>();
const FORGET_MS = 10_000;
/** After this long standing still the companion sits. */
const SIT_AFTER_S = 0.7;
/** It naps this long after its owner sits down, or stands still. */
export const NAP_SEATED_S = 9;
export const NAP_STANDING_S = 40;

const SIZE: Record<LobbyPetSize, number> = { small: 0.78, normal: 1, big: 1.24 };

/** Where the companion rests beside its owner, figure space (ground level). */
export const restX = (side: number, stride: number): number => -side * R * (1.45 + 0.4 * clamp01(stride));

const fresh = (c: Companion, x: number): State => ({
  pos: follower(x, 0),
  face: c.side,
  sit: c.stride < 0.05 ? 1 : 0,
  nap: 0,
  still: c.stride < 0.05 ? 2 : 0,
  phase: 0,
  drag: spring(0),
  bounce: spring(0),
  squash: spring(0),
  tag: 1,
  last: c.now,
  seen: c.now,
});
const scratch: State = fresh({ side: 1, stride: 0, now: 0 } as Companion, 0);

function stateFor(c: Companion): State {
  const x = restX(c.side, c.stride);
  if (c.seed === 0) {
    // Stateless: the settled pose for what is asked.
    scratch.pos.x = x;
    scratch.pos.y = scratch.pos.vx = scratch.pos.vy = 0;
    scratch.face = c.side;
    scratch.sit = c.stride < 0.05 ? 1 : 0;
    scratch.phase = c.stride < 0.05 ? 0 : (c.now / 1000) * CADENCE;
    return scratch;
  }
  let st = states.get(c.seed);
  if (!st || c.now - st.seen > 1500) {
    st = fresh(c, x);
    states.set(c.seed, st);
    if (states.size > 96) for (const [k, v] of states) if (c.now - v.seen > FORGET_MS) states.delete(k);
  }
  return st;
}

/** Radians of gait a second at its owner's walking pace: quick little legs. */
const CADENCE = 17;

/** Advances the companion one frame (idempotent if called twice at the same `now`). Exported for tests. */
export function stepCompanion(c: Companion): State {
  const st = stateFor(c);
  if (c.seed === 0) return st;
  const dt = clampDt(c.now - st.last);
  st.last = c.now;
  st.seen = c.now;
  if (dt <= 0) return st;
  const dts = dt / 1000;
  const tx = restX(c.side, c.stride) * (c.floor?.stride != null ? 1.75 : 1);
  if (c.reducedMotion) {
    st.pos.x = tx;
    st.pos.y = 0;
    st.pos.vx = 0;
    st.pos.vy = 0;
    st.face = c.side;
    st.sit = 1;
    st.nap = 0;
    st.drag.x = st.drag.v = st.bounce.x = st.bounce.v = st.squash.x = st.squash.v = 0;
    return st;
  }
  const walking = c.stride > 0.05 && !c.seated;
  st.still = walking ? 0 : st.still + dts;
  followTo(st.pos, tx, 0, 0.22, dt, 170);
  const moving = speedOf(st.pos) > 7;
  // It faces the way it is travelling, else the way its owner faces.
  const want = moving && Math.abs(st.pos.vx) > 6 ? Math.sign(st.pos.vx) : c.side;
  st.face = dampTo(st.face, want, 14, dt);
  // The gait runs with the owner's stride and with the pet's own catching up.
  st.phase += (c.stride * CADENCE + Math.min(speedOf(st.pos) / 5, 14)) * dts;
  if (st.phase > 1e4) st.phase -= Math.floor(st.phase / TAU) * TAU;
  const wantSit = !walking && !moving && st.still > SIT_AFTER_S ? 1 : 0;
  const wasUp = st.sit < 0.5;
  st.sit = dampTo(st.sit, wantSit, wantSit ? 7 : 12, dt);
  if (Math.abs(st.sit - wantSit) < 0.004) st.sit = wantSit;
  // Down with a little bump, up off a nap with a start.
  if (wasUp && st.sit >= 0.5) st.squash.v += 3.4;
  const wantNap = wantSit === 1 && st.still > (c.seated ? NAP_SEATED_S : NAP_STANDING_S) ? 1 : 0;
  if (wantNap === 0 && st.nap > 0.9) st.squash.v -= 7;
  st.nap = dampTo(st.nap, wantNap, wantNap ? 2.4 : 11, dt);
  if (Math.abs(st.nap - wantNap) < 0.004) st.nap = wantNap;
  const go = walkOf(c, st);
  stepSpring(st.drag, go, 120, 11, dts);
  stepSpring(st.bounce, Math.sin(st.phase * 2) * go, 260, 14, dts);
  stepSpring(st.squash, 0, 190, 12, dts);
  st.tag = dampTo(st.tag, walking || moving ? 0 : 1, walking || moving ? 10 : 4, dt);
  return st;
}

/** 0 (standing) .. 1 (at full pace), less while it sits. */
const walkOf = (c: Companion, st: State) => clamp01(c.stride + speedOf(st.pos) / 40) * (1 - st.sit);

/** How many companions have state (tests). */
export const companionCount = (): number => states.size;
export const forgetCompanions = (): void => states.clear();

// ---------------------------------------------------------------------------------------------
// Pose and drawing

const pose: PetPose = {
  t: 0,
  seed: 0,
  walk: 0,
  phase: 0,
  sit: 0,
  nap: 0,
  breath: 0,
  shut: 0,
  ear: 0,
  look: 0,
  sniff: 0,
  scratch: 0,
  stretch: 0,
  yawn: 0,
  drag: 0,
  bounce: 0,
  hat: false,
};
const HATS: ReadonlySet<LobbyPetExtra> = new Set(["party-hat", "hard-hat", "crown"]);
const act = { act: "none" as IdleAct, k: 0 };

/** The pose of `c`'s pet this frame, from its state and the shared clock. */
export function petPose(c: Companion, st: State): PetPose {
  const still = c.reducedMotion || c.seed === 0;
  const settled = still ? 0 : st.sit * (1 - st.nap);
  idleActAt(still ? 0 : c.now, c.seed, act);
  const env = act.act === "none" || st.still < 1.6 ? 0 : actEnvelope(act.k) * settled;
  pose.t = still ? 0 : c.t;
  pose.seed = c.seed % 97;
  pose.walk = walkOf(c, st);
  pose.phase = st.phase;
  pose.nap = st.nap;
  pose.stretch = act.act === "stretch" ? env : 0;
  pose.yawn = act.act === "stretch" ? clamp01(Math.sin(clamp01((act.k - 0.3) / 0.5) * Math.PI)) * settled : 0;
  // It gets up for a stretch, and lies all the way down for a nap.
  pose.sit = st.sit * (1 - pose.stretch) * (1 - st.nap);
  pose.scratch = act.act === "scratch" ? env : 0;
  pose.sniff = act.act === "sniff" ? env : 0;
  const glance = still ? 0 : Math.sin(c.t / 2100 + c.seed) * 0.25;
  pose.look = act.act === "look" ? env * (act.k < 0.5 ? 1 : -0.7) : glance * settled;
  pose.breath = still ? 0 : Math.sin(c.t / (430 + st.nap * 420)) * (1 + st.nap * 0.8);
  pose.shut = Math.max(blinkAmount(c.now, c.seed), smoothstep(st.nap * 1.4), pose.yawn * 0.9);
  pose.ear = still ? 0 : twitch(c.now, c.seed);
  pose.drag = st.drag.x;
  pose.bounce = st.bounce.x;
  pose.hat = c.extra !== undefined && HATS.has(c.extra);
  return pose;
}

/** Draws the companion at its follow spot, in the figure's space. Call before the body. */
export function drawCompanion(ctx: Ctx, c: Companion): void {
  const st = stepCompanion(c);
  const p = petPose(c, st);
  const size = SIZE[c.size ?? "normal"];
  const look = PETS[c.pet];
  const coat = coatOf(c.pet, c.coat ?? "natural", c.tint ?? null);
  ctx.save();
  if (c.floor) {
    if (c.floor.turn !== 0) {
      ctx.translate(0, R * 0.2);
      ctx.rotate(-c.floor.turn);
      ctx.translate(0, -R * 0.2);
    }
    ctx.translate(c.floor.dx, c.floor.drop);
  }
  ctx.translate(st.pos.x - (size - 1) * c.side * 4, GROUND + st.pos.y);
  // A hard contact shadow, smaller as the pet lifts off.
  const lift = look.lift?.(p) ?? 0;
  const k = size * (1 - Math.min(0.35, lift * 0.06));
  ctx.fillStyle = CEL_CONTACT(0.2);
  ctx.beginPath();
  ctx.ellipse(0, 0.3, look.width * k, 2 * k, 0, 0, TAU);
  ctx.fill();
  ctx.save();
  // Eased turn: the flip passes through a narrow moment instead of popping.
  const face = c.seed === 0 ? c.side : st.face;
  const flip = Math.abs(face) < 0.12 ? 0.12 * Math.sign(face || 1) : face;
  const sq = Math.max(-0.16, Math.min(0.16, st.squash.x));
  ctx.scale(flip * size * (1 + sq * 0.6), size * (1 - sq));
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const mount = look.draw(ctx, p, coat);
  if (coat.stars) stars(ctx, mount.bx, mount.by, mount.br, p.t);
  if (c.extra && c.extra !== "none") drawPetExtra(ctx, c.extra, mount, p);
  ctx.restore();
  if (st.nap > 0.6 && p.t > 0) snore(ctx, mount.hx * flip * size, mount.hy * size - 5, p.t, (st.nap - 0.6) / 0.4);
  if (c.name && c.seed !== 0 && st.tag > 0.02) nameTag(ctx, c.name, c.font, st.tag);
  ctx.restore();
}

/** Specks of light on a galaxy coat, twinkling in turn. */
function stars(ctx: Ctx, x: number, y: number, r: number, t: number) {
  ctx.fillStyle = "#fff3c4";
  for (let i = 0; i < 5; i++) {
    const s = 0.34 + 0.24 * (t ? Math.sin(t / 420 + i * 2.1) : 0.5);
    const a = i * 2.4;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * (0.25 + i * 0.12), y + Math.sin(a) * r * (0.2 + i * 0.08) - r * 0.1, s, 0, TAU);
    ctx.fill();
  }
}

/** Little z's drifting up from a sleeping head. Not mirrored with the pet, so they read. */
function snore(ctx: Ctx, x: number, y: number, t: number, k: number) {
  ctx.strokeStyle = "#5b6b8f";
  for (let i = 0; i < 2; i++) {
    const p = (t / 2600 + i * 0.5) % 1;
    const s = 1 + p * 1.1;
    const zx = x + 2 + p * 3 + Math.sin(p * 6 + i) * 0.8;
    const zy = y - p * 8;
    const a = ctx.globalAlpha;
    ctx.globalAlpha = a * k * Math.sin(p * Math.PI) * 0.9;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(zx - s, zy - s);
    ctx.lineTo(zx + s, zy - s);
    ctx.lineTo(zx - s, zy + s);
    ctx.lineTo(zx + s, zy + s);
    ctx.stroke();
    ctx.globalAlpha = a;
  }
}

/** The name's height on screen, in CSS pixels, when the room is zoomed out too far for it to scale. */
const TAG_PX = 9.5;

/** The pet's name under its feet, while it is not on the move. Never smaller than it can be read. */
function nameTag(ctx: Ctx, name: string, font: string | undefined, k: number) {
  const a = ctx.globalAlpha;
  const m = typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
  const px = m && typeof m.d === "number" ? Math.hypot(m.c, m.d) : 0;
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const size = px > 0 ? Math.min(10, Math.max(5, (TAG_PX * dpr) / px)) : 5;
  const y = 3.2 + size * 0.62;
  ctx.globalAlpha = a * k;
  ctx.font = canvasFont(font ?? "sans-serif", size, 700);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = size * 0.36;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(255,255,255,0.92)";
  ctx.strokeText(name, 0, y);
  ctx.fillStyle = "#2b2932";
  ctx.fillText(name, 0, y);
  ctx.globalAlpha = a;
}
