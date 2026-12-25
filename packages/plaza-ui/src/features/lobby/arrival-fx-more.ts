import { AVATAR_RADIUS, type LobbyArrival } from "@plaza/contracts";
import type { ArrivalPose } from "./arrival-fx";
import { clamp01, easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, hash1, lerp } from "./procedural";

/**
 * The ways in (and, played backwards, out) of v2.48, for `arrival-fx.ts`: how the figure stands at a moment
 * of each, and a pass behind and in front of it. Same rules: the flat cel look, pure functions of `p`,
 * nothing but the plain canvas, and at 0 and 1 nothing of the show is left.
 */

type Ctx = CanvasRenderingContext2D;
type Pass = (ctx: Ctx, p: number) => void;
export type MoreArrival = Extract<
  LobbyArrival,
  "pipe" | "crane" | "blueprint" | "gunungan" | "balloons" | "glitch" | "whirlwind" | "ice" | "curtain" | "weld"
>;

const R = AVATAR_RADIUS;
const TAU = Math.PI * 2;
const GROUND = R * 0.92;
/** A figure's height above the floor, hat and all. */
const TALL = R * 3.7;

const span = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
/** In over `a` to `b`, out over `c` to `d`. */
const shown = (p: number, a: number, b: number, c: number, d: number) =>
  easeOutBack(span(p, a, b), 1.2) * (1 - easeInCubic(span(p, c, d)));

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string) {
  if (rx <= 0.05 || ry <= 0.05) return;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}
function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number) {
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
}

export const MORE_RUNS: Record<MoreArrival, number> = {
  pipe: 1300,
  crane: 1400,
  blueprint: 1300,
  gunungan: 1400,
  balloons: 1400,
  glitch: 850,
  whirlwind: 1150,
  ice: 1200,
  curtain: 1300,
  weld: 1250,
};
export const MORE_FREE_AT: Record<MoreArrival, number> = {
  pipe: 0.86,
  crane: 0.6,
  blueprint: 0.62,
  gunungan: 0.66,
  balloons: 0.7,
  glitch: 0.72,
  whirlwind: 0.68,
  ice: 0.54,
  curtain: 0.62,
  weld: 0.64,
};

// ---------------------------------------------------------------------------------------------
// The figure

const PIPE_H = R * 1.35;
const pipeUp = (p: number) => easeOutBack(span(p, 0, 0.2), 1.3) * (1 - easeInOutCubic(span(p, 0.6, 0.86)));
/** Down on the hook: fast, then slowing over the floor. */
const craneY = (p: number) => -R * 11 * (1 - easeOutCubic(span(p, 0, 0.52)));
const balloonY = (p: number) => -R * 6.5 * (1 - easeInOutCubic(span(p, 0, 0.66)));
const weldSeam = (p: number) => TALL * easeInOutCubic(span(p, 0.12, 0.62));
const openWide = (p: number, a: number, b: number) => R * 1.35 * easeInOutCubic(span(p, a, b));

/** Coming from high up they start as a speck, so they never appear out of thin air in a tall room. */
function fromAfar(p: number, pose: ArrivalPose) {
  const near = easeOutCubic(span(p, 0, 0.16));
  pose.hidden = near <= 0.02;
  pose.sx *= near;
  pose.sy *= near;
}

export const MORE_POSES: Record<MoreArrival, (p: number, pose: ArrivalPose) => void> = {
  pipe(p, pose) {
    const out = easeOutBack(span(p, 0.2, 0.5), 1.1);
    const top = PIPE_H * pipeUp(p);
    pose.hidden = p <= 0.2;
    pose.dy = lerp(TALL, 0, out) - top;
    pose.from = out < 1 && p < 0.5 ? top : null;
    pose.sy = 1 + 0.1 * Math.sin(span(p, 0.2, 0.5) * Math.PI);
    pose.sx = 2 - pose.sy;
  },
  crane(p, pose) {
    pose.dy = craneY(p);
    const land = span(p, 0.52, 0.72);
    pose.sy = 1 - 0.1 * Math.sin(land * Math.PI) * (1 - land);
    pose.sx = 2 - pose.sy;
    fromAfar(p, pose);
  },
  blueprint(p, pose) {
    const wide = openWide(p, 0.24, 0.6);
    pose.hidden = wide <= 0.2;
    pose.slit = p < 0.6 ? wide : null;
  },
  gunungan(p, pose) {
    const wide = openWide(p, 0.38, 0.64);
    pose.hidden = wide <= 0.2;
    pose.slit = p < 0.64 ? wide : null;
  },
  balloons(p, pose) {
    pose.dy = balloonY(p);
    const land = span(p, 0.66, 0.84);
    pose.sy = 1 - 0.12 * Math.sin(land * Math.PI) * (1 - land);
    pose.sx = 2 - pose.sy;
    fromAfar(p, pose);
  },
  glitch(p, pose) {
    const step = Math.floor(p * 14);
    pose.hidden = p < 0.08 || (p < 0.6 && step % 3 === 1);
    if (p >= 0.7) return;
    pose.sx = 1 + 0.5 * (hash1(step, 5) - 0.5) * (1 - p);
    pose.sy = 1 + 0.24 * (hash1(step, 6) - 0.5) * (1 - p);
  },
  whirlwind(p, pose) {
    const k = span(p, 0.16, 0.7);
    pose.hidden = k <= 0;
    // Spinning, slower and slower, seen edge on and face on in turn.
    const spin = (1 - easeOutCubic(k)) * 13;
    pose.sx = lerp(0.35 + 0.65 * Math.abs(Math.cos(spin)), 1, k ** 3);
    pose.dy = -R * 0.9 * Math.sin(k * Math.PI);
  },
  ice(p, pose) {
    pose.hidden = p < 0.14;
    const pop = span(p, 0.46, 0.64);
    pose.dy = -R * 0.35 * Math.sin(pop * Math.PI);
  },
  curtain(p, pose) {
    const wide = openWide(p, 0.28, 0.6);
    pose.hidden = wide <= 0.2;
    pose.slit = p < 0.6 ? wide : null;
  },
  weld(p, pose) {
    const seam = weldSeam(p);
    pose.hidden = seam <= 0.5;
    pose.upto = p < 0.62 ? seam : null;
  },
};

// ---------------------------------------------------------------------------------------------
// The show

const HAZARD = ["#ffc93c", "#2b3145"] as const;
const BALLOONS = [
  ["#ed1c24", "#a80f16", -0.55, 0],
  ["#ffc93c", "#d49a14", 0.5, 0.35],
  ["#4f8ef7", "#2f62bd", 0, -0.7],
] as const;

function balloons(ctx: Ctx, p: number) {
  const gone = easeInCubic(span(p, 0.7, 1));
  const near = easeOutCubic(span(p, 0, 0.16)) * (1 - span(p, 0.92, 1));
  if (gone >= 1 || near <= 0.02) return;
  const y = balloonY(p) - gone * R * 9;
  const drift = Math.sin(p * 9) * R * 0.25 + gone * R * 0.8;
  const hx = R * 0.85;
  const hy = y + R * 0.1;
  ctx.save();
  ctx.translate(0, y);
  ctx.scale(near, near);
  ctx.translate(0, -y);
  ctx.strokeStyle = "rgba(60,50,80,0.7)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const [, , dx, dy] of BALLOONS) {
    ctx.moveTo(hx + (gone > 0 ? drift * 0.6 : 0), hy);
    ctx.quadraticCurveTo(hx, y - R * 1.6, hx + dx * R + drift, y - R * (2.9 - dy));
  }
  ctx.stroke();
  for (const [lit, dark, dx, dy] of BALLOONS) {
    const x = hx + dx * R + drift;
    const at = y - R * (3.5 - dy);
    oval(ctx, x, at, R * 0.52, R * 0.64, dark);
    oval(ctx, x - R * 0.06, at - R * 0.06, R * 0.44, R * 0.55, lit);
    oval(ctx, x - R * 0.17, at - R * 0.24, R * 0.09, R * 0.14, "rgba(255,255,255,0.75)");
  }
  ctx.restore();
}

/** Half a gunungan (the mountain leaf of the shadow play), its cut edge on x = 0, pointing up from the floor. */
export function halfLeaf(ctx: Ctx, side: number, tall: number) {
  const s = side * R;
  ctx.fillStyle = "#5c2a0c";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(s * 0.95, 0);
  ctx.quadraticCurveTo(s * 0.8, -tall * 0.16, s * 1.35, -tall * 0.3);
  ctx.quadraticCurveTo(s * 1.45, -tall * 0.62, 0, -tall);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#f2b63c";
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // The tree of life and its flames, cut out in gold.
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const y = -tall * (0.2 + i * 0.16);
    const out = s * (0.85 - i * 0.17);
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(out * 0.7, y + 2, out, y - tall * 0.07);
    ctx.quadraticCurveTo(out * 0.92, y - tall * 0.11, out * 0.66, y - tall * 0.08);
  }
  ctx.stroke();
  ctx.fillStyle = "#c8321f";
  ctx.beginPath();
  ctx.moveTo(0, -tall * 0.02);
  ctx.lineTo(s * 0.42, -tall * 0.02);
  ctx.lineTo(s * 0.3, -tall * 0.14);
  ctx.lineTo(0, -tall * 0.17);
  ctx.fill();
}

function halfCurtain(ctx: Ctx, side: number, from: number, to: number, top: number) {
  const folds = 4;
  const w = (to - from) / folds;
  for (let i = 0; i < folds; i++) {
    const x = side * (from + w * i);
    const next = side * (from + w * (i + 1));
    ctx.fillStyle = i % 2 === 0 ? "#c81e2c" : "#9c1420";
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(next, top);
    ctx.lineTo(next, GROUND - 1);
    ctx.quadraticCurveTo((x + next) / 2, GROUND + 3, x, GROUND - 1);
    ctx.fill();
  }
  ctx.fillStyle = "#f2c14e";
  ctx.fillRect(Math.min(side * from, side * to), GROUND - R * 0.32, to - from, 2.2);
}

function funnel(ctx: Ctx, p: number, front: boolean) {
  const size = shown(p, 0, 0.18, 0.62, 0.95);
  if (size <= 0.02) return;
  ctx.lineCap = "round";
  for (let i = 0; i < 9; i++) {
    const k = i / 8;
    // Its foot is a point, its mouth wide; each turn wobbles a little after the one below.
    const rx = R * (0.45 + 1.25 * k) * size;
    const y = GROUND - k * R * 3.6 * size;
    const x = Math.sin(p * 16 - k * 3) * R * 0.22 * k;
    const a = p * 34 + i * 1.3;
    ctx.strokeStyle = i % 3 === 0 ? "#ffffff" : i % 3 === 1 ? "#cfdcec" : "#a9bdd6";
    ctx.lineWidth = lerp(2.4, 3.6, k) * size;
    ctx.beginPath();
    // Round the front only below the face.
    if (front) {
      if (k > 0.42) break;
      ctx.ellipse(x, y, rx, rx * 0.3, 0, 0.1 + (a % 0.7), 2.2 + (a % 0.7));
    } else ctx.ellipse(x, y, rx, rx * 0.3, 0, Math.PI + (a % 0.8), TAU - 0.5 + (a % 0.8));
    ctx.stroke();
  }
  ctx.lineCap = "butt";
  for (let i = 0; i < 8; i++) {
    const a = p * 15 + (i / 8) * TAU;
    if (Math.sin(a) > 0 !== front) continue;
    const high = hash1(i, 12);
    const far = R * (0.8 + 1.1 * high) * size;
    oval(
      ctx,
      Math.cos(a) * far,
      GROUND - high * R * 2.6 * size + Math.sin(a) * far * 0.3,
      1.7,
      1.1,
      i % 2 ? "#7fae5e" : "#c49a62",
    );
  }
}

const ICE_W = R * 1.3;
const ICE_H = R * 3.7;

export const MORE_BACK: Record<MoreArrival, Pass> = {
  pipe(ctx, p) {
    const h = PIPE_H * pipeUp(p);
    if (h <= 0.4) return;
    oval(ctx, 0, GROUND + 1, R * 1.4, R * 0.46, "rgba(30,20,52,0.25)");
    oval(ctx, 0, GROUND - h, R * 1.42, R * 0.46, "#aab4c2");
    oval(ctx, 0, GROUND - h, R * 1.08, R * 0.34, "#262b3a");
  },
  crane(ctx, p) {
    const off = easeInCubic(span(p, 0.62, 1));
    const y = craneY(p) - R * 3.1 - off * R * 13;
    // The shadow waits on the floor for the load.
    const near = span(p, 0, 0.52) * (1 - off);
    oval(ctx, 0, GROUND, R * lerp(0.4, 1.1, near), R * lerp(0.12, 0.36, near), "rgba(30,20,52,0.22)");
    ctx.globalAlpha *= span(p, 0, 0.08) * (1 - span(p, 0.9, 1));
    ctx.strokeStyle = "#4a5266";
    ctx.lineWidth = 2;
    ctx.beginPath();
    line(ctx, -2.2, y - R * 14, -2.2, y);
    line(ctx, 2.2, y - R * 14, 2.2, y);
    ctx.stroke();
    // The sling, slack once they stand.
    ctx.strokeStyle = "#ed1c24";
    ctx.lineWidth = 2;
    const slack = span(p, 0.52, 0.62);
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(0, y + R * 0.95);
      ctx.quadraticCurveTo(
        side * R * (0.5 + 0.5 * slack),
        y + R * 1.6,
        side * R * lerp(0.85, 0.25, off > 0 ? 1 : 0),
        y + R * lerp(2.8, 2.2, off > 0 ? 1 : 0),
      );
    }
    ctx.stroke();
    // The block, in hazard stripes, and its hook.
    ctx.fillStyle = HAZARD[0];
    ctx.beginPath();
    ctx.roundRect(-R * 0.5, y - R * 0.35, R, R * 0.7, 3);
    ctx.fill();
    ctx.fillStyle = HAZARD[1];
    for (let i = 0; i < 2; i++) {
      const x = -R * 0.36 + i * R * 0.44;
      ctx.beginPath();
      ctx.moveTo(x, y + R * 0.35);
      ctx.lineTo(x + R * 0.2, y + R * 0.35);
      ctx.lineTo(x + R * 0.42, y - R * 0.35);
      ctx.lineTo(x + R * 0.22, y - R * 0.35);
      ctx.fill();
    }
    ctx.strokeStyle = "#59627a";
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(0, y + R * 0.35);
    ctx.lineTo(0, y + R * 0.6);
    ctx.arc(0, y + R * 0.84, R * 0.24, -Math.PI / 2, Math.PI * 0.8);
    ctx.stroke();
  },
  blueprint(ctx, p) {
    const open = shown(p, 0, 0.2, 0.72, 1);
    if (open <= 0.02) return;
    const w = R * 1.75;
    const h = R * 4.1 * open;
    const top = GROUND - h;
    ctx.fillStyle = "#1d4b97";
    ctx.fillRect(-w, top, w * 2, h);
    ctx.strokeStyle = "#3965ac";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -w + R * 0.35; x < w; x += R * 0.35) line(ctx, x, top, x, GROUND);
    for (let y = GROUND - R * 0.35; y > top; y -= R * 0.35) line(ctx, -w, y, w, y);
    ctx.stroke();
    ctx.strokeStyle = "#e6f1ff";
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-w + 2.5, top + 2.5, w * 2 - 5, Math.max(0, h - 5));
    // The drawing: a circle for the head, its centre lines, a height with arrows.
    const drawn = span(p, 0.12, 0.3);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -R * 1.05 * open, R * 0.95, -Math.PI / 2, -Math.PI / 2 + TAU * drawn);
    line(ctx, -R * 1.25 * drawn, -R * 1.05 * open, R * 1.25 * drawn, -R * 1.05 * open);
    line(ctx, R * 1.42, GROUND - 5, R * 1.42, lerp(GROUND - 5, top + 7, drawn));
    line(ctx, R * 1.32, GROUND - 9, R * 1.42, GROUND - 5);
    line(ctx, R * 1.52, GROUND - 9, R * 1.42, GROUND - 5);
    ctx.stroke();
    // The rolled ends of the sheet.
    ctx.fillStyle = "#e9eef7";
    ctx.fillRect(-w - 2, top - 3, w * 2 + 4, 5);
    ctx.fillStyle = "#b9c6dc";
    ctx.fillRect(-w - 2, top, w * 2 + 4, 2);
  },
  gunungan(ctx, p) {
    // The lit screen of the shadow play.
    const glow = shown(p, 0, 0.18, 0.76, 1);
    oval(ctx, 0, -R * 0.75, R * 2.3 * glow, R * 2.5 * glow, "rgba(255,176,64,0.22)");
    oval(ctx, 0, -R * 0.75, R * 1.75 * glow, R * 1.95 * glow, "rgba(255,214,130,0.45)");
  },
  balloons(ctx, p) {
    const near = span(p, 0, 0.66);
    oval(ctx, 0, GROUND, R * lerp(0.4, 1, near), R * lerp(0.12, 0.34, near), "rgba(30,20,52,0.18)");
    balloons(ctx, p);
  },
  glitch(ctx, p) {
    if (p > 0.85) return;
    const step = Math.floor(p * 14);
    for (let i = 0; i < 7; i++) {
      const y = GROUND - hash1(i + step * 7, 21) * TALL;
      const x = (hash1(i + step * 7, 22) - 0.5) * R * 2.4;
      const w = R * (0.5 + 1.4 * hash1(i + step * 7, 23)) * (1 - p * 0.7);
      ctx.fillStyle = i % 3 === 0 ? "#22d3ee" : i % 3 === 1 ? "#f43f9e" : "#e7ecff";
      ctx.fillRect(x - w / 2, y, w, 2.5 + 3 * hash1(i, step));
    }
  },
  whirlwind: (ctx, p) => funnel(ctx, p, false),
  ice(ctx, p) {
    const cold = shown(p, 0, 0.16, 0.7, 1);
    oval(ctx, 0, GROUND, R * 1.9 * cold, R * 0.6 * cold, "rgba(186,230,253,0.55)");
    oval(ctx, 0, GROUND, R * 1.4 * cold, R * 0.42 * cold, "rgba(240,250,255,0.7)");
  },
  curtain(ctx, p) {
    const up = shown(p, 0, 0.2, 0.74, 1);
    if (up <= 0.02) return;
    // A warm stage behind them.
    ctx.fillStyle = "rgba(255,226,160,0.55)";
    const wide = R * 1.5 * easeOutCubic(span(p, 0.24, 0.5)) * up;
    ctx.fillRect(-wide, GROUND - R * 3.9 * up, wide * 2, R * 3.9 * up);
  },
  weld(ctx, p) {
    // The plate it stands on glows and cools.
    const heat = shown(p, 0.02, 0.14, 0.62, 1);
    oval(ctx, 0, GROUND, R * 1.5 * heat, R * 0.46 * heat, "rgba(255,120,30,0.3)");
    oval(ctx, 0, GROUND, R * 1 * heat, R * 0.3 * heat, "rgba(255,190,80,0.5)");
  },
};

export const MORE_FRONT: Record<MoreArrival, Pass> = {
  pipe(ctx, p) {
    const h = PIPE_H * pipeUp(p);
    if (h <= 0.4) return;
    const top = GROUND - h;
    const body = R * 1.12;
    ctx.fillStyle = "#8d98a8";
    ctx.beginPath();
    ctx.moveTo(-body, top);
    ctx.lineTo(-body, GROUND);
    ctx.ellipse(0, GROUND, body, R * 0.34, 0, Math.PI, 0, true);
    ctx.lineTo(body, top);
    ctx.fill();
    ctx.fillStyle = "#c9d1db";
    ctx.fillRect(-body + 3, top, 5, h);
    ctx.fillStyle = "#717c8d";
    ctx.fillRect(body - 8, top, 8, h);
    // The flange: a thick ring with its bolts, the near half over their legs.
    ctx.fillStyle = "#7c8798";
    ctx.beginPath();
    ctx.ellipse(0, top + 5, R * 1.42, R * 0.46, 0, 0, Math.PI);
    ctx.ellipse(0, top, R * 1.42, R * 0.46, 0, Math.PI, 0, true);
    ctx.fill();
    ctx.fillStyle = "#b7c0cc";
    ctx.beginPath();
    ctx.ellipse(0, top, R * 1.42, R * 0.46, 0, 0, Math.PI);
    ctx.ellipse(0, top, R * 1.08, R * 0.34, 0, Math.PI, 0, true);
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      const a = (0.12 + i * 0.19) * Math.PI;
      oval(ctx, Math.cos(a) * R * 1.25, top + Math.sin(a) * R * 0.4, 2, 1.3, "#4a5266");
    }
  },
  crane(ctx, p) {
    // Dust as the feet touch down.
    const k = span(p, 0.5, 0.78);
    if (k <= 0 || k >= 1) return;
    const size = R * 0.4 * (1 - k) * Math.min(1, k * 6);
    for (const side of [-1, 1]) oval(ctx, side * R * (0.8 + 1.1 * easeOutCubic(k)), GROUND - 2, size, size, "#eee6d6");
  },
  blueprint(ctx, p) {
    const wide = openWide(p, 0.24, 0.6);
    if (wide <= 0.2 || p >= 0.66) return;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    line(ctx, -wide, GROUND, -wide, GROUND - R * 3.9);
    line(ctx, wide, GROUND, wide, GROUND - R * 3.9);
    ctx.stroke();
  },
  gunungan(ctx, p) {
    const up = shown(p, 0, 0.22, 0.68, 0.96);
    if (up <= 0.02) return;
    const wide = openWide(p, 0.38, 0.64) * 1.15;
    const sway = Math.sin(p * 15) * 0.07 * (1 - span(p, 0.3, 0.42));
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * wide, GROUND);
      ctx.rotate(sway + side * 0.16 * span(p, 0.38, 0.64));
      ctx.scale(up, up);
      halfLeaf(ctx, side, R * 4);
      ctx.restore();
    }
  },
  balloons() {},
  glitch(ctx, p) {
    if (p > 0.62) return;
    const step = Math.floor(p * 14);
    for (let i = 0; i < 4; i++) {
      const y = GROUND - hash1(i + step * 5, 31) * TALL;
      const w = R * (0.7 + 1.3 * hash1(i + step * 5, 32));
      ctx.fillStyle = i % 2 === 0 ? "rgba(34,211,238,0.75)" : "rgba(244,63,158,0.75)";
      ctx.fillRect((hash1(i + step * 5, 33) - 0.5) * R * 1.4 - w / 2, y, w, 2 + 4 * hash1(i, step + 3));
    }
  },
  whirlwind: (ctx, p) => funnel(ctx, p, true),
  ice(ctx, p) {
    const grow = easeOutBack(span(p, 0, 0.16), 1.2);
    if (p < 0.46) {
      const h = ICE_H * grow;
      const top = GROUND - h;
      ctx.fillStyle = "rgba(178,226,250,0.62)";
      ctx.beginPath();
      ctx.moveTo(-ICE_W, GROUND + 1);
      ctx.lineTo(-ICE_W * 0.94, top + R * 0.35);
      ctx.lineTo(-ICE_W * 0.55, top);
      ctx.lineTo(ICE_W * 0.6, top + R * 0.06);
      ctx.lineTo(ICE_W * 0.96, top + R * 0.4);
      ctx.lineTo(ICE_W, GROUND + 1);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.beginPath();
      ctx.moveTo(-ICE_W * 0.72, top + R * 0.5);
      ctx.lineTo(-ICE_W * 0.5, top + R * 0.4);
      ctx.lineTo(-ICE_W * 0.62, GROUND - R * 0.7);
      ctx.lineTo(-ICE_W * 0.8, GROUND - R * 0.6);
      ctx.fill();
      ctx.fillStyle = "rgba(96,165,214,0.35)";
      ctx.beginPath();
      ctx.moveTo(ICE_W * 0.6, top + R * 0.06);
      ctx.lineTo(ICE_W * 0.96, top + R * 0.4);
      ctx.lineTo(ICE_W, GROUND + 1);
      ctx.lineTo(ICE_W * 0.62, GROUND + 1);
      ctx.fill();
      // Cracks run through just before it bursts.
      const crack = span(p, 0.26, 0.44);
      if (crack > 0) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (i - 2) * 1.1;
          ctx.moveTo(0, -R * 0.2);
          ctx.lineTo(Math.cos(a - 0.2) * R * 0.7 * crack, -R * 0.2 + Math.sin(a - 0.2) * R * 0.8 * crack);
          ctx.lineTo(Math.cos(a) * R * 1.2 * crack, -R * 0.2 + Math.sin(a) * R * 1.5 * crack);
        }
        ctx.stroke();
      }
      return;
    }
    const k = span(p, 0.46, 0.96);
    if (k >= 1) return;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + hash1(i, 71);
      const far = easeOutCubic(k) * R * (1.5 + 1.5 * hash1(i, 72));
      const x = Math.cos(a) * far;
      const y = Math.min(GROUND, -R * 0.4 + Math.sin(a) * far * 0.9 + k * k * R * 2.4);
      const s = R * (0.18 + 0.22 * hash1(i, 73)) * (1 - k * 0.85);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + k * 6 * (i % 2 ? 1 : -1));
      ctx.fillStyle = i % 3 === 0 ? "#ffffff" : i % 3 === 1 ? "#b7e4fb" : "#86c5ea";
      ctx.beginPath();
      ctx.moveTo(-s, s * 0.6);
      ctx.lineTo(0, -s);
      ctx.lineTo(s, s * 0.7);
      ctx.fill();
      ctx.restore();
    }
  },
  curtain(ctx, p) {
    const up = shown(p, 0, 0.2, 0.74, 1);
    if (up <= 0.02) return;
    const lift = (1 - up) * R * 5;
    const open = openWide(p, 0.28, 0.6);
    const edge = R * 1.75;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-R * 3, GROUND - R * 4.4, R * 6, R * 4.4 + 4);
    ctx.clip();
    ctx.translate(0, -lift);
    const top = GROUND - R * 3.9;
    for (const side of [-1, 1]) halfCurtain(ctx, side, open * 0.98, edge, top);
    // The pelmet and its fringe.
    ctx.fillStyle = "#7c0f19";
    ctx.beginPath();
    ctx.roundRect(-edge - 4, top - R * 0.32, edge * 2 + 8, R * 0.46, 3);
    ctx.fill();
    ctx.fillStyle = "#f2c14e";
    ctx.fillRect(-edge - 4, top + R * 0.08, edge * 2 + 8, 2);
    ctx.restore();
  },
  weld(ctx, p) {
    const seam = weldSeam(p);
    if (p > 0.06 && p < 0.64) {
      const y = GROUND - seam;
      const x = Math.sin(p * 46) * R * 0.95;
      // The bead behind the torch, still hot.
      ctx.fillStyle = "#ff8a1f";
      ctx.fillRect(-R * 1.02, y - 1, R * 2.04, 2.6);
      ctx.fillStyle = "#ffe08a";
      ctx.fillRect(Math.min(x, x - Math.cos(p * 46) * R * 0.5), y - 0.7, R * 0.5, 1.8);
      const flare = 0.8 + 0.4 * hash1(Math.floor(p * 60), 81);
      oval(ctx, x, y, R * 0.46 * flare, R * 0.46 * flare, "rgba(120,190,255,0.45)");
      oval(ctx, x, y, R * 0.25 * flare, R * 0.25 * flare, "#dff1ff");
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = i * (Math.PI / 4) + p * 20;
        const l = R * 0.72 * flare;
        line(ctx, x - Math.cos(a) * l, y - Math.sin(a) * l, x + Math.cos(a) * l, y + Math.sin(a) * l);
      }
      ctx.stroke();
    }
    // Sparks fall off the seam and skip on the floor.
    for (let i = 0; i < 20; i++) {
      const born = 0.08 + (i / 20) * 0.52;
      const k = (p - born) / 0.26;
      if (k <= 0 || k >= 1) continue;
      const side = hash1(i, 83) * 2 - 1;
      const x = Math.sin(born * 46) * R * 0.95 + side * R * 1.7 * k;
      const y = Math.min(GROUND, GROUND - weldSeam(born) - R * 0.8 * k + R * 5 * k * k);
      ctx.strokeStyle = k < 0.4 ? "#fff3c4" : "#ff9d2e";
      ctx.lineWidth = 1.7 * (1 - k * 0.6);
      ctx.beginPath();
      line(ctx, x, y, x - side * 3, y - 3.5);
      ctx.stroke();
    }
  },
};
