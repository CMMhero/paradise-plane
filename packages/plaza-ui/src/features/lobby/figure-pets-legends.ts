import { onSkull, perching } from "./figure-pets-animals";
import type { Coat } from "./figure-pets-coats";
import {
  arc3,
  celShade,
  four,
  headMount,
  hookedBeak,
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
  spots,
  stroke,
  tableHead,
  TAU,
  vol,
} from "./figure-pets-draw";
import { atHead, headSeen, headSide, turnHead, type Head } from "./figure-pets-heads";
import { forelock, HAIR, horseMane, ruff } from "./figure-pets-home";
import { facesUs, INK, on, seen, turnFace } from "./figure-pets-kit";
import { LEGEND_HEADS as HEADS } from "./figure-pets-legend-heads";
import { soft, taper } from "./figure-pets-shapes";
import { beating, feathered, onFlank, type Wing } from "./figure-pets-wings";
import { clamp, clamp01, lerp, smoothstep } from "./procedural";

/**
 * Beasts of legend and of long ago. Each has one act of its own (sparks off a hoof, a stomp, plates that glow
 * in its sleep), drawn close round it and only close up (`lite` leaves them out).
 */

type Ctx = CanvasRenderingContext2D;

/** Seconds, in turns of `ms`, 0..1. */
const turnOf = (p: PetPose, ms: number, off = 0): number => (p.t ? (((p.t / ms + off) % 1) + 1) % 1 : off % 1);

const PINION: Wing = {
  arm: 3.4,
  fore: 5.4,
  hand: 3.6,
  prim: [9, 9.6, 1.3],
  sec: [8, 7.2, 1.3],
  slots: 0.8,
  thick: 1.6,
  rest: 0.1,
  high: 0.95,
};
/** Up off the back on the wing; laid along the flank on the ground. `s` -1 the near one. */
const wingOpen = (p: PetPose): number =>
  clamp01(Math.max(p.air, p.stretch, p.hop * 0.8, p.shake * 0.4, p.walk * p.run * 0.7));
function pinions(
  c: Ctx,
  p: PetPose,
  s: -1 | 1,
  x: number,
  y: number,
  size: number,
  prim: string,
  sec: string,
  over: string,
  arm: string,
) {
  const open = wingOpen(p);
  if (s > 0 && Math.max(1 - p.f, open) < 0.08) return;
  const far = s > 0 && !lite ? 0.18 : 0;
  onFlank(c, s, p.f, open, x, y, size, () =>
    feathered(
      c,
      PINION,
      beating(open, p.flap, (0.4 + p.beat * 0.6) * p.air),
      far ? celShade(prim, far) : prim,
      far ? celShade(sec, far) : sec,
      far ? celShade(over, far) : over,
      far ? celShade(arm, far) : arm,
    ),
  );
}

// ---------------------------------------------------------------------------------------------
// Horses of legend

const RAINBOW = ["#ff8fa3", "#ffc46b", "#fff08a", "#93e6a0", "#8cc8ff", "#c9a2ff"] as const;

/** Sparks struck by the hooves, a colour each, left hanging a moment behind it. */
function sparks(c: Ctx, p: PetPose) {
  if (lite || !p.t || p.walk < 0.25) return;
  for (let i = 0; i < 6; i++) {
    const k = turnOf(p, 620, i / 6);
    const s = Math.sin(k * Math.PI) * p.walk;
    const x = (-2.4 - k * 6.4 + (i % 3) * 2.6) * p.f + ((i % 3) - 1) * 2.4 * (1 - p.f);
    const y = -0.4 - Math.sin(k * 2.4) * (1.6 + (i % 2) * 1.8) - p.air * 6 - p.e * k * 5;
    star(c, x, y, 1.05 * s, RAINBOW[i]!);
  }
}
/** A four-pointed twinkle. */
function star(c: Ctx, x: number, y: number, r: number, fill: string) {
  if (r < 0.08) return;
  const q = r * 0.3;
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(x, y - r);
  c.lineTo(x + q, y - q);
  c.lineTo(x + r, y);
  c.lineTo(x + q, y + q);
  c.lineTo(x, y + r);
  c.lineTo(x - q, y + q);
  c.lineTo(x - r, y);
  c.lineTo(x - q, y - q);
  c.fill();
}

const unicornMane = (co: Coat) => (i: number) =>
  i % 3 === 0 ? co.accent : i % 3 === 1 ? co.dark : lighten(co.accent, 0.45);
const unicorn = four({
  face: HEADS.unicorn,
  len: 6.8,
  rh: 2.8,
  rs: 2.8,
  leg: 5,
  foot: "cloven",
  skin: "bare",
  tuck: 0.24,
  lw: 1.5,
  hr: 3.6,
  hx: 3,
  hy: -6.6,
  neck: [2.2, 1.8],
  ear: "leaf",
  earSize: 0.72,
  tail: { ...HAIR, len: 12, up: -0.2, w1: 3, tone: "accent", tip: "dark" },
  paw: "accent",
  under: (c, p) => sparks(c, p),
  nape: (c, p, co) => horseMane(c, p, unicornMane(co), 6.6),
  over(c, p, co, m) {
    forelock(c, m, p, co.accent, 0.8);
    onSkull(c, m, (r) => {
      // The horn, wound round with a paler thread, a glint going up it now and then.
      const x = r * atHead(0.42);
      const lean = 0.5 * headSide();
      const h = r * 1.5;
      const tx = x + Math.sin(lean) * h;
      const ty = -r * 0.72 - Math.cos(lean) * h;
      poly(c, "#ffd76a", x - r * 0.2, -r * 0.72, tx, ty, x + r * 0.2, -r * 0.66);
      if (lite) return;
      for (let i = 0; i < 3; i++) {
        const k = 0.16 + i * 0.24;
        const w = r * 0.18 * (1 - k);
        const px = lerp(x, tx, k);
        const py = lerp(-r * 0.7, ty, k);
        stroke(c, "#fff6d2", 0.42, px - w, py + 0.2, px + w, py - 0.35);
      }
      const g = turnOf(p, 3_400);
      if (p.t && g < 0.2)
        star(c, lerp(x, tx, g * 5), lerp(-r * 0.7, ty, g * 5), 1.5 * Math.sin(g * 5 * Math.PI), "#ffffff");
    });
  },
});

const pegasusMane = (co: Coat) => (i: number) => (i % 2 ? co.dark : lighten(co.dark, 0.3));
const pegasus = four({
  face: HEADS.pegasus,
  len: 7.2,
  rh: 3,
  rs: 3.2,
  leg: 4.8,
  foot: "hoof",
  skin: "bare",
  tuck: 0.2,
  lw: 1.7,
  hr: 3.7,
  hx: 3,
  hy: -6.2,
  neck: [2.5, 2],
  ear: "leaf",
  earSize: 0.72,
  tail: { ...HAIR, up: -0.2, tone: "dark" },
  paw: "accent",
  flies: true,
  under(c, p, co, _hx, _hy, sx, sy) {
    pinions(c, p, 1, sx + 1.4 * p.f + 1.6 * (1 - p.f), sy - 1.6, 1, co.dark, co.body, co.belly, co.body);
    if (lite || !p.t || p.air < 0.2) return;
    // A feather or two left on the air.
    for (let i = 0; i < 2; i++) {
      const k = turnOf(p, 1_700, i * 0.5);
      oval(
        c,
        (-4 - k * 8) * p.f + Math.sin(k * 9 + i) * 1.2,
        sy + k * 9 - 2,
        1.3,
        0.45,
        `rgba(255,255,255,${0.95 * (1 - k) * p.air})`,
        Math.sin(k * 9) * 0.9,
      );
    }
  },
  nape: (c, p, co) => horseMane(c, p, pegasusMane(co), 5.4),
  over(c, p, co, m) {
    forelock(c, m, p, co.dark, 0.8);
    pinions(
      c,
      p,
      -1,
      J.sx + 0.4 * p.f - 1.8 * (1 - p.f),
      J.sy - 1.2,
      1,
      co.dark,
      lighten(co.dark, 0.42),
      co.belly,
      co.belly,
    );
  },
});

const griffin = four({
  face: HEADS.griffin,
  len: 7.2,
  rh: 3,
  rs: 3.4,
  leg: 3.7,
  tuck: 0.24,
  lw: 1.9,
  hr: 3.9,
  hx: 2,
  hy: -4.8,
  ear: "none",
  tail: { len: 10.5, up: 0.45, on: 0.9, w0: 1.4, w1: 1.1, beat: 700, tip: "dark" },
  flies: true,
  under(c, p, co, _hx, _hy, sx, sy) {
    pinions(
      c,
      p,
      1,
      sx - 0.4 * p.f + 1.8 * (1 - p.f),
      sy - 2,
      1.02,
      co.dark,
      lighten(co.dark, 0.16),
      co.accent,
      co.body,
    );
  },
  nape(c, _p, co) {
    // Feathers to the shoulder; behind that it is a lion.
    ruff(c, J.x - 0.5, J.y + 2.2, 3.6, 10, 0.98, 0.26, celShade(co.belly, 0.16));
    ruff(c, J.x, J.y + 1.4, 3.6, 10, 0.94, 0.22, co.belly);
  },
  over(c, p, co, m) {
    pinions(
      c,
      p,
      -1,
      J.sx - 1.4 * p.f - 2 * (1 - p.f),
      J.sy - 2,
      1.02,
      co.dark,
      lighten(co.dark, 0.18),
      lighten(co.dark, 0.42),
      co.belly,
    );
    if (Math.max(p.nap, p.lie, p.sit) < 0.6)
      // Talons before, paws behind.
      for (const i of [0, 1]) {
        const x = p.feet[i * 3]!;
        const y = lerp(p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]!, J.sy + 6.4, p.air);
        for (const t of [-0.7, 0.3, 1.3])
          stroke(c, co.accent, 0.8, x, y - 0.9, x + t * lerp(0.7, 1, p.f) + 0.5 * p.f, y);
      }
    onSkull(c, m, (r) => {
      // Two tufts for ears, going back as it hurries.
      for (const e of SIDES) {
        const x = r * atHead(-0.05, e * 0.6);
        const back = p.drag * 0.8 * p.f;
        poly(
          c,
          co.dark,
          x - 1,
          -r * 0.62,
          x + e * 0.8 - 0.8 * p.f - back,
          -r * 1.42 + (e < 0 ? p.ear * 0.6 : 0),
          x + 0.9,
          -r * 0.68,
        );
      }
      if (headSeen()) hookedBeak(c, co.accent, r, Math.max(p.yawn * 1.4, p.groom * 0.4), 1);
    });
  },
});

// ---------------------------------------------------------------------------------------------
// The fox of nine tails

function nineTails(c: Ctx, p: PetPose, co: Coat, hx: number, hy: number) {
  const low = Math.max(p.nap, p.lie * 0.6);
  const n = lite ? 5 : 9;
  for (let j = 0; j < n; j++) {
    // From the outside in, so the middle one lies on top.
    const i = j % 2 ? n - 1 - (j >> 1) : j >> 1;
    const k = (i / (n - 1)) * 2 - 1;
    const wave = p.t ? Math.sin(p.t / 620 - i * 0.55) * 0.09 * (1 - p.nap * 0.7) : 0;
    const side = Math.PI + 0.62 * (1 - p.drag * 0.4) + k * lerp(1.12, 0.84, clamp01(p.drag)) + wave - low * 0.42;
    const a = lerp(-Math.PI / 2 + k * 1.3 + wave, side, p.f);
    const l = (10.2 - Math.abs(k) * 1.2 + (i % 2) * 1.1) * (1 - low * 0.12);
    const x0 = hx - 1.6 * p.f;
    const y0 = hy - 0.2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const x1 = x0 + dx * l - dy * 1.6 * p.f;
    const y1 = Math.min(-1, y0 + dy * l + dx * 1.6 * p.f);
    const mx = x0 + dx * l * 0.55;
    const my = Math.min(-1.4, y0 + dy * l * 0.55);
    // Each a plume of its own: thin at the root, full past the middle, brought to a point.
    const w = lite ? 1.9 : 1.36;
    const b = Math.atan2(y1 - my, x1 - mx);
    const nx = -Math.sin(b) * w;
    const ny = Math.cos(b) * w;
    const tx = x1 + Math.cos(b) * 2.6;
    const ty = Math.min(-0.6, y1 + Math.sin(b) * 2.6);
    const plume = (fill: string, g: number) => {
      c.fillStyle = fill;
      c.beginPath();
      c.moveTo(x0, y0);
      c.quadraticCurveTo(mx + nx * g, my + ny * g, x1 + nx * g, y1 + ny * g);
      c.quadraticCurveTo(tx + nx * 0.3, ty + ny * 0.3, tx, ty);
      c.quadraticCurveTo(x1 - nx * g * 1.2, y1 - ny * g * 1.2, x1 - nx * g, y1 - ny * g);
      c.quadraticCurveTo(mx - nx * g, my - ny * g, x0, y0);
      c.fill();
    };
    if (!lite) plume(celShade(co.dark, 0.12), 1.24);
    plume(j % 2 && !lite ? celShade(co.body, 0.07) : co.body, 0.98);
    c.fillStyle = co.dark;
    c.beginPath();
    c.moveTo(x1 + nx * 0.98, y1 + ny * 0.98);
    c.quadraticCurveTo(tx + nx * 0.3, ty + ny * 0.3, tx, ty);
    c.quadraticCurveTo(x1 - nx * 1.2, y1 - ny * 1.2, x1 - nx * 0.98, y1 - ny * 0.98);
    c.quadraticCurveTo(x1 - Math.cos(b) * 1.1, y1 - Math.sin(b) * 1.1, x1 + nx * 0.98, y1 + ny * 0.98);
    c.fill();
  }
}
const nineTailedFox = four({
  face: HEADS["nine-tailed-fox"],
  len: 6.4,
  rh: 2.5,
  rs: 2.6,
  leg: 4,
  socks: true,
  tuck: 0.3,
  lw: 1.45,
  hr: 4,
  hx: 1.9,
  hy: -4.8,
  neck: [1.9, 1.7],
  ear: "tall",
  tail: "none",
  paw: "dark",
  under(c, p, co, hx, hy) {
    if (p.e >= -0.2) nineTails(c, p, co, hx, hy);
  },
  over(c, p, co, m) {
    if (p.e < -0.2) nineTails(c, p, co, J.hx, J.hy);
    if (lite || !p.t) return;
    // Two small fires keep it company while it waits; asleep, one.
    const lit = Math.max(p.sit, p.lie, p.nap) * (1 - p.walk);
    if (lit < 0.1) return;
    for (let i = 0; i < (p.nap > 0.5 ? 1 : 2); i++) {
      const a = p.t / 1_500 + i * Math.PI + p.seed;
      const x = m.bx + Math.cos(a) * 9;
      const y = m.by - 7 + Math.sin(a * 1.7) * 1.6 + Math.sin(a) * 1.4;
      const f = 1 + Math.sin(p.t / 90 + i) * 0.12;
      oval(c, x, y, 2 * lit * f, 2.2 * lit * f, "rgba(190,150,255,0.24)");
      c.fillStyle = co.accent;
      c.beginPath();
      c.moveTo(x - 0.95 * lit, y + 0.3);
      c.quadraticCurveTo(x - 0.7 * lit, y - 0.8 * lit, x + Math.sin(p.t / 130) * 0.4, y - 2.1 * lit * f);
      c.quadraticCurveTo(x + 0.9 * lit, y - 0.6 * lit, x + 0.95 * lit, y + 0.3);
      c.arc(x, y + 0.3, 0.95 * lit, 0, Math.PI);
      c.fill();
      oval(c, x, y + 0.4, 0.45 * lit, 0.6 * lit, "#ffffff");
    }
  },
});

// ---------------------------------------------------------------------------------------------
// Two-legged giants (small ones): a body over heavy legs, a tail to balance it

type Titan = {
  face: Head;
  /** How it carries itself: 0 bolt upright .. 1 level, like a seesaw over its legs. */
  level: number;
  hr: number;
  /** Trunk half sizes, hip height. */
  w: number;
  h: number;
  hip: number;
  arm: number;
  tail: number;
  behind?: (c: Ctx, p: PetPose, co: Coat) => void;
  mark?: (c: Ctx, p: PetPose, co: Coat) => void;
  head?: (c: Ctx, p: PetPose, co: Coat, r: number) => void;
};

/** How long since a foot came down, 0..1 of a step, and how hard: the floor and the body feel it. */
const stepAge = (p: PetPose): number => ((((p.phase - 0.55) / Math.PI) % 1) + 1) % 1;

/** Dust and a few cracks round the foot that came down: only here, never the room. */
function stomp(c: Ctx, p: PetPose, x: number, y: number) {
  const k = 1 - stepAge(p) * 1.7;
  const s = k * p.walk;
  if (lite || !p.t || s < 0.05) return;
  const far = 1 - k;
  for (const e of SIDES) {
    const px = x + e * (2 + far * 3.4);
    oval(c, px, y - 0.2 - far * 0.7, 1.2 + far * 0.7, 0.7 + far * 0.4, `rgba(222,208,184,${0.75 * s})`);
    stroke(c, `rgba(90,76,66,${0.4 * s})`, 0.45, x + e * 1.6, y + 0.5, x + e * 3.4, y + 1.2, x + e * 5, y + 0.9);
  }
}

const titan = (sp: Titan): PetArt => ({
  width: sp.w + 2.6,
  draw(c, p, co) {
    const { f, e } = p;
    turnHead(p, sp.face);
    const low = Math.max(p.sit * 0.66, p.lie, p.nap);
    const age = stepAge(p);
    const jolt = p.t ? Math.sin(age * 22) * Math.max(0, 1 - age * 2.4) * 0.45 * p.walk : 0;
    const y =
      lerp(-sp.hip - (0.5 - 0.5 * Math.cos(2 * p.phase - 1.1)) * 1 * p.walk, -sp.h * 0.62, low) + jolt - p.hop * 0.5;
    const lean =
      (sp.level * 1.12 + p.tip * 0.12 + p.sniff * 0.24 + p.run * p.walk * 0.1 - p.stretch * 0.3 + p.nap * 0.5) * f;
    const beyond = e < -0.3;
    const sway = Math.sin(p.phase - 0.7) * p.walk + (p.t ? Math.sin(p.t / 760) * 0.4 : 0);
    const tail = () => {
      // Thick at the root, held off the floor on the move, laid on it at rest.
      const l = sp.tail;
      const x1 = -l * f + sway * 2 * (1 - f);
      const y1 =
        lerp(lerp(-1.2, y - 1.6, sp.level * (1 - low)), -1.1, low) -
        (e > 0 ? e * 5 : 0) +
        (e < 0 ? -e * 1.6 : 0) +
        sway * f;
      const cx = -l * 0.52 * f;
      const cy = lerp(-1.6, y + 0.9, 0.5 + sp.level * 0.4) - (e > 0 ? e * 2 : 0);
      if (!lite) taper(c, celShade(co.body, 0.24), -1.2 * f, y + 0.9, sp.w * 0.72, cx, cy + 0.6, x1, y1 + 0.4);
      taper(c, co.body, -1.2 * f, y + 0.3, sp.w * 0.68, cx, cy, x1, y1);
      J.hx = x1;
      J.hy = y1;
    };
    const leg = (n: 0 | 1) => {
      const i = n === 0 ? 1 - p.near : p.near;
      const skin = n === 0 ? celShade(co.body, 0.24) : co.body;
      const side = (n === 0 ? 0.8 : -0.4) * f + (n === 0 ? 1 : -1) * sp.w * 0.56 * (1 - f);
      const lift = p.feet[i * 3 + 2]!;
      const fx = lerp(p.feet[i * 3]!, side * 1.3 + 1.6 * f, low);
      const fy = lerp(p.feet[i * 3 + 1]! - lift, 0, low);
      vol(c, side - 0.4 * f, y + 0.9, 2.9, 3.1, skin);
      const kx = (side + fx) / 2 - (1.5 + lift * 0.4) * f;
      if (low < 0.7) stroke(c, skin, 2.7, side - 0.2 * f, y + 2, kx, (y + fy) / 2 + 1.2, fx - 0.3 * f, fy - 1.1);
      oval(c, fx + 0.9 * f, fy - 0.8, 2.4 * lerp(0.76, 1, f), 1.15, skin, Math.min(0.5, lift * 0.14) * f);
      for (const t of [-0.8, 0.5, 1.8])
        oval(c, fx + (1.3 + t * 0.7) * f + (t - 0.5) * 0.9 * (1 - f), fy - 0.35, 0.52, 0.42, "#fff3d6");
      if (n === 1) stomp(c, p, fx, fy + lift);
    };
    if (!beyond) tail();
    leg(0);
    c.save();
    c.translate(0, y);
    c.rotate(lean);
    if (beyond) titanHead(c, sp, p, co);
    if (!beyond) sp.behind?.(c, p, co);
    const arm = (s: -1 | 1) => {
      const near = s < 0;
      const x0 =
        (near ? sp.w * lerp(0.5, 0.86, sp.level) : sp.w * lerp(0.86, 1.06, sp.level)) * f + s * sp.w * 0.86 * (1 - f);
      const y0 = -sp.h * lerp(1.02, 0.74, sp.level);
      // Little hands: tapping together, up when it is pleased, wiping its nose.
      const tap = p.t ? Math.sin(p.t / 210 + (near ? 0 : 1.4)) * 0.3 : 0;
      const up = Math.max(p.hop, p.stretch, smoothstep((p.wag - 0.7) / 0.2) * (1 - p.walk) * (0.7 + tap));
      const out = near ? p.groom : 0;
      const ax = x0 + sp.arm * (0.9 - up * 0.1) * f + s * sp.arm * 0.4 * (1 - f);
      const ay = y0 + lerp(sp.arm * 0.7 + tap, -sp.arm * 0.7 - tap * 2, Math.max(up, out));
      const skin = near ? lighten(co.body, 0.08) : celShade(co.body, 0.24);
      stroke(c, skin, 1.5, x0, y0, x0 + 0.5 * f, (y0 + ay) / 2 + 0.6, ax, ay);
      for (const t of [-0.35, 0.45]) oval(c, ax + 0.5 * f, ay + t, 0.5, 0.4, "#fff3d6");
    };
    if (!beyond) arm(1);
    const wide = sp.w * lerp(1, 0.96, f);
    vol(c, 0, -sp.h * 0.42, wide * (1 + p.breath * 0.018), sp.h * 0.98, co.body);
    if (!beyond) {
      oval(c, sp.w * 0.42 * f, -sp.h * 0.3, wide * 0.66, sp.h * 0.78, co.belly);
      if (!lite)
        for (let i = 0; i < 4; i++) {
          const by = -sp.h * 0.84 + i * sp.h * 0.34;
          arc3(
            c,
            celShade(co.belly, 0.13),
            0.45,
            sp.w * (0.42 * f - 0.5),
            by,
            sp.w * 0.42 * f,
            by + 0.7,
            sp.w * (0.42 * f + 0.5),
            by,
          );
        }
    }
    sp.mark?.(c, p, co);
    if (beyond) sp.behind?.(c, p, co);
    if (!beyond) {
      titanHead(c, sp, p, co);
      arm(-1);
    }
    c.restore();
    leg(1);
    if (beyond) tail();
    const cs = Math.cos(lean);
    const sn = Math.sin(lean);
    const hx = mount.hx * cs - mount.hy * sn;
    const hy = y + mount.hy * cs + mount.hx * sn;
    const rot = lean + mount.rot;
    setMount(hx, hy, sp.hr, rot, hx * 0.62, hy + sp.hr * 0.86, sp.hr * 0.66, 0.3 * f);
    setBack(-sp.w * 0.7 * f * cs + sp.h * 0.6 * sn, y - sp.h * 0.6 * cs - 0.6, sp.w * 0.8, lean - 0.9 * f);
    return headMount(hx, hy, Math.cos(rot), Math.sin(rot));
  },
});
function titanHead(c: Ctx, sp: Titan, p: PetPose, co: Coat) {
  const { f } = p;
  const bob = Math.cos(p.phase * 2 - 0.6) * 0.4 * p.walk;
  const hx = (sp.w * lerp(0.42, 0.1, sp.level) + bob * 0.4 + p.look * 0.3) * f;
  const hy = -sp.h * 1.34 - sp.hr * 0.42 + bob * 0.4 + p.nap * 1.4 - p.pat * 0.4 + p.e * 0.4;
  // Level, whatever the body is doing.
  const rot =
    (-sp.level * 1.12 - p.tip * 0.1 - p.look * 0.12 + p.sniff * 0.3 + p.nap * -0.1 + p.run * p.walk * -0.1) * f;
  stroke(c, co.body, sp.hr * 1.3, sp.w * 0.1 * f, -sp.h * 0.9, hx, hy + 0.6);
  c.save();
  c.translate(hx, hy);
  c.rotate(rot);
  tableHead(c, sp.face, p, co, sp.hr);
  sp.head?.(c, p, co, sp.hr);
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
  mount.rot = rot;
}

const JAW = [-0.12, -0.3, 0.3, 0.1, 0.72, 0.52, 1, 0.62, 1.06, 0.9, 0.7, 1.12, 0.24, 0.86, -0.1, 0.42] as const;
const TONGUE = [-1, 0.1, -0.4, -0.7, 0.6, -0.8, 1.05, 0, 0.5, 0.8, -0.6, 0.7] as const;
/** A row of small pointed teeth from one x to another, down (or up, `h` below 0) from `y`. */
function teeth(c: Ctx, x0: number, x1: number, y: number, h: number, n: number) {
  c.fillStyle = "#fffdf2";
  c.beginPath();
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    c.moveTo(x0 + w * i, y);
    c.quadraticCurveTo(x0 + w * (i + 0.3), y + h * 0.8, x0 + w * (i + 0.5), y + h);
    c.quadraticCurveTo(x0 + w * (i + 0.7), y + h * 0.8, x0 + w * (i + 0.96), y);
  }
  c.fill();
}

const tRex = titan({
  face: HEADS["t-rex"],
  level: 0.86,
  hr: 5.3,
  w: 3.6,
  h: 4.5,
  hip: 7,
  // As small as they say.
  arm: 2.5,
  tail: 12,
  mark(c, p, co) {
    // Bars over the back.
    if (lite) return;
    for (let i = 0; i < 4; i++) {
      const y = 1.6 - i * 2.1;
      const w = 2.6 - i * 0.2;
      arc3(c, co.dark, 1, -3.4 * p.f - w * (1 - p.f), y, -1.8 * p.f, y + 0.9, 0.2 * p.f + w * (1 - p.f), y);
    }
  },
  head(c, p, co, r) {
    if (!headSeen()) return;
    // The jaw: long, deep at the hinge, working a little as it walks and wide open to roar or yawn.
    const s = headSide() < 0 ? -1 : 1;
    const flat = Math.abs(headSide());
    const gape =
      Math.max(
        p.yawn,
        smoothstep((p.wag - 0.8) / 0.15) * (p.t ? 0.5 + 0.5 * Math.sin(p.t / 240) : 0) * (1 - p.walk),
        0.1 + p.walk * 0.1 * Math.abs(Math.sin(p.phase)),
      ) *
      (1 - p.nap);
    const hinge = r * atHead(0.3);
    const tip = r * atHead(1.62);
    const y = r * 0.3;
    if (flat > 0.35) {
      const drop = r * (0.18 + gape * 0.85);
      poly(
        c,
        "#a83a4c",
        hinge,
        y,
        tip - r * 0.1 * s,
        y - r * 0.02,
        tip - r * 0.16 * s,
        y + drop * 0.86,
        hinge,
        y + r * 0.2,
      );
      if (gape > 0.4) soft(c, "#f28a9a", TONGUE, lerp(hinge, tip, 0.52), y + drop * 0.62, r * 0.42, r * 0.13);
      soft(c, co.belly, JAW, hinge, y + r * 0.06, tip - hinge, drop + r * 0.12);
      teeth(c, hinge + (tip - hinge) * 0.34, tip - r * 0.16 * s, y - r * 0.02, r * 0.17, 5);
      if (!lite) teeth(c, hinge + (tip - hinge) * 0.44, tip - r * 0.24 * s, y + drop * 0.84, -r * 0.13, 4);
    } else teeth(c, r * atHead(1.2) - r * 0.46, r * atHead(1.2) + r * 0.46, y - r * 0.02, r * 0.15, 5);
  },
});

/** Leaves of coral down its back, big in the middle: dull by day, lit from inside as it breathes in its sleep. */
function plates(c: Ctx, p: PetPose, co: Coat) {
  const glow = p.t ? p.nap * (0.62 + 0.38 * Math.sin(p.t / 820)) : p.nap * 0.6;
  const n = lite ? 3 : 5;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    const y = lerp(-8.4, 1.8, k);
    const x = -lerp(1.6, 3.9, Math.sin(clamp01(k * 0.9 + 0.1) * Math.PI)) * p.f;
    const s = (1.6 + Math.sin(k * Math.PI) * 2) * lerp(0.7, 1, p.f);
    if (glow > 0.05 && !lite)
      oval(c, x - s * 0.7 * p.f, y - s * 0.3, s * 1.2, s * 1.2, `rgba(255,190,90,${0.16 * glow})`);
    c.fillStyle = glow > 0.05 ? mix(co.accent, glow) : co.accent;
    // Three lobes, like a fan.
    c.beginPath();
    c.moveTo(x + 0.8, y - s * 0.5);
    c.quadraticCurveTo(x - s * 0.8 * p.f - s * 0.5 * (1 - p.f), y - s * 1.5, x - s * 1.1 * p.f, y - s * 0.7);
    c.quadraticCurveTo(x - s * 1.8 * p.f, y - s * 0.4, x - s * 1.2 * p.f + s * 0.4 * (1 - p.f), y + s * 0.1);
    c.quadraticCurveTo(x - s * 1.2 * p.f + s * 0.8 * (1 - p.f), y + s * 0.8, x + 0.8, y + s * 0.6);
    c.fill();
  }
}
const MIXED = new Map<string, string[]>();
/** `hex` on its way to a warm light, in eight steps kept for good. */
function mix(hex: string, k: number): string {
  let row = MIXED.get(hex);
  if (!row) {
    row = Array.from({ length: 9 }, (_, i) => lighten(hex, i * 0.04));
    if (MIXED.size > 40) MIXED.clear();
    MIXED.set(hex, row);
  }
  return row[Math.round(clamp01(k) * 8)]!;
}

const kaiju = titan({
  face: HEADS.kaiju,
  level: 0.16,
  hr: 4.4,
  w: 4.9,
  h: 5.4,
  hip: 6.2,
  arm: 3,
  tail: 11,
  behind: plates,
  head(c, p, co, r) {
    // A snub horn on the nose, a frill of three points at either cheek, tusks from below.
    for (const e of SIDES) {
      const x = r * atHead(-0.24, e * 0.86);
      for (let i = 0; i < 3; i++) {
        const y = -r * 0.44 + i * r * 0.42;
        const out = r * (0.62 - Math.abs(i - 1) * 0.14) + (p.hop + p.yawn) * 0.8;
        const way = e * (1 - Math.abs(headSide())) - headSide() * 0.8;
        if (headSeen() && e * headSide() > 0.5) continue;
        poly(c, i === 1 ? co.accent : co.dark, x, y - r * 0.17, x + way * out, y - r * 0.14 - 0.3, x, y + r * 0.2);
      }
    }
    if (!headSeen()) return;
    const x = r * atHead(1);
    poly(c, co.accent, x - r * 0.22, -r * 0.14, x + r * 0.16 * headSide(), -r * 0.74, x + r * 0.22, -r * 0.1);
    c.fillStyle = "#fffdf2";
    c.beginPath();
    for (const e of SIDES) {
      const tx = r * atHead(0.9, e * 0.36);
      c.moveTo(tx - 0.45, r * 0.54);
      c.lineTo(tx, r * 0.24);
      c.lineTo(tx + 0.45, r * 0.54);
    }
    c.fill();
  },
  mark(c, p, co) {
    // Asleep it puffs little rings of steam. Nothing else ever leaves its mouth.
    if (lite || p.nap < 0.6 || !p.t) return;
    const k = turnOf(p, 2_600);
    c.strokeStyle = `rgba(255,255,255,${0.7 * (1 - k)})`;
    c.lineWidth = 0.6;
    c.beginPath();
    c.ellipse(mount.hx + (5 + k * 3) * p.f, mount.hy + 1 - k * 3, 0.8 + k * 1.2, 0.6 + k * 0.8, 0, 0, TAU);
    c.stroke();
    void co;
  },
});

const triceratops = four({
  face: HEADS.triceratops,
  len: 7.4,
  rh: 3.7,
  rs: 3.6,
  leg: 3.9,
  foot: "nails",
  skin: "scales",
  tuck: 0.02,
  lw: 2.7,
  hr: 3.9,
  hx: 3.4,
  hy: -2.4,
  chest: 0.88,
  ear: "none",
  tail: { len: 9.4, up: -0.24, on: 0.25, w0: 4, w1: 1, beat: 820 },
  hide(c, co, hx, hy, sx, sy) {
    spots(c, co.dark, hx, hy, sx, sy, [0, -2.6, 1, 0.3, -3.2, 1.2, 0.62, -2.7, 1, 0.16, -1, 0.6, 0.5, -0.9, 0.7]);
  },
  nape(c, p, co) {
    // The frill: a shield standing behind its face, scalloped, blushing when it is pleased.
    turnHead(p, HEADS.triceratops);
    const r = 3.9;
    const x = J.x + r * atHead(-0.42);
    const y = J.y - r * 0.5;
    const w = r * lerp(1.5, 0.92, Math.abs(headSide()));
    c.save();
    c.translate(x, y);
    c.rotate(-0.34 * headSide() + p.bounce * 0.04);
    c.fillStyle = co.dark;
    c.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.94 + (i / 8) * 1.12);
      c.moveTo(Math.cos(a) * w + 1, Math.sin(a) * r * 1.28);
      c.arc(Math.cos(a) * w, Math.sin(a) * r * 1.28, 0.95, 0, TAU);
    }
    c.fill();
    vol(c, 0, 0, w, r * 1.3, co.body);
    if (headSeen()) {
      oval(c, 0, -r * 0.06, w * 0.74, r * 1.02, mix(co.accent, clamp01(p.wag - 0.4)));
      if (!lite) for (const e of SIDES) oval(c, e * w * 0.36, -r * 0.42, w * 0.2, r * 0.3, co.belly, e * 0.3);
    }
    c.restore();
  },
  over(c, p, _co, m) {
    stomp(c, p, p.feet[p.near * 3]!, p.feet[p.near * 3 + 1]!);
    onSkull(c, m, (r) => {
      if (!headSeen()) return;
      const s = headSide();
      for (const e of SIDES) {
        // Two long horns over the brows, one short on the nose.
        const x = r * atHead(0.44, e * 0.44);
        taper(
          c,
          "#fff2d8",
          x,
          -r * 0.52,
          r * 0.17,
          x + r * 0.2 * s,
          -r * 1,
          x + r * (0.74 * s + e * 0.14 * (1 - Math.abs(s))),
          -r * 1.36,
        );
      }
      const x = r * atHead(1.1);
      taper(c, "#fff2d8", x, -r * 0.12, r * 0.17, x + r * 0.04 * s, -r * 0.34, x + r * 0.24 * s, -r * 0.6);
    });
  },
});

// ---------------------------------------------------------------------------------------------
// Kraken: a tall hood, two long arms up out of the deep, and a boat to play with

const kraken: PetArt = {
  width: 8.4,
  lift: (p) => p.air * 6,
  draw(c, p, co) {
    turnFace(p, 0.12);
    const jet = p.air;
    const low = Math.max(p.sit * 0.4, p.lie, p.nap);
    const vx = clamp(p.slideX, -1.3, 1.3);
    const y =
      -7.4 +
      low * 2 -
      jet * (5 + (p.t ? Math.sin(p.flap * 0.9) : 0)) -
      p.hop * 0.5 -
      Math.abs(Math.sin(p.phase)) * 0.5 * p.walk;
    const lean = vx * lerp(0.1, 0.6, jet);
    const arm = (i: number) => {
      const s = i % 2 ? 1 : -1;
      const row = i >> 1;
      const wave = p.t ? Math.sin(p.t / 360 + i * 1.7) : 0;
      const x0 = s * (1.6 + row * 1.3);
      const y0 = y + 2.6;
      let tx = lerp(p.feet[i * 3]! * 1.06, x0 * 1.6, low * 0.5);
      let ty = p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]! - 0.6;
      tx = lerp(tx, x0 * 1.2 - vx * 9 + wave, jet);
      ty = lerp(ty, y0 + 6.4 - Math.abs(vx) * 2 + wave, jet);
      const fill = row === 0 ? co.body : celShade(co.body, row === 1 ? 0.12 : 0.22);
      const bow = s * (3.4 - row * 0.4) * (1 - jet);
      // Tips wound round into little scrolls.
      taper(c, fill, x0, y0, 1.75, (x0 + tx) / 2 + bow, Math.min(y0, ty) + 1.4, tx, ty);
      c.strokeStyle = fill;
      c.lineWidth = 1.1;
      c.beginPath();
      c.arc(tx + s * 0.5, ty - 1, 1.1, Math.PI / 2, Math.PI / 2 - s * (3.4 + wave * 0.6), s > 0);
      c.stroke();
      if (!lite && row === 0)
        for (const k of [0.36, 0.56, 0.74])
          oval(
            c,
            lerp(x0, tx, k) + bow * 2 * k * (1 - k),
            lerp(y0, ty, k) + 1.5 * k * (1 - k) + 0.9,
            0.46,
            0.38,
            co.accent,
          );
    };
    for (let i = 5; i >= 2; i--) arm(i);
    // The two long ones, club-ended: swaying up behind it, or holding up the boat.
    const play = clamp01(Math.max(smoothstep((p.wag - 0.6) / 0.25) * (1 - p.walk), p.groom, p.stretch)) * (1 - p.nap);
    const lift = (1 - Math.max(jet, p.nap)) * lerp(0.62, 1, play);
    const long = (s: -1 | 1) => {
      const w = p.t ? Math.sin(p.t / 700 + s) : 0;
      const x1 = s * lerp(8.4, 5 + w * 0.3, play) - vx * jet * 9 + w * 0.7;
      const y1 = lerp(-1.2, y - lerp(6.4, 9.6, play) - w * 0.8, lift);
      const cx = s * lerp(9, 11, lift);
      arc3(c, celShade(co.body, 0.16), 1.25, s * 3.4, y + 1.8, cx - vx * jet * 4, lerp(-2, y - 0.6, lift), x1, y1);
      oval(c, x1, y1, 1.2, 1.9, co.body, s * -0.5);
      if (!lite) oval(c, x1 - s * 0.2, y1, 0.55, 1.2, co.accent, s * -0.5);
    };
    long(-1);
    long(1);
    if (play > 0.05) {
      // A toy boat, rocked and set down again, never broken.
      const rock = p.t ? Math.sin(p.t / 300) * 0.16 : 0;
      c.save();
      c.translate(0, y - 13.4 - play * 1.8);
      c.rotate(rock);
      c.scale(play, play);
      c.fillStyle = "#a8683a";
      c.beginPath();
      c.moveTo(-3.8, 0);
      c.lineTo(3.8, 0);
      c.quadraticCurveTo(3, 2.3, 1.8, 2.3);
      c.lineTo(-1.8, 2.3);
      c.quadraticCurveTo(-3, 2.3, -3.8, 0);
      c.fill();
      stroke(c, "#7c4a28", 0.5, 0, 0, 0, -5);
      poly(c, "#fffaf0", 0.4, -4.8, 3, -1, 0.4, -0.8);
      poly(c, "#ff7d6a", -0.4, -4.2, -2.6, -1, -0.4, -0.8);
      c.restore();
    }
    c.save();
    c.translate(0, y);
    c.rotate(lean + (p.t ? Math.sin(p.t / 900) * 0.05 : 0) + p.look * 0.05);
    // The hood: tall, narrowing, a fin on either side of its point.
    const puff = 1 + p.breath * 0.02 + (p.t ? Math.sin(p.flap * 0.9) * 0.05 * jet : 0);
    for (const s of SIDES) {
      const flap = p.t ? Math.sin(p.t / 420 + s) * 0.18 : 0;
      poly(c, co.dark, s * 1.4, -11.8, s * (5.4 + flap * 3), -9.6 + flap * 4, s * 3, -6.4);
    }
    for (const [tone, d, k] of lite
      ? ([[co.body, 0, 1]] as const)
      : ([
          [celShade(co.body, 0.24), 0, 1],
          [co.body, -0.4, 0.93],
        ] as const)) {
      c.fillStyle = tone;
      c.beginPath();
      c.moveTo(d - 4.6 * k * puff, 1.4);
      c.bezierCurveTo(d - 5.4 * k * puff, -5, d - 2.6 * k, -10, d, -13.2 * puff);
      c.bezierCurveTo(d + 2.6 * k, -10, d + 5.4 * k * puff, -5, d + 4.6 * k * puff, 1.4);
      c.quadraticCurveTo(d, 4.4 * k, d - 4.6 * k * puff, 1.4);
      c.fill();
    }
    if (!lite)
      for (const [x, dy, r] of [
        [-1.4, -8.6, 0.8],
        [1.2, -9.8, 0.55],
        [2.2, -6.8, 0.75],
        [-2.8, -5.6, 0.6],
      ] as const)
        oval(c, x, dy, r, r * 1.2, co.accent);
    if (facesUs()) {
      // Great calm eyes, wide apart, each with a pupil like a w.
      for (const s of SIDES) {
        const at = (0.55 + s * 2.6) / 4.8;
        const k = Math.min(1, seen(at));
        if (k < 0.15) continue;
        const x = 4.8 * on(at);
        const o = 1 - p.shut;
        if (o < 0.3) {
          arc3(c, celShade(co.dark, 0.3), 0.6, x - 1.3 * k, -1.6, x, -0.6, x + 1.3 * k, -1.6);
          continue;
        }
        oval(c, x, -1.5, 1.72 * k, 1.72 * o, INK);
        oval(c, x, -1.5, 1.44 * k, 1.44 * o, "#9ff0d8");
        // The pupil: a wide smile lying in the eye.
        c.fillStyle = INK;
        c.beginPath();
        c.ellipse(x, -1.7, 1.05 * k, 1.15 * o, 0, 0, Math.PI);
        c.ellipse(x, -1.7, 1.05 * k, 0.55 * o, 0, Math.PI, TAU);
        c.fill();
        if (!lite) oval(c, x + 0.6 * k, -2.2, 0.4 * k, 0.4, "#ffffff");
      }
      if (!lite)
        for (const s of SIDES) {
          const at = (0.55 + s * 3.8) / 4.8;
          if (seen(at) > 0.3) oval(c, 4.8 * on(at), 0.5, 0.75, 0.45, "rgba(255,110,140,0.4)");
        }
      const x = 4.8 * on(0.12);
      if (p.yawn > 0.1) oval(c, x, 1.4, 0.9, 0.5 + p.yawn, "#5b2140");
      else arc3(c, celShade(co.dark, 0.3), 0.55, x - 1, 0.9, x, 1.8 + p.wag * 0.3, x + 1, 0.9);
    }
    c.restore();
    if (!lite && p.t && jet < 0.5)
      for (let i = 0; i < 3; i++) {
        // Bubbles, going up.
        const k = turnOf(p, 2_600, i / 3);
        c.strokeStyle = `rgba(255,255,255,${0.8 * Math.sin(k * Math.PI)})`;
        c.lineWidth = 0.4;
        c.beginPath();
        c.arc((i - 1) * 5 + Math.sin(k * 8 + i) * 0.8, y + 2 - k * 13, 0.5 + i * 0.22, 0, TAU);
        c.stroke();
      }
    for (let i = 1; i >= 0; i--) arm(i);
    const top = Math.sin(lean) * 7;
    setMount(top, y - 7.4, 3.4, lean, 0, y + 2.6, 3.8, 0);
    setBack(0, y - 3, 3.4, 0);
    return setEyes(4.8 * on(0.12) + Math.sin(lean) * 1.5, y - 1.5, 2.6 * seen(0.12));
  },
};

// ---------------------------------------------------------------------------------------------
// Garuda, calm and golden

const garudaBody = perching({
  face: HEADS.garuda,
  w: 4.4,
  h: 5.9,
  hr: 3.3,
  tail: 1.16,
  wing: 1.1,
  plumage: {
    arm: 3,
    fore: 4.6,
    hand: 3.2,
    prim: [9, 9.4, 1.28],
    sec: [7, 6.8, 1.3],
    slots: 0.8,
    thick: 1.6,
    rest: -1.12,
    high: 0.16,
  },
  sec: (co) => co.body,
  beak: 1.04,
  bill: "#f0b13a",
  crest(c, p) {
    // A crown of three tiers with a red stone, a wing of gold at either ear.
    const s = p.f;
    const x = r1(0.02);
    for (const e of SIDES) {
      const ex = 3.4 * atHead(-0.3, e * 0.8);
      if (headSeen() && e * headSide() > 0.5) continue;
      poly(c, "#d99a2c", ex, -0.9, ex - 1.6 * s + e * 1.2 * (1 - s), -3.6, ex + 0.9, -1.9);
    }
    // Carved leaves standing up from a band, the tallest in the middle.
    for (const [d, h, w, tone] of [
      [-2.3, 2.6, 1.1, "#d99a2c"],
      [2.3, 2.6, 1.1, "#d99a2c"],
      [-1.2, 3.8, 1.2, "#f0b840"],
      [1.2, 3.8, 1.2, "#f0b840"],
      [0, 5, 1.3, "#ffcf57"],
    ] as const) {
      c.fillStyle = tone;
      c.beginPath();
      c.moveTo(x + d - w * 0.7, -2.4);
      c.quadraticCurveTo(x + d * 1.15 - w * 1.2, -2.6 - h * 0.6, x + d * 1.3, -2.4 - h);
      c.quadraticCurveTo(x + d * 1.15 + w * 1.2, -2.6 - h * 0.6, x + d + w * 0.7, -2.4);
      c.fill();
    }
    c.fillStyle = "#d99a2c";
    c.beginPath();
    c.roundRect(x - 3.1, -3, 6.2, 1.3, 0.6);
    c.fill();
    if (headSeen() && !lite) {
      oval(c, x, -4.4, 0.5, 0.8, "#d8342f");
      oval(c, 3.3 * atHead(0.6), -2.4, 0.45, 0.45, "#d8342f");
    }
  },
});
const r1 = (f: number) => 3.4 * atHead(f);
const garuda: PetArt = {
  ...garudaBody,
  draw(c, p, co) {
    const m = garudaBody.draw(c, p, co);
    if (p.e > -0.3) {
      // The collar, over its chest feathers.
      c.save();
      c.translate(m.nx, m.ny + 0.5);
      c.rotate(m.nrot + p.air * 0.7 * p.f);
      arc3(c, "#d99a2c", 1.3, -2.4, -0.5, 0.4 * p.f, 1.8, 2.7, -0.5);
      if (!lite) for (const x of [-1.4, 0.2, 1.7]) oval(c, x, 0.6 + (x === 0.2 ? 0.3 : 0), 0.42, 0.42, "#d8342f");
      c.restore();
    }
    // Motes of gold, only while it flies or opens its wings.
    const lit = Math.max(p.air, p.stretch);
    if (!lite && p.t && lit > 0.2)
      for (let i = 0; i < 4; i++) {
        const k = turnOf(p, 1_500, i / 4);
        star(
          c,
          m.bx - (3 + k * 8) * p.f + ((i % 3) - 1) * 3,
          m.by + 2 + k * 5,
          Math.sin(k * Math.PI) * lit * 0.9,
          "#ffd76a",
        );
      }
    return m;
  },
};

export const LEGENDS = {
  unicorn,
  pegasus,
  "t-rex": tRex,
  triceratops,
  kaiju,
  griffin,
  "nine-tailed-fox": nineTailedFox,
  kraken,
  garuda,
};
/** What the other late lots borrow. */
export { star, turnOf };
