import type { LobbyExtra } from "@plaza/contracts";
import { ball, capsule, celShade, lighten, shade, type Box } from "./figure-kit";
import { LIVEWEAR } from "./figure-livewear";
import { OFFICE_WORN } from "./figure-office-wear";
import { BADGE, GUARD_NAVY, badgeShield, type StaffExtra } from "./figure-staff";
import {
  BEHIND,
  CHEST,
  cueOf,
  leapOf,
  OVER,
  TOP,
  placeWing,
  UNDER,
  type Layers,
  type LivePiece,
  type Motion,
  type Piece,
  type View,
  type WingBeat,
  type Worn,
} from "./figure-worn";
import { hitOf } from "./live-cues";
import { notes } from "./live-bits";
import { clamp01 } from "./procedural";

/**
 * Every carried and worn extra, as pieces on the body's anchors (`figure-worn.ts`). What sits on the
 * head (headphones, a mask, earrings) stays with the head sprite in `figure-draw.ts`.
 *
 * The torso anchor is the neck: the body is about 10.4 either side, 14 down to the hem (12 seated)
 * and 23 down to the floor; the head comes down to about y = 0. Side on, +x is forward. From the
 * front the person's right side is -x, from behind +x. The hand anchor is the middle of the palm; the
 * hand itself is drawn over what it holds, so a grip needs no fingers.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const CREAM = "#f4f1ea";
const INK = "#22202a";
const GOLD = "#f0bf26";
const STEEL = "#aab2bd";

const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });

function dot(c: Ctx, x: number, y: number, r: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}
function oval(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  c.fill();
}
function slab(c: Ctx, x: number, y: number, w: number, h: number, r: number | number[], fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
function poly(c: Ctx, fill: string, ...pts: number[]) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
  c.closePath();
  c.fill();
}
function line(c: Ctx, colour: string, width: number, ...pts: number[]) {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
  c.stroke();
}
/** A strap or cord along one soft curve. */
function curve(
  c: Ctx,
  colour: string,
  width: number,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
) {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(x0, y0);
  c.quadraticCurveTo(cx, cy, x1, y1);
  c.stroke();
}
function star5(c: Ctx, x: number, y: number, s: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 === 0 ? s : s * 0.5;
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.closePath();
  c.fill();
}
/** A five-petal bloom. */
function bloom(c: Ctx, x: number, y: number, s: number, fill: string, heart: string) {
  c.fillStyle = fill;
  c.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU - Math.PI / 2;
    const px = x + Math.cos(a) * s * 0.55;
    const py = y + Math.sin(a) * s * 0.55;
    c.moveTo(px + s * 0.5, py);
    c.arc(px, py, s * 0.5, 0, TAU);
  }
  c.fill();
  dot(c, x, y, s * 0.36, heart);
}

// Where the usual kinds of thing go, by view: front, near side, far side, back.
const ON_BACK: Layers = [BEHIND, BEHIND, BEHIND, TOP];
const ON_CHEST: Layers = [CHEST, CHEST, CHEST, null];
const ROUND_BODY: Layers = [CHEST, CHEST, CHEST, CHEST];
const ON_HIP: Layers = [CHEST, CHEST, BEHIND, CHEST];

// ---------------------------------------------------------------------------------------------
// Straps

/** Two shoulder straps: down the chest from the front, looped round the near shoulder side on. */
function twoStraps(colour: string, width = 2.4): Piece {
  return {
    at: "torso",
    layer: ON_CHEST,
    box: box(-12, -2, 24, 17),
    paint(c, v) {
      if (v === "front") {
        for (const s of SIDES) curve(c, colour, width, s * 5.6, 0.4, s * 7, 6, s * 9.2, 10.6);
        return;
      }
      curve(c, colour, width, -1.6, 0.2, 5.4, 4.6, -1.4, 9.6);
      line(c, colour, width * 0.8, -1.4, 9.6, -8.6, 9.2);
    },
  };
}

/**
 * One strap across the body, from the left shoulder down to the right hip. Side on it climbs from
 * the near hip to the shoulder, or runs over the near shoulder and away round the chest.
 */
function crossStrap(colour: string, width = 1.7, hip = 10): Piece {
  return {
    at: "torso",
    layer: ROUND_BODY,
    box: box(-12, -2, 24, 17),
    paint(c, v) {
      if (v === "front") curve(c, colour, width, 5.8, 0.2, 0.4, 4, -9.4, hip);
      else if (v === "back") curve(c, colour, width, -5.8, 0.2, -0.4, 4, 9.4, hip);
      else if (v === "near") {
        curve(c, colour, width, 1.4, 0, 6, 3.4, 2.2, hip);
        curve(c, colour, width, 0.4, 0, -7, 3, -4, hip);
      } else {
        curve(c, colour, width, -0.6, 0.2, 5.4, 3.4, 9.4, hip - 1.4);
        curve(c, colour, width, -1.4, 0.2, -6.4, 3.4, -9.4, hip - 1.4);
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------
// On the back

const PACK_GREEN = "#33916a";

const backpack: Worn = {
  pieces: [
    {
      at: "torso",
      layer: ON_BACK,
      bounce: 1.5,
      box: box(-20, -4, 40, 22),
      paint(c, v) {
        const dark = celShade(PACK_GREEN, 0.3);
        const trim = "#22684b";
        if (v === "front") {
          // Its shoulders and sides just show round the body.
          slab(c, -12.4, -0.6, 24.8, 13, 5, PACK_GREEN);
          return;
        }
        if (v === "back") {
          slab(c, -2.2, -2.4, 4.4, 3.4, 1.6, trim);
          slab(c, -8.8, -0.8, 17.6, 14.6, [5.4, 5.4, 3.6, 3.6], PACK_GREEN);
          curve(c, trim, 0.9, -7, 4.4, 0, 2.2, 7, 4.4);
          slab(c, -6.4, 6.4, 12.8, 6.2, 2.4, dark);
          line(c, trim, 0.9, -5, 8.2, 5, 8.2);
          slab(c, 1.6, 7.6, 1.6, 2.4, 0.7, GOLD);
          return;
        }
        // In profile: the bag against the back, its pocket behind that.
        slab(c, -18.8, 5, 5, 7.4, 2.4, dark);
        slab(c, -16.8, -1, 10, 14.6, [4.6, 2, 2, 3.6], PACK_GREEN);
        line(c, trim, 0.9, -14.6, 1.8, -14.6, 11);
        slab(c, -11.4, -2.6, 3, 2.6, 1.2, trim);
      },
    },
    twoStraps("#22684b", 2.5),
  ],
};

/** The cape's cloth, live: hem waves run along it, and it streams out behind a walk. */
const capeCloth: LivePiece = {
  at: "torso",
  layer: [UNDER, BEHIND, BEHIND, TOP],
  live(c, v, m) {
    const red = "#c22636";
    const fold = "#8f1a33";
    const cue = cueOf(m);
    // A sharp turn swings it round: out one way, back the other, and still.
    const swirl = cue.hit === "turn" ? Math.sin(cue.k * TAU * 1.25) * (1 - cue.k) : 0;
    const s = Math.min(1, m.stride);
    const w = m.t / (430 - s * 190) + m.seed;
    // A jump pulls it long and thin going up; coming down it fills with air, and settles after.
    const j = leapOf(m);
    const full = Math.max(0, -j.rise, j.land * j.land);
    const thin = Math.max(0, j.rise) * j.fly;
    const lift = s * 2.4 + full * 9 - thin * 5;
    const bottom = m.h + (m.seated ? 5.5 : 6.4) - lift * 0.5;
    if (v === "front" || v === "back") {
      const sway = swirl * 9 + Math.sin(m.phase - 0.9) * s * 1.6 + (m.t ? Math.sin(m.t / 1300 + m.seed) * 0.4 : 0);
      const half = (v === "back" ? 11.6 : 13.4) + full * 6.4 - thin * 3;
      const hem = (k: number) => bottom + Math.sin(w + k * 3.2) * (0.5 + s * 1);
      c.fillStyle = red;
      c.beginPath();
      c.moveTo(-8, -0.8);
      c.quadraticCurveTo(0, -2, 8, -0.8);
      c.quadraticCurveTo(10.6, bottom * 0.45, half + sway, hem(1));
      c.quadraticCurveTo(half * 0.55 + sway, hem(0.7) + 2.2, half * 0.2 + sway, hem(0.4) + 0.4);
      c.quadraticCurveTo(-half * 0.3 + sway, hem(0) - 1, -half * 0.55 + sway, hem(-0.4) + 1);
      c.quadraticCurveTo(-half * 0.85 + sway, hem(-0.8) + 1.4, -half + sway, hem(-1));
      c.quadraticCurveTo(-10.6, bottom * 0.45, -8, -0.8);
      c.fill();
      // Two folds, each one hard shade step, and the shaded right edge.
      c.fillStyle = fold;
      c.beginPath();
      for (const k of [-0.42, 0.22]) {
        const x = k * half + sway;
        c.moveTo(k * 9, 2);
        c.quadraticCurveTo(x + 0.6, bottom * 0.6, x + 1.6, hem(k) + 0.6);
        c.lineTo(x - 1.2, hem(k) + 0.3);
        c.quadraticCurveTo(x - 0.8, bottom * 0.6, k * 9, 2);
      }
      c.moveTo(8, -0.6);
      c.quadraticCurveTo(10.6, bottom * 0.45, half + sway, hem(1));
      c.lineTo(half * 0.74 + sway, hem(0.8) + 1.4);
      c.quadraticCurveTo(8.4, bottom * 0.5, 8, -0.6);
      c.fill();
      if (v === "back") slab(c, -7.4, -2, 14.8, 3.2, 1.6, "#a11f30");
      return;
    }
    // Side on it hangs off the back and streams out while walking.
    const out = 3.4 + s * 6.4 + full * 7 + swirl * 8 + Math.sin(w) * (0.5 + s * 1.5);
    const y = bottom - s * 2.6 - full * 5 + Math.sin(w + 1) * (0.2 + s * 1.2);
    c.fillStyle = red;
    c.beginPath();
    c.moveTo(3.4, -1);
    c.quadraticCurveTo(-7.4, -1.2, -9.4, 2);
    c.quadraticCurveTo(-10.4 - out * 0.4, bottom * 0.5, -9.6 - out, y);
    c.quadraticCurveTo(-7.4 - out * 0.5, y + 1.8 + Math.sin(w + 2) * 0.6, -2.6 - out * 0.2, y + 0.6);
    c.quadraticCurveTo(-4.4, bottom * 0.5, 3.4, -1);
    c.fill();
    c.fillStyle = fold;
    c.beginPath();
    c.moveTo(-5, 1);
    c.quadraticCurveTo(-8.6 - out * 0.3, bottom * 0.55, -6.4 - out * 0.7, y + 1);
    c.lineTo(-4.2 - out * 0.45, y + 1.2);
    c.quadraticCurveTo(-6.4 - out * 0.1, bottom * 0.55, -5, 1);
    c.fill();
  },
};
const cape: Worn = {
  pieces: [
    capeCloth,
    {
      at: "torso",
      layer: ON_CHEST,
      box: box(-10, -3, 20, 8),
      paint(c, v) {
        if (v === "front") {
          // The collar over both shoulders and its gold clasp.
          for (const s of SIDES) poly(c, "#c22636", s * 9, -0.6, s * 4, -1.6, s * 2, 0.6, s * 7.6, 2.4);
          line(c, GOLD, 1.1, -3.4, 0.9, 0, 2, 3.4, 0.9);
          dot(c, 0, 2.1, 1.7, GOLD);
          dot(c, 0, 2.1, 0.8, "#c22636");
          return;
        }
        poly(c, "#c22636", -7, -1.4, 4.6, -1.4, 6, 1, 1, 2.6, -7, 3);
        dot(c, 5, 1, 1.5, GOLD);
      },
    },
  ],
};

const WOOD = "#c56a1c";
const guitar: Worn = {
  pieces: [
    {
      at: "torso",
      layer: ON_BACK,
      bounce: 0.9,
      box: box(-22, -16, 44, 40),
      paint(c, v) {
        const dark = "#3b2416";
        c.save();
        if (v === "near" || v === "far") {
          // Edge on, the neck leaning back over the shoulder.
          c.translate(-12, 8);
          c.rotate(-0.2);
          line(c, dark, 2.2, 0.6, -4, 0.6, -18);
          slab(c, -0.9, -21, 3, 4.4, 1, "#5b3a24");
          slab(c, -2.6, -5.5, 5.4, 15.5, 2.6, celShade(WOOD, 0.3));
          slab(c, -2.6, -5.5, 2.2, 15.5, [2.6, 1, 1, 2.6], WOOD);
          c.restore();
          return;
        }
        // Slung low on the right, the neck up past the left shoulder.
        const s = v === "front" ? -1 : 1;
        c.translate(s * 3, 7);
        c.rotate(-s * 0.72);
        line(c, dark, 2.4, 0, -5, 0, -17);
        slab(c, -1.9, -21.4, 3.8, 5, 1.1, "#5b3a24");
        for (const k of SIDES) for (const y of [-20.2, -18.2]) dot(c, k * 2.3, y, 0.7, "#e6e0d2");
        oval(c, 0, 5, 6.6, 6, WOOD);
        oval(c, 0, -2.4, 4.8, 4.2, WOOD);
        if (v === "back") {
          dot(c, 0, 0.8, 2, dark);
          slab(c, -2.6, 5.6, 5.2, 1.4, 0.5, dark);
          line(c, "#f2e6cc", 0.5, -0.6, 5.6, -0.4, -16);
          line(c, "#f2e6cc", 0.5, 0.6, 5.6, 0.4, -16);
        }
        c.restore();
      },
    },
    {
      at: "torso",
      layer: ON_CHEST,
      box: box(-12, -2, 24, 17),
      paint(c, v) {
        if (v === "front") curve(c, "#5b3a24", 2, 6, 0.4, 0, 5, -9.4, 11);
        else {
          curve(c, "#5b3a24", 2, -1, 0.2, 6, 5, 0, 10.6);
          line(c, "#5b3a24", 1.8, 0, 10.6, -8.8, 11);
        }
      },
    },
  ],
};

const DECK = "#f97316";
const skateboard: Worn = {
  pieces: [
    {
      at: "torso",
      layer: ON_BACK,
      when: (m) => leapOf(m).fly <= 0,
      bounce: 1,
      box: box(-22, -12, 44, 36),
      paint(c, v) {
        c.save();
        const wheel = (x: number, y: number) => {
          dot(c, x, y, 1.9, "#e8ebf0");
          dot(c, x, y, 0.7, "#8a93a0");
        };
        if (v === "near" || v === "far") {
          // Edge on down the back: the deck curling at nose and tail, wheels outward.
          c.translate(-11.4, 6);
          c.rotate(-0.1);
          for (const y of [-7, 7]) {
            slab(c, -4, y - 0.8, 4, 1.6, 0.4, "#8a93a0");
            wheel(-4.6, y);
          }
          curve(c, INK, 2.6, -1.8, -13.6, 1.4, -11, 0.4, -7);
          line(c, INK, 2.6, 0.4, -7, 0.4, 7);
          curve(c, INK, 2.6, 0.4, 7, 1.4, 11, -1.8, 13.6);
          line(c, DECK, 1.2, -0.6, -7, -0.6, 7);
          c.restore();
          return;
        }
        const s = v === "front" ? -1 : 1;
        c.translate(0, 6);
        c.rotate(s * 0.62);
        slab(c, -4.4, -16.4, 8.8, 32.8, 4.4, INK);
        slab(c, -3.6, -15.6, 7.2, 31.2, 3.6, DECK);
        if (v === "back") {
          slab(c, -3.6, -3, 7.2, 1.8, 0, "#fde047");
          slab(c, -3.6, 0.4, 7.2, 1.8, 0, "#22c1c3");
          star5(c, 0, 5, 2.4, "#fde047");
        }
        for (const y of [-10.6, 10.6]) {
          slab(c, -4.6, y - 0.8, 9.2, 1.6, 0.6, "#8a93a0");
          wheel(-4.8, y);
          wheel(4.8, y);
        }
        c.restore();
      },
    },
    {
      // In a jump it is off the back and under the feet: one flip, then down on it.
      at: "torso",
      layer: [UNDER, UNDER, UNDER, UNDER],
      when: (m) => leapOf(m).fly > 0,
      live(c, v, m) {
        const { fly, rise, ms } = leapOf(m);
        const turn = clamp01((ms - 70) / 330) * TAU;
        const deck = Math.cos(turn);
        const side = v === "near" || v === "far";
        const w = 15.5;
        const y = 23.6 + Math.sin(turn / 2) * 4.6;
        c.save();
        c.translate(0, y);
        c.rotate(-0.24 * Math.max(0, rise) * (side ? 1 : 0.6));
        c.scale(fly, fly);
        // The deck's face shows while it is over: orange under, dark grip on top.
        const h = Math.abs(Math.sin(turn)) * 4.4 + 1;
        if (deck > 0) for (const x of SIDES) dot(c, x * 9.2, h + 1, 1.9, "#e8ebf0");
        else for (const x of SIDES) dot(c, x * 9.2, -h - 1, 1.9, "#e8ebf0");
        slab(c, -w, -h, w * 2, h * 2, Math.min(h, 4), Math.sin(turn) > 0 ? DECK : INK);
        if (Math.sin(turn) > 0.3) slab(c, -1.4, -h, 2.4, h * 2, 0, "#fde047");
        c.restore();
      },
    },
    twoStraps("#2b3240", 2),
  ],
};

const katana: Worn = {
  pieces: [
    {
      at: "torso",
      layer: ON_BACK,
      bounce: 0.6,
      box: box(-24, -18, 48, 40),
      paint(c, v) {
        const hilt = "#b3202d";
        const draw = (x0: number, y0: number, x1: number, y1: number) => {
          // From the chape to the guard, then the wrapped hilt beyond it.
          const l = Math.hypot(x1 - x0, y1 - y0);
          const ux = (x1 - x0) / l;
          const uy = (y1 - y0) / l;
          line(c, INK, 3.2, x0, y0, x1, y1);
          dot(c, x0, y0, 1.7, GOLD);
          line(c, "#4a4656", 0.8, x0 + ux * 3 + uy * 0.6, y0 + uy * 3 - ux * 0.6, x1 + uy * 0.6, y1 - ux * 0.6);
          line(c, hilt, 3, x1 + ux * 2.4, y1 + uy * 2.4, x1 + ux * 9, y1 + uy * 9);
          for (const k of [3.6, 5.8, 8]) dot(c, x1 + ux * k, y1 + uy * k, 0.8, CREAM);
          line(
            c,
            GOLD,
            1.7,
            x1 + ux * 1.2 - uy * 2.6,
            y1 + uy * 1.2 + ux * 2.6,
            x1 + ux * 1.2 + uy * 2.6,
            y1 + uy * 1.2 - ux * 2.6,
          );
        };
        // Right-handed: the hilt stands over the right shoulder.
        if (v === "front") draw(12.6, 15.6, -9.4, -1.6);
        else if (v === "back") draw(-11.6, 14.6, 8.4, -1.4);
        else draw(-10.6, 16, -13.2, -3.4);
      },
    },
    {
      at: "torso",
      layer: ON_CHEST,
      box: box(-12, -2, 24, 17),
      paint(c, v) {
        if (v === "front") curve(c, INK, 1.7, -6, 0.4, 0, 6, 9.6, 10.4);
        else {
          curve(c, INK, 1.7, -1, 0.2, 5.4, 4.6, 0, 9.4);
          line(c, INK, 1.7, 0, 9.4, -8.8, 9.6);
        }
      },
    },
  ],
};

const blueprintTube: Worn = {
  pieces: [
    {
      at: "torso",
      layer: ON_BACK,
      bounce: 0.8,
      box: box(-22, -16, 44, 38),
      paint(c, v) {
        const tube = "#3667b8";
        const draw = (x0: number, y0: number, x1: number, y1: number) => {
          const l = Math.hypot(x1 - x0, y1 - y0);
          const ux = (x1 - x0) / l;
          const uy = (y1 - y0) / l;
          // A roll of drawings standing out of the open end.
          line(c, "#fbfaf6", 3.6, x1, y1, x1 + ux * 3.4, y1 + uy * 3.4);
          line(
            c,
            "#a9c4ea",
            1,
            x1 + ux * 3.8 - uy * 1.1,
            y1 + uy * 3.8 + ux * 1.1,
            x1 + ux * 3.8 + uy * 1.1,
            y1 + uy * 3.8 - ux * 1.1,
          );
          line(c, tube, 6.4, x0, y0, x1, y1);
          line(c, "#1f3f7a", 6.4, x0, y0, x0 + ux * 1.6, y0 + uy * 1.6);
          c.lineCap = "butt";
          c.strokeStyle = "#f2c22e";
          c.lineWidth = 6.4;
          for (const k of [0.3, 0.72]) {
            c.beginPath();
            c.moveTo(x0 + ux * l * k, y0 + uy * l * k);
            c.lineTo(x0 + ux * (l * k + 1.5), y0 + uy * (l * k + 1.5));
            c.stroke();
          }
        };
        if (v === "front") draw(10.6, 14, -9.6, -2.6);
        else if (v === "back") draw(-8.6, 12.4, 7.6, -1.8);
        else draw(-11.6, 13.4, -14, -4.4);
      },
    },
    {
      at: "torso",
      layer: ON_CHEST,
      box: box(-12, -2, 24, 17),
      paint(c, v) {
        if (v === "front") curve(c, "#1f2937", 1.9, -6, 0.4, 0, 6, 9.6, 10.4);
        else {
          curve(c, "#1f2937", 1.9, -1, 0.2, 5.4, 4.6, 0, 9.4);
          line(c, "#1f2937", 1.9, 0, 9.4, -8.8, 9.6);
        }
      },
    },
  ],
};

const FLAME = [
  [2.8, 1, "#f4622a"],
  [1.9, 0.72, "#fb9d35"],
  [1, 0.42, "#fff0a8"],
] as const;
/** A cough of smoke, drifting back and up. */
function smokeRing(c: Ctx, x: number, y: number, k: number) {
  const base = c.globalAlpha;
  c.globalAlpha = base * (1 - k) * 0.9;
  for (let i = 0; i < 3; i++)
    dot(c, x - 4 - k * (6 + i * 4), y - k * i * 4 - i, 1.6 + k * (3.4 - i * 0.5), i ? "#e6e9ee" : "#c3c9d2");
  c.globalAlpha = base;
}
const jetpack: Worn = {
  pieces: [
    {
      at: "torso",
      layer: ON_BACK,
      live(c, v, m) {
        // The flames: short and lazy standing, long and shaking on the move.
        const s = Math.min(1, m.stride);
        const f = m.t ? Math.sin(m.t / 47) * 0.6 + Math.sin(m.t / 29 + 1) * 0.4 : 0;
        // A jump: a cough while it lights, a long roar, a low hum to hover on, a push before the floor.
        const j = leapOf(m);
        const cough = j.wind > 0 && j.ms < 0 ? (Math.sin(m.t / 21) > 0.2 ? 5 : -2) * j.wind : 0;
        const puff = hitOf(cueOf(m), "stop");
        const roar = j.burst * 15 + j.fly * (6 + j.rise * 2) + cough;
        const long = 4.4 + s * 4.6 + roar + f * (0.8 + s * 1.2 + roar * 0.12);
        const fat = 1 + Math.min(0.5, Math.max(0, roar) * 0.035);
        const xs = v === "front" || v === "back" ? [-5.2, 5.2] : [-13.6];
        if (puff > 0) smokeRing(c, xs[0]!, 17, puff);
        for (const x of xs) {
          const y = 13;
          const lean = (v === "near" || v === "far" ? -s * 2.6 : 0) + f * 0.5;
          for (const [w0, k, fill] of FLAME) {
            const w = w0 * fat;
            c.fillStyle = fill;
            c.beginPath();
            c.moveTo(x - w, y);
            c.quadraticCurveTo(x - w * 0.9 + lean * k * 0.4, y + long * k * 0.55, x + lean * k, y + long * k);
            c.quadraticCurveTo(x + w * 0.9 + lean * k * 0.4, y + long * k * 0.55, x + w, y);
            c.fill();
          }
        }
      },
    },
    {
      at: "torso",
      layer: ON_BACK,
      bounce: 0.7,
      box: box(-20, -6, 40, 22),
      paint(c, v) {
        const tank = (x: number) => {
          slab(c, x - 3, 10, 6, 3.8, 1, "#4b5563");
          slab(c, x - 4.2, -2.6, 8.4, 14, [4.2, 4.2, 2, 2], "#c3cad4");
          slab(c, x - 4.2, 2.2, 8.4, 2.6, 0, "#d8343f");
          slab(c, x - 1.6, -4.2, 3.2, 2.6, 1.2, "#d8343f");
        };
        if (v === "near" || v === "far") {
          tank(-13.6);
          slab(c, -10.6, 3, 3, 5, 1, "#4b5563");
          return;
        }
        if (v === "front") {
          for (const s of SIDES) tank(s * 9.6);
          return;
        }
        slab(c, -3, 2, 6, 7.6, 1.6, "#4b5563");
        for (const s of SIDES) tank(s * 5.2);
        dot(c, 0, 4.6, 1.3, "#7ce0ff");
      },
    },
    twoStraps("#374151", 2.3),
  ],
};

// ---------------------------------------------------------------------------------------------
// Wings

/** A pair of wings, live flap over still sprites: `paint` is the wing on +x, its root at the origin. */
function wings(reach: Box, paint: (c: Ctx) => void, o: WingBeat & { back?: (c: Ctx) => void }): Worn {
  const wing = (dir: -1 | 1): Piece => {
    const still: Piece = {
      at: "torso",
      box: reach,
      paint,
    };
    return {
      at: "torso",
      layer: ON_BACK,
      live(c, v, m) {
        c.save();
        placeWing(c, v, m, dir, o);
        drawStill(c, still, dir < 0);
        c.restore();
      },
    };
  };
  const pieces: Piece[] = [wing(-1), wing(1)];
  if (o.back) pieces.push({ at: "torso", layer: [null, null, null, TOP], box: box(-8, -2, 16, 16), paint: o.back });
  return { pieces };
}

/** Paints a wing straight: a handful of fills. The far (or viewer's left) one is not shaded differently. */
function drawStill(c: Ctx, p: Piece, _far: boolean) {
  if ("paint" in p) p.paint(c, "front");
}

const angel = wings(
  box(-1, -14, 22, 28),
  (c) => {
    // Long primaries at the back, a layer of coverts over them, a plump leading edge.
    c.fillStyle = "#d5dcee";
    c.beginPath();
    c.moveTo(0, 3);
    c.bezierCurveTo(5, -6, 11, -13.4, 17.4, -11);
    c.quadraticCurveTo(18.6, -7.6, 16.4, -4.6);
    c.quadraticCurveTo(18, -2, 15, 0.4);
    c.quadraticCurveTo(15.8, 3.2, 12, 4.6);
    c.quadraticCurveTo(11.6, 7.4, 7.4, 7.4);
    c.quadraticCurveTo(3, 8.4, 0, 5);
    c.fill();
    c.fillStyle = "#fbfcff";
    c.beginPath();
    c.moveTo(0, 2);
    c.bezierCurveTo(4.6, -6.4, 10.6, -12.8, 16.6, -11);
    c.quadraticCurveTo(16.4, -7.4, 13, -5.4);
    c.quadraticCurveTo(13.6, -2.8, 10, -1.4);
    c.quadraticCurveTo(9.6, 1.4, 6, 1.8);
    c.quadraticCurveTo(4, 4.4, 0, 3.8);
    c.fill();
  },
  { y: 1.6, rest: 1700, amp: 0.13, beats: 3, power: 0.62 },
);

const butterfly = wings(
  box(-1, -17, 24, 32),
  (c) => {
    oval(c, 10.4, -6.6, 10.2, 7.4, "#6d2fdb", -0.6);
    oval(c, 10.2, -6.4, 7.6, 5.2, "#ef6fb4", -0.6);
    oval(c, 7.4, -3.8, 4, 2.6, "#fbb4da", -0.6);
    dot(c, 14.6, -10.2, 2.1, "#fde047");
    dot(c, 17.4, -6.2, 1.2, "#fde047");
    oval(c, 8.2, 5.4, 7, 5, "#2358d8", 0.6);
    oval(c, 8, 5.2, 4.6, 3, "#3ac9e6", 0.6);
    dot(c, 10.6, 7.2, 1.2, "#fde047");
  },
  { y: 3.6, rest: 1300, amp: 0.2, beats: 5, power: 0.5 },
);

const dragonWings = wings(
  box(-1, -20, 26, 32),
  (c) => {
    // Leather between three fingers, the arm bone on top with a claw at the wrist.
    const hide = "#8e2f56";
    c.fillStyle = hide;
    c.beginPath();
    c.moveTo(0, 2);
    c.quadraticCurveTo(2, -9, 8.6, -13.4);
    c.quadraticCurveTo(15.6, -12.6, 21.4, -6.8);
    c.quadraticCurveTo(17.4, -5.6, 17.2, -0.4);
    c.quadraticCurveTo(12.6, -1.6, 11.2, 4.2);
    c.quadraticCurveTo(7.4, 1.8, 4.8, 7);
    c.quadraticCurveTo(2.4, 4.4, 0, 5);
    c.fill();
    c.fillStyle = celShade(hide, 0.34);
    c.beginPath();
    c.moveTo(8.6, -13);
    c.quadraticCurveTo(13.4, -6, 17.2, -0.4);
    c.quadraticCurveTo(12.6, -1.6, 11.2, 4.2);
    c.quadraticCurveTo(10.2, -5, 8.6, -13);
    c.fill();
    const bone = "#d8577f";
    curve(c, bone, 2.1, 0, 2.4, 2, -8.4, 8.6, -13);
    curve(c, bone, 1.2, 8.6, -13, 15.4, -12, 21, -6.9);
    curve(c, bone, 1, 8.6, -13, 13.6, -6, 17, -0.6);
    curve(c, bone, 1, 8.6, -13, 10, -4.6, 11.2, 3.8);
    poly(c, CREAM, 7.2, -13.4, 8.2, -17.6, 10, -13);
  },
  { y: 3.4, rest: 1500, amp: 0.17, beats: 2, power: 0.72 },
);

const mechWings = wings(
  box(-1, -18, 26, 30),
  (c) => {
    capsule(c, 0, 0, 6.6, -7, 2.6, "#64748b", "#475569");
    dot(c, 6.6, -7, 2.4, "#475569");
    for (const [i, x, y] of [
      [0, 20, -14.4],
      [1, 21.6, -5.6],
      [2, 16.6, 2.6],
    ] as const) {
      const fill = i === 1 ? "#dbe2ec" : "#b6c0cd";
      poly(c, fill, 7, -8.8 + i * 1.6, x - 4, y - 2.4, x, y, 7, -5.4 + i * 1.6);
      poly(c, celShade(fill, 0.34), 7, -6.8 + i * 1.6, x - 3, y - 0.4, x, y, 7, -5.4 + i * 1.6);
      dot(c, x - 1.4, y - 0.7, 1.2, "#35d6f0");
    }
    dot(c, 6.6, -7, 1.1, "#35d6f0");
  },
  {
    y: 4,
    rest: 2400,
    amp: 0.09,
    beats: 2,
    power: 0.46,
    back(c) {
      slab(c, -4.6, 0, 9.2, 11, 2.8, "#334155");
      slab(c, -2.8, 6.4, 5.6, 1.2, 0.6, "#64748b");
      slab(c, -2.8, 8.4, 5.6, 1.2, 0.6, "#64748b");
      dot(c, 0, 3.4, 1.8, "#35d6f0");
    },
  },
);

const tail: Worn = {
  pieces: [
    {
      at: "torso",
      layer: [UNDER, BEHIND, BEHIND, TOP],
      live(c, v, m) {
        // A fluffy fox tail from the seat of the pants, its tip a beat behind its root.
        const s = Math.min(1, m.stride);
        const idle = m.t ? Math.sin(m.t / 620 + m.seed) : 0;
        const late = m.t ? Math.sin(m.t / 620 + m.seed - 0.9) : 0;
        const walk = Math.sin(m.phase - 0.6) * s;
        const walkLate = Math.sin(m.phase - 1.5) * s;
        const fur = "#c96a24";
        const y0 = m.h - 1.6;
        let x0: number, cx: number, cy: number, x1: number, y1: number;
        if (v === "near" || v === "far") {
          x0 = -7.4;
          cx = -17 - s * 2;
          cy = y0 + 4.4 - s * 3 + idle;
          x1 = -17.4 - s * 3 + late * 1.2;
          y1 = y0 - 7.4 + s * 4 + walkLate * 1.6;
        } else {
          const d = v === "front" ? 1 : -1;
          x0 = 0;
          cx = d * 9 + (walk * 2 + idle);
          cy = y0 + 6;
          x1 = d * 14.4 + (walkLate * 3 + late * 1.6);
          y1 = y0 - 6;
        }
        const at = (k: number, out: "x" | "y") => {
          const a = out === "x" ? x0 : y0;
          const b = out === "x" ? cx : cy;
          const e = out === "x" ? x1 : y1;
          return (1 - k) * (1 - k) * a + 2 * (1 - k) * k * b + k * k * e;
        };
        const puff = (fill: string, dx: number, grow: number) => {
          c.fillStyle = fill;
          c.beginPath();
          for (let i = 0; i <= 7; i++) {
            const k = i / 7;
            const r = (1.6 + Math.sin(Math.min(1, k * 1.16) * Math.PI * 0.72) * 2.6) * grow;
            const x = at(k, "x") + dx;
            const y = at(k, "y") + dx * 0.6;
            c.moveTo(x + r, y);
            c.arc(x, y, r, 0, TAU);
          }
          c.fill();
        };
        puff(celShade(fur, 0.32), 0.7, 1);
        puff(fur, -0.3, 0.92);
        for (const k of [0.92, 1.02]) dot(c, at(k, "x") - 0.2, at(k, "y") - 0.4, k > 1 ? 2.2 : 3, CREAM);
      },
    },
  ],
};

// ---------------------------------------------------------------------------------------------
// Bags with one strap

/** A flap bag on the right hip: `near` full, `far` only its edge past the body. */
function hipBag(o: { w: number; h: number; y: number; draw: (c: Ctx, w: number, h: number) => void }): Piece {
  return {
    at: "torso",
    layer: ON_HIP,
    swing: 0.55,
    pivot: [0, 0],
    bounce: 0.6,
    box: box(-20, o.y - 3, 40, o.h + 7),
    paint(c, v) {
      c.save();
      if (v === "near") c.translate(-1.4 - o.w / 2, o.y);
      else if (v === "far") c.translate(3.6 - o.w / 2, o.y - 1);
      else if (v === "front") {
        c.translate(-8.6 - o.w * 0.42, o.y);
        c.scale(0.84, 1);
      } else {
        c.translate(8.6 - o.w * 0.42, o.y);
        c.scale(0.84, 1);
      }
      o.draw(c, o.w, o.h);
      c.restore();
    },
  };
}

const LEATHER = "#a86a33";
const satchel: Worn = {
  pieces: [
    crossStrap("#6b4423", 1.8, 9.6),
    hipBag({
      w: 12,
      h: 8.4,
      y: 8.6,
      draw(c, w, h) {
        slab(c, 0, 0, w, h, 2.2, LEATHER);
        slab(c, 0, 0, w, h * 0.56, [2.2, 2.2, 3, 3], "#8a5426");
        for (const x of [w * 0.26, w * 0.74]) {
          slab(c, x - 0.8, h * 0.3, 1.6, h * 0.46, 0.6, "#6b4423");
          slab(c, x - 0.9, h * 0.52, 1.8, 1.5, 0.5, GOLD);
        }
      },
    }),
  ],
};
const laptopBag: Worn = {
  pieces: [
    crossStrap("#232a36", 2, 9.2),
    hipBag({
      w: 14,
      h: 9.4,
      y: 8,
      draw(c, w, h) {
        slab(c, w * 0.34, -1.6, w * 0.32, 2.4, 1, "#232a36");
        slab(c, 0, 0, w, h, 2, "#3f4b5e");
        slab(c, 1.4, h * 0.42, w - 2.8, h * 0.44, 1.2, "#323c4c");
        line(c, "#f2a43a", 0.9, 1.6, h * 0.26, w - 1.6, h * 0.26);
        slab(c, w - 3.8, h * 0.2, 1.4, 2.2, 0.6, "#f2a43a");
      },
    }),
  ],
};
const beltBag: Worn = {
  pieces: [
    crossStrap("#1f2937", 1.8, 9.4),
    {
      at: "torso",
      layer: [CHEST, CHEST, CHEST, null],
      swing: 0.3,
      box: box(-12, 0, 24, 14),
      paint(c, v) {
        // Worn at the front of the chest, on the strap's line.
        c.save();
        if (v === "front") {
          c.translate(-1.2, 5.6);
          c.rotate(-0.42);
        } else if (v === "near") {
          c.translate(5.8, 5.2);
          c.rotate(0.6);
          c.scale(0.66, 1);
        } else {
          c.translate(6.6, 5.4);
          c.rotate(0.5);
          c.scale(0.6, 1);
        }
        slab(c, -5.6, -3.2, 11.2, 6.6, 3, "#18b8a5");
        slab(c, -4.2, 0, 8.4, 2.2, 1.1, celShade("#18b8a5", 0.28));
        line(c, "#0f766e", 0.9, -4, -1.4, 3.4, -1.4);
        dot(c, 4, -1.2, 0.9, CREAM);
        c.restore();
      },
    },
  ],
};

// ---------------------------------------------------------------------------------------------
// In the hand

const tote: Worn = {
  grip: "hang",
  pieces: [
    {
      at: "hand",
      swing: 1,
      box: box(-7, -1, 14, 14),
      paint(c, v) {
        const cloth = "#efe3ca";
        const side = v === "front" || v === "back";
        const w = side ? 8 : 11;
        // Both handles meet in the palm.
        for (const s of SIDES) curve(c, "#9a7748", 1.2, s * w * 0.28, 2.6, s * w * 0.2, 0.2, 0, 0);
        slab(c, -w / 2, 2, w, 8, [0.8, 0.8, 1.8, 1.8], cloth);
        slab(c, -w / 2, 2, w, 1.4, 0.6, "#dccba8");
        // A little leaf print.
        oval(c, -0.9, 6.6, 1.8, 1, "#2f8a62", -0.6);
        oval(c, 1.2, 6, 1.6, 0.9, "#4fae7d", 0.7);
      },
    },
  ],
};
const toolbox: Worn = {
  grip: "hang",
  pieces: [
    {
      at: "hand",
      swing: 0.6,
      box: box(-8.6, -1.6, 17.2, 13),
      paint(c, v) {
        const red = "#d8343f";
        const w = v === "front" || v === "back" ? 9 : 14.6;
        line(c, "#3b4352", 1.6, -w * 0.24, 3.4, -w * 0.24, 0, w * 0.24, 0, w * 0.24, 3.4);
        slab(c, -w / 2, 2.8, w, 7.4, 1.4, red);
        slab(c, -w / 2, 5, w, 1.1, 0, celShade(red, 0.4));
        for (const x of w > 10 ? [-3.6, 3.6] : [0]) slab(c, x - 1.1, 4.4, 2.2, 2.4, 0.5, "#e8ebf0");
      },
    },
  ],
};
const BLUE = "#2f6ce0";
const BLUE_DARK = celShade(BLUE, 0.34);
const CANOPY = [-1, -0.36, 0.36, 1] as const;
const openness = (m: Motion) => Math.max(leapOf(m).fly, cueOf(m).rain);
const umbrella: Worn = {
  grip: "hang",
  pieces: [
    {
      // In a jump it springs open over them and lets them down; in the rain it is up all the while.
      at: "hand",
      when: (m) => openness(m) > 0.3,
      live(c, v, m) {
        const j = leapOf(m);
        const open = (openness(m) - 0.3) / 0.7;
        const strain = Math.max(0, -j.rise);
        const x = v === "front" ? 7 : v === "back" ? -7 : 0;
        // The hand is by the hip but for a jump, so the stick is longer.
        const top = -25 - strain * 1.4 - (1 - j.fly) * 21;
        const w = 19 * open + strain * 1.2 + 2;
        const h = 9.5 * open + strain * 1.8;
        line(c, "#8a5426", 1.9, 0, 2.4, 0, -2);
        line(c, "#6b7280", 1.3, 0, -2, x, top - h - 2);
        c.save();
        c.translate(x, top);
        c.fillStyle = BLUE_DARK;
        c.beginPath();
        c.ellipse(0, 0, w, 2.6 * open, 0, 0, TAU);
        c.fill();
        c.fillStyle = BLUE;
        c.beginPath();
        c.moveTo(-w, 0);
        c.bezierCurveTo(-w * 0.9, -h * 1.3, w * 0.9, -h * 1.3, w, 0);
        for (let i = 3; i > 0; i--) {
          const a = CANOPY[i]! * w;
          const b = CANOPY[i - 1]! * w;
          c.quadraticCurveTo((a + b) / 2, -3 * open - strain, b, 0);
        }
        c.fill();
        c.fillStyle = "#fbd23c";
        c.beginPath();
        c.moveTo(-0.36 * w, 0);
        c.quadraticCurveTo(0, -3 * open - strain, 0.36 * w, 0);
        c.quadraticCurveTo(0.3 * w, -h * 0.8, 0, -h * 0.98);
        c.quadraticCurveTo(-0.3 * w, -h * 0.8, -0.36 * w, 0);
        c.fill();
        c.restore();
      },
    },
    {
      at: "hand",
      when: (m) => openness(m) <= 0.3,
      swing: 0.45,
      box: box(-6, -7, 12, 19),
      paint(c) {
        const blue = BLUE;
        // The crook over the hand, the furled canopy tapering to the ferrule.
        c.strokeStyle = "#8a5426";
        c.lineWidth = 1.9;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(-3.6, -3.2);
        c.arc(-1.8, -3.6, 1.8, Math.PI, 0);
        c.lineTo(0, 1.4);
        c.stroke();
        line(c, "#6b7280", 1.2, 0, 8, 0, 10.6);
        c.fillStyle = blue;
        c.beginPath();
        c.moveTo(-0.9, 0.6);
        c.quadraticCurveTo(-3.3, 2, -2.7, 3.8);
        c.lineTo(-0.8, 9.6);
        c.lineTo(0.8, 9.6);
        c.lineTo(2.7, 3.8);
        c.quadraticCurveTo(3.3, 2, 0.9, 0.6);
        c.fill();
        poly(c, celShade(blue, 0.34), 0.6, 1, 2.7, 3.8, 0.8, 9.6, 0.2, 9.6);
        line(c, "#fbd23c", 1.2, -2.3, 4.6, 2.3, 4.6);
      },
    },
  ],
};

/** Steam curling off a hot cup, live: it trails behind the walk. */
const steam = (y: number): LivePiece => ({
  at: "hand",
  live(c, _v, m) {
    if (m.t === 0) return;
    const drag = Math.min(1, m.stride) * 2.6;
    for (let i = 0; i < 2; i++) {
      const p = (m.t / 1900 + i * 0.5 + m.seed * 0.13) % 1;
      const x = (i ? 1.1 : -1.1) + Math.sin(p * 5 + i) * 0.9 - drag * p;
      const top = y - p * 5.6;
      c.strokeStyle = `rgba(255,255,255,${0.75 * Math.sin(p * Math.PI)})`;
      c.lineWidth = 1.2;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(x, top);
      c.quadraticCurveTo(x + 1.1, top - 1.2, x - 0.2, top - 2.6);
      c.stroke();
    }
  },
});
const coffee: Worn = {
  grip: "hold",
  pieces: [
    steam(-6.4),
    {
      at: "hand",
      swing: 0.15,
      box: box(-5, -7.4, 10, 13),
      paint(c) {
        poly(c, "#fbfaf6", -3.4, -4.6, 3.4, -4.6, 2.5, 4.6, -2.5, 4.6);
        poly(c, "#9b6a3c", -3.1, -2.2, 3.1, -2.2, 2.7, 2.2, -2.7, 2.2);
        slab(c, -4, -6.2, 8, 2.2, 1, "#6b4423");
        slab(c, -2.6, -7, 5.2, 1.4, 0.7, "#6b4423");
      },
    },
  ],
};
const boba: Worn = {
  grip: "hold",
  pieces: [
    {
      at: "hand",
      swing: 0.15,
      box: box(-5, -13, 11, 19),
      paint(c) {
        line(c, "#ff6f91", 1.7, 0.4, -4, 2, -11.6);
        poly(c, "rgba(255,255,255,0.85)", -3.8, -5, 3.8, -5, 2.8, 5, -2.8, 5);
        poly(c, "#d9a679", -3.4, -3, 3.4, -3, 2.7, 4.5, -2.7, 4.5);
        for (const [x, y] of [
          [-1.7, 3.4],
          [0.1, 3.6],
          [1.7, 3.2],
          [-0.9, 2],
          [1, 1.8],
        ] as const)
          dot(c, x, y, 0.85, "#3b2416");
        c.fillStyle = "#eef4fa";
        c.beginPath();
        c.ellipse(0, -5, 4.1, 3, 0, Math.PI, 0);
        c.fill();
        slab(c, -4.3, -5.4, 8.6, 1.4, 0.7, "#cfdbe8");
      },
    },
  ],
};
const bouquet: Worn = {
  grip: "hold",
  pieces: [
    {
      at: "hand",
      swing: 0.25,
      box: box(-9, -15, 18, 23),
      paint(c) {
        c.save();
        c.rotate(0.12);
        for (const [x, y] of [
          [-6, -6],
          [6, -6.4],
          [0, -11.6],
        ] as const)
          oval(c, x, y, 2.6, 1.6, "#3f9a5f", x < 0 ? 0.7 : -0.7);
        poly(c, "#f6e7cf", -5.6, -5, 5.6, -5, 1.5, 6, -1.5, 6);
        poly(c, celShade("#f6e7cf", 0.24), 1, -5, 5.6, -5, 1.5, 6, 0.4, 6);
        bloom(c, -4, -6.6, 3, "#ef5a7a", "#ffd166");
        bloom(c, 4.2, -7, 3, "#8b7fe0", "#ffd166");
        bloom(c, 0, -5.4, 3, "#ffffff", "#f2a43a");
        bloom(c, -1.8, -10, 3, "#f6b93c", "#b5541c");
        bloom(c, 2.4, -10.6, 2.6, "#ff8fb1", "#ffd166");
        slab(c, -2.6, 1.2, 5.2, 1.7, 0.8, "#d8343f");
        c.restore();
      },
    },
  ],
};
const walkie: Worn = {
  grip: "hold",
  pieces: [
    {
      at: "hand",
      swing: 0.1,
      box: box(-4, -13, 8, 19),
      paint(c) {
        line(c, INK, 1.7, 1.7, -6, 1.7, -11.6);
        slab(c, -2.4, -7.6, 1.9, 2, 0.6, "#f2a43a");
        slab(c, -3.3, -6.4, 6.6, 11.4, 1.7, "#3a3f4c");
        slab(c, -2.2, -5, 4.4, 2.8, 0.7, "#8ff0a4");
        for (const y of [-0.8, 0.7]) line(c, "#7b8494", 0.8, -1.7, y, 1.7, y);
      },
    },
    {
      at: "hand",
      live(c, _v, m) {
        // The transmit light.
        dot(c, -1.4, -6.7, 0.75, m.t && Math.floor(m.t / 700 + m.seed) % 3 === 0 ? "#ff4d4d" : "#7a2430");
      },
    },
  ],
};
const clipboard: Worn = {
  grip: "hold",
  pieces: [
    {
      at: "hand",
      swing: 0.08,
      box: box(-7, -12, 14, 16),
      paint(c, v) {
        c.save();
        if (v === "back") c.scale(0.8, 1);
        c.rotate(v === "front" ? 0.1 : -0.08);
        slab(c, -5, -9.4, 10, 12.4, 1.3, "#a8712f");
        if (v !== "back") {
          slab(c, -4, -7.6, 8, 9.6, 0.6, "#fdfcf8");
          for (let i = 0; i < 3; i++) {
            line(c, "#2fa36b", 0.8, -3.1, -5 + i * 2.4, -2.6, -4.4 + i * 2.4, -1.6, -5.6 + i * 2.4);
            line(c, "#9aa7b8", 0.9, -0.4, -5 + i * 2.4, i === 2 ? 1.8 : 3, -5 + i * 2.4);
          }
        }
        slab(c, -2, -10.6, 4, 2.4, 0.8, STEEL);
        c.restore();
      },
    },
  ],
};
const LANTERN = "#ef4444";
const lantern: Worn = {
  grip: "hold",
  pieces: [
    {
      at: "hand",
      box: box(-3, -13, 12, 17),
      paint(c, v) {
        const d = v === "front" ? -1 : 1;
        line(c, "#7c5230", 1.5, -d * 1, 2.6, d * 4.6, -10.6);
        line(c, "#7c5230", 1.1, d * 4.6, -10.6, d * 6.4, -10.8);
      },
    },
    {
      at: "hand",
      live(c, v, m) {
        // The lantern swings from the tip of its stick, its candle breathing.
        const d = v === "front" ? -1 : 1;
        const a =
          (m.t ? Math.sin(m.t / 640 + m.seed) * 0.08 : 0) + Math.sin(m.phase - 1.2) * 0.26 * Math.min(1, m.stride);
        const glow = m.t ? 0.5 + 0.5 * Math.sin(m.t / 410 + Math.sin(m.t / 170)) : 0.5;
        const dark = cueOf(m).dark;
        c.save();
        c.translate(d * 6.2, -10.8);
        c.rotate(a);
        if (dark > 0.02) {
          const base = c.globalAlpha;
          c.globalAlpha = base * dark;
          dot(c, 0, 5.8, 21 + glow * 1.6, "rgba(255,196,110,0.16)");
          dot(c, 0, 5.8, 13.5 + glow, "rgba(255,206,130,0.24)");
          // Moths that cannot leave it alone.
          for (let i = 0; i < 3; i++) {
            const t = m.t / (610 + i * 130) + i * 2.1 + m.seed;
            const mx = Math.cos(t) * (9 + i * 2.2) + Math.sin(t * 2.7) * 2;
            const my = 5.8 + Math.sin(t * 1.3) * (6 + i);
            const flap = m.t ? Math.abs(Math.sin(m.t / 34 + i)) : 0.6;
            for (const s of SIDES) oval(c, mx + s * 1.3 * flap, my - 0.3, 1.5 * flap + 0.3, 1.1, "#fff3d6", s * 0.5);
            dot(c, mx, my, 0.6, "#8a6a48");
          }
          c.globalAlpha = base;
        }
        dot(c, 0, 5.8, 8.2 + glow * 0.8, "rgba(255,196,110,0.16)");
        dot(c, 0, 5.8, 6, "rgba(255,196,110,0.22)");
        line(c, "#374151", 0.7, 0, 0, 0, 1.4);
        slab(c, -1.9, 1, 3.8, 1.3, 0.5, "#374151");
        oval(c, 0, 5.8, 3.9, 4.2, celShade(LANTERN, 0.3));
        oval(c, -0.4, 5.5, 3.4, 3.8, LANTERN);
        oval(c, -0.4, 5.8, 1.7 + glow * 0.4, 2.6, "#ffb25c");
        slab(c, -1.9, 9.4, 3.8, 1.2, 0.5, "#374151");
        line(c, GOLD, 0.9, 0, 10.8, Math.sin(m.phase - 2) * 0.8 * Math.min(1, m.stride), 13.4);
        c.restore();
      },
    },
  ],
};
const plushie: Worn = {
  grip: "hug",
  pieces: [
    {
      at: "hand",
      swing: 0.15,
      box: box(-7, -13, 14, 20),
      paint(c, v) {
        const fur = "#c98a57";
        const pale = "#f0d3ae";
        const dark = celShade(fur, 0.28);
        c.save();
        c.rotate(v === "front" ? -0.14 : 0.1);
        for (const s of SIDES) {
          oval(c, s * 2.8, 4.6, 2, 1.7, dark);
          dot(c, s * 3, -10, 1.8, fur);
          dot(c, s * 3, -10, 0.9, pale);
        }
        ball(c, 0, 1, 4, 4.2, fur, null);
        oval(c, 0, 1.6, 2.4, 2.6, pale);
        ball(c, 0, -6.6, 4.4, 3.9, fur, null);
        oval(c, 0, -5.4, 1.9, 1.4, pale);
        for (const s of SIDES) {
          dot(c, s * 1.8, -7.3, 0.7, INK);
          poly(c, "#ef4460", 0, -2.8, s * 2.8, -4.2, s * 2.8, -1.4);
        }
        oval(c, 0, -5.9, 0.75, 0.55, INK);
        dot(c, 0, -2.8, 0.9, "#b91c3a");
        c.restore();
      },
    },
  ],
};
const NOTE_FILLS = ["#e2586a", "#2f8fe0", "#e8a21e"] as const;
const angklung: Worn = {
  grip: "hold",
  pieces: [
    {
      at: "hand",
      live(c, v, m) {
        // A bamboo frame of two tubes; it gets a quick shake now and then, the tubes knocking late.
        const beat = m.t ? (m.t / 1000 + m.seed * 0.37) % 4.2 : 4;
        const cue = cueOf(m);
        const play = Math.max(cue.wave, cue.music * 0.8);
        const env = Math.max(play, beat < 0.9 ? Math.sin((beat / 0.9) * Math.PI) : 0);
        notes(c, 2, -15, m.t, play, v === "front" ? -1 : 1, NOTE_FILLS);
        const shake = env * Math.sin(m.t / 26) * 0.09 + Math.sin(m.phase - 0.8) * 0.05 * m.stride;
        const knock = env * Math.sin(m.t / 26 - 1.4) * 0.9;
        const cane = "#d9ae5f";
        const deep = "#a9782f";
        c.save();
        if (v === "front") c.scale(-1, 1);
        c.rotate(shake);
        line(c, deep, 1.3, -4.4, 1.4, -4.4, -9.6);
        line(c, deep, 1.3, 1, 1.4, 1, -11.6);
        line(c, deep, 1.3, 5.6, 1.4, 5.6, -13);
        line(c, deep, 1.2, -5, -8.6, 6.4, -12.4);
        for (const [x, top, w] of [
          [-1.7, -7.4, 2.5],
          [3.3, -9.6, 2.5],
        ] as const) {
          const px = x + knock;
          slab(c, px - w / 2, top, w, 8.4, [1.2, 0.3, 0.6, 0.6], cane);
          slab(c, px + w * 0.16, top + 0.6, w * 0.34, 7.6, 0.4, celShade(cane, 0.3));
          line(c, deep, 0.6, px - w / 2, top + 5.6, px + w / 2, top + 5.6);
        }
        slab(c, -6, 0.2, 13, 2.7, 1.2, cane);
        slab(c, -6, 1.6, 13, 1.3, [0, 0, 1.2, 1.2], celShade(cane, 0.3));
        c.restore();
      },
    },
  ],
};
const starWand: Worn = {
  grip: "hold",
  pieces: [
    {
      at: "hand",
      swing: 0.2,
      box: box(-7, -19, 14, 24),
      paint(c, v) {
        const d = v === "front" ? -1 : 1;
        c.save();
        c.rotate(d * 0.2);
        line(c, "#b48cf2", 1.6, 0, 3.4, 0, -8.6);
        for (const s of SIDES) line(c, "#ff8fb1", 1, 0, -7.6, s * 2.6, -4.2);
        star5(c, 0.4, -12.2, 5.4, "#e0901c");
        star5(c, 0, -12.6, 4.9, "#ffd447");
        c.restore();
      },
    },
    {
      at: "hand",
      live(c, v, m) {
        const d = v === "front" ? -1 : 1;
        const { wave, dark } = cueOf(m);
        if (dark > 0.02) {
          const base = c.globalAlpha;
          c.globalAlpha = base * dark * 0.3;
          dot(c, d * 2.6, -12.4, 13, "#ffe48a");
          c.globalAlpha = base;
        }
        // A wave draws a ring of stars that turns round the tip.
        for (let i = 0; wave > 0.05 && i < 8; i++) {
          const a = (i / 8) * TAU + m.t / 520;
          const r = 13 * wave;
          star5(c, d * 2.6 + Math.cos(a) * r, -12.4 + Math.sin(a) * r, 2.6 * wave, i % 2 ? "#ffd447" : "#ff8fc0");
        }
        for (let i = 0; i < 4; i++) {
          const p = m.t ? (m.t / 1500 + i * 0.25 + m.seed * 0.1) % 1 : 0.3 + i * 0.1;
          const a = i * 2.4 + m.seed;
          const s = Math.sin(p * Math.PI) * 1.5;
          const x = d * 2.6 + Math.cos(a) * (3.4 + p * 5) - m.stride * p * 5;
          const y = -12.4 + Math.sin(a) * (3 + p * 3) + p * 5;
          c.fillStyle = i % 2 ? "#fff3b0" : "#ffc6e0";
          c.beginPath();
          c.moveTo(x, y - s);
          c.quadraticCurveTo(x, y, x + s, y);
          c.quadraticCurveTo(x, y, x, y + s);
          c.quadraticCurveTo(x, y, x - s, y);
          c.quadraticCurveTo(x, y, x, y - s);
          c.fill();
        }
      },
    },
  ],
};
const balloon: Worn = {
  grip: "hold",
  pieces: [
    {
      at: "hand",
      live(c, v, m) {
        // It floats up from the hand, dragged behind a walk and bobbing after a stop.
        const s = Math.min(1, m.stride);
        const d = v === "front" ? -1 : 1;
        const side = v === "near" || v === "far";
        // In a jump it dips, tugs, and holds them by a tight string.
        const j = leapOf(m);
        const x =
          (side ? 11.6 - s * 8 : d * (6.4 - s * 1.4)) * (1 - j.fly * 0.7) +
          (m.t ? Math.sin(m.t / 1500 + m.seed) * 1.1 : 0) +
          Math.sin(m.phase - 1.2) * s * 1.2;
        const y =
          -27 +
          s * 3.4 +
          j.wind * 5 -
          j.burst * 5 -
          j.land * 3 +
          (m.t ? Math.sin(m.t / 1050 + m.seed) * 0.8 : 0) +
          Math.sin(m.phase * 2 - 1) * s * 0.6;
        curve(c, "#7b8494", 0.8, 0, 0, x * 0.1 + d * 1.2, y * 0.45, x, y + 8.6);
        c.save();
        c.translate(x, y);
        c.rotate(side ? 0.14 - s * 0.3 : x * 0.012);
        poly(c, "#c42a48", -1.7, 9.8, 1.7, 9.8, 0, 7.4);
        oval(c, 0, 0, 6.9, 8.2, celShade("#f0486a", 0.32));
        oval(c, -0.7, -0.7, 6, 7.3, "#f0486a");
        oval(c, -2.8, -3.4, 1.3, 2.1, "#ff9db2", 0.5);
        c.restore();
      },
    },
  ],
};
const vrControllers: Worn = {
  grip: "hold",
  off: "hold",
  pieces: (["hand", "off"] as const).map((at) => ({
    at,
    swing: 0.1,
    box: box(-6, -9, 12, 15),
    paint(c: Ctx) {
      line(c, "#2b3240", 2.8, 0, 3.8, 0, -1);
      c.strokeStyle = "#eef1f7";
      c.lineWidth = 1.8;
      c.beginPath();
      c.ellipse(0, -4.4, 4, 3, 0, 0, TAU);
      c.stroke();
      dot(c, 0, -2.4, 1.8, "#2b3240");
      dot(c, 0, -2.8, 0.8, "#35d6f0");
    },
  })),
};
const shield: Worn = {
  off: "hold",
  pieces: [
    {
      at: "off",
      over: true,
      box: box(-10, -11, 20, 23),
      paint(c, v) {
        const plate = (k: number, fill: string) => {
          c.fillStyle = fill;
          c.beginPath();
          c.moveTo(-6.4 - k, -8 - k);
          c.quadraticCurveTo(0, -10.4 - k, 6.4 + k, -8 - k);
          c.quadraticCurveTo(7.4 + k, 3, 0, 9 + k * 1.2);
          c.quadraticCurveTo(-7.4 - k, 3, -6.4 - k, -8 - k);
          c.fill();
        };
        c.save();
        if (v === "front") c.translate(-1.6, 0);
        if (v === "back") c.scale(0.86, 1);
        if (v === "back" || v === "far") {
          // The inside: bare wood and the arm strap.
          plate(1.3, "#c9ced6");
          plate(0, "#a8712f");
          line(c, "#6b4423", 1.4, -4, -2, 4, -2);
          c.restore();
          return;
        }
        plate(1.3, "#d5dae2");
        plate(0, "#2a62c4");
        c.fillStyle = "#1d479a";
        c.beginPath();
        c.moveTo(0, -9.2);
        c.quadraticCurveTo(3.4, -9, 6.4, -8);
        c.quadraticCurveTo(7.4, 3, 0, 9);
        c.fill();
        star5(c, 0, -0.6, 4.6, GOLD);
        c.restore();
      },
    },
  ],
};

// ---------------------------------------------------------------------------------------------
// Round the neck and over the chest

const WOOL = "#e0503a";
const WOOL_DARK = celShade(WOOL, 0.18);
const scarf: Worn = {
  pieces: [
    {
      // Running, both ends fly out behind; a stop throws them forward and round.
      at: "torso",
      layer: [BEHIND, BEHIND, BEHIND, TOP],
      when: (m) => cueOf(m).run > 0.12 || cueOf(m).hit === "stop",
      live(c, v, m) {
        const cue = cueOf(m);
        const over = cue.hit === "stop" ? Math.cos(cue.k * Math.PI * 1.4) * (1 - cue.k * 0.4) : 1;
        const run = Math.max(cue.run, cue.hit === "stop" ? 0.9 * (1 - cue.k) : 0);
        const side = v === "near" || v === "far";
        const way = side ? -1 : v === "front" ? 1 : -1;
        for (let i = 0; i < 2; i++) {
          const w = (k: number) => Math.sin(m.t / 90 - k * 2.4 + i * 1.3) * (0.6 + k * 1.5) * run;
          const x0 = side ? -7 : way * 7 * Math.sign(over || 1);
          const long = (side ? 17 : 12) * run * over;
          const y0 = 1.4 + i * 1.8;
          const x = x0 + way * long;
          const y = y0 + (side ? 0.5 : 5) - run * 2 + i * 2.4;
          c.strokeStyle = i ? WOOL : WOOL_DARK;
          c.lineWidth = 4.4;
          c.lineCap = "round";
          c.beginPath();
          c.moveTo(x0, y0);
          c.quadraticCurveTo(x0 + way * long * 0.5, y0 + w(1), x, y + w(2));
          c.stroke();
          line(c, CREAM, 3.6, x - way * 2.4, y + w(1.8), x - way * 1.4, y + w(1.9));
        }
      },
    },
    {
      at: "torso",
      layer: [CHEST, CHEST, CHEST, TOP],
      swing: 0.9,
      pivot: [0, 2],
      when: (m) => cueOf(m).run <= 0.12 && cueOf(m).hit !== "stop",
      box: box(-14, -1, 28, 14),
      paint(c, v) {
        // The hanging end: over the left chest from the front, down the back side on and behind.
        const x = v === "front" ? 3.2 : v === "back" ? -6.4 : -9.4;
        slab(c, x, 1.6, 5, 9, [0, 0, 1.2, 1.2], celShade(WOOL, 0.18));
        slab(c, x, 6, 5, 1.7, 0, CREAM);
        for (const k of [0.7, 2.1, 3.5]) line(c, WOOL, 0.9, x + k + 0.4, 10.8, x + k + 0.4, 11.8);
      },
    },
    {
      at: "torso",
      layer: [CHEST, CHEST, CHEST, TOP],
      box: box(-12, -4, 24, 11),
      paint(c, v) {
        slab(c, v === "near" || v === "far" ? -9.4 : -10, -2.6, v === "near" || v === "far" ? 18 : 20, 6.8, 3.3, WOOL);
        const dark = celShade(WOOL, 0.24);
        for (const x of [-5.6, -1.4, 2.8]) curve(c, dark, 1, x, 0.8, x + 1.6, 2.2, x + 3.4, 1);
        if (v === "front") slab(c, 2.6, 0, 6, 4.8, 2.2, lighten(WOOL, 0.12));
      },
    },
  ],
};

/** Something small on the chest: centred from the front, forward of the near arm side on. */
const chest = (paint: (c: Ctx, side: boolean) => void, more: Partial<Piece> = {}): Piece =>
  ({
    at: "torso",
    layer: ON_CHEST,
    box: box(-13, -3, 26, 18),
    paint(c: Ctx, v: View) {
      c.save();
      if (v !== "front") {
        c.translate(4.6, 0);
        c.scale(0.74, 1);
      }
      paint(c, v !== "front");
      c.restore();
    },
    ...more,
  }) as Piece;

const lanyard: Worn = {
  pieces: [
    chest(
      (c) => {
        line(c, "#3c64b1", 1.6, -5, 0, 0, 6.6, 5, 0);
        slab(c, -0.9, 6, 1.8, 1.8, 0.5, STEEL);
        slab(c, -3.2, 7.2, 6.4, 6.6, 1.1, "#fdfcf8");
        slab(c, -3.2, 7.2, 6.4, 2, [1.1, 1.1, 0, 0], "#3c64b1");
        dot(c, -1.3, 11.2, 1.1, "#9aa7b8");
        line(c, "#9aa7b8", 0.8, 0.6, 10.8, 2, 10.8);
        line(c, "#9aa7b8", 0.8, 0.6, 12.2, 2, 12.2);
      },
      { swing: 0.9 },
    ),
    {
      at: "torso",
      layer: [null, null, null, CHEST],
      box: box(-7, -2, 14, 6),
      paint: (c) => curve(c, "#3c64b1", 1.6, -4.6, 0, 0, 2.4, 4.6, 0),
    },
  ],
};
const medal: Worn = {
  pieces: [
    chest(
      (c) => {
        line(c, "#d8343f", 2.4, -4.6, 0, 0, 5.8);
        line(c, CREAM, 2.4, 4.6, 0, 0, 5.8);
        line(c, "#d8343f", 0.9, 4.6, 0, 0, 5.8);
        dot(c, 0, 8.8, 3.6, "#d99a17");
        dot(c, -0.2, 8.5, 3, "#ffd447");
        star5(c, -0.2, 8.6, 2, "#d99a17");
      },
      { swing: 1 },
    ),
    {
      at: "torso",
      layer: [null, null, null, CHEST],
      box: box(-7, -2, 14, 6),
      paint: (c) => curve(c, "#d8343f", 2, -4.6, 0, 0, 2.4, 4.6, 0),
    },
  ],
};
const camera: Worn = {
  pieces: [
    chest(
      (c) => {
        line(c, INK, 1.3, -5.2, 0, -3.6, 6.4);
        line(c, INK, 1.3, 5.2, 0, 3.6, 6.4);
        slab(c, -5.2, 5.6, 10.4, 7, 1.7, "#3a3f4c");
        slab(c, -2, 4.4, 4, 2, 0.8, "#3a3f4c");
        slab(c, -5.2, 7, 10.4, 1.3, 0, "#b98a55");
        dot(c, 0, 9.4, 2.7, "#c7ced8");
        dot(c, 0, 9.4, 1.9, "#1f2937");
        dot(c, -0.5, 8.9, 0.8, "#58c4ee");
        dot(c, 3.8, 6.6, 0.7, "#ff5a4d");
      },
      { swing: 0.8, bounce: 0.5 },
    ),
    {
      at: "torso",
      layer: [null, null, null, CHEST],
      box: box(-7, -2, 14, 6),
      paint: (c) => curve(c, INK, 1.4, -5, 0, 0, 2.6, 5, 0),
    },
  ],
};
const bowtie: Worn = {
  pieces: [
    chest((c) => {
      const red = "#d42a36";
      for (const s of SIDES) {
        c.fillStyle = s < 0 ? red : celShade(red, 0.24);
        c.beginPath();
        c.moveTo(0, 2.6);
        c.quadraticCurveTo(s * 3, -0.6, s * 5.2, 0.2);
        c.quadraticCurveTo(s * 6, 2.6, s * 5.2, 5);
        c.quadraticCurveTo(s * 3, 5.8, 0, 2.6);
        c.fill();
      }
      slab(c, -1.4, 1.2, 2.8, 2.9, 1.2, "#f2545f");
    }),
  ],
};
const tie: Worn = {
  pieces: [
    chest(
      (c) => {
        const navy = "#1f3f9a";
        poly(c, navy, -1.2, 2, 1.2, 2, 2.5, 10.2, 0, 12.8, -2.5, 10.2);
        c.save();
        c.clip();
        for (const y of [5, 8.4, 11.8]) line(c, "#6f97e8", 1.2, -3, y + 1.4, 3, y - 1.4);
        c.restore();
        poly(c, shade(navy, 0.08), -2, 0, 2, 0, 1.2, 2.8, -1.2, 2.8);
      },
      { swing: 0.5 },
    ),
  ],
};
/** The guard's: a dark tie, shoulder tabs, a badge on the chest, and the radio in his hand. */
const guardKit: Worn = {
  grip: "hold",
  pieces: [
    ...walkie.pieces,
    chest(
      (c) => {
        poly(c, GUARD_NAVY, -1.1, 2, 1.1, 2, 2, 9.8, 0, 12, -2, 9.8);
        poly(c, shade(GUARD_NAVY, 0.1), -1.8, 0.2, 1.8, 0.2, 1.1, 2.7, -1.1, 2.7);
      },
      { swing: 0.3 },
    ),
    chest((c, side) => {
      for (const s of side ? [-1] : SIDES) {
        c.save();
        c.translate(s * 7.4, 0.7);
        c.rotate(s * 0.26);
        slab(c, -2.7, -1.1, 5.4, 2.4, 1, GUARD_NAVY);
        line(c, BADGE, 0.6, s * 1.4, -0.7, s * 1.4, 0.8);
        c.restore();
      }
      badgeShield(c, side ? 3.6 : 5, 5.2, 1.9, BADGE);
      badgeShield(c, side ? 3.6 : 5, 5.2, 0.95, "#3c64b1");
    }),
  ],
};
const necklace: Worn = {
  pieces: [
    chest(
      (c) => {
        curve(c, GOLD, 1.1, -5, 0, 0, 9, 5, 0);
        poly(c, "#1f8fd0", 0, 3.6, 2.2, 5.9, 0, 8.8, -2.2, 5.9);
        poly(c, "#7ad0f7", 0, 3.6, 0, 8.8, -2.2, 5.9);
      },
      { swing: 0.5 },
    ),
  ],
};
const pearls: Worn = {
  pieces: [
    chest(
      (c) => {
        for (let i = 0; i <= 8; i++) {
          const a = 0.16 + (i / 8) * (Math.PI - 0.32);
          dot(c, Math.cos(a) * 5.6, -0.2 + Math.sin(a) * 5, 1.25, "#d9cdb8");
          dot(c, Math.cos(a) * 5.6 - 0.2, -0.45 + Math.sin(a) * 5, 0.95, "#fffaf0");
        }
      },
      { swing: 0.4 },
    ),
  ],
};
const pin: Worn = {
  pieces: [
    chest((c, side) => {
      const x = side ? 1 : 4.8;
      dot(c, x, 4.4, 2.7, "#b3202d");
      dot(c, x, 4.4, 2.1, "#ffffff");
      star5(c, x, 4.5, 1.8, "#f2a43a");
    }),
  ],
};
const LEI = ["#f472b6", "#ffd166", "#ef5a7a", "#ffffff"] as const;
const lei: Worn = {
  pieces: [
    {
      at: "torso",
      layer: ROUND_BODY,
      swing: 0.35,
      box: box(-12, -3, 24, 14),
      paint(c, v) {
        const back = v === "back";
        const side = v === "near" || v === "far";
        for (let i = 0; i <= 8; i++) {
          const a = 0.1 + (i / 8) * (Math.PI - 0.2);
          const x = (side ? 1.6 : 0) + Math.cos(a) * (side ? 6.8 : 7.6);
          const y = -0.2 + Math.sin(a) * (back ? 3 : 6.6);
          bloom(c, x, y, 2.1, LEI[i % 4]!, i % 4 === 1 ? "#f2703a" : "#ffd166");
        }
      },
    },
  ],
};
const sash: Worn = {
  pieces: [
    {
      at: "torso",
      layer: ROUND_BODY,
      box: box(-13, -2, 26, 20),
      paint(c, v) {
        const band = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number) => {
          curve(c, "#c0283a", 5.4, x0, y0, cx, cy, x1, y1);
          curve(c, "#f2c22e", 2.6, x0, y0, cx, cy, x1, y1);
        };
        c.save();
        c.beginPath();
        c.roundRect(-10.6, -1, 21.2, 14.6, [6, 6, 4, 4]);
        c.clip();
        if (v === "front") band(-7, -0.6, 1, 4, 9.6, 12.4);
        else if (v === "back") band(7, -0.6, -1, 4, -9.6, 12.4);
        else if (v === "near") band(-1, -0.6, 7, 3, 9.8, 9);
        else band(-1, -0.6, 7, 4, -1, 12.8);
        c.restore();
        if (v !== "front" && v !== "far") return;
        // The rosette at the hip, with two tails.
        const x = v === "front" ? 7.4 : -0.6;
        for (const s of SIDES) poly(c, "#a11f30", x, 11, x + s * 3, 15.4, x + s * 0.6, 15);
        dot(c, x, 11, 3.3, "#c0283a");
        dot(c, x, 11, 2.1, CREAM);
        dot(c, x, 11, 1.1, "#f2c22e");
      },
    },
  ],
};
/** A folded sarung over the left shoulder, as worn on the way to Friday prayers. */
const sarungDrape: Worn = {
  left: true,
  pieces: (["front", "rear"] as const).map((end): Piece => ({
    at: "torso",
    layer: end === "front" ? [CHEST, CHEST, CHEST, null] : [null, CHEST, null, TOP],
    swing: 0.45,
    pivot: [0, 0],
    box: box(-14, -3, 28, 18),
    paint(c, v) {
      const x = v === "front" ? 2.4 : v === "back" ? -9 : v === "far" ? 6 : end === "front" ? 0.6 : -8.4;
      const h = v === "back" ? 11.4 : 12.4;
      const base = "#2c5a4a";
      c.save();
      c.beginPath();
      c.roundRect(x, -1.4, v === "far" ? 4 : 7, v === "far" ? h - 3 : h, [2.6, 2.6, 0.8, 0.8]);
      c.fillStyle = base;
      c.fill();
      c.clip();
      for (const k of [1.4, 4.6]) slab(c, x + k, -2, 1.1, 16, 0, "#e8d9b0");
      for (const y of [1.4, 5, 8.6]) slab(c, x, y, 7, 1.1, 0, "#e8d9b0");
      for (const k of [1.4, 4.6]) for (const y of [1.4, 5, 8.6]) slab(c, x + k, y, 1.1, 1.1, 0, "#d9503f");
      slab(c, x + 5.6, -2, 1.4, 16, 0, celShade(base, 0.3));
      c.restore();
    },
  })),
};

// ---------------------------------------------------------------------------------------------
// Company

const parrot: Worn = {
  pieces: [
    {
      at: "torso",
      // On the right shoulder: in front of the head from the front, tucked behind it on the far side.
      layer: [OVER, OVER, TOP, OVER],
      live(c, v, m) {
        const beat = m.t ? (m.t / 1000 + m.seed * 0.61) % 5 : 3;
        const nod = beat < 0.8 ? Math.sin((beat / 0.8) * Math.PI * 2) * 0.22 : 0;
        const hop = bounce(m) * 1.4;
        const flick = m.t ? Math.sin(m.t / 520 + m.seed) * 0.05 : 0;
        const s = Math.min(1, m.stride);
        c.save();
        // It looks the way its person does; from the front, across at you.
        if (v === "front") c.translate(-12.4, -0.4);
        else if (v === "back") c.translate(12.4, -0.4);
        else c.translate(v === "near" ? -9.4 : -8.6, -0.8);
        if (v === "back") c.scale(-1, 1);
        c.translate(0, -hop);
        c.rotate(s * 0.08 * Math.sin(m.phase));
        // Tail, body, wing.
        c.save();
        c.rotate(0.2 + flick);
        slab(c, -1.7, 0.4, 1.6, 8.6, 0.8, "#1e4fb8");
        slab(c, -0.2, 0.2, 1.5, 7.2, 0.7, "#d8343f");
        c.restore();
        oval(c, 0.4, -4, 3.3, 5, celShade("#e23f3a", 0.3), 0.14);
        oval(c, 0.1, -4.3, 2.9, 4.6, "#e23f3a", 0.14);
        oval(c, -1.4, -3, 2, 4, "#2a78d8", 0.28 + s * 0.12);
        oval(c, -1.2, -4.8, 1.6, 1.8, "#ffc93c", 0.28);
        // The head turns on its own beat.
        c.translate(0.6, -8.6);
        c.rotate(nod);
        dot(c, 0, 0, 3.1, "#e23f3a");
        oval(c, 1.1, 0.3, 1.6, 1.7, "#fdf5e6");
        dot(c, 1.1, -0.2, 0.7, INK);
        c.fillStyle = "#2f2a33";
        c.beginPath();
        c.moveTo(2.2, -1.2);
        c.quadraticCurveTo(5, -0.8, 3.9, 2.2);
        c.quadraticCurveTo(3.2, 1.2, 2, 1.3);
        c.fill();
        c.restore();
        for (const x of [0, 1.8])
          dot(c, (v === "front" ? -12.4 : v === "back" ? 10.6 : -9.4) + x - 0.4, 0.4, 0.8, "#6b5a4a");
      },
    },
  ],
};
const bounce = (m: Motion) => Math.abs(Math.sin(m.phase - 0.5)) * Math.min(1, m.stride);

const spiritOrb: Worn = {
  pieces: [
    {
      at: "torso",
      layer: [OVER, OVER, OVER, OVER],
      live(c, v, m) {
        // A wisp on a slow loop beside the head, its tail pulled out behind it.
        const t = m.t / 1000;
        const s = Math.min(1, m.stride);
        const d = v === "front" ? -1 : v === "back" ? 1 : -1;
        const x = d * 18.4 + Math.sin(t * 1.1 + m.seed) * 1.8 - (d < 0 && v !== "front" ? s * 3 : 0);
        const y = -14 + Math.sin(t * 1.7 + m.seed) * 1.6 + s * 1.2;
        const drag = v === "near" || v === "far" ? -s * 4 : -Math.cos(t * 1.1 + m.seed) * 1.4;
        dot(c, x, y, 7, "rgba(86,190,250,0.16)");
        dot(c, x, y, 5.2, "rgba(86,190,250,0.26)");
        const wisp = (k: number, dx: number, fill: string) => {
          c.fillStyle = fill;
          c.beginPath();
          c.arc(x + dx, y + dx, 3.5 * k, Math.PI * 0.95, Math.PI * 0.05);
          c.quadraticCurveTo(x + 3 * k, y + 4, x + drag + Math.sin(t * 5) * 0.8, y + 8.4 * k);
          c.quadraticCurveTo(x - 2 * k, y + 5, x + dx - 3.5 * k, y + dx + 0.4);
          c.fill();
        };
        wisp(1, 0, "#7cc9f3");
        wisp(0.76, -0.5, "#e4f5ff");
        const blink = m.t && (m.t / 1000 + m.seed) % 3.7 < 0.13 ? 0.15 : 1;
        for (const e of SIDES) oval(c, x + e * 1.2 - 0.3, y - 0.6, 0.65, 0.95 * blink, "#0c4a6e");
      },
    },
  ],
};

const BOOKS = ["#c0283a", "#2456c8", "#1c8a4e"] as const;
/** Three books circling the body, half the loop in front and half behind. */
const booksPass = (front: boolean): Piece => ({
  at: "torso",
  layer: front ? [OVER, OVER, OVER, OVER] : [UNDER, UNDER, UNDER, UNDER],
  live(c, _v, m) {
    const t = m.t / 1000;
    for (let i = 0; i < 3; i++) {
      const a = t * 0.7 + (i * TAU) / 3 + m.seed;
      const deep = Math.sin(a);
      if (deep >= 0 !== front) continue;
      const k = 0.86 + deep * 0.14;
      const open = m.t ? 0.6 + 0.4 * Math.sin(t * 3.4 + i * 2) : 0.8;
      c.save();
      c.translate(Math.cos(a) * 21, 1.6 + deep * 6 + Math.sin(t * 2 + i * 1.7) * 1.1);
      c.rotate(Math.cos(a) * 0.2);
      c.scale(k, k);
      const w = 5.4;
      const up = 2.6 * open;
      poly(
        c,
        BOOKS[i]!,
        -w - 0.6,
        -2.2 - up * 0.3,
        0,
        -1.2,
        w + 0.6,
        -2.2 - up * 0.3,
        w + 0.6,
        3.6 - up * 0.3,
        0,
        4.6,
        -w - 0.6,
        3.6 - up * 0.3,
      );
      poly(c, "#fdfcf8", -w, -2.4 - up * 0.5, 0, -1.4, 0, 3.4, -w, 2.6 - up * 0.5);
      poly(c, "#e2dccd", w, -2.4 - up * 0.5, 0, -1.4, 0, 3.4, w, 2.6 - up * 0.5);
      for (const y of [-0.4, 1.2]) line(c, "#a9a294", 0.6, -w + 1.2, y - up * 0.3, -1.2, y + 0.4);
      c.restore();
    }
  },
});
const floatingBooks: Worn = { pieces: [booksPass(false), booksPass(true)] };

// ---------------------------------------------------------------------------------------------

/** Extras that are part of the head and stay in its sprite. */
export type HeadExtra = "none" | "headphones" | "earrings" | "mask" | "headset" | "earbuds";

const STAFF_WORN: Record<StaffExtra, Worn> = { "guard-kit": guardKit };

export const WORN: Partial<Record<LobbyExtra, Worn>> & Record<Exclude<LobbyExtra, HeadExtra>, Worn> = {
  backpack,
  cape,
  guitar,
  skateboard,
  katana,
  "blueprint-tube": blueprintTube,
  jetpack,
  wings: angel,
  butterfly,
  "dragon-wings": dragonWings,
  "mech-wings": mechWings,
  tail,
  satchel,
  "laptop-bag": laptopBag,
  "belt-bag": beltBag,
  tote,
  toolbox,
  umbrella,
  coffee,
  boba,
  bouquet,
  walkie,
  clipboard,
  lantern,
  plushie,
  angklung,
  "star-wand": starWand,
  balloon,
  "vr-controllers": vrControllers,
  shield,
  scarf,
  lanyard,
  medal,
  camera,
  bowtie,
  tie,
  necklace,
  pearls,
  pin,
  lei,
  sash,
  "sarung-drape": sarungDrape,
  parrot,
  "spirit-orb": spiritOrb,
  "floating-books": floatingBooks,
  ...OFFICE_WORN,
  ...LIVEWEAR,
  ...STAFF_WORN,
};

/** The worn table's entry for an extra; null for none and for what is part of the head sprite. */
export const wornOf = (extra: LobbyExtra): Worn | null => WORN[extra] ?? null;
