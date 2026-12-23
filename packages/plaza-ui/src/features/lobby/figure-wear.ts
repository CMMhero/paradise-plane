import { AVATAR_RADIUS, type LobbyExtra, type LobbyFacing, type LobbyHat } from "@plaza/contracts";
import type { ExtraLayer } from "./figure-draw";
import { alpha, capsule, lighten, shade } from "./figure-kit";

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

/** Cloth with soft light from the upper left. */
function cloth(ctx: Ctx, r: number, base: string) {
  const g = ctx.createRadialGradient(-r * 0.45, -r * 0.7, r * 0.1, 0, 0, r * 1.7);
  g.addColorStop(0, lighten(base, 0.22));
  g.addColorStop(0.55, base);
  g.addColorStop(1, shade(base, -0.2));
  return g;
}

/** A dome over the crown down to `y`, `w` radii wide: the base of most hats. */
function dome(ctx: Ctx, r: number, y: number, w: number, fill: string | CanvasGradient) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(0, y, r * w, r * (w + 0.05), 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
}

function brim(ctx: Ctx, r: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(0, y, r * w, r * h, 0, 0, TAU);
  ctx.fill();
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
    // The scarf: round the head, falling over the shoulders, with the face left open.
    ctx.beginPath();
    ctx.moveTo(-r * 1.14, r * 0.2);
    ctx.bezierCurveTo(-r * 1.28, -r * 1.42, r * 1.28, -r * 1.42, r * 1.14, r * 0.2);
    ctx.quadraticCurveTo(r * 1.2, r * 0.8, r * 1.22, r * 1.12);
    ctx.quadraticCurveTo(0, r * 1.34, -r * 1.22, r * 1.12);
    ctx.quadraticCurveTo(-r * 1.2, r * 0.8, -r * 1.14, r * 0.2);
    ctx.closePath();
    if (facing !== "up") {
      // The face opening, an oval from brow to chin.
      ctx.moveTo(fx + r * 0.78, r * 0.05);
      ctx.ellipse(fx, r * 0.08, r * 0.78, r * 0.86, 0, 0, TAU, true);
    }
    ctx.fillStyle = fill;
    ctx.fill("evenodd");
    ctx.strokeStyle = alpha(shade(HIJAB, -0.4), 0.5);
    ctx.lineWidth = 0.8;
    ctx.stroke();
    // Folds: soft darker curves under the chin and down the drape, a lit edge round the face.
    ctx.lineCap = "round";
    ctx.strokeStyle = alpha(shade(HIJAB, -0.3), 0.55);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    if (facing === "up") {
      ctx.moveTo(-r * 0.4, -r * 0.6);
      ctx.quadraticCurveTo(-r * 0.6, r * 0.5, -r * 0.7, r * 1.1);
      ctx.moveTo(r * 0.35, -r * 0.5);
      ctx.quadraticCurveTo(r * 0.55, r * 0.5, r * 0.65, r * 1.1);
    } else {
      ctx.moveTo(fx - r * 0.7, r * 0.95);
      ctx.quadraticCurveTo(fx, r * 1.25, fx + r * 0.7, r * 0.95);
      ctx.moveTo(fx - r * 0.95, r * 0.7);
      ctx.quadraticCurveTo(fx - r * 1.05, r * 0.95, fx - r * 1.0, r * 1.15);
      ctx.moveTo(fx + r * 0.95, r * 0.7);
      ctx.quadraticCurveTo(fx + r * 1.05, r * 0.95, fx + r * 1.0, r * 1.15);
    }
    ctx.stroke();
    if (facing !== "up") {
      ctx.strokeStyle = alpha(lighten(HIJAB, 0.45), 0.6);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(fx, r * 0.08, r * 0.82, r * 0.9, 0, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      // An underscarf band across the forehead.
      ctx.strokeStyle = shade(HIJAB, -0.25);
      ctx.lineWidth = r * 0.1;
      ctx.beginPath();
      ctx.ellipse(fx, r * 0.08, r * 0.76, r * 0.84, 0, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();
    }
    ctx.lineCap = "butt";
  },
  turban(ctx, r, side, facing) {
    const base = "#e7d8b8";
    dome(ctx, r, -r * 0.25, 1.08, cloth(ctx, r, base));
    // Wrapped layers crossing at the front.
    ctx.strokeStyle = alpha(shade(base, -0.3), 0.7);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const y = -r * (0.35 + i * 0.25);
      const w = r * (1.05 - i * 0.16);
      ctx.moveTo(-w, y + r * 0.05);
      ctx.quadraticCurveTo(0, y - r * (facing === "up" ? 0.05 : 0.3), w, y + r * 0.05);
    }
    if (facing === "down") {
      ctx.moveTo(-r * 0.2, -r * 0.3);
      ctx.lineTo(r * 0.12, -r * 1.05);
      ctx.moveTo(r * 0.2, -r * 0.3);
      ctx.lineTo(-r * 0.12, -r * 1.05);
    }
    ctx.stroke();
    ctx.fillStyle = shade(base, -0.12);
    ctx.fillRect(-r * 1.08, -r * 0.38, r * 2.16, r * 0.14);
    if (facing !== "up") dot(ctx, side * r * 0.05, -r * 0.62, r * 0.1, "#c8324a");
  },
  kopiah(ctx, r, _side, facing) {
    const base = "#f7f4ec";
    ctx.fillStyle = cloth(ctx, r, base);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.55, r * 0.9, r * 0.55, 0, Math.PI, 0);
    ctx.lineTo(r * 0.9, -r * 0.45);
    ctx.lineTo(-r * 0.9, -r * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = alpha("#b9b1a0", 0.8);
    ctx.lineWidth = 0.6;
    ctx.stroke();
    // Knit openwork: a band of tiny diamonds.
    ctx.fillStyle = alpha("#b9b1a0", 0.7);
    for (let i = -4; i <= 4; i++) {
      const x = i * r * 0.19;
      ctx.beginPath();
      ctx.moveTo(x, -r * 0.82);
      ctx.lineTo(x + 0.8, -r * 0.72);
      ctx.lineTo(x, -r * 0.62);
      ctx.lineTo(x - 0.8, -r * 0.72);
      ctx.fill();
    }
    if (facing !== "up") dot(ctx, 0, -r * 0.92, 0.6, "#b9b1a0");
  },
  bandana(ctx, r, side) {
    const base = "#c81e2c";
    dome(ctx, r, -r * 0.35, 1.0, cloth(ctx, r, base));
    ctx.fillStyle = shade(base, -0.15);
    ctx.fillRect(-r * 1.0, -r * 0.45, r * 2, r * 0.16);
    // Paisley dots and the knot with tails at the back.
    for (let i = 0; i < 6; i++) dot(ctx, -r * 0.6 + i * r * 0.24, -r * (0.7 + (i % 2) * 0.2), 0.55, CREAM);
    const kx = -side * r * 0.95;
    dot(ctx, kx, -r * 0.4, r * 0.16, base);
    capsule(ctx, kx, -r * 0.35, kx - side * r * 0.3, r * 0.15, 1.6, shade(base, -0.1));
  },
  snapback(ctx, r, side, facing) {
    const base = "#1f2937";
    dome(ctx, r, -r * 0.35, 0.95, cloth(ctx, r, base));
    // Worn backwards: the peak at the back, the strap and a flat logo at the front.
    if (facing === "down") {
      ctx.fillStyle = "#e9b824";
      ctx.fillRect(-r * 0.28, -r * 0.85, r * 0.56, r * 0.28);
    } else if (facing === "up") {
      ctx.fillStyle = shade(base, -0.2);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.4, r * 0.75, r * 0.16, 0, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = shade(base, -0.15);
      ctx.beginPath();
      ctx.ellipse(-side * r * 0.95, -r * 0.42, r * 0.55, r * 0.13, 0, 0, TAU);
      ctx.fill();
    }
    dot(ctx, 0, -r * 1.28, 1, shade(base, 0.2));
  },
  fedora(ctx, r) {
    const base = "#5b4636";
    brim(ctx, r, -r * 0.45, 1.3, 0.22, shade(base, -0.1));
    ctx.fillStyle = cloth(ctx, r, base);
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, -r * 0.45);
    ctx.quadraticCurveTo(-r * 0.78, -r * 1.35, -r * 0.2, -r * 1.3);
    ctx.quadraticCurveTo(0, -r * 1.12, r * 0.2, -r * 1.3);
    ctx.quadraticCurveTo(r * 0.78, -r * 1.35, r * 0.72, -r * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#1f1a17";
    ctx.fillRect(-r * 0.73, -r * 0.7, r * 1.46, r * 0.2);
  },
  straw(ctx, r) {
    const base = "#e2c47a";
    brim(ctx, r, -r * 0.5, 1.45, 0.3, base);
    ctx.strokeStyle = alpha(shade(base, -0.3), 0.6);
    ctx.lineWidth = 0.4;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.5, r * (0.8 + i * 0.16), r * (0.17 + i * 0.035), 0, 0, TAU);
      ctx.stroke();
    }
    dome(ctx, r, -r * 0.55, 0.72, cloth(ctx, r, base));
    ctx.fillStyle = "#c81e2c";
    ctx.fillRect(-r * 0.72, -r * 0.72, r * 1.44, r * 0.16);
  },
  chef(ctx, r) {
    ctx.fillStyle = cloth(ctx, r, "#fbfaf6");
    ctx.beginPath();
    ctx.roundRect(-r * 0.75, -r * 1.0, r * 1.5, r * 0.6, 2);
    ctx.fill();
    for (const [x, y, rad] of [
      [-0.45, -1.25, 0.42],
      [0.45, -1.25, 0.42],
      [0, -1.5, 0.5],
    ] as const)
      dot(ctx, x * r, y * r, rad * r, "#fbfaf6");
    ctx.strokeStyle = "#d8d2c4";
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.75, -r * 0.62);
    ctx.lineTo(r * 0.75, -r * 0.62);
    ctx.stroke();
  },
  grad(ctx, r, side) {
    dome(ctx, r, -r * 0.5, 0.82, "#1f2937");
    ctx.fillStyle = "#111827";
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.55);
    ctx.lineTo(r * 1.25, -r * 1.2);
    ctx.lineTo(0, -r * 0.88);
    ctx.lineTo(-r * 1.25, -r * 1.2);
    ctx.closePath();
    ctx.fill();
    const tx = side * r * 0.9;
    capsule(ctx, 0, -r * 1.22, tx, -r * 1.15, 0.6, "#e9b824");
    capsule(ctx, tx, -r * 1.15, tx, -r * 0.6, 0.8, "#e9b824");
    dot(ctx, tx, -r * 0.55, 1, "#e9b824");
  },
  "cat-band"(ctx, r) {
    ctx.strokeStyle = "#1f2937";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.02, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    for (const s of SIDES) {
      ctx.fillStyle = "#1f2937";
      ctx.beginPath();
      ctx.moveTo(s * r * 0.85, -r * 0.55);
      ctx.lineTo(s * r * 0.72, -r * 1.35);
      ctx.lineTo(s * r * 0.3, -r * 0.92);
      ctx.fill();
      ctx.fillStyle = "#f2a0b4";
      ctx.beginPath();
      ctx.moveTo(s * r * 0.75, -r * 0.7);
      ctx.lineTo(s * r * 0.68, -r * 1.15);
      ctx.lineTo(s * r * 0.45, -r * 0.92);
      ctx.fill();
    }
  },
  halo(ctx, r) {
    ctx.strokeStyle = "rgba(255,225,120,0.35)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, -r * 1.35, r * 0.6, r * 0.18, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = "#f2c94c";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  },
  horns(ctx, r) {
    for (const s of SIDES) {
      ctx.fillStyle = "#b3202d";
      ctx.beginPath();
      ctx.moveTo(s * r * 0.35, -r * 0.82);
      ctx.quadraticCurveTo(s * r * 0.7, -r * 1.1, s * r * 0.62, -r * 1.48);
      ctx.quadraticCurveTo(s * r * 0.45, -r * 1.12, s * r * 0.62, -r * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath();
      ctx.ellipse(s * r * 0.5, -r * 1.0, 0.5, 1.4, s * 0.4, 0, TAU);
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
    ctx.strokeStyle = "#7c2d12";
    ctx.lineWidth = 1.1;
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      ctx.beginPath();
      ctx.moveTo(x - r * 0.26, r * 0.04);
      ctx.lineTo(x + r * 0.26, r * 0.04);
      ctx.stroke();
      ctx.strokeStyle = "rgba(124,45,18,0.4)";
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.arc(x, r * 0.04, r * 0.26, 0, Math.PI);
      ctx.stroke();
      ctx.strokeStyle = "#7c2d12";
      ctx.lineWidth = 1.1;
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

type NewExtra = Extract<
  LobbyExtra,
  "tote" | "satchel" | "necklace" | "pearls" | "pin" | "tie" | "medal" | "camera" | "guitar" | "wings" | "tail" | "lei"
>;

export const NEW_EXTRAS: Record<NewExtra, ExtraLayer> = {
  tote: {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      const x = facing === "left" ? t.x - 1 : t.x + t.w - 3;
      ctx.strokeStyle = "#8a6a43";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(x + 1, t.y + 1);
      ctx.lineTo(x + 1.5, t.y + t.h * 0.55);
      ctx.stroke();
      ctx.fillStyle = "#e9dcc2";
      ctx.beginPath();
      ctx.roundRect(x - 2, t.y + t.h * 0.5, 7, 7, 1);
      ctx.fill();
      ctx.fillStyle = "#2f7d5b";
      ctx.fillRect(x - 0.5, t.y + t.h * 0.5 + 2.5, 4, 2);
    },
  },
  satchel: {
    front(ctx, t, _hy, facing) {
      ctx.strokeStyle = "#6b4423";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(t.x + t.w * 0.15, t.y);
      ctx.lineTo(t.x + t.w * 0.85, t.y + t.h * 0.75);
      ctx.stroke();
      if (facing === "up") return;
      ctx.fillStyle = "#8a5a2b";
      ctx.beginPath();
      ctx.roundRect(t.x + t.w * 0.6, t.y + t.h * 0.62, 6, 5, 1.2);
      ctx.fill();
      ctx.fillStyle = "#6b4423";
      ctx.fillRect(t.x + t.w * 0.6, t.y + t.h * 0.62, 6, 2);
      dot(ctx, t.x + t.w * 0.6 + 3, t.y + t.h * 0.62 + 2.2, 0.5, "#e0a526");
    },
  },
  necklace: {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      const cx = t.x + t.w / 2;
      ctx.strokeStyle = "#e0a526";
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.arc(cx, t.y - 1, t.w * 0.24, 0.3, Math.PI - 0.3);
      ctx.stroke();
      dot(ctx, cx, t.y - 1 + t.w * 0.24 + 0.8, 1, "#38a3d8");
    },
  },
  pearls: {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      const cx = t.x + t.w / 2;
      for (let i = 0; i <= 8; i++) {
        const a = 0.35 + (i / 8) * (Math.PI - 0.7);
        dot(ctx, cx + Math.cos(a) * t.w * 0.26, t.y - 1.2 + Math.sin(a) * t.w * 0.26, 0.75, "#f7f1e6");
      }
    },
  },
  pin: {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      const x = t.x + t.w * 0.28;
      const y = t.y + t.h * 0.3;
      dot(ctx, x, y, 1.8, "#c81e2c");
      dot(ctx, x, y, 1.1, CREAM);
      dot(ctx, x, y, 0.5, "#3c64b1");
    },
  },
  tie: {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      const cx = t.x + t.w / 2;
      ctx.fillStyle = "#1e3a8a";
      ctx.beginPath();
      ctx.moveTo(cx - 1.3, t.y);
      ctx.lineTo(cx + 1.3, t.y);
      ctx.lineTo(cx + 0.9, t.y + 1.8);
      ctx.lineTo(cx + 1.8, t.y + t.h * 0.7);
      ctx.lineTo(cx, t.y + t.h * 0.82);
      ctx.lineTo(cx - 1.8, t.y + t.h * 0.7);
      ctx.lineTo(cx - 0.9, t.y + 1.8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      for (let i = 0; i < 3; i++) ctx.fillRect(cx - 1.2, t.y + 3 + i * 2.2, 2.4, 0.5);
    },
  },
  medal: {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      const cx = t.x + t.w / 2;
      ctx.strokeStyle = "#c81e2c";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(t.x + t.w * 0.3, t.y);
      ctx.lineTo(cx, t.y + t.h * 0.42);
      ctx.lineTo(t.x + t.w * 0.7, t.y);
      ctx.stroke();
      dot(ctx, cx, t.y + t.h * 0.5, 2.3, "#e0a526");
      dot(ctx, cx, t.y + t.h * 0.5, 1.4, "#f2c94c");
    },
  },
  camera: {
    front(ctx, t, _hy, facing) {
      ctx.strokeStyle = "#1f2937";
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(t.x + t.w * 0.25, t.y);
      ctx.lineTo(t.x + t.w * 0.4, t.y + t.h * 0.5);
      ctx.moveTo(t.x + t.w * 0.75, t.y);
      ctx.lineTo(t.x + t.w * 0.6, t.y + t.h * 0.5);
      ctx.stroke();
      if (facing === "up") return;
      const cx = t.x + t.w / 2;
      ctx.fillStyle = "#2b2b33";
      ctx.beginPath();
      ctx.roundRect(cx - 3.5, t.y + t.h * 0.45, 7, 4.6, 1);
      ctx.fill();
      dot(ctx, cx, t.y + t.h * 0.45 + 2.4, 1.6, "#4b5563");
      dot(ctx, cx, t.y + t.h * 0.45 + 2.4, 0.9, "#38a3d8");
      ctx.fillStyle = "#e5533d";
      ctx.fillRect(cx + 2, t.y + t.h * 0.45 + 0.6, 1, 0.8);
    },
  },
  guitar: {
    onTopFromBehind: true,
    back(ctx, t) {
      ctx.save();
      ctx.translate(t.x + t.w / 2, t.y + t.h * 0.5);
      ctx.rotate(-0.6);
      ctx.fillStyle = "#b45309";
      ctx.beginPath();
      ctx.ellipse(0, 4, 5.2, 6, 0, 0, TAU);
      ctx.ellipse(0, -3, 3.8, 4.2, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#3b2416";
      ctx.fillRect(-0.9, -16, 1.8, 14);
      ctx.restore();
    },
    front(ctx, t) {
      ctx.strokeStyle = "#3b2416";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(t.x + t.w * 0.2, t.y);
      ctx.lineTo(t.x + t.w * 0.85, t.y + t.h);
      ctx.stroke();
    },
  },
  wings: {
    back(ctx, t) {
      for (const s of SIDES) {
        const x = t.x + t.w / 2 + s * 3;
        const g = ctx.createLinearGradient(x, t.y, x + s * 14, t.y);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(1, "#dfe8f5");
        ctx.fillStyle = g;
        ctx.strokeStyle = "rgba(120,140,170,0.6)";
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(x, t.y + 2);
        ctx.quadraticCurveTo(x + s * 10, t.y - 10, x + s * 15, t.y - 6);
        ctx.quadraticCurveTo(x + s * 13, t.y + 2, x + s * 14, t.y + 5);
        ctx.quadraticCurveTo(x + s * 9, t.y + 6, x + s * 10, t.y + 10);
        ctx.quadraticCurveTo(x + s * 5, t.y + 10, x, t.y + 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + s * 4, t.y + 2);
        ctx.quadraticCurveTo(x + s * 9, t.y, x + s * 12, t.y + 2);
        ctx.stroke();
      }
    },
  },
  tail: {
    low: true,
    back(ctx, t) {
      const x = t.x + t.w * 0.7;
      const y = t.y + t.h - 1;
      ctx.lineCap = "round";
      ctx.strokeStyle = "#6b4423";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 3, y);
      ctx.bezierCurveTo(x + 6, y + 4, x + 9, y - 4, x + 7, y - 10);
      ctx.stroke();
      ctx.strokeStyle = "#f4f1ea";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(x + 7.6, y - 8.6);
      ctx.lineTo(x + 7, y - 10);
      ctx.stroke();
      ctx.lineCap = "butt";
    },
  },
  lei: {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      const cx = t.x + t.w / 2;
      const colours = ["#f472b6", "#f2d06b", "#ef5a7a", "#f8fafc"];
      for (let i = 0; i <= 9; i++) {
        const a = 0.2 + (i / 9) * (Math.PI - 0.4);
        dot(ctx, cx + Math.cos(a) * t.w * 0.36, t.y - 1 + Math.sin(a) * t.w * 0.3, 1.4, colours[i % 4]!);
      }
    },
  },
};
