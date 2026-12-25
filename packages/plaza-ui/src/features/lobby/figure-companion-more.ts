import { AVATAR_RADIUS, type LobbyAura } from "@plaza/contracts";
import { floorGlow, lifeEnvelope, lifePhase, orbit, oval, star, type AuraCtx } from "./figure-companion";
import { halfLeaf } from "./arrival-fx-more";
import { alpha, celShade, lighten, shade } from "./figure-kit";
import { hash1, lerp } from "./procedural";

/**
 * The auras of v2.48, in the same flat cel look. They answer what the person does through `a.walk` and
 * `a.talk` (0 to 1, both eased by the figure): only sizes, reach and brightness follow them, never the clock,
 * so starting to walk cannot make anything jump. What passes in front stays on the floor or out at the
 * sides, clear of the face. `figure-companion.ts` imports this file back: nothing here runs its helpers
 * at load time.
 */

type Ctx = CanvasRenderingContext2D;
const R = AVATAR_RADIUS;
const TAU = Math.PI * 2;
const GROUND = R * 0.92;

export type MoreAura = Extract<
  LobbyAura,
  | "ripple"
  | "blueprint"
  | "sparks"
  | "frangipani"
  | "hardware"
  | "gamelan"
  | "megamendung"
  | "wayang"
  | "eclipse"
  | "ribbon"
  | "weldarc"
  | "koi"
>;

const ring = (ctx: Ctx, rx: number, ry: number, width: number, stroke: string) => {
  if (width <= 0.05) return;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.ellipse(0, GROUND, rx, ry, 0, 0, TAU);
  ctx.stroke();
};

/** Steel sparks off the soles: a few embers standing, a grinder's stream when they walk. */
function sparks({ ctx, t, seed, walk, dir }: AuraCtx, front: boolean) {
  const n = 16;
  for (let i = 0; i < n; i++) {
    if ((i % 2 === 0) !== front) continue;
    const p = lifePhase(t, 620 + 260 * hash1(i, 3), i, n);
    const cycle = Math.floor(t / 700 + i / n);
    const side = i % 4 < 2 ? 1 : -1;
    // Behind them when they go sideways, both ways otherwise.
    const away = dir === 0 ? side : -dir;
    const power = lerp(0.35, 1, walk) * (0.6 + 0.6 * hash1(i + cycle * 5, seed % 31));
    const x = side * R * 0.4 + away * p * R * 2 * power;
    const y = GROUND - 2 - R * 2.4 * power * p * (1 - p) + p * 2;
    const size = lerp(0.9, 1.5, walk) * lifeEnvelope(p);
    ctx.strokeStyle = p < 0.35 ? "#fff1b8" : p < 0.7 ? "#ffb02e" : "#f4691e";
    ctx.lineWidth = size * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - away * (2 + 4 * power) * (1 - p), y + (0.5 - p) * 5 * power);
    ctx.stroke();
  }
}

/** The arc's place on its round seam, and the bead cooling behind it. */
function weldarc(a: AuraCtx, front: boolean) {
  const { ctx, t, talk } = a;
  const at = t / 900;
  const rx = R * 1.5;
  const ry = R * 0.46;
  for (let i = 0; i < 26; i++) {
    const b = at - i * 0.17;
    const o = orbit(b, rx, ry);
    if (o.front !== front) continue;
    ctx.fillStyle = i < 5 ? "#fff0b0" : i < 11 ? "#ffab33" : i < 18 ? "#e2552a" : "#8b8fa3";
    ctx.beginPath();
    ctx.ellipse(o.x, GROUND + o.y, 2.3 - i * 0.03, 1.5 - i * 0.02, 0, 0, TAU);
    ctx.fill();
  }
  const o = orbit(at, rx, ry);
  if (o.front !== front) return;
  const flick = 0.75 + 0.45 * hash1(Math.floor(t / 45), 9) + talk * 0.3;
  const y = GROUND + o.y - 2;
  oval(ctx, o.x, y, 6.5 * flick, 6.5 * flick, "rgba(125,190,255,0.35)");
  oval(ctx, o.x, y, 3.2 * flick, 3.2 * flick, "#d8eeff");
  star(ctx, o.x, y, 2.6 * flick, "#ffffff");
  for (let i = 0; i < 4; i++) {
    const p = lifePhase(t, 360, i, 4);
    oval(ctx, o.x + (hash1(i, 17) - 0.5) * 20 * p, y - 9 * p + 16 * p * p, 0.9, 0.9, "#ffc45a");
  }
}

const NUT = 6;
function hardware({ ctx, t, walk }: AuraCtx, front: boolean) {
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = t / 1500 + (i / n) * TAU;
    const o = orbit(a, R * lerp(1.45, 1.75, walk), R * 0.5);
    if (o.front !== front) continue;
    const y = GROUND - R * (0.55 + 0.35 * Math.sin(i * 2.1)) + o.y + Math.sin(t / 420 + i * 1.7) * 2;
    const size = 0.85 + 0.25 * Math.sin(a);
    ctx.save();
    ctx.translate(o.x, y);
    ctx.rotate(t / 700 + i * 1.3);
    ctx.scale(size, size);
    const brass = i % 3 === 1;
    const lit = brass ? "#f0c04f" : "#c4cedb";
    if (i % 2 === 0) {
      // A hex nut.
      for (const [k, fill] of [
        [1.15, celShade(lit, 0.42)],
        [0.95, lit],
      ] as const) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        for (let j = 0; j < NUT; j++) ctx.lineTo(Math.cos((j / NUT) * TAU) * 4 * k, Math.sin((j / NUT) * TAU) * 4 * k);
        ctx.fill();
      }
      oval(ctx, 0, 0, 1.7, 1.7, "#3a4152");
    } else {
      // A bolt: head, shank and thread.
      ctx.fillStyle = celShade(lit, 0.42);
      ctx.fillRect(-5.4, -3.2, 3.4, 6.6);
      ctx.fillStyle = lit;
      ctx.fillRect(-5.1, -2.9, 2.7, 5.4);
      ctx.fillStyle = lit;
      ctx.fillRect(-2, -1.6, 7.4, 3.2);
      ctx.fillStyle = "#6d788b";
      for (let j = 0; j < 4; j++) ctx.fillRect(-0.4 + j * 1.5, -1.6, 0.7, 3.2);
    }
    ctx.restore();
  }
}

/** Small bronze gongs in a half circle on the floor, each struck in its turn; talking strikes them harder. */
const PELOG = [0, 3, 1, 4, 2, 4, 1, 3] as const;
function gamelan({ ctx, t, talk }: AuraCtx, front: boolean) {
  const beat = 420;
  const step = Math.floor(t / beat);
  const since = (t % beat) / beat;
  for (let i = 0; i < 6; i++) {
    const o = orbit((i / 6) * TAU + 0.52, R * 1.6, R * 0.55);
    if (o.front !== front) continue;
    const y = GROUND + o.y;
    const struck = PELOG[((step % 8) + 8) % 8] === i % 5 ? 1 - since : 0;
    if (struck > 0) {
      const k = 1 - struck;
      ctx.strokeStyle = alpha("#ffd76a", struck * 0.9);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(o.x, y - 3, 5 + k * (7 + 5 * talk), 2.4 + k * (3 + 2 * talk), 0, 0, TAU);
      ctx.stroke();
      oval(ctx, o.x + Math.sin(k * 5) * 2, y - 8 - k * 13, 1.5 * struck + 0.4, 1.2 * struck + 0.4, "#fff0b8");
    }
    const dip = struck * 0.8;
    oval(ctx, o.x, y, 5.2, 2.7, "#6b3a1a");
    oval(ctx, o.x, y - 2.2 + dip, 4.8, 2.5, "#a9671f");
    oval(ctx, o.x - 0.4, y - 3 + dip, 4.2, 2, "#d99a35");
    oval(ctx, o.x, y - 4 + dip, 1.5, 1.2, "#f6cf73");
  }
}

const KOI = [
  ["#f97316", "#fff7ed", 0],
  ["#f8fafc", "#ef4444", Math.PI],
] as const;
function koiPond({ ctx, t, walk }: AuraCtx) {
  oval(ctx, 0, GROUND, R * 1.9, R * 0.66, "rgba(46,125,165,0.5)");
  oval(ctx, 0, GROUND, R * 1.72, R * 0.57, "rgba(98,186,214,0.55)");
  for (let i = 0; i < 2; i++) {
    const k = (t / 2600 + i / 2) % 1;
    ring(ctx, R * (0.5 + 1.2 * k), R * (0.16 + 0.4 * k), (1.2 + walk) * (1 - k), "rgba(235,250,255,0.8)");
  }
}
function koi({ ctx, t }: AuraCtx, front: boolean) {
  for (const [body, patch, from] of KOI) {
    const a = t / 1400 + from;
    const o = orbit(a, R * 1.35, R * 0.42);
    if (o.front !== front) continue;
    const heading = Math.atan2(Math.cos(a) * 0.42, -Math.sin(a) * 1.35);
    const swim = Math.sin(t / 130 + from) * 0.35;
    ctx.save();
    ctx.translate(o.x, GROUND + o.y);
    // Seen from above, laid on the water.
    ctx.scale(1, 0.72);
    ctx.rotate(heading);
    ctx.fillStyle = alpha(body, 0.85);
    ctx.beginPath();
    ctx.moveTo(-5.5, 0);
    ctx.quadraticCurveTo(-9, -4 + swim * 8, -11.5, -3 + swim * 11);
    ctx.quadraticCurveTo(-9.5, swim * 7, -11.5, 3 + swim * 11);
    ctx.quadraticCurveTo(-9, 4 + swim * 8, -5.5, 0);
    ctx.ellipse(1.5, -3, 2.6, 1.2, -0.7 + swim * 0.4, 0, TAU);
    ctx.ellipse(1.5, 3, 2.6, 1.2, 0.7 + swim * 0.4, 0, TAU);
    ctx.fill();
    oval(ctx, 0, 0, 7.4, 3, body);
    oval(ctx, 1.6, -0.6, 2.5, 1.7, patch);
    oval(ctx, -3.4, 0.7, 1.7, 1.1, patch);
    oval(ctx, 5.3, -1.4, 0.6, 0.6, "#1f2430");
    oval(ctx, 5.3, 1.4, 0.6, 0.6, "#1f2430");
    ctx.restore();
  }
}

/** One frangipani bloom, five white petals warm at the heart. */
function bloom(ctx: Ctx, x: number, y: number, s: number, turn: number, flat = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, flat);
  ctx.rotate(turn);
  for (const [k, fill] of [
    [1.14, "#e6b9c8"],
    [1, "#fffaf2"],
  ] as const) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      const px = Math.cos(a) * s * 0.62;
      const py = Math.sin(a) * s * 0.62;
      ctx.moveTo(px, py);
      ctx.ellipse(px, py, s * 0.56 * k, s * 0.36 * k, a + 0.35, 0, TAU);
    }
    ctx.fill();
  }
  oval(ctx, 0, 0, s * 0.42, s * 0.42, "#ffd34d");
  oval(ctx, 0, 0, s * 0.18, s * 0.18, "#f59e2b");
  ctx.restore();
}

/** A mega mendung cloud: nested curls in stepped blues, `s` its half width. */
function mendung(ctx: Ctx, x: number, y: number, s: number, flip: number, tones: readonly string[]) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip, 1);
  for (let i = 0; i < tones.length; i++) {
    const k = 1 - i * 0.24;
    ctx.fillStyle = tones[i]!;
    ctx.beginPath();
    ctx.moveTo(-s * 1.15 * k, s * 0.28 * k);
    ctx.quadraticCurveTo(-s * 1.05 * k, -s * 0.2 * k, -s * 0.55 * k, -s * 0.16 * k);
    ctx.quadraticCurveTo(-s * 0.4 * k, -s * 0.72 * k, s * 0.12 * k, -s * 0.5 * k);
    ctx.quadraticCurveTo(s * 0.62 * k, -s * 0.66 * k, s * 0.72 * k, -s * 0.12 * k);
    ctx.quadraticCurveTo(s * 1.2 * k, -s * 0.1 * k, s * 1.05 * k, s * 0.28 * k);
    ctx.quadraticCurveTo(0, s * 0.42 * k, -s * 1.15 * k, s * 0.28 * k);
    ctx.fill();
  }
  ctx.restore();
}
const MENDUNG = ["#17346e", "#2f63b5", "#6aa3e6", "#d6e9ff"] as const;
function megamendung({ ctx, t, walk }: AuraCtx, front: boolean) {
  for (let i = 0; i < 5; i++) {
    const a = t / 4200 + (i / 5) * TAU;
    const o = orbit(a, R * 1.5, R * 0.42);
    if (o.front !== front) continue;
    const bob = Math.sin(t / 800 + i * 2) * 1.2 - walk * 2;
    mendung(ctx, o.x, GROUND + o.y - 1 + bob, R * (0.4 + 0.08 * Math.sin(a)), i % 2 ? 1 : -1, MENDUNG);
  }
}

/** A ribbon round the hips that streams out behind when they walk. */
function ribbon({ ctx, t, colour, walk, dir }: AuraCtx, front: boolean) {
  const lit = lighten(colour, 0.45);
  const dark = celShade(colour, 0.18);
  const n = 40;
  ctx.lineCap = "round";
  let px = 0;
  let py = 0;
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const o = orbit(t / 1100 + k * TAU * 1.35, R * (1.2 + 0.25 * k), R * 0.4);
    const x = o.x - dir * walk * k * R * 0.8;
    const y = R * 0.35 + o.y - k * R * 0.5 + Math.sin(t / 330 + k * 7) * (1.2 + 2 * walk);
    if (i > 0 && o.front === front) {
      // It twists as it goes: now its bright side, now its edge, now the shade side, thin at both ends.
      const twist = Math.sin(k * 11 - t / 520);
      ctx.strokeStyle = twist > 0 ? lit : dark;
      ctx.lineWidth = (0.9 + 3.4 * Math.abs(twist)) * Math.min(1, k * 7, (1 - k) * 7 + 0.15);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    px = x;
    py = y;
  }
  ctx.lineCap = "butt";
}

export const MORE_AURA_BACK: Record<MoreAura, (a: AuraCtx) => void> = {
  ripple({ ctx, t, colour, walk, talk }) {
    // Rings spreading over the floor, wider with every step, brighter with every word.
    const pale = shade(colour, 0.16);
    const n = 3;
    for (let i = 0; i < n; i++) {
      const k = (((t / 2800 + i / n) % 1) + 1) % 1;
      const far = R * (0.55 + (1.15 + 0.35 * walk) * k);
      ring(
        ctx,
        far,
        far * 0.33,
        (1.8 + talk + walk * 0.6) * (1 - k) + 0.3 * (1 - k),
        alpha(pale, 0.95 * (1 - k * 0.6)),
      );
    }
    oval(ctx, 0, GROUND, R * 0.95, R * 0.31, alpha(colour, 0.2));
  },
  blueprint({ ctx, t, walk }) {
    // A drafter's circle on the floor with its centre lines and tick marks, a height beside them.
    const ink = "#3f7be0";
    const rx = R * 1.65;
    const ry = R * 0.54;
    oval(ctx, 0, GROUND, rx, ry, "rgba(63,123,224,0.16)");
    ring(ctx, rx, ry, 1.5, ink);
    ring(ctx, rx * 0.62, ry * 0.62, 1.1, "#8fb8ff");
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU + t / 6000;
      const k = i % 6 === 0 ? 0.82 : 0.92;
      ctx.moveTo(Math.cos(a) * rx * k, GROUND + Math.sin(a) * ry * k);
      ctx.lineTo(Math.cos(a) * rx, GROUND + Math.sin(a) * ry);
    }
    ctx.moveTo(-rx * 1.12, GROUND);
    ctx.lineTo(rx * 1.12, GROUND);
    ctx.stroke();
    // The dimension line rides up and down the height it measures.
    const x = R * 1.5;
    const top = -R * (1.35 + 0.35 * Math.sin(t / 1100)) - walk * 2;
    ctx.strokeStyle = "#8fb8ff";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, GROUND - 2);
    ctx.lineTo(x, top);
    ctx.moveTo(x - 3, top + 4);
    ctx.lineTo(x, top);
    ctx.lineTo(x + 3, top + 4);
    ctx.moveTo(x - 6, top - 1);
    ctx.lineTo(x + 4, top - 1);
    ctx.stroke();
    // And the compass point draws on.
    const a = t / 1500;
    oval(ctx, Math.cos(a) * rx, GROUND + Math.sin(a) * ry, 2.2, 1.7, "#ffffff");
    oval(ctx, Math.cos(a) * rx, GROUND + Math.sin(a) * ry, 1.2, 0.9, "#ed1c24");
  },
  sparks(a) {
    floorGlow(a.ctx, "#ff8a1f", a.walk);
    sparks(a, false);
  },
  frangipani({ ctx, t, seed }) {
    // Blooms turning slowly down beside them, some already on the floor.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + (seed % 7);
      const y = GROUND + Math.sin(a) * R * 0.42;
      if (Math.sin(a) <= 0) bloom(ctx, Math.cos(a) * R * 1.45, y, 3.4, a, 0.5);
    }
    for (let i = 0; i < 6; i++) {
      const p = lifePhase(t, 5200, i, 6);
      const side = i % 2 ? 1 : -1;
      const x = side * R * (1.25 + 0.35 * hash1(i, 5)) + Math.sin(t / 900 + i * 1.9) * 4;
      ctx.globalAlpha = lifeEnvelope(p);
      bloom(ctx, x, lerp(-R * 2.1, GROUND, p), 3.8, t / 1300 + i, 0.75 + 0.25 * Math.sin(t / 800 + i));
    }
    ctx.globalAlpha = 1;
  },
  hardware: (a) => hardware(a, false),
  gamelan: (a) => gamelan(a, false),
  megamendung: (a) => megamendung(a, false),
  wayang({ ctx, t, talk }) {
    // The lit cloth of a shadow play behind them, two mountain leaves bowing at its sides.
    const lamp = 1 + 0.03 * Math.sin(t / 170) + 0.02 * Math.sin(t / 97) + talk * 0.05;
    oval(ctx, 0, -R * 0.7, R * 1.85 * lamp, R * 1.95 * lamp, "rgba(214,120,30,0.28)");
    oval(ctx, 0, -R * 0.7, R * 1.55 * lamp, R * 1.65 * lamp, "rgba(255,196,96,0.6)");
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * R * 1.42, GROUND - 1);
      ctx.rotate(side * (0.12 + (0.1 + 0.05 * talk) * Math.sin(t / 700 + side)));
      ctx.scale(0.42, 0.42);
      for (const half of [-1, 1]) halfLeaf(ctx, half, 72);
      ctx.restore();
    }
  },
  eclipse({ ctx, t, talk }) {
    // A dark moon with a bright rim behind the shoulders (see-through: whoever stands behind still shows), one jewel of light going round it.
    const r = R * 1.62;
    const y = -R * 0.62;
    const breathe = 1 + 0.02 * Math.sin(t / 1300);
    oval(ctx, 0, y, r * 1.22 * breathe, r * 1.22 * breathe, `rgba(255,190,92,${0.16 + talk * 0.08})`);
    oval(ctx, 0, y, r, r, "rgba(24,20,48,0.5)");
    oval(ctx, r * 0.1, y + r * 0.1, r * 0.86, r * 0.86, "rgba(58,48,110,0.35)");
    for (const [width, stroke] of [
      [4.2, "#ffc766"],
      [1.8, "#fff6dc"],
    ] as const) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(0, y, r * 1.03, 0, TAU);
      ctx.stroke();
    }
    const a = t / 3200 - 0.9;
    star(ctx, Math.cos(a) * r * 1.03, y + Math.sin(a) * r * 1.03, 2.6 + 0.6 * Math.sin(t / 300), "#ffffff");
  },
  ribbon: (a) => ribbon(a, false),
  weldarc(a) {
    oval(a.ctx, 0, GROUND, R * 1.5, R * 0.46, "rgba(74,82,102,0.28)");
    weldarc(a, false);
  },
  koi(a) {
    koiPond(a);
    koi(a, false);
  },
};

export const MORE_AURA_FRONT: Partial<Record<MoreAura, (a: AuraCtx) => void>> = {
  sparks: (a) => sparks(a, true),
  hardware: (a) => hardware(a, true),
  gamelan: (a) => gamelan(a, true),
  megamendung: (a) => megamendung(a, true),
  ribbon: (a) => ribbon(a, true),
  weldarc: (a) => weldarc(a, true),
  koi: (a) => koi(a, true),
  frangipani({ ctx, seed }) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + (seed % 7);
      if (Math.sin(a) > 0) bloom(ctx, Math.cos(a) * R * 1.45, GROUND + Math.sin(a) * R * 0.42, 3.4, a, 0.5);
    }
  },
};
