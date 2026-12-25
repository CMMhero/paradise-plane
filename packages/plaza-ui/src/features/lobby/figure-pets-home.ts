import { onSkull, perching } from "./figure-pets-animals";
import type { Coat } from "./figure-pets-coats";
import {
  arc3,
  celShade,
  four,
  headMount,
  J,
  lighten,
  lite,
  type Mount,
  oval,
  type PetArt,
  type PetPose,
  setBack,
  setMount,
  SIDES,
  spots,
  tableHead,
  TAU,
} from "./figure-pets-draw";
import { atHead, headSeen, headSide, turnHead } from "./figure-pets-heads";
import { LATE_HEADS as HEADS } from "./figure-pets-late-heads";
import { clamp01, lerp } from "./procedural";

/** The home animals of the second lot: two dogs, two cats, small ones in fur, feathers and scales, a pony. */

type Ctx = CanvasRenderingContext2D;

/** A cluster of tight curls. */
export function curls(c: Ctx, x: number, y: number, r: number, fill: string) {
  if (lite) return oval(c, x, y, r, r, fill);
  oval(c, x + r * 0.12, y + r * 0.16, r * 1.02, r, celShade(fill, 0.22));
  c.fillStyle = fill;
  c.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9;
    const px = x + Math.cos(a) * r * 0.56;
    const py = y + Math.sin(a) * r * 0.5;
    c.moveTo(px + r * 0.46, py);
    c.arc(px, py, r * 0.46, 0, TAU);
  }
  c.fill();
  arc3(c, celShade(fill, 0.14), 0.4, x - r * 0.4, y - r * 0.1, x - r * 0.1, y - r * 0.5, x + r * 0.2, y - r * 0.1);
}

/** A ring of tufts round the head: a mane, a ruff. `n` of them, `out` head radii from its middle. */
export function ruff(c: Ctx, x: number, y: number, r: number, n: number, out: number, long: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const px = x + Math.cos(a) * r * out;
    const py = y + Math.sin(a) * r * out;
    if (i === 0) c.moveTo(px, py);
    else {
      const m = ((i - 0.5) / n) * TAU;
      c.quadraticCurveTo(x + Math.cos(m) * r * (out + long), y + Math.sin(m) * r * (out + long), px, py);
    }
    if (i === n) c.closePath();
  }
  c.fill();
}

const shiba = four({
  face: HEADS.shiba,
  len: 6.8,
  rh: 3.1,
  rs: 3.2,
  leg: 3.2,
  lw: 1.9,
  hr: 4.4,
  hx: 1.6,
  hy: -4.6,
  ear: "point",
  // Curled right over its back.
  tail: { len: 8.6, up: 1.35, on: 2.1, w0: 3, w1: 3.4, beat: 82, plump: true, tip: "belly" },
  paw: "belly",
  hide(c, co, _hx, _hy, sx, sy, f) {
    oval(c, sx + 1.8 * f, sy + 0.8, 2.3, 3.4, co.belly);
  },
});

const poodle = four({
  face: HEADS.poodle,
  len: 6.2,
  rh: 2.4,
  rs: 3.2,
  leg: 4.6,
  tuck: 0.3,
  skin: "bare",
  lw: 1.3,
  hr: 3.7,
  hx: 1.7,
  hy: -5.4,
  ear: "none",
  tail: { len: 6.2, up: 1.2, on: 0.3, w0: 1.1, w1: 1.1, beat: 90 },
  neck: [2.2, 2],
  nape(c, _p, co) {
    // The great coat over its chest.
    curls(c, J.sx - 0.6, J.sy - 0.2, 3.7, co.body);
  },
  over(c, p, co, m) {
    // Bobbles at the ankles, one on the tail.
    const low = Math.max(p.nap, p.lie, p.sit);
    if (low < 0.5)
      for (let i = 0; i < 4; i++) {
        if (i % 2 !== p.near && p.f > 0.5 && lite) continue;
        curls(c, p.feet[i * 3]! - 0.3 * p.f, p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]! - 2, 1.25, co.body);
      }
    const wag = p.t ? Math.sin(p.t / 90) * (0.4 + p.wag) : 0;
    curls(
      c,
      J.hx - (4 - p.drag) * p.f + wag * (1 - p.f),
      J.hy - 5.6 * (1 - p.nap * 0.8) + wag * p.f * 0.4,
      1.7,
      co.body,
    );
    onSkull(c, m, (r) => {
      const s = p.bounce * 0.3 + p.drag * 0.5;
      curls(c, -s * 0.5 * p.f, -r * 1.08 - p.bounce * 0.3, r * 0.66, co.body);
      // Ears of curls hanging long.
      for (const e of SIDES) {
        if (headSeen() && e * headSide() > 0.5) continue;
        curls(c, r * atHead(-0.44, e * 0.98) - s * p.f, r * 0.42 + p.bounce * 0.4, r * 0.4, co.dark);
      }
    });
  },
});

const persian = four({
  face: HEADS.persian,
  len: 6,
  rh: 3.2,
  rs: 3.2,
  leg: 3,
  tuck: 0,
  lw: 1.9,
  hr: 4.4,
  hx: 1.5,
  hy: -3.8,
  ear: "tiny",
  darkEars: true,
  paw: "dark",
  legs: "dark",
  socks: true,
  tail: { len: 10, up: 0.6, on: 0.9, w0: 2.8, w1: 4.8, beat: 900, plump: true },
  nape(c, p, co) {
    // A collar of long fur, swinging late.
    ruff(c, J.x - 0.6 * p.f - p.drag * 0.4, J.y + 2 + p.bounce * 0.2, J.rs * 1.2, 11, 1, 0.3, celShade(co.belly, 0.08));
    ruff(c, J.x - 0.4 * p.f, J.y + 1.5, J.rs * 1.12, 11, 0.96, 0.26, co.belly);
  },
  over(c, p, co) {
    if (lite || p.nap > 0.6) return;
    // The skirt of its coat, almost to the floor.
    c.fillStyle = co.body;
    c.beginPath();
    for (let i = 0; i < 7; i++) {
      const k = i / 6;
      const x = lerp(J.hx - 1.6 * p.f, J.sx + 0.6 * p.f, k);
      const y = lerp(J.hy, J.sy, k) + 2.2;
      const s = p.drag * 0.5 * p.f + (p.t ? Math.sin(p.t / 330 + i) * 0.15 : 0);
      c.moveTo(x - 0.9, y);
      c.quadraticCurveTo(x - s, y + 1, x - 0.3 - s, y + 2.1);
      c.quadraticCurveTo(x + 0.7, y + 1, x + 1, y);
    }
    c.fill();
  },
});

const siamese = four({
  face: HEADS.siamese,
  len: 7.2,
  rh: 2.3,
  rs: 2.3,
  leg: 4.6,
  tuck: 0.3,
  lw: 1.35,
  hr: 3.9,
  hx: 2.1,
  hy: -5.2,
  neck: [1.7, 1.6],
  ear: "bat",
  darkEars: true,
  tail: { len: 13, up: 0.75, on: 0.95, w0: 1.4, w1: 0.8, beat: 620, tone: "dark" },
  legs: "dark",
  hide(c, co, hx, hy) {
    oval(c, hx - 1.8, hy - 0.6, 1.5, 2.2, lighten(co.dark, 0.34));
  },
});

const guineaPig = four({
  face: HEADS["guinea-pig"],
  marked: true,
  len: 5.2,
  rh: 3.2,
  rs: 3,
  leg: 2.5,
  foot: "hand",
  tuck: 0,
  lw: 1.6,
  hr: 3.7,
  hx: 2.1,
  hy: -1.4,
  ear: "side",
  tail: "none",
  paw: "accent",
  // Pleased, it popcorns: all four off the floor.
  pronks: true,
  hide(c, co, hx, hy, sx, sy, f) {
    oval(c, hx - 0.6 * f, hy - 0.6, 2.8, 4.4, co.dark);
    oval(c, lerp(hx, sx, 0.66), lerp(hy, sy, 0.66) - 2, 1.5, 2.2, co.accent);
  },
});

const lovebird = perching({
  face: HEADS.lovebird,
  w: 3.5,
  h: 3.7,
  hr: 3.5,
  tail: 0.5,
  wing: 0.78,
  sec: (co) => lighten(co.dark, 0.2),
  beak: 0.86,
  bill: "#ff6f5a",
});

const cockatiel = perching({
  face: HEADS.cockatiel,
  w: 2.9,
  h: 4.4,
  hr: 3.1,
  tail: 1.24,
  wing: 0.94,
  sec: (co) => co.body,
  beak: 0.7,
  bill: "#b9b3bd",
  crest(c, p, co, up) {
    // Long wisps, flat when it is easy, upright when something is up.
    for (let i = 0; i < 4; i++) {
      const lean = lerp(1.05, 0.18, Math.max(up, p.ear * 0.6)) + i * 0.16 + p.drag * 0.2;
      const l = 5 - i * 0.7;
      const x = (-0.1 - i * 0.55) * p.f + (i - 1.5) * 0.5 * (1 - p.f);
      const a = -lean * p.f + (i - 1.5) * 0.16 * (1 - p.f);
      arc3(
        c,
        i % 2 ? co.accent : lighten(co.accent, 0.35),
        0.8,
        x,
        -2.6,
        x + Math.sin(a) * l * 0.4,
        -2.6 - l * 0.7,
        x + Math.sin(a) * l,
        -2.6 - Math.cos(a) * l * 0.9 - 0.4,
      );
    }
  },
});

const goldfish: PetArt = {
  width: 5.4,
  lift: (p) => 4 + p.air * 2,
  draw(c, p, co) {
    // It keeps to a bubble of its own that floats along: it swims on ahead inside, and the water lags.
    const { f, e } = p;
    turnHead(p, HEADS.goldfish);
    const bob = p.t ? Math.sin(p.t / 760) * 0.9 : 0;
    const y = -11.6 - p.air * 1.6 - bob + p.nap * 2.4;
    const r = 7.5;
    const wob = p.t ? Math.sin(p.t / 300) * 0.03 + p.bounce * 0.05 : 0;
    const water = p.drag * 0.12;
    // Water to two thirds up, a lighter line where it ends.
    c.save();
    c.translate(0, y);
    c.scale(1 + wob, 1 - wob);
    oval(c, 0, 0, r, r, "rgba(190,232,255,0.34)");
    c.fillStyle = "rgba(104,190,240,0.42)";
    c.beginPath();
    c.arc(0, 0, r - 0.4, 0.42 - water - Math.PI * 1.12 + Math.PI, Math.PI - 0.12 - water, false);
    c.arc(0, 0, r - 0.4, Math.PI - 0.12 - water, Math.PI + 0.3 - water, false);
    c.quadraticCurveTo(0, -r * 0.18 + Math.sin(p.t / 420) * 0.5, Math.cos(-0.3 - water) * (r - 0.4), -r * 0.3);
    c.fill();
    c.restore();
    const beat = p.t ? Math.sin(p.t / lerp(230, 90, clamp01(p.walk + p.wag * 0.4))) : 0;
    const x = (p.t ? Math.sin(p.t / 1_900) * 1 : 0) * f + p.walk * 1.4 * f;
    const fy = y + 0.9 + (p.t ? Math.sin(p.t / 900 + 1) * 0.6 : 0) - p.hop * 1.6 + p.nap * 2.2 + p.sniff * 1.2;
    const rot = (p.sniff * 0.5 - p.look * 0.15 + (p.walk > 0.1 ? 0 : beat * 0.04)) * f + p.nap * 0.18;
    c.save();
    c.translate(x, fy);
    c.rotate(rot);
    const fin = (px: number, py: number, a: number, l: number, w: number, fill: string) => {
      c.save();
      c.translate(px, py);
      c.rotate(a);
      c.fillStyle = fill;
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(-l * 0.4, -w, -l, -w * 1.1, -l * 1.05, -w * 0.3);
      c.bezierCurveTo(-l * 0.8, 0, -l, w * 0.3, -l * 0.92, w * 0.8);
      c.bezierCurveTo(-l * 0.5, w * 0.8, -l * 0.2, w * 0.4, 0, 0);
      c.fill();
      c.restore();
    };
    const veil = () => {
      // A veil of a tail in two sheets, a beat behind each other.
      const w = lerp(0.55, 1, f);
      fin(-2.4 * f, -0.4 + e, 0.42 + beat * 0.24 * f, 5.4 * w, 2.4, co.accent);
      fin(-2.4 * f, 0.4 + e, -0.34 + beat * 0.3 * f, 5 * w, 2.2, co.body);
    };
    if (e > -0.3) veil();
    fin(-0.4 * f, -2.4, 0.9 + beat * 0.1, 3.4, 1.4, co.dark);
    tableHead(c, HEADS.goldfish, p, co, 3.5);
    if (!lite && f > 0.4)
      for (let i = 0; i < 3; i++)
        arc3(
          c,
          co.dark,
          0.35,
          -1.6 + i * 0.7,
          -0.9 + (i % 2) * 0.7,
          -2.2 + i * 0.7,
          0,
          -1.6 + i * 0.7,
          0.7 + (i % 2) * 0.6,
        );
    fin(-0.3 * f, 1.5, -0.7 + beat * 0.4, 2.6, 1.1, co.accent);
    if (headSeen()) {
      // Talking to itself: o, o, o.
      const o = 0.38 + (p.t ? Math.max(0, Math.sin(p.t / 240)) * 0.34 : 0.1) * (1 - p.nap * 0.7) + p.yawn * 0.6;
      oval(c, atHead(1.12) * 3.5, 0.5, o * lerp(0.7, 1, 1 - Math.abs(headSide())), o, celShade(co.dark, 0.4));
    }
    if (e <= -0.3) veil();
    c.restore();
    // The skin of the bubble over it all, and air rising.
    c.strokeStyle = "rgba(255,255,255,0.85)";
    c.lineWidth = 0.55;
    c.beginPath();
    c.ellipse(0, y, r * (1 + wob), r * (1 - wob), 0, 0, TAU);
    c.stroke();
    if (!lite) {
      arc3(c, "rgba(255,255,255,0.9)", 1.1, -r * 0.7, y - r * 0.24, -r * 0.62, y - r * 0.66, -r * 0.2, y - r * 0.74);
      oval(c, r * 0.5, y + r * 0.56, 0.7, 0.45, "rgba(255,255,255,0.7)", -0.7);
      if (p.t)
        for (let i = 0; i < 2; i++) {
          const k = (p.t / 1_900 + i * 0.5) % 1;
          oval(c, x + (3.4 + Math.sin(k * 9) * 0.5) * f, fy - k * 5, 0.45, 0.45, `rgba(255,255,255,${0.8 * (1 - k)})`);
        }
    }
    setMount(x, fy, 3.2, rot, x, fy + 2.4, 2.2, 0);
    setBack(x - 1.6 * f, fy - 2, 2.4, 0);
    return headMount(x, fy, Math.cos(rot), Math.sin(rot));
  },
};

const gecko = four({
  face: HEADS.gecko,
  len: 6.6,
  rh: 1.9,
  rs: 1.9,
  leg: 1.9,
  foot: "pads",
  skin: "bare",
  lw: 1.3,
  hr: 3.4,
  hx: 2.8,
  hy: -1.9,
  ear: "none",
  // Fat, banded, and carried in a slow s.
  tail: { len: 9.6, up: -0.05, on: 0.35, w0: 2.4, w1: 3.4, beat: 620, plump: true, rings: true },
  hide(c, co, hx, hy, sx, sy) {
    spots(c, co.dark, hx, hy, sx, sy, [0, -1, 0.5, 0.3, -1.3, 0.55, 0.56, -0.8, 0.5, 0.82, -1.3, 0.5, 0.44, 0, 0.36]);
  },
  over(c, p, co, m) {
    // Round pads on every toe.
    if (p.nap < 0.5 && !lite)
      for (let i = 0; i < 4; i++) {
        const x = p.feet[i * 3]!;
        const y = p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]! - 0.3;
        for (const t of [-0.9, 0.1, 1.1]) oval(c, x + (t + 0.5) * lerp(0.7, 1, p.f), y, 0.46, 0.4, co.accent);
      }
    // It has no lids: it wipes its eye with its tongue.
    if (p.groom < 0.3 || !headSeen() || !p.t) return;
    const up = Math.max(0, Math.sin(p.t / 190)) * p.groom;
    onSkull(c, m, (r) => {
      const s = Math.sign(headSide()) || 1;
      const x = r * atHead(1.16);
      arc3(
        c,
        "#f2718a",
        0.9,
        x,
        r * 0.3,
        x + r * 0.7 * s,
        -r * 0.1 * up,
        lerp(x, r * atHead(0.6, -0.4 * s), up),
        -r * 0.4 * up,
      );
    });
  },
});

const ferret = four({
  face: HEADS.ferret,
  len: 9.8,
  rh: 2.1,
  rs: 2,
  leg: 2,
  lw: 1.4,
  hr: 3.2,
  hx: 2.2,
  hy: -3,
  neck: [1.8, 1.7],
  ear: "tiny",
  tail: { len: 8, up: 0.1, on: 0.5, w0: 1.9, w1: 2.6, beat: 520, plump: true, tone: "dark" },
  legs: "dark",
  hands: true,
  over(c, p, co) {
    // Its back goes up in a hump: always a little, high with every bound.
    const up = (1.1 + p.walk * (0.9 + Math.sin(p.phase) * 1.3) + p.hop * 1.4) * (1 - Math.max(p.nap, p.lie) * 0.7);
    const x = lerp(J.hx, J.sx, 0.48);
    const y = lerp(J.hy, J.sy, 0.48);
    c.fillStyle = co.body;
    c.beginPath();
    c.moveTo(J.hx - 0.4 * p.f, J.hy - 2);
    c.quadraticCurveTo(x, y - 2.1 - up * 2, J.sx + 0.3 * p.f, J.sy - 1.9);
    c.lineTo(J.sx, J.sy);
    c.lineTo(J.hx, J.hy);
    c.fill();
    if (!lite) arc3(c, celShade(co.dark, 0), 0.9, J.hx, J.hy - 1.7, x, y - 1.6 - up * 1.8, J.sx - 1 * p.f, J.sy - 1.6);
  },
});

/** A horse's mane down its neck, in locks that lag, and the forelock over its brow. */
export function horseMane(c: Ctx, p: PetPose, tone: (i: number) => string, long: number) {
  const n = lite ? 4 : 6;
  const back = p.drag * 1.4 + (p.walk > 0 ? Math.sin(p.phase - 0.8) * 0.5 * p.walk : 0);
  for (let i = n - 1; i >= 0; i--) {
    const k = i / (n - 1);
    const x = lerp(J.x - 2 * p.f, J.sx - 2.6 * p.f, k);
    const y = lerp(J.y - J.rs * 0.8, J.sy - J.rs * 0.9, k);
    const sway = p.t ? Math.sin(p.t / 420 + i * 0.7) * 0.25 : 0;
    const l = long * (1 - k * 0.24);
    c.fillStyle = tone(i);
    c.beginPath();
    c.moveTo(x + 1 * p.f, y - 0.6);
    c.quadraticCurveTo(x - (1.8 + back) * p.f - 1 * (1 - p.f), y + l * 0.3, x - (1.4 + back * 1.5) * p.f + sway, y + l);
    c.quadraticCurveTo(x + 0.6 * p.f, y + l * 0.55, x + 1.5 * p.f + 1.2 * (1 - p.f), y + 0.8);
    c.fill();
  }
}
export function forelock(c: Ctx, m: Mount, p: PetPose, fill: string, size = 1) {
  onSkull(c, m, (r) => {
    const x = r * atHead(0.12);
    const s = p.bounce * 0.4;
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(x - r * 0.42, -r * 0.8);
    c.quadraticCurveTo(x, -r * 1.24, x + r * 0.34, -r * 0.74);
    c.quadraticCurveTo(r * atHead(0.72) + s, -r * 0.6 * size, r * atHead(0.66) + s, r * (0.24 * size - 0.24));
    c.quadraticCurveTo(r * atHead(0.36), -r * 0.36, x - r * 0.42, -r * 0.8);
    c.fill();
  });
}
/** A horse's tail: a fall of hair from the root. */
export const HAIR = { len: 11, up: 0.1, on: -0.7, w0: 1.7, w1: 3.6, beat: 640, plump: true } as const;

const ponyMane = (co: Coat) => (i: number) => (i % 2 ? co.accent : celShade(co.accent, 0.1));
const pony = four({
  face: HEADS.pony,
  len: 7.4,
  rh: 3.4,
  rs: 3.3,
  leg: 4.7,
  foot: "hoof",
  tuck: 0.14,
  lw: 1.8,
  hr: 3.8,
  hx: 3.1,
  hy: -6,
  neck: [2.7, 2.2],
  ear: "leaf",
  earSize: 0.7,
  tail: { ...HAIR, len: 10, up: -0.42, on: -0.5, tone: "accent" },
  paw: "dark",
  hide(c, co, hx, hy) {
    if (co.accent === "#5a6070")
      for (const [x, y] of [
        [0, -1.6],
        [1.8, -0.4],
        [-1, 0.6],
        [3.6, -1.8],
      ] as const)
        oval(c, hx + x, hy + y, 0.7, 0.6, lighten(co.body, 0.4));
  },
  nape: (c, p, co) => horseMane(c, p, ponyMane(co), 6),
  over: (c, p, co, m) => forelock(c, m, p, co.accent, 0.9),
});

export const HOME_PETS = {
  shiba,
  poodle,
  persian,
  siamese,
  "guinea-pig": guineaPig,
  lovebird,
  cockatiel,
  goldfish,
  gecko,
  ferret,
  pony,
};
