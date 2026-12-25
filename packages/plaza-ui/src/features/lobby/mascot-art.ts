import type { MascotId } from "@plaza/contracts";
import { arc3, celShade, lighten, lite, oval, poly, SIDES, stroke, TAU, vol } from "./figure-pets-kit";
import { soft } from "./figure-pets-shapes";
import { drawParadiseMark, MARK_RED } from "./paradise-mark";
import { clamp01, lerp, smoothstep } from "./procedural";

/**
 * The Pipe-Bots, the company's own mascots, in the lobby's flat style: a head that is a steel pipe tee lying
 * level with a socket at either end, a black screen for a face, a ribbed white helmet, a small grey body in a
 * shirt or a hi-vis vest. One drawing serves the companions (`figure-pets-mascots.ts`) and the characters who
 * stand in the rooms (`mascots.ts`): both hand it a `BotPose`. The feet are at 0, 0; it is about 27 tall.
 *
 * True to the design made for the company: keep the tee, the yellow eyes on black, the helmet's clips and its
 * mark (the Paradise house on Pipo's, a plain CT on Flo's, a plain OTV on Flavo's).
 */

type Ctx = CanvasRenderingContext2D;

export type BotFace =
  | "eyes"
  | "happy"
  | "wink"
  | "think"
  | "calm"
  | "closed"
  | "wow"
  | "firm"
  | "shades"
  | "dizzy"
  | "loading"
  | "low"
  | "full";
export type BotProp = "thumb" | "mug" | "clip" | "wrench" | "book" | null;
export type BotColours = { steel: string; cloth: string; deep: string; light: string };

export type BotPose = {
  who: MascotId;
  /** The clock in ms, 0 when motion is off. */
  t: number;
  /** Which way the head points, radians: 0 at us, positive to the right, past a quarter turn away from us. */
  yaw: number;
  /** The body's side showing, 0..1, and whether it points at us (1) or away (-1). */
  f: number;
  e: number;
  /** Feet on the floor and how high each is lifted: left x, y, z, right x, y, z. */
  feet: ArrayLike<number>;
  /** Up and down, the lean of the body and the tilt of the head over it. */
  bob: number;
  lean: number;
  tilt: number;
  /** Sat down on the floor, 0..1. */
  sit: number;
  /** Hands: how far each is raised, 0 hanging .. 1 beside the helmet, and how far it swings, about -1..1. */
  upL: number;
  upR: number;
  swing: number;
  /** What the left hand holds up, and how far, 0..1. */
  prop: BotProp;
  hold: number;
  face: BotFace;
  /** How far through what the face shows (a bar filling, a spiral turning), 0..1. */
  k: number;
  /** Where it looks, about -1..1, its lids 0 open .. 1 shut, its mouth 0 shut .. 1 open. */
  look: number;
  shut: number;
  talk: number;
};

const WHITE = "#f7f6f1";
const HELMET_SHADE = "#cfd2d6";
const SCREEN = "#15181e";
const LIMB = "#a7acb3";
const BLUE = "#1f63d6";
/** The head's middle over the feet, the tee's half thickness and half length. */
export const HEAD_Y = -16.4;
const R = 4.5;
const LONG = 9.7;

/** Across the head: a point `ahead` of its middle and `side` to its right, as it is turned. */
let sn = 0;
let cs = 1;
const at = (ahead: number, side: number): number => ahead * sn + side * cs;
const near = (ahead: number, side: number): number => ahead * cs - side * sn;

/** Where the head and the eyes ended up, for what is worn. */
export const botHead = { x: 0, y: 0, rot: 0, ex: 0, gap: 2, faces: true };

export function drawBot(c: Ctx, p: BotPose, co: BotColours): void {
  const { f, e, sit } = p;
  const back = e < -0.3;
  const y = p.bob + sit * 3.1;
  legs(c, p, co, y);
  c.save();
  c.translate(0, y);
  c.rotate(p.lean);
  if (back) head(c, p, co);
  else carried(c, p, co, false);
  const far = f > 0.3 ? 1 : 0;
  if (far) arm(c, p, co, 1);
  torso(c, p, co);
  if (back) carried(c, p, co, true);
  if (!back) head(c, p, co);
  if (!far) arm(c, p, co, 1);
  arm(c, p, co, -1);
  c.restore();
  const a = p.lean;
  const hx = botHead.x;
  botHead.x = hx * Math.cos(a) - botHead.y * Math.sin(a);
  botHead.y = y + botHead.y * Math.cos(a) + hx * Math.sin(a);
  botHead.rot += a;
}

function legs(c: Ctx, p: BotPose, co: BotColours, y: number) {
  const { f, sit } = p;
  const steel = lighten(co.steel, 0.12);
  for (const i of f > 0.3 ? [1, 0] : [0, 1]) {
    const s = i === 0 ? -1 : 1;
    const farLeg = i === 1 && f > 0.3;
    const tone = farLeg ? celShade(steel, 0.16) : steel;
    const hip = s * 2.05 * (1 - f * 0.6);
    const x = lerp(p.feet[i * 3]! + s * 0.55 * (1 - f), hip * 1.5 + 2.6 * f, sit);
    const fy = lerp(p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]!, 0.2, sit);
    // A short trouser of steel, wider at the ankle, over a round shoe of the same.
    c.fillStyle = tone;
    c.beginPath();
    c.moveTo(hip - 1.5, y - 5.4);
    c.quadraticCurveTo((hip + x) / 2 - 1.9, (y - 5 + fy) / 2, x - 1.7, fy - 1);
    c.quadraticCurveTo(x - 1.95, fy + 0.15, x - 0.6, fy + 0.15);
    c.lineTo(x + 0.9 + 0.7 * f, fy + 0.15);
    c.quadraticCurveTo(x + 2 + 0.9 * f, fy + 0.1, x + 1.7 + 0.4 * f, fy - 1.2);
    c.quadraticCurveTo((hip + x) / 2 + 1.8, (y - 5 + fy) / 2, hip + 1.5, y - 5.4);
    c.fill();
    if (!lite) arc3(c, celShade(tone, 0.26), 0.4, x - 1.8, fy - 1.5, x + 0.2, fy - 0.9, x + 2 + 0.4 * f, fy - 1.6);
  }
}

const TRUNK = [
  -0.62, -1.04, -0.98, -0.72, -0.94, 0.2, -1.04, 0.92, 0, 1.12, 1.04, 0.92, 0.94, 0.2, 0.98, -0.72, 0.62, -1.04,
] as const;

function torso(c: Ctx, p: BotPose, co: BotColours) {
  const { f, e } = p;
  const w = 4.6 * lerp(1, 0.84, f);
  const steel = lighten(co.steel, 0.06);
  const vest = p.who !== "pipo";
  const back = e < -0.3;
  const m = 1.5 * f;
  if (!lite) soft(c, celShade(vest ? steel : co.cloth, 0.3), TRUNK, 0.25, -7.8, w, 3.8);
  soft(c, vest ? steel : co.cloth, TRUNK, 0, -8, w, 3.7);
  // The hips, a belt of steel.
  soft(c, celShade(steel, 0.1), TRUNK, 0, -5.1, w * 0.92, 1.05);
  c.save();
  c.beginPath();
  c.ellipse(0, -8, w * 1.02, 4, 0, 0, TAU);
  c.rect(-w * 1.05, -8, w * 2.1, 2.3);
  c.clip();
  if (vest) {
    // The vest: open at the neck in a v, zipped below, two grey bands down and one round.
    c.fillStyle = co.cloth;
    c.fillRect(-w * 0.82, -12.4, w * 1.64, 7.2);
    if (!back) poly(c, steel, m - 2, -12.4, m + 2, -12.4, m, -8.2);
    c.fillStyle = "#b9bec5";
    c.fillRect(-w, -7.5, w * 2, 1.25);
    for (const s of SIDES) {
      const x = back ? s * 2 : m + s * lerp(2.3, 1.9, f);
      c.fillRect(x - 0.6, -12.4, 1.2, 5);
    }
    if (!back && !lite) stroke(c, celShade(co.cloth, 0.3), 0.35, m, -8.2, m, -5);
  } else if (!back) {
    // The work shirt: a collar over a grey neck, a buttoned front, a pocket.
    poly(c, steel, m - 1.7, -12.4, m + 1.7, -12.4, m, -9.4);
    const collar = lighten(co.cloth, 0.12);
    poly(c, collar, m - 2.6, -12.2, m - 1.2, -12.2, m, -9.3, m - 1.5, -9.2);
    poly(c, collar, m + 2.6, -12.2, m + 1.2, -12.2, m, -9.3, m + 1.5, -9.2);
    if (!lite) {
      stroke(c, celShade(co.cloth, 0.4), 0.35, m, -9.3, m, -4.6);
      stroke(c, celShade(co.cloth, 0.34), 0.35, m + 1.6, -7.8, m + 3.1, -7.8);
    }
  } else if (!lite) stroke(c, celShade(co.cloth, 0.26), 0.4, -w, -10.4, w, -10.4);
  c.restore();
  if (vest || back) return;
  // The ID badge, clipped on and swinging a little.
  const swing = p.t ? Math.sin(p.t / 420) * 0.04 + p.swing * 0.12 : 0;
  c.save();
  c.translate(m - 0.1, -9.1);
  c.rotate(swing);
  stroke(c, "#2b3038", 0.5, 0, -0.2, 0, 0.6);
  c.fillStyle = "#fbfbf8";
  c.beginPath();
  c.roundRect(-0.95, 0.4, 1.9, 2.3, 0.35);
  c.fill();
  c.fillStyle = "#3a4250";
  c.fillRect(-0.55, 0.85, 1.1, 0.85);
  c.restore();
}

/** An arm: a sleeve (Pipo's shirt has them), a grey forearm, a mitten. `s` -1 its left on our left. */
function arm(c: Ctx, p: BotPose, co: BotColours, s: -1 | 1) {
  const { f, who } = p;
  const farArm = s > 0 && f > 0.3;
  const holds = s < 0 && p.prop !== null ? p.hold : 0;
  const up = Math.max(s < 0 ? p.upL : p.upR, 0);
  const steel = farArm ? celShade(LIMB, 0.16) : LIMB;
  const x0 = s * 4.1 * lerp(1, 0.4, f) + (farArm ? 1 : -0.4) * f;
  const y0 = -10.4;
  // Hanging a little out from the body, swung by the walk; up beside the helmet; or before the chest, holding.
  const swing = p.swing * s * 1.9;
  let hx = x0 + s * lerp(1.6, 0.5, f) + swing * f + 0.4 * f;
  let hy = -5.6 - Math.abs(swing) * 0.3;
  hx = lerp(hx, s * lerp(10.6, 7.6, f) + (p.t && up > 0.5 ? Math.sin(p.t / 120) * 0.9 : 0), up);
  hy = lerp(hy, -16.4, up);
  hx = lerp(hx, s * 6.8 + 3.4 * f, holds);
  hy = lerp(hy, -8.4, holds);
  const ex = lerp((x0 + hx) / 2 + s * 0.9, s * 7.4 * lerp(1, 0.8, f), up);
  const ey = lerp((y0 + hy) / 2, -10, up);
  const sleeve = who === "pipo";
  limb(c, steel, x0, y0, ex, ey, hx, hy, 1.2, 1.1);
  if (sleeve) {
    const cloth = farArm ? celShade(co.cloth, 0.22) : co.cloth;
    limb(c, cloth, x0, y0, lerp(x0, ex, 0.7), lerp(y0, ey, 0.7), lerp(ex, hx, 0.45), lerp(ey, hy, 0.45), 1.55, 1.6);
    if (!lite) {
      const cx = lerp(ex, hx, 0.45);
      const cy = lerp(ey, hy, 0.45);
      const a = Math.atan2(hy - ey, hx - ex) + Math.PI / 2;
      stroke(
        c,
        lighten(cloth, 0.18),
        0.55,
        cx - Math.cos(a) * 1.6,
        cy - Math.sin(a) * 1.6,
        cx + Math.cos(a) * 1.6,
        cy + Math.sin(a) * 1.6,
      );
    }
  }
  if (holds > 0.35) held(c, p, hx, hy, smoothstep((holds - 0.35) / 0.4));
  vol(c, hx, hy, 1.55, 1.45, steel);
  if (holds > 0.5 && p.prop === "thumb") return;
  // A thumb on the mitten.
  if (!lite) oval(c, hx - s * 0.9, hy - 0.9, 0.6, 0.8, steel, s * 0.5);
}

function limb(
  c: Ctx,
  fill: string,
  x0: number,
  y0: number,
  mx: number,
  my: number,
  x1: number,
  y1: number,
  w0: number,
  w1: number,
) {
  for (let i = lite ? 1 : 0; i < 2; i++) {
    c.strokeStyle = i === 0 ? celShade(fill, 0.26) : fill;
    c.lineWidth = (w0 + w1) * (i === 0 ? 1 : 0.86);
    c.beginPath();
    c.moveTo(x0, y0);
    c.quadraticCurveTo(mx + (i === 0 ? 0.2 : 0), my + (i === 0 ? 0.3 : 0), x1, y1);
    c.stroke();
  }
}

/** What Flo and Flavo have with them always: her pipe under an arm, his handwheel at the hip. */
function carried(c: Ctx, p: BotPose, _co: BotColours, over: boolean) {
  if (p.who === "pipo") return;
  const { f } = p;
  const s = over ? -1 : 1;
  if (p.who === "flo") {
    c.save();
    // Its red end up and out, clear of the head.
    c.translate(s * lerp(6, -3.1, f), -6.7);
    c.rotate(s * lerp(1.02, -1.02, f) + p.swing * 0.05);
    // A length of black pipe with a red cap.
    c.fillStyle = "#23262d";
    c.beginPath();
    c.roundRect(-1.75, -6.2, 3.5, 11.4, 0.7);
    c.fill();
    if (!lite) stroke(c, "#4a505b", 0.7, -0.7, -5, -0.7, 4.4);
    c.fillStyle = "#d8281f";
    c.beginPath();
    c.roundRect(-1.95, -7.2, 3.9, 2.4, 0.6);
    c.fill();
    oval(c, 0, -7.1, 1.95, 0.72, "#f0503f");
    c.restore();
    return;
  }
  wheel(c, s * lerp(6.4, -3.4, f), -7, 3.1, lerp(1, 0.62, f), p.t ? p.t / 1_600 + p.swing * 0.2 : 0);
}

/** A valve's handwheel, five spokes to a hub. */
function wheel(c: Ctx, x: number, y: number, r: number, across: number, turn: number) {
  c.save();
  c.translate(x, y);
  c.scale(across, 1);
  c.rotate(turn);
  for (let i = lite ? 1 : 0; i < 2; i++) {
    c.strokeStyle = i === 0 ? celShade(BLUE, 0.34) : BLUE;
    const o = i === 0 ? 0.25 : 0;
    c.lineWidth = 1.05;
    c.beginPath();
    c.arc(o, o, r, 0, TAU);
    c.stroke();
    c.lineWidth = 0.8;
    c.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU;
      c.moveTo(o, o);
      c.quadraticCurveTo(
        Math.cos(a + 0.35) * r * 0.55 + o,
        Math.sin(a + 0.35) * r * 0.55 + o,
        Math.cos(a) * r + o,
        Math.sin(a) * r + o,
      );
    }
    c.stroke();
  }
  oval(c, 0, 0, 0.95, 0.95, lighten(BLUE, 0.16));
  oval(c, 0, 0, 0.4, 0.4, celShade(BLUE, 0.4));
  c.restore();
}

/** What a hand holds up, about (x, y), grown to `k`. */
function held(c: Ctx, p: BotPose, x: number, y: number, k: number) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  switch (p.prop) {
    case "thumb":
      // A fist with its thumb up, big as a sign.
      c.fillStyle = celShade(LIMB, 0.24);
      c.beginPath();
      c.roundRect(-2, -1.6, 4.2, 3.7, 1.3);
      c.fill();
      c.fillStyle = LIMB;
      c.beginPath();
      c.roundRect(-2.1, -1.8, 4, 3.5, 1.3);
      c.roundRect(-1.9, -4.7, 1.8, 4.2, 0.9);
      c.fill();
      if (!lite) for (const d of [-0.7, 0.3, 1.2]) stroke(c, celShade(LIMB, 0.3), 0.3, -0.1, d, 1.8, d);
      break;
    case "mug":
      c.strokeStyle = "#e8e8e4";
      c.lineWidth = 0.8;
      c.beginPath();
      c.arc(-2.5, -1.6, 1.15, 0, TAU);
      c.stroke();
      c.fillStyle = WHITE;
      c.beginPath();
      c.roundRect(-2, -3.6, 4, 4, 0.7);
      c.fill();
      oval(c, 0, -3.6, 2, 0.62, "#5a3a2a");
      if (p.t && !lite)
        for (const i of [0, 1]) {
          const q = (p.t / 1_700 + i * 0.5) % 1;
          const s = Math.sin(q * 6 + i * 2) * 0.6;
          arc3(
            c,
            `rgba(255,255,255,${0.8 * (1 - q)})`,
            0.5,
            i - 0.5 + s,
            -4.6 - q * 2.4,
            i - 0.2 - s,
            -5.6 - q * 2.4,
            i - 0.5 + s,
            -6.6 - q * 2.4,
          );
        }
      break;
    case "clip":
      c.rotate(-0.14);
      c.fillStyle = "#7a5233";
      c.beginPath();
      c.roundRect(-2.6, -5.4, 5.2, 6.4, 0.5);
      c.fill();
      c.fillStyle = "#fbfaf4";
      c.fillRect(-2.1, -4.6, 4.2, 5.1);
      c.fillStyle = "#9aa1ab";
      c.beginPath();
      c.roundRect(-1.1, -5.9, 2.2, 1.2, 0.4);
      c.fill();
      if (!lite) for (let i = 0; i < 4; i++) stroke(c, "#8d95a3", 0.35, -1.5, -3.8 + i, i === 3 ? 0.4 : 1.5, -3.8 + i);
      break;
    case "wrench":
      c.rotate(-0.24);
      c.strokeStyle = "#59626e";
      c.lineWidth = 1.25;
      c.beginPath();
      c.moveTo(0, 1.4);
      c.lineTo(0, -4);
      c.stroke();
      c.lineWidth = 1.15;
      c.beginPath();
      c.arc(0, -5.3, 1.45, 2.2, TAU + 0.95);
      c.stroke();
      break;
    case "book":
      c.rotate(0.05);
      soft(c, "#a3262b", BOOK, 0, -2.2, 3.6, 3);
      soft(c, "#d23a3a", BOOK, 0, -2.6, 3.5, 2.8);
      stroke(c, "#fbfaf4", 0.7, -3, -5.2, 0, -4.4, 3, -5.2);
      stroke(c, "#8a1f24", 0.4, 0, -4.4, 0, 0.1);
      if (!lite) stroke(c, "#ffe2dc", 0.4, 0.9, -2.8, 2.5, -3);
      break;
  }
  c.restore();
}
const BOOK = [-1.05, -0.9, -0.5, -0.86, 0, -0.62, 0.5, -0.86, 1.05, -0.9, 1.05, 0.8, 0, 1.1, -1.05, 0.8] as const;

// ---------------------------------------------------------------------------------------------
// The head

function head(c: Ctx, p: BotPose, co: BotColours) {
  sn = Math.sin(p.yaw);
  cs = Math.cos(p.yaw);
  const x = p.f * 0.7;
  c.save();
  c.translate(x, HEAD_Y);
  c.rotate(p.tilt);
  // The socket further from us, the tee between, the nearer one with its open end.
  const first = near(0, 1) < near(0, -1) ? 1 : -1;
  socket(c, co, first);
  barrel(c, co);
  socket(c, co, first === 1 ? -1 : 1);
  const faces = cs > 0.16;
  const m = at(4.3, 0);
  const w = 5.15 * Math.max(0.18, cs) + 0.5 * Math.abs(sn);
  if (faces) screen(c, p, co, m, w);
  helmet(c, p);
  c.restore();
  botHead.x = x;
  botHead.y = HEAD_Y;
  botHead.rot = p.tilt;
  botHead.ex = m;
  botHead.gap = w * 0.46;
  botHead.faces = faces;
}

/** Steel lying level: a tone, its light above the middle, its shade below. */
function pipe(c: Ctx, tone: string, x0: number, x1: number, r: number) {
  const l = Math.min(x0, x1);
  const w = Math.abs(x1 - x0);
  c.fillStyle = tone;
  c.fillRect(l, -r, w, r * 2);
  if (lite) return;
  c.fillStyle = lighten(tone, 0.3);
  c.fillRect(l, -r * 0.68, w, r * 0.36);
  c.fillStyle = celShade(tone, 0.2);
  c.fillRect(l, r * 0.36, w, r * 0.34);
  c.fillStyle = celShade(tone, 0.36);
  c.fillRect(l, r * 0.7, w, r * 0.3);
}

/** One end: a collar, a neck and the bell, `s` 1 to its right. Its bore shows when it points our way. */
function socket(c: Ctx, co: BotColours, s: -1 | 1) {
  const open = near(0, s) > 0;
  const thin = Math.abs(sn);
  const a = at(0, s * 4.6);
  const b = at(0, s * 6.6);
  const d = at(0, s * LONG);
  const big = R * 1.16;
  pipe(c, co.steel, a, b, R * 0.98);
  // The bell, its back edge curved as a ring seen at a slant is.
  const back = big * thin * 0.42;
  if (!lite) oval(c, b, 0, back + 0.3, big, celShade(co.steel, 0.4));
  pipe(c, lighten(co.steel, 0.07), b, d, big);
  const e = big * thin * 0.42 + 0.25;
  if (!lite && thin < 0.3) {
    // Square on, the bell's lip and groove are two lines round it.
    const g = celShade(co.steel, 0.34);
    stroke(c, g, 0.35, lerp(b, d, 0.24), -big, lerp(b, d, 0.24), big);
    stroke(c, g, 0.35, lerp(b, d, 0.72), -big, lerp(b, d, 0.72), big);
  }
  oval(c, d, 0, e, big, open ? lighten(co.steel, 0.24) : co.steel);
  if (!open) {
    if (!lite) {
      // Round the far side: the same bands carried to the rim.
      c.save();
      c.beginPath();
      c.ellipse(d, 0, e, big, 0, 0, TAU);
      c.clip();
      pipe(c, lighten(co.steel, 0.07), d - e, d + e, big);
      c.restore();
    }
    return;
  }
  if (e < 0.6) return;
  oval(c, d, 0, e * 0.76, big * 0.8, "#1b1e24");
  if (!lite) oval(c, d - s * e * 0.12, big * 0.16, e * 0.5, big * 0.5, "#30353e");
  // The groove round the bell.
  if (!lite) {
    c.strokeStyle = celShade(co.steel, 0.42);
    c.lineWidth = 0.4;
    c.beginPath();
    c.ellipse(
      lerp(b, d, 0.42),
      0,
      e * 0.96,
      big * 0.99,
      0,
      s * cs > 0 ? Math.PI / 2 : -Math.PI / 2,
      s * cs > 0 ? (3 * Math.PI) / 2 : Math.PI / 2,
    );
    c.stroke();
  }
}

/** The body of the tee: fuller than the pipe, rounded before where the screen sits. */
function barrel(c: Ctx, co: BotColours) {
  const w = 5.6 * Math.abs(cs) + 3.1 * Math.abs(sn);
  const m = at(1.1, 0);
  const r = R * 1.1;
  const box = () => {
    c.beginPath();
    c.roundRect(m - w, -r, w * 2, r * 2.32, 2.9);
  };
  c.fillStyle = celShade(co.steel, 0.22);
  box();
  c.fill();
  if (lite) return;
  c.save();
  c.clip();
  c.fillStyle = lighten(co.steel, 0.04);
  c.fillRect(m - w, -r, w * 2, r * 1.94);
  c.fillStyle = lighten(co.steel, 0.26);
  c.fillRect(m - w, -r * 0.7, w * 2, r * 0.34);
  c.restore();
}

function helmet(c: Ctx, p: BotPose) {
  const y = -R * 0.8;
  const w = 6.1;
  const dome = (g: number, d: number) => {
    c.beginPath();
    c.moveTo(-w * g + d, y);
    c.bezierCurveTo(-w * 1.06 * g + d, y - 5.2 * g, -w * 0.62 * g + d, y - 8.5 * g, d, y - 8.6 * g);
    c.bezierCurveTo(w * 0.62 * g + d, y - 8.5 * g, w * 1.06 * g + d, y - 5.2 * g, w * g + d, y);
    c.closePath();
  };
  c.fillStyle = lite ? WHITE : HELMET_SHADE;
  dome(1, 0);
  c.fill();
  if (!lite) {
    c.fillStyle = WHITE;
    dome(0.93, -0.35);
    c.fill();
    // Three ribs from the brim over the crown to the back.
    c.strokeStyle = "#b4b9c0";
    c.lineWidth = 0.42;
    c.beginPath();
    for (const s of [-0.42, 0.42]) {
      const x0 = at(w * 0.92, s * 4);
      const x1 = at(-w * 0.4, s * 3.2);
      c.moveTo(x0, y - 0.6 - Math.max(0, near(1, 0)) * 0.2);
      c.quadraticCurveTo(lerp(x0, x1, 0.2) * 1.02, y - 7.6, at(0, s * 3.6), y - 8.4);
    }
    c.stroke();
  }
  // The brim: a peak where the face points, a narrow rim behind.
  const bx = at(1.9, 0);
  const peak = 0.6 + Math.max(0, cs) * 0.75;
  if (!lite) oval(c, bx, y + 0.65, w * 1.08, 1.15 + peak * 0.5, "#a9aeb6");
  oval(c, bx, y + 0.1, w * 1.1, 0.95 + peak * 0.5, WHITE);
  if (lite) return;
  arc3(c, "#c3c8ce", 0.4, bx - w * 0.9, y - 0.3, bx, y - 1.15 + peak * 0.4, bx + w * 0.9, y - 0.3);
  // Clips where the harness goes in, and the mark on the front of one side.
  for (const a of [-62, -90, 34, 62]) {
    const r = (a * Math.PI) / 180;
    if (near(Math.cos(r), Math.sin(r)) < 0.2) continue;
    const x = at(Math.cos(r), Math.sin(r)) * w * 0.95;
    const k = near(Math.cos(r), Math.sin(r));
    c.fillStyle = "#eceded";
    c.strokeStyle = "#b4b9c0";
    c.lineWidth = 0.35;
    c.beginPath();
    c.roundRect(x - 1.05 * k, y - 1.75, 2.1 * k, 1.35, 0.3);
    c.fill();
    c.stroke();
  }
  const r = (-22 * Math.PI) / 180;
  const k = near(Math.cos(r), Math.sin(r));
  if (k > 0.25) {
    c.save();
    c.translate(at(Math.cos(r), Math.sin(r)) * w * 0.86, y - 3);
    c.scale(clamp01(k * 1.1), 1);
    brand(c, p.who);
    c.restore();
  }
}

/** The mark on the helmet, about 0, 0. */
function brand(c: Ctx, who: MascotId) {
  if (who === "pipo") return drawParadiseMark(c, 0, 0, 2.7, MARK_RED);
  c.lineWidth = 0.62;
  c.strokeStyle = who === "flo" ? "#e0242b" : "#1f5fc4";
  c.beginPath();
  if (who === "flo") {
    c.arc(-1, 0, 0.92, 0.75, TAU - 0.75);
    c.moveTo(0.35, -0.9);
    c.lineTo(2.1, -0.9);
    c.moveTo(1.22, -0.9);
    c.lineTo(1.22, 0.95);
  } else {
    c.ellipse(-1.85, 0, 0.75, 0.9, 0, 0, TAU);
    c.moveTo(-0.75, -0.9);
    c.lineTo(0.75, -0.9);
    c.moveTo(0, -0.9);
    c.lineTo(0, 0.95);
    c.moveTo(1.05, -0.9);
    c.lineTo(1.75, 0.95);
    c.lineTo(2.45, -0.9);
  }
  c.stroke();
}

// ---------------------------------------------------------------------------------------------
// The screen

function screen(c: Ctx, p: BotPose, co: BotColours, x: number, w: number) {
  const h = 4.15;
  const y = 1.25;
  c.fillStyle = celShade(co.steel, 0.42);
  c.beginPath();
  c.roundRect(x - w - 0.35, y - h - 0.35, w * 2 + 0.7, h * 2 + 0.7, 2.5);
  c.fill();
  c.fillStyle = SCREEN;
  c.beginPath();
  c.roundRect(x - w, y - h, w * 2, h * 2, 2.2);
  c.fill();
  c.save();
  c.clip();
  c.translate(x, y + 0.35);
  c.scale(w / 5, 1.04);
  const light = p.face === "closed" ? celShade(co.light, 0.3) : co.light;
  face(c, p, light);
  c.restore();
  // Glass: one soft slant of light over a corner.
  if (!lite)
    poly(
      c,
      "rgba(255,255,255,0.08)",
      x + w * 0.35,
      y - h * 0.92,
      x + w * 0.85,
      y - h * 0.8,
      x + w * 0.35,
      y + h * 0.6,
      x + w * 0.05,
      y + h * 0.7,
    );
}

const GAP = 2.15;
function eyeAt(c: Ctx, x: number, y: number, w: number, h: number, light: string) {
  c.fillStyle = light;
  c.beginPath();
  c.roundRect(x - w, y - h, w * 2, h * 2, Math.min(w, h) * 0.86);
  c.fill();
}
function brow(c: Ctx, light: string, s: -1 | 1, y: number, tilt: number) {
  arc3(
    c,
    light,
    0.5,
    s * (GAP + 0.95),
    y + tilt * 0.5,
    s * GAP,
    y - 0.5 - tilt * 0.1,
    s * (GAP - 0.95),
    y - tilt * 0.5,
  );
}
function smile(c: Ctx, light: string, w: number, d: number, y = 2.2) {
  arc3(c, light, 0.52, -w, y, 0, y + d, w, y);
}

function face(c: Ctx, p: BotPose, light: string) {
  const t = p.t;
  const look = p.look * 0.75;
  const shut = clamp01(p.shut);
  switch (p.face) {
    case "low":
    case "full": {
      const full = p.face === "full";
      c.strokeStyle = "#f4f6f8";
      c.lineWidth = 0.45;
      c.beginPath();
      c.roundRect(-3, -1.7, 5.6, 3.4, 0.4);
      c.stroke();
      c.fillStyle = "#8fa6c0";
      c.fillRect(2.9, -0.7, 0.6, 1.4);
      const fill = full ? lerp(0.2, 1, p.k) : 0.24;
      if (full || !t || Math.sin(t / 260) > -0.3) {
        c.fillStyle = full ? "#2fc94a" : "#ee3a32";
        c.fillRect(-2.65, -1.35, 4.9 * fill, 2.7);
      }
      if (full) poly(c, "#fff27a", 0.2, -1.2, -0.9, 0.2, -0.1, 0.2, -0.5, 1.3);
      if (full) poly(c, "#fff27a", -0.3, 0, 0.7, -0.2, -0.45, 1.25);
      return;
    }
    case "loading": {
      c.strokeStyle = light;
      c.lineWidth = 0.42;
      c.strokeRect(-3.6, -1.2, 7.2, 1.7);
      c.fillStyle = light;
      const n = Math.floor(p.k * 8.99);
      for (let i = 0; i < n; i++) c.fillRect(-3.3 + i * 0.84, -0.9, 0.62, 1.1);
      for (let i = 0; i < 3; i++) if (!t || (t / 330) % 4 > i) oval(c, (i - 1) * 1.1, 1.9, 0.32, 0.32, light);
      return;
    }
    case "dizzy":
      for (const s of SIDES) {
        const a0 = t ? (t / 170) * s : 0;
        c.strokeStyle = light;
        c.lineWidth = 0.4;
        c.beginPath();
        for (let i = 0; i <= 34; i++) {
          const a = a0 + i * 0.4;
          const r = 0.12 + i * 0.045;
          const x = s * GAP + Math.cos(a) * r;
          const y = -0.4 + Math.sin(a) * r;
          if (i === 0) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.stroke();
        brow(c, light, s, -2.6, 0.5);
      }
      stroke(c, light, 0.45, -1.2, 2.3, -0.5, 1.8, 0.3, 2.4, 1.1, 1.9);
      return;
    case "shades": {
      // Pixel sunglasses, dropped in from above.
      const d = lerp(-6, 0, smoothstep(p.k * 4));
      c.fillStyle = light;
      for (const [x, y, w, h] of SHADES) c.fillRect(x, y + d, w, h);
      c.fillStyle = SCREEN;
      for (const s of [-2.6, 1.6]) c.fillRect(s, -0.7 + d, 0.5, 0.5);
      smile(c, light, 0.9, 0.6);
      return;
    }
    case "closed":
      for (const s of SIDES) stroke(c, light, 0.55, s * (GAP + 1), 0.1, s * (GAP - 1), 0.1);
      smile(c, light, 0.5, 0.3);
      return;
    case "calm":
      for (const s of SIDES) {
        stroke(c, light, 0.6, s * (GAP + 1.1), -0.1, s * (GAP - 1.1), 0.1);
        brow(c, light, s, -2, 0.2);
      }
      smile(c, light, 0.7, 0.6);
      return;
    case "happy":
      for (const s of SIDES) {
        arc3(c, light, 0.75, s * GAP - 1.15, 0.5, s * GAP, -1.7, s * GAP + 1.15, 0.5);
        brow(c, light, s, -2.7, 0.3);
      }
      c.fillStyle = light;
      c.beginPath();
      c.moveTo(-1.1, 1.6);
      c.quadraticCurveTo(0, 1.9, 1.1, 1.6);
      c.quadraticCurveTo(0, 3.7 + p.talk * 0.5, -1.1, 1.6);
      c.fill();
      return;
    case "wink":
      eyeAt(c, -GAP + look, -0.2, 0.95, 1.4 * (1 - shut), light);
      arc3(c, light, 0.6, GAP - 1.05, 0.2, GAP, -0.8, GAP + 1.05, 0.2);
      brow(c, light, -1, -2.5, 0.25);
      brow(c, light, 1, -2, -0.5);
      smile(c, light, 0.95, 0.85);
      return;
    case "think":
      eyeAt(c, -GAP + look, 0.1, 0.95, 0.85 * (1 - shut), light);
      eyeAt(c, GAP + look, -0.1, 0.9, 1.35 * (1 - shut), light);
      brow(c, light, -1, -1.8, 0);
      brow(c, light, 1, -2.9 + (t ? Math.sin(t / 600) * 0.15 : 0), 0.9);
      stroke(c, light, 0.5, -0.5, 2.5, 0.7, 2.1);
      return;
    default: {
      const firm = p.face === "firm";
      const wow = p.face === "wow";
      const h = (wow ? 1.7 : 1.55) * (1 - shut);
      for (const s of SIDES) {
        if (h > 0.25) eyeAt(c, s * GAP + look, -0.1, wow ? 1.2 : 1.1, h, light);
        else stroke(c, light, 0.5, s * GAP + look - 0.95, 0, s * GAP + look + 0.95, 0);
        brow(c, light, s, wow ? -2.95 : -2.5, firm ? -0.3 : 0.3);
      }
      if (p.talk > 0.12) oval(c, look * 0.5, 2.35, 0.75, 0.25 + p.talk * 0.75, light);
      else if (wow) oval(c, 0, 2.3, 0.5, 0.55, light);
      else smile(c, light, 0.75, 0.62);
    }
  }
}
const SHADES = [
  [-4.4, -1.5, 8.8, 0.8],
  [-3.9, -0.8, 3.3, 0.8],
  [0.6, -0.8, 3.3, 0.8],
  [-3.4, 0, 2.4, 0.7],
  [1, 0, 2.4, 0.7],
  [-2.8, 0.7, 1.2, 0.5],
  [1.6, 0.7, 1.2, 0.5],
] as const;
