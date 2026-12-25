import type { LobbyFacing } from "@plaza/contracts";
import { AVATAR_RADIUS, WALK_SPEED } from "@plaza/contracts";
import { drawContactShadow } from "./figure-draw";
import { clamp01, easeOutCubic, hash1 } from "./procedural";
import { moveHeight, type JumpPose } from "./jump";
import { HOP, type JumpFx } from "./jump-moves";

/**
 * What a jump leaves in the room, under the person: their shadow, the dust, and the smoke, steam, embers, cloud
 * steps and lightning of what they wear (jump-moves.ts). Every particle is worked out from the jump's age alone, so
 * there is nothing to keep between frames and every screen shows the same ones. Capped a jump, plain fills, no
 * shadows, no filters, and nothing is made while drawing. Reduced motion shows the shadow only.
 */

type Ctx = CanvasRenderingContext2D;
const R = AVATAR_RADIUS;
/** Where the feet touch the floor in figure space (`GROUND` in figure-companion.ts). */
const FEET = R * 0.92;
const TAU = Math.PI * 2;

type Shape = "puff" | "spark" | "shard" | "cloud";
/** What trails behind on the way: one every `gap` ms, each lasting `life`. */
type Trail = {
  shape: Shape;
  light: string;
  shade: string;
  gap: number;
  life: number;
  n: number;
  /** Size at birth and at the end. */
  r0: number;
  r1: number;
  /** Where it leaves the body: either side of the middle, and up from the soles. */
  x: number;
  y: number;
  /** Units it drifts down (or up, below 0) and to the side over its life. */
  sink: number;
  spread: number;
};
/** The puff on the floor as they leave and land: a ring and what flies off it. */
type Floor = { ring: string; bit: string; shape: Shape; n: number; size: number };
type Spec = { trail: Trail | null; floor: Floor | null };

const puffs = (light: string, shade: string, over: Partial<Trail> = {}): Trail => ({
  shape: "puff",
  light,
  shade,
  gap: 46,
  life: 540,
  n: 18,
  r0: 2.2,
  r1: 5.8,
  x: 5.4,
  y: 6,
  sink: 9,
  spread: 4,
  ...over,
});
const DUST = "#cfc5ae";
const SPECS: { readonly [K in JumpFx]: Spec } = {
  smoke: { trail: puffs("#f3f4f6", "#aeb6c2"), floor: { ring: "#ffffff", bit: "#c3c9d2", shape: "puff", n: 8, size: 4 } },
  rocket: {
    trail: puffs("#ffd07a", "#ef6a2c", { r0: 2.8, r1: 1.4, y: 0, x: 4, life: 380, sink: 12, spread: 3 }),
    floor: { ring: "#ffb347", bit: "#c3c9d2", shape: "puff", n: 8, size: 4.2 },
  },
  steam: {
    trail: puffs("#ffffff", "#b9ccd8", { x: 13, y: 24, r0: 1.8, r1: 6, sink: -5, spread: 11, gap: 74, life: 560, n: 14 }),
    floor: { ring: "#ffffff", bit: "#dbe6ec", shape: "puff", n: 10, size: 4.6 },
  },
  gust: { trail: null, floor: { ring: "#ffffff", bit: DUST, shape: "puff", n: 8, size: 3 } },
  wash: { trail: null, floor: { ring: "#8fd4ff", bit: "#d9f1ff", shape: "puff", n: 6, size: 2.4 } },
  ember: {
    trail: puffs("#ffcf5a", "#f0552b", { shape: "spark", x: 13, y: 26, r0: 3.6, r1: 1.2, sink: 24, spread: 7, gap: 52, life: 700, n: 18 }),
    floor: { ring: "#ff9a3c", bit: "#ffb52e", shape: "spark", n: 10, size: 2.8 },
  },
  gold: {
    trail: puffs("#fff0b0", "#e2a81c", { shape: "spark", x: 15, y: 30, r0: 3.6, r1: 1.2, sink: 26, spread: 6, gap: 60, life: 760, n: 16 }),
    floor: { ring: "#f0bf26", bit: "#ffd95e", shape: "spark", n: 12, size: 2.6 },
  },
  cloud: {
    trail: puffs("#ffffff", "#bcd6ee", { shape: "cloud", x: 0, y: -1, r0: 4.4, r1: 5.4, gap: 210, life: 760, n: 5, sink: 0, spread: 5 }),
    floor: { ring: "#ffffff", bit: "#e3effa", shape: "puff", n: 8, size: 4.4 },
  },
  thunder: {
    trail: puffs("#fff6b8", "#5fc0ff", { shape: "spark", x: 5, y: 0, r0: 2.4, r1: 0.8, sink: 9, spread: 9, gap: 58, life: 360, n: 12 }),
    floor: { ring: "#8fdcff", bit: "#ffe45c", shape: "spark", n: 8, size: 2.6 },
  },
  paper: {
    trail: puffs("#ffffff", "#8fb8e8", { shape: "shard", x: 12, y: 24, r0: 2.6, r1: 2.2, sink: 24, spread: 8, gap: 110, life: 820, n: 9 }),
    floor: { ring: "#ffffff", bit: "#f4f7fb", shape: "shard", n: 6, size: 2.4 },
  },
}; // prettier-ignore

function star(ctx: Ctx, x: number, y: number, r: number) {
  const w = r * 0.32;
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + w, y - w);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x + w, y + w);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - w, y + w);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x - w, y - w);
}
function mote(ctx: Ctx, shape: Shape, x: number, y: number, r: number, light: string, shade: string, turn: number) {
  if (shape === "spark") {
    ctx.fillStyle = shade;
    ctx.beginPath();
    star(ctx, x, y, r * 1.35);
    ctx.fill();
    ctx.fillStyle = light;
    ctx.beginPath();
    star(ctx, x, y, r * 0.8);
    ctx.fill();
    return;
  }
  if (shape === "shard") {
    // A slip of paper, tumbling: seen flat, then on its edge.
    const w = r * 1.3;
    const h = r * (0.25 + 0.75 * Math.abs(Math.cos(turn)));
    const s = Math.sin(turn * 0.7) * r * 0.6;
    ctx.fillStyle = Math.cos(turn) > 0 ? light : shade;
    ctx.beginPath();
    ctx.moveTo(x - w, y - h * 0.5 + s);
    ctx.lineTo(x + w * 0.6, y - h - s);
    ctx.lineTo(x + w, y + h * 0.5 - s);
    ctx.lineTo(x - w * 0.6, y + h + s);
    ctx.fill();
    return;
  }
  const wide = shape === "cloud";
  for (let pass = 0; pass < 2; pass++) {
    ctx.fillStyle = pass === 0 ? shade : light;
    const dy = pass === 0 ? r * 0.26 : 0;
    ctx.beginPath();
    if (wide) {
      ctx.ellipse(x, y + dy + r * 0.2, r * 1.9, r * 0.62, 0, 0, TAU);
      ctx.moveTo(x - r * 0.1, y + dy - r * 0.3);
      ctx.arc(x - r * 0.75, y + dy - r * 0.3, r * 0.65, 0, TAU);
      ctx.moveTo(x + r * 1.15, y + dy - r * 0.45);
      ctx.arc(x + r * 0.35, y + dy - r * 0.45, r * 0.8, 0, TAU);
    } else ctx.arc(x, y + dy, r, 0, TAU);
    ctx.fill();
  }
}

/** The ring and what flies off it, `t` 0 to 1. */
function burst(ctx: Ctx, floor: Floor, t: number, alpha: number, lite: boolean) {
  if (t <= 0 || t >= 1) return;
  const out = easeOutCubic(t);
  ctx.globalAlpha = alpha * (1 - t) * 0.75;
  ctx.strokeStyle = floor.ring;
  ctx.lineWidth = 2.6 * (1 - t) + 0.4;
  ctx.beginPath();
  ctx.ellipse(0, FEET, R * (0.5 + out * 1.25), R * (0.18 + out * 0.42), 0, 0, TAU);
  ctx.stroke();
  const n = lite ? floor.n >> 1 : floor.n;
  for (let i = 0; i < n; i++) {
    // Out to the sides more than toward us, so the feet stay clear.
    const a = ((i + 0.5) / n) * TAU;
    const far = 0.72 + hash1(i, 5) * 0.5;
    const x = Math.cos(a) * R * (0.45 + out * 1.05) * far;
    const y = FEET + Math.sin(a) * R * (0.12 + out * 0.3) * far - Math.sin(t * Math.PI) * 4 * hash1(i, 9);
    ctx.globalAlpha = alpha * (1 - t) * 0.9;
    mote(
      ctx,
      floor.shape,
      x,
      y,
      floor.size * (0.55 + out * 0.6) * (0.7 + hash1(i, 3) * 0.5),
      floor.bit,
      floor.ring,
      t * 9 + i,
    );
  }
}

/** A bolt from `y` down to the floor `side` of them. */
function bolt(ctx: Ctx, side: number, y: number, seed: number, alpha: number) {
  const x0 = side * 7;
  const x1 = side * (15 + hash1(seed, 2) * 7);
  for (const pass of BOLT) {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = pass.fill;
    ctx.lineWidth = pass.wide;
    ctx.lineJoin = "miter";
    ctx.beginPath();
    ctx.moveTo(x0, y);
    for (let i = 1; i < 5; i++) {
      const k = i / 5;
      const jag = (i % 2 ? 1 : -1) * side * (2.6 + hash1(i, seed) * 2.4);
      ctx.lineTo(x0 + (x1 - x0) * k + jag, y + (FEET - y) * k);
    }
    ctx.lineTo(x1, FEET + 1);
    ctx.stroke();
  }
}
const BOLT = [
  { fill: "#4aa9ee", wide: 3.4 },
  { fill: "#fffbe0", wide: 1.5 },
] as const;

/** Where someone walking goes, along x and y, units a ms: what they leave stays behind. */
const drift = (facing: LobbyFacing, axis: "x" | "y"): number => {
  const v = WALK_SPEED / 1000;
  if (axis === "x") return facing === "left" ? -v : facing === "right" ? v : 0;
  return facing === "up" ? -v : facing === "down" ? v : 0;
};

/** A plain hop's puff, either side of the feet. */
function dust(ctx: Ctx, t: number, alpha: number) {
  // Out fast, then fading: ease-out on the spread, linear on the fade.
  const spread = 1 - (1 - t) * (1 - t);
  ctx.fillStyle = "rgba(226,220,206,1)";
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 2; i++) {
      ctx.globalAlpha = alpha * (1 - t) * (i === 0 ? 0.55 : 0.4);
      const x = side * (R * 0.55 + spread * R * (0.5 + i * 0.35));
      const y = FEET - spread * R * (0.12 + i * 0.1);
      ctx.beginPath();
      ctx.arc(x, y, R * (0.12 + spread * (0.14 - i * 0.03)), 0, TAU);
      ctx.fill();
    }
  }
}

/** Take-off bursts last this long. */
const OFF_MS = 420;

/**
 * Everything under a jump, feet at the origin's `FEET`, before the figure: the contact shadow shrinking and fading as
 * they rise, then what the item leaves. `lift` is what else moves them up (a stride's bob), for the shadow.
 */
export function drawJumpGround(
  ctx: Ctx,
  hop: JumpPose,
  lift: number,
  facing: LobbyFacing,
  walking: boolean,
  lite = false,
): void {
  const alpha = ctx.globalAlpha;
  const { move, ms } = hop;
  const k = 1 - 0.35 * hop.air;
  ctx.save();
  ctx.globalAlpha = alpha * (1 - 0.55 * hop.air);
  ctx.translate(0, R * 0.78);
  ctx.scale(k, k);
  ctx.translate(0, -R * 0.78);
  drawContactShadow(ctx, lift);
  ctx.restore();
  const spec = move.fx ? SPECS[move.fx] : null;
  const landed = hop.dust;
  if (!spec && landed === null) return;
  ctx.save();
  if (!spec) {
    if (landed! < 1) dust(ctx, landed!, alpha * (move === HOP ? 1 : 0.5 + move.thud * 0.5));
    ctx.restore();
    return;
  }
  // Nothing of it under reduced motion, where the pose has no burst, no way through the air and no dust.
  const running = hop.wind + hop.burst + hop.fly + hop.land > 0;
  if (running) {
    const vx = walking ? drift(facing, "x") : 0;
    const vy = walking ? drift(facing, "y") : 0;
    const side = facing === "left" ? -1 : facing === "right" ? 1 : 0;
    const { trail, floor } = spec;
    if (floor) {
      if (ms > 0 && ms < OFF_MS) {
        ctx.save();
        ctx.translate(-vx * ms, -vy * ms);
        burst(ctx, floor, ms / OFF_MS, alpha, lite);
        ctx.restore();
      }
      if (landed !== null) burst(ctx, floor, landed, alpha * (0.45 + move.thud * 0.55), lite);
      if (move.fx === "wash" && hop.fly > 0) {
        // The air pushed down on the floor, ring after ring while they hang there.
        for (let i = 0; i < 2; i++) {
          const t = (ms / 420 + i / 2) % 1;
          ctx.globalAlpha = alpha * hop.fly * Math.sin(t * Math.PI) * 0.55;
          ctx.strokeStyle = floor.ring;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(0, FEET, R * (0.4 + t * 0.95), R * (0.14 + t * 0.32), 0, 0, TAU);
          ctx.stroke();
        }
      }
    }
    if (trail) {
      const last = move.air * 0.86;
      const n = lite ? trail.n >> 1 : trail.n;
      const gap = lite ? trail.gap * 2 : trail.gap;
      for (let i = 0; i < n; i++) {
        const born = i * gap;
        const age = ms - born;
        if (born > last || age < 0) break;
        if (age >= trail.life) continue;
        const t = age / trail.life;
        const way = i % 2 ? 1 : -1;
        const a = hash1(i, 11);
        const b = hash1(i, 23);
        // Side on the pair is behind the body rather than either side of it.
        const from = side === 0 ? way * trail.x : -side * (trail.x * 0.7 + 3) + way;
        const x = from + (side === 0 ? way : -side) * trail.spread * t * (0.5 + a) - vx * age;
        const y = FEET - trail.y - moveHeight(move, move.wind + born) + trail.sink * t * (0.6 + b * 0.8);
        const r = (trail.r0 + (trail.r1 - trail.r0) * easeOutCubic(t)) * (0.8 + a * 0.4);
        ctx.globalAlpha = alpha * Math.min(1, (1 - t) * 1.6) * clamp01(age / 40);
        mote(ctx, trail.shape, x, Math.min(y, FEET) - vy * age, r, trail.light, trail.shade, t * 11 + i * 2);
      }
    }
    if (move.fx === "thunder") {
      const hit = ms >= 0 && ms < 170 ? ms / 170 : landed !== null && landed < 0.5 ? landed * 2 : -1;
      if (hit >= 0) {
        // Three quick flickers, a new path each.
        const flick = Math.floor(hit * 3);
        const on = alpha * (1 - (hit * 3 - flick) * 0.6) * (1 - hit * 0.4);
        const top = FEET - 24 - hop.lift * 0.5;
        bolt(ctx, -1, top, flick + 3, on);
        bolt(ctx, 1, top, flick + 7, on);
      }
    }
  }
  ctx.restore();
}

/** Puts the context where the jumping body is: up, and squashed about the feet. The caller saves and restores. */
export function liftJump(ctx: Ctx, hop: JumpPose): void {
  if (hop.lift !== 0) ctx.translate(0, -hop.lift);
  if (hop.squash === 0) return;
  ctx.translate(0, FEET);
  ctx.scale(1 + hop.squash, 1 - hop.squash);
  ctx.translate(0, -FEET);
}

const ROUND: readonly LobbyFacing[] = ["down", "right", "up", "left"];
/** The way they face part way through a pirouette; `facing` for every jump without one. */
export function spinFacing(hop: JumpPose | null, facing: LobbyFacing): LobbyFacing {
  const turns = hop?.move.spin;
  if (!hop || !turns || hop.fly <= 0) return facing;
  const step = Math.min(4 * turns, Math.floor((hop.ms / hop.move.air) * (4 * turns + 0.6)));
  return ROUND[(ROUND.indexOf(facing) + step) % 4]!;
}
