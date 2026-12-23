import type { LobbyOutfit } from "@plaza/contracts";
import type { Sleeve, Torso } from "./figure-draw";
import { celShade, lighten, shade } from "./figure-kit";
import { R_TORSO } from "./figure-wear";

/**
 * The item packs (p244) outfits, their sleeves and their backs, spread into `figure-draw.ts`'s
 * tables. Drawn in the figure's cel look like the restyled outfits: one flat colour per part, bold
 * high-contrast details sized to read at lobby scale, no outlines, fold lines, fuzz or gloss. The
 * torso sprite's light pass adds the one hard shade step, so nothing here shades the body itself.
 *
 * The torso box is about 21 wide and 14 tall (12 seated); the head hides its top two units, so each
 * reads from the collar down. `PACK_OUTFIT_BACKS` is what each shows from behind (`facing ===
 * "up"`): no zips, buttons, pockets or front letters.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const CREAM = "#f4f1ea";
const GOLD = "#e0a526";
const INK = "#1f1d24";

function dot(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}

export function patch(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, r = 1) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

export function poly(ctx: Ctx, fill: string, ...pts: number[]) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
  ctx.closePath();
  ctx.fill();
}

export function band(ctx: Ctx, colour: string, width: number, ...pts: number[]) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
  ctx.stroke();
  ctx.lineCap = "butt";
}

/** The plain torso in one flat `fill`, `grow` wider each side and below, with the faint soft edge. */
export function body(ctx: Ctx, t: Torso, fill: string, grow = 0) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = t.line;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.roundRect(t.x - grow, t.y, t.w + grow * 2, t.h + grow, R_TORSO);
  ctx.fill();
  ctx.stroke();
}

/** Clips to the torso box (grown by `grow`) while `draw` runs. */
export function clipped(ctx: Ctx, t: Torso, grow: number, draw: () => void) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(t.x - grow, t.y, t.w + grow * 2, t.h + grow, R_TORSO);
  ctx.clip();
  draw();
  ctx.restore();
}

/** The collar's back: a band across the nape, just under the hair. */
export function nape(ctx: Ctx, t: Torso, fill: string, w = 0.44) {
  patch(ctx, -t.w * w * 0.5, t.y + 0.4, t.w * w, 3, fill, 1.5);
}

/** A ribbed hem band. */
export function hem(ctx: Ctx, t: Torso, fill: string, h = 2.4, grow = 0) {
  patch(ctx, t.x - grow + 0.8, t.y + t.h + grow - h - 0.4, t.w + grow * 2 - 1.6, h, fill, h / 2);
}

function star5(ctx: Ctx, x: number, y: number, s: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 === 0 ? s : s * 0.45;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    else ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  ctx.closePath();
  ctx.fill();
}

/** A crescent moon: a disc with a disc of `bg` bitten out of its upper right. */
function moon(ctx: Ctx, x: number, y: number, r: number, fill: string, bg: string) {
  dot(ctx, x, y, r, fill);
  dot(ctx, x + r * 0.45, y - r * 0.3, r * 0.85, bg);
}

/** The bee's wings: two flat pale lobes each side, a step deeper on the lower lobe. */
function beeWings(ctx: Ctx, t: Torso) {
  for (const s of SIDES) {
    ctx.fillStyle = "#cfe6f7";
    ctx.beginPath();
    ctx.ellipse(s * (t.w / 2 + 1.4), t.y + 2.4, 3.6, 5.2, s * 0.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = celShade("#cfe6f7");
    ctx.beginPath();
    ctx.ellipse(s * (t.w / 2 + 0.6), t.y + 6.6, 2.4, 3, s * 1.0, 0, TAU);
    ctx.fill();
  }
}

/** The bee's black bands across the yellow body. */
function beeBands(ctx: Ctx, t: Torso) {
  clipped(ctx, t, 0.6, () => {
    for (const k of [0.3, 0.6, 0.9]) rect(ctx, t.x - 1, t.y + t.h * k - 1.3, t.w + 2, 2.6, INK);
  });
}

/** The poncho's woven cape shape, from the neck out past the shoulders. */
function ponchoCape(ctx: Ctx, t: Torso, back: boolean) {
  const base = t.colour;
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(-4, t.y);
    ctx.lineTo(t.x - 3.2, t.y + t.h - 1);
    ctx.lineTo(t.x + t.w + 3.2, t.y + t.h - 1);
    ctx.lineTo(4, t.y);
    ctx.closePath();
  };
  ctx.fillStyle = base;
  ctx.strokeStyle = t.line;
  ctx.lineWidth = 0.6;
  trace();
  ctx.fill();
  ctx.stroke();
  ctx.save();
  trace();
  ctx.clip();
  // Bold woven stripes with a row of diamonds between them.
  const bands = [lighten(base, 0.6), "#f2b705", shade(base, -0.34)];
  bands.forEach((c, i) => rect(ctx, t.x - 4, t.y + t.h * 0.3 + i * 2.8, t.w + 8, 1.6, c));
  for (let x = t.x - 2; x < t.x + t.w + 3; x += 3)
    poly(
      ctx,
      CREAM,
      x,
      t.y + t.h * 0.3 + 4.2,
      x + 1.4,
      t.y + t.h * 0.3 + 3.2,
      x + 2.8,
      t.y + t.h * 0.3 + 4.2,
      x + 1.4,
      t.y + t.h * 0.3 + 5.2,
    );
  ctx.restore();
  // The fringe: short chunky tassels in the shade colour.
  for (let x = t.x - 2.6; x <= t.x + t.w + 2.6; x += 1.8)
    patch(ctx, x - 0.5, t.y + t.h - 1.2, 1, 2.4, celShade(base, 0.3), 0.5);
  if (!back) poly(ctx, t.bare, -2.8, t.y, 2.8, t.y, 0, t.y + 3.2);
}

/** The royal coat's fur trim: a cream band with its black ermine tails. */
function ermine(ctx: Ctx, x: number, y: number, w: number, h: number, vertical: boolean) {
  patch(ctx, x, y, w, h, "#f1ece0", Math.min(w, h) / 2);
  if (vertical) for (let yy = y + 2; yy < y + h - 1; yy += 3.4) patch(ctx, x + w / 2 - 0.45, yy, 0.9, 1.6, INK, 0.45);
  else for (let xx = x + 1.6; xx < x + w - 1; xx += 3.4) patch(ctx, xx, y + h / 2 - 0.8, 0.9, 1.6, INK, 0.45);
}

function epaulettes(ctx: Ctx, t: Torso) {
  for (const s of SIDES) {
    patch(ctx, s * (t.w / 2) - (s < 0 ? 0.6 : 4.4), t.y - 0.4, 5, 2.2, GOLD, 1.1);
    for (let i = 0; i < 3; i++) rect(ctx, s * (t.w / 2 - 0.9 - i * 1.3) - 0.35, t.y + 1.8, 0.7, 1.6, GOLD);
  }
}

type PackOutfit = Extract<
  LobbyOutfit,
  | "scrubs"
  | "windbreaker"
  | "gilet"
  | "chef-coat"
  | "varsity"
  | "poncho"
  | "bee-costume"
  | "robot-suit"
  | "star-robe"
  | "royal-coat"
>;

const SHORT = 0.5;
const LONG = 0.88;

export const PACK_SLEEVES: Record<PackOutfit, Sleeve> = {
  scrubs: { cover: SHORT, fill: "cloth", cuff: "dark" },
  windbreaker: { cover: LONG, fill: "cloth", cuff: "dark" },
  gilet: { cover: LONG, fill: "#d9d3c7", cuff: "#bfb8aa" },
  "chef-coat": { cover: LONG, fill: "#fbfaf6", cuff: "#d9d3c7" },
  varsity: { cover: LONG, fill: CREAM, cuff: "dark" },
  poncho: { cover: 0.2, fill: "cloth", cuff: null },
  "bee-costume": { cover: SHORT, fill: INK, cuff: null },
  "robot-suit": { cover: LONG, fill: "#aab2bd", cuff: "#64748b" },
  "star-robe": { cover: LONG, fill: "#24206b", cuff: GOLD },
  "royal-coat": { cover: LONG, fill: "#7a1f2b", cuff: "#f1ece0" },
};

const NIGHT = "#24206b";
const CRIMSON = "#7a1f2b";
const STEEL = "#aab2bd";

export const PACK_OUTFITS: Record<PackOutfit, (ctx: Ctx, t: Torso) => void> = {
  scrubs(ctx, t) {
    body(ctx, t, t.colour);
    // A deep V neck with a contrast edge, a big chest pocket with two pens.
    const trim = celShade(t.colour, 0.34);
    poly(ctx, trim, -4, t.y, 4, t.y, 0, t.y + 6.6);
    poly(ctx, t.bare, -2.8, t.y, 2.8, t.y, 0, t.y + 5);
    patch(ctx, t.x + 2, t.y + t.h * 0.46, 5, 4.2, trim, 1);
    patch(ctx, t.x + 3, t.y + t.h * 0.46 - 1.8, 1.2, 2.8, "#1d4ed8", 0.5);
    patch(ctx, t.x + 4.6, t.y + t.h * 0.46 - 1.4, 1.2, 2.4, "#dc2626", 0.5);
  },
  windbreaker(ctx, t) {
    body(ctx, t, t.colour);
    // A pale colour-block yoke, a bold zip with its pull, and a drawcord hem.
    const block = lighten(t.colour, 0.5);
    clipped(ctx, t, 0, () =>
      poly(ctx, block, t.x - 1, t.y, t.x + t.w + 1, t.y, t.x + t.w + 1, t.y + t.h * 0.4, t.x - 1, t.y + t.h * 0.56),
    );
    rect(ctx, -0.8, t.y + 1, 1.6, t.h - 3, "#334155");
    patch(ctx, -1.2, t.y + t.h * 0.3, 2.4, 3, "#e2e8f0", 0.8);
    hem(ctx, t, t.dark, 2.4);
    for (const s of SIDES) dot(ctx, s * 3, t.y + t.h - 0.6, 1, CREAM);
  },
  gilet(ctx, t) {
    // A pale shirt under a quilted vest: bold quilting bands and a zip.
    body(ctx, t, "#d9d3c7");
    const vest = t.colour;
    for (const s of SIDES) {
      const panel = () => {
        ctx.beginPath();
        ctx.moveTo(s * (t.w / 2 + 0.2), t.y + 1);
        ctx.lineTo(s * 2.6, t.y);
        ctx.lineTo(s * 0.7, t.y + 5);
        ctx.lineTo(s * 0.7, t.y + t.h);
        ctx.lineTo(s * (t.w / 2 + 0.2), t.y + t.h);
        ctx.closePath();
      };
      ctx.fillStyle = vest;
      panel();
      ctx.fill();
      ctx.save();
      panel();
      ctx.clip();
      for (let i = 0; i < 4; i++) rect(ctx, -t.w, t.y + 3.6 + i * 2.8, t.w * 2, 0.9, celShade(vest, 0.32));
      ctx.restore();
    }
    rect(ctx, -0.5, t.y + 5, 1, t.h - 5, "#334155");
    poly(ctx, "#bfb8aa", -2.6, t.y, 2.6, t.y, 0, t.y + 3.8);
  },
  "chef-coat"(ctx, t) {
    body(ctx, t, "#fbfaf6");
    // Double-breasted: a wrap edge, two rows of bold cloth buttons, a coloured collar band.
    poly(ctx, "#e6e1d6", 1.6, t.y + 1, t.x + t.w - 1, t.y + 1, t.x + t.w - 1, t.y + t.h - 1, 3.6, t.y + t.h - 1);
    for (const s of SIDES)
      for (let i = 0; i < 3; i++) dot(ctx, s * 3.6, t.y + t.h * 0.34 + i * t.h * 0.2, 1.15, t.colour);
    patch(ctx, -5, t.y - 0.4, 10, 2.4, t.colour, 1.2);
  },
  varsity(ctx, t) {
    // The body in the colour, cream sleeves, a striped rib hem and collar, snaps and a big letter.
    body(ctx, t, t.colour);
    hem(ctx, t, CREAM, 2.6);
    rect(ctx, t.x + 1, t.y + t.h - 2.2, t.w - 2, 0.8, t.dark);
    poly(ctx, CREAM, -4, t.y, 4, t.y, 0, t.y + 3.8);
    poly(ctx, t.dark, -2.6, t.y, 2.6, t.y, 0, t.y + 2.4);
    for (let i = 0; i < 3; i++) dot(ctx, 1.6, t.y + t.h * 0.36 + i * t.h * 0.17, 0.8, CREAM);
    // The letter: a chunky chenille "P" for Plaza on a cream patch.
    const lx = t.x + 2.6;
    const ly = t.y + t.h * 0.3;
    patch(ctx, lx - 0.8, ly - 0.8, 5.6, 7.2, CREAM, 1.2);
    const p = shade(t.colour, -0.08);
    rect(ctx, lx, ly, 1.6, 5.6, p);
    ctx.fillStyle = p;
    ctx.beginPath();
    ctx.arc(lx + 1.6, ly + 1.7, 1.7, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(lx + 1.6, ly);
    ctx.fill();
    dot(ctx, lx + 1.8, ly + 1.7, 0.6, CREAM);
  },
  poncho(ctx, t) {
    ponchoCape(ctx, t, false);
  },
  "bee-costume"(ctx, t) {
    // A round yellow body with bold black bands and little wings behind.
    beeWings(ctx, t);
    body(ctx, t, "#f5c518", 0.6);
    beeBands(ctx, t);
  },
  "robot-suit"(ctx, t) {
    // A boxy cardboard robot: a screen of bars, two big dials, a slot and rivets.
    body(ctx, t, STEEL, 1);
    rect(ctx, t.x + 0.4, t.y + 1.4, t.w - 0.8, 1.2, "#cbd5e1");
    patch(ctx, -5.4, t.y + t.h * 0.24, 10.8, 6.2, "#1e293b", 1.2);
    const bars = [2, 4, 3, 1.6];
    for (let i = 0; i < 4; i++) rect(ctx, -4.2 + i * 2.3, t.y + t.h * 0.24 + 5.4 - bars[i]!, 1.6, bars[i]!, "#22d3ee");
    dot(ctx, t.x + 2.6, t.y + t.h * 0.82, 1.5, "#ef4444");
    dot(ctx, t.x + t.w - 2.6, t.y + t.h * 0.82, 1.5, "#facc15");
    patch(ctx, -2.2, t.y + t.h * 0.78, 4.4, 1.4, "#475569", 0.7);
    for (const s of SIDES) {
      dot(ctx, s * (t.w / 2 - 0.4), t.y + 1, 0.7, "#475569");
      dot(ctx, s * (t.w / 2 - 0.4), t.y + t.h - 0.6, 0.7, "#475569");
    }
  },
  "star-robe"(ctx, t) {
    // A long night-blue robe: a lighter front panel edged in gold, big stars and a moon.
    body(ctx, t, NIGHT, 0.8);
    poly(ctx, lighten(NIGHT, 0.12), -3, t.y, 3, t.y, 1.3, t.y + t.h + 0.8, -1.3, t.y + t.h + 0.8);
    for (const s of SIDES) band(ctx, GOLD, 1.3, s * 3.2, t.y, s * 1.3, t.y + t.h + 0.6);
    for (const [x, y, k] of [
      [-6.6, 0.3, 1.7],
      [6.4, 0.24, 1.4],
      [5.6, 0.68, 1.6],
    ] as const)
      star5(ctx, x, t.y + t.h * y, k, "#fde68a");
    moon(ctx, -6.4, t.y + t.h * 0.66, 1.8, "#e5e7eb", NIGHT);
    rect(ctx, t.x - 0.8, t.y + t.h - 0.6, t.w + 1.6, 1.4, GOLD);
  },
  "royal-coat"(ctx, t) {
    // A long crimson coat: bold gold frogging, white fur trim, a blue sash, a medal, epaulettes.
    body(ctx, t, CRIMSON, 0.6);
    for (let i = 0; i < 3; i++) {
      const y = t.y + t.h * 0.3 + i * t.h * 0.2;
      for (const s of SIDES) {
        band(ctx, GOLD, 1.1, s * 1.4, y, s * 4.8, y);
        dot(ctx, s * 5, y, 0.8, "#f5d77a");
      }
    }
    ermine(ctx, -1.3, t.y, 2.6, t.h, true);
    ermine(ctx, t.x - 0.6, t.y + t.h - 1.6, t.w + 1.2, 2.4, false);
    clipped(ctx, t, 0.6, () =>
      poly(
        ctx,
        "#2b5fc9",
        t.x - 1,
        t.y + 1.4,
        t.x + 2.4,
        t.y - 0.4,
        t.x + t.w + 1,
        t.y + t.h - 3.6,
        t.x + t.w - 2.2,
        t.y + t.h - 1.2,
      ),
    );
    dot(ctx, 3.8, t.y + t.h * 0.56, 1.8, GOLD);
    star5(ctx, 3.8, t.y + t.h * 0.56, 1.3, "#fff3b0");
    epaulettes(ctx, t);
  },
};

/** The pack outfits seen from behind; spread into `OUTFIT_BACKS`. */
export const PACK_OUTFIT_BACKS: Record<PackOutfit, (ctx: Ctx, t: Torso) => void> = {
  scrubs(ctx, t) {
    body(ctx, t, t.colour);
    nape(ctx, t, t.dark, 0.34);
  },
  windbreaker(ctx, t) {
    body(ctx, t, t.colour);
    // The yoke across the shoulders and a packed hood rolled into the collar.
    clipped(ctx, t, 0, () => rect(ctx, t.x - 1, t.y, t.w + 2, t.h * 0.42, lighten(t.colour, 0.5)));
    patch(ctx, -t.w * 0.3, t.y + 0.2, t.w * 0.6, 3.4, t.dark, 1.7);
    hem(ctx, t, t.dark, 2.4);
  },
  gilet(ctx, t) {
    body(ctx, t, t.colour);
    clipped(ctx, t, 0, () => {
      for (let i = 0; i < 4; i++) rect(ctx, t.x - 1, t.y + 3.6 + i * 2.8, t.w + 2, 0.9, celShade(t.colour, 0.32));
    });
    nape(ctx, t, "#bfb8aa", 0.36);
  },
  "chef-coat"(ctx, t) {
    body(ctx, t, "#fbfaf6");
    nape(ctx, t, t.colour, 0.48);
    // The apron strings tied in a knot at the small of the back.
    rect(ctx, t.x, t.y + t.h * 0.66, t.w, 1.4, "#e6e1d6");
    dot(ctx, 0, t.y + t.h * 0.66 + 0.7, 1.4, "#d9d3c7");
  },
  varsity(ctx, t) {
    body(ctx, t, t.colour);
    hem(ctx, t, CREAM, 2.6);
    rect(ctx, t.x + 1, t.y + t.h - 2.2, t.w - 2, 0.8, t.dark);
    nape(ctx, t, CREAM, 0.4);
    // A big arched cream panel across the shoulders with a number under it.
    patch(ctx, -7, t.y + t.h * 0.26, 14, 2.6, CREAM, 1.3);
    const n = shade(t.colour, -0.08);
    patch(ctx, -3, t.y + t.h * 0.5, 2.2, 4.4, CREAM, 0.6);
    patch(ctx, 0.6, t.y + t.h * 0.5, 2.6, 4.4, CREAM, 1.2);
    patch(ctx, 1.4, t.y + t.h * 0.5 + 1.2, 1, 2, n, 0.5);
  },
  poncho(ctx, t) {
    ponchoCape(ctx, t, true);
  },
  "bee-costume"(ctx, t) {
    // From behind the wings sit over the striped body, and a stinger pokes out at the hem.
    body(ctx, t, "#f5c518", 0.6);
    beeBands(ctx, t);
    poly(ctx, INK, -1.4, t.y + t.h, 1.4, t.y + t.h, 0, t.y + t.h + 2.6);
    for (const s of SIDES) {
      ctx.fillStyle = "#cfe6f7";
      ctx.beginPath();
      ctx.ellipse(s * 3.6, t.y + 3.4, 3.4, 5, s * 0.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = celShade("#cfe6f7");
      ctx.beginPath();
      ctx.ellipse(s * 3.2, t.y + 7.6, 2.2, 2.8, s * 0.9, 0, TAU);
      ctx.fill();
    }
  },
  "robot-suit"(ctx, t) {
    body(ctx, t, STEEL, 1);
    // A battery pack with a charge meter and a row of vents.
    patch(ctx, -5.6, t.y + t.h * 0.18, 11.2, t.h * 0.56, "#8a93a0", 1.4);
    for (let i = 0; i < 4; i++) rect(ctx, -4.4 + i * 2.3, t.y + t.h * 0.26, 1.6, 2.4, i < 3 ? "#22c55e" : "#334155");
    for (let i = 0; i < 3; i++) patch(ctx, -4.4, t.y + t.h * 0.5 + i * 1.6, 8.8, 0.8, "#475569", 0.4);
    for (const s of SIDES) dot(ctx, s * (t.w / 2 - 0.4), t.y + t.h - 0.6, 0.7, "#475569");
  },
  "star-robe"(ctx, t) {
    body(ctx, t, NIGHT, 0.8);
    nape(ctx, t, GOLD, 0.36);
    // A big moon between the shoulder blades and stars around it.
    moon(ctx, 0, t.y + t.h * 0.46, 3.4, "#fde68a", NIGHT);
    for (const [x, y, k] of [
      [-6, 0.3, 1.4],
      [6, 0.36, 1.6],
      [-5, 0.76, 1.2],
      [5.4, 0.8, 1.3],
    ] as const)
      star5(ctx, x, t.y + t.h * y, k, "#fde68a");
    rect(ctx, t.x - 0.8, t.y + t.h - 0.6, t.w + 1.6, 1.4, GOLD);
  },
  "royal-coat"(ctx, t) {
    body(ctx, t, CRIMSON, 0.6);
    ermine(ctx, -t.w * 0.26, t.y + 0.2, t.w * 0.52, 2.8, false);
    ermine(ctx, t.x - 0.6, t.y + t.h - 1.6, t.w + 1.2, 2.4, false);
    rect(ctx, -0.6, t.y + t.h * 0.55, 1.2, t.h * 0.35, shade(CRIMSON, -0.3));
    for (const s of SIDES) dot(ctx, s * 2.2, t.y + t.h * 0.55, 0.9, GOLD);
    epaulettes(ctx, t);
  },
};
