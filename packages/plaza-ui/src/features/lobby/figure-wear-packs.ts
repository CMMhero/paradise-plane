import { AVATAR_RADIUS, type LobbyExtra, type LobbyFacing, type LobbyGlasses, type LobbyHat } from "@plaza/contracts";
import type { ExtraLayer } from "./figure-draw";
import { ball, capsule, celShade, lighten, shade } from "./figure-kit";
import { crownDome, frame, hatBand, hatBrim, lensX, pom } from "./figure-wear";

/**
 * The item packs (p244): hats, glasses and accessories, in the same shape as `figure-wear-looks.ts`.
 * `figure-draw.ts` spreads them into its tables. Head parts draw round the head's centre with
 * radius `r` (the wide, squarish chibi head: about 1.06 r either side, 0.97 r up); accessories into
 * the torso box, inside the body sprite (about ±26 wide, -32 up).
 *
 * Drawn in the figure's cel look: flat bright colour per part, chunky rounded volumes built on the
 * shared hat kit (`crownDome`, `hatBand`, `hatBrim`, `pom`), no outlines, gradients, gloss or soft
 * glows. The head sprite's light pass adds the one hard shade step over hats and glasses, so these
 * only add the hard underside of a brim, a flap or a box.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
/** The head's radius (`HEAD_R` in figure-draw.ts, which imports this file, so it is not imported back). */
const HEAD = AVATAR_RADIUS * 0.72;

export function dot(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

export function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
}

function poly(ctx: Ctx, fill: string, ...pts: number[]) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
  ctx.closePath();
  ctx.fill();
}

export function line(ctx: Ctx, colour: string, width: number, ...pts: number[]) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
  ctx.stroke();
  ctx.lineCap = "butt";
}

export function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** A rounded box with its hard shade step along the bottom (a bag, a headset shell). */
function celBox(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
  box(ctx, x, y, w, h, r, celShade(fill, 0.28));
  box(ctx, x, y, w, h - Math.min(h * 0.22, 2.2), r, fill);
}

/** A five-point star centred on (x, y), outer radius `s`. */
function star5(ctx: Ctx, x: number, y: number, s: number, fill: string, rot = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot - Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 === 0 ? s : s * 0.45;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    else ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  ctx.closePath();
  ctx.fill();
}

export function star4(ctx: Ctx, x: number, y: number, s: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.6);
  ctx.quadraticCurveTo(x, y, x + s * 1.6, y);
  ctx.quadraticCurveTo(x, y, x, y + s * 1.6);
  ctx.quadraticCurveTo(x, y, x - s * 1.6, y);
  ctx.quadraticCurveTo(x, y, x, y - s * 1.6);
  ctx.fill();
}

/** A short stiff peak: toward us a flat brim, side on a slab sticking out the way the head faces. */
function peak(ctx: Ctx, r: number, side: number, facing: LobbyFacing, fill: string, y = -r * 0.42) {
  if (facing === "up") return;
  if (facing === "down") {
    hatBrim(ctx, r, y, 0.92, 0.2, fill);
    return;
  }
  const s = side >= 0 ? 1 : -1;
  box(ctx, s >= 0 ? r * 0.2 : -r * 1.5, y, r * 1.3, r * 0.26, r * 0.13, celShade(fill, 0.34));
  box(ctx, s >= 0 ? r * 0.2 : -r * 1.5, y - r * 0.08, r * 1.3, r * 0.22, r * 0.11, fill);
}

/**
 * A covering hat's back of the head: seen from behind, a panel down to the nape; side on, a lobe
 * over the back of the skull. Hats that hide the hair draw this so no bald patch shows.
 */
export function coverBack(ctx: Ctx, r: number, side: number, facing: LobbyFacing, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  if (facing === "up") ctx.roundRect(-r * 1.1, -r * 0.6, r * 2.2, r * 1.2, [0, 0, r * 0.55, r * 0.55]);
  else if (facing !== "down") ctx.ellipse(-side * r * 0.44, -r * 0.16, r * 0.62, r * 0.6, 0, 0, TAU);
  ctx.fill();
}

type PackHat = Extract<
  LobbyHat,
  | "newsboy"
  | "headwrap"
  | "earmuffs"
  | "bowler"
  | "safari"
  | "sun-visor"
  | "ushanka"
  | "unicorn-horn"
  | "dino-hood"
  | "star-circlet"
>;

/** Hats that hide the hair under them. */
export const PACK_HIDES_HAIR: ReadonlySet<LobbyHat> = new Set(["headwrap", "ushanka", "dino-hood"]);
/** Hats that also cover the ears. */
export const PACK_HIDES_EARS: ReadonlySet<LobbyHat> = new Set(["earmuffs", "ushanka", "dino-hood"]);

export const PACK_HATS: Record<PackHat, (ctx: Ctx, r: number, side: number, facing: LobbyFacing) => void> = {
  newsboy(ctx, r, side, facing) {
    const base = "#6b6457";
    // The soft crown, puffed forward over the peak, its panels meeting at a button.
    crownDome(ctx, r, -r * 0.36, 1.14, 1.0, base);
    const lean = facing === "up" ? 0 : facing === "down" ? 0 : side * r * 0.12;
    oval(ctx, lean, -r * 0.82, r * 1.02, r * 0.4, lighten(base, 0.08));
    hatBand(ctx, r, -r * 0.54, 0.2, 1.14, shade(base, -0.14));
    pom(ctx, 0, -r * 1.34, r * 0.13, shade(base, -0.18));
    peak(ctx, r, side, facing, shade(base, -0.2), -r * 0.4);
  },
  headwrap(ctx, r, side, facing) {
    const base = "#d9462f";
    coverBack(ctx, r, side, facing, shade(base, -0.06));
    crownDome(ctx, r, -r * 0.22, 1.12, 1.12, base);
    // Fat wrapped layers a shade step down, crossing at the front, and a bold print.
    ctx.strokeStyle = celShade(base, 0.26);
    ctx.lineWidth = r * 0.12;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let i = 0; i < 2; i++) {
      const y = -r * (0.5 + i * 0.38);
      const w = r * (1.0 - i * 0.22);
      ctx.moveTo(-w, y + r * 0.05);
      ctx.quadraticCurveTo(0, y - r * (facing === "up" ? 0.05 : 0.3), w, y + r * 0.05);
    }
    ctx.stroke();
    ctx.lineCap = "butt";
    for (let i = 0; i < 5; i++) dot(ctx, -r * 0.64 + i * r * 0.32, -r * (0.72 + (i % 2) * 0.36), r * 0.08, "#f2c94c");
    // The knot, tied on top (or at the back seen from behind).
    const kx = facing === "up" ? 0 : facing === "down" ? r * 0.25 : side * r * 0.25;
    oval(ctx, kx - r * 0.3, -r * 1.36, r * 0.36, r * 0.24, base, -0.5);
    oval(ctx, kx + r * 0.3, -r * 1.36, r * 0.36, r * 0.24, base, 0.5);
    pom(ctx, kx, -r * 1.34, r * 0.17, shade(base, -0.1));
  },
  earmuffs(ctx, r) {
    // A fat band over the crown, a fluffy muff over each ear.
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.05, r * 1.1, r * 1.02, 0, Math.PI * 1.06, Math.PI * 1.94);
    ctx.stroke();
    ctx.lineCap = "butt";
    for (const s of SIDES) {
      const x = s * r * 1.04;
      // A bumpy outline in the muff colour, then the round muff with its shade crescent.
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8;
        dot(ctx, x + Math.cos(a) * r * 0.24, r * 0.06 + Math.sin(a) * r * 0.26, r * 0.15, "#f9a8d4");
      }
      ball(ctx, x, r * 0.06, r * 0.3, r * 0.32, "#f9a8d4", celShade("#f9a8d4", 0.26));
    }
  },
  bowler(ctx, r, side, facing) {
    const base = "#26232c";
    hatBrim(ctx, r, -r * 0.5, 1.3, 0.22, lighten(base, 0.08));
    crownDome(ctx, r, -r * 0.52, 0.92, 0.98, base);
    hatBand(ctx, r, -r * 0.8, 0.24, 0.93, "#6b2a3d");
    if (facing !== "up") dot(ctx, side * r * 0.62, -r * 0.68, r * 0.1, "#d9b032");
  },
  safari(ctx, r, side, facing) {
    const base = "#d9c79a";
    hatBrim(ctx, r, -r * 0.46, 1.5, 0.3, shade(base, -0.08));
    crownDome(ctx, r, -r * 0.5, 1.02, 1.06, base);
    hatBand(ctx, r, -r * 0.76, 0.22, 1.03, "#4b6b3a");
    pom(ctx, 0, -r * 1.56, r * 0.12, shade(base, -0.18));
    // A little vent on the side.
    if (facing !== "up") dot(ctx, side * r * 0.55, -r * 1.06, r * 0.09, shade(base, -0.4));
  },
  "sun-visor"(ctx, r, side, facing) {
    const base = "#38bdf8";
    // A fat white band round the head and a coloured peak: the top of the head shows.
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.58, r * 1.06, r * 0.32, 0, Math.PI * 0.95, Math.PI * 2.05);
    if (facing === "up") ctx.ellipse(0, -r * 0.58, r * 1.06, r * 0.32, 0, 0, Math.PI);
    ctx.stroke();
    peak(ctx, r, side, facing, base, -r * 0.5);
  },
  ushanka(ctx, r, side, facing) {
    const fur = "#a07650";
    const top = "#5a3c25";
    coverBack(ctx, r, side, facing, fur);
    // Fur flaps down over the ears, their lower half a shade step down.
    for (const s of SIDES) {
      oval(ctx, s * r * 1.0, r * 0.08, r * 0.38, r * 0.62, celShade(fur, 0.28), s * 0.1);
      oval(ctx, s * r * 0.98, r * 0.0, r * 0.36, r * 0.54, fur, s * 0.1);
    }
    crownDome(ctx, r, -r * 0.5, 1.08, 1.0, top);
    // The rolled fur brim with a bumpy top edge (bumps in the fur colour, no flecks).
    box(ctx, -r * 1.2, -r * 0.82, r * 2.4, r * 0.5, r * 0.25, fur);
    for (let i = -4; i <= 4; i++) dot(ctx, i * r * 0.26, -r * 0.82, r * 0.12, fur);
    if (facing === "down") star5(ctx, 0, -r * 0.58, r * 0.18, "#e9b824");
    else if (facing !== "up") dot(ctx, side * r * 0.9, -r * 0.58, r * 0.12, shade(fur, -0.24));
  },
  "unicorn-horn"(ctx, r, side, facing) {
    // A pastel band with a striped horn in front and two little ears.
    ctx.strokeStyle = "#f9a8d4";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.1, r * 1.1, r * 1.0, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.lineCap = "butt";
    for (const s of SIDES) {
      poly(ctx, "#fdf2f8", s * r * 0.5, -r * 0.84, s * r * 0.9, -r * 1.3, s * r * 0.88, -r * 0.62);
      poly(ctx, "#f9a8d4", s * r * 0.6, -r * 0.82, s * r * 0.84, -r * 1.12, s * r * 0.82, -r * 0.7);
    }
    const hx = facing === "up" || facing === "down" ? 0 : side * r * 0.3;
    const tipX = hx + (facing === "down" || facing === "up" ? 0 : side) * r * 0.08;
    // The horn: flat gold with three pastel spiral bands, its far side a shade step down.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(hx - r * 0.28, -r * 0.92);
    ctx.lineTo(tipX, -r * 2.05);
    ctx.lineTo(hx + r * 0.28, -r * 0.92);
    ctx.closePath();
    ctx.fillStyle = "#fde68a";
    ctx.fill();
    ctx.clip();
    for (let i = 0; i < 3; i++) {
      const y = -r * (1.08 + i * 0.3);
      poly(
        ctx,
        i % 2 ? "#c4b5fd" : "#f9a8d4",
        hx - r,
        y + r * 0.12,
        hx + r,
        y - r * 0.08,
        hx + r,
        y + r * 0.02,
        hx - r,
        y + r * 0.22,
      );
    }
    ctx.restore();
    // Flowers at the base.
    for (const [x, c] of [
      [-0.38, "#a78bfa"],
      [0.38, "#fb7185"],
    ] as const) {
      for (let i = 0; i < 5; i++) {
        const a = (i * TAU) / 5;
        dot(ctx, hx + x * r + Math.cos(a) * 1.3, -r * 0.92 + Math.sin(a) * 1.3, 1.1, c);
      }
      dot(ctx, hx + x * r, -r * 0.92, 0.8, "#fde68a");
    }
  },
  "dino-hood"(ctx, r, side, facing) {
    const green = "#5fae45";
    // The hood round the face (over the ears), spikes over the top and down the back.
    coverBack(ctx, r, side, facing, green);
    crownDome(ctx, r, -r * 0.1, 1.18, 1.16, green);
    for (const s of SIDES) oval(ctx, s * r * 1.0, r * 0.12, r * 0.32, r * 0.58, green);
    const spikes = facing === "up" ? [-0.6, -0.2, 0.2, 0.6] : [-0.9, -0.5, -0.1, 0.3, 0.7];
    for (const k of spikes) {
      const a = Math.PI * 1.5 + k * 0.9 * (facing === "up" ? 1 : side);
      const x = Math.cos(a) * r * 1.16;
      const y = -r * 0.1 + Math.sin(a) * r * 1.2;
      poly(
        ctx,
        "#f2b705",
        x - r * 0.18,
        y + r * 0.06,
        x + Math.cos(a) * r * 0.36,
        y + Math.sin(a) * r * 0.36,
        x + r * 0.18,
        y + r * 0.06,
      );
    }
    if (facing === "up") return;
    // The upper jaw over the forehead: a row of teeth and two big eyes.
    const jx = facing === "down" ? 0 : side * r * 0.2;
    ctx.fillStyle = celShade(green, 0.24);
    ctx.beginPath();
    ctx.ellipse(jx, -r * 0.58, r * 1.06, r * 0.34, 0, 0, Math.PI);
    ctx.fill();
    for (let i = -3; i <= 3; i++) {
      const x = jx + i * r * 0.26;
      poly(ctx, "#fbfaf6", x - r * 0.1, -r * 0.58, x, -r * 0.34, x + r * 0.1, -r * 0.58);
    }
    for (const s of SIDES) {
      const ex = jx + s * r * 0.44;
      dot(ctx, ex, -r * 1.02, r * 0.18, "#ffffff");
      dot(ctx, ex + (facing === "down" ? 0 : side) * r * 0.05, -r * 1.02, r * 0.1, "#1f2937");
    }
  },
  "star-circlet"(ctx, r, _side, facing) {
    // A fat gold circlet with a star floating above the brow and tiny stars round it.
    ctx.strokeStyle = "#d39e1f";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.62, r * 1.08, r * 0.3, 0, 0, Math.PI);
    ctx.stroke();
    ctx.strokeStyle = "#e9b824";
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.62, r * 1.08, r * 0.3, 0, Math.PI, TAU);
    ctx.stroke();
    if (facing !== "up") {
      line(ctx, "#e9b824", 1.1, 0, -r * 0.9, 0, -r * 1.1);
      star5(ctx, r * 0.04, -r * 1.33, r * 0.44, celShade("#f5c84c", 0.26));
      star5(ctx, 0, -r * 1.36, r * 0.4, "#f5c84c");
    }
    for (const [x, y, s] of [
      [-1.18, -1.0, 0.15],
      [1.22, -1.15, 0.18],
      [-0.78, -1.55, 0.12],
      [0.88, -1.62, 0.13],
    ] as const)
      star5(ctx, x * r, y * r, s * r, "#fde68a", 0.3);
    for (const s of SIDES) dot(ctx, s * r * 1.0, -r * 0.6, r * 0.11, "#38bdf8");
  },
};

type PackGlasses = Extract<
  LobbyGlasses,
  | "oval"
  | "browline"
  | "flower-frames"
  | "sport-shades"
  | "snorkel"
  | "brass-goggles"
  | "led-visor"
  | "crystal-specs"
  | "smart-glasses"
  | "smart-shades"
  | "smart-sand"
  | "vr-cardboard"
  | "vr-white"
  | "vr-gaming"
>;

/**
 * Smart camera glasses: thick wayfarer frames, a camera lens in one hinge corner and a status
 * light in the other. Big shapes on purpose, so they still read on a 30 px avatar.
 */
function smartFrames(ctx: Ctx, r: number, dx: number, frameColour: string, lens: string) {
  for (const s of SIDES) {
    const x = lensX(r, dx, s);
    ctx.fillStyle = lens;
    ctx.strokeStyle = frameColour;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x - r * 0.32, -r * 0.2);
    ctx.lineTo(x + r * 0.32, -r * 0.2);
    ctx.lineTo(x + r * 0.27, r * 0.2);
    ctx.quadraticCurveTo(x, r * 0.3, x - r * 0.27, r * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // A heavy top bar and the bridge.
  box(
    ctx,
    lensX(r, dx, -1) - r * 0.36,
    -r * 0.28,
    lensX(r, dx, 1) - lensX(r, dx, -1) + r * 0.72,
    r * 0.13,
    r * 0.06,
    frameColour,
  );
  frame(ctx, r, dx, frameColour);
  // Camera on the viewer's left corner, status light on the right.
  const cx = lensX(r, dx, -1) - r * 0.3;
  dot(ctx, cx, -r * 0.21, r * 0.095, "#0b0d12");
  dot(ctx, cx, -r * 0.21, r * 0.05, "#5b7a99");
  dot(ctx, lensX(r, dx, 1) + r * 0.3, -r * 0.21, r * 0.055, "#e8f7ff");
}

/** A VR headset: a box over the eyes on a strap, pushed forward of the face when side on. */
function headset(
  ctx: Ctx,
  r: number,
  dx: number,
  o: { shell: string; face: string; strap: string; trim: string | null; depth: number },
) {
  const side = Math.sign(dx);
  const cx = dx * 1.15 + side * r * 0.12;
  // The strap round the wide head, under the box (glasses draw 15% larger, so 0.94 r reaches its edge).
  line(ctx, o.strap, r * 0.18, -r * 0.94, -r * 0.05, r * 0.94, -r * 0.05);
  const w = side === 0 ? r * 1.62 : r * 1.28;
  const h = r * 0.64;
  if (side !== 0) {
    // Its depth, seen side on: the shell sticking out past the face, a step down.
    const d = r * o.depth * 0.5;
    box(
      ctx,
      cx + (side > 0 ? w / 2 - r * 0.15 : -w / 2 - d + r * 0.15),
      -h / 2 + r * 0.04,
      d,
      h - r * 0.08,
      r * 0.14,
      celShade(o.shell),
    );
  }
  celBox(ctx, cx - w / 2, -h / 2, w, h, r * 0.2, o.shell);
  // The front plate.
  box(ctx, cx - w / 2 + r * 0.11, -h / 2 + r * 0.1, w - r * 0.22, h - r * 0.26, r * 0.14, o.face);
  if (o.trim) box(ctx, cx - w / 2 + r * 0.14, h / 2 - r * 0.2, w - r * 0.28, r * 0.08, r * 0.04, o.trim);
}

export const PACK_GLASSES: Record<PackGlasses, (ctx: Ctx, r: number, dx: number) => void> = {
  "smart-glasses"(ctx, r, dx) {
    smartFrames(ctx, r, dx, "#15151b", "rgba(205,225,240,0.28)");
  },
  "smart-shades"(ctx, r, dx) {
    smartFrames(ctx, r, dx, "#15151b", "#1e2838");
  },
  "smart-sand"(ctx, r, dx) {
    smartFrames(ctx, r, dx, "#b08a62", "rgba(138,96,58,0.6)");
  },
  "vr-cardboard"(ctx, r, dx) {
    headset(ctx, r, dx, { shell: "#c69c6d", face: "#b98d5c", strap: "#8a6a43", trim: null, depth: 0.7 });
    // Two bold fold creases and the little press button on top.
    const cx = dx * 1.15 + Math.sign(dx) * r * 0.12;
    for (const k of [-0.3, 0.3]) box(ctx, cx + k * r - r * 0.04, -r * 0.22, r * 0.08, r * 0.38, r * 0.04, "#9c7a4f");
    box(ctx, cx - r * 0.14, -r * 0.44, r * 0.28, r * 0.14, r * 0.05, "#8a6a43");
  },
  "vr-white"(ctx, r, dx) {
    headset(ctx, r, dx, { shell: "#f3f4f6", face: "#d9dde3", strap: "#9ca3af", trim: null, depth: 0.85 });
    // Four tracking cameras, one at each corner of the plate.
    const cx = dx * 1.15 + Math.sign(dx) * r * 0.12;
    const w = dx === 0 ? r * 1.62 : r * 1.28;
    for (const sx of SIDES)
      for (const sy of SIDES) dot(ctx, cx + sx * (w / 2 - r * 0.24), sy * r * 0.15 - r * 0.03, r * 0.065, "#1f2937");
    // A head strap hugging the crown.
    ctx.strokeStyle = "#9ca3af";
    ctx.lineWidth = r * 0.16;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.1, r * 0.84, r * 0.8, 0, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.lineCap = "butt";
  },
  "vr-gaming"(ctx, r, dx) {
    headset(ctx, r, dx, { shell: "#2a3040", face: "#0b0d12", strap: "#111827", trim: "#22d3ee", depth: 0.95 });
    // A flat lit bar across the front and chunky side vents.
    const cx = dx * 1.15 + Math.sign(dx) * r * 0.12;
    box(ctx, cx - r * 0.5, -r * 0.06, r * 1.0, r * 0.1, r * 0.05, "#67e8f9");
    for (const s of SIDES)
      for (let i = 0; i < 2; i++)
        box(ctx, cx + s * r * 0.66 - r * 0.06, -r * 0.14 + i * r * 0.14, r * 0.12, r * 0.07, r * 0.03, "#4b5563");
  },
  oval(ctx, r, dx) {
    ctx.strokeStyle = "#8a6a3a";
    ctx.lineWidth = 1.2;
    for (const s of SIDES) {
      ctx.fillStyle = "rgba(210,235,255,0.2)";
      ctx.beginPath();
      ctx.ellipse(lensX(r, dx, s), r * 0.03, r * 0.27, r * 0.19, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    frame(ctx, r, dx, "#8a6a3a");
  },
  browline(ctx, r, dx) {
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      // A light wire round the lens, a heavy bar over the top.
      ctx.strokeStyle = "#9aa3ab";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(x, r * 0.04, r * 0.27, r * 0.22, 0, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = "#2b1d16";
      ctx.beginPath();
      ctx.moveTo(x - r * 0.31, -r * 0.08);
      ctx.quadraticCurveTo(x, -r * 0.28, x + r * 0.31, -r * 0.08);
      ctx.lineTo(x + r * 0.29, r * 0.02);
      ctx.quadraticCurveTo(x, -r * 0.14, x - r * 0.29, r * 0.02);
      ctx.closePath();
      ctx.fill();
    }
    frame(ctx, r, dx, "#2b1d16");
  },
  "flower-frames"(ctx, r, dx) {
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      const petal = s < 0 ? "#f472b6" : "#facc15";
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6 + 0.3;
        dot(ctx, x + Math.cos(a) * r * 0.24, r * 0.03 + Math.sin(a) * r * 0.24, r * 0.13, petal);
      }
      dot(ctx, x, r * 0.03, r * 0.2, celShade(petal, 0.3));
      dot(ctx, x, r * 0.03, r * 0.16, "rgba(255,248,220,0.75)");
    }
    frame(ctx, r, dx, "#16a34a");
  },
  "sport-shades"(ctx, r, dx) {
    // One wrap lens across both eyes: flat violet with a hard band of orange along the top.
    const cx = dx * 1.15;
    const lens = () => {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.7, -r * 0.14);
      ctx.quadraticCurveTo(cx, -r * 0.24, cx + r * 0.7, -r * 0.14);
      ctx.lineTo(cx + r * 0.62, r * 0.16);
      ctx.quadraticCurveTo(cx + r * 0.3, r * 0.3, cx + r * 0.06, r * 0.12);
      ctx.lineTo(cx - r * 0.06, r * 0.12);
      ctx.quadraticCurveTo(cx - r * 0.3, r * 0.3, cx - r * 0.62, r * 0.16);
      ctx.closePath();
    };
    ctx.fillStyle = "#7c3aed";
    lens();
    ctx.fill();
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.save();
    lens();
    ctx.clip();
    ctx.fillStyle = "#f97316";
    ctx.fillRect(cx - r, -r * 0.3, r * 2, r * 0.18);
    ctx.restore();
  },
  snorkel(ctx, r, dx) {
    // A mask over the eyes and nose, the tube up the side of the head.
    const cx = dx * 1.15;
    ctx.fillStyle = "rgba(180,225,255,0.5)";
    ctx.strokeStyle = "#f2b705";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(cx - r * 0.66, -r * 0.22, r * 1.32, r * 0.5, r * 0.22);
    ctx.fill();
    ctx.stroke();
    line(ctx, "#1f2937", 1.2, cx - r * 0.66, r * 0.0, -r * 0.94, -r * 0.05);
    line(ctx, "#1f2937", 1.2, cx + r * 0.66, r * 0.0, r * 0.94, -r * 0.05);
    const tx = cx + r * 0.98;
    capsule(ctx, tx, r * 0.15, tx + r * 0.1, -r * 1.25, 1.6, "#22c55e");
    capsule(ctx, tx + r * 0.1, -r * 1.25, tx + r * 0.1, -r * 1.35, 1.8, "#f97316");
  },
  "brass-goggles"(ctx, r, dx) {
    // The leather strap round the head, then each brass rim with its rivets and a teal lens.
    line(ctx, "#5b3a12", 1.8, lensX(r, dx, -1) - r * 0.32, r * 0.04, -r * 0.94, -r * 0.02);
    line(ctx, "#5b3a12", 1.8, lensX(r, dx, 1) + r * 0.32, r * 0.04, r * 0.94, -r * 0.02);
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      dot(ctx, x, r * 0.04, r * 0.33, "#a16207");
      dot(ctx, x, r * 0.04, r * 0.27, "#d4a24c");
      ball(ctx, x, r * 0.04, r * 0.19, r * 0.19, "#3f9a83", celShade("#3f9a83", 0.3));
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6;
        dot(ctx, x + Math.cos(a) * r * 0.3, r * 0.04 + Math.sin(a) * r * 0.3, 0.55, "#5b3a12");
      }
    }
    frame(ctx, r, dx, "#a16207");
  },
  "led-visor"(ctx, r, dx) {
    const cx = dx * 1.15;
    box(ctx, cx - r * 0.8, -r * 0.22, r * 1.6, r * 0.46, r * 0.2, "#475569");
    box(ctx, cx - r * 0.74, -r * 0.18, r * 1.48, r * 0.38, r * 0.17, "#0b1020");
    // A row of lit cells: two happy arcs.
    for (let col = 0; col < 13; col++) {
      for (let row = 0; row < 3; row++) {
        const x = cx - r * 0.66 + col * r * 0.11;
        const y = -r * 0.1 + row * r * 0.11;
        const eye = col % 7;
        const lit = (row === 0 && (eye === 2 || eye === 3)) || (row === 1 && (eye === 1 || eye === 4));
        ctx.fillStyle = lit ? "#22d3ee" : "rgba(34,211,238,0.14)";
        ctx.fillRect(x, y, r * 0.08, r * 0.08);
      }
    }
  },
  "crystal-specs"(ctx, r, dx) {
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      // A cut gem as each lens: a flat lilac with one lit facet and one shade facet.
      const pts = [0, -0.3, 0.27, -0.12, 0.24, 0.2, 0, 0.32, -0.24, 0.2, -0.27, -0.12];
      ctx.fillStyle = "rgba(196,181,253,0.6)";
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 2) {
        const px = x + pts[i]! * r;
        const py = r * 0.03 + pts[i + 1]! * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#7c3aed";
      ctx.lineWidth = 1;
      ctx.lineJoin = "round";
      ctx.stroke();
      poly(ctx, "rgba(221,214,254,0.85)", x, -r * 0.27, x + r * 0.24, -r * 0.09, x, r * 0.03);
      poly(ctx, "rgba(91,33,182,0.4)", x, r * 0.03, x - r * 0.21, r * 0.21, x, r * 0.33);
    }
    frame(ctx, r, dx, "#7c3aed");
  },
};

type PackExtra = Extract<
  LobbyExtra,
  | "belt-bag"
  | "clipboard"
  | "headset"
  | "umbrella"
  | "plushie"
  | "skateboard"
  | "lantern"
  | "spirit-orb"
  | "mech-wings"
  | "floating-books"
  | "vr-controllers"
>;

/** The side a hand-held thing shows on: the screen's left side on facing left, else the right. */
const handSide = (facing: LobbyFacing) => (facing === "left" ? -1 : 1);

/** One VR hand controller: a grip with a tracking ring, held at (x, y). */
function controller(ctx: Ctx, x: number, y: number, s: number) {
  capsule(ctx, x, y, x - s * 0.6, y + 4.6, 1.8, "#1f2937");
  ctx.strokeStyle = "#e5e7eb";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(x + s * 0.6, y - 2, 3, 2.2, s * 0.5, 0, TAU);
  ctx.stroke();
  dot(ctx, x, y - 0.6, 1.5, "#374151");
  dot(ctx, x + s * 0.2, y - 0.9, 0.6, "#22d3ee");
}

export const PACK_EXTRAS: Record<PackExtra, ExtraLayer> = {
  "vr-controllers": {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      // One in each hand, rings up.
      const y = t.y + t.h * 0.78;
      for (const s of SIDES) controller(ctx, s * (t.w / 2 + 1.6), y, s);
    },
  },
  "belt-bag": {
    front(ctx, t, _hy, facing) {
      // Slung across the chest, the bag at the front.
      line(ctx, "#1f2937", 1.6, t.x + t.w * 0.1, t.y + 1, t.x + t.w * 0.9, t.y + t.h * 0.6);
      if (facing === "up") return;
      const x = t.x + t.w * 0.26;
      const y = t.y + t.h * 0.3;
      celBox(ctx, x, y, 9.4, 5.4, 2.6, "#14b8a6");
      box(ctx, x + 1, y + 1.3, 7.4, 0.8, 0.4, "#0f766e");
      dot(ctx, x + 7.8, y + 1.7, 0.8, "#e5e7eb");
    },
  },
  clipboard: {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      const s = handSide(facing);
      const x = s * (t.w / 2 - 1);
      const y = t.y + t.h * 0.35;
      celBox(ctx, x - 4, y, 8, 11, 1, "#a16207");
      ctx.fillStyle = "#fbfaf6";
      ctx.fillRect(x - 3.2, y + 1.6, 6.4, 8);
      box(ctx, x - 1.8, y - 0.8, 3.6, 2.2, 0.6, "#9aa3ab");
      for (let i = 0; i < 3; i++) box(ctx, x - 2.4, y + 3.6 + i * 2, i === 2 ? 3 : 4.8, 0.8, 0.4, "#94a3b8");
      line(ctx, "#16a34a", 0.9, x - 2.6, y + 2.6, x - 2.1, y + 3.1, x - 1.3, y + 2.1);
    },
  },
  headset: {
    over(ctx, _t, hy) {
      // A call-centre headset sized to the wide head: a band, two pads and a boom mic.
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.ellipse(0, hy, HEAD * 1.1, HEAD * 1.02, 0, Math.PI * 1.06, Math.PI * 1.94);
      ctx.stroke();
      for (const s of SIDES) box(ctx, s * HEAD * 1.07 - 2.6, hy - 3.6, 5.2, 7.6, 2.4, "#1e293b");
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(HEAD * 1.07, hy + 3);
      ctx.quadraticCurveTo(HEAD * 0.95, hy + HEAD * 0.75, HEAD * 0.32, hy + HEAD * 0.7);
      ctx.stroke();
      ctx.lineCap = "butt";
      dot(ctx, HEAD * 0.3, hy + HEAD * 0.7, 1.5, "#ef4444");
    },
  },
  umbrella: {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      // Furled and carried like a cane: the tip on the floor, the crook in the hand.
      const s = handSide(facing);
      const x = s * (t.w / 2 + 2.5);
      const y = t.y + t.h * 0.7;
      const floor = t.y + t.h + 14;
      poly(
        ctx,
        "#2563eb",
        x - 0.4,
        y + 2,
        x + 0.4,
        y + 2,
        x + 2.6,
        y + 7,
        x + 0.6,
        floor - 3,
        x - 0.6,
        floor - 3,
        x - 2.6,
        y + 7,
      );
      poly(ctx, celShade("#2563eb", 0.3), x + 0.3, y + 2.4, x + 2.6, y + 7, x + 0.6, floor - 3, x + 0.1, floor - 3);
      line(ctx, "#facc15", 1.3, x - 2.3, y + 7.4, x + 2.3, y + 7.4);
      line(ctx, "#374151", 1.1, x, floor - 3, x, floor);
      line(ctx, "#374151", 1.2, x, y + 2, x, y - 1);
      ctx.strokeStyle = "#7c4a21";
      ctx.lineWidth = 1.9;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(x - s * 1.8, y - 1, 1.8, s > 0 ? 0 : Math.PI, s > 0 ? Math.PI : 0, s < 0);
      ctx.stroke();
      ctx.lineCap = "butt";
    },
  },
  plushie: {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      const s = handSide(facing);
      const x = s * (t.w / 2 - 0.5);
      const y = t.y + t.h * 0.55;
      const fur = "#c08457";
      const shadeFur = celShade(fur, 0.26);
      for (const k of SIDES) dot(ctx, x + k * 3.2, y - 6.2, 1.7, fur);
      ball(ctx, x, y + 1.4, 4, 4, fur, shadeFur);
      ball(ctx, x, y - 3.6, 3.4, 3.4, fur, shadeFur);
      dot(ctx, x, y + 1.6, 2.4, "#e9c9a5");
      dot(ctx, x, y - 2.6, 1.4, "#e9c9a5");
      for (const k of SIDES) dot(ctx, x + k * 1.3, y - 4.3, 0.6, "#1f2937");
      dot(ctx, x, y - 2.9, 0.55, "#1f2937");
      // A little bow.
      poly(ctx, "#ef4444", x, y - 0.6, x - 2.4, y - 1.9, x - 2.4, y + 0.7);
      poly(ctx, "#ef4444", x, y - 0.6, x + 2.4, y - 1.9, x + 2.4, y + 0.7);
      dot(ctx, x, y - 0.6, 0.8, "#b91c1c");
    },
  },
  skateboard: {
    onTopFromBehind: true,
    back(ctx, t) {
      // Strapped across the back on a slant, so the nose and tail show past the shoulders.
      ctx.save();
      ctx.translate(t.x + t.w * 0.5, t.y + t.h * 0.5);
      ctx.rotate(-1.05);
      box(ctx, -3.6, -17, 7.2, 34, 3.6, "#1f2937");
      box(ctx, -3, -16.4, 6, 32.8, 3, "#f97316");
      ctx.fillStyle = "#fde047";
      ctx.fillRect(-3, -2, 6, 3);
      for (const y of [-12, 12]) {
        ctx.fillStyle = "#9aa3ab";
        ctx.fillRect(-4.4, y - 0.8, 8.8, 1.6);
        dot(ctx, -4.6, y, 1.5, "#e5e7eb");
        dot(ctx, 4.6, y, 1.5, "#e5e7eb");
      }
      ctx.restore();
    },
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      line(ctx, "#111827", 1.5, t.x + t.w * 0.2, t.y, t.x + t.w * 0.8, t.y + t.h * 0.75);
    },
  },
  lantern: {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      const s = handSide(facing);
      const x = s * (t.w / 2 + 3);
      const y = t.y + t.h * 0.25;
      line(ctx, "#6b4423", 1.2, x - s * 1, y + 10, x, y - 2);
      // Its light in two flat, hard-edged steps (no soft glow).
      dot(ctx, x, y - 6, 9, "rgba(255,200,120,0.16)");
      dot(ctx, x, y - 6, 6.6, "rgba(255,200,120,0.22)");
      ball(ctx, x, y - 6, 4.2, 5, "#ef4444", celShade("#ef4444", 0.28));
      for (const k of [-2, 2]) {
        ctx.strokeStyle = "#b91c1c";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.ellipse(x, y - 6, Math.abs(k), 5, 0, 0, TAU);
        ctx.stroke();
      }
      box(ctx, x - 2.4, y - 11.8, 4.8, 1.5, 0.6, "#1f2937");
      box(ctx, x - 2.4, y - 1.6, 4.8, 1.5, 0.6, "#1f2937");
      line(ctx, "#facc15", 0.9, x, y - 0.2, x, y + 2.2);
    },
  },
  "spirit-orb": {
    over(ctx, t, hy) {
      // A blue wisp floating beside the head, a tail trailing below it, in a hard two-step halo.
      const x = t.x + t.w + 7;
      const y = hy - 4;
      dot(ctx, x, y, 7, "rgba(56,189,248,0.16)");
      dot(ctx, x, y, 5.2, "rgba(56,189,248,0.26)");
      const wisp = (c: Ctx) => {
        c.moveTo(x - 3.4, y);
        c.arc(x, y, 3.4, Math.PI, 0);
        c.quadraticCurveTo(x + 3, y + 4, x - 1.5, y + 8);
        c.quadraticCurveTo(x - 0.5, y + 4, x - 3.4, y);
      };
      ctx.fillStyle = "#93d4f5";
      ctx.beginPath();
      wisp(ctx);
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.translate(-0.9, -0.8);
      ctx.fillStyle = "#e0f2fe";
      ctx.beginPath();
      wisp(ctx);
      ctx.fill();
      ctx.restore();
      dot(ctx, x - 1.1, y - 0.6, 0.7, "#0c4a6e");
      dot(ctx, x + 1.1, y - 0.6, 0.7, "#0c4a6e");
    },
  },
  "mech-wings": {
    // From behind the wing pack and its arms sit over the back.
    onTopFromBehind: true,
    back(ctx, t) {
      for (const s of SIDES) {
        const x = t.x + t.w / 2 + s * 4;
        const y = t.y + 3;
        // A jointed arm with three flat metal blades and a light at each tip.
        capsule(ctx, x, y, x + s * 7, y - 7, 2, "#64748b");
        dot(ctx, x, y, 2.2, "#475569");
        dot(ctx, x + s * 7, y - 7, 1.8, "#94a3b8");
        for (let i = 0; i < 3; i++) {
          const ex = x + s * (10 + i * 4);
          const ey = y - 9 + i * 6;
          poly(
            ctx,
            i === 1 ? "#cbd5e1" : "#94a3b8",
            x + s * 7,
            y - 7 + i * 1.5,
            ex,
            ey - 1.6,
            ex + s * 1.5,
            ey,
            x + s * 7,
            y - 4 + i * 1.5,
          );
          poly(
            ctx,
            celShade(i === 1 ? "#cbd5e1" : "#94a3b8", 0.3),
            x + s * 7,
            y - 4.6 + i * 1.5,
            ex + s * 0.8,
            ey - 0.6,
            ex + s * 1.5,
            ey,
            x + s * 7,
            y - 4 + i * 1.5,
          );
          dot(ctx, ex + s * 0.6, ey - 0.6, 1, "#22d3ee");
        }
      }
      box(ctx, t.x + t.w / 2 - 4, t.y, 8, t.h * 0.7, 2, "#334155");
      dot(ctx, t.x + t.w / 2, t.y + 4, 1.6, "#22d3ee");
    },
  },
  "floating-books": {
    over(ctx, t, hy) {
      // Three open books drifting round the head.
      const books = [
        { x: t.x - 6, y: hy + 1, rot: -0.3, c: "#b91c1c" },
        { x: t.x + t.w + 6, y: hy - 5, rot: 0.25, c: "#1d4ed8" },
        { x: t.x - 3, y: hy - 11, rot: 0.15, c: "#15803d" },
      ];
      for (const b of books) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        poly(ctx, b.c, -5, -2.8, 0, -1.8, 5, -2.8, 5, 2.6, 0, 3.6, -5, 2.6);
        poly(ctx, "#fbfaf6", -4.4, -2.4, 0, -1.4, 0, 2.8, -4.4, 1.8);
        poly(ctx, "#e6e0d2", 0, -1.4, 4.4, -2.4, 4.4, 1.8, 0, 2.8);
        for (const k of [-0.4, 1.2]) {
          line(ctx, "#a3a3a3", 0.6, -3.4, k - 0.5, -1, k);
          line(ctx, "#a3a3a3", 0.6, 1, k, 3.4, k - 0.5);
        }
        ctx.restore();
      }
      for (const [x, y] of [
        [t.x - 2, hy - 10],
        [t.x + t.w + 2, hy + 1],
      ] as const)
        star4(ctx, x, y, 1.4, "#fde68a");
    },
  },
};
