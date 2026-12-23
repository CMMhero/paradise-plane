import type { LobbyOutfit } from "@plaza/contracts";
import type { Torso } from "./figure-draw";
import { alpha, celShade, lighten, shade } from "./figure-kit";
import { R_TORSO } from "./figure-wear";

/**
 * Outfits seen from behind (`facing === "up"`): no ties, buttons, plackets, zips or front collars,
 * just what the back of each garment shows (a hood, a yoke, a vent, a bow, a number, a patch). An
 * outfit missing here has a front with nothing front-only on it and is drawn the same both ways.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const CREAM = "#f4f1ea";
const GOLD = "#e0a526";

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

function patch(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, r = 1) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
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

/** The plain torso in `fill`, `grow` wider each side and `long` longer. */
function body(ctx: Ctx, t: Torso, fill: string, grow = 0, long = 0) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = t.line;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.roundRect(t.x - grow, t.y, t.w + grow * 2, t.h + long, R_TORSO);
  ctx.fill();
  ctx.stroke();
}

/** Clips to the torso box while `draw` runs (stripes, checks and other all-over patterns). */
function clipped(ctx: Ctx, t: Torso, draw: () => void) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(t.x, t.y, t.w, t.h, R_TORSO);
  ctx.clip();
  draw();
  ctx.restore();
}

/** The collar's back: a band across the nape, just under the hair. */
function nape(ctx: Ctx, t: Torso, fill: string, w = 0.46) {
  patch(ctx, -t.w * w * 0.5, t.y + 0.4, t.w * w, 3, fill, 1.5);
}

/** A ribbed hem band. */
function hem(ctx: Ctx, t: Torso, fill: string, h = 2.4) {
  patch(ctx, t.x + 0.8, t.y + t.h - h - 0.4, t.w - 1.6, h, fill, h / 2);
}

/** A hood lying on the shoulders: a soft fold with its opening a step deeper. */
function hood(ctx: Ctx, t: Torso, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(-t.w * 0.36, t.y - 0.5);
  ctx.quadraticCurveTo(-t.w * 0.38, t.y + t.h * 0.5, 0, t.y + t.h * 0.56);
  ctx.quadraticCurveTo(t.w * 0.38, t.y + t.h * 0.5, t.w * 0.36, t.y - 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = celShade(fill, 0.3);
  ctx.beginPath();
  ctx.moveTo(-t.w * 0.36, t.y - 0.5);
  ctx.quadraticCurveTo(-t.w * 0.38, t.y + t.h * 0.5, 0, t.y + t.h * 0.56);
  ctx.quadraticCurveTo(-t.w * 0.12, t.y + t.h * 0.34, -t.w * 0.08, t.y - 0.5);
  ctx.closePath();
  ctx.fill();
}

/** A bow at the small of the back: two loops and the knot. */
function bow(ctx: Ctx, y: number, s: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (const side of SIDES) {
    ctx.moveTo(0, y);
    ctx.lineTo(side * s * 2.2, y - s * 1.3);
    ctx.quadraticCurveTo(side * s * 2.7, y, side * s * 2.2, y + s * 1.3);
    ctx.closePath();
  }
  ctx.fill();
  // The tails, then the knot over everything.
  for (const side of SIDES)
    poly(ctx, fill, side * s * 0.3, y, side * s * 1.4, y + s * 2.6, side * s * 0.4, y + s * 2.4);
  dot(ctx, 0, y, s * 0.75, shade(fill, -0.22));
}

/** A centre vent up from the hem. */
function vent(ctx: Ctx, t: Torso, fill: string, k = 0.45) {
  rect(ctx, -0.6, t.y + t.h * (1 - k), 1.2, t.h * k, fill);
}

export const OUTFIT_BACKS: Partial<Record<LobbyOutfit, (ctx: Ctx, t: Torso) => void>> = {
  tee(ctx, t) {
    body(ctx, t, t.colour);
    nape(ctx, t, t.dark, 0.36);
  },
  hoodie(ctx, t) {
    body(ctx, t, t.colour);
    hem(ctx, t, t.dark);
    hood(ctx, t, shade(t.colour, -0.1));
  },
  shirt(ctx, t) {
    body(ctx, t, t.colour);
    // The yoke across the shoulders, a step lighter, under the collar.
    patch(ctx, t.x + 0.8, t.y + 1, t.w - 1.6, t.h * 0.3, t.light, 2);
    nape(ctx, t, CREAM, 0.44);
  },
  suit(ctx, t) {
    body(ctx, t, t.colour);
    nape(ctx, t, t.dark, 0.44);
    vent(ctx, t, t.dark);
  },
  dress(ctx, t) {
    const hemY = t.y + t.h + 3.5;
    ctx.fillStyle = t.colour;
    ctx.strokeStyle = t.line;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(t.x + 2.5, t.y + 4);
    ctx.quadraticCurveTo(t.x + 2.5, t.y, t.x + 7, t.y);
    ctx.lineTo(t.x + t.w - 7, t.y);
    ctx.quadraticCurveTo(t.x + t.w - 2.5, t.y, t.x + t.w - 2.5, t.y + 4);
    ctx.quadraticCurveTo(t.x + t.w + 1, t.y + t.h * 0.7, t.x + t.w + 4, hemY - 1);
    ctx.quadraticCurveTo(t.x + t.w / 2, hemY + 2.2, t.x - 4, hemY - 1);
    ctx.quadraticCurveTo(t.x - 1, t.y + t.h * 0.7, t.x + 2.5, t.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // A scooped back and a sash tied in a bow.
    ctx.fillStyle = t.bare;
    ctx.beginPath();
    ctx.arc(0, t.y - 0.5, t.w * 0.2, 0, Math.PI);
    ctx.fill();
    patch(ctx, t.x + 1, t.y + t.h * 0.4, t.w - 2, 2.4, t.light, 1.2);
    bow(ctx, t.y + t.h * 0.4 + 1.2, 1.5, t.light);
  },
  overalls(ctx, t) {
    body(ctx, t, CREAM);
    rect(ctx, t.x + 1, t.y + t.h * 0.5, t.w - 2, t.h * 0.5, t.colour);
    // The straps cross between the shoulder blades.
    ctx.strokeStyle = t.colour;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-t.w * 0.3, t.y);
    ctx.lineTo(t.w * 0.18, t.y + t.h * 0.56);
    ctx.moveTo(t.w * 0.3, t.y);
    ctx.lineTo(-t.w * 0.18, t.y + t.h * 0.56);
    ctx.stroke();
    patch(ctx, -2, t.y + t.h * 0.3, 4, 3, t.dark, 1);
    for (const side of SIDES) patch(ctx, side * t.w * 0.26 - 2.2, t.y + t.h * 0.68, 4.4, 3.2, t.dark, 1);
  },
  jacket(ctx, t) {
    body(ctx, t, t.colour);
    nape(ctx, t, t.dark, 0.44);
    hem(ctx, t, t.dark, 2.2);
  },
  polo(ctx, t) {
    body(ctx, t, t.colour);
    nape(ctx, t, lighten(t.colour, 0.45), 0.42);
  },
  sweater(ctx, t) {
    body(ctx, t, t.colour);
    hem(ctx, t, t.dark, 2.6);
    nape(ctx, t, t.dark, 0.4);
    ctx.strokeStyle = lighten(t.colour, 0.5);
    ctx.lineWidth = 2.4;
    ctx.lineJoin = "round";
    ctx.beginPath();
    const y = t.y + t.h * 0.5;
    const step = (t.w - 4) / 6;
    ctx.moveTo(t.x + 2, y);
    for (let i = 1; i <= 6; i++) ctx.lineTo(t.x + 2 + i * step, i % 2 ? y - 2.2 : y + 0.4);
    ctx.stroke();
  },
  batik(ctx, t) {
    body(ctx, t, t.colour);
    ctx.fillStyle = t.light;
    ctx.beginPath();
    for (const [mx, my] of [
      [-0.26, 0.4],
      [0.24, 0.4],
      [0, 0.72],
      [-0.4, 0.78],
      [0.4, 0.78],
    ] as const) {
      const x = mx * t.w;
      const y = t.y + my * t.h;
      for (const [ox, oy, rot] of [
        [0, -1.8, 0],
        [0, 1.8, 0],
        [-1.8, 0, Math.PI / 2],
        [1.8, 0, Math.PI / 2],
      ] as const) {
        ctx.moveTo(x + ox + 1.1, y + oy);
        ctx.ellipse(x + ox, y + oy, 1.1, 1.8, rot, 0, TAU);
      }
    }
    ctx.fill();
    nape(ctx, t, t.dark, 0.4);
  },
  vest(ctx, t) {
    body(ctx, t, CREAM);
    // The vest's satin back, cinched with a little strap and buckle.
    patch(ctx, t.x + 2.4, t.y + 2, t.w - 4.8, t.h - 1.6, t.colour, 2);
    patch(ctx, -4, t.y + t.h * 0.6, 8, 1.8, t.dark, 0.9);
    patch(ctx, -1.2, t.y + t.h * 0.6 - 0.4, 2.4, 2.6, GOLD, 0.6);
  },
  labcoat(ctx, t) {
    const grey = "#c9c4b8";
    ctx.fillStyle = "#fbfaf6";
    ctx.strokeStyle = alpha(grey, 0.5);
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.roundRect(t.x - 0.5, t.y, t.w + 1, t.h + 2, R_TORSO);
    ctx.fill();
    ctx.stroke();
    nape(ctx, t, "#dcd6ca", 0.46);
    // A half belt across the small of the back, and the long vent below it.
    patch(ctx, -5, t.y + t.h * 0.58, 10, 2, "#dcd6ca", 1);
    rect(ctx, -0.6, t.y + t.h * 0.58 + 2, 1.2, t.h * 0.42, grey);
  },
  cheongsam(ctx, t) {
    body(ctx, t, t.colour);
    rect(ctx, t.x + 1.5, t.y + t.h - 2.4, t.w - 3, 1.4, GOLD);
    for (const [px, py] of [
      [-0.22, 0.5],
      [0.2, 0.66],
      [-0.06, 0.82],
    ] as const) {
      dot(ctx, px * t.w, t.y + t.h * py, 1.7, t.light);
      dot(ctx, px * t.w, t.y + t.h * py, 0.7, GOLD);
    }
    nape(ctx, t, t.dark, 0.4);
    rect(ctx, -t.w * 0.2 + 1, t.y + 2.2, t.w * 0.4 - 2, 1, GOLD);
  },
  koko(ctx, t) {
    body(ctx, t, t.colour);
    nape(ctx, t, t.light, 0.38);
    // Embroidery along the yoke seam.
    const stitch = lighten(t.colour, 0.55);
    for (let i = 0; i < 6; i++) dot(ctx, t.x + 3 + i * ((t.w - 6) / 5), t.y + t.h * 0.36, 1, stitch);
  },
  kebaya(ctx, t) {
    const lace = lighten(t.colour, 0.7);
    body(ctx, t, t.colour);
    for (let i = 0; i < 5; i++) dot(ctx, t.x + 2.4 + i * ((t.w - 4.8) / 4), t.y + t.h - 0.6, 1.4, lace);
    nape(ctx, t, lace, 0.38);
  },
  blouse(ctx, t) {
    body(ctx, t, t.colour);
    // The Peter Pan collar's back, a cream band, and the gathered waist.
    nape(ctx, t, CREAM, 0.5);
    patch(ctx, t.x + 0.8, t.y + t.h * 0.72, t.w - 1.6, 2.2, celShade(t.colour, 0.26), 1);
  },
  cardigan(ctx, t) {
    body(ctx, t, t.colour);
    hem(ctx, t, t.dark, 2.6);
    nape(ctx, t, t.dark, 0.36);
  },
  flannel(ctx, t) {
    body(ctx, t, t.colour);
    clipped(ctx, t, () => {
      ctx.fillStyle = alpha(t.dark, 0.45);
      for (let x = t.x + 1.5; x < t.x + t.w; x += 6) ctx.fillRect(x, t.y, 3, t.h);
      for (let y = t.y + 1.5; y < t.y + t.h; y += 6) ctx.fillRect(t.x, y, t.w, 3);
    });
    nape(ctx, t, t.dark, 0.44);
  },
  stripes(ctx, t) {
    body(ctx, t, CREAM);
    clipped(ctx, t, () => {
      ctx.fillStyle = t.colour;
      for (let y = t.y + 1.4; y < t.y + t.h; y += 4.4) ctx.fillRect(t.x, y, t.w, 2.4);
    });
  },
  jersey(ctx, t) {
    body(ctx, t, t.colour);
    rect(ctx, t.x + 0.6, t.y + 3, 2.4, t.h - 4, CREAM);
    rect(ctx, t.x + t.w - 3, t.y + 3, 2.4, t.h - 4, CREAM);
    nape(ctx, t, CREAM, 0.34);
    // The number, big, on the back.
    ctx.fillStyle = CREAM;
    ctx.font = "800 9px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("10", 0, t.y + t.h * 0.6);
  },
  denim(ctx, t) {
    const blue = "#4a6fa5";
    const deep = "#3a5784";
    body(ctx, t, blue);
    // The pointed yoke and copper-stitched waistband of a jean jacket.
    poly(
      ctx,
      deep,
      t.x + 0.8,
      t.y + 3.6,
      0,
      t.y + t.h * 0.46,
      t.x + t.w - 0.8,
      t.y + 3.6,
      t.x + t.w - 0.8,
      t.y + 2.4,
      t.x + 0.8,
      t.y + 2.4,
    );
    poly(
      ctx,
      blue,
      t.x + 0.8,
      t.y + 2.2,
      0,
      t.y + t.h * 0.38,
      t.x + t.w - 0.8,
      t.y + 2.2,
      t.x + t.w - 0.8,
      t.y,
      t.x + 0.8,
      t.y,
    );
    patch(ctx, t.x + 0.6, t.y + t.h - 2.6, t.w - 1.2, 2.2, deep, 1);
    nape(ctx, t, deep, 0.4);
  },
  puffer(ctx, t) {
    const rows = 4;
    const h = (t.h + 2) / rows;
    for (let i = rows - 1; i >= 0; i--) {
      const y = t.y - 1 + i * h;
      ctx.fillStyle = t.colour;
      ctx.beginPath();
      ctx.roundRect(t.x - 1, y, t.w + 2, h + 0.8, h * 0.5);
      ctx.fill();
      ctx.fillStyle = celShade(t.colour, 0.26);
      ctx.beginPath();
      ctx.roundRect(t.x - 1, y + h * 0.58, t.w + 2, h * 0.42 + 0.8, [0, 0, h * 0.5, h * 0.5]);
      ctx.fill();
    }
  },
  apron(ctx, t) {
    body(ctx, t, CREAM);
    // The apron strings cross the back and tie in a bow at the waist.
    ctx.strokeStyle = t.colour;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-t.w * 0.26, t.y);
    ctx.lineTo(t.w * 0.06, t.y + t.h * 0.62);
    ctx.moveTo(t.w * 0.26, t.y);
    ctx.lineTo(-t.w * 0.06, t.y + t.h * 0.62);
    ctx.stroke();
    patch(ctx, t.x + 0.4, t.y + t.h * 0.6, t.w - 0.8, 2, t.colour, 1);
    bow(ctx, t.y + t.h * 0.6 + 1, 1.6, t.colour);
    // The skirt of the apron shows at the sides.
    for (const side of SIDES)
      patch(ctx, side < 0 ? t.x - 0.4 : t.x + t.w - 3, t.y + t.h * 0.64, 3.4, t.h * 0.36 + 2, t.colour, 1);
  },
  raincoat(ctx, t) {
    ctx.fillStyle = t.colour;
    ctx.strokeStyle = t.line;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.roundRect(t.x - 0.8, t.y, t.w + 1.6, t.h + 3, R_TORSO);
    ctx.fill();
    ctx.stroke();
    hood(ctx, t, shade(t.colour, -0.08));
    vent(ctx, t, t.dark, 0.3);
  },
  // Looks pack (p243).
  tracksuit(ctx, t) {
    body(ctx, t, t.colour);
    for (const s of SIDES) patch(ctx, s * (t.w / 2 - 2) - 1.2, t.y + 2, 2.4, t.h - 3, CREAM, 1.2);
    nape(ctx, t, CREAM, 0.36);
    hem(ctx, t, t.dark, 2.2);
  },
  hawaiian(ctx, t) {
    body(ctx, t, t.colour);
    const petal = lighten(t.colour, 0.75);
    for (const [fx, fy] of [
      [-5.5, 4.5],
      [5, 6],
      [-1, 10],
      [7, 11.5],
      [-7.5, 11],
    ] as const) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        dot(ctx, fx + Math.cos(a) * 1.8, t.y + fy + Math.sin(a) * 1.8, 1.45, petal);
      }
      dot(ctx, fx, t.y + fy, 1.2, "#f2b705");
    }
    nape(ctx, t, t.dark, 0.4);
  },
  sailor(ctx, t) {
    const navy = "#1e3a8a";
    body(ctx, t, CREAM);
    // The big square collar flap over the shoulders, edged with a cream stripe.
    patch(ctx, -t.w * 0.38, t.y - 0.5, t.w * 0.76, t.h * 0.56, navy, 1.2);
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 1;
    ctx.strokeRect(-t.w * 0.38 + 1.4, t.y, t.w * 0.76 - 2.8, t.h * 0.56 - 1.9);
    patch(ctx, t.x + 0.8, t.y + t.h - 2.4, t.w - 1.6, 2, navy, 1);
  },
  hivis(ctx, t) {
    body(ctx, t, t.colour);
    const lime = "#c6f135";
    // The back of a safety vest: two braces, two reflective bands.
    for (const s of SIDES) rect(ctx, s * 4.2 - 1.6, t.y, 3.2, t.h, lime);
    for (const y of [t.h * 0.5, t.h * 0.76]) rect(ctx, t.x + 0.8, t.y + y, t.w - 1.6, 2.2, "#dfe4ea");
  },
  coverall(ctx, t) {
    body(ctx, t, t.colour);
    nape(ctx, t, t.dark, 0.42);
    rect(ctx, t.x + 0.8, t.y + t.h * 0.4, t.w - 1.6, 2, "#dfe4ea");
    patch(ctx, t.x + 0.5, t.y + t.h * 0.66, t.w - 1, 2.8, t.dark, 1);
  },
  biker(ctx, t) {
    const leather = "#25222b";
    body(ctx, t, leather);
    // A round club patch on the back in the outfit colour.
    dot(ctx, 0, t.y + t.h * 0.46, 4.4, t.colour);
    dot(ctx, 0, t.y + t.h * 0.46, 2.4, leather);
    dot(ctx, 0, t.y + t.h * 0.46, 1.2, "#c9ced6");
    patch(ctx, t.x + 0.6, t.y + t.h - 2.8, t.w - 1.2, 2.2, "#15131a", 1);
    nape(ctx, t, "#3b3745", 0.44);
  },
  kimono(ctx, t) {
    body(ctx, t, t.colour, 0.8);
    nape(ctx, t, lighten(t.colour, 0.72), 0.4);
    rect(ctx, t.x - 0.6, t.y + t.h * 0.58, t.w + 1.2, 3.8, "#b3202d");
    rect(ctx, t.x - 0.6, t.y + t.h * 0.58 + 1.3, t.w + 1.2, 1.2, GOLD);
    // The obi's drum knot: a box on the small of the back.
    patch(ctx, -4.6, t.y + t.h * 0.44, 9.2, 6, "#b3202d", 1.4);
    rect(ctx, -4.6, t.y + t.h * 0.44 + 2.4, 9.2, 1.2, GOLD);
    for (const [px, py] of [
      [-6.5, 4],
      [6.8, 3.4],
    ] as const) {
      dot(ctx, px, t.y + py, 1.4, CREAM);
      dot(ctx, px, t.y + py, 0.6, "#e879a8");
    }
  },
  tuxedo(ctx, t) {
    body(ctx, t, "#17151d");
    nape(ctx, t, "#3a3646", 0.44);
    vent(ctx, t, "#3a3646", 0.5);
  },
  spacesuit(ctx, t) {
    body(ctx, t, "#eef1f5", 1);
    rect(ctx, t.x - 1, t.y + t.h * 0.7, t.w + 2, 2, t.colour);
    // The life-support pack: a big grey box with two dials.
    patch(ctx, -6.4, t.y + 0.5, 12.8, t.h * 0.66, "#aab2bd", 2);
    patch(ctx, -4.8, t.y + 2.6, 9.6, 2.4, "#8a93a0", 1);
    dot(ctx, -2.4, t.y + t.h * 0.5, 1.2, "#e23b3b");
    dot(ctx, 2.4, t.y + t.h * 0.5, 1.2, "#2a5fb4");
    patch(ctx, t.x - 1, t.y + t.h - 1.4, t.w + 2, 2.4, "#aab2bd", 1.2);
  },
  armor(ctx, t) {
    const steel = "#9aa6b6";
    body(ctx, t, steel);
    // The backplate a step lighter, the faulds a step darker, the pauldrons over the shoulders.
    patch(ctx, -7, t.y + 1, 14, t.h * 0.7, "#b4bfcd", 3);
    rect(ctx, -0.6, t.y + 2, 1.2, t.h * 0.6, "#8a95a5");
    patch(ctx, t.x + 1, t.y + t.h - 3.4, t.w - 2, 2.2, celShade(steel, 0.24), 1.1);
    for (const s of SIDES) {
      ctx.fillStyle = "#cdd4de";
      ctx.beginPath();
      ctx.ellipse(s * (t.w / 2 - 0.5), t.y + 3, 4.6, 3.6, -s * 0.45, 0, TAU);
      ctx.fill();
    }
  },
};
