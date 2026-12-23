import type { LobbyBrows, LobbyCheeks, LobbyEyes, LobbyHair, LobbyMouth } from "@plaza/contracts";
import { alpha, lighten, shade } from "./figure-kit";
import {
  blush,
  braid,
  combLines,
  dot,
  eyeX,
  fillHair,
  hang,
  inHeadUnits,
  inkLine,
  knot,
  openEye,
  puff,
  smileArc,
  spikes,
  tail,
  tie,
  type Extra,
  type Face,
  type Hair,
  type HairStyle,
} from "./figure-head";

/**
 * The item packs (p244): hairstyles and face parts, spread into `figure-head.ts`'s tables. The
 * helpers come from `figure-head.ts`, which imports this file back, so nothing here calls them at
 * load time: only inside the draw functions, by which time both modules are ready. That is also why
 * the hairlines are written out instead of built with `sym`.
 *
 * Drawn in the figure's cel look like the restyled hair: flat fills, the second hair tone (`h.tone`)
 * only where locks part, no strand lines, sheen streaks or pale spots; the head sprite's light pass
 * adds the one shade step.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;

/** A mirrored hairline from half of one (local copy: see above). */
function mirror(...half: number[]): number[] {
  const out = half.slice();
  for (let i = half.length - 4; i >= 0; i -= 2) out.push(-half[i]!, half[i + 1]!);
  return out;
}

/** A piece laid over the skull cap, seen from every side (local copy of `overCap`). */
function capped(draw: (c: Ctx, h: Hair) => void): Pick<HairStyle, "front" | "back" | "overFromBehind"> {
  return {
    front: draw,
    overFromBehind: true,
    back(c, h) {
      if (h.facing === "up") draw(c, h);
    },
  };
}

const FADE_LINE = mirror(0.95, -0.12, 0.8, -0.44, 0.42, -0.6, 0, -0.62);
const SLEEK_LINE = mirror(0.96, 0.02, 0.82, -0.36, 0.55, -0.55, 0.26, -0.62, 0, -0.62);
const BEAD_COLOURS = ["#e9b824", "#e5533d", "#38bdf8", "#f4f1ea", "#a78bfa"] as const;

/** A loose lock: a tapered flat piece from a `w`-wide root at (x0, y0) bending through (cx, cy) to a point. */
function wisp(
  c: Ctx,
  fill: string | CanvasGradient,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  w: number,
) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(x0 - w / 2, y0);
  c.quadraticCurveTo(cx - w * 0.3, cy, x1, y1);
  c.quadraticCurveTo(cx + w * 0.3, cy, x0 + w / 2, y0);
  c.closePath();
  c.fill();
}

type PackHair = Extract<
  LobbyHair,
  | "buzz-part"
  | "lob"
  | "messy-bun"
  | "wolf-cut"
  | "puff-top"
  | "warrior-tail"
  | "beaded-braids"
  | "victory-rolls"
  | "cloud-bun"
  | "comet"
>;

export const PACK_HAIR: Record<PackHair, HairStyle> = {
  "buzz-part": {
    line: mirror(0.95, -0.12, 0.78, -0.46, 0.4, -0.62, 0, -0.64),
    nape: 0.42,
    vol: 0.01,
    texture: "buzz",
    thin: true,
    front(c, h) {
      if (h.facing === "up") return;
      const { r } = h;
      // A clean line shaved in over one temple.
      const x = h.sideways ? h.side * r * 0.15 : r * 0.42;
      c.strokeStyle = "rgba(255,236,220,0.8)";
      c.lineWidth = 1.2;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(x, -r * 0.6);
      c.quadraticCurveTo(x + r * 0.12, -r * 0.82, x - r * 0.05, -r * 1.0);
      c.stroke();
      c.lineCap = "butt";
    },
  },
  lob: {
    line: [
      0.86, 0.9, 0.8, 0.2, 0.72, -0.2, 0.5, -0.44, 0.3, -0.62, 0.1, -0.5, -0.2, -0.4, -0.55, -0.24, -0.8, 0.2, -0.86,
      0.9,
    ],
    nape: 1.0,
    vol: 0.09,
    texture: "straight",
    part: 0.3,
    overFromBehind: true,
    back(c, h) {
      hang(c, h, 1.18, 1.16, "soft");
    },
  },
  "messy-bun": {
    line: SLEEK_LINE,
    nape: 0.5,
    vol: 0.05,
    texture: "wavy",
    top(c, h) {
      const { r } = h;
      const x = h.sideways ? -h.side * r * 0.32 : r * 0.08;
      // A loose knot high on the crown, a few chunky locks escaping it and a pencil pushed through.
      for (const [dx, dy, ex, ey] of [
        [-0.22, -1.34, -0.62, -1.56],
        [0.3, -1.4, 0.7, -1.52],
      ] as const)
        wisp(
          c,
          h.fill,
          x + dx * r,
          dy * r,
          x + (dx + ex) * 0.5 * r,
          (dy + ey) * 0.5 * r - r * 0.06,
          x + ex * r,
          ey * r,
          r * 0.24,
        );
      knot(c, h, x, -r * 1.22, r * 0.42);
      knot(c, h, x + r * 0.22, -r * 1.4, r * 0.24);
      c.strokeStyle = "#f2b705";
      c.lineWidth = 1.8;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(x - r * 0.58, -r * 1.04);
      c.lineTo(x + r * 0.58, -r * 1.46);
      c.stroke();
      c.strokeStyle = "#3b2f2a";
      c.beginPath();
      c.moveTo(x + r * 0.58, -r * 1.46);
      c.lineTo(x + r * 0.7, -r * 1.5);
      c.stroke();
      c.lineCap = "butt";
    },
    front(c, h) {
      const { r } = h;
      if (h.sideways) return;
      // Two loose locks by the ears.
      for (const s of SIDES)
        wisp(c, h.fill, s * r * 0.84, -r * 0.3, s * r * 1.0, r * 0.12, s * r * 0.86, r * 0.48, r * 0.16);
    },
  },
  "wolf-cut": {
    line: [
      0.95, 0.05, 0.82, -0.18, 0.62, -0.08, 0.48, -0.3, 0.28, -0.12, 0.1, -0.32, -0.1, -0.12, -0.3, -0.32, -0.5, -0.1,
      -0.66, -0.28, -0.84, -0.12, -0.95, 0.05,
    ],
    nape: 0.95,
    vol: 0.13,
    texture: "wavy",
    sharp: true,
    overFromBehind: true,
    back(c, h) {
      hang(c, h, h.facing === "up" ? 1.05 : 0.92, 1.18, "points");
    },
    top(c, h) {
      spikes(c, h, [-2.6, -2.05, -1.57, -1.1, -0.55], 1.28, 0.85);
    },
  },
  "puff-top": {
    line: FADE_LINE,
    nape: 0.42,
    vol: 0.01,
    texture: "buzz",
    thin: true,
    ...capped((c, h) => {
      const { r } = h;
      // A high round puff of coils over the crown, the sides kept short.
      const cx = h.sideways ? -h.side * r * 0.1 : 0;
      c.save();
      c.translate(cx, 0);
      // Coils read from the bumpy outline alone (no pale spots), like the restyled curls.
      puff(c, h, -r * 1.05, 0.62, 0.24, [-3.0, -2.5, -2.0, -1.57, -1.1, -0.6, -0.15, 0.4, 2.75]);
      c.restore();
    }),
  },
  "warrior-tail": {
    line: mirror(0.95, -0.06, 0.76, -0.46, 0.45, -0.64, 0.15, -0.7, 0, -0.7),
    nape: 0.48,
    vol: 0.04,
    texture: "slick",
    overFromBehind: true,
    back(c, h) {
      const { r } = h;
      // A long tail from the crown, falling down the back (or past one shoulder from the front).
      if (h.facing === "up") tail(c, h, 0, -r * 0.95, r * 2.2, r * 0.4, 0);
      else if (h.facing === "down") tail(c, h, r * 0.55, -r * 0.95, r * 2.0, r * 0.36, -0.45);
      else tail(c, h, -h.side * r * 0.45, -r * 1.0, r * 2.1, r * 0.38, h.side * 0.55);
    },
    top(c, h) {
      const { r } = h;
      // Gathered high on the crown and wrapped with a cord.
      const x = h.sideways ? -h.side * r * 0.3 : h.facing === "down" ? r * 0.12 : 0;
      knot(c, h, x, -r * 1.1, r * 0.26);
      c.fillStyle = "#b91c1c";
      c.beginPath();
      c.roundRect(x - r * 0.22, -r * 1.0, r * 0.44, r * 0.18, r * 0.06);
      c.fill();
    },
  },
  "beaded-braids": {
    line: mirror(0.86, 0.95, 0.8, 0.3, 0.74, -0.12, 0.54, -0.42, 0.22, -0.56, 0.05, -0.62, 0, -0.56),
    nape: 1.1,
    vol: 0.06,
    texture: "rows",
    overFromBehind: true,
    back(c, h) {
      const { r } = h;
      const shift = h.sideways ? -h.side * r * 0.2 : 0;
      const xs = h.facing === "up" ? [-0.85, -0.5, -0.15, 0.2, 0.55, 0.9] : [-1.05, -0.8, 0.8, 1.05];
      for (const [i, k] of xs.entries()) {
        if (h.sideways && Math.sign(k) === h.side) continue;
        const x = shift + k * r;
        const len = r * (1.5 + (i % 2) * 0.15);
        // A slim plait per lock, a bead on its end.
        for (let j = 0; j < 7; j++) {
          const y = -r * 0.25 + j * (len / 7);
          c.beginPath();
          c.ellipse(x + (j % 2 ? 0.4 : -0.4), y, r * 0.11, len / 11, 0, 0, TAU);
          c.fillStyle = j % 2 ? h.tone : h.fill;
          c.fill();
        }
        const bead = BEAD_COLOURS[i % BEAD_COLOURS.length]!;
        dot(c, x, -r * 0.25 + len + 0.6, r * 0.13, bead);
      }
    },
    front(c, h) {
      if (h.facing !== "down") return;
      const { r } = h;
      // Two braids framing the face, beads at the ends.
      for (const s of SIDES) {
        braid(c, h, s * r * 0.82, -r * 0.1, r * 1.05, r * 0.26);
        dot(c, s * r * 0.82, r * 1.06, r * 0.12, BEAD_COLOURS[s < 0 ? 0 : 2]);
      }
    },
  },
  "victory-rolls": {
    line: mirror(0.92, 0.1, 0.82, -0.2, 0.62, -0.5, 0.3, -0.6, 0, -0.56),
    nape: 0.8,
    vol: 0.08,
    texture: "wavy",
    overFromBehind: true,
    back(c, h) {
      hang(c, h, 0.95, 1.12, "wavy");
    },
    top(c, h) {
      const { r } = h;
      // Two big rolls on top, each a flat tube whose open end shows as a curl in the second tone,
      // and a scarf knot between them.
      const rolls = h.sideways ? [-h.side * 0.25, h.side * 0.38] : [-0.48, 0.48];
      for (const k of rolls) {
        const x = k * r;
        const y = -r * 1.02;
        c.beginPath();
        c.ellipse(x, y, r * 0.42, r * 0.36, k * 0.6, 0, TAU);
        c.fillStyle = h.fill;
        c.fill();
        // The roll's end: a ring of the second tone with the hair colour curling into it.
        const ex = x + (k < 0 ? -1 : 1) * r * 0.08;
        c.fillStyle = h.tone;
        c.beginPath();
        c.ellipse(ex, y + r * 0.02, r * 0.24, r * 0.2, k * 0.6, 0, TAU);
        c.fill();
        c.fillStyle = h.fill;
        c.beginPath();
        c.ellipse(ex - r * 0.04, y - r * 0.02, r * 0.11, r * 0.09, k * 0.6, 0, TAU);
        c.fill();
      }
      if (!h.sideways) {
        c.fillStyle = "#dc2626";
        c.beginPath();
        c.ellipse(0, -r * 0.72, r * 0.18, r * 0.12, 0, 0, TAU);
        c.fill();
        for (const s of SIDES) {
          c.beginPath();
          c.ellipse(s * r * 0.2, -r * 0.82, r * 0.18, r * 0.09, s * 0.7, 0, TAU);
          c.fill();
        }
      }
    },
  },
  "cloud-bun": {
    line: SLEEK_LINE,
    nape: 0.5,
    vol: 0.05,
    texture: "straight",
    top(c, h) {
      const { r } = h;
      const x = h.sideways ? -h.side * r * 0.3 : 0;
      // A huge soft bun, lumpy like a cloud, with small puffs drifting off it.
      c.save();
      c.translate(x, 0);
      puff(c, h, -r * 1.45, 0.55, 0.3, [-3.1, -2.4, -1.9, -1.4, -0.9, -0.4, 0.2, 1.4, 2.4]);
      c.restore();
      // One quiet fold in the second tone low on the bun, then two little puffs drifting off it.
      c.fillStyle = h.tone;
      c.beginPath();
      c.ellipse(x + r * 0.18, -r * 1.2, r * 0.34, r * 0.13, -0.2, 0, Math.PI);
      c.fill();
      for (const [dx, dy, rad] of [
        [0.98, -1.95, 0.15],
        [1.25, -2.2, 0.1],
      ] as const) {
        c.fillStyle = h.fill;
        c.beginPath();
        c.arc(x + dx * r * (h.sideways ? -h.side : 1), dy * r, rad * r, 0, TAU);
        c.fill();
      }
      tie(c, x, -r * 0.92, r * 0.6, 0);
    },
  },
  comet: {
    line: mirror(0.95, -0.06, 0.76, -0.46, 0.45, -0.64, 0.15, -0.7, 0, -0.7),
    nape: 0.5,
    vol: 0.05,
    texture: "slick",
    top(c, h) {
      const { r } = h;
      // Everything swept up and back into one long streak, kept inside the head sprite's box
      // (about 1.9 radii either side), with three sparks flying off its tip.
      inHeadUnits(c, h, () => {
        c.beginPath();
        c.moveTo(-0.85, -0.55);
        c.bezierCurveTo(-0.9, -1.25, -0.2, -1.5, 0.4, -1.35);
        c.bezierCurveTo(0.85, -1.25, 1.35, -1.55, 1.76, -2.15);
        c.bezierCurveTo(1.35, -1.15, 1.05, -0.85, 0.88, -0.5);
        c.quadraticCurveTo(0, -0.85, -0.85, -0.55);
        fillHair(c, h);
        combLines(c, h, [-0.5, -0.9, 0.3, -1.3, 1.4, -1.45], [-0.2, -0.75, 0.6, -1.1, 1.7, -1.6]);
      });
      // Sparks off the tip: flat four-point stars in a pale step of the hair colour.
      const dir = h.sideways ? h.side : 1;
      for (const [px, py, s] of [
        [1.5, -2.48, 0.15],
        [1.2, -2.72, 0.1],
        [1.72, -2.7, 0.08],
      ] as const) {
        const x = dir * px * r;
        const y = py * r;
        const k = s * r * 1.6;
        c.fillStyle = lighten(h.base, 0.6);
        c.beginPath();
        c.moveTo(x, y - k);
        c.quadraticCurveTo(x, y, x + k, y);
        c.quadraticCurveTo(x, y, x, y + k);
        c.quadraticCurveTo(x, y, x - k, y);
        c.quadraticCurveTo(x, y, x, y - k);
        c.fill();
      }
    },
  },
};

// ---------------------------------------------------------------------------------------------
// Face parts

type PackEyes = Extract<LobbyEyes, "tired" | "teary" | "glow">;

export const PACK_EYES: Record<PackEyes, (c: Ctx, fc: Face, x: number, y: number, s: number, side: number) => void> = {
  tired(c, fc, x, y, s, side) {
    // Half shut, with soft bags underneath.
    openEye(c, fc, x, y, s, side, {
      w: 1.5,
      top: 1.15,
      bot: 0.9,
      lift: 0.05,
      iris: 0.95,
      lid: 0.55,
      lash: 0,
      hood: 0.62,
    });
    c.strokeStyle = alpha(shade(fc.head, -0.35), 0.7);
    c.lineWidth = 0.6;
    c.lineCap = "round";
    for (const k of [1.35, 1.85]) {
      c.beginPath();
      c.arc(x, y + s * (k - 0.9), s * 1.2, Math.PI * 0.2, Math.PI * 0.8);
      c.stroke();
    }
    c.lineCap = "butt";
  },
  teary(c, fc, x, y, s, side) {
    openEye(c, fc, x, y, s, side, { w: 1.45, top: 1.65, bot: 1.45, lift: 0, iris: 1.28, lid: 0.5, lash: 0 });
    // A wet shine along the lower lid and a tear on the outer corner.
    c.strokeStyle = "rgba(147,197,253,0.9)";
    c.lineWidth = s * 0.35;
    c.lineCap = "round";
    c.beginPath();
    c.arc(x, y - s * 0.2, s * 1.4, Math.PI * 0.25, Math.PI * 0.75);
    c.stroke();
    c.lineCap = "butt";
    dot(c, x - s * 0.4, y - s * 0.35, s * 0.38, "#ffffff");
    const tx = x + side * s * 1.3;
    const ty = y + s * 1.9;
    c.fillStyle = "#7dd3fc";
    c.beginPath();
    c.moveTo(tx, ty - s * 0.9);
    c.quadraticCurveTo(tx + s * 0.55, ty, tx, ty + s * 0.45);
    c.quadraticCurveTo(tx - s * 0.55, ty, tx, ty - s * 0.9);
    c.fill();
  },
  glow(c, _fc, x, y, s) {
    // Light, not eyes: a white core in two flat, hard-edged rings of cyan (no soft glow).
    dot(c, x, y, s * 2.2, "rgba(34,211,238,0.28)");
    dot(c, x, y, s * 1.6, "rgba(34,211,238,0.75)");
    c.fillStyle = "#ecfeff";
    c.beginPath();
    c.ellipse(x, y, s * 1.1, s * 1.35, 0, 0, TAU);
    c.fill();
  },
};

type PackBrows = Extract<LobbyBrows, "flame">;

export const PACK_BROWS: Record<PackBrows, (c: Ctx, fc: Face, x: number, y: number, side: number) => void> = {
  flame(c, fc, x, y, side) {
    const r = fc.r;
    // Three licks of fire rising off a short brow, inner end low.
    for (const [k, h, col] of [
      [-0.5, 0.42, "#f97316"],
      [0, 0.6, "#ef4444"],
      [0.5, 0.48, "#f97316"],
    ] as const) {
      const bx = x + side * k * r * 0.22;
      const by = y + r * 0.04 - k * side * 0;
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(bx - r * 0.09, by);
      c.quadraticCurveTo(bx - r * 0.1, by - h * r * 0.5, bx + side * r * 0.08, by - h * r * 0.7);
      c.quadraticCurveTo(bx + side * r * 0.02, by - h * r * 0.35, bx + r * 0.09, by);
      c.closePath();
      c.fill();
    }
    c.fillStyle = "#fde047";
    c.beginPath();
    c.ellipse(x, y + r * 0.0, r * 0.16, r * 0.06, 0, 0, TAU);
    c.fill();
  },
};

type PackMouth = Extract<LobbyMouth, "gap" | "grr">;

export const PACK_MOUTHS: Record<PackMouth, (c: Ctx, fc: Face, x: number, y: number, w: number) => void> = {
  gap(c, fc, x, y, w) {
    smileArc(c, fc, x, y, w);
    // Two front teeth with a gap between them.
    c.fillStyle = "#fdfbf7";
    c.strokeStyle = fc.lips;
    c.lineWidth = 0.45;
    for (const k of [-0.36, 0.1]) {
      c.beginPath();
      c.roundRect(x + w * k, y + w * 0.3, w * 0.26, w * 0.42, 0.4);
      c.fill();
      c.stroke();
    }
  },
  grr(c, fc, x, y, w) {
    // A flat-topped snarl with a zigzag of teeth.
    c.fillStyle = "#6b1d2a";
    c.beginPath();
    c.roundRect(x - w * 0.75, y - w * 0.05, w * 1.5, w * 0.62, w * 0.18);
    c.fill();
    c.fillStyle = "#fdfbf7";
    c.beginPath();
    c.moveTo(x - w * 0.7, y);
    for (let i = 0; i <= 6; i++) c.lineTo(x - w * 0.7 + (i * w * 1.4) / 6, i % 2 ? y + w * 0.28 : y);
    c.lineTo(x + w * 0.7, y + w * 0.5);
    for (let i = 6; i >= 0; i--) c.lineTo(x - w * 0.7 + (i * w * 1.4) / 6, i % 2 ? y + w * 0.5 : y + w * 0.28);
    c.closePath();
    c.fill();
    inkLine(c, fc.lips, 0.9, x - w * 0.78, y - w * 0.08, x + w * 0.78, y - w * 0.08);
  },
};

type PackCheeks = Extract<LobbyCheeks, "sun-kissed" | "tiger" | "glitter" | "constellation">;

function sparkle4(c: Ctx, x: number, y: number, s: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(x, y - s);
  c.quadraticCurveTo(x, y, x + s, y);
  c.quadraticCurveTo(x, y, x, y + s);
  c.quadraticCurveTo(x, y, x - s, y);
  c.quadraticCurveTo(x, y, x, y - s);
  c.fill();
}

export const PACK_CHEEKS: Record<PackCheeks, Extra> = {
  "sun-kissed": {
    under(c, fc, x, y, side) {
      blush(c, fc, x, y);
      // Freckles across the nose bridge, drawn once from the right cheek's call.
      if (side < 0) return;
      const mid = (eyeX(fc, -1) + eyeX(fc, 1)) / 2;
      c.fillStyle = alpha(shade(fc.head, fc.deep ? -0.12 : -0.32), 0.85);
      for (const [dx, dy] of [
        [-0.2, 0.14],
        [-0.08, 0.1],
        [0.06, 0.12],
        [0.18, 0.16],
        [-0.14, 0.22],
        [0.12, 0.23],
        [0, 0.18],
      ] as const) {
        c.beginPath();
        c.arc(mid + dx * fc.r, dy * fc.r, 0.42, 0, TAU);
        c.fill();
      }
      c.fillStyle = "rgba(240,120,90,0.18)";
      c.beginPath();
      c.ellipse(mid, fc.r * 0.17, fc.r * 0.28, fc.r * 0.1, 0, 0, TAU);
      c.fill();
    },
  },
  tiger: {
    over(c, fc, x, y, side) {
      // Three tapered stripes from the cheek edge toward the nose, and one on the brow.
      const ox = x + side * fc.r * 0.55;
      for (const [dy, len] of [
        [-0.16, 0.42],
        [0.02, 0.5],
        [0.2, 0.4],
      ] as const) {
        const yy = y + dy * fc.r;
        c.fillStyle = "#1f1d24";
        c.beginPath();
        c.moveTo(ox, yy - fc.r * 0.06);
        c.quadraticCurveTo(ox - side * len * fc.r * 0.5, yy - fc.r * 0.02, ox - side * len * fc.r, yy);
        c.quadraticCurveTo(ox - side * len * fc.r * 0.5, yy + fc.r * 0.03, ox, yy + fc.r * 0.06);
        c.closePath();
        c.fill();
      }
      c.fillStyle = "rgba(249,115,22,0.35)";
      c.beginPath();
      c.ellipse(x + side * fc.r * 0.18, y, fc.r * 0.3, fc.r * 0.2, 0, 0, TAU);
      c.fill();
    },
  },
  glitter: {
    over(c, fc, x, y, side) {
      // A sweep of sparkles over the cheekbone toward the temple.
      const pts = [
        [0.0, -0.12, 0.13, "#ffffff"],
        [0.16, -0.22, 0.09, "#f9a8d4"],
        [0.3, -0.32, 0.11, "#c4b5fd"],
        [0.1, 0.0, 0.07, "#fde68a"],
        [0.24, -0.08, 0.06, "#ffffff"],
        [0.38, -0.18, 0.07, "#f9a8d4"],
      ] as const;
      for (const [dx, dy, s, col] of pts) sparkle4(c, x + side * dx * fc.r, y + dy * fc.r, s * fc.r, col);
      for (let i = 0; i < 8; i++)
        dot(
          c,
          x + side * ((i * 0.07) % 0.4) * fc.r,
          y + (((i * 0.13) % 0.3) - 0.2) * fc.r,
          0.35,
          "rgba(255,255,255,0.85)",
        );
    },
  },
  constellation: {
    over(c, fc, x, y, side) {
      // A small star map on one cheek: bright points joined by fine lines.
      if (side < 0) return;
      const pts = [
        [-0.05, -0.12],
        [0.1, -0.02],
        [0.24, -0.14],
        [0.3, 0.06],
        [0.14, 0.16],
      ] as const;
      c.strokeStyle = fc.deep ? "rgba(224,231,255,0.7)" : "rgba(55,48,163,0.55)";
      c.lineWidth = 0.35;
      c.beginPath();
      pts.forEach(([dx, dy], i) => {
        const px = x + dx * fc.r;
        const py = y + dy * fc.r;
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      });
      c.stroke();
      pts.forEach(([dx, dy], i) => {
        const px = x + dx * fc.r;
        const py = y + dy * fc.r;
        sparkle4(c, px, py, (i === 2 ? 0.12 : 0.08) * fc.r, i === 2 ? "#fde68a" : fc.deep ? "#e0e7ff" : "#4338ca");
      });
    },
  },
};
