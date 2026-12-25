import { AVATAR_RADIUS, type LobbyFacing, type LobbyHat } from "@plaza/contracts";
import { ball, capsule, celShade, shade } from "./figure-kit";

/**
 * Phase 3 headwear, glasses and accessories for the character model (`figure-draw.ts` spreads
 * these into its tables). Head parts draw round the head's centre with radius `r`; accessories
 * into the torso box. All of it is painted into sprites, never per frame.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const CREAM = "#f4f1ea";

function dot(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

/** The torso's corner radii, shared with `figure-draw.ts`: round shoulders, a softer hem. */
export const R_TORSO = [AVATAR_RADIUS * 0.42, AVATAR_RADIUS * 0.42, AVATAR_RADIUS * 0.26, AVATAR_RADIUS * 0.26];

/** Head coverings that hide all the hair (the head painter skips it). */
export const HIDES_HAIR: ReadonlySet<LobbyHat> = new Set(["hijab", "turban"]);
/** Head coverings that also cover the ears. */
export const HIDES_EARS: ReadonlySet<LobbyHat> = new Set(["hijab", "moto-helmet", "earflap"]);

/** Hat cloth: flat, the cel look. The head sprite's light pass adds the one shade step. */
function cloth(_ctx: Ctx, _r: number, base: string): string {
  return base;
}

// ---------------------------------------------------------------------------------------------
// Hat kit, shared by every hat table: chunky rounded volumes in flat colour. The head sprite's
// light pass adds the one shade step on the right; these add only the hard underside of a brim or
// band, the toy-like thickness of the cel look. No outlines, gloss or gradients.

/**
 * A crown that hugs the wide, squarish head: a squashed superellipse over the top down to `y`,
 * `w` radii wide and `h` radii tall, so a cap or beanie sits on the head instead of perching.
 */
export function crownDome(ctx: Ctx, r: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(-r * w, y);
  for (let i = 1; i < 24; i++) {
    const a = Math.PI + (i / 24) * Math.PI;
    const c = Math.cos(a);
    const s = Math.sin(a);
    // Exponent 2.6: rounder than a box, squarer than an ellipse, like the head under it.
    ctx.lineTo(r * w * Math.sign(c) * Math.abs(c) ** (2 / 2.6), y + r * h * Math.sign(s) * Math.abs(s) ** (2 / 2.6));
  }
  ctx.lineTo(r * w, y);
  ctx.closePath();
  ctx.fill();
}

/** A fat band round the head at `y` (its top), `h` radii tall and `w` wide, rounded ends. */
export function hatBand(ctx: Ctx, r: number, y: number, h: number, w: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(-r * w, y, r * w * 2, r * h, r * h * 0.5);
  ctx.fill();
}

/**
 * A brim seen a little from above: a flat disc `w` by `h` radii at `y`, with its thickness showing
 * as one hard shade step along the front edge.
 */
export function hatBrim(ctx: Ctx, r: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = celShade(fill, 0.32);
  ctx.beginPath();
  ctx.ellipse(0, y + r * 0.07, r * w, r * h, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(0, y, r * w, r * h, 0, 0, TAU);
  ctx.fill();
}

/**
 * A cap's peak seen side on, reaching the way the head faces (`s` -1 or 1): a curved bill from under
 * the crown's front edge, thick at the root and turned down at the lip.
 */
export function sidePeak(ctx: Ctx, r: number, s: number, y: number, fill: string, reach = 1.5) {
  const bill = (dy: number, colour: string) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(s * r * 0.3, y + dy);
    ctx.quadraticCurveTo(s * r * 1.1, y - r * 0.08 + dy, s * r * reach, y + r * 0.2 + dy);
    ctx.quadraticCurveTo(s * r * (reach + 0.06), y + r * 0.32 + dy, s * r * (reach - 0.1), y + r * 0.31 + dy);
    ctx.quadraticCurveTo(s * r * 0.9, y + r * 0.16 + dy, s * r * 0.3, y + r * 0.24 + dy);
    ctx.closePath();
    ctx.fill();
  };
  bill(r * 0.07, celShade(fill, 0.36));
  bill(0, fill);
}

/**
 * The back of the head under a covering hat, side on: from the hat's edge behind the ear round the
 * skull to the nape, never over the cheek. `grow` is how far it stands off the skull.
 */
export function sideNape(ctx: Ctx, r: number, side: number, fill: string, grow = 1.05) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(-side * r * 0.36, -r * 0.5);
  ctx.quadraticCurveTo(-side * r * 0.5, r * 0.06, -side * r * 0.66, r * 0.62 * grow);
  ctx.quadraticCurveTo(-side * r * 1.02 * grow, r * 0.42, -side * r * grow, -r * 0.4);
  ctx.closePath();
  ctx.fill();
}

/** A round pom or knob with its shade crescent. */
export function pom(ctx: Ctx, x: number, y: number, rad: number, fill: string) {
  ball(ctx, x, y, rad, rad, fill, celShade(fill, 0.28));
}

/** A dome over the crown down to `y`, `w` radii wide: the base of most hats. */
function dome(ctx: Ctx, r: number, y: number, w: number, fill: string) {
  crownDome(ctx, r, y, w * 1.04, w + 0.05, fill);
}

function brim(ctx: Ctx, r: number, y: number, w: number, h: number, fill: string) {
  hatBrim(ctx, r, y, w, h, fill);
}

const HIJAB = "#6d5a8a";

export const NEW_HATS: Record<
  | "hijab"
  | "turban"
  | "kopiah"
  | "bandana"
  | "snapback"
  | "fedora"
  | "straw"
  | "chef"
  | "grad"
  | "cat-band"
  | "halo"
  | "horns",
  (ctx: Ctx, r: number, side: number, facing: LobbyFacing) => void
> = {
  hijab(ctx, r, side, facing) {
    const fill = cloth(ctx, r, HIJAB);
    const sideways = facing === "left" || facing === "right";
    const fx = sideways ? side * r * 0.2 : 0;
    // The scarf: a big soft shape round the head, falling over the shoulders, the face left open.
    ctx.beginPath();
    ctx.moveTo(-r * 1.18, r * 0.2);
    ctx.bezierCurveTo(-r * 1.32, -r * 1.46, r * 1.32, -r * 1.46, r * 1.18, r * 0.2);
    ctx.quadraticCurveTo(r * 1.24, r * 0.8, r * 1.26, r * 1.14);
    ctx.quadraticCurveTo(0, r * 1.38, -r * 1.26, r * 1.14);
    ctx.quadraticCurveTo(-r * 1.24, r * 0.8, -r * 1.18, r * 0.2);
    ctx.closePath();
    if (facing !== "up") {
      // The face opening, an oval from brow to chin.
      ctx.moveTo(fx + r * 0.8, r * 0.06);
      ctx.ellipse(fx, r * 0.08, r * 0.8, r * 0.88, 0, 0, TAU, true);
    }
    ctx.fillStyle = fill;
    ctx.fill("evenodd");
    if (facing === "up") return;
    // One broad fold under the chin, a shade step down, and the underscarf band at the brow.
    ctx.fillStyle = celShade(HIJAB, 0.3);
    ctx.beginPath();
    ctx.ellipse(fx, r * 1.04, r * 0.86, r * 0.18, 0, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = shade(HIJAB, -0.16);
    ctx.lineWidth = r * 0.14;
    ctx.beginPath();
    ctx.ellipse(fx, r * 0.08, r * 0.78, r * 0.86, 0, Math.PI * 1.2, Math.PI * 1.8);
    ctx.stroke();
  },
  turban(ctx, r, side, facing) {
    const base = "#ead9b6";
    // The wrap covers the back of the head down to the nape (it hides all the hair).
    ctx.fillStyle = cloth(ctx, r, base);
    ctx.beginPath();
    if (facing === "up") ctx.roundRect(-r * 1.1, -r * 0.6, r * 2.2, r * 1.16, [0, 0, r * 0.55, r * 0.55]);
    ctx.fill();
    if (facing === "left" || facing === "right") sideNape(ctx, r, side, base);
    dome(ctx, r, -r * 0.25, 1.1, cloth(ctx, r, base));
    // Fat wrapped layers: alternate bands a shade step down, crossing at the front.
    ctx.strokeStyle = celShade(base, 0.26);
    ctx.lineWidth = r * 0.12;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const y = -r * (0.42 + i * 0.32);
      const w = r * (1.0 - i * 0.2);
      ctx.moveTo(-w, y + r * 0.05);
      ctx.quadraticCurveTo(0, y - r * (facing === "up" ? 0.05 : 0.3), w, y + r * 0.05);
    }
    ctx.stroke();
    ctx.lineCap = "butt";
    hatBand(ctx, r, -r * 0.44, 0.2, 1.1, shade(base, -0.08));
    if (facing !== "up") pom(ctx, side * r * 0.05, -r * 0.66, r * 0.14, "#d0324c");
  },
  kopiah(ctx, r, _side, facing) {
    const base = "#f7f4ec";
    ctx.fillStyle = cloth(ctx, r, base);
    ctx.beginPath();
    ctx.roundRect(-r * 1.04, -r * 1.06, r * 2.08, r * 0.74, [r * 0.5, r * 0.5, r * 0.08, r * 0.08]);
    ctx.fill();
    // Knit openwork: one bold band of diamonds.
    ctx.fillStyle = "#c9c0ad";
    for (let i = -3; i <= 3; i++) {
      const x = i * r * 0.26;
      ctx.beginPath();
      ctx.moveTo(x, -r * 0.82);
      ctx.lineTo(x + r * 0.09, -r * 0.68);
      ctx.lineTo(x, -r * 0.54);
      ctx.lineTo(x - r * 0.09, -r * 0.68);
      ctx.fill();
    }
    if (facing !== "up") pom(ctx, 0, -r * 1.06, r * 0.08, "#c9c0ad");
  },
  bandana(ctx, r, side) {
    const base = "#d0222f";
    dome(ctx, r, -r * 0.35, 1.02, cloth(ctx, r, base));
    hatBand(ctx, r, -r * 0.5, 0.2, 1.08, shade(base, -0.12));
    // Bold cream polka dots and the knot with fat tails at the back.
    for (let i = 0; i < 4; i++) dot(ctx, -r * 0.54 + i * r * 0.36, -r * (0.86 + (i % 2) * 0.24), r * 0.09, CREAM);
    const kx = -side * r * 0.98;
    pom(ctx, kx, -r * 0.42, r * 0.17, base);
    capsule(ctx, kx, -r * 0.35, kx - side * r * 0.32, r * 0.14, 2.2, shade(base, -0.08));
  },
  snapback(ctx, r, side, facing) {
    const base = "#26303f";
    dome(ctx, r, -r * 0.35, 0.98, cloth(ctx, r, base));
    // Worn backwards: the peak at the back, the strap and a flat logo at the front.
    if (facing === "down") {
      ctx.fillStyle = "#f0c12c";
      ctx.beginPath();
      ctx.roundRect(-r * 0.32, -r * 0.92, r * 0.64, r * 0.34, r * 0.08);
      ctx.fill();
    } else if (facing === "up") {
      hatBrim(ctx, r, -r * 0.4, 0.84, 0.18, shade(base, -0.1));
    } else {
      sidePeak(ctx, r, side >= 0 ? -1 : 1, -r * 0.5, shade(base, -0.04), 1.36);
    }
    pom(ctx, 0, -r * 1.32, r * 0.11, shade(base, 0.18));
  },
  fedora(ctx, r) {
    const base = "#6a523f";
    brim(ctx, r, -r * 0.45, 1.36, 0.24, shade(base, -0.1));
    ctx.fillStyle = cloth(ctx, r, base);
    ctx.beginPath();
    ctx.moveTo(-r * 0.78, -r * 0.45);
    ctx.quadraticCurveTo(-r * 0.84, -r * 1.38, -r * 0.24, -r * 1.34);
    ctx.quadraticCurveTo(0, -r * 1.14, r * 0.24, -r * 1.34);
    ctx.quadraticCurveTo(r * 0.84, -r * 1.38, r * 0.78, -r * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#231d19";
    ctx.fillRect(-r * 0.8, -r * 0.74, r * 1.6, r * 0.24);
  },
  straw(ctx, r) {
    const base = "#e8c97a";
    brim(ctx, r, -r * 0.5, 1.5, 0.32, base);
    // One woven ring on the brim, bold, instead of fine rings.
    ctx.strokeStyle = shade(base, -0.12);
    ctx.lineWidth = r * 0.07;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.5, r * 1.18, r * 0.24, 0, 0, TAU);
    ctx.stroke();
    dome(ctx, r, -r * 0.55, 0.76, cloth(ctx, r, base));
    ctx.fillStyle = "#d0222f";
    ctx.fillRect(-r * 0.79, -r * 0.78, r * 1.58, r * 0.22);
  },
  chef(ctx, r) {
    const white = "#fbfaf6";
    ctx.fillStyle = cloth(ctx, r, white);
    // Three plump puffs over a tall band, the band's top a shade step down where the puffs overhang.
    for (const [x, y, rad] of [
      [-0.48, -1.28, 0.46],
      [0.48, -1.28, 0.46],
      [0, -1.56, 0.54],
    ] as const) {
      // Each puff turns from the light on its far side, so white cloth reads on a white page too.
      dot(ctx, x * r, y * r, rad * r, "#cdc8d6");
      dot(ctx, (x - 0.05) * r, (y - 0.05) * r, (rad - 0.05) * r, white);
    }
    hatBand(ctx, r, -r * 1.02, 0.62, 0.84, "#dcd7de");
    hatBand(ctx, r, -r * 1.0, 0.54, 0.8, "#f1eee9");
    for (const x of [-0.5, -0.25, 0, 0.25, 0.5]) {
      ctx.fillStyle = "#d2cdd8";
      ctx.fillRect((x - 0.02) * r, -r * 0.92, r * 0.05, r * 0.36);
    }
  },
  grad(ctx, r, side) {
    crownDome(ctx, r, -r * 0.5, 0.9, 0.82, "#26303f");
    ctx.fillStyle = "#151b26";
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.6);
    ctx.lineTo(r * 1.3, -r * 1.22);
    ctx.lineTo(0, -r * 0.86);
    ctx.lineTo(-r * 1.3, -r * 1.22);
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#151b26";
    ctx.lineWidth = r * 0.1;
    ctx.stroke();
    ctx.fill();
    // A chunky tassel.
    const tx = side * r * 0.92;
    capsule(ctx, 0, -r * 1.24, tx, -r * 1.16, 1.1, "#f0c12c");
    capsule(ctx, tx, -r * 1.16, tx, -r * 0.62, 1.3, "#f0c12c");
    pom(ctx, tx, -r * 0.55, r * 0.13, "#f0c12c");
    pom(ctx, 0, -r * 1.24, r * 0.09, "#f0c12c");
  },
  "cat-band"(ctx, r) {
    ctx.strokeStyle = "#26303f";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.08, r * 1.02, 0, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.lineCap = "butt";
    ctx.lineJoin = "round";
    for (const s of SIDES) {
      // Plump rounded ears.
      ctx.fillStyle = "#26303f";
      ctx.strokeStyle = "#26303f";
      ctx.lineWidth = r * 0.14;
      ctx.beginPath();
      ctx.moveTo(s * r * 0.9, -r * 0.56);
      ctx.lineTo(s * r * 0.76, -r * 1.36);
      ctx.lineTo(s * r * 0.3, -r * 0.94);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      ctx.fillStyle = "#f2a0b4";
      ctx.beginPath();
      ctx.moveTo(s * r * 0.76, -r * 0.74);
      ctx.lineTo(s * r * 0.7, -r * 1.14);
      ctx.lineTo(s * r * 0.48, -r * 0.94);
      ctx.fill();
    }
  },
  halo(ctx, r) {
    // A fat flat gold ring, its near half a step lighter (no glow).
    ctx.strokeStyle = "#e3b23c";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, -r * 1.38, r * 0.62, r * 0.2, 0, Math.PI, TAU);
    ctx.stroke();
    ctx.strokeStyle = "#f7d15a";
    ctx.beginPath();
    ctx.ellipse(0, -r * 1.38, r * 0.62, r * 0.2, 0, 0, Math.PI);
    ctx.stroke();
  },
  horns(ctx, r) {
    for (const s of SIDES) {
      const red = "#c0283a";
      ctx.fillStyle = red;
      ctx.beginPath();
      ctx.moveTo(s * r * 0.3, -r * 0.8);
      ctx.quadraticCurveTo(s * r * 0.78, -r * 1.1, s * r * 0.66, -r * 1.54);
      ctx.quadraticCurveTo(s * r * 0.48, -r * 1.12, s * r * 0.66, -r * 0.62);
      ctx.closePath();
      ctx.fill();
    }
  },
};

/** Eye centres (matches the face): x either side, y just under the middle. */
export const lensX = (r: number, dx: number, side: number) => dx * 1.15 + side * r * (dx === 0 ? 0.36 : 0.3);

export function frame(ctx: Ctx, r: number, dx: number, colour: string, bridge = true) {
  if (!bridge) return;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(lensX(r, dx, -1) + r * 0.25, -r * 0.02);
  ctx.quadraticCurveTo(dx * 1.15, -r * 0.12, lensX(r, dx, 1) - r * 0.25, -r * 0.02);
  ctx.stroke();
}

export const NEW_GLASSES: Record<
  "aviator" | "half" | "heart" | "star" | "goggles",
  (ctx: Ctx, r: number, dx: number) => void
> = {
  aviator(ctx, r, dx) {
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      const g = ctx.createLinearGradient(0, -r * 0.2, 0, r * 0.3);
      g.addColorStop(0, "rgba(60,50,40,0.85)");
      g.addColorStop(1, "rgba(150,110,60,0.75)");
      ctx.fillStyle = g;
      ctx.strokeStyle = "#c9a227";
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.28, -r * 0.14);
      ctx.lineTo(x + r * 0.28, -r * 0.14);
      ctx.quadraticCurveTo(x + r * 0.3, r * 0.3, x, r * 0.26);
      ctx.quadraticCurveTo(x - r * 0.3, r * 0.22, x - r * 0.28, -r * 0.14);
      ctx.fill();
      ctx.stroke();
    }
    frame(ctx, r, dx, "#c9a227");
  },
  half(ctx, r, dx) {
    // Half-rims: a bold brow bar over each lens and a clear lower rim a step lighter.
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      ctx.strokeStyle = "#c27a52";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(x, r * 0.02, r * 0.27, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.strokeStyle = "#7c2d12";
      ctx.lineWidth = 1.8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x - r * 0.28, r * 0.02);
      ctx.lineTo(x + r * 0.28, r * 0.02);
      ctx.stroke();
      ctx.lineCap = "butt";
    }
    frame(ctx, r, dx, "#7c2d12");
  },
  heart(ctx, r, dx) {
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      const y = r * 0.02;
      const k = r * 0.26;
      ctx.fillStyle = "rgba(232,72,120,0.75)";
      ctx.strokeStyle = "#c81e5a";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y + k * 0.9);
      ctx.bezierCurveTo(x - k * 1.4, y - k * 0.1, x - k * 0.5, y - k * 1.1, x, y - k * 0.35);
      ctx.bezierCurveTo(x + k * 0.5, y - k * 1.1, x + k * 1.4, y - k * 0.1, x, y + k * 0.9);
      ctx.fill();
      ctx.stroke();
    }
    frame(ctx, r, dx, "#c81e5a");
  },
  star(ctx, r, dx) {
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      ctx.fillStyle = "rgba(242,183,5,0.7)";
      ctx.strokeStyle = "#b45309";
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rad = k % 2 === 0 ? r * 0.34 : r * 0.15;
        ctx.lineTo(x + Math.cos(a) * rad, Math.sin(a) * rad + r * 0.02);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    frame(ctx, r, dx, "#b45309");
  },
  goggles(ctx, r, dx) {
    ctx.strokeStyle = "#4b5563";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 1.0, -r * 0.02);
    ctx.lineTo(r * 1.0, -r * 0.02);
    ctx.stroke();
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      dot(ctx, x, 0, r * 0.3, "#8a5a2b");
      const g = ctx.createRadialGradient(x - r * 0.08, -r * 0.08, 0, x, 0, r * 0.24);
      g.addColorStop(0, "rgba(180,230,255,0.9)");
      g.addColorStop(1, "rgba(40,120,170,0.85)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, 0, r * 0.23, 0, TAU);
      ctx.fill();
    }
  },
};
