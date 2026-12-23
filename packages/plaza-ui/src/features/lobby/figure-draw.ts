import {
  AVATAR_RADIUS,
  type LobbyAvatar,
  type LobbyEmote,
  type LobbyExtra,
  type LobbyFacing,
  type LobbyGlasses,
  type LobbyHat,
  type LobbyOutfit,
  type LobbyPants,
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
import {
  crownDome,
  hatBand,
  hatBrim,
  HIDES_EARS,
  HIDES_HAIR,
  NEW_EXTRAS,
  NEW_GLASSES,
  NEW_HATS,
  pom,
  R_TORSO,
} from "./figure-wear";
import { LOOK_EXTRAS, LOOK_GLASSES, LOOK_HATS } from "./figure-wear-looks";
import { LOOK_OUTFITS } from "./figure-outfits";
import { MORE_COVERS, MORE_GLASSES, MORE_HATS, MORE_OUTFIT_BACKS, MORE_OUTFITS, MORE_SLEEVES } from "./figure-more";
import { OUTFIT_BACKS } from "./figure-outfits-back";
import { PACK_OUTFIT_BACKS, PACK_OUTFITS, PACK_SLEEVES } from "./figure-outfits-packs";
import { PACK_EXTRAS, PACK_GLASSES, PACK_HATS, PACK_HIDES_EARS, PACK_HIDES_HAIR } from "./figure-wear-packs";
import { damp } from "./interp";
import { turnOf, turnScale } from "./figure-turn";
import { drawAuraBack, drawAuraFront, drawCompanion } from "./figure-companion";
import { PACK_AURA_FRONT } from "./figure-companion-packs";
import { canvasFont } from "./lobby-font";
import type { PhotoCache } from "./photo-cache";

import {
  alpha,
  ball,
  capsule,
  celShade,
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
  /** Lying across a hammock (the figure is turned on its side): no companion pet beside it. */
  lying?: boolean;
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

/**
 * Where the head sits over the feet; walking bobs it. High enough that the chin clears the
 * shoulders and the outfit reads from the collar down.
 */
export function headY(seated: boolean, bob: number) {
  return seated ? HEAD_SEATED_Y : HEAD_STANDING_Y - bob;
}
const HEAD_STANDING_Y = -R * 1.03;
const HEAD_SEATED_Y = -R * 0.73;

/**
 * The head's outline: round, with the jaw only a touch fuller than a circle; a rounder box for the
 * blob. The crown and temples are the circle of radius `r` that hair, hats and glasses are drawn
 * round (figure-head.ts), so no skin shows past the hair.
 */
function headPath(ctx: Ctx, shape: LobbyAvatar["shape"], r: number) {
  ctx.beginPath();
  if (shape === "blob") {
    ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.6);
    return;
  }
  const a = r * HEAD_WIDE;
  const b = r * HEAD_TALL;
  for (let i = 0; i < SQUIRCLE.length; i += 2) {
    const x = SQUIRCLE[i]! * a;
    const y = SQUIRCLE[i + 1]! * b;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** The head's half width and half height, in head radii. */
const HEAD_WIDE = 1;
const HEAD_TALL = 1;
/** A unit superellipse (|x|^n + |y|^n = 1) as x, y pairs: a circle on top (n = 2), a slightly fuller jaw. */
const SQUIRCLE: readonly number[] = (() => {
  const out: number[] = [];
  for (let i = 0; i < 72; i++) {
    const t = (i / 72) * TAU;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const n = s > 0 ? 2.2 : 2;
    out.push(Math.sign(c) * Math.abs(c) ** (2 / n), Math.sign(s) * Math.abs(s) ** (2 / n));
  }
  return out;
})();

/** The whole head (with its hair, face and hat) is drawn at this share of `HEAD_R` about its centre. */
const HEAD_SCALE = 0.92;
/** Glasses are drawn this much larger about the eyes: bold, chunky frames. */
const GLASSES_SCALE = 1.15;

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
  } else if (shape === "fox") {
    // Tall and wide apart, with dark tips.
    for (const side of SIDES) {
      ctx.moveTo(side * r * 1.0, -r * 0.16);
      ctx.quadraticCurveTo(side * r * 1.16, -r * 0.9, side * r * 0.98, -r * 1.5);
      ctx.quadraticCurveTo(side * r * 0.5, -r * 1.24, side * r * 0.24, -r * 0.84);
    }
    ctx.fill();
    ctx.fillStyle = "#3a2a22";
    ctx.beginPath();
    for (const side of SIDES) {
      ctx.moveTo(side * r * 1.07, -r * 1.12);
      ctx.lineTo(side * r * 0.98, -r * 1.5);
      ctx.lineTo(side * r * 0.66, -r * 1.3);
    }
  } else if (shape === "mouse") {
    for (const side of SIDES) {
      ctx.moveTo(side * r * 0.86 + r * 0.56, -r * 0.92);
      ctx.arc(side * r * 0.86, -r * 0.92, r * 0.56, 0, TAU);
    }
  } else if (shape === "panda") {
    ctx.fillStyle = "#24212b";
    for (const side of SIDES) {
      ctx.moveTo(side * r * 0.74 + r * 0.36, -r * 0.84);
      ctx.arc(side * r * 0.74, -r * 0.84, r * 0.36, 0, TAU);
    }
  } else if (shape === "koala") {
    // Big and low, with a fluffy edge.
    for (const side of SIDES)
      for (const [dx, dy, size] of [
        [0, 0, 0.44],
        [0.3, 0.16, 0.2],
        [0.34, -0.12, 0.2],
        [0.14, -0.34, 0.2],
      ] as const) {
        const x = side * r * (1.02 + dx);
        const y = -r * 0.5 + dy * r;
        ctx.moveTo(x + r * size, y);
        ctx.arc(x, y, r * size, 0, TAU);
      }
  } else if (shape === "puppy") {
    // Floppy, hanging down the sides (drawn again over the hair by `floppyEars`).
    return;
  } else {
    return;
  }
  ctx.fill();
}

/** A puppy's ears hang from the crown over the head, so they go on after the hair. */
function floppyEars(ctx: Ctx, r: number, facing: LobbyFacing, head: string) {
  const fill = shade(head, -0.34);
  for (const side of SIDES) {
    // Side on, the far one is behind the head.
    if ((facing === "left" && side < 0) || (facing === "right" && side > 0)) continue;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(side * r * 0.5, -r * 0.94);
    ctx.bezierCurveTo(side * r * 1.1, -r * 1.12, side * r * 1.46, -r * 0.5, side * r * 1.3, r * 0.2);
    ctx.bezierCurveTo(side * r * 1.2, r * 0.46, side * r * 0.94, r * 0.3, side * r * 0.92, -r * 0.1);
    ctx.quadraticCurveTo(side * r * 0.88, -r * 0.56, side * r * 0.5, -r * 0.94);
    ctx.fill();
  }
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
  /** Seen from behind: outfits draw their back (no ties, buttons, plackets or zips). */
  back: boolean;
};

const CREAM = "#f4f1ea";
const GOLD = "#e0a526";

/** Thin, faint edge for the torso and skirts: just enough to read against a pale floor. */
const OUTLINE = 0.6;
const TORSO_CORNERS = R_TORSO;

/**
 * Cloth in the cel look: one flat colour. The shade step comes from the torso sprite's
 * `lightPass`, so every outfit gets the same hard-edged light. (The box arguments stay for the
 * outfits that pass them.)
 */
function clothFill(_ctx: Ctx, _t: Torso, fill: string, _y0 = 0, _y1 = 0): string {
  return fill;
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

/** A flat patch (pocket, panel): a rounded box in one colour, no stitching or outline. */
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

/** A crew neckline: a thick band round the neck, its lower edge showing under the chin. */
function neckline(ctx: Ctx, t: Torso, colour: string) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(0, t.y - 1.4, t.w * 0.22, 0.45, Math.PI - 0.45);
  ctx.stroke();
  ctx.lineCap = "butt";
}

/** A pointed shirt collar: two wings from the neck, `w` out and `drop` down to their points. */
function collarWings(ctx: Ctx, t: Torso, colour: string, w: number, drop: number) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (const side of SIDES) {
    ctx.moveTo(side * 0.4, t.y - 0.5);
    ctx.lineTo(side * w, t.y - 0.5);
    ctx.lineTo(side * w * 0.62, t.y + drop);
    ctx.lineTo(side * 0.4, t.y + drop * 0.62);
    ctx.closePath();
  }
  ctx.fill();
}

/** A necktie from `top` (the knot) down to its point at `bottom`. */
function tie(ctx: Ctx, top: number, bottom: number, colour: string) {
  poly(ctx, colour, -1.3, top, 1.3, top, 0.9, top + 2.2, -0.9, top + 2.2);
  poly(ctx, shade(colour, -0.1), -0.9, top + 2.2, 0.9, top + 2.2, 1.9, bottom - 1.8, 0, bottom, -1.9, bottom - 1.8);
}

/**
 * The sleeves of each outfit, drawn on the live arms: how much of the arm they cover (0 bare,
 * 0.5 short, 0.88 to the wrist), their colour (`cloth` for the outfit colour) and a cuff.
 */
/** A colour by name: the outfit colour (`cloth`), its dark shade, a lace tint, or a fixed hex. */
export type Swatch = "cloth" | "dark" | "lace" | `#${string}`;
export type Sleeve = { cover: number; fill: Swatch; cuff: Swatch | null };
const SHORT = 0.5;
const LONG = 0.88;
const SLEEVES: Record<LobbyOutfit, Sleeve> = {
  ...PACK_SLEEVES,
  ...MORE_SLEEVES,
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
  tracksuit: { cover: LONG, fill: "cloth", cuff: CREAM },
  hawaiian: { cover: SHORT, fill: "cloth", cuff: null },
  sailor: { cover: LONG, fill: CREAM, cuff: "#1e3a8a" },
  hivis: { cover: LONG, fill: "cloth", cuff: "#d9dee5" },
  coverall: { cover: LONG, fill: "cloth", cuff: "dark" },
  biker: { cover: LONG, fill: "#25222b", cuff: "#c9ced6" },
  kimono: { cover: 0.72, fill: "cloth", cuff: "lace" },
  tuxedo: { cover: LONG, fill: "#17151d", cuff: "#fbfaf6" },
  spacesuit: { cover: LONG, fill: "#eef1f5", cuff: "#aab2bd" },
  armor: { cover: LONG, fill: "#9aa6b6", cuff: "#c7ced9" },
};

const EXTRA_BACKS: Partial<Record<LobbyOutfit, (ctx: Ctx, t: Torso) => void>> = {
  ...PACK_OUTFIT_BACKS,
  ...MORE_OUTFIT_BACKS,
};

const OUTFITS: Record<LobbyOutfit, (ctx: Ctx, t: Torso) => void> = {
  ...LOOK_OUTFITS,
  ...PACK_OUTFITS,
  ...MORE_OUTFITS,
  tee(ctx, t) {
    torso(ctx, t, t.colour);
    neckline(ctx, t, t.dark);
  },
  hoodie(ctx, t) {
    torso(ctx, t, t.colour);
    // The kangaroo pocket: a soft pouch a shade deeper, with a seam and open sides.
    const px = t.x + t.w * 0.22;
    const py = t.y + t.h * 0.56;
    const pw = t.w * 0.56;
    const ph = t.h * 0.3;
    ctx.fillStyle = shade(t.colour, -0.2);
    ctx.beginPath();
    ctx.moveTo(px + 2, py);
    ctx.lineTo(px + pw - 2, py);
    ctx.quadraticCurveTo(px + pw + 0.5, py + ph * 0.5, px + pw, py + ph);
    ctx.lineTo(px, py + ph);
    ctx.quadraticCurveTo(px - 0.5, py + ph * 0.5, px + 2, py);
    ctx.fill();
    // Chunky drawstrings with round tips.
    for (const dx of [-2.6, 2.6]) {
      capsule(ctx, t.x + t.w / 2 + dx, t.y + 0.5, t.x + t.w / 2 + dx, t.y + t.h * 0.4, 1.6, CREAM);
      dot(ctx, t.x + t.w / 2 + dx, t.y + t.h * 0.42, 1.3, CREAM);
    }
  },
  shirt(ctx, t) {
    torso(ctx, t, t.colour);
    // A placket of big buttons and a pointed collar, its wings in cream.
    rect(ctx, -0.9, t.y + 2, 1.8, t.h - 2.4, t.dark);
    for (let i = 0; i < 3; i++) dot(ctx, 0, t.y + t.h * (0.4 + i * 0.22), 1, CREAM);
    collarWings(ctx, t, CREAM, 5.6, 5.2);
  },
  suit(ctx, t) {
    torso(ctx, t, t.colour);
    // A white shirt in a deep V, wide dark lapels along it, a red tie and two buttons.
    const v = t.y + t.h * 0.66;
    poly(ctx, CREAM, -4.6, t.y, 0, v, 4.6, t.y);
    for (const side of SIDES)
      poly(ctx, t.dark, side * 4.6, t.y, side * 0.4, v, side * 2.4, v, side * 7.4, t.y + 4.4, side * 6.6, t.y);
    tie(ctx, t.y + 1.4, v - 0.6, "#c0262f");
    for (let i = 0; i < 2; i++) dot(ctx, 0, v + 1.6 + i * 2.6, 1, t.dark);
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
    // A scooped neckline, a wide sash at the waist and a bow on it.
    ctx.fillStyle = t.bare;
    ctx.beginPath();
    ctx.arc(0, t.y - 0.5, t.w * 0.22, 0, Math.PI);
    ctx.fill();
    patch(ctx, t.x + 1, t.y + t.h * 0.42, t.w - 2, 2.4, t.light, 1.2);
    dot(ctx, 0, t.y + t.h * 0.42 + 1.2, 1.6, t.light);
  },
  overalls(ctx, t) {
    torso(ctx, t, CREAM);
    rect(ctx, t.x + 1, t.y + t.h * 0.35, t.w - 2, t.h * 0.65, t.colour);
    rect(ctx, t.x + t.w * 0.25, t.y + t.h * 0.15, t.w * 0.5, t.h * 0.3, t.colour);
    rect(ctx, t.x + t.w * 0.2, t.y, 2.6, t.h * 0.3, t.colour);
    rect(ctx, t.x + t.w * 0.8 - 2.6, t.y, 2.6, t.h * 0.3, t.colour);
    patch(ctx, -2.6, t.y + t.h * 0.34, 5.2, 3.4, t.dark, 1);
    dot(ctx, t.x + t.w * 0.2 + 1.3, t.y + t.h * 0.27, 1.4, "#f2d06b");
    dot(ctx, t.x + t.w * 0.8 - 1.3, t.y + t.h * 0.27, 1.4, "#f2d06b");
  },
  jacket(ctx, t) {
    torso(ctx, t, CREAM);
    // Open over a cream tee: two fronts with a zip edge, dark collar points and pockets.
    rect(ctx, t.x, t.y, t.w * 0.38, t.h, t.colour);
    rect(ctx, t.x + t.w * 0.62, t.y, t.w * 0.38, t.h, t.colour);
    rect(ctx, t.x + t.w * 0.38 - 1.4, t.y, 1.4, t.h, t.light);
    for (const side of SIDES) {
      poly(ctx, t.dark, side * t.w * 0.12, t.y, side * t.w * 0.36, t.y, side * t.w * 0.14, t.y + 4.6);
      patch(ctx, side * t.w * 0.3 - 2.2, t.y + t.h * 0.66, 4.4, 1.8, t.dark, 0.9);
    }
  },
  polo(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, t.colour);
    patch(ctx, cx - 1.4, t.y + 1, 2.8, t.h * 0.46, t.dark, 1.4);
    dot(ctx, cx, t.y + t.h * 0.26, 0.95, CREAM);
    dot(ctx, cx, t.y + t.h * 0.42, 0.95, CREAM);
    collarWings(ctx, t, lighten(t.colour, 0.5), 6, 4.6);
  },
  sweater(ctx, t) {
    torso(ctx, t, t.colour);
    patch(ctx, t.x + 1, t.y + t.h - 3, t.w - 2, 2.6, t.dark, 1.3);
    neckline(ctx, t, t.dark);
    // A fat knitted zigzag across the chest.
    const y = t.y + t.h * 0.5;
    const step = (t.w - 4) / 6;
    ctx.strokeStyle = lighten(t.colour, 0.5);
    ctx.lineWidth = 2.4;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(t.x + 2, y);
    for (let i = 1; i <= 6; i++) ctx.lineTo(t.x + 2 + i * step, i % 2 ? y - 2.2 : y + 0.4);
    ctx.stroke();
  },
  batik(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, t.colour);
    // Kawung: four petals round a dark centre, in a staggered grid.
    // Kawung, big and bold: four plump petals round a dark centre, two rows of two.
    ctx.fillStyle = t.light;
    ctx.beginPath();
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 2; col++) {
        const mx = t.x + t.w * (0.26 + col * 0.48) + (row ? t.w * 0.06 : -t.w * 0.04);
        const my = t.y + t.h * (0.36 + row * 0.38);
        for (const [ox, oy, rot] of [
          [0, -1.6, 0],
          [0, 1.6, 0],
          [-1.6, 0, Math.PI / 2],
          [1.6, 0, Math.PI / 2],
        ] as const) {
          ctx.moveTo(mx + ox + 0.9, my + oy);
          ctx.ellipse(mx + ox, my + oy, 0.9, 1.5, rot, 0, TAU);
        }
      }
    }
    ctx.fill();
    for (let row = 0; row < 2; row++)
      for (let col = 0; col < 2; col++)
        dot(
          ctx,
          t.x + t.w * (0.26 + col * 0.48) + (row ? t.w * 0.06 : -t.w * 0.04),
          t.y + t.h * (0.36 + row * 0.38),
          0.7,
          t.dark,
        );
    rect(ctx, cx - 0.6, t.y + 1, 1.2, t.h - 2, t.dark);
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
    dot(ctx, cx - 2.3, t.y + t.h * 0.64, 1.15, t.dark);
    dot(ctx, cx - 2.3, t.y + t.h * 0.84, 1.15, t.dark);
    patch(ctx, t.x + t.w * 0.64, t.y + t.h * 0.52, 4.6, 1.8, t.dark, 0.9);
  },
  labcoat(ctx, t) {
    const cx = t.x + t.w / 2;
    const grey = "#c9c4b8";
    ctx.fillStyle = clothFill(ctx, t, "#fbfaf6", t.y, t.y + t.h + 2);
    ctx.strokeStyle = alpha(grey, 0.5);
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
    // Broad lapels a step greyer than the coat, the opening down the middle.
    ctx.fillStyle = "#d8d2c5";
    ctx.beginPath();
    for (const side of SIDES) {
      ctx.moveTo(cx + side * 3.8, t.y);
      ctx.lineTo(cx + side * 6.6, t.y);
      ctx.lineTo(cx + side * 1, t.y + t.h * 0.55);
      ctx.lineTo(cx, t.y + t.h * 0.45);
      ctx.closePath();
    }
    ctx.fill();
    rect(ctx, cx - 0.6, t.y + t.h * 0.5, 1.2, t.h * 0.5 + 1.5, grey);
    capsule(
      ctx,
      t.x + t.w * 0.64 + 1.6,
      t.y + t.h * 0.5 - 2,
      t.x + t.w * 0.64 + 1.6,
      t.y + t.h * 0.5 + 1,
      1.5,
      "#3c64b1",
    );
    patch(ctx, t.x + t.w * 0.64, t.y + t.h * 0.5, 5, 3.4, grey, 1);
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
    ctx.fillStyle = t.bare;
    ctx.beginPath();
    ctx.arc(cx, t.y - 0.5, t.w * 0.2, 0, Math.PI);
    ctx.fill();
    patch(ctx, t.x + 1.5, t.y + t.h * 0.42, t.w - 3, 1.8, t.light, 0.9);
  },
  // Seasonal outfits (Imlek, Lebaran, Hari Kartini).
  cheongsam(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, t.colour);
    rect(ctx, t.x + 1.5, t.y + t.h - 2.2, t.w - 3, 1, GOLD);
    // The opening runs from the collar across to the far armpit, closed with frog knots.
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, t.y + 1.5);
    ctx.quadraticCurveTo(cx + t.w * 0.16, t.y + t.h * 0.2, t.x + t.w - 1.5, t.y + t.h * 0.36);
    ctx.stroke();
    ctx.lineCap = "butt";
    patch(ctx, cx + t.w * 0.08, t.y + t.h * 0.12, 2.8, 1.5, GOLD, 0.75);
    patch(ctx, cx + t.w * 0.26, t.y + t.h * 0.24, 2.8, 1.5, GOLD, 0.75);
    // Plum blossoms low on the near side.
    for (const [px, py] of [
      [0.26, 0.58],
      [0.4, 0.74],
      [0.18, 0.8],
    ] as const) {
      dot(ctx, t.x + t.w * px, t.y + t.h * py, 1.5, t.light);
      dot(ctx, t.x + t.w * px, t.y + t.h * py, 0.6, GOLD);
    }
    // Mandarin collar.
    patch(ctx, cx - t.w * 0.2, t.y - 1.4, t.w * 0.4, 2.8, t.dark, 1.2);
    rect(ctx, cx - t.w * 0.2 + 1, t.y + 0.4, t.w * 0.4 - 2, 1, GOLD);
  },
  koko(ctx, t) {
    const cx = t.x + t.w / 2;
    const stitch = lum(t.colour) > 0.6 ? shade(t.colour, -0.35) : CREAM;
    torso(ctx, t, t.colour);
    // Embroidery either side of the placket, and along the band collar.
    rect(ctx, cx - 0.6, t.y + 1, 1.2, t.h * 0.55, t.dark);
    for (let i = 0; i < 4; i++) {
      const y = t.y + 2.6 + i * 2.5;
      dot(ctx, cx - 2.8, y, 1, stitch);
      dot(ctx, cx + 2.8, y, 1, stitch);
    }
    patch(ctx, cx - t.w * 0.2, t.y - 0.6, t.w * 0.4, 3, t.light, 1.5);
    dot(ctx, cx, t.y + t.h * 0.3, 0.95, CREAM);
    dot(ctx, cx, t.y + t.h * 0.46, 0.95, CREAM);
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
    // Kutu baru: a contrasting panel down the middle, pinned with brooches.
    const pw = t.w * 0.28;
    rect(ctx, cx - pw / 2, t.y + 0.75, pw, t.h - 1.5, lace);
    for (let i = 0; i < 3; i++) {
      dot(ctx, cx, t.y + t.h * (0.26 + i * 0.24), 1.6, GOLD);
      dot(ctx, cx, t.y + t.h * (0.26 + i * 0.24), 0.75, "#c8102e");
    }
    // A lace trim along the hem.
    for (let i = 0; i < 5; i++) dot(ctx, t.x + 2.4 + i * ((t.w - 4.8) / 4), t.y + t.h - 0.6, 1.2, lace);
  },
  // Phase 3.
  turtleneck(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, t.colour);
    // The rolled neck, and ribbing at the hem.
    // A fat rolled neck: a plump band with its lower half one shade step down, and a ribbed hem.
    patch(ctx, cx - t.w * 0.26, t.y - 2.8, t.w * 0.52, 4.2, t.colour, 2.1);
    patch(ctx, cx - t.w * 0.26, t.y - 0.6, t.w * 0.52, 2, celShade(t.colour, 0.24), 1);
    patch(ctx, t.x + 1, t.y + t.h - 2.6, t.w - 2, 2.2, celShade(t.colour, 0.24), 1.1);
  },
  blouse(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, t.colour);
    // A round Peter Pan collar and a row of pearl buttons.
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    for (const side of SIDES) {
      ctx.moveTo(cx + side * 3 + 3.6, t.y + 2);
      ctx.ellipse(cx + side * 3, t.y + 2, 3.6, 2.8, side * 0.35, 0, TAU);
    }
    ctx.fill();
    for (let i = 0; i < 3; i++) dot(ctx, cx, t.y + t.h * (0.42 + i * 0.18), 1.05, CREAM);
    // A gathered waist: a band one shade step down.
    patch(ctx, t.x + 0.8, t.y + t.h * 0.74, t.w - 1.6, 2, celShade(t.colour, 0.22), 1);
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
    for (let i = 0; i < 3; i++) dot(ctx, cx - 2.5, t.y + t.h * (0.52 + i * 0.16), 1.15, lighten(t.colour, 0.55));
    for (const side of SIDES) patch(ctx, cx + side * t.w * 0.3 - 2.4, t.y + t.h * 0.62, 4.8, 3.4, t.dark, 1);
  },
  flannel(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, t.colour);
    // A tartan check: dark bands both ways and a thin light line.
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(t.x, t.y, t.w, t.h, TORSO_CORNERS);
    ctx.clip();
    // A bold buffalo check: wide bands both ways, darker where they cross.
    ctx.fillStyle = alpha(t.dark, 0.4);
    for (let x = t.x + 1.5; x < t.x + t.w; x += 6) ctx.fillRect(x, t.y, 3, t.h);
    for (let y = t.y + 1.5; y < t.y + t.h; y += 6) ctx.fillRect(t.x, y, t.w, 3);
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
    rect(ctx, cx - 0.6, t.y + 2, 1.2, t.h - 2.5, t.dark);
    for (const side of SIDES) patch(ctx, cx + side * 4.5 - 2.2, t.y + t.h * 0.26, 4.4, 1.8, t.dark, 0.8);
  },
  stripes(ctx, t) {
    torso(ctx, t, CREAM);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(t.x, t.y, t.w, t.h, TORSO_CORNERS);
    ctx.clip();
    ctx.fillStyle = t.colour;
    for (let y = t.y + 1.4; y < t.y + t.h; y += 4.2) ctx.fillRect(t.x, y, t.w, 2.2);
    ctx.restore();
    // A crew neck.
    ctx.strokeStyle = t.dark;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(t.x + t.w / 2, t.y - 1.5, t.w * 0.2, 0.35, Math.PI - 0.35);
    ctx.stroke();
  },
  jersey(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, t.colour);
    // Side panels, a V neck and a big number.
    rect(ctx, t.x + 0.6, t.y + 3, 2.2, t.h - 4, CREAM);
    rect(ctx, t.x + t.w - 2.8, t.y + 3, 2.2, t.h - 4, CREAM);
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 3.5, t.y);
    ctx.lineTo(cx, t.y + 3);
    ctx.lineTo(cx + 3.5, t.y);
    ctx.stroke();
    ctx.fillStyle = CREAM;
    ctx.font = "800 8.5px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("10", cx, t.y + t.h * 0.62);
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
    // Chest pocket flaps a shade deeper with copper buttons, and a waistband.
    for (const side of SIDES) {
      patch(ctx, cx + side * t.w * 0.3 - 2.6, t.y + t.h * 0.24, 5.2, 2.8, "#34507a", 1);
      dot(ctx, cx + side * t.w * 0.3, t.y + t.h * 0.24 + 1.6, 1, "#c8873a");
    }
    patch(ctx, t.x + 0.6, t.y + t.h - 2.4, t.w - 1.2, 2, "#3a5784", 0.9);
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
      // Each roll's underside one hard shade step down, so the baffles read as plump tubes.
      ctx.fillStyle = celShade(t.colour, 0.26);
      ctx.beginPath();
      ctx.roundRect(t.x - 1, y + h * 0.58, t.w + 2, h * 0.42 + 0.8, [0, 0, h * 0.5, h * 0.5]);
      ctx.fill();
    }
    rect(ctx, t.x + t.w / 2 - 0.6, t.y - 1, 1.2, t.h + 2, t.dark);
    patch(ctx, t.x + t.w / 2 - 1.2, t.y + 1, 2.4, 2, "#c9c4b8", 0.8);
  },
  apron(ctx, t) {
    const cx = t.x + t.w / 2;
    torso(ctx, t, CREAM);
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
    rect(ctx, cx - t.w * 0.26, t.y - 1, 1.4, 3, t.colour);
    rect(ctx, cx + t.w * 0.26 - 1.4, t.y - 1, 1.4, 3, t.colour);
    patch(ctx, cx - 3.2, t.y + t.h * 0.62, 6.4, 3.6, celShade(t.colour, 0.24), 1.2);
  },
  raincoat(ctx, t) {
    const cx = t.x + t.w / 2;
    // A slicker, longer than the torso, with chunky toggles.
    ctx.fillStyle = clothFill(ctx, t, t.colour, t.y, t.y + t.h + 3);
    ctx.strokeStyle = t.line;
    ctx.lineWidth = OUTLINE;
    ctx.beginPath();
    ctx.roundRect(t.x - 0.8, t.y, t.w + 1.6, t.h + 3, TORSO_CORNERS);
    ctx.fill();
    ctx.stroke();
    rect(ctx, cx - 0.6, t.y + 1, 1.2, t.h + 1.5, t.dark);
    for (let i = 0; i < 3; i++) patch(ctx, cx - 2.4, t.y + t.h * (0.3 + i * 0.24), 4.8, 2, "#f4f1ea", 1);
  },
};

// ---------------------------------------------------------------------------------------------
// Body: proportions, colours, limbs, pants and shoes

/** Standing torso: top, height and width. The head hides its top, so no neck shows. */
const TORSO_Y = -R * 0.36;
const TORSO_H = R * 0.78;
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
export const HAND_R = R * 0.155;
/** Half the height of a shoe; its sole sits on the ground line. */
const SHOE_RY = 2.3;
/** Where a standing leg ends, inside the shoe. */
const ANKLE_Y = FEET_Y - SHOE_RY * 2 + 0.7;

/** A colour with its cel shade step (`cel`, the side away from the light) and a deeper detail shade. */
type Tone = { base: string; cel: string; dark: string };
function tone(hex: string): Tone {
  return { base: hex, cel: celShade(hex), dark: shade(hex, -0.22) };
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
  chinos: "#c2a878",
  cropped: "#6d7f94",
  "denim-shorts": "#5b7fb0",
  "bike-shorts": "#2b2f3a",
  batik: "#5a3420",
  "midi-skirt": "#8c4a5e",
  "track-pants": "#1f3a6e",
  plaid: "#7a2f36",
  "ripped-jeans": "#5f84b8",
  harem: "#7a5a9c",
  "bell-bottoms": "#a8662c",
  tutu: "#f2a0c4",
};
/** Pants that are really a skirt over the hips (drawn with the torso), and how far down it falls. */
const SKIRT_DROP: Partial<Record<LobbyPants, number>> = {
  skirt: 4.8,
  pleated: 5.4,
  "long-skirt": 13,
  sarong: 12.5,
  "midi-skirt": 8.6,
  tutu: 4.4,
};
/** Skirts with the legs bare under them. */
const BARE_LEG: ReadonlySet<LobbyPants> = new Set(["skirt", "pleated", "midi-skirt", "tutu"]);
/** Pants that stop short: where on the leg (0 hip, 1 ankle) the hem is, and how much it stands off. */
const SHORT_HEM: Partial<Record<LobbyPants, readonly [at: number, flare: number]>> = {
  shorts: [0.56, 0.8],
  "denim-shorts": [0.48, 0.9],
  "bike-shorts": [0.62, -0.4],
  culottes: [0.78, 1.6],
  cropped: [0.84, 0],
};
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
  "slip-ons": "#2f6f8f",
  "mary-janes": "#5a1f3a",
  chelsea: "#6b4630",
  geta: "#b98a55",
  "football-boots": "#3fb0e8",
  ballet: "#f4b8c8",
  "bunny-slippers": "#f7f1ea",
  "cowboy-boots": "#a4622c",
  "moon-boots": "#d7dde6",
  "roller-skates": "#ff7fb0",
  "light-ups": "#4b3fd1",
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

/** A band of cloth across the leg between `from` and `to` (0 hip, 1 ankle), cut flat: a cuff or a turn-up. */
function cuff(
  ctx: Ctx,
  hx: number,
  hy: number,
  fx: number,
  fy: number,
  from: number,
  to: number,
  w: number,
  fill: string,
) {
  ctx.strokeStyle = fill;
  ctx.lineWidth = w;
  ctx.lineCap = "butt";
  ctx.beginPath();
  ctx.moveTo(lerp(hx, fx, from), lerp(hy, fy, from));
  ctx.lineTo(lerp(hx, fx, to), lerp(hy, fy, to));
  ctx.stroke();
}

/** A trouser leg opening from `w0` wide at `at` down the leg to `w1` at a flat hem, with its stitched edge. */
function flare(
  ctx: Ctx,
  hx: number,
  hy: number,
  fx: number,
  fy: number,
  at: number,
  w0: number,
  w1: number,
  leg: Tone,
) {
  const x = lerp(hx, fx, at);
  const y = lerp(hy, fy, at);
  const end = fy + 1.5;
  const side = (from: number, to: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x + w0 * from, y);
    ctx.lineTo(x + w0 * to, y);
    ctx.quadraticCurveTo(lerp(x, fx, 0.5) + w0 * to, lerp(y, end, 0.5), fx + w1 * to, end);
    ctx.lineTo(fx + w1 * from, end);
    ctx.quadraticCurveTo(lerp(x, fx, 0.5) + w0 * from, lerp(y, end, 0.5), x + w0 * from, y);
    ctx.fill();
  };
  side(-0.5, 0.5, leg.base);
  side(0.2, 0.5, leg.cel);
  ctx.fillStyle = leg.dark;
  ctx.fillRect(fx - w1 / 2, end - 0.7, w1, 0.7);
}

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
  if (bareShin || BARE_LEG.has(m.pants)) {
    capsule(ctx, hx, hy, fx, fy, LEG_W * 0.9, bare.base, bare.cel);
    return;
  }
  const short = SHORT_HEM[m.pants];
  if (short) {
    const [at, flare] = short;
    capsule(ctx, hx, hy, fx, fy, LEG_W * 0.9, bare.base, bare.cel);
    const w = LEG_W + 0.6 + flare;
    cuff(ctx, hx, hy, fx, fy, 0, at, w, leg.base);
    // The shaded side, then the hem: a turn-up on denim, a stitched edge on the rest.
    cuff(ctx, hx + w * 0.34, hy, fx + w * 0.34, fy, 0, at, w * 0.32, leg.cel);
    const turned = m.pants === "denim-shorts";
    cuff(ctx, hx, hy, fx, fy, at - (turned ? 0.12 : 0.08), at, w + 0.3, turned ? lighten(leg.base, 0.45) : leg.dark);
    return;
  }
  const w = m.pants === "leggings" ? LEG_W * 0.86 : m.pants === "wide" || m.pants === "harem" ? LEG_W + 1 : LEG_W;
  capsule(ctx, hx, hy, fx, fy, w, leg.base, leg.cel);
  switch (m.pants) {
    case "wide":
      flare(ctx, hx, hy, fx, fy, 0.1, LEG_W + 1, LEG_W + 2.2, leg);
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
      cuff(ctx, hx, hy, fx, fy, 0.84, 1.1, LEG_W + 0.7, shade(leg.base, 0.12));
      break;
    case "ripped-jeans":
      // Torn at the thigh and the knee, the skin showing through, on a rolled cuff.
      for (const at of [0.34, 0.6]) {
        const x = lerp(hx, fx, at);
        const y = lerp(hy, fy, at);
        capsule(ctx, x - 1.2, y, x + 1.2, y, 1.5, lighten(leg.base, 0.5));
        capsule(ctx, x - 0.9, y, x + 0.9, y, 0.8, bare.base);
      }
      cuff(ctx, hx, hy, fx, fy, 0.88, 1.1, LEG_W + 0.6, lighten(leg.base, 0.3));
      break;
    case "bell-bottoms":
      // Close at the knee, then opening wide over the shoe.
      flare(ctx, hx, hy, fx, fy, 0.45, LEG_W, LEG_W + 3.2, leg);
      break;
    case "harem":
      // Full through the leg, gathered into a band at the ankle.
      capsule(
        ctx,
        lerp(hx, fx, 0.35),
        lerp(hy, fy, 0.35),
        lerp(hx, fx, 0.68),
        lerp(hy, fy, 0.68),
        LEG_W + 2.6,
        leg.base,
        leg.cel,
      );
      cuff(ctx, hx, hy, fx, fy, 0.9, 1.1, LEG_W - 0.4, leg.dark);
      break;
    case "track-pants":
      // Two stripes down the outside and a zip cuff.
      for (const at of [1.1, 2.3])
        capsule(ctx, hx + (hx < 0 ? -at : at), hy + 0.6, fx + (hx < 0 ? -at : at), fy - 1, 0.55, CREAM);
      cuff(ctx, hx, hy, fx, fy, 0.9, 1.1, LEG_W - 0.4, leg.dark);
      break;
    case "plaid": {
      // A check: two bands across and one line down.
      const line = alpha(lighten(leg.base, 0.6), 0.75);
      for (const at of [0.3, 0.55, 0.8]) {
        const x = lerp(hx, fx, at);
        const y = lerp(hy, fy, at);
        capsule(ctx, x - 1.9, y, x + 1.9, y, 0.6, line);
      }
      capsule(ctx, hx + 0.7, hy + 0.6, fx + 0.7, fy - 0.6, 0.6, leg.dark);
      break;
    }
    case "batik": {
      // Kawung: small pale petals in pairs, over a plain hem band.
      const petal = "#e3b86a";
      for (const [at, dx] of [
        [0.26, -1],
        [0.26, 1],
        [0.5, 0],
        [0.72, -1],
        [0.72, 1],
      ] as const)
        ball(ctx, lerp(hx, fx, at) + dx * 1.15, lerp(hy, fy, at), 0.62, 0.85, petal, null);
      cuff(ctx, hx, hy, fx, fy, 0.93, 1.1, LEG_W + 0.3, petal);
      break;
    }
    case "chinos":
      // A slim turn-up and the slant of a pocket.
      cuff(ctx, hx, hy, fx, fy, 0.88, 1.1, LEG_W + 0.4, leg.dark);
      capsule(ctx, hx + (hx < 0 ? -1.6 : 1.6), hy + 2.2, hx + (hx < 0 ? -0.7 : 0.7), hy + 1.2, 0.6, leg.dark);
      break;
    case "trousers":
      capsule(ctx, lerp(hx, fx, 0.2), lerp(hy, fy, 0.2), lerp(hx, fx, 0.85), lerp(hy, fy, 0.85), 0.55, leg.cel);
      break;
    case "joggers":
      cuff(ctx, hx, hy, fx, fy, 0.82, 1.1, LEG_W - 0.8, leg.dark);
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

/** A shoe's sole: a flat slab on the ground line, turned up a little at the toe side on. */
function sole(ctx: Ctx, x: number, ground: number, rx: number, thick: number, toe: number, colour: string) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  if (toe === 0) ctx.roundRect(x - rx, ground - thick, rx * 2, thick, thick * 0.45);
  else {
    const heel = x - toe * rx * 0.92;
    const tip = x + toe * rx;
    ctx.moveTo(heel, ground - thick);
    ctx.lineTo(tip - toe * 0.5, ground - thick - 0.25);
    ctx.quadraticCurveTo(tip + toe * 0.5, ground - thick * 0.8, tip - toe * 0.5, ground - 0.35);
    ctx.quadraticCurveTo(tip - toe * 1.2, ground, tip - toe * 2, ground);
    ctx.lineTo(heel + toe * 0.5, ground);
    ctx.quadraticCurveTo(heel - toe * 0.15, ground, heel, ground - thick);
    ctx.closePath();
  }
  ctx.fill();
}

/**
 * A shoe's upper, flat on its sole at `base` and `h` high: from the front a rounded toe box; side on
 * a heel, the collar round the ankle and the instep sloping to the toe. Its one shade is a band
 * along the bottom.
 */
function upper(ctx: Ctx, x: number, base: number, rx: number, h: number, toe: number, fill: string, cel: string) {
  const path = (r: number, high: number) => {
    ctx.beginPath();
    if (toe === 0) {
      ctx.moveTo(x - r, base);
      ctx.bezierCurveTo(x - r * 1.04, base - high * 0.86, x - r * 0.66, base - high, x, base - high);
      ctx.bezierCurveTo(x + r * 0.66, base - high, x + r * 1.04, base - high * 0.86, x + r, base);
    } else {
      const heel = x - toe * r * 0.88;
      const tip = x + toe * r;
      ctx.moveTo(heel, base);
      ctx.bezierCurveTo(
        heel - toe * 0.4,
        base - high * 0.6,
        heel - toe * 0.1,
        base - high * 1.1,
        heel + toe * 0.7,
        base - high * 1.1,
      );
      ctx.lineTo(x + toe * r * 0.08, base - high);
      ctx.bezierCurveTo(x + toe * r * 0.4, base - high * 0.62, tip, base - high * 0.78, tip, base - high * 0.12);
      ctx.lineTo(tip - toe * 0.2, base);
    }
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = cel;
  path(rx, h);
  ctx.save();
  ctx.translate(0, -h * 0.16);
  ctx.fillStyle = fill;
  path(rx * 0.985, h * 0.86);
  ctx.restore();
}

/** A boot's shaft from `top` down to the foot at `base`, `w` wide, with its collar. */
function shaft(ctx: Ctx, x: number, top: number, base: number, w: number, s: Tone, collar: string) {
  ctx.fillStyle = s.cel;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, top, w, base - top, [1, 1, 0.4, 0.4]);
  ctx.fill();
  ctx.fillStyle = s.base;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, top, w * 0.7, base - top, [1, 0, 0, 0.4]);
  ctx.fill();
  ctx.fillStyle = collar;
  ctx.beginPath();
  ctx.roundRect(x - w / 2 - 0.35, top - 0.5, w + 0.7, 1.3, 0.6);
  ctx.fill();
}

/** Laces: `n` short bars down the instep. */
function laces(ctx: Ctx, x: number, y: number, toe: number, n: number, colour: string) {
  for (let i = 0; i < n; i++) {
    const cx = x + toe * (0.5 + i * 0.95);
    const cy = y + i * (toe === 0 ? 0.95 : 0.6);
    const half = toe === 0 ? 1.05 : 0.6;
    capsule(ctx, cx - half, cy - toe * 0.3, cx + half, cy + toe * 0.3, 0.55, colour);
  }
}

/** A bare foot on an open sole, for sandals. */
function openFoot(ctx: Ctx, m: FigureModel, far: boolean, x: number, base: number, rx: number, toe: number) {
  const skin = m.bare[far ? 1 : 0]!;
  upper(ctx, x, base, rx - 0.45, SHOE_RY * 1.15, toe, skin.base, skin.cel);
}

/**
 * One shoe on the ground line `ground`, under a leg at `x`: a sole, an upper with a toe and a heel,
 * and what makes the kind. `toe` is -1 or 1 side on (the shoe runs forward past the leg) and 0 from
 * the front or back; from behind there are no laces or toe caps, but a heel tab.
 */
function drawShoe(ctx: Ctx, m: FigureModel, far: boolean, x: number, ground: number, toe: number, back: boolean) {
  const s = m.shoe[far ? 1 : 0]!;
  const side = toe !== 0;
  const rx = side ? 4.7 : 3.45;
  const sx = x + toe * 1.5;
  const h = SHOE_RY * 1.65;
  /** Sole then upper; returns where the upper starts. */
  const build = (thick: number, soleColour: string, high = h, wide = 0) => {
    const base = ground - thick + 0.2;
    sole(ctx, sx, ground, rx + 0.35 + wide, thick, toe, soleColour);
    upper(ctx, sx, base, rx, high, toe, s.base, s.cel);
    return base;
  };
  const cap = (base: number, colour: string) => {
    if (back) return;
    if (side) ball(ctx, sx + toe * (rx - 1.35), base - 0.95, 1.4, 1, colour, null);
    else ball(ctx, sx, base - 0.85, rx * 0.68, 0.95, colour, null);
  };
  const heelTab = (base: number, colour: string) => {
    if (back) capsule(ctx, sx, base - h * 0.8, sx, base - h * 0.35, 1.2, colour);
  };
  switch (m.shoes) {
    case "none":
      build(0.9, s.dark);
      return;
    case "sneakers": {
      const base = build(1.3, CREAM);
      cap(base, CREAM);
      heelTab(base, CREAM);
      if (!back) laces(ctx, sx, base - h * (side ? 0.86 : 0.88), toe, 2, CREAM);
      return;
    }
    case "hightops": {
      const base = ground - 1.1;
      shaft(ctx, x, base - 6, base - 1, LEG_W + 0.5, s, s.dark);
      build(1.3, CREAM);
      cap(base, CREAM);
      if (!back) laces(ctx, x, base - 5, 0, 3, CREAM);
      if (side) ball(ctx, x, base - 3.4, 0.95, 0.95, CREAM, null);
      return;
    }
    case "runners": {
      // A thick foam sole that kicks up behind, and a swoosh.
      const base = build(1.7, "#f4f1ea", h * 0.95, 0.3);
      capsule(ctx, sx - rx * 0.8, ground - 0.35, sx + rx * 0.75, ground - 0.35, 0.6, lighten(s.base, 0.25));
      if (side) {
        capsule(ctx, sx - toe * 2.6, base - 1.9, sx - toe * 0.4, base - 0.8, 0.8, "#f4f1ea");
        capsule(ctx, sx - toe * 0.4, base - 0.8, sx + toe * 2.2, base - 1.9, 0.8, "#f4f1ea");
      } else if (!back) laces(ctx, sx, base - h * 0.82, 0, 2, "#f4f1ea");
      heelTab(base, "#f4f1ea");
      return;
    }
    case "boots": {
      const base = ground - 1.2;
      shaft(ctx, x, base - 6.2, base - 1, LEG_W + 0.7, s, shade(s.base, 0.16));
      build(1.4, "#2a1d14");
      // A block heel under the back.
      if (side) capsule(ctx, sx - toe * 3.4, ground - 0.8, sx - toe * 2.6, ground - 0.8, 1.6, "#2a1d14");
      if (!back) laces(ctx, x, base - 4.8, 0, 3, "#e3c48a");
      return;
    }
    case "safetyboots": {
      // A work boot: a lugged sole, a steel toe cap and a bright band.
      const base = ground - 1.5;
      shaft(ctx, x, base - 5.6, base - 1, LEG_W + 0.8, s, "#e9b824");
      build(1.7, "#1b1b20", h, 0.3);
      for (const lug of [-0.62, -0.1, 0.42])
        capsule(ctx, sx + rx * lug, ground - 0.3, sx + rx * (lug + 0.16), ground - 0.3, 0.6, "#4a4a52");
      cap(base, "#9aa3ab");
      if (!back) laces(ctx, x, base - 4, 0, 2, "#e9b824");
      return;
    }
    case "rainboots": {
      // Tall and smooth, one pale band, a shine down the front.
      const base = ground - 1;
      shaft(ctx, x, base - 7.6, base - 1, LEG_W + 1, s, shade(s.base, -0.16));
      build(1.2, shade(s.base, -0.3));
      if (!back) capsule(ctx, x - 1.3, base - 5.8, x - 1.3, base - 3, 0.8, alpha(CREAM, 0.7));
      return;
    }
    case "loafers": {
      const base = build(0.9, "#24160c", h * 0.86);
      if (back) return;
      // The apron and the bar with its gold bit.
      const at = sx + toe * 1;
      capsule(ctx, at - (side ? 0.9 : 1.9), base - h * 0.56, at + (side ? 0.9 : 1.9), base - h * 0.5, 1, s.dark);
      ball(ctx, at, base - h * 0.54, 0.8, 0.55, "#e9b824", null);
      return;
    }
    case "oxfords": {
      const base = build(1, "#24160c", h * 0.9);
      if (side) capsule(ctx, sx - toe * 3.3, ground - 0.6, sx - toe * 2.7, ground - 0.6, 1.2, "#24160c");
      if (back) return;
      // The toe cap's seam, and laces.
      if (side) capsule(ctx, sx + toe * 2.1, base - 2.1, sx + toe * 2.5, base - 0.4, 0.5, s.dark);
      else capsule(ctx, sx - 1.9, base - 1.3, sx + 1.9, base - 1.3, 0.5, s.dark);
      laces(ctx, sx, base - h * 0.76, toe, 2, s.dark);
      return;
    }
    case "heels":
      if (!side) {
        capsule(ctx, sx, ground - 1.6, sx, ground - 0.4, 1, s.dark);
        upper(ctx, sx, ground - (back ? 1.4 : 0.3), rx - 0.7, h * 0.78, 0, s.base, s.cel);
        return;
      }
      // Side on: the heel lifted on a spike, the arch curving down to a pointed toe.
      capsule(ctx, sx - toe * 3.1, ground - 2.6, sx - toe * 2.8, ground - 0.4, 0.9, s.dark);
      ctx.fillStyle = s.base;
      ctx.beginPath();
      ctx.moveTo(sx - toe * 3.9, ground - 4.6);
      ctx.quadraticCurveTo(sx - toe * 4.2, ground - 2.6, sx - toe * 2.8, ground - 2.3);
      ctx.quadraticCurveTo(sx - toe * 0.4, ground - 1.6, sx + toe * 0.8, ground);
      ctx.lineTo(sx + toe * 4.4, ground);
      ctx.quadraticCurveTo(sx + toe * 4.6, ground - 1.1, sx + toe * 2.4, ground - 1.9);
      ctx.quadraticCurveTo(sx - toe * 0.2, ground - 2.8, sx - toe * 1.6, ground - 3.4);
      ctx.quadraticCurveTo(sx - toe * 2.8, ground - 3.7, sx - toe * 3.9, ground - 4.6);
      ctx.closePath();
      ctx.fill();
      return;
    case "flats": {
      // Low, with skin over the instep and a bow at the toe.
      const base = ground - 0.6;
      openFoot(ctx, m, far, sx, base, rx, toe);
      sole(ctx, sx, ground, rx, 0.8, toe, s.dark);
      upper(ctx, sx, base, rx - 0.1, h * 0.56, toe, s.base, s.cel);
      if (back) return;
      const at = sx + toe * 2.3;
      const bow = lighten(s.base, 0.45);
      for (const e of SIDES) ball(ctx, at + e * 0.85, base - h * 0.42, 0.75, 0.55, bow, null);
      ball(ctx, at, base - h * 0.42, 0.4, 0.4, s.dark, null);
      return;
    }
    case "platforms": {
      const base = ground - 2.6;
      sole(ctx, sx, ground, rx + 0.3, 2.9, toe, "#e8dfcf");
      capsule(ctx, sx - rx * 0.8, ground - 0.5, sx + rx * 0.75, ground - 0.5, 0.7, celShade("#e8dfcf", 0.24));
      const pale = s.base.toLowerCase() === "#f4f1ea";
      upper(ctx, sx, base, rx - 0.1, h * 0.8, toe, pale ? "#e879a8" : s.base, pale ? celShade("#e879a8") : s.cel);
      if (!back) capsule(ctx, x - 1.6, base - h * 0.66, x + 1.6, base - h * 0.66, 0.8, CREAM);
      return;
    }
    case "clogs": {
      // Rounder and higher at the toe, vents on top and a strap round the heel.
      const base = build(1.3, shade(s.base, -0.25), h * 1.02, 0.25);
      if (side) capsule(ctx, sx - toe * 3.6, base - 2.4, sx - toe * 0.4, base - 3, 0.8, s.dark);
      if (back) return;
      for (const [dx, dy] of [
        [-1, 0.62],
        [0, 0.78],
        [1, 0.62],
      ] as const)
        ball(
          ctx,
          sx + dx * (side ? 0.85 : 1.15) + toe * 1.9,
          base - h * (side ? dy - 0.12 : dy),
          0.42,
          0.42,
          s.dark,
          null,
        );
      return;
    }
    case "slippers": {
      // A soft closed slipper with a fluffy collar.
      const base = build(1, "#efe6d6", h * 0.88);
      const fluff = lighten(s.base, 0.45);
      const from = side ? sx - toe * 3.2 : sx - 1.9;
      const to = side ? sx + toe * 0.3 : sx + 1.9;
      for (let i = 0; i < 4; i++)
        ball(ctx, lerp(from, to, i / 3), base - h * (side ? 0.9 : 0.78), 0.95, 0.85, fluff, null);
      return;
    }
    case "slip-ons": {
      // Low canvas with elastic at the sides and a checked toe.
      const base = build(1.3, CREAM, h * 0.86);
      if (back) return;
      if (side) capsule(ctx, sx + toe * 0.2, base - h * 0.78, sx + toe * 0.7, base - h * 0.5, 0.9, s.dark);
      for (let row = 0; row < 2; row++)
        for (let i = 0; i < 3; i++) {
          if ((row + i) % 2 === 1) continue;
          ctx.fillStyle = CREAM;
          ctx.fillRect(sx + (side ? toe * 1.4 - 0.5 : -1.65) + i * 1.1, base - 2.1 + row * 0.85, 1.1, 0.85);
        }
      return;
    }
    case "mary-janes": {
      const base = ground - 0.9;
      openFoot(ctx, m, far, sx, base, rx, toe);
      sole(ctx, sx, ground, rx + 0.2, 1.1, toe, "#24160c");
      upper(ctx, sx, base, rx - 0.05, h * 0.6, toe, s.base, s.cel);
      // The strap over the instep, with its button.
      const y = base - h * 0.74;
      capsule(ctx, sx - (side ? toe * 1.7 : 2.3), y, sx + (side ? toe * 0.4 : 2.3), y, 0.9, s.base);
      if (!back) ball(ctx, sx + (side ? 0 : 1.8), y, 0.55, 0.55, "#e9d9a8", null);
      return;
    }
    case "chelsea": {
      const base = ground - 1.1;
      shaft(ctx, x, base - 5.2, base - 1, LEG_W + 0.5, s, s.dark);
      build(1.2, "#2a1d14");
      // The elastic gusset at the ankle, and the pull tab behind.
      if (side) ball(ctx, x, base - 3.2, 1.05, 1.9, "#2a1d14", null);
      else if (back) capsule(ctx, x, base - 5.8, x, base - 4.6, 1, "#2a1d14");
      else for (const e of SIDES) capsule(ctx, x + e * 2.4, base - 4.4, x + e * 2.4, base - 2.4, 0.9, "#2a1d14");
      return;
    }
    case "cowboy-boots": {
      const base = ground - 1;
      shaft(ctx, x, base - 7, base - 1, LEG_W + 0.8, s, s.dark);
      build(1, "#3b2416", h * 0.92);
      if (side) capsule(ctx, sx - toe * 3.3, ground - 1.1, sx - toe * 2.9, ground - 0.7, 1.6, "#3b2416");
      // The scalloped top and the stitched flame.
      const stitch = lighten(s.base, 0.55);
      ball(ctx, x, base - 7.1, 1.3, 0.9, stitch, null);
      capsule(ctx, x, base - 5.6, x, base - 3, 0.6, stitch);
      for (const e of SIDES) capsule(ctx, x, base - 3.4, x + e * 1.6, base - 4.9, 0.6, stitch);
      return;
    }
    case "moon-boots": {
      // Fat padded rings, all sole and shaft.
      const base = ground - 1.5;
      sole(ctx, sx, ground, rx + 0.5, 1.8, toe, "#64748b");
      upper(ctx, sx, base, rx + 0.2, h * 1.05, toe, s.base, s.cel);
      for (const [dy, w] of [
        [3, 1.4],
        [5, 1.2],
        [6.9, 1],
      ] as const)
        ball(ctx, x, base - dy, (LEG_W + w) / 2 + 0.2, 1.35, s.base, s.cel);
      capsule(ctx, x - 1.8, base - 4, x + 1.8, base - 4, 0.6, "#ff8a3d");
      if (!back) capsule(ctx, sx - 1.2 + toe, base - 1.9, sx + 1.2 + toe, base - 1.9, 0.7, "#ff8a3d");
      return;
    }
    case "football-boots": {
      const base = ground - 1.5;
      // Studs, then a thin plate under a snug upper.
      for (const k of side ? [-0.7, -0.35, 0.25, 0.6] : [-0.6, 0, 0.6])
        capsule(ctx, sx + rx * k, ground - 0.9, sx + rx * k, ground - 0.4, 0.8, "#2b2f3a");
      sole(ctx, sx, ground - 0.8, rx + 0.1, 0.8, toe, "#2b2f3a");
      upper(ctx, sx, base, rx, h * 0.88, toe, s.base, s.cel);
      if (back) return;
      laces(ctx, sx, base - h * 0.74, toe, 2, CREAM);
      if (side)
        for (const k of [-2.4, -1.5, -0.6])
          capsule(ctx, sx + toe * k, base - 0.5, sx + toe * (k + 0.7), base - 1.9, 0.5, CREAM);
      return;
    }
    case "ballet": {
      const base = ground - 0.4;
      openFoot(ctx, m, far, sx, base, rx - 0.3, toe);
      upper(ctx, sx, base, rx - 0.3, h * 0.58, toe, s.base, s.cel);
      // Ribbons crossed up the ankle.
      const satin = shade(s.base, -0.08);
      capsule(ctx, x - 1.9, base - 2.6, x + 1.9, base - 4.4, 0.8, satin);
      capsule(ctx, x + 1.9, base - 2.6, x - 1.9, base - 4.4, 0.8, satin);
      capsule(ctx, x - 2, base - 5.2, x + 2, base - 5.2, 0.9, satin);
      return;
    }
    case "geta": {
      // A wooden board on two teeth, a red thong, bare toes.
      const base = ground - 2.3;
      const wood = s.cel;
      for (const k of side ? [-0.45, 0.4] : [0]) {
        ctx.fillStyle = wood;
        ctx.fillRect(sx + rx * k - (side ? 0.6 : rx * 0.8), ground - 1.6, side ? 1.3 : rx * 1.6, 1.6);
      }
      openFoot(ctx, m, far, sx, base + 0.1, rx - 0.2, toe);
      sole(ctx, sx, ground - 1.4, rx + 0.3, 1, toe, s.base);
      if (back) return;
      const at = sx + toe * 2.4;
      capsule(ctx, at, base - 0.6, sx - (side ? toe * 0.9 : 1.9), base - 2, 0.9, "#c0262f");
      if (!side) capsule(ctx, at, base - 0.6, sx + 1.9, base - 2, 0.9, "#c0262f");
      return;
    }
    case "bunny-slippers": {
      const base = build(1, "#e8dfcf", h);
      if (back) {
        ball(ctx, sx, base - 1.6, 1.1, 1.1, "#ffffff", null);
        return;
      }
      const face = sx + toe * 2.2;
      for (const e of SIDES) {
        capsule(ctx, face + e * 0.9 - toe * 1, base - 3, face + e * 1.3 - toe * 1.8, base - 5.2, 1.3, s.base);
        capsule(
          ctx,
          face + e * 0.95 - toe * 1.05,
          base - 3.4,
          face + e * 1.25 - toe * 1.7,
          base - 4.9,
          0.55,
          "#f5a9bd",
        );
        ball(ctx, face + e * 0.95, base - 1.7, 0.4, 0.5, "#1a0f0a", null);
      }
      ball(ctx, face + toe * 0.6, base - 1, 0.5, 0.38, "#f07f9c", null);
      return;
    }
    case "roller-skates": {
      const base = ground - 2.6;
      shaft(ctx, x, base - 5, base - 1, LEG_W + 0.5, s, lighten(s.base, 0.4));
      upper(ctx, sx, base, rx - 0.1, h * 0.95, toe, s.base, s.cel);
      sole(ctx, sx, ground - 1.8, rx, 0.9, toe, "#e6eaf0");
      for (const k of side ? [-0.62, 0.52] : [-0.5, 0.5]) {
        ball(ctx, sx + rx * k, ground - 1, side ? 1.35 : 1, 1.05, "#38d6c4", null);
        ball(ctx, sx + rx * k, ground - 1, 0.45, 0.4, CREAM, null);
      }
      if (!back) laces(ctx, x, base - 4, 0, 3, CREAM);
      return;
    }
    case "light-ups": {
      const base = build(1.9, "#eef1f7", h, 0.3);
      // Lamps along the sole, and a star on the side.
      const lamps = ["#ff4d8d", "#ffd166", "#38e0c8"];
      lamps.forEach((lamp, i) => ball(ctx, sx + (i - 1) * rx * 0.62, ground - 0.95, 0.75, 0.6, lamp, null));
      cap(base, "#eef1f7");
      if (back) return;
      if (side) ball(ctx, sx - toe * 1.6, base - 1.7, 0.95, 0.95, "#ffd166", null);
      laces(ctx, sx, base - h * (side ? 0.86 : 0.88), toe, 2, "#38e0c8");
      return;
    }
    case "sandals":
    case "guest": {
      const guest = m.shoes === "guest";
      const strap = guest ? "#3fa7a0" : s.base;
      openFoot(ctx, m, far, sx, ground - 0.9, rx, toe);
      sole(ctx, sx, ground, rx + 0.25, 1.1, toe, guest ? s.base : s.dark);
      const y = ground - 2.3;
      if (side) {
        capsule(ctx, sx + toe * 1.1, y - 0.7, sx + toe * 2.2, y + 1.1, 1.4, strap);
        if (!guest) capsule(ctx, sx - toe * 3.4, y - 1.1, sx - toe * 0.4, y - 1.5, 0.9, strap);
      } else {
        capsule(ctx, sx - 2.4, y + 0.4, sx + 2.4, y + 0.4, 1.4, strap);
        if (!guest) capsule(ctx, sx - 1.8, y - 1.4, sx + 1.8, y - 1.4, 0.9, strap);
      }
      if (!guest && !back) ball(ctx, sx + (side ? toe * 1.6 : 1.5), y + 0.3, 0.5, 0.5, "#e9b824", null);
      return;
    }
    case "flipflops": {
      openFoot(ctx, m, far, sx, ground - 0.8, rx, toe);
      sole(ctx, sx, ground, rx + 0.25, 1, toe, s.base);
      if (back) return;
      const at = sx + toe * 2.6;
      const y = ground - (side ? 1.5 : 1.3);
      capsule(ctx, at, y, sx - (side ? toe * 0.8 : 1.9), y - (side ? 1.3 : 1.7), 0.8, s.dark);
      if (!side) capsule(ctx, at, y, sx + 1.9, y - 1.7, 0.8, s.dark);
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
const BARE_SHIN: ReadonlySet<LobbyPants> = new Set([
  "shorts",
  "denim-shorts",
  "bike-shorts",
  "culottes",
  "cropped",
  ...BARE_LEG,
]);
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
  if (kind === "tutu") {
    // Three layers of net standing out from the hips, the lowest the widest and palest.
    for (const [drop, out, light] of [
      [1.2, 6.4, 0.45],
      [0, 5, 0.22],
      [-1.6, 3.2, 0],
    ] as const) {
      ctx.fillStyle = light > 0 ? lighten(colour, light) : colour;
      const y = bottom + drop - 0.6;
      const x0 = t.x - out;
      const wide = t.w + out * 2;
      ctx.beginPath();
      ctx.moveTo(t.x + 1.5, top);
      ctx.lineTo(t.x + t.w - 1.5, top);
      ctx.lineTo(x0 + wide, y);
      const n = 7;
      for (let i = n; i > 0; i--)
        ctx.quadraticCurveTo(x0 + (wide * (i - 0.5)) / n, y + 1.8, x0 + (wide * (i - 1)) / n, y);
      ctx.closePath();
      ctx.fill();
    }
    return;
  }
  ctx.fillStyle = colour;
  ctx.strokeStyle = alpha(shade(colour, -0.45), 0.25);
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
  if (m.cover < 1) capsule(ctx, sx, sy, hx, hy, ARM_W * 0.86, bare.base, bare.cel);
  const sleeve = m.sleeve?.[k];
  if (sleeve) {
    const ex = lerp(sx, hx, m.cover);
    const ey = lerp(sy, hy, m.cover);
    capsule(ctx, sx, sy, ex, ey, ARM_W, sleeve.base, sleeve.cel);
    if (m.cuff) capsule(ctx, lerp(sx, hx, m.cover - 0.12), lerp(sy, hy, m.cover - 0.12), ex, ey, ARM_W + 0.2, m.cuff);
  }
  ball(ctx, hx, hy, HAND_R, HAND_R, bare.base, bare.cel);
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
    capsule(ctx, sx, sy, ex, ey, ARM_W * 0.86, bare.base, bare.cel);
    capsule(ctx, ex, ey, hx, hy, ARM_W * 0.86, bare.base, bare.cel);
  }
  const sleeve = m.sleeve?.[k];
  if (sleeve) {
    const cover = m.cover * total;
    if (cover <= l1) {
      capsule(ctx, sx, sy, lerp(sx, ex, cover / l1), lerp(sy, ey, cover / l1), ARM_W, sleeve.base, sleeve.cel);
    } else {
      const u = (cover - l1) / l2;
      capsule(ctx, sx, sy, ex, ey, ARM_W, sleeve.base, sleeve.cel);
      capsule(ctx, ex, ey, lerp(ex, hx, u), lerp(ey, hy, u), ARM_W, sleeve.base, sleeve.cel);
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
  ball(ctx, hx, hy, HAND_R, HAND_R, bare.base, bare.cel);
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
  const bareShin = BARE_SHIN.has(m.pants);
  const shinEnd = SEATED_GROUND - SHOE_RY * 2 + 0.7;
  for (const leg of SIDES) {
    const far = toe !== 0 && leg < 0;
    const lap = m.lap[far ? 1 : 0]!;
    if (toe === 0) {
      const x = leg * R * 0.22;
      drawLeg(ctx, m, false, x, hem - 1, x + leg * 0.3, shinEnd, bareShin);
      ball(ctx, x, hem - 0.6, LEG_W * 0.68, 2.7, lap.base, lap.cel);
      drawShoe(ctx, m, false, x + leg * 0.3, SEATED_GROUND, 0, false);
    } else {
      const kx = toe * R * 0.5 - leg * toe * 1.4;
      drawLeg(ctx, m, far, kx, hem - 2.4, kx + toe * 0.6, shinEnd, bareShin);
      capsule(ctx, -toe * 2 - leg * toe * 1.4, hem - 2.6, kx, hem - 2.4, LEG_W + 0.4, lap.base, lap.cel);
      drawShoe(ctx, m, far, kx + toe * 0.6, SEATED_GROUND, toe, false);
    }
  }
  // The arms (hands resting on the lap) are drawn live over this (`drawArmSlot`), so a seated
  // figure can wave or type with the same arm instead of growing a second one.
}

// ---------------------------------------------------------------------------------------------
// Hats

/** Hats that sit over the crown: hair that would stick up through them is left out. */
const HAT_COVERS: ReadonlySet<LobbyHat> = new Set<LobbyHat>([
  ...MORE_COVERS,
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
  "caping",
  "blangkon",
  "earflap",
  "propeller",
  "frog-hat",
  "mushroom-cap",
  "pirate",
  "moto-helmet",
  "jester",
  "viking",
]);

/** A chunky band over the crown, for hats that are really a headband with something on it. */
function crownBand(ctx: Ctx, r: number, colour: string) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.06 + 0.6, r + 0.8, 0, Math.PI * 1.14, Math.PI * 1.86);
  ctx.stroke();
  ctx.lineCap = "butt";
}

/** A plump four-point star (fill set by the caller). */
function star4(ctx: Ctx, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.5);
  ctx.quadraticCurveTo(x + s * 0.35, y - s * 0.35, x + s * 1.5, y);
  ctx.quadraticCurveTo(x + s * 0.35, y + s * 0.35, x, y + s * 1.5);
  ctx.quadraticCurveTo(x - s * 0.35, y + s * 0.35, x - s * 1.5, y);
  ctx.quadraticCurveTo(x - s * 0.35, y - s * 0.35, x, y - s * 1.5);
  ctx.fill();
}

/** A chunky five-point star (fill set by the caller). */
function star5(ctx: Ctx, x: number, y: number, s: number) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rad = k % 2 === 0 ? s : s * 0.5;
    ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Hats sit on the head, drawn around the head's centre with radius `r`. `side` is -1 facing left;
 * `facing` lets a hat with a front (a tiara's jewels, a carved pumpkin) hide it from behind.
 */
const HATS: Record<Exclude<LobbyHat, "none">, (ctx: Ctx, r: number, side: number, facing: LobbyFacing) => void> = {
  ...NEW_HATS,
  ...LOOK_HATS,
  ...PACK_HATS,
  ...MORE_HATS,
  cap(ctx, r, side, facing) {
    const red = "#d42a36";
    const s = side >= 0 ? 1 : -1;
    crownDome(ctx, r, -r * 0.32, 1.1, 1.0, red);
    hatBand(ctx, r, -r * 0.5, 0.2, 1.1, shade(red, -0.1));
    if (facing === "down") {
      // The peak toward us: a fat bill over the brow, its thick front edge a shade down.
      hatBrim(ctx, r, -r * 0.4, 0.98, 0.2, red);
    } else if (facing !== "up") {
      // Side on: the peak sticks out the way the head faces.
      ctx.fillStyle = celShade(red, 0.34);
      ctx.beginPath();
      ctx.roundRect(s >= 0 ? r * 0.1 : -r * 1.62, -r * 0.42, r * 1.52, r * 0.3, r * 0.15);
      ctx.fill();
      ctx.fillStyle = red;
      ctx.beginPath();
      ctx.roundRect(s >= 0 ? r * 0.1 : -r * 1.62, -r * 0.5, r * 1.52, r * 0.24, r * 0.12);
      ctx.fill();
    } else {
      // From behind: the strap opening above the band.
      ctx.fillStyle = "#2b2b33";
      ctx.beginPath();
      ctx.roundRect(-r * 0.26, -r * 0.62, r * 0.52, r * 0.2, [r * 0.1, r * 0.1, 0, 0]);
      ctx.fill();
    }
    pom(ctx, 0, -r * 1.3, r * 0.13, red);
  },
  beanie(ctx, r) {
    const blue = "#3f6cc4";
    crownDome(ctx, r, -r * 0.25, 1.12, 1.12, blue);
    // A thick turned-up cuff with a few bold ribs, and a big pom.
    hatBand(ctx, r, -r * 0.62, 0.42, 1.16, shade(blue, -0.12));
    ctx.fillStyle = shade(blue, -0.2);
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.roundRect(i * r * 0.4 - r * 0.07, -r * 0.56, r * 0.14, r * 0.3, r * 0.07);
      ctx.fill();
    }
    pom(ctx, 0, -r * 1.42, r * 0.3, CREAM);
  },
  hardhat(ctx, r) {
    const yellow = "#f5bd0c";
    hatBrim(ctx, r, -r * 0.42, 1.28, 0.2, shade(yellow, -0.06));
    crownDome(ctx, r, -r * 0.42, 0.98, 0.9, yellow);
    // A raised ridge over the crown.
    ctx.fillStyle = shade(yellow, 0.1);
    ctx.beginPath();
    ctx.roundRect(-r * 0.14, -r * 1.3, r * 0.28, r * 0.88, r * 0.14);
    ctx.fill();
  },
  party(ctx, r) {
    const pink = "#d2508e";
    ctx.fillStyle = pink;
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, -r * 0.62);
    ctx.quadraticCurveTo(-r * 0.2, -r * 1.5, 0, -r * 2.05);
    ctx.quadraticCurveTo(r * 0.2, -r * 1.5, r * 0.72, -r * 0.62);
    ctx.quadraticCurveTo(0, -r * 0.52, -r * 0.72, -r * 0.62);
    ctx.fill();
    // Two fat stripes, clipped to the cone.
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "#f7d15a";
    ctx.fillRect(-r, -r * 1.06, r * 2, r * 0.2);
    ctx.fillRect(-r, -r * 1.52, r * 2, r * 0.17);
    ctx.restore();
    pom(ctx, 0, -r * 2.05, r * 0.22, "#f7d15a");
  },
  crown(ctx, r) {
    const gold = "#f0bf26";
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(-r * 0.82, -r * 0.62);
    ctx.lineTo(-r * 0.88, -r * 1.42);
    ctx.lineTo(-r * 0.42, -r * 1.06);
    ctx.lineTo(0, -r * 1.58);
    ctx.lineTo(r * 0.42, -r * 1.06);
    ctx.lineTo(r * 0.88, -r * 1.42);
    ctx.lineTo(r * 0.82, -r * 0.62);
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.strokeStyle = gold;
    ctx.lineWidth = r * 0.14;
    ctx.stroke();
    ctx.fill();
    hatBand(ctx, r, -r * 0.86, 0.28, 0.86, shade(gold, -0.12));
    for (const [x, y] of [
      [-0.88, -1.42],
      [0, -1.58],
      [0.88, -1.42],
    ] as const)
      pom(ctx, x * r, y * r, r * 0.1, gold);
    pom(ctx, 0, -r * 0.72, r * 0.13, "#d62a3a");
  },
  flower(ctx, r, side) {
    const x = (side >= 0 ? 1 : -1) * r * 0.62;
    const y = -r * 0.78;
    ctx.fillStyle = "#f472b6";
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - Math.PI / 2;
      const px = x + Math.cos(a) * r * 0.24;
      const py = y + Math.sin(a) * r * 0.24;
      ctx.moveTo(px + r * 0.2, py);
      ctx.arc(px, py, r * 0.2, 0, TAU);
    }
    ctx.fill();
    pom(ctx, x, y, r * 0.14, "#f7d15a");
  },
  bucket(ctx, r) {
    const tan = "#d9c39a";
    // A soft brim that droops all round, then the crown with a band.
    ctx.fillStyle = celShade(tan, 0.3);
    ctx.beginPath();
    ctx.moveTo(-r * 0.92, -r * 0.62);
    ctx.lineTo(r * 0.92, -r * 0.62);
    ctx.quadraticCurveTo(r * 1.3, -r * 0.4, r * 1.32, -r * 0.14);
    ctx.quadraticCurveTo(0, -r * 0.04, -r * 1.32, -r * 0.14);
    ctx.quadraticCurveTo(-r * 1.3, -r * 0.4, -r * 0.92, -r * 0.62);
    ctx.fill();
    ctx.fillStyle = shade(tan, -0.04);
    ctx.beginPath();
    ctx.moveTo(-r * 0.92, -r * 0.62);
    ctx.lineTo(r * 0.92, -r * 0.62);
    ctx.quadraticCurveTo(r * 1.28, -r * 0.44, r * 1.3, -r * 0.24);
    ctx.quadraticCurveTo(0, -r * 0.16, -r * 1.3, -r * 0.24);
    ctx.quadraticCurveTo(-r * 1.28, -r * 0.44, -r * 0.92, -r * 0.62);
    ctx.fill();
    crownDome(ctx, r, -r * 0.56, 0.86, 0.8, tan);
    hatBand(ctx, r, -r * 0.78, 0.22, 0.86, "#8a6f45");
  },
  cowboy(ctx, r) {
    const brown = "#8a5a2b";
    // A wide brim curling up at both ends, its thick front edge a shade down.
    for (const [fill, dy] of [
      [celShade("#6b4423", 0.3), r * 0.08],
      ["#6b4423", 0],
    ] as const) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(-r * 1.62, -r * 0.92 + dy);
      ctx.quadraticCurveTo(-r * 1.3, -r * 0.22 + dy, 0, -r * 0.26 + dy);
      ctx.quadraticCurveTo(r * 1.3, -r * 0.22 + dy, r * 1.62, -r * 0.92 + dy);
      ctx.quadraticCurveTo(r * 1.05, -r * 0.5 + dy, 0, -r * 0.58 + dy);
      ctx.quadraticCurveTo(-r * 1.05, -r * 0.5 + dy, -r * 1.62, -r * 0.92 + dy);
      ctx.fill();
    }
    ctx.fillStyle = brown;
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, -r * 0.52);
    ctx.quadraticCurveTo(-r * 0.78, -r * 1.42, -r * 0.4, -r * 1.42);
    ctx.quadraticCurveTo(0, -r * 1.1, r * 0.4, -r * 1.42);
    ctx.quadraticCurveTo(r * 0.78, -r * 1.42, r * 0.72, -r * 0.52);
    ctx.closePath();
    ctx.fill();
    hatBand(ctx, r, -r * 0.82, 0.22, 0.72, "#3b2416");
  },
  beret(ctx, r, side) {
    const s = side >= 0 ? 1 : -1;
    const red = "#d6455a";
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.ellipse(s * r * 0.18, -r * 0.86, r * 1.12, r * 0.5, -s * 0.16, 0, TAU);
    ctx.fill();
    // Its thick rolled rim a step down, and the little stalk.
    hatBand(ctx, r, -r * 0.68, 0.2, 0.86, celShade(red, 0.3));
    ctx.fillStyle = shade(red, -0.12);
    ctx.beginPath();
    ctx.roundRect(s * r * 0.18 - r * 0.07, -r * 1.48, r * 0.14, r * 0.24, r * 0.07);
    ctx.fill();
  },
  headband(ctx, r, side) {
    const s = side >= 0 ? 1 : -1;
    const red = "#e5533d";
    hatBand(ctx, r, -r * 0.74, 0.3, 0.98, red);
    rect(ctx, -r * 0.96, -r * 0.62, r * 1.92, r * 0.08, CREAM);
    // The knot and two fat tails at the side.
    ctx.fillStyle = shade(red, -0.1);
    ctx.beginPath();
    ctx.roundRect(s * r * 0.86, -r * 0.62, r * 0.22, r * 0.5, r * 0.11);
    ctx.roundRect(s * r * 1.04, -r * 0.56, r * 0.22, r * 0.42, r * 0.11);
    ctx.fill();
    pom(ctx, s * r * 0.94, -r * 0.6, r * 0.13, red);
  },
  tophat(ctx, r) {
    const black = "#262f3d";
    hatBrim(ctx, r, -r * 0.6, 1.1, 0.2, "#1a212c");
    ctx.fillStyle = black;
    ctx.beginPath();
    ctx.roundRect(-r * 0.62, -r * 2.0, r * 1.24, r * 1.44, [r * 0.16, r * 0.16, r * 0.06, r * 0.06]);
    ctx.fill();
    // The top, seen a little from above, a step lighter.
    ctx.fillStyle = shade(black, 0.08);
    ctx.beginPath();
    ctx.ellipse(0, -r * 2.0, r * 0.62, r * 0.12, 0, 0, TAU);
    ctx.fill();
    rect(ctx, -r * 0.62, -r * 0.92, r * 1.24, r * 0.26, "#c3283a");
  },
  wizard(ctx, r, side) {
    const s = side >= 0 ? 1 : -1;
    const purple = "#5340b0";
    ctx.fillStyle = purple;
    ctx.beginPath();
    ctx.moveTo(-r * 0.86, -r * 0.6);
    ctx.quadraticCurveTo(-r * 0.3, -r * 1.3, s * r * 0.55, -r * 2.3);
    ctx.quadraticCurveTo(r * 0.3, -r * 1.3, r * 0.86, -r * 0.6);
    ctx.closePath();
    ctx.fill();
    hatBrim(ctx, r, -r * 0.6, 1.32, 0.26, "#43329a");
    ctx.fillStyle = "#f7d15a";
    star5(ctx, -r * 0.2, -r * 1.1, r * 0.17);
    star5(ctx, r * 0.24, -r * 1.55, r * 0.12);
    dot(ctx, r * 0.36, -r * 0.98, r * 0.07, "#f7d15a");
  },
  // Seasonal hats (see SEASONAL_PARTS in @plaza/contracts).
  santa(ctx, r, side) {
    const fur = "#fbfaf6";
    ctx.save();
    // Drawn flopping right, mirrored when the figure faces left.
    ctx.scale(side >= 0 ? 1 : -1, 1);
    ctx.fillStyle = "#d42532";
    ctx.beginPath();
    ctx.moveTo(-r * 0.96, -r * 0.55);
    ctx.quadraticCurveTo(-r * 0.8, -r * 1.6, r * 0.12, -r * 1.7);
    ctx.quadraticCurveTo(r * 0.9, -r * 1.72, r * 1.16, -r * 1.0);
    ctx.quadraticCurveTo(r * 0.64, -r * 1.2, r * 0.96, -r * 0.55);
    ctx.closePath();
    ctx.fill();
    // A fat fur cuff and pom.
    hatBand(ctx, r, -r * 0.8, 0.42, 1.08, fur);
    pom(ctx, r * 1.14, -r * 1.0, r * 0.28, fur);
    ctx.restore();
  },
  reindeer(ctx, r) {
    crownBand(ctx, r, "#6b4423");
    ctx.lineCap = "round";
    // Chunky antlers: thick round beams, no outline.
    ctx.strokeStyle = "#b07a45";
    ctx.lineWidth = 2.6;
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
    ctx.lineCap = "butt";
    // A sprig of holly on the band.
    ctx.fillStyle = "#2f8a5f";
    ctx.beginPath();
    ctx.ellipse(-r * 0.22, -r * 1.0, r * 0.2, r * 0.11, -0.5, 0, TAU);
    ctx.ellipse(r * 0.1, -r * 1.02, r * 0.2, r * 0.11, 0.5, 0, TAU);
    ctx.fill();
    pom(ctx, -r * 0.05, -r * 0.96, r * 0.1, "#d42532");
  },
  "glitter-tiara"(ctx, r, _side, facing) {
    const silver = "#e6e9ef";
    if (facing === "up") {
      hatBand(ctx, r, -r * 0.84, 0.16, 0.74, silver);
      return;
    }
    const peaks = [
      -0.74, -0.66, -0.72, -0.88, -0.44, -1.04, -0.22, -0.92, 0, -1.34, 0.22, -0.92, 0.44, -1.04, 0.72, -0.88,
    ];
    ctx.fillStyle = silver;
    ctx.strokeStyle = silver;
    ctx.lineJoin = "round";
    ctx.lineWidth = r * 0.1;
    ctx.beginPath();
    for (let i = 0; i < peaks.length; i += 2) ctx.lineTo(peaks[i]! * r, peaks[i + 1]! * r);
    ctx.lineTo(r * 0.74, -r * 0.66);
    ctx.quadraticCurveTo(0, -r * 0.76, -r * 0.74, -r * 0.66);
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = "#e0457b";
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.2);
    ctx.lineTo(r * 0.16, -r * 0.98);
    ctx.lineTo(0, -r * 0.78);
    ctx.lineTo(-r * 0.16, -r * 0.98);
    ctx.fill();
    dot(ctx, -r * 0.42, -r * 0.84, r * 0.1, "#38a3d8");
    dot(ctx, r * 0.42, -r * 0.84, r * 0.1, "#38a3d8");
    ctx.fillStyle = "#f7d15a";
    star4(ctx, r * 0.94, -r * 1.22, r * 0.16);
    star4(ctx, -r * 0.96, -r * 1.04, r * 0.12);
  },
  "heart-band"(ctx, r) {
    crownBand(ctx, r, "#e0457b");
    for (const sx of SIDES) {
      ctx.strokeStyle = "#7a2a4a";
      ctx.lineWidth = 1.3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.4, -r * 0.92);
      ctx.quadraticCurveTo(sx * r * 0.36, -r * 1.3, sx * r * 0.62, -r * 1.5);
      ctx.stroke();
      ctx.lineCap = "butt";
      ctx.fillStyle = "#e85a8c";
      heart(ctx, sx * r * 0.66, -r * 2.02, r * 0.6);
    }
  },
  "imlek-cap"(ctx, r) {
    const red = "#d0182f";
    crownDome(ctx, r, -r * 0.42, 1.0, 0.92, red);
    // Six bold segments, the seams a step darker.
    ctx.fillStyle = shade(red, -0.14);
    for (const sx of [-0.5, 0, 0.5]) {
      ctx.beginPath();
      ctx.roundRect(sx * r - r * 0.05, -r * 1.24, r * 0.1, r * 0.7, r * 0.05);
      ctx.fill();
    }
    hatBand(ctx, r, -r * 0.62, 0.24, 1.02, GOLD);
    pom(ctx, 0, -r * 1.42, r * 0.2, GOLD);
    pom(ctx, 0, -r * 0.84, r * 0.15, GOLD);
  },
  peci(ctx, r) {
    const black = "#23232b";
    ctx.fillStyle = black;
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, -r * 0.38);
    ctx.lineTo(-r * 0.84, -r * 1.06);
    ctx.quadraticCurveTo(0, -r * 1.22, r * 0.84, -r * 1.06);
    ctx.lineTo(r * 0.9, -r * 0.38);
    ctx.closePath();
    ctx.fill();
    // The flat top, a step lighter so it reads on black hair, and a band at the base.
    ctx.fillStyle = "#3a3a46";
    ctx.beginPath();
    ctx.ellipse(0, -r * 1.07, r * 0.84, r * 0.16, 0, 0, TAU);
    ctx.fill();
    hatBand(ctx, r, -r * 0.54, 0.16, 0.9, "#15151a");
  },
  "bunny-ears"(ctx, r, side) {
    crownBand(ctx, r, "#e879a8");
    for (const sx of SIDES) {
      ctx.save();
      ctx.translate(sx * r * 0.36, -r * 0.86);
      // The ear on the facing side tips over a little more.
      ctx.rotate(sx * (sx === (side >= 0 ? 1 : -1) ? 0.42 : 0.14));
      ctx.fillStyle = "#fbfaf6";
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.5, r * 0.26, r * 0.58, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#f4a6c0";
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.46, r * 0.13, r * 0.42, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  },
  lotus(ctx, r, side) {
    const x = (side >= 0 ? 1 : -1) * r * 0.58;
    const y = -r * 0.72;
    ctx.fillStyle = "#3f9a5f";
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.08, r * 0.42, r * 0.13, 0, 0, TAU);
    ctx.fill();
    // Outer petals first, then the inner ones over them: plump, flat, no outline.
    for (const [angle, colour] of [
      [-1.05, "#f08fb3"],
      [1.05, "#f08fb3"],
      [-0.52, "#f7a9c6"],
      [0.52, "#f7a9c6"],
      [0, "#fbc6da"],
    ] as const) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(r * 0.22, -r * 0.22, 0, -r * 0.46);
      ctx.quadraticCurveTo(-r * 0.22, -r * 0.22, 0, 0);
      ctx.fill();
      ctx.restore();
    }
    dot(ctx, x, y - r * 0.04, r * 0.09, "#f7d15a");
  },
  "merdeka-band"(ctx, r, side) {
    const s = side >= 0 ? 1 : -1;
    const red = "#d0182f";
    const white = "#fbfaf6";
    hatBand(ctx, r, -r * 0.74, 0.34, 0.96, white);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-r * 1.2, -r * 0.8, r * 2.4, r * 0.24);
    ctx.clip();
    hatBand(ctx, r, -r * 0.74, 0.34, 0.96, red);
    ctx.restore();
    // The knot and its two fat tails, red and white, at the side of the head.
    for (const [dx, dy, colour] of [
      [0.42, 0.5, red],
      [0.2, 0.62, white],
    ] as const) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(s * r * 0.84, -r * 0.62);
      ctx.lineTo(s * r * (0.84 + dx), -r * (0.62 - dy));
      ctx.lineTo(s * r * (0.84 + dx - 0.2), -r * (0.62 - dy - 0.05));
      ctx.lineTo(s * r * 0.78, -r * 0.5);
      ctx.closePath();
      ctx.fill();
    }
    pom(ctx, s * r * 0.86, -r * 0.6, r * 0.15, red);
  },
  witch(ctx, r, side) {
    ctx.save();
    // The crooked tip leans right, mirrored when the figure faces left.
    ctx.scale(side >= 0 ? 1 : -1, 1);
    ctx.fillStyle = "#2f2538";
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, -r * 0.62);
    ctx.quadraticCurveTo(-r * 0.34, -r * 1.2, -r * 0.05, -r * 1.85);
    ctx.quadraticCurveTo(r * 0.15, -r * 2.14, r * 0.66, -r * 2.04);
    ctx.quadraticCurveTo(r * 0.28, -r * 1.9, r * 0.22, -r * 1.6);
    ctx.quadraticCurveTo(r * 0.34, -r * 1.1, r * 0.8, -r * 0.62);
    ctx.closePath();
    ctx.fill();
    hatBrim(ctx, r, -r * 0.6, 1.5, 0.28, "#3a2e46");
    hatBand(ctx, r, -r * 0.92, 0.26, 0.72, "#8456b4");
    // A bold buckle: a gold square with a dark centre.
    rect(ctx, -r * 0.18, -r * 0.94, r * 0.36, r * 0.3, "#f2d06b");
    rect(ctx, -r * 0.08, -r * 0.86, r * 0.16, r * 0.14, "#8456b4");
    ctx.restore();
  },
  pumpkin(ctx, r, side, facing) {
    // Three plump lobes, the outer two a shade deeper, no outline.
    for (const [x, rx, colour] of [
      [-0.44, 0.52, "#e0731b"],
      [0.44, 0.52, "#e0731b"],
      [0, 0.5, "#f58a24"],
    ] as const) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.ellipse(x * r, -r * 0.9, rx * r, r * 0.5, 0, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = "#4d7c2a";
    ctx.beginPath();
    ctx.roundRect(-r * 0.1, -r * 1.64, r * 0.2, r * 0.3, r * 0.06);
    ctx.fill();
    ctx.fillStyle = "#6aa84f";
    ctx.beginPath();
    ctx.ellipse(r * 0.26, -r * 1.48, r * 0.24, r * 0.1, -0.4, 0, TAU);
    ctx.fill();
    if (facing === "up") return;
    // A friendly jack-o'-lantern face, turned with the head.
    const dx = facing === "down" ? 0 : (side >= 0 ? 1 : -1) * r * 0.16;
    ctx.fillStyle = "#6b2f0a";
    ctx.beginPath();
    for (const sx of SIDES) {
      ctx.moveTo(dx + sx * r * 0.2 - r * 0.11, -r * 0.9);
      ctx.lineTo(dx + sx * r * 0.2 + r * 0.11, -r * 0.9);
      ctx.lineTo(dx + sx * r * 0.2, -r * 1.08);
      ctx.closePath();
    }
    ctx.fill();
    ctx.strokeStyle = "#6b2f0a";
    ctx.lineWidth = 1.3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(dx, -r * 0.86, r * 0.2, 0.35, Math.PI - 0.35);
    ctx.stroke();
    ctx.lineCap = "butt";
  },
};

// ---------------------------------------------------------------------------------------------
// Glasses

const GLASSES: Record<Exclude<LobbyGlasses, "none">, (ctx: Ctx, r: number, dx: number) => void> = {
  ...NEW_GLASSES,
  ...LOOK_GLASSES,
  ...PACK_GLASSES,
  ...MORE_GLASSES,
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
  ...LOOK_EXTRAS,
  ...PACK_EXTRAS,
  headphones: {
    over(ctx, _t, hy) {
      ctx.strokeStyle = "#2b3445";
      ctx.lineWidth = 2.8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.ellipse(0, hy, HEAD_R * 1.1, HEAD_R * 1.04, 0, Math.PI * 1.04, Math.PI * 1.96);
      ctx.stroke();
      ctx.lineCap = "butt";
      for (const side of SIDES) {
        // Fat round cups with a bright cushion.
        ctx.fillStyle = "#2b3445";
        ctx.beginPath();
        ctx.roundRect(side * HEAD_R * 1.06 - 3.4, hy - 4.6, 6.8, 10, 3.2);
        ctx.fill();
        ctx.fillStyle = "#d42a36";
        ctx.beginPath();
        ctx.roundRect(side * HEAD_R * 1.06 - 1.8, hy - 2.8, 3.6, 6.4, 1.8);
        ctx.fill();
      }
    },
  },
  scarf: {
    front(ctx, t) {
      // A fat knitted wrap with one hanging end, its stripes bold.
      ctx.fillStyle = "#c9412f";
      ctx.beginPath();
      ctx.roundRect(t.x + t.w * 0.62, t.y + 2, 4.8, t.h * 0.62, [0, 0, 1.6, 1.6]);
      ctx.fill();
      rect(ctx, t.x + t.w * 0.62, t.y + t.h * 0.46, 4.8, 1.8, CREAM);
      ctx.fillStyle = "#e5533d";
      ctx.beginPath();
      ctx.roundRect(t.x - 1.4, t.y - 2, t.w + 2.8, 6.4, 3.2);
      ctx.fill();
    },
  },
  bowtie: {
    front(ctx, t) {
      const cx = t.x + t.w / 2;
      ctx.fillStyle = "#d42a36";
      ctx.strokeStyle = "#d42a36";
      ctx.lineJoin = "round";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx, t.y + 3);
      ctx.lineTo(cx - 5, t.y + 0.2);
      ctx.lineTo(cx - 5, t.y + 5.8);
      ctx.closePath();
      ctx.moveTo(cx, t.y + 3);
      ctx.lineTo(cx + 5, t.y + 0.2);
      ctx.lineTo(cx + 5, t.y + 5.8);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      pom(ctx, cx, t.y + 3, 1.5, "#b8202c");
    },
  },
  backpack: {
    onTopFromBehind: true,
    back(ctx, t) {
      ctx.fillStyle = "#33916a";
      ctx.beginPath();
      ctx.roundRect(t.x - 4, t.y - 1, t.w + 8, t.h + 1, 5);
      ctx.fill();
      // A big front pocket, one shade step down.
      ctx.fillStyle = celShade("#33916a", 0.26);
      ctx.beginPath();
      ctx.roundRect(t.x + 1, t.y + t.h * 0.45, t.w - 2, t.h * 0.5, 3);
      ctx.fill();
    },
    front(ctx, t) {
      for (const x of [t.x + t.w * 0.18 + 1.2, t.x + t.w * 0.82 - 1.2])
        capsule(ctx, x, t.y + 0.5, x, t.y + t.h * 0.78, 2.6, "#22684b");
    },
  },
  lanyard: {
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      const cx = t.x + t.w / 2;
      ctx.strokeStyle = "#3c64b1";
      ctx.lineWidth = 1.6;
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(t.x + t.w * 0.25, t.y);
      ctx.lineTo(cx, t.y + t.h * 0.48);
      ctx.lineTo(t.x + t.w * 0.75, t.y);
      ctx.stroke();
      ctx.fillStyle = "#fbfaf6";
      ctx.beginPath();
      ctx.roundRect(cx - 3, t.y + t.h * 0.46, 6, 6.2, 1.2);
      ctx.fill();
      ctx.fillStyle = "#3c64b1";
      ctx.beginPath();
      ctx.roundRect(cx - 3, t.y + t.h * 0.46, 6, 2, [1.2, 1.2, 0, 0]);
      ctx.fill();
      dot(ctx, cx - 1, t.y + t.h * 0.46 + 3.9, 1.1, "#9aa3ab");
      rect(ctx, cx + 0.6, t.y + t.h * 0.46 + 3.2, 1.6, 1.2, "#9aa3ab");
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
      // Two broad folds, each one hard shade step down.
      ctx.fillStyle = celShade("#b3202d", 0.28);
      ctx.beginPath();
      for (const k of [0.3, 0.7]) {
        const x = t.x + t.w * k;
        ctx.moveTo(x - 0.4, t.y + 1);
        ctx.lineTo(x + 0.4, t.y + 1);
        ctx.lineTo(x + (k - 0.5) * 7 + 1.4, bottom + 0.6);
        ctx.lineTo(x + (k - 0.5) * 7 - 1.4, bottom + 0.6);
        ctx.closePath();
      }
      ctx.fill();
    },
    front(ctx, t, _hy, facing) {
      if (facing === "up") return;
      for (const x of [t.x + 2.2, t.x + t.w - 2.2]) {
        dot(ctx, x, t.y, 2, "#b3202d");
        pom(ctx, x, t.y, 1.2, "#f0bf26");
      }
    },
  },
  earrings: {
    head(ctx, r, _dx, facing) {
      if (facing === "left" || facing === "right") {
        const x = (facing === "right" ? -1 : 1) * r * 0.32;
        dot(ctx, x, r * 0.34, 0.8, "#f0bf26");
        pom(ctx, x, r * 0.34 + 2.4, 1.6, "#f0bf26");
        return;
      }
      for (const side of SIDES) {
        dot(ctx, side * r * 0.96, r * 0.24, 0.8, "#f0bf26");
        pom(ctx, side * r * 0.96, r * 0.24 + 2.4, 1.6, "#f0bf26");
      }
    },
  },
  mask: {
    head(ctx, r, dx, facing) {
      ctx.strokeStyle = "#d6dee8";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-r * 0.97, 0);
      ctx.lineTo(dx - r * 0.55, r * 0.25);
      ctx.moveTo(r * 0.97, 0);
      ctx.lineTo(dx + r * 0.55, r * 0.25);
      ctx.stroke();
      if (facing === "up") return;
      ctx.fillStyle = "#c4e6f7";
      ctx.beginPath();
      ctx.roundRect(dx - r * 0.62, r * 0.12, r * 1.24, r * 0.66, r * 0.28);
      ctx.fill();
      // One broad pleat, a shade step down.
      rect(ctx, dx - r * 0.5, r * 0.42, r * 1.0, r * 0.1, "#9fcfe6");
    },
  },
};

function heart(ctx: Ctx, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.3);
  ctx.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s);
  ctx.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3);
  ctx.fill();
}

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
export function leanFor(key: string, x: number, y: number, frameMs: number, now: number, still: boolean): number {
  // A stalled frame (a hidden tab) or a bad clock must not poison the easing with NaN.
  const dtMs = Number.isFinite(frameMs) ? Math.min(100, Math.max(0, frameMs)) : 0;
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
const HEAD_BOX: Box = {
  x: -HEAD_R * 1.95 * HEAD_SCALE,
  y: -HEAD_R * 2.95 * HEAD_SCALE,
  w: HEAD_R * 3.9 * HEAD_SCALE,
  h: HEAD_R * 4.75 * HEAD_SCALE,
};

function torsoOf(a: LobbyAvatar, seated: boolean, cloth: string, facing: LobbyFacing = "down"): Torso {
  const dark = shade(cloth, -0.36);
  return {
    x: -TORSO_W / 2,
    y: seated ? SEATED_Y : TORSO_Y,
    w: TORSO_W,
    h: seated ? SEATED_H : TORSO_H,
    colour: cloth,
    dark,
    light: shade(cloth, 0.28),
    line: alpha(shade(cloth, -0.42), 0.22),
    skin: a.skin,
    bare: a.skin ?? a.color,
    back: facing === "up",
  };
}

const extraOf = (a: LobbyAvatar) => (a.extra === "none" ? null : EXTRAS[a.extra]);

/** Seen from behind, a cape or backpack hangs over the torso and arms. */
const backOnTop = (a: LobbyAvatar, facing: LobbyFacing) => facing === "up" && extraOf(a)?.onTopFromBehind === true;

/** A cape: behind the legs too. */
function paintUnder(c: Ctx, f: Figure) {
  const extra = extraOf(f.avatar);
  if (extra?.low)
    extra.back?.(c, torsoOf(f.avatar, f.seated, f.avatar.outfit_color ?? f.avatar.color, f.facing), headY(f.seated, 0));
}

/** The head's shadow on the shoulders: a hard-edged flat ellipse (sprites only: it paints onto what is there). */
function chinShade(c: Ctx, hy: number) {
  c.save();
  c.globalCompositeOperation = "source-atop";
  c.fillStyle = "rgba(44,30,82,0.24)";
  c.beginPath();
  c.ellipse(HEAD_R * 0.08, hy + HEAD_R * 0.86, HEAD_R * 0.86, HEAD_R * 0.34, 0, 0, TAU);
  c.fill();
  c.restore();
}

/**
 * The torso part: skirt, hood, back extras, the outfit, seated legs and arms, front extras. `lit`
 * (sprites) adds the chin shade and the light pass.
 */
function paintTorso(c: Ctx, f: Figure, m: FigureModel, lit: boolean) {
  const { avatar: a, seated, facing } = f;
  const t = torsoOf(a, seated, m.cloth, facing);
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
  const outfit = (t.back && (OUTFIT_BACKS[a.outfit] ?? EXTRA_BACKS[a.outfit])) || OUTFITS[a.outfit];
  outfit(c, t);
  if (lit) chinShade(c, hy);
  if (seated) drawSeatedLegs(c, m, t, facing);
  if (!onTop) extra?.front?.(c, t, hy, facing);
  if (lit) bodyLight(c, t, hy + HEAD_R * 0.5, 40);
}

/** The cel light on the body: a lit disc up and to the left, so the right side and the hem take the shade step. */
function bodyLight(c: Ctx, t: Torso, y: number, h: number) {
  lightPass(c, BODY_BOX.x, y, BODY_BOX.w, h, t.x + t.w * 0.36, t.y - t.h * 0.42, t.w * 0.6, t.h * 1.32);
}

/** A cape or backpack seen from behind, over the arms. */
function paintTop(c: Ctx, f: Figure, m: FigureModel, lit: boolean) {
  const extra = extraOf(f.avatar);
  const t = torsoOf(f.avatar, f.seated, m.cloth, f.facing);
  const hy = headY(f.seated, 0);
  extra?.back?.(c, t, hy);
  extra?.front?.(c, t, hy, f.facing);
  if (lit) bodyLight(c, t, hy, 50);
}

/**
 * The head part, its centre at the origin: hair behind, ears, the shaded head, hair in front, the
 * crown's shine, the face, then mask or earrings, glasses, hat and headphones. `blink` 0 is open,
 * 1 shut. `lit` (sprites) adds the shared light pass.
 */
function paintHead(c: Ctx, f: Figure, blink: number, mood: FigureMood | null, lit: boolean) {
  c.save();
  c.scale(HEAD_SCALE, HEAD_SCALE);
  paintHeadParts(c, f, blink, mood, lit);
  c.restore();
}

function paintHeadParts(c: Ctx, f: Figure, blink: number, mood: FigureMood | null, lit: boolean) {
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
  const covered = HIDES_HAIR.has(avatar.hat) || PACK_HIDES_HAIR.has(avatar.hat);
  const style = avatar.hair === "none" || covered ? null : HAIR[avatar.hair];
  const hair = style ? hairOf(c, avatar.hair_color, avatar.shape, facing, HAT_COVERS.has(avatar.hat), base) : null;
  if (style && hair) hairBack(c, style, hair);
  ears(c, avatar.shape, r, shade(head, -0.08));
  innerEars(c, avatar.shape, r, head);
  if (!HIDES_EARS.has(avatar.hat) && !PACK_HIDES_EARS.has(avatar.hat))
    humanEars(c, avatar.shape, avatar.ears, facing, base);
  // Flat skin: the cel light below gives it its one shade step.
  c.fillStyle = base;
  headPath(c, avatar.shape, r);
  c.fill();
  if (!HIDES_EARS.has(avatar.hat) && !PACK_HIDES_EARS.has(avatar.hat))
    profileEar(c, avatar.shape, avatar.ears, facing, base);
  if (style && hair) hairFront(c, style, hair);
  if (avatar.shape === "puppy" && !covered) floppyEars(c, r, facing, head);
  const fc = drawn && !fromBehind ? faceOf(avatar, head, faceDx, blink) : null;
  drawFace(c, f, r, faceDx, fc, mood);
  const extra = extraOf(avatar);
  extra?.head?.(c, r, faceDx, facing);
  if (avatar.glasses !== "none" && !fromBehind) {
    c.save();
    c.translate(faceDx, r * 0.04);
    c.scale(GLASSES_SCALE, GLASSES_SCALE);
    c.translate(-faceDx, -r * 0.04);
    GLASSES[avatar.glasses](c, r, faceDx);
    c.restore();
  }
  if (avatar.hat !== "none") HATS[avatar.hat](c, r, side, facing);
  if (extra?.over) extra.over(c, torsoOf(avatar, false, avatar.color), 0);
  // One light from the upper left over skin, hair, glasses and hat alike: a crescent of shade
  // down the right cheek and under the jaw.
  if (lit)
    lightPass(
      c,
      HEAD_BOX.x,
      HEAD_BOX.y,
      HEAD_BOX.w,
      HEAD_BOX.h,
      -r * 0.2 + faceDx * 0.3,
      -r * 1.15,
      r * 1.36,
      r * 2.17,
    );
}

/** The pink inside animal ears that show it. */
function innerEars(c: Ctx, shape: LobbyAvatar["shape"], r: number, head: string) {
  c.fillStyle = alpha(mixPink(head), 0.7);
  c.beginPath();
  for (const side of SIDES) {
    if (shape === "cat") {
      c.moveTo(side * r * 0.82, -r * 0.42);
      c.lineTo(side * r * 0.74, -r * 1.12);
      c.lineTo(side * r * 0.4, -r * 0.82);
    } else if (shape === "fox") {
      c.moveTo(side * r * 0.9, -r * 0.4);
      c.lineTo(side * r * 0.94, -r * 1.16);
      c.lineTo(side * r * 0.46, -r * 0.86);
    } else if (shape === "mouse" || shape === "koala") {
      const [x, y, size] = shape === "mouse" ? [0.88, -0.92, 0.36] : [1.06, -0.48, 0.24];
      c.moveTo(side * r * x + r * size, r * y);
      c.arc(side * r * x, r * y, r * size, 0, TAU);
    } else if (shape === "bunny") {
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
  // A change of facing narrows the body and swaps the sprite at the narrowest moment.
  const turn = turnOf(f.seed ?? 0, f.facing, f.now, f.reducedMotion || f.seated || (pose?.sit ?? 0) > 0.001);
  if (turn && turn.shown !== f.facing) f = { ...f, facing: turn.shown };
  const turnX = turn && turn.open < 1 ? turnScale(turn.open) : 1;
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

  if (avatar.aura !== "none") drawAuraBack(ctx, avatar.aura, avatar.color, t, seed);

  if (avatar.pet !== "none" && !f.lying) {
    drawCompanion(ctx, {
      pet: avatar.pet,
      side,
      t,
      now,
      seed,
      stride: reducedMotion || seated ? 0 : pose ? pose.stride : walking ? 1 : 0,
      seated,
      reducedMotion,
    });
  }

  // Squash and stretch on the stride, a breath at rest, a lean into the walk: one transform about
  // the feet (or the seat), so every part below follows and the feet stay planted.
  ctx.save();
  if (turnX !== 1) ctx.scale(turnX, 1);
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
  if (
    avatar.aura === "sparkle" ||
    avatar.aura === "leaves" ||
    (avatar.aura !== "none" && avatar.aura in PACK_AURA_FRONT)
  )
    drawAuraFront(ctx, avatar.aura, avatar.color, t, seed);
}

/** The stride a pose (or the clock) gives at `now`, for callers placing things on the body (name ring, shadow). */
export function strideOf(pose: FigurePose | null | undefined, walking: boolean, now: number, seed: number): number {
  if (pose) return pose.stride > 0.001 ? Math.sin(pose.phase) * pose.stride : 0;
  return walking ? walkStep(now, seed) : 0;
}
