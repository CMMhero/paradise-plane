import {
  AVATAR_RADIUS,
  type LobbyAura,
  type LobbyAvatar,
  type LobbyBeard,
  type LobbyBrows,
  type LobbyCheeks,
  type LobbyExtra,
  type LobbyEyes,
  type LobbyFacing,
  type LobbyGlasses,
  type LobbyHair,
  type LobbyHat,
  type LobbyMouth,
  type LobbyNose,
  type LobbyOutfit,
  type LobbyPants,
  type LobbyPet,
  type LobbyShoes,
  WALK_SPEED,
} from "@plaza/contracts";
import { damp } from "./interp";
import { canvasFont } from "./lobby-font";
import type { PhotoCache } from "./photo-cache";

/**
 * One character, drawn around its feet at (0, 0) in lobby units: aura, pet, legs, outfit, head,
 * hair, face, glasses, hat and the rest. The room canvas and the customiser preview both draw with
 * it, so what you pick is exactly what the room shows. Each part is a table entry, not a branch in
 * the body, so adding a hat is adding a row.
 *
 * It runs per person per frame, so nothing here allocates more than a few colour strings: point
 * lists are module constants and every loop has a fixed length. Shading is flat translucent fills
 * and the contact shadow a sprite painted once: gradient fills per person cost a weak CPU too much.
 *
 * The figure is alive (see "Life" near the end): it squashes and stretches as it walks, leans into
 * where it is going, breathes while standing or sitting and blinks now and then. All of it is a
 * pure function of the clock and a per-person `seed`, so peers never move in lockstep and every
 * screen shows the same person the same way. Reduced motion keeps only the blink.
 */

const R = AVATAR_RADIUS;
export const HEAD_R = R * 0.72;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;

export type Figure = {
  avatar: LobbyAvatar;
  initials: string;
  /** The checked profile photo, for the `photo` face. */
  photo: string | null;
  facing: LobbyFacing;
  seated: boolean;
  walking: boolean;
  now: number;
  reducedMotion: boolean;
  font: string;
  photos: PhotoCache;
  /** Per-person phase for the stride, breath and blinks (`figureSeed`); 0 when omitted. */
  seed?: number;
  /** Lean in radians, into the walking direction (`leanFor`); 0 when omitted. */
  lean?: number;
};

type Ctx = CanvasRenderingContext2D;

/** `hex` moved `amount` (-1 to 1) toward white or black, as hex so it can be shaded again. */
export function shade(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + amount * 255)));
  return `#${((f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, "0")}`;
}

/** `hex` moved `amount` of the way to white, as hex so it can be shaded again. */
function lighten(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.round(c + (255 - c) * amount);
  return `#${((f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, "0")}`;
}

/** Perceived lightness of a hex colour, 0 to 1. */
function lum(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}

/** A rounded rectangle: sleeves read soft rather than boxy. */
function pill(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function dot(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

/** Where the head sits over the feet; walking bobs it. */
export function headY(seated: boolean, bob: number) {
  return seated ? -R * 0.55 : -R * 0.9 - bob;
}

function headPath(ctx: Ctx, shape: LobbyAvatar["shape"], r: number) {
  ctx.beginPath();
  if (shape === "blob") ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.6);
  else ctx.arc(0, 0, r, 0, TAU);
}

function ears(ctx: Ctx, shape: LobbyAvatar["shape"], r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  if (shape === "cat") {
    for (const side of SIDES) {
      ctx.moveTo(side * r * 0.95, -r * 0.2);
      ctx.lineTo(side * r * 0.75, -r * 1.35);
      ctx.lineTo(side * r * 0.2, -r * 0.85);
    }
  } else if (shape === "bear") {
    for (const side of SIDES) {
      ctx.moveTo(side * r * 0.72 + r * 0.38, -r * 0.78);
      ctx.arc(side * r * 0.72, -r * 0.78, r * 0.38, 0, TAU);
    }
  } else if (shape === "bunny") {
    for (const side of SIDES) {
      ctx.moveTo(side * r * 0.42 + r * 0.24, -r * 1.3);
      ctx.ellipse(side * r * 0.42, -r * 1.3, r * 0.24, r * 0.62, side * 0.15, 0, TAU);
    }
  } else {
    return;
  }
  ctx.fill();
}

// ---------------------------------------------------------------------------------------------
// Outfits

/** The torso box every outfit draws into. `skin` is set only when the look has a skin tone. */
type Torso = {
  x: number;
  y: number;
  w: number;
  h: number;
  colour: string;
  dark: string;
  light: string;
  /** Hands and wrists; null keeps the original handless sleeves. */
  skin: string | null;
  /** Bare arms and legs: the skin tone, or the body colour without one. */
  bare: string;
};

const CREAM = "#f4f1ea";
const GOLD = "#e0a526";

/** Thin, soft outline for the body and head: enough to read against the floor, not a cartoon rim. */
const OUTLINE = 1.15;

function torso(ctx: Ctx, t: Torso, fill: string) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = t.dark;
  ctx.lineWidth = OUTLINE;
  ctx.beginPath();
  ctx.roundRect(t.x, t.y, t.w, t.h, R * 0.3);
  ctx.fill();
  ctx.stroke();
  shadeBody(ctx, t);
}

const HEM_SHADE = "rgba(20,10,30,0.11)";

/**
 * Light from above: the lower part of the torso a shade deeper, following its rounded hem. Flat
 * fills on purpose: a gradient per body costs a weak CPU far more than it adds at this size.
 */
function shadeBody(ctx: Ctx, t: Torso) {
  const top = t.y + t.h * 0.58;
  ctx.fillStyle = HEM_SHADE;
  ctx.beginPath();
  ctx.roundRect(t.x + 0.6, top, t.w - 1.2, t.y + t.h - top - 0.6, [0, 0, R * 0.27, R * 0.27]);
  ctx.fill();
}

/** A soft fold down the far side of the torso, so the box reads as a body. */
function fold(ctx: Ctx, t: Torso, colour = t.dark) {
  ctx.globalAlpha = 0.35;
  rect(ctx, t.x + t.w - 4, t.y + 3, 2, t.h - 5, colour);
  ctx.globalAlpha = 1;
}

/**
 * Both sleeves, `length` of the torso height long. With a skin tone the bare forearm and a hand
 * show below the sleeve, ending where a long sleeve ends.
 */
function sleeves(ctx: Ctx, t: Torso, length: number, fill: string, cuff?: string) {
  const top = t.y + 2;
  const end = top + t.h * length;
  const wrist = top + t.h * 0.75;
  for (const side of SIDES) {
    const x = side < 0 ? t.x - 3 : t.x + t.w - 1;
    pill(ctx, x, top, 4, t.h * length, 1.8, fill);
    if (cuff) rect(ctx, x, end - 1.3, 4, 1.3, cuff);
    if (t.skin) rect(ctx, x + 0.25, Math.min(end, wrist), 3.5, Math.max(0, wrist - end) + 2.2, t.skin);
  }
}

const OUTFITS: Record<LobbyOutfit, (ctx: Ctx, t: Torso) => void> = {
  tee(ctx, t) {
    torso(ctx, t, t.colour);
    fold(ctx, t);
    sleeves(ctx, t, 0.45, t.colour);
  },
  hoodie(ctx, t) {
    torso(ctx, t, t.colour);
    sleeves(ctx, t, 0.75, t.colour);
    rect(ctx, t.x + t.w * 0.25, t.y + t.h * 0.55, t.w * 0.5, t.h * 0.3, t.dark);
    rect(ctx, t.x + t.w * 0.38, t.y + 1, 1.5, t.h * 0.35, CREAM);
    rect(ctx, t.x + t.w * 0.6, t.y + 1, 1.5, t.h * 0.35, CREAM);
  },
  shirt(ctx, t) {
    torso(ctx, t, t.colour);
    fold(ctx, t);
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.moveTo(t.x + t.w * 0.28, t.y);
    ctx.lineTo(t.x + t.w * 0.5, t.y + t.h * 0.3);
    ctx.lineTo(t.x + t.w * 0.72, t.y);
    ctx.fill();
    for (let i = 0; i < 2; i++) rect(ctx, t.x + t.w * 0.5 - 0.8, t.y + t.h * (0.45 + i * 0.25), 1.6, 1.6, t.dark);
  },
  suit(ctx, t) {
    torso(ctx, t, t.colour);
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.moveTo(t.x + t.w * 0.3, t.y);
    ctx.lineTo(t.x + t.w * 0.5, t.y + t.h * 0.7);
    ctx.lineTo(t.x + t.w * 0.7, t.y);
    ctx.fill();
    rect(ctx, t.x + t.w * 0.5 - 1.5, t.y + 1, 3, t.h * 0.55, "#b3202d");
    rect(ctx, t.x + 1, t.y + t.h * 0.2, 2, t.h * 0.5, t.dark);
    rect(ctx, t.x + t.w - 3, t.y + t.h * 0.2, 2, t.h * 0.5, t.dark);
  },
  dress(ctx, t) {
    ctx.fillStyle = t.colour;
    ctx.strokeStyle = t.dark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(t.x + 2, t.y);
    ctx.lineTo(t.x + t.w - 2, t.y);
    ctx.lineTo(t.x + t.w + 4, t.y + t.h + 3);
    ctx.lineTo(t.x - 4, t.y + t.h + 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    rect(ctx, t.x, t.y + t.h * 0.35, t.w, 2, t.light);
  },
  overalls(ctx, t) {
    torso(ctx, t, CREAM);
    rect(ctx, t.x + 1, t.y + t.h * 0.35, t.w - 2, t.h * 0.65, t.colour);
    rect(ctx, t.x + t.w * 0.25, t.y + t.h * 0.15, t.w * 0.5, t.h * 0.3, t.colour);
    rect(ctx, t.x + t.w * 0.2, t.y, 2, t.h * 0.3, t.colour);
    rect(ctx, t.x + t.w * 0.8 - 2, t.y, 2, t.h * 0.3, t.colour);
    rect(ctx, t.x + t.w * 0.3, t.y + t.h * 0.22, 2, 2, "#f2d06b");
    rect(ctx, t.x + t.w * 0.7 - 2, t.y + t.h * 0.22, 2, 2, "#f2d06b");
  },
  jacket(ctx, t) {
    torso(ctx, t, CREAM);
    rect(ctx, t.x, t.y, t.w * 0.38, t.h, t.colour);
    rect(ctx, t.x + t.w * 0.62, t.y, t.w * 0.38, t.h, t.colour);
    sleeves(ctx, t, 0.75, t.colour);
    rect(ctx, t.x + t.w * 0.38 - 1, t.y, 1.2, t.h, t.light);
  },
  polo(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, t.colour);
    fold(ctx, t);
    sleeves(ctx, t, 0.42, t.colour, t.dark);
    rect(ctx, cx - 0.7, t.y + 1, 1.4, t.h * 0.4, t.dark);
    rect(ctx, cx - 0.5, t.y + t.h * 0.18, 1, 1, CREAM);
    rect(ctx, cx - 0.5, t.y + t.h * 0.33, 1, 1, CREAM);
    ctx.fillStyle = t.light;
    ctx.beginPath();
    ctx.moveTo(cx - 0.8, t.y - 0.5);
    ctx.lineTo(cx - 5.5, t.y - 0.5);
    ctx.lineTo(cx - 3, t.y + 3.2);
    ctx.closePath();
    ctx.moveTo(cx + 0.8, t.y - 0.5);
    ctx.lineTo(cx + 5.5, t.y - 0.5);
    ctx.lineTo(cx + 3, t.y + 3.2);
    ctx.closePath();
    ctx.fill();
  },
  sweater(ctx, t) {
    torso(ctx, t, t.colour);
    fold(ctx, t);
    sleeves(ctx, t, 0.75, t.colour, t.dark);
    rect(ctx, t.x + 1.5, t.y + t.h - 2.6, t.w - 3, 1.6, t.dark);
    rect(ctx, t.x + t.w * 0.32, t.y - 0.5, t.w * 0.36, 1.8, t.dark);
    // A knitted zigzag across the chest.
    const y = t.y + t.h * 0.42;
    const step = (t.w - 4) / 6;
    ctx.strokeStyle = t.light;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(t.x + 2, y);
    for (let i = 1; i <= 6; i++) ctx.lineTo(t.x + 2 + i * step, i % 2 ? y - 1.6 : y + 0.4);
    ctx.stroke();
  },
  batik(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, t.colour);
    sleeves(ctx, t, 0.45, t.colour, t.dark);
    // Kawung: four petals round a dark centre, in a staggered grid.
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3; col++) {
        const mx = t.x + t.w * (0.2 + col * 0.3) + (row ? t.w * 0.08 : -t.w * 0.04);
        const my = t.y + t.h * (0.32 + row * 0.36);
        rect(ctx, mx - 0.8, my - 2.2, 1.6, 1.6, t.light);
        rect(ctx, mx - 0.8, my + 0.6, 1.6, 1.6, t.light);
        rect(ctx, mx - 2.2, my - 0.8, 1.6, 1.6, t.light);
        rect(ctx, mx + 0.6, my - 0.8, 1.6, 1.6, t.light);
        rect(ctx, mx - 0.5, my - 0.5, 1, 1, t.dark);
      }
    }
    rect(ctx, cx - 0.5, t.y + 1, 1, t.h - 2, t.dark);
    ctx.fillStyle = t.dark;
    ctx.beginPath();
    ctx.moveTo(cx - 0.5, t.y - 0.5);
    ctx.lineTo(cx - 4.5, t.y - 0.5);
    ctx.lineTo(cx - 1.5, t.y + 2.8);
    ctx.closePath();
    ctx.moveTo(cx + 0.5, t.y - 0.5);
    ctx.lineTo(cx + 4.5, t.y - 0.5);
    ctx.lineTo(cx + 1.5, t.y + 2.8);
    ctx.closePath();
    ctx.fill();
  },
  vest(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, CREAM);
    sleeves(ctx, t, 0.75, CREAM, "#d9d3c7");
    ctx.fillStyle = t.colour;
    ctx.beginPath();
    for (const side of SIDES) {
      const edge = side < 0 ? t.x + 0.75 : t.x + t.w - 0.75;
      ctx.moveTo(edge, t.y + 1);
      ctx.lineTo(cx - side * 3.5, t.y + 0.5);
      ctx.lineTo(cx + side * 0.2, t.y + t.h * 0.55);
      ctx.lineTo(cx + side * 0.2, t.y + t.h + 1);
      ctx.lineTo(edge, t.y + t.h - 0.75);
    }
    ctx.fill();
    rect(ctx, cx - 3, t.y + t.h * 0.62, 1.4, 1.4, t.dark);
    rect(ctx, cx - 3, t.y + t.h * 0.82, 1.4, 1.4, t.dark);
    rect(ctx, t.x + t.w * 0.68, t.y + t.h * 0.55, 3.5, 1, t.dark);
  },
  labcoat(ctx, t) {
    const cx = t.x + t.w / 2;
    const grey = "#c9c4b8";
    ctx.fillStyle = "#fbfaf6";
    ctx.strokeStyle = grey;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(t.x - 0.5, t.y, t.w + 1, t.h + 2, R * 0.25);
    ctx.fill();
    ctx.stroke();
    sleeves(ctx, t, 0.75, "#fbfaf6", grey);
    ctx.fillStyle = t.colour;
    ctx.beginPath();
    ctx.moveTo(cx - 3.8, t.y);
    ctx.lineTo(cx, t.y + t.h * 0.45);
    ctx.lineTo(cx + 3.8, t.y);
    ctx.fill();
    ctx.strokeStyle = grey;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 5.5, t.y);
    ctx.lineTo(cx, t.y + t.h * 0.5);
    ctx.lineTo(cx + 5.5, t.y);
    ctx.moveTo(cx, t.y + t.h * 0.5);
    ctx.lineTo(cx, t.y + t.h + 1.5);
    ctx.stroke();
    rect(ctx, t.x + t.w * 0.64, t.y + t.h * 0.5, 4.5, 3, grey);
    rect(ctx, t.x + t.w * 0.64 + 1, t.y + t.h * 0.5 - 1.8, 1.2, 2.4, "#3c64b1");
  },
  tank(ctx, t) {
    const cx = t.x + t.w / 2;
    sleeves(ctx, t, 0.75, t.bare);
    ctx.fillStyle = t.colour;
    ctx.strokeStyle = t.dark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(t.x + 1.5, t.y, t.w - 3, t.h, R * 0.25);
    ctx.fill();
    ctx.stroke();
    fold(ctx, t);
    ctx.fillStyle = t.bare;
    ctx.beginPath();
    ctx.arc(cx, t.y - 0.5, t.w * 0.2, 0, Math.PI);
    ctx.fill();
    rect(ctx, t.x + 1.5, t.y + t.h * 0.45, t.w - 3, 1, t.light);
  },
  // Seasonal outfits (Imlek, Lebaran, Hari Kartini).
  cheongsam(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, t.colour);
    fold(ctx, t);
    sleeves(ctx, t, 0.45, t.colour, GOLD);
    rect(ctx, t.x + 1.5, t.y + t.h - 2.2, t.w - 3, 1, GOLD);
    // The opening runs from the collar across to the far armpit, closed with frog knots.
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(cx, t.y + 1.5);
    ctx.quadraticCurveTo(cx + t.w * 0.16, t.y + t.h * 0.2, t.x + t.w - 1.5, t.y + t.h * 0.36);
    ctx.stroke();
    rect(ctx, cx + t.w * 0.08, t.y + t.h * 0.12, 2.4, 1.1, GOLD);
    rect(ctx, cx + t.w * 0.26, t.y + t.h * 0.24, 2.4, 1.1, GOLD);
    // Plum blossoms low on the near side.
    for (const [px, py] of [
      [0.26, 0.58],
      [0.4, 0.74],
      [0.18, 0.8],
    ] as const) {
      dot(ctx, t.x + t.w * px, t.y + t.h * py, 1.2, t.light);
      dot(ctx, t.x + t.w * px, t.y + t.h * py, 0.45, GOLD);
    }
    // Mandarin collar.
    rect(ctx, cx - t.w * 0.2, t.y - 1.4, t.w * 0.4, 2.6, t.dark);
    rect(ctx, cx - t.w * 0.2, t.y - 1.4, t.w * 0.4, 0.7, GOLD);
  },
  koko(ctx, t) {
    const cx = t.x + t.w / 2;
    const stitch = lum(t.colour) > 0.6 ? shade(t.colour, -0.35) : CREAM;
    torso(ctx, t, t.colour);
    fold(ctx, t);
    sleeves(ctx, t, 0.75, t.colour, t.dark);
    // Embroidery either side of the placket, and along the band collar.
    rect(ctx, cx - 0.5, t.y + 1, 1, t.h * 0.55, t.dark);
    for (let i = 0; i < 4; i++) {
      const y = t.y + 2.4 + i * 2.2;
      dot(ctx, cx - 2.4, y, 0.65, stitch);
      dot(ctx, cx + 2.4, y, 0.65, stitch);
    }
    rect(ctx, cx - t.w * 0.18, t.y - 1, t.w * 0.36, 2, t.light);
    rect(ctx, cx - t.w * 0.18, t.y + 0.6, t.w * 0.36, 0.6, stitch);
    dot(ctx, cx, t.y + t.h * 0.22, 0.6, CREAM);
    dot(ctx, cx, t.y + t.h * 0.4, 0.6, CREAM);
  },
  kebaya(ctx, t) {
    const cx = t.x + t.w / 2;
    const lace = lighten(t.colour, 0.7);
    sleeves(ctx, t, 0.75, t.colour, lace);
    // The front panels hang to a soft point below the hem.
    ctx.fillStyle = t.colour;
    ctx.beginPath();
    ctx.moveTo(cx - t.w * 0.36, t.y + t.h - 1);
    ctx.lineTo(cx, t.y + t.h + 2.6);
    ctx.lineTo(cx + t.w * 0.36, t.y + t.h - 1);
    ctx.fill();
    torso(ctx, t, t.colour);
    fold(ctx, t);
    // Kutu baru: a contrasting panel down the middle, pinned with brooches.
    const pw = t.w * 0.28;
    rect(ctx, cx - pw / 2, t.y + 0.75, pw, t.h - 1.5, lace);
    for (let i = 0; i < 3; i++) {
      dot(ctx, cx, t.y + t.h * (0.22 + i * 0.26), 1.05, GOLD);
      dot(ctx, cx, t.y + t.h * (0.22 + i * 0.26), 0.45, "#c8102e");
    }
    // A lace trim along the hem.
    for (let i = 0; i < 6; i++) dot(ctx, t.x + 2 + i * ((t.w - 4) / 5), t.y + t.h - 0.6, 0.8, lace);
  },
};

// ---------------------------------------------------------------------------------------------
// Legs: pants and shoes

/** Top of each leg, tucked under the torso's hem so a walking step never opens a gap. */
const LEG_TOP = R * 0.19;
/** Hip to ankle. */
const LEG_H = R * 0.61;
const LEG_W = R * 0.38;
/** How far a standing leg runs up under the torso: pants details start below it. */
const TUCK = 2;
/** The shoe's sole sits this far below the ankle. */
const SOLE_DROP = 2.2;
/** A standing torso's height: short enough to leave a clear stretch of pants below the hem. */
const TORSO_H = R * 0.55;
/** Where a seated person's shoes rest. */
const SEATED_GROUND = R;

type Leg = {
  x: number;
  /** Top of this leg, after the walking swing. */
  y: number;
  h: number;
  /** How much of the top is hidden under the torso (none on a seated shin). */
  tuck: number;
  /** -1 for the left leg, 1 for the right. */
  side: number;
  colour: string;
  dark: string;
  light: string;
  /** The outline, so the leg reads against the floor and the outfit. */
  line: string;
  bare: string;
};

/** A plain leg in `fill`, outlined, with its inner edge shaded so two legs never read as one block. */
function legBase(ctx: Ctx, l: Leg, fill: string, line: string) {
  rect(ctx, l.x, l.y, LEG_W, l.h, fill);
  ctx.globalAlpha = 0.25;
  rect(ctx, l.side < 0 ? l.x + LEG_W - 1.4 : l.x, l.y, 1.4, l.h, "#000");
  ctx.globalAlpha = 1;
  ctx.strokeStyle = line;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(l.x, l.y, LEG_W, l.h);
}

const bareLeg = (ctx: Ctx, l: Leg) => legBase(ctx, l, l.bare, shade(l.bare, -0.32));
/** Left edge of a seam down the outside of the leg. */
const outerX = (l: Leg, w: number) => (l.side < 0 ? l.x + 0.9 : l.x + LEG_W - 0.9 - w);

/** Long pants fill the leg; short ones stop above the knee and show bare leg. */
const PANTS: Record<Exclude<LobbyPants, "none">, { colour: string; leg: (ctx: Ctx, l: Leg) => void }> = {
  jeans: {
    colour: "#3b5b8c",
    leg(ctx, l) {
      const top = l.y + l.tuck;
      const end = l.y + l.h;
      legBase(ctx, l, l.colour, l.line);
      rect(ctx, outerX(l, 0.7), top, 0.7, end - top - 2, l.light);
      // A rolled cuff.
      rect(ctx, l.x - 0.3, end - 2, LEG_W + 0.6, 2, l.light);
      rect(ctx, l.x - 0.3, end - 2, LEG_W + 0.6, 0.6, l.dark);
    },
  },
  trousers: {
    colour: "#374151",
    leg(ctx, l) {
      const top = l.y + l.tuck;
      const end = l.y + l.h;
      legBase(ctx, l, l.colour, l.line);
      rect(ctx, l.x + LEG_W / 2 - 0.3, top, 0.6, end - top - 1.3, l.light);
      rect(ctx, l.x - 0.4, end - 1.3, LEG_W + 0.8, 1.3, l.dark);
    },
  },
  shorts: {
    colour: "#c9a86a",
    leg(ctx, l) {
      bareLeg(ctx, l);
      const len = l.tuck + Math.min(4.2, l.h * 0.45);
      rect(ctx, l.x - 0.6, l.y, LEG_W + 1.2, len, l.colour);
      ctx.strokeStyle = l.line;
      ctx.lineWidth = 0.8;
      ctx.strokeRect(l.x - 0.6, l.y, LEG_W + 1.2, len);
      rect(ctx, l.x - 0.6, l.y + len - 1.1, LEG_W + 1.2, 1.1, l.dark);
    },
  },
  skirt: {
    colour: "#2a3550",
    leg: bareLeg,
  },
  joggers: {
    colour: "#6b7280",
    leg(ctx, l) {
      const top = l.y + l.tuck;
      const end = l.y + l.h;
      legBase(ctx, l, l.colour, l.line);
      ctx.globalAlpha = 0.85;
      rect(ctx, outerX(l, 0.9), top, 0.9, end - top - 2.4, CREAM);
      ctx.globalAlpha = 1;
      // The elastic cuff gathers in at the ankle.
      rect(ctx, l.x + 0.6, end - 2.4, LEG_W - 1.2, 2.4, l.dark);
      rect(ctx, l.x + 0.6, end - 1.5, LEG_W - 1.2, 0.4, l.colour);
    },
  },
  cargo: {
    colour: "#5f6b3a",
    leg(ctx, l) {
      const top = l.y + l.tuck;
      const end = l.y + l.h;
      legBase(ctx, l, l.colour, l.line);
      const px = l.side < 0 ? l.x - 0.7 : l.x + LEG_W - 3;
      const py = top + 1;
      rect(ctx, px, py, 3.7, 3.4, l.dark);
      rect(ctx, px, py, 3.7, 1.1, l.light);
      if (py + 5 < end - 1) rect(ctx, l.x, py + 5, LEG_W, 0.5, l.dark);
    },
  },
};

type Foot = {
  /** Left edge and width of the shoe, already pushed toward the toe. */
  x: number;
  w: number;
  /** The ground line the sole stands on. */
  y: number;
  /** Which way the toe points: -1, 0 (front or back) or 1. */
  toe: number;
  /** Seen from behind: the heel, not the laces. */
  back: boolean;
  colour: string;
  dark: string;
  light: string;
  line: string;
  bare: string;
};

/** The shoe's upper, `h` tall and `lift` off the ground: rounded on top, rounder at the toe. */
function upper(ctx: Ctx, s: Foot, h: number, fill: string, line = s.line, lift = 0) {
  const round = h * 0.45;
  const toeRound = Math.min(h * 0.8, s.w * 0.45);
  ctx.fillStyle = fill;
  ctx.strokeStyle = line;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.roundRect(s.x, s.y - lift - h, s.w, h, [s.toe < 0 ? toeRound : round, s.toe > 0 ? toeRound : round, 0, 0]);
  ctx.fill();
  ctx.stroke();
  return s.y - lift - h;
}

function sole(ctx: Ctx, s: Foot, h: number, fill: string) {
  rect(ctx, s.x - 0.3, s.y - h, s.w + 0.6, h, fill);
  ctx.strokeStyle = s.line;
  ctx.lineWidth = 0.6;
  ctx.strokeRect(s.x - 0.3, s.y - h, s.w + 0.6, h);
}

/** A glint on the toe, or high on the heel seen from behind. */
function glint(ctx: Ctx, s: Foot, y: number) {
  if (s.back) return;
  const x = s.toe > 0 ? s.x + s.w - 2.6 : s.toe < 0 ? s.x + 1.2 : s.x + 1;
  rect(ctx, x, y, 1.4, 0.8, s.light);
}

/** The toe end of a side-on shoe, `w` long. */
const toeX = (s: Foot, w: number) => (s.toe > 0 ? s.x + s.w - w : s.x);
const heelX = (s: Foot, w: number) => (s.toe > 0 ? s.x : s.x + s.w - w);

const SHOES: Record<Exclude<LobbyShoes, "none">, { colour: string; draw: (ctx: Ctx, s: Foot) => void }> = {
  sneakers: {
    colour: "#e5533d",
    draw(ctx, s) {
      const top = upper(ctx, s, 3.8, s.colour);
      const cx = s.x + s.w / 2;
      if (s.back) rect(ctx, cx - 0.8, top - 0.4, 1.6, 1.8, CREAM);
      else if (s.toe === 0) for (let i = 0; i < 2; i++) rect(ctx, cx - 1.3, top + 0.7 + i * 1.1, 2.6, 0.55, CREAM);
      else {
        rect(ctx, toeX(s, 2.4), s.y - 2.4, 2.4, 1.2, CREAM);
        rect(ctx, s.x + s.w / 2 - 1.4, top + 1.3, 2.8, 0.7, s.light);
      }
      sole(ctx, s, 1.3, CREAM);
      glint(ctx, s, top + 0.6);
    },
  },
  boots: {
    colour: "#5b3a24",
    draw(ctx, s) {
      const top = upper(ctx, s, 5.8, s.colour);
      rect(ctx, s.x, top, s.w, 1.1, s.light);
      const cx = s.x + s.w / 2;
      if (s.back) rect(ctx, cx - 0.6, top - 0.6, 1.2, 1.6, s.dark);
      else if (s.toe === 0) for (let i = 0; i < 2; i++) rect(ctx, cx - 1.1, top + 1.8 + i * 1.2, 2.2, 0.5, s.light);
      else rect(ctx, heelX(s, 2), s.y - 2.8, 2, 1.4, s.dark);
      sole(ctx, s, 1.4, "#2a1d14");
      glint(ctx, s, s.y - 3);
    },
  },
  sandals: {
    colour: "#8a5a2b",
    draw(ctx, s) {
      const top = upper(ctx, s, 2.4, s.bare, shade(s.bare, -0.32), 1.1);
      rect(ctx, s.x + 0.5, top + 0.4, s.w - 1, 0.9, s.colour);
      if (s.toe === 0 && !s.back) rect(ctx, s.x + s.w / 2 - 0.45, top + 0.4, 0.9, 2, s.colour);
      else if (s.toe !== 0) rect(ctx, heelX(s, 1), top - 1.6, 1, 2.4, s.colour);
      sole(ctx, s, 1.2, s.dark);
    },
  },
  loafers: {
    colour: "#3b2416",
    draw(ctx, s) {
      const top = upper(ctx, s, 3.2, s.colour);
      if (!s.back) {
        const strap = s.toe === 0 ? s.x + 0.8 : toeX(s, s.w * 0.55) + (s.toe > 0 ? 0 : s.w * 0.1);
        rect(ctx, strap, top + 1, s.toe === 0 ? s.w - 1.6 : s.w * 0.45, 0.8, s.dark);
        rect(ctx, strap + (s.toe === 0 ? s.w / 2 - 1.3 : 0.8), top + 1.05, 0.9, 0.7, "#e9b824");
      }
      sole(ctx, s, 1, s.dark);
      glint(ctx, s, top + 0.5);
    },
  },
  heels: {
    colour: "#b3202d",
    draw(ctx, s) {
      if (s.toe === 0) {
        const top = upper(ctx, s, 2.8, s.colour, s.line, 1.4);
        rect(ctx, s.x + s.w / 2 - 0.7, s.y - 1.6, 1.4, 1.6, s.dark);
        rect(ctx, s.x + 0.4, s.y - 1.4 - 0.6, s.w - 0.8, 0.6, s.dark);
        glint(ctx, s, top + 0.5);
        return;
      }
      // Side on: the toe on the ground, the heel raised on a spike.
      const tx = s.toe > 0 ? s.x + s.w : s.x;
      const hx = s.toe > 0 ? s.x : s.x + s.w;
      ctx.fillStyle = s.colour;
      ctx.strokeStyle = s.line;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(tx, s.y);
      ctx.lineTo(tx - s.toe * 1, s.y - 2);
      ctx.lineTo(hx, s.y - 4.4);
      ctx.lineTo(hx, s.y - 2.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      rect(ctx, heelX(s, 1.3), s.y - 2.6, 1.3, 2.6, s.dark);
      rect(ctx, toeX(s, 2), s.y - 2.2, 1, 0.7, s.light);
    },
  },
};

type LegLook = { pants: LobbyPants; style: (typeof PANTS)[keyof typeof PANTS] | null; colour: string; bare: string };

function legLook(a: LobbyAvatar): LegLook {
  const dress = a.outfit === "dress";
  const pants = dress ? "none" : a.pants;
  const style = pants === "none" ? null : PANTS[pants];
  const bare = a.skin ?? a.color;
  const legacy = dress && a.skin ? a.skin : shade(dress ? a.color : (a.outfit_color ?? a.color), -0.35);
  return { pants, style, colour: style ? (a.pants_color ?? style.colour) : legacy, bare };
}

/** A leg in these colours; `dim` darkens the far leg when the figure is seen side on. */
function legIn(look: LegLook, colour: string, dim: number): Leg {
  const c = shade(colour, -dim);
  const bare = shade(look.bare, -dim);
  return {
    x: 0,
    y: 0,
    h: LEG_H,
    tuck: TUCK,
    side: 0,
    colour: c,
    dark: shade(c, -0.22),
    light: shade(c, 0.16),
    line: shade(c, -0.45),
    bare,
  };
}

function paintLeg(ctx: Ctx, look: LegLook, l: Leg, bareShin = false) {
  if (bareShin) bareLeg(ctx, l);
  else if (look.style) look.style.leg(ctx, l);
  else legBase(ctx, l, l.colour, l.line);
}

function drawShoe(
  ctx: Ctx,
  a: LobbyAvatar,
  look: LegLook,
  legX: number,
  ground: number,
  toe: number,
  back: boolean,
  dim: number,
) {
  if (a.shoes === "none") return;
  const shoe = SHOES[a.shoes];
  const sc = shade(a.shoes_color ?? shoe.colour, -dim);
  // Side on the shoe runs forward past the leg; from the front it is a little wider than the leg.
  const w = toe === 0 ? LEG_W + 1.4 : LEG_W + 3.6;
  const x = toe > 0 ? legX - 0.4 : toe < 0 ? legX + LEG_W + 0.4 - w : legX - 0.7;
  const dark = shade(sc, -0.25);
  shoe.draw(ctx, {
    x,
    w,
    y: ground,
    toe,
    back,
    colour: sc,
    dark,
    light: shade(sc, lum(sc) > 0.7 ? -0.12 : 0.32),
    line: shade(sc, -0.5),
    bare: shade(look.bare, -dim),
  });
}

/** The skirt over the hips, drawn last so it covers the tops of boots and the legs' seam. */
function skirt(ctx: Ctx, t: Torso, colour: string) {
  const bottom = t.y + t.h;
  const dark = shade(colour, -0.22);
  ctx.fillStyle = colour;
  ctx.strokeStyle = shade(colour, -0.45);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(t.x + 1.5, bottom - 3);
  ctx.lineTo(t.x + t.w - 1.5, bottom - 3);
  ctx.lineTo(t.x + t.w + 1.8, bottom + 4.8);
  ctx.lineTo(t.x - 1.8, bottom + 4.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  for (let i = 1; i < 4; i++) rect(ctx, t.x + (t.w * i) / 4 - 0.4, bottom - 1, 0.8, 5.4, dark);
}

/**
 * Standing legs. From the front they stand apart and lift in turn as the figure walks; side on
 * they overlap, the far one a shade darker, and swing forward and back.
 */
function drawLegs(ctx: Ctx, a: LobbyAvatar, t: Torso, step: number, facing: LobbyFacing) {
  const look = legLook(a);
  const toe = facing === "left" ? -1 : facing === "right" ? 1 : 0;
  for (const side of SIDES) {
    const dim = toe !== 0 && side < 0 ? 0.14 : 0;
    const leg = legIn(look, look.colour, dim);
    leg.side = side;
    leg.x = toe === 0 ? (side < 0 ? -R * 0.44 : R * 0.06) : -LEG_W / 2 + side * 1.2 + side * toe * step * 3.2;
    // The planted foot stays on the ground; the stepping one lifts.
    leg.y = LEG_TOP - Math.max(0, side * step) * (toe === 0 ? 2.4 : 1.6);
    paintLeg(ctx, look, leg);
    drawShoe(ctx, a, look, leg.x, leg.y + LEG_H + SOLE_DROP, toe, facing === "up", dim);
  }
  if (look.pants === "skirt") skirt(ctx, t, look.colour);
}

/** A thigh or knee seen end on: rounded, outlined, shaded underneath. */
function knee(ctx: Ctx, l: Leg, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = l.colour;
  ctx.strokeStyle = l.line;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(h, w) * 0.45);
  ctx.fill();
  ctx.stroke();
  rect(ctx, x + 1, y + h - 1.3, w - 2, 0.9, l.dark);
}

/**
 * Seated legs, drawn over the outfit. From the front the thighs come toward us as a lap and the
 * shins hang below the hem; side on the thigh points forward and the shin drops from the knee.
 * From behind the chair hides them.
 */
function drawSeatedLegs(ctx: Ctx, a: LobbyAvatar, t: Torso, facing: LobbyFacing) {
  if (facing === "up") return;
  const look = legLook(a);
  const hem = t.y + t.h;
  const toe = facing === "left" ? -1 : facing === "right" ? 1 : 0;
  // Shorts and skirts cover the thighs but leave the shins bare; a dress drapes over the lap.
  const bareShin = look.pants === "shorts" || look.pants === "skirt" || a.outfit === "dress";
  const lap = a.outfit === "dress" ? t.colour : look.colour;
  for (const side of SIDES) {
    const dim = toe !== 0 && side < 0 ? 0.14 : 0;
    const thigh = legIn(look, lap, dim);
    const shin = legIn(look, look.colour, dim);
    thigh.side = side;
    shin.side = side;
    shin.tuck = 0;
    shin.y = hem - 1;
    shin.h = SEATED_GROUND - SOLE_DROP - shin.y;
    if (toe === 0) {
      shin.x = side < 0 ? -R * 0.44 : R * 0.06;
      paintLeg(ctx, look, shin, bareShin);
      // The thighs point at us, so only the knees show over the hem.
      knee(ctx, thigh, shin.x - 0.5, hem - 2.4, LEG_W + 1, 3.4);
    } else {
      const kx = toe * R * 0.5 - side * toe * 1.4;
      shin.x = kx - LEG_W / 2;
      paintLeg(ctx, look, shin, bareShin);
      const from = toe > 0 ? -R * 0.2 : kx - LEG_W / 2 - 0.5;
      const to = toe > 0 ? kx + LEG_W / 2 + 0.5 : R * 0.2;
      knee(ctx, thigh, from, hem - 4, to - from, LEG_W * 0.8);
    }
    drawShoe(ctx, a, look, shin.x, SEATED_GROUND, toe, false, dim);
  }
}

// ---------------------------------------------------------------------------------------------
// Hats

/** Hats that sit over the crown: hair that would stick up through them is left out. */
const HAT_COVERS: ReadonlySet<LobbyHat> = new Set([
  "cap",
  "beanie",
  "hardhat",
  "bucket",
  "cowboy",
  "tophat",
  "wizard",
  "santa",
  "imlek-cap",
  "peci",
  "witch",
  "pumpkin",
]);

/** A thin band over the crown, for hats that are really a headband with something on it. */
function crownBand(ctx: Ctx, r: number, colour: string) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, r + 0.6, Math.PI * 1.13, Math.PI * 1.87);
  ctx.stroke();
}

function sparkle(ctx: Ctx, x: number, y: number, s: number) {
  ctx.fillRect(x - s / 2, y - s * 1.5, s, s * 3);
  ctx.fillRect(x - s * 1.5, y - s / 2, s * 3, s);
}

/**
 * Hats sit on the head, drawn around the head's centre with radius `r`. `side` is -1 facing left;
 * `facing` lets a hat with a front (a tiara's jewels, a carved pumpkin) hide it from behind.
 */
const HATS: Record<Exclude<LobbyHat, "none">, (ctx: Ctx, r: number, side: number, facing: LobbyFacing) => void> = {
  cap(ctx, r, side) {
    ctx.fillStyle = "#c81e2c";
    ctx.beginPath();
    ctx.arc(0, -r * 0.35, r * 0.9, Math.PI, 0);
    ctx.fill();
    rect(ctx, -r * 0.5, -r * 1.05, r * 0.25, r * 0.5, "#e04050");
    rect(ctx, side >= 0 ? 0 : -r * 1.45, -r * 0.42, r * 1.45, r * 0.18, "#8e1520");
    rect(ctx, -1, -r * 1.27, 2, 2, CREAM);
  },
  beanie(ctx, r) {
    ctx.fillStyle = "#3c64b1";
    ctx.beginPath();
    ctx.arc(0, -r * 0.3, r * 0.95, Math.PI, 0);
    ctx.fill();
    rect(ctx, -r * 0.98, -r * 0.42, r * 1.96, r * 0.28, "#2a4a8a");
    for (let i = 0; i < 5; i++) rect(ctx, -r * 0.8 + i * r * 0.4, -r * 0.4, 0.8, r * 0.24, "#22407a");
    dot(ctx, 0, -r * 1.3, r * 0.22, CREAM);
  },
  hardhat(ctx, r) {
    ctx.fillStyle = "#f2b705";
    ctx.beginPath();
    ctx.arc(0, -r * 0.4, r * 0.88, Math.PI, 0);
    ctx.fill();
    rect(ctx, -r * 1.15, -r * 0.46, r * 2.3, r * 0.2, "#d49a00");
    rect(ctx, -1.2, -r * 1.25, 2.4, r * 0.8, "#ffd84d");
  },
  party(ctx, r) {
    ctx.fillStyle = "#b2477d";
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, -r * 0.7);
    ctx.lineTo(0, -r * 2);
    ctx.lineTo(r * 0.6, -r * 0.7);
    ctx.fill();
    rect(ctx, -r * 0.35, -r * 1.2, r * 0.7, 2, "#f2d06b");
    dot(ctx, 0, -r * 2, r * 0.18, "#f2d06b");
  },
  crown(ctx, r) {
    ctx.fillStyle = "#e9b824";
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, -r * 0.7);
    ctx.lineTo(-r * 0.7, -r * 1.4);
    ctx.lineTo(-r * 0.35, -r * 1.05);
    ctx.lineTo(0, -r * 1.5);
    ctx.lineTo(r * 0.35, -r * 1.05);
    ctx.lineTo(r * 0.7, -r * 1.4);
    ctx.lineTo(r * 0.7, -r * 0.7);
    ctx.fill();
    rect(ctx, -r * 0.7, -r * 0.84, r * 1.4, r * 0.14, "#c99a12");
    rect(ctx, -1.2, -r * 1.0, 2.4, 2.4, "#c81e2c");
  },
  flower(ctx, r, side) {
    const x = (side >= 0 ? 1 : -1) * r * 0.6;
    const y = -r * 0.75;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      dot(ctx, x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2, r * 0.16, "#f472b6");
    }
    dot(ctx, x, y, r * 0.12, "#f2d06b");
  },
  bucket(ctx, r) {
    ctx.fillStyle = "#d8c39a";
    ctx.beginPath();
    ctx.arc(0, -r * 0.5, r * 0.78, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "#c4ab7c";
    ctx.beginPath();
    ctx.moveTo(-r * 0.86, -r * 0.56);
    ctx.lineTo(r * 0.86, -r * 0.56);
    ctx.lineTo(r * 1.22, -r * 0.2);
    ctx.lineTo(-r * 1.22, -r * 0.2);
    ctx.closePath();
    ctx.fill();
    rect(ctx, -r * 0.78, -r * 0.7, r * 1.56, r * 0.16, "#8a6f45");
    rect(ctx, -r * 1.05, -r * 0.33, r * 2.1, 0.7, "#e8d7b4");
  },
  cowboy(ctx, r) {
    ctx.fillStyle = "#6b4423";
    ctx.beginPath();
    ctx.moveTo(-r * 1.55, -r * 0.85);
    ctx.quadraticCurveTo(-r * 1.2, -r * 0.28, 0, -r * 0.32);
    ctx.quadraticCurveTo(r * 1.2, -r * 0.28, r * 1.55, -r * 0.85);
    ctx.quadraticCurveTo(r * 1.0, -r * 0.5, 0, -r * 0.56);
    ctx.quadraticCurveTo(-r * 1.0, -r * 0.5, -r * 1.55, -r * 0.85);
    ctx.fill();
    ctx.fillStyle = "#8a5a2b";
    ctx.beginPath();
    ctx.moveTo(-r * 0.64, -r * 0.5);
    ctx.lineTo(-r * 0.56, -r * 1.38);
    ctx.quadraticCurveTo(0, -r * 1.08, r * 0.56, -r * 1.38);
    ctx.lineTo(r * 0.64, -r * 0.5);
    ctx.closePath();
    ctx.fill();
    rect(ctx, -r * 0.62, -r * 0.74, r * 1.24, r * 0.17, "#3b2416");
    rect(ctx, -r * 0.4, -r * 1.2, r * 0.12, r * 0.4, "#a87040");
  },
  beret(ctx, r, side) {
    const s = side >= 0 ? 1 : -1;
    ctx.fillStyle = "#d1495b";
    ctx.beginPath();
    ctx.ellipse(s * r * 0.14, -r * 0.8, r * 1.0, r * 0.4, -s * 0.15, 0, TAU);
    ctx.fill();
    rect(ctx, -r * 0.8, -r * 0.62, r * 1.6, r * 0.12, "#a83246");
    rect(ctx, s * r * 0.14 - 1, -r * 1.3, 2, 2.4, "#a83246");
    rect(ctx, s * r * 0.14 - r * 0.55, -r * 0.98, r * 0.4, 1, "#e57583");
  },
  headband(ctx, r, side) {
    const s = side >= 0 ? 1 : -1;
    rect(ctx, -r * 0.86, -r * 0.68, r * 1.72, r * 0.24, "#e5533d");
    rect(ctx, -r * 0.86, -r * 0.58, r * 1.72, r * 0.06, CREAM);
    rect(ctx, s * r * 0.78, -r * 0.6, r * 0.18, r * 0.42, "#c2412f");
    rect(ctx, s * r * 0.92, -r * 0.52, r * 0.18, r * 0.36, "#e5533d");
  },
  tophat(ctx, r) {
    rect(ctx, -r * 0.55, -r * 1.95, r * 1.1, r * 1.4, "#1f2937");
    rect(ctx, -r * 0.42, -r * 1.85, r * 0.13, r * 0.9, "#3b4757");
    rect(ctx, -r * 0.55, -r * 0.86, r * 1.1, r * 0.22, "#b3202d");
    ctx.fillStyle = "#111827";
    ctx.beginPath();
    ctx.roundRect(-r, -r * 0.66, r * 2, r * 0.2, 1.5);
    ctx.fill();
  },
  wizard(ctx, r, side) {
    const s = side >= 0 ? 1 : -1;
    ctx.fillStyle = "#4c3a9e";
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, -r * 0.6);
    ctx.quadraticCurveTo(-r * 0.2, -r * 1.3, s * r * 0.5, -r * 2.3);
    ctx.quadraticCurveTo(r * 0.25, -r * 1.3, r * 0.8, -r * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#3a2c7c";
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.6, r * 1.25, r * 0.24, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#f2d06b";
    sparkle(ctx, -r * 0.18, -r * 1.05, 0.9);
    sparkle(ctx, r * 0.22, -r * 1.5, 0.7);
    rect(ctx, r * 0.3, -r * 0.95, 1.2, 1.2, "#f2d06b");
  },
  // Seasonal hats (see SEASONAL_PARTS in @plaza/contracts).
  santa(ctx, r, side) {
    const fur = "#fbfaf6";
    ctx.save();
    // Drawn flopping right, mirrored when the figure faces left.
    ctx.scale(side >= 0 ? 1 : -1, 1);
    ctx.fillStyle = "#c8202f";
    ctx.beginPath();
    ctx.moveTo(-r * 0.86, -r * 0.55);
    ctx.quadraticCurveTo(-r * 0.7, -r * 1.5, r * 0.12, -r * 1.62);
    ctx.quadraticCurveTo(r * 0.85, -r * 1.66, r * 1.12, -r * 1.0);
    ctx.quadraticCurveTo(r * 0.6, -r * 1.2, r * 0.86, -r * 0.55);
    ctx.closePath();
    ctx.fill();
    rect(ctx, -r * 0.46, -r * 1.25, r * 0.13, r * 0.42, "#e04050");
    ctx.fillStyle = fur;
    ctx.strokeStyle = "#d9d3c7";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.roundRect(-r * 0.98, -r * 0.74, r * 1.96, r * 0.34, r * 0.17);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 1.1, -r * 0.98, r * 0.24, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  },
  reindeer(ctx, r) {
    crownBand(ctx, r, "#6b4423");
    ctx.lineCap = "round";
    // Each antler twice: a dark outline under a lighter beam, so it reads on dark hair too.
    for (const [width, colour] of [
      [3.2, "#4a2f17"],
      [1.7, "#b07a45"],
    ] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const sx of SIDES) {
        ctx.moveTo(sx * r * 0.42, -r * 0.88);
        ctx.quadraticCurveTo(sx * r * 0.5, -r * 1.45, sx * r * 0.95, -r * 1.75);
        ctx.moveTo(sx * r * 0.5, -r * 1.28);
        ctx.lineTo(sx * r * 0.92, -r * 1.3);
        ctx.moveTo(sx * r * 0.62, -r * 1.58);
        ctx.lineTo(sx * r * 0.42, -r * 1.88);
      }
      ctx.stroke();
    }
    ctx.lineCap = "butt";
    // A sprig of holly on the band.
    ctx.fillStyle = "#2f7d5b";
    ctx.beginPath();
    ctx.ellipse(-r * 0.22, -r * 1.0, r * 0.16, r * 0.08, -0.5, 0, TAU);
    ctx.ellipse(r * 0.1, -r * 1.02, r * 0.16, r * 0.08, 0.5, 0, TAU);
    ctx.fill();
    dot(ctx, -r * 0.05, -r * 0.96, r * 0.08, "#c8202f");
  },
  "glitter-tiara"(ctx, r, _side, facing) {
    const silver = "#e6e9ef";
    if (facing === "up") {
      rect(ctx, -r * 0.72, -r * 0.8, r * 1.44, r * 0.12, silver);
      return;
    }
    const peaks = [-0.72, -0.66, -0.7, -0.86, -0.42, -1.02, -0.22, -0.9, 0, -1.3, 0.22, -0.9, 0.42, -1.02, 0.7, -0.86];
    ctx.fillStyle = silver;
    ctx.strokeStyle = "#9aa3ab";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let i = 0; i < peaks.length; i += 2) ctx.lineTo(peaks[i]! * r, peaks[i + 1]! * r);
    ctx.lineTo(r * 0.72, -r * 0.66);
    ctx.quadraticCurveTo(0, -r * 0.76, -r * 0.72, -r * 0.66);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#e0457b";
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.16);
    ctx.lineTo(r * 0.12, -r * 0.98);
    ctx.lineTo(0, -r * 0.82);
    ctx.lineTo(-r * 0.12, -r * 0.98);
    ctx.fill();
    dot(ctx, -r * 0.42, -r * 0.84, r * 0.07, "#38a3d8");
    dot(ctx, r * 0.42, -r * 0.84, r * 0.07, "#38a3d8");
    ctx.fillStyle = "#f2d06b";
    sparkle(ctx, r * 0.92, -r * 1.22, 0.7);
    sparkle(ctx, -r * 0.95, -r * 1.02, 0.55);
    rect(ctx, r * 0.55, -r * 1.42, 1, 1, "#f2d06b");
  },
  "heart-band"(ctx, r) {
    crownBand(ctx, r, "#e0457b");
    for (const sx of SIDES) {
      ctx.strokeStyle = "#7a2a4a";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.4, -r * 0.92);
      ctx.quadraticCurveTo(sx * r * 0.36, -r * 1.3, sx * r * 0.62, -r * 1.5);
      ctx.stroke();
      ctx.fillStyle = "#e0457b";
      heart(ctx, sx * r * 0.66, -r * 1.98, r * 0.52);
      dot(ctx, sx * r * 0.66 - r * 0.12, -r * 1.8, 0.6, "rgba(255,255,255,0.85)");
    }
  },
  "imlek-cap"(ctx, r) {
    ctx.fillStyle = "#c8102e";
    ctx.beginPath();
    ctx.arc(0, -r * 0.42, r * 0.92, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = "#8e0b20";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.3);
    ctx.lineTo(0, -r * 0.55);
    for (const sx of SIDES) {
      ctx.moveTo(sx * r * 0.12, -r * 1.3);
      ctx.quadraticCurveTo(sx * r * 0.55, -r * 1.08, sx * r * 0.6, -r * 0.55);
    }
    ctx.stroke();
    rect(ctx, -r * 0.95, -r * 0.6, r * 1.9, r * 0.2, GOLD);
    dot(ctx, 0, -r * 1.38, r * 0.18, GOLD);
    dot(ctx, 0, -r * 1.38, r * 0.07, "#8e0b20");
    dot(ctx, 0, -r * 0.82, r * 0.13, GOLD);
    rect(ctx, -r * 0.04, -r * 0.86, r * 0.08, r * 0.08, "#8e0b20");
  },
  peci(ctx, r) {
    ctx.fillStyle = "#1c1c22";
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, -r * 0.42);
    ctx.lineTo(-r * 0.74, -r * 1.06);
    ctx.quadraticCurveTo(0, -r * 1.2, r * 0.74, -r * 1.06);
    ctx.lineTo(r * 0.8, -r * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#30303b";
    ctx.beginPath();
    ctx.ellipse(0, -r * 1.07, r * 0.74, r * 0.13, 0, 0, TAU);
    ctx.fill();
    rect(ctx, -r * 0.56, -r * 0.94, r * 0.13, r * 0.4, "#3a3a46");
    rect(ctx, -r * 0.8, -r * 0.52, r * 1.6, r * 0.08, "#101014");
    // A faint rim so it still reads on black hair.
    ctx.strokeStyle = "#4a4a58";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.ellipse(0, -r * 1.07, r * 0.74, r * 0.13, 0, 0, TAU);
    ctx.stroke();
  },
  "bunny-ears"(ctx, r, side) {
    crownBand(ctx, r, "#e879a8");
    for (const sx of SIDES) {
      ctx.save();
      ctx.translate(sx * r * 0.36, -r * 0.86);
      // The ear on the facing side tips over a little more.
      ctx.rotate(sx * (sx === (side >= 0 ? 1 : -1) ? 0.42 : 0.14));
      ctx.fillStyle = "#fbfaf6";
      ctx.strokeStyle = "#c9c4b8";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.5, r * 0.22, r * 0.55, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f4a6c0";
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.46, r * 0.1, r * 0.4, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  },
  lotus(ctx, r, side) {
    const x = (side >= 0 ? 1 : -1) * r * 0.58;
    const y = -r * 0.72;
    ctx.fillStyle = "#3f8f5a";
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.08, r * 0.36, r * 0.1, 0, 0, TAU);
    ctx.fill();
    // Outer petals first, then the inner ones over them.
    for (const [angle, colour] of [
      [-1.05, "#f4a6c0"],
      [1.05, "#f4a6c0"],
      [-0.52, "#f7bccf"],
      [0.52, "#f7bccf"],
      [0, "#fbd3e0"],
    ] as const) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(r * 0.16, -r * 0.2, 0, -r * 0.42);
      ctx.quadraticCurveTo(-r * 0.16, -r * 0.2, 0, 0);
      ctx.fill();
      ctx.strokeStyle = "#e879a8";
      ctx.lineWidth = 0.5;
      ctx.stroke();
      ctx.restore();
    }
    dot(ctx, x, y - r * 0.04, r * 0.07, "#f2d06b");
  },
  "merdeka-band"(ctx, r, side) {
    const s = side >= 0 ? 1 : -1;
    const red = "#ce1126";
    const white = "#fbfaf6";
    rect(ctx, -r * 0.86, -r * 0.7, r * 1.72, r * 0.14, red);
    rect(ctx, -r * 0.86, -r * 0.56, r * 1.72, r * 0.13, white);
    rect(ctx, -r * 0.86, -r * 0.44, r * 1.72, 0.5, "#c9c4b8");
    // The knot and its two tails, red and white, at the side of the head.
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = "#c9c4b8";
    for (const [dx, dy, colour] of [
      [0.42, 0.5, red],
      [0.2, 0.6, white],
    ] as const) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(s * r * 0.84, -r * 0.62);
      ctx.lineTo(s * r * (0.84 + dx), -r * (0.62 - dy));
      ctx.lineTo(s * r * (0.84 + dx - 0.16), -r * (0.62 - dy - 0.04));
      ctx.lineTo(s * r * 0.8, -r * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    rect(ctx, s * r * 0.84 - r * 0.1, -r * 0.7, r * 0.2, r * 0.26, red);
  },
  witch(ctx, r, side) {
    ctx.save();
    // The crooked tip leans right, mirrored when the figure faces left.
    ctx.scale(side >= 0 ? 1 : -1, 1);
    ctx.fillStyle = "#2b2233";
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, -r * 0.62);
    ctx.quadraticCurveTo(-r * 0.3, -r * 1.2, -r * 0.05, -r * 1.85);
    ctx.quadraticCurveTo(r * 0.15, -r * 2.12, r * 0.62, -r * 2.02);
    ctx.quadraticCurveTo(r * 0.28, -r * 1.9, r * 0.2, -r * 1.6);
    ctx.quadraticCurveTo(r * 0.32, -r * 1.1, r * 0.72, -r * 0.62);
    ctx.closePath();
    ctx.fill();
    rect(ctx, -r * 0.38, -r * 1.32, r * 0.1, r * 0.38, "#4a3d58");
    ctx.fillStyle = "#1d1724";
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.6, r * 1.45, r * 0.25, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#5a4a6c";
    ctx.lineWidth = 0.8;
    ctx.stroke();
    rect(ctx, -r * 0.64, -r * 0.88, r * 1.28, r * 0.2, "#7a4fa3");
    ctx.strokeStyle = "#f2d06b";
    ctx.lineWidth = 0.9;
    ctx.strokeRect(-r * 0.16, -r * 0.9, r * 0.32, r * 0.24);
    ctx.restore();
  },
  pumpkin(ctx, r, side, facing) {
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = 0.8;
    for (const [x, rx, colour] of [
      [-0.42, 0.5, "#e07a1f"],
      [0.42, 0.5, "#e07a1f"],
      [0, 0.48, "#f08a24"],
    ] as const) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.ellipse(x * r, -r * 0.9, rx * r, r * 0.47, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    rect(ctx, -r * 0.08, -r * 1.6, r * 0.16, r * 0.26, "#4d7c2a");
    ctx.fillStyle = "#6aa84f";
    ctx.beginPath();
    ctx.ellipse(r * 0.24, -r * 1.46, r * 0.2, r * 0.08, -0.4, 0, TAU);
    ctx.fill();
    if (facing === "up") return;
    // A friendly jack-o'-lantern face, turned with the head.
    const dx = facing === "down" ? 0 : (side >= 0 ? 1 : -1) * r * 0.16;
    ctx.fillStyle = "#6b2f0a";
    ctx.beginPath();
    for (const sx of SIDES) {
      ctx.moveTo(dx + sx * r * 0.2 - r * 0.09, -r * 0.92);
      ctx.lineTo(dx + sx * r * 0.2 + r * 0.09, -r * 0.92);
      ctx.lineTo(dx + sx * r * 0.2, -r * 1.06);
      ctx.closePath();
    }
    ctx.fill();
    ctx.strokeStyle = "#6b2f0a";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(dx, -r * 0.86, r * 0.2, 0.35, Math.PI - 0.35);
    ctx.stroke();
  },
};

// ---------------------------------------------------------------------------------------------
// Glasses

const GLASSES: Record<Exclude<LobbyGlasses, "none">, (ctx: Ctx, r: number, dx: number) => void> = {
  round(ctx, r, dx) {
    ctx.strokeStyle = "#1f2937";
    ctx.lineWidth = 1.4;
    for (const side of SIDES) {
      ctx.beginPath();
      ctx.arc(dx + side * r * 0.4, -r * 0.05, r * 0.3, 0, TAU);
      ctx.stroke();
    }
    rect(ctx, dx - r * 0.12, -r * 0.1, r * 0.24, 1.2, "#1f2937");
  },
  shades(ctx, r, dx) {
    ctx.fillStyle = "#111827";
    for (const side of SIDES) {
      ctx.beginPath();
      ctx.roundRect(dx + side * r * 0.42 - r * 0.32, -r * 0.25, r * 0.64, r * 0.4, r * 0.12);
      ctx.fill();
    }
    rect(ctx, dx - r * 0.12, -r * 0.18, r * 0.24, 1.4, "#111827");
    rect(ctx, dx - r * 0.62, -r * 0.2, 2, 1.4, "rgba(255,255,255,0.7)");
  },
  visor(ctx, r, dx) {
    ctx.fillStyle = "rgba(56,189,248,0.75)";
    ctx.beginPath();
    ctx.roundRect(dx - r * 0.85, -r * 0.28, r * 1.7, r * 0.42, r * 0.2);
    ctx.fill();
    rect(ctx, dx - r * 0.6, -r * 0.22, r * 0.5, 1.2, "rgba(255,255,255,0.8)");
  },
  square(ctx, r, dx) {
    ctx.strokeStyle = "#1f2937";
    ctx.lineWidth = 1.5;
    for (const side of SIDES) ctx.strokeRect(dx + side * r * 0.42 - r * 0.3, -r * 0.26, r * 0.6, r * 0.44);
    rect(ctx, dx - r * 0.12, -r * 0.14, r * 0.24, 1.3, "#1f2937");
    rect(ctx, dx - r * 0.66, -r * 0.18, 1.2, 1.2, "rgba(255,255,255,0.8)");
  },
  cateye(ctx, r, dx) {
    ctx.strokeStyle = "#8b1e4f";
    ctx.lineWidth = 1.6;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (const side of SIDES) {
      const inner = dx + side * r * 0.1;
      const outer = dx + side * r * 0.72;
      ctx.moveTo(inner, -r * 0.2);
      ctx.lineTo(outer + side * r * 0.12, -r * 0.4);
      ctx.lineTo(outer, r * 0.08);
      ctx.lineTo(inner + side * r * 0.12, r * 0.16);
      ctx.closePath();
    }
    ctx.stroke();
    ctx.lineJoin = "miter";
    rect(ctx, dx - r * 0.84 - 0.6, -r * 0.44, 1.2, 1.2, "#fde68a");
    rect(ctx, dx + r * 0.84 - 0.6, -r * 0.44, 1.2, 1.2, "#fde68a");
  },
  monocle(ctx, r, dx) {
    const x = dx + r * 0.38;
    ctx.fillStyle = "rgba(186,230,253,0.35)";
    ctx.strokeStyle = "#c9a227";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, -r * 0.02, r * 0.32, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x + r * 0.24, r * 0.2);
    ctx.quadraticCurveTo(x + r * 0.4, r * 0.75, r * 0.5, r * 1.05);
    ctx.stroke();
    rect(ctx, x - r * 0.18, -r * 0.2, 1.2, 1.2, "rgba(255,255,255,0.9)");
  },
};

// ---------------------------------------------------------------------------------------------
// Extras

type ExtraLayer = {
  /** Behind the torso. */
  back?: (ctx: Ctx, t: Torso, hy: number) => void;
  /** `back` goes under the legs too (a cape hangs behind them). */
  low?: boolean;
  /** Seen from behind, `back` is drawn over the torso instead. */
  onTopFromBehind?: boolean;
  front?: (ctx: Ctx, t: Torso, hy: number, facing: LobbyFacing) => void;
  /** Over the head, after the hat: headphones. */
  over?: (ctx: Ctx, t: Torso, hy: number) => void;
  /** On the face, in head space, before glasses: mask, earrings. */
  head?: (ctx: Ctx, r: number, dx: number, facing: LobbyFacing) => void;
};

const EXTRAS: Record<Exclude<LobbyExtra, "none">, ExtraLayer> = {
  headphones: {
    over(ctx, _t, hy) {
      ctx.strokeStyle = "#1f2937";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, hy, HEAD_R * 1.05, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      for (const side of SIDES) {
        ctx.fillStyle = "#1f2937";
        ctx.beginPath();
        ctx.roundRect(side * HEAD_R * 1.02 - 3, hy - 4, 6, 9, 2);
        ctx.fill();
        rect(ctx, side * HEAD_R * 1.02 - 1.5, hy - 2.5, 3, 6, "#c81e2c");
      }
    },
  },
  scarf: {
    front(ctx, t) {
      rect(ctx, t.x - 1, t.y - 2, t.w + 2, 4.5, "#e5533d");
      rect(ctx, t.x + t.w * 0.65, t.y, 4, t.h * 0.55, "#c2412f");
      rect(ctx, t.x + 2, t.y - 1, 3, 2, CREAM);
    },
  },
  bowtie: {
    front(ctx, t) {
      const cx = t.x + t.w / 2;
      ctx.fillStyle = "#c81e2c";
      ctx.beginPath();
      ctx.moveTo(cx, t.y + 1.5);
      ctx.lineTo(cx - 5, t.y - 1.5);
      ctx.lineTo(cx - 5, t.y + 4.5);
      ctx.closePath();
      ctx.moveTo(cx, t.y + 1.5);
      ctx.lineTo(cx + 5, t.y - 1.5);
      ctx.lineTo(cx + 5, t.y + 4.5);
      ctx.closePath();
      ctx.fill();
    },
  },
  backpack: {
    onTopFromBehind: true,
    back(ctx, t) {
      ctx.fillStyle = "#2f7d5b";
      ctx.beginPath();
      ctx.roundRect(t.x - 4, t.y - 1, t.w + 8, t.h + 1, 4);
      ctx.fill();
    },
    front(ctx, t) {
      rect(ctx, t.x + t.w * 0.18, t.y, 2, t.h * 0.8, "#1d5a41");
      rect(ctx, t.x + t.w * 0.82 - 2, t.y, 2, t.h * 0.8, "#1d5a41");
    },
  },
  lanyard: {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      const cx = t.x + t.w / 2;
      ctx.strokeStyle = "#3c64b1";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(t.x + t.w * 0.25, t.y);
      ctx.lineTo(cx, t.y + t.h * 0.48);
      ctx.lineTo(t.x + t.w * 0.75, t.y);
      ctx.stroke();
      rect(ctx, cx - 2.6, t.y + t.h * 0.46, 5.2, 5.6, "#fbfaf6");
      rect(ctx, cx - 2.6, t.y + t.h * 0.46, 5.2, 1.6, "#3c64b1");
      rect(ctx, cx - 1.6, t.y + t.h * 0.46 + 2.4, 1.6, 1.6, "#9aa3ab");
      rect(ctx, cx + 0.4, t.y + t.h * 0.46 + 2.6, 1.4, 0.6, "#9aa3ab");
      rect(ctx, cx + 0.4, t.y + t.h * 0.46 + 3.6, 1.4, 0.6, "#9aa3ab");
    },
  },
  cape: {
    low: true,
    onTopFromBehind: true,
    back(ctx, t) {
      // Stops above the shoes, so from behind the pants and shoes still show below it.
      const bottom = t.y + t.h + 4;
      ctx.fillStyle = "#b3202d";
      ctx.beginPath();
      ctx.moveTo(t.x + 1, t.y - 1);
      ctx.lineTo(t.x + t.w - 1, t.y - 1);
      ctx.lineTo(t.x + t.w + 5, bottom);
      ctx.quadraticCurveTo(0, bottom + 2.5, t.x - 5, bottom);
      ctx.closePath();
      ctx.fill();
      rect(ctx, t.x + t.w * 0.3, t.y + 1, 1, bottom - t.y - 2, "#8e1520");
      rect(ctx, t.x + t.w * 0.7 - 1, t.y + 1, 1, bottom - t.y - 2, "#8e1520");
    },
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      rect(ctx, t.x + 0.5, t.y - 1.5, 3.5, 3, "#b3202d");
      rect(ctx, t.x + t.w - 4, t.y - 1.5, 3.5, 3, "#b3202d");
      rect(ctx, t.x + 1.5, t.y - 0.8, 1.6, 1.6, "#e9b824");
      rect(ctx, t.x + t.w - 3.1, t.y - 0.8, 1.6, 1.6, "#e9b824");
    },
  },
  earrings: {
    head(ctx, r, _dx, facing) {
      if (facing === "left" || facing === "right") {
        const x = (facing === "right" ? -1 : 1) * r * 0.32;
        rect(ctx, x - 0.6, r * 0.32, 1.2, 1.4, "#e9b824");
        dot(ctx, x, r * 0.32 + 2.6, 1.3, "#e9b824");
        return;
      }
      for (const side of SIDES) {
        rect(ctx, side * r * 0.93 - 0.6, r * 0.22, 1.2, 1.4, "#e9b824");
        dot(ctx, side * r * 0.93, r * 0.22 + 2.6, 1.3, "#e9b824");
      }
    },
  },
  mask: {
    head(ctx, r, dx, facing) {
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-r * 0.97, 0);
      ctx.lineTo(dx - r * 0.55, r * 0.25);
      ctx.moveTo(r * 0.97, 0);
      ctx.lineTo(dx + r * 0.55, r * 0.25);
      ctx.stroke();
      if (facing === "up") return;
      ctx.fillStyle = "#bfe3f5";
      ctx.strokeStyle = "#8cc3dd";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(dx - r * 0.6, r * 0.14, r * 1.2, r * 0.62, r * 0.25);
      ctx.fill();
      ctx.stroke();
      rect(ctx, dx - r * 0.45, r * 0.34, r * 0.9, 0.7, "#8cc3dd");
      rect(ctx, dx - r * 0.45, r * 0.52, r * 0.9, 0.7, "#8cc3dd");
    },
  },
};

// ---------------------------------------------------------------------------------------------
// Pets

/** Pets are drawn beside the feet, facing right, in a few pixels. `t` is 0 under reduced motion. */
const PETS: Record<Exclude<LobbyPet, "none">, (ctx: Ctx, t: number) => void> = {
  cat(ctx) {
    rect(ctx, -5, -4, 10, 6, "#e08a3c");
    rect(ctx, 3, -9, 6, 6, "#e08a3c");
    rect(ctx, 3, -11, 2, 2, "#e08a3c");
    rect(ctx, 7, -11, 2, 2, "#e08a3c");
    rect(ctx, -8, -7, 3, 2, "#e08a3c");
    rect(ctx, 5, -7, 1, 1, "#111");
    rect(ctx, 7, -7, 1, 1, "#111");
  },
  dog(ctx) {
    rect(ctx, -6, -4, 11, 6, "#a0703f");
    rect(ctx, 3, -10, 7, 7, "#a0703f");
    rect(ctx, 2, -9, 2, 5, "#6b4423");
    rect(ctx, 9, -9, 2, 5, "#6b4423");
    rect(ctx, 6, -7, 1, 1, "#111");
    rect(ctx, 8, -5, 2, 1.5, "#111");
    rect(ctx, -8, -6, 2, 3, "#a0703f");
  },
  duck(ctx) {
    rect(ctx, -5, -5, 9, 6, "#f5d33b");
    rect(ctx, 1, -10, 6, 6, "#f5d33b");
    rect(ctx, 7, -8, 3, 2, "#f08a24");
    rect(ctx, 4, -8, 1, 1, "#111");
  },
  bot(ctx) {
    rect(ctx, -5, -10, 10, 9, "#9aa3ab");
    rect(ctx, -3, -7, 2, 2, "#38bdf8");
    rect(ctx, 1, -7, 2, 2, "#38bdf8");
    rect(ctx, -0.5, -13, 1, 3, "#6b7280");
    rect(ctx, -1.5, -14, 3, 2, "#e5533d");
    rect(ctx, -4, -1, 8, 2, "#6b7280");
  },
  rabbit(ctx) {
    rect(ctx, -5, -5, 9, 7, "#ece7de");
    rect(ctx, 2, -10, 6, 6, "#ece7de");
    rect(ctx, 2.5, -16, 2, 6.5, "#ece7de");
    rect(ctx, 5.5, -15, 2, 5.5, "#ece7de");
    rect(ctx, 3, -15, 1, 4, "#f4a6b7");
    rect(ctx, 6, -14, 1, 3, "#f4a6b7");
    rect(ctx, 5.5, -8, 1, 1, "#111");
    rect(ctx, 7.5, -6.5, 1, 1, "#f4a6b7");
    rect(ctx, -7.5, -4, 3, 3, "#ffffff");
    rect(ctx, -4, 1, 3, 1, "#cfc6b8");
    rect(ctx, 1, 1, 3, 1, "#cfc6b8");
  },
  fox(ctx) {
    rect(ctx, -11, -7, 6, 4, "#e2702a");
    rect(ctx, -12, -8, 2.5, 3, "#f8efe0");
    rect(ctx, -5, -4, 10, 5, "#e2702a");
    rect(ctx, -4, 1, 1.5, 1.5, "#3a2416");
    rect(ctx, 3, 1, 1.5, 1.5, "#3a2416");
    rect(ctx, 3, -9, 6, 5, "#e2702a");
    rect(ctx, 3, -11, 2, 2, "#e2702a");
    rect(ctx, 7, -11, 2, 2, "#e2702a");
    rect(ctx, 3.5, -10.5, 1, 1, "#3a2416");
    rect(ctx, 7.5, -10.5, 1, 1, "#3a2416");
    rect(ctx, 6, -6.5, 4, 2.5, "#f8efe0");
    rect(ctx, 9.5, -6.5, 1, 1, "#111");
    rect(ctx, 6, -8, 1, 1, "#111");
    rect(ctx, 4, -3.5, 3, 2.5, "#f8efe0");
  },
  penguin(ctx) {
    rect(ctx, -4, -12, 8, 13, "#1f2937");
    rect(ctx, -3, -13, 6, 1, "#1f2937");
    rect(ctx, -0.5, -9, 4, 9, "#f4f1ea");
    rect(ctx, 1, -10.5, 1.5, 1.5, "#ffffff");
    rect(ctx, 1.6, -10, 0.9, 0.9, "#111");
    rect(ctx, 4, -9, 2.5, 1.5, "#f08a24");
    rect(ctx, -5.5, -7, 1.6, 5, "#111827");
    rect(ctx, -3, 1, 3, 1.3, "#f08a24");
    rect(ctx, 1, 1, 3, 1.3, "#f08a24");
  },
  slime(ctx, t) {
    const w = Math.sin(t / 260) * 0.9;
    ctx.fillStyle = "rgba(94,196,106,0.88)";
    ctx.beginPath();
    ctx.roundRect(-6 - w, -8 + w, 12 + w * 2, 10 - w, 5);
    ctx.fill();
    rect(ctx, -5, 0.6, 10, 1.4, "#3f9a4e");
    rect(ctx, -3.8, -6 + w, 2, 2, "rgba(255,255,255,0.7)");
    rect(ctx, 0.5, -4.5 + w, 1.3, 2, "#1b3a22");
    rect(ctx, 3.2, -4.5 + w, 1.3, 2, "#1b3a22");
  },
};

// ---------------------------------------------------------------------------------------------
// Auras

function heart(ctx: Ctx, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.3);
  ctx.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s);
  ctx.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3);
  ctx.fill();
}

function flame(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.quadraticCurveTo(x + w, y - h * 0.35, x, y);
  ctx.quadraticCurveTo(x - w, y - h * 0.35, x, y - h);
  ctx.fill();
}

const AURAS: Record<Exclude<LobbyAura, "none">, (ctx: Ctx, f: Figure, t: number) => void> = {
  glow(ctx, f) {
    const g = ctx.createRadialGradient(0, -R * 0.3, R * 0.2, 0, -R * 0.3, R * 1.6);
    g.addColorStop(0, `${f.avatar.color}66`);
    g.addColorStop(1, `${f.avatar.color}00`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -R * 0.3, R * 1.6, 0, TAU);
    ctx.fill();
  },
  sparkle(ctx, _f, t) {
    ctx.fillStyle = "#fde68a";
    for (let i = 0; i < 4; i++) {
      const a = t / 900 + (i * Math.PI) / 2;
      const s = 1.5 + ((i + Math.floor(t / 300)) % 2);
      sparkle(ctx, Math.cos(a) * R * 1.25, -R * 0.3 + Math.sin(a) * R * 0.7, s);
    }
  },
  hearts(ctx, _f, t) {
    ctx.fillStyle = "rgba(244,114,182,0.9)";
    for (let i = 0; i < 3; i++) {
      const phase = (((t / 1600 + i / 3) % 1) + 1) % 1;
      heart(ctx, (i - 1) * R * 0.9, -R * 0.2 - phase * R * 1.6, 5 * (1 - phase * 0.4));
    }
  },
  leaves(ctx, _f, t) {
    ctx.fillStyle = "#4fa66b";
    for (let i = 0; i < 3; i++) {
      const a = t / 1200 + (i * TAU) / 3;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * R * 1.2, R * 0.2 + Math.sin(a) * R * 0.35, 3.5, 1.8, a, 0, TAU);
      ctx.fill();
    }
  },
  flames(ctx, _f, t) {
    for (let i = 0; i < 5; i++) {
      const k = i - 2;
      const x = k * R * 0.6;
      const y = R * 0.8 - Math.abs(k) * R * 0.12;
      const h = 10 + Math.sin(t / 110 + i * 1.9) * 2.5 + (Math.abs(k) === 1 ? 2 : 0);
      ctx.fillStyle = "#f97316";
      flame(ctx, x, y, 4.2, h);
      ctx.fillStyle = "#fde047";
      flame(ctx, x, y, 2, h * 0.55);
    }
  },
  notes(ctx, _f, t) {
    for (let i = 0; i < 3; i++) {
      const phase = (((t / 1800 + i / 3) % 1) + 1) % 1;
      const x = (i - 1) * R * 1.05 + Math.sin(phase * TAU) * 2;
      const y = -R * 0.2 - phase * R * 1.7;
      const c = i % 2 ? "#38a3d8" : "#8b7fe0";
      ctx.globalAlpha = 1 - phase * 0.5;
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(x, y, 2.3, 1.7, -0.4, 0, TAU);
      ctx.fill();
      rect(ctx, x + 1.4, y - 6.5, 1.1, 6.5, c);
      rect(ctx, x + 1.4, y - 6.5, 3.2, 1.3, c);
      rect(ctx, x + 3.4, y - 6.5, 1.1, 2.6, c);
    }
    ctx.globalAlpha = 1;
  },
  snow(ctx, _f, t) {
    for (let i = 0; i < 7; i++) {
      const phase = (((t / 2600 + i * 0.37) % 1) + 1) % 1;
      const x = Math.sin(i * 2.3) * R * 1.35 + Math.sin(t / 700 + i) * 2;
      const y = -R * 2.1 + phase * R * 2.8;
      const s = i % 3 ? 1 : 1.4;
      ctx.fillStyle = "#7cb8e8";
      sparkle(ctx, x, y, s + 0.8);
      ctx.fillStyle = "#f0f9ff";
      sparkle(ctx, x, y, s);
    }
  },
};

// ---------------------------------------------------------------------------------------------
// Hair

type Hair = {
  r: number;
  /** Radius the hair cap follows: a bit past the head so the outline is covered. */
  rr: number;
  /** -1 facing left, 1 otherwise. */
  side: number;
  sideways: boolean;
  /** A hat covers the crown. */
  capped: boolean;
  fill: string;
  dark: string;
  light: string;
};

/**
 * The hair over the top of the head, down to `yl`/`yr` (in head radii) at the left and right
 * edges, with the fringe running back from right to left through `fringe` (x, y pairs in head
 * radii). In profile the fringe is pushed toward the face and the back of the head is covered
 * down to `nape`.
 */
function cap(ctx: Ctx, h: Hair, yl: number, yr: number, nape: number, fringe: readonly number[]) {
  const { r, rr, side, sideways } = h;
  const left = (sideways && side > 0 ? nape : yl) * r;
  const right = (sideways && side < 0 ? nape : yr) * r;
  const xl = -Math.sqrt(Math.max(0, rr * rr - left * left));
  const xr = Math.sqrt(Math.max(0, rr * rr - right * right));
  ctx.beginPath();
  ctx.moveTo(xl, left);
  ctx.arc(0, 0, rr, Math.atan2(left, xl), Math.atan2(right, xr));
  if (sideways && side < 0) ctx.lineTo(r * 0.42, nape * r);
  for (let i = 0; i + 1 < fringe.length; i += 2) {
    const fx = fringe[i]!;
    ctx.lineTo((sideways ? side * 0.3 + fx * 0.62 : fx) * r, fringe[i + 1]! * r);
  }
  if (sideways && side > 0) ctx.lineTo(-r * 0.42, nape * r);
  ctx.closePath();
  paint(ctx, h);
}

function paint(ctx: Ctx, h: Hair) {
  ctx.fillStyle = h.fill;
  ctx.fill();
  ctx.strokeStyle = h.dark;
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** The back of the head, seen from behind: hair down to `nape` with a soft curve at the neck. */
function backCover(ctx: Ctx, h: Hair, nape: number) {
  const { r, rr } = h;
  const y = nape * r;
  if (y >= rr) {
    ctx.beginPath();
    ctx.arc(0, 0, rr, 0, TAU);
  } else {
    const x = Math.sqrt(rr * rr - y * y);
    ctx.beginPath();
    ctx.moveTo(-x, y);
    ctx.arc(0, 0, rr, Math.atan2(y, -x), Math.atan2(y, x));
    ctx.quadraticCurveTo(0, y + r * 0.22, -x, y);
  }
  paint(ctx, h);
}

/** A highlight streak on the crown. */
function shine(ctx: Ctx, h: Hair, y = -0.72) {
  rect(ctx, -h.r * 0.5, y * h.r, h.r * 0.3, 1.2, h.light);
}

/** Hair hanging from the crown to `bottom`, `width` head radii either side of `x`. */
function drape(ctx: Ctx, h: Hair, x: number, bottom: number, width: number) {
  const { r, rr } = h;
  const b = bottom * r;
  const w = width * r;
  ctx.beginPath();
  ctx.arc(x, 0, rr, Math.PI * 0.95, Math.PI * 0.05 + TAU);
  ctx.lineTo(x + w, b - r * 0.35);
  ctx.quadraticCurveTo(x + w, b, x + w - r * 0.4, b);
  ctx.lineTo(x - w + r * 0.4, b);
  ctx.quadraticCurveTo(x - w, b, x - w, b - r * 0.35);
  ctx.closePath();
  paint(ctx, h);
}

type HairStyle = {
  /** How far down the back of the head the hair reaches, in head radii. */
  nape: number;
  /** Behind the head. */
  back?: (ctx: Ctx, h: Hair, facing: LobbyFacing) => void;
  /** Seen from behind, `back` hangs over the head and neck instead of behind them. */
  overFromBehind?: boolean;
  /** Sticks up above the head (left out under a hat). Drawn before the fringe. */
  top?: (ctx: Ctx, h: Hair) => void;
  /** Over the forehead, facing down, left or right. */
  front?: (ctx: Ctx, h: Hair) => void;
};

const F_BUZZ = [0.84, -0.22, 0.45, -0.46, 0, -0.56, -0.45, -0.46, -0.84, -0.22] as const;
const F_SHORT = [
  0.84, 0.08, 0.8, -0.3, 0.5, -0.42, 0.22, -0.3, -0.08, -0.46, -0.42, -0.36, -0.8, -0.3, -0.84, 0.08,
] as const;
const F_SIDE = [0.86, -0.1, 0.72, -0.5, 0.3, -0.6, -0.1, -0.42, -0.5, -0.18, -0.8, 0.18] as const;
const F_SPIKY = [0.86, -0.05, 0.62, -0.42, 0.35, -0.24, 0.08, -0.48, -0.2, -0.28, -0.5, -0.45, -0.86, -0.05] as const;
const F_CURLY = [
  0.86, 0.15, 0.78, -0.28, 0.52, -0.4, 0.3, -0.3, 0.08, -0.42, -0.16, -0.32, -0.4, -0.44, -0.66, -0.32, -0.86, 0.15,
] as const;
const F_LONG = [
  0.74, 0.55, 0.72, -0.05, 0.5, -0.42, 0.06, -0.6, 0, -0.5, -0.06, -0.6, -0.5, -0.42, -0.72, -0.05, -0.74, 0.55,
] as const;
const F_BOB = [0.78, 0.6, 0.76, -0.28, 0.4, -0.32, 0, -0.27, -0.4, -0.32, -0.76, -0.28, -0.78, 0.6] as const;
const F_SLEEK = [0.88, -0.1, 0.55, -0.45, 0, -0.55, -0.55, -0.45, -0.88, -0.1] as const;
const F_AFRO = [
  0.84, 0.45, 0.8, -0.3, 0.5, -0.42, 0.2, -0.34, -0.15, -0.45, -0.5, -0.36, -0.8, -0.3, -0.84, 0.45,
] as const;
/** Angles round the crown for spikes and curls. */
const SPIKES = [-2.65, -2.1, -1.57, -1.04, -0.5] as const;
const AFRO = [-3.0, -2.45, -1.9, -1.35, -0.8, -0.25, 0.3, 0.85, 1.3, 1.85, 2.3, 2.75] as const;
const CURLS = [-2.95, -2.5, -2.05, -1.57, -1.1, -0.65, -0.2] as const;
const MOHAWK_FRONT = [-0.24, -0.5, -0.26, -1.15, -0.1, -1.0, 0, -1.48, 0.1, -1.0, 0.26, -1.15, 0.24, -0.5] as const;
const MOHAWK = [-0.8, -0.5, -0.65, -1.2, -0.35, -1.1, -0.1, -1.5, 0.15, -1.25, 0.35, -1.38, 0.5, -0.55] as const;

const HAIR: Record<Exclude<LobbyHair, "none">, HairStyle> = {
  buzz: {
    nape: 0.35,
    front(ctx, h) {
      ctx.globalAlpha = 0.8;
      cap(ctx, h, -0.22, -0.22, 0.25, F_BUZZ);
      ctx.globalAlpha = 1;
    },
  },
  short: {
    nape: 0.5,
    front(ctx, h) {
      cap(ctx, h, 0.08, 0.08, 0.45, F_SHORT);
      shine(ctx, h);
    },
  },
  side: {
    nape: 0.5,
    front(ctx, h) {
      cap(ctx, h, 0.18, -0.1, 0.45, F_SIDE);
      shine(ctx, h, -0.78);
    },
  },
  spiky: {
    nape: 0.45,
    top(ctx, h) {
      const { r } = h;
      ctx.beginPath();
      for (const a of SPIKES) {
        ctx.moveTo(Math.cos(a - 0.3) * r * 0.75, Math.sin(a - 0.3) * r * 0.75);
        ctx.lineTo(Math.cos(a) * r * 1.42, Math.sin(a) * r * 1.42);
        ctx.lineTo(Math.cos(a + 0.3) * r * 0.75, Math.sin(a + 0.3) * r * 0.75);
      }
      paint(ctx, h);
    },
    front(ctx, h) {
      cap(ctx, h, -0.05, -0.05, 0.4, F_SPIKY);
    },
  },
  curly: {
    nape: 0.6,
    top(ctx, h) {
      ctx.beginPath();
      for (const a of CURLS) {
        const x = Math.cos(a) * h.r * 0.95;
        const y = Math.sin(a) * h.r * 0.95;
        ctx.moveTo(x + h.r * 0.3, y);
        ctx.arc(x, y, h.r * 0.3, 0, TAU);
      }
      paint(ctx, h);
    },
    front(ctx, h) {
      cap(ctx, h, 0.15, 0.15, 0.6, F_CURLY);
      rect(ctx, -h.r * 0.35, -h.r * 0.75, 1.4, 1.4, h.light);
      rect(ctx, h.r * 0.2, -h.r * 0.68, 1.4, 1.4, h.light);
    },
  },
  long: {
    nape: 1.1,
    overFromBehind: true,
    back(ctx, h, facing) {
      const { r } = h;
      const x = facing === "left" ? r * 0.2 : facing === "right" ? -r * 0.2 : 0;
      ctx.beginPath();
      drape(ctx, h, x, facing === "up" ? 1.45 : 1.15, 1.12);
      if (facing === "up") {
        rect(ctx, -r * 0.35, r * 0.2, 0.8, r * 1.1, h.dark);
        rect(ctx, r * 0.3, r * 0.3, 0.8, r * 1.0, h.dark);
      }
    },
    front(ctx, h) {
      cap(ctx, h, 0.55, 0.55, 0.9, F_LONG);
      shine(ctx, h, -0.78);
    },
  },
  bob: {
    nape: 0.8,
    overFromBehind: true,
    back(ctx, h, facing) {
      const { r } = h;
      const x = facing === "left" ? r * 0.15 : facing === "right" ? -r * 0.15 : 0;
      drape(ctx, h, x, 0.8, 1.14);
    },
    front(ctx, h) {
      cap(ctx, h, 0.6, 0.6, 0.75, F_BOB);
      shine(ctx, h);
    },
  },
  ponytail: {
    nape: 0.55,
    overFromBehind: true,
    back(ctx, h, facing) {
      const { r } = h;
      ctx.beginPath();
      if (facing === "up") ctx.ellipse(0, r * 0.85, r * 0.28, r * 0.62, 0, 0, TAU);
      else if (facing === "down") ctx.ellipse(r * 0.95, r * 0.35, r * 0.26, r * 0.55, -0.35, 0, TAU);
      else ctx.ellipse(-h.side * r * 1.08, r * 0.2, r * 0.28, r * 0.6, h.side * 0.6, 0, TAU);
      paint(ctx, h);
      if (facing === "up") rect(ctx, -r * 0.2, r * 0.3, r * 0.4, 1.6, "#e5533d");
    },
    front(ctx, h) {
      cap(ctx, h, -0.1, -0.1, 0.45, F_SLEEK);
      shine(ctx, h);
    },
  },
  bun: {
    nape: 0.55,
    back(ctx, h, facing) {
      if (h.capped) return;
      const { r } = h;
      ctx.beginPath();
      ctx.arc(facing === "left" ? r * 0.25 : facing === "right" ? -r * 0.25 : 0, -r * 1.0, r * 0.42, 0, TAU);
      paint(ctx, h);
    },
    front(ctx, h) {
      cap(ctx, h, -0.1, -0.1, 0.45, F_SLEEK);
      shine(ctx, h);
    },
  },
  afro: {
    nape: 0.85,
    back(ctx, h) {
      const { r } = h;
      ctx.fillStyle = h.dark;
      ctx.beginPath();
      for (const a of AFRO) {
        const x = Math.cos(a) * r * 1.12;
        const y = -r * 0.2 + Math.sin(a) * r * 1.12;
        ctx.moveTo(x + r * 0.36, y);
        ctx.arc(x, y, r * 0.36, 0, TAU);
      }
      ctx.fill();
      ctx.fillStyle = h.fill;
      ctx.beginPath();
      for (const a of AFRO) {
        const x = Math.cos(a) * r * 1.08;
        const y = -r * 0.2 + Math.sin(a) * r * 1.08;
        ctx.moveTo(x + r * 0.33, y);
        ctx.arc(x, y, r * 0.33, 0, TAU);
      }
      ctx.moveTo(r * 1.15, -r * 0.2);
      ctx.arc(0, -r * 0.2, r * 1.15, 0, TAU);
      ctx.fill();
      rect(ctx, -h.r * 0.9, -h.r * 1.05, 1.6, 1.6, h.light);
      rect(ctx, h.r * 0.75, -h.r * 0.9, 1.6, 1.6, h.light);
      rect(ctx, -h.r * 0.2, -h.r * 1.4, 1.6, 1.6, h.light);
    },
    front(ctx, h) {
      cap(ctx, h, 0.45, 0.45, 0.85, F_AFRO);
    },
  },
  mohawk: {
    nape: 0.3,
    top(ctx, h) {
      const { r } = h;
      ctx.beginPath();
      if (h.sideways) {
        for (let i = 0; i + 1 < MOHAWK.length; i += 2) ctx.lineTo(MOHAWK[i]! * h.side * r, MOHAWK[i + 1]! * r);
        ctx.closePath();
      } else {
        for (let i = 0; i + 1 < MOHAWK_FRONT.length; i += 2) ctx.lineTo(MOHAWK_FRONT[i]! * r, MOHAWK_FRONT[i + 1]! * r);
        ctx.closePath();
      }
      paint(ctx, h);
    },
    front(ctx, h) {
      ctx.globalAlpha = 0.35;
      cap(ctx, h, -0.3, -0.3, 0.2, F_BUZZ);
      ctx.globalAlpha = 1;
    },
  },
};

/** Behind the head (or, seen from behind, over it for styles that hang down). */
function hairBack(ctx: Ctx, style: HairStyle, h: Hair, facing: LobbyFacing) {
  if (style.back && !(facing === "up" && style.overFromBehind)) style.back(ctx, h, facing);
}

/** Over the head: the back of the head from behind, or the fringe. */
function hairFront(ctx: Ctx, style: HairStyle, h: Hair, facing: LobbyFacing) {
  if (facing === "up") {
    if (style.top && !h.capped) style.top(ctx, h);
    if (style === HAIR.mohawk) {
      ctx.globalAlpha = 0.35;
      backCover(ctx, h, 0.5);
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.roundRect(-h.r * 0.2, -h.r * (h.capped ? 0.9 : 1.25), h.r * 0.4, h.r * (h.capped ? 1.5 : 1.85), h.r * 0.2);
      paint(ctx, h);
      return;
    }
    backCover(ctx, h, style.nape);
    if (style.overFromBehind) style.back?.(ctx, h, facing);
    return;
  }
  if (style.top && !h.capped) style.top(ctx, h);
  style.front?.(ctx, h);
}

// ---------------------------------------------------------------------------------------------
// The drawn face

/** Colours for one drawn face. */
type Face = {
  r: number;
  dx: number;
  /** Lines and pupils: dark on a light head, light on a deep skin tone. */
  ink: string;
  /** Deep skin: pupils get a catch-light so they still read. */
  deep: boolean;
  head: string;
  brow: string;
  hair: string;
  /** Mouth lines: the ink, or light over a dark beard. */
  lips: string;
  /** How shut the eyes are mid-blink, 0 (open) to 1 (`blinkOf`). */
  blink: number;
};

/** Eyes drawn already shut or as lines: a blink would change nothing. */
const NO_BLINK: ReadonlySet<LobbyEyes> = new Set(["happy", "sleepy"]);

/** One eye mid-blink: squeezed shut around its centre, then a soft closed lid. */
function blinkingEye(ctx: Ctx, fc: Face, eyes: LobbyEyes, x: number, y: number, s: number, side: number) {
  if (fc.blink > 0.6) {
    lidArc(ctx, fc, x, y - s * 0.3, s, true);
    return;
  }
  ctx.save();
  ctx.translate(0, y);
  ctx.scale(1, 1 - fc.blink);
  ctx.translate(0, -y);
  EYES[eyes](ctx, fc, x, y, s, side);
  ctx.restore();
}

const PUPIL = "#1a0f0a";
const MOUTH = "#6b1d2a";
const TONGUE = "#f2788f";

function eyeX(fc: Face, side: number) {
  return fc.dx * 1.15 + side * fc.r * (fc.dx === 0 ? 0.36 : 0.3);
}
const EYE_Y = 0.04;

function pupil(ctx: Ctx, fc: Face, x: number, y: number, s: number) {
  dot(ctx, x, y, fc.deep ? s * 1.15 : s, PUPIL);
  // A catch-light keeps a dark pupil readable on deep skin.
  if (fc.deep) rect(ctx, x - s * 0.55, y - s * 0.6, 1, 1, "#fbf5ee");
}

function lidArc(ctx: Ctx, fc: Face, x: number, y: number, s: number, down: boolean) {
  ctx.strokeStyle = fc.ink;
  ctx.lineWidth = 1.3;
  ctx.lineCap = "round";
  ctx.beginPath();
  if (down) ctx.arc(x, y - s * 0.6, s * 1.1, Math.PI * 0.15, Math.PI * 0.85);
  else ctx.arc(x, y + s * 0.6, s * 1.1, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.lineCap = "butt";
}

/** One eye at (x, y); `side` is -1 for the left eye. `s` is the eye's radius. */
const EYES: Record<LobbyEyes, (ctx: Ctx, fc: Face, x: number, y: number, s: number, side: number) => void> = {
  dots(ctx, fc, x, y, s) {
    pupil(ctx, fc, x, y, s);
  },
  round(ctx, fc, x, y, s) {
    dot(ctx, x, y, s * 1.45, "#ffffff");
    ctx.strokeStyle = fc.deep ? "#fbf5ee" : fc.ink;
    ctx.lineWidth = 0.7;
    ctx.stroke();
    dot(ctx, x + fc.dx * 0.12, y + 0.2, s * 0.95, PUPIL);
    rect(ctx, x + fc.dx * 0.12 - s * 0.55, y - s * 0.5, 0.9, 0.9, "#ffffff");
  },
  happy(ctx, fc, x, y, s) {
    lidArc(ctx, fc, x, y, s, false);
  },
  sleepy(ctx, fc, x, y, s) {
    lidArc(ctx, fc, x, y - s * 0.3, s, true);
    rect(ctx, x - s * 1.1, y - s * 0.75, s * 2.2, 1, fc.ink);
  },
  wink(ctx, fc, x, y, s, side) {
    if (side > 0) lidArc(ctx, fc, x, y, s, false);
    else pupil(ctx, fc, x, y, s);
  },
  lashes(ctx, fc, x, y, s, side) {
    pupil(ctx, fc, x, y, s);
    ctx.strokeStyle = fc.ink;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x + side * s * 0.6, y - s * 0.8);
    ctx.lineTo(x + side * s * 1.6, y - s * 1.5);
    ctx.moveTo(x + side * s * 1.0, y - s * 0.2);
    ctx.lineTo(x + side * s * 2.0, y - s * 0.6);
    ctx.stroke();
  },
  wide(ctx, fc, x, y, s) {
    dot(ctx, x, y, s * 1.75, "#ffffff");
    ctx.strokeStyle = fc.deep ? "#fbf5ee" : fc.ink;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    dot(ctx, x + fc.dx * 0.15, y, s * 0.7, PUPIL);
  },
  star(ctx, fc, x, y, s) {
    const o = s * 1.6;
    const i = s * 0.55;
    ctx.fillStyle = "#f2b705";
    ctx.strokeStyle = fc.deep ? "#fbf5ee" : "#8a5a00";
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y - o);
    ctx.lineTo(x + i, y - i);
    ctx.lineTo(x + o, y);
    ctx.lineTo(x + i, y + i);
    ctx.lineTo(x, y + o);
    ctx.lineTo(x - i, y + i);
    ctx.lineTo(x - o, y);
    ctx.lineTo(x - i, y - i);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  },
};

const BROW_Y = -0.36;

const BROWS: Record<Exclude<LobbyBrows, "none">, (ctx: Ctx, fc: Face, x: number, y: number, side: number) => void> = {
  soft(ctx, fc, x, y) {
    ctx.strokeStyle = fc.brow;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(x, y + fc.r * 0.2, fc.r * 0.2, Math.PI * 1.22, Math.PI * 1.78);
    ctx.stroke();
  },
  thick(ctx, fc, x, y) {
    rect(ctx, x - fc.r * 0.17, y - 1, fc.r * 0.34, 2, fc.brow);
  },
  angry(ctx, fc, x, y, side) {
    ctx.strokeStyle = fc.brow;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + side * fc.r * 0.18, y - 1.4);
    ctx.lineTo(x - side * fc.r * 0.16, y + 1);
    ctx.stroke();
  },
  raised(ctx, fc, x, y) {
    ctx.strokeStyle = fc.brow;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(x, y + fc.r * 0.08, fc.r * 0.17, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  },
};

const NOSES: Record<Exclude<LobbyNose, "none">, (ctx: Ctx, fc: Face, x: number, y: number) => void> = {
  dot(ctx, fc, x, y) {
    rect(ctx, x - 0.7, y - 0.5, 1.4, 1.1, shade(fc.head, -0.28));
  },
  button(ctx, fc, x, y) {
    dot(ctx, x, y, fc.r * 0.11, shade(fc.head, -0.12));
    rect(ctx, x - 0.8, y - 0.9, 0.8, 0.8, shade(fc.head, 0.12));
  },
  pointy(ctx, fc, x, y) {
    const dir = fc.dx < 0 ? -1 : 1;
    ctx.strokeStyle = shade(fc.head, -0.32);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y - 2.2);
    ctx.lineTo(x + dir * 1.4, y + 0.8);
    ctx.lineTo(x - dir * 0.5, y + 0.9);
    ctx.stroke();
  },
};

const MOUTHS: Record<LobbyMouth, (ctx: Ctx, fc: Face, x: number, y: number, w: number) => void> = {
  smile(ctx, fc, x, y, w) {
    ctx.strokeStyle = fc.lips;
    ctx.lineWidth = 1.3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(x, y - w * 0.6, w, Math.PI * 0.22, Math.PI * 0.78);
    ctx.stroke();
    ctx.lineCap = "butt";
  },
  grin(ctx, _fc, x, y, w) {
    ctx.fillStyle = MOUTH;
    ctx.beginPath();
    ctx.arc(x, y - w * 0.35, w * 1.05, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    rect(ctx, x - w * 0.85, y - w * 0.35, w * 1.7, w * 0.35, "#ffffff");
  },
  open(ctx, _fc, x, y, w) {
    ctx.fillStyle = MOUTH;
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.6, w * 0.72, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = TONGUE;
    ctx.beginPath();
    ctx.ellipse(x, y + w * 0.35, w * 0.4, w * 0.28, 0, 0, TAU);
    ctx.fill();
  },
  flat(_ctx, fc, x, y, w) {
    rect(_ctx, x - w * 0.7, y - 0.4, w * 1.4, 1.3, fc.lips);
  },
  smirk(ctx, fc, x, y, w) {
    ctx.strokeStyle = fc.lips;
    ctx.lineWidth = 1.3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x - w * 0.8, y);
    ctx.quadraticCurveTo(x + w * 0.2, y + w * 0.45, x + w * 0.9, y - w * 0.45);
    ctx.stroke();
    ctx.lineCap = "butt";
  },
  tongue(ctx, fc, x, y, w) {
    ctx.fillStyle = TONGUE;
    ctx.beginPath();
    ctx.roundRect(x - w * 0.35, y, w * 0.7, w * 0.75, w * 0.3);
    ctx.fill();
    MOUTHS.smile(ctx, fc, x, y, w);
  },
  oh(ctx, fc, x, y, w) {
    ctx.fillStyle = MOUTH;
    ctx.strokeStyle = fc.lips;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(x, y + 0.3, w * 0.4, w * 0.48, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
  },
};

const FRECKLES = [-0.1, -0.04, 0.06, 0.05, -0.02, 0.12] as const;

const CHEEKS: Record<Exclude<LobbyCheeks, "none">, (ctx: Ctx, fc: Face, x: number, y: number) => void> = {
  blush(ctx, fc, x, y) {
    ctx.fillStyle = "rgba(240,100,130,0.38)";
    ctx.beginPath();
    ctx.ellipse(x, y, fc.r * 0.17, fc.r * 0.1, 0, 0, TAU);
    ctx.fill();
  },
  freckles(ctx, fc, x, y) {
    const c = shade(fc.head, -0.25);
    for (let i = 0; i + 1 < FRECKLES.length; i += 2)
      rect(ctx, x + FRECKLES[i]! * fc.r * 2 - 0.45, y + FRECKLES[i + 1]! * fc.r * 2 - 0.45, 0.9, 0.9, c);
  },
};

const STUBBLE = [
  -0.62, 0.42, -0.5, 0.58, -0.34, 0.7, -0.16, 0.78, 0, 0.8, 0.16, 0.78, 0.34, 0.7, 0.5, 0.58, 0.62, 0.42, -0.42, 0.5,
  -0.24, 0.62, 0.24, 0.62, 0.42, 0.5, -0.08, 0.68, 0.08, 0.68,
] as const;

function moustache(ctx: Ctx, fc: Face, x: number) {
  ctx.fillStyle = fc.hair;
  ctx.beginPath();
  ctx.ellipse(x - fc.r * 0.15, fc.r * 0.33, fc.r * 0.19, fc.r * 0.085, 0.3, 0, TAU);
  ctx.ellipse(x + fc.r * 0.15, fc.r * 0.33, fc.r * 0.19, fc.r * 0.085, -0.3, 0, TAU);
  ctx.fill();
}

/** In the hair colour, under the mouth. */
const BEARDS: Record<Exclude<LobbyBeard, "none">, (ctx: Ctx, fc: Face) => void> = {
  stubble(ctx, fc) {
    ctx.globalAlpha = 0.55;
    for (let i = 0; i + 1 < STUBBLE.length; i += 2)
      rect(ctx, fc.dx * 0.8 + STUBBLE[i]! * fc.r - 0.5, STUBBLE[i + 1]! * fc.r - 0.5, 1, 1, fc.hair);
    ctx.globalAlpha = 1;
  },
  moustache(ctx, fc) {
    moustache(ctx, fc, fc.dx * 1.15);
  },
  goatee(ctx, fc) {
    const x = fc.dx * 1.15;
    moustache(ctx, fc, x);
    ctx.beginPath();
    ctx.roundRect(x - fc.r * 0.17, fc.r * 0.64, fc.r * 0.34, fc.r * 0.3, 1.5);
    ctx.fill();
  },
  beard(ctx, fc) {
    const { r } = fc;
    const x = fc.dx * 1.15;
    ctx.fillStyle = fc.hair;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.02, Math.PI - 0.12, 0.12, true);
    ctx.lineTo(x + r * 0.62, r * 0.16);
    ctx.quadraticCurveTo(x + r * 0.5, r * 0.66, x, r * 0.68);
    ctx.quadraticCurveTo(x - r * 0.5, r * 0.66, x - r * 0.62, r * 0.16);
    ctx.closePath();
    ctx.fill();
    moustache(ctx, fc, x);
  },
};

function drawDrawnFace(ctx: Ctx, a: LobbyAvatar, fc: Face) {
  const { r, dx } = fc;
  const s = r * 0.13;
  const ey = r * EYE_Y;
  if (a.cheeks !== "none")
    for (const side of SIDES) CHEEKS[a.cheeks](ctx, fc, eyeX(fc, side) + side * r * 0.2, r * 0.32);
  if (a.beard !== "none") BEARDS[a.beard](ctx, fc);
  const blinking = fc.blink > 0 && !NO_BLINK.has(a.eyes);
  for (const side of SIDES) {
    // A wink keeps its closed eye; only the open one blinks.
    if (blinking && !(a.eyes === "wink" && side > 0)) blinkingEye(ctx, fc, a.eyes, eyeX(fc, side), ey, s, side);
    else EYES[a.eyes](ctx, fc, eyeX(fc, side), ey, s, side);
  }
  if (a.brows !== "none") for (const side of SIDES) BROWS[a.brows](ctx, fc, eyeX(fc, side), r * BROW_Y, side);
  if (a.nose !== "none") NOSES[a.nose](ctx, fc, dx * 1.3, r * 0.24);
  MOUTHS[a.mouth](ctx, fc, dx * 1.2, r * 0.5, r * 0.26);
}

/** The face inside the head: photo (clipped), emoji, initials or drawn. Nothing from behind. */
function drawFace(ctx: Ctx, f: Figure, r: number, dx: number, fc: Face | null) {
  if (f.facing === "up") return;
  const { face } = f.avatar;
  if (face === "drawn") {
    if (fc) drawDrawnFace(ctx, f.avatar, fc);
    return;
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (face === "photo") {
    const image = f.photos.get(f.photo);
    if (image) {
      ctx.save();
      headPath(ctx, f.avatar.shape, r - 1);
      ctx.clip();
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      ctx.drawImage(
        image,
        (image.naturalWidth - side) / 2,
        (image.naturalHeight - side) / 2,
        side,
        side,
        -r,
        -r,
        r * 2,
        r * 2,
      );
      ctx.restore();
      return;
    }
  }
  if (face === "initials" || face === "photo") {
    ctx.fillStyle = f.avatar.skin && lum(f.avatar.skin) > 0.55 ? "#3b2a1f" : "#fff";
    ctx.font = canvasFont(f.font, r * 0.9, 700);
    ctx.fillText(f.initials, dx, 1);
    return;
  }
  ctx.font = canvasFont(f.font, r * 1.2);
  ctx.fillText(face, dx, 1.5);
}

// ---------------------------------------------------------------------------------------------
// Life: stride, squash and stretch, breath, blinks and lean

/** A stride squashes the body this share of its height on each footfall and stretches it as much mid-step. */
export const SQUASH = 0.045;
/** Breathing swells a standing or seated body this share of its height. */
const BREATH = 0.014;
const BREATH_MS = 760;
/** Milliseconds per radian of the stride: one full left-right cycle is about 0.57 s. */
const STRIDE_MS = 90;
/** Each person blinks once in every window this long, at a moment of its own... */
export const BLINK_EVERY_MS = 4200;
/** ...and a blink lasts this long, shutting and opening again. */
export const BLINK_MS = 150;
/** The most a figure leans (radians), walking sideways at full speed. */
export const LEAN_MAX = 0.09;
/** Where standing shoes meet the floor: squash and lean pivot here so the feet stay planted. */
const FEET_Y = LEG_TOP + LEG_H + SOLE_DROP;

/** A stable 32-bit seed for a person (their `sub`), so their stride, breath and blinks are their own. */
export function figureSeed(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A well-mixed number in [0, 1) from a seed and a counter. Pure, allocation free. */
function unit(seed: number, k: number): number {
  let h = Math.imul(seed ^ Math.imul(k | 0, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** The stride at `now`, -1 to 1: one foot forward, then the other. Each seed walks at its own phase. */
export function walkStep(now: number, seed: number): number {
  return Math.sin(now / STRIDE_MS + unit(seed, 1) * TAU);
}

/** How far the head bobs for a stride (see `headY`). */
export const strideBob = (step: number): number => Math.abs(step) * 1.5;

/** Height scale for a stride: `1 - SQUASH` as a foot lands (step 0), `1 + SQUASH` mid-step. */
export function squashOf(step: number): number {
  return 1 + SQUASH * (Math.min(1, Math.abs(step)) * 2 - 1);
}

/** Height scale for a slow breath, never more than `BREATH` either way. */
export function breathOf(now: number, seed: number): number {
  return 1 + BREATH * Math.sin(now / BREATH_MS + unit(seed, 2) * TAU);
}

/**
 * How shut the eyes are at `now`, 0 to 1. Each `BLINK_EVERY_MS` window holds one blink at a time
 * picked from the seed and the window, so the rhythm is irregular, differs per person, and is the
 * same on every screen. A clock at 0 or below (a still thumbnail) never blinks.
 */
export function blinkOf(now: number, seed: number): number {
  if (!(now > 0)) return 0;
  const t = now + unit(seed, 3) * BLINK_EVERY_MS;
  const slot = Math.floor(t / BLINK_EVERY_MS);
  const start = BLINK_EVERY_MS * (0.1 + unit(seed, slot + 4) * 0.75);
  const u = (t - slot * BLINK_EVERY_MS - start) / BLINK_MS;
  return u <= 0 || u >= 1 ? 0 : 1 - Math.abs(u * 2 - 1);
}

type Life = { x: number; y: number; vx: number; lean: number; seen: number };
/** Per person (by key): where they were drawn last and how they lean. Forgotten after `FORGET_MS` unseen. */
const lives = new Map<string, Life>();
const FORGET_MS = 10_000;
let sweepAt = 0;

/**
 * The lean for `key` drawn at (`x`, `y`) this frame: into their sideways speed, eased, so a turn
 * swings through upright to the other side. `still` (seated, reduced motion) eases back upright.
 * A jump (a seat, a door) does not count as speed.
 */
export function leanFor(key: string, x: number, y: number, dtMs: number, now: number, still: boolean): number {
  let life = lives.get(key);
  if (!life) {
    life = { x, y, vx: 0, lean: 0, seen: now };
    lives.set(key, life);
  }
  const dx = x - life.x;
  const jumped = Math.abs(dx) > 40 || Math.abs(y - life.y) > 40;
  life.vx = damp(life.vx, jumped ? 0 : (dx / Math.max(1, dtMs)) * 1000, 12, dtMs);
  const target = still ? 0 : Math.max(-1, Math.min(1, life.vx / WALK_SPEED)) * LEAN_MAX;
  life.lean = damp(life.lean, target, 9, dtMs);
  if (Math.abs(life.lean) < 0.0005) life.lean = 0;
  life.x = x;
  life.y = y;
  life.seen = now;
  if (now >= sweepAt) {
    sweepAt = now + FORGET_MS / 2;
    for (const [k, other] of lives) if (now - other.seen > FORGET_MS) lives.delete(k);
  }
  return life.lean;
}

const HEAD_SHADE = "rgba(20,10,30,0.13)";

/**
 * Roundness on the head: a soft crescent of shade on the side away from the light (lower right),
 * inside the head for every shape. The lit side keeps the existing shine. Flat, so it stays cheap.
 */
function shadeHead(ctx: Ctx) {
  ctx.fillStyle = HEAD_SHADE;
  ctx.beginPath();
  ctx.arc(0, 0, HEAD_R - 0.4, -0.15 * Math.PI, 0.85 * Math.PI);
  ctx.arc(-HEAD_R * 0.17, -HEAD_R * 0.2, HEAD_R * 0.98, 0.85 * Math.PI, -0.15 * Math.PI, true);
  ctx.fill();
}

const SHADOW_PX = 96;
/** The contact shadow, painted once as a small soft sprite: a gradient fill per person is too slow on a weak CPU. */
let shadowSprite: HTMLCanvasElement | null | undefined;

function contactSprite(ctx: Ctx): HTMLCanvasElement | null {
  if (shadowSprite !== undefined) return shadowSprite;
  const doc = (ctx.canvas as HTMLCanvasElement | undefined)?.ownerDocument;
  const canvas = typeof doc?.createElement === "function" ? doc.createElement("canvas") : null;
  const c = canvas?.getContext("2d") ?? null;
  if (!canvas || !c) return (shadowSprite = null);
  canvas.width = SHADOW_PX;
  canvas.height = SHADOW_PX;
  const half = SHADOW_PX / 2;
  const g = c.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0, "rgba(16,10,24,0.44)");
  g.addColorStop(0.5, "rgba(16,10,24,0.26)");
  g.addColorStop(1, "rgba(16,10,24,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, SHADOW_PX, SHADOW_PX);
  return (shadowSprite = canvas);
}

/**
 * The soft contact shadow under a standing or seated figure, feet at the origin: dark in the middle,
 * fading out at the rim, shrinking a little while the body is `lift` units off the ground. Without
 * a canvas to paint the sprite on (tests), a flat ellipse.
 */
export function drawContactShadow(ctx: Ctx, lift = 0) {
  const k = 1 - Math.min(0.3, Math.max(0, lift) * 0.05);
  const w = R * 0.95 * k;
  const h = R * 0.34 * k;
  const sprite = contactSprite(ctx);
  if (sprite) {
    // The room art turns smoothing off; the shadow needs it to stay soft. (Cheaper than save/restore.)
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sprite, -w, R * 0.78 - h, w * 2, h * 2);
    ctx.imageSmoothingEnabled = smooth;
    return;
  }
  ctx.fillStyle = "rgba(16,10,24,0.22)";
  ctx.beginPath();
  ctx.ellipse(0, R * 0.78, w * 0.85, h * 0.85, 0, 0, TAU);
  ctx.fill();
}

// ---------------------------------------------------------------------------------------------

/** Draws the figure with its feet at the current origin. */
export function drawFigure(ctx: Ctx, f: Figure) {
  const { avatar, seated, walking, now, reducedMotion, facing } = f;
  const seed = f.seed ?? 0;
  const t = reducedMotion ? 0 : now;
  const striding = walking && !seated && !reducedMotion;
  const step = striding ? walkStep(now, seed) : 0;
  const bob = striding ? strideBob(step) : 0;
  const body = avatar.color;
  const cloth = avatar.outfit_color ?? body;
  const hy = headY(seated, bob);
  const side = facing === "left" ? -1 : 1;
  const sideways = facing === "left" || facing === "right";
  const faceDx = facing === "left" ? -HEAD_R * 0.18 : facing === "right" ? HEAD_R * 0.18 : 0;
  const drawn = avatar.face === "drawn";
  // The head's own colour: the skin tone, or the body colour (lightened behind a drawn face so
  // its dark features read).
  const head = avatar.skin ?? (drawn ? lighten(body, 0.5) : body);

  if (avatar.aura !== "none") {
    ctx.save();
    AURAS[avatar.aura](ctx, f, t);
    ctx.restore();
  }

  if (avatar.pet !== "none") {
    const hop = walking && !reducedMotion ? Math.abs(Math.sin(now / 110)) * 2.5 : 0;
    ctx.save();
    ctx.translate(-side * R * 1.45, R * 0.75 - hop);
    if (side < 0) ctx.scale(-1, 1);
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.beginPath();
    ctx.ellipse(0, 2 + hop, 7, 2.2, 0, 0, TAU);
    ctx.fill();
    PETS[avatar.pet](ctx, t);
    ctx.restore();
  }

  // Squash and stretch on the stride, a breath at rest, a lean into the walk: one transform about
  // the feet (or the seat), so every part below follows and the feet stay planted.
  ctx.save();
  ctx.lineJoin = "round";
  if (!reducedMotion) {
    const sy = striding ? squashOf(step) : breathOf(now, seed);
    const lean = f.lean ?? 0;
    const pivot = seated ? SEATED_GROUND : FEET_Y;
    ctx.translate(0, pivot);
    if (lean !== 0) ctx.rotate(lean);
    ctx.scale(1 / Math.sqrt(sy), sy);
    ctx.translate(0, -pivot);
  }

  const t0: Torso = {
    x: -R * 0.62,
    y: (seated ? -R * 0.2 : -R * 0.25) - bob,
    w: R * 1.24,
    h: seated ? R * 0.75 : TORSO_H,
    colour: cloth,
    dark: shade(cloth, -0.3),
    light: shade(cloth, 0.18),
    skin: avatar.skin,
    bare: avatar.skin ?? body,
  };
  const extra = avatar.extra === "none" ? null : EXTRAS[avatar.extra];
  const fromBehind = facing === "up";
  const backOnTop = fromBehind && extra?.onTopFromBehind === true;

  if (extra?.low && !backOnTop) extra.back?.(ctx, t0, hy);
  if (!seated) drawLegs(ctx, avatar, t0, step, facing);
  if (avatar.outfit === "hoodie" && !fromBehind) {
    ctx.fillStyle = t0.dark;
    ctx.beginPath();
    ctx.arc(0, hy + 2, HEAD_R * 1.12, 0, TAU);
    ctx.fill();
  }
  if (!backOnTop && !extra?.low) extra?.back?.(ctx, t0, hy);
  OUTFITS[avatar.outfit](ctx, t0);
  if (seated) drawSeatedLegs(ctx, avatar, t0, facing);
  if (backOnTop) extra?.back?.(ctx, t0, hy);
  extra?.front?.(ctx, t0, hy, facing);

  const style = avatar.hair === "none" ? null : HAIR[avatar.hair];
  const hair: Hair | null = style
    ? {
        r: HEAD_R,
        rr: avatar.shape === "blob" ? HEAD_R * 1.17 : HEAD_R + 1,
        side,
        sideways,
        capped: HAT_COVERS.has(avatar.hat),
        fill: avatar.hair_color,
        dark: shade(avatar.hair_color, -0.22),
        light: shade(avatar.hair_color, 0.2),
      }
    : null;

  ctx.save();
  ctx.translate(0, hy);
  if (style && hair) hairBack(ctx, style, hair, facing);
  ears(ctx, avatar.shape, HEAD_R, shade(head, -0.12));
  if (head === body) {
    ctx.fillStyle = fromBehind ? shade(body, 0.02) : shade(body, 0.12);
    ctx.strokeStyle = shade(body, -0.3);
  } else {
    ctx.fillStyle = fromBehind ? shade(head, -0.04) : head;
    ctx.strokeStyle = shade(head, -0.3);
  }
  ctx.lineWidth = OUTLINE;
  headPath(ctx, avatar.shape, HEAD_R);
  ctx.fill();
  ctx.stroke();
  shadeHead(ctx);
  if (!fromBehind) {
    ctx.fillStyle = shade(head, head === body ? 0.24 : 0.08);
    ctx.beginPath();
    ctx.ellipse(-HEAD_R * 0.45, -HEAD_R * 0.45, HEAD_R * 0.24, HEAD_R * 0.13, -0.75, 0, TAU);
    ctx.fill();
  }
  if (style && hair) hairFront(ctx, style, hair, facing);
  let fc: Face | null = null;
  if (drawn && !fromBehind) {
    const deep = lum(head) < 0.36;
    const ink = deep ? "#fbeee2" : "#2b1b14";
    fc = {
      r: HEAD_R,
      dx: faceDx,
      ink,
      deep,
      head,
      brow: Math.abs(lum(avatar.hair_color) - lum(head)) > 0.3 ? avatar.hair_color : deep ? PUPIL : ink,
      hair: avatar.hair_color,
      lips: avatar.beard !== "none" && avatar.beard !== "stubble" && lum(avatar.hair_color) < 0.35 ? "#fbeee2" : ink,
      // Blinking stays under reduced motion: it is small and keeps the room from looking frozen.
      blink: blinkOf(now, seed),
    };
  }
  drawFace(ctx, f, HEAD_R, faceDx, fc);
  extra?.head?.(ctx, HEAD_R, faceDx, facing);
  if (avatar.glasses !== "none" && !fromBehind) GLASSES[avatar.glasses](ctx, HEAD_R, faceDx);
  if (avatar.hat !== "none") HATS[avatar.hat](ctx, HEAD_R, side, facing);
  ctx.restore();
  extra?.over?.(ctx, t0, hy);
  ctx.restore();
}
