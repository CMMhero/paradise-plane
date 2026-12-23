import { AVATAR_RADIUS, type LobbyAura, type LobbyPet } from "@plaza/contracts";
import { speedOf } from "./ease";
import {
  blinkAmount,
  eye,
  floorGlow,
  lifeEnvelope,
  lifePhase,
  limbOf,
  orbit,
  oval,
  shadow,
  star,
  tri,
  volume,
  type AuraCtx,
  type Companion,
  type State,
} from "./figure-companion";
import { alpha, celShade, shade } from "./figure-kit";
import { clamp01, hash1 } from "./procedural";

/**
 * The item packs (p244): companion pets and auras, in the cel look of `figure-companion.ts` (flat
 * colour, one hard shade step, no gloss or soft glows; that file imports this one back, so nothing
 * here runs its helpers at load time). Pets face +x with their
 * feet on y = 0; auras draw round the figure's centre with the floor at `GROUND`.
 */

type Ctx = CanvasRenderingContext2D;
const R = AVATAR_RADIUS;
const TAU = Math.PI * 2;
const GROUND = R * 0.92;
const INK = "#1d1a1c";
const PINK = "#f2a3b3";

/** 0 (standing) .. 1 (walking full pace), less while it sits. */
const walkOf = (c: Companion, st: State) => clamp01(c.stride + speedOf(st.pos) / 40) * (1 - st.sit);

type PackPet = Extract<
  LobbyPet,
  "snail" | "chick" | "hamster" | "hedgehog" | "capybara" | "axolotl" | "jellyfish" | "phoenix"
>;

export const PACK_PETS: Record<PackPet, (ctx: Ctx, c: Companion, st: State) => void> = {
  snail(ctx, c, st) {
    const walk = walkOf(c, st);
    const stretch = 1 + Math.sin(st.phase * 0.6) * 0.08 * walk;
    shadow(ctx, 6, 0);
    // The soft foot, stretching as it slides.
    ctx.fillStyle = "#d8c3a5";
    ctx.beginPath();
    ctx.moveTo(-6 * stretch, 0);
    ctx.quadraticCurveTo(-6.5 * stretch, -2.4, -2, -2.4);
    ctx.lineTo(4.4 * stretch, -2.6);
    ctx.quadraticCurveTo(7 * stretch, -3, 7 * stretch, -5.6);
    ctx.quadraticCurveTo(8.4 * stretch, -1.2, 6 * stretch, 0);
    ctx.closePath();
    ctx.fill();
    oval(ctx, 0.5 * stretch, -0.5, 6 * stretch, 0.6, celShade("#d8c3a5"));
    // Eye stalks.
    for (const [x, y] of [
      [6, -9.5],
      [8, -8.8],
    ] as const) {
      ctx.strokeStyle = "#d8c3a5";
      ctx.lineWidth = 1.1;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(6.4 * stretch, -5.2);
      ctx.lineTo(x * stretch, y);
      ctx.stroke();
      oval(ctx, x * stretch, y, 0.9, 0.9, INK);
    }
    // The spiral shell.
    volume(ctx, -1.2, -6.2, 5.2, 5, "#d97757");
    ctx.strokeStyle = celShade("#d97757", 0.34);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let a = 0; a < TAU * 2.2; a += 0.25) {
      const rad = 0.4 + (a / (TAU * 2.2)) * 4;
      const x = -1.2 + Math.cos(a) * rad;
      const y = -6.2 + Math.sin(a) * rad * 0.95;
      if (a === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.lineCap = "butt";
  },
  chick(ctx, c, st) {
    const walk = walkOf(c, st);
    const hop = Math.abs(Math.sin(st.phase)) * 1.4 * walk;
    shadow(ctx, 4.2, hop);
    ctx.save();
    ctx.translate(0, -hop);
    for (const x of [-1.4, 1.2]) oval(ctx, x, -0.4, 1.3, 0.5, "#f08a24");
    volume(ctx, 0, -4.2, 4.2, 4, "#fde047");
    oval(ctx, -2.2, -4, 1.6, 2.2, shade("#fde047", -0.12), 0.4 + Math.sin(c.t / 160) * 0.3 * walk);
    tri(ctx, 3.8, -5.2, 6, -4.6, 3.8, -4.0, "#f08a24");
    eye(ctx, 2.2, -5.6, 0.6, blinkAmount(c.now, c.seed));
    oval(ctx, 2.6, -4.2, 0.8, 0.5, PINK);
    // A tuft on top.
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 1.1;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.quadraticCurveTo(0.6, -9.8, -0.4, -10.2);
    ctx.moveTo(0.4, -8);
    ctx.quadraticCurveTo(1.6, -9.4, 1.2, -10);
    ctx.stroke();
    ctx.lineCap = "butt";
    ctx.restore();
  },
  hamster(ctx, c, st) {
    const walk = walkOf(c, st);
    const bob = Math.abs(Math.sin(st.phase * 1.2)) * 0.7 * walk;
    const breath = c.reducedMotion ? 0 : Math.sin(c.t / 380) * 0.2;
    shadow(ctx, 5, bob);
    ctx.save();
    ctx.translate(0, -bob);
    const fur = "#e7a35a";
    for (const x of [-3, 2.6]) oval(ctx, x, -0.5, 1.2, 0.7, "#f5c7b4");
    volume(ctx, 0, -4.2, 5.6 + breath, 4.4 + breath, fur);
    oval(ctx, 0.8, -3, 4, 2.8, "#fbecd8");
    // Big cheeks, little round ears.
    oval(ctx, 3.6, -4, 2.2, 1.9, "#fbecd8");
    for (const x of [-1.2, 2.2]) {
      oval(ctx, x, -8.2, 1.5, 1.5, fur);
      oval(ctx, x, -8.2, 0.8, 0.8, PINK);
    }
    eye(ctx, 3.0, -5.6, 0.7, blinkAmount(c.now, c.seed));
    oval(ctx, 5.4, -4.6, 0.6, 0.45, "#d46a7e");
    oval(ctx, 4.4, -3.6, 0.7, 0.5, PINK);
    ctx.restore();
  },
  hedgehog(ctx, c, st) {
    const walk = walkOf(c, st);
    const s = Math.sin(st.phase) * walk;
    shadow(ctx, 6, 0);
    const spine = "#7a5a3c";
    for (const x of [-3.4 + s, 2.6 - s]) oval(ctx, x, -0.5, 1.1, 0.7, "#5b3a22");
    // The spiny back: a fan of little points over a dome.
    ctx.fillStyle = spine;
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI * (1.0 + i / 14) - 0.08;
      const rad = i % 2 ? 6.4 : 7.6;
      const x = -1 + Math.cos(a) * rad;
      const y = -2.4 + Math.sin(a) * rad * 0.82;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineTo(4, -1.2);
    ctx.lineTo(-7, -1.2);
    ctx.closePath();
    ctx.fill();
    // Its one shade step along the lower back.
    ctx.save();
    ctx.clip();
    oval(ctx, 1.5, -1.2, 7.5, 2.6, celShade(spine));
    ctx.restore();
    // The face: a pointed snout, peeking out on the right.
    volume(ctx, 4, -3, 3, 2.4, "#e8d2b0");
    oval(ctx, 7, -2.8, 0.7, 0.6, INK);
    eye(ctx, 4.4, -3.8, 0.55, blinkAmount(c.now, c.seed));
    oval(ctx, 4.6, -2.4, 0.6, 0.35, PINK);
  },
  capybara(ctx, c, st) {
    const walk = walkOf(c, st);
    const s = Math.sin(st.phase) * walk;
    const bob = Math.abs(s) * 0.4;
    shadow(ctx, 7.5, bob);
    const fur = "#9c6b43";
    for (const x of [-4.6 + s, -2 - s, 2 + s, 4.2 - s])
      limbOf(ctx, x, -3, x, -0.5, 1.6, shade(fur, -0.1), shade(fur, -0.25));
    volume(ctx, -0.6, -5 - bob, 6.6, 3.6, fur);
    // The big blocky head, completely calm.
    ctx.fillStyle = celShade(fur);
    ctx.beginPath();
    ctx.roundRect(3.2, -9.8 - bob, 5.6, 4.6, 2);
    ctx.fill();
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.roundRect(3.2, -9.8 - bob, 5.0, 3.8, 2);
    ctx.fill();
    oval(ctx, 3.8, -9.6 - bob, 1.1, 0.8, shade(fur, -0.2));
    oval(ctx, 8.4, -7.4 - bob, 0.5, 0.7, INK);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(5, -8.4 - bob);
    ctx.lineTo(6.2, -8.4 - bob);
    ctx.stroke();
    // An orange balanced on its head, as is tradition.
    volume(ctx, 5.6, -11.2 - bob, 1.6, 1.4, "#f97316");
    oval(ctx, 5.6, -12.6 - bob, 0.7, 0.35, "#16a34a");
  },
  axolotl(ctx, c, st) {
    const walk = walkOf(c, st);
    const sway = c.reducedMotion ? 0 : Math.sin(c.t / 300) * (0.4 + walk);
    shadow(ctx, 6, 0);
    const pink = "#f6a5c0";
    // Tail fin waving.
    ctx.fillStyle = shade(pink, 0.05);
    ctx.beginPath();
    ctx.moveTo(-3, -3.4);
    ctx.quadraticCurveTo(-8, -6 + sway, -10, -3 + sway);
    ctx.quadraticCurveTo(-7, -1.4, -3, -1.6);
    ctx.closePath();
    ctx.fill();
    for (const x of [-2.4, 2]) oval(ctx, x, -0.6, 1.3, 0.6, shade(pink, -0.1));
    volume(ctx, -0.4, -3, 4.6, 2.4, pink);
    volume(ctx, 4, -4.8, 3.4, 3, pink);
    // Frilly gills, three a side.
    for (const [x, y, rot] of [
      [1.6, -7.6, -0.9],
      [1.0, -6.0, -0.3],
      [1.2, -4.2, 0.3],
    ] as const) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot + sway * 0.05);
      oval(ctx, -1.6, 0, 1.8, 0.6, "#e8457a");
      ctx.restore();
    }
    const shut = blinkAmount(c.now, c.seed);
    eye(ctx, 4.6, -5.4, 0.55, shut);
    eye(ctx, 6.4, -5.4, 0.55, shut);
    ctx.strokeStyle = "#9d2d55";
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.arc(5.6, -4.4, 0.9, 0.3, Math.PI - 0.3);
    ctx.stroke();
  },
  jellyfish(ctx, c, st) {
    const t = c.reducedMotion ? 0 : c.t;
    const float = 4.2 + Math.sin(t / 520) * 1.3 - st.sit * 1.2;
    const pulse = Math.sin(t / 260) * 0.35;
    shadow(ctx, 3.6, float);
    const y = -float;
    // Trailing tentacles.
    ctx.strokeStyle = "#b9a6f5";
    ctx.lineWidth = 1;
    ctx.lineCap = "round";
    for (let i = 0; i < 5; i++) {
      const x = -3 + i * 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y - 3);
      ctx.bezierCurveTo(x + Math.sin(t / 300 + i) * 1.2, y + 1, x - Math.sin(t / 300 + i) * 1.2, y + 3, x, y + 5);
      ctx.stroke();
    }
    ctx.lineCap = "butt";
    // The bell: flat lilac with its hard shade step down the right, scalloped hem.
    const bell = (cx: Ctx) => {
      cx.ellipse(0, y - 4, 5 + pulse, 5.6 - pulse, 0, Math.PI, 0);
      for (let i = 0; i < 5; i++) {
        const x = 5 + pulse - ((i + 1) * (10 + pulse * 2)) / 5;
        cx.quadraticCurveTo(x + 1, y - 2.4, x, y - 3.6);
      }
      cx.closePath();
    };
    ctx.fillStyle = celShade("#d8ccfd");
    ctx.beginPath();
    bell(ctx);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.translate(-1.2, -0.9);
    ctx.fillStyle = "#d8ccfd";
    ctx.beginPath();
    bell(ctx);
    ctx.fill();
    ctx.restore();
    const shut = blinkAmount(c.now, c.seed);
    eye(ctx, -1.4, y - 5.4, 0.6, shut);
    eye(ctx, 1.6, y - 5.4, 0.6, shut);
    oval(ctx, 0.1, y - 4.6, 0.6, 0.3, "#7c3aed");
  },
  phoenix(ctx, c, st) {
    const walk = walkOf(c, st);
    const t = c.reducedMotion ? 0 : c.t;
    const lift = 3 + walk * 3 + Math.sin(t / 340) * 0.8;
    const flap = Math.sin(t / (walk > 0.3 ? 80 : 180)) * 0.45;
    shadow(ctx, 5, lift);
    ctx.save();
    ctx.translate(0, -lift);
    // Tail plumes: long flame feathers.
    for (const [k, col] of [
      [-0.35, "#f59e0b"],
      [0, "#ef4444"],
      [0.35, "#fbbf24"],
    ] as const) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-3, -4);
      ctx.quadraticCurveTo(-8, -3 + k * 6 + Math.sin(t / 200 + k) * 0.8, -11, -1 + k * 8);
      ctx.quadraticCurveTo(-7, -5 + k * 3, -3, -5.6);
      ctx.closePath();
      ctx.fill();
    }
    // Wing, flapping.
    ctx.save();
    ctx.translate(-0.5, -6);
    ctx.rotate(flap);
    tri(ctx, 0, 0, -6.5, -7.5, 2, -4.5, "#f97316");
    tri(ctx, 0, 0, -4.5, -6, 1, -3.6, "#fde047");
    ctx.restore();
    volume(ctx, 0, -5, 3.8, 3.2, "#ef4444");
    volume(ctx, 3.4, -8.6, 2.6, 2.4, "#f97316");
    // A crest of three flame tips.
    for (const [x, h] of [
      [2.4, 3.2],
      [3.4, 4],
      [4.4, 3],
    ] as const)
      tri(ctx, x - 0.6, -10.4, x + 0.2, -10.4 - h, x + 0.6, -10.4, "#fde047");
    tri(ctx, 5.6, -9, 7.6, -8.4, 5.6, -7.8, "#fbbf24");
    eye(ctx, 4.2, -9, 0.6, blinkAmount(c.now, c.seed));
    // Embers drifting off it.
    for (let i = 0; i < 3; i++) {
      const p = lifePhase(t, 1400, i, 3);
      ctx.globalAlpha = lifeEnvelope(p);
      oval(ctx, -6 - p * 4 + i, -2 - p * 7 - i * 2, 0.6, 0.6, "#fde047");
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  },
};

// ---------------------------------------------------------------------------------------------
// Auras

type PackAura = Extract<LobbyAura, "steam" | "confetti" | "fireflies" | "pixels" | "rainbow" | "vortex">;

const CONFETTI = ["#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7", "#ec4899"] as const;
const RAINBOW = ["#ef4444", "#f97316", "#facc15", "#22c55e", "#3b82f6", "#8b5cf6"] as const;

function firefly({ ctx, t, seed }: AuraCtx, i: number, front: boolean) {
  const a = t / 2100 + i * 1.7 + hash1(i, seed) * 3;
  const o = orbit(a, R * (1.1 + (i % 3) * 0.2), R * 0.7);
  if (o.front !== front) return;
  const tw = 0.5 + 0.5 * Math.sin(t / 340 + i * 2.3);
  const x = o.x + Math.sin(t / 700 + i) * 2;
  const y = -R * 0.4 + o.y + Math.cos(t / 900 + i) * 3;
  // A flat, hard-edged halo step round a bright core (no soft glow).
  oval(ctx, x, y, 2.6, 2.6, `rgba(217,249,157,${0.3 * tw})`);
  oval(ctx, x, y, 1.2, 1.2, tw > 0.25 ? "#ecfccb" : "#bef264");
}

function vortexArm({ ctx, t }: AuraCtx, i: number, front: boolean) {
  for (let k = 0; k < 9; k++) {
    const a = t / 600 + (i * TAU) / 3 + k * 0.32;
    const rad = R * (0.5 + k * 0.13);
    const o = orbit(a, rad, rad * 0.38);
    if (o.front !== front) continue;
    const y = GROUND - k * 2.2 + o.y;
    ctx.fillStyle = alpha(k % 2 ? "#a78bfa" : "#22d3ee", 0.85 - k * 0.07);
    ctx.beginPath();
    ctx.arc(o.x, y - R * 0.2, 1.6 - k * 0.1, 0, TAU);
    ctx.fill();
  }
}

export const PACK_AURA_BACK: Record<PackAura, (a: AuraCtx) => void> = {
  steam({ ctx, t }) {
    // Soft curls of steam rising either side, like a fresh coffee.
    ctx.lineCap = "round";
    for (let i = 0; i < 4; i++) {
      const p = lifePhase(t, 2600, i, 4);
      const x = (i % 2 ? 1 : -1) * R * (0.9 + (i > 1 ? 0.25 : 0));
      const y = GROUND - p * R * 2.4;
      ctx.strokeStyle = `rgba(203,213,225,${lifeEnvelope(p) * 0.9})`;
      ctx.lineWidth = 3.6 - p;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + 3, y - 3, x - 3, y - 6, x + Math.sin(t / 400 + i) * 2, y - 9);
      ctx.stroke();
      ctx.strokeStyle = `rgba(248,250,252,${lifeEnvelope(p) * 0.95})`;
      ctx.lineWidth = 2.4 - p;
      ctx.beginPath();
      ctx.moveTo(x - 0.6, y - 0.4);
      ctx.bezierCurveTo(x + 3, y - 3, x - 3, y - 6, x + Math.sin(t / 400 + i) * 2, y - 9);
      ctx.stroke();
    }
    ctx.lineCap = "butt";
  },
  confetti({ ctx, t, seed }) {
    for (let i = 0; i < 12; i++) {
      const p = lifePhase(t, 2400, i, 12);
      const x = (hash1(i, seed) - 0.5) * R * 3 + Math.sin(t / 300 + i) * 2.5;
      const y = -R * 2 + p * R * 2.9;
      ctx.globalAlpha = lifeEnvelope(p);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t / 200 + i);
      ctx.scale(1, Math.abs(Math.cos(t / 260 + i)) + 0.2);
      ctx.fillStyle = CONFETTI[i % CONFETTI.length]!;
      ctx.fillRect(-1.4, -0.8, 2.8, 1.6);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  },
  fireflies(a) {
    floorGlow(a.ctx, "#bef264", -0.6);
    for (let i = 0; i < 6; i++) firefly(a, i, false);
  },
  pixels({ ctx, t, seed }) {
    // Square pixels blinking up from the floor in a retro palette.
    const colours = ["#22d3ee", "#a855f7", "#f472b6", "#facc15"];
    for (let i = 0; i < 14; i++) {
      const p = lifePhase(t, 1800, i, 14);
      const col = Math.floor(hash1(i, seed) * 9) - 4;
      const x = col * 4;
      const y = GROUND - Math.floor(p * 10) * 4;
      ctx.globalAlpha = lifeEnvelope(p) * 0.9;
      ctx.fillStyle = colours[i % colours.length]!;
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;
  },
  rainbow({ ctx, t }) {
    // A rainbow arch behind the person, gently breathing, with clouds at its feet.
    const k = 1 + Math.sin(t / 1200) * 0.03;
    RAINBOW.forEach((c, i) => {
      ctx.strokeStyle = alpha(c, 0.8);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, GROUND - 2, R * (1.75 - i * 0.12) * k, Math.PI, 0);
      ctx.stroke();
    });
    for (const s of [-1, 1]) {
      for (const [dx, dy, r] of [
        [0, 0, 3.2],
        [2.8, -1, 2.6],
        [-2.6, -0.6, 2.4],
      ] as const)
        volume(ctx, s * R * 1.45 + dx, GROUND - 3 + dy, r, r * 0.8, "#f8fafc");
    }
  },
  vortex(a) {
    floorGlow(a.ctx, "#8b5cf6", Math.sin(a.t / 700));
    for (let i = 0; i < 3; i++) vortexArm(a, i, false);
  },
};

/** The pack auras with a pass in front of the body. */
export const PACK_AURA_FRONT: Partial<Record<PackAura, (a: AuraCtx) => void>> = {
  fireflies(a) {
    for (let i = 0; i < 6; i++) firefly(a, i, true);
  },
  vortex(a) {
    for (let i = 0; i < 3; i++) vortexArm(a, i, true);
    const tw = 0.6 + 0.4 * Math.sin(a.t / 300);
    star(a.ctx, 0, GROUND - R * 2.2, 1.4 * tw, "#e9d5ff");
  },
};
