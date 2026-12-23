import type { LobbyFacing, LobbyGlasses, LobbyHat } from "@plaza/contracts";
import { ball, capsule, celShade, lighten, shade } from "./figure-kit";
import { crownDome, frame, hatBand, hatBrim, lensX, pom, sideNape, sidePeak } from "./figure-wear";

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
  sidePeak(ctx, r, side >= 0 ? 1 : -1, y - r * 0.08, fill, 1.42);
}

/**
 * A covering hat's back of the head: seen from behind, a panel down to the nape; side on, a lobe
 * over the back of the skull. Hats that hide the hair draw this so no bald patch shows.
 */
export function coverBack(ctx: Ctx, r: number, side: number, facing: LobbyFacing, fill: string) {
  if (facing === "down") return;
  if (facing !== "up") {
    sideNape(ctx, r, side, fill, 1.08);
    return;
  }
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(-r * 1.1, -r * 0.6, r * 2.2, r * 1.2, [0, 0, r * 0.55, r * 0.55]);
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
  earmuffs(ctx, r, side, facing) {
    // A fat band over the crown, a fluffy muff over each ear (the near one alone, side on).
    const pink = "#f9a8d4";
    const sideways = facing === "left" || facing === "right";
    const near = -side * r * 0.62;
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    if (sideways) {
      ctx.moveTo(near, 0);
      ctx.quadraticCurveTo(near - side * r * 0.04, -r * 0.7, near + side * r * 0.36, -r * 1.02);
    } else ctx.ellipse(0, -r * 0.05, r * 1.1, r * 1.02, 0, Math.PI * 1.06, Math.PI * 1.94);
    ctx.stroke();
    ctx.lineCap = "butt";
    for (const x of sideways ? [near] : [-r * 1.04, r * 1.04]) {
      const k = sideways ? 1.2 : 1;
      // A bumpy outline in the muff colour, then the round muff with its shade crescent.
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8;
        dot(ctx, x + Math.cos(a) * r * 0.24 * k, r * 0.06 + Math.sin(a) * r * 0.26 * k, r * 0.15 * k, pink);
      }
      ball(ctx, x, r * 0.06, r * 0.3 * k, r * 0.32 * k, pink, celShade(pink, 0.26));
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
