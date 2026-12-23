import { AVATAR_RADIUS, type LobbyAura, type LobbyPet } from "@plaza/contracts";
import { clampDt, dampTo, follower, followTo, speedOf, type Follower } from "./ease";
import { alpha, shade } from "./figure-kit";
import { clamp01, hash1 } from "./procedural";

/**
 * What a figure carries around it: the aura behind and around it, and the little companion pet
 * that trots along beside it. Both are drawn in the figure's own space (origin at its centre,
 * ground at `GROUND`), in the same style as the rest of the upgraded lobby: rounded volumes lit
 * from the upper left with a light rim and a soft shade underneath, a contact shadow, one palette.
 *
 * The aura is two passes: `drawAuraBack` before the body, and `drawAuraFront` after it for the
 * parts that orbit in front (sparkles, leaves), so they pass over the person and then behind
 * instead of always sitting behind.
 *
 * The companion has a little state per person (`seed`): a critically damped follower, so it trails
 * a step behind while its owner walks, crosses behind them when they turn instead of popping to the
 * other side, turns to face its way with an eased flip, and sits down a moment after they stop. It
 * breathes, blinks, flicks an ear and swings its tail from the clock. Without a `seed` (the
 * customiser's thumbnails) it is stateless and shows its settled pose. Reduced motion shows it
 * sitting still with no motion except the (kept) blink.
 */

type Ctx = CanvasRenderingContext2D;
const R = AVATAR_RADIUS;
const TAU = Math.PI * 2;
/** Where the floor is in figure space, under the feet (matches `FEET_Y`). */
const GROUND = R * 0.92;
const INK = "#1d1a1c";
const PINK = "#f2a3b3";

// ---------------------------------------------------------------------------------------------
// Pure motion maths (tested)

/** 0 to 1 to 0 over a particle's life, with a soft fade in and a longer fade out. */
export const lifeEnvelope = (p: number): number => clamp01(Math.min(p / 0.2, (1 - p) / 0.3));

/** A particle's life phase, 0..1, for the `i`-th of `n` on a `period` ms loop; never zero-alpha at `t = 0`. */
export function lifePhase(t: number, period: number, i: number, n: number): number {
  const p = (t / period + i / n + 0.15) % 1;
  return p < 0 ? p + 1 : p;
}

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
// Companion state

export type Companion = {
  pet: Exclude<LobbyPet, "none">;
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
  reducedMotion: boolean;
};

type State = {
  pos: Follower;
  /** -1..1, eased: the way it faces on screen (through 0 it is turning). */
  face: number;
  /** 0 up .. 1 sitting. */
  sit: number;
  /** Seconds the owner has been still. */
  still: number;
  phase: number;
  last: number;
  seen: number;
};

const states = new Map<number, State>();
const scratch: State = { pos: follower(), face: 1, sit: 0, still: 0, phase: 0, last: 0, seen: 0 };
const FORGET_MS = 10_000;
/** After this long standing still the companion sits. */
const SIT_AFTER_S = 0.7;

/** Where the companion rests beside its owner, figure space (ground level). */
export const restX = (side: number, stride: number): number => -side * R * (1.45 + 0.4 * clamp01(stride));

function stateFor(c: Companion): State {
  const x = restX(c.side, c.stride);
  const keyed = c.seed !== 0;
  if (!keyed) {
    // Stateless: the settled pose for what is asked.
    scratch.pos = follower(x, 0);
    scratch.face = c.side;
    scratch.sit = c.stride < 0.05 ? 1 : 0;
    scratch.still = 99;
    scratch.phase = 0;
    return scratch;
  }
  let st = states.get(c.seed);
  if (!st || c.now - st.seen > 1500) {
    st = {
      pos: follower(x, 0),
      face: c.side,
      sit: c.stride < 0.05 ? 1 : 0,
      still: c.stride < 0.05 ? 99 : 0,
      phase: 0,
      last: c.now,
      seen: c.now,
    };
    states.set(c.seed, st);
    if (states.size > 96) for (const [k, v] of states) if (c.now - v.seen > FORGET_MS) states.delete(k);
  }
  return st;
}

/** Advances the companion one frame (idempotent if called twice at the same `now`). Exported for tests. */
export function stepCompanion(c: Companion): State {
  const st = stateFor(c);
  if (c.seed === 0) return st;
  const dt = clampDt(c.now - st.last);
  st.last = c.now;
  st.seen = c.now;
  if (dt <= 0) return st;
  const dts = dt / 1000;
  const tx = restX(c.side, c.stride);
  if (c.reducedMotion) {
    st.pos.x = tx;
    st.pos.y = 0;
    st.pos.vx = 0;
    st.pos.vy = 0;
    st.face = c.side;
    st.sit = 1;
    return st;
  }
  const walking = c.stride > 0.05 && !c.seated;
  st.still = walking ? 0 : st.still + dts;
  followTo(st.pos, tx, 0, 0.22, dt, 170);
  const moving = speedOf(st.pos) > 7;
  // It faces the way it is travelling, else the way its owner faces.
  const want = moving && Math.abs(st.pos.vx) > 6 ? Math.sign(st.pos.vx) : c.side;
  st.face = dampTo(st.face, want, 16, dt);
  // The gait runs with the owner's stride and with the pet's own catching up.
  st.phase += (c.stride * 13 + Math.min(speedOf(st.pos) / 5, 14)) * dts;
  if (st.phase > 1e4) st.phase %= TAU;
  const wantSit = !walking && !moving && st.still > SIT_AFTER_S ? 1 : 0;
  st.sit = dampTo(st.sit, wantSit, wantSit ? 7 : 12, dt);
  if (Math.abs(st.sit - wantSit) < 0.004) st.sit = wantSit;
  return st;
}

/** How many companions have state (tests). */
export const companionCount = (): number => states.size;
export const forgetCompanions = (): void => states.clear();

// ---------------------------------------------------------------------------------------------
// Shapes

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU);
  ctx.fill();
}

/** A lit volume: a shade crescent below, the body over it, a highlight up left and a thin rim light. */
function volume(ctx: Ctx, x: number, y: number, rx: number, ry: number, base: string, rot = 0) {
  oval(ctx, x + 0.2, y + ry * 0.16, rx, ry, shade(base, -0.17), rot);
  oval(ctx, x, y - ry * 0.04, rx * 0.97, ry * 0.93, base, rot);
  oval(ctx, x - rx * 0.28, y - ry * 0.45, rx * 0.5, ry * 0.3, "rgba(255,255,255,0.2)", rot);
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.ellipse(x, y - ry * 0.04, rx * 0.97 - 0.3, ry * 0.93 - 0.3, rot, Math.PI * 1.08, Math.PI * 1.62);
  ctx.stroke();
}

function limbOf(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w: number, fill: string, paw: string) {
  ctx.lineCap = "round";
  ctx.strokeStyle = fill;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  oval(ctx, x1 + 0.3, y1 - 0.2, w * 0.62, w * 0.4, paw);
}

function tri(ctx: Ctx, ax: number, ay: number, bx: number, by: number, cx: number, cy: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo((ax + bx) / 2 - 0.3, (ay + by) / 2, bx, by);
  ctx.quadraticCurveTo((bx + cx) / 2 + 0.3, (by + cy) / 2, cx, cy);
  ctx.closePath();
  ctx.fill();
}

function eye(ctx: Ctx, x: number, y: number, r: number, shut: number) {
  const ry = r * Math.max(0.12, 1 - shut);
  oval(ctx, x, y, r, ry, INK);
  if (shut < 0.5) oval(ctx, x - r * 0.3, y - ry * 0.35, r * 0.34, ry * 0.34, "#fff");
}

function shadow(ctx: Ctx, w: number, lift: number) {
  const k = 1 - Math.min(0.3, lift * 0.07);
  ctx.fillStyle = "rgba(16,10,24,0.1)";
  ctx.beginPath();
  ctx.ellipse(0, 0.4, w * 1.25 * k, 2.6 * k, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "rgba(16,10,24,0.16)";
  ctx.beginPath();
  ctx.ellipse(0, 0.2, w * 0.85 * k, 1.7 * k, 0, 0, TAU);
  ctx.fill();
}

// ---------------------------------------------------------------------------------------------
// Four-legged companions: cat, dog, fox, rabbit

type QuadSpec = {
  body: string;
  belly: string;
  dark: string;
  bw: number;
  bh: number;
  hr: number;
  ear: "point" | "floppy" | "long";
  tail: "curl" | "wag" | "bush" | "puff";
  muzzle: string | null;
  socks: string | null;
  tip: string | null;
  stripes: string | null;
  /** Bounds instead of trotting (a rabbit). */
  hops: boolean;
};

const QUADS: Partial<Record<Exclude<LobbyPet, "none">, QuadSpec>> = {
  cat: {
    body: "#e08a3c",
    belly: "#f6cf9c",
    dark: "#b8661f",
    bw: 5.4,
    bh: 3.4,
    hr: 3.3,
    ear: "point",
    tail: "curl",
    muzzle: null,
    socks: null,
    tip: null,
    stripes: "#c0702a",
    hops: false,
  },
  dog: {
    body: "#a0703f",
    belly: "#d9b88c",
    dark: "#6b4423",
    bw: 6.2,
    bh: 3.7,
    hr: 3.4,
    ear: "floppy",
    tail: "wag",
    muzzle: "#d9b88c",
    socks: null,
    tip: null,
    stripes: null,
    hops: false,
  },
  fox: {
    body: "#e2702a",
    belly: "#f8efe0",
    dark: "#3a2416",
    bw: 5.8,
    bh: 3.4,
    hr: 3.2,
    ear: "point",
    tail: "bush",
    muzzle: "#f8efe0",
    socks: "#3a2416",
    tip: "#f8efe0",
    stripes: null,
    hops: false,
  },
  rabbit: {
    body: "#ece7de",
    belly: "#ffffff",
    dark: "#cfc6b8",
    bw: 5,
    bh: 3.8,
    hr: 3.1,
    ear: "long",
    tail: "puff",
    muzzle: null,
    socks: null,
    tip: null,
    stripes: null,
    hops: true,
  },
};

function quad(ctx: Ctx, sp: QuadSpec, c: Companion, st: State) {
  const t = c.t;
  const walk = clamp01(c.stride + speedOf(st.pos) / 40) * (1 - st.sit);
  const ph = st.phase;
  const sit = st.sit;
  const swing = Math.sin(ph);
  const bob = sp.hops ? Math.abs(Math.sin(ph * 0.5)) * 2.6 * walk : Math.abs(Math.sin(ph)) * 0.9 * walk;
  shadow(ctx, sp.bw + 1, bob);
  const breath = c.reducedMotion ? 0 : Math.sin(t / 430) * 0.035;
  const shut = blinkAmount(c.now, c.seed);
  const ear = c.reducedMotion ? 0 : twitch(c.now, c.seed);
  const legW = sp.bh * 0.5;
  const hipY = -sp.bh * 1.15 - 0.3;
  const hindX = -sp.bw * 0.62;
  const foreX = sp.bw * 0.52;

  // Tail first, behind the body.
  const wag = c.reducedMotion
    ? 0
    : sp.tail === "wag"
      ? Math.sin(t / (walk > 0.3 || sit > 0.5 ? 75 : 130)) * 0.5
      : Math.sin(t / 620) * 0.35;
  const tx0 = hindX - 1.2;
  const ty0 = hipY - 1 + sit * 1.2;
  ctx.lineCap = "round";
  if (sp.tail === "puff") {
    oval(ctx, tx0 - 1.2, ty0 + 0.8 + sit * 1.2, 1.7, 1.7, "#fff");
  } else if (sp.tail === "bush") {
    const a = -0.5 + wag * 0.4 - sit * 0.6;
    ctx.save();
    ctx.translate(tx0, ty0 + 1);
    ctx.rotate(a);
    oval(ctx, -3.6, 0, 4.4, 1.9, sp.body);
    oval(ctx, -3.8, -0.5, 3.6, 0.9, "rgba(255,255,255,0.16)");
    oval(ctx, -6.9, 0, 1.9, 1.6, sp.tip ?? sp.body);
    ctx.restore();
  } else {
    const len = sp.tail === "curl" ? 8 : 5.2;
    const lift = sp.tail === "curl" ? 1.2 + wag * 2.2 : -0.6 + wag * 3.2;
    ctx.strokeStyle = sp.body;
    ctx.lineWidth = sp.tail === "curl" ? 1.7 : 2.1;
    ctx.beginPath();
    ctx.moveTo(tx0, ty0 + 1.2);
    ctx.bezierCurveTo(
      tx0 - len * 0.5,
      ty0 + 1.8 + sit * 1.5,
      tx0 - len * 0.9,
      ty0 - 1 - lift * 0.4,
      tx0 - len * (0.55 + 0.3 * (1 - sit)),
      ty0 - 2.4 - lift,
    );
    ctx.stroke();
  }

  // Far legs, a shade darker.
  const far = shade(sp.body, -0.2);
  const pawFar = sp.socks ? shade(sp.socks, 0.06) : far;
  const legAt = (hx: number, s: number, flip: number) => {
    const lift = Math.max(0, Math.cos(ph + flip)) * 1.9 * walk;
    const ex = hx + s * 2.6 * walk * (sp.hops ? 0.35 : 1);
    return { x: ex, y: -lift };
  };
  if (!sit) {
    const f1 = legAt(foreX, swing, 0);
    const h1 = legAt(hindX, -swing, Math.PI);
    limbOf(ctx, foreX + 0.4, hipY, f1.x + 0.4, f1.y - 0.4, legW, far, pawFar);
    limbOf(ctx, hindX + 0.4, hipY, h1.x + 0.4, h1.y - 0.4, legW, far, pawFar);
  }

  // Body and head share a tilt that raises the chest when sitting.
  ctx.save();
  ctx.translate(hindX, 0);
  ctx.rotate(-0.55 * sit);
  ctx.translate(-hindX, 0);
  const by = hipY + 0.2 - bob + sit * 0.6;
  ctx.save();
  ctx.translate(0, by + sp.bh);
  ctx.scale(1 - breath * 0.5, 1 + breath);
  ctx.translate(0, -(by + sp.bh));
  volume(ctx, -0.8, by, sp.bw, sp.bh, sp.body);
  oval(ctx, -0.4, by + sp.bh * 0.5, sp.bw * 0.7, sp.bh * 0.38, sp.belly);
  if (sp.stripes) {
    ctx.strokeStyle = sp.stripes;
    ctx.lineWidth = 0.9;
    for (let k = -2; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(-0.8 + k * 2.1, by - sp.bh * 0.92);
      ctx.lineTo(-0.8 + k * 2.1 + 0.4, by - sp.bh * 0.25);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Head.
  const lookDx = c.reducedMotion ? 0 : Math.sin(t / 2100 + c.seed) * 0.35;
  const hx = sp.bw * 0.9 + 0.8 + lookDx;
  const hy = by - sp.bh * 0.95 - (sp.ear === "long" ? 0 : 0.3) + (sp.hops && walk > 0.1 ? Math.sin(ph) * 0.3 : 0);
  // Far ear behind the head.
  const flick = ear * 1.6;
  if (sp.ear === "long") {
    oval(ctx, hx - 2.4, hy - 5.8, 1.05, 3.5, shade(sp.body, -0.12), -0.35 - ear * 0.15 - walk * 0.25);
    oval(ctx, hx - 0.9, hy - 6.2, 1.15, 3.8, sp.body, -0.12 - ear * 0.25 - walk * 0.25);
    oval(ctx, hx - 0.9, hy - 6, 0.5, 2.6, PINK, -0.12 - ear * 0.25 - walk * 0.25);
  } else if (sp.ear === "point") {
    tri(ctx, hx - 2.8, hy - 1.4, hx - 2, hy - 5.3, hx - 0.2, hy - 2.4, shade(sp.body, -0.14));
    tri(
      ctx,
      hx - 0.4,
      hy - 2.4,
      hx + 1.3 - flick * 0.4,
      hy - 5.6 + flick * 0.5,
      hx + 2.4,
      hy - 1.2,
      sp.tip ? sp.dark : sp.body,
    );
    tri(ctx, hx + 0.2, hy - 2.2, hx + 1.2 - flick * 0.4, hy - 4.2 + flick * 0.4, hx + 1.9, hy - 1.5, PINK);
  }
  volume(ctx, hx, hy, sp.hr, sp.hr * 0.93, sp.body);
  if (sp.muzzle) oval(ctx, hx + sp.hr * 0.62, hy + sp.hr * 0.3, sp.hr * 0.6, sp.hr * 0.42, sp.muzzle);
  else oval(ctx, hx + sp.hr * 0.55, hy + sp.hr * 0.32, sp.hr * 0.45, sp.hr * 0.3, sp.belly);
  if (sp.ear === "floppy") {
    oval(ctx, hx - 1.1, hy - 0.3 + flick * 0.2, 1.4, 2.6, sp.dark, 0.22 + ear * 0.2 + walk * 0.12 * Math.sin(ph));
  }
  eye(ctx, hx + sp.hr * 0.4, hy - sp.hr * 0.12, 0.62, shut);
  oval(ctx, hx + sp.hr * 1.02, hy + sp.hr * 0.1, 0.62, 0.45, INK);
  if (sp.ear === "floppy" && sit > 0.5 && !c.reducedMotion && Math.sin(t / 900 + c.seed) > 0.7) {
    oval(ctx, hx + sp.hr * 0.85, hy + sp.hr * 0.8, 0.8, 1.3, "#e07a8a");
  }
  ctx.restore();

  // Near legs over the body.
  const nearPaw = sp.socks ?? (sp.muzzle ? sp.belly : sp.body);
  if (sit) {
    // A folded haunch and straight forelegs.
    oval(ctx, hindX + 0.4, -1.6, 2.7 * sit + 1, 1.9, shade(sp.body, -0.05));
    limbOf(ctx, foreX - 0.4 - sit * 1.2, -sp.bh * 1.2, foreX - 0.4 - sit * 1.2, -0.4, legW, sp.body, nearPaw);
  } else {
    const f2 = legAt(foreX, -swing, Math.PI);
    const h2 = legAt(hindX, swing, 0);
    limbOf(ctx, foreX, hipY, f2.x, f2.y - 0.4, legW, sp.body, nearPaw);
    limbOf(ctx, hindX, hipY, h2.x, h2.y - 0.4, legW, sp.body, nearPaw);
  }
}

// ---------------------------------------------------------------------------------------------
// The others: duck, bot, penguin, slime

function duck(ctx: Ctx, c: Companion, st: State) {
  const walk = clamp01(c.stride + speedOf(st.pos) / 40) * (1 - st.sit);
  const ph = st.phase;
  const rock = Math.sin(ph) * 0.12 * walk;
  const bob = Math.abs(Math.sin(ph)) * 0.8 * walk;
  const breath = c.reducedMotion ? 0 : Math.sin(c.t / 480) * 0.03;
  shadow(ctx, 6, bob);
  const body = "#f5d33b";
  const feet = "#f08a24";
  if (!st.sit) {
    const s = Math.sin(ph);
    oval(ctx, -1 + s * 1.4 * walk, -0.5 - Math.max(0, Math.cos(ph)) * walk, 1.9, 0.8, feet);
    oval(ctx, 1.8 - s * 1.4 * walk, -0.5 - Math.max(0, -Math.cos(ph)) * walk, 1.9, 0.8, feet);
  }
  ctx.save();
  ctx.translate(0, -0.4);
  ctx.rotate(rock);
  ctx.scale(1, 1 + breath);
  // Tail tuft.
  tri(ctx, -5, -4.6 - bob, -7.6, -6.6 - bob + Math.sin(c.t / 300) * 0.4, -4.4, -6.8 - bob, shade(body, -0.1));
  volume(ctx, -0.2, -4.2 - bob + st.sit * 0.8, 5.2, 3.6 - st.sit * 0.4, body);
  oval(ctx, -1.2, -4.2 - bob, 2.8, 1.8, shade(body, -0.1), -0.25 + Math.sin(c.t / 400) * 0.05 * walk);
  const hy = -8.6 - bob + st.sit * 0.8;
  volume(ctx, 2.6, hy, 3.1, 3, body);
  oval(ctx, 5.7, hy + 0.9, 2.2, 1, "#f08a24");
  oval(ctx, 5.7, hy + 1.7, 1.9, 0.5, shade("#f08a24", -0.12));
  eye(ctx, 3.9, hy - 0.5, 0.6, blinkAmount(c.now, c.seed));
  ctx.restore();
}

function bot(ctx: Ctx, c: Companion, st: State) {
  const walk = clamp01(c.stride + speedOf(st.pos) / 40) * (1 - st.sit);
  const hover = c.reducedMotion ? 0 : (Math.sin(c.t / 380) * 0.7 + 1) * (0.6 + walk * 0.5) * (1 - st.sit * 0.8);
  shadow(ctx, 5.5, hover + 1);
  const y = -2 - hover - walk * Math.abs(Math.sin(st.phase)) * 0.5;
  const tilt = Math.sin(st.phase * 0.5) * 0.06 * walk;
  ctx.save();
  ctx.translate(0, y);
  ctx.rotate(tilt);
  // Hover jet.
  if (hover > 0.3) oval(ctx, 0, 2.2, 3.4, 0.9, "rgba(56,189,248,0.3)");
  // Antenna with a blinking tip.
  ctx.strokeStyle = "#6b7280";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(0, -7.6);
  ctx.lineTo(0.4 + Math.sin(c.t / 500) * 0.4, -10.8);
  ctx.stroke();
  const lit = c.reducedMotion || Math.sin(c.t / 420) > -0.2;
  oval(ctx, 0.4 + Math.sin(c.t / 500) * 0.4, -11.2, 1.4, 1.4, lit ? "#f0624d" : "#8a3b30");
  volume(ctx, 0, -2.6, 5.2, 4.8, "#9aa3ab");
  oval(ctx, 0, -2.4, 3.9, 3, "#2b3340");
  const shut = blinkAmount(c.now, c.seed);
  oval(ctx, -1.7, -2.5, 0.9, 1.1 * (1 - shut * 0.85), "#38bdf8");
  oval(ctx, 1.7, -2.5, 0.9, 1.1 * (1 - shut * 0.85), "#38bdf8");
  oval(ctx, -1.9, -2.9, 0.3, 0.3, "rgba(255,255,255,0.8)");
  oval(ctx, 1.5, -2.9, 0.3, 0.3, "rgba(255,255,255,0.8)");
  ctx.restore();
}

function penguin(ctx: Ctx, c: Companion, st: State) {
  const walk = clamp01(c.stride + speedOf(st.pos) / 40) * (1 - st.sit);
  const ph = st.phase;
  const rock = Math.sin(ph) * 0.14 * walk;
  const bob = Math.abs(Math.sin(ph)) * 0.7 * walk;
  const breath = c.reducedMotion ? 0 : Math.sin(c.t / 520) * 0.03;
  shadow(ctx, 5, bob);
  const s = Math.sin(ph);
  oval(ctx, -1.6 + s * 1.2 * walk, -0.5 - Math.max(0, Math.cos(ph)) * 0.9 * walk, 1.9, 0.8, "#f08a24");
  oval(ctx, 1.6 - s * 1.2 * walk, -0.5 - Math.max(0, -Math.cos(ph)) * 0.9 * walk, 1.9, 0.8, "#f08a24");
  ctx.save();
  ctx.translate(0, -0.6);
  ctx.rotate(rock);
  ctx.scale(1, 1 + breath);
  const top = -bob;
  // Flipper behind, then body, belly, head.
  oval(ctx, -3.9, -6 + top, 1.1, 3.4, "#111827", 0.18 + Math.sin(ph) * 0.25 * walk);
  volume(ctx, 0, -5.6 + top, 4.2, 5.6 - st.sit * 0.4, "#1f2937");
  oval(ctx, 0.9, -4.8 + top, 2.6, 4, "#f4f1ea");
  oval(ctx, 0.6, -6.2 + top, 1.3, 1.6, "rgba(255,255,255,0.4)");
  oval(ctx, 1.6, -9.5 + top, 2.8, 2.3, "#1f2937");
  oval(ctx, 2.1, -9.3 + top, 1.5, 1.4, "#f4f1ea");
  oval(ctx, 4.3, -8.7 + top, 1.5, 0.8, "#f08a24");
  eye(ctx, 2.2, -9.9 + top, 0.55, blinkAmount(c.now, c.seed));
  oval(ctx, 3.4, -5 + top, 1.1, 3.1, "#111827", -0.15 - Math.sin(ph) * 0.2 * walk);
  ctx.restore();
}

function slime(ctx: Ctx, c: Companion, st: State) {
  const walk = clamp01(c.stride + speedOf(st.pos) / 40) * (1 - st.sit);
  const w = c.reducedMotion ? 0 : Math.sin(c.t / 260) * 0.7;
  const hop = Math.abs(Math.sin(st.phase * 0.5)) * 2.2 * walk;
  // Squash on landing, stretch in the air.
  const k = walk > 0.05 ? 1 + (hop - 1.1) * 0.08 : 1;
  shadow(ctx, 6, hop);
  ctx.save();
  ctx.translate(0, -hop);
  ctx.scale(1 / k, k);
  const sq = st.sit * 0.8;
  oval(ctx, 0, -3.8 + sq, 6.2 + w * 0.5 + sq, 4.4 - w * 0.4 - sq, "rgba(63,154,78,0.95)");
  oval(ctx, 0, -4.4 + sq, 5.8 + w * 0.5 + sq, 4 - w * 0.4 - sq, "rgba(94,196,106,0.92)");
  oval(ctx, -1.8, -6 + sq, 2.4, 1.3, "rgba(255,255,255,0.4)");
  oval(ctx, -3.2, -3.9 + sq, 0.7, 0.7, "rgba(255,255,255,0.35)");
  ctx.strokeStyle = "rgba(255,255,255,0.3)";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.ellipse(0, -4.4 + sq, 5.6 + w * 0.5 + sq, 3.8 - w * 0.4 - sq, 0, Math.PI * 1.08, Math.PI * 1.6);
  ctx.stroke();
  const shut = blinkAmount(c.now, c.seed);
  eye(ctx, 0.2, -4 + sq, 0.85, shut);
  eye(ctx, 3, -4 + sq, 0.85, shut);
  oval(ctx, 1.6, -2.4 + sq, 0.8, 0.35, "#2e6e3a");
  ctx.restore();
}

function frog(ctx: Ctx, c: Companion, st: State) {
  const walk = clamp01(c.stride + speedOf(st.pos) / 40) * (1 - st.sit);
  const hop = Math.abs(Math.sin(st.phase * 0.5)) * 3.4 * walk;
  const breath = c.reducedMotion ? 0 : Math.sin(c.t / 420) * 0.35;
  shadow(ctx, 6, hop);
  ctx.save();
  ctx.translate(0, -hop);
  const green = "#5fae45";
  const shut = blinkAmount(c.now, c.seed);
  oval(ctx, -4.2, -2 + hop * 0.25, 3.2, 2.2, shade(green, -0.18), -0.4);
  volume(ctx, 0, -3.9, 5.6, 3.8, green);
  oval(ctx, 1.2, -2.6, 3.6, 2 + breath, "#e6f2a8");
  for (const [x, y] of [
    [0.4, -7.8],
    [4.2, -7.4],
  ] as const) {
    oval(ctx, x, y, 2, 2, green);
    eye(ctx, x + 0.3, y - 0.2, 1, shut);
  }
  ctx.strokeStyle = "#2c5e1e";
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(1.8, -4.8);
  ctx.quadraticCurveTo(3.8, -3.8, 5.3, -5);
  ctx.stroke();
  for (const x of [-4.6, 2.8]) oval(ctx, x, -0.4, 2.2, 0.8, shade(green, -0.12));
  ctx.restore();
}

function turtle(ctx: Ctx, c: Companion, st: State) {
  const walk = clamp01(c.stride + speedOf(st.pos) / 40) * (1 - st.sit);
  const s = Math.sin(st.phase) * walk;
  const bob = Math.abs(s) * 0.4;
  shadow(ctx, 7, bob);
  const skin = "#8cc06a";
  const shell = "#8a5a2b";
  const tuck = st.sit * 1.8;
  oval(ctx, -4.4 + s, -1.1, 1.7, 1.3, shade(skin, -0.1));
  oval(ctx, 3.4 - s, -1.1, 1.7, 1.3, skin);
  oval(ctx, 7 - tuck, -5.2 - bob + tuck, 2.7, 2.4, skin);
  eye(ctx, 7.9 - tuck, -5.8 - bob + tuck, 0.65, blinkAmount(c.now, c.seed));
  ctx.fillStyle = shell;
  ctx.beginPath();
  ctx.ellipse(-0.6, -2.6 - bob, 6.6, 6, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  oval(ctx, -0.6, -2.6 - bob, 6.8, 1.1, "#d9b36c");
  for (const [x, y, r] of [
    [-0.6, -6.4, 1.7],
    [-4, -4.4, 1.3],
    [2.8, -4.4, 1.3],
  ] as const)
    oval(ctx, x, y - bob, r, r * 0.85, "#b07a3c");
  oval(ctx, -2.4, -7 - bob, 1.6, 0.7, "rgba(255,255,255,0.3)", -0.5);
}

function owl(ctx: Ctx, c: Companion, st: State) {
  const walk = clamp01(c.stride + speedOf(st.pos) / 40) * (1 - st.sit);
  // It flies when its person walks and perches when they stop.
  const lift = walk * 5 + (c.reducedMotion ? 0 : Math.sin(c.t / 160) * walk);
  shadow(ctx, 4.5, lift);
  const brown = "#8a6440";
  const flap = c.reducedMotion ? 0 : Math.sin(c.t / 90) * 0.7 * walk;
  ctx.save();
  ctx.translate(0, -lift);
  for (const s of [-1, 1] as const) oval(ctx, s * 5, -5.6 - flap * 1.6, 1.9, 4, shade(brown, -0.16), s * (0.3 + flap));
  volume(ctx, 0, -5.8, 4.8, 5.6, brown);
  oval(ctx, 0.3, -3.9, 3, 3.2, "#e9d5ae");
  for (const [x, y] of [
    [-1, -4.6],
    [1.4, -4],
    [0, -2.6],
  ] as const)
    oval(ctx, x, y, 0.55, 0.4, "#a37b4e");
  tri(ctx, -4.4, -9, -4.2, -13.6, -1.6, -10.8, shade(brown, -0.1));
  tri(ctx, 4.4, -9, 4.2, -13.6, 1.6, -10.8, shade(brown, -0.1));
  const shut = blinkAmount(c.now, c.seed);
  for (const x of [-1.9, 2.3]) {
    oval(ctx, x, -8.6, 2.2, 2.2, "#f4e6c4");
    oval(ctx, x, -8.6, 1.4, 1.4, "#f2b705");
    eye(ctx, x + 0.15, -8.6, 0.8, shut);
  }
  tri(ctx, -0.7, -7.3, 0.2, -5.2, 1.1, -7.3, "#e07a2a");
  for (const x of [-1.6, 1.6]) oval(ctx, x, -0.4, 1.3, 0.6, "#e07a2a");
  ctx.restore();
}

function ghost(ctx: Ctx, c: Companion, st: State) {
  const t = c.reducedMotion ? 0 : c.t;
  const float = 2.6 + Math.sin(t / 520) * 1.2 - st.sit * 0.8;
  shadow(ctx, 4, float);
  const y = -float;
  ctx.fillStyle = "rgba(225,233,255,0.95)";
  ctx.strokeStyle = "rgba(100,112,170,0.8)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-5, y - 1);
  ctx.quadraticCurveTo(-6, y - 13, 0.4, y - 13);
  ctx.quadraticCurveTo(6.4, y - 13, 5.6, y - 1);
  // The wavy hem.
  for (let i = 0; i < 4; i++) {
    const x = 5.6 - (i + 1) * 2.65;
    ctx.quadraticCurveTo(x + 1.33, y + (i % 2 ? -2.4 : 1.6) + Math.sin(t / 200 + i) * 0.5, x, y - 1);
  }
  ctx.fill();
  ctx.stroke();
  const shut = blinkAmount(c.now, c.seed);
  eye(ctx, 0.3, y - 8, 0.95, shut);
  eye(ctx, 3.3, y - 8, 0.95, shut);
  oval(ctx, 2, y - 5.3, 0.9, 1.2, INK);
  for (const x of [-1.4, 4.6]) oval(ctx, x, y - 6, 1, 0.6, PINK);
}

function dragon(ctx: Ctx, c: Companion, st: State) {
  const walk = clamp01(c.stride + speedOf(st.pos) / 40) * (1 - st.sit);
  const t = c.reducedMotion ? 0 : c.t;
  const hover = (1.4 + Math.sin(t / 300)) * (1 - st.sit);
  const flap = Math.sin(t / (walk > 0.3 ? 90 : 220)) * 0.35;
  shadow(ctx, 6, hover);
  const red = "#d5453a";
  ctx.save();
  ctx.translate(0, -hover);
  // Tail with a spade tip.
  ctx.strokeStyle = red;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-3, -3);
  ctx.bezierCurveTo(-8, -0.5, -10, -3, -9.4, -7 + Math.sin(t / 340));
  ctx.stroke();
  tri(ctx, -11.2, -6.6, -9.2, -10.4, -7.6, -6.4, "#f2b705");
  // Wing.
  ctx.save();
  ctx.translate(-1.5, -6.5);
  ctx.rotate(flap);
  tri(ctx, 0, 0, -7.5, -8, 1.8, -5.6, shade(red, -0.22));
  tri(ctx, 0, 0, -8.2, -3.2, -2, -4.6, shade(red, -0.22));
  ctx.restore();
  volume(ctx, -0.4, -4.4, 4.6, 3.8, red);
  oval(ctx, 0.6, -3.4, 2.6, 2.4, "#f4cf8e");
  for (const x of [-2.4, 2]) oval(ctx, x, -0.6, 1.6, 0.9, shade(red, -0.15));
  tri(ctx, 1.4, -11.8, 0.4, -15, 3.4, -12.4, "#f4e6c4");
  tri(ctx, 4.2, -12.2, 4.8, -15.2, 6, -11.6, "#f4e6c4");
  volume(ctx, 3.6, -9.2, 3.4, 3, red);
  oval(ctx, 6.4, -8.2, 2.3, 1.6, red);
  oval(ctx, 7.7, -8.7, 0.4, 0.4, INK);
  eye(ctx, 4.6, -10.1, 0.75, blinkAmount(c.now, c.seed));
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// The companion

/** Draws the companion at its follow spot, in the figure's space. Call before the body. */
export function drawCompanion(ctx: Ctx, c: Companion): void {
  const st = stepCompanion(c);
  ctx.save();
  ctx.translate(st.pos.x, GROUND + st.pos.y);
  // Eased turn: the flip passes through a narrow moment instead of popping.
  const face = c.seed === 0 ? c.side : st.face;
  ctx.scale(Math.abs(face) < 0.12 ? 0.12 * Math.sign(face || 1) : face, 1);
  const quads = QUADS[c.pet];
  if (quads) quad(ctx, quads, c, st);
  else if (c.pet === "duck") duck(ctx, c, st);
  else if (c.pet === "bot") bot(ctx, c, st);
  else if (c.pet === "penguin") penguin(ctx, c, st);
  else if (c.pet === "frog") frog(ctx, c, st);
  else if (c.pet === "turtle") turtle(ctx, c, st);
  else if (c.pet === "owl") owl(ctx, c, st);
  else if (c.pet === "ghost") ghost(ctx, c, st);
  else if (c.pet === "dragon") dragon(ctx, c, st);
  else slime(ctx, c, st);
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Auras

type AuraCtx = { ctx: Ctx; colour: string; t: number; seed: number };

function heart(ctx: Ctx, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.3);
  ctx.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s);
  ctx.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3);
  ctx.fill();
}

function flame(ctx: Ctx, x: number, y: number, w: number, h: number, lean: number) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x + w, y - h * 0.3, x + w * 0.5 + lean * 0.5, y - h * 0.7, x + lean, y - h);
  ctx.bezierCurveTo(x - w * 0.5 + lean * 0.5, y - h * 0.7, x - w, y - h * 0.3, x, y);
  ctx.fill();
}

/** A four-point star with a soft glow: `s` is its half size. */
function star(ctx: Ctx, x: number, y: number, s: number, fill: string, glow: string) {
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, s * 1.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.5);
  ctx.quadraticCurveTo(x + s * 0.2, y - s * 0.2, x + s * 1.5, y);
  ctx.quadraticCurveTo(x + s * 0.2, y + s * 0.2, x, y + s * 1.5);
  ctx.quadraticCurveTo(x - s * 0.2, y + s * 0.2, x - s * 1.5, y);
  ctx.quadraticCurveTo(x - s * 0.2, y - s * 0.2, x, y - s * 1.5);
  ctx.fill();
}

function leaf(ctx: Ctx, x: number, y: number, len: number, rot: number, tone: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = tone;
  ctx.beginPath();
  ctx.moveTo(-len, 0);
  ctx.quadraticCurveTo(0, -len * 0.62, len, 0);
  ctx.quadraticCurveTo(0, len * 0.62, -len, 0);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(-len * 0.8, 0);
  ctx.lineTo(len * 0.8, 0);
  ctx.stroke();
  ctx.restore();
}

/** A glow on the floor under the person (and their companion) and a soft light behind them. */
function halo(ctx: Ctx, colour: string, pulse: number) {
  const g = ctx.createRadialGradient(0, -R * 0.3, R * 0.15, 0, -R * 0.3, R * 1.7);
  g.addColorStop(0, alpha(colour, 0.3 + pulse * 0.08));
  g.addColorStop(0.55, alpha(colour, 0.12));
  g.addColorStop(1, alpha(colour, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, -R * 0.3, R * 1.7, 0, TAU);
  ctx.fill();
}

function floorGlow(ctx: Ctx, colour: string, pulse: number) {
  const g = ctx.createRadialGradient(0, GROUND, 2, 0, GROUND, R * 2.1);
  g.addColorStop(0, alpha(colour, 0.34 + pulse * 0.08));
  g.addColorStop(1, alpha(colour, 0));
  ctx.save();
  ctx.translate(0, GROUND);
  ctx.scale(1, 0.32);
  ctx.translate(0, -GROUND);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, GROUND, R * 2.1, 0, TAU);
  ctx.fill();
  ctx.restore();
}

const SAFE = /^#[0-9a-f]{6}$/i;
const colourOf = (c: string): string => (SAFE.test(c) ? c : "#a78bfa");

/** The part of the aura that sits behind the person: light, floor glow and everything that rises. */
export function drawAuraBack(
  ctx: Ctx,
  aura: Exclude<LobbyAura, "none">,
  colour: string,
  t: number,
  seed: number,
): void {
  const a: AuraCtx = { ctx, colour: colourOf(colour), t, seed };
  ctx.save();
  AURA_BACK[aura](a);
  ctx.restore();
}

/** The part that passes in front (orbiting sparkles and leaves, flame tips). Call after the body. */
export function drawAuraFront(
  ctx: Ctx,
  aura: Exclude<LobbyAura, "none">,
  colour: string,
  t: number,
  seed: number,
): void {
  const draw = AURA_FRONT[aura];
  if (!draw) return;
  ctx.save();
  draw({ ctx, colour: colourOf(colour), t, seed });
  ctx.restore();
}

/** An orbit point at angle `a`: x, y and depth (`front` is true on the near half). */
export function orbit(a: number, rx: number, ry: number): { x: number; y: number; front: boolean } {
  return { x: Math.cos(a) * rx, y: Math.sin(a) * ry, front: Math.sin(a) > 0 };
}

const sparkleAt = ({ ctx, t }: AuraCtx, i: number, front: boolean) => {
  const a = t / 1400 + (i * TAU) / 5;
  const o = orbit(a, R * 1.3, R * 0.62);
  if (o.front !== front) return;
  const tw = 0.55 + 0.45 * Math.sin(t / 260 + i * 1.7);
  const s = (front ? 1.7 : 1.2) * (0.6 + tw * 0.6);
  star(ctx, o.x, -R * 0.3 + o.y, s, front ? "#fff4c2" : "#fde68a", `rgba(253,230,138,${0.18 * tw})`);
};

const leafAt = ({ ctx, t }: AuraCtx, i: number, front: boolean) => {
  const a = t / 1700 + (i * TAU) / 4;
  const o = orbit(a, R * 1.25, R * 0.5);
  if (o.front !== front) return;
  leaf(ctx, o.x, R * 0.05 + o.y, 3.2 + (i % 2) * 0.6, a * 2 + i, i % 2 ? "#4fa66b" : "#7cc58a");
};

/** One falling blossom petal. */
function petalAt({ ctx, t, seed }: AuraCtx, i: number) {
  const p = lifePhase(t, 3400, i, 9);
  const x = (hash1(i, seed) - 0.5) * R * 3 + Math.sin(t / 600 + i) * 3.5;
  const y = -R * 1.9 + p * R * 2.8;
  ctx.globalAlpha = lifeEnvelope(p);
  oval(ctx, x, y, 2.8, 1.7, i % 3 ? "#f9a8d4" : "#f472b6", t / 500 + i);
  oval(ctx, x, y, 1, 0.5, "#fdf2f8", t / 500 + i);
  ctx.globalAlpha = 1;
}

/** One of three little planets on a tilted ring, drawn behind or in front by depth. */
function planetAt({ ctx, t }: AuraCtx, i: number, front: boolean) {
  const o = orbit(t / 1600 + (i * TAU) / 3, R * 1.5, R * 0.55);
  if (o.front !== front) return;
  const x = o.x;
  const y = -R * 0.15 + o.y - o.x * 0.16;
  const s = front ? 3.4 : 2.6;
  oval(ctx, x, y, s, s, ["#f59e0b", "#38bdf8", "#f472b6"][i]!);
  oval(ctx, x - s * 0.3, y - s * 0.35, s * 0.35, s * 0.3, "rgba(255,255,255,0.6)");
  if (i === 0) {
    ctx.strokeStyle = "#fde68a";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(x, y, s * 1.8, s * 0.55, -0.35, 0, TAU);
    ctx.stroke();
  }
}

const AURA_BACK: Record<Exclude<LobbyAura, "none">, (a: AuraCtx) => void> = {
  glow({ ctx, colour, t }) {
    const pulse = Math.sin(t / 900);
    halo(ctx, colour, pulse);
    floorGlow(ctx, colour, pulse);
  },
  sparkle(a) {
    floorGlow(a.ctx, "#fde68a", 0);
    a.ctx.fillStyle = "#fde68a";
    for (let i = 0; i < 5; i++) sparkleAt(a, i, false);
  },
  hearts({ ctx, t }) {
    ctx.fillStyle = "#f472b6";
    for (let i = 0; i < 4; i++) {
      const p = lifePhase(t, 2200, i, 4);
      const sway = Math.sin(p * TAU * 1.5 + i * 2) * 3.2;
      ctx.globalAlpha = lifeEnvelope(p) * 0.92;
      const s = (4.6 + (i % 2) * 1.4) * (0.7 + 0.3 * Math.min(1, p * 5));
      heart(ctx, (i - 1.5) * R * 0.62 + sway, -R * 0.1 - p * R * 1.9, s);
    }
    ctx.globalAlpha = 1;
  },
  leaves(a) {
    for (let i = 0; i < 4; i++) leafAt(a, i, false);
  },
  flames({ ctx, t }) {
    floorGlow(ctx, "#f97316", Math.sin(t / 130));
    for (let i = 0; i < 5; i++) {
      const k = i - 2;
      const x = k * R * 0.62;
      const y = GROUND - 1 - Math.abs(k) * 1.6;
      const f = Math.sin(t / 105 + i * 1.9) * 0.5 + Math.sin(t / 61 + i * 3.1) * 0.25;
      const h = 11 + f * 3 + (Math.abs(k) === 1 ? 2.5 : 0) - Math.abs(k) * 1.2;
      const lean = f * 1.6 + k * 0.5;
      ctx.fillStyle = "rgba(220,60,20,0.85)";
      flame(ctx, x, y, 4.4, h, lean);
      ctx.fillStyle = "#f97316";
      flame(ctx, x, y, 3.2, h * 0.78, lean * 0.8);
      ctx.fillStyle = "#fde047";
      flame(ctx, x, y, 1.8, h * 0.45, lean * 0.5);
    }
    ctx.fillStyle = "#fdba74";
    for (let i = 0; i < 4; i++) {
      const p = lifePhase(t, 1500, i, 4);
      ctx.globalAlpha = lifeEnvelope(p) * 0.9;
      ctx.beginPath();
      ctx.arc(
        Math.sin(i * 2.7) * R * 1.1 + Math.sin(p * 9 + i) * 1.5,
        GROUND - 6 - p * R * 1.8,
        0.9 * (1 - p * 0.5),
        0,
        TAU,
      );
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  },
  notes({ ctx, t }) {
    for (let i = 0; i < 3; i++) {
      const p = lifePhase(t, 2400, i, 3);
      const x = (i - 1) * R * 1.0 + Math.sin(p * TAU * 1.2 + i) * 3;
      const y = -R * 0.15 - p * R * 1.8;
      const tone = i % 2 ? "#38a3d8" : "#8b7fe0";
      ctx.globalAlpha = lifeEnvelope(p);
      ctx.fillStyle = tone;
      ctx.strokeStyle = tone;
      ctx.beginPath();
      ctx.ellipse(x, y, 2.4, 1.8, -0.45, 0, TAU);
      ctx.fill();
      ctx.lineWidth = 1.1;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x + 1.9, y - 0.3);
      ctx.lineTo(x + 1.9, y - 7);
      ctx.quadraticCurveTo(x + 3.2, y - 6.2, x + 4.4, y - 3.8);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  },
  snow({ ctx, t, seed }) {
    for (let i = 0; i < 8; i++) {
      const p = lifePhase(t, 3200, i, 8);
      const x = (hash1(i, seed) - 0.5) * R * 2.7 + Math.sin(t / 800 + i * 1.3) * 2.2;
      const y = -R * 2.1 + p * R * 2.9;
      const s = i % 3 ? 1 : 1.5;
      ctx.globalAlpha = lifeEnvelope(p);
      ctx.fillStyle = "rgba(124,184,232,0.55)";
      ctx.beginPath();
      ctx.arc(x, y, s + 0.9, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#f0f9ff";
      ctx.beginPath();
      ctx.arc(x, y, s, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  },
  bubbles({ ctx, t, seed }) {
    for (let i = 0; i < 7; i++) {
      const p = lifePhase(t, 2800, i, 7);
      const x = (hash1(i, seed) - 0.5) * R * 2.6 + Math.sin(t / 420 + i * 2) * 2;
      const y = GROUND - 3 - p * R * 2.5;
      const s = 2 + (i % 3) * 1.1;
      ctx.globalAlpha = lifeEnvelope(p);
      ctx.fillStyle = "rgba(125,211,252,0.3)";
      ctx.strokeStyle = "rgba(14,165,233,0.85)";
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.arc(x, y, s, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(x - s * 0.35, y - s * 0.35, s * 0.28, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  },
  petals(a) {
    floorGlow(a.ctx, "#f9a8d4", 0);
    for (let i = 0; i < 9; i++) if (i % 2 === 0) petalAt(a, i);
  },
  orbit(a) {
    a.ctx.strokeStyle = "rgba(167,139,250,0.55)";
    a.ctx.lineWidth = 0.8;
    a.ctx.beginPath();
    a.ctx.ellipse(0, -R * 0.15, R * 1.5, R * 0.55, -0.16, 0, TAU);
    a.ctx.stroke();
    for (let i = 0; i < 3; i++) planetAt(a, i, false);
  },
  lightning({ ctx, t }) {
    floorGlow(ctx, "#60a5fa", Math.sin(t / 90));
    ctx.lineJoin = "round";
    for (let i = 0; i < 4; i++) {
      // Each bolt flashes on its own beat.
      const beat = Math.floor(t / 140 + i * 1.7);
      if (beat % 3 === 0) continue;
      const x = (i < 2 ? -1 : 1) * R * (1.05 + (i % 2) * 0.35);
      const y = -R * (1.5 - (i % 2) * 0.9);
      const k = beat % 2 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 3 * k, y + 6);
      ctx.lineTo(x - 1.5 * k, y + 7);
      ctx.lineTo(x + 2 * k, y + 15);
      ctx.strokeStyle = "#2563eb";
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.strokeStyle = "#fef9c3";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  },
};

const AURA_FRONT: Partial<Record<Exclude<LobbyAura, "none">, (a: AuraCtx) => void>> = {
  sparkle(a) {
    for (let i = 0; i < 5; i++) sparkleAt(a, i, true);
  },
  leaves(a) {
    for (let i = 0; i < 4; i++) leafAt(a, i, true);
  },
  petals(a) {
    for (let i = 0; i < 9; i++) if (i % 2 === 1) petalAt(a, i);
  },
  orbit(a) {
    for (let i = 0; i < 3; i++) planetAt(a, i, true);
  },
};
