import {
  AVATAR_RADIUS,
  type LobbyAura,
  type LobbyAvatar,
  type LobbyEmote,
  type LobbyExtra,
  type LobbyFacing,
  type LobbyGlasses,
  type LobbyHat,
  type LobbyOutfit,
  type LobbyPants,
  type LobbyPet,
  type LobbyShoes,
  WALK_SPEED,
} from "@plaza/contracts";
import {
  drawDrawnFace,
  faceOf,
  HAIR,
  hairBack,
  hairFront,
  hairOf,
  humanEars,
  profileEar,
  type Face,
} from "./figure-head";
import { HIDES_EARS, HIDES_HAIR, NEW_EXTRAS, NEW_GLASSES, NEW_HATS } from "./figure-wear";
import { damp } from "./interp";
import { canvasFont } from "./lobby-font";
import type { PhotoCache } from "./photo-cache";

import {
  alpha,
  ball,
  capsule,
  drawSprite,
  lighten,
  lightPass,
  LookCache,
  lum,
  paintSprite,
  pixelScale,
  shade,
  spriteScale,
  type Box,
  type Look,
} from "./figure-kit";
import { onCanvasReset } from "./canvas-reset";
import { limb, smoothstep, twoBoneIK } from "./procedural";

export { shade } from "./figure-kit";

/**
 * One character, drawn around its feet at (0, 0) in lobby units: aura, pet, legs, outfit, head,
 * hair, face, glasses, hat and the rest. The room canvas and the customiser preview both draw with
 * it, so what you pick is exactly what the room shows. Each part is a table entry, not a branch in
 * the body, so adding a hat is adding a row.
 *
 * The model (phase 2c, after the upgraded-canvas prototype): a large round head with soft radial
 * shading, a compact rounded torso, short round-capped limbs with hands and rounded shoes, one
 * light from the upper left over everything, a little shade under the chin and the hem.
 *
 * Cost: the parts that do not move (head with hair, face, glasses and hat; torso with outfit and
 * extras) are painted once per look, facing and pose into small sprites at the screen's pixel
 * scale (`figure-kit.ts`), so their gradients cost nothing per frame. Per frame a figure is two or
 * three `drawImage` calls plus its swinging limbs: a few round-capped strokes and ellipses. Where no
 * canvas can be made (tests, very old browsers) the same painters draw straight onto the context.
 *
 * The figure is alive (see "Life" near the end): it squashes and stretches as it walks, swings its
 * arms and legs, leans into where it is going, breathes while standing or sitting and blinks now
 * and then. All of it is a pure function of the clock and a per-person `seed`, so peers never move
 * in lockstep and every screen shows the same person the same way. Reduced motion keeps only the
 * blink.
 */

const R = AVATAR_RADIUS;
export const HEAD_R = R * 0.72;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;

/** A passing expression from an emote (or sleep), shown on a drawn face. */
export type FigureMood = "happy" | "laugh" | "surprised" | "sad" | "angry" | "sleep";
const MOODS: readonly FigureMood[] = ["happy", "laugh", "surprised", "sad", "angry", "sleep"];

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
  /** An expression on a drawn face while an emote plays (`emoteMood`); none when omitted. */
  mood?: FigureMood | null;
  /** Both hands on a putter's grip at this point (feet at the origin), standing only (mini golf). */
  grip?: { x: number; y: number } | null;
  /**
   * Which sprite pool to use: the room's (default) or the customiser thumbnails' own, so a grid of
   * thirty hat previews never pushes the people in the room out of their cache.
   */
  pool?: "room" | "thumb";
  /**
   * The blended pose from the animation layer (`figure-anim.ts`): stride, sitting, gestures, hands
   * reaching for things, a crouch and pedalling. Without it the figure animates from the clock
   * alone (`walking`, `seated`, `grip`), as the customiser and the receptionist's tests do.
   */
  pose?: FigurePose | null;
};

/** An arm gesture: one arm (or both) replaces its resting arm, never adds to it. */
export type GestureKind = "wave" | "high-five" | "pat" | "cheer" | "salute" | "clap";

/**
 * Everything about a figure's pose that blends: numbers only, so a crossfade or a spring can move
 * any of it continuously. Hands are in figure space (feet at the origin); `lx`/`ly` is the hand on
 * the screen's left from the front (the far hand side on), `rx`/`ry` the other.
 */
export type FigurePose = {
  /** Stride strength 0..1 and the stride's phase in radians: the step is `sin(phase) * stride`. */
  stride: number;
  phase: number;
  /** 0 standing, 1 seated; between, the head travels smoothly from one height to the other. */
  sit: number;
  /** The arm gesture playing, how far it has blended in (0..1) and how long it has played (ms). */
  gesture: GestureKind | null;
  gestureK: number;
  gestureMs: number;
  /** How far the hands have moved to `lx, ly, rx, ry` (0 resting, 1 there). */
  reach: number;
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  /** Hips lowered this far with the feet planted (a squat): the knees bend. */
  crouch: number;
  /** Feet on pedals (0..1) turning at `pedalPhase` radians. */
  pedal: number;
  pedalPhase: number;
};

export const restPose = (): FigurePose => ({
  stride: 0,
  phase: 0,
  sit: 0,
  gesture: null,
  gestureK: 0,
  gestureMs: 0,
  reach: 0,
  lx: 0,
  ly: 0,
  rx: 0,
  ry: 0,
  crouch: 0,
  pedal: 0,
  pedalPhase: 0,
});

type Ctx = CanvasRenderingContext2D;

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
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
export type Torso = {
  x: number;
  y: number;
  w: number;
  h: number;
  colour: string;
  dark: string;
  light: string;
  /** The soft edge round the torso: its dark shade, half see-through. */
  line: string;
  /** Hands and wrists; null keeps the original handless sleeves. */
  skin: string | null;
  /** Bare arms and legs: the skin tone, or the body colour without one. */
  bare: string;
};

const CREAM = "#f4f1ea";
const GOLD = "#e0a526";

/** Thin, soft edge for the torso and head: enough to read against the floor, not a cartoon rim. */
const OUTLINE = 0.9;
/** The torso's corners: round shoulders, a softer hem. */
const TORSO_CORNERS = [R * 0.42, R * 0.42, R * 0.26, R * 0.26];

/** Cloth lit from above: a touch lighter at the shoulders, deeper toward the hem. */
function clothFill(ctx: Ctx, t: Torso, fill: string, y0 = t.y, y1 = t.y + t.h): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, shade(fill, 0.1));
  g.addColorStop(0.6, fill);
  g.addColorStop(1, shade(fill, -0.14));
  return g;
}

function torso(ctx: Ctx, t: Torso, fill: string) {
  ctx.fillStyle = clothFill(ctx, t, fill);
  ctx.strokeStyle = t.line;
  ctx.lineWidth = OUTLINE;
  ctx.beginPath();
  ctx.roundRect(t.x, t.y, t.w, t.h, TORSO_CORNERS);
  ctx.fill();
  ctx.stroke();
}

/** A soft fold down the far side of the torso, so the box reads as a body. */
function fold(ctx: Ctx, t: Torso, colour = t.dark) {
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(t.x + t.w - 4.2, t.y + 3, 2.2, t.h - 5, 1.1);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/**
 * The sleeves of each outfit, drawn on the live arms: how much of the arm they cover (0 bare,
 * 0.5 short, 0.88 to the wrist), their colour (`cloth` for the outfit colour) and a cuff.
 */
/** A colour by name: the outfit colour (`cloth`), its dark shade, a lace tint, or a fixed hex. */
type Swatch = "cloth" | "dark" | "lace" | `#${string}`;
type Sleeve = { cover: number; fill: Swatch; cuff: Swatch | null };
const SHORT = 0.5;
const LONG = 0.88;
const SLEEVES: Record<LobbyOutfit, Sleeve> = {
  tee: { cover: SHORT, fill: "cloth", cuff: null },
  hoodie: { cover: LONG, fill: "cloth", cuff: "dark" },
  shirt: { cover: SHORT, fill: "cloth", cuff: null },
  suit: { cover: LONG, fill: "cloth", cuff: CREAM },
  dress: { cover: 0.28, fill: "cloth", cuff: null },
  overalls: { cover: SHORT, fill: CREAM, cuff: null },
  jacket: { cover: LONG, fill: "cloth", cuff: null },
  polo: { cover: SHORT, fill: "cloth", cuff: "dark" },
  sweater: { cover: LONG, fill: "cloth", cuff: "dark" },
  batik: { cover: SHORT, fill: "cloth", cuff: "dark" },
  vest: { cover: LONG, fill: CREAM, cuff: "#d9d3c7" },
  labcoat: { cover: LONG, fill: "#fbfaf6", cuff: "#c9c4b8" },
  tank: { cover: 0, fill: "cloth", cuff: null },
  cheongsam: { cover: SHORT, fill: "cloth", cuff: GOLD },
  koko: { cover: LONG, fill: "cloth", cuff: "dark" },
  kebaya: { cover: LONG, fill: "cloth", cuff: "lace" },
  turtleneck: { cover: LONG, fill: "cloth", cuff: "dark" },
  blouse: { cover: 0.62, fill: "cloth", cuff: "lace" },
  cardigan: { cover: LONG, fill: "cloth", cuff: "dark" },
  flannel: { cover: LONG, fill: "cloth", cuff: "dark" },
  stripes: { cover: SHORT, fill: "cloth", cuff: CREAM },
  jersey: { cover: SHORT, fill: "cloth", cuff: CREAM },
  denim: { cover: LONG, fill: "#4a6fa5", cuff: "#3a5784" },
  puffer: { cover: LONG, fill: "cloth", cuff: "dark" },
  apron: { cover: SHORT, fill: CREAM, cuff: null },
  raincoat: { cover: LONG, fill: "cloth", cuff: "dark" },
};

const OUTFITS: Record<LobbyOutfit, (ctx: Ctx, t: Torso) => void> = {
  tee(ctx, t) {
    torso(ctx, t, t.colour);
    fold(ctx, t);
  },
  hoodie(ctx, t) {
    torso(ctx, t, t.colour);
    fold(ctx, t);
    // The kangaroo pocket: a soft pouch a shade deeper, with a seam and open sides.
    const px = t.x + t.w * 0.22;
    const py = t.y + t.h * 0.56;
    const pw = t.w * 0.56;
    const ph = t.h * 0.3;
    ctx.fillStyle = shade(t.colour, -0.07);
    ctx.beginPath();
    ctx.moveTo(px + 2, py);
    ctx.lineTo(px + pw - 2, py);
    ctx.quadraticCurveTo(px + pw + 0.5, py + ph * 0.5, px + pw, py + ph);
    ctx.lineTo(px, py + ph);
    ctx.quadraticCurveTo(px - 0.5, py + ph * 0.5, px + 2, py);
    ctx.fill();
    ctx.strokeStyle = alpha(t.dark, 0.55);
    ctx.lineWidth = 0.6;
    ctx.stroke();
    // Drawstrings with aglets.
    for (const dx of [-2.2, 2.2]) {
      rect(ctx, t.x + t.w / 2 + dx - 0.45, t.y + 0.5, 0.9, t.h * 0.34, CREAM);
      rect(ctx, t.x + t.w / 2 + dx - 0.6, t.y + t.h * 0.34, 1.2, 1.2, "#c9c4b8");
    }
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
    // A bodice with round shoulders flaring into a soft A-line skirt with a curved hem.
    const hem = t.y + t.h + 3.5;
    ctx.fillStyle = clothFill(ctx, t, t.colour, t.y, hem);
    ctx.strokeStyle = t.line;
    ctx.lineWidth = OUTLINE;
    ctx.beginPath();
    ctx.moveTo(t.x + 2.5, t.y + 4);
    ctx.quadraticCurveTo(t.x + 2.5, t.y, t.x + 7, t.y);
    ctx.lineTo(t.x + t.w - 7, t.y);
    ctx.quadraticCurveTo(t.x + t.w - 2.5, t.y, t.x + t.w - 2.5, t.y + 4);
    ctx.quadraticCurveTo(t.x + t.w + 1, t.y + t.h * 0.7, t.x + t.w + 4, hem - 1);
    ctx.quadraticCurveTo(t.x + t.w / 2, hem + 2.2, t.x - 4, hem - 1);
    ctx.quadraticCurveTo(t.x - 1, t.y + t.h * 0.7, t.x + 2.5, t.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = t.light;
    ctx.beginPath();
    ctx.roundRect(t.x + 1, t.y + t.h * 0.35, t.w - 2, 1.8, 0.9);
    ctx.fill();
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
    rect(ctx, t.x + t.w * 0.38 - 1, t.y, 1.2, t.h, t.light);
  },
  polo(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, t.colour);
    fold(ctx, t);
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
    ctx.fillStyle = clothFill(ctx, t, "#fbfaf6", t.y, t.y + t.h + 2);
    ctx.strokeStyle = alpha(grey, 0.8);
    ctx.lineWidth = OUTLINE;
    ctx.beginPath();
    ctx.roundRect(t.x - 0.5, t.y, t.w + 1, t.h + 2, TORSO_CORNERS);
    ctx.fill();
    ctx.stroke();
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
    ctx.fillStyle = clothFill(ctx, t, t.colour);
    ctx.strokeStyle = t.line;
    ctx.lineWidth = OUTLINE;
    ctx.beginPath();
    ctx.roundRect(t.x + 1.5, t.y, t.w - 3, t.h, TORSO_CORNERS);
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
  // Phase 3.
  turtleneck(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, t.colour);
    fold(ctx, t);
    // The rolled neck, and ribbing at the hem.
    ctx.fillStyle = clothFill(ctx, t, t.colour, t.y - 2.5, t.y + 1.5);
    ctx.beginPath();
    ctx.roundRect(cx - t.w * 0.24, t.y - 2.5, t.w * 0.48, 3.6, 1.6);
    ctx.fill();
    ctx.strokeStyle = alpha(t.dark, 0.5);
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (let i = 1; i < 6; i++) {
      const x = cx - t.w * 0.24 + (t.w * 0.48 * i) / 6;
      ctx.moveTo(x, t.y - 2);
      ctx.lineTo(x, t.y + 0.8);
    }
    for (let i = 1; i < 10; i++) {
      const x = t.x + (t.w * i) / 10;
      ctx.moveTo(x, t.y + t.h - 2.2);
      ctx.lineTo(x, t.y + t.h - 0.6);
    }
    ctx.stroke();
  },
  blouse(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, t.colour);
    fold(ctx, t);
    // A round Peter Pan collar and a row of pearl buttons.
    ctx.fillStyle = CREAM;
    ctx.strokeStyle = alpha(t.dark, 0.4);
    ctx.lineWidth = 0.5;
    for (const side of SIDES) {
      ctx.beginPath();
      ctx.ellipse(cx + side * 2.6, t.y + 1.2, 3, 2, side * 0.35, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    for (let i = 0; i < 3; i++) dot(ctx, cx, t.y + t.h * (0.35 + i * 0.2), 0.7, CREAM);
    // A gathered waist.
    ctx.strokeStyle = alpha(t.dark, 0.35);
    ctx.beginPath();
    for (let i = 1; i < 7; i++) {
      const x = t.x + (t.w * i) / 7;
      ctx.moveTo(x, t.y + t.h * 0.72);
      ctx.lineTo(x + 0.4, t.y + t.h - 0.8);
    }
    ctx.stroke();
  },
  cardigan(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, CREAM);
    // Two knitted fronts over a cream tee, open in a V, with buttons and pockets.
    ctx.fillStyle = clothFill(ctx, t, t.colour);
    ctx.beginPath();
    for (const side of SIDES) {
      const edge = side < 0 ? t.x : t.x + t.w;
      ctx.moveTo(edge, t.y + 3);
      ctx.quadraticCurveTo(edge, t.y, cx + side * 4.5, t.y);
      ctx.lineTo(cx + side * 1.2, t.y + t.h * 0.5);
      ctx.lineTo(cx + side * 1.2, t.y + t.h);
      ctx.lineTo(edge + -side * 2, t.y + t.h);
      ctx.quadraticCurveTo(edge, t.y + t.h, edge, t.y + t.h - 2);
    }
    ctx.fill();
    ctx.strokeStyle = t.line;
    ctx.lineWidth = 0.6;
    ctx.stroke();
    for (let i = 0; i < 3; i++) dot(ctx, cx - 2.4, t.y + t.h * (0.55 + i * 0.15), 0.6, t.light);
    for (const side of SIDES) {
      ctx.strokeStyle = alpha(t.dark, 0.6);
      ctx.strokeRect(cx + side * t.w * 0.3 - 2.2, t.y + t.h * 0.62, 4.4, 3.2);
    }
  },
  flannel(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, t.colour);
    // A tartan check: dark bands both ways and a thin light line.
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(t.x, t.y, t.w, t.h, TORSO_CORNERS);
    ctx.clip();
    ctx.fillStyle = alpha(t.dark, 0.45);
    for (let x = t.x + 1; x < t.x + t.w; x += 5) ctx.fillRect(x, t.y, 2.2, t.h);
    for (let y = t.y + 1; y < t.y + t.h; y += 5) ctx.fillRect(t.x, y, t.w, 2.2);
    ctx.fillStyle = alpha(CREAM, 0.35);
    for (let x = t.x + 3.6; x < t.x + t.w; x += 5) ctx.fillRect(x, t.y, 0.45, t.h);
    ctx.restore();
    // Collar, placket and two chest pockets with flaps.
    ctx.fillStyle = t.dark;
    ctx.beginPath();
    ctx.moveTo(cx, t.y + 2.6);
    ctx.lineTo(cx - 5, t.y - 0.6);
    ctx.lineTo(cx - 1.6, t.y - 0.6);
    ctx.closePath();
    ctx.moveTo(cx, t.y + 2.6);
    ctx.lineTo(cx + 5, t.y - 0.6);
    ctx.lineTo(cx + 1.6, t.y - 0.6);
    ctx.closePath();
    ctx.fill();
    rect(ctx, cx - 0.4, t.y + 2, 0.8, t.h - 2.5, alpha(t.dark, 0.8));
    for (const side of SIDES) rect(ctx, cx + side * 4.5 - 2, t.y + t.h * 0.28, 4, 1.3, t.dark);
  },
  stripes(ctx, t) {
    torso(ctx, t, CREAM);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(t.x, t.y, t.w, t.h, TORSO_CORNERS);
    ctx.clip();
    ctx.fillStyle = t.colour;
    for (let y = t.y + 1.2; y < t.y + t.h; y += 3.4) ctx.fillRect(t.x, y, t.w, 1.7);
    ctx.restore();
    fold(ctx, t);
    // A crew neck.
    ctx.strokeStyle = t.dark;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(t.x + t.w / 2, t.y - 1.5, t.w * 0.2, 0.35, Math.PI - 0.35);
    ctx.stroke();
  },
  jersey(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, t.colour);
    fold(ctx, t);
    // Side panels, a V neck and a big number.
    rect(ctx, t.x + 0.6, t.y + 3, 2.2, t.h - 4, CREAM);
    rect(ctx, t.x + t.w - 2.8, t.y + 3, 2.2, t.h - 4, CREAM);
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(cx - 3.5, t.y);
    ctx.lineTo(cx, t.y + 3);
    ctx.lineTo(cx + 3.5, t.y);
    ctx.stroke();
    ctx.fillStyle = CREAM;
    ctx.font = "700 6px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("10", cx, t.y + t.h * 0.6);
  },
  denim(ctx, t) {
    const cx = t.x + t.w / 2;
    const blue = "#4a6fa5";
    torso(ctx, t, CREAM);
    // A jean jacket open over the outfit colour, with copper stitching and chest pockets.
    rect(ctx, cx - t.w * 0.14, t.y + 0.5, t.w * 0.28, t.h - 1, t.colour);
    ctx.fillStyle = clothFill(ctx, t, blue);
    ctx.beginPath();
    for (const side of SIDES) {
      const edge = side < 0 ? t.x : t.x + t.w;
      ctx.moveTo(edge, t.y + 3);
      ctx.quadraticCurveTo(edge, t.y, cx + side * 4, t.y);
      ctx.lineTo(cx + side * t.w * 0.14, t.y + t.h);
      ctx.lineTo(edge - side * 2, t.y + t.h);
      ctx.quadraticCurveTo(edge, t.y + t.h, edge, t.y + t.h - 2);
    }
    ctx.fill();
    ctx.strokeStyle = "#c8873a";
    ctx.lineWidth = 0.45;
    ctx.stroke();
    for (const side of SIDES) {
      ctx.strokeRect(cx + side * t.w * 0.3 - 2.3, t.y + t.h * 0.25, 4.6, 3.4);
      dot(ctx, cx + side * t.w * 0.3, t.y + t.h * 0.25 + 1, 0.5, "#c8873a");
    }
    rect(ctx, t.x + 1, t.y + t.h - 2.4, t.w - 2, 0.45, "#c8873a");
  },
  puffer(ctx, t) {
    // Quilted baffles: each a soft roll with a highlight on top.
    const rows = 4;
    const h = (t.h + 2) / rows;
    for (let i = rows - 1; i >= 0; i--) {
      const y = t.y - 1 + i * h;
      ctx.fillStyle = clothFill(ctx, t, t.colour, y, y + h);
      ctx.beginPath();
      ctx.roundRect(t.x - 1, y, t.w + 2, h + 0.8, h * 0.5);
      ctx.fill();
      ctx.strokeStyle = t.line;
      ctx.lineWidth = 0.6;
      ctx.stroke();
      ctx.fillStyle = alpha(t.light, 0.6);
      ctx.fillRect(t.x + 2, y + 0.9, t.w - 4, 0.8);
    }
    rect(ctx, t.x + t.w / 2 - 0.5, t.y - 1, 1, t.h + 2, t.dark);
    rect(ctx, t.x + t.w / 2 - 1, t.y + 1, 2, 1.6, "#c9c4b8");
  },
  apron(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, CREAM);
    fold(ctx, t, "#c9c4b8");
    // A bib apron with a neck strap, ties and a front pocket.
    ctx.fillStyle = clothFill(ctx, t, t.colour, t.y, t.y + t.h + 2);
    ctx.beginPath();
    ctx.moveTo(cx - t.w * 0.26, t.y + 1.5);
    ctx.lineTo(cx + t.w * 0.26, t.y + 1.5);
    ctx.lineTo(cx + t.w * 0.26, t.y + t.h * 0.42);
    ctx.lineTo(t.x + t.w - 1.5, t.y + t.h * 0.48);
    ctx.lineTo(t.x + t.w - 2, t.y + t.h + 2);
    ctx.lineTo(t.x + 2, t.y + t.h + 2);
    ctx.lineTo(t.x + 1.5, t.y + t.h * 0.48);
    ctx.lineTo(cx - t.w * 0.26, t.y + t.h * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = t.line;
    ctx.lineWidth = 0.6;
    ctx.stroke();
    rect(ctx, cx - t.w * 0.26, t.y - 1, 1, 3, t.colour);
    rect(ctx, cx + t.w * 0.26 - 1, t.y - 1, 1, 3, t.colour);
    ctx.strokeStyle = alpha(t.dark, 0.7);
    ctx.strokeRect(cx - 3, t.y + t.h * 0.62, 6, 3.4);
  },
  raincoat(ctx, t) {
    const cx = t.x + t.w / 2;
    // A glossy slicker, longer than the torso, with toggles and a big shine.
    ctx.fillStyle = clothFill(ctx, t, t.colour, t.y, t.y + t.h + 3);
    ctx.strokeStyle = t.line;
    ctx.lineWidth = OUTLINE;
    ctx.beginPath();
    ctx.roundRect(t.x - 0.8, t.y, t.w + 1.6, t.h + 3, TORSO_CORNERS);
    ctx.fill();
    ctx.stroke();
    rect(ctx, cx - 0.4, t.y + 1, 0.8, t.h + 1.5, t.dark);
    for (let i = 0; i < 3; i++) rect(ctx, cx - 1.6, t.y + t.h * (0.3 + i * 0.25), 3.2, 1, "#f4f1ea");
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.beginPath();
    ctx.ellipse(t.x + t.w * 0.25, t.y + t.h * 0.4, 1.2, t.h * 0.3, 0.1, 0, TAU);
    ctx.fill();
  },
};

// ---------------------------------------------------------------------------------------------
// Body: proportions, colours, limbs, pants and shoes

/** Standing torso: top, height and width. The head hides its top, so no neck shows. */
const TORSO_Y = -R * 0.36;
const TORSO_H = R * 0.72;
export const TORSO_W = R * 1.16;
/** Seated torso: lower and a little longer, the hem resting on the seat. */
const SEATED_Y = -R * 0.22;
const SEATED_H = R * 0.68;
/** Where a seated person's shoes rest. */
const SEATED_GROUND = R;
/** Where standing shoes meet the floor: squash and lean pivot here so the feet stay planted. */
export const FEET_Y = R * 0.92;
/** Hips, tucked under the hem so a step never opens a gap. */
const HIP_Y = TORSO_Y + TORSO_H - 1.6;
export const LEG_W = R * 0.31;
export const ARM_W = R * 0.245;
export const HAND_R = R * 0.13;
/** Half the height of a shoe; its sole sits on the ground line. */
const SHOE_RY = 2.3;
/** Where a standing leg ends, inside the shoe. */
const ANKLE_Y = FEET_Y - SHOE_RY * 2 + 0.7;

/** A colour with the highlight and shade drawn on it. */
type Tone = { base: string; light: string; dark: string };
function tone(hex: string): Tone {
  return { base: hex, light: alpha(lighten(hex, 0.45), 0.55), dark: shade(hex, -0.22) };
}
/** Near and far: the far limb of a figure seen side on is a shade darker. */
type Pair = readonly [Tone, Tone];
const pair = (hex: string): Pair => [tone(hex), tone(shade(hex, -0.12))];

const PANTS_COLOURS: Record<Exclude<LobbyPants, "none">, string> = {
  jeans: "#3b5b8c",
  trousers: "#374151",
  shorts: "#c9a86a",
  skirt: "#2a3550",
  joggers: "#6b7280",
  cargo: "#5f6b3a",
  wide: "#d9c3a0",
  leggings: "#1f2937",
  "long-skirt": "#7c2d12",
  pleated: "#1e3a8a",
  sarong: "#8a5a2b",
  culottes: "#4b5563",
};
/** Pants that are really a skirt over the hips (drawn with the torso), and how far down it falls. */
const SKIRT_DROP: Partial<Record<LobbyPants, number>> = { skirt: 4.8, pleated: 5.4, "long-skirt": 13, sarong: 12.5 };
const SHOE_COLOURS: Record<Exclude<LobbyShoes, "none">, string> = {
  sneakers: "#e5533d",
  boots: "#5b3a24",
  sandals: "#8a5a2b",
  loafers: "#3b2416",
  heels: "#b3202d",
  hightops: "#1f2937",
  flipflops: "#38a3d8",
  flats: "#e879a8",
  rainboots: "#e9b824",
  runners: "#3fb68b",
  platforms: "#f4f1ea",
  oxfords: "#5b3a24",
  // The shoe racks (world-wardrobe.tsx).
  slippers: "#e3d3b5",
  clogs: "#3fa7a0",
  safetyboots: "#2b2b33",
  guest: "#e3d3b5",
};

/** Everything the live limbs need, worked out once per look (kept on its cache entry). */
export type FigureModel = {
  cloth: string;
  /** Bare skin: hands, bare arms and legs. */
  bare: Pair;
  /** Null: bare arms (a tank top). */
  sleeve: Pair | null;
  /** How much of the arm the sleeve covers, shoulder to hand. */
  cover: number;
  cuff: string | null;
  /** Pants as drawn: a dress shows bare (or legacy) legs. */
  pants: LobbyPants;
  leg: Pair;
  /** The lap of a seated figure: the dress, or the pants. */
  lap: Pair;
  shoes: LobbyShoes;
  shoe: Pair;
};

function swatch(s: Swatch, cloth: string): string {
  return s === "cloth" ? cloth : s === "dark" ? shade(cloth, -0.3) : s === "lace" ? lighten(cloth, 0.7) : s;
}

export function modelOf(a: LobbyAvatar): FigureModel {
  const cloth = a.outfit_color ?? a.color;
  const sleeve = SLEEVES[a.outfit];
  const dress = a.outfit === "dress";
  const pants = dress ? "none" : a.pants;
  const bare = a.skin ?? a.color;
  // No pants: the original legs, in a deep shade of the outfit (or skin under a dress).
  const legacy = dress && a.skin ? a.skin : shade(dress ? a.color : cloth, -0.35);
  const leg = pants === "none" ? legacy : (a.pants_color ?? PANTS_COLOURS[pants]);
  const shoe = a.shoes === "none" ? shade(leg, -0.3) : (a.shoes_color ?? SHOE_COLOURS[a.shoes]);
  return {
    cloth,
    bare: pair(bare),
    sleeve: sleeve.cover === 0 ? null : pair(swatch(sleeve.fill, cloth)),
    cover: sleeve.cover,
    cuff: sleeve.cuff && swatch(sleeve.cuff, cloth),
    pants,
    leg: pair(leg),
    lap: pair(dress ? cloth : leg),
    shoes: a.shoes,
    shoe: pair(shoe),
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const AO = "rgba(20,10,30,0.16)";

/**
 * One leg from the hip (hx, hy) to the ankle (fx, fy): a round capsule in the pants (or bare
 * skin), with each style's detail on it. `bareShin` shows skin (a seated shin under shorts).
 */
function drawLeg(
  ctx: Ctx,
  m: FigureModel,
  far: boolean,
  hx: number,
  hy: number,
  fx: number,
  fy: number,
  bareShin = false,
) {
  const k = far ? 1 : 0;
  const bare = m.bare[k]!;
  const leg = m.leg[k]!;
  if (bareShin || m.pants === "skirt" || m.pants === "pleated") {
    capsule(ctx, hx, hy, fx, fy, LEG_W * 0.9, bare.base, bare.light);
    return;
  }
  if (m.pants === "shorts" || m.pants === "culottes") {
    capsule(ctx, hx, hy, fx, fy, LEG_W * 0.9, bare.base, bare.light);
    const knee = m.pants === "culottes" ? 0.72 : 0.42;
    const ex = lerp(hx, fx, knee);
    const ey = lerp(hy, fy, knee);
    capsule(ctx, hx, hy, ex, ey, LEG_W + 1, leg.base, leg.light);
    capsule(
      ctx,
      lerp(hx, fx, knee - 0.06),
      lerp(hy, fy, knee - 0.06),
      ex,
      ey,
      LEG_W + (knee > 0.5 ? 1.8 : 1),
      leg.dark,
    );
    return;
  }
  const w = m.pants === "leggings" ? LEG_W * 0.86 : m.pants === "wide" ? LEG_W + 1 : LEG_W;
  capsule(ctx, hx, hy, fx, fy, w, leg.base, leg.light);
  switch (m.pants) {
    case "wide":
      // The leg flares toward the hem.
      capsule(ctx, lerp(hx, fx, 0.6), lerp(hy, fy, 0.6), fx, fy, LEG_W + 2.4, leg.base);
      capsule(ctx, lerp(hx, fx, 0.92), lerp(hy, fy, 0.92), fx, fy, LEG_W + 2.6, leg.dark);
      break;
    case "leggings":
      capsule(
        ctx,
        lerp(hx, fx, 0.15),
        lerp(hy, fy, 0.15),
        lerp(hx, fx, 0.8),
        lerp(hy, fy, 0.8),
        0.5,
        alpha(CREAM, 0.35),
      );
      break;
    case "jeans":
      // A rolled cuff and a seam down the outside.
      capsule(ctx, lerp(hx, fx, 0.84), lerp(hy, fy, 0.84), fx, fy, LEG_W + 0.7, shade(leg.base, 0.12));
      break;
    case "trousers":
      capsule(ctx, lerp(hx, fx, 0.2), lerp(hy, fy, 0.2), lerp(hx, fx, 0.85), lerp(hy, fy, 0.85), 0.55, leg.light);
      break;
    case "joggers":
      capsule(ctx, lerp(hx, fx, 0.82), lerp(hy, fy, 0.82), fx, fy, LEG_W - 0.8, leg.dark);
      capsule(ctx, hx + 2, hy + 1, fx + 2, fy - 2, 0.8, alpha(CREAM, 0.8));
      break;
    case "cargo":
      ctx.fillStyle = leg.dark;
      ctx.beginPath();
      ctx.roundRect(lerp(hx, fx, 0.45) + (hx < 0 ? -3.3 : 0.3), lerp(hy, fy, 0.45) - 1.6, 3, 3.4, 0.8);
      ctx.fill();
      break;
    default:
      break;
  }
  // The hem's shadow across the top of the leg.
  capsule(ctx, hx, hy, hx, hy + 1.4, LEG_W, AO);
}

/**
 * One shoe on the ground line `ground`, under a leg at `x`. `toe` is -1 or 1 side on (the shoe
 * runs forward past the leg) and 0 from the front or back; from behind there is no glint or laces.
 */
function drawShoe(ctx: Ctx, m: FigureModel, far: boolean, x: number, ground: number, toe: number, back: boolean) {
  const s = m.shoe[far ? 1 : 0]!;
  const cy = ground - SHOE_RY;
  const rx = toe === 0 ? 3.35 : 4.3;
  const sx = x + toe * 1.4;
  const glint = back ? null : s.light;
  switch (m.shoes) {
    case "none":
      ball(ctx, sx, cy, rx, SHOE_RY, s.base, glint);
      return;
    case "sneakers":
      ball(ctx, sx, cy + 0.55, rx + 0.3, SHOE_RY * 0.78, CREAM, null);
      ball(ctx, sx, cy - 0.35, rx, SHOE_RY * 0.92, s.base, glint);
      if (back) return;
      if (toe === 0) capsule(ctx, sx - 1.1, cy - 1, sx + 1.1, cy - 1, 0.6, CREAM);
      else ball(ctx, sx + toe * (rx - 1.3), cy + 0.1, 1.3, 1.1, CREAM, null);
      return;
    case "boots":
      ball(ctx, sx, cy + 0.9, rx + 0.4, 1.3, "#2a1d14", null);
      capsule(ctx, x, cy - 3.4, x, cy - 0.6, LEG_W + 1, s.base, s.light);
      ball(ctx, sx, cy, rx + 0.2, SHOE_RY, s.base, glint);
      capsule(ctx, x - 0.01, cy - 3.9, x + 0.01, cy - 3.9, LEG_W + 1.2, shade(s.base, 0.14));
      return;
    case "sandals":
      ball(ctx, sx, cy + 1.2, rx + 0.2, 1.1, s.dark, null);
      ball(ctx, sx, cy - 0.1, rx - 0.4, SHOE_RY * 0.8, m.bare[far ? 1 : 0]!.base, null);
      capsule(ctx, sx - rx * 0.55, cy - 0.5, sx + rx * 0.55, cy - 0.5, 1.1, s.base);
      return;
    case "loafers":
      ball(ctx, sx, cy + 0.8, rx + 0.2, 1.1, s.dark, null);
      ball(ctx, sx, cy - 0.2, rx, SHOE_RY * 0.85, s.base, glint);
      if (!back) ball(ctx, sx + toe * 1.5, cy - 0.9, 0.75, 0.5, "#e9b824", null);
      return;
    case "heels":
      if (toe === 0) {
        capsule(ctx, sx, cy, sx, ground, 1.1, s.dark);
        ball(ctx, sx, cy - 0.7, rx - 0.6, SHOE_RY * 0.75, s.base, glint);
        return;
      }
      // Side on: the toe on the ground, the heel raised on a spike.
      capsule(ctx, sx - toe * 2.6, cy - 0.8, sx - toe * 2.6, ground, 1, s.dark);
      capsule(ctx, sx - toe * 2.4, cy - 1.3, sx + toe * 1.8, cy + 0.6, 2.4, s.base);
      ball(ctx, sx + toe * 1.9, cy + 0.5, 2.3, 1.6, s.base, glint);
      return;
    case "hightops":
      ball(ctx, sx, cy + 0.7, rx + 0.4, 1.2, CREAM, null);
      capsule(ctx, x, cy - 3, x, cy - 0.5, LEG_W + 1, s.base, s.light);
      ball(ctx, sx, cy - 0.3, rx + 0.1, SHOE_RY * 0.95, s.base, glint);
      if (!back) capsule(ctx, x - 1, cy - 2.6, x + 1, cy - 2.6, 0.7, CREAM);
      if (!back && toe !== 0) ball(ctx, sx + toe * (rx - 1.2), cy + 0.1, 1.3, 1.1, CREAM, null);
      return;
    case "runners":
      ball(ctx, sx, cy + 0.7, rx + 0.5, 1.1, "#f4f1ea", null);
      ball(ctx, sx, cy - 0.35, rx, SHOE_RY * 0.88, s.base, glint);
      if (!back) capsule(ctx, sx - rx * 0.6, cy - 0.2, sx + rx * 0.5, cy - 1.2, 0.7, "#f4f1ea");
      return;
    case "flipflops":
      ball(ctx, sx, cy + 1.3, rx + 0.2, 0.9, s.base, null);
      ball(ctx, sx, cy - 0.1, rx - 0.6, SHOE_RY * 0.75, m.bare[far ? 1 : 0]!.base, null);
      if (!back) {
        capsule(ctx, sx + toe * 1.2, cy - 0.2, sx - 1.4, cy + 0.6, 0.6, s.dark);
        capsule(ctx, sx + toe * 1.2, cy - 0.2, sx + 1.4, cy + 0.6, 0.6, s.dark);
      }
      return;
    case "flats":
      ball(ctx, sx, cy + 0.9, rx, 0.9, s.dark, null);
      ball(ctx, sx, cy + 0.1, rx - 0.2, SHOE_RY * 0.72, s.base, glint);
      if (!back) ball(ctx, sx + toe * 1.6, cy - 0.6, 0.9, 0.55, lighten(s.base, 0.4), null);
      return;
    case "rainboots":
      ball(ctx, sx, cy + 0.9, rx + 0.4, 1.3, shade(s.base, -0.3), null);
      capsule(ctx, x, cy - 5, x, cy - 0.6, LEG_W + 1.6, s.base, s.light);
      ball(ctx, sx, cy, rx + 0.2, SHOE_RY, s.base, glint);
      capsule(ctx, x - 0.01, cy - 5.3, x + 0.01, cy - 5.3, LEG_W + 1.8, shade(s.base, -0.12));
      return;
    case "platforms":
      ball(ctx, sx, cy + 0.6, rx + 0.4, 2, "#e8dfcf", null);
      ctx.fillStyle = "#c9b99f";
      ctx.fillRect(sx - rx, cy + 0.9, rx * 2, 0.45);
      ball(ctx, sx, cy - 1.3, rx, SHOE_RY * 0.8, s.base === "#f4f1ea" ? "#e879a8" : s.base, glint);
      return;
    case "oxfords":
      ball(ctx, sx, cy + 0.8, rx + 0.2, 1.1, "#24160c", null);
      ball(ctx, sx, cy - 0.2, rx, SHOE_RY * 0.85, s.base, glint);
      if (!back) {
        capsule(ctx, sx - 0.9 + toe * 0.5, cy - 1.1, sx + 0.9 + toe * 0.5, cy - 1.1, 0.5, alpha(CREAM, 0.7));
        capsule(
          ctx,
          sx + toe * (rx - 1.6) - 0.8,
          cy - 0.3,
          sx + toe * (rx - 1.6) + 0.8,
          cy - 0.3,
          0.4,
          alpha("#000000", 0.3),
        );
      }
      return;
    // The shoe racks (world-wardrobe.tsx).
    case "slippers":
      // A soft closed slipper on a pale sole, a fluffy band across the top.
      ball(ctx, sx, cy + 0.9, rx + 0.4, 1.2, "#efe6d6", null);
      ball(ctx, sx, cy - 0.1, rx + 0.1, SHOE_RY * 0.9, s.base, glint);
      if (!back) capsule(ctx, sx - rx * 0.6, cy - 1.2, sx + rx * 0.6, cy - 1.2, 1, lighten(s.base, 0.35));
      return;
    case "clogs":
      // A chunky round clog with a thick sole and two vent dots.
      ball(ctx, sx, cy + 0.9, rx + 0.5, 1.4, shade(s.base, -0.25), null);
      ball(ctx, sx, cy - 0.4, rx + 0.3, SHOE_RY * 1.05, s.base, glint);
      if (back) return;
      ball(ctx, sx - 0.9 + toe, cy - 1, 0.45, 0.45, s.dark, null);
      ball(ctx, sx + 0.9 + toe, cy - 1, 0.45, 0.45, s.dark, null);
      return;
    case "safetyboots":
      // A work boot: dark leather, a steel toe cap and a bright stitched band.
      ball(ctx, sx, cy + 0.9, rx + 0.5, 1.4, "#1b1b20", null);
      capsule(ctx, x, cy - 3.6, x, cy - 0.6, LEG_W + 1.2, s.base, s.light);
      ball(ctx, sx, cy, rx + 0.3, SHOE_RY, s.base, glint);
      capsule(ctx, x - 0.01, cy - 2.4, x + 0.01, cy - 2.4, LEG_W + 1.3, "#e9b824");
      if (!back) ball(ctx, sx + toe * (rx - 1.4), cy - 0.2, 1.6, 1.2, "#9aa3ab", null);
      return;
    case "guest": {
      // The rack's visitor sandals: a beige footbed with a teal strap, bare toes showing.
      ball(ctx, sx, cy + 1.2, rx + 0.3, 1.1, s.base, null);
      ball(ctx, sx, cy - 0.1, rx - 0.4, SHOE_RY * 0.8, m.bare[far ? 1 : 0]!.base, null);
      capsule(ctx, sx - rx * 0.6, cy - 0.4, sx + rx * 0.6, cy - 0.4, 1.3, "#3fa7a0");
      return;
    }
  }
}

/**
 * Standing legs, drawn live. From the front they stand apart and the stepping foot lifts; side on
 * they overlap, the far one a shade darker, and swing forward and back from the hip.
 */
function drawLegs(ctx: Ctx, m: FigureModel, facing: LobbyFacing, step: number, pose: FigurePose | null) {
  const toe = facing === "left" ? -1 : facing === "right" ? 1 : 0;
  const back = facing === "up";
  const crouch = pose ? pose.crouch : 0;
  const pedal = pose ? pose.pedal : 0;
  const hipY = HIP_Y + crouch;
  for (const leg of SIDES) {
    const phase = leg * step;
    const far = toe !== 0 && leg < 0;
    const hx = toe === 0 ? leg * R * 0.21 : leg * 1.2;
    let fx = toe === 0 ? hx : hx + toe * phase * 5.2;
    const lift = toe === 0 ? Math.max(0, phase) * 2.6 : Math.max(0, toe * phase) * 2.2;
    let ankle = ANKLE_Y - lift;
    if (pedal > 0) {
      // Feet on the cranks: opposite each other on a small circle, seen edge on from the front.
      const a = pose!.pedalPhase + (leg < 0 ? Math.PI : 0);
      const px = toe === 0 ? hx : toe * PEDAL_R * 0.6 + Math.cos(a) * PEDAL_R * toe + leg * 0.6;
      const py = PEDAL_Y + Math.sin(a) * PEDAL_R;
      fx += (px - fx) * pedal;
      ankle += (py - ankle) * pedal;
    }
    const ground = ankle + (FEET_Y - ANKLE_Y);
    if (crouch > 0.3 || pedal > 0.02) {
      // The knee bends to keep the foot where it is: forward side on, out to the side from the front.
      twoBoneIK(knee, hx, hipY, fx, ankle, LEG_UP, LEG_LO, toe === 0 ? leg : toe, 0, 1.15);
      drawLeg(ctx, m, far, hx, hipY, knee.ex, knee.ey);
      drawLeg(ctx, m, far, knee.ex, knee.ey, knee.hx, knee.hy, BARE_SHIN.has(m.pants));
      drawShoe(ctx, m, far, knee.hx, knee.hy + (FEET_Y - ANKLE_Y), toe, back);
    } else {
      drawLeg(ctx, m, far, hx, hipY, fx, ankle);
      drawShoe(ctx, m, far, fx, ground, toe, back);
    }
  }
}

/** Pants that leave the shin bare (the lower half of a bent leg is skin). */
const BARE_SHIN: ReadonlySet<LobbyPants> = new Set(["shorts", "skirt", "pleated", "culottes"]);
/** Thigh and shin: together a little longer than hip to ankle standing, so a straight leg is straight. */
const LEG_UP = 3.95;
const LEG_LO = 3.95;
/** The pedals: their axle's height (feet at the origin) and crank radius. */
export const PEDAL_Y = ANKLE_Y - 1.8;
export const PEDAL_R = 1.8;
const knee = limb();

/** The skirt over the hips, drawn under the torso so its top hides beneath the hem. */
function skirt(ctx: Ctx, t: Torso, colour: string, kind: LobbyPants = "skirt") {
  const bottom = t.y + t.h + (SKIRT_DROP[kind] ?? 4.8);
  const top = t.y + t.h - 3;
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, colour);
  g.addColorStop(1, shade(colour, -0.14));
  ctx.fillStyle = g;
  ctx.strokeStyle = alpha(shade(colour, -0.45), 0.5);
  ctx.lineWidth = OUTLINE;
  ctx.beginPath();
  ctx.moveTo(t.x + 1.5, top);
  ctx.lineTo(t.x + t.w - 1.5, top);
  ctx.quadraticCurveTo(t.x + t.w + 1, bottom - 4, t.x + t.w + 2, bottom - 0.5);
  ctx.quadraticCurveTo(0, bottom + 1.6, t.x - 2, bottom - 0.5);
  ctx.quadraticCurveTo(t.x - 1, bottom - 4, t.x + 1.5, top);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.globalAlpha = 0.35;
  for (let i = 1; i < 4; i++)
    capsule(
      ctx,
      t.x + (t.w * i) / 4,
      bottom - 4,
      t.x + (t.w * i) / 4 + (i - 2) * 0.8,
      bottom,
      0.8,
      shade(colour, -0.25),
    );
  ctx.globalAlpha = 1;
  if (kind === "pleated") {
    ctx.strokeStyle = alpha(shade(colour, -0.35), 0.7);
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (let i = 1; i < 7; i++) {
      const x = t.x - 1.5 + ((t.w + 3) * i) / 7;
      ctx.moveTo(lerp(x, 0, 0.12), top + 1);
      ctx.lineTo(x, bottom);
    }
    ctx.stroke();
  } else if (kind === "sarong") {
    // The wrap: a diagonal fold and a printed border.
    ctx.strokeStyle = alpha(shade(colour, -0.4), 0.8);
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(t.x + t.w * 0.7, top);
    ctx.quadraticCurveTo(t.x + t.w * 0.55, (top + bottom) / 2, t.x + t.w * 0.62, bottom);
    ctx.stroke();
    ctx.fillStyle = alpha(lighten(colour, 0.45), 0.8);
    for (let i = 0; i < 5; i++) ctx.fillRect(t.x - 1 + i * ((t.w + 2) / 5), bottom - 2.2, 1.4, 1.4);
  }
}

/**
 * One arm from the shoulder (sx, sy) to the hand (hx, hy): bare skin, the sleeve over the share it
 * covers, a cuff, and a round hand.
 */
function drawArm(ctx: Ctx, m: FigureModel, far: boolean, sx: number, sy: number, hx: number, hy: number) {
  const k = far ? 1 : 0;
  const bare = m.bare[k]!;
  if (m.cover < 1) capsule(ctx, sx, sy, hx, hy, ARM_W * 0.86, bare.base, bare.light);
  const sleeve = m.sleeve?.[k];
  if (sleeve) {
    const ex = lerp(sx, hx, m.cover);
    const ey = lerp(sy, hy, m.cover);
    capsule(ctx, sx, sy, ex, ey, ARM_W, sleeve.base, sleeve.light);
    if (m.cuff) capsule(ctx, lerp(sx, hx, m.cover - 0.12), lerp(sy, hy, m.cover - 0.12), ex, ey, ARM_W + 0.2, m.cuff);
  }
  ball(ctx, hx, hy, HAND_R, HAND_R, bare.base, bare.light);
}

/**
 * One arm bent at the elbow: the upper arm and forearm as two capsules, the sleeve running down
 * the chain as far as it covers, and the hand. A nearly straight arm is drawn as one capsule
 * (`drawArm`), exactly as before.
 */
function drawBentArm(
  ctx: Ctx,
  m: FigureModel,
  far: boolean,
  sx: number,
  sy: number,
  ex: number,
  ey: number,
  hx: number,
  hy: number,
) {
  const l1 = Math.hypot(ex - sx, ey - sy);
  const l2 = Math.hypot(hx - ex, hy - ey);
  const total = l1 + l2;
  const chord = Math.hypot(hx - sx, hy - sy);
  if (total - chord < 0.25 || l1 < 0.01 || l2 < 0.01) {
    drawArm(ctx, m, far, sx, sy, hx, hy);
    return;
  }
  const k = far ? 1 : 0;
  const bare = m.bare[k]!;
  if (m.cover < 1) {
    capsule(ctx, sx, sy, ex, ey, ARM_W * 0.86, bare.base, bare.light);
    capsule(ctx, ex, ey, hx, hy, ARM_W * 0.86, bare.base, bare.light);
  }
  const sleeve = m.sleeve?.[k];
  if (sleeve) {
    const cover = m.cover * total;
    if (cover <= l1) {
      capsule(ctx, sx, sy, lerp(sx, ex, cover / l1), lerp(sy, ey, cover / l1), ARM_W, sleeve.base, sleeve.light);
    } else {
      const u = (cover - l1) / l2;
      capsule(ctx, sx, sy, ex, ey, ARM_W, sleeve.base, sleeve.light);
      capsule(ctx, ex, ey, lerp(ex, hx, u), lerp(ey, hy, u), ARM_W, sleeve.base, sleeve.light);
    }
    if (m.cuff) {
      // The cuff: the last stretch of the sleeve, on whichever bone it ends.
      const c0 = Math.max(0, cover - total * 0.12);
      const p0x = c0 <= l1 ? lerp(sx, ex, c0 / l1) : lerp(ex, hx, (c0 - l1) / l2);
      const p0y = c0 <= l1 ? lerp(sy, ey, c0 / l1) : lerp(ey, hy, (c0 - l1) / l2);
      const p1x = cover <= l1 ? lerp(sx, ex, cover / l1) : lerp(ex, hx, (cover - l1) / l2);
      const p1y = cover <= l1 ? lerp(sy, ey, cover / l1) : lerp(ey, hy, (cover - l1) / l2);
      capsule(ctx, p0x, p0y, p1x, p1y, ARM_W + 0.2, m.cuff);
    }
  }
  ball(ctx, hx, hy, HAND_R, HAND_R, bare.base, bare.light);
}

/** Upper arm and forearm: together just longer than a hanging arm, so a resting arm hangs straight. */
const ARM_UP = 4.15;
const ARM_LO = 4.15;
/** How far an arm may stretch to reach (cartoon arms): a wave, a bar overhead, a keyboard. */
const ARM_STRETCH = 1.5;
/** Shoulders, feet at the origin: exported for props held in the hands (gym-props.ts). */
export const SHOULDER_Y = TORSO_Y + 3.4;
export const SHOULDER_X = TORSO_W / 2 - 1.8;
/** A standing figure's resting hand, from the front (x on the right; mirror for the left). */
export const HAND_REST_X = TORSO_W / 2 + 0.9;
export const HAND_REST_Y = TORSO_Y + TORSO_H * 0.86;

/** What the arms need this frame; one shared object, so a frame allocates nothing. */
const rig = {
  toe: 0 as -1 | 0 | 1,
  seated: false,
  /** Seen from behind. */
  back: false,
  /** The upper body's offset: the stride's bob, a crouch. */
  dy: 0,
  step: 0,
  pose: null as FigurePose | null,
  grip: null as { x: number; y: number } | null,
};
const reachTo = { x: 0, y: 0 };
const armIK = limb();

/** Which arm slots a gesture takes: the right-hand one from the front, the near one side on; some take both. */
function gestureTakes(kind: GestureKind, slot: 0 | 1): boolean {
  return kind === "cheer" || kind === "clap" || slot === 1;
}

/**
 * Where a gesture puts the hand of the arm in `slot` (0 the screen-left or far arm, 1 the other),
 * `ms` into it, with the shoulder at (`sx`, `sy`). Writes into `reachTo`.
 */
function gestureHand(kind: GestureKind, ms: number, slot: 0 | 1, sx: number, sy: number) {
  const toe = rig.toe;
  const dir = slot === 0 ? -1 : 1;
  // Side on, "out" is forward; from the front it is away from the body.
  const out = toe === 0 ? dir : toe;
  switch (kind) {
    case "wave": {
      const swing = Math.sin(ms / 150);
      reachTo.x = toe === 0 ? dir * (SHOULDER_X + 2.6 + swing * 2.6) : sx + toe * (2 + swing * 2.4);
      reachTo.y = sy - 10.5 + Math.abs(swing) * 0.8;
      return;
    }
    case "high-five": {
      const push = Math.max(0, Math.sin(ms / 190)) * 1.4;
      reachTo.x = toe === 0 ? dir * (SHOULDER_X + 1.8) : sx + toe * (5 + push);
      reachTo.y = sy - 11 + push * 0.5;
      return;
    }
    case "pat": {
      const pat = Math.max(0, Math.sin(ms / 130)) * 2.2;
      reachTo.x = sx + out * 10.5;
      reachTo.y = sy - 1.5 + pat;
      return;
    }
    case "cheer": {
      const shake = Math.sin(ms / 110 + slot * 1.3) * 1.1;
      reachTo.x = toe === 0 ? dir * (SHOULDER_X + 2 + shake) : sx + toe * (1.5 + shake);
      reachTo.y = sy - 11.5 - Math.abs(shake) * 0.4;
      return;
    }
    case "salute":
      reachTo.x = toe === 0 ? dir * 4.6 : toe * 5;
      reachTo.y = headY(rig.seated, 0) - HEAD_R * 0.18 + (rig.seated ? 0 : rig.dy);
      return;
    case "clap": {
      const open = (1 + Math.sin(ms / 95)) * 1.6;
      reachTo.x = toe === 0 ? dir * (1.4 + open) : toe * 6.5 + (slot === 0 ? -open : open) * 0.4 * toe;
      reachTo.y = sy + 3.6;
      return;
    }
  }
}

/**
 * One arm, standing or seated: its resting hand (swinging with the stride), moved toward the
 * hands' targets by `reach` and toward a gesture by `gestureK`, then bent at the elbow to get
 * there. Slot 0 is the screen-left arm from the front, the far arm side on; slot 1 the other.
 * `late` picks the pass: a hand raised past the shoulders is drawn after the head, so the head
 * does not cover it; everything else is drawn in its usual place. Either way each slot is drawn
 * once a frame, so a figure never shows two arms on one side.
 */
function drawArmSlot(ctx: Ctx, m: FigureModel, slot: 0 | 1, late: boolean) {
  const { toe, seated, dy, step, pose } = rig;
  const dir = slot === 0 ? -1 : 1;
  const gesture = pose && pose.gesture && pose.gestureK > 0.001 && gestureTakes(pose.gesture, slot) ? pose : null;
  // Seated from behind, the chair hides the arms unless one is up in a gesture.
  if (seated && rig.back && !gesture) return;
  let sx: number;
  let sy: number;
  let hx: number;
  let hy: number;
  if (seated) {
    const top = SEATED_Y;
    const hem = SEATED_Y + SEATED_H;
    sy = top + 3.4;
    if (toe === 0) {
      sx = dir * (TORSO_W / 2 - 1.8);
      hx = dir * 5.4;
      hy = hem - 1.6;
    } else {
      sx = -toe * 0.5 + dir * 1.5;
      hx = slot === 1 ? toe * 6.5 : toe * 5;
      hy = slot === 1 ? hem - 2.2 : hem - 2.8;
    }
  } else {
    sy = SHOULDER_Y + dy;
    const rest = TORSO_Y + TORSO_H * 0.86 + dy;
    if (toe === 0) {
      const fwd = Math.max(0, -dir * step);
      sx = dir * SHOULDER_X;
      hx = dir * (TORSO_W / 2 + 0.9 - fwd * 0.8);
      hy = rest - fwd * 1.8;
    } else {
      sx = -toe * 0.5 + dir * 1.5;
      hx = sx - toe * dir * step * 5;
      hy = rest - Math.abs(step) * 0.6;
    }
  }
  // Hands reaching for something: a putter's grip, a bar, handlebars, a keyboard.
  const grip = rig.grip;
  if (grip && !(pose && pose.reach > 0)) {
    hx = toe === 0 ? grip.x + dir * 1.2 : grip.x;
    hy = grip.y + dy;
  } else if (pose && pose.reach > 0.001) {
    const k = pose.reach > 1 ? 1 : pose.reach;
    hx += ((slot === 0 ? pose.lx : pose.rx) - hx) * k;
    hy += ((slot === 0 ? pose.ly : pose.ry) - hy) * k;
  }
  let raised = false;
  if (gesture) {
    gestureHand(gesture.gesture!, gesture.gestureMs, slot, sx, sy);
    const k = smoothstep(gesture.gestureK);
    hx += (reachTo.x - hx) * k;
    hy += (reachTo.y - hy) * k;
    raised = reachTo.y < sy - 4;
  }
  if (raised !== late) return;
  // Elbows bend outward from the front, back and down side on.
  const bendX = toe === 0 ? dir : -toe;
  twoBoneIK(armIK, sx, sy, hx, hy, ARM_UP, ARM_LO, bendX, 0.35, ARM_STRETCH);
  drawBentArm(ctx, m, toe !== 0 && slot === 0, sx, sy, armIK.ex, armIK.ey, armIK.hx, armIK.hy);
}

/**
 * The arms for one pass: `before` the torso (the far arm side on), after it (both from the front,
 * the near arm side on), or `late`, after the head (hands raised in a gesture).
 */
function drawArmsPass(ctx: Ctx, m: FigureModel, pass: "before" | "after" | "late") {
  if (pass === "late") {
    drawArmSlot(ctx, m, 0, true);
    drawArmSlot(ctx, m, 1, true);
    return;
  }
  if (rig.toe === 0) {
    if (pass === "after") {
      drawArmSlot(ctx, m, 0, false);
      drawArmSlot(ctx, m, 1, false);
    }
    return;
  }
  drawArmSlot(ctx, m, pass === "before" ? 0 : 1, false);
}

/**
 * Seated legs and the hands resting on the lap, drawn over the outfit. From the front the thighs
 * come toward us as knees over the hem and the shins hang below; side on the thigh points forward
 * and the shin drops from the knee. From behind the chair hides them.
 */
function drawSeatedLegs(ctx: Ctx, m: FigureModel, t: Torso, facing: LobbyFacing) {
  if (facing === "up") return;
  const hem = t.y + t.h;
  const toe = facing === "left" ? -1 : facing === "right" ? 1 : 0;
  // Shorts and skirts cover the thighs but leave the shins bare; a dress drapes over the lap.
  const bareShin = m.pants === "shorts" || m.pants === "skirt" || m.pants === "pleated" || m.pants === "culottes";
  const shinEnd = SEATED_GROUND - SHOE_RY * 2 + 0.7;
  for (const leg of SIDES) {
    const far = toe !== 0 && leg < 0;
    const lap = m.lap[far ? 1 : 0]!;
    if (toe === 0) {
      const x = leg * R * 0.22;
      drawLeg(ctx, m, false, x, hem - 1, x + leg * 0.3, shinEnd, bareShin);
      ball(ctx, x, hem - 0.6, LEG_W * 0.68, 2.7, lap.base, lap.light);
      drawShoe(ctx, m, false, x + leg * 0.3, SEATED_GROUND, 0, false);
    } else {
      const kx = toe * R * 0.5 - leg * toe * 1.4;
      drawLeg(ctx, m, far, kx, hem - 2.4, kx + toe * 0.6, shinEnd, bareShin);
      capsule(ctx, -toe * 2 - leg * toe * 1.4, hem - 2.6, kx, hem - 2.4, LEG_W + 0.4, lap.base, lap.light);
      drawShoe(ctx, m, far, kx + toe * 0.6, SEATED_GROUND, toe, false);
    }
  }
  // The arms (hands resting on the lap) are drawn live over this (`drawArmSlot`), so a seated
  // figure can wave or type with the same arm instead of growing a second one.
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
  ...NEW_HATS,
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
  ...NEW_GLASSES,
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

export type ExtraLayer = {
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
  ...NEW_EXTRAS,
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

/** The face inside the head: photo (clipped), emoji, initials or drawn. Nothing from behind. */
function drawFace(ctx: Ctx, f: Figure, r: number, dx: number, fc: Face | null, mood: FigureMood | null) {
  if (f.facing === "up") return;
  const { face } = f.avatar;
  if (face === "drawn") {
    if (fc) drawDrawnFace(ctx, f.avatar, fc, mood);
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
// Moods

const EMOTE_MOODS: Partial<Record<LobbyEmote, FigureMood>> = {
  wave: "happy",
  clap: "happy",
  heart: "happy",
  laugh: "laugh",
  "thumbs-up": "happy",
  party: "laugh",
  ok: "happy",
  surprised: "surprised",
  cry: "sad",
  angry: "angry",
  sleepy: "sleep",
  "high-five": "happy",
  cheer: "laugh",
  dance: "laugh",
  thanks: "happy",
  idea: "surprised",
  done: "happy",
  music: "happy",
  sparkle: "happy",
  rocket: "surprised",
  ghost: "surprised",
};

/** The expression an emote puts on a drawn face while it plays; null for emotes without one. */
export function emoteMood(emote: LobbyEmote | null | undefined): FigureMood | null {
  return emote ? (EMOTE_MOODS[emote] ?? null) : null;
}

// ---------------------------------------------------------------------------------------------
// Painting the parts that do not move, and caching them

/** The parts painted into sprites, back to front. */
export const PART_UNDER = 0;
export const PART_TORSO = 1;
export const PART_TOP = 2;
export const PART_HEAD = 3;
const FACING_INDEX: Record<LobbyFacing, number> = { down: 0, up: 1, left: 2, right: 3 };

/**
 * The cache slot of a part: one per part, facing, pose, open or shut eyes and mood. Body parts
 * ignore the eyes and mood; the head ignores the pose.
 */
export function spriteSlot(part: number, facing: LobbyFacing, seated: boolean, shut: boolean, mood: FigureMood | null) {
  const head = part === PART_HEAD;
  const pose = !head && seated ? 1 : 0;
  const eyes = head && shut ? 1 : 0;
  const face = head && mood ? MOODS.indexOf(mood) + 1 : 0;
  return (((part * 4 + FACING_INDEX[facing]) * 2 + pose) * 2 + eyes) * 8 + face;
}

/** Room round the body (feet at the origin, no bob): hood above, seated shoes and capes below. */
const BODY_BOX: Box = { x: -26, y: -32, w: 52, h: 53 };
/** Room round the head (its centre at the origin): tall hats, afros, long hair and headphones. */
const HEAD_BOX: Box = { x: -HEAD_R * 1.95, y: -HEAD_R * 2.95, w: HEAD_R * 3.9, h: HEAD_R * 4.75 };

function torsoOf(a: LobbyAvatar, seated: boolean, cloth: string): Torso {
  const dark = shade(cloth, -0.3);
  return {
    x: -TORSO_W / 2,
    y: seated ? SEATED_Y : TORSO_Y,
    w: TORSO_W,
    h: seated ? SEATED_H : TORSO_H,
    colour: cloth,
    dark,
    light: shade(cloth, 0.18),
    line: alpha(shade(cloth, -0.42), 0.5),
    skin: a.skin,
    bare: a.skin ?? a.color,
  };
}

const extraOf = (a: LobbyAvatar) => (a.extra === "none" ? null : EXTRAS[a.extra]);

/** Seen from behind, a cape or backpack hangs over the torso and arms. */
const backOnTop = (a: LobbyAvatar, facing: LobbyFacing) => facing === "up" && extraOf(a)?.onTopFromBehind === true;

/** A cape: behind the legs too. */
function paintUnder(c: Ctx, f: Figure) {
  const extra = extraOf(f.avatar);
  if (extra?.low)
    extra.back?.(c, torsoOf(f.avatar, f.seated, f.avatar.outfit_color ?? f.avatar.color), headY(f.seated, 0));
}

/** Soft shade under the chin, over the shoulders (sprites only: it paints onto what is there). */
function chinShade(c: Ctx, hy: number) {
  c.save();
  c.globalCompositeOperation = "source-atop";
  c.translate(0, hy + HEAD_R * 0.9);
  c.scale(1, 0.32);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, HEAD_R * 0.95);
  g.addColorStop(0, "rgba(20,10,30,0.3)");
  g.addColorStop(1, "rgba(20,10,30,0)");
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, HEAD_R * 0.95, 0, TAU);
  c.fill();
  c.restore();
}

/**
 * The torso part: skirt, hood, back extras, the outfit, seated legs and arms, front extras. `lit`
 * (sprites) adds the chin shade and the light pass.
 */
function paintTorso(c: Ctx, f: Figure, m: FigureModel, lit: boolean) {
  const { avatar: a, seated, facing } = f;
  const t = torsoOf(a, seated, m.cloth);
  const hy = headY(seated, 0);
  const extra = extraOf(a);
  const onTop = backOnTop(a, facing);
  if (!seated && SKIRT_DROP[m.pants] !== undefined) skirt(c, t, m.leg[0]!.base, m.pants);
  if (a.outfit === "hoodie" && facing !== "up") {
    c.fillStyle = t.dark;
    c.beginPath();
    c.arc(0, hy + 2, HEAD_R * 1.12, 0, TAU);
    c.fill();
  }
  if (!onTop && !extra?.low) extra?.back?.(c, t, hy);
  OUTFITS[a.outfit](c, t);
  if (lit) chinShade(c, hy);
  if (seated) drawSeatedLegs(c, m, t, facing);
  if (!onTop) extra?.front?.(c, t, hy, facing);
  if (lit) lightPass(c, BODY_BOX.x, hy + HEAD_R * 0.5, BODY_BOX.w, 40, t.x + t.w * 0.25, t.y + 1, t.w * 0.85, 0.8);
}

/** A cape or backpack seen from behind, over the arms. */
function paintTop(c: Ctx, f: Figure, m: FigureModel, lit: boolean) {
  const extra = extraOf(f.avatar);
  const t = torsoOf(f.avatar, f.seated, m.cloth);
  const hy = headY(f.seated, 0);
  extra?.back?.(c, t, hy);
  extra?.front?.(c, t, hy, f.facing);
  if (lit) lightPass(c, BODY_BOX.x, hy, BODY_BOX.w, 50, t.x + t.w * 0.25, t.y + 1, t.w * 0.85, 0.8);
}

/**
 * The head part, its centre at the origin: hair behind, ears, the shaded head, hair in front, the
 * crown's shine, the face, then mask or earrings, glasses, hat and headphones. `blink` 0 is open,
 * 1 shut. `lit` (sprites) adds the shared light pass.
 */
function paintHead(c: Ctx, f: Figure, blink: number, mood: FigureMood | null, lit: boolean) {
  const { avatar, facing } = f;
  const r = HEAD_R;
  const body = avatar.color;
  const side = facing === "left" ? -1 : 1;
  const fromBehind = facing === "up";
  const faceDx = facing === "left" ? -r * 0.18 : facing === "right" ? r * 0.18 : 0;
  const drawn = avatar.face === "drawn";
  // The head's own colour: the skin tone, or the body colour (lightened behind a drawn face so
  // its dark features read).
  const head = avatar.skin ?? (drawn ? lighten(body, 0.5) : body);
  const base = head === body ? shade(body, 0.1) : head;
  const covered = HIDES_HAIR.has(avatar.hat);
  const style = avatar.hair === "none" || covered ? null : HAIR[avatar.hair];
  const hair = style ? hairOf(c, avatar.hair_color, avatar.shape, facing, HAT_COVERS.has(avatar.hat), base) : null;
  if (style && hair) hairBack(c, style, hair);
  ears(c, avatar.shape, r, shade(head, -0.08));
  if (avatar.shape === "cat" || avatar.shape === "bunny") innerEars(c, avatar.shape, r, head);
  if (!HIDES_EARS.has(avatar.hat)) humanEars(c, avatar.shape, avatar.ears, facing, base);
  const g = c.createRadialGradient(faceDx * 0.3 - r * 0.38, -r * 0.45, r * 0.08, 0, 0, r * 1.22);
  g.addColorStop(0, shade(base, fromBehind ? 0.04 : 0.11));
  g.addColorStop(0.55, fromBehind ? shade(base, -0.03) : base);
  g.addColorStop(1, shade(base, -0.17));
  c.fillStyle = g;
  c.strokeStyle = alpha(shade(base, -0.45), 0.35);
  c.lineWidth = 0.8;
  headPath(c, avatar.shape, r);
  c.fill();
  c.stroke();
  if (!HIDES_EARS.has(avatar.hat)) profileEar(c, avatar.shape, avatar.ears, facing, base);
  if (style && hair) hairFront(c, style, hair);
  // The crown's shine, on hair or skin alike.
  c.strokeStyle = "rgba(255,255,255,0.3)";
  c.lineWidth = 1.4;
  c.lineCap = "round";
  c.beginPath();
  c.arc(0, 0, r - 2.4, Math.PI * 1.15, Math.PI * 1.45);
  c.stroke();
  c.lineCap = "butt";
  const fc = drawn && !fromBehind ? faceOf(avatar, head, faceDx, blink) : null;
  drawFace(c, f, r, faceDx, fc, mood);
  const extra = extraOf(avatar);
  extra?.head?.(c, r, faceDx, facing);
  if (avatar.glasses !== "none" && !fromBehind) GLASSES[avatar.glasses](c, r, faceDx);
  if (avatar.hat !== "none") HATS[avatar.hat](c, r, side, facing);
  if (extra?.over) extra.over(c, torsoOf(avatar, false, avatar.color), 0);
  if (lit)
    lightPass(c, HEAD_BOX.x, HEAD_BOX.y, HEAD_BOX.w, HEAD_BOX.h, -r * 0.42 + faceDx * 0.3, -r * 0.6, r * 1.45, 0.75);
}

/** The pink inside cat and bunny ears. */
function innerEars(c: Ctx, shape: "cat" | "bunny", r: number, head: string) {
  c.fillStyle = alpha(mixPink(head), 0.7);
  c.beginPath();
  for (const side of SIDES) {
    if (shape === "cat") {
      c.moveTo(side * r * 0.82, -r * 0.42);
      c.lineTo(side * r * 0.74, -r * 1.12);
      c.lineTo(side * r * 0.4, -r * 0.82);
    } else {
      c.moveTo(side * r * 0.42 + r * 0.11, -r * 1.3);
      c.ellipse(side * r * 0.42, -r * 1.3, r * 0.11, r * 0.42, side * 0.15, 0, TAU);
    }
  }
  c.fill();
}

const mixPink = (head: string) => (lum(head) > 0.5 ? "#f2a0b4" : shade(head, 0.16));

function paintPart(
  c: Ctx,
  part: number,
  f: Figure,
  m: FigureModel,
  blink: number,
  mood: FigureMood | null,
  lit: boolean,
) {
  if (part === PART_UNDER) paintUnder(c, f);
  else if (part === PART_TORSO) paintTorso(c, f, m, lit);
  else if (part === PART_TOP) paintTop(c, f, m, lit);
  else paintHead(c, f, blink, mood, lit);
}

const looks = new LookCache<FigureModel>();
const thumbLooks = new LookCache<FigureModel>();
const lookKeys = new WeakMap<LobbyAvatar, { key: string; initials: string; photo: string | null; font: string }>();

/**
 * The cache key for everything a figure's sprites depend on: the whole look, the initials, the
 * photo and the font. Memoised per avatar object, so a frame builds no strings.
 */
export function lookKey(f: Pick<Figure, "avatar" | "initials" | "photo" | "font">): string {
  const memo = lookKeys.get(f.avatar);
  if (memo && memo.initials === f.initials && memo.photo === f.photo && memo.font === f.font) return memo.key;
  const key = `${JSON.stringify(f.avatar)}|${f.initials}|${f.photo ?? ""}|${f.font}`;
  lookKeys.set(f.avatar, { key, initials: f.initials, photo: f.photo, font: f.font });
  return key;
}

/** Drops every cached sprite (tests, or after a theme change that alters nothing drawn here). */
export function clearFigureCache() {
  looks.clear();
  thumbLooks.clear();
}
// A GPU reset wipes the sprites blank (canvas-reset.ts): bodies and heads repaint on the next frame.
onCanvasReset(() => {
  clearFigureCache();
  shadowSprite = undefined;
});

/** How many looks hold sprites now (tests and the bench). */
export const cachedLooks = () => looks.size;

/** Draws one part from its sprite (painted on first use), or straight onto `ctx` without a cache. */
function layer(
  ctx: Ctx,
  look: Look<FigureModel> | null,
  part: number,
  f: Figure,
  m: FigureModel,
  blink: number,
  mood: FigureMood | null,
  dy: number,
) {
  if (look) {
    const shut = part === PART_HEAD && blink > 0.5;
    const slot = spriteSlot(part, f.facing, f.seated, shut, mood);
    let sprite = look.sprites.get(slot);
    if (sprite === undefined) {
      sprite = paintSprite(ctx, part === PART_HEAD ? HEAD_BOX : BODY_BOX, look.scale, (c) =>
        paintPart(c, part, f, m, shut ? 1 : 0, mood, true),
      );
      look.sprites.set(slot, sprite);
    }
    if (sprite) {
      drawSprite(ctx, sprite, dy);
      return;
    }
  }
  if (dy !== 0) ctx.translate(0, dy);
  paintPart(ctx, part, f, m, blink, mood, false);
  if (dy !== 0) ctx.translate(0, -dy);
}

// ---------------------------------------------------------------------------------------------

/** Draws the figure with its feet at the current origin. */
export function drawFigure(ctx: Ctx, input: Figure) {
  let f = input;
  const pose = f.pose ?? null;
  // A sit or stand in progress: the sprite flips halfway, and the whole figure is shifted so the
  // head moves smoothly from one height to the other instead of jumping.
  let sitShift = 0;
  if (pose && pose.sit > 0 && pose.sit < 1) {
    const seatedNow = pose.sit >= 0.5;
    if (seatedNow !== f.seated) f = { ...f, seated: seatedNow };
    sitShift = lerp(headY(false, 0), headY(true, 0), smoothstep(pose.sit)) - headY(seatedNow, 0);
  } else if (pose && pose.sit >= 1 !== f.seated) {
    f = { ...f, seated: pose.sit >= 1 };
  }
  const { avatar, seated, walking, now, reducedMotion, facing } = f;
  const seed = f.seed ?? 0;
  const t = reducedMotion ? 0 : now;
  // The stride: from the animation layer's gait (its phase never resets and it fades in and out),
  // else straight from the clock.
  const stride = seated || reducedMotion ? 0 : pose ? pose.stride : walking ? 1 : 0;
  const striding = stride > 0.001;
  const step = !striding ? 0 : pose ? Math.sin(pose.phase) * stride : walkStep(now, seed);
  const bob = striding ? strideBob(step) : 0;
  const crouch = !seated && pose ? pose.crouch : 0;
  const side = facing === "left" ? -1 : 1;

  if (avatar.aura !== "none") {
    ctx.save();
    AURAS[avatar.aura](ctx, f, t);
    ctx.restore();
  }

  if (avatar.pet !== "none") {
    // Hops along while the stride lasts, settling as it fades.
    const strut = reducedMotion ? 0 : pose ? pose.stride : walking ? 1 : 0;
    const hop = strut > 0 ? Math.abs(Math.sin(now / 110)) * 2.5 * Math.min(1, strut) : 0;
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
  if (sitShift !== 0) ctx.translate(0, sitShift);
  if (!reducedMotion) {
    // The stride's squash fades into the breath as the stride fades, so stopping never pops.
    const breath = breathOf(now, seed);
    const sy = striding ? lerp(breath, squashOf(step), Math.min(1, stride)) : breath;
    const lean = f.lean ?? 0;
    const pivot = seated ? SEATED_GROUND : FEET_Y;
    ctx.translate(0, pivot);
    if (lean !== 0) ctx.rotate(lean);
    ctx.scale(1 / Math.sqrt(sy), sy);
    ctx.translate(0, -pivot);
  }

  const scale = spriteScale(pixelScale(ctx));
  const photo = avatar.face === "photo" ? f.photos.get(f.photo) : null;
  const look = scale > 0 ? (f.pool === "thumb" ? thumbLooks : looks).get(lookKey(f), scale, photo) : null;
  let m: FigureModel;
  if (look) m = look.model ??= modelOf(avatar);
  else m = modelOf(avatar);
  const mood = avatar.face === "drawn" ? (f.mood ?? null) : null;
  // Blinking stays under reduced motion: it is small and keeps the room from looking frozen.
  const blink = blinkOf(now, seed);
  const onTop = backOnTop(avatar, facing);

  // The upper body rides the stride's bob and sinks with a crouch; the feet stay put.
  const dy = -bob + crouch;
  rig.toe = facing === "left" ? -1 : facing === "right" ? 1 : 0;
  rig.seated = seated;
  rig.back = facing === "up";
  rig.dy = seated ? 0 : dy;
  rig.step = step;
  rig.pose = pose;
  rig.grip = seated ? null : (f.grip ?? null);
  if (avatar.extra !== "none" && EXTRAS[avatar.extra].low && !onTop) layer(ctx, look, PART_UNDER, f, m, 0, null, dy);
  if (!seated) drawLegs(ctx, m, facing, step, pose);
  drawArmsPass(ctx, m, "before");
  layer(ctx, look, PART_TORSO, f, m, 0, null, dy);
  drawArmsPass(ctx, m, "after");
  if (onTop) layer(ctx, look, PART_TOP, f, m, 0, null, dy);
  // The head trails the body a little on each step (cos 2θ from the stride's sin θ, no trig),
  // scaled by the stride so it settles as the walk fades.
  const lag = striding ? (2 * step * step - 1) * 0.5 * Math.min(1, stride) : 0;
  ctx.translate(0, headY(seated, bob) + lag + crouch);
  layer(ctx, look, PART_HEAD, f, m, blink, mood, 0);
  ctx.translate(0, -(headY(seated, bob) + lag + crouch));
  // Hands raised in a gesture go over the head.
  if (pose && pose.gesture && pose.gestureK > 0.001) drawArmsPass(ctx, m, "late");
  rig.pose = null;
  rig.grip = null;
  ctx.restore();
}

/** The stride a pose (or the clock) gives at `now`, for callers placing things on the body (name ring, shadow). */
export function strideOf(pose: FigurePose | null | undefined, walking: boolean, now: number, seed: number): number {
  if (pose) return pose.stride > 0.001 ? Math.sin(pose.phase) * pose.stride : 0;
  return walking ? walkStep(now, seed) : 0;
}
