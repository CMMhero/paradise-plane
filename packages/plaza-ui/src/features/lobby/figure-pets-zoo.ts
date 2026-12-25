import { onSkull } from "./figure-pets-animals";
import type { Coat } from "./figure-pets-coats";
import {
  arc3,
  BIRD,
  birdFeet,
  celShade,
  ear,
  four,
  headMount,
  hull,
  J,
  lighten,
  lite,
  mount,
  oval,
  type PetArt,
  type PetPose,
  poly,
  setBack,
  setMount,
  SIDES,
  spring2,
  stroke,
  tableHead,
  TAU,
  type TailShape,
  vol,
  waddle,
} from "./figure-pets-draw";
import { atHead, headSeen, headSide, turnHead } from "./figure-pets-heads";
import { HAIR, ruff } from "./figure-pets-home";
import { LATE_HEADS as HEADS } from "./figure-pets-late-heads";
import { soft, taper } from "./figure-pets-shapes";
import { beating, feathered, onFlank, type Wing } from "./figure-pets-wings";
import { clamp01, lerp, smoothstep } from "./procedural";

/** The zoo animals: big ones kept small enough to stand beside a person. */

type Ctx = CanvasRenderingContext2D;

const TUFT: TailShape = { len: 10, up: 0.35, on: 0.9, w0: 1.3, w1: 1, beat: 760, tip: "dark" };

/** Stripes down a flank, from the back's line, each a wedge that ends in a point. */
function stripes(
  c: Ctx,
  fill: string,
  hx: number,
  hy: number,
  sx: number,
  sy: number,
  n: number,
  w: number,
  l: number,
) {
  c.fillStyle = fill;
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const k = lerp(-0.22, 1.16, i / (n - 1));
    const x = lerp(hx, sx, k);
    const y = lerp(hy, sy, k) - J.rh * 1.05;
    const tip = l * (i % 2 ? 0.78 : 1);
    c.moveTo(x - w, y);
    c.quadraticCurveTo(x + w * 0.4, y + tip * 0.5, x - w * 0.5, y + tip);
    c.quadraticCurveTo(x + w * 1.6, y + tip * 0.45, x + w, y);
  }
  c.fill();
}

const lion = four({
  face: HEADS.lion,
  len: 7.6,
  rh: 3.1,
  rs: 3.6,
  leg: 3.9,
  tuck: 0.24,
  lw: 2.1,
  hr: 4.1,
  hx: 2.2,
  hy: -4.4,
  ear: "round",
  tail: TUFT,
  nape(c, p, co) {
    // The mane: a dark ring behind, a lighter one before it, both swinging late, and a bib down the chest.
    const s = p.drag * 0.8 * p.f;
    const r = 4.1;
    const y = Math.min(J.y + 0.9 + p.bounce * 0.3, -r * 1.42);
    const x = J.x - 0.8 * p.f - s;
    if (p.nap < 0.5) oval(c, x - 0.6 * p.f, y + 3, 3.4, Math.min(4, -y - 3), co.dark);
    ruff(c, x, y, r, 13, 1.26, 0.42, co.dark);
    if (!lite) ruff(c, x + 0.4 * p.f + s * 0.4, y - 0.1, r, 13, 1.08, 0.34, co.accent);
  },
});

const tiger = four({
  face: HEADS.tiger,
  marked: true,
  len: 8.2,
  rh: 3.1,
  rs: 3.3,
  leg: 3.6,
  tuck: 0.2,
  lw: 2.2,
  hr: 4.2,
  hx: 2.2,
  hy: -3.8,
  ear: "round",
  darkEars: false,
  tail: { len: 12.5, up: 0.3, on: 1.05, w0: 2, w1: 1.8, beat: 720, rings: true },
  hide(c, co, hx, hy, sx, sy) {
    stripes(c, co.dark, hx, hy, sx, sy, lite ? 4 : 6, 0.55, 4.8);
  },
  over(c, p, co) {
    // Bars on the near legs.
    if (lite || Math.max(p.nap, p.sit, p.lie) > 0.4) return;
    for (const i of [p.near, 2 + p.near]) {
      const x = p.feet[i * 3]!;
      const y = p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]!;
      for (const u of [1.9, 3]) stroke(c, co.dark, 0.5, x - 1, y - u, x + 0.7, y - u + 0.25);
    }
  },
});

const giraffe = four({
  face: HEADS.giraffe,
  marked: true,
  len: 5.6,
  rh: 2.8,
  rs: 3.1,
  leg: 6.2,
  high: 0.8,
  foot: "cloven",
  skin: "bare",
  tuck: 0.3,
  lw: 1.5,
  hr: 3.3,
  hx: 4,
  hy: -12.6,
  chest: 0.86,
  neck: [2.2, 1.35],
  ear: "side",
  tail: { ...TUFT, len: 7, up: -0.1 },
  paw: "accent",
  hide(c, co, hx, hy, sx, sy) {
    patches(c, co.dark, hx, hy, sx, sy);
  },
  nape(c, p, co) {
    // Patches climbing the neck, and the short brush of a mane behind it.
    const dx = J.x - J.sx;
    const dy = J.y - J.sy;
    const d = Math.hypot(dx, dy) || 1;
    const nx = (dy / d) * p.f;
    const ny = (-dx / d) * p.f;
    stroke(
      c,
      co.accent,
      1.1,
      J.sx + dx * 0.12 + nx * 1.9,
      J.sy + dy * 0.12 + ny * 1.9,
      J.x - dx * 0.06 + nx * 1.5,
      J.y - dy * 0.06 + ny * 1.5,
    );
    if (lite) return;
    for (let i = 0; i < 5; i++) {
      const k = 0.14 + i * 0.16;
      const s = (i % 2 ? 0.55 : -0.5) * lerp(1.5, 0.9, k);
      oval(c, J.sx + dx * k + nx * s, J.sy + dy * k + ny * s, 0.95 - k * 0.3, 0.8 - k * 0.2, co.dark, i);
    }
  },
  over(c, _p, co, m) {
    // Two small horns with dark tips.
    onSkull(c, m, (r) => {
      for (const e of SIDES) {
        const x = r * atHead(0, e * 0.3);
        stroke(c, co.body, 0.9, x, -r * 0.6, x + e * 0.2, -r * 1.24);
        oval(c, x + e * 0.2, -r * 1.3, 0.72, 0.6, co.accent);
      }
    });
  },
});

function patches(c: Ctx, fill: string, hx: number, hy: number, sx: number, sy: number) {
  c.fillStyle = fill;
  c.beginPath();
  for (const [k, dy, r] of PATCHES) {
    const x = lerp(hx, sx, k);
    const y = lerp(hy, sy, k) + dy;
    c.moveTo(x - r, y - r * 0.5);
    c.lineTo(x + r * 0.2, y - r);
    c.lineTo(x + r, y - r * 0.2);
    c.lineTo(x + r * 0.6, y + r * 0.8);
    c.lineTo(x - r * 0.6, y + r * 0.8);
    c.closePath();
  }
  c.fill();
}
const PATCHES = [
  [-0.28, -0.9, 1.1],
  [0.16, -1.7, 1.15],
  [0.62, -1.8, 1.15],
  [1.1, -1.4, 1.2],
  [-0.02, 0.8, 1],
  [0.42, 0.4, 1.05],
  [0.86, 0.7, 1.1],
] as const;

const zebra = four({
  face: HEADS.zebra,
  marked: true,
  len: 7.2,
  rh: 3.2,
  rs: 3.1,
  leg: 4.8,
  foot: "hoof",
  skin: "bare",
  tuck: 0.1,
  lw: 1.7,
  hr: 3.7,
  hx: 3.1,
  hy: -6,
  neck: [2.6, 2],
  ear: "leaf",
  earSize: 0.8,
  tail: { ...HAIR, len: 8, up: -0.55, on: -0.4, w0: 0.9, w1: 2, tone: "dark" },
  paw: "dark",
  hide(c, co, hx, hy, sx, sy) {
    stripes(c, co.dark, hx, hy, sx, sy, lite ? 5 : 7, 0.52, 5.6);
  },
  nape(c, p, co) {
    const n = 5;
    for (let i = 0; i < n; i++) {
      // The mane stands up like a brush, in black and white.
      const k = i / (n - 1);
      const x = lerp(J.x - 1 * p.f, J.sx - 1.5 * p.f, k);
      const y = lerp(J.y - 3, J.sy - 2.6, k);
      const lag = p.drag * 0.5 * p.f;
      poly(
        c,
        i % 2 ? co.belly : co.dark,
        x + 1.3 * p.f + (1 - p.f),
        y + 0.4,
        x - (1.6 + lag) * p.f,
        y - 1.2,
        x - (2.2 + lag) * p.f - (1 - p.f),
        y + 0.6,
        x - 0.2 * p.f,
        y + 1.9,
      );
      if (i > 0 && i < 4 && !lite) {
        const mx = lerp(J.x, J.sx, k);
        const my = lerp(J.y, J.sy, k);
        stroke(c, co.dark, 0.6, mx - 2 * p.f, my - 0.7, mx + 1.4 * p.f, my + 0.7);
      }
    }
  },
  over(c, p, co) {
    if (lite || Math.max(p.nap, p.sit, p.lie) > 0.4) return;
    for (const i of [p.near, 2 + p.near]) {
      const x = p.feet[i * 3]!;
      const y = p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]!;
      for (const u of [1.6, 2.6]) stroke(c, co.dark, 0.45, x - 0.8, y - u, x + 0.6, y - u);
    }
  },
});

const hippo = four({
  face: HEADS.hippo,
  len: 7.6,
  rh: 4.2,
  rs: 4,
  leg: 4.1,
  foot: "nails",
  skin: "bare",
  tuck: -0.06,
  lw: 3,
  hr: 4,
  hx: 3.4,
  hy: -1.4,
  chest: 0.86,
  ear: "tiny",
  tail: "stub",
  over(c, p, co, m) {
    // It yawns the way hippos do: all of it, four blunt teeth and a pink cave.
    const wide = Math.max(p.yawn, p.groom * 0.5 * (p.t ? 0.6 + 0.4 * Math.sin(p.t / 170) : 1));
    if (wide < 0.12 || !headSeen()) return;
    onSkull(c, m, (r) => {
      const x = r * atHead(0.94);
      const w = r * lerp(0.74, 0.62, Math.abs(headSide()));
      const h = r * 0.95 * wide;
      const y = r * 0.42;
      vol(c, x, y + h * 0.72, w * 1.02, r * 0.3, co.belly);
      oval(c, x, y + h * 0.42, w * 0.88, h * 0.56, "#b8415a");
      oval(c, x, y + h * 0.68, w * 0.56, h * 0.26, "#f58ca0");
      for (const e of SIDES) {
        c.fillStyle = "#fffbe8";
        c.fillRect(x + e * w * 0.6 - 0.45, y + h * 0.62, 0.9, r * 0.26);
        c.fillRect(x + e * w * 0.42 - 0.35, y, 0.7, r * 0.18);
      }
    });
  },
});

const rhino = four({
  face: HEADS.rhino,
  len: 7.8,
  rh: 3.7,
  rs: 4,
  leg: 4,
  foot: "nails",
  skin: "bare",
  tuck: 0.02,
  lw: 2.8,
  hr: 3.9,
  hx: 3.6,
  hy: -1.7,
  chest: 0.88,
  ear: "leaf",
  tail: { len: 5.5, up: 0.1, on: 0.4, w0: 1.2, w1: 0.8, beat: 500, tip: "dark" },
  hide(c, co, hx, hy, sx, sy, f) {
    // Plates of hide, each edge a fold.
    const fold = celShade(co.body, 0.3);
    arc3(c, fold, 0.6, sx - 2.9 * f, sy - 4.4, sx - 1.5 * f, sy, sx - 2.7 * f, sy + 4);
    arc3(c, fold, 0.6, hx + 1.6 * f, hy - 4, hx + 2.9 * f, hy, hx + 1.3 * f, hy + 3.8);
    arc3(c, fold, 0.5, hx - 3 * f, hy + 0.8, hx, hy + 1.6, hx + 2 * f, hy + 0.6);
  },
  over(c, _p, co, m) {
    onSkull(c, m, (r) => {
      if (!headSeen()) return;
      const s = headSide();
      // The great horn at the tip, a short one behind it.
      for (const [at, h, w] of [
        [0.86, 0.62, 0.2],
        [1.34, 1.24, 0.27],
      ] as const) {
        const x = r * atHead(at);
        const y = -r * (at > 1 ? -0.12 : 0.12);
        const tip = x + r * 0.34 * h * s;
        c.fillStyle = celShade(co.accent, 0.24);
        c.beginPath();
        c.moveTo(x - r * w, y);
        c.quadraticCurveTo(x - r * w * 0.6 + r * 0.1 * s, y - r * h * 0.6, tip, y - r * h);
        c.quadraticCurveTo(x + r * w * 0.9, y - r * h * 0.4, x + r * w, y);
        c.fill();
        c.fillStyle = co.accent;
        c.beginPath();
        c.moveTo(x - r * w, y);
        c.quadraticCurveTo(x - r * w * 0.6 + r * 0.1 * s, y - r * h * 0.6, tip, y - r * h);
        c.quadraticCurveTo(x + r * w * 0.6, y - r * h * 0.4, x + r * w * 0.66, y);
        c.fill();
      }
    });
  },
});

const bear = four({
  face: HEADS.bear,
  len: 7,
  rh: 3.8,
  rs: 4.3,
  leg: 3.9,
  foot: "claws",
  tuck: 0.06,
  lw: 2.9,
  hr: 4.4,
  hx: 2.4,
  hy: -3.4,
  ear: "round",
  tail: "stub",
  paw: "dark",
  hands: true,
  hide(c, co, _hx, _hy, sx, sy, f) {
    // The hump over its shoulders catches the light; a pale crescent on the chest.
    if (!lite) arc3(c, lighten(co.body, 0.16), 1.6, sx - 3 * f, sy - 3.2, sx, sy - 4.6, sx + 2 * f, sy - 2.8);
    oval(c, sx + 2.4 * f, sy + 1.2, 1.9, 0.9, co.accent, 0.4 * f);
  },
  over(c, p, _co, m) {
    if (p.groom < 0.25 || !headSeen()) return;
    // A small pot of honey, and a paw in it.
    const s = clamp01((p.groom - 0.25) * 3);
    const x = m.hx + m.hr * 0.95 * p.f;
    const y = m.hy + m.hr * 1.18;
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    vol(c, 0, 0, 2.1, 1.9, "#d9793f");
    c.fillStyle = "#f7c24a";
    c.fillRect(-1.6, -2.1, 3.2, 0.9);
    arc3(c, "#ffd76a", 0.9, 0.6, -1.5, 1.2, -0.2, 0.9, 0.7);
    c.restore();
  },
});

const gorilla = four({
  face: HEADS.gorilla,
  marked: true,
  len: 6,
  rh: 3.2,
  rs: 4.2,
  leg: 2.9,
  high: 2.2,
  foot: "hand",
  tuck: 0.02,
  lw: 2.6,
  hr: 4.2,
  hx: 2.1,
  hy: -3.6,
  chest: 1.05,
  ear: "none",
  tail: "none",
  paw: "dark",
  hands: true,
  hide(c, co, hx, hy, sx, _sy) {
    // The silver saddle.
    oval(c, lerp(hx, sx, 0.2), hy - 2, 3.4, 2.6, co.accent);
  },
  over(c, p, co) {
    // Glad, it drums on its chest.
    const beat = p.t ? smoothstep((p.wag - 0.7) / 0.2) * Math.max(p.sit, p.hop) * (1 - p.pat) * (1 - p.nap) : 0;
    if (beat < 0.1 || p.e < -0.2) return;
    const x = J.sx + 1.6 * p.f;
    const y = J.sy + 1.4;
    for (const s of SIDES) {
      const hit = Math.max(0, Math.sin(p.t / 58 + (s > 0 ? Math.PI : 0)));
      const px = x + s * 1.7 + hit * (0.8 * p.f + s * 0.7 * (1 - p.f));
      stroke(c, celShade(co.body, 0.1), 2.3, x + s * 3.4, y - 2, x + s * 4.4, y + 0.8, px, y - 0.4);
      vol(c, px, y - 0.4, 1.35, 1.25, co.dark);
    }
  },
});

const orangutan = four({
  face: HEADS.orangutan,
  len: 5.2,
  rh: 3.3,
  rs: 3.5,
  leg: 2.4,
  high: 2,
  foot: "hand",
  tuck: 0,
  lw: 1.9,
  hr: 4.3,
  hx: 1.8,
  hy: -3.6,
  chest: 1.06,
  ear: "none",
  tail: "none",
  paw: "accent",
  hands: true,
  under(c, p, co, hx, hy, sx, sy) {
    // Long red hair hanging off back and arms.
    if (p.nap > 0.7) return;
    c.fillStyle = co.dark;
    c.beginPath();
    const n = lite ? 5 : 8;
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const x = lerp(hx - 2.6 * p.f, sx + 1.8 * p.f, k) + (1 - p.f) * (k - 0.5) * 7;
      const y = lerp(hy, sy, k) + 0.8;
      const s = p.drag * 1.1 * p.f + (p.t ? Math.sin(p.t / 420 + i) * 0.2 : 0);
      const l = Math.min(4.6, -y - 0.3);
      c.moveTo(x - 1.1, y);
      c.quadraticCurveTo(x - s * 0.6 - 0.7, y + l * 0.6, x - s, y + l);
      c.quadraticCurveTo(x + 0.9, y + l * 0.6, x + 1.2, y);
    }
    c.fill();
  },
  over(c, p, co, m) {
    onSkull(c, m, (r) => {
      // A cowlick standing off its crown; a big leaf held over its head while it looks at the weather.
      const x = r * atHead(0.05);
      for (const i of [-1, 0, 1])
        arc3(
          c,
          co.body,
          1.1,
          x + i * 0.8,
          -r * 0.82,
          x + i,
          -r * 1.16,
          x + i * 1.6 - p.drag,
          -r * 1.2 + Math.abs(i) * 0.4,
        );
      if (p.groom < 0.3 || !headSeen()) return;
      // Fruit.
      vol(c, r * atHead(1.2), r * 0.6, 1.35, 1.25, "#ffb23a");
      stroke(c, "#5f9a42", 0.6, r * atHead(1.2), r * 0.6 - 1.2, r * atHead(1.2) + 0.7, r * 0.6 - 2);
    });
  },
});

const koala = four({
  face: HEADS.koala,
  len: 4.4,
  rh: 3.2,
  rs: 3.1,
  leg: 2.8,
  foot: "claws",
  tuck: 0,
  lw: 2.2,
  hr: 4.4,
  hx: 1.3,
  hy: -4.2,
  ear: "none",
  tail: "none",
  hands: true,
  hide(c, co, _hx, _hy, sx, sy, f) {
    oval(c, sx + 1.4 * f, sy + 1, 2, 2.6, co.belly);
  },
  nape(c, p, co) {
    // Its ears are half its head: plush round, white fur sticking out of them.
    const r = 4.6;
    turnHead(p, HEADS.koala);
    for (const e of SIDES) {
      const x = J.x + r * atHead(-0.12, e * 0.98);
      const y = J.y - r * 0.44 - (e < 0 ? p.ear * 0.6 : 0) - p.bounce * 0.3;
      vol(c, x, y, r * 0.5, r * 0.48, co.body);
      if (headSeen() && !lite) ruff(c, x + e * 0.3, y + 0.4, r * 0.4, 7, 0.56, 0.5, co.belly);
    }
  },
  over(c, p, _co, m) {
    if (p.groom < 0.25 || !headSeen()) return;
    // A sprig of gum leaves, chewed a bit at a time.
    onSkull(c, m, (r) => {
      const x = r * atHead(1.05);
      const chew = p.t ? Math.sin(p.t / 120) * 0.12 : 0;
      stroke(c, "#8a6a4a", 0.5, x, r * 0.5, x + 3.2 * p.f + 1, r * 0.9);
      for (const [d, a] of [
        [0.9, -0.7],
        [1.9, 0.9],
        [2.9, -0.4],
      ] as const)
        oval(c, x + d + 0.6, r * (0.55 + d * 0.1) + a * 0.7, 1.4, 0.55, "#6fae5c", a + chew);
    });
  },
});

const crocodile = four({
  face: HEADS.crocodile,
  len: 9.2,
  rh: 2.5,
  rs: 2.4,
  leg: 2.4,
  foot: "claws",
  skin: "scales",
  tuck: 0.04,
  lw: 2,
  hr: 3.5,
  hx: 3.2,
  hy: -0.6,
  chest: 0.9,
  ear: "none",
  tail: { len: 14, up: -0.24, on: 0.2, w0: 4.6, w1: 0.9, beat: 820 },
  over(c, p, co, m) {
    // Two rows of keels down its back and on along the tail.
    for (let i = 0; i < (lite ? 5 : 8); i++) {
      const k = lite ? i / 4 : i / 7;
      const x = lerp(J.sx - 0.4 * p.f, J.hx - 4 * p.f, k);
      const y = lerp(J.sy, J.hy, k) - 2.4 + Math.max(0, k - 0.7) * 5;
      poly(c, co.dark, x - 0.9, y + 0.7, x - 0.35 * p.f, y - 1.1, x + 0.8, y + 0.7);
    }
    if (!headSeen()) return;
    onSkull(c, m, (r) => {
      const s = headSide();
      // It basks with its mouth open.
      const gape = Math.max(p.stretch * 0.9, p.yawn) * Math.abs(s);
      if (gape > 0.15) {
        poly(
          c,
          "#f2939b",
          r * atHead(0.5),
          r * 0.24,
          r * atHead(2),
          r * 0.3 - gape * r * 0.2,
          r * atHead(1.8),
          r * (0.4 + gape * 0.8),
        );
        stroke(c, co.belly, r * 0.24, r * atHead(0.5), r * 0.36, r * atHead(1.9), r * (0.44 + gape * 0.8));
      }
      // Teeth outside its lip.
      c.fillStyle = "#fffdf2";
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        const x = r * atHead(0.9 + i * 0.32, -0.36 * Math.sign(s || 1) * (1 - Math.abs(s)));
        c.moveTo(x - 0.4, r * 0.24);
        c.lineTo(x, r * 0.5);
        c.lineTo(x + 0.4, r * 0.24);
      }
      c.fill();
    });
  },
});

const sloth = four({
  face: HEADS.sloth,
  len: 6,
  rh: 3,
  rs: 3.1,
  leg: 3.1,
  high: 0.8,
  tuck: 0,
  lw: 1.8,
  hr: 4.1,
  hx: 2,
  hy: -2.6,
  ear: "none",
  tail: "none",
  hands: true,
  hide(c, co, hx, hy, sx, _sy) {
    // Moss grows on it.
    oval(c, lerp(hx, sx, 0.1), hy - 2.6, 1.9, 0.9, co.accent, 0.2);
    oval(c, lerp(hx, sx, 0.62), hy - 2.4, 1.3, 0.7, co.accent, -0.2);
  },
  nape(c, _p, co) {
    // Shaggy round the face.
    ruff(c, J.x, J.y + 0.2, 4.2, 12, 0.96, 0.2, co.body);
  },
  over(c, p, _co) {
    // Three long claws a foot.
    if (Math.max(p.nap, p.lie) > 0.7) return;
    for (const i of [p.near, 2 + p.near, 1 - p.near]) {
      const x = p.feet[i * 3]!;
      const y = p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]! - 0.4;
      if (p.sit > 0.5 && i > 1) continue;
      for (const t of [-0.5, 0.2, 0.9])
        arc3(c, "#f3e6c8", 0.5, x + t, y - 0.3, x + t + 1.6 * p.f, y - 0.5, x + t + 1.5 * p.f, y + 0.5);
    }
  },
});

// ---------------------------------------------------------------------------------------------
// Kangaroo: up on its hind legs, a joey looking out of the pouch

const kangaroo: PetArt = {
  width: 6,
  draw(c, p, co) {
    const { f, e, air, crouch } = p;
    turnHead(p, HEADS.kangaroo);
    const up = air > 0 ? Math.cos(p.phase) * Math.min(1, air * 2.4) : 0;
    const low = Math.max(p.lie * 0.6, p.nap);
    const y = -8 + crouch * 1.5 + low * 3.4 - p.stretch * 0.8;
    const lean = (0.26 + p.walk * 0.34 - up * 0.16 + p.sniff * 0.4 + low * 0.56) * f;
    const kick = clamp01(air * 1.4);
    const beyond = e < -0.3;
    const tail = () => {
      // A third leg to lean on: up and down against the leap.
      const tipX = (-9.4 - kick) * f + (p.t ? Math.sin(p.t / 700) * 0.7 : 0) * (1 - f);
      const tipY = lerp(-0.9, y + 3 + up * 3.4, clamp01(air * 2)) - (e > 0 ? e * 4 : 0);
      const midY = lerp(-1.6, y + 5.4, clamp01(air * 2));
      if (!lite) taper(c, celShade(co.body, 0.24), -1.4 * f, y + 2.8, 2.1, -4.6 * f, midY + 0.4, tipX, tipY + 0.3);
      taper(c, co.body, -1.4 * f, y + 2.3, 2, -4.6 * f, midY, tipX, tipY);
    };
    if (!beyond) tail();
    const leg = (near: boolean) => {
      const skin = near ? co.body : celShade(co.body, 0.24);
      const wide = (near ? -1 : 1) * 2.5 * (1 - f) + (near ? 0 : 0.9) * f;
      // A great thigh, a thin shank, a foot as long as both.
      const kx = wide * 1.2 + lerp(2, 0.2, kick) * f;
      const ky = y + lerp(3.4, 4.4, kick);
      const ax = wide * 1.3 + lerp(-1.6, -3.4, kick) * f;
      const ay = lerp(-1, y + 7.4, kick);
      vol(c, wide * 0.8 - 0.5 * f, y + 2.6, 2.6, 3 - low * 0.6, skin);
      stroke(c, skin, 1.5, kx, ky, ax, ay);
      const toe = lerp(4.4, 2.8, kick) * lerp(0.3, 1, f);
      stroke(
        c,
        near ? co.dark : celShade(co.dark, 0.2),
        1.5,
        ax,
        ay,
        ax + toe,
        ay + lerp(0.3, 2.4, kick) + (1 - f) * 0.6,
      );
    };
    leg(false);
    c.save();
    c.translate(0, y + 2);
    c.rotate(lean);
    if (beyond) kangarooHead(c, p, co);
    hull(c, 0, 0.4, 3.6, 0.5 * f, -5.6, 2.3);
    c.fillStyle = lite ? co.body : celShade(co.body, 0.24);
    c.fill();
    if (!lite) {
      hull(c, -0.4, 0.2, 3.3, 0.2 * f, -5.7, 2.1);
      c.fillStyle = co.body;
      c.fill();
    }
    if (!beyond) {
      oval(c, 1.6 * f, -0.6, 2.2, 3.6, co.belly);
      joey(c, p, co);
    }
    // Small arms held to the chest; a boxer's guard when it is glad.
    const spar = p.t && p.wag > 0.7 && p.walk < 0.1 ? Math.sin(p.t / 120) : 0;
    for (const s of SIDES) {
      const near = s < 0;
      const x0 = (near ? 0.6 : 1.8) * f + s * 2 * (1 - f);
      const reach = (2.4 + (spar * s > 0 ? 1.6 : 0)) * f + s * 0.4 * (1 - f);
      const hold = p.groom * (near ? 1 : 0.3);
      const ax = x0 + reach;
      const ay = lerp(-3 - Math.abs(spar) * 1.2, -7.6 + (p.t ? Math.sin(p.t / 85) * 0.4 : 0), hold);
      const skin = near ? co.body : celShade(co.body, 0.24);
      stroke(c, skin, 1.2, x0, -5.2, x0 + 0.9 * f, -3, ax, ay);
      oval(c, ax, ay, 0.75, 0.7, co.dark);
    }
    if (!beyond) kangarooHead(c, p, co);
    c.restore();
    leg(true);
    if (beyond) tail();
    const cs = Math.cos(lean);
    const sn = Math.sin(lean);
    const hx = mount.hx * cs - mount.hy * sn;
    const hy = y + 2 + mount.hy * cs + mount.hx * sn;
    const rot = lean + mount.rot;
    setMount(hx, hy, 3.2, rot, hx * 0.8 - 0.3 * f, hy + 3, 1.7, 0.3 * f);
    setBack(-1.8 * f, y - 2.2, 2.9, -1 * f);
    return headMount(hx, hy, Math.cos(rot), Math.sin(rot));
  },
};
function kangarooHead(c: Ctx, p: PetPose, co: Coat) {
  const hx = (1.8 + p.look * 0.3) * p.f;
  const hy = -9 + p.sniff * 0.8 - p.pat * 0.4 + p.nap * 1.6 + p.e * 0.4;
  // It keeps its head level whatever its body does.
  const rot = (-0.22 - p.walk * 0.3 + p.sniff * 0.3 - p.look * 0.12 + p.nap * 0.3) * p.f;
  const r = 3.4;
  stroke(c, co.body, 2.6, 0.4 * p.f, -6, hx, hy + 1);
  c.save();
  c.translate(hx, hy);
  c.rotate(rot);
  const at = EARS;
  ear(c, "leaf", 1, r * 1.3, p, co, false, at);
  ear(c, "leaf", -1, r * 1.3, p, co, false, at);
  tableHead(c, HEADS.kangaroo, p, co, r);
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
  mount.rot = rot;
}
const EARS = [0.42, -0.1, 0.44] as const;

/** The joey: it looks about on a clock of its own, and goes under when its mother leaps. */
function joey(c: Ctx, p: PetPose, co: Coat) {
  const x = 2.6 * p.f;
  const peek = p.t ? smoothstep(Math.sin(p.t / 2_300 + p.seed) * 4 + 3) : 1;
  const out = peek * (1 - clamp01(p.air * 3)) * (1 - p.nap * 0.7);
  const y = lerp(1.4, -1.7, out);
  const turn = p.t ? Math.sin(p.t / 1_100 + p.seed * 2) * 0.5 : 0;
  c.save();
  c.beginPath();
  c.rect(x - 5, -9, 10, 9.6);
  c.clip();
  for (const s of SIDES) {
    c.save();
    c.translate(x + s * 0.9, y - 1.1);
    c.rotate(s * 0.35 + (s > 0 ? Math.max(0, turn) * 0.4 : 0));
    oval(c, 0, -0.8, 0.5, 1.15, co.body);
    if (!lite) oval(c, 0, -0.7, 0.25, 0.75, "#f4a8b8");
    c.restore();
  }
  vol(c, x, y, 1.75, 1.6, lighten(co.body, 0.1));
  oval(c, x + (0.5 + turn) * 0.7, y + 0.6, 0.95, 0.7, co.belly);
  for (const s of SIDES) {
    const ex = x + s * 0.75 + turn * 0.5;
    if (p.nap > 0.6 || p.shut > 0.8) stroke(c, "#241f26", 0.3, ex - 0.35, y, ex + 0.35, y);
    else {
      oval(c, ex, y - 0.05, 0.36, 0.42, "#241f26");
      if (!lite) oval(c, ex + 0.12, y - 0.2, 0.13, 0.13, "#ffffff");
    }
  }
  oval(c, x + (0.7 + turn) * 0.7, y + 0.4, 0.3, 0.22, "#3a3038");
  c.restore();
  // The pouch's lip in front of it.
  arc3(c, celShade(co.belly, 0.24), 0.7, x - 2.3, 0.1, x, 1.5, x + 2.1, 0);
}

// ---------------------------------------------------------------------------------------------
// Flamingo: all neck and legs, one of them tucked away

/** Its flight feathers are black, and only show a rim of it folded. */
const WADER: Wing = {
  arm: 2.4,
  fore: 3.6,
  hand: 2,
  prim: [7, 6.2, 1.02],
  sec: [6, 5.7, 1.1],
  thick: 1.45,
  rest: -0.12,
  high: 0.95,
};
const flamingo: PetArt = {
  width: 4.6,
  draw(c, p, co) {
    const { f, e } = p;
    turnHead(p, HEADS.flamingo);
    const y = -11.6 - spring2(p) * 1.1 - p.hop * 0.4 + p.sniff * 0.8 + (p.t ? Math.sin(p.t / 1_300) * 0.15 : 0);
    // It stands about, and sleeps, on one leg.
    const tuck = Math.max(p.sit, p.lie, p.nap) * (1 - p.hop);
    for (let n = 0; n < 2; n++) {
      const i = n === 0 ? 1 - p.near : p.near;
      const near = n === 1;
      const skin = near ? co.accent : celShade(co.accent, 0.22);
      const hip = (near ? -0.2 : 0.6) * f + (near ? -1 : 1) * 1 * (1 - f);
      const lift = p.feet[i * 3 + 2]!;
      const k = near ? 0 : tuck;
      const fx = lerp(p.feet[i * 3]!, near ? 0.3 * f : 2.2 * f, tuck);
      const fy = lerp(p.feet[i * 3 + 1]! - lift, near ? 0 : y + 5.2, tuck);
      const kx = lerp((hip + fx) / 2 - (1.1 + lift * 0.5) * f * (1 - tuck), hip - 2.6 * f, k);
      const ky = lerp((y + 2 + fy) / 2 - 0.3, y + 4.8, k);
      stroke(c, skin, 0.95, hip, y + 1.6, kx, ky, fx, fy - 0.3);
      oval(c, kx, ky, 0.72, 0.72, skin);
      if (k < 0.5) {
        const drop = lift * 0.2 * f;
        poly(c, skin, fx - 0.3, fy - 0.6, fx + 2.1 * f + 0.4, fy + drop, fx + 0.6 * f - 1.1 * (1 - f), fy + 0.25);
      } else stroke(c, skin, 0.8, fx, fy - 0.3, fx - 1.4 * f, fy + 0.5);
    }
    c.save();
    c.translate(0, y);
    c.rotate(waddle(p) * 0.05 + (p.tip * 0.12 - 0.06) * f);
    const beyond = e < -0.3;
    if (beyond) flamingoNeck(c, p, co);
    // Tail plumes, black flight feathers when it opens its wings.
    poly(c, co.dark, -2.6 * f, -1.2, -6 * f - 0.8 * (1 - f), 1 + p.bounce * 0.4 - e * 2, -2.4 * f + 1.6 * (1 - f), 1.8);
    soft(c, celShade(co.body, 0.22), BIRD, 0, 0, 4.4 * lerp(0.78, 1, f), 3.1 + p.breath * 0.07);
    soft(c, co.body, BIRD, -0.2, -0.3, 4.1 * lerp(0.78, 1, f), 2.85);
    const open = Math.max(p.stretch, p.shake * 0.5, p.hop * 0.8, p.run * p.walk * 0.4);
    for (const s of SIDES) {
      if (s > 0 && Math.max(1 - f, open) < 0.1) continue;
      const far = s > 0 && !lite;
      onFlank(c, s, f, open, (s < 0 ? 1.8 : 2.4) * f + s * 2.6 * (1 - f), -1.2, 0.96, () =>
        feathered(
          c,
          WADER,
          beating(open, p.t / 80, open * 0.5),
          "#3a3038",
          far ? celShade(co.body, 0.2) : co.body,
          far ? celShade(co.belly, 0.2) : co.belly,
          far ? celShade(co.belly, 0.24) : co.belly,
        ),
      );
    }
    if (!beyond) flamingoNeck(c, p, co);
    c.restore();
    const { hx, hy, rot } = mount;
    setMount(hx, hy + y, 2.3, rot, hx - 0.5 * f, hy + y + 3, 1.1, 0.2 * f);
    setBack(-1 * f, y - 2, 3.1, -0.1 * f);
    return headMount(hx, hy + y, Math.cos(rot), Math.sin(rot));
  },
};
const x0Bill = () => atHead(0.9) * 2.5;
function flamingoNeck(c: Ctx, p: PetPose, co: Coat) {
  const { f, e } = p;
  const bob = Math.cos(p.phase * 2 - 0.4) * 0.6 * p.walk;
  // Up in an s; down between its feet to feed, bill upside down; round onto its back to sleep.
  const down = p.sniff;
  const over = Math.max(p.nap, p.groom * 0.8);
  let hx = (3.8 + bob + p.look * 0.4 + p.walk) * f;
  let hy = -10.4 - p.stretch * 1.2 + p.walk * 0.8 - p.bounce * 0.4 + e * 0.6;
  hx = lerp(hx, 4.6 * f, down);
  hy = lerp(hy, 8 + (p.t ? Math.sin(p.t / 160) * 0.4 : 0), down);
  hx = lerp(hx, -1.4 * f - 0.6 * (1 - f), over);
  hy = lerp(hy, -3.2, over);
  const x0 = 3 * f;
  const cx = lerp(lerp(7.4, 7.4, down), 6, over) * f + 1.6 * (1 - f);
  const cy = lerp(lerp(-2.4, 0, down), -9.6, over);
  const dx = lerp(lerp(-1.6, 5.6, down), 0.4, over) * f - 1.6 * (1 - f);
  const dy = lerp(lerp(-9.4, 4, down), -9.4, over);
  for (const [w, tone] of lite
    ? ([[2, co.body]] as const)
    : ([
        [2.3, celShade(co.body, 0.22)],
        [1.75, co.body],
      ] as const)) {
    c.strokeStyle = tone;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x0, -0.6);
    c.bezierCurveTo(cx, cy, dx, dy, hx, hy);
    c.stroke();
  }
  const rot = (down * 1.9 + over * 0.5 - p.look * 0.12 + 0.08) * f;
  c.save();
  c.translate(hx, hy);
  c.rotate(rot);
  tableHead(c, HEADS.flamingo, p, co, 2.5);
  if (headSeen() && Math.abs(headSide()) < 0.4) {
    // Straight on, only its length down the front.
    poly(c, "#ffe9dc", x0Bill(), -0.7, x0Bill() + 0.8, 1.3, x0Bill() - 0.8, 1.3);
    oval(c, x0Bill(), 1.9, 0.72, 1.25, "#2f2a33");
  } else if (headSeen()) {
    // The bill bends down half way and ends in black.
    const s = lerp(0.3, 1, Math.abs(headSide())) * (headSide() < 0 ? -1 : 1);
    const x = atHead(0.86) * 2.5;
    const gape = p.yawn * 0.9 + (p.groom > 0.3 && p.t ? Math.max(0, Math.sin(p.t / 90)) * 0.4 : 0);
    c.fillStyle = "#ffe9dc";
    c.beginPath();
    c.moveTo(x - 0.3 * s, -0.9);
    c.quadraticCurveTo(x + 2.3 * s, -0.9, x + 2.7 * s, 1.1);
    c.lineTo(x + 1 * s, 1.4 + gape);
    c.quadraticCurveTo(x + 0.7 * s, 0.9, x - 0.3 * s, 0.9);
    c.fill();
    c.fillStyle = "#2f2a33";
    c.beginPath();
    c.moveTo(x + 2.3 * s, 0.1);
    c.quadraticCurveTo(x + 3 * s, 0.9, x + 2.3 * s, 2.9);
    c.quadraticCurveTo(x + 1.3 * s, 2.2 + gape * 0.4, x + 1 * s, 1.1);
    c.fill();
  }
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
  mount.rot = rot;
}

// ---------------------------------------------------------------------------------------------
// Peacock: a train behind it, and then all of it up

const FAN = 9;
/** The open tail: feathers side by side, an eye at the end of each, shivering. */
function fan(c: Ctx, p: PetPose, co: Coat, y: number, open: number) {
  const { f } = p;
  const back = p.e < -0.3;
  c.save();
  c.translate(-1.6 * f, y + 1.4);
  c.scale(lerp(1, 0.8, f), 1);
  const span = open * 1.36;
  const n = lite ? 7 : FAN;
  for (const row of lite ? [0] : [0, 1]) {
    const l = (row === 0 ? 14.6 : 10.6) * (0.55 + 0.45 * open);
    const m = row === 0 ? n : n - 1;
    const tones = back ? celShade(co.accent, 0.28) : row === 0 ? co.accent : celShade(co.accent, 0.12);
    c.strokeStyle = tones;
    c.lineWidth = row === 0 ? 3.4 : 3;
    c.beginPath();
    for (let i = 0; i < m; i++) {
      const a = ((i / (m - 1)) * 2 - 1) * span + (p.t ? Math.sin(p.t / 34 + i) * 0.012 * open : 0) - p.drag * 0.1;
      c.moveTo(0, 0);
      c.lineTo(Math.sin(a) * l, -Math.cos(a) * l);
    }
    c.stroke();
    if (back) continue;
    for (const [r, tone, d] of [
      [1.35, "#c9a53a", 0],
      [0.95, co.belly, 0.1],
      [0.5, co.dark, 0.35],
    ] as const) {
      c.fillStyle = tone;
      c.beginPath();
      for (let i = 0; i < m; i++) {
        const a = ((i / (m - 1)) * 2 - 1) * span;
        const x = Math.sin(a) * (l - d);
        const ey = -Math.cos(a) * (l - d);
        c.moveTo(x + r, ey);
        c.arc(x, ey, r, 0, TAU);
      }
      c.fill();
    }
  }
  c.restore();
}

const SHORT: Wing = {
  arm: 2,
  fore: 2.8,
  hand: 1.4,
  prim: [5, 4.8, 0.95],
  sec: [6, 4.4, 1],
  thick: 1.2,
  rest: -0.14,
  high: 0.8,
};
const peacock: PetArt = {
  width: 5,
  draw(c, p, co) {
    const { f, e } = p;
    turnHead(p, HEADS.peacock);
    const low = Math.max(p.sit * 0.5, p.lie * 0.9, p.nap);
    const y = -6.8 - spring2(p) * 0.7 + low * 2.6;
    // Glad, or in its own good time, it puts up its tail.
    const own = p.t ? smoothstep((Math.sin(p.t / 4_700 + p.seed) - 0.55) * 5) * p.sit : 0;
    const open =
      clamp01(Math.max(smoothstep((p.wag - 0.55) / 0.3) * (1 - p.walk), p.stretch, own)) * (1 - p.nap) * (1 - p.lie);
    const beyond = e < -0.3;
    const train = () => {
      if (open > 0.98) return;
      const l = (12.6 + p.drag * 1.6) * (1 - open);
      const x = -l * f;
      const ty = lerp(y + 0.6, -0.9, 0.86) - (e > 0 ? e * 6 : 0) + (e < 0 ? -e * 1.4 : 0);
      const sway = p.t ? Math.sin(p.phase - 0.9) * p.walk * 0.7 : 0;
      for (const [w, tone] of [
        [4.6, celShade(co.accent, 0.24)],
        [3.4, co.accent],
      ] as const)
        arc3(c, tone, w * lerp(1, 0.6, open), -2 * f, y + 0.4, x * 0.6, lerp(y, ty, 0.4) - 0.4, x + sway * (1 - f), ty);
      if (!lite)
        for (let i = 0; i < 5; i++) {
          const k = 0.42 + i * 0.14;
          const ex = lerp(-2 * f, x + sway * (1 - f), k) + (i % 2 ? 0.7 : -0.7) * (1 - f);
          const ey = lerp(y + 0.2, ty, k * k * 0.5 + k * 0.5) + (i % 2 ? 0.8 : -0.7) * f;
          oval(c, ex, ey, 0.85, 0.7, "#c9a53a");
          oval(c, ex, ey, 0.5, 0.42, co.dark);
        }
    };
    if (!beyond) {
      if (open > 0.04) fan(c, p, co, y, open);
      train();
    }
    birdFeet(c, p, "#9a8f88", 1.5, y + 2.4);
    c.save();
    c.translate(0, y);
    c.rotate((waddle(p) * 0.08 + p.tip * 0.14 * f) * 1);
    if (beyond) peacockHead(c, p, co);
    soft(c, celShade(co.body, 0.24), BIRD, 0, 0, 4.1 * lerp(0.84, 1, f), 3.4 + p.breath * 0.07);
    soft(c, co.body, BIRD, -0.2, -0.3, 3.85 * lerp(0.84, 1, f), 3.15);
    // A barred wing lying along it.
    for (const s of SIDES) {
      if (s > 0 && f > 0.7) continue;
      onFlank(c, s, f, p.hop * 0.8, 1.6 * f + s * 2.6 * (1 - f), -0.8, 0.8, () =>
        feathered(
          c,
          SHORT,
          beating(p.hop * 0.8 + p.shake * 0.4, p.t / 70, p.hop),
          "#b9814a",
          "#e6dcc6",
          celShade(co.dark, 0.1),
          co.belly,
        ),
      );
    }
    if (!beyond) peacockHead(c, p, co);
    c.restore();
    if (beyond) {
      train();
      if (open > 0.04) fan(c, p, co, y, open);
    }
    const { hx, hy, rot } = mount;
    setMount(hx, hy + y, 2.7, rot, hx - 0.5 * f, hy + y + 3, 1.5, 0.2 * f);
    setBack(-1 * f, y - 2.1, 3, -0.1 * f);
    return headMount(hx, hy + y, Math.cos(rot), Math.sin(rot));
  },
};
function peacockHead(c: Ctx, p: PetPose, co: Coat) {
  const { f, e } = p;
  const bob = (Math.cos(p.phase * 2) + 0.35 * Math.cos(p.phase * 4 - 0.8)) * 0.5 * p.walk;
  let hx = (3.4 + bob) * f;
  let hy = -7.4 - p.stretch * 0.7 - p.bounce * 0.3 + e * 0.5;
  hx = lerp(hx, 5.4 * f, p.sniff);
  hy = lerp(hy, 3 + (p.t ? Math.abs(Math.sin(p.t / 150)) * 0.9 : 0), p.sniff);
  const back = Math.max(p.nap, p.groom * 0.8);
  hx = lerp(hx, 0.6 * f, back);
  hy = lerp(hy, -3.6, back);
  const rot = (p.sniff * 0.8 + back * 0.3 - p.look * 0.14) * f;
  if (!lite) arc3(c, celShade(co.body, 0.22), 3.4, 2 * f, 0.4, 3.6 * f, hy * 0.5, hx, hy + 0.6);
  arc3(c, co.body, 2.8, 1.8 * f, 0.2, 3.3 * f, hy * 0.5, hx - 0.2, hy + 0.6);
  c.save();
  c.translate(hx, hy);
  c.rotate(rot);
  // The crest: five pins with a bead on each, a beat late.
  const s = p.drag * 0.3 * f + p.bounce * 0.06;
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.24 - s - 0.12 * f;
    const x = Math.sin(a) * 5.6;
    const y = -Math.cos(a) * 5.6;
    stroke(c, co.dark, 0.35, Math.sin(a) * 2, -Math.cos(a) * 2, x, y);
    oval(c, x, y, 0.62, 0.62, co.belly);
  }
  tableHead(c, HEADS.peacock, p, co, 2.8);
  if (headSeen()) {
    const x = atHead(0.88) * 2.8;
    const k = headSide();
    const gape = p.yawn * 1 + p.wag * (p.t && p.walk < 0.1 ? Math.max(0, Math.sin(p.t / 110)) * 0.3 : 0);
    poly(c, "#d8c9ae", x - 0.7 * (1 - Math.abs(k)), -0.2, x + 2 * k, 0.7, x + 0.7 * (1 - Math.abs(k)), 0.5);
    if (gape > 0.1) poly(c, "#b8a888", x, 0.5, x + 1.7 * k, 0.9 + gape, x - 0.1, 1);
  }
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
  mount.rot = rot;
}

export const ZOO_PETS = {
  lion,
  tiger,
  giraffe,
  zebra,
  hippo,
  rhino,
  bear,
  gorilla,
  orangutan,
  kangaroo,
  koala,
  crocodile,
  flamingo,
  peacock,
  sloth,
};
