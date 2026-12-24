import {
  AVATAR_RADIUS,
  type LobbyPet,
  type LobbyPetCoat,
  type LobbyPetExtra,
  type LobbyPetSize,
  WALK_SPEED,
} from "@plaza/contracts";
import { celShadow } from "./cel";
import {
  BODIES,
  createWalker,
  downShare,
  followOwner,
  pickSpot,
  placeWalker,
  resetTrail,
  STILL,
  towWalker,
  type Ground,
  type Lead,
  type Walker,
} from "./companion-walk";
import { angleDiff, clampDt, dampTo, follower, followTo, type Follower } from "./ease";
import { coatOf } from "./figure-pets-coats";
import { drawPetExtra } from "./figure-pets-wear";
import { PETS, type PetPose } from "./figure-pets-draw";
import { canvasFont } from "./lobby-font";
import { FLOOR } from "./pets-motion";
import { clamp, clamp01, hash1, smoothstep, spring, stepSpring, type Spring } from "./procedural";

/**
 * The companion pet: what it is up to, and how that becomes a pose. How it gets about and where its feet
 * stand are in `companion-walk.ts`, who has one in the room in `companion-layer.ts`; the species are drawn
 * in `figure-pets-draw.ts`, their coats are in `figure-pets-coats.ts` and what they wear in
 * `figure-pets-wear.ts`.
 *
 * A pet keeps a little state per person (`seed`). In a room it has a place of its own and goes after its
 * owner (`Companion.at`); in the previews, where the owner walks on the spot, it is towed along beside
 * them over ground of its own. Either way its gait comes from the ground it covers, and springs drag its
 * ears and tail after its body. When the owner stops it sits; then, on a beat every screen shares (the
 * clock and the seed), it looks about, at its owner or whoever is near, sniffs, scratches, grooms, shakes
 * itself or gets up for a stretch. After a while it lies down, and naps when its owner sits, sleeps or is
 * away; it wakes with a start when they leave. It hops when they hop and minds their emotes. Without a
 * `seed` (the customiser's thumbnails) it is stateless and shows its settled pose. Reduced motion keeps
 * the blink and plain following.
 */

type Ctx = CanvasRenderingContext2D;
type Species = Exclude<LobbyPet, "none">;
const R = AVATAR_RADIUS;
/** Where the floor is in figure space, under the feet (matches `FEET_Y`). */
const GROUND = R * 0.92;
const TAU = Math.PI * 2;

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

export const IDLE_ACTS = ["look", "sniff", "scratch", "stretch", "shake", "groom", "none"] as const;
export type IdleAct = (typeof IDLE_ACTS)[number];
/** One act at most in each of these. */
export const ACT_EVERY_MS = 5200;
const ACT_MS: Record<IdleAct, number> = {
  look: 2400,
  sniff: 2300,
  scratch: 1500,
  stretch: 2600,
  shake: 1300,
  groom: 3200,
  none: 1,
};

/** The act `seed`'s pet is in at `t`, and how far through it (0..1). The same on every screen. */
export function idleActAt(t: number, seed: number, out: { act: IdleAct; k: number }): { act: IdleAct; k: number } {
  out.act = "none";
  out.k = 0;
  if (!(t > 0)) return out;
  const at = t + hash1(seed, 11) * ACT_EVERY_MS;
  const slot = Math.floor(at / ACT_EVERY_MS);
  const roll = hash1(slot, seed + 17);
  const act: IdleAct =
    roll < 0.2
      ? "look"
      : roll < 0.36
        ? "sniff"
        : roll < 0.48
          ? "scratch"
          : roll < 0.62
            ? "stretch"
            : roll < 0.7
              ? "shake"
              : roll < 0.86
                ? "groom"
                : "none";
  const k = (at - slot * ACT_EVERY_MS - 600) / ACT_MS[act];
  if (k <= 0 || k >= 1) return out;
  out.act = act;
  out.k = k;
  return out;
}

/** In and out of an act: up over its first fifth, down over its last quarter. */
export const actEnvelope = (k: number): number => smoothstep(k / 0.2) * smoothstep((1 - k) / 0.25);

/** What its owner does that it minds: a cheerful or a sad emote, a greeting, a yawn, a pat. */
export type Mood = "joy" | "sad" | "hello" | "sleepy" | "pat";
const JOY_HOP_MS = 430;

/** How high it hops, 0..1, `age` ms after something cheerful: two hops, starting when `seed` gets round to it. */
export function joyHop(age: number, seed: number): number {
  const k = (age - 140 - hash1(seed, 23) * 240) / JOY_HOP_MS;
  if (!(k > 0) || k >= 2) return 0;
  const u = k % 1;
  return 4 * u * (1 - u) * (k < 1 ? 1 : 0.7);
}

// ---------------------------------------------------------------------------------------------
// State

export type Companion = {
  pet: Species;
  /** Which way the owner faces: 1 right, -1 left (it settles behind them). */
  side: -1 | 1;
  /** Clock in ms; 0 under reduced motion. */
  t: number;
  /** The owner's real clock, for dt (the blink keeps running under reduced motion). */
  now: number;
  seed: number;
  /** The owner's stride, 0..1 (from the animation layer): how fast it is towed where there is no `at`. */
  stride: number;
  seated: boolean;
  /** The owner's place in the room and what the pet walks among; without it, it is towed along beside them. */
  at?: { x: number; y: number };
  ground?: Ground | null;
  /** How many places behind it keeps: riders' pets run after the carrier's own. */
  place?: number;
  /** The owner is asleep or away. */
  asleep?: boolean;
  /** What the owner shows, and for how long already (ms); how long ago they hopped. */
  mood?: Mood | null;
  moodMs?: number;
  hopMs?: number | null;
  /** Something near that catches its eye, in the room. */
  heed?: { x: number; y: number } | null;
  /** How closely it is seen: 0 not at all (it only keeps up), 1 small, 2 close by. */
  detail?: 0 | 1 | 2;
  reducedMotion: boolean;
  coat?: LobbyPetCoat;
  tint?: string | null;
  extra?: LobbyPetExtra;
  size?: LobbyPetSize;
  name?: string | null;
  font?: string;
};

export type State = {
  walk: Walker;
  /** From its owner to it, where it is towed. */
  tie: Follower;
  /** Which way it points at rest: its owner's way, once they have kept to it a moment. */
  side: number;
  sideFor: number;
  /** 0 up .. 1 sitting, and 0 .. 1 lying down with its head up. */
  sit: number;
  lie: number;
  /** 0 awake .. 1 asleep. */
  nap: number;
  /** Seconds the owner has been still. */
  still: number;
  /** Ears and tail trailing the body: along (behind it is positive) and up and down. */
  drag: Spring;
  bounce: Spring;
  /** The body tipping back as it sets off and forward as it stops. */
  tip: Spring;
  /** The settling squash as it sits, lands or wakes. */
  squash: Spring;
  /** Its head turned from its body, radians. */
  gaze: Spring;
  /** How pleased it is, 0..1: the tail says so. */
  joy: number;
  /** A hop of its own (its owner's, an emote), 0..1, and the last frame's. */
  hop: number;
  /** Wings: where in the beat, and how strong (they glide between beats). */
  flap: number;
  beat: number;
  /** Off the ground, 0..1, for what flies, floats or swims. */
  air: number;
  /** The name tag's opacity. */
  tag: number;
  last: number;
  seen: number;
};

const states = new Map<number, State>();
const FORGET_MS = 10_000;
/** After this long standing still the companion sits. */
const SIT_AFTER_S = 0.7;
/** It lies down, then naps, this long after its owner sits down, stands still or drops off. */
export const LIE_SEATED_S = 5;
export const LIE_STANDING_S = 16;
export const NAP_SEATED_S = 9;
export const NAP_STANDING_S = 40;
export const NAP_ASLEEP_S = 3;

const SIZE: Record<LobbyPetSize, number> = { small: 0.78, normal: 1, big: 1.24 };
const sizeOf = (c: Companion): number => SIZE[c.size ?? "normal"];

/** Where a towed companion rests beside its owner, figure space (ground level). */
export const restX = (side: number, stride: number): number => -side * R * (1.45 + 0.4 * clamp01(stride));

const fresh = (): State => ({
  walk: createWalker(),
  tie: follower(),
  side: 1,
  sideFor: 0,
  sit: 0,
  lie: 0,
  nap: 0,
  still: 0,
  drag: spring(0),
  bounce: spring(0),
  tip: spring(0),
  squash: spring(0),
  gaze: spring(0),
  joy: 0,
  hop: 0,
  flap: 0,
  beat: 0,
  air: 0,
  tag: 1,
  last: 0,
  seen: 0,
});
const scratch: State = fresh();

const lead: Lead = { x: 0, y: 0, side: 1, beside: 0, heel: 0, ready: 1, size: 1, ground: null };
function leadBy(c: Companion, st: State): Lead {
  const size = sizeOf(c);
  const place = c.place ?? 1;
  lead.x = c.at!.x;
  lead.y = c.at!.y;
  lead.side = st.side;
  lead.beside = (R * 1.3 + 5 * size + (PETS[c.pet].back ?? 0)) * place;
  lead.heel = (26 + 9 * size) * place;
  // Up first, then off.
  lead.ready = Math.max(0.05, 1 - smoothstep(Math.max(st.sit, st.lie, st.nap) * 1.5));
  lead.size = size;
  lead.ground = c.ground ?? null;
  return lead;
}

/** Puts it down beside its owner, settled when they stand still. */
function settle(st: State, c: Companion): void {
  const w = st.walk;
  const calm = c.stride < 0.05;
  st.side = c.side;
  st.sideFor = 0;
  st.sit = calm ? 1 : 0;
  st.lie = st.nap = st.joy = st.hop = st.air = 0;
  st.still = calm ? 2 : 0;
  st.drag.x = st.drag.v = st.bounce.x = st.bounce.v = st.tip.x = st.tip.v = st.squash.x = st.squash.v = 0;
  st.gaze.x = st.gaze.v = 0;
  st.tag = 1;
  st.tie.x = restX(c.side, c.stride);
  st.tie.y = st.tie.vx = st.tie.vy = 0;
  let x = st.tie.x;
  let y = 0;
  if (c.at) {
    resetTrail(w, c.at.x, c.at.y);
    w.x = c.at.x - c.side * 40;
    w.y = c.at.y;
    pickSpot(w, c.ground ?? null, c.at.x, c.at.y, c.side, leadBy(c, st).beside);
    x = c.at.x + w.spotX;
    y = c.at.y + w.spotY;
  } else resetTrail(w, 0, 0);
  placeWalker(w, BODIES[c.pet], x, y, c.side < 0 ? Math.PI : 0, sizeOf(c));
}

/** Its state key: a preview that walks without a seed keeps one of its own. */
const keyOf = (c: Companion): number => (c.seed === 0 && c.stride > 0.05 && !c.reducedMotion ? -1 : c.seed);

function stateFor(c: Companion): State {
  const key = keyOf(c);
  if (key === 0) {
    settle(scratch, c);
    scratch.last = scratch.seen = c.now;
    return scratch;
  }
  let st = states.get(key);
  if (!st || !(c.now - st.seen < 1500)) {
    if (!st) states.set(key, (st = fresh()));
    st.last = st.seen = c.now;
    settle(st, c);
    if (states.size > 96) for (const [k, v] of states) if (c.now - v.seen > FORGET_MS) states.delete(k);
  }
  return st;
}

/** Advances the companion one frame (idempotent if called twice at the same `now`). */
export function stepCompanion(c: Companion): State {
  const st = stateFor(c);
  if (st === scratch) return st;
  const dt = clampDt(c.now - st.last);
  st.last = c.now;
  st.seen = c.now;
  if (dt <= 0) return st;
  const dts = dt / 1000;
  const w = st.walk;
  const body = BODIES[c.pet];
  const calm = c.reducedMotion;
  if (c.side === st.side) st.sideFor = 0;
  else if ((st.sideFor += dts) > (c.at ? 0.45 : 0)) st.side = c.side;

  if (c.at) {
    if (followOwner(w, body, leadBy(c, st), dts)) settle(st, c);
  } else if (calm) {
    settle(st, c);
    st.sit = 1;
    return st;
  } else {
    const was = st.tie.x;
    followTo(st.tie, restX(c.side, c.stride), 0, 0.22, dt, 170);
    const along = c.seated ? 0 : c.side * c.stride * WALK_SPEED;
    w.ox += along * dts;
    towWalker(w, body, along + (st.tie.x - was) / dts, c.side, sizeOf(c), dts);
    w.x = w.ox + st.tie.x;
  }

  const moving = w.speed > STILL || (c.at !== undefined && w.eager);
  const walking = c.at ? w.pace > 26 : c.stride > 0.05 && !c.seated;
  st.still = walking ? 0 : st.still + dts;
  const glad = c.mood === "joy" || c.mood === "hello" || c.mood === "pat";
  if (glad && !calm && (c.moodMs ?? 0) < 1_600 && !c.asleep) st.still = Math.min(st.still, SIT_AFTER_S + 1);
  const wantSit = !walking && !moving && st.still > SIT_AFTER_S ? 1 : 0;
  const wasUp = st.sit < 0.5;
  st.sit = dampTo(st.sit, wantSit, wantSit ? 7 : 14, dt);
  if (Math.abs(st.sit - wantSit) < 0.004) st.sit = wantSit;
  const lieAfter = c.seated || c.asleep ? LIE_SEATED_S : LIE_STANDING_S;
  const wantLie = wantSit === 1 && !calm && st.still > (c.asleep ? 1.5 : lieAfter) ? 1 : 0;
  st.lie = settleAt(dampTo(st.lie, wantLie, wantLie ? 3.2 : 12, dt), wantLie);
  const napAfter = c.asleep ? NAP_ASLEEP_S : c.seated ? NAP_SEATED_S : NAP_STANDING_S;
  const wantNap = wantSit === 1 && !calm && st.still > napAfter ? 1 : 0;
  // Down with a little bump, up off a nap with a start.
  if (wasUp && st.sit >= 0.5) st.squash.v += 3.4;
  if (wantNap === 0 && st.nap > 0.9) st.squash.v -= 7;
  st.nap = settleAt(dampTo(st.nap, wantNap, wantNap ? 2.4 : 12, dt), wantNap);
  if (c.detail === 0) return st;

  st.tag = dampTo(st.tag, walking || moving ? 0 : 1, walking || moving ? 10 : 4, dt);
  if (calm) return st;

  const seed = c.seed;
  const go = goOf(st);
  // A hop with its owner, a beat late, and for joy.
  const hopAge = (c.hopMs ?? -1) - 90 - hash1(seed, 29) * 110;
  let hop = hopAge > 0 && hopAge < 420 ? (4 * hopAge * (420 - hopAge)) / (420 * 420) : 0;
  if (c.mood === "joy" && st.nap < 0.5) hop = Math.max(hop, joyHop(c.moodMs ?? 0, seed) * 0.8);
  // Turning about on the spot is a little hop round.
  if (body.feet !== 0) hop = Math.max(hop, Math.min(0.3, Math.abs(w.yaw.v) / 40) * (1 - go));
  if (hop === 0 && st.hop > 0) st.squash.v += 2.6;
  st.hop = hop;
  st.joy = dampTo(st.joy, glad ? 1 : walking ? 0.55 : 0.16, glad ? 7 : 0.7, dt);
  stepSpring(st.drag, go * (0.55 + 0.45 * clamp01(w.speed / WALK_SPEED)), 120, 11, dts);
  const step = body.feet === 0 ? 0 : Math.sin(w.phase * TAU * (body.feet === 1 || w.gait > 1.5 ? 1 : 2));
  stepSpring(st.bounce, step * go - hop * 1.2, 260, 14, dts);
  stepSpring(st.tip, clamp(w.pull / 1_100, -1, 1), 130, 13, dts);
  stepSpring(st.squash, 0, 190, 12, dts);
  stepSpring(st.gaze, gazeAt(c, st, go), 95, 16, dts);
  if (body.feet === 0) {
    const up = go > 0.02 || w.eager ? 1 : 0;
    st.air = settleAt(dampTo(st.air, up, up ? 7 : 4.2, dt), up);
    // A few strong beats, then a glide; hard at it while it speeds up or brakes.
    const beat = clamp01(0.5 + 0.75 * Math.sin(c.now / 420 + seed) + Math.abs(st.tip.x) * 0.9);
    st.beat = dampTo(st.beat, up ? 0.25 + 0.75 * smoothstep(beat) : 0.3, 8, dt);
    const flies = body.plan === "fly";
    st.flap += dts * (up ? (flies ? 11 + 7 * st.beat : 6) : flies ? 4.4 : 2.4);
    if (st.flap > 1e4) st.flap -= Math.floor(st.flap / TAU) * TAU;
  }
  return st;
}

const settleAt = (v: number, want: number): number => (Math.abs(v - want) < 0.004 ? want : v);

/** 0 (standing) .. 1 (on the go), less while it sits. */
const goOf = (st: State): number => st.walk.go * (1 - st.sit);

/** Where its head wants to point off its body, radians: its owner, whoever is near, or nothing much. */
function gazeAt(c: Companion, st: State, go: number): number {
  if (st.nap > 0.3) return 0;
  const w = st.walk;
  const at = c.now + hash1(c.seed, 41) * 3_400;
  const slot = Math.floor(at / 3_400);
  const roll = hash1(slot, c.seed + 43);
  const own = c.mood != null || roll < (go > 0.3 ? 0.25 : 0.42);
  const heed = !own && roll < 0.78 ? c.heed : null;
  if (!own && !heed) return go > 0.3 ? 0 : keepFace(w.yaw.x, (hash1(slot, c.seed + 47) * 2 - 1) * 0.7);
  const dx = own ? (c.at ? w.ox - w.x : -st.tie.x) : heed!.x - w.x;
  const dy = own ? (c.at ? w.oy - w.y : 0) : heed!.y - w.y;
  const by = angleDiff(w.yaw.x, Math.atan2(dy / FLOOR, dx));
  return keepFace(w.yaw.x, clamp(by, -1.15, 1.15)) * (go > 0.3 ? 0.5 : 1);
}

/** A head turned from a body at `yaw` stops in profile: it never turns its face quite away from us. */
function keepFace(yaw: number, by: number): number {
  const low = Math.min(0, Math.sin(yaw)) - 0.3;
  return Math.sin(yaw + by) < low ? by * 0.3 : by;
}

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
  run: 0,
  sit: 0,
  lie: 0,
  nap: 0,
  breath: 0,
  shut: 0,
  ear: 0,
  look: 0,
  sniff: 0,
  scratch: 0,
  stretch: 0,
  shake: 0,
  groom: 0,
  yawn: 0,
  pat: 0,
  wag: 0,
  drag: 0,
  bounce: 0,
  tip: 0,
  hat: false,
  f: 1,
  e: 0,
  head: 0,
  feet: new Float32Array(12),
  near: 1,
  hop: 0,
  crouch: 0,
  air: 0,
  flap: 0,
  beat: 0,
  roll: 0,
  lite: false,
};
const HATS: ReadonlySet<LobbyPetExtra> = new Set(["party-hat", "hard-hat", "crown"]);
const act = { act: "none" as IdleAct, k: 0 };

/** The pose of `c`'s pet this frame, from its state and the shared clock. */
export function petPose(c: Companion, st: State): PetPose {
  const w = st.walk;
  const body = BODIES[c.pet];
  const size = sizeOf(c);
  const still = c.reducedMotion || st === scratch;
  const settled = still ? 0 : st.sit * (1 - st.nap);
  idleActAt(still || c.mood ? 0 : c.now, c.seed, act);
  const env = act.act === "none" || st.still < 1.6 ? 0 : actEnvelope(act.k) * settled;
  // Lying down it only looks about and grooms.
  const up = env * (1 - st.lie);
  pose.t = still ? 0 : c.t;
  pose.seed = c.seed % 97;
  pose.walk = goOf(st);
  pose.phase = (w.phase - Math.floor(w.phase)) * TAU;
  pose.run = clamp01(w.gait - 1);
  pose.nap = st.nap;
  pose.lie = st.lie * (1 - st.nap);
  pose.stretch = act.act === "stretch" ? up : 0;
  const tired = c.mood === "sleepy" && !still ? smoothstep(((c.moodMs ?? 0) - 500) / 300) * settled : 0;
  pose.yawn = Math.max(
    act.act === "stretch" ? clamp01(Math.sin(clamp01((act.k - 0.3) / 0.5) * Math.PI)) * settled : 0,
    tired * clamp01(Math.sin(clamp01(((c.moodMs ?? 0) - 500) / 1_500) * Math.PI)),
  );
  // It gets up for a stretch, a shake or a hop, and lies all the way down for a nap.
  pose.hop = st.hop;
  pose.shake = act.act === "shake" ? up : 0;
  pose.sit =
    st.sit *
    (1 - pose.stretch) *
    (1 - st.nap) *
    (1 - pose.lie) *
    (1 - pose.shake * 0.8) *
    (1 - Math.min(1, st.hop * 4));
  pose.lie *= 1 - Math.min(1, st.hop * 4);
  pose.scratch = act.act === "scratch" ? up : 0;
  pose.sniff = act.act === "sniff" ? up : 0;
  pose.groom = act.act === "groom" ? env : 0;
  pose.pat =
    c.mood === "pat" && !still ? smoothstep((c.moodMs ?? 0) / 200) * smoothstep((1_900 - (c.moodMs ?? 0)) / 300) : 0;
  const glance = still ? 0 : Math.sin(c.t / 2100 + c.seed) * 0.25;
  const seeks = still || c.mood == null ? 0 : c.mood === "sad" ? -0.3 : 0.6;
  pose.look = act.act === "look" ? env * (act.k < 0.5 ? 1 : -0.7) : (glance + seeks) * settled;
  pose.breath = still ? 0 : Math.sin(c.t / (430 + st.nap * 420 - pose.run * 260)) * (1 + st.nap * 0.8);
  pose.shut = Math.max(blinkAmount(c.now, c.seed), smoothstep(st.nap * 1.4), pose.yawn * 0.9, pose.pat * 0.95);
  pose.shut = Math.max(pose.shut, pose.shake * 0.9, pose.scratch * 0.5);
  pose.ear = still ? 0 : twitch(c.now, c.seed);
  pose.wag = still ? 0.3 : st.joy;
  pose.drag = st.drag.x;
  pose.bounce = st.bounce.x;
  pose.tip = st.tip.x;
  pose.hat = c.extra !== undefined && HATS.has(c.extra);
  pose.air = st.air * (1 - st.nap);
  pose.flap = still ? 0 : st.flap;
  pose.beat = st.beat;
  pose.roll = (w.phase * w.stride) / size;
  pose.lite = c.detail === 1;
  pointPose(w, st.gaze.x);

  // Feet from the room into its own space: mirrored with it, at its size.
  const m = mirrorOf(w);
  pose.near = m > 0 ? 1 : 0;
  for (let i = 0; i < 4; i++) {
    pose.feet[i * 3] = (m * w.rel[i * 2]!) / size;
    pose.feet[i * 3 + 1] = w.rel[i * 2 + 1]! / size;
    pose.feet[i * 3 + 2] = w.z[i]! / size;
  }
  pose.crouch = 0;
  if (body.feet === 1) {
    // One big foot: low as it lands and again before it leaps, then up and over.
    const swing = w.swing[0]!;
    const down = downShare(body, w.stride, size);
    const q = pose.phase / TAU / down;
    pose.crouch = swing < 0 ? pose.walk * (0.35 + 0.65 * Math.abs(Math.cos(clamp01(q) * Math.PI))) : 0;
    pose.air = swing < 0 ? 0 : Math.sin(clamp01(swing) * Math.PI);
    // Up as it leaves, down as it comes in.
    pose.phase = swing < 0 ? 0 : clamp01(swing) * Math.PI;
  }
  return pose;
}

/** Its left and right on screen: 1 pointing right, -1 left. */
export const mirrorOf = (w: Walker): 1 | -1 => (Math.cos(w.yaw.x) < 0 ? -1 : 1);

function pointPose(w: Walker, gaze: number) {
  const m = mirrorOf(w);
  pose.f = Math.abs(Math.cos(w.yaw.x));
  pose.e = Math.sin(w.yaw.x);
  const h = w.yaw.x + gaze;
  pose.head = angleDiff(0, m > 0 ? h : Math.PI - h);
}

/** Draws the companion of an owner who stands at the origin, in the figure's space. Call before the body. */
export function drawCompanion(ctx: Ctx, c: Companion): void {
  const st = stepCompanion(c);
  const size = sizeOf(c);
  const back = (PETS[c.pet].back ?? 0) * size * Math.cos(st.walk.yaw.x);
  paintCompanion(ctx, c, st, st.walk.x - st.walk.ox - (size - 1) * c.side * 4 - back, st.walk.y);
}

/** Draws it with its feet on the floor of an owner at (x, y): the origin being where its owner's middle is. */
export function paintCompanion(ctx: Ctx, c: Companion, st: State, x: number, y: number): void {
  const p = petPose(c, st);
  const size = sizeOf(c);
  const look = PETS[c.pet];
  const body = BODIES[c.pet];
  const coat = coatOf(c.pet, c.coat ?? "natural", c.tint ?? null);
  const w = st.walk;
  const m = mirrorOf(w);
  ctx.save();
  ctx.translate(x, y + GROUND);
  let up = p.hop * 6.5 * size;
  if (body.feet === 1) {
    ctx.translate(w.rel[0]!, w.rel[1]!);
    up += w.z[0]!;
  }
  // A hard contact shadow, smaller as the pet lifts off, narrower end on.
  const lift = (look.lift?.(p) ?? 0) + up / size;
  const k = size * (1 - Math.min(0.4, lift * 0.05));
  celShadow(
    ctx,
    0,
    0.3,
    look.width * k * (0.62 + 0.38 * p.f),
    (2 + 1.2 * (1 - p.f)) * k,
    0.2,
    look.width * size * 1.9,
    lift * size,
  );
  if (up > 0) ctx.translate(0, -up);
  ctx.save();
  const sq = clamp(st.squash.x - Math.min(0.12, p.hop * 0.14), -0.16, 0.16);
  if (p.shake > 0) ctx.transform(1, 0, Math.sin(p.t / 26) * 0.13 * p.shake, 1, 0, 0);
  ctx.scale(m * size * (1 + sq * 0.6), size * (1 - sq));
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const mount = look.draw(ctx, p, coat);
  if (coat.stars && !p.lite) stars(ctx, mount.bx, mount.by, mount.br, p.t);
  if (c.extra && c.extra !== "none") drawPetExtra(ctx, c.extra, mount, p);
  ctx.restore();
  if (st.nap > 0.6 && p.t > 0) snore(ctx, mount.hx * m * size, mount.hy * size - 5, p.t, (st.nap - 0.6) / 0.4);
  ctx.restore();
  if (c.name && st !== scratch && st.tag > 0.02) {
    ctx.save();
    ctx.translate(x, y + GROUND);
    nameTag(ctx, c.name, c.font, st.tag);
    ctx.restore();
  }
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
