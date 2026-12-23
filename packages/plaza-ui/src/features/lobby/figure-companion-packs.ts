import { AVATAR_RADIUS, type LobbyAura } from "@plaza/contracts";
import { floorGlow, lifeEnvelope, lifePhase, orbit, oval, star, volume, type AuraCtx } from "./figure-companion";
import { alpha, celShade, shade } from "./figure-kit";
import { hash1 } from "./procedural";

/**
 * The auras of the item packs (p244) and of v2.46, in the cel look of `figure-companion.ts` (flat
 * colour, one hard shade step, no gloss or soft glows; that file imports this one back, so nothing
 * here runs its helpers at load time). They draw round the figure's centre with the floor at `GROUND`.
 */

const R = AVATAR_RADIUS;
const TAU = Math.PI * 2;
const GROUND = R * 0.92;

// ---------------------------------------------------------------------------------------------
// Auras

type PackAura = Extract<
  LobbyAura,
  "steam" | "confetti" | "fireflies" | "pixels" | "rainbow" | "vortex" | "gears" | "butterflies" | "mandala" | "aurora"
>;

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

/** A toothed wheel with a hub, turned by `a`. */
function gear({ ctx }: AuraCtx, x: number, y: number, r: number, a: number, teeth: number, fill: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  for (const [k, colour] of [
    [1.08, celShade(fill, 0.34)],
    [1, fill],
  ] as const) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (let i = 0; i < teeth * 4; i++) {
      const b = (i / (teeth * 4)) * TAU;
      const rad = r * k * (i % 4 < 2 ? 1.24 : 0.94);
      ctx.lineTo(Math.cos(b) * rad, Math.sin(b) * rad);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#3a4152";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.4, 0, TAU);
  ctx.fill();
  ctx.restore();
}

const WINGS = [
  ["#ff8a3d", "#ffd07a"],
  ["#4f8ff0", "#a9d2ff"],
  ["#c56af0", "#f0c4ff"],
  ["#35b98a", "#b4f2d2"],
] as const;
/** One small butterfly on its own wandering loop, behind or in front by depth. */
function flutterby({ ctx, t, seed }: AuraCtx, i: number, front: boolean) {
  const a = t / (2300 + i * 260) + i * 1.6 + seed;
  const o = orbit(a, R * (1.2 + 0.16 * Math.sin(t / 1500 + i)), R * 0.6);
  if (o.front !== front) return;
  const x = o.x;
  const y = -R * (0.75 - i * 0.24) + o.y * 0.8 + Math.sin(t / 380 + i * 2) * 3;
  // Wings beat in bursts with a glide between.
  const beat = Math.sin(t / 620 + i) > -0.3 ? Math.abs(Math.sin(t / 74 + i)) : 0.85;
  const going = -Math.sin(a) >= 0 ? 1 : -1;
  const [wing, spot] = WINGS[i % WINGS.length]!;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(going, 1);
  ctx.rotate(-0.3 + Math.sin(t / 700 + i) * 0.2);
  // Seen a little from the front: both wings show, the far one foreshortened and a shade darker.
  for (const [e, k] of [
    [1, 0.7],
    [-1, 1],
  ] as const) {
    ctx.save();
    ctx.scale(-e * k * (0.35 + beat * 0.8), 1.05);
    const fill = e > 0 ? celShade(wing, 0.24) : wing;
    oval(ctx, 1.9, -2, 2.4, 2.6, fill, -0.5);
    oval(ctx, 1.5, 1.4, 1.7, 1.8, fill, 0.4);
    oval(ctx, 2.2, -2.2, 1, 1.1, spot, -0.5);
    ctx.restore();
  }
  ctx.strokeStyle = "#2b2932";
  ctx.lineWidth = 1;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, -1.8);
  ctx.lineTo(0, 2);
  ctx.stroke();
  ctx.restore();
}

const CURTAIN = ["#57e6b0", "#4fc3f0", "#8f7bf2", "#f07fc8"] as const;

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
  gears(a) {
    // Three wheels in mesh behind the shoulders: each turns against its neighbour at its own pace.
    const t = a.t / 1000;
    gear(a, -R * 1.12, -R * 1.0, R * 0.46, t * 0.5, 10, "#f0b04a");
    gear(a, R * 1.14, -R * 0.86, R * 0.38, -t * 0.62, 8, "#9fb0c6");
    gear(a, R * 0.9, -R * 1.62, R * 0.28, t * 0.78 + 0.3, 7, "#e2704a");
    gear(a, -R * 1.34, -R * 0.2, R * 0.24, -t * 0.92, 6, "#9fb0c6");
  },
  butterflies(a) {
    for (let i = 0; i < 4; i++) flutterby(a, i, false);
  },
  mandala({ ctx, colour, t }) {
    // A kawung wheel turning flat on the floor under the feet, a second ring turning back.
    const pale = shade(colour, 0.26);
    ctx.save();
    ctx.translate(0, GROUND);
    ctx.scale(1, 0.34);
    const pulse = 0.5 + 0.5 * Math.sin(t / 800);
    for (const [rad, k] of [
      [1.86, 0.18],
      [1.24, 0.24],
    ] as const) {
      ctx.fillStyle = alpha(colour, k + pulse * 0.06);
      ctx.beginPath();
      ctx.arc(0, 0, R * rad, 0, TAU);
      ctx.fill();
    }
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = alpha(pale, 0.95);
    ctx.beginPath();
    ctx.arc(0, 0, R * 1.86, 0, TAU);
    ctx.stroke();
    for (const [n, rad, size, turn, fill] of [
      [12, 1.55, 0.26, t / 5200, pale],
      [8, 0.96, 0.3, -t / 4100, "#ffd76a"],
    ] as const)
      for (let i = 0; i < n; i++) {
        const b = turn + (i / n) * TAU;
        ctx.save();
        ctx.rotate(b);
        ctx.translate(R * rad, 0);
        oval(ctx, 0, 0, R * size, R * size * 0.5, fill);
        oval(ctx, 0, 0, R * size * 0.44, R * size * 0.16, colour);
        ctx.restore();
      }
    ctx.restore();
    // Motes lifting off the pattern.
    for (let i = 0; i < 5; i++) {
      const p = lifePhase(t, 2600, i, 5);
      const b = i * 2.4;
      ctx.globalAlpha = lifeEnvelope(p);
      star(ctx, Math.cos(b) * R * 1.5, GROUND + Math.sin(b) * R * 0.45 - p * R * 1.5, 0.9, "#ffe9a8");
    }
    ctx.globalAlpha = 1;
  },
  aurora({ ctx, t }) {
    // Curtains of light hung in an arc behind the person, folding slowly; flat bands, no blur.
    const n = 18;
    for (let i = 0; i < CURTAIN.length; i++) {
      const wide = R * (1.7 - i * 0.12);
      const top = (k: number) =>
        -R * (0.5 + i * 0.3) -
        Math.sin(k * Math.PI) * R * 1.05 +
        Math.sin(t / 1300 + k * 7 + i * 0.9) * 2.2 +
        Math.sin(t / 2300 + k * 13 - i) * 1.2;
      ctx.fillStyle = alpha(CURTAIN[i]!, 0.5);
      ctx.beginPath();
      for (let j = 0; j <= n; j++) ctx.lineTo((j / n - 0.5) * 2 * wide, top(j / n));
      // The hem hangs in soft folds and thins to nothing at both ends.
      for (let j = n; j >= 0; j--) {
        const k = j / n;
        const fall = Math.sin(k * Math.PI) * R * (0.95 + 0.16 * Math.sin(k * 24 + t / 900 + i));
        ctx.lineTo((k - 0.5) * 2 * wide, top(k) + fall);
      }
      ctx.closePath();
      ctx.fill();
    }
    for (let i = 0; i < 5; i++) {
      const tw = 0.5 + 0.5 * Math.sin(t / 420 + i * 1.9);
      star(ctx, (hash1(i, 3) - 0.5) * R * 3, -R * (1 + hash1(i, 7) * 1.4), 0.5 + tw * 0.8, "#f2fffb");
    }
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
  butterflies(a) {
    for (let i = 0; i < 4; i++) flutterby(a, i, true);
  },
};
