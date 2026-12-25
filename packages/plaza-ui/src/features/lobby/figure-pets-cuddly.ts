import { onSkull } from "./figure-pets-animals";
import type { Coat } from "./figure-pets-coats";
import { CUTE_HEADS as HEADS } from "./figure-pets-cute-heads";
import {
  arc3,
  birdFeet,
  celShade,
  ear,
  four,
  headMount,
  J,
  lighten,
  lite,
  mount,
  oval,
  PEAR,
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
  waddle,
} from "./figure-pets-draw";
import { atHead, headSeen, headSide, turnHead } from "./figure-pets-heads";
import { clawOf, legOf, ribbon, ribX, ribY, soft, taper } from "./figure-pets-shapes";
import { beating, feathered, perchedWing, type Wing } from "./figure-pets-wings";
import { clamp01, lerp, smoothstep } from "./procedural";

/** More of the cute lot of 2.48, the odd shapes: quokka, seal pup, beaver, platypus, puffin, pangolin. */

type Ctx = CanvasRenderingContext2D;
/** How much of a length along the floor shows as height when it points at us or away. */
const DEEP = 0.42;

// ---------------------------------------------------------------------------------------------
// Quokka

/** A pear on its haunches, hunched forward: narrow shoulders, a broad low seat. */
const HUNCH = [
  -0.98, 0.5, -1.06, -0.12, -0.62, -0.74, 0.02, -1.06, 0.62, -0.92, 0.86, -0.2, 0.96, 0.5, 0.42, 1, -0.5, 1,
] as const;
const EARS = [0.8, -0.3, 0.4] as const;
const quokka: PetArt = {
  width: 5.4,
  draw(c, p, co) {
    const { f, e, air, crouch } = p;
    const up = air > 0 ? Math.cos(p.phase) * Math.min(1, air * 2.4) : 0;
    const low = Math.max(p.lie * 0.5, p.nap);
    const y = -5.2 + crouch * 0.7 + low * 0.7 - p.stretch * 0.7;
    const kick = clamp01(air * 1.4);
    const lean = (0.1 + p.walk * 0.24 - up * 0.2 + p.sniff * 0.3 + low * 0.3 - p.stretch * 0.2) * f;
    const beyond = e < -0.3;
    const tail = () => {
      const sway = p.t ? Math.sin(p.t / 620) * 0.6 : 0;
      // Long, thin and bare, trailed along the floor.
      const tx = (-12.4 - kick * 0.8) * f + sway * (1 - f);
      const ty = lerp(-0.7, y + 3.6 + up * 3, clamp01(air * 2)) - (e > 0 ? e * 3 : 0);
      taper(c, co.dark, -2 * f, y + 3, 0.92, -6 * f, lerp(-0.2, y + 4, clamp01(air * 2)), tx, ty);
    };
    if (!beyond) tail();
    const leg = (near: boolean) => {
      const skin = near ? co.body : celShade(co.body, 0.26);
      const wide = (near ? -1 : 1) * 2.3 * (1 - f) + (near ? 0 : 1) * f;
      const ax = wide * 1.2 + lerp(-0.9, -3.2, kick) * f;
      const ay = lerp(-0.7, y + 5.8, kick);
      // Thigh, shank and a long flat foot.
      legOf(c, false, wide - 0.9 * f, y + 1.8, ax, ay + 0.6, 5.6, 2.6, f, skin, skin, "hand", undefined, true);
      soft(
        c,
        near ? co.dark : celShade(co.dark, 0.2),
        SOLE,
        ax + lerp(0.2, 1.5, f),
        ay + kick * 1 + (1 - f) * 0.4,
        lerp(1.25, 2.5, f),
        0.82,
      );
    };
    leg(false);
    const front = () => {
      for (const s of SIDES) {
        const near = s < 0;
        // Little hands, held together; one waves when it is pleased.
        const wave = near && p.t && p.wag > 0.72 && p.walk < 0.1 ? clamp01((p.wag - 0.72) * 5) : 0;
        const hold = p.groom;
        const x0 = (near ? 0.9 : 2.2) * f + s * 2.1 * (1 - f);
        const ax = x0 + lerp(2, 2.6, wave) * f + s * lerp(-0.6, 1.4, wave) * (1 - f);
        const ay = lerp(
          lerp(0.4, -4.6 + Math.sin(p.t / 110) * 1.1, wave),
          -3.2 + (p.t ? Math.sin(p.t / 85) * 0.3 : 0),
          hold,
        );
        const skin = near ? co.body : celShade(co.body, 0.26);
        stroke(c, skin, 1.35, x0, -1.8, x0 + 0.8 * f + s * 0.5 * (1 - f), -0.3 - wave * 2, ax, ay);
        oval(c, ax, ay, 0.82, 0.76, near ? co.dark : celShade(co.dark, 0.2));
      }
      if (hold(p)) leafOf(c, 4.4 * f, -3.4, p.t);
    };
    c.save();
    c.translate(0, y);
    c.rotate(lean);
    if (beyond) {
      front();
      quokkaHead(c, p, co);
    }
    const wide = lerp(0.9, 1, f) * 4.3;
    const tall = 4.7 + p.breath * 0.09;
    if (!lite) soft(c, celShade(co.body, 0.24), HUNCH, 0, 0, wide, tall);
    soft(c, co.body, HUNCH, -0.25, -0.35, wide * 0.93, tall * 0.94);
    if (!beyond) {
      soft(c, co.belly, PEAR, 1.7 * f, 0.6, 2.2, 3);
      front();
    }
    c.restore();
    leg(true);
    c.save();
    c.translate(0, y);
    c.rotate(lean);
    if (!beyond) quokkaHead(c, p, co);
    c.restore();
    if (beyond) tail();
    const cs = Math.cos(lean);
    const sn = Math.sin(lean);
    const hx = mount.hx * cs - mount.hy * sn;
    const hy = y + mount.hy * cs + mount.hx * sn;
    const rot = lean + mount.rot;
    setMount(hx, hy, 3.9, rot, hx * 0.62, hy + 3.4, 2.5, 0.2 * f);
    setBack(-2.2 * f, y - 1.4, 3.1, -0.9 * f);
    return headMount(hx, hy, Math.cos(rot), Math.sin(rot));
  },
};
const hold = (p: PetPose): boolean => p.groom > 0.3 && p.e > -0.3;
const SOLE = [-1, 0.2, -0.8, -0.7, 0.2, -0.8, 1, -0.3, 1.06, 0.7, 0, 0.8] as const;
function leafOf(c: Ctx, x: number, y: number, t: number) {
  const nib = t ? Math.sin(t / 80) * 0.25 : 0;
  arc3(c, "#5f8f45", 0.45, x - 1, y + 1.4, x, y + 0.6, x + 1.4 + nib, y - 0.6);
  oval(c, x + 1.3 + nib, y - 0.8, 1.35, 0.66, "#78b257", -0.6);
}
function quokkaHead(c: Ctx, p: PetPose, co: Coat) {
  const { f, e } = p;
  const hx = (2.3 + p.look * 0.4 + p.drag * 0.4 + p.sniff * 0.7) * f;
  const hy = -5.9 + p.sniff * 1.5 - p.pat * 0.4 + p.nap * 1.7 - p.bounce * 0.3 + e * 0.5;
  const rot = (-0.06 - p.walk * 0.2 + p.sniff * 0.3 - p.look * 0.14 + p.nap * 0.24 - p.pat * 0.14) * f;
  const r = 4.1;
  c.save();
  c.translate(hx, hy);
  c.rotate(rot);
  turnHead(p, HEADS.quokka);
  ear(c, "round", 1, r, p, co, false, EARS, 0.76);
  ear(c, "round", -1, r, p, co, false, EARS, 0.76);
  tableHead(c, HEADS.quokka, p, co, r);
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
  mount.rot = rot;
}

// ---------------------------------------------------------------------------------------------
// Seal pup

/** Half its thickness along it, neck to tail: a full chest, a long taper. */
const BLUBBER = (k: number): number => lerp(3.5, 0.95, smoothstep(k) ** 1.15) + Math.sin(k * Math.PI) * 0.95;
const FLIP = [-0.5, -0.1, 0.5, -0.12, 1.04, 0.5, 0.86, 1.02, 0.2, 1.08, -0.4, 0.96, -0.8, 0.5] as const;
const sealPup: PetArt = {
  width: 7.4,
  back: 3,
  draw(c, p, co) {
    // On the floor it humps along like a caterpillar; quick, it throws itself on its belly and slides.
    const { f, e } = p;
    const slide = clamp01(p.run * 1.3 - 0.15) * p.walk;
    const hump = p.walk * (1 - slide);
    const sit = Math.max(p.sit, p.stretch) * (1 - p.nap) * (1 - p.lie * 0.6);
    const joy = p.t && p.walk < 0.1 ? clamp01((p.wag - 0.6) * 3) * (1 - p.nap) : 0;
    // Sliding, it shoves off with its flippers once a stride and glides on that.
    const shove = slide * Math.max(0, Math.sin(p.phase)) ** 1.5;
    const long = 12.6 * (1 + slide * 0.12 - hump * 0.07 * (1 - Math.cos(p.phase)));
    const front = 3.8 + hump * Math.sin(p.phase) * 0.8 + slide * 1.2 + shove * 0.7;
    const N = 9;
    for (let i = 0; i < N; i++) {
      const k = i / (N - 1);
      const along = front - k * long;
      const wave = Math.max(0, Math.sin(p.phase - k * 4.2)) * (2.1 * hump + 0.8 * slide);
      const rear = (sit * 2.3 + p.stretch * 0.8 + joy * 0.5) * (1 - smoothstep(k * 2.2));
      const tail =
        (joy * 2.6 + slide * (0.5 + Math.sin(p.phase - 2.4) * 0.8) + p.stretch * 2.4) * smoothstep((k - 0.6) / 0.4);
      const flap = joy * Math.sin(p.t / 85) * 0.9 * smoothstep((k - 0.6) / 0.4);
      ribX[i] = along * f + (p.t ? Math.sin(p.t / 260 - k * 3) * 0.5 * k * (joy + 0.2) * (1 - f) : 0);
      ribY[i] =
        -BLUBBER(k) * (1 + p.breath * 0.012) -
        wave -
        rear -
        tail -
        flap +
        along * e * DEEP * lerp(1, 0.8, k) -
        p.hop * (1 - k);
    }
    const beyond = e < -0.3;
    const chestX = ribX[0]!;
    const chestY = ribY[0]! - shove * 0.7;
    const tailX = ribX[N - 1]!;
    const tailY = ribY[N - 1]!;
    // Hind flippers: two leaves, sole to sole.
    const fan = () => {
      const a = p.t ? Math.sin(p.t / 300) * 0.08 + joy * Math.sin(p.t / 85) * 0.3 : 0;
      for (const s of SIDES) {
        c.save();
        c.translate(tailX + 0.5 * f, tailY);
        c.rotate(lerp(s * 0.5, 1.5 + s * 0.24, f) + a - joy * 0.3 * f);
        soft(c, s < 0 ? co.accent : celShade(co.accent, 0.2), FLIP, 0, 0, 1.15, 3.9);
        c.restore();
      }
    };
    const flipper = (near: boolean) => {
      const s = near ? -1 : 1;
      const paddle = hump * Math.sin(p.phase + (near ? 0.4 : 0));
      // Propped on it, swept back on the slide, clapping for joy.
      const clap = joy * Math.max(0, Math.sin(p.t / 95));
      const lay = p.scratch * (near ? 1 : 0);
      c.save();
      c.translate(chestX - (near ? 1.7 : 0.3) * f + s * 3 * (1 - f), Math.min(-1.7, chestY + 1.7 + sit * 0.5));
      c.rotate(
        lerp(
          -s * 0.7,
          lerp(0.42, 0.2 + 1.3 * (0.5 + 0.5 * Math.sin(p.phase - 0.9)), slide) +
            paddle * 0.5 -
            clap * 1.3 -
            lay * (1.6 + Math.sin(p.t / 60) * 0.3),
          f,
        ) -
          s * clap * 0.5 * (1 - f),
      );
      const tone = near ? co.accent : celShade(co.accent, 0.24);
      soft(c, near ? lighten(co.accent, 0.1) : tone, FLIP, 0, 0, 1.35, 4 + sit * 1);
      if (near && !lite)
        for (const x of [-0.3, 0.5]) stroke(c, celShade(co.accent, 0.24), 0.3, x, 3 + sit, x + 0.1, 3.9 + sit);
      c.restore();
    };
    if (!beyond) fan();
    flipper(false);
    if (beyond) sealHead(c, p, co, chestX, chestY, sit, slide);
    const round = 3.5 * (1 + p.breath * 0.02);
    if (!lite) {
      ribbon(c, celShade(co.body, 0.2), N, BLUBBER);
      oval(c, chestX, chestY, round, round * 1, celShade(co.body, 0.2));
    }
    // The coat over that, a step up and to the left.
    c.save();
    if (!lite) c.translate(-0.25, -0.6);
    if (!lite) c.scale(0.985, 0.97);
    ribbon(c, co.body, N, BLUBBER);
    oval(c, chestX, chestY, round * 0.97, round * 0.97, co.body);
    c.restore();
    if (!lite && !beyond && f > 0.3) {
      // A pale underside, and fluff in tufts along it.
      c.strokeStyle = celShade(co.body, 0.13);
      c.lineWidth = 0.45;
      c.beginPath();
      for (const [i, d] of TUFTS) {
        const x = ribX[i]!;
        const y = ribY[i]! + d;
        c.moveTo(x + 0.9 * f, y - 0.5);
        c.quadraticCurveTo(x, y + 0.4, x - 1 * f, y + 0.1);
      }
      c.stroke();
    }
    if (!beyond) soft(c, co.belly, PEAR, chestX + 1.1 * f, chestY + 1, 2.4, 2.7);
    if (beyond) fan();
    flipper(true);
    if (slide > 0.05 && !lite && p.t) {
      // A spray of snow thrown up by its chest.
      for (let i = 0; i < 6; i++) {
        const k = (p.t / 360 + i / 6) % 1;
        oval(
          c,
          chestX + (1 - k * 11) * f + (i % 2 ? 1 : -1) * k * 3 * (1 - f),
          -0.5 - Math.sin(k * Math.PI) * (1.6 + (i % 3)),
          0.75 * (1 - k * 0.5),
          0.6 * (1 - k * 0.5),
          `rgba(226,238,248,${0.95 * slide * (1 - k)})`,
        );
      }
    }
    if (!beyond) sealHead(c, p, co, chestX, chestY, sit, slide);
    const { hx, hy, rot } = mount;
    setMount(hx, hy, 4.1, rot, lerp(chestX, hx, 0.5), lerp(chestY, hy, 0.5) + 1.2, 3.3, 0.35 * f);
    setBack(lerp(chestX, tailX, 0.36), Math.min(ribY[3]!, -3) - 2.2, 3.1, -0.14 * f);
    return headMount(hx, hy, Math.cos(rot), Math.sin(rot));
  },
};
const TUFTS = [
  [2, -1.2],
  [3, 0.8],
  [4, -0.9],
  [5, 0.5],
] as const;
function sealHead(c: Ctx, p: PetPose, co: Coat, x: number, y: number, sit: number, slide: number) {
  const { f, e } = p;
  const hx = x + (1.9 + p.look * 0.4 + p.sniff * 0.8 + slide * 1.1 - p.nap * 0.4) * f;
  const hy = Math.min(
    -3.4,
    y -
      3.5 -
      sit * 0.8 +
      p.sniff * 2.4 +
      p.nap * 3.2 +
      p.lie * 1 +
      slide * 1.4 -
      p.pat * 0.4 -
      p.bounce * 0.2 +
      Math.max(0, e) * 0.6,
  );
  const rot = (p.sniff * 0.24 - p.look * 0.16 - p.yawn * 0.24 - p.pat * 0.14 + p.nap * 0.12 - slide * 0.1) * f;
  c.save();
  c.translate(hx, hy);
  c.rotate(rot);
  turnHead(p, HEADS["seal-pup"]);
  tableHead(c, HEADS["seal-pup"], p, co, 4.4);
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
  mount.rot = rot;
}

// ---------------------------------------------------------------------------------------------
// Beaver

const PADDLE = [-0.16, -0.5, -0.7, -0.96, -1.06, -0.3, -1.06, 0.3, -0.7, 0.96, -0.16, 0.5, 0.1, 0] as const;
const beaver = four({
  face: HEADS.beaver,
  len: 5,
  rh: 3.9,
  rs: 3.2,
  leg: 1.9,
  foot: "hand",
  tuck: 0,
  lw: 1.7,
  hr: 4,
  hx: 1.9,
  hy: -3.2,
  chest: 1.14,
  ear: "tiny",
  tail: "none",
  paw: "accent",
  hands: true,
  hide(c, co, _hx, _hy, sx, sy, f) {
    if (J.e > -0.3) oval(c, sx + 1.4 * f, sy + 1.6, 2.2, 3, co.belly);
  },
  under(c, p, co, hx, hy) {
    if (p.e >= -0.2) paddle(c, p, co, hx, hy);
  },
  over(c, p, co, m) {
    if (p.e < -0.2) paddle(c, p, co, J.hx, J.hy);
    if (!headSeen()) return;
    onSkull(c, m, (r) => {
      // Teeth of iron, and orange with it.
      const x = r * atHead(1.1);
      const open = p.yawn * 0.5;
      c.fillStyle = "#8a4a22";
      c.beginPath();
      c.roundRect(x - r * 0.17, r * 0.42, r * 0.34, r * (0.34 + open), r * 0.05);
      c.fill();
      c.fillStyle = "#ffa938";
      c.beginPath();
      c.roundRect(x - r * 0.155, r * 0.4, r * 0.145, r * 0.31, r * 0.04);
      c.roundRect(x + r * 0.01, r * 0.4, r * 0.145, r * 0.31, r * 0.04);
      c.fill();
      if (p.groom < 0.25) return;
      // Down a stick from one end to the other, chips flying.
      const run = p.t ? Math.sin(p.t / 420) * 1.6 : 0;
      const nib = p.t ? Math.sin(p.t / 55) * 0.18 : 0;
      c.save();
      c.translate(x + run * 0.6, r * 0.84 + nib);
      c.rotate(-0.16);
      soft(c, "#8f6238", LOG, 0.1, 0.2, 5, 0.95);
      soft(c, "#b98450", LOG, 0, 0, 4.9, 0.72);
      oval(c, -run * 0.6, -0.3, 1.1, 0.5, "#f0d6a4");
      for (const s of SIDES) oval(c, s * 2.6, 0.5, 0.8, 0.7, co.accent);
      c.restore();
      if (!p.t || lite) return;
      for (let i = 0; i < 3; i++) {
        const k = (p.t / 380 + i / 3) % 1;
        oval(c, x + (i - 1) * 2.6 * k, r * 0.9 + k * 3 - Math.sin(k * 3) * 1.4, 0.42, 0.24, "#f0d6a4", k * 6);
      }
    });
  },
});
const LOG = [-1, -0.7, 1, -0.7, 1.06, 0.7, -1.06, 0.7] as const;
/** The tail: a leather paddle, flat on the floor; glad or startled it slaps it down. */
function paddle(c: Ctx, p: PetPose, co: Coat, hx: number, hy: number) {
  const { f, e } = p;
  const slap = p.t && p.walk < 0.1 ? clamp01((p.wag - 0.6) * 4) * (1 - p.nap) : 0;
  const up =
    slap * Math.max(0, Math.sin(p.t / 150)) ** 0.7 * 0.62 +
    p.hop * 0.4 +
    p.walk * 0.1 * (1 + Math.sin(p.phase * 2)) +
    p.stretch * 0.4;
  const x = hx - 2.7 * f;
  const y = lerp(hy + 1.6, -1.4, 0.7) - (e > 0 ? e * 3 : -1 * -e * 0.6);
  c.save();
  c.translate(x, y);
  c.rotate(lerp(0, up - 0.06, f));
  // From the side a broad leaf laid a little toward us; end on, its breadth.
  const long = lerp(3.4, 7.2, f);
  const wide = lerp(3.4, 2.1, f);
  if (f < 0.5) c.rotate((e > 0 ? 1 : -1) * (Math.PI / 2) * (1 - f * 2));
  if (!lite) soft(c, celShade(co.accent, 0.28), PADDLE, 0, 0.5, long, wide);
  soft(c, co.accent, PADDLE, 0, 0, long, wide * 0.95);
  if (!lite) {
    // Its scales, in a lattice.
    c.save();
    c.beginPath();
    c.ellipse(-long * 0.56, 0, long * 0.42, wide * 0.72, 0, 0, TAU);
    c.clip();
    c.strokeStyle = lighten(co.accent, 0.22);
    c.lineWidth = 0.35;
    c.beginPath();
    for (let i = -2; i < 7; i++) {
      const q = -long + i * 1.35;
      c.moveTo(q, -wide);
      c.lineTo(q + wide * 1.5, wide);
      c.moveTo(q, wide);
      c.lineTo(q + wide * 1.5, -wide);
    }
    c.stroke();
    c.restore();
  }
  c.restore();
}

// ---------------------------------------------------------------------------------------------
// Platypus

const BILL_TOP = [-0.5, -0.5, 0.2, -0.66, 0.86, -0.5, 1.1, 0.1, 0.8, 0.5, -0.1, 0.44, -0.6, 0.3] as const;
const platypus = four({
  face: HEADS.platypus,
  len: 6.6,
  rh: 2.9,
  rs: 2.7,
  leg: 1.5,
  foot: "hand",
  tuck: 0,
  lw: 1.6,
  hr: 3.7,
  hx: 2.3,
  hy: -2.2,
  chest: 0.92,
  ear: "none",
  tail: { len: 6.6, up: 0.12, on: 0.12, w0: 3, w1: 5, beat: 560, plump: true, round: true, tone: "dark" },
  paw: "accent",
  hide(c, co, _hx, _hy, sx, sy, f) {
    if (J.e > -0.3) oval(c, sx + 1.4 * f, sy + 1.5, 2, 1.8, co.belly);
  },
  over(c, p, co, m) {
    if (headSeen()) onSkull(c, m, (r) => bill(c, p, co, r));
    if (!p.t || lite) return;
    // It grooms in a froth of bubbles, and shakes out drops of water.
    if (p.groom > 0.2)
      for (let i = 0; i < 4; i++) {
        const k = (p.t / 1_300 + i / 4) % 1;
        c.strokeStyle = `rgba(120,190,226,${p.groom * (1 - k)})`;
        c.lineWidth = 0.45;
        c.beginPath();
        c.arc(m.hx + (4 + Math.sin(k * 8 + i) * 0.8) * p.f + i * 0.5, m.hy - k * 6, 0.6 + k * 0.7, 0, TAU);
        c.stroke();
      }
    if (p.shake > 0.2)
      for (let i = 0; i < 7; i++) {
        const k = (p.t / 420 + i / 7) % 1;
        const a = Math.PI + (i / 6) * Math.PI;
        oval(
          c,
          m.bx + Math.cos(a) * (3 + k * 6),
          m.by + 1 + Math.sin(a) * (2 + k * 4) + k * k * 5,
          0.42,
          0.62,
          `rgba(110,184,226,${p.shake * (1 - k)})`,
        );
      }
  },
});
/** The bill: broad, soft and flat, a shield where it meets the fur, two nostrils near its end. */
function bill(c: Ctx, p: PetPose, co: Coat, r: number) {
  const s = Math.abs(headSide());
  const way = Math.sign(headSide()) || 1;
  const x = atHead(1.16) * r;
  // Side on we see its length, from the front its breadth.
  const w = r * lerp(0.76, 0.72, s);
  const h = r * lerp(0.4, 0.34, s);
  const y = r * 0.3;
  const open = p.yawn * 0.9 + p.groom * 0.2 * (p.t ? Math.abs(Math.sin(p.t / 85)) : 0);
  const low = celShade(co.accent, 0.26);
  oval(c, x - 0.04 * r * way * s, y + h * 0.5 + open * r * 0.3, w * 0.9, h * 0.62, low, way * s * open * 0.4);
  oval(c, atHead(0.8) * r, y - h * 0.24, r * lerp(0.58, 0.32, s), h * 1.05, celShade(co.accent, 0.1));
  soft(c, co.accent, lerp(0, 1, s) > 0.4 ? BILL_TOP : ROUND, x, y, w * way, h * 1.25);
  if (lite) return;
  oval(c, x + w * 0.1 * way * s - w * 0.2, y - h * 0.34, w * 0.46, h * 0.2, lighten(co.accent, 0.3), -0.1 * way);
  for (const e of SIDES) {
    if (s > 0.4 && e > 0) continue;
    oval(
      c,
      x + (s > 0.4 ? w * 0.56 * way : e * w * 0.24),
      y - h * 0.16,
      r * 0.055,
      r * 0.045,
      celShade(co.accent, 0.5),
    );
  }
  // The smile along it.
  arc3(
    c,
    celShade(co.accent, 0.42),
    0.34,
    x - w * 0.72 * (s > 0.4 ? way : 1),
    y + h * 0.2,
    x,
    y + h * 0.86,
    x + w * 0.86 * (s > 0.4 ? way : 1),
    y + h * 0.3,
  );
}
const ROUND = [-0.8, -0.5, 0, -0.62, 0.8, -0.5, 1.04, 0.1, 0.72, 0.56, 0, 0.62, -0.72, 0.56, -1.04, 0.1] as const;

// ---------------------------------------------------------------------------------------------
// Puffin

const AUK: Wing = {
  arm: 1.9,
  fore: 2.9,
  hand: 1.7,
  prim: [6, 5.6, 0.95],
  sec: [5, 4.2, 1],
  slots: 0.3,
  thick: 1.3,
  rest: -1.2,
  high: 0.16,
};
const puffin: PetArt = {
  width: 5,
  lift: (p) => p.air * 7,
  draw(c, p, co) {
    const { f, e } = p;
    const fly = p.air;
    const low = Math.max(p.sit * 0.35, p.lie * 0.7, p.nap);
    // Small wings for its weight: in the air they never stop.
    const whirr = p.flap * 1.7;
    const y = -6 - fly * (7 + Math.cos(whirr + 0.5) * 0.4) + low * 1.1 - spring2(p) * 0.8 * (1 - fly);
    if (fly < 0.6) birdFeet(c, p, co.accent, 1.75, y + 3.6, true);
    c.save();
    c.translate(0, y);
    c.rotate((waddle(p) * 0.2 * (1 - fly) + (fly * 0.9 + p.tip * 0.18 + p.drag * 0.08) * f) * (e < -0.3 ? 0.6 : 1));
    const beyond = e < -0.3;
    // A stub of a tail.
    poly(
      c,
      co.dark,
      -1.6 * f - 1.3 * (1 - f),
      3.2,
      -5.2 * f - 0.8 * (1 - f),
      5.6,
      -3.4 * f + 0.8 * (1 - f),
      6.4,
      0.6 * f + 1.3 * (1 - f),
      4.6,
    );
    if (fly > 0.35)
      for (const s of SIDES) clawOf(c, co.accent, -1.8 * f + s * 1.6 * lerp(1, 0.4, f), 5.6, 1.6, f, 1.2, true);
    if (f < 0.75 || fly > 0.2) aukWing(c, p, co, 1, fly, whirr);
    if (beyond) puffinHead(c, p, co);
    const tall = 5.4 + p.breath * 0.1;
    if (!lite) soft(c, celShade(co.body, 0.22), PEAR, 0, 0, 4.2, tall);
    soft(c, co.body, PEAR, -0.3, -0.4, 3.95, tall * 0.94);
    if (!beyond) {
      if (!lite) soft(c, celShade(co.belly, 0.12), PEAR, 1.05 * f, 1, 3.1, 4.1);
      soft(c, co.belly, PEAR, 0.9 * f, 0.7, 3, 4);
    }
    aukWing(c, p, co, -1, fly, whirr);
    if (!beyond) puffinHead(c, p, co);
    c.restore();
    const lean = fly * 0.9 * f;
    const x = mount.hx * Math.cos(lean) - mount.hy * Math.sin(lean);
    const top = y + mount.hy * Math.cos(lean) + mount.hx * Math.sin(lean);
    const rot = mount.rot + lean;
    setMount(x, top, 3.8, rot, x * 0.6, top + 4, 3, 0.1 * f);
    setBack(-2 * f, y - 1.2, 3.1, -0.8 * f);
    return headMount(x, top, Math.cos(rot), Math.sin(rot));
  },
};
function aukWing(c: Ctx, p: PetPose, co: Coat, s: -1 | 1, fly: number, whirr: number) {
  const { f } = p;
  const joy = p.t && p.walk < 0.1 ? clamp01((p.wag - 0.65) * 3) * (0.5 + 0.5 * Math.sin(p.t / 60)) : 0;
  const open = Math.max(fly, p.stretch * 0.85, p.shake * 0.5, p.hop * 0.9, joy * 0.5, p.walk * p.run * 0.4);
  const show = s < 0 ? 1 : Math.max(1 - f, open);
  if (show < 0.06) return;
  const tone = s > 0 && !lite ? celShade(co.dark, 0.2) : co.dark;
  perchedWing(c, s, f, open, s < 0 ? lerp(-3.4, -1.1, f) : lerp(3.4, 0.4, f), -2.9, 1.08, () =>
    feathered(
      c,
      AUK,
      beating(open, whirr, fly),
      tone,
      lighten(tone, 0.08),
      lighten(tone, 0.16),
      lighten(co.body, 0.06),
    ),
  );
}
function puffinHead(c: Ctx, p: PetPose, co: Coat) {
  const { f, e } = p;
  const bob = Math.cos(p.phase * 2) * 0.4 * p.walk * (1 - p.air);
  const hx = (1.1 + bob + p.look * 0.4 + p.sniff * 0.8 - p.groom * 1.6) * f;
  const hy = -5.2 + p.sniff * 2 + p.groom * 1.4 + p.nap * 1.5 - p.pat * 0.4 + e * 0.5;
  // Pleased, it rattles its head from side to side.
  const rattle = p.t && p.wag > 0.75 && p.walk < 0.1 ? Math.sin(p.t / 70) * 0.09 : 0;
  const rot = (p.sniff * 0.4 + p.groom * 0.6 - p.look * 0.16 - p.air * 0.74 + p.nap * 0.3 - p.yawn * 0.2) * f + rattle;
  c.save();
  c.translate(hx, hy);
  c.rotate(rot);
  turnHead(p, HEADS.puffin);
  tableHead(c, HEADS.puffin, p, co, 4.1);
  if (headSeen()) {
    parrotBill(c, p, co, 4.1);
  }
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
  mount.rot = rot;
}
/** The bill it is known by: as deep as its face, slate at the root, a yellow seam, orange to the tip; in its beak, fish. */
function parrotBill(c: Ctx, p: PetPose, co: Coat, r: number) {
  const s = headSide();
  const x0 = atHead(0.78) * r;
  const long = atHead(1.8) * r - x0;
  const w = r * 0.4 * (1 - Math.abs(s));
  const up = -r * 0.44;
  const down = r * 0.62;
  const gape = p.yawn * 1.3 + (p.t && p.wag > 0.8 && p.walk < 0.1 ? Math.max(0, Math.sin(p.t / 120)) * 0.4 : 0);
  // Its cross section at `k` of its length: a triangle with a bowed ridge, or from the front a shield.
  const shell = (k0: number, k1: number, fill: string) => {
    const at = (k: number, top: boolean) => lerp(top ? up : down, r * 0.26, k ** (top ? 1.7 : 1.3));
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(x0 + long * k0 - w * (1 - k0), at(k0, true));
    c.quadraticCurveTo(
      x0 + long * ((k0 + k1) / 2),
      at((k0 + k1) / 2, true) - 0.3 - w * 0.3,
      x0 + long * k1 + w * (1 - k1),
      at(k1, true),
    );
    c.lineTo(x0 + long * k1 + w * (1 - k1), at(k1, false));
    c.quadraticCurveTo(
      x0 + long * ((k0 + k1) / 2),
      at((k0 + k1) / 2, false) + 0.2 + w * 0.3,
      x0 + long * k0 - w * (1 - k0),
      at(k0, false),
    );
    c.closePath();
    c.fill();
  };
  if (gape > 0.1)
    oval(c, x0 + long * 0.4, r * 0.4 + gape * 0.7, Math.abs(long) * 0.4 + w, 0.9, celShade(co.accent, 0.24));
  if (Math.abs(s) < 0.45) {
    // From the front: a narrow wedge, its colours in bands down it.
    const k = 1 - Math.abs(s) * 0.6;
    soft(c, "#5f6a80", WEDGE, x0 + long * 0.1, r * 0.1, r * 0.42 * k + 0.4, r * 0.52);
    soft(c, "#ffd45e", WEDGE, x0 + long * 0.4, r * 0.13, r * 0.33 * k + 0.3, r * 0.46);
    soft(c, co.accent, WEDGE, x0 + long * 0.6, r * 0.16, r * 0.27 * k + 0.3, r * 0.42);
    if (!lite)
      stroke(c, celShade(co.accent, 0.3), 0.3, x0 + long * 0.6 - 0.8, r * 0.28, x0 + long * 0.7 + 0.8, r * 0.28);
  } else {
    shell(0, 0.98, co.accent);
    shell(0, 0.34, "#5f6a80");
    shell(0.32, 0.46, "#ffd45e");
    if (!lite) {
      // Two grooves, and the line it opens along.
      for (const k of [0.62, 0.76])
        arc3(
          c,
          celShade(co.accent, 0.24),
          0.32,
          x0 + long * k,
          lerp(up, r * 0.26, k ** 1.7) + 0.2,
          x0 + long * (k + 0.05),
          r * 0.2,
          x0 + long * k,
          lerp(down, r * 0.26, k ** 1.3) - 0.2,
        );
      stroke(c, celShade(co.accent, 0.4), 0.28, x0 + long * 0.04, r * 0.24, x0 + long * 0.92, r * 0.27);
      oval(c, x0 + long * 0.05, r * 0.32, 0.55, 0.75, "#ffb02e");
    }
  }
  // Come back from fishing: three silver fish crosswise.
  const fish = p.t ? smoothstep(p.groom * 3 - 0.6) : 0;
  if (fish > 0.02) {
    c.globalAlpha *= fish;
    for (let i = 0; i < 3; i++) {
      const x = x0 + long * (0.4 + i * 0.2) - (1 - Math.abs(s)) * (1 - i) * 1.3;
      const y = r * 0.42;
      const flop = Math.sin(p.t / 120 + i) * 0.12;
      c.save();
      c.translate(x, y);
      c.rotate(flop + (i - 1) * 0.1);
      soft(c, i % 2 ? "#a9bccd" : "#c6d5e2", MINNOW, 0, 0, 0.75, 2.5);
      if (!lite) oval(c, 0, 1.6, 0.18, 0.18, "#2b2932");
      c.restore();
    }
    c.globalAlpha /= fish;
  }
}
const WEDGE = [-0.9, -0.6, 0, -1.06, 0.9, -0.6, 0.86, 0.4, 0.3, 1.1, -0.3, 1.1, -0.86, 0.4] as const;
const MINNOW = [-0.8, -1.1, 0, -0.7, 0.8, -1.1, 0.4, -0.5, 0.9, 0.4, 0, 1.1, -0.9, 0.4, -0.4, -0.5] as const;

// ---------------------------------------------------------------------------------------------
// Pangolin

/** One scale, its point back and down. */
function scale(c: Ctx, x: number, y: number, s: number, a: number) {
  const cs = Math.cos(a) * s;
  const sn = Math.sin(a) * s;
  // Root at (x, y), reaching out along `a`, broad, with a blunt point.
  c.moveTo(x - sn * 0.86, y + cs * 0.86);
  c.quadraticCurveTo(x + cs * 0.9 - sn * 0.96, y + sn * 0.9 + cs * 0.96, x + cs * 1.55, y + sn * 1.55);
  c.quadraticCurveTo(x + cs * 0.9 + sn * 0.96, y + sn * 0.9 - cs * 0.96, x + sn * 0.86, y - cs * 0.86);
  c.closePath();
}
const TAIL_N = 9;
/** How far its tail is drawn in as it curls up. */
let wrap = 0;
const LONG = (k: number): number => lerp(2.5, 0.7, k ** 1.2);
const pangolinRow = four({
  face: HEADS.pangolin,
  marked: true,
  len: 6.2,
  rh: 3.4,
  rs: 2.9,
  leg: 2,
  foot: "claws",
  skin: "bare",
  tuck: -0.02,
  lw: 1.8,
  hr: 3.4,
  hx: 2.9,
  hy: -1.4,
  chest: 0.94,
  neck: [2.6, 2],
  ear: "none",
  tail: "none",
  legs: "belly",
  paw: "belly",
  socks: true,
  nape(c, _p, co) {
    // The last plates, over its nape.
    for (const pass of lite ? ONLY : BOTH) {
      c.fillStyle = pass === 0 ? co.dark : co.body;
      c.beginPath();
      for (const [k, u] of NAPE)
        scale(
          c,
          lerp(J.sx, J.x, k) - (pass ? 0 : 0.28),
          lerp(J.sy, J.y, k) + u + (pass ? 0 : 0.3),
          1.05,
          Math.PI - 0.2,
        );
      c.fill();
    }
  },
  hide(c, co, hx, hy, sx, sy, f) {
    // Rows of plates from its shoulders back, each over the next, their edges catching the light.
    const n = lite ? 5 : 7;
    for (let col = 0; col < n; col++) {
      const k = 1.34 - (col / (n - 1)) * 1.86;
      for (const pass of lite ? ONLY : BOTH) {
        c.fillStyle = pass === 0 ? co.dark : (col & 1) === 0 ? co.body : lighten(co.body, 0.1);
        c.beginPath();
        for (let row = 0; row < 4; row++) {
          const x = lerp(hx, sx, k) + (pass === 0 ? -0.28 * f : 0);
          const u = -3.5 + row * 1.9 + (col & 1) * 0.95;
          if (u > 2.6) continue;
          const y = lerp(hy, sy, k) + u + (pass === 0 ? 0.3 : 0);
          scale(c, x, y, 1.12, Math.PI - 0.24 - u * 0.05);
        }
        c.fill();
      }
    }
  },
  under(c, p, co, hx, hy) {
    if (p.e >= -0.2) mail(c, p, co, hx, hy);
  },
  over(c, p, co) {
    if (p.e < -0.2) mail(c, p, co, J.hx, J.hy);
  },
});
const NAPE = [
  [0.5, -1.7],
  [0.3, -0.1],
  [0.5, 1.3],
  [0, 0.9],
  [0.05, -1.6],
] as const;
const ONLY = [1] as const;
const BOTH = [0, 1] as const;
/** The tail: as broad as its body where it starts, plated to the tip. */
function mail(c: Ctx, p: PetPose, co: Coat, hx: number, hy: number) {
  const { f, e } = p;
  const x0 = hx - 1.4 * f;
  for (let i = 0; i < TAIL_N; i++) {
    const k = i / (TAIL_N - 1);
    const sway = p.t ? Math.sin(p.t / 620 - k * 2.6) * (0.5 + p.wag * 0.7) * (1 - p.nap) : 0;
    const l = 10.6 * k * (1 - wrap * 0.72);
    ribX[i] = x0 - l * f + sway * k * 2 * (1 - f);
    const rest = lerp(hy + 0.3, -LONG(k) * 0.9 - 0.2, smoothstep(k * 1.8));
    ribY[i] = Math.min(
      -0.8,
      rest -
        l * e * DEEP * 0.8 +
        sway * k * 0.5 * f -
        p.walk * k * (0.8 + Math.sin(p.phase * 2 - k * 2) * 0.4) -
        p.bounce * 0.3 * k,
    );
  }
  ribbon(c, lite ? co.body : celShade(co.dark, 0.14), TAIL_N, LONG, 0, 1, lite ? 0 : 0.4);
  for (let i = TAIL_N - 1; i > 0; i--) {
    const x = ribX[i - 1]!;
    const y = ribY[i - 1]!;
    const a = Math.atan2(ribY[i]! - y, ribX[i]! - x);
    const w = LONG((i - 1) / (TAIL_N - 1));
    for (const pass of lite ? ONLY : BOTH) {
      c.fillStyle = pass === 0 ? co.dark : (i & 1) === 0 ? co.body : lighten(co.body, 0.1);
      c.beginPath();
      for (const s of i & 1 ? THREE : TWO) {
        const nx = -Math.sin(a) * s * w;
        const ny = Math.cos(a) * s * w;
        scale(c, x + nx + (pass === 0 ? Math.cos(a) * 0.28 : 0), y + ny + (pass === 0 ? 0.25 : 0), w * 0.5, a);
      }
      c.fill();
    }
  }
}
const TWO = [-0.46, 0.46] as const;
const THREE = [-0.74, 0, 0.74] as const;

const tucked = {} as PetPose;
const pangolin: PetArt = {
  width: 6.8,
  back: 3,
  draw(c, p, co) {
    // Asleep, startled, sorry for its owner, or hopping for joy, it is a ball: head in, tail wrapped over it.
    const curl = clamp01(Math.max(smoothstep((p.nap - 0.04) / 0.92), p.shake * 1.5, p.hop * 1.7));
    if (curl < 0.02) return pangolinRow.draw(c, p, co);
    let m = mount;
    if (curl < 0.62) {
      // On the way in: nose down to its belly, its tail under it, all of it drawn together.
      const k = clamp01(curl / 0.62);
      Object.assign(tucked, p);
      tucked.nap = 0;
      tucked.sniff = Math.max(p.sniff, k);
      tucked.sit = Math.max(p.sit, k * 0.7) * (1 - p.lie);
      wrap = k;
      const wide = 1 - k * 0.3;
      c.save();
      c.scale(wide, 1 + k * 0.08);
      m = pangolinRow.draw(c, tucked, co);
      c.restore();
      wrap = 0;
      m.hx *= wide;
      m.nx *= wide;
      m.bx *= wide;
      m.ex *= wide;
    }
    const r = 5.6 * lerp(0.84, 1, smoothstep((curl - 0.4) / 0.6)) * (1 + p.breath * 0.012);
    const roll = p.hop > 0 ? p.t / 95 : p.shake > 0 ? Math.sin(p.t / 130) * 0.5 * p.shake : 0;
    const y = -r * 0.98;
    const seen = smoothstep((curl - 0.4) / 0.2);
    if (seen > 0) {
      const a = c.globalAlpha;
      c.globalAlpha = a * seen;
      ball(c, co, y, r, roll, p);
      c.globalAlpha = a;
    }
    // What it wears stays on the outside; its place has gone over to the ball's by the time only that is drawn.
    const k = clamp01(curl / 0.62);
    if (k === 1) {
      m.hx = m.hy = m.nx = m.ny = m.bx = m.by = m.ex = m.ey = 0;
      m.eg = 0;
      m.er = 1.2;
      m.side = true;
      m.front = false;
      m.f = p.f;
    }
    m.hx = lerp(m.hx, 2.6 * p.f, k);
    m.hy = lerp(m.hy, y - 1.2, k);
    m.hr = 3.4;
    m.rot *= 1 - k;
    m.nx = lerp(m.nx, 2.4 * p.f, k);
    m.ny = lerp(m.ny, y + 1.6, k);
    m.nr = 2.6;
    m.nrot *= 1 - k;
    m.bx = lerp(m.bx, -1.6 * p.f, k);
    m.by = lerp(m.by, y - 3.6, k);
    m.br = 3;
    m.brot *= 1 - k;
    m.ex = lerp(m.ex, m.hx, k);
    m.ey = lerp(m.ey, m.hy + 0.6, k);
    m.front = m.front && curl < 0.4;
    return m;
  },
};
/** Curled up: rows of plates over its round back, and the broad tail wrapped across the front to its nose. */
function ball(c: Ctx, co: Coat, y: number, r: number, roll: number, p: PetPose) {
  c.save();
  c.translate(0, y);
  c.rotate(roll * lerp(0.4, 1, p.f));
  const s = r / 5.6;
  c.scale(s, s);
  oval(c, 0, 0, 5.5, 5.5, lite ? co.body : celShade(co.dark, 0.1));
  // The back: each plate lies along the curl, over the one behind it.
  for (let ring = 0; ring < 2; ring++) {
    const n = ring === 0 ? 12 : 9;
    for (const pass of lite ? ONLY : BOTH) {
      c.fillStyle = pass === 0 ? co.dark : ring === 1 ? lighten(co.body, 0.1) : co.body;
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const a = ((i + ring * 0.5) / n) * TAU;
        const at = ring === 0 ? 4.5 : 2.9;
        scale(c, Math.cos(a) * at + (pass ? 0 : 0.1), Math.sin(a) * at + (pass ? 0 : 0.3), 1.5 - ring * 0.12, a + 1.7);
      }
      c.fill();
    }
  }
  // Its face tucked in, asleep or eyes tight shut, the nose on its paws.
  const f = lerp(0.3, 1, p.f);
  oval(c, 1.5 * f, -0.3, 2.5, 2.1, celShade(co.belly, 0.2));
  oval(c, 1.4 * f, -0.5, 2.35, 1.95, co.belly);
  soft(c, co.belly, SNOUT, 2.4 * f, 0.5, lerp(1.5, 2.2, p.f), 1.15);
  oval(c, lerp(2.4, 4.2, p.f) * f, 0.85, 0.5, 0.42, "#5a3f3c");
  arc3(c, "#241f26", 0.45, 0.7 * f, -0.6, 1.4 * f, 0.15, 2.1 * f, -0.6);
  if (!lite) oval(c, 0.6 * f, 0.5, 0.75, 0.42, "rgba(255,96,120,0.32)");
  // The tail comes round from behind and under its chin.
  for (let i = 0; i < TAIL_N; i++) {
    const k = i / (TAIL_N - 1);
    const a = lerp(3, 0.72, k);
    const at = lerp(3.9, 4, k);
    ribX[i] = Math.cos(a) * at * lerp(0.8, 1, f);
    ribY[i] = Math.sin(a) * at * 0.84 + 0.5;
  }
  if (!lite) ribbon(c, celShade(co.dark, 0.2), TAIL_N, WRAP, 0, 1, 0.45);
  ribbon(c, co.body, TAIL_N, WRAP);
  for (let i = 0; i < TAIL_N - 1; i++) {
    const a = Math.atan2(ribY[i + 1]! - ribY[i]!, ribX[i + 1]! - ribX[i]!);
    const w = WRAP(i / (TAIL_N - 1));
    for (const pass of lite ? ONLY : BOTH) {
      c.fillStyle = pass === 0 ? co.dark : i & 1 ? lighten(co.body, 0.16) : co.body;
      c.beginPath();
      for (const e of i & 1 ? MIDDLE : TWO)
        scale(
          c,
          ribX[i]! - Math.sin(a) * e * w + (pass ? 0 : 0.2),
          ribY[i]! + Math.cos(a) * e * w + (pass ? 0 : 0.2),
          w * 0.56,
          a,
        );
      c.fill();
    }
  }
  c.restore();
}
const WRAP = (k: number): number => lerp(1.8, 0.8, k);
const SNOUT = [-1, -0.7, 0.1, -0.72, 0.9, -0.3, 1, 0.5, 0.3, 0.8, -0.9, 0.8] as const;
const MIDDLE = [0] as const;

export const CUDDLY_PETS = {
  quokka,
  "seal-pup": sealPup,
  beaver,
  platypus: { ...platypus, back: 3 },
  puffin,
  pangolin,
} satisfies Record<string, PetArt>;
