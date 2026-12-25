import { onSkull } from "./figure-pets-animals";
import type { Coat } from "./figure-pets-coats";
import {
  arc3,
  celShade,
  four,
  headMount,
  J,
  lighten,
  lite,
  mount,
  oval,
  type PetArt,
  type PetPose,
  poly,
  setBack,
  setEyes,
  setMount,
  SIDES,
  spring2,
  stroke,
  tableHead,
  TAU,
  vol,
  waddle,
} from "./figure-pets-draw";
import { atHead, headSeen, headSide, turnHead } from "./figure-pets-heads";
import { horn } from "./figure-pets-farm";
import { curls, ruff } from "./figure-pets-home";
import { cheekOn, facesUs, INK, mouthOn, on, seen, turnFace } from "./figure-pets-kit";
import { LEGEND_HEADS as HEADS } from "./figure-pets-legend-heads";
import { star, turnOf } from "./figure-pets-legends";
import { footOf, locks, soft } from "./figure-pets-shapes";
import { onFlank, veined } from "./figure-pets-wings";
import { clamp, clamp01, lerp, smoothstep } from "./procedural";

/** Companions out of festivals, gardens, skies and toy boxes: no two built, or moving, alike. */

type Ctx = CanvasRenderingContext2D;

/** Two dots of eyes with a glint at `gap` either side of `x`, on a round face of radius `r`; soft arcs when shut. */
function dots(c: Ctx, p: PetPose, r: number, x: number, y: number, gap: number, size: number, ink = INK) {
  for (const s of SIDES) {
    const at = (x + s * gap) / r;
    const k = Math.min(1, seen(at));
    if (k < 0.2) continue;
    const ex = r * on(at);
    if (p.shut > 0.7) arc3(c, ink, size * 0.55, ex - size * k, y, ex, y + size * 0.8, ex + size * k, y);
    else {
      oval(c, ex, y, size * k, size * 1.2 * (1 - p.shut), ink);
      if (!lite) oval(c, ex + size * 0.3 * k, y - size * 0.45, size * 0.36 * k, size * 0.36, "#ffffff");
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Barongsai: two dancers under one coat, a head that is all eyes and mouth, and a drum only it can hear

/** The drum: dum, dum, da-da-dum. 0..1 as each beat lands. */
const BEATS = [0, 0.25, 0.5, 0.625, 0.75] as const;
function drum(p: PetPose): number {
  if (!p.t) return 0;
  const k = turnOf(p, 1_800);
  let hit = 0;
  for (const b of BEATS) if (k >= b) hit = Math.max(hit, 1 - (k - b) * 9);
  return Math.max(0, hit);
}
/** Fur trim along an edge of the costume: short soft locks, close together. */
function trim(
  c: Ctx,
  p: PetPose,
  fill: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  long: number,
  n: number,
) {
  locks(
    c,
    fill,
    x0,
    y0,
    x1,
    y1,
    long * (1 + drum(p) * 0.16),
    n,
    (p.drag * 0.7 - p.bounce * 0.16) * p.f + (p.t ? Math.sin(p.t / 300 + x0) * 0.1 : 0),
  );
}
/** A flame of the sort that is stitched on the cloth. */
const FIRE = [-0.6, 0.9, -1, 0.1, -0.5, -0.5, -0.1, -1.2, 0.3, -0.5, 0.9, -0.3, 0.7, 0.7, 0, 1] as const;

const barongsai = four({
  face: HEADS.barongsai,
  len: 9.6,
  rh: 3.4,
  rs: 3.8,
  leg: 3.7,
  lw: 2.7,
  tuck: -0.04,
  skin: "bare",
  marked: true,
  hr: 5.2,
  hx: 2.6,
  hy: -4.2,
  ear: "none",
  tail: "none",
  legs: "accent",
  paw: "dark",
  pronks: true,
  rears: true,
  hide(c, co, hx, hy, sx, sy, f) {
    // The cloth: rows of scales edged in gold, a band of flames below them, and folds that run along it.
    const run = J.wave;
    if (!lite) {
      c.strokeStyle = co.accent;
      c.lineWidth = 0.55;
      c.beginPath();
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 6; i++) {
          const k = (i + (row % 2) * 0.5) / 5.4;
          const x = lerp(hx - 2.6 * f, sx + 2 * f, k) + (1 - f) * (i - 2.5) * 1.5;
          const y = lerp(hy, sy, k) - 2.5 + row * 1.5 + Math.sin(run + k * 5) * 0.35;
          c.moveTo(x - 0.85, y);
          c.quadraticCurveTo(x, y + 1.7, x + 0.85, y);
        }
      c.stroke();
    }
    for (let i = 0; i < (lite ? 3 : 4); i++) {
      const k = i / 3;
      soft(
        c,
        i % 2 ? co.accent : co.belly,
        FIRE,
        lerp(hx - 1.4 * f, sx + 1 * f, k),
        lerp(hy, sy, k) + 2.3 + Math.sin(run + k * 5) * 0.3,
        1.15,
        1.25,
      );
    }
  },
  under(c, p, co, hx, hy) {
    J.wave = p.phase * p.walk - (p.t ? p.t / 700 : 0);
    if (p.e >= -0.2) lionTail(c, p, co, hx, hy);
  },
  nape(c, p, co) {
    // The hem swings over the dancers' knees: a fringe, and the fur of the coat above it.
    const x0 = J.hx - 3 * p.f - 3 * (1 - p.f);
    const x1 = J.sx + 2.8 * p.f + 3 * (1 - p.f);
    const w = Math.sin(J.wave) * 0.4;
    if (!lite) trim(c, p, co.accent, x0, J.hy + 1.9, x1, J.sy + 2.1, 2.1, 8);
    trim(c, p, co.belly, x0, J.hy + 1.5 + w, x1, J.sy + 1.7 - w, 1.7, lite ? 5 : 9);
    // A spine of tufts, and the collar where the cloth meets the head.
    if (!lite) trim(c, p, co.belly, J.hx - 1.8 * p.f, J.hy - 2.9, J.sx - 1 * p.f, J.sy - 3.3, -1.1, 6);
    const beat = drum(p) * (1 - p.nap);
    ruff(c, J.x - 1.2 * p.f, J.y + 0.7 - beat * 0.5, 5.2, 14, 1.06, 0.3 + beat * 0.07, co.belly);
    ruff(c, J.x - 1 * p.f, J.y + 0.5 - beat * 0.5, 5.2, 14, 0.99, 0.18, co.accent);
  },
  over(c, p, co, m) {
    if (p.e < -0.2) lionTail(c, p, co, J.hx, J.hy);
    if (!lite && Math.max(p.nap, p.lie) < 0.5)
      // The trousers: two rows of fur a leg, a striped cuff over the shoe.
      for (const i of [p.near, 2 + p.near, 1 - p.near]) {
        const x = lerp(p.feet[i * 3]!, i < 2 ? J.sx + 3 * p.f : J.hx, i < 2 ? J.rear : 0);
        const y = lerp(p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]!, i < 2 ? J.sy + 4.2 : 0, i < 2 ? J.rear : 0);
        if (p.sit > 0.6 && i > 1) continue;
        const shade = i === 1 - p.near;
        locks(
          c,
          shade ? celShade(co.belly, 0.16) : co.belly,
          x - 1.4,
          y - 2.7,
          x + 1.2,
          y - 2.7,
          1.1,
          3,
          p.drag * 0.3 * p.f,
        );
        stroke(c, shade ? celShade(co.body, 0.2) : co.body, 0.6, x - 0.8, y - 1.35, x + 0.7, y - 1.35);
      }
    onSkull(c, m, (r) => {
      const s = headSide();
      const flat = Math.abs(s);
      const beat = drum(p) * (1 - p.nap);
      // Ears on springs, furred round the edge.
      for (const e of SIDES) {
        if (headSeen() && e * s > 0.6) continue;
        c.save();
        c.translate(r * atHead(-0.16, e * 0.94), -r * 0.3);
        c.rotate(e * (0.86 + beat * 0.4) + (e < 0 ? p.ear * 0.5 : 0) - p.drag * 0.2);
        soft(c, co.belly, EAR, 0, 0, r * 0.32, r * 0.74);
        soft(c, co.body, EAR, 0, -r * 0.04, r * 0.23, r * 0.58);
        soft(c, co.accent, EAR, 0, -r * 0.08, r * 0.12, r * 0.36);
        c.restore();
      }
      // The horn: blunt, bent forward, ringed; behind the mirror it wears against bad luck.
      const x0 = r * atHead(0.16);
      horn(c, co.accent, x0, -r * 0.76, x0 - r * 0.2 * s, -r * 1.36, x0 + r * 0.3 * (s || 0.4), -r * 1.56, r * 0.19, 3);
      for (const e of SIDES) {
        // Pompoms on wires, nodding after the beat.
        const x = r * atHead(0.1, e * 0.56);
        const nod = beat * 0.7 + p.bounce * 0.3;
        stroke(c, co.dark, 0.35, x, -r * 0.7, x + e * r * 0.1, -r * 1.06);
        curls(c, x + e * r * 0.12 - p.drag * 0.4, -r * 1.12 - nod, r * 0.17, e < 0 ? co.accent : co.belly);
      }
      if (!headSeen()) return;
      const mx = r * atHead(0.76);
      const k = lerp(1, 0.66, flat);
      soft(c, co.accent, GEM, mx, -r * 0.56, r * 0.24 * k, r * 0.23);
      soft(c, "#dff4ff", GEM, mx, -r * 0.56, r * 0.15 * k, r * 0.15);
      if (!lite) stroke(c, "#ffffff", 0.4, mx - r * 0.06 * k, -r * 0.6, mx + r * 0.02 * k, -r * 0.66);
      // Lids of gold cloth over the big eyes, a fringe on them: they drop with the odd beat, and to sleep.
      for (const e of SIDES) {
        const a = (e * 27 * Math.PI) / 180;
        const ex = r * atHead(Math.cos(a) * 0.92, Math.sin(a) * 1.04);
        if (e * s > 0.8) continue;
        const w = r * 0.38 * lerp(1, e * s > 0 ? 0.5 : 0.92, flat);
        const drop = p.shut * r * 0.34;
        soft(c, co.accent, LID, ex, -r * 0.55 + drop * 0.7, w, r * 0.13 + drop * 0.9);
        trim(c, p, co.belly, ex - w * 1.1, -r * 0.58 + drop * 0.4, ex + w * 1.1, -r * 0.58 + drop * 0.4, -r * 0.26, 5);
      }
      // The mouth, as wide as its face: a furred upper lip, a jaw that drops and claps on the drum.
      const lively = Math.max(p.walk, smoothstep((p.wag - 0.5) / 0.2), p.sit * 0.5);
      const gape = Math.max(drum(p) * (0.3 + 0.6 * lively), p.yawn, p.groom * 0.5) * (1 - p.nap);
      const x = r * atHead(0.82);
      const w = r * lerp(0.94, 0.72, flat);
      const y = r * 0.3;
      const jaw = y + r * (0.3 + 0.52 * gape);
      if (gape > 0.05) {
        soft(c, "#6b1626", GEM, x, y + r * 0.34 * gape + r * 0.06, w * 0.96, r * (0.12 + 0.4 * gape));
        soft(c, "#ff8a9c", GEM, x + r * 0.05 * s, jaw - r * 0.12, w * 0.56, r * 0.17 * gape);
      }
      trim(c, p, co.belly, x - w * 0.92, jaw, x + w * 0.92, jaw, r * 0.42, 6);
      soft(c, celShade(co.body, 0.18), LIP, x, jaw - r * 0.02, w * 0.98, r * 0.19);
      soft(c, co.accent, LIP, x, jaw - r * 0.05, w * 0.74, r * 0.08);
      // The beard, long, off the chin.
      trim(c, p, co.dark, x - w * 0.3, jaw + r * 0.12, x + w * 0.3, jaw + r * 0.12, r * 0.62, 3);
      soft(c, co.body, LIP, x, y + r * 0.02, w * 1.04, r * 0.2);
      trim(c, p, co.belly, x - w * 1.02, y + r * 0.06, x + w * 1.02, y + r * 0.06, r * 0.17, 8);
      // Nose: a round of gold with two wide nostrils.
      soft(c, co.accent, NOSE, r * atHead(0.98), r * 0.1, r * 0.34 * k, r * 0.22);
      for (const e of SIDES)
        oval(c, r * atHead(0.98) + e * r * 0.13 * k, r * 0.14, r * 0.05, r * 0.045, celShade(co.accent, 0.5));
    });
  },
});
const EAR = [-0.7, 0.1, -1, -0.5, -0.3, -1.12, 0.4, -1.1, 1, -0.46, 0.7, 0.1] as const;
const GEM = [-1.05, 0, -0.75, -0.8, 0, -1.05, 0.75, -0.8, 1.05, 0, 0.75, 0.8, 0, 1.05, -0.75, 0.8] as const;
const LID = [-1.15, 0.6, -0.9, -0.5, 0, -1.2, 0.9, -0.5, 1.15, 0.6, 0, 0.9] as const;
const LIP = [-1.1, -0.2, -0.7, -0.95, 0, -0.7, 0.7, -0.95, 1.1, -0.2, 0.96, 0.8, 0, 1.05, -0.96, 0.8] as const;
const NOSE = [-1.1, 0.3, -0.76, -0.66, 0, -1.1, 0.76, -0.66, 1.1, 0.3, 0.5, 0.86, 0, 0.6, -0.5, 0.86] as const;

/** A short stiff tail with a pompom, flicking to the drum. */
function lionTail(c: Ctx, p: PetPose, co: Coat, hx: number, hy: number) {
  const beat = drum(p) * (1 - p.nap);
  const wag = p.t ? Math.sin(p.t / 150) * (0.4 + p.wag) : 0;
  const x = hx - (4.8 + p.drag) * p.f + wag * (1 - p.f);
  const y = hy - 2.6 - beat * 1.3 + p.nap * 3;
  arc3(c, co.body, 2.2, hx - 1.8 * p.f, hy - 0.4, hx - 3.6 * p.f, hy - 0.2, x, y);
  trim(c, p, co.accent, hx - 2.6 * p.f - 1, hy + 0.4, x + 0.4, y + 0.8, 1.4, 3);
  curls(c, x - 0.4 * p.f, y - 0.8, 1.55, co.belly);
}

// ---------------------------------------------------------------------------------------------
// Ondel-ondel: taller than anyone, painted face, a crown of paper stalks, swaying to its own weight

const STALKS = ["#ff5d6c", "#ffd23f", "#4fc3a1", "#5aa9f0", "#ff9a3d", "#e86ad0", "#ffd23f"] as const;
const ondelOndel: PetArt = {
  width: 5.6,
  draw(c, p, co) {
    const { f, e } = p;
    turnFace(p, 0.2);
    const low = Math.max(p.sit * 0.25, p.lie * 0.6, p.nap * 0.8);
    const dance = p.t ? Math.sin(p.t / 330) * smoothstep((p.wag - 0.6) / 0.2) * (1 - p.walk) * 0.13 : 0;
    const y = -3.2 - spring2(p) * 0.8 + low * 2;
    for (const i of [1 - p.near, p.near])
      footOf(c, "paw", p.feet[i * 3]!, p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]!, 2, f, "#3a3038");
    c.save();
    c.translate(0, y);
    // All its weight is up high: it rolls from side to side, and the arms swing out after.
    const roll = waddle(p) * 0.15 + dance + (p.t ? Math.sin(p.t / 1_100) * 0.02 : 0) + p.nap * 0.1 * f;
    c.rotate(roll + p.tip * 0.12 * f);
    const swing = p.drag * 0.4 + Math.abs(roll) * 2.2;
    const arm = (s: -1 | 1) => {
      const near = s < 0;
      const x = s * lerp(4.4, 2.6, f);
      c.save();
      c.translate(x, -9);
      c.rotate(-s * (0.24 + swing * 0.5 + p.hop * 0.8 + p.stretch * 0.9));
      const cloth = near ? co.body : celShade(co.body, 0.2);
      c.fillStyle = cloth;
      c.beginPath();
      c.moveTo(-1.1, 0);
      c.lineTo(1.1, 0);
      c.lineTo(1.5, 5.4);
      c.lineTo(-1.5, 5.4);
      c.fill();
      c.fillStyle = co.accent;
      c.fillRect(-1.55, 4.6, 3.1, 1);
      oval(c, 0, 6.3, 0.9, 0.9, "#f0c49a");
      c.restore();
    };
    arm(1);
    // A barrel of cloth down to its ankles: shirt above, batik below, a sash across.
    const w = 4.5;
    for (const [d, tone, tone2] of lite
      ? ([[0, co.body, co.dark]] as const)
      : ([
          [0, celShade(co.body, 0.24), celShade(co.dark, 0.24)],
          [-0.5, co.body, co.dark],
        ] as const)) {
      const k = d ? 0.92 : 1;
      c.fillStyle = tone;
      c.beginPath();
      c.moveTo(d - 2.8 * k, -10.6);
      c.quadraticCurveTo(d - w * k, -9.6, d - w * k, -4);
      c.lineTo(d + w * k, -4);
      c.quadraticCurveTo(d + w * k, -9.6, d + 2.8 * k, -10.6);
      c.fill();
      c.fillStyle = tone2;
      c.beginPath();
      c.moveTo(d - w * k, -4.2);
      c.lineTo(d + w * k, -4.2);
      c.quadraticCurveTo(d + 5.1 * k, 0, d + 4.7 * k, 2.4);
      c.quadraticCurveTo(d, 3.3, d - 4.7 * k, 2.4);
      c.quadraticCurveTo(d - 5.1 * k, 0, d - w * k, -4.2);
      c.fill();
    }
    if (!lite)
      for (let i = 0; i < 6; i++) {
        const x = -3.4 + (i % 3) * 3 + (i > 2 ? 1 : 0);
        star(c, x, -2 + (i > 2 ? 2.6 : 0), 0.85, co.belly);
      }
    if (e > -0.3) {
      poly(c, co.accent, -w * 0.8, -9.8, -w * 0.42, -10.3, w * 0.98, -4.9, w * 0.98, -3.9);
      c.fillStyle = co.accent;
      c.fillRect(-w, -4.6, w * 2, 1.1);
    }
    arm(-1);
    // The mask.
    const hy = -14 + p.nap * 1 + p.sniff * 0.6 - p.pat * 0.3;
    const hx = 0.4 * f;
    c.save();
    c.translate(hx, hy);
    c.rotate(-roll * 0.4 + (p.look * 0.1 + p.nap * 0.16) * f);
    for (let i = 0; i < 7; i++) {
      // Coconut flowers: paper stalks in every colour, trembling long after it stops.
      const a = (i / 6 - 0.5) * 2.3;
      const s = p.t
        ? Math.sin(p.t / 120 + i * 1.3) * (0.03 + 0.12 * (p.walk + p.hop + p.shake)) - p.drag * 0.16 * f
        : 0;
      const x1 = Math.sin(a + s) * 8.4;
      const y1 = -Math.cos(a + s) * 8.6;
      stroke(c, "#f4ead8", 0.4, Math.sin(a) * 3, -Math.cos(a) * 3, x1, y1);
      for (const k of lite ? [1] : [0.68, 0.86, 1])
        oval(c, x1 * k, y1 * k, 0.72, 0.72, STALKS[(i + (k === 0.86 ? 2 : 0)) % 7]!);
    }
    vol(c, 0, 0, 4.1, 4.3, co.belly);
    // A gold band, black hair under it.
    c.save();
    c.beginPath();
    c.ellipse(0, 0, 4.1, 4.3, 0, 0, TAU);
    c.clip();
    c.fillStyle = "#2e2830";
    c.fillRect(-5, -5, 10, 2.5);
    c.fillStyle = "#e9b13c";
    c.fillRect(-5, -2.9, 10, 1);
    c.restore();
    if (facesUs()) {
      dots(c, p, 4.1, 0.8, -0.3, 1.5, 0.78);
      for (const s of SIDES) {
        const at = (0.8 + s * 1.5) / 4.1;
        if (seen(at) > 0.25) arc3(c, INK, 0.42, 4.1 * on(at) - 0.9, -1.4, 4.1 * on(at), -2, 4.1 * on(at) + 0.9, -1.4);
        cheekOn(c, 0.8 + s * 2.5, 1.2, 0.8, 0.6, 4.1, "rgba(235,70,70,0.6)");
      }
      const x = 4.1 * on(0.2);
      oval(c, x, 0.8, 0.45, 0.6, celShade(co.belly, 0.2));
      // Red lips, always just smiling.
      c.fillStyle = "#d8342f";
      c.beginPath();
      c.moveTo(x - 1.3, 1.9);
      c.quadraticCurveTo(x, 2.1 + p.yawn, x + 1.3, 1.9);
      c.quadraticCurveTo(x, 3.4 + p.yawn * 1.2, x - 1.3, 1.9);
      c.fill();
    }
    c.restore();
    c.restore();
    const cs = Math.cos(roll);
    const sn = Math.sin(roll);
    const px = hx * cs - hy * sn;
    const py = y + hy * cs;
    setMount(px, py, 4, roll * 0.6, -10.2 * -sn, y - 10.2, 3, roll);
    setBack(-2.6 * f, y - 7.4, 3.6, -0.9 * f);
    return setEyes(px + 4.1 * on(0.2), py - 0.3, 1.5 * seen(0.2));
  },
};

// ---------------------------------------------------------------------------------------------
// Butterfly

const VEINS = [
  [-5.6, -5.6],
  [-6.1, -3.6],
  [-5, -1.2],
  [-4, 3.2],
  [-2.2, 4],
] as const;
const butterfly: PetArt = {
  width: 3.8,
  lift: (p) => 7 * p.air * (1 - p.ride) + 1,
  draw(c, p, co) {
    const { f, e } = p;
    turnHead(p, HEADS.butterfly);
    const up = p.air;
    // It flies in dips and starts: thrown up by each stroke, dropped between them.
    const flutter = p.t ? Math.sin(p.t / 210) * 1.3 + Math.sin(p.t / 137 + 1) * 0.8 : 0;
    const y = -4.4 - up * (6.6 + Math.sin(p.flap * 1.1) * 1.3 + flutter) - p.hop * 0.6 + p.nap * 0.8;
    // Both wings shut over its back, or open flat: at rest it does so slowly, now and then.
    const slow = p.t ? 0.5 + 0.5 * Math.sin(p.t / 900 + p.seed) : 0.75;
    const beat = 0.5 + 0.5 * Math.sin(p.flap * 1.1);
    const open = lerp(lerp(slow, 0.12, p.nap), beat, up) * (1 - p.stretch) + p.stretch;
    const tilt = (0.28 + up * 0.34 + p.tip * 0.3) * f;
    if (up < 0.5 && !lite)
      for (const x of [-0.6, 0.6, 1.7])
        stroke(c, co.dark, 0.35, x * f, y + 1, x * 1.3 * f + (1 - f) * x, y + 4 - p.nap * 0.8);
    c.save();
    c.translate(0, y);
    c.rotate(tilt);
    const pair = (s: -1 | 1) => {
      // Seen from the side the pair stands up and folds toward us; from the front it spreads.
      const across = lerp(0.16, 1, open);
      c.save();
      c.scale(s * lerp(across, 0.72 + 0.28 * open, f) * (s > 0 ? lerp(1, -1, f) : 1), 1);
      c.rotate(lerp(0, (1 - open) * 0.7 + (s > 0 ? 0.3 : 0), f));
      const shade = s > 0 && f > 0.4 && !lite;
      const edge = shade ? celShade(co.dark, 0.16) : co.dark;
      const fill = shade ? celShade(co.body, 0.18) : co.body;
      const low = shade ? celShade(co.belly, 0.18) : co.belly;
      for (const [k, a, b, d] of [
        [1, edge, edge, 0],
        [0.76, fill, low, 0.5],
      ] as const) {
        c.fillStyle = b;
        c.beginPath();
        c.moveTo(0.3, 0.4);
        c.bezierCurveTo(-2 * k - d, 0.2, -6.4 * k, 1.4, -5.4 * k, 4.4 * k);
        c.bezierCurveTo(-4.2 * k, 6.4 * k, -1 * k, 4.4 * k, 0.3, 0.8);
        c.fill();
        c.fillStyle = a;
        c.beginPath();
        c.moveTo(0.4, 0.4);
        c.bezierCurveTo(-1.4 * k, -4.6 * k, -7.4 * k, -8.6 * k, -8 * k, -4.6 * k);
        c.bezierCurveTo(-8.2 * k, -1 * k, -3.4 * k, 1.5 * k, 0.4, 0.9);
        c.fill();
      }
      if (!lite) {
        // Veins out from the root, then the marks between them.
        c.strokeStyle = edge;
        c.lineWidth = 0.3;
        c.beginPath();
        for (const [vx, vy] of VEINS) {
          c.moveTo(-0.4, 0.2);
          c.quadraticCurveTo(vx * 0.5, vy * 0.7, vx, vy);
        }
        c.stroke();
        oval(c, -5.2, -4, 1, 1.1, co.accent);
        oval(c, -3.4, 3, 0.7, 0.7, co.accent);
        for (const [x, dy] of [
          [-7.2, -4.4],
          [-6.9, -2.9],
          [-5.9, -1.7],
        ] as const)
          oval(c, x, dy, 0.34, 0.34, "#ffffff");
      }
      c.restore();
    };
    pair(1);
    if (f > 0.4) pair(-1);
    c.save();
    c.rotate(lerp(0, 0.5 - up * 0.2, f));
    vol(c, 0, 0.9, 0.95, 2.6, co.dark);
    c.restore();
    if (f <= 0.4) pair(-1);
    const hx = (1.7 + p.look * 0.2) * f;
    const hy = -2.4 + p.sniff * 0.9 + p.nap * 0.6 + e * 0.3;
    c.save();
    c.translate(hx, hy);
    c.rotate((p.sniff * 0.4 + p.nap * 0.2) * f - tilt);
    for (const s of SIDES) {
      const w = p.t ? Math.sin(p.t / 240 + s) * 0.3 : 0;
      const x = 2.1 * atHead(0.5, s * 0.4);
      const tx = x + (1.8 * f + s * 1.3) - p.drag * 1.4 * f + w;
      arc3(c, co.dark, 0.35, x, -1.4, x + s * 0.3, -3.4, tx, -4.6 - w * 0.4);
      oval(c, tx, -4.7 - w * 0.4, 0.5, 0.5, co.accent);
    }
    tableHead(c, HEADS.butterfly, p, co, 2.3);
    if (headSeen() && !lite) {
      // A coiled tongue, let down when it finds something sweet.
      const x = 2.3 * atHead(0.98);
      if (p.sniff + p.groom > 0.4) arc3(c, co.dark, 0.35, x, 0.9, x + 0.9 * f, 2.4, x + 0.3 * f, 3.4);
    }
    c.restore();
    c.restore();
    const cs = Math.cos(tilt);
    const sn = Math.sin(tilt);
    const px = hx * cs - hy * sn;
    const py = y + hy * cs + hx * sn;
    setMount(px, py, 2.1, 0, px * 0.6, py + 1.9, 1, 0.3 * f);
    setBack(-0.6 * f, y - 0.4, 2, 0);
    return headMount(px, py);
  },
};

// ---------------------------------------------------------------------------------------------
// Fairy: a person as small as a hand, in a skirt of petals, holding on to a dandelion seed

const fairy: PetArt = {
  width: 3.4,
  lift: (p) => (5 + p.air * 4) * (1 - p.ride) * (1 - p.nap * 0.7),
  draw(c, p, co) {
    const { f, e } = p;
    turnFace(p, 0.2);
    const seat = p.ride;
    const bob = p.t ? Math.sin(p.t / 520) * 1 * (1 - seat) : 0;
    const y = -9 - (5 + p.air * 4 + bob) * (1 - seat) * (1 - p.nap * 0.8) - p.hop * 1.5 + seat * 2.4;
    const lean = (p.air * 0.3 + p.tip * 0.2 + p.drag * 0.12) * f;
    // The trail: lights let go behind it, each a while in going out.
    if (p.t && !lite)
      for (let i = 0; i < 7; i++) {
        const k = turnOf(p, 1_900, i / 7);
        const d = 3 + k * (4 + Math.hypot(p.slideX, p.slideY) * 12);
        const x = -clamp(Math.abs(p.slideX) * 1.2 + 0.2, 0, 1) * d * f + Math.sin(k * 7 + i * 2) * 2;
        star(
          c,
          x,
          y + 3 + k * 6 - p.slideY * d * 0.6,
          Math.sin(k * Math.PI) * (0.7 + (i % 3) * 0.25),
          i % 2 ? co.accent : "#fff6c8",
        );
      }
    c.save();
    c.translate(0, y);
    c.rotate(lean);
    const beyond = e < -0.3;
    const wings = () => {
      // Two pairs, thin as a leaf, going too fast to see; folded in its sleep.
      const beat = p.t ? Math.sin(p.t / 26) * 0.3 * (1 - p.nap) * (1 - seat * 0.7) : 0;
      for (const s of SIDES) {
        if (s > 0 && f > 0.86) continue;
        c.save();
        c.translate(-0.8 * f, -0.6);
        c.scale(s * lerp(1, s < 0 ? 1 : 0.5, f), 1);
        c.rotate(-0.1 + beat - p.nap * 0.7);
        veined(c, 0.72, 7.4, 2.5, "rgba(206,242,255,0.8)", "rgba(255,255,255,0.95)");
        veined(c, -0.42, 5, 1.9, "rgba(206,242,255,0.66)", "rgba(255,255,255,0.9)");
        c.restore();
      }
    };
    if (!beyond) wings();
    // Legs trail behind, feet crossed; sitting they swing.
    const kick = p.t ? Math.sin(p.t / 420) * 0.6 : 0;
    for (const s of SIDES) {
      const x = s * 0.7 * (1 - f * 0.4);
      stroke(
        c,
        co.belly,
        1,
        x,
        3,
        lerp(x - 1 * f * p.air, x + 1.8 * f, seat),
        lerp(5, 3.6, seat),
        lerp(x - 2.2 * f * p.air - kick * 0.4, x + 2 * f + kick * s, seat),
        lerp(6.8, 5.8, seat),
      );
      oval(
        c,
        lerp(x - 2.3 * f * p.air - kick * 0.4, x + 2.2 * f + kick * s, seat),
        lerp(6.9, 6, seat),
        0.72,
        0.5,
        co.dark,
      );
    }
    // The skirt: petals, overlapping.
    for (const i of [-1.5, 1.5, -0.6, 0.6, 0]) {
      const sway = p.drag * 0.5 * f + (p.t ? Math.sin(p.t / 300 + i) * 0.12 : 0);
      c.fillStyle = Math.abs(i) > 1 ? celShade(co.body, 0.16) : i === 0 ? lighten(co.body, 0.16) : co.body;
      c.beginPath();
      c.moveTo(i * 0.4 - 0.7, 0.6);
      c.quadraticCurveTo(i * 1.6 - 1.7 - sway, 3.2, i * 1.5 - sway, 4.7);
      c.quadraticCurveTo(i * 1.6 + 1.6 - sway, 3.2, i * 0.4 + 0.7, 0.6);
      c.fill();
    }
    vol(c, 0, 0, 1.5, 1.7, co.body);
    // The dandelion seed it flies by, held high; put down to sleep.
    const hold = 1 - p.nap;
    const sx = (2.6 + p.wag * 0.4) * lerp(0.5, 1, f);
    const sy = -7.4 * hold + 1 + (p.t ? Math.sin(p.t / 640) * 0.3 : 0);
    stroke(c, co.belly, 0.9, 0.9, -0.9, 1.9 * lerp(0.7, 1, f), lerp(1.4, -2, hold), sx, lerp(2, -3, hold));
    if (hold > 0.2) {
      stroke(c, "#cbb892", 0.35, sx, -2.2, sx + 0.2, sy - 1.4);
      c.strokeStyle = "rgba(255,255,255,0.95)";
      c.lineWidth = 0.4;
      c.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI / 2 + (i - 3) * 0.36;
        c.moveTo(sx + 0.2, sy - 1.4);
        c.lineTo(sx + 0.2 + Math.cos(a) * 2.7, sy - 1.4 + Math.sin(a) * 2.7);
      }
      c.stroke();
      if (!lite)
        for (let i = 0; i < 7; i++) {
          const a = -Math.PI / 2 + (i - 3) * 0.36;
          oval(c, sx + 0.2 + Math.cos(a) * 2.8, sy - 1.4 + Math.sin(a) * 2.8, 0.4, 0.4, "#ffffff");
        }
    }
    stroke(
      c,
      co.belly,
      0.9,
      -0.9,
      -0.8,
      -2 * lerp(1, 0.4, f),
      0.4 - p.hop * 2,
      -2.2 * lerp(1, 0.2, f),
      1.4 - p.hop * 4 - p.groom * 3,
    );
    // Head: hair up in a bun with a leaf in it.
    const hx = (0.5 + p.look * 0.3) * f;
    const hy = -4.4 + p.nap * 0.8 + p.sniff * 0.6;
    const rot = (p.look * 0.12 + p.nap * 0.3 + p.sniff * 0.2) * f - lean * 0.7;
    c.save();
    c.translate(hx, hy);
    c.rotate(rot);
    vol(c, -0.5 * f, -3.2 - p.bounce * 0.2, 1.5, 1.4, co.dark);
    oval(c, 0.8 - 0.5 * f, -4, 1.4, 0.6, "#8ccf6a", -0.6 + p.bounce * 0.2);
    oval(c, 0, -0.4, 3.2, 3.1, co.dark);
    if (facesUs()) {
      const x = 3 * on(0.2);
      const k = clamp01(seen(0.2) + 0.1);
      oval(c, x, 0.35, 2.5 * k, 2.25, co.belly);
      // A fringe, swept over.
      c.fillStyle = co.dark;
      c.beginPath();
      c.moveTo(x - 2.7 * k, 0.1);
      c.quadraticCurveTo(x - 1.6 * k, -2.6, x + 1.2, -2.4);
      c.quadraticCurveTo(x + 2.7 * k, -2, x + 2.6 * k, -0.2);
      c.quadraticCurveTo(x + 1.6 * k, -1.4, x + 0.4, -1.4);
      c.quadraticCurveTo(x - 1.6 * k, -1.2, x - 2.7 * k, 0.1);
      c.fill();
      dots(c, p, 3, 0.6, 0.5, 1.1, 0.56, "#3a2a34");
      for (const s of SIDES) {
        // Pointed ears.
        const ex = 3 * on((0.6 + s * 2.4) / 3.01);
        if (seen(clamp((0.6 + s * 2.4) / 3.01, -0.99, 0.99)) > 0.15)
          poly(c, co.belly, ex, -0.2, ex + s * 1.7, -1, ex, 1);
        cheekOn(c, 0.6 + s * 1.7, 1.4, 0.5, 0.36, 3, "rgba(255,96,120,0.42)");
      }
      mouthOn(c, 0.6, 1.5, 0.5, 3, p.yawn * 0.8, "#a0485a");
    }
    c.restore();
    if (beyond) wings();
    c.restore();
    const cs = Math.cos(lean);
    const sn = Math.sin(lean);
    const px = hx * cs - hy * sn;
    const py = y + hy * cs;
    setMount(px, py, 2.9, rot + lean, 0, y - 1.6, 1.2, lean);
    setBack(-0.8 * f, y, 1.7, -1.2 * f);
    return setEyes(px + 3 * on(0.2), py + 0.5, 1.1 * seen(0.2));
  },
};

// ---------------------------------------------------------------------------------------------
// UFO: a saucer, a pilot with one eye, and a beam for crumbs

const ufo: PetArt = {
  width: 6,
  lift: (p) => (9 + p.air * 3) * (1 - p.nap * 0.86),
  draw(c, p, co) {
    turnFace(p, 0.16);
    const high = (9 + p.air * 3 + (p.t ? Math.sin(p.t / 540) * 0.9 : 0)) * (1 - p.nap * 0.86) + p.hop;
    const y = -3.4 - high;
    const vx = clamp(p.slideX, -1.4, 1.4);
    // It tips into its way, and rights itself with a wobble.
    const tilt =
      vx * 0.3 * p.air + p.bounce * 0.05 + p.shake * Math.sin(p.t / 40) * 0.2 + p.look * 0.08 - p.tip * 0.16 * p.f;
    // Crumbs off the floor, a snack at a time: the beam comes on while it noses about.
    const beam = Math.max(p.sniff, p.groom, smoothstep((p.wag - 0.75) / 0.15) * 0.7) * (1 - p.nap) * (1 - p.walk);
    if (beam > 0.04) {
      const w = 5.4;
      for (const [k, a] of [
        [1, 0.2],
        [0.6, 0.24],
      ] as const)
        poly(c, `rgba(176,255,214,${a * beam})`, -1.8 * k, y + 1.2, 1.8 * k, y + 1.2, w * k, 0.2, -w * k, 0.2);
      oval(c, 0, 0.1, w, 1.3, `rgba(200,255,226,${0.3 * beam})`);
      if (!lite && p.t)
        for (let i = 0; i < 4; i++) {
          const k = turnOf(p, 1_300, i / 4);
          const r = 0.5 * (1 - k * 0.4) * beam;
          oval(
            c,
            Math.sin(k * 6 + i * 2) * 2.6 * (1 - k * 0.7),
            lerp(-0.4, y + 2, k * k),
            r,
            r * 0.8,
            i % 2 ? "#d99a5a" : "#f2c987",
            k * 5,
          );
        }
    }
    c.save();
    c.translate(0, y);
    c.rotate(tilt);
    // The dome, with the pilot in it.
    const x0 = 0;
    oval(c, x0, -2, 3.5, 3.9, "rgba(190,234,255,0.5)");
    const px = 0.4 * p.f + p.look * 0.4;
    const py = -2.3 + (p.t ? Math.sin(p.t / 460) * 0.2 : 0) + p.nap * 0.5;
    for (const s of SIDES) {
      const w = p.t ? Math.sin(p.t / 260 + s) * 0.2 : 0;
      stroke(c, "#6fbf5a", 0.4, px + s * 0.7, py - 1.5, px + s * 1.4 + w, py - 2.7);
      oval(c, px + s * 1.4 + w, py - 2.8, 0.42, 0.42, "#c8ff8a");
    }
    vol(c, px, py + 0.4, 2.1, 2.1, "#8ed86a");
    if (facesUs()) {
      const x = px + 2.1 * on(0.16);
      if (p.shut > 0.7) arc3(c, INK, 0.45, x - 0.9, py + 0.2, x, py + 0.9, x + 0.9, py + 0.2);
      else {
        oval(c, x, py + 0.1, 1.12, 1.2 * (1 - p.shut), "#ffffff");
        oval(c, x + p.look * 0.25, py + 0.15, 0.66, 0.74 * (1 - p.shut), INK);
        if (!lite) oval(c, x + 0.25, py - 0.2, 0.24, 0.24, "#ffffff");
      }
      arc3(c, "#3f7a34", 0.35, x - 0.6, py + 1.5, x, py + 1.95 + p.wag * 0.2, x + 0.6, py + 1.5);
    }
    if (!lite) arc3(c, "rgba(255,255,255,0.9)", 0.7, -2.6, -2.6, -2.3, -4.6, -0.9, -5.2);
    // The hull.
    if (!lite) oval(c, 0, 1.5, 7.4, 2.4, celShade(co.dark, 0.1));
    oval(c, 0, 1.1, 7.4, 2.2, co.body);
    oval(c, 0, 0.5, 5, 1.1, co.belly);
    oval(c, 0, 2.6, 2.5, 0.9, co.dark);
    // Lights running round the rim: the ones behind are out of sight.
    const n = lite ? 5 : 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (p.t ? p.t / 900 : 0.4);
      if (Math.sin(a) < -0.1) continue;
      const lit = (i + Math.floor(p.t / 180)) % 3 === 0;
      const dim = p.nap > 0.5;
      oval(
        c,
        Math.cos(a) * 6.3,
        1.3 + Math.sin(a) * 1.4,
        0.62,
        0.5,
        lit && !dim ? "#fff6b0" : dim ? celShade(co.accent, 0.3) : co.accent,
      );
    }
    c.restore();
    const sn = Math.sin(tilt);
    setMount(sn * 2.2, y - 2.4, 3.5, tilt, 0, y + 0.6, 4.6, tilt);
    setBack(-3.6 * p.f, y + 0.4, 3, tilt);
    mount.er = 1.3;
    const m = setEyes(px + 2.1 * on(0.16) + sn * 2, y + py + 0.1, 0.9 * seen(0.16));
    return m;
  },
};

// ---------------------------------------------------------------------------------------------
// Fireflies: not one but seven, never quite in step

const SWARM = [
  [0, 0, 1],
  [5.2, -2.4, 0.62],
  [-4.8, -3.4, 0.7],
  [2.8, -6.2, 0.58],
  [-2.6, 2.6, 0.62],
  [6.2, 2.2, 0.5],
  [-6.6, 0.4, 0.5],
] as const;
const fireflies: PetArt = {
  width: 4.4,
  lift: (p) => 8 * (1 - p.nap * 0.9),
  draw(c, p, co) {
    const { f, e } = p;
    turnHead(p, HEADS.fireflies);
    const y0 = lerp(-11, -2.6, p.nap) - p.hop * 2;
    const wide = lerp(1, 0.5, p.nap) * (1 - Math.max(p.sniff, p.pat) * 0.35) * (1 + p.wag * 0.12);
    let lx = 0;
    let ly = 0;
    for (let i = SWARM.length - 1; i >= 0; i--) {
      if (lite && i > 4) continue;
      const [dx, dy, s] = SWARM[i]!;
      const t = p.t / (900 + i * 130) + i * 2.1;
      // Each on a loop of its own, and the further back the later it follows.
      const x =
        dx * wide - (p.drag * (1.6 + i * 1.1) + p.tip) * f + (p.t ? Math.sin(t) * 1.7 * wide : 0) * (i === 0 ? 0.5 : 1);
      const y =
        y0 + dy * wide * lerp(1, 0.35, p.nap) - e * i * p.drag * 0.8 + (p.t ? Math.sin(t * 1.7) * 1.3 * wide : 0);
      // They light up one after another; glad, all at once.
      const wave = 0.5 + 0.5 * Math.sin(p.t / 460 - i * 0.9);
      const lit = p.t
        ? lerp(
            lerp(0.3 + 0.7 * wave * wave, 0.55 + 0.45 * Math.sin(p.t / 160), clamp01(p.wag * 2 - 1.2)),
            0.24 + 0.16 * wave,
            p.nap,
          )
        : 0.8;
      const r = 1.75 * s;
      // Light on the air round each: wide and faint, then close and bright.
      oval(c, x - 0.6 * r * f, y + r * 0.6, r * 3.5, r * 3.3, `rgba(255,226,90,${0.2 * lit})`);
      if (!lite) oval(c, x - 0.6 * r * f, y + r * 0.6, r * 2.1, r * 2, `rgba(255,240,140,${0.42 * lit})`);
      const beat = p.t ? Math.sin(p.t / 22 + i) * 0.4 * (1 - p.nap) : 0;
      for (const side of SIDES)
        oval(
          c,
          x + side * r * 0.9 * (1 - f * 0.4) - r * 0.5 * f,
          y - r * 0.9,
          r * 1.1,
          r * 0.44,
          "rgba(226,240,255,0.7)",
          side * (0.6 + beat),
        );
      oval(c, x - 0.6 * r * f, y + r * 0.62, r * 1.05, r * 1, mixLight(co.accent, lit));
      if (i > 0) {
        vol(c, x, y, r * 0.8, r * 0.76, co.body);
        if (!lite && e > -0.3)
          for (const side of SIDES)
            oval(c, x + r * (0.3 * f + side * 0.34 * (1 - f * 0.5)), y - r * 0.05, r * 0.15, r * 0.19, INK);
      } else {
        lx = x;
        ly = y;
        for (const side of SIDES)
          arc3(
            c,
            co.dark,
            0.35,
            x + side * 0.6 + 0.6 * f,
            y - 1.4,
            x + side * 1 + 1.2 * f,
            y - 2.8,
            x + side * 1.6 + 1.6 * f,
            y - 3.2,
          );
        c.save();
        c.translate(x, y);
        tableHead(c, HEADS.fireflies, p, co, 2.1);
        c.restore();
      }
    }
    setMount(lx, ly, 1.9, 0, lx, ly + 1.7, 1.1, 0);
    setBack(lx - 1 * f, ly + 0.6, 1.6, 0);
    return headMount(lx, ly);
  },
};
const LIGHTS = new Map<string, string[]>();
/** The lamp of a firefly from out to full, in steps kept for good. */
function mixLight(hex: string, k: number): string {
  let row = LIGHTS.get(hex);
  if (!row) {
    row = Array.from({ length: 9 }, (_, i) => (i < 5 ? celShade(hex, (4 - i) * 0.12) : lighten(hex, (i - 4) * 0.12)));
    if (LIGHTS.size > 40) LIGHTS.clear();
    LIGHTS.set(hex, row);
  }
  return row[Math.round(clamp01(k) * 8)]!;
}

// ---------------------------------------------------------------------------------------------
// Ladybug: a button on six legs that opens in the middle and flies off

const ladybug: PetArt = {
  width: 5,
  lift: (p) => p.air * 8,
  draw(c, p, co) {
    const { f, e, air } = p;
    turnHead(p, HEADS.ladybug);
    const low = Math.max(p.nap, p.lie, p.sit * 0.5);
    const y = -3.6 + low * 0.9 - air * (8 + Math.sin(p.flap) * 0.4) + Math.sin(p.phase * 2) * 0.2 * p.walk;
    const beyond = e < -0.3;
    // Six feet: a pair between the four that are walked for it.
    if (air < 0.6)
      for (let i = 0; i < 6; i++) {
        const a = i < 4 ? i : i - 2;
        const b = i < 4 ? i : i - 4;
        const x = (p.feet[a * 3]! + p.feet[b * 3]!) / 2;
        const z = i < 4 ? p.feet[i * 3 + 2]! : 0.6 * p.walk - Math.min(0.6, p.feet[a * 3 + 2]!);
        const fy = (p.feet[a * 3 + 1]! + p.feet[b * 3 + 1]!) / 2 - Math.max(0, z);
        const s = i % 2 === p.near % 2 ? 1 : -1;
        stroke(c, co.dark, 0.75, x * 0.6, y + 1.4, x * 1.06, y + 1.2, x * 1.16 + s * 0.5, fy - 0.3);
      }
    const open = clamp01(Math.max(air, p.stretch, p.shake * 0.4, p.hop * 0.6));
    c.save();
    c.translate(0, y);
    c.rotate((-air * 0.22 - p.tip * 0.1 + p.sniff * 0.1) * f);
    if (beyond) bugHead(c, p, co);
    vol(c, -0.4 * f, 0.4, 4.4 * lerp(0.86, 1, f), 2.9, co.dark);
    if (open > 0.1) {
      const beat = p.t ? Math.sin(p.t / 20) : 0;
      for (const s of SIDES)
        onFlank(c, s, f, 1, s * 1.4 * (1 - f), -1.6, 1, () =>
          veined(
            c,
            0.3 + beat * 0.36 + (s > 0 ? 0.3 : 0),
            8 * open,
            2.6,
            "rgba(226,240,255,0.78)",
            "rgba(120,130,160,0.7)",
          ),
        );
    }
    // The shell: one dome, or two halves held up out of the way.
    for (const s of f > 0.5 ? ([1, -1] as const) : SIDES) {
      c.save();
      // Hinged at the shoulders: up and forward out of the way of the wings.
      c.translate(2.6 * f + s * 0.4 * (1 - f), -3);
      c.rotate((s < 0 ? 0.9 : 0.6) * open * f + -s * open * 0.7 * (1 - f));
      c.translate(-2.6 * f - s * 0.4 * (1 - f), 2);
      c.beginPath();
      if (f > 0.5) c.rect(-7, -6, 14, 8.6);
      else c.rect(s < 0 ? -7 : 0, -6, 7, 10);
      c.clip();
      vol(c, -0.8 * f, 0.6, 4.7 * lerp(0.9, 1, f), 3.9, s > 0 && f > 0.5 ? celShade(co.body, 0.2) : co.body);
      if (s < 0 || f <= 0.5)
        for (const [x, dy, r] of f > 0.5
          ? ([
              [-3.2, 0.2, 0.95],
              [-0.8, -1.6, 0.85],
              [1.1, 0.6, 0.9],
              [-1.4, 1.5, 0.7],
            ] as const)
          : ([
              [s * 1.7, -1.4, 0.8],
              [s * 2.8, 0.9, 0.8],
              [s * 1.1, 1.8, 0.7],
            ] as const))
          oval(c, x, dy, r, r, co.dark);
      if (!lite && s < 0) arc3(c, "rgba(255,255,255,0.65)", 0.8, -3.6 * f - 2 * (1 - f), -1.4, -2.4, -2.8, -0.8, -2.9);
      c.restore();
    }
    if (f <= 0.5 && open < 0.2) stroke(c, co.dark, 0.4, 0, -4.2, 0, 2.6);
    if (!beyond) bugHead(c, p, co);
    c.restore();
    const { hx, hy } = mount;
    setMount(hx, hy + y, 2.7, 0, hx - 0.8 * f, hy + y + 2, 1.8, 0.2 * f);
    setBack(-0.8 * f, y - 3.6, 3, 0);
    return headMount(hx, hy + y);
  },
};
function bugHead(c: Ctx, p: PetPose, co: Coat) {
  const hx = (3.9 + p.look * 0.3) * p.f;
  const hy = -0.6 + p.sniff * 0.9 + p.nap * 0.9 + p.e * 1.4 - p.pat * 0.3;
  for (const s of SIDES) {
    const w = p.t ? Math.sin(p.t / 200 + s * 1.4) * 0.35 : 0;
    const x = hx + 2.8 * atHead(0.3, s * 0.4);
    arc3(
      c,
      co.dark,
      0.5,
      x,
      hy - 2,
      x + s * 0.4 + 0.3 * p.f,
      hy - 3.6,
      x + s * 1.2 + 0.9 * p.f + w - p.drag * p.f,
      hy - 4.2,
    );
    oval(c, x + s * 1.2 + 0.9 * p.f + w - p.drag * p.f, hy - 4.2, 0.55, 0.55, co.dark);
  }
  c.save();
  c.translate(hx, hy);
  tableHead(c, HEADS.ladybug, p, co, 2.9);
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
}

// ---------------------------------------------------------------------------------------------
// Cloud: it has weather

const PUFFS = [
  [-4.4, 0.6, 2.9],
  [4.5, 0.7, 2.7],
  [-2.3, -2.3, 3.3],
  [2.3, -1.9, 3],
  [0, 0.8, 4],
] as const;
const cloud: PetArt = {
  width: 6,
  lift: (p) => (9 + p.air * 2) * (1 - p.nap * 0.6),
  draw(c, p, co) {
    turnFace(p, 0.14);
    const y = -4.2 - (8.6 + p.air * 2 + (p.t ? Math.sin(p.t / 880) * 0.9 : 0)) * (1 - p.nap * 0.6) - p.hop;
    // Pleased, the sun comes out behind it; left to itself it drizzles a little; shaken, it sparks.
    const sun = smoothstep((p.wag - 0.55) / 0.3) * (1 - p.nap);
    const rain = Math.max(p.groom, p.nap * 0.7, p.scratch) * (1 - sun);
    if (sun > 0.03) {
      const r = 3.3 * sun;
      const x = 3.6;
      const top = y - 3.6 * sun - 0.6;
      if (!lite) {
        c.strokeStyle = "#ffd76a";
        c.lineWidth = 0.9;
        c.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU + p.t / 2_400;
          c.moveTo(x + Math.cos(a) * r * 1.34, top + Math.sin(a) * r * 1.34);
          c.lineTo(x + Math.cos(a) * r * 1.74, top + Math.sin(a) * r * 1.74);
        }
        c.stroke();
      }
      oval(c, x, top, r, r, "#ffc93c");
    }
    if (rain > 0.05 && p.t)
      for (let i = 0; i < (lite ? 3 : 6); i++) {
        const k = turnOf(p, 620, i * 0.37);
        const x = -4.4 + i * (lite ? 4.2 : 1.8);
        const ry = lerp(y + 3, -0.2, k);
        stroke(c, `rgba(96,170,240,${0.9 * rain})`, 0.7, x, ry, x - 0.3, Math.min(0, ry + 1.7));
        if (k > 0.9 && !lite) oval(c, x, 0, 1.2, 0.35, `rgba(96,170,240,${0.4 * rain})`);
      }
    if (p.shake > 0.3) poly(c, "#ffd23f", 0.6, y + 2.6, -1.4, y + 6, 0.2, y + 5.6, -0.8, y + 8.6);
    const grey = rain > 0.3;
    const body = grey ? co.dark : co.body;
    const breathe = 1 + p.breath * 0.02;
    // Puffs, each trailing a little after the one before.
    for (const [d, tone, k] of lite
      ? ([[0, body, 1]] as const)
      : ([
          [0.6, celShade(co.dark, 0.08), 1],
          [0, body, 0.95],
        ] as const)) {
      c.fillStyle = tone;
      c.beginPath();
      for (let i = 0; i < 5; i++) {
        const [x, dy, r] = PUFFS[i]!;
        const lag = (p.drag * (i === 0 ? 1.4 : i === 2 ? 0.8 : 0.2) + (p.t ? Math.sin(p.t / 700 + i) * 0.12 : 0)) * p.f;
        c.moveTo(x - lag + r, y + dy + d);
        c.arc(x - lag, y + dy + d, r * k * breathe, 0, TAU);
      }
      c.rect(-4.4, y + 0.6 + d, 9, 2.8 * k);
      c.fill();
    }
    if (!lite)
      for (const [x, dy, r] of [
        [-2.8, -3.3, 1.2],
        [1.8, -3, 0.9],
      ] as const)
        oval(c, x, y + dy, r, r * 0.66, co.belly);
    if (facesUs()) {
      dots(c, p, 5, 0.7, y + 0.3, 1.9, 0.78, "#41506b");
      for (const s of SIDES) cheekOn(c, 0.7 + s * 3.1, y + 1.5, 0.9, 0.55, 5, "rgba(255,120,150,0.5)");
      mouthOn(c, 0.7, y + 1.4, 0.7, 5, p.yawn, "#41506b");
    }
    setMount(0, y - 1.6, 3.7, 0, 0, y + 3, 3.6, 0);
    setBack(-2.4 * p.f, y - 2, 3.6, 0);
    return setEyes(5 * on(0.14), y + 0.3, 1.9 * seen(0.14));
  },
};

// ---------------------------------------------------------------------------------------------
// Astronaut: every step is on the moon

const astronaut: PetArt = {
  width: 4.6,
  draw(c, p, co) {
    const { f, e, air, crouch } = p;
    turnFace(p, 0.2);
    const up = Math.max(air, p.hop * 0.7);
    const low = Math.max(p.sit * 0.55, p.lie * 0.8, p.nap);
    const y = -6.4 + crouch * 0.8 + low * 1.8;
    const drift = p.t ? Math.sin(p.t / 900) : 0;
    const tilt = (0.1 * p.walk - up * 0.14 + p.nap * 0.2) * f + drift * 0.04 * up;
    const beyond = e < -0.3;
    for (const s of [1, -1] as const) {
      // Fat boots, drifting apart in the air, one after the other.
      const near = s < 0;
      const x = s * 1.7 * (1 - f * 0.6);
      const kick = up * (near ? 1.8 : -1.4) * f;
      const fx = lerp(x + kick, x + 2.6 * f, low);
      const fy = lerp(-0.9 + up * (near ? 0.4 : 1), -0.9, low);
      stroke(c, near ? co.body : celShade(co.body, 0.18), 2.6, x * 0.8, y + 2.4, fx, fy - 0.6);
      oval(c, fx + 0.6 * f, fy, 1.8, 1, near ? co.dark : celShade(co.dark, 0.2));
    }
    c.save();
    c.translate(0, y);
    c.rotate(tilt);
    const pack = () => {
      c.fillStyle = celShade(co.dark, 0.06);
      c.beginPath();
      c.roundRect(-2.9 * f - 2.4 * (beyond ? 1 : 1 - f), -3.2, lerp(4.8, 2.6, f), 5.4, 0.9);
      c.fill();
      if (up > 0.2 && p.t && !lite)
        for (let i = 0; i < 2; i++) {
          // Puffs of its thruster.
          const k = turnOf(p, 480, i * 0.5);
          oval(
            c,
            -2.6 * f - k * 1.6 * f,
            3 + k * 3,
            0.7 + k * 0.7,
            0.6 + k * 0.6,
            `rgba(255,255,255,${0.8 * (1 - k) * up})`,
          );
        }
    };
    if (!beyond) pack();
    const wave = p.t ? smoothstep((p.wag - 0.7) / 0.2) * (1 - p.walk) : 0;
    const arm = (s: -1 | 1) => {
      const near = s < 0;
      const x = s * lerp(2.9, 1.2, f) + (near ? -0.4 : 1.4) * f;
      const swing = Math.sin(p.phase + (near ? 0 : 2)) * p.walk * 1.4;
      const high = near ? Math.max(p.stretch, p.groom * 0.7) : Math.max(wave, p.stretch, up * 0.4);
      const hx = x + s * 1.9 * (1 - f * 0.6) + swing * f + (high > 0.5 ? drift * 0.4 : 0);
      const hy = lerp(1.6 + drift * 0.3, -4.4 + (wave ? Math.sin(p.t / 170) * 0.6 : 0), high);
      stroke(c, near ? co.body : celShade(co.body, 0.18), 2.1, x, -1.2, x + s * 1.2, lerp(0.4, -1.8, high), hx, hy);
      oval(c, hx, hy, 1.15, 1.1, co.accent);
    };
    arm(1);
    vol(c, 0, 0.2, 3.2, 3.2 + p.breath * 0.05, co.body);
    if (!beyond) {
      // A chest box with three lights.
      const x = 3 * on(0.2);
      c.fillStyle = co.belly;
      c.beginPath();
      c.roundRect(x - 1.5, -0.4, 3, 1.9, 0.4);
      c.fill();
      if (!lite)
        for (let i = 0; i < 3; i++)
          oval(c, x - 0.9 + i * 0.9, 0.5, 0.34, 0.34, Math.floor(p.t / 400) % 3 === i ? "#ffe45c" : co.accent);
      c.fillStyle = co.accent;
      c.fillRect(-3, 1.9, 6, 0.7);
    }
    // The helmet, all visor; the face behind the glass looks out at everything.
    const hx = (0.5 + p.look * 0.3) * f;
    const hy = -5.6 + p.sniff * 0.6 + p.nap * 0.6;
    if (beyond) pack();
    vol(c, hx, hy, 4.4, 4.1, co.body);
    oval(c, hx - 3.9 * lerp(1, 0.2, f), hy + 0.4, 0.8, 1.2, co.accent);
    if (facesUs()) {
      const k = clamp01(seen(0.2) + 0.1);
      const x = hx + 4.4 * on(0.2);
      oval(c, x, hy + 0.2, 3.3 * k, 2.9, celShade(co.dark, 0.12));
      oval(c, x, hy + 0.2, 2.9 * k, 2.5, "#2d3a5e");
      oval(c, x, hy + 0.7, 2 * k, 1.8, "#f7d3b0");
      for (const s of SIDES) {
        const ex = x + (s * 0.8 + p.look * 0.3) * k;
        if (p.shut > 0.7) arc3(c, INK, 0.35, ex - 0.45, hy + 0.6, ex, hy + 1, ex + 0.45, hy + 0.6);
        else oval(c, ex, hy + 0.6, 0.42 * k, 0.52 * (1 - p.shut), INK);
        if (!lite) oval(c, x + s * 1.3 * k, hy + 1.3, 0.36, 0.24, "rgba(255,96,120,0.5)");
      }
      if (p.yawn > 0.1) oval(c, x, hy + 1.6, 0.5, 0.3 + p.yawn * 0.4, "#7a2436");
      else arc3(c, INK, 0.32, x - 0.5, hy + 1.35, x, hy + 1.8, x + 0.5, hy + 1.35);
      if (!lite) {
        arc3(c, "rgba(255,255,255,0.85)", 0.6, x - 2.3 * k, hy - 0.2, x - 2 * k, hy - 1.6, x - 0.7 * k, hy - 2);
        if (p.nap > 0.5) oval(c, x + 0.6, hy + 1.4, 1.1 * p.nap, 0.8, "rgba(255,255,255,0.3)");
      }
    }
    arm(-1);
    // An aerial with a lamp on it.
    stroke(c, co.dark, 0.4, hx - 1.8 * f, hy - 3.6, hx - 2.4 * f - p.drag * f, hy - 6.2);
    oval(c, hx - 2.4 * f - p.drag * f, hy - 6.4, 0.6, 0.6, p.t && Math.floor(p.t / 600) % 2 ? "#ff6b5e" : co.accent);
    c.restore();
    const sn = Math.sin(tilt);
    const px = hx - hy * sn;
    setMount(px, y + hy, 4.2, tilt, px * 0.6, y - 2.2, 2.6, tilt);
    setBack(-2.6 * f, y - 0.8, 2.8, -0.9 * f);
    return setEyes(px + 4.4 * on(0.2), y + hy + 0.6, 0.9 * seen(0.2));
  },
};

export const WONDERS = {
  barongsai,
  "ondel-ondel": ondelOndel,
  butterfly,
  fairy,
  ufo,
  fireflies,
  ladybug,
  cloud,
  astronaut,
};
