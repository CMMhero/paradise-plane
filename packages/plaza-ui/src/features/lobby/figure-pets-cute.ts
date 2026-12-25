import { onSkull } from "./figure-pets-animals";
import { CUTE_HEADS as HEADS } from "./figure-pets-cute-heads";
import {
  arc3,
  celShade,
  four,
  J,
  lighten,
  lite,
  type Mount,
  oval,
  type PetArt,
  type PetPose,
  SIDES,
  stroke,
  TAU,
} from "./figure-pets-draw";
import type { Coat } from "./figure-pets-coats";
import { atHead, headFront, headSeen, headSide, turnHead } from "./figure-pets-heads";
import { fleece, locks, ribbon, ribX, ribY, soft } from "./figure-pets-shapes";
import { clamp, clamp01, lerp } from "./procedural";

/**
 * The cute lot of 2.48, those on the four-legged rig: alpaca, fennec, polar bear cub, pomeranian, dachshund,
 * lop-eared rabbit, chinchilla, meerkat. The rest are in `figure-pets-cuddly.ts`, all heads in
 * `figure-pets-cute-heads.ts`.
 */

type Ctx = CanvasRenderingContext2D;

/** Which side of the head an ear of its (`s`) is on as we see it: from behind they have changed places. */
const aside = (s: number): number => s * clamp(headFront() * 3, -1, 1);

// ---------------------------------------------------------------------------------------------
// Alpaca

/** Its ears: a banana's bend, tips turned in to each other. */
const BANANA = [-0.6, 0.2, -1, -0.3, -0.62, -0.86, 0.36, -1.1, 0.5, -0.6, 0.92, -0.3, 0.6, 0.2] as const;

const alpaca = four({
  face: HEADS.alpaca,
  len: 5.4,
  rh: 3.3,
  rs: 3.3,
  leg: 4.7,
  foot: "cloven",
  paw: "dark",
  skin: "bare",
  wool: [0.62, 15],
  tuck: 0,
  lw: 1.75,
  hr: 3.7,
  hx: 2.6,
  hy: -9,
  // It folds its legs under it to sit, as they do.
  chest: 0.64,
  ear: "none",
  tail: "none",
  pronks: true,
  under(c, p, co, hx, hy) {
    // A mop of a tail.
    if (p.e < -0.2) return;
    pom(c, p, co, hx - 3.1 * p.f, hy - 1.1);
  },
  nape(c, p, co) {
    // The long neck, all fleece, standing up straight out of the shoulders.
    const { x, y, sx, sy } = J;
    const lag = p.drag * 0.5 * p.f;
    const x0 = sx + 0.4 * p.f;
    const y0 = sy - 0.4;
    if (!lite) {
      c.fillStyle = celShade(co.body, 0.22);
      fleece(c, x0, y0, 2.7, x - 0.3 * p.f, y + 0.8, 2.3, 0.5, 13, lag, p.bounce * 0.2);
      c.fill();
    }
    c.fillStyle = co.body;
    fleece(c, x0 - 0.35, y0 - 0.25, 2.5, x - 0.7 * p.f, y + 0.6, 2.1, 0.5, 13, lag, p.bounce * 0.2);
    c.fill();
    if (!lite) curl(c, co, lerp(x0, x, 0.45), lerp(y0, y, 0.45), p.f);
    turnHead(p, HEADS.alpaca);
    c.save();
    c.translate(x, y);
    c.rotate(J.rot);
    const back = Math.max(-0.3, Math.min(1, p.drag)) * 0.4 + p.nap * 0.5 + p.spit * 0.6;
    for (const s of SIDES) {
      c.save();
      c.translate(3.7 * atHead(-0.12, s * 0.5), -2.5);
      c.rotate(aside(s) * 0.26 - back * lerp(0.4, 1, p.f) + (s < 0 ? p.ear * 0.5 : 0) - p.bounce * 0.05);
      soft(c, s > 0 && !lite ? celShade(co.body, 0.14) : co.body, BANANA, 0, 0, -s * 0.95, 3.5);
      if (headSeen() && !lite) soft(c, "#f0aeb6", BANANA, -s * 0.05, -0.4, -s * 0.5, 2.5);
      c.restore();
    }
    c.restore();
  },
  over(c, p, co, m) {
    if (p.e < -0.2) pom(c, p, co, J.hx, J.hy - 0.6);
    if (!lite && p.e < 0.5) {
      // A few curls in its back.
      curl(c, co, J.hx - 0.4 * p.f, J.hy - 0.9, p.f);
      curl(c, co, lerp(J.hx, J.sx, 0.6), lerp(J.hy, J.sy, 0.6) + 0.5, p.f);
    }
    // What goes round its neck goes halfway up that, square to it.
    m.nx = lerp(J.sx, J.x, 0.6) - 0.3 * p.f;
    m.ny = lerp(J.sy, J.y, 0.6);
    m.nr = 2.5;
    m.nrot *= 0.6;
    onSkull(c, m, (r) => {
      // The topknot: a mop that falls over its brow and bounces late.
      const x = r * atHead(0.08);
      const s = p.drag * 0.5 * p.f;
      const b = p.bounce * 0.4;
      const k = p.hat ? 0.6 : 1;
      if (!lite) {
        c.fillStyle = celShade(co.body, 0.2);
        fleece(c, x - s + 0.2, -r * 0.94 - b, r * 0.56 * k, x - s + 0.2, -r * 0.94 - b, r * 0.56 * k, 0.5, 8);
        c.fill();
      }
      c.fillStyle = lighten(co.body, 0.16);
      fleece(c, x - s, -r * 1.02 - b, r * 0.54 * k, x - s, -r * 1.02 - b, r * 0.54 * k, 0.5, 8);
      c.fill();
      if (headSeen())
        locks(
          c,
          lighten(co.body, 0.16),
          r * atHead(0.3, -0.5),
          -r * 0.9 - b * 0.5,
          r * atHead(0.62, 0.5),
          -r * 0.84 - b * 0.5,
          r * 0.3,
          3,
          s,
        );
    });
    hum(c, p, m);
    spit(c, p, m);
  },
});
/** A pompom of wool, wagging. */
function pom(c: Ctx, p: PetPose, co: Coat, x: number, y: number) {
  const w = p.t ? Math.sin(p.t / 110) * (0.1 + p.wag * 0.5) * (1 - p.nap) : 0;
  const px = x + w * (1 - p.f) - p.drag * 0.3 * p.f;
  const py = y - p.bounce * 0.3 + w * 0.4 * p.f;
  c.fillStyle = lite ? co.body : celShade(co.body, 0.18);
  fleece(c, px, py, 1.35, px, py + 0.5, 1.2, 0.4, 7);
  c.fill();
}
/** A lock drawn into the fleece: one c-shaped stroke. */
function curl(c: Ctx, co: Coat, x: number, y: number, f: number) {
  const k = lerp(0.6, 1, f);
  arc3(c, celShade(co.body, 0.15), 0.42, x - 0.9 * k, y + 0.2, x - 0.4 * k, y + 1.2, x + 0.5 * k, y + 0.5);
}
/** It hums to itself while it sits about: two small notes on the air now and then. */
function hum(c: Ctx, p: PetPose, m: Mount) {
  if (!p.t || lite || p.nap > 0.3 || p.sit + p.lie < 0.7 || p.spit > 0) return;
  const at = (p.t / 1_000 + p.seed * 1.7) % 17;
  if (at > 4) return;
  const a = c.globalAlpha;
  for (let i = 0; i < 2; i++) {
    const k = at / 2.6 - i * 0.42;
    if (k <= 0 || k >= 1) continue;
    const x = m.hx + (4 + k * 3 + Math.sin(k * 7 + i * 2) * 0.7) * lerp(0.6, 1, p.f);
    const y = m.hy - k * 6 + i;
    c.globalAlpha = a * Math.sin(k * Math.PI) * 0.9;
    oval(c, x, y, 0.85, 0.65, "#8a6fd0", -0.4);
    stroke(c, "#8a6fd0", 0.45, x + 0.7, y - 0.1, x + 0.7, y - 2.4, x + 1.5, y - 1.8);
  }
  c.globalAlpha = a;
}
/** Patted once too often: ears back, cheeks full, and out it goes in an arc to the floor. */
function spit(c: Ctx, p: PetPose, m: Mount) {
  if (p.spit <= 0) return;
  const s = lerp(0.35, 1, p.f);
  const x0 = m.hx + 4.6 * s;
  const y0 = m.hy + 1.6;
  if (p.spit < 0.34) {
    // Chewing on it.
    const k = Math.sin((p.spit / 0.34) * Math.PI);
    return oval(c, m.hx + 2.4 * s, m.hy + 1.5, 1.5 * k, 1.2 * k, "rgba(255,120,130,0.35)");
  }
  const k = (p.spit - 0.34) / 0.66;
  for (let i = 0; i < 5; i++) {
    const u = clamp01(k * 1.5 - i * 0.07);
    if (u <= 0 || u >= 1) continue;
    const x = x0 + (9 + i * 0.7) * u * s;
    const y = Math.min(-0.5, y0 - 3.4 * u + (11 + i) * u * u);
    oval(c, x, y, 0.75 - i * 0.09, 0.62 - i * 0.07, i % 2 ? "#bfe0a0" : "#a9d088");
  }
  const land = clamp01((k - 0.66) / 0.34);
  if (land > 0 && land < 1) oval(c, x0 + 9.4 * s, -0.4, 1.8 * land, 0.5, `rgba(169,208,136,${1 - land})`);
}

// ---------------------------------------------------------------------------------------------
// Fennec

const SAIL = [-0.74, 0.16, -0.94, -0.36, -0.5, -0.9, 0.1, -1.1, 0.56, -0.78, 0.82, -0.3, 0.68, 0.16] as const;
const fennec = four({
  face: HEADS.fennec,
  len: 5.2,
  rh: 2.3,
  rs: 2.3,
  leg: 3.2,
  tuck: 0.24,
  lw: 1.3,
  hr: 3.9,
  hx: 1.6,
  hy: -4,
  ear: "none",
  tail: { len: 8.6, up: 0.18, on: 0.7, w0: 1.8, w1: 4.2, beat: 700, plump: true, round: true, tip: "dark" },
  paw: "belly",
  hide(c, co, _hx, _hy, sx, sy, f) {
    if (J.e > -0.3) oval(c, sx + 1.4 * f, sy + 0.8, 1.6, 2.6, co.belly);
  },
  nape(c, p, co) {
    // Ears longer than its face, each turning to a sound of its own.
    turnHead(p, HEADS.fennec);
    c.save();
    c.translate(J.x, J.y);
    c.rotate(J.rot);
    for (const s of SIDES) {
      const hear = p.t ? Math.sin(p.t / 1_300 + s * 1.4 + p.seed) * 0.1 * (1 - p.nap) : 0;
      const back = Math.max(-0.3, Math.min(1, p.drag)) * 0.42 * p.f + p.nap * 0.5;
      c.save();
      c.translate(4.1 * atHead(-0.08, s * 0.62), -1.6);
      c.rotate(aside(s) * 0.5 * lerp(1, 0.75, p.f) + hear + (s < 0 ? p.ear * 0.4 : 0) - back - p.bounce * 0.08);
      const wide = lerp(1, 0.86, Math.abs(headSide()));
      soft(c, s > 0 && !lite ? celShade(co.body, 0.14) : co.body, SAIL, 0, 0, s * 2.3 * wide, 6.4);
      if (headSeen()) {
        soft(c, co.accent, SAIL, s * 0.05, -0.5, s * 1.5 * wide, 5);
        // White fur at the root of them.
        if (!lite) locks(c, co.belly, -1.2 * s, -0.6, 0.9 * s, -0.4, -2.6, 3, 0);
      }
      c.restore();
    }
    c.restore();
  },
  over(c, p) {
    // Digging: sand flies out behind it.
    if (p.scratch < 0.3 || !p.t || lite) return;
    for (let i = 0; i < 5; i++) {
      const k = (p.t / 420 + i / 5) % 1;
      oval(
        c,
        J.hx - (2 + k * 6) * p.f,
        -0.6 - Math.sin(k * Math.PI) * (3 + i * 0.5),
        0.55,
        0.45,
        `rgba(222,190,130,${p.scratch * (1 - k)})`,
      );
    }
  },
});

// ---------------------------------------------------------------------------------------------
// Polar bear cub

const polarBear = four({
  face: HEADS["polar-bear"],
  len: 5.6,
  rh: 3.7,
  rs: 3.4,
  leg: 2.9,
  tuck: 0.02,
  lw: 2.5,
  hr: 4.2,
  hx: 2.3,
  hy: -3.7,
  neck: [3, 2.7],
  ear: "round",
  earSize: 0.82,
  darkEars: false,
  tail: "stub",
  rears: true,
  over(c, p) {
    // It shakes snow out of its coat, and finds a flake to catch on its nose.
    if (!p.t || lite || p.shake < 0.2) return;
    c.fillStyle = `rgba(255,255,255,${0.95 * p.shake})`;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const k = (p.t / 620 + i / 8) % 1;
      const a = Math.PI + (i / 7) * Math.PI;
      const x = Math.cos(a) * (5 + k * 6);
      const y = -7 + Math.sin(a) * (4 + k * 3) + k * k * 5;
      const r = 0.62 * (1 - k * 0.6);
      c.moveTo(x + r, y);
      c.arc(x, y, r, 0, TAU);
    }
    c.fill();
  },
});

// ---------------------------------------------------------------------------------------------
// Pomeranian

const pomeranian = four({
  face: HEADS.pomeranian,
  len: 3.9,
  rh: 3.2,
  rs: 3.3,
  leg: 3,
  tuck: 0,
  lw: 1.45,
  wool: [0.6, 13],
  skin: "fur",
  hr: 4,
  hx: 1.5,
  hy: -3.9,
  ear: "point",
  earSize: 0.66,
  tail: "none",
  paw: "belly",
  hide(c, co, _hx, _hy, sx, sy, f) {
    if (J.e > -0.3) oval(c, sx + 1.8 * f, sy + 0.4, 2.1, 3.2, co.belly);
  },
  under(c, p, co, hx, hy) {
    if (p.e >= -0.2) plume(c, p, co, hx, hy);
  },
  nape(c, p, co) {
    // The mane: it stands off its neck all round and frames the face.
    const lag = p.drag * 0.8 * p.f;
    const x = J.x - 0.7 * p.f;
    // Never through the floor, asleep on it.
    const y = Math.min(J.y + 0.9, -4.7);
    if (!lite) {
      c.fillStyle = celShade(co.body, 0.16);
      fleece(c, x + 0.2, y + 0.8, 4.1, x + 0.2, y + 0.8, 4.1, 0.9, 13, lag, p.bounce * 0.4);
      c.fill();
    }
    c.fillStyle = lighten(co.body, 0.12);
    fleece(c, x, y + 0.3, 3.9, x, y + 0.3, 3.9, 0.9, 13, lag, p.bounce * 0.4);
    c.fill();
    if (p.e > -0.3 && !lite) {
      c.fillStyle = co.belly;
      const bx = x + 1.5 * p.f;
      fleece(c, bx, Math.min(y + 2.9, -2.8), 2.1, bx, Math.min(y + 2.9, -2.8), 2.1, 0.6, 8, lag, p.bounce * 0.3);
      c.fill();
    }
  },
  over(c, p, co, m) {
    if (p.e < -0.2) plume(c, p, co, J.hx, J.hy);
    tongue(c, p, m, 1.02, 0.6);
  },
});
const BRUSH = (k: number): number => 0.7 + Math.sin(Math.min(1, k * 1.06) * Math.PI) ** 0.8 * 2.5;
const BRUSH_IN = (k: number): number => BRUSH(k) * 0.55;
/** A spray of a tail laid flat over its back. */
function plume(c: Ctx, p: PetPose, co: Coat, hx: number, hy: number) {
  const { f, e } = p;
  const wag = p.t ? Math.sin(p.t / lerp(130, 74, p.wag)) * (0.3 + p.wag * 0.9) * (1 - p.nap) : 0;
  const x0 = hx - 2.2 * f;
  const y0 = hy - 1;
  const down = p.nap;
  for (let i = 0; i < 8; i++) {
    const k = i / 7;
    const a = lerp(2.3, -0.1, k) - p.drag * 0.35 - down * 0.8;
    ribX[i] = x0 + (Math.cos(a) * 3.9 + 2.5) * f + wag * k * (1 - f) * 2;
    ribY[i] =
      y0 -
      Math.sin(a) * 4.4 * lerp(1, 0.5, down) +
      wag * k * 0.4 * f -
      Math.max(0, e) * k * 2.4 +
      2.2 -
      p.bounce * 0.4 * k;
  }
  ribbon(c, lite ? co.body : celShade(co.body, 0.16), 8, BRUSH, 0, 1, 0.5);
  ribbon(c, co.body, 8, BRUSH);
  ribbon(c, lighten(co.body, 0.3), 8, BRUSH_IN);
}
/** A happy tongue while it trots or waits. */
function tongue(c: Ctx, p: PetPose, m: Mount, ahead: number, low: number) {
  const on = Math.max(p.walk, p.sit * (p.t && Math.sin(p.t / 900 + p.seed) > 0.1 ? 1 : 0)) * (1 - p.nap);
  if (on < 0.5 || p.yawn > 0.1 || p.groom > 0.1 || !headSeen()) return;
  const pant = p.t ? Math.sin(p.t / 80) * 0.2 : 0;
  onSkull(c, m, (r) => soft(c, "#f27c92", DROP, r * atHead(ahead, 0.04), r * low, 0.62, 1.45 + pant));
}
const DROP = [-0.9, 0, 0.9, 0, 1, 0.66, 0.3, 1.1, -0.3, 1.1, -1, 0.66] as const;

// ---------------------------------------------------------------------------------------------
// Dachshund

const dachshund = four({
  face: HEADS.dachshund,
  marked: true,
  len: 11,
  rh: 2.5,
  rs: 2.9,
  leg: 2,
  tuck: 0.14,
  skin: "bare",
  lw: 1.75,
  hr: 3.7,
  hx: 2.2,
  hy: -4,
  neck: [2.4, 2],
  ear: "flop",
  earSize: 1.12,
  tail: { len: 8, up: 0.55, on: 0.4, w0: 1.6, w1: 0.7, beat: 84, round: true },
  paw: "belly",
  legs: "body",
  socks: true,
  hide(c, co, hx, hy, sx, sy, f) {
    if (J.e > -0.3) oval(c, sx + 2.4 * f, sy + 1, 1.5, 2, co.belly);
    if (co.body !== "#9d9aa8") return;
    // Dapple: ink thrown over silver.
    for (const [k, d, r] of DAPPLE) oval(c, lerp(hx, sx, k), lerp(hy, sy, k) + d, r, r * 0.7, co.dark, k * 4);
  },
  over(c, p, _co, m) {
    tongue(c, p, m, 1.3, 0.5);
  },
});
const DAPPLE = [
  [-0.12, -0.8, 1.2],
  [0.14, 0.6, 0.8],
  [0.3, -1.2, 1.1],
  [0.52, 0.2, 0.9],
  [0.7, -1.4, 0.8],
  [0.94, -0.2, 1.1],
] as const;

// ---------------------------------------------------------------------------------------------
// Lop-eared rabbit

const lopRabbit = four({
  face: HEADS["lop-rabbit"],
  len: 4.4,
  rh: 3.6,
  rs: 2.9,
  leg: 1.7,
  tuck: 0,
  lw: 1.8,
  wool: [0.34, 15],
  hr: 4.1,
  hx: 1.7,
  hy: -3.4,
  ear: "none",
  tail: "puff",
  hops: true,
  paw: "belly",
  hide(c, co, _hx, _hy, sx, sy, f) {
    if (J.e > -0.3) oval(c, sx + 1.4 * f, sy + 1, 2, 2.6, co.belly);
  },
  nape(c, p, co) {
    lops(c, p, co, true);
  },
  over(c, p, co, m) {
    lops(c, p, co, false);
    if (p.groom < 0.3 || !headSeen()) return;
    // A clover, leaf by leaf.
    onSkull(c, m, (r) => {
      const x = r * atHead(1.04);
      const nib = p.t ? Math.sin(p.t / 70) * 0.25 : 0;
      stroke(c, "#5f9a48", 0.45, x, r * 0.5, x + 1 + nib, r * 1.05);
      for (const [dx, dy] of [
        [0, -0.6],
        [0.9, 0],
        [0, 0.6],
      ] as const)
        oval(c, x + 1.6 + dx + nib, r * 1.1 + dy, 0.75, 0.62, "#79bd5c");
    });
  },
});
/** An ear hung from the crown: broad and soft at its end, swinging late. */
const LOP = [-0.5, -0.1, 0.1, -0.3, 0.66, 0.02, 0.96, 0.5, 0.9, 0.96, 0.2, 1.12, -0.5, 0.94, -0.72, 0.46] as const;
function lops(c: Ctx, p: PetPose, co: Coat, behind: boolean) {
  turnHead(p, HEADS["lop-rabbit"]);
  const r = 4.3;
  c.save();
  c.translate(J.x, J.y);
  c.rotate(J.rot);
  for (const s of SIDES) {
    const far = s * headSide() > 0.35;
    if (far !== behind) continue;
    const x = r * atHead(-0.16, s * 0.98);
    // Flung up and back as it bounds; one of them pricks up at a sound.
    const swing = p.bounce * 0.4 + p.drag * 0.34 + p.hop * 0.9;
    const up = s < 0 ? p.ear * 0.5 : 0;
    c.save();
    c.translate(x, -r * 0.62);
    c.rotate(aside(s) * (-0.12 - up - 0.16 * (1 - p.f)) + swing * lerp(-aside(s), 1, p.f) * 0.8 - J.rot * 0.6);
    const long = 6.6 - p.nap;
    if (!lite) soft(c, celShade(co.dark, 0.12), LOP, 0.12 * s, 0.15, s * 1.75, long + 0.1);
    soft(c, far && !lite ? celShade(co.dark, 0.1) : co.dark, LOP, 0, 0, s * 1.6, long * 0.96);
    // Its edge turns under: a lighter fold down the front.
    if (!lite) soft(c, lighten(co.dark, 0.16), LOP, -s * 0.3, 0.9, s * 0.9, long * 0.74);
    c.restore();
  }
  c.restore();
}

// ---------------------------------------------------------------------------------------------
// Chinchilla

const DISH = [-0.62, 0.7, -1, 0, -0.78, -0.76, 0, -1.08, 0.82, -0.76, 1.02, 0, 0.56, 0.78] as const;
const chinchilla = four({
  face: HEADS.chinchilla,
  len: 3.2,
  rh: 3.9,
  rs: 3.1,
  leg: 1.1,
  foot: "hand",
  tuck: 0,
  lw: 1.4,
  wool: [0.3, 17],
  hr: 3.8,
  hx: 1.7,
  hy: -3,
  chest: 1.1,
  ear: "none",
  tail: { len: 7.6, up: 0.75, on: 1.05, w0: 2.2, w1: 3.9, beat: 620, plump: true, round: true, tone: "dark" },
  paw: "accent",
  hops: true,
  hands: true,
  hide(c, co, _hx, _hy, sx, sy, f) {
    if (J.e > -0.3) oval(c, sx + 1.2 * f, sy + 1.6, 2.4, 2.8, co.belly);
  },
  nape(c, p, co) {
    // Ears like two dishes, thin enough for the light to come through.
    turnHead(p, HEADS.chinchilla);
    c.save();
    c.translate(J.x, J.y);
    c.rotate(J.rot);
    for (const s of SIDES) {
      c.save();
      c.translate(4 * atHead(-0.24, s * 0.72), -3);
      c.rotate(aside(s) * 0.3 - p.drag * 0.3 * p.f - p.nap * 0.3 + (s < 0 ? p.ear * 0.4 : 0));
      const w = lerp(1, 0.8, Math.abs(headSide()));
      soft(c, s > 0 && !lite ? celShade(co.dark, 0.1) : co.dark, DISH, 0, -1.3, s * 1.95 * w, 2.4);
      if (headSeen()) soft(c, co.accent, DISH, s * 0.08, -1.2, s * 1.4 * w, 1.85);
      c.restore();
    }
    c.restore();
  },
  over(c, p, co, m) {
    if (p.groom > 0.3 && headSeen()) {
      // A raisin, in both hands.
      const nib = p.t ? Math.abs(Math.sin(p.t / 90)) * 0.3 : 0;
      onSkull(c, m, (r) => {
        const x = r * atHead(1.1);
        oval(c, x, r * 0.66 - nib, 0.95, 0.75, "#6a3f58");
        for (const s of SIDES) oval(c, x + s * 0.9, r * 0.8 - nib, 0.6, 0.5, co.accent);
      });
    }
    // Its bath is dust: it shakes and disappears in a puff of it.
    if (!p.t || lite || p.shake + p.scratch < 0.2) return;
    const on = Math.max(p.shake, p.scratch);
    for (let i = 0; i < 6; i++) {
      const k = (p.t / 900 + i / 6) % 1;
      const s = i % 2 ? 1 : -1;
      const g = 1.2 + k * 2.2;
      oval(c, s * (3 + k * 5), -1 - k * 2.6 - (i % 3), g, g * 0.72, `rgba(214,202,190,${0.6 * on * (1 - k)})`);
    }
  },
});

// ---------------------------------------------------------------------------------------------
// Meerkat

const meerkat = four({
  face: HEADS.meerkat,
  len: 5.4,
  rh: 2.3,
  rs: 2,
  leg: 2.9,
  foot: "claws",
  tuck: 0.16,
  lw: 1.3,
  hr: 3.4,
  hx: 1.5,
  hy: -3.4,
  neck: [1.8, 1.6],
  sentry: 5.4,
  ear: "tiny",
  earSize: 0.8,
  darkEars: true,
  tail: { len: 8.4, up: 0.1, on: 0.16, w0: 1.5, w1: 0.7, beat: 760, tip: "dark" },
  paw: "accent",
  hide(c, co, hx, hy, sx, sy, f) {
    // A pale front, short dark bars over the back.
    if (J.post > 0 && J.e > -0.3)
      oval(c, (hx + sx) / 2 + 1 * f, (hy + sy) / 2 + 0.4, 1.7, lerp(1, 4.6, J.post), co.belly);
    if (lite) return;
    for (const k of [0, 0.26, 0.52, 0.78]) {
      const x = lerp(hx, sx, k);
      const y = lerp(hy, sy, k);
      const u = J.post;
      // They lie across the back, wherever that is.
      arc3(
        c,
        co.accent,
        0.62,
        x - lerp(0.3, 2.3, u) * lerp(0.6, 1, f),
        y - lerp(2.2, 0.4, u),
        x - lerp(0, 1.4, u),
        y - lerp(1, 0, u),
        x - lerp(0.2, 0.7, u),
        y - lerp(0.2, 0.4, u),
      );
    }
  },
});

export const CUTE_PETS = {
  alpaca,
  fennec,
  "polar-bear": polarBear,
  pomeranian,
  dachshund: { ...dachshund, back: 4 },
  "lop-rabbit": lopRabbit,
  chinchilla,
  meerkat,
} satisfies Record<string, PetArt>;
