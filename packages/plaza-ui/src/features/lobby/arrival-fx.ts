import { AVATAR_RADIUS, type LobbyArrival, type LobbyAvatar } from "@plaza/contracts";
import { MORE_BACK, MORE_FRONT, MORE_POSES, MORE_RUNS, type MoreArrival } from "./arrival-fx-more";
import {
  clamp01,
  easeInCubic,
  easeInOutCubic,
  easeInOutSine,
  easeOutBack,
  easeOutCubic,
  hash1,
  lerp,
} from "./procedural";

/**
 * What the room sees when someone appears in it (`LobbyAvatar.arrival`): about a second of show around
 * the spot they came in at, in the world's flat cel look, and the way their figure comes on.
 *
 * It is a pure function of how long ago they arrived (the server's `arrived`), so every screen shows
 * the same moment. A pass behind the figure and one in front; nothing fades with alpha on the figure
 * itself, it is hidden, squeezed, dropped or cut off at the floor instead. Skipped with reduced motion.
 */

type Ctx = CanvasRenderingContext2D;
export type Effect = Exclude<LobbyArrival, "none">;
const R = AVATAR_RADIUS;
const TAU = Math.PI * 2;
/** The floor under the feet, below a figure's own point. */
const GROUND = R * 0.92;

/** How long each runs. */
const RUNS: Record<Effect, number> = {
  ...MORE_RUNS,
  poof: 850,
  splash: 1050,
  parcel: 1350,
  lift: 1400,
  beam: 1200,
  fireworks: 1400,
  stomp: 950,
  portal: 1300,
};
/** The longest of them: an arrival older than this has nothing left to show. */
export const ARRIVAL_MS = 1_400;

/** How far through its effect an arrival at `at` is, 0 to 1; null when there is none, or it is over. */
export function arrivalPhase(
  arrival: { at: number } | null,
  effect: LobbyArrival,
  now: number,
  reducedMotion: boolean,
): number | null {
  if (!arrival || effect === "none" || reducedMotion) return null;
  const p = (now - arrival.at) / RUNS[effect];
  return p >= 0 && p < 1 ? p : null;
}

/** Which of someone's effects a moment calls for: walking in, going away, or a teleport at either end. */
export type Coming = "in" | "exit" | "tp";
export function comingEffect(avatar: Pick<LobbyAvatar, "arrival" | "leaving" | "teleport">, how: Coming): LobbyArrival {
  const pick = how === "in" ? avatar.arrival : how === "exit" ? avatar.leaving : avatar.teleport;
  return pick === "follow" ? avatar.arrival : pick;
}

/** Going away is the same effect run backwards, a touch quicker: its phase, 1 down to 0; null once gone. */
export function departurePhase(at: number, effect: Effect, now: number): number | null {
  const p = 1 - (now - at) / (RUNS[effect] * 0.9);
  return p > 0 ? Math.min(0.999, p) : null;
}
export const arrivalMs = (effect: LobbyArrival): number => (effect === "none" ? 0 : RUNS[effect]);

/** However long an effect runs, nobody is held longer than this. */
const HOLD_MOST_MS = 3_000;
/** Others see them set off from there this much faster than they really walked, until they are where they are. */
const CATCH_UP = 0.25;
/** The first steps out of the effect, ms: from standing up to full speed. */
const SET_OFF_MS = 320;

const heldFor = (effect: LobbyArrival) => Math.min(HOLD_MOST_MS, arrivalMs(effect));
type Came = { at: number } | null;

/**
 * Whether the effect still holds them where they came in: nobody walks out of it. Your own keys and taps are
 * kept meanwhile and start once it is over (lobby-canvas.tsx). By the clock alone, so a slow phone or a tab
 * that slept is never held longer.
 */
export function arrivalHolds(arrival: Came, effect: LobbyArrival, now: number, reducedMotion: boolean): boolean {
  if (!arrival || reducedMotion) return false;
  const age = now - arrival.at;
  return age >= 0 && age < heldFor(effect);
}

/** The share of walking speed you set off with after it, up to 1. */
export function setOff(arrival: Came, effect: LobbyArrival, now: number, reducedMotion: boolean): number {
  if (!arrival || effect === "none" || reducedMotion) return 1;
  return lerp(0.2, 1, easeInOutSine((now - arrival.at - heldFor(effect)) / SET_OFF_MS));
}

/**
 * How far in the past to draw the walk of someone who came in, ms: it stands still while the effect plays,
 * whatever the server did with them meanwhile, and runs a little fast afterwards. Never a jump or a dash.
 */
export function arrivalLag(arrival: Came, effect: LobbyArrival, now: number, reducedMotion: boolean): number {
  if (!arrival || effect === "none" || reducedMotion) return 0;
  const age = now - arrival.at;
  const held = heldFor(effect);
  return age <= held ? Math.max(0, age) : Math.max(0, held - (age - held) * CATCH_UP);
}

// ---------------------------------------------------------------------------------------------
// The figure

/** How the figure stands at a moment of the effect, about the floor under its feet. */
export type ArrivalPose = {
  hidden: boolean;
  sx: number;
  sy: number;
  /** Down (positive) or up from where they stand. */
  dy: number;
  /** Cut off below the floor: half the width of the hole they come out of, 0 for none. */
  hole: number;
  /** Shown only from this height above the floor up; null shows everything. */
  from: number | null;
  /** Shown only up to this height above the floor; null shows everything. */
  upto: number | null;
  /** Shown only this far either side; null shows everything. */
  slit: number | null;
};
const pose: ArrivalPose = { hidden: false, sx: 1, sy: 1, dy: 0, hole: 0, from: null, upto: null, slit: null };

/** The share of `p` between `a` and `b`, 0 to 1. */
const span = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
/** A landing: 1 at the impact, wobbling out to 0. */
const wobble = (k: number) => (k <= 0 || k >= 1 ? 0 : Math.cos(k * 9) * (1 - k) * (1 - k));

/** The pose at `p`. The returned object is reused by the next call. */
export function arrivalPose(effect: Effect, p: number): ArrivalPose {
  pose.hidden = false;
  pose.sx = pose.sy = 1;
  pose.dy = pose.hole = 0;
  pose.from = pose.upto = pose.slit = null;
  if (effect in MORE_POSES) {
    MORE_POSES[effect as MoreArrival](p, pose);
    return pose;
  }
  switch (effect) {
    case "poof": {
      const k = span(p, 0.16, 0.5);
      pose.hidden = k <= 0;
      pose.sy = lerp(0.4, 1, easeOutBack(k));
      pose.sx = lerp(1.25, 1, easeOutBack(k));
      break;
    }
    case "splash": {
      const up = span(p, 0.14, 0.46);
      const down = span(p, 0.46, 0.66);
      pose.hidden = up <= 0;
      pose.dy = up < 1 ? lerp(R * 3.4, -R * 0.85, easeOutCubic(up)) : -R * 0.85 * (1 - down * down);
      if (up < 1 || pose.dy > 0) pose.hole = R * 1.35;
      const land = wobble(span(p, 0.66, 0.95));
      pose.sy = 1 - 0.1 * land + 0.12 * Math.sin(up * Math.PI);
      pose.sx = 1 + 0.08 * land - 0.1 * Math.sin(up * Math.PI);
      break;
    }
    case "parcel": {
      const out = span(p, 0.4, 0.58);
      const down = span(p, 0.58, 0.72);
      pose.hidden = p < 0.4;
      pose.dy = out < 1 ? lerp(0, -R * 1.1, easeOutCubic(out)) : -R * 1.1 * (1 - down * down);
      const land = wobble(span(p, 0.72, 0.95));
      pose.sx = lerp(0.6, 1, easeOutCubic(out)) * (1 + 0.1 * land);
      pose.sy = lerp(0.6, 1, easeOutCubic(out)) * (1 - 0.12 * land);
      break;
    }
    case "lift": {
      const open = easeInOutCubic(span(p, 0.26, 0.5));
      pose.hidden = open <= 0.02;
      pose.slit = p < LIFT_OUT ? R * 1.2 * open : null;
      break;
    }
    case "beam": {
      const k = span(p, 0.2, 0.6);
      pose.hidden = k <= 0;
      pose.from = k < 1 ? R * 4.6 * (1 - easeInOutCubic(k)) - R * 0.2 : null;
      pose.dy = -R * 0.7 * (1 - easeInOutCubic(span(p, 0.45, 0.82)));
      break;
    }
    case "fireworks": {
      const k = span(p, 0, 0.24);
      pose.sx = lerp(0.3, 1, easeOutBack(k));
      pose.sy = lerp(0.3, 1, easeOutBack(k));
      // Up on their toes at the big one.
      pose.dy = -R * 0.45 * Math.sin(span(p, 0.42, 0.62) * Math.PI);
      break;
    }
    case "stomp": {
      const fall = span(p, 0, 0.22);
      pose.dy = -R * 11 * (1 - fall * fall);
      const land = wobble(span(p, 0.22, 0.75));
      pose.sy = fall < 1 ? 1.14 : 1 - 0.32 * land;
      pose.sx = fall < 1 ? 0.92 : 1 + 0.22 * land;
      break;
    }
    case "portal": {
      const k = easeOutBack(span(p, 0.2, 0.62), 1.1);
      pose.hidden = p <= 0.2;
      pose.dy = lerp(R * 3.6, 0, k);
      pose.hole = pose.dy > 0.4 ? R * 1.5 : 0;
      const stretch = Math.sin(span(p, 0.2, 0.62) * Math.PI);
      pose.sx = 1 - 0.12 * stretch;
      pose.sy = 1 + 0.12 * stretch;
      break;
    }
  }
  return pose;
}

// ---------------------------------------------------------------------------------------------
// Shapes, round a figure's own point

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string) {
  if (rx <= 0.05 || ry <= 0.05) return;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}
function ring(ctx: Ctx, x: number, y: number, rx: number, ry: number, width: number, stroke: string) {
  if (rx <= 0.05 || ry <= 0.05 || width <= 0.05) return;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.stroke();
}
/** A ball of smoke: a shade side low on the right, the lit rest over it. */
function puff(ctx: Ctx, x: number, y: number, r: number, lit: string, dark: string) {
  oval(ctx, x, y, r, r, dark);
  oval(ctx, x - r * 0.12, y - r * 0.14, r * 0.86, r * 0.84, lit);
}
function star(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  if (r <= 0.1) return;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}
/** Out fast, slowing; then gone small: a particle's size over its life. */
const swellAndShrink = (k: number) =>
  k <= 0 || k >= 1 ? 0 : Math.min(1, k / 0.18) * (k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55);

const PARTY = ["#ff5d73", "#ffc93c", "#3ec9a7", "#5b8def", "#c77dff"] as const;

type Pass = (ctx: Ctx, p: number) => void;

function poofSmoke(ctx: Ctx, p: number, from: number, to: number) {
  for (let i = from; i < to; i++) {
    const a = (i / 11) * TAU + hash1(i, 2) * 0.5;
    const k = span(p, 0.02 + 0.06 * hash1(i, 4), 0.72 + 0.28 * hash1(i, 5));
    const far = easeOutCubic(k) * R * (1.15 + 0.6 * hash1(i, 6));
    const r = swellAndShrink(k) * R * (0.62 + 0.32 * hash1(i, 7));
    puff(ctx, Math.cos(a) * far, -R * 0.35 + Math.sin(a) * far * 0.85 - k * R * 0.35, r, "#fbf8ff", "#d8d2e8");
  }
}

const CARD = "#d9a867";
const CARD_DARK = "#b98548";
const CARD_IN = "#8f6231";
const BOX_W = R * 1.25;
/** From here the front lies flat. */
const PARCEL_OPEN = 0.68;
const BOX_H = R * 1.75;

/** Where the parcel's base is and how squashed it is; it shrinks away once empty. */
const parcelDrop = (p: number) => -R * 10 * (1 - easeInQuad(span(p, 0, 0.2)));
const easeInQuad = (k: number) => k * k;
const parcelSquash = (p: number) => 1 - 0.24 * wobble(span(p, 0.2, 0.4));
const parcelSize = (p: number) => 1 - easeInCubic(span(p, 0.74, 0.98));

function inParcel(ctx: Ctx, p: number, draw: () => void) {
  const size = parcelSize(p);
  if (size <= 0.01) return;
  const squash = parcelSquash(p);
  // It rattles just before it opens.
  const shake = p > 0.3 && p < 0.42 ? Math.sin(p * 260) * 0.05 : 0;
  ctx.save();
  ctx.translate(0, GROUND + parcelDrop(p));
  ctx.rotate(shake);
  ctx.scale((2 - squash) * size, squash * size);
  draw();
  ctx.restore();
}

const LIFT_W = R * 1.45;
const LIFT_H = R * 4.1;
/** The lift grows out of the floor and goes back down into it. */
const liftRise = (p: number) => easeOutBack(span(p, 0, 0.2), 1.2) * (1 - easeInCubic(span(p, 0.78, 1)));
function inLift(ctx: Ctx, p: number, draw: () => void) {
  const rise = liftRise(p);
  if (rise <= 0.01) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(-LIFT_W * 2, GROUND - LIFT_H * 1.4, LIFT_W * 4, LIFT_H * 1.4 + 2);
  ctx.clip();
  ctx.translate(0, GROUND + 2 + LIFT_H * (1 - rise));
  draw();
  ctx.restore();
}

/** From here they stand in front of the lift, not in it. */
const LIFT_OUT = 0.62;
/** The posts, and the arrow over the doors that lights when they open. */
function liftFrame(ctx: Ctx, p: number) {
  ctx.fillStyle = "#6e7890";
  ctx.fillRect(-LIFT_W - R * 0.3, -LIFT_H + R * 0.3, R * 0.3, LIFT_H - R * 0.3);
  ctx.fillRect(LIFT_W, -LIFT_H + R * 0.3, R * 0.3, LIFT_H - R * 0.3);
  ctx.fillStyle = "#2b3145";
  ctx.beginPath();
  ctx.roundRect(-R * 0.62, -LIFT_H + R * 0.12, R * 1.24, R * 0.42, R * 0.1);
  ctx.fill();
  ctx.fillStyle = p > 0.2 ? "#ffcf4a" : "#5d667e";
  ctx.beginPath();
  ctx.moveTo(-R * 0.16, -LIFT_H + R * 0.23);
  ctx.lineTo(R * 0.16, -LIFT_H + R * 0.23);
  ctx.lineTo(0, -LIFT_H + R * 0.45);
  ctx.fill();
}

const beamWidth = (p: number) =>
  R * 1.45 * easeOutBack(span(p, 0.06, 0.24), 1.3) * (1 - easeInCubic(span(p, 0.76, 0.88)));
const SAUCER_Y = -R * 6.2;
/** The saucer slides in, hovers, and darts off. */
const saucerAt = (p: number) => {
  const come = easeOutCubic(span(p, 0, 0.14));
  const go = easeInCubic(span(p, 0.84, 1));
  return { x: (1 - come) * -R * 7 + go * R * 9, y: SAUCER_Y - (1 - come) * R * 3 - go * R * 4 };
};

function burst(ctx: Ctx, p: number, i: number, x: number, y: number, at: number, size: number) {
  const rise = span(p, at - 0.24, at);
  if (rise > 0 && rise < 1) {
    const from = GROUND - R * 0.2;
    const rx = x * (0.55 + 0.45 * rise);
    const ry = lerp(from, y, easeOutCubic(rise));
    ctx.strokeStyle = "#ffdf8a";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - x * 0.05, ry + R * 0.7 * (1 - rise * 0.6));
    ctx.stroke();
    ctx.lineCap = "butt";
    oval(ctx, rx, ry, 2.4, 2.4, "#fff6d6");
  }
  const k = span(p, at, Math.min(1, at + 0.5));
  if (k <= 0 || k >= 1) return;
  const far = easeOutCubic(k) * size;
  const fall = k * k * R * 1.1;
  if (k < 0.2) star(ctx, x, y, size * 0.8 * (1 - k / 0.2), "#fff");
  const colour = PARTY[i % PARTY.length]!;
  const other = PARTY[(i + 2) % PARTY.length]!;
  for (let j = 0; j < 12; j++) {
    const a = (j / 12) * TAU + i;
    const reach = far * (j % 2 === 0 ? 1 : 0.62);
    const px = x + Math.cos(a) * reach;
    const py = y + Math.sin(a) * reach + fall;
    ctx.strokeStyle = j % 2 === 0 ? colour : other;
    ctx.lineWidth = 3.6 * (1 - k * k);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - Math.cos(a) * size * 0.34 * (1 - k), py - Math.sin(a) * size * 0.34 * (1 - k) - fall * 0.3);
    ctx.stroke();
    oval(ctx, px, py, 2.4 * (1 - k * k), 2.4 * (1 - k * k), "#fff");
  }
}

/** From here they stand in front of the portal, not in it. */
const PORTAL_OUT = 0.56;
const portalOpen = (p: number) => easeOutBack(span(p, 0, 0.2), 1.4) * (1 - easeInCubic(span(p, 0.68, 0.92)));

const BACK: Record<Effect, Pass> = {
  ...MORE_BACK,
  poof(ctx, p) {
    poofSmoke(ctx, p, 0, 6);
  },
  splash(ctx, p) {
    const wide = easeOutCubic(span(p, 0, 0.2)) * (1 - easeInCubic(span(p, 0.7, 1)));
    oval(ctx, 0, GROUND, R * 1.75 * wide, R * 0.62 * wide, "#2f8fc7");
    oval(ctx, 0, GROUND + R * 0.05, R * 1.55 * wide, R * 0.5 * wide, "#62c1ea");
    for (let i = 0; i < 2; i++) {
      const k = span(p, 0.2 + i * 0.16, 0.75 + i * 0.16);
      ring(ctx, 0, GROUND, R * (1.2 + 1.5 * k), R * (0.42 + 0.52 * k), k > 0 ? 2.4 * (1 - k) : 0, "#d6f3ff");
    }
    drops(ctx, p, true);
  },
  parcel(ctx, p) {
    // Its shadow waits for it on the floor.
    const near = easeInQuad(span(p, 0, 0.2)) * parcelSize(p);
    oval(ctx, 0, GROUND, BOX_W * 1.2 * near, R * 0.42 * near, "rgba(30,20,52,0.25)");
    inParcel(ctx, p, () => {
      if (p < 0.4) return;
      // Open: the inside and the back flap behind them.
      ctx.fillStyle = CARD_IN;
      ctx.fillRect(-BOX_W, -BOX_H, BOX_W * 2, BOX_H);
      const flap = easeOutBack(span(p, 0.4, 0.52), 2);
      ctx.fillStyle = CARD_DARK;
      ctx.beginPath();
      ctx.moveTo(-BOX_W, -BOX_H);
      ctx.lineTo(BOX_W, -BOX_H);
      ctx.lineTo(BOX_W * 0.9, -BOX_H - R * 0.55 * flap);
      ctx.lineTo(-BOX_W * 0.9, -BOX_H - R * 0.55 * flap);
      ctx.fill();
      if (p < PARCEL_OPEN) return;
      ctx.fillStyle = CARD_IN;
      ctx.beginPath();
      ctx.moveTo(-BOX_W, 0);
      ctx.lineTo(BOX_W, 0);
      ctx.lineTo(BOX_W * 1.14, BOX_H * 0.32);
      ctx.lineTo(-BOX_W * 1.14, BOX_H * 0.32);
      ctx.fill();
    });
  },
  lift(ctx, p) {
    inLift(ctx, p, () => {
      ctx.fillStyle = "#59627a";
      ctx.beginPath();
      ctx.roundRect(-LIFT_W - R * 0.3, -LIFT_H, LIFT_W * 2 + R * 0.6, LIFT_H, [R * 0.3, R * 0.3, 0, 0]);
      ctx.fill();
      ctx.fillStyle = "#ffe9b8";
      ctx.fillRect(-LIFT_W, -LIFT_H + R * 0.62, LIFT_W * 2, LIFT_H - R * 0.62);
      ctx.fillStyle = "#f2cf8a";
      ctx.fillRect(-LIFT_W, -R * 1.35, LIFT_W * 2, R * 0.16);
      ctx.fillStyle = "#c99a5b";
      ctx.fillRect(-LIFT_W, -R * 0.4, LIFT_W * 2, R * 0.4);
      if (p >= LIFT_OUT) liftFrame(ctx, p);
    });
  },
  beam(ctx, p) {
    const w = beamWidth(p);
    if (w <= 0.3) return;
    const { x, y } = saucerAt(p);
    // Two flat cones of light, one inside the other.
    for (let i = 0; i < 2; i++) {
      const k = i === 0 ? 1 : 0.68;
      ctx.fillStyle = i === 0 ? "rgba(126,240,255,0.3)" : "rgba(214,252,255,0.38)";
      ctx.beginPath();
      ctx.moveTo(x - w * 0.42 * k, y);
      ctx.lineTo(x + w * 0.42 * k, y);
      ctx.lineTo(w * k, GROUND);
      ctx.ellipse(0, GROUND, w * k, w * 0.3 * k, 0, 0, Math.PI);
      ctx.fill();
    }
    ring(ctx, 0, GROUND, w, w * 0.3, 2.2, "#8ff3ff");
  },
  fireworks(ctx, p) {
    burst(ctx, p, 0, -R * 2.6, -R * 4.2, 0.26, R * 1.7);
    burst(ctx, p, 1, R * 2.7, -R * 4.6, 0.36, R * 1.8);
    burst(ctx, p, 2, 0, -R * 6.6, 0.48, R * 2.5);
  },
  stomp(ctx, p) {
    const hit = span(p, 0.22, 1);
    if (hit <= 0) {
      const near = span(p, 0, 0.22);
      oval(ctx, 0, GROUND, R * lerp(0.3, 1.1, near), R * lerp(0.1, 0.36, near), "rgba(30,20,52,0.28)");
      return;
    }
    // Cracks shoot out and close again.
    const long = easeOutCubic(span(hit, 0, 0.14)) * (1 - easeInCubic(span(hit, 0.6, 1)));
    ctx.fillStyle = "rgba(52,38,74,0.7)";
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.5 * (hash1(i, 91) - 0.5);
      const reach = R * (1.15 + 0.85 * hash1(i, 92)) * long;
      const bend = 0.7 * (hash1(i, 93) - 0.5);
      const half = 0.13 * long;
      const at = (angle: number, far: number) =>
        [Math.cos(angle) * far, GROUND + Math.sin(angle) * far * 0.42] as const;
      // A wedge with a kink, wide under the feet and gone at its tip.
      ctx.moveTo(...at(a - half * 2.2, R * 0.55));
      ctx.lineTo(...at(a + bend - half, reach * 0.62));
      ctx.lineTo(...at(a, reach));
      ctx.lineTo(...at(a + bend + half * 0.4, reach * 0.55));
      ctx.lineTo(...at(a + half * 2.2, R * 0.55));
      ctx.closePath();
    }
    ctx.fill();
    const wave = span(hit, 0, 0.5);
    const out = easeOutCubic(wave);
    ring(ctx, 0, GROUND, R * (0.8 + 3.2 * out), R * (0.3 + 1.2 * out), 5 * (1 - wave), "#fff3d1");
  },
  portal(ctx, p) {
    const open = portalOpen(p);
    if (open <= 0.02) return;
    const rx = R * 1.75 * open;
    const ry = R * 0.66 * open;
    oval(ctx, 0, GROUND, rx * 1.12, ry * 1.18, "#ff9d3c");
    oval(ctx, 0, GROUND, rx, ry, "#3b1f7a");
    // Arms of the whirl, turning in.
    for (let i = 0; i < 3; i++) {
      const turn = p * 11 + (i / 3) * TAU;
      ctx.strokeStyle = i === 1 ? "#c79bff" : "#8a5cf0";
      ctx.lineWidth = 2.6 * open;
      ctx.beginPath();
      for (let j = 0; j <= 10; j++) {
        const k = j / 10;
        const a = turn + k * 2.6;
        const x = Math.cos(a) * rx * 0.88 * (1 - k);
        const y = GROUND + Math.sin(a) * ry * 0.88 * (1 - k);
        if (j === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  },
};

/** Water thrown up around the puddle: half of it behind the figure, half in front. */
function drops(ctx: Ctx, p: number, behind: boolean) {
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + 0.2 * hash1(i, 41);
    if (Math.sin(a) < 0 !== behind) continue;
    const k = span(p, 0.12 + 0.05 * hash1(i, 42), 0.62 + 0.16 * hash1(i, 43));
    if (k <= 0 || k >= 1) continue;
    const far = R * (0.9 + 1.5 * k * (0.6 + 0.6 * hash1(i, 44)));
    const high = R * (2.2 + 1.8 * hash1(i, 45)) * 4 * k * (1 - k);
    const r = R * (0.12 + 0.1 * hash1(i, 46)) * (1 - 0.5 * k);
    const x = Math.cos(a) * far;
    const y = GROUND + Math.sin(a) * far * 0.36 - high;
    // Stretched along the way it flies.
    const up = 1 - 2 * k;
    ctx.fillStyle = i % 3 === 0 ? "#d6f3ff" : "#62c1ea";
    ctx.beginPath();
    ctx.ellipse(x, y, r * (1.1 - 0.3 * Math.abs(up)), r * (1 + 0.7 * Math.abs(up)), Math.cos(a) * up * 0.5, 0, TAU);
    ctx.fill();
  }
}

const FRONT: Record<Effect, Pass> = {
  ...MORE_FRONT,
  poof(ctx, p) {
    poofSmoke(ctx, p, 6, 11);
    // The first thick clump, before anyone can be seen in it.
    for (let i = 0; i < 4; i++) {
      const size = swellAndShrink(span(p, 0.02 * i, 0.4 + 0.04 * i));
      const a = i * 1.9 + 2.4;
      const off = i === 3 ? 0 : R * 0.62 * size;
      puff(
        ctx,
        Math.cos(a) * off,
        -R * 0.35 + Math.sin(a) * off,
        R * (i === 3 ? 0.95 : 0.85) * size,
        "#fbf8ff",
        "#d8d2e8",
      );
    }
    for (let i = 0; i < 5; i++) {
      const s = span(p, 0.12, 0.7);
      const a = -Math.PI / 2 + (i - 2) * 0.62;
      const far = R * (1.2 + 1.7 * easeOutCubic(s));
      star(ctx, Math.cos(a) * far, -R * 0.5 + Math.sin(a) * far, R * 0.34 * swellAndShrink(s), "#ffd34d");
    }
  },
  splash(ctx, p) {
    // A crown of water stands up along the near edge while they come through.
    const up = Math.sin(span(p, 0.1, 0.52) * Math.PI);
    if (up > 0.02) {
      ctx.fillStyle = "#a5e0f7";
      ctx.beginPath();
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.04 + (0.92 * i) / 8);
        const x = Math.cos(a) * R * 1.45;
        const y = GROUND + Math.sin(a) * R * 0.42;
        const high = R * (0.7 + 0.7 * hash1(i, 47)) * up;
        const lean = Math.cos(a) * R * 0.4 * up;
        ctx.moveTo(x - R * 0.24, y);
        ctx.quadraticCurveTo(x - R * 0.02, y - high * 0.3, x + lean, y - high);
        ctx.quadraticCurveTo(x + R * 0.1, y - high * 0.3, x + R * 0.24, y);
        ctx.quadraticCurveTo(x, y + R * 0.14, x - R * 0.24, y);
      }
      ctx.fill();
    }
    drops(ctx, p, false);
  },
  parcel(ctx, p) {
    // Once it lies flat they walk over it: from then on it is part of the pass behind them.
    if (p < PARCEL_OPEN)
      inParcel(ctx, p, () => {
        // The front falls open toward us once they are out.
        const drop = easeInOutCubic(span(p, 0.54, 0.66));
        const tall = BOX_H * (1 - 1.32 * drop);
        ctx.fillStyle = drop > 0.76 ? CARD_IN : CARD;
        ctx.beginPath();
        ctx.moveTo(-BOX_W, 0);
        ctx.lineTo(BOX_W, 0);
        ctx.lineTo(BOX_W * (1 + 0.14 * drop), -tall);
        ctx.lineTo(-BOX_W * (1 + 0.14 * drop), -tall);
        ctx.fill();
        if (drop < 0.7) {
          ctx.fillStyle = CARD_DARK;
          ctx.fillRect(BOX_W * 0.72, -tall, BOX_W * 0.28, tall);
          // Tape down the middle and the "this way up" arrow.
          ctx.fillStyle = "#f3dca6";
          ctx.fillRect(-R * 0.17, -tall, R * 0.34, tall * 0.42);
          ctx.fillStyle = "#6b4520";
          ctx.beginPath();
          const ax = -BOX_W * 0.55;
          ctx.moveTo(ax, -tall * 0.62);
          ctx.lineTo(ax + R * 0.24, -tall * 0.42);
          ctx.lineTo(ax + R * 0.09, -tall * 0.42);
          ctx.lineTo(ax + R * 0.09, -tall * 0.2);
          ctx.lineTo(ax - R * 0.09, -tall * 0.2);
          ctx.lineTo(ax - R * 0.09, -tall * 0.42);
          ctx.lineTo(ax - R * 0.24, -tall * 0.42);
          ctx.fill();
        }
        const flap = easeOutBack(span(p, 0.4, 0.54), 2);
        ctx.fillStyle = "#e7bd80";
        if (flap <= 0) {
          // Shut: the lid's edge.
          ctx.fillRect(-BOX_W * 1.04, -BOX_H - R * 0.16, BOX_W * 2.08, R * 0.2);
        } else if (drop < 0.9) {
          for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(side * BOX_W, -BOX_H);
            ctx.lineTo(side * BOX_W, -BOX_H + R * 0.35);
            ctx.lineTo(side * (BOX_W + R * 0.75 * flap), -BOX_H + R * (0.1 - 0.25 * flap));
            ctx.lineTo(side * (BOX_W + R * 0.6 * flap), -BOX_H - R * 0.3 * flap);
            ctx.fill();
          }
        }
      });
    // Packing flakes fly with them.
    for (let i = 0; i < 14; i++) {
      const k = span(p, 0.4 + 0.03 * hash1(i, 20), 0.86 + 0.14 * hash1(i, 21));
      if (k <= 0 || k >= 1) continue;
      const side = hash1(i, 22) * 2 - 1;
      const x = side * R * (0.5 + 2.6 * easeOutCubic(k));
      const y = GROUND - BOX_H - R * (3.4 + 2 * hash1(i, 23)) * 3 * k * (1 - k) + k * k * BOX_H;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(k * 9 * side + i);
      ctx.fillStyle = i % 2 === 0 ? "#fff6e2" : "#f3dca6";
      ctx.fillRect(-2.6, -1.5, 5.2 * (1 - k * k * 0.6), 3);
      ctx.restore();
    }
    // Dust where it hits the floor.
    const hit = span(p, 0.2, 0.42);
    if (hit > 0 && hit < 1)
      for (const side of [-1, 1])
        puff(
          ctx,
          side * (BOX_W + R * 1.1 * easeOutCubic(hit)),
          GROUND - R * 0.15,
          R * 0.42 * swellAndShrink(hit),
          "#f3ecdc",
          "#d5cab4",
        );
  },
  lift(ctx, p) {
    inLift(ctx, p, () => {
      const open = easeInOutCubic(span(p, 0.26, 0.5));
      const panel = LIFT_W * (1 - open);
      const top = -LIFT_H + R * 0.62;
      const tall = LIFT_H - R * 0.62;
      if (panel > 0.3)
        for (const side of [-1, 1]) {
          const x = side < 0 ? -LIFT_W : LIFT_W - panel;
          ctx.fillStyle = "#b7c1d1";
          ctx.fillRect(x, top, panel, tall);
          ctx.fillStyle = "#8f9bb0";
          ctx.fillRect(side < 0 ? x + panel - 2 : x, top, 2, tall);
          ctx.fillStyle = "#d8dfe9";
          ctx.fillRect(x + panel * 0.28, top + R * 0.3, panel * 0.16, tall - R * 0.6);
        }
      if (p < LIFT_OUT) liftFrame(ctx, p);
    });
  },
  beam(ctx, p) {
    const w = beamWidth(p);
    if (w > 0.3)
      for (let i = 0; i < 4; i++) {
        // Rings of light ride down the beam.
        const k = (p * 2.6 + i / 4) % 1;
        const y = lerp(SAUCER_Y * 0.8, GROUND, k);
        const wide = w * lerp(0.5, 1, k);
        ctx.strokeStyle = "rgba(214,252,255,0.8)";
        ctx.lineWidth = 1.6 * Math.sin(k * Math.PI);
        ctx.beginPath();
        ctx.ellipse(0, y, wide, wide * 0.28, 0, 0.1, Math.PI - 0.1);
        ctx.stroke();
      }
    // The line that builds them.
    const { from } = arrivalPose("beam", p);
    if (from !== null && p > 0.2) {
      const y = GROUND - from;
      ctx.fillStyle = "#fff";
      ctx.fillRect(-w * 0.92, y - 1.1, w * 1.84, 2.2);
    }
    const { x, y } = saucerAt(p);
    const lean = p > 0.84 ? 0.25 : Math.sin(p * 14) * 0.05;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(lean);
    oval(ctx, 0, -R * 0.3, R * 0.62, R * 0.55, "#a9efff");
    oval(ctx, -R * 0.18, -R * 0.44, R * 0.16, R * 0.12, "#ffffff");
    oval(ctx, 0, R * 0.06, R * 1.5, R * 0.42, "#7b87a3");
    oval(ctx, 0, -R * 0.04, R * 1.5, R * 0.36, "#c5cede");
    for (let i = 0; i < 5; i++)
      oval(ctx, (i - 2) * R * 0.52, R * 0.1, 2.1, 2.1, (Math.floor(p * 22) + i) % 3 === 0 ? "#ffe14d" : "#ff7f9f");
    ctx.restore();
  },
  fireworks(ctx, p) {
    for (let i = 0; i < 6; i++) {
      const k = span(p, 0.02, 0.4);
      const a = Math.PI + ((i + 0.5) / 6) * Math.PI;
      const far = R * (1 + 1.3 * easeOutCubic(k));
      star(ctx, Math.cos(a) * far, -R * 0.2 + Math.sin(a) * far, R * 0.3 * swellAndShrink(k), PARTY[i % 5]!);
    }
  },
  stomp(ctx, p) {
    if (p < 0.22) {
      // Streaks of the fall.
      const y = arrivalPose("stomp", p).dy;
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      for (let i = 0; i < 4; i++)
        ctx.fillRect((i - 1.5) * R * 0.62, y - R * (3.4 + 0.8 * hash1(i, 98)), 1.8, R * (1.1 + hash1(i, 99)));
      return;
    }
    const hit = span(p, 0.22, 0.9);
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const k = span(hit, 0, 0.6 + 0.4 * hash1(i, 95));
      const out = easeOutCubic(k) * R * (1.4 + 1.5 * hash1(i, 96));
      puff(
        ctx,
        side * (R * 0.6 + out),
        GROUND - R * (0.05 + 0.6 * k * hash1(i, 97)),
        R * (0.34 + 0.2 * hash1(i, 94)) * swellAndShrink(k),
        "#f3ecdc",
        "#d5cab4",
      );
    }
    // Chips of floor.
    ctx.fillStyle = "#5b5170";
    for (let i = 0; i < 8; i++) {
      const k = span(hit, 0, 0.7);
      if (k >= 1) break;
      const side = (i % 2 === 0 ? -1 : 1) * (0.25 + 0.75 * hash1(i, 101));
      const x = side * R * (0.8 + 2.4 * k);
      const y = GROUND - R * (1.6 + 1.6 * hash1(i, 102)) * 4 * k * (1 - k);
      const size = R * 0.16 * (1 - 0.6 * k);
      ctx.fillRect(x - size, y - size, size * 2, size * 1.5);
    }
  },
  portal(ctx, p) {
    const open = portalOpen(p);
    const rx = R * 1.75 * open;
    const ry = R * 0.66 * open;
    if (open > 0.02 && p < PORTAL_OUT) {
      // The near rim, over their legs until they step out.
      ctx.strokeStyle = "#ffc46b";
      ctx.lineWidth = 3 * open;
      ctx.beginPath();
      ctx.ellipse(0, GROUND, rx * 1.05, ry * 1.1, 0, 0.05, Math.PI - 0.05);
      ctx.stroke();
    }
    // Sparks thrown off the turning rim.
    for (let i = 0; i < 14; i++) {
      const k = (p * 2.4 + i / 14) % 1;
      const born = p - k / 2.4;
      if (born < 0.04 || born > 0.66) continue;
      const a = hash1(i + Math.round(born * 40) * 14, 61) * TAU;
      const far = 1 + 0.5 * easeOutCubic(k);
      const x = Math.cos(a) * R * 1.8 * far;
      const y = GROUND + Math.sin(a) * R * 0.68 * far - R * 1.5 * k + R * 0.9 * k * k;
      star(ctx, x, y, R * 0.24 * (1 - k), i % 2 === 0 ? "#ffc46b" : "#c79bff");
    }
    const shut = span(p, 0.86, 1);
    if (shut > 0) ring(ctx, 0, GROUND, R * 2.2 * shut, R * 0.8 * shut, 3 * (1 - shut), "#c79bff");
  },
};

/**
 * Someone arriving: the effect round the spot they came in at (`spot`), and `drawFigure` between its two
 * passes, put on the way `arrivalPose` says. `feet` is where the figure is now, a step on if they walk.
 */
export function drawArriving(
  ctx: Ctx,
  effect: Effect,
  p: number,
  spot: { x: number; y: number },
  feet: { x: number; y: number },
  drawFigure: () => void,
  /** One of too many at once: a ring on the floor and a small pop instead of the whole show. */
  lite = false,
): void {
  if (lite) {
    const k = easeOutCubic(p);
    ring(ctx, spot.x, spot.y + GROUND, R * (0.5 + 1.4 * k), R * (0.17 + 0.45 * k), 3 * (1 - k), "#ffffff");
    const size = easeOutBack(clamp01(p / 0.35));
    const floor = feet.y + GROUND;
    ctx.save();
    ctx.translate(feet.x, floor);
    ctx.scale(size, size);
    ctx.translate(-feet.x, -floor);
    if (size > 0.01) drawFigure();
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.translate(spot.x, spot.y);
  BACK[effect](ctx, p);
  ctx.restore();

  const { hidden, sx, sy, dy, hole, from, upto, slit } = arrivalPose(effect, p);
  if (!hidden) {
    const floor = feet.y + GROUND;
    ctx.save();
    if (hole > 0) {
      ctx.beginPath();
      ctx.rect(feet.x - R * 7, floor - R * 14, R * 14, R * 14);
      ctx.ellipse(feet.x, floor, hole, hole * 0.36, 0, 0, TAU);
      ctx.clip();
    } else if (from !== null) {
      ctx.beginPath();
      ctx.rect(feet.x - R * 7, floor - R * 14, R * 14, R * 14 - from);
      ctx.clip();
    } else if (upto !== null) {
      ctx.beginPath();
      ctx.rect(feet.x - R * 7, floor - upto, R * 14, upto + R);
      ctx.clip();
    } else if (slit !== null) {
      ctx.beginPath();
      ctx.rect(feet.x - slit, floor - R * 14, slit * 2, R * 14 + 4);
      ctx.clip();
    }
    ctx.translate(feet.x, floor + dy);
    ctx.scale(sx, sy);
    ctx.translate(-feet.x, -floor);
    drawFigure();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(spot.x, spot.y);
  FRONT[effect](ctx, p);
  ctx.restore();
}
