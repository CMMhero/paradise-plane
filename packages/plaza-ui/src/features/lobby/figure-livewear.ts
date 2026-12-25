import type { LobbyExtra, LobbyShoes } from "@plaza/contracts";
import { celShade, lighten } from "./figure-kit";
import { band, poly } from "./figure-outfits-packs";
import { box as slab, dot, line, oval, star4 } from "./figure-wear-packs";
import {
  BEHIND,
  CHEST,
  cueOf,
  leapOf,
  OVER,
  placeWing,
  TOP,
  UNDER,
  type Layers,
  type LivePiece,
  type Motion,
  type Piece,
  type View,
  type WingBeat,
  type Worn,
} from "./figure-worn";
import { hitOf, swell, type Cue } from "./live-cues";
import { sparks } from "./live-bits";
import type { Leap } from "./jump";

/**
 * Things to wear that live: each one stirs while they stand there and does something big in a jump (`m.jump`; how
 * high and how long is in jump-moves.ts, what it leaves in the room in jump-fx.ts). Packs and wings hang on the
 * body's anchors like everything in `figure-worn-art.ts` (which spreads `LIVEWEAR`): the neck is the origin, the hem
 * is 14 down, the floor 23, the head reaches up to about -26. Shoes are drawn by the live legs through `LIVEWEAR_SHOES`.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const INK = "#22242e";
const STEEL = "#aab4c0";
const BRASS = "#e8b53c";

const ON_BACK: Layers = [BEHIND, BEHIND, BEHIND, TOP];
/** Always behind the body, whichever way they face. */
const PAST: Layers = [BEHIND, BEHIND, BEHIND, BEHIND];

const LOW_LAYER: Layers = [UNDER, UNDER, UNDER, UNDER];
const sideOn = (v: View) => v === "near" || v === "far";
/** Off the floor or getting there: 0 to 1. */
const upOf = (j: Leap) => Math.min(1, j.wind + j.fly);
const wave = (m: Motion, ms: number, at = 0) => (m.t ? Math.sin(m.t / ms + m.seed + at) : 0);

/** Two straps down the chest, with a buckle between them. */
function harness(colour: string, buckle: string | null = null): Piece {
  return {
    at: "torso",
    layer: [CHEST, CHEST, CHEST, null],
    box: { x: -12, y: -2, w: 24, h: 17 },
    paint(c, v) {
      c.strokeStyle = colour;
      c.lineWidth = 2.4;
      c.lineCap = "round";
      c.beginPath();
      if (v === "front") {
        for (const s of SIDES) {
          c.moveTo(s * 5.6, 0.4);
          c.quadraticCurveTo(s * 7, 6, s * 9.2, 10.6);
        }
        c.stroke();
        if (!buckle) return;
        line(c, colour, 1.8, -7, 6, 7, 6);
        slab(c, -2.2, 4.2, 4.4, 3.6, 1.1, buckle);
        return;
      }
      c.moveTo(-1.6, 0.2);
      c.quadraticCurveTo(5.4, 4.6, -1.4, 9.6);
      c.lineTo(-8.6, 9.2);
      c.stroke();
    },
  };
}

/** A rotor seen from just above the horizon: two blades, and the disc they blur into. `spin` 0 still, 1 a blur. */
function rotor(c: Ctx, x: number, y: number, r: number, turn: number, spin: number, fill: string, tip: string) {
  if (spin > 0.05) {
    c.globalAlpha *= 0.5 * spin;
    oval(c, x, y, r, r * 0.17, "#a7aeb8");
    oval(c, x, y, r * 0.62, r * 0.1, "#ffffff");
    c.globalAlpha /= 0.5 * spin;
  }
  for (const s of SIDES) {
    const reach = Math.cos(turn) * s * r;
    const dip = Math.sin(turn) * s * r * 0.16 + (1 - spin) * 0.9;
    line(c, fill, 2.1, x, y, x + reach, y + dip);
    line(c, tip, 2.1, x + reach * 0.78, y + dip * 0.78, x + reach, y + dip);
  }
  dot(c, x, y, 1.7, INK);
}

// ---------------------------------------------------------------------------------------------
// Epic: packs

const ROTOR = "#f08a24";
/** A builder's one-person helicopter: a mast over the head and a little tail rotor. */
const rotorPack: Worn = {
  pieces: [
    {
      at: "torso",
      layer: PAST,
      live(c, v, m) {
        const j = leapOf(m);
        const { run } = cueOf(m);
        const spin = Math.min(1, j.wind * 0.7 + j.fly + j.land * 0.5 + run * 0.45);
        const turn = m.t ? m.t / 620 + m.phase * 0.8 + (spin > 0 ? m.t / 31 : 0) : 0.4;
        const side = sideOn(v);
        const x = side ? -10 : 0;
        // The mast gives a little under the load.
        const top = -39 - j.fly * 2 + j.land * 2;
        line(c, "#5b6472", 2.6, x, 2, x, top);
        line(c, "#8e98a6", 1, x - 0.6, 0, x - 0.6, top);
        rotor(c, x, top, side ? 23 : 25, turn, spin, "#39424f", "#ffd23f");
        // The tail boom and its rotor swing with a turn and a walk.
        const lag = side ? 0 : (m.trail ?? 0) * 14 + Math.sin(m.phase - 0.6) * m.stride * 1.4;
        const tx = side ? -25 : v === "front" ? 16 + lag : -16 + lag;
        const ty = 3 - j.fly * 2 + wave(m, 700) * 0.5;
        line(c, ROTOR, 2.6, side ? -13 : 0, 6, tx, ty);
        const spokes = m.t / (spin > 0 ? 24 : 240);
        for (const s of SIDES)
          line(c, "#39424f", 1.5, tx, ty, tx + Math.cos(spokes) * 4.4 * s, ty + Math.sin(spokes) * 4.4 * s);
        dot(c, tx, ty, 1.2, "#ffd23f");
      },
    },
    {
      at: "torso",
      layer: ON_BACK,
      bounce: 0.6,
      box: { x: -18, y: -5, w: 36, h: 22 },
      paint(c, v) {
        if (sideOn(v)) {
          slab(c, -16.6, -2.4, 9, 15.6, 3.4, ROTOR);
          slab(c, -16.6, 8.4, 9, 4.8, 2.4, celShade(ROTOR, 0.4));
          slab(c, -15, 1, 5, 1.4, 0.7, INK);
          slab(c, -15, 3.8, 5, 1.4, 0.7, INK);
          return;
        }
        const w = v === "front" ? 14 : 8.6;
        slab(c, -w, -2.6, w * 2, 16, 4, ROTOR);
        slab(c, -w, 9, w * 2, 4.4, 2.2, celShade(ROTOR, 0.4));
        if (v === "front") return;
        for (let i = 0; i < 3; i++) slab(c, -4.8, 0.6 + i * 2.5, 9.6, 1.3, 0.6, INK);
        dot(c, 5.6, 11, 1.1, "#7cf29a");
      },
    },
    harness("#39424f", "#ffd23f"),
  ],
};

const SAIL = ["#14a89a", "#f4f1ea", "#f2643d", "#f4f1ea", "#14a89a"] as const;
/** Rolled on the back; in the air it snaps out into a wing with a bar to hold. */
const hangGlider: Worn = {
  pieces: [
    {
      at: "torso",
      layer: PAST,
      when: (m) => leapOf(m).fly > 0.3,
      live(c, v, m) {
        const j = leapOf(m);
        const open = (j.fly - 0.3) / 0.7;
        const side = sideOn(v);
        const belly = Math.max(0, -j.rise) * 2.4 + wave(m, 90) * 0.35 * j.fly;
        const nose = side ? 21 * open : 0;
        const y = -34 - open * 5;
        if (side) {
          line(c, "#6b7280", 1.2, -2, y, 9, -9);
          line(c, "#6b7280", 1.2, -2, y, 3, -9);
          const back = -27 * open;
          poly(c, SAIL[0], nose, y + 5, -4, y - 5, back, y + 2 - belly);
          c.fillStyle = SAIL[2];
          c.beginPath();
          c.moveTo(nose, y + 5);
          c.quadraticCurveTo(-4, y - 2.4 - belly * 0.6, back, y + 2 - belly);
          c.quadraticCurveTo(-5, y + 5, nose, y + 5);
          c.fill();
          line(c, INK, 1.4, nose, y + 5, back, y + 2 - belly);
          return;
        }
        // The A-frame from the keel to the bar they hold.
        for (const s of SIDES) line(c, "#6b7280", 1.3, 0, y, s * 14.5, -8.4);
        line(c, "#39424f", 2, -15, -8.4, 15, -8.4);
        const w = 35 * open;
        const drop = 13;
        for (let i = 0; i < 5; i++) {
          const a = -w + (i * w * 2) / 5;
          const b = a + (w * 2) / 5;
          const ya = y - 6 + (Math.abs(a) / Math.max(1, w)) * drop;
          const yb = y - 6 + (Math.abs(b) / Math.max(1, w)) * drop;
          c.fillStyle = SAIL[i]!;
          c.beginPath();
          c.moveTo(a, ya);
          if (i === 2) c.lineTo(0, y - 6);
          c.lineTo(b, yb);
          // The trailing edge, toward us: each panel scalloped, lifting with the air under it.
          c.lineTo(b * 0.94, yb + 8.5 * open - belly);
          c.quadraticCurveTo((a + b) / 2, Math.min(ya, yb) + 9 * open - belly, a * 0.94, ya + 8.5 * open - belly);
          c.fill();
        }
        line(c, INK, 1.7, -w, y - 6 + drop, 0, y - 6, w, y - 6 + drop);
      },
    },
    {
      at: "torso",
      layer: ON_BACK,
      when: (m) => leapOf(m).fly <= 0.3,
      live(c, v, m) {
        // Rolled up on a slant, its streamer in whatever air there is.
        const s = Math.min(1, m.stride);
        const side = sideOn(v);
        c.save();
        c.translate(side ? -11 : 0, 3);
        c.rotate(side ? -0.12 : v === "front" ? -0.72 : 0.72);
        slab(c, -3, -24, 6, 44, 3, SAIL[0]);
        for (let i = 0; i < 4; i++) slab(c, -3, -19 + i * 10, 6, 4.4, 0, i % 2 ? SAIL[2] : SAIL[1]);
        slab(c, -1.8, -26, 3.6, 3, 1.4, INK);
        slab(c, 1, -23, 1.6, 42, 0.8, "rgba(44,30,82,0.18)");
        c.restore();
        const x = side ? -13.6 : v === "front" ? 15.4 : -15.4;
        const away = side ? -1 : v === "front" ? 1 : -1;
        const y = -15;
        c.strokeStyle = SAIL[2];
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(x, y);
        const w1 = wave(m, 260) * (1 + s * 1.6);
        c.quadraticCurveTo(x + away * (3 + s * 3), y + 2 + w1, x + away * (5 + s * 5), y + 5 - w1 - s * 3);
        c.quadraticCurveTo(x + away * (7 + s * 6), y + 8 - w1 - s * 5, x + away * (8 + s * 8), y + 11 + w1 - s * 8);
        c.stroke();
      },
    },
    harness("#0f6f68", "#f2643d"),
  ],
};

const BUNCH = [
  [-15, -47, "#4aa8ea"],
  [14.5, -48, "#ffc93c"],
  [0, -56, "#ef5a6f"],
  [-8.4, -39, "#7ed08a"],
  [9.4, -38.5, "#b388f0"],
].map(([x, y, fill]) => ({
  x: x as number,
  y: y as number,
  fill: fill as string,
  knot: celShade(fill as string, 0.4),
  dark: celShade(fill as string, 0.3),
  shine: lighten(fill as string, 0.6),
}));
/** Five balloons on a harness. They pull at it all day; a jump lets them win for a moment. */
const balloonBundle: Worn = {
  pieces: [
    {
      at: "torso",
      layer: PAST,
      live(c, v, m) {
        const j = leapOf(m);
        const s = Math.min(1, m.stride);
        const side = sideOn(v);
        const knot = side ? -8.6 : 0;
        const dip = j.wind * 7 - j.burst * 6 + j.land * 5;
        const drag = side ? -s * 9 : Math.sin(m.phase - 1.2) * s * 2 + (m.trail ?? 0) * 26;
        const close = 1 - j.wind * 0.12 + Math.max(0, -j.rise) * 0.14;
        for (let i = 0; i < BUNCH.length; i++) {
          const { x: bx, y: by, fill, knot: tied, dark, shine } = BUNCH[i]!;
          const x = knot + bx * close * (side ? 0.8 : 1) + drag + wave(m, 900 + i * 130, i) * 1.4;
          const y = by + dip + s * 3 + wave(m, 760 + i * 90, i * 2) * 1.1;
          c.strokeStyle = "#8b94a3";
          c.lineWidth = 0.8;
          c.beginPath();
          c.moveTo(knot, 3);
          // Slack at rest, tight as wire on the way up.
          c.quadraticCurveTo(knot + bx * 0.2 + drag * 0.3, y * 0.4 + (1 - j.fly) * 3, x, y + 8.6);
          c.stroke();
          poly(c, tied, x - 1.5, y + 9.8, x + 1.5, y + 9.8, x, y + 7.2);
          oval(c, x, y, 7.4, 8.6, dark);
          oval(c, x - 0.8, y - 0.8, 6.4, 7.6, fill);
          oval(c, x - 2.9, y - 3.6, 1.4, 2.2, shine, 0.5);
        }
      },
    },
    {
      at: "torso",
      layer: ON_BACK,
      box: { x: -14, y: -4, w: 28, h: 20 },
      paint(c, v) {
        if (v === "front") return;
        if (v !== "back") {
          slab(c, -11.6, 0.6, 5, 8, 2.2, "#8a5a34");
          dot(c, -9.4, 1.4, 1.8, BRASS);
          return;
        }
        for (const s of SIDES) line(c, "#8a5a34", 2.4, s * 7, 0, 0, 5, s * 9, 11);
        dot(c, 0, 4.4, 3, "#6d4426");
        dot(c, 0, 4.4, 1.8, BRASS);
      },
    },
    harness("#8a5a34", BRASS),
  ],
};

const PAPER_BEAT: WingBeat = { y: 2.4, rest: 2100, amp: 0.1, beats: 1, power: 0.52 };
/** One folded paper wing: squared paper, sharp creases, a doodled star. */
function paperWing(c: Ctx, m: Motion) {
  // A crease that opens and shuts by itself now and then, like a sheet in a draught.
  const beat = m.t ? (m.t / 1000 + m.seed) % 4.2 : 1;
  const lift = beat < 0.5 ? Math.sin((beat / 0.5) * Math.PI) * 1.8 : 0;
  // Now and then it folds itself flat, and out again.
  const fold = swell(cueOf(m), "idle");
  if (fold > 0) c.scale(1, 1 - fold ** 0.6 * 0.82);
  poly(c, "#b9c9dd", 0, 0, 22, -13 - lift, 12.4, 6.6);
  poly(c, "#ffffff", 0, 0, 5.2, -9.4, 22, -13 - lift);
  poly(c, "#eef3f9", 0, 0, 22, -13 - lift, 15.6, -1.2);
  c.strokeStyle = "#9cc0e6";
  c.lineWidth = 0.7;
  c.beginPath();
  for (let i = 1; i < 4; i++) {
    c.moveTo(3 + i * 3.6, -3.6 - i * 2.2);
    c.lineTo(4 + i * 3.5, -0.4 - i * 0.7);
  }
  c.stroke();
  line(c, "#e2586a", 0.8, 2.6, -4.9, 20, -13 - lift);
  star4(c, 11.4, -5.4, 1.7, "#f2b632");
  poly(c, "#dfe8f3", 0, 1.4, 9.6, 5.2, 3, 9);
}
/** A pair of live wings: `paint` draws the one on +x, its root at the origin. */
const pair = (beat: WingBeat, paint: (c: Ctx, m: Motion, v: View) => void): LivePiece[] =>
  SIDES.map((dir) => ({
    at: "torso",
    layer: ON_BACK,
    live(c, v, m) {
      c.save();
      placeWing(c, v, m, dir, beat);
      paint(c, m, v);
      c.restore();
    },
  }));
const paperWings: Worn = {
  pieces: [
    ...pair(PAPER_BEAT, paperWing),
    {
      at: "torso",
      layer: [null, null, null, TOP],
      box: { x: -8, y: -4, w: 16, h: 20 },
      paint(c) {
        poly(c, "#ffffff", 0, -3, 5.4, 11, 0, 13.4);
        poly(c, "#d3deeb", 0, -3, -5.4, 11, 0, 13.4);
        line(c, "#9cb4cf", 0.8, 0, -3, 0, 13.4);
      },
    },
  ],
};

// ---------------------------------------------------------------------------------------------
// Legendary: packs

const PIPE = "#c9d1da";
const PIPE_DARK = celShade(PIPE, 0.45);
const FLANGE = "#7b8794";
const RED = "#d42c36";
/** Our trade on their back: a manifold of flanged pipe, a hand wheel, a gauge, and steam to let off. */
const steamPack: Worn = {
  pieces: [
    {
      at: "torso",
      layer: ON_BACK,
      live(c, v, m) {
        const j = leapOf(m);
        const push = Math.min(1, j.wind * 0.8 + j.fly);
        // Pressure builds, then the whole manifold shudders.
        const shake = push > 0 && m.t ? Math.sin(m.t / 19) * 0.5 * push : 0;
        const side = sideOn(v);
        const xs = side ? BACK_X : v === "front" ? FRONT_X : BEHIND_X;
        c.save();
        c.translate(shake, 0);
        for (const x of xs) {
          const s = x < 0 ? -1 : 1;
          line(c, PIPE_DARK, 6, x, -5, x, 12);
          line(c, PIPE, 4.6, x - 0.3, -5, x - 0.3, 12);
          line(c, "#eef2f6", 1.2, x - 1.4, -4, x - 1.4, 11);
          for (const y of [-1, 8.6]) slab(c, x - 4.1, y, 8.2, 2.5, 0.9, FLANGE);
          // The outlet elbow at the top, turned out.
          line(c, PIPE_DARK, 5, x, -6, x + s * 3.4, -9.6);
          line(c, PIPE, 3.6, x, -6, x + s * 3.4, -9.6);
          line(c, FLANGE, 2.4, x + s * 2, -12, x + s * 5.6, -8.2);
          steamPuff(c, x + s * 5, -11, s, m, Math.max(push, swell(cueOf(m), "stop")));
        }
        c.restore();
        if (v === "front") return;
        const cx = side ? -13.6 : 0;
        line(c, FLANGE, 3.4, side ? -9 : -6, 4.6, side ? -13 : 6, 4.6);
        // The hand wheel: a nudge now and then, whirled open for a jump.
        const nudge = m.t ? Math.max(0, Math.sin(m.t / 1900 + m.seed)) * 0.9 : 0;
        const a = nudge + push * (j.ms + 200) * 0.012 + m.phase * 0.25;
        const rx = side ? 1.7 : 5.2;
        c.strokeStyle = RED;
        c.lineWidth = 1.9;
        c.beginPath();
        c.ellipse(side ? cx - 4.4 : cx, 4.6, rx, 5.2, 0, 0, TAU);
        c.stroke();
        c.lineWidth = 1.3;
        c.beginPath();
        for (let i = 0; i < 3; i++) {
          const k = a + (i * Math.PI) / 3;
          const wx = side ? cx - 4.4 : cx;
          c.moveTo(wx - Math.cos(k) * rx, 4.6 - Math.sin(k) * 5);
          c.lineTo(wx + Math.cos(k) * rx, 4.6 + Math.sin(k) * 5);
        }
        c.stroke();
        dot(c, side ? cx - 4.4 : cx, 4.6, 1.3, BRASS);
        if (side) return;
        // The gauge: the needle trembles, and goes into the red.
        dot(c, 0, -4, 3.5, BRASS);
        dot(c, 0, -4, 2.6, "#fbfbf7");
        const n = -2.2 + wave(m, 210) * 0.12 + push * 2.9;
        line(c, RED, 0.9, 0, -4, Math.sin(n) * 2.1, -4 - Math.cos(n) * 2.1);
      },
    },
    harness("#4b5563", RED),
  ],
};
const BACK_X = [-13.4] as const;
const FRONT_X = [-14.6, 14.6] as const;
const BEHIND_X = [-9, 9] as const;
/** What the outlets let off: a lazy wisp standing, a jet in the air, a puff on each step. */
function steamPuff(c: Ctx, x: number, y: number, s: number, m: Motion, push: number) {
  const base = c.globalAlpha;
  const n = push > 0.1 ? 4 : 2;
  const step = Math.min(1, m.stride) * Math.max(0, Math.sin(m.phase * 2 + s)) * 0.5;
  for (let i = 0; i < n; i++) {
    const p = m.t ? (m.t / (push > 0.1 ? 260 : 1500) + i / n + (s < 0 ? 0.4 : 0)) % 1 : 0.35 + i * 0.3;
    const far = 4 + push * 11;
    c.globalAlpha = base * Math.sin(p * Math.PI) * (0.34 + push * 0.5 + step);
    // Jets go down and out: that is what lifts them.
    const px = x + s * p * far + (1 - push) * Math.sin(p * 5 + i) * 1.2;
    const py = y + (push > 0.1 ? -p * 2 + p * p * 10 : -p * 9);
    dot(c, px, py + 0.8, 1.4 + p * (2.4 + push * 2.4), "#c4d5de");
    dot(c, px, py, 1.2 + p * (2.1 + push * 2.2), "#ffffff");
  }
  c.globalAlpha = base;
}

const YELLOW = "#f7bd1e";
const YELLOW_DARK = celShade(YELLOW, 0.36);
/** A hook block on a wire from somewhere above. It sways there until a jump, and then it takes the weight. */
const craneHook: Worn = {
  pieces: [
    {
      at: "torso",
      layer: PAST,
      live(c, v, m) {
        const j = leapOf(m);
        const taut = Math.min(1, j.wind + j.fly);
        const s = Math.min(1, m.stride);
        const side = sideOn(v);
        const swing =
          (wave(m, 640) * 2.2 + (side ? -s * 4 : Math.sin(m.phase - 1) * s * 3) + (m.trail ?? 0) * 18) *
          (1 - taut * 0.85);
        const stop = hitOf(cueOf(m), "stop");
        const ax = side ? -7 : 0;
        const x = ax + swing + (stop > 0 ? Math.sin(stop * TAU * 1.5) * (1 - stop) * 9 : 0);
        const y = -39 + (1 - taut) * 2.4 + j.land * 4 + wave(m, 900) * 0.4 * (1 - taut);
        // The wire fades out on its way up.
        const base = c.globalAlpha;
        for (let i = 0; i < 4; i++) {
          c.globalAlpha = base * (1 - i * 0.26);
          const a = y - 9 - i * 7;
          for (const d of SIDES)
            line(c, "#59626f", 1, x + d * 1.7 - swing * i * 0.2, a, x + d * 1.6 - swing * (i + 1) * 0.2, a - 7);
        }
        c.globalAlpha = base;
        // Slings to both shoulders: slack loops, or straight as rods.
        c.strokeStyle = "#2f7bd6";
        c.lineWidth = 1.8;
        c.beginPath();
        for (const d of SIDES) {
          const ex = side ? ax + d * 3 : d * 14.4;
          c.moveTo(x, y + 9);
          c.quadraticCurveTo(
            (x + ex) / 2 + d * (side ? 2 : 7) * (1 - taut * 0.6),
            -14 + (1 - taut) * 5,
            side ? ex : d * 9.6,
            1,
          );
        }
        c.stroke();
        // The block, its stripes, and the hook with a safety latch.
        slab(c, x - 5.4, y - 10, 10.8, 11, 2.6, YELLOW);
        slab(c, x - 5.4, y - 2.6, 10.8, 3.6, 1.8, YELLOW_DARK);
        for (const k of [-3.4, 0.4])
          poly(c, INK, x + k, y - 3.4, x + k + 2, y - 3.4, x + k + 3.4, y - 6.4, x + k + 1.4, y - 6.4);
        dot(c, x, y - 7.8, 1.1, INK);
        c.strokeStyle = "#7d8895";
        c.lineWidth = 2.5;
        c.beginPath();
        c.moveTo(x, y + 1);
        c.lineTo(x, y + 3.6);
        c.arc(x, y + 6.6, 3, -Math.PI / 2, Math.PI * 0.86);
        c.stroke();
        // A light that turns while it lifts.
        const lit = m.t && Math.sin(m.t / (taut > 0.2 ? 90 : 620)) > 0.2;
        if (lit) dot(c, x + 4.2, y - 11, 3, "rgba(255,120,60,0.32)");
        dot(c, x + 4.2, y - 11, 1.5, lit ? "#ff7a3c" : "#b5442a");
      },
    },
    {
      at: "torso",
      layer: ON_BACK,
      box: { x: -15, y: -4, w: 30, h: 20 },
      paint(c, v) {
        if (v === "front") {
          for (const s of SIDES) slab(c, s * 11.4 - 2, -1.4, 4, 4, 1.4, STEEL);
          return;
        }
        if (v === "back") {
          for (const s of SIDES) line(c, YELLOW, 2.6, s * 7.4, 0, s * -5.6, 12);
          slab(c, -4, 3.4, 8, 5.4, 1.6, INK);
          dot(c, 0, 6, 1.7, STEEL);
          return;
        }
        slab(c, -11, 0.4, 4.2, 11, 1.8, YELLOW);
        dot(c, -9, 1, 2, STEEL);
      },
    },
    {
      at: "torso",
      layer: [CHEST, CHEST, CHEST, null],
      box: { x: -12, y: -2, w: 24, h: 17 },
      paint(c, v) {
        if (v !== "front") {
          line(c, YELLOW, 2.6, -1.6, 0.2, 3, 5, -1.4, 10);
          line(c, YELLOW, 2.4, -8.6, 9.6, 8.6, 9.6);
          return;
        }
        for (const s of SIDES) line(c, YELLOW, 2.7, s * 6.4, 0.4, s * 4.4, 6, s * 7.4, 12);
        line(c, YELLOW, 2.4, -9, 8.6, 9, 8.6);
        slab(c, -2.4, 6.6, 4.8, 4, 1.2, STEEL);
        slab(c, -1, 7.8, 2, 1.6, 0.5, INK);
      },
    },
  ],
};

/** Two survey drones that keep them company, and in a jump take a shoulder each. */
const dronePack: Worn = {
  pieces: [
    {
      at: "torso",
      layer: PAST,
      live(c, v, m) {
        const j = leapOf(m);
        const pull = Math.min(1, j.wind + j.fly);
        const s = Math.min(1, m.stride);
        const side = sideOn(v);
        for (const d of SIDES) {
          // Each on its own slow figure of eight; every few seconds one dips to look at something.
          const look = m.t ? Math.max(0, Math.sin(m.t / 1700 + m.seed + d * 1.4) - 0.8) * 5 : 0;
          const x0 = side ? d * 16 - 3 - s * 5 : d * 21 + Math.sin(m.phase - 0.8) * s * 1.6;
          // A wave sends them round in a loop, one each way.
          const loop = cueOf(m).wave;
          const lap = (m.t / 210) * d;
          const x = x0 * (1 - pull * 0.12) + wave(m, 830, d * 2) * 1.6 * (1 - pull) + Math.sin(lap) * 6 * loop;
          const y =
            -25 -
            pull * 11 -
            (side ? (1 - pull) * 6 : 0) +
            look * 4 +
            wave(m, 520, d) * 1.4 -
            (1 - Math.cos(lap)) * 5 * loop +
            j.wind * 3 +
            (side ? d * 2.4 : 0);
          c.strokeStyle = "#5b6472";
          c.lineWidth = 1;
          c.beginPath();
          c.moveTo(side ? -5 : d * 9, 1);
          c.quadraticCurveTo(side ? -9 : d * 17, -6 + (1 - pull) * 6, x, y + 3);
          c.stroke();
          const tip = (side ? 0.08 : d * 0.05) + s * (side ? 0.16 : 0) + pull * d * -0.06;
          c.save();
          c.translate(x, y);
          c.rotate(tip);
          line(c, INK, 1.7, -7.4, -1.4, 7.4, -1.4);
          for (const e of SIDES) rotor(c, e * 7.4, -3.4, 5.4, m.t / 37 + e + d, m.t ? 0.8 : 0, "#39424f", "#39424f");
          slab(c, -4.4, -3, 8.8, 6, 2.8, "#f3f6fa");
          slab(c, -4.4, 0.4, 8.8, 2.6, 1.3, "#c3ccd8");
          dot(c, v === "front" ? 0 : side ? 2.6 : -9, 0.2, v === "back" ? 0 : 1.7, INK);
          if (v !== "back") dot(c, side ? 3 : 0.5, -0.2, 0.7, "#5cd0ff");
          const on = m.t ? Math.sin(m.t / 330 + d * 2) > -0.2 : true;
          dot(c, -3, 1.6, 0.8, on ? (d < 0 ? "#ff5a4a" : "#4be08a") : "#7d8895");
          c.restore();
        }
      },
    },
    {
      at: "torso",
      layer: ON_BACK,
      bounce: 0.5,
      box: { x: -16, y: -4, w: 32, h: 20 },
      paint(c, v) {
        if (v === "front") {
          for (const s of SIDES) slab(c, s * 11 - 2.4, -1.6, 4.8, 4.6, 1.8, "#c3ccd8");
          return;
        }
        if (v === "back") {
          slab(c, -7.6, -1.6, 15.2, 13.4, 4, "#e6ebf2");
          slab(c, -7.6, 7, 15.2, 4.8, 2.4, "#c3ccd8");
          slab(c, -4.6, 1, 9.2, 4, 1.4, INK);
          for (let i = 0; i < 3; i++) dot(c, -2.8 + i * 2.8, 3, 0.9, i < 2 ? "#5cd0ff" : "#4be08a");
          return;
        }
        slab(c, -14.4, -1.6, 7, 13, 3, "#e6ebf2");
        slab(c, -14.4, 7, 7, 4.4, 2.2, "#c3ccd8");
      },
    },
    harness("#4b5563", "#5cd0ff"),
  ],
};

// ---------------------------------------------------------------------------------------------
// Mythic

const PHOENIX_BEAT: WingBeat = { y: 1.8, rest: 1500, amp: 0.15, beats: 3, power: 0.66 };
/** Feathers from the longest to the shoulder: angle, length, width. */
const PLUMES = [
  [-0.98, 25, 4.4],
  [-0.7, 27, 4.8],
  [-0.42, 25.5, 4.8],
  [-0.12, 22, 4.6],
  [0.2, 17.6, 4.2],
  [0.54, 13, 3.6],
] as const;
const FIRE = [
  [1.08, 1.3, "#d8321f"],
  [0.9, 0.98, "#fb7a1e"],
  [0.62, 0.62, "#ffc53a"],
  [0.34, 0.32, "#fff4c0"],
] as const;
/** Feathers of fire: a red edge, orange, gold, and a heart that is nearly white. */
function phoenixWing(c: Ctx, m: Motion) {
  const j = leapOf(m);
  const heat = 1 + j.burst * 0.26 + j.fly * 0.1 + swell(cueOf(m), "arrive") * 0.42;
  for (const [long, wide, fill] of FIRE) {
    c.fillStyle = fill;
    c.beginPath();
    for (let i = 0; i < PLUMES.length; i++) {
      const [a0, len, w0] = PLUMES[i]!;
      // Each tip licks on its own, along the feather and across it.
      const lick = m.t ? Math.sin(m.t / 120 + i * 1.9 + m.seed) : 0;
      const a = a0 + lick * 0.035;
      const l = len * long * heat * (1 + lick * 0.05);
      const w = w0 * wide * 0.5;
      const cx = Math.cos(a);
      const cy = Math.sin(a);
      c.moveTo(0, 0);
      c.quadraticCurveTo(cx * l * 0.6 - cy * w * 2, cy * l * 0.6 + cx * w * 2, cx * l + cy * lick, cy * l - cx * lick);
      c.quadraticCurveTo(cx * l * 0.5 + cy * w * 2, cy * l * 0.5 - cx * w * 2, 0, 0);
    }
    c.fill();
  }
  dot(c, 3.4, -1, 3.2, "#fb7a1e");
  dot(c, 3.4, -1.2, 2, "#ffe07a");
}
const phoenixWings: Worn = {
  pieces: [
    {
      // Three long tail plumes, streaming out behind a walk and under a jump.
      at: "torso",
      layer: [UNDER, BEHIND, BEHIND, TOP],
      live(c, v, m) {
        const j = leapOf(m);
        const s = Math.min(1, m.stride);
        const side = sideOn(v);
        const { dark } = cueOf(m);
        if (dark > 0.02) {
          const base = c.globalAlpha;
          c.globalAlpha = base * dark * 0.26;
          dot(c, side ? -10 : 0, 1, 30 + wave(m, 300), "#ff9a3c");
          dot(c, side ? -10 : 0, 1, 19, "#ffc75a");
          c.globalAlpha = base;
        }
        const drop = 1 + j.fly * 0.24 * (j.rise + 0.4);
        for (let i = 0; i < 3; i++) {
          const k = i - 1;
          const sway = wave(m, 520, i * 1.3) * 1.4;
          const x0 = side ? -8 : 0;
          const x = side ? -15 - i * 2.4 - s * 8 + sway * 0.6 : k * 8.4 + sway + (v === "front" ? k * 3.4 : 0);
          const y = (side ? 17 - i * 2 - s * 5 : 19 - Math.abs(k) * 2.6) * drop;
          for (const [wide, fill] of TAIL) {
            c.fillStyle = fill;
            c.beginPath();
            c.moveTo(x0, 5);
            c.quadraticCurveTo(x - wide, y * 0.55, x, y);
            c.quadraticCurveTo(x + wide, y * 0.6, x0 + 0.6, 5);
            c.fill();
          }
          dot(c, x, y - 1.6, 1.9, "#ffc53a");
          dot(c, x, y - 1.6, 1, "#2a9d8f");
        }
      },
    },
    ...pair(PHOENIX_BEAT, phoenixWing),
  ],
};
const TAIL = [
  [5.4, "#d8321f"],
  [3, "#fb9b2a"],
] as const;

const LEAF = "#f0bf26";
const LEAF_DEEP = "#b97a12";
/** The gold as the light runs over it, dull to bright. */
const LEAF_LIT = [0, 1, 2, 3, 4, 5].map((k) => lighten(LEAF, k * 0.12));
/** The rays of the back piece, middle out: angle, length. */
const RAYS = [
  [-1.36, 26],
  [-1.02, 27],
  [-0.66, 26],
  [-0.28, 22.5],
  [0.14, 17],
] as const;
const GEMS = ["#d8343f", "#1f9e76", "#2f6fd6"] as const;
/** One gilded leaf with a curled tip, from the origin along +x. */
function leaf(c: Ctx, l: number, w: number) {
  c.moveTo(0, -w * 0.3);
  c.bezierCurveTo(l * 0.3, -w * 1.1, l * 0.72, -w, l, -w * 0.1);
  c.quadraticCurveTo(l * 0.94, -w * 0.5, l * 0.86, -w * 0.1);
  c.quadraticCurveTo(l * 0.9, w * 0.5, l * 0.7, w * 0.8);
  c.bezierCurveTo(l * 0.4, w * 1.1, l * 0.2, w * 0.6, 0, w * 0.3);
}
/** The gilded back piece of a wayang king: carved leaves, a stone in each, and light that runs over the gold. */
function prabaSide(c: Ctx, m: Motion, open: number, small: boolean) {
  const turn = hitOf(cueOf(m), "turn");
  const run = turn > 0 ? turn * 6 - 0.5 : m.t ? (m.t / 900 + m.seed) % 5 : 9;
  for (let i = RAYS.length - 1; i >= 0; i--) {
    const [a, len] = RAYS[i]!;
    const l = len * (0.86 + open * 0.26) * (small ? 0.86 : 1);
    const shine = Math.max(0, 1 - Math.abs(run - i) * 1.4);
    c.save();
    c.rotate(a * (0.96 + open * 0.06) + (m.t ? Math.sin(m.t / 700 + i) * 0.012 : 0));
    c.fillStyle = LEAF_DEEP;
    c.beginPath();
    leaf(c, l + 1.2, 5);
    c.fill();
    c.fillStyle = LEAF_LIT[Math.round(shine * 5)]!;
    c.beginPath();
    leaf(c, l, 3.8);
    c.fill();
    band(c, LEAF_DEEP, 0.8, l * 0.24, 0, l * 0.6, 0.4);
    dot(c, l * 0.7, 0, 1.9, LEAF_DEEP);
    dot(c, l * 0.7, 0, 1.4, GEMS[i % 3]!);
    dot(c, l * 0.7 - 0.4, -0.5, 0.45, "#ffffff");
    c.restore();
  }
}
const praba: Worn = {
  pieces: [
    {
      at: "torso",
      layer: [UNDER, UNDER, UNDER, UNDER],
      when: (m) => upOf(leapOf(m)) > 0 || leapOf(m).land > 0 || cueOf(m).wave > 0.02,
      live(c, v, m) {
        // Behind it all, a slow wheel of light while they are up.
        const j = leapOf(m);
        const k = Math.max(upOf(j), j.land * 0.7, cueOf(m).wave * 0.8);
        const base = c.globalAlpha;
        const x = sideOn(v) ? -5 : 0;
        const r = 26 + k * 17;
        c.globalAlpha = base * k * 0.4;
        c.fillStyle = "#ffe48a";
        c.beginPath();
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU + m.t / 2600;
          const w = i % 2 ? 0.07 : 0.12;
          const l = i % 2 ? r * 0.84 : r;
          c.moveTo(x, -6);
          c.lineTo(x + Math.cos(a - w) * l, -6 + Math.sin(a - w) * l);
          c.lineTo(x + Math.cos(a + w) * l, -6 + Math.sin(a + w) * l);
        }
        c.fill();
        c.globalAlpha = base * k * 0.34;
        dot(c, x, -6, r * 0.62, "#fff3c4");
        c.globalAlpha = base;
      },
    },
    {
      at: "torso",
      layer: ON_BACK,
      live(c, v, m) {
        const j = leapOf(m);
        const open = Math.min(1, j.wind * -0.3 + j.fly + j.land * 0.4 + cueOf(m).wave * 0.8);
        const side = sideOn(v);
        for (const d of SIDES) {
          c.save();
          c.translate(side ? -7 - (d < 0 ? -1.6 : 0) : d * 2.6, side && d < 0 ? 2.4 : 4);
          c.scale(side ? (d < 0 ? -0.66 : -0.84) : d, 1);
          prabaSide(c, m, open, side && d < 0);
          c.restore();
        }
        if (v !== "back") return;
        // The boss in the middle of the back.
        oval(c, 0, 4, 5.4, 6.6, LEAF_DEEP);
        oval(c, 0, 3.8, 4.5, 5.7, LEAF);
        oval(c, 0, 3.8, 2.6, 3.6, "#d8343f");
        oval(c, -0.8, 2.6, 0.8, 1.2, "#ff9a9a");
      },
    },
    {
      at: "torso",
      layer: [CHEST, CHEST, CHEST, null],
      box: { x: -13, y: -3, w: 26, h: 12 },
      paint(c, v) {
        if (v !== "front") {
          line(c, LEAF, 2.4, -6, 0.4, 3.6, 1.8, 6.2, 3.4);
          return;
        }
        // A gilded collar with a stone, and a cap on each shoulder.
        for (const s of SIDES) {
          poly(c, LEAF_DEEP, s * 12, 3.4, s * 8, -1.6, s * 5, 0.2, s * 8.2, 4.4);
          poly(c, LEAF, s * 11.2, 2.6, s * 8, -1, s * 5.6, 0.4, s * 8.2, 3.4);
        }
        band(c, LEAF_DEEP, 3.4, -6, 0.8, 0, 3.8, 6, 0.8);
        band(c, LEAF, 2.2, -6, 0.6, 0, 3.4, 6, 0.6);
        dot(c, 0, 4, 2.2, LEAF_DEEP);
        dot(c, 0, 4, 1.5, "#d8343f");
      },
    },
  ],
};

// ---------------------------------------------------------------------------------------------

const HIDE = "#b8642e";
const HIDE_DARK = celShade(HIDE, 0.34);
/** Leather gauntlets that have been near a lot of steel. */
const weldGloves: Worn = {
  pieces: (["hand", "off"] as const).map((at) => ({
    at,
    over: true,
    live(c: Ctx, _v: View, m: Motion) {
      const cue = cueOf(m);
      const arc =
        cue.hit === "idle" && at === "hand" ? (Math.sin(cue.k * 40) > -0.2 ? Math.sin(cue.k * Math.PI) : 0) : 0;
      const busy = Math.max(cue.wave, arc);
      if (busy > 0.05) {
        const base = c.globalAlpha;
        c.globalAlpha = base * busy * 0.4;
        dot(c, 0, 1, 7, "#9fdcff");
        c.globalAlpha = base;
      }
      // The cuff over the wrist, the hand, a thumb, two seams.
      slab(c, -3.4, -4.6, 6.8, 3.8, 1.2, HIDE_DARK);
      slab(c, -3.4, -4.9, 6.8, 1.4, 0.7, "#e2a25c");
      dot(c, 0, 0.5, 3.5, HIDE_DARK);
      dot(c, -0.2, 0.2, 3.1, HIDE);
      dot(c, 2.5, -0.4, 1.4, HIDE);
      line(c, "#e2a25c", 0.6, -1.4, 1.4, -1.2, -0.8);
      if (busy <= 0.05 || !m.t) return;
      dot(c, 0, 2.6, 1.5 * busy, "#ffffff");
      for (let i = 0; i < 2; i++) {
        const p = (m.t / 430 + i * 0.5 + (at === "off" ? 0.25 : 0)) % 1;
        sparks(c, 0, 2.6, p, 13 * busy, 6, "#fff0a0", "#ff9a2e");
      }
    },
  })),
};

/** A builder's tape on the hip. It catches on the start line of every run. */
const tapeMeasure: Worn = {
  pieces: [
    {
      at: "torso",
      layer: [CHEST, CHEST, BEHIND, CHEST],
      live(c, v, m) {
        const cue = cueOf(m);
        const side = sideOn(v);
        const x = v === "front" ? -8.4 : v === "back" ? 8.4 : -1;
        const y = m.seated ? m.h - 2 : m.h - 1.4;
        const back = side ? -1 : v === "front" ? 1 : -1;
        const stop = hitOf(cue, "stop");
        // Out as they run; a stop reels it in with a whip and a click.
        const out = stop > 0 ? Math.max(0, 1 - stop * 1.9) ** 0.7 : cue.run;
        if (out > 0.03) {
          const long = (side ? 25 : 17) * out;
          const whip = stop > 0 ? Math.sin(stop * 34) * 4 * (1 - stop) : m.t ? Math.sin(m.t / 100) * 0.9 : 0;
          const ex = x + back * long;
          const ey = y + 8.6 * out + whip;
          for (const [w, fill] of TAPE) {
            c.strokeStyle = fill;
            c.lineWidth = w;
            c.lineCap = "butt";
            c.beginPath();
            c.moveTo(x, y + 1.4);
            c.quadraticCurveTo(x + back * long * 0.5, y + 1.6 + whip * 0.7, ex, ey);
            c.stroke();
          }
          // The ticks and the hook at its end.
          for (let i = 1; i < 6; i++) {
            const p = i / 6;
            const q = 1 - p;
            const px = q * q * x + 2 * q * p * (x + back * long * 0.5) + p * p * ex;
            const py = q * q * (y + 1.4) + 2 * q * p * (y + 1.6 + whip * 0.7) + p * p * ey;
            line(c, i % 3 ? INK : RED, 0.7, px, py - 1.3, px, py + (i % 3 ? -0.1 : 0.9));
          }
          line(c, STEEL, 1.3, ex, ey - 1.6, ex, ey + 2.2);
        }
        const click = stop > 0.5 ? Math.sin(((stop - 0.5) / 0.5) * Math.PI) : 0;
        slab(c, x - 3.7, y - 3.3 - click, 7.4, 7.2, 2.2, "#2b3140");
        slab(c, x - 3.7, y - 3.3 - click, 7.4, 5.8, 2.2, "#ffcf24");
        dot(c, x, y - 0.4 - click, 1.9, "#2b3140");
        dot(c, x, y - 0.4 - click, 0.9, RED);
        if (click > 0.1)
          for (const s of SIDES) line(c, "#ffcf24", 0.9, x + s * 4.8, y - 3.4, x + s * (5.6 + click), y - 4.8);
      },
    },
  ],
};
const TAPE = [
  [3.2, "#c9930f"],
  [2.4, "#ffe25a"],
] as const;

/** A glass drop on a gold chain with the sky in it, and a small light that goes round its wearer. */
const skyPendant: Worn = {
  pieces: [
    {
      at: "torso",
      layer: LOW_LAYER,
      live: (c, v, m) => orbit(c, v, m, false),
    },
    {
      at: "torso",
      layer: [CHEST, CHEST, CHEST, null],
      live(c, v, m) {
        const { rain, dark, sun } = cueOf(m);
        const side = sideOn(v);
        const x = side ? 5.4 : 0;
        const y = 7.6 + Math.sin(m.phase * 2) * 0.4 * m.stride;
        line(c, BRASS, 1.2, side ? -2 : -5.4, 0, x, y - 3.2, side ? 5 : 5.4, 0.4);
        const base = c.globalAlpha;
        c.globalAlpha = base * (0.26 + 0.08 * Math.sin(m.t / 520));
        dot(c, x, y, 7.4 + dark * 2, dark > 0.5 ? "#9fb4ff" : rain > 0.5 ? "#8fc4ee" : "#ffe08a");
        c.globalAlpha = base;
        dot(c, x, y, 4.6, BRASS);
        const night = dark > 0.5;
        const wet = !night && rain > 0.5;
        dot(c, x, y, 3.9, night ? "#1c2560" : wet ? "#6f9cc4" : "#5cb8f2");
        if (night) {
          dot(c, x - 0.2, y, 2.2, "#fdf3c4");
          dot(c, x + 0.9, y - 0.6, 1.9, "#1c2560");
          star4(c, x + 2.1, y + 1.5, 0.6, "#ffffff");
        } else if (wet) {
          dot(c, x - 1.1, y - 0.6, 1.4, "#eef4fa");
          dot(c, x + 0.9, y - 0.9, 1.7, "#eef4fa");
          const p = m.t ? (m.t / 420) % 1 : 0.5;
          for (const s of SIDES) line(c, "#cdeaff", 0.7, x + s, y + 0.8 + p * 1.2, x + s - 0.3, y + 1.9 + p * 1.2);
        } else {
          const r = 1.8 + sun * 0.7;
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * TAU + m.t / 1_500;
            line(
              c,
              "#ffe27a",
              0.7,
              x + Math.cos(a) * r,
              y + Math.sin(a) * r,
              x + Math.cos(a) * (r + 1),
              y + Math.sin(a) * (r + 1),
            );
          }
          dot(c, x, y, r * 0.82, "#fff0a8");
        }
        line(c, "rgba(255,255,255,0.8)", 0.8, x - 2.4, y - 1.6, x - 1.2, y - 2.7);
      },
    },
    {
      at: "torso",
      layer: [OVER, OVER, OVER, OVER],
      live: (c, v, m) => orbit(c, v, m, true),
    },
  ],
};
/** The half of the ring in front of them, or the half behind. */
function orbit(c: Ctx, _v: View, m: Motion, front: boolean) {
  const { wave: call, rain, dark } = cueOf(m);
  const fill = dark > 0.5 ? "#e6ecff" : rain > 0.5 ? "#bfe2ff" : "#ffe27a";
  const a = m.t / 1_300 + m.seed;
  const wide = 18 + call * 5;
  const y0 = 2 - call * 3;
  const x = Math.cos(a) * wide;
  const y = y0 + Math.sin(a) * 5.4;
  if (Math.sin(a) >= 0 === front) {
    const base = c.globalAlpha;
    c.globalAlpha = base * 0.3;
    dot(c, x, y, 3.6, fill);
    c.globalAlpha = base;
    star4(c, x, y, 1.6, fill);
  }
  if (call < 0.05) return;
  // A wave opens a ring of stars, joined up like a star chart.
  const base = c.globalAlpha;
  c.globalAlpha = base * call;
  for (let i = 0; i < 9; i++) {
    const k = a + ((i + 1) / 10) * TAU;
    if (Math.sin(k) >= 0 !== front) continue;
    const px = Math.cos(k) * wide;
    const py = y0 + Math.sin(k) * 5.4;
    line(c, fill, 0.5, px, py, Math.cos(k + TAU / 10) * wide, y0 + Math.sin(k + TAU / 10) * 5.4);
    star4(c, px, py, (i % 2 ? 1.5 : 2.1) * call, i % 3 ? "#ffffff" : fill);
  }
  c.globalAlpha = base;
}

type LiveExtra = Extract<
  LobbyExtra,
  | "rotor-pack"
  | "hang-glider"
  | "balloon-bundle"
  | "paper-wings"
  | "steam-pack"
  | "crane-hook"
  | "drone-pack"
  | "phoenix-wings"
  | "praba"
  | "weld-gloves"
  | "tape-measure"
  | "sky-pendant"
>;
export const LIVEWEAR: Record<LiveExtra, Worn> = {
  "rotor-pack": rotorPack,
  "hang-glider": hangGlider,
  "balloon-bundle": balloonBundle,
  "paper-wings": paperWings,
  "steam-pack": steamPack,
  "crane-hook": craneHook,
  "drone-pack": dronePack,
  "phoenix-wings": phoenixWings,
  praba,
  "weld-gloves": weldGloves,
  "tape-measure": tapeMeasure,
  "sky-pendant": skyPendant,
};

// ---------------------------------------------------------------------------------------------
// Shoes

/** One shoe this frame, and what `figure-draw.ts` builds every pair with. One shared object. */
export type ShoeFrame = {
  c: Ctx;
  /** The leg's middle, the shoe's middle, half its length, the ground line, and an upper's height. */
  x: number;
  sx: number;
  rx: number;
  ground: number;
  h: number;
  /** -1 or 1 side on, 0 from the front or back. */
  toe: number;
  back: boolean;
  far: boolean;
  tone: { base: string; cel: string; dark: string };
  /** The clock (0 under reduced motion), the person's phase, the stride, and the jump. */
  t: number;
  seed: number;
  stride: number;
  jump: Leap;
  cue: Cue;
  /** How far this foot is off the floor by its step. */
  up: number;
  sole: (c: Ctx, x: number, ground: number, rx: number, thick: number, toe: number, colour: string) => void;
  upper: (c: Ctx, x: number, base: number, rx: number, h: number, toe: number, fill: string, cel: string) => void;
  shaft: (c: Ctx, x: number, top: number, base: number, tone: ShoeFrame["tone"], collar: string) => void;
};

function flame(c: Ctx, x: number, y: number, w: number, long: number, lean: number) {
  for (const [k, l, fill] of JET) {
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(x - w * k, y);
    c.quadraticCurveTo(x - w * k * 0.8 + lean * 0.4, y + long * l * 0.55, x + lean * l, y + long * l);
    c.quadraticCurveTo(x + w * k * 0.8 + lean * 0.4, y + long * l * 0.55, x + w * k, y);
    c.fill();
  }
}
const JET = [
  [1, 1, "#f4622a"],
  [0.7, 0.7, "#ffb03a"],
  [0.38, 0.4, "#fff3b8"],
] as const;

function rocketBoots(f: ShoeFrame) {
  const { c, x, sx, toe, ground, t, jump: j } = f;
  const flick = t ? Math.sin(t / 37 + x) : 0;
  const cough = j.wind > 0 && j.ms < 0 ? j.wind * 4 : 0;
  const stop = hitOf(f.cue, "stop");
  if (stop > 0) sparks(c, sx, ground - 1, stop, 12, 7, "#ffe07a", "#f4622a");
  const long = 2.2 + flick * 0.5 + f.up * 0.8 + cough + j.burst * 13 + j.fly * (6 + flick);
  const base = ground - 2.4;
  flame(c, sx - toe * 0.8, base + 0.6, 2.1 + j.fly * 0.7, long, -toe * f.stride * 2);
  // The bell under the sole, the shell, a fin at the heel, a light on the shin.
  poly(
    c,
    INK,
    sx - toe * 0.8 - 1.7,
    base - 0.4,
    sx - toe * 0.8 + 1.7,
    base - 0.4,
    sx - toe * 0.8 + 2.5,
    base + 1.2,
    sx - toe * 0.8 - 2.5,
    base + 1.2,
  );
  if (toe !== 0)
    poly(
      c,
      "#ffc93c",
      sx - toe * 3,
      base - 5.4,
      sx - toe * 7,
      base - 0.4,
      sx - toe * 6.4,
      base + 1.4,
      sx - toe * 2.6,
      base - 1,
    );
  else {
    const out = x < 0 ? -1 : 1;
    poly(
      c,
      "#ffc93c",
      sx + out * 2.6,
      base - 5,
      sx + out * 5.6,
      base - 0.4,
      sx + out * 5.2,
      base + 1.2,
      sx + out * 2.4,
      base - 1,
    );
  }
  f.shaft(c, x, base - 6, base - 1, f.tone, "#eef2f7");
  f.sole(c, sx, base + 0.4, f.rx + 0.3, 1.2, toe, "#eef2f7");
  f.upper(c, sx, base - 0.6, f.rx, f.h, toe, f.tone.base, f.tone.cel);
  if (!f.back) dot(c, x + toe * 1.4, base - 4, 1.1, "#8fe3ff");
}

function springShoes(f: ShoeFrame) {
  const { c, sx, toe, ground, t, jump: j } = f;
  // At rest the coils give with a slow bob; a jump winds them flat, lets go, and catches them again.
  const idle = t ? Math.sin(t / 420 + f.seed) * 0.35 : 0;
  const squash = Math.min(
    1,
    j.wind * (j.ms < 0 ? 1 : 0) + Math.sin(j.land * Math.PI) + f.stride * (1 - Math.min(1, f.up)) * 0.4,
  );
  const tall = 4.2 + idle - squash * 2.4;
  const base = ground - tall;
  const reach = ground + j.burst * 8 + j.fly * (3 + (t ? Math.sin(t / 60) * 1.2 * j.fly : 0));
  c.lineCap = "round";
  for (let pass = 0; pass < 2; pass++) {
    c.strokeStyle = pass ? "#ffc93c" : "#a8661a";
    c.lineWidth = pass ? 1.3 : 2.4;
    c.beginPath();
    for (let i = 0; i <= 4; i++) {
      const y = base + ((reach - 0.9 - base) * i) / 4;
      const px = sx + (i % 2 ? 2.8 : -2.8);
      if (i === 0) c.moveTo(px, y);
      else c.lineTo(px, y);
    }
    c.stroke();
  }
  slab(c, sx - f.rx * 0.86, reach - 1.3, f.rx * 1.72, 1.5, 0.7, "#39424f");
  f.sole(c, sx, base + 0.4, f.rx + 0.3, 1.3, toe, "#fdf6e8");
  f.upper(c, sx, base - 0.7, f.rx, f.h, toe, f.tone.base, f.tone.cel);
  if (f.back) return;
  line(c, "#fdf6e8", 0.9, sx - 1.5 + toe, base - 2.8, sx + 1.5 + toe, base - 2.4);
  line(c, "#fdf6e8", 0.9, sx - 1.5 + toe, base - 4, sx + 1.3 + toe, base - 3.6);
}

function cloudSteps(f: ShoeFrame) {
  const { c, sx, toe, ground, t, jump: j } = f;
  const breathe = t ? Math.sin(t / 560 + f.seed + (f.far ? 1.4 : 0)) : 0;
  const fat = 1 + j.wind * 0.2 + j.burst * 0.3 + j.land * 0.24;
  const wide = (f.rx + 1.7 + breathe * 0.35) * fat;
  const y = ground - 1.2 + j.fly * 1.2;
  // The cloud: a shaded base, three lobes that swell in turn, a wisp left behind a step.
  oval(c, sx, y + 0.7, wide, 2 * fat, "#a9c6e4");
  for (let i = -1; i < 2; i++) {
    const puff = (i === 0 ? 1.9 : 1.6) * fat + (t ? Math.sin(t / 560 + i * 2 + f.seed) * 0.25 : 0);
    dot(c, sx + i * wide * 0.52, y - 0.5, puff, "#ffffff");
  }
  oval(c, sx, y + 0.1, wide * 0.9, 1.5 * fat, "#ffffff");
  if (f.stride > 0.2 && toe !== 0) dot(c, sx - toe * (wide + 1.6), y + 0.2, 1.3, "rgba(255,255,255,0.75)");
  const base = ground - 2.9;
  f.shaft(c, f.x, base - 4.6, base - 1, f.tone, "#ffffff");
  f.upper(c, sx, base, f.rx - 0.3, f.h * 0.92, toe, f.tone.base, f.tone.cel);
  if (f.back) return;
  star4(c, sx + toe * 1.2, base - 1.9, 1.05, "#ffe38a");
}

function thunderBoots(f: ShoeFrame) {
  const { c, x, sx, toe, ground, t, jump: j } = f;
  const live = Math.min(1, j.wind + j.fly + j.land);
  // Every so often a spark runs over the sole; each step strikes one too.
  const beat = t ? (t / 1000 + f.seed * 0.7 + (f.far ? 0.5 : 0)) % 2.3 : 1;
  const strike = Math.max(live, beat < 0.16 ? 1 : 0, f.stride * (f.up < 0.5 ? 0.9 : 0));
  const was = c.globalAlpha;
  c.globalAlpha = was * (0.16 + strike * 0.3);
  oval(c, sx, ground + 0.2, f.rx + 1.6 + live * 1.6, 1.8 + live, "#5cbeff");
  c.globalAlpha = was;
  f.shaft(c, x, ground - 8.4, ground - 2.2, f.tone, "#ffd83a");
  f.sole(c, sx, ground, f.rx + 0.4, 1.9, toe, strike > 0.3 ? "#fff2a0" : "#ffd83a");
  f.upper(c, sx, ground - 1.7, f.rx, f.h, toe, f.tone.base, f.tone.cel);
  if (!f.back || toe !== 0) {
    const bx = x + toe * 0.6;
    const by = ground - 8;
    poly(
      c,
      "#ffd83a",
      bx + 0.9,
      by,
      bx - 1.6,
      by + 3.1,
      bx,
      by + 3.1,
      bx - 0.9,
      by + 5.6,
      bx + 1.8,
      by + 2.2,
      bx + 0.2,
      by + 2.2,
    );
  }
  const stop = hitOf(f.cue, "stop");
  if (stop > 0) sparks(c, sx, ground - 1, stop, 14, 8, "#e6f8ff", "#4aa9ee");
  if (strike <= 0.3 || !t) return;
  const flick = Math.floor(t / 55) % 3;
  c.strokeStyle = "#d9f4ff";
  c.lineWidth = 1.1;
  c.lineJoin = "miter";
  c.beginPath();
  for (const s of SIDES) {
    const x0 = sx + s * (f.rx + 0.6);
    c.moveTo(x0, ground - 1);
    c.lineTo(x0 + s * (1.6 + flick * 0.5), ground - 3 - flick);
    c.lineTo(x0 + s * 1.4, ground - 3.8);
    c.lineTo(x0 + s * (3.4 + live * 2), ground - 6 + flick);
  }
  c.stroke();
}

type LiveShoes = Extract<LobbyShoes, "rocket-boots" | "spring-shoes" | "cloud-steps" | "thunder-boots">;
export const LIVEWEAR_SHOES: Record<LiveShoes, (f: ShoeFrame) => void> = {
  "rocket-boots": rocketBoots,
  "spring-shoes": springShoes,
  "cloud-steps": cloudSteps,
  "thunder-boots": thunderBoots,
};
