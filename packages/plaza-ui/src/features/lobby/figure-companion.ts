import { AVATAR_RADIUS, type LobbyAura } from "@plaza/contracts";
import { celOval } from "./cel";
import { alpha, celShade } from "./figure-kit";
import { clamp01, hash1 } from "./procedural";
import { MORE_AURA_BACK, MORE_AURA_FRONT } from "./figure-companion-more";
import { PACK_AURA_BACK, PACK_AURA_FRONT } from "./figure-companion-packs";

/**
 * The aura behind and around a figure, drawn in the figure's own space (origin at its centre, ground at
 * `GROUND`), in its cel look: flat bright colour per part, one hard shade step away from the upper-left
 * light, no gloss or soft glows.
 *
 * Two passes: `drawAuraBack` before the body, and `drawAuraFront` after it for the parts that orbit in
 * front (sparkles, leaves), so they pass over the person and then behind instead of always sitting
 * behind. The companion pet beside the figure is in `figure-pets.ts`.
 */

type Ctx = CanvasRenderingContext2D;
const R = AVATAR_RADIUS;
const TAU = Math.PI * 2;
/** Where the floor is in figure space, under the feet (matches `FEET_Y`). */
const GROUND = R * 0.92;

// ---------------------------------------------------------------------------------------------
// Pure motion maths (tested)

/** 0 to 1 to 0 over a particle's life, with a soft fade in and a longer fade out. */
export const lifeEnvelope = (p: number): number => clamp01(Math.min(p / 0.2, (1 - p) / 0.3));

/** A particle's life phase, 0..1, for the `i`-th of `n` on a `period` ms loop; never zero-alpha at `t = 0`. */
export function lifePhase(t: number, period: number, i: number, n: number): number {
  const p = (t / period + i / n + 0.15) % 1;
  return p < 0 ? p + 1 : p;
}

// ---------------------------------------------------------------------------------------------
// Shapes

export function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU);
  ctx.fill();
}

/** A cel volume: one flat colour with a hard shade crescent on the lower right (no highlight or rim). */
export function volume(ctx: Ctx, x: number, y: number, rx: number, ry: number, base: string, rot = 0) {
  celOval(ctx, x, y, Math.max(0.01, rx), Math.max(0.01, ry), base, rot);
}

// ---------------------------------------------------------------------------------------------
// Auras

/** What the person is doing, for the auras that answer it: 0 to 1, already eased. */
export type AuraActs = { walk: number; talk: number; /** -1 left, 1 right, 0 toward or away from us. */ dir: number };
export type AuraCtx = { ctx: Ctx; colour: string; t: number; seed: number } & AuraActs;
const IDLE: AuraActs = { walk: 0, talk: 0, dir: 0 };

export function heart(ctx: Ctx, x: number, y: number, s: number) {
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

/** A chunky four-point star, flat: `s` is its half size. */
export function star(ctx: Ctx, x: number, y: number, s: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.5);
  ctx.quadraticCurveTo(x + s * 0.35, y - s * 0.35, x + s * 1.5, y);
  ctx.quadraticCurveTo(x + s * 0.35, y + s * 0.35, x, y + s * 1.5);
  ctx.quadraticCurveTo(x - s * 0.35, y + s * 0.35, x - s * 1.5, y);
  ctx.quadraticCurveTo(x - s * 0.35, y - s * 0.35, x, y - s * 1.5);
  ctx.fill();
}

/** A flat disc with its one hard shade crescent toward the lower right (the figure's cel light). */
function celDisc(ctx: Ctx, x: number, y: number, s: number, fill: string) {
  oval(ctx, x, y, s, s, fill);
  ctx.fillStyle = celShade(fill);
  ctx.beginPath();
  ctx.arc(x, y, s, -0.35, Math.PI * 0.85);
  ctx.arc(x - s * 0.3, y - s * 0.3, s * 1.05, Math.PI * 0.85, -0.35, true);
  ctx.fill();
}

/** A plump leaf, its lower half one shade step darker (no vein, no gloss). */
function leaf(ctx: Ctx, x: number, y: number, len: number, rot: number, tone: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = tone;
  ctx.beginPath();
  ctx.moveTo(-len, 0);
  ctx.quadraticCurveTo(0, -len * 0.78, len, 0);
  ctx.quadraticCurveTo(0, len * 0.78, -len, 0);
  ctx.fill();
  ctx.fillStyle = celShade(tone);
  ctx.beginPath();
  ctx.moveTo(-len, 0);
  ctx.quadraticCurveTo(0, len * 0.78, len, 0);
  ctx.quadraticCurveTo(0, len * 0.2, -len, 0);
  ctx.fill();
  ctx.restore();
}

/**
 * The light behind the person: two flat, hard-edged rings of the colour, the inner one denser
 * (the cel look's steps instead of a soft gradient; also cheaper per frame).
 */
export function halo(ctx: Ctx, colour: string, pulse: number) {
  ctx.fillStyle = alpha(colour, 0.11 + pulse * 0.025);
  ctx.beginPath();
  ctx.ellipse(0, -R * 0.35, R * 1.3, R * 1.5, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -R * 0.35, R * 0.98, R * 1.16, 0, 0, TAU);
  ctx.fill();
}

/** A flat pool of the colour on the floor: an outer and an inner hard-edged ellipse. */
export function floorGlow(ctx: Ctx, colour: string, pulse: number) {
  ctx.fillStyle = alpha(colour, 0.15 + pulse * 0.03);
  ctx.beginPath();
  ctx.ellipse(0, GROUND, R * 1.5, R * 0.48, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, GROUND, R * 1.0, R * 0.32, 0, 0, TAU);
  ctx.fill();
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
  acts: AuraActs = IDLE,
): void {
  const a: AuraCtx = { ctx, colour: colourOf(colour), t, seed, ...acts };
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
  acts: AuraActs = IDLE,
): void {
  const draw = AURA_FRONT[aura];
  if (!draw) return;
  ctx.save();
  draw({ ctx, colour: colourOf(colour), t, seed, ...acts });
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
  star(ctx, o.x, -R * 0.3 + o.y, s, front ? "#ffe27a" : "#f6c945");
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
  oval(ctx, x, y, 3, 2, i % 3 ? "#f9a8d4" : "#f472b6", t / 500 + i);
  ctx.globalAlpha = 1;
}

/** One of three little planets on a tilted ring, drawn behind or in front by depth. */
function planetAt({ ctx, t }: AuraCtx, i: number, front: boolean) {
  const o = orbit(t / 1600 + (i * TAU) / 3, R * 1.5, R * 0.55);
  if (o.front !== front) return;
  const x = o.x;
  const y = -R * 0.15 + o.y - o.x * 0.16;
  const s = front ? 3.6 : 2.8;
  celDisc(ctx, x, y, s, ["#f59e0b", "#38bdf8", "#f472b6"][i]!);
  if (i === 0) {
    ctx.strokeStyle = "#fde68a";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(x, y, s * 1.8, s * 0.55, -0.35, 0, TAU);
    ctx.stroke();
  }
}

const AURA_BACK: Record<Exclude<LobbyAura, "none">, (a: AuraCtx) => void> = {
  ...PACK_AURA_BACK,
  ...MORE_AURA_BACK,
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
      ctx.fillStyle = "#e5482a";
      flame(ctx, x, y, 4.6, h, lean);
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
        1.3 * (1 - p * 0.5),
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
      ctx.ellipse(x, y, 2.7, 2.1, -0.45, 0, TAU);
      ctx.fill();
      ctx.lineWidth = 1.5;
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
      const s = i % 3 ? 1.4 : 2;
      ctx.globalAlpha = lifeEnvelope(p);
      celDisc(ctx, x, y, s, "#f4f9ff");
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
      // A flat pale-blue bubble with a hard lit patch, no rim or gloss.
      ctx.fillStyle = "rgba(125,200,245,0.6)";
      ctx.beginPath();
      ctx.arc(x, y, s, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(235,248,255,0.85)";
      ctx.beginPath();
      ctx.arc(x - s * 0.32, y - s * 0.32, s * 0.42, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  },
  petals(a) {
    floorGlow(a.ctx, "#f9a8d4", 0);
    for (let i = 0; i < 9; i++) if (i % 2 === 0) petalAt(a, i);
  },
  orbit(a) {
    a.ctx.strokeStyle = "rgba(167,139,250,0.5)";
    a.ctx.lineWidth = 1.3;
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
      ctx.strokeStyle = "#3b82f6";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  },
};

const AURA_FRONT: Partial<Record<Exclude<LobbyAura, "none">, (a: AuraCtx) => void>> = {
  ...PACK_AURA_FRONT,
  ...MORE_AURA_FRONT,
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
