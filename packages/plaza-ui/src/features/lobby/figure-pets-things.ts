import {
  arc3,
  celShade,
  cheekOn,
  facesUs,
  INK,
  lighten,
  lite,
  mount,
  on,
  oval,
  poly,
  ratio,
  seen,
  setBack,
  setEyes,
  setMount,
  shade,
  SIDES,
  spring2,
  stroke,
  TAU,
  turnFace,
  vol,
  waddle,
  type PetArt,
  type PetPose,
} from "./figure-pets-draw";
import type { Coat } from "./figure-pets-coats";
import { clamp, clamp01, lerp, smoothstep } from "./procedural";

/**
 * The companions of 2.48 that are not animals. Each has a way of moving that comes from what it is: the
 * snowman rolls on its base with the rest balanced on top, the pumpkin somersaults, the cactus hops in its
 * pot, the gingerbread man runs flat out on stiff legs, the wayang is worked by rods from below, the golem
 * is a pile of stones that holds together by will, and the robot vacuum turns on the spot and hums along.
 */

type Ctx = CanvasRenderingContext2D;

/** A round lump of coal, chipped here and there, one facet catching the light. */
function coal(c: Ctx, x: number, y: number, w: number, h: number, s: number, shut: number) {
  if (shut > 0.7) {
    // Asleep: a bent twig in its place.
    arc3(c, "#4a3a34", h * 0.4, x - w * 1.15, y - h * 0.1, x, y + h * 0.9, x + w * 1.15, y - h * 0.1);
    return;
  }
  const o = 1 - shut * 0.8;
  c.fillStyle = "#25222c";
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2;
    const k = i % 3 === (s > 0 ? 0 : 1) ? 0.92 : 1.04;
    c.lineTo(x + Math.cos(a) * w * k, y + Math.sin(a) * h * k * o);
  }
  c.closePath();
  c.fill();
  if (!lite && h > 0.5) {
    poly(c, "#565366", x - w * 0.62, y - h * 0.1 * o, x - w * 0.2, y - h * 0.72 * o, x + w * 0.1, y - h * 0.2 * o);
    oval(c, x + w * 0.32, y - h * 0.36 * o, w * 0.28, h * 0.28 * o, "#ffffff");
  }
}

// ---------------------------------------------------------------------------------------------
// Snowman

const snowman: PetArt = {
  width: 6.2,
  draw(c, p, co) {
    const { f, e, melt } = p;
    turnFace(p, 0.26);
    const low = Math.max(p.sit * 0.12, p.lie * 0.5, p.nap);
    // Warm, it slumps: wider, lower, a puddle round it, and it drips.
    const sag = 1 - melt * 0.2;
    const r1 = 4.9 * (1 + melt * 0.1);
    const r2 = 3.7 * (1 - melt * 0.04);
    if (melt > 0.04) {
      oval(c, 0.4, 0.2, r1 + 1 + melt * 3.4, 1.1 + melt * 1.2, "rgba(150,205,240,0.55)");
      oval(c, -1.6, 0, 1.8 + melt, 0.5, "rgba(255,255,255,0.7)");
    }
    // The base rolls over the floor; what is on it sways to stay on: back as it sets off, on when it stops.
    const sway =
      (-p.tip * 2.2 - p.drag * 0.9 + p.bounce * 0.2) * f +
      (p.t ? Math.sin(p.roll / 5) * 0.5 * p.walk : 0) +
      p.shake * Math.sin(p.t / 40) * 0.8;
    const y1 = -r1 * sag;
    vol(c, 0, y1, r1, r1 * sag, co.body);
    if (!lite) {
      // Lumps in the snow go round with it.
      c.save();
      c.beginPath();
      c.ellipse(0, y1, r1 * 0.94, r1 * 0.94 * sag, 0, 0, TAU);
      c.clip();
      for (let i = 0; i < 5; i++) {
        const at = p.roll / r1 + (i / 5) * TAU;
        const d = r1 * (i % 2 ? 0.72 : 0.46);
        oval(c, Math.cos(at) * d * lerp(0.35, 1, f), y1 + Math.sin(at) * d * sag, 0.9, 0.7, celShade(co.body, 0.13));
      }
      c.restore();
    }
    const x2 = sway * 0.45;
    const y2 = y1 - (r1 * 0.72 + r2 * 0.62) * sag + low * 0.8 - p.hop * 0.6;
    // Stick arms: up for joy, out for balance. Now and then one drops off, and it catches it.
    const drop = p.t ? smoothstep(p.scratch * 1.6) : 0;
    for (const s of SIDES) {
      const up =
        Math.max(p.wag > 0.7 && p.walk < 0.1 ? 0.8 + 0.2 * Math.sin(p.t / 120 + s) : 0, p.stretch, p.hop) -
        p.tip * s * f * 0.4 -
        melt * 0.5 -
        p.nap * 0.5;
      const ax = x2 + s * r2 * 0.8 * lerp(1, 0.86, f);
      const lost = s > 0 ? drop : 0;
      c.save();
      c.translate(ax, lerp(y2 - 0.4, -1.4 - Math.abs(Math.sin(p.t / 160)) * 1.4, lost));
      c.rotate(
        s * (0.1 - up * 0.75 + (p.walk > 0 ? Math.sin(p.roll / 4 + s) * 0.16 * p.walk : 0)) + lost * (p.t / 200),
      );
      const l = 4.6;
      stroke(c, s > 0 ? "#5f422c" : "#7a573a", 0.85, 0, 0, s * l, -0.6);
      stroke(c, s > 0 ? "#5f422c" : "#7a573a", 0.6, s * l * 0.7, -0.4, s * (l + 0.2), -2);
      stroke(c, s > 0 ? "#5f422c" : "#7a573a", 0.6, s * l * 0.74, -0.4, s * (l + 0.4), 1);
      c.restore();
    }
    vol(c, x2, y2, r2, r2 * 0.94 * sag, co.body);
    if (e > -0.3)
      for (const dy of [-1.4, 0.3, 1.9]) oval(c, x2 + r2 * on(0.2) * (1 - Math.abs(dy) * 0.06), y2 + dy, 0.5, 0.5, INK);
    const hx = x2 + (sway * 0.75 + p.look * 0.6) * 1;
    const hy = y2 - (r2 * 0.66 + 2.6) * sag + low * 0.7 + p.sniff * 0.6 + melt * 0.5 - p.pat * 0.3;
    const rot = sway * 0.07 + (p.look * 0.1 + p.sniff * 0.24 + p.nap * 0.14) * f;
    c.save();
    c.translate(hx, hy);
    c.rotate(rot);
    vol(c, 0, 0, 3.6, 3.4 * (1 - melt * 0.08), co.body);
    if (melt > 0.15 && p.t && !lite)
      for (let i = 0; i < 3; i++) {
        // Beads of water running down it.
        const q = (p.t / 1900 + i / 3) % 1;
        const a = 0.5 + i * 1.1;
        oval(c, Math.cos(a) * 3, -1 + q * 9, 0.4 * melt + 0.1, 0.65 * melt + 0.1, "rgba(120,190,240,0.85)");
      }
    if (facesUs()) {
      for (const s of SIDES) cheekOn(c, 0.9 + s * 2.2, 0.9, 0.7, 0.44, 3.6, "rgba(255,110,130,0.36)");
      // Round lumps of coal pressed in, no two chipped alike.
      for (const s of SIDES) {
        const at = (0.9 + s * 1.25) / 3.6;
        const k = Math.min(1, seen(at));
        if (k > 0.2) coal(c, 3.6 * on(at), -0.75 + s * 0.08, 0.8 * k, 0.9, s, p.shut);
      }
      // A smile of coal.
      for (let i = 0; i < 5; i++) {
        const at = (0.9 + (i - 2) * 0.62) / 3.6;
        if (seen(at) > 0.3)
          coal(
            c,
            3.6 * on(at),
            1.75 + (i === 0 || i === 4 ? -0.75 : i === 2 ? 0.25 + p.yawn * 0.6 : 0),
            0.27,
            0.28,
            i % 2 ? 1 : -1,
            0,
          );
      }
      // The carrot. A sneeze sends it flying; it pops back in.
      const k = clamp01(ratio);
      const sneeze = p.sniff > 0.02 && p.t ? smoothstep((p.sniff - 0.55) / 0.3) : 0;
      const q = sneeze * (0.5 + 0.5 * Math.sin(p.t / 260));
      const nx = lerp(0, 0.95, k) + q * 5 * k;
      const ny = 0.35 + melt * 0.7 - Math.sin(q * Math.PI) * 4 + q * 1.4;
      c.save();
      c.translate(nx, ny);
      c.rotate(q * 5 + melt * 0.5 * k);
      const l = lerp(1.1, 3.9, k);
      poly(c, celShade(co.accent, 0.2), -0.1, -0.75, l, lerp(0.6, 0.2, k), -0.1, 0.85);
      poly(c, co.accent, -0.1, -0.75, l, lerp(0.6, 0.2, k), -0.1, 0.4);
      oval(c, 0, 0, 0.5, 0.78, co.accent);
      c.restore();
    }
    c.restore();
    setMount(hx, hy, 3.6, rot, (x2 + hx) / 2, (y2 + hy) / 2 + 0.7, 2.7, 0);
    setBack(x2 - 2 * f, y2 - 0.8, 3, -0.3 * f);
    return setEyes(hx + 3.6 * on(0.26), hy - 0.7, 1.2 * seen(0.26));
  },
};

// ---------------------------------------------------------------------------------------------
// Gingerbread man

const gingerbread: PetArt = {
  width: 5,
  draw(c, p, co) {
    // Baked stiff: it runs from the hips on straight legs with its arms pumping, and its icing never moves.
    const { f, e } = p;
    turnFace(p, 0.2);
    const low = Math.max(p.sit * 0.75, p.lie, p.nap);
    const flat = Math.max(p.lie, p.nap);
    const y = lerp(-6.6 - spring2(p) * 1.6, -3.4, low) - p.hop * 0.4;
    const crumb = celShade(co.body, 0.3);
    const thick = 2.7;
    for (let n = 0; n < 2; n++) {
      const i = n === 0 ? 1 - p.near : p.near;
      const s = i === 1 ? 1 : -1;
      const side = (n === 0 ? 1 : -1) * 1.5 * lerp(1, 0.4, f);
      const fx = lerp(p.feet[i * 3]!, (3.2 + n * 0.5) * f + s * 2.4 * (1 - f), low);
      const fy = lerp(p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]!, 0, low) - 1.2;
      stroke(c, crumb, thick + 0.5, side + 0.2, y + 2.4, fx + 0.2, fy + 0.2);
      stroke(c, n === 0 ? celShade(co.body, 0.14) : co.body, thick, side, y + 2.2, fx, fy);
      if (!lite)
        stroke(c, co.belly, 0.6, fx - 1.2, fy - 0.5, fx - 0.4, fy + 0.1, fx + 0.4, fy - 0.5, fx + 1.2, fy + 0.1);
    }
    c.save();
    c.translate(0, y);
    c.rotate(
      waddle(p) * 0.1 +
        (p.drag * 0.18 + p.tip * 0.2 - flat * 0.1) * f +
        (p.t && p.wag > 0.7 && p.walk < 0.1 ? Math.sin(p.t / 130) * 0.14 : 0),
    );
    const pump = Math.sin(p.phase) * p.walk;
    for (const s of SIDES) {
      const cheer = Math.max(p.stretch, p.hop, p.wag > 0.7 && p.walk < 0.1 ? 0.8 : 0) * (1 - p.nap);
      const reach = s * pump * 2.6 * f;
      const ax = s * lerp(4.4, 3.4, f) + reach;
      const ay = lerp(1.2 - Math.abs(pump) * 1.4, -4, cheer) + p.groom * (s < 0 ? -2.6 : 0);
      const fill = s > 0 ? celShade(co.body, 0.14) : co.body;
      stroke(c, crumb, 2.9, s * 1.8 + 0.2, -1, ax + 0.2, ay + 0.2);
      stroke(c, fill, 2.4, s * 1.8, -1.2, ax, ay);
      if (!lite) stroke(c, co.belly, 0.55, ax - 0.9, ay - 0.7, ax - 0.2, ay + 0.1, ax + 0.7, ay - 0.6);
    }
    vol(c, 0, 0.6, 3.1, 3.7, co.body);
    if (e > -0.3)
      for (const [dy, r] of [
        [-0.9, 0.62],
        [0.9, 0.62],
        [2.6, 0.55],
      ] as const)
        oval(c, 3.1 * on(0.2), dy, r, r, dy > 0.5 && dy < 1 ? co.belly : co.accent);
    const hx = (0.5 + p.look * 0.4) * f;
    const hy = -5.4 + p.sniff * 0.8 + p.nap * 0.7 - p.pat * 0.4;
    const rot = (p.look * 0.12 + p.sniff * 0.2 + p.nap * 0.16) * f - waddle(p) * 0.06;
    c.translate(hx, hy);
    c.rotate(rot);
    vol(c, 0, 0, 4, 3.7, co.body);
    if (!lite) {
      // A line of icing round the crown.
      c.strokeStyle = co.belly;
      c.lineWidth = 0.6;
      c.beginPath();
      for (let i = 0; i <= 12; i++) {
        const a = Math.PI * (1.12 + (i / 12) * 0.76);
        const r = 3.2 + (i % 2) * 0.45;
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.92);
      }
      c.stroke();
    }
    if (facesUs()) {
      // Piped on: two dots of icing with a currant pressed in each, sugar buttons for cheeks, a looped smile.
      for (const s of SIDES) {
        const at = (0.8 + s * 1.45) / 4;
        const k = Math.min(1, seen(at));
        if (k < 0.2) continue;
        const x = 4 * on(at);
        if (p.shut > 0.7) arc3(c, co.belly, 0.75, x - 0.95 * k, -0.5, x, 0.35, x + 0.95 * k, -0.5);
        else {
          oval(c, x, -0.4, 1.15 * k, 1.2, co.belly);
          oval(c, x + 0.1, -0.35, 0.52 * k, 0.6 * (1 - p.shut), "#4a2a1c");
        }
        cheekOn(c, 0.8 + s * 2.5, 1.1, 0.5, 0.5, 4, co.accent);
      }
      const x = 4 * on(0.2);
      const lift = 0.5 + p.wag * 0.4 + p.yawn;
      arc3(c, co.belly, 0.75, x - 1.7, 1, x, 1.6 + lift * 1.6, x + 1.7, 1);
      for (const s of SIDES) oval(c, x + s * 1.75, 0.9, 0.46, 0.46, co.belly);
    }
    c.restore();
    setMount(hx, y + hy, 3.9, rot, hx * 0.5, y - 2.2, 2.5, 0);
    setBack(-1.8 * f, y - 0.6, 2.9, -0.5 * f);
    return setEyes(hx + 4 * on(0.2), y + hy - 0.4, 1.4 * seen(0.2));
  },
};

// ---------------------------------------------------------------------------------------------
// Pumpkin lantern

const pumpkin: PetArt = {
  width: 6,
  draw(c, p, co) {
    // It somersaults: a whole turn in every leap, landing on its base with a squash.
    const { f, e, air } = p;
    turnFace(p, 0.22);
    const flip = air > 0 ? smoothstep(p.phase / Math.PI) * TAU * (p.walk > 0.25 ? 1 : 0) : 0;
    const flat =
      p.crouch * 0.18 +
      Math.max(p.nap * 0.14, p.lie * 0.08) -
      air * 0.08 -
      p.stretch * 0.14 +
      (p.t ? Math.sin(p.t / 420) * 0.012 : 0);
    const w = 6 * (1 + flat * 0.7);
    const h = 4.7 * (1 - flat);
    // The candle inside: it gutters as it goes and burns low asleep.
    const glow = (1 - p.nap * 0.75) * (p.t ? 0.84 + 0.1 * Math.sin(p.t / 97) + 0.06 * Math.sin(p.t / 41) : 1);
    const light = mixGlow(co, glow);
    c.save();
    c.translate(0, -h);
    c.rotate(
      flip * lerp(0.4, 1, f) * (f > 0.4 ? 1 : 0) +
        (p.tip * 0.16 + p.look * 0.05) * f +
        p.shake * Math.sin(p.t / 34) * 0.16,
    );
    // Ribs: two behind, the front one last.
    for (const [x, k, fill] of [
      [-0.52, 0.56, celShade(co.dark, 0.1)],
      [0.52, 0.56, celShade(co.dark, 0.24)],
      [-0.27, 0.6, co.body],
      [0.27, 0.6, celShade(co.body, 0.1)],
    ] as const)
      oval(c, x * w, 0, w * k, h * 0.97, fill);
    vol(c, 0, 0, w * 0.5, h, co.body);
    oval(c, -w * 0.3, -h * 0.55, 1.5, 0.7, co.belly, -0.5);
    // The stem and a tendril that springs.
    c.fillStyle = "#5f8f45";
    c.beginPath();
    c.moveTo(-1, -h + 0.6);
    c.quadraticCurveTo(-0.8 - p.drag * 0.6, -h - 1.8, -1.4 * f - p.drag * 0.8, -h - 2.6);
    c.lineTo(0.7 - 1.2 * f, -h - 2.8);
    c.quadraticCurveTo(0.9, -h - 1.4, 1.2, -h + 0.6);
    c.fill();
    if (!lite)
      arc3(
        c,
        "#7cb158",
        0.6,
        0.8,
        -h,
        2.6 - p.drag,
        -h - 2.2 + p.bounce * 0.5,
        3.2 - p.drag * 1.4,
        -h - 0.7 + p.bounce,
      );
    if (facesUs()) {
      const open = 1 - Math.min(0.86, p.shut);
      const happy = clamp01(p.wag * 1.4 - 0.6);
      for (const s of SIDES) {
        const at = (1.2 + s * 2.1) / 6;
        const k = Math.min(1, seen(at));
        if (k < 0.15) continue;
        const x = 6 * on(at);
        const y = -0.9 - p.look * 0.3;
        // Cut triangles, their brows lifting when it is glad.
        poly(
          c,
          celShade(co.dark, 0.35),
          x - 1.35 * k,
          y + 0.95,
          x + 1.35 * k,
          y + 0.95,
          x + s * lerp(-0.5, 0, happy) * k,
          y - 1.5 * open - 0.1,
        );
        poly(c, light, x - 1 * k, y + 0.75, x + 1 * k, y + 0.75, x + s * lerp(-0.4, 0, happy) * k, y - 1.05 * open);
      }
      const k = Math.min(1, seen(0.2));
      const x = 6 * on(0.2);
      const y = 1.3;
      const gape = p.yawn * 1.2 + happy * 0.5;
      c.fillStyle = celShade(co.dark, 0.35);
      grin(c, x, y - 0.15, 3.1 * k, 1.9 + gape);
      c.fillStyle = light;
      grin(c, x, y, 2.7 * k, 1.4 + gape);
      if (!lite) for (const s of SIDES) c.fillRect(x + s * 1.1 * k - 0.45, y - 0.2, 0.9 * k, 0);
      for (const s of SIDES)
        poly(
          c,
          co.body,
          x + (s * 0.95 - 0.5) * k,
          y - 0.1,
          x + (s * 0.95 + 0.5) * k,
          y - 0.1,
          x + (s * 0.95 + 0.4) * k,
          y + 0.75,
          x + (s * 0.95 - 0.4) * k,
          y + 0.75,
        );
    } else if (e < -0.3) arc3(c, celShade(co.body, 0.2), 0.7, -1.4, -h * 0.7, -2, 0, -1.4, h * 0.7);
    c.restore();
    // What it wears stays on top of it, whichever way up it is.
    const top = -h * 1.34;
    setMount(0.2 * f, top, 4.2, 0, 0, -h * 0.36, w * 0.86, 0);
    setBack(-w * 0.6 * f, -h * 1.1, 3.4, -0.4 * f);
    return setEyes(6 * on(0.2), -h - 0.8, 2.1 * seen(0.2));
  },
};

const GLOWS = 6;
const glows = new WeakMap<Coat, string[]>();
/** The light through its cuts, in a few steps from embers to full, so a frame makes no colour of its own. */
function mixGlow(co: Coat, k: number): string {
  let row = glows.get(co);
  if (!row)
    glows.set(co, (row = Array.from({ length: GLOWS + 1 }, (_, i) => shade(co.accent, -0.34 * (1 - i / GLOWS)))));
  return row[Math.round(clamp01(k) * GLOWS)]!;
}

/** A wide cut grin, its corners up. */
function grin(c: Ctx, x: number, y: number, w: number, h: number) {
  c.beginPath();
  c.moveTo(x - w, y - 0.5);
  c.quadraticCurveTo(x, y + 0.9, x + w, y - 0.5);
  c.quadraticCurveTo(x + w * 0.7, y + h * 1.15, x, y + h * 1.2);
  c.quadraticCurveTo(x - w * 0.7, y + h * 1.15, x - w, y - 0.5);
  c.fill();
}

// ---------------------------------------------------------------------------------------------
// Cactus

const cactus: PetArt = {
  width: 5,
  draw(c, p, co) {
    // The pot leaps; the cactus in it is a spring, bowing back and whipping on, its arms after it.
    const { f, e, air, crouch } = p;
    turnFace(p, 0.22);
    const up = air > 0 ? -Math.cos(p.phase) * Math.min(1, air * 2.4) : 0;
    const flat = crouch * 0.12 - air * 0.06;
    const bow =
      (-p.drag * 0.2 - p.tip * 0.3 + p.look * 0.08) * f +
      (p.t ? Math.sin(p.t / 760) * 0.03 : 0) +
      p.shake * Math.sin(p.t / 36) * 0.2 +
      p.nap * 0.2 * f;
    c.save();
    c.rotate(up * 0.22 * f);
    c.scale(1 + flat * 0.6, 1 - flat);
    // Pot and soil.
    c.fillStyle = celShade(co.accent, 0.26);
    c.beginPath();
    c.moveTo(-4, -4.6);
    c.lineTo(4, -4.6);
    c.lineTo(3, 0);
    c.lineTo(-3, 0);
    c.fill();
    c.fillStyle = co.accent;
    c.beginPath();
    c.moveTo(-4, -4.6);
    c.lineTo(2.6, -4.6);
    c.lineTo(1.7, 0);
    c.lineTo(-3, 0);
    c.fill();
    oval(c, 0, -5, 3.9, 1, "#6b4a34");
    c.fillStyle = shade(co.accent, 0.08);
    c.beginPath();
    c.roundRect(-4.6, -5.9, 9.2, 1.9, 0.8);
    c.fill();
    if (!lite) stroke(c, lighten(co.accent, 0.5), 0.7, -3.2, -2.6, -1.6, -1.8, 0, -2.6, 1.6, -1.8);
    c.translate(0, -5.4);
    c.rotate(bow);
    const h = 9.2 * (1 + p.breath * 0.01 + p.stretch * 0.12 - Math.max(p.nap, p.lie * 0.4) * 0.12 + air * 0.05);
    // The arms swing a beat behind; up for joy.
    for (const s of SIDES) {
      const lift = Math.max(p.stretch, p.hop, p.wag > 0.7 && p.walk < 0.1 ? 0.7 + 0.3 * Math.sin(p.t / 120 + s) : 0);
      const lag = (p.bounce * 0.16 - up * 0.3) * 1 - p.drag * 0.14 * f * s;
      c.save();
      c.translate(s * 2.6 * lerp(1, 0.9, f), -h * (s < 0 ? 0.5 : 0.36));
      c.rotate(s * (lag - lift * 0.3 + p.nap * 0.3));
      const fill = s > 0 ? celShade(co.body, 0.2) : co.body;
      stroke(c, fill, 2.3, 0, 0, s * 2.1, 0.1, s * 2.4, -2.4 - lift * 1.2);
      if (!lite) stroke(c, co.belly, 0.5, s * 2.2, -0.4, s * 2.3, -2 - lift);
      c.restore();
    }
    c.fillStyle = lite ? co.body : celShade(co.body, 0.26);
    c.beginPath();
    c.roundRect(-3.5, -h, 7, h + 0.6, 3.5);
    c.fill();
    if (!lite) {
      c.fillStyle = co.body;
      c.beginPath();
      c.roundRect(-3.5, -h, 6, h + 0.6, 3.1);
      c.fill();
      // Ribs and prickles.
      for (const x of [-2, 0.2, 2.1])
        stroke(c, celShade(co.dark, 0), 0.4, x * lerp(0.9, 1, f), -h + 1.6, x * lerp(0.9, 1, f), -0.6);
      for (const [x, y] of [
        [-3.4, 0.3],
        [-3.5, 0.62],
        [3.4, 0.42],
        [3.4, 0.74],
        [-1.2, 0.98],
        [1.5, 0.97],
      ] as const)
        stroke(c, co.belly, 0.4, x, -h * y, x * 1.24, -h * y - 0.5);
    }
    // A flower that opens when it is pleased and shuts to sleep.
    const bloom = 0.5 + 0.5 * clamp01(p.wag + p.pat - p.nap);
    if (!p.hat)
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.62 * bloom;
        oval(
          c,
          0.4 * f + Math.cos(a) * 1.3,
          -h - 0.2 + Math.sin(a) * 1.3,
          1.05,
          0.72,
          i % 2 ? "#ff8fb8" : "#ff6fa3",
          a,
        );
      }
    if (!p.hat) oval(c, 0.4 * f, -h - 0.5, 0.7 * bloom, 0.6 * bloom, "#ffd84a");
    const ey = -h * 0.56 - p.look * 0.4 + p.nap * 0.3;
    if (facesUs()) {
      // Its face is what grows on it: two woolly tufts with spines for lashes, a mouth in a crease between ribs.
      for (const s of SIDES) {
        const at = (0.8 + s * 1.4) / 3.6;
        const k = Math.min(1, seen(at));
        if (k < 0.2) continue;
        const x = 3.6 * on(at);
        const o = 1 - Math.min(0.85, p.shut);
        if (!lite)
          for (const d of [-0.9, 0, 0.9])
            stroke(c, co.belly, 0.36, x + d * 0.5 * k, ey - 0.5 * o, x + d * 0.95 * k, ey - 1.35 * lerp(0.5, 1, o));
        oval(c, x, ey, 0.66 * k, 0.8 * o, celShade(co.dark, 0.45));
        if (!lite && o > 0.5) oval(c, x + 0.18, ey - 0.28, 0.22 * k, 0.22, co.belly);
      }
      const x = 3.6 * on(0.22);
      if (p.yawn > 0.1) oval(c, x, ey + 1.6, 0.8, 0.4 + p.yawn * 0.7, celShade(co.dark, 0.45));
      else {
        arc3(c, celShade(co.dark, 0.4), 0.55, x - 1.1, ey + 1.3, x, ey + 2.1 + p.wag * 0.4, x + 1.1, ey + 1.3);
        if (!lite) for (const s of SIDES) stroke(c, co.belly, 0.3, x + s * 1.1, ey + 1.3, x + s * 1.6, ey + 0.9);
      }
    }
    c.restore();
    const lean = bow + up * 0.22 * f;
    const hx = Math.sin(lean) * h * 0.7;
    const top = -5.4 - Math.cos(lean) * h;
    setMount(hx, top + 3.7, 3.7, lean, hx * 0.5, -5.4 - h * 0.2, 3.2, 0);
    setBack(hx * 0.6 - 2.6 * f, -5.4 - h * 0.56, 2.9, -0.4 * f);
    void e;
    return setEyes(hx + 3.6 * on(0.22), -5.4 + ey, 1.3 * seen(0.22));
  },
};

// ---------------------------------------------------------------------------------------------
// Wayang

const wayang: PetArt = {
  width: 3.8,
  lift: () => 2.6,
  draw(c, p, co) {
    // A flat puppet of painted hide on a rod: whoever works it bobs it along and swings its long jointed
    // arms. It is cut in profile, so it does turn like the leaf it is: edge on, and round.
    const { f, e } = p;
    turnFace(p, 0.4);
    const edge = Math.max(0.16, f);
    const t = p.t;
    const step = Math.sin(p.roll / 6.5);
    const bob = Math.abs(step) * 1.6 * p.walk + (t ? Math.sin(t / 700) * 0.4 : 0);
    const y = -9.4 - bob + Math.max(p.sit * 1, p.lie * 2.6, p.nap * 3) - p.hop;
    const lean =
      (p.air * 0.12 + p.tip * 0.22) * f +
      step * 0.07 * p.walk +
      (p.wag > 0.7 && p.walk < 0.1 && t ? Math.sin(t / 170) * 0.14 : 0) +
      p.nap * 0.3 * f;
    // The rod it stands on, bending a little under it.
    arc3(c, "#7a5a34", 0.9, -p.drag * 1.2 * f, -0.2, 0.2, y * 0.4, 0, y + 1);
    c.save();
    c.translate(0, y);
    c.rotate(lean);
    c.scale(edge, 1);
    // Arms: shoulder, elbow, hand, each a beat after the last, a thin rod to the hand.
    const arm = (s: -1 | 1, back: boolean) => {
      const beat = t ? Math.sin(t / 420 + s) * 0.18 : 0;
      const swing = Math.sin(p.roll / 6.5 + (s > 0 ? 0 : 2.4)) * 0.8 * p.walk;
      const point = Math.max(p.stretch, p.hop, p.wag > 0.7 && p.walk < 0.1 ? 0.7 : 0) * (s > 0 ? 1 : 0.6);
      const a0 = lerp(1.35, 0.2, point) + swing + beat + (s < 0 ? 0.7 : 0) - p.groom * (s > 0 ? 0.9 : 0);
      const a1 =
        a0 -
        lerp(0.6, 0.35, point) -
        p.drag * 0.4 +
        p.bounce * 0.12 -
        Math.sin(p.roll / 6.5 - 0.9 + (s > 0 ? 0 : 2.4)) * 0.4 * p.walk -
        p.groom * (s > 0 ? 1.4 : 0);
      const x0 = s > 0 ? 1.6 : -1.4;
      const ex = x0 + Math.cos(a0) * 4;
      const ey = -2 + Math.sin(a0) * 4;
      const hx = ex + Math.cos(a1) * 3.9;
      const hy = ey + Math.sin(a1) * 3.9;
      const fill = back ? celShade(co.body, 0.26) : co.body;
      stroke(c, "#7a5a34", 0.45, hx, hy, lerp(hx, s * 1.6, 0.5), (hy - y) * 0.5 + 1.2, s * 1.4, -y - 0.6);
      stroke(c, co.dark, 1.75, x0, -2, ex, ey, hx, hy);
      stroke(c, fill, 1.1, x0, -2, ex, ey, hx, hy);
      oval(c, ex, ey, 0.95, 0.95, co.accent);
      stroke(c, fill, 0.7, hx, hy, hx + Math.cos(a1 - 0.5) * 1.3, hy + Math.sin(a1 - 0.5) * 1.3);
      stroke(c, fill, 0.7, hx, hy, hx + Math.cos(a1 + 0.4) * 1.3, hy + Math.sin(a1 + 0.4) * 1.3);
    };
    arm(-1, true);
    // The skirt, a stiff fan with a batik border.
    c.fillStyle = co.dark;
    c.beginPath();
    c.moveTo(-1.6, 1.6);
    c.quadraticCurveTo(-4.4 - p.drag * 0.8, 4.4, -3.6 - p.drag, 7);
    c.quadraticCurveTo(0.2, 8.2, 3.8 - p.drag * 0.4, 6.6);
    c.quadraticCurveTo(2.8, 3.8, 1.8, 1.6);
    c.closePath();
    c.fill();
    if (!lite) {
      arc3(c, co.belly, 0.8, -3.3 - p.drag, 6.2, 0.2, 7.4, 3.4 - p.drag * 0.4, 5.8);
      for (const [x, dy] of [
        [-1.8, 4.6],
        [0.4, 5],
        [2.1, 4.4],
      ] as const)
        oval(c, x - p.drag * 0.5, dy, 0.6, 0.6, co.accent);
    }
    // Chest, sash and collar.
    poly(c, co.dark, -2.4, -3.4, 2.6, -3.4, 2, 2.2, -1.8, 2.2);
    poly(c, co.body, -1.9, -3, 2, -3, 1.5, 1.8, -1.4, 1.8);
    stroke(c, co.accent, 1.1, -1.7, 1.7, 1.8, 1.7);
    arc3(c, co.belly, 0.9, -1.9, -2.8, 0.2, -0.8, 2.1, -2.8);
    arm(1, false);
    // The head in profile, nose down a little, under a crown that curls up behind.
    c.translate(0.5, -4.4 + p.nap * 0.4 - p.pat * 0.4);
    c.rotate(p.sniff * 0.36 - p.look * 0.16 + p.nap * 0.4 + p.drag * 0.06);
    c.fillStyle = co.dark;
    c.beginPath();
    c.moveTo(-1.2, 0.8);
    c.bezierCurveTo(-5.4, 0.6, -6, -4.8 - p.bounce * 0.3, -3 - p.drag * 0.5, -6.6);
    c.bezierCurveTo(-1.8, -7.2, -1, -5.6, -2.2, -5.2);
    c.bezierCurveTo(-3.4, -3.4, -1, -3.8, 1.2, -4);
    c.lineTo(1.6, -1.6);
    c.closePath();
    c.fill();
    if (!lite)
      for (const [x, dy] of [
        [-3.3, -1.6],
        [-3.4, -3.6],
        [-0.6, -3.2],
      ] as const)
        oval(c, x, dy, 0.55, 0.55, co.accent);
    if (!lite) arc3(c, co.belly, 0.6, -4, -1, -4.8, -4, -2.9, -5.9);
    c.fillStyle = co.body;
    c.beginPath();
    c.moveTo(-1.4, -2.6);
    c.quadraticCurveTo(1.2, -3.4, 2, -1.8);
    c.lineTo(4.4, -0.2);
    c.quadraticCurveTo(3, 0.6, 2.3, 0.9);
    c.quadraticCurveTo(1.6, 2.1 + p.yawn * 0.6, 0.4, 1.6);
    c.lineTo(-1, 1.7);
    c.closePath();
    c.fill();
    arc3(c, co.dark, 0.5, 1, 0.9 + p.yawn * 0.5, 1.7, 1 + p.yawn, 2.4, 0.7);
    // The long eye.
    if (p.shut > 0.6) arc3(c, INK, 0.5, 0.2, -1, 1, -0.6, 1.9, -1);
    else {
      oval(c, 1, -1, 1.15, 0.62 * (1 - p.shut), "#fffaf0", 0.12);
      oval(c, 1.3 + p.look * 0.25, -0.98, 0.46, 0.5 * (1 - p.shut), INK);
      arc3(c, INK, 0.45, -0.2, -1.5, 0.9, -2.3, 2, -1.4);
    }
    c.restore();
    void e;
    const cs = Math.cos(lean);
    const sn = Math.sin(lean);
    const hx = (0.5 * edge - -5.2 * sn) * 1;
    const hy = y - 5.2 * cs;
    setMount(hx, hy, 3, lean, 0.1 * edge + 2.6 * sn, y - 2.6 * cs, 2.2 * edge + 0.4, 0);
    setBack(-1.2 * edge, y - 1, 2.6, -0.4 * f);
    setEyes(hx + 1 * edge, hy - 0.2, 1.1);
    mount.side = true;
    mount.front = true;
    return mount;
  },
};

// ---------------------------------------------------------------------------------------------
// Golem

/** One of its stones: an uneven block, lit from the upper left. */
function stone(c: Ctx, x: number, y: number, w: number, h: number, rot: number, fill: string) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  for (let n = lite ? 1 : 0; n < 2; n++) {
    const k = n === 0 ? 1 : 0.9;
    const d = n === 0 ? 0 : -0.06;
    c.fillStyle = n === 0 ? celShade(fill, 0.28) : fill;
    c.beginPath();
    c.moveTo((-0.86 * k + d) * w, (-0.6 * k + d) * h);
    c.lineTo((-0.3 * k + d) * w, (-1 * k + d) * h);
    c.lineTo((0.62 * k + d) * w, (-0.92 * k + d) * h);
    c.lineTo((1 * k + d) * w, (-0.2 * k + d) * h);
    c.lineTo((0.84 * k + d) * w, (0.8 * k + d) * h);
    c.lineTo((-0.2 * k + d) * w, (1 * k + d) * h);
    c.lineTo((-0.96 * k + d) * w, (0.62 * k + d) * h);
    c.closePath();
    c.fill();
  }
  c.restore();
}

const golem: PetArt = {
  width: 7,
  draw(c, p, co) {
    // Stones that hang together by will: each lags the one it hangs from, and asleep they are only a heap.
    const { f, e } = p;
    turnFace(p, 0.16);
    const heap = smoothstep(p.nap);
    const low = Math.max(p.sit * 0.55, p.lie * 0.8);
    // It comes down hard on each foot, and everything above jumps a moment later.
    const stomp = Math.abs(Math.cos(p.phase + 0.3)) ** 3 * p.walk;
    const jolt = p.bounce * 0.35;
    const float = (i: number) =>
      (p.t ? Math.sin(p.t / 760 + i * 1.9) * 0.35 : 0) * (1 - heap) + p.shake * Math.sin(p.t / 30 + i) * 0.7;
    const y = lerp(-8 + low * 2.6 + stomp * 0.8 - p.hop, -3.2, heap);
    for (let n = 0; n < 2; n++) {
      const i = n === 0 ? 1 - p.near : p.near;
      const s = i === 1 ? 1 : -1;
      const fx = lerp(p.feet[i * 3]!, s * 3.4 - 0.6, heap);
      const fy = lerp(p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]!, 0.4, heap);
      const hip = (n === 0 ? 1 : -1) * 2 * lerp(1, 0.45, f);
      stone(
        c,
        lerp(lerp(hip, fx, 0.45), s * 5 * lerp(1, 0.9, f), heap),
        lerp(lerp(y + 3.4, fy - 1.4, 0.4), -1.1, heap),
        1.5,
        1.4,
        0.3 * s + float(i) * 0.1,
        celShade(co.body, n === 0 ? 0.22 : 0.08),
      );
      stone(
        c,
        fx + 0.4 * f,
        fy - 1.2,
        2.1,
        1.3,
        p.feet[i * 3 + 2]! * 0.12 * f,
        n === 0 ? celShade(co.body, 0.16) : co.body,
      );
      if (stomp > 0.6 && p.feet[i * 3 + 2]! < 0.05 && !lite) {
        // Dust.
        const q = 1 - stomp;
        for (const d of SIDES) oval(c, fx + d * (2.4 + q * 5), -0.4, 0.9, 0.5, "rgba(214,204,186,0.7)");
      }
    }
    const turn = waddle(p) * 0.14 + (p.tip * 0.16 + p.drag * 0.06) * f;
    const roll = Math.sin(turn) * 5;
    // Arms: a forearm bigger than its body, swinging heavily, off the floor by itself.
    const arm = (s: -1 | 1) => {
      const swing = -Math.sin(p.phase + (s > 0 ? Math.PI : 0)) * p.walk * 3 * f;
      const cheer =
        Math.max(p.stretch, p.hop, p.wag > 0.7 && p.walk < 0.1 ? 0.5 + 0.5 * Math.abs(Math.sin(p.t / 190)) : 0) *
        (1 - heap);
      const near = s < 0;
      const x0 = roll * 0.6 + s * lerp(5, 3.4, f) + (near ? 0.4 : 1) * f;
      const fill = near ? co.body : celShade(co.body, 0.2);
      const x1 = lerp(x0 + swing * 0.5, s * 6.2, heap);
      const y1 = lerp(y - 1.4 + float(3 + s) + jolt - cheer * 2, -1.4, heap);
      const x2 = lerp(x0 + s * 1.1 * (1 - f) + swing - p.drag * 0.8 * f, s * 3.2 + 1.2, heap);
      const y2 = lerp(
        lerp(y + 3, y - 6.4, cheer) + float(5 + s) * 1.4 + jolt * 1.6 - p.groom * (near ? 5 : 0),
        -4.6 + (near ? 0 : 0.6),
        heap,
      );
      stone(c, x1, y1, 1.5, 1.4, s * 0.4 + swing * 0.08, fill);
      stone(c, x2, y2, 2, 2.3, s * 0.2 + swing * 0.1 + cheer * s, fill);
    };
    arm(1);
    const beyond = e < -0.3;
    if (beyond) golemHead(c, p, co, y, roll, heap, float(9) + jolt * 1.5);
    stone(
      c,
      roll * 0.5,
      y + float(0) * 0.5 + jolt * 0.6,
      lerp(4.2, 4.6, f),
      3.9 * (1 + p.breath * 0.012),
      turn,
      co.body,
    );
    // A core that glows through a crack, brighter when it is glad, an ember asleep.
    const pulse = (p.t ? 0.75 + 0.25 * Math.sin(p.t / (520 + heap * 700)) : 0.9) * (1 - heap * 0.6) + p.wag * 0.2;
    const cx = roll * 0.5 + 4.4 * on(0.16) * 0.9;
    if (e > -0.3 || heap > 0.5) {
      const alpha = c.globalAlpha;
      stroke(c, celShade(co.dark, 0.3), 1.5, cx - 1.2, y - 1.4, cx + 0.2, y, cx - 0.5, y + 0.8, cx + 1, y + 2);
      c.globalAlpha = alpha * clamp(pulse, 0.2, 1);
      stroke(c, co.accent, 0.8, cx - 1.2, y - 1.4, cx + 0.2, y, cx - 0.5, y + 0.8, cx + 1, y + 2);
      c.globalAlpha = alpha;
    }
    if (!lite) {
      // Moss on its shoulders.
      for (const [x, dy, r] of [
        [-2.6, -3, 1.3],
        [-1, -3.6, 1.1],
        [1.8, -3.3, 0.9],
      ] as const)
        oval(c, roll * 0.6 + x * lerp(0.9, 1, f), y + dy + jolt * 0.6, r, r * 0.55, "#7fae5a");
    }
    arm(-1);
    if (!beyond) golemHead(c, p, co, y, roll, heap, float(9) + jolt * 1.5);
    const { hx, hy, rot } = mount;
    setMount(hx, hy, 3.3, rot, lerp(roll * 0.8, hx, 0.4), lerp(y - 3, hy, 0.4) + 1, 2.7, 0);
    setBack(roll * 0.5 - 2.2 * f, y - 2.4, 3.8, -0.3 * f);
    return setEyes(hx + 3.3 * on(0.2), hy, 1.35 * seen(0.2));
  },
};

function golemHead(c: Ctx, p: PetPose, co: Coat, y: number, roll: number, heap: number, loose: number) {
  const { f, e } = p;
  const hx = lerp(roll + (0.9 + p.look * 0.6 + p.drag * 0.6 + p.sniff * 1.2) * f, 0.6 * f, heap);
  const hy = lerp(
    y - 6.2 + loose + p.sniff * 1.6 - p.pat * 0.5 + p.stretch * -0.8 + e * 0.6,
    -7.4 + p.breath * 0.12,
    heap,
  );
  const rot = (p.look * 0.14 + p.sniff * 0.2) * f + roll * 0.03 + heap * 0.16;
  stone(c, hx, hy, 3.5, 2.9, rot, co.body);
  c.save();
  c.translate(hx, hy);
  c.rotate(rot);
  if (!lite) oval(c, -0.8, -2.6, 1.7, 0.75, "#7fae5a", -0.1);
  if (facesUs()) {
    // Two lights deep under a brow.
    for (const s of SIDES) {
      const at = (0.65 + s * 1.35) / 3.5;
      const k = Math.min(1, seen(at));
      if (k < 0.2) continue;
      const x = 3.5 * on(at);
      const open = 1 - Math.min(0.88, p.shut);
      // Cut crystals set in the rock, lit from inside.
      const w = 0.86 * k;
      const h = 1.02 * open;
      if (!lite)
        poly(c, celShade(co.dark, 0.3), x - w * 1.3, 0.1, x, 0.1 - h * 1.35, x + w * 1.3, 0.1, x, 0.1 + h * 1.35);
      poly(c, co.accent, x - w, 0.1, x, 0.1 - h, x + w, 0.1, x, 0.1 + h);
      if (!lite && open > 0.4) {
        poly(c, lighten(co.accent, 0.55), x - w, 0.1, x, 0.1 - h, x + w * 0.1, 0.1);
        poly(c, shade(co.accent, -0.16), x + w, 0.1, x, 0.1 + h, x + w * 0.1, 0.1);
      }
    }
    const brow = 0.3 - clamp01(p.wag) * 0.5;
    const x = 3.5 * on(0.18);
    // The brow is a ledge of the same stone.
    stroke(
      c,
      celShade(co.body, 0.36),
      0.8,
      x - 2.2 * lerp(0.9, 1, f),
      -1.5 - brow * 0.4,
      x,
      -1.35 + brow,
      x + 2.1,
      -1.5 - brow * 0.4,
    );
    arc3(c, celShade(co.body, 0.5), 0.6, x - 0.9, 1.55, x, 2.1 + p.yawn * 0.7, x + 0.9, 1.55);
  }
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
  mount.rot = rot;
}

// ---------------------------------------------------------------------------------------------
// Robot vacuum

const vacuum: PetArt = {
  width: 6.8,
  draw(c, p, co) {
    // A disc that hums along flat, turns on the spot, noses into corners and spins when it is pleased.
    turnFace(p, 0.55);
    const glad = p.wag > 0.7 && p.walk < 0.1 && p.t ? 1 : 0;
    const spin = glad * p.t * 0.012 + p.groom * (p.t / 300) + p.stretch * (p.t / 500);
    const hum = p.t && p.nap < 0.5 ? Math.sin(p.t / 24) * 0.07 * (0.4 + p.walk) : 0;
    // On its springs: nose down to brake, up to set off, a jolt over each joint.
    const jolt = Math.max(0, Math.sin(p.roll / 10)) ** 14 * 0.7 * p.walk;
    const y = -2.9 + hum - jolt - p.hop * 0.5 + p.nap * 0.4;
    // Working a patch it goes round in a small ring.
    const ring = p.groom * (p.t ? p.t / 300 : 0);
    const x = Math.cos(ring) * 2.6 * p.groom + p.sniff * (p.t ? Math.abs(Math.sin(p.t / 210)) * 1.4 : 0) * p.f;
    const z = Math.sin(ring) * 1.4 * p.groom;
    c.save();
    c.translate(x, z);
    // Where its nose is round the rim: 0 to the right, a quarter toward us.
    const nose = (p.head >= -Math.PI && p.head <= Math.PI ? p.head : 0) + spin;
    // The side brush whirls at the front corner.
    if (!lite) {
      const bx = Math.cos(nose + 0.7) * 6;
      const by = -0.5 + Math.sin(nose + 0.7) * 2.6;
      const w = p.t ? (p.t / (p.nap > 0.5 ? 1e9 : 70)) % TAU : 0;
      for (let i = 0; i < 3; i++)
        stroke(c, co.dark, 0.5, bx, by, bx + Math.cos(w + (i / 3) * TAU) * 2, by + Math.sin(w + (i / 3) * TAU) * 0.8);
      // Specks drawn in under it.
      if (p.walk > 0.2 || p.groom > 0.2)
        for (let i = 0; i < 3; i++) {
          const q = 1 - ((p.t / 420 + i / 3) % 1);
          oval(
            c,
            Math.cos(nose + (i - 1) * 0.4) * (5 + q * 4),
            Math.sin(nose + (i - 1) * 0.4) * (2.2 + q * 1.6) - 0.3,
            0.35 * q + 0.1,
            0.3 * q + 0.1,
            "#9a8f80",
          );
        }
    }
    c.translate(0, y);
    c.rotate(-p.tip * 0.07 * p.f);
    // Its wall, then its top.
    const top = -1.5;
    c.fillStyle = celShade(co.dark, 0.12);
    c.beginPath();
    c.ellipse(0, 1.6, 6.5, 2.9, 0, 0, Math.PI);
    c.lineTo(-6.5, -1.4);
    c.lineTo(6.5, -1.4);
    c.fill();
    c.fillStyle = co.dark;
    c.beginPath();
    c.ellipse(0, 1.1, 6.5, 2.9, 0, 0, Math.PI);
    c.lineTo(-6.5, -0.4);
    c.lineTo(6.5, -0.4);
    c.fill();
    oval(c, 0, top, 6.6, 3.1, celShade(co.body, 0.18));
    oval(c, -0.25, top - 0.25, 6.2, 2.8, co.body);
    if (!lite) {
      // The seam of its lid turns with it.
      const a = nose + Math.PI;
      c.strokeStyle = celShade(co.body, 0.22);
      c.lineWidth = 0.45;
      c.beginPath();
      c.ellipse(-0.1, top - 0.2, 5, 2.2, 0, 0, TAU);
      c.stroke();
      stroke(
        c,
        celShade(co.body, 0.22),
        0.5,
        Math.cos(a - 0.5) * 5,
        -0.8 + Math.sin(a - 0.5) * 2.2,
        Math.cos(a - 0.5) * 2.4,
        -0.8 + Math.sin(a - 0.5) * 1.05,
      );
      stroke(
        c,
        celShade(co.body, 0.22),
        0.5,
        Math.cos(a + 0.5) * 5,
        -0.8 + Math.sin(a + 0.5) * 2.2,
        Math.cos(a + 0.5) * 2.4,
        -0.8 + Math.sin(a + 0.5) * 1.05,
      );
    }
    // The turret looks round for itself.
    const pop = p.look * 0.4 + p.pat * 0.5 + p.hop * 0.8;
    const ty = -3.2 - pop;
    c.fillStyle = co.dark;
    c.beginPath();
    c.roundRect(-2.6, ty - 1, 5.2, 2 + pop, 1);
    c.fill();
    oval(c, 0, ty - 1, 2.6, 1.15, co.belly);
    const scan = p.t && p.nap < 0.5 ? Math.sin(p.t / 260) * 1.6 : 0;
    oval(c, scan, ty + 0.1, 0.55, 0.4, p.nap > 0.5 ? celShade(co.accent, 0.5) : co.accent);
    // Its face on the bumper: two bars of light, sliding round with its nose.
    const front = Math.sin(nose + (Math.PI / 2 - 0.58) * (1 - Math.abs(Math.sin(nose))));
    if (front > 0.05 || Math.cos(p.head) > 0.99) {
      const at = clamp(Math.cos(nose) * 0.44, -0.7, 0.7);
      // A dark visor let into the bumper.
      const rim = (u: number) => 1.2 + Math.sqrt(Math.max(0, 1 - u * u)) * 2;
      const u0 = Math.max(-0.97, at - 0.46);
      const u1 = Math.min(0.97, at + 0.46);
      c.strokeStyle = "#1c2230";
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(u0 * 6.3, rim(u0) - 0.9);
      c.quadraticCurveTo(at * 6.3, rim(at) - 0.5, u1 * 6.3, rim(u1) - 0.9);
      c.stroke();
      const lit = p.nap > 0.5 ? (p.t ? 0.35 + 0.25 * Math.sin(p.t / 700) : 0.4) : 1;
      const alpha = c.globalAlpha;
      c.globalAlpha = alpha * lit;
      for (const s of SIDES) {
        const u = at + s * 0.23;
        if (Math.abs(u) > 0.96) continue;
        const ex = u * 6.4;
        const ey = rim(u) - 0.75;
        const open = 1 - Math.min(0.84, p.shut);
        c.fillStyle = co.accent;
        c.beginPath();
        c.roundRect(ex - 0.6, ey - 0.9 * open, 1.2, 1.8 * open, 0.55 * open);
        c.fill();
      }
      if (p.nap < 0.5)
        arc3(
          c,
          co.accent,
          0.45,
          at * 6.4 - 0.5,
          rim(at) - 0.5,
          at * 6.4,
          rim(at) + 0.1 + p.yawn,
          at * 6.4 + 0.5,
          rim(at) - 0.5,
        );
      c.globalAlpha = alpha;
    }
    c.restore();
    setMount(x, y + z - 2.4 - pop, 4.2, 0, x, y + z + 1, 5, 0);
    setBack(x - 2.4 * p.f, y + z - 2.2, 3.2, 0);
    const ax = clamp(Math.cos(nose) * 0.44, -0.7, 0.7);
    return setEyes(x + ax * 6.4, y + z + 2.3, 1.5);
  },
};

export const MORE_THINGS = {
  cactus,
  snowman,
  gingerbread,
  pumpkin,
  wayang,
  golem,
  "robot-vacuum": vacuum,
} satisfies Record<string, PetArt>;
