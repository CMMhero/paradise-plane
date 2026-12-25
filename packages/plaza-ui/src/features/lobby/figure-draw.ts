import {
  AVATAR_RADIUS,
  type LobbyAvatar,
  type LobbyEmote,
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
  type FigureMood,
} from "./figure-head";
import {
  crownDome,
  hatBand,
  hatBrim,
  HIDES_EARS,
  HIDES_HAIR,
  NEW_GLASSES,
  NEW_HATS,
  pom,
  R_TORSO,
  sidePeak,
} from "./figure-wear";
import { LOOK_GLASSES, LOOK_HATS } from "./figure-wear-looks";
import { LOOK_OUTFITS } from "./figure-outfits";
import { MORE_COVERS, MORE_GLASSES, MORE_HATS, MORE_OUTFIT_BACKS, MORE_OUTFITS, MORE_SLEEVES } from "./figure-more";
import {
  liveGlasses,
  liveHair,
  liveHat,
  LOOK46_COVERS,
  LOOK46_GLASSES,
  LOOK46_HATS,
  LOOK46_HIDES_EARS,
  LOOK46_HIDES_HAIR,
  LOOK46_OUTFIT_BACKS,
  LOOK46_OUTFITS,
  LOOK46_SLEEVES,
  TEMPLES,
} from "./figure-more-looks";
import { OFFICE_COVERS, OFFICE_GLASSES, OFFICE_HATS, OFFICE_HIJABS, wearing } from "./figure-office";
import { GOWN_DROP, GOWNS, OFFICE_OUTFIT_BACKS, OFFICE_OUTFITS, OFFICE_SLEEVES } from "./figure-office-wear";
import { OUTFIT_BACKS } from "./figure-outfits-back";
import { PACK_OUTFIT_BACKS, PACK_OUTFITS, PACK_SLEEVES } from "./figure-outfits-packs";
import { STAFF_HATS, staffHat } from "./figure-staff";
import { PACK_GLASSES, PACK_HATS, PACK_HIDES_EARS, PACK_HIDES_HAIR } from "./figure-wear-packs";
import {
  BEHIND,
  bodyAnchors,
  CHEST,
  drawWornHand,
  drawWornLayer,
  gripOf,
  OVER,
  TOP,
  UNDER,
  type Grip,
  type Motion,
  type Worn,
  type WornLayer,
} from "./figure-worn";
import { wornOf, type HeadExtra } from "./figure-worn-art";
import {
  EAR_AT,
  HOLD_STEPS,
  holdAt,
  jawOf,
  liveMask,
  MASK_PIVOT,
  maskIsLive,
  maskMove,
  maskOf,
  NO_EAR,
  paintMask,
  paintMaskHold,
  type MaskMove,
  type WornMask,
} from "./figure-masks";
import { damp } from "./interp";
import { turnOf, turnScale } from "./figure-turn";
import { drawAuraBack, drawAuraFront, type AuraActs } from "./figure-companion";
import { drawCompanion } from "./figure-pets";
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
  ROOM_SCALE,
  shade,
  spriteScale,
  type Box,
  type Look,
} from "./figure-kit";
import {
  LIVE_GLASSES_STILL,
  LIVE_HATS_STILL,
  LIVE_OUTFIT_BACKS,
  LIVE_OUTFITS,
  LIVE_SLEEVES,
  overlaysOf,
  raincoatHood,
} from "./figure-livelooks";
import { LIVEWEAR_SHOES, type ShoeFrame } from "./figure-livewear";
import { onCanvasReset } from "./canvas-reset";
import { hitOf, NO_CUE, type Cue } from "./live-cues";
import { sparks } from "./live-bits";
import { REST, type Leap } from "./jump";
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
export type { FigureMood };
const MOODS: readonly FigureMood[] = ["happy", "laugh", "surprised", "sad", "angry", "sleep", "chew", "munch", "enjoy"];

export type Figure = {
  avatar: LobbyAvatar;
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
  /** Lying across a hammock (the figure is turned on its side). */
  lying?: boolean;
  /** An expression on a drawn face while an emote plays (`emoteMood`); none when omitted. */
  mood?: FigureMood | null;
  /** How much they are talking (0..1) and how far a face mask is pulled down to eat or drink, for `figure-masks.ts`. */
  talk?: number;
  maskDown?: number;
  /** How far the mood has eased onto a mask, 0..1; all the way when omitted. */
  moodK?: number;
  /** Both hands on a putter's grip at this point (feet at the origin), standing only (mini golf). */
  grip?: { x: number; y: number } | null;
  /** The hands keep what they hold even while they reach (the photo studio's poses); else it is put away. */
  keepHeld?: boolean;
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
  /** Where they are in a jump (jump.ts), for what they wear; left out on the floor. */
  jump?: (Leap & { lift?: number }) | null;
  /** What they are doing that worn things answer to (live-cues.ts); left out when nothing they wear does. */
  cue?: Cue | null;
  /** Their companion has a place of its own in the room (companion-layer.ts): it is not drawn here. */
  petApart?: boolean;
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
  /** Each hand's own share of `reach` (1 when left out): an act moves one arm and the other goes on as it was. */
  lk?: number;
  rk?: number;
  /** Hips lowered this far with the feet planted (a squat): the knees bend. */
  crouch: number;
  /** Playing with an item (item-rig.ts): hands reaching past the shoulders go over the head... */
  over?: boolean;
  /** ...the head follows the toy this far, and tilts this much (radians)... */
  lookX?: number;
  lookY?: number;
  tilt?: number;
  /** ...and a foot kicks up: -1..1 like the stride's step, 0 for none. */
  kick?: number;
  /** ...and a face mask comes down when the toy goes to the mouth, 0..1. */
  maskDown?: number;
  /** The walk (act-move.ts): how long the steps are, how high the feet come (1 when left out), and what lags behind, radians. */
  reach2?: number;
  high?: number;
  trail?: number;
  /** Eyes shut, whatever the blink says. */
  shut?: boolean;
  /** How far the soles have moved to `lfx, lfy` (screen left, the far foot side on) and `rfx, rfy`, 0..1. */
  feet: number;
  lfx: number;
  lfy: number;
  rfx: number;
  rfy: number;
  /** How far the legs may stretch past their length to get there. Arms never do (`ARM_REACH`). */
  legStretch: number;
  /** Painted between the far and the near leg side on (a bike's frame), or null. */
  between: ((ctx: CanvasRenderingContext2D) => void) | null;
  /** Bowed forward, seen from behind, 0..1: the head lowered beyond the shoulders. */
  bow: number;
  /** The head alone turned aside: which way, and how far (0..1). */
  look: LobbyFacing | null;
  lookK: number;
  /** Seen from behind: the arms are on the far side of the body. */
  armsFar: boolean;
  /** At a desk that is nearer to us: its far edge hides the body (not the arms) below this y, sloping by `cutSlope`. */
  cut?: number;
  cutSlope?: number;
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
  feet: 0,
  lfx: 0,
  lfy: 0,
  rfx: 0,
  rfy: 0,
  legStretch: 1.15,
  between: null,
  bow: 0,
  look: null,
  lookK: 0,
  armsFar: false,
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
  /** A tie or bow tie is worn over the outfit: a suit leaves out its own. */
  tied?: boolean;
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
  ...LOOK46_SLEEVES,
  ...OFFICE_SLEEVES,
  ...LIVE_SLEEVES,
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
  ...LOOK46_OUTFIT_BACKS,
  ...OFFICE_OUTFIT_BACKS,
  ...LIVE_OUTFIT_BACKS,
};

const OUTFITS: Record<LobbyOutfit, (ctx: Ctx, t: Torso) => void> = {
  ...LOOK_OUTFITS,
  ...PACK_OUTFITS,
  ...MORE_OUTFITS,
  ...LOOK46_OUTFITS,
  ...OFFICE_OUTFITS,
  ...LIVE_OUTFITS,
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
    if (!t.tied) tie(ctx, t.y + 1.4, v - 0.6, "#c0262f");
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
/** How much lower the head of someone seated is, and how far down the seated body takes over. */
const SIT_DROP = HEAD_SEATED_Y - HEAD_STANDING_Y;
const SIT_SWAP = 0.8;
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
  "site-pants": "#2f3b52",
  "batik-parang": "#6b3a24",
  "plaid-sarung": "#2c5a4a",
  "galaxy-leggings": "#2a1f5c",
  "twirl-skirt": "#d6457f",
  "light-line": "#232a3d",
  tailored: "#33394a",
  linen: "#d8ccb4",
  sirwal: "#5a5f55",
  "pencil-skirt": "#2f3444",
  "maxi-pleat": "#8c6f86",
  "kain-batik": "#6b4126",
};
const LINES = ["#35e6ff", "#ff4fb0", "#ffe04a", "#6dff9c"] as const;
/** Pants that are really a skirt over the hips (drawn with the torso), and how far down it falls. */
const SKIRT_DROP: Partial<Record<LobbyPants, number>> = {
  skirt: 4.8,
  pleated: 5.4,
  "long-skirt": 13,
  sarong: 12.5,
  "midi-skirt": 8.6,
  tutu: 4.4,
  "plaid-sarung": 12.5,
  "pencil-skirt": 6.2,
  "maxi-pleat": 8.6,
  "kain-batik": 8.4,
  "twirl-skirt": 6.4,
};
/** How far a skirt falls below the hips sitting down: the long ones to the shoes. */
const skirtFall = (pants: LobbyPants): number => {
  const drop = SKIRT_DROP[pants] ?? 0;
  return drop > 8 ? 20 : drop * 0.85;
};
/** Skirts with the legs bare under them. */
const BARE_LEG: ReadonlySet<LobbyPants> = new Set([
  "skirt",
  "pleated",
  "midi-skirt",
  "tutu",
  "pencil-skirt",
  "twirl-skirt",
]);
/** Pants that stop short: where on the leg (0 hip, 1 ankle) the hem is, and how much it stands off. */
const SHORT_HEM: Partial<Record<LobbyPants, readonly [at: number, flare: number]>> = {
  shorts: [0.56, 0.8],
  "denim-shorts": [0.48, 0.9],
  "bike-shorts": [0.62, -0.4],
  culottes: [0.78, 1.6],
  cropped: [0.84, 0],
  sirwal: [0.82, 1.5],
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
  selop: "#7a4a24",
  "trail-boots": "#c47a35",
  "glow-runners": "#20283a",
  "hover-shoes": "#e8edf5",
  derby: "#1f1d24",
  canvas: "#f1eee6",
  "trail-sandals": "#3a4152",
  wedges: "#b5835a",
  "steel-shoes": "#4a4f5c",
  chunky: "#e9e4f2",
  "rocket-boots": "#d8343f",
  "spring-shoes": "#17a398",
  "cloud-steps": "#8fb6ec",
  "thunder-boots": "#2c3a66",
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
  return s === "cloth"
    ? cloth
    : s === "dark"
      ? shade(cloth, lum(cloth) > 0.75 ? -0.13 : -0.3)
      : s === "lace"
        ? lighten(cloth, 0.7)
        : s;
}

export function modelOf(a: LobbyAvatar): FigureModel {
  const cloth = a.outfit_color ?? a.color;
  const sleeve = SLEEVES[a.outfit];
  const dress = a.outfit === "dress" || GOWNS.has(a.outfit);
  const pants = dress ? "none" : a.pants;
  const bare = a.skin ?? a.color;
  // No pants: the original legs, in a deep shade of the outfit (or skin under a dress).
  // (A gamis covers them: they take its own cloth.)
  const legacy =
    a.outfit === "gamis" ? shade(cloth, -0.1) : dress && a.skin ? a.skin : shade(dress ? a.color : cloth, -0.35);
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
  const w =
    m.pants === "leggings" || m.pants === "galaxy-leggings"
      ? LEG_W * 0.86
      : m.pants === "wide" || m.pants === "harem"
        ? LEG_W + 1
        : LEG_W;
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
    case "light-line": {
      // A line of light down the outside of each leg.
      const { run, music, dark } = shoeClock.cue;
      const { t } = shoeClock;
      const x0 = hx + (hx < 0 ? -1.7 : 1.7);
      const x1 = fx + (fx < 0 ? -1.7 : 1.7);
      const fill = LINES[music > 0.3 && t ? Math.floor(t / 370) % 4 : 0]!;
      const base = ctx.globalAlpha;
      ctx.globalAlpha = base * (0.2 + dark * 0.34 + music * 0.12);
      capsule(ctx, x0, hy + 0.6, x1, fy - 0.8, 3 + dark * 2, fill);
      ctx.globalAlpha = base;
      capsule(ctx, x0, hy + 0.6, x1, fy - 0.8, 1.1, fill);
      // Running, a bright bead goes down it.
      if (run > 0.1 || music > 0.3) {
        const p = (t / 300 + (hx < 0 ? 0.5 : 0)) % 1;
        const from = Math.max(0, p - 0.28);
        capsule(ctx, lerp(x0, x1, from), lerp(hy, fy, from), lerp(x0, x1, p), lerp(hy, fy, p), 1.7, "#ffffff");
      }
      break;
    }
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
    case "site-pants":
      // Work trousers: a knee pad and two reflective hoops.
      ball(ctx, lerp(hx, fx, 0.42), lerp(hy, fy, 0.42), LEG_W * 0.4, 1.4, shade(leg.base, 0.16), null);
      for (const at of [0.62, 0.84]) {
        cuff(ctx, hx, hy, fx, fy, at, at + 0.13, LEG_W + 0.1, "#ffb02e");
        cuff(ctx, hx, hy, fx, fy, at + 0.035, at + 0.095, LEG_W + 0.1, "#eef3f8");
      }
      break;
    case "batik-parang": {
      // Slanting pale bands with blades between, over a plain hem.
      const pale = "#efcf94";
      for (const at of [0.2, 0.46, 0.72]) {
        const x = lerp(hx, fx, at);
        const y = lerp(hy, fy, at);
        capsule(ctx, x - 2, y + 0.9, x + 2, y - 0.9, 0.6, pale);
        ball(ctx, x - 0.8, y + 1.7, 0.75, 0.5, pale, null);
        ball(ctx, x + 1, y + 0.9, 0.75, 0.5, pale, null);
      }
      cuff(ctx, hx, hy, fx, fy, 0.93, 1.1, LEG_W + 0.3, leg.dark);
      break;
    }
    case "galaxy-leggings":
      // Stars down a violet leg that turns to magenta.
      cuff(ctx, hx, hy, fx, fy, 0.45, 0.72, LEG_W * 0.86, "#5b2f96");
      cuff(ctx, hx, hy, fx, fy, 0.72, 1.05, LEG_W * 0.86, "#a83f9c");
      for (const [at, dx, s] of [
        [0.2, -0.9, 0.5],
        [0.34, 0.9, 0.38],
        [0.56, -0.5, 0.45],
        [0.78, 0.8, 0.5],
      ] as const)
        ball(ctx, lerp(hx, fx, at) + dx, lerp(hy, fy, at), s, s, "#fff3c4", null);
      break;
    case "chinos":
      // A slim turn-up and the slant of a pocket.
      cuff(ctx, hx, hy, fx, fy, 0.88, 1.1, LEG_W + 0.4, leg.dark);
      capsule(ctx, hx + (hx < 0 ? -1.6 : 1.6), hy + 2.2, hx + (hx < 0 ? -0.7 : 0.7), hy + 1.2, 0.6, leg.dark);
      break;
    case "tailored":
      // Pressed: one sharp crease, a flat hem on the shoe.
      capsule(ctx, lerp(hx, fx, 0.12), lerp(hy, fy, 0.12), fx, fy - 0.4, 0.5, lighten(leg.base, 0.22));
      cuff(ctx, hx, hy, fx, fy, 0.96, 1.12, LEG_W + 0.2, leg.dark);
      break;
    case "linen":
      flare(ctx, hx, hy, fx, fy, 0.08, LEG_W + 0.6, LEG_W + 1.3, leg);
      for (const at of [0.42, 0.66])
        capsule(
          ctx,
          lerp(hx, fx, at) - 1.4,
          lerp(hy, fy, at),
          lerp(hx, fx, at) + 0.4,
          lerp(hy, fy, at) + 0.7,
          0.4,
          leg.cel,
        );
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

/** The clock lit shoes run on (0 under reduced motion), set once per figure. */
const shoeClock = { t: 0, seed: 0, stride: 0, jump: REST, cue: NO_CUE };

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

/** A boot's shaft from `top` down to the foot at `base`, `w` wide: drawn in at the ankle, a rolled collar round its mouth. */
function shaft(ctx: Ctx, x: number, top: number, base: number, w: number, s: Tone, collar: string) {
  const half = w / 2;
  const ankle = lerp(top, base, 0.62);
  const leather = (left: number, right: number) => {
    ctx.beginPath();
    ctx.moveTo(x - left, top + 0.2);
    ctx.quadraticCurveTo(x - left * 1.02, lerp(top, ankle, 0.6), x - left * 0.86, ankle);
    ctx.quadraticCurveTo(x - left * 0.86, lerp(ankle, base, 0.6), x - left * 1.12, base);
    ctx.lineTo(x + right * 1.12, base);
    ctx.quadraticCurveTo(x + right * 0.86, lerp(ankle, base, 0.6), x + right * 0.86, ankle);
    ctx.quadraticCurveTo(x + right * 1.02, lerp(top, ankle, 0.6), x + right, top + 0.2);
    ctx.fill();
  };
  ctx.fillStyle = s.cel;
  leather(half, half);
  ctx.fillStyle = s.base;
  leather(half, half * 0.42);
  // The mouth: an oval, its far lip in shade.
  ball(ctx, x, top + 0.1, half + 0.5, 0.95, collar, null);
  ctx.fillStyle = celShade(collar, 0.3);
  ctx.beginPath();
  ctx.ellipse(x, top - 0.2, half - 0.1, 0.42, 0, 0, TAU);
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

/** What a live shoe (figure-livewear.ts) reads; one shared object, filled just before it is drawn. */
const shoeFrame: ShoeFrame = {
  c: null as never,
  x: 0,
  sx: 0,
  rx: 0,
  ground: 0,
  h: 0,
  toe: 0,
  back: false,
  far: false,
  tone: null as never,
  t: 0,
  seed: 0,
  stride: 0,
  jump: REST,
  cue: NO_CUE,
  up: 0,
  sole,
  upper,
  shaft: (c, x, top, base, tone, collar) => shaft(c, x, top, base, LEG_W + 0.8, tone, collar),
};

/**
 * One shoe on the ground line `ground`, under a leg at `x`: a sole, an upper with a toe and a heel,
 * and what makes the kind. `toe` is -1 or 1 side on (the shoe runs forward past the leg) and 0 from
 * the front or back; from behind there are no laces or toe caps, but a heel tab.
 */
function paintShoe(ctx: Ctx, m: FigureModel, far: boolean, x: number, ground: number, toe: number, back: boolean) {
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
  const live = (LIVEWEAR_SHOES as Partial<Record<LobbyAvatar["shoes"], (f: ShoeFrame) => void>>)[m.shoes];
  if (live) {
    const f = shoeFrame;
    f.c = ctx;
    f.x = x;
    f.sx = sx;
    f.rx = rx;
    f.ground = ground;
    f.h = h;
    f.toe = toe;
    f.back = back;
    f.far = far;
    f.tone = s;
    f.t = shoeClock.t;
    f.seed = shoeClock.seed;
    f.stride = shoeClock.stride;
    f.jump = shoeClock.jump;
    f.cue = shoeClock.cue;
    f.up = Math.max(0, FEET_Y - ground);
    live(f);
    return;
  }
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
        // The spokes blur round as they roll.
        if (shoeClock.cue.run > 0.05) {
          const a = shoeClock.t / 45;
          const w = Math.cos(a) * 1.1;
          const h = Math.sin(a) * 0.85;
          capsule(ctx, sx + rx * k - w, ground - 1 - h, sx + rx * k + w, ground - 1 + h, 0.5, "#eafffb");
        }
      }
      if (!back) laces(ctx, x, base - 4, 0, 3, CREAM);
      return;
    }
    case "light-ups": {
      const base = build(1.9, "#eef1f7", h, 0.3);
      // Lamps along the sole, and a star on the side.
      const lamps = ["#ff4d8d", "#ffd166", "#38e0c8"];
      const { run } = shoeClock.cue;
      const lead = Math.floor(shoeClock.t / 110) % 3;
      for (let i = 0; i < 3; i++) {
        // On the run they chase: one bright and big, the others down.
        const on = run > 0.3 && i === lead ? 1.6 : 1;
        ball(ctx, sx + (i - 1) * rx * 0.62, ground - 0.95, 0.75 * on, 0.6 * on, lamps[i]!, null);
      }
      const stop = hitOf(shoeClock.cue, "stop");
      if (stop > 0) sparks(ctx, sx, ground - 0.6, stop, 11, 7, "#ffd166", "#ff4d8d");
      cap(base, "#eef1f7");
      if (back) return;
      if (side) ball(ctx, sx - toe * 1.6, base - 1.7, 0.95, 0.95, "#ffd166", null);
      laces(ctx, sx, base - h * (side ? 0.86 : 0.88), toe, 2, "#38e0c8");
      return;
    }
    case "selop": {
      // Javanese slippers: a closed embroidered toe, an open heel, a low sole.
      const base = ground - 1;
      openFoot(ctx, m, far, sx, base, rx, toe);
      sole(ctx, sx, ground, rx + 0.2, 1.3, toe, "#3b2416");
      if (back) return;
      if (side) {
        ctx.fillStyle = s.base;
        ctx.beginPath();
        ctx.moveTo(sx + toe * rx, base);
        ctx.quadraticCurveTo(sx + toe * rx * 1.02, base - h * 0.62, sx + toe * rx * 0.36, base - h * 0.78);
        ctx.quadraticCurveTo(sx + toe * rx * 0.02, base - h * 0.4, sx - toe * rx * 0.1, base);
        ctx.fill();
      } else upper(ctx, sx, base, rx - 0.05, h * 0.74, 0, s.base, s.cel);
      ball(ctx, sx + toe * 2.2, base - 1.5, 0.95, 0.75, "#ffd447", null);
      ball(ctx, sx + toe * 2.2, base - 1.5, 0.4, 0.35, "#d8343f", null);
      return;
    }
    case "trail-boots": {
      // A hiking boot: a padded collar, a lugged two-tone sole, hooks and red laces.
      const base = ground - 1.5;
      shaft(ctx, x, base - 5.4, base - 1, LEG_W + 0.9, s, "#3a3f4c");
      build(1.8, "#2b2f3a", h, 0.35);
      capsule(ctx, sx - rx * 0.85, ground - 1.6, sx + rx * 0.8, ground - 1.6, 0.6, "#f2c22e");
      for (const k of [-0.7, -0.24, 0.22, 0.66])
        capsule(ctx, sx + rx * k, ground - 0.3, sx + rx * (k + 0.14), ground - 0.3, 0.7, "#565b6b");
      if (side) capsule(ctx, sx - toe * 1.4, base - 1.6, sx + toe * 1.2, base - 1.2, 1.1, s.dark);
      if (!back) laces(ctx, x, base - 4.2, 0, 3, "#e5533d");
      return;
    }
    case "glow-runners": {
      // Dark uppers on a lit sole that breathes, and brightens on the footfall.
      const { dark } = shoeClock.cue;
      const lit = (shoeClock.t ? 0.5 + 0.5 * Math.sin(shoeClock.t / 420 + shoeClock.seed) : 0.6) + dark * 0.8;
      const ring = hitOf(shoeClock.cue, "stop");
      if (dark > 0.02 || ring > 0) {
        const base = ctx.globalAlpha;
        ctx.globalAlpha = base * Math.max(dark * 0.3, (1 - ring) * (ring > 0 ? 0.55 : 0));
        ctx.fillStyle = "#45f0d6";
        ctx.beginPath();
        ctx.ellipse(sx, ground + 0.2, rx + 3 + ring * 11, 2.4 + ring * 4, 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = base;
      }
      const planted = 1 - Math.min(1, Math.max(0, FEET_Y - ground) / 1.6);
      const glow = Math.min(1, lit * 0.6 + shoeClock.stride * planted * 0.7);
      ctx.fillStyle = `rgba(69,240,214,${0.16 + glow * 0.26})`;
      ctx.beginPath();
      ctx.ellipse(sx, ground + 0.2, rx + 1.5 + glow, 1.7, 0, 0, TAU);
      ctx.fill();
      const base = build(1.9, "#45f0d6", h, 0.3);
      capsule(ctx, sx - rx * 0.76, ground - 0.8, sx + rx * 0.7, ground - 0.8, 0.8, glow > 0.55 ? "#e6fffa" : "#9ff7ea");
      if (side) {
        capsule(ctx, sx - toe * 2.4, base - 2, sx + toe * 0.4, base - 1, 0.8, "#45f0d6");
        capsule(ctx, sx - toe * 1.6, base - 2.9, sx + toe * 0.6, base - 2.1, 0.7, "#ff5d8f");
      }
      heelTab(base, "#45f0d6");
      if (!back) laces(ctx, sx, base - h * (side ? 0.86 : 0.88), toe, 2, "#45f0d6");
      return;
    }
    case "hover-shoes": {
      // White shells riding a cushion of light: they float a little, the thrust longer in the air.
      const lift = 1.7 + (shoeClock.t ? Math.sin(shoeClock.t / 380 + (far ? 1.2 : 0)) * 0.35 : 0);
      const up = Math.max(0, FEET_Y - ground);
      const { burst, fly } = shoeClock.jump;
      const thrust = 1.7 + burst * 2.6 + fly * 1.3;
      const flick = shoeClock.t ? Math.sin(shoeClock.t / 41 + x) * 0.3 : 0;
      ctx.fillStyle = "rgba(90,190,255,0.3)";
      ctx.beginPath();
      ctx.ellipse(sx, FEET_Y + 0.4, rx * (1.1 - Math.min(0.5, up * 0.1)), 1.5, 0, 0, TAU);
      ctx.fill();
      const base = ground - lift - 0.6;
      for (const [k, wide, fill] of [
        [1, 1, "#59b8ff"],
        [0.6, 0.6, "#e3f6ff"],
      ] as const)
        for (const dx of side ? [-0.5, 0.4] : [0]) {
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.moveTo(sx + rx * dx - 1.4 * wide, base);
          ctx.quadraticCurveTo(sx + rx * dx, base + (lift + 1 + flick) * k * thrust, sx + rx * dx + 1.4 * wide, base);
          ctx.fill();
        }
      shaft(ctx, x, base - 4.8, base - 1, LEG_W + 0.7, s, "#59b8ff");
      sole(ctx, sx, base + 0.5, rx + 0.3, 1.2, toe, "#7a86a0");
      upper(ctx, sx, base - 0.4, rx, h * 0.95, toe, s.base, s.cel);
      capsule(
        ctx,
        sx - (side ? toe * 1.8 : 1.6),
        base - 1.7,
        sx + (side ? toe * 1.8 : 1.6),
        base - 1.7,
        0.9,
        "#59b8ff",
      );
      return;
    }
    case "derby": {
      // Polished black: a welt, open lacing, the light on the toe.
      const base = build(1.1, "#5a4636", h * 0.9);
      if (side) capsule(ctx, sx - toe * 3.3, ground - 0.6, sx - toe * 2.6, ground - 0.6, 1.3, "#17151b");
      if (back) return;
      laces(ctx, sx, base - h * 0.78, toe, 2, lighten(s.base, 0.45));
      ball(ctx, sx + (side ? toe * 2.4 : -1), base - (side ? 1.8 : 1.4), 0.95, 0.42, lighten(s.base, 0.5), null);
      return;
    }
    case "canvas": {
      // Plimsolls: a rubber foxing with its red line, a stitched toe.
      const base = build(1.5, "#fbfaf6", h * 0.86);
      capsule(ctx, sx - rx * 0.86, ground - 0.95, sx + rx * 0.8, ground - 0.95, 0.45, "#d8343f");
      if (back) return;
      cap(base, "#fbfaf6");
      laces(ctx, sx, base - h * 0.76, toe, 2, "#8a94a3");
      return;
    }
    case "trail-sandals": {
      // Two webbing straps and a heel strap on a thick grippy sole.
      openFoot(ctx, m, far, sx, ground - 1.3, rx, toe);
      sole(ctx, sx, ground, rx + 0.35, 1.7, toe, "#23262f");
      capsule(ctx, sx - rx * 0.8, ground - 1.4, sx + rx * 0.76, ground - 1.4, 0.55, "#e0a02e");
      const y = ground - 2.5;
      if (side) {
        capsule(ctx, sx + toe * 1.4, y - 0.5, sx + toe * 2.4, y + 0.9, 1.2, s.base);
        capsule(ctx, sx - toe * 0.8, y - 1.3, sx + toe * 0.4, y + 0.9, 1.2, s.base);
        capsule(ctx, sx - toe * 3.4, y - 1, sx - toe * 0.8, y - 1.3, 0.9, s.base);
      } else {
        capsule(ctx, sx - 2.4, y + 0.5, sx + 2.4, y + 0.5, 1.1, s.base);
        capsule(ctx, sx - 2, y - 1.4, sx + 2, y - 1.4, 1.1, s.base);
        if (!back) ball(ctx, sx + 1.2, y - 1.4, 0.55, 0.55, "#e0a02e", null);
      }
      return;
    }
    case "wedges": {
      // A cork wedge, higher at the heel, under a crossed strap.
      const base = ground - 2.4;
      openFoot(ctx, m, far, sx, base + 0.4, rx - 0.3, toe);
      ctx.fillStyle = "#d8b07a";
      ctx.beginPath();
      if (side) {
        ctx.moveTo(sx - toe * 4, base - 1);
        ctx.quadraticCurveTo(sx, base + 0.4, sx + toe * 4.6, ground - 1.1);
        ctx.lineTo(sx + toe * 4.6, ground);
        ctx.lineTo(sx - toe * 4.1, ground);
      } else ctx.roundRect(sx - rx, base, rx * 2, ground - base, 1);
      ctx.fill();
      capsule(
        ctx,
        sx - (side ? toe * 3.8 : rx * 0.8),
        ground - 0.3,
        sx + (side ? toe * 4.2 : rx * 0.8),
        ground - 0.3,
        0.6,
        "#8a5f38",
      );
      if (side) capsule(ctx, sx + toe * 0.6, base - 2.2, sx + toe * 2.8, base - 0.2, 1.3, s.base);
      else {
        capsule(ctx, sx - 2.2, base - 0.4, sx + 1.8, base - 2, 1, s.base);
        if (!back) capsule(ctx, sx + 2.2, base - 0.4, sx - 1.8, base - 2, 1, s.base);
      }
      return;
    }
    case "steel-shoes": {
      // A low work shoe: lugged sole, steel toe, a yellow loop at the heel.
      const base = build(1.6, "#1b1b20", h * 0.96, 0.3);
      for (const lug of [-0.62, -0.1, 0.42])
        capsule(ctx, sx + rx * lug, ground - 0.3, sx + rx * (lug + 0.16), ground - 0.3, 0.6, "#5a5c66");
      cap(base, "#aeb6c0");
      heelTab(base, "#e9b824");
      if (side) capsule(ctx, sx - toe * 3.6, base - h * 0.95, sx - toe * 3.4, base - h * 0.5, 0.9, "#e9b824");
      if (!back) laces(ctx, sx, base - h * (side ? 0.86 : 0.9), toe, 2, "#e9b824");
      return;
    }
    case "chunky": {
      // Dad shoes: a tall sculpted sole in two tones and layered panels.
      const base = build(2.5, "#fbfaf6", h * 0.9, 0.55);
      capsule(ctx, sx - rx * 0.86, ground - 0.5, sx + rx * 0.82, ground - 0.5, 0.9, "#8b7fe0");
      for (const k of [-0.6, -0.1, 0.4]) ball(ctx, sx + rx * k, ground - 1.6, 0.7, 0.4, "#d9d3e6", null);
      if (side) {
        capsule(ctx, sx - toe * 2.8, base - 2.2, sx + toe * 0.2, base - 0.9, 1.1, "#ff8f6b");
        capsule(ctx, sx + toe * 0.2, base - 0.9, sx + toe * 2.8, base - 1.2, 0.8, "#8b7fe0");
      } else if (!back) ball(ctx, sx, base - 0.6, rx * 0.62, 0.7, "#ff8f6b", null);
      heelTab(base, "#ff8f6b");
      if (!back) laces(ctx, sx, base - h * 0.82, toe, 2, "#8b7fe0");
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

/** Shoes that light up or hover change by themselves; every other pair only moves with its foot. */
const LIVE_SHOES: ReadonlySet<LobbyAvatar["shoes"]> = new Set([
  "glow-runners",
  "hover-shoes",
  "light-ups",
  "roller-skates",
  ...(Object.keys(LIVEWEAR_SHOES) as LobbyAvatar["shoes"][]),
]);
/** Room round a shoe standing at the origin: long toes, tall shafts. */
const SHOE_BOX: Box = { x: -11, y: -13, w: 22, h: 16 };
/** Shoe sprites sit after every head and body slot of a look (`spriteSlot`). */
const SHOE_SLOT = 1 << 12;

/** One standing shoe from the look's sprites: a pair is some twenty paths, the most of any part drawn per frame. */
function drawShoe(
  ctx: Ctx,
  look: Look<FigureModel> | null,
  m: FigureModel,
  far: boolean,
  x: number,
  ground: number,
  toe: number,
  back: boolean,
) {
  if (look && !LIVE_SHOES.has(m.shoes)) {
    const slot = SHOE_SLOT + ((far ? 1 : 0) * 3 + toe + 1) * 2 + (back ? 1 : 0);
    let sprite = look.sprites.get(slot);
    if (sprite === undefined) {
      sprite = paintSprite(ctx, SHOE_BOX, look.scale, (c) => paintShoe(c, m, far, 0, 0, toe, back));
      look.sprites.set(slot, sprite);
    }
    if (sprite) {
      ctx.translate(x, ground);
      drawSprite(ctx, sprite);
      ctx.translate(-x, -ground);
      return;
    }
  }
  paintShoe(ctx, m, far, x, ground, toe, back);
}

/**
 * Standing legs, drawn live. From the front they stand apart and the stepping foot lifts; side on
 * they overlap, the far one a shade darker, and swing forward and back from the hip.
 */
function drawLegs(
  ctx: Ctx,
  look: Look<FigureModel> | null,
  m: FigureModel,
  facing: LobbyFacing,
  step: number,
  pose: FigurePose | null,
  crouch: number,
) {
  const toe = facing === "left" ? -1 : facing === "right" ? 1 : 0;
  const back = facing === "up";
  const feet = pose ? pose.feet : 0;
  const hipY = HIP_Y + crouch;
  const high = pose?.high ?? 1;
  for (const leg of SIDES) {
    const phase = leg * step;
    const far = toe !== 0 && leg < 0;
    const hx = toe === 0 ? leg * R * 0.21 : leg * 1.2;
    let fx = toe === 0 ? hx : hx + toe * phase * 5.2 * (pose?.reach2 ?? 1);
    const lift = toe === 0 ? Math.max(0, phase) * 2.6 * high : Math.max(0, toe * phase) * 2.2 * high;
    let ankle = ANKLE_Y - lift;
    if (feet > 0) {
      // Soles on something: a pedal, a belt running back, a foot plate, the floor either side of a bench.
      fx += ((leg < 0 ? pose!.lfx : pose!.rfx) - fx) * feet;
      ankle += ((leg < 0 ? pose!.lfy : pose!.rfy) - (FEET_Y - ANKLE_Y) - ankle) * feet;
    }
    if (leg > 0 && toe !== 0 && pose?.between) pose.between(ctx);
    const ground = ankle + (FEET_Y - ANKLE_Y);
    if (crouch > 0.02 || feet > 0.02) {
      // The knee bends to keep the foot where it is: forward side on, out to the side from the front.
      // Feet held out in front (a rower): the knees come up instead.
      const up = toe === 0 ? 0 : -Math.min(1, Math.abs(fx - hx) / 8) * feet;
      twoBoneIK(knee, hx, hipY, fx, ankle, LEG_UP, LEG_LO, toe === 0 ? leg : toe, up, pose!.legStretch);
      // A slight dip bends it slightly: from the straight leg, never a jump out to the side.
      if (feet <= 0.02 && crouch < 2) {
        knee.ex = lerp((hx + fx) / 2, knee.ex, crouch / 2);
        knee.ey = lerp((hipY + ankle) / 2, knee.ey, crouch / 2);
      }
      drawLeg(ctx, m, far, hx, hipY, knee.ex, knee.ey);
      drawLeg(ctx, m, far, knee.ex, knee.ey, knee.hx, knee.hy, BARE_SHIN.has(m.pants));
      drawShoe(ctx, look, m, far, knee.hx, knee.hy + (FEET_Y - ANKLE_Y), toe, back);
    } else {
      drawLeg(ctx, m, far, hx, hipY, fx, ankle);
      drawShoe(ctx, look, m, far, fx, ground, toe, back);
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
  "sirwal",
  ...BARE_LEG,
]);
/** Thigh and shin: together a little longer than hip to ankle standing, so a straight leg is straight. */
const LEG_UP = 3.95;
const LEG_LO = 3.95;
const knee = limb();

/** The skirt over the hips, drawn under the torso so its top hides beneath the hem. */
function skirt(ctx: Ctx, t: Torso, colour: string, kind: LobbyPants = "skirt") {
  // This one is live (figure-livelooks.ts).
  if (kind === "twirl-skirt") return;
  const bottom = t.y + t.h + (SKIRT_DROP[kind] ?? 4.8);
  const top = t.y + t.h - 3;
  // A pencil skirt closes in at the knee; every other one opens.
  const out = kind === "pencil-skirt" ? -1.4 : 2;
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
  ctx.quadraticCurveTo(t.x + t.w + out / 2, bottom - 4, t.x + t.w + out, bottom - 0.5);
  ctx.quadraticCurveTo(0, bottom + 1.6, t.x - out, bottom - 0.5);
  ctx.quadraticCurveTo(t.x - out / 2, bottom - 4, t.x + 1.5, top);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (kind === "pencil-skirt") {
    // Darts at the waist and the slit's edge.
    capsule(ctx, 3, bottom - 3.6, 3.6, bottom, 0.7, shade(colour, -0.3));
    return;
  }
  if (kind === "kain-batik") {
    // Wrapped cloth: sogan brown with parang bands, the pleated end (wiru) down the front.
    ctx.save();
    ctx.clip();
    const pale = "#e9c98e";
    for (let i = -4; i <= 6; i++) {
      const x = i * 5;
      capsule(ctx, x - 5, bottom + 1, x + 3, top - 1, 0.7, pale);
      for (let k = 0; k < 4; k++) ball(ctx, x - 2.4 + k * 2.1, bottom - 0.6 - k * 2.9, 0.85, 0.5, pale, null);
    }
    ctx.fillStyle = shade(colour, -0.18);
    ctx.fillRect(-2.2, top, 5, bottom - top + 3);
    for (let k = 0; k < 3; k++) capsule(ctx, -1.2 + k * 1.6, top, -1.6 + k * 2, bottom + 1, 0.4, pale);
    ctx.fillStyle = shade(colour, -0.3);
    ctx.fillRect(t.x - 4, bottom - 1, t.w + 8, 0.6);
    ctx.restore();
    return;
  }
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
  if (kind === "pleated" || kind === "maxi-pleat") {
    ctx.strokeStyle = alpha(shade(colour, -0.35), 0.7);
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (let i = 1; i < 7; i++) {
      const x = t.x - 1.5 + ((t.w + 3) * i) / 7;
      ctx.moveTo(lerp(x, 0, 0.12), top + 1);
      ctx.lineTo(x, bottom);
    }
    ctx.stroke();
  } else if (kind === "plaid-sarung") {
    // Sarung kotak-kotak: a woven check with the wrap's fold down the front.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(t.x + 1.5, top);
    ctx.lineTo(t.x + t.w - 1.5, top);
    ctx.lineTo(t.x + t.w + 2, bottom - 0.5);
    ctx.quadraticCurveTo(0, bottom + 1.6, t.x - 2, bottom - 0.5);
    ctx.clip();
    ctx.fillStyle = alpha("#f1e3bd", 0.75);
    for (let x = t.x - 1; x < t.x + t.w + 2; x += 4.6) ctx.fillRect(x, top, 1.1, bottom - top + 2);
    for (let y = top + 3.6; y < bottom + 1; y += 4) ctx.fillRect(t.x - 3, y, t.w + 6, 1.1);
    ctx.fillStyle = "#d9503f";
    for (let x = t.x - 1; x < t.x + t.w + 2; x += 4.6)
      for (let y = top + 3.6; y < bottom + 1; y += 4) ctx.fillRect(x, y, 1.1, 1.1);
    ctx.fillStyle = alpha(shade(colour, -0.35), 0.5);
    ctx.beginPath();
    ctx.moveTo(-1.6, top);
    ctx.lineTo(2.2, top);
    ctx.lineTo(3.4, bottom + 2);
    ctx.lineTo(-0.4, bottom + 2);
    ctx.fill();
    ctx.restore();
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

/** Upper arm and forearm. */
const ARM_UP = 4.15;
const ARM_LO = 4.15;
/** From the shoulder to the hand of an arm hanging straight down: whatever a hand reaches for, no arm gets longer. */
export const ARM_REACH = 9.1;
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
  /** Part way onto a seat with the feet on the floor, 0..1. */
  bent: 0,
  step: 0,
  pose: null as FigurePose | null,
  grip: null as { x: number; y: number } | null,
  /** What the body carries, and how far the hands have put it away (0..1) because they are busy. */
  worn: null as Worn | null,
  /** What the clothes move by themselves (figure-livelooks.ts). */
  clothes: [] as readonly Worn[],
  put: 0,
};
/** The body's motion for what it carries (figure-worn.ts); one shared object. */
const motion: Motion = {
  t: 0,
  seed: 0,
  stride: 0,
  phase: 0,
  h: 0,
  seated: false,
  headY: 0,
  trail: 0,
  jump: REST,
  cue: NO_CUE,
};
/**
 * Where `drawFigure` just put the hands (figure space, by arm slot, before the body's lean and
 * squash) with that lean, squash and turn: item-rig.ts puts what is held exactly there.
 */
export const drawnHands = {
  x: [0, 0] as [number, number],
  y: [0, 0] as [number, number],
  lean: 0,
  squash: 1,
  turnX: 1,
  /** The bare hand's colour, for fingers closed over a handle. */
  skin: "#e8b98f",
};
const reachTo = { x: 0, y: 0 };
const armIK = limb();

/** The shoulder of arm `slot` of someone facing `toe` (0: to or from us), `dy` lower than standing. */
const shoulderX = (slot: 0 | 1, toe: number) => {
  const dir = slot === 0 ? -1 : 1;
  return toe === 0 ? dir * SHOULDER_X : -toe * 0.5 + dir * 1.5;
};
const SEATED_SHOULDER_Y = SEATED_Y + 3.4;
/**
 * Brings `hand` (figure space) within the reach of arm `slot`, for whoever draws a thing in that hand
 * (stations.ts): the arm itself would stop there too.
 */
export function withinReach(
  hand: { x: number; y: number },
  slot: 0 | 1,
  facing: LobbyFacing,
  seated: boolean,
  dy: number,
) {
  const sx = shoulderX(slot, toeOf(facing));
  const sy = seated ? SEATED_SHOULDER_Y : SHOULDER_Y + dy;
  const far = Math.hypot(hand.x - sx, hand.y - sy);
  if (far <= ARM_REACH) return hand;
  const k = ARM_REACH / far;
  hand.x = sx + (hand.x - sx) * k;
  hand.y = sy + (hand.y - sy) * k;
  return hand;
}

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
      // Out past the cheek, so the hand is seen against the room and not on the face.
      reachTo.x = toe === 0 ? dir * (SHOULDER_X + 6.9 + swing * 1.7) : sx + toe * (7.2 + swing * 1.5);
      reachTo.y = sy - 5.6 + swing * 1.6;
      return;
    }
    case "high-five": {
      const push = Math.max(0, Math.sin(ms / 190)) * 1.4;
      reachTo.x = toe === 0 ? dir * (SHOULDER_X + 6.2) : sx + toe * (7 + push);
      reachTo.y = sy - 6.6 + push * 0.5;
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
      reachTo.x = toe === 0 ? dir * (SHOULDER_X + 6.4 + shake) : sx + (slot === 0 ? -1 : 1) * toe * (6.2 + shake);
      reachTo.y = sy - 6.6 - Math.abs(shake) * 0.6;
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

/** One arm worked out for this frame: shoulder, elbow, hand, and which pass draws it. */
type Arm = { sx: number; sy: number; ex: number; ey: number; hx: number; hy: number; shown: boolean; raised: boolean };
const restArm = (): Arm => ({ sx: 0, sy: 0, ex: 0, ey: 0, hx: 0, hy: 0, shown: false, raised: false });
const arms: readonly [Arm, Arm] = [restArm(), restArm()];

/**
 * Works out one arm, standing or seated: its resting hand (swinging with the stride, or held up with
 * what it carries), moved toward the hands' targets by `reach` and toward a gesture by `gestureK`,
 * then bent at the elbow to get there. Slot 0 is the screen-left arm from the front, the far arm side
 * on; slot 1 the other. Writes `arms[slot]` and the body's hand anchor.
 */
function solveArm(slot: 0 | 1) {
  const { toe, seated, dy, step, pose } = rig;
  const arm = arms[slot];
  const hand = bodyAnchors.hands[slot];
  const dir = slot === 0 ? -1 : 1;
  const gesture = pose && pose.gesture && pose.gestureK > 0.001 && gestureTakes(pose.gesture, slot) ? pose : null;
  const grip = gripOf(rig.worn, bodyAnchors.facing, slot);
  let sx: number;
  let sy: number;
  let hx: number;
  let hy: number;
  if (seated) {
    const hem = SEATED_Y + SEATED_H;
    sx = shoulderX(slot, toe);
    sy = SEATED_SHOULDER_Y;
    if (toe === 0) {
      hx = dir * 5.4;
      hy = hem - 1.6;
    } else {
      hx = slot === 1 ? toe * 6.5 : toe * 5;
      hy = slot === 1 ? hem - 2.2 : hem - 2.8;
    }
  } else {
    sx = shoulderX(slot, toe);
    sy = SHOULDER_Y + dy;
    const rest = TORSO_Y + TORSO_H * 0.86 + dy;
    if (toe === 0) {
      const fwd = Math.max(0, -dir * step);
      hx = dir * (TORSO_W / 2 + 0.9 - fwd * 0.8);
      hy = rest - fwd * 1.8;
    } else {
      hx = sx - toe * dir * step * 5;
      hy = rest - Math.abs(step) * 0.6;
    }
    // Half way down onto a seat, or up from it: the hands go by way of the knees.
    if (rig.bent > 0) {
      const k = smoothstep(rig.bent / SIT_SWAP);
      const lap = SEATED_Y + SEATED_H - (toe === 0 ? 1.6 : slot === 1 ? 2.2 : 2.8);
      hx = lerp(hx, toe === 0 ? dir * 5.4 : toe * (slot === 1 ? 6.5 : 5), k);
      hy = lerp(hy, lap - (1 - rig.bent) * SIT_DROP, k);
    }
  }
  // Something in the hand: a bag quiets the swing, a cup or a bear brings the forearm up in front.
  if (grip === "hang" && !seated) {
    if (toe === 0) hx += dir * 1.2;
    else hx = sx - toe * dir * step * 2.6;
  } else if (grip) {
    const hug = grip === "hug";
    if (toe === 0) hx = dir * (rig.back ? (hug ? 8.6 : 11.4) : hug ? 6 : 9.6) + step * 0.5;
    else hx = toe * ((hug ? 8.6 : 10.4) + (slot === 0 ? 1.4 : 0)) + step * 0.7 * toe;
    hy = sy + (hug ? 6.4 : 5.4) - Math.abs(step) * 0.5;
  }
  // Hands reaching for something: a putter's grip, a bar, handlebars, a keyboard.
  const putter = rig.grip;
  if (putter && !(pose && pose.reach > 0)) {
    hx = toe === 0 ? putter.x + dir * 1.2 : putter.x;
    hy = putter.y + dy;
  } else if (pose && pose.reach > 0.001) {
    const k = (pose.reach > 1 ? 1 : pose.reach) * ((slot === 0 ? pose.lk : pose.rk) ?? 1);
    hx += ((slot === 0 ? pose.lx : pose.rx) - hx) * k;
    hy += ((slot === 0 ? pose.ly : pose.ry) - hy) * k;
  }
  let raised = !gesture && pose?.over === true && hy < sy - 4;
  if (gesture) {
    gestureHand(gesture.gesture!, gesture.gestureMs, slot, sx, sy);
    const k = smoothstep(gesture.gestureK);
    hx += (reachTo.x - hx) * k;
    hy += (reachTo.y - hy) * k;
    raised = reachTo.y < sy - 4;
  }
  // Elbows bend outward from the front, back and down side on.
  const bendX = toe === 0 ? dir : -toe;
  twoBoneIK(armIK, sx, sy, hx, hy, ARM_UP, ARM_LO, bendX, 0.35, ARM_REACH / (ARM_UP + ARM_LO));
  arm.sx = sx;
  arm.sy = sy;
  arm.ex = armIK.ex;
  arm.ey = armIK.ey;
  arm.hx = armIK.hx;
  arm.hy = armIK.hy;
  arm.raised = raised;
  // Seated from behind, the chair hides the arms unless one is up in a gesture or on something.
  arm.shown = !(seated && rig.back && !gesture && !(pose && pose.reach > 0.01));
  hand.x = armIK.hx;
  hand.y = armIK.hy;
  hand.angle = Math.atan2(armIK.hy - armIK.ey, armIK.hx - armIK.ex);
  hand.shown = arm.shown;
  // Behind the torso: the far arm side on, and a forearm held up in front seen from behind.
  hand.behind =
    toe !== 0 ? slot === 0 : rig.back && ((grip !== null && grip !== "hang" && !gesture) || pose?.armsFar === true);
  drawnHands.x[slot] = armIK.hx;
  drawnHands.y[slot] = armIK.hy;
}

/**
 * The arms for one pass: `before` the torso (the far arm side on, a forearm held in front seen from
 * behind), after it (the rest), or `late`, after the head, for a hand raised in a gesture. Each arm is
 * drawn once a frame, so a figure never shows two on one side. The hand goes over what it holds, so its
 * grip closes round it; a thing held up in front, and the hand on it, wait for the late pass: they are
 * nearer than hair falling over the shoulders.
 */
function drawArmsPass(ctx: Ctx, m: FigureModel, pass: "before" | "after" | "late") {
  const worn = rig.worn;
  for (const slot of SLOTS) {
    const arm = arms[slot];
    if (!arm.shown) continue;
    const { behind } = bodyAnchors.hands[slot];
    const far = rig.toe !== 0 && slot === 0;
    const at = arm.raised ? "late" : behind ? "before" : "after";
    const inFront = !behind && !rig.back && isHeld(gripOf(worn, bodyAnchors.facing, slot));
    if (at === pass) {
      if (worn && !inFront) drawWornHand(ctx, worn, slot, motion, rig.put, false);
      drawBentArm(ctx, m, far, arm.sx, arm.sy, arm.ex, arm.ey, arm.hx, arm.hy);
      if (worn && !inFront) drawWornHand(ctx, worn, slot, motion, rig.put, true);
    }
    if (inFront && pass === "late") {
      drawWornHand(ctx, worn!, slot, motion, rig.put, false);
      if (rig.put < 1) ball(ctx, arm.hx, arm.hy, HAND_R, HAND_R, m.bare[far ? 1 : 0].base, m.bare[far ? 1 : 0].cel);
      drawWornHand(ctx, worn!, slot, motion, rig.put, true);
    }
  }
}
/** How busy the hand is that carries what the body holds: an act of the other hand leaves it there. */
function heldShare(pose: FigurePose, worn: Worn | null, facing: LobbyFacing): number {
  if (!worn || (pose.lk === undefined && pose.rk === undefined)) return 1;
  const left = gripOf(worn, facing, 0) ? (pose.lk ?? 1) : 0;
  return Math.max(left, gripOf(worn, facing, 1) ? (pose.rk ?? 1) : 0);
}
const SLOTS = [0, 1] as const;
const isHeld = (grip: Grip | null) => grip === "hold" || grip === "hug";

const wear = (ctx: Ctx, at: WornLayer) => {
  for (const live of rig.clothes) drawWornLayer(ctx, live, at, motion);
  if (rig.worn) drawWornLayer(ctx, rig.worn, at, motion);
};

/**
 * Seated legs and the hands resting on the lap, drawn over the outfit. From the front the thighs
 * come toward us as knees over the hem and the shins hang below; side on the thigh points forward
 * and the shin drops from the knee. From behind the chair hides them.
 */
/** A skirt sitting down: over both knees in one piece, hanging from them `drop` below the hips. */
function lapSkirt(ctx: Ctx, tone: Tone, hem: number, toe: -1 | 0 | 1, drop: number) {
  const foot = hem + drop;
  const trace = () => {
    ctx.beginPath();
    if (toe === 0) {
      const w = TORSO_W / 2 - 0.6;
      ctx.moveTo(-w, hem - 3);
      ctx.quadraticCurveTo(-w - 1.4, hem, -w - 0.4, foot - 0.8);
      ctx.quadraticCurveTo(-w, foot + 0.2, -w + 1.4, foot);
      ctx.quadraticCurveTo(0, foot + 1.2, w - 1.4, foot);
      ctx.quadraticCurveTo(w, foot + 0.2, w + 0.4, foot - 0.8);
      ctx.quadraticCurveTo(w + 1.4, hem, w, hem - 3);
      ctx.quadraticCurveTo(0, hem - 4.4, -w, hem - 3);
    } else {
      const knee = R * 0.5 + 4.6;
      ctx.moveTo(-toe * 5, hem - 5.4);
      ctx.lineTo(toe * (knee - 3), hem - 6);
      ctx.quadraticCurveTo(toe * (knee + 0.6), hem - 5.6, toe * (knee + 0.6), hem - 2);
      ctx.lineTo(toe * (knee + 1.4), foot - 0.6);
      ctx.quadraticCurveTo(toe * (knee - 3), foot + 0.8, toe * (knee - 8), foot - 0.2);
      ctx.quadraticCurveTo(toe * (knee - 8.6), hem + 1.4, toe * -1, hem + 0.8);
      ctx.quadraticCurveTo(-toe * 5.6, hem + 0.6, -toe * 5, hem - 5.4);
    }
    ctx.closePath();
  };
  trace();
  ctx.fillStyle = tone.base;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // The side away from the light, then two folds falling from the knees.
  ctx.fillStyle = tone.cel;
  ctx.beginPath();
  const x0 = toe === 0 ? TORSO_W * 0.24 : toe > 0 ? R * 0.5 + 1.6 : -R * 0.5 + 1;
  ctx.moveTo(x0 + 2, hem - 7);
  ctx.quadraticCurveTo(x0 - 1.4, hem, x0, foot + 2);
  ctx.lineTo(x0 + 20, foot + 2);
  ctx.lineTo(x0 + 20, hem - 7);
  ctx.fill();
  ctx.strokeStyle = tone.dark;
  ctx.lineWidth = 0.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const x of toe === 0 ? [-3.4, 1.6] : [toe * R * 0.42, toe * R * 0.62]) {
    ctx.moveTo(x, hem - 0.6);
    ctx.quadraticCurveTo(x - 0.5, hem + drop * 0.4, x - 0.2, foot - 0.8);
  }
  ctx.stroke();
  ctx.restore();
}

function drawSeatedLegs(ctx: Ctx, m: FigureModel, t: Torso, facing: LobbyFacing, drape: number) {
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
      paintShoe(ctx, m, false, x + leg * 0.3, SEATED_GROUND, 0, false);
    } else {
      const kx = toe * R * 0.5 - leg * toe * 1.4;
      drawLeg(ctx, m, far, kx, hem - 2.4, kx + toe * 0.6, shinEnd, bareShin);
      capsule(ctx, -toe * 2 - leg * toe * 1.4, hem - 2.6, kx, hem - 2.4, LEG_W + 0.4, lap.base, lap.cel);
      paintShoe(ctx, m, far, kx + toe * 0.6, SEATED_GROUND, toe, false);
    }
  }
  if (drape > 0) lapSkirt(ctx, m.lap[0]!, hem, toe, Math.min(drape, shinEnd + 1.6 - hem));
  // The arms (hands resting on the lap) are drawn live over this (`drawArmSlot`), so a seated
  // figure can wave or type with the same arm instead of growing a second one.
}

// ---------------------------------------------------------------------------------------------
// Hats

/** Hats that sit over the crown: hair that would stick up through them is left out. */
const HAT_COVERS: ReadonlySet<LobbyHat> = new Set<LobbyHat>([
  ...MORE_COVERS,
  ...LOOK46_COVERS,
  ...OFFICE_COVERS,
  staffHat("guard-cap"),
  "magic-hat",
  "beacon-helmet",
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
  "kopiah",
  "bandana",
  "snapback",
  "fedora",
  "straw",
  "grad",
  "newsboy",
  "bowler",
  "safari",
]);

/** Coverings that hide all the hair, and those that also cover the ears. */
const HAIR_HIDERS: ReadonlySet<LobbyHat> = new Set<LobbyHat>([
  ...HIDES_HAIR,
  ...PACK_HIDES_HAIR,
  ...LOOK46_HIDES_HAIR,
  ...OFFICE_HIJABS,
]);
const EAR_HIDERS: ReadonlySet<LobbyHat> = new Set<LobbyHat>([
  ...HIDES_EARS,
  ...PACK_HIDES_EARS,
  ...LOOK46_HIDES_EARS,
  ...OFFICE_HIJABS,
]);
/**
 * Under a covering hat, everything of the head above this line (in head radii) is inside the hat: a
 * round blob's corners, an afro, a quiff. It sits just inside the lowest brim.
 */
const HAT_LINE = -0.58;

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
  ...LOOK46_HATS,
  ...OFFICE_HATS,
  ...STAFF_HATS,
  ...LIVE_HATS_STILL,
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
      sidePeak(ctx, r, s, -r * 0.5, red);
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
  ...LOOK46_GLASSES,
  ...OFFICE_GLASSES,
  ...LIVE_GLASSES_STILL,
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

/**
 * The extras that belong to the head and are painted into its sprite. Everything else a person
 * carries or wears is hung on the body's anchors (`figure-worn.ts`).
 */
type HeadLayer = {
  /** On the face, before mask, glasses and hat: earrings. */
  face?: (ctx: Ctx, r: number, dx: number, facing: LobbyFacing) => void;
  /** Over everything, after the hat: headphones. */
  over?: (ctx: Ctx, r: number, facing: LobbyFacing) => void;
};

/** Where the near ear sits side on, in head radii (matches `profileEar`). */
const EAR_X = -0.62;

/** A headband over the crown and a cup on each ear (on the near one alone, side on). */
function cans(
  ctx: Ctx,
  r: number,
  facing: LobbyFacing,
  band: string,
  width: number,
  cup: (x: number, k: number) => void,
) {
  const side = facing === "left" ? -1 : facing === "right" ? 1 : 0;
  ctx.strokeStyle = band;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  if (side === 0) ctx.ellipse(0, 0, r * 1.1, r * 1.07, 0, Math.PI * 1.04, Math.PI * 1.96);
  else {
    // Seen edge on: up from the near ear and over the top.
    const x = side * r * EAR_X;
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x - side * r * 0.04, -r * 0.7, x + side * r * 0.36, -r * 1.02);
  }
  ctx.stroke();
  ctx.lineCap = "butt";
  if (side !== 0) ball(ctx, -side * r * 0.16, -r * 1.06, r * 0.2, width * 0.42, band, null);
  if (side === 0) for (const e of SIDES) cup(e * r * 1.07, e);
  else cup(side * r * EAR_X, 0);
}

const HEAD_EXTRAS: Record<Exclude<HeadExtra, "none" | "mask">, HeadLayer> = {
  headphones: {
    over(ctx, r, facing) {
      const shell = "#2b3445";
      cans(ctx, r, facing, shell, 2.8, (x, e) => {
        if (e === 0) {
          // The near cup, face on: a fat round shell with a bright disc.
          ball(ctx, x, r * 0.08, r * 0.38, r * 0.44, shell, null);
          ball(ctx, x, r * 0.08, r * 0.25, r * 0.3, "#d8343f", null);
          ball(ctx, x, r * 0.08, r * 0.1, r * 0.13, "#ff8a7d", null);
          return;
        }
        ctx.fillStyle = shell;
        ctx.beginPath();
        ctx.roundRect(x - 3, -4.8, 6, 10.6, 3);
        ctx.fill();
        ctx.fillStyle = "#d8343f";
        ctx.beginPath();
        ctx.roundRect(x + e * 1.9 - 1.1, -2.6, 2.2, 6.2, 1.1);
        ctx.fill();
      });
    },
  },
  headset: {
    over(ctx, r, facing) {
      const shell = "#1e293b";
      cans(ctx, r, facing, "#475569", 2.2, (x, e) => {
        if (e === 0) {
          ball(ctx, x, r * 0.08, r * 0.3, r * 0.34, shell, null);
          ball(ctx, x, r * 0.08, r * 0.15, r * 0.18, "#64748b", null);
          return;
        }
        ctx.fillStyle = shell;
        ctx.beginPath();
        ctx.roundRect(x - 2.5, -3.6, 5, 8.4, 2.5);
        ctx.fill();
      });
      if (facing === "up") return;
      // The boom runs from the ear to just beside the mouth.
      const s = facing === "left" ? -1 : 1;
      const x0 = facing === "down" ? r * 1.05 : s * r * EAR_X;
      const x1 = facing === "down" ? r * 0.36 : s * r * 0.6;
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1.3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x0, r * 0.3);
      ctx.quadraticCurveTo(facing === "down" ? r * 0.98 : x0 + s * r * 0.1, r * 0.72, x1, r * 0.66);
      ctx.stroke();
      ctx.lineCap = "butt";
      ball(ctx, x1, r * 0.66, r * 0.15, r * 0.11, "#1e293b", null);
      dot(ctx, x1, r * 0.66, r * 0.05, "#ff5a4d");
    },
  },
  earbuds: {
    face(ctx, r, _dx, facing) {
      if (facing === "up") return;
      const bud = (x: number, e: number) => {
        ctx.fillStyle = "#f7f9fc";
        ctx.beginPath();
        ctx.roundRect(x - r * 0.05, r * 0.12, r * 0.12, r * 0.3, r * 0.06);
        ctx.fill();
        ball(ctx, x, r * 0.12, r * 0.13, r * 0.13, "#f7f9fc", "#c9d1dc");
        dot(ctx, x + e * 0.3, r * 0.12, r * 0.04, "#39d98a");
      };
      if (facing === "left" || facing === "right") bud((facing === "right" ? 1 : -1) * r * EAR_X, 0);
      else for (const side of SIDES) bud(side * r * 0.98, side);
    },
  },
  earrings: {
    face(ctx, r, _dx, facing) {
      const gold = "#f0bf26";
      const drop = (x: number) => {
        dot(ctx, x, r * 0.32, 0.9, gold);
        pom(ctx, x, r * 0.32 + 2.6, 1.8, gold);
      };
      if (facing === "left" || facing === "right") drop((facing === "right" ? 1 : -1) * r * EAR_X);
      else for (const side of SIDES) drop(side * r * 1.02);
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
  return Math.sin(walkPhase(now, seed));
}
const walkPhase = (now: number, seed: number): number => now / STRIDE_MS + unit(seed, 1) * TAU;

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
export const PART_TORSO = 1;
export const PART_HEAD = 3;
/** A masked head comes in layers, so the cloth moves between them: the head, the mask, then glasses and hat. */
export const PART_MASK = 4;
export const PART_HEAD_TOP = 5;
/** The masked head with the mask pulled down a step: 6 the first, `HOLD_STEPS` of them. */
export const PART_HEAD_LOOSE = 6;
const isHead = (part: number) => part === PART_HEAD || part >= PART_HEAD_LOOSE;
const FACING_INDEX: Record<LobbyFacing, number> = { down: 0, up: 1, left: 2, right: 3 };

/**
 * The cache slot of a part: one per part, facing, pose, open or shut eyes and mood. Body parts
 * ignore the eyes and mood; the head ignores the pose.
 */
export function spriteSlot(part: number, facing: LobbyFacing, seated: boolean, shut: boolean, mood: FigureMood | null) {
  const head = isHead(part);
  const pose = part === PART_TORSO && seated ? 1 : 0;
  const eyes = head && shut ? 1 : 0;
  const face = head && mood ? MOODS.indexOf(mood) + 1 : 0;
  return (((part * 4 + FACING_INDEX[facing]) * 2 + pose) * 2 + eyes) * 16 + face;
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
const MASK_BOX: Box = {
  x: -HEAD_R * 1.2 * HEAD_SCALE,
  y: -HEAD_R * 0.1 * HEAD_SCALE,
  w: HEAD_R * 2.4 * HEAD_SCALE,
  h: HEAD_R * 1.3 * HEAD_SCALE,
};
const boxOf = (part: number): Box => (part === PART_TORSO ? BODY_BOX : part === PART_MASK ? MASK_BOX : HEAD_BOX);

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

const headExtraOf = (a: LobbyAvatar): HeadLayer | null =>
  a.extra in HEAD_EXTRAS ? HEAD_EXTRAS[a.extra as keyof typeof HEAD_EXTRAS] : null;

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
 * The torso part: skirt, hood, the outfit and the seated legs. `lit` (sprites) adds the chin shade and
 * the light pass.
 */
function paintTorso(c: Ctx, f: Figure, m: FigureModel, lit: boolean) {
  const { avatar: a, seated, facing } = f;
  const t = torsoOf(a, seated, m.cloth, facing);
  t.tied = a.extra === "tie" || a.extra === "bowtie";
  const hy = headY(seated, 0);
  if (!seated && SKIRT_DROP[m.pants] !== undefined) skirt(c, t, m.leg[0]!.base, m.pants);
  if (a.outfit === "hoodie" && facing !== "up") {
    c.fillStyle = t.dark;
    c.beginPath();
    c.arc(0, hy + 2, HEAD_R * 1.12, 0, TAU);
    c.fill();
  }
  const outfit = (t.back && (OUTFIT_BACKS[a.outfit] ?? EXTRA_BACKS[a.outfit])) || OUTFITS[a.outfit];
  outfit(c, t);
  if (lit) chinShade(c, hy);
  if (seated)
    drawSeatedLegs(c, m, t, facing, a.outfit === "dress" ? 4.4 : GOWNS.has(a.outfit) ? 20 : skirtFall(m.pants));
  if (lit) bodyLight(c, t, hy + HEAD_R * 0.5, 40);
}

/** The cel light on the body: a lit disc up and to the left, so the right side and the hem take the shade step. */
function bodyLight(c: Ctx, t: Torso, y: number, h: number) {
  lightPass(c, BODY_BOX.x, y, BODY_BOX.w, h, t.x + t.w * 0.36, t.y - t.h * 0.42, t.w * 0.6, t.h * 1.32);
}

/**
 * The head part, its centre at the origin: hair behind, ears, the shaded head, hair in front, the
 * crown's shine, the face, then earrings, glasses, hat and headphones. `blink` 0 is open, 1 shut. `lit` (sprites)
 * adds the shared light pass. With a mask on, `part` says which layer to paint.
 */
function paintHead(c: Ctx, f: Figure, blink: number, mood: FigureMood | null, lit: boolean, part: number) {
  c.save();
  c.scale(HEAD_SCALE, HEAD_SCALE);
  const mask = maskOf(f.avatar);
  if (part === PART_MASK) paintMask(c, mask!, HEAD_R, f.facing);
  else if (part !== PART_HEAD_TOP)
    paintHeadParts(c, f, blink, mood, mask, part === PART_HEAD ? 0 : part - PART_HEAD_LOOSE + 1);
  if (part === PART_HEAD_TOP || !mask) paintHeadTop(c, f);
  if (lit) headLight(c, f.facing);
  c.restore();
}

/** Everything under a mask: hair, ears, the head, the face, earrings and the mask's loops, `hold` steps down. */
function paintHeadParts(
  c: Ctx,
  f: Figure,
  blink: number,
  mood: FigureMood | null,
  mask: WornMask | null,
  hold: number,
) {
  const { avatar, facing } = f;
  const r = HEAD_R;
  const body = avatar.color;
  const fromBehind = facing === "up";
  const faceDx = faceDxOf(facing);
  // The head's own colour: the skin tone, or the body colour lightened so the dark features read.
  const head = avatar.skin ?? lighten(body, 0.5);
  const base = head;
  const covered = HAIR_HIDERS.has(avatar.hat);
  const capped = HAT_COVERS.has(avatar.hat);
  const style = avatar.hair === "none" || covered ? null : HAIR[avatar.hair];
  const hair = style ? hairOf(c, avatar.hair_color, avatar.shape, facing, capped, base) : null;
  // Animal ears stand up behind the hat; the hair and the crown are inside it.
  ears(c, avatar.shape, r, shade(head, -0.08));
  innerEars(c, avatar.shape, r, head);
  if (capped) {
    c.save();
    c.beginPath();
    // Level across the head, then falling away either side, so big hair is pressed out under the brim.
    c.moveTo(-r * 3, r * 3);
    c.lineTo(-r * 2.1, r * 0.7);
    c.quadraticCurveTo(-r * 1.62, r * HAT_LINE, -r, r * HAT_LINE);
    c.lineTo(r, r * HAT_LINE);
    c.quadraticCurveTo(r * 1.62, r * HAT_LINE, r * 2.1, r * 0.7);
    c.lineTo(r * 3, r * 3);
    c.clip();
  }
  if (style && hair) hairBack(c, style, hair);
  if (!EAR_HIDERS.has(avatar.hat)) humanEars(c, avatar.shape, avatar.ears, facing, base);
  // Flat skin: the cel light below gives it its one shade step.
  c.fillStyle = base;
  headPath(c, avatar.shape, r);
  c.fill();
  if (!EAR_HIDERS.has(avatar.hat)) profileEar(c, avatar.shape, avatar.ears, facing, base);
  if (mask) {
    const eared = avatar.ears !== "none" && (avatar.shape === "circle" || avatar.shape === "blob");
    paintMaskHold(c, mask, r, facing, "skin", holdAt(hold), 0.98, eared ? EAR_AT : NO_EAR);
  }
  if (style && hair) hairFront(c, style, hair);
  if (capped) c.restore();
  if (avatar.shape === "puppy" && !covered) floppyEars(c, r, facing, head);
  if (!fromBehind) drawDrawnFace(c, avatar, faceOf(avatar, head, faceDx, blink), mood);
  if (mask) paintMaskHold(c, mask, r, facing, "hair", holdAt(hold), style ? 1.05 : 0.98);
  headExtraOf(avatar)?.face?.(c, r, faceDx, facing);
}

const faceDxOf = (facing: LobbyFacing) => (facing === "left" ? -HEAD_R * 0.18 : facing === "right" ? HEAD_R * 0.18 : 0);

/** What sits over the face and a mask: glasses, the hat, headphones. */
function paintHeadTop(c: Ctx, f: Figure) {
  const { avatar, facing } = f;
  const r = HEAD_R;
  const side = facing === "left" ? -1 : 1;
  const faceDx = faceDxOf(facing);
  if (avatar.glasses !== "none" && facing !== "up") {
    c.save();
    c.translate(faceDx, r * 0.04);
    c.scale(GLASSES_SCALE, GLASSES_SCALE);
    c.translate(-faceDx, -r * 0.04);
    const temple = TEMPLES[avatar.glasses];
    if (faceDx !== 0 && temple) {
      // Side on, the near arm runs back over the ear.
      c.strokeStyle = temple;
      c.lineWidth = 1.3;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(-side * r * 0.46, -r * 0.09);
      c.lineTo(-side * r * 0.62, -r * 0.08);
      c.lineTo(-side * r * 0.7, r * 0.03);
      c.stroke();
      c.lineCap = "butt";
    }
    GLASSES[avatar.glasses](c, r, faceDx);
    c.restore();
  }
  wearing.cloth = avatar.outfit_color ?? avatar.color;
  wearing.square = avatar.shape === "blob";
  if (avatar.hat !== "none") HATS[avatar.hat](c, r, side, facing);
  headExtraOf(avatar)?.over?.(c, r, facing);
}

/**
 * One light from the upper left over skin, hair, mask, glasses and hat alike: a crescent of shade down the right
 * cheek and under the jaw.
 */
function headLight(c: Ctx, facing: LobbyFacing) {
  const r = HEAD_R;
  lightPass(
    c,
    HEAD_BOX.x,
    HEAD_BOX.y,
    HEAD_BOX.w,
    HEAD_BOX.h,
    -r * 0.2 + faceDxOf(facing) * 0.3,
    -r * 1.15,
    r * 1.36,
    r * 2.17,
  );
}

/** The few moving parts of hats and glasses, over the head sprite in the same head space. */
function drawLiveHead(ctx: Ctx, a: LobbyAvatar, facing: LobbyFacing) {
  const r = HEAD_R;
  const dx = facing === "left" ? -r * 0.18 : facing === "right" ? r * 0.18 : 0;
  ctx.save();
  ctx.scale(HEAD_SCALE, HEAD_SCALE);
  const screen = liveGlasses(a.glasses);
  if (screen) {
    ctx.save();
    ctx.translate(dx, r * 0.04);
    ctx.scale(GLASSES_SCALE, GLASSES_SCALE);
    ctx.translate(-dx, -r * 0.04);
    screen(ctx, r, facing, dx, motion);
    ctx.restore();
  }
  // Flames stand up from the crown, so any hat over it puts them out.
  if (!(a.hair === "flame" ? HAT_COVERS : HAIR_HIDERS).has(a.hat)) liveHair(a.hair)?.(ctx, r, facing, dx, motion);
  if (a.outfit === "raincoat" && a.hat === "none") raincoatHood(ctx, r, facing, dx, motion);
  liveHat(a.hat)?.(ctx, r, facing, dx, motion);
  ctx.restore();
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
  if (part === PART_TORSO) paintTorso(c, f, m, lit);
  else paintHead(c, f, blink, mood, lit, part);
}

const looks = new LookCache<FigureModel>();
const thumbLooks = new LookCache<FigureModel>();
const lookKeys = new WeakMap<LobbyAvatar, { key: string; photo: string | null; font: string }>();

/**
 * The cache key for everything a figure's sprites depend on: the whole look, the
 * photo and the font. Memoised per avatar object, so a frame builds no strings.
 */
export function lookKey(f: Pick<Figure, "avatar" | "photo" | "font">): string {
  const memo = lookKeys.get(f.avatar);
  if (memo && memo.photo === f.photo && memo.font === f.font) return memo.key;
  const key = `${JSON.stringify(f.avatar)}|${f.photo ?? ""}|${f.font}`;
  lookKeys.set(f.avatar, { key, photo: f.photo, font: f.font });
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
    const shut = isHead(part) && blink > 0.5;
    const slot = spriteSlot(part, f.facing, f.seated, shut, mood);
    let sprite = look.sprites.get(slot);
    if (sprite === undefined) {
      sprite = paintSprite(ctx, boxOf(part), look.scale, (c) => paintPart(c, part, f, m, shut ? 1 : 0, mood, true));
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

/** How far a full bow lowers the head, seen from behind. */
const BOW_DROP = 12;
function drawHead(
  ctx: Ctx,
  look: Parameters<typeof layer>[1],
  f: Figure,
  m: FigureModel,
  blink: number,
  mood: FigureMood | null,
  y: number,
) {
  const k = f.pose?.look ? f.pose.lookK : 0;
  const head = k >= 0.5 ? { ...f, facing: f.pose!.look! } : f;
  // Narrowest half way round, where the sprite changes.
  const narrow = k > 0 && k < 1 ? 1 - 0.3 * Math.sin(Math.PI * k) : 1;
  const dx = f.pose?.lookX ?? 0;
  const tilt = f.pose?.tilt ?? 0;
  ctx.translate(dx, y);
  if (tilt !== 0) ctx.rotate(tilt);
  if (narrow < 1) ctx.scale(narrow, 1);
  const mask = maskOf(f.avatar);
  if (mask) drawMaskedHead(ctx, look, head, m, blink, mood, mask);
  else layer(ctx, look, PART_HEAD, head, m, blink, mood, 0);
  if (
    liveHat(f.avatar.hat) ||
    liveGlasses(f.avatar.glasses) ||
    liveHair(f.avatar.hair) ||
    f.avatar.outfit === "raincoat"
  )
    drawLiveHead(ctx, f.avatar, head.facing);
  if (narrow < 1) ctx.scale(1 / narrow, 1);
  if (tilt !== 0) ctx.rotate(-tilt);
  ctx.translate(-dx, -y);
}

const moved: MaskMove = { dy: 0, sx: 1, sy: 1 };
/** A head with a mask on: the cloth moves with the jaw, or down to the chin, between the face and the glasses. */
function drawMaskedHead(
  ctx: Ctx,
  look: Parameters<typeof layer>[1],
  f: Figure,
  m: FigureModel,
  blink: number,
  mood: FigureMood | null,
  mask: WornMask,
) {
  const { facing, avatar } = f;
  const down = Math.max(f.maskDown ?? 0, f.pose?.maskDown ?? 0);
  const hold = Math.round(Math.min(1, down) * HOLD_STEPS);
  layer(ctx, look, hold === 0 ? PART_HEAD : PART_HEAD_LOOSE + hold - 1, f, m, blink, mood, 0);
  if (facing !== "up") {
    const jaw = jawOf(f.talk ?? 0, f.mood, motion.t, motion.seed, f.moodK);
    maskMove(jaw, down, motion.t, motion.seed, moved);
    ctx.save();
    const pivot = MASK_PIVOT * HEAD_R * HEAD_SCALE;
    ctx.translate(0, pivot + moved.dy * HEAD_R * HEAD_SCALE);
    ctx.scale(moved.sx, moved.sy);
    ctx.translate(0, -pivot);
    layer(ctx, look, PART_MASK, f, m, 0, null, 0);
    if (maskIsLive(mask)) {
      ctx.scale(HEAD_SCALE, HEAD_SCALE);
      liveMask(ctx, mask, HEAD_R, facing, motion, jaw);
    }
    ctx.restore();
  }
  if (avatar.glasses !== "none" || avatar.hat !== "none" || headExtraOf(avatar)?.over)
    layer(ctx, look, PART_HEAD_TOP, f, m, 0, null, 0);
}

const auraActs: AuraActs = { walk: 0, talk: 0, dir: 0 };
const toeOf = (facing: LobbyFacing): -1 | 0 | 1 => (facing === "left" ? -1 : facing === "right" ? 1 : 0);
/** Where in the stride the figure is: from the animation layer, or straight from the clock (as `walkStep`). */
const phaseOf = (pose: FigurePose | null, now: number, seed: number) => pose?.phase ?? Math.asin(walkStep(now, seed));

/** Clips to what is above `y` at the middle, sloping: a level on the screen, whatever the body's breath does. */
function cutBelow(ctx: Ctx, y: number, slope: number) {
  const { pivotY, scaleY } = bodyAnchors;
  const at = pivotY + (y - pivotY) / scaleY;
  const wide = 60;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-wide, -90);
  ctx.lineTo(wide, -90);
  ctx.lineTo(wide, at + slope * wide);
  ctx.lineTo(-wide, at - slope * wide);
  ctx.closePath();
  ctx.clip();
}

/** Draws the figure with its feet at the current origin. */
export function drawFigure(ctx: Ctx, input: Figure) {
  let f = input;
  const pose = f.pose ?? null;
  // A sit or stand in progress: on their feet with the knees bent, going down until the thighs are nearly
  // level, and only then the seated body, still a little above the seat. Head and feet never jump.
  let sitShift = 0;
  let bent = 0;
  if (pose && pose.sit > 0 && pose.sit < 1) {
    const seatedNow = pose.sit >= SIT_SWAP;
    if (seatedNow !== f.seated) f = { ...f, seated: seatedNow };
    if (seatedNow) sitShift = (pose.sit - 1) * SIT_DROP;
    else bent = pose.sit;
  } else if (pose && pose.sit >= 1 !== f.seated) {
    f = { ...f, seated: pose.sit >= 1 };
  }
  // A change of facing narrows the body and swaps the sprite at the narrowest moment.
  const turn = turnOf(f.seed ?? 0, f.facing, f.now, f.reducedMotion || (pose ? pose.sit >= 1 : f.seated));
  if (turn && turn.shown !== f.facing) f = { ...f, facing: turn.shown };
  const turnX = turn && turn.open < 1 ? turnScale(turn.open) : 1;
  const { avatar, seated, walking, now, reducedMotion, facing } = f;
  const seed = f.seed ?? 0;
  const t = reducedMotion ? 0 : now;
  // The stride: from the animation layer's gait (its phase never resets and it fades in and out),
  // else straight from the clock.
  const stride = seated || reducedMotion ? 0 : pose ? pose.stride : walking ? 1 : 0;
  const striding = stride > 0.001;
  const kick = !striding && !seated && !reducedMotion ? (pose?.kick ?? 0) : 0;
  const step = !striding ? kick : pose ? Math.sin(pose.phase) * stride : walkStep(now, seed);
  const bob = striding ? strideBob(step) : 0;
  const crouch = !seated && pose ? pose.crouch * (1 - bent) + bent * SIT_DROP : 0;
  const side = facing === "left" ? -1 : 1;

  // Sideways only when seen from the side; talking and walking are eased already.
  auraActs.walk = Math.min(1, stride);
  auraActs.talk = reducedMotion ? 0 : (f.talk ?? 0);
  auraActs.dir = facing === "left" ? -1 : facing === "right" ? 1 : 0;
  if (avatar.aura !== "none") drawAuraBack(ctx, avatar.aura, avatar.color, t, seed, auraActs);

  if (avatar.pet !== "none" && !f.lying && !f.petApart) {
    // The pet stays on the floor when they jump.
    const under = f.jump?.lift ?? 0;
    if (under !== 0) ctx.translate(0, under);
    drawCompanion(ctx, {
      pet: avatar.pet,
      side,
      t,
      now,
      seed,
      stride: reducedMotion || seated ? 0 : pose ? pose.stride : walking ? 1 : 0,
      seated,
      reducedMotion,
      coat: avatar.pet_coat,
      tint: avatar.pet_tint,
      extra: avatar.pet_extra,
      size: avatar.pet_size,
      name: avatar.pet_name,
      font: f.font,
    });
    if (under !== 0) ctx.translate(0, -under);
  }

  // Read before the body breathes, turns and squashes: a scale that moved with those crossed a step many
  // times a second, and each crossing painted everyone's sprites again.
  const scale = spriteScale(pixelScale(ctx));
  // Squash and stretch on the stride, a breath at rest, a lean into the walk: one transform about
  // the feet (or the seat), so every part below follows and the feet stay planted.
  ctx.save();
  if (turnX !== 1) ctx.scale(turnX, 1);
  ctx.lineJoin = "round";
  if (sitShift !== 0) ctx.translate(0, sitShift);
  bodyAnchors.lean = 0;
  bodyAnchors.scaleX = turnX;
  bodyAnchors.scaleY = 1;
  bodyAnchors.pivotY = seated ? SEATED_GROUND : FEET_Y;
  drawnHands.turnX = turnX;
  drawnHands.lean = 0;
  drawnHands.squash = 1;
  if (!reducedMotion) {
    // The stride's squash fades into the breath as the stride fades, so stopping never pops.
    const breath = breathOf(now, seed);
    const sy = striding ? lerp(breath, squashOf(step), Math.min(1, stride)) : breath;
    const lean = f.lean ?? 0;
    const pivot = seated ? SEATED_GROUND : FEET_Y;
    ctx.translate(0, pivot);
    if (lean !== 0) ctx.rotate(lean);
    drawnHands.lean = lean;
    drawnHands.squash = sy;
    ctx.scale(1 / Math.sqrt(sy), sy);
    ctx.translate(0, -pivot);
    bodyAnchors.lean = lean;
    bodyAnchors.scaleX = turnX / Math.sqrt(sy);
    bodyAnchors.scaleY = sy;
  }

  const pool = f.pool !== "thumb" ? looks : scale > ROOM_SCALE ? new LookCache<FigureModel>() : thumbLooks;
  // (A still sharper than the room's sprites is big and drawn once: its sprites are not kept.)
  const look = scale > 0 ? pool.get(lookKey(f), scale, null) : null;
  let m: FigureModel;
  if (look) m = look.model ??= modelOf(avatar);
  else m = modelOf(avatar);
  const mood = f.mood ?? null;
  // Blinking stays under reduced motion: it is small and keeps the room from looking frozen.
  const blink = pose?.shut ? 1 : blinkOf(now, seed);

  // The upper body rides the stride's bob and sinks with a crouch; the feet stay put.
  const dy = -bob + crouch;
  rig.toe = facing === "left" ? -1 : facing === "right" ? 1 : 0;
  rig.seated = seated;
  rig.back = facing === "up";
  rig.dy = seated ? 0 : dy;
  rig.bent = bent;
  rig.step = step;
  rig.pose = pose;
  rig.grip = seated ? null : (f.grip ?? null);
  const worn = wornOf(avatar.extra);
  rig.worn = worn;
  rig.clothes = overlaysOf(avatar);
  // Busy hands, and a sleeper's, have put it down.
  const busy =
    f.lying || f.mood === "sleep"
      ? 1
      : f.keepHeld
        ? 0
        : Math.max(pose ? pose.reach * heldShare(pose, worn, facing) : 0, rig.grip ? 1 : 0);
  rig.put = smoothstep((busy - 0.1) / 0.6);
  // Where the body is this frame, for the arms, what it carries and whatever is drawn onto it after.
  bodyAnchors.facing = facing;
  bodyAnchors.seated = seated;
  bodyAnchors.neckY = seated ? SEATED_Y : TORSO_Y + dy;
  bodyAnchors.hemY = seated ? SEATED_Y + SEATED_H : TORSO_Y + TORSO_H + dy;
  bodyAnchors.headY = headY(seated, bob) + crouch;
  solveArm(0);
  solveArm(1);
  drawnHands.skin = m.bare[0].base;
  motion.t = t;
  motion.seed = seed % 97;
  motion.stride = striding ? Math.min(1, stride) : 0;
  motion.phase = !striding ? 0 : pose ? pose.phase : walkPhase(now, seed);
  motion.trail = pose?.trail ?? 0;
  motion.cue = shoeClock.cue = f.cue ?? NO_CUE;
  motion.jump = shoeClock.jump = f.jump && !seated ? f.jump : REST;
  motion.cloth = m.leg[0]!.base;
  motion.coat = avatar.outfit_color ?? avatar.color;
  motion.h = seated ? SEATED_H : TORSO_H;
  motion.seated = seated;
  motion.headY = bodyAnchors.headY - bodyAnchors.neckY;
  shoeClock.t = t;
  shoeClock.seed = motion.seed;
  shoeClock.stride = motion.stride;
  // Behind a desk only the arms, the shoulders and the head show.
  const cut = pose?.cut;
  if (cut !== undefined) cutBelow(ctx, cut - sitShift, pose!.cutSlope ?? 0);
  wear(ctx, UNDER);
  if (!seated) drawLegs(ctx, look, m, facing, step, pose, crouch);
  // The head trails the body a little on each step (cos 2θ from the stride's sin θ, no trig),
  // scaled by the stride so it settles as the walk fades.
  const lag = striding ? (2 * step * step - 1) * 0.5 * Math.min(1, stride) : 0;
  const headAt = headY(seated, bob) + lag + crouch + (pose ? pose.bow * BOW_DROP + (pose.lookY ?? 0) : 0);
  // Bowed away from us, the head is beyond the shoulders.
  const bowed = pose !== null && pose.bow > 0.02;
  if (bowed) drawHead(ctx, look, f, m, blink, mood, headAt);
  drawArmsPass(ctx, m, "before");
  wear(ctx, BEHIND);
  // A skirt follows the hips a beat late: the cloth leans about the shoulders, most at its hem.
  const sway =
    striding && (SKIRT_DROP[m.pants] !== undefined || GOWN_DROP[avatar.outfit] !== undefined)
      ? (toeOf(facing) === 0 ? Math.sin(phaseOf(pose, now, seed) - 0.7) * 0.05 : -toeOf(facing) * 0.045) * stride
      : 0;
  if (sway !== 0) ctx.transform(1, 0, sway, 1, -sway * TORSO_Y, 0);
  layer(ctx, look, PART_TORSO, f, m, 0, null, dy);
  if (sway !== 0) ctx.transform(1, 0, -sway, 1, sway * TORSO_Y, 0);
  wear(ctx, CHEST);
  if (cut !== undefined) ctx.restore();
  drawArmsPass(ctx, m, "after");
  wear(ctx, TOP);
  if (!bowed) drawHead(ctx, look, f, m, blink, mood, headAt);
  wear(ctx, OVER);
  // Hands raised in a gesture, and what is held up in front, go over the head and its hair.
  drawArmsPass(ctx, m, "late");
  rig.pose = null;
  rig.worn = null;
  rig.grip = null;
  ctx.restore();
  if (avatar.aura !== "none") drawAuraFront(ctx, avatar.aura, avatar.color, t, seed, auraActs);
}

/** The stride a pose (or the clock) gives at `now`, for callers placing things on the body (name ring, shadow). */
export function strideOf(pose: FigurePose | null | undefined, walking: boolean, now: number, seed: number): number {
  if (pose) return pose.stride > 0.001 ? Math.sin(pose.phase) * pose.stride : 0;
  return walking ? walkStep(now, seed) : 0;
}
