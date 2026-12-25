import type { LobbyFacing } from "@plaza/contracts";
import { onCanvasReset } from "./canvas-reset";
import { drawSprite, lightPass, paintSprite, pixelScale, spriteScale, type Box, type Sprite } from "./figure-kit";

/**
 * The things a figure carries and wears on its body (bags, capes, wings, a cup in the hand), hung
 * on the body's own anchors instead of being painted into the torso. `figure-draw.ts` works out
 * where the body is this frame (`Body`): the neck, both hands after the arms are solved, the head.
 * Each item is a list of pieces, and a piece says which anchor it hangs from, on which layer it goes
 * for each side of the body, and how much it swings. So a bag follows the hand that carries it, a
 * backpack is behind the torso from the front, on the back's side in profile and over the coat from
 * behind, and nothing has an offset of its own per facing.
 *
 * Coordinates: a piece draws round its anchor. Seen side on it is written facing right (+x is
 * forward) and mirrored for the left, so front and back never swap by mistake. `near` and `far` say
 * whether the item's own side of the body (people are right-handed: a held thing is in the right
 * hand) is toward the viewer.
 *
 * Still pieces are painted once per facing and scale into a small sprite with the figure's cel light;
 * a frame is one `drawImage` each. `live` pieces (a cape, a tail, a balloon's string) are a few
 * strokes. All motion is from the stride's phase and the clock, so every screen shows the same swing.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** The side of an item that shows. */
export type View = "front" | "near" | "far" | "back";

/** Where a piece goes among the body's own parts, back to front. */
export const UNDER = 0; // behind the legs
export const BEHIND = 1; // behind the torso, over the legs and the far arm
export const CHEST = 2; // on the torso, under the arms
export const TOP = 3; // over the torso and arms, under the head
export const OVER = 4; // over the head
export type WornLayer = 0 | 1 | 2 | 3 | 4;
/** A layer per view, front, near, far, back; null is not shown. */
export type Layers = readonly [WornLayer | null, WornLayer | null, WornLayer | null, WornLayer | null];
const VIEW_AT: Record<View, 0 | 1 | 2 | 3> = { front: 0, near: 1, far: 2, back: 3 };

/** What a live piece (and the swing) reads: the body's motion this frame. */
export type Motion = {
  /** The clock in ms, 0 under reduced motion. */
  t: number;
  seed: number;
  /** Walking strength 0..1 and the stride's phase, as in `FigurePose`. */
  stride: number;
  phase: number;
  /** Torso height, standing or seated. */
  h: number;
  seated: boolean;
  /** The head's centre, from the torso's top. */
  headY: number;
  /** What hangs lags behind a start, a stop or a turn by this much, radians. */
  trail?: number;
};

type Hang = "torso" | "hand" | "off" | "head";
type PieceBase = {
  at: Hang;
  /** Layers for the torso and head anchors; hand pieces go with their arm. */
  layer?: Layers;
  /** Swings about its pivot like something hanging: 1 is a bag, less for stiff things. */
  swing?: number;
  /** Where it swings about, from the anchor (side on: +x forward). */
  pivot?: readonly [number, number];
  /** A hand piece that covers the hand instead of sitting in its grip (a shield strapped to the arm). */
  over?: boolean;
  /** Bounces a beat after the body, in units (a loaded backpack). */
  bounce?: number;
};
export type StillPiece = PieceBase & {
  box: Box;
  paint: (c: Ctx, view: View) => void;
  /** No cel light (glass, glow). */
  flat?: boolean;
};
export type LivePiece = PieceBase & { live: (c: Ctx, view: View, m: Motion) => void };
export type Piece = StillPiece | LivePiece;

/**
 * How the arm carries it: `hang` straight down with the thing below the hand, `hold` with the
 * forearm up in front, `hug` against the chest.
 */
export type Grip = "hang" | "hold" | "hug";
export type Worn = {
  /** The right hand's grip, or none. */
  grip?: Grip;
  /** The left hand's grip (a shield, the second controller). */
  off?: Grip;
  /** On the left side of the body: `near` and `far` swap. */
  left?: boolean;
  pieces: readonly Piece[];
};

// ---------------------------------------------------------------------------------------------
// The body's anchors

export type HandAnchor = {
  /** The hand's centre, figure space (feet at the origin, before the squash and the lean). */
  x: number;
  y: number;
  /** The forearm's direction, radians: 0 points right, PI/2 straight down. */
  angle: number;
  /** Drawn behind the torso (the far hand side on, a forearm in front of the chest from behind). */
  behind: boolean;
  /** False while the chair hides it. */
  shown: boolean;
};
export type BodyAnchors = {
  facing: LobbyFacing;
  seated: boolean;
  /**
   * By hand slot: 0 is the hand on the screen's left (the far one side on), 1 the other. Use
   * `handSlot` for a person's own right or left hand.
   */
  hands: readonly [HandAnchor, HandAnchor];
  /** The top of the torso (the neck), the hem, and the head's centre. All on x = 0. */
  neckY: number;
  hemY: number;
  headY: number;
  /** The figure's own transform about its feet this frame, to place things drawn after it. */
  lean: number;
  scaleX: number;
  scaleY: number;
  pivotY: number;
};

const anchor = (): HandAnchor => ({ x: 0, y: 0, angle: Math.PI / 2, behind: false, shown: true });

/**
 * Where the body of the last figure drawn is, for whatever is drawn onto it right after (an
 * inventory item in the hand). Reused every frame: read it before the next `drawFigure`.
 */
export const bodyAnchors: { -readonly [K in keyof BodyAnchors]: BodyAnchors[K] } = {
  facing: "down",
  seated: false,
  hands: [anchor(), anchor()],
  neckY: 0,
  hemY: 0,
  headY: 0,
  lean: 0,
  scaleX: 1,
  scaleY: 1,
  pivotY: 0,
};

/**
 * Which hand slot is this person's own right (or left) hand: their right hand is on the screen's
 * left from the front, on the right from behind, the near one facing right and the far one facing left.
 */
export function handSlot(facing: LobbyFacing, hand: "right" | "left"): 0 | 1 {
  const right = facing === "right" || facing === "up" ? 1 : 0;
  return hand === "right" ? right : right === 1 ? 0 : 1;
}

/** `slot`'s hand with the squash and lean applied: exactly where it is on the drawn figure. Writes into `out`. */
export function handOnScreen(slot: 0 | 1, out: { x: number; y: number }): { x: number; y: number } {
  const a = bodyAnchors;
  const hand = a.hands[slot];
  const x = hand.x * a.scaleX;
  const y = (hand.y - a.pivotY) * a.scaleY;
  const c = Math.cos(a.lean);
  const s = Math.sin(a.lean);
  out.x = x * c - y * s;
  out.y = x * s + y * c + a.pivotY;
  return out;
}

/** The view of an item on this side of the body. */
export function viewOf(facing: LobbyFacing, left: boolean): View {
  if (facing === "down") return "front";
  if (facing === "up") return "back";
  return (facing === "right") === left ? "far" : "near";
}

// ---------------------------------------------------------------------------------------------
// Swing

/** The most a hanging thing swings, radians. */
export const SWING_MAX = 0.42;

/**
 * How far a hanging thing is off the vertical, radians, clockwise on the screen in the piece's own
 * (facing right) space, so its lower end trails behind. It lags the stride by most of a quarter turn
 * and drags a little behind a walking body; standing, it barely stirs.
 */
export function swingOf(m: Motion, view: View, hand: boolean, slotDir: number): number {
  const idle = m.t === 0 ? 0 : Math.sin(m.t / 1100 + m.seed) * 0.018;
  const trail = m.trail ?? 0;
  if (m.stride <= 0.001) return Math.max(-SWING_MAX, Math.min(SWING_MAX, idle + trail));
  const side = view === "near" || view === "far";
  const lag = m.phase - 0.75;
  let a: number;
  if (side) a = (hand ? -slotDir * Math.cos(m.phase - 0.35) * 0.24 : Math.sin(lag * 2) * 0.07) + (hand ? 0.12 : 0.16);
  else a = Math.sin(lag) * (hand ? 0.13 : 0.1);
  return Math.max(-SWING_MAX, Math.min(SWING_MAX, a * Math.min(1, m.stride) + idle + trail));
}

/** The late bounce of something strapped on: up a beat after the body, never through it. */
export function bounceOf(m: Motion): number {
  if (m.stride <= 0.001) return 0;
  return (Math.abs(Math.sin(m.phase)) - Math.abs(Math.sin(m.phase - 0.6))) * Math.min(1, m.stride);
}

// ---------------------------------------------------------------------------------------------
// Drawing

type Cached = Map<number, Sprite | null>;
const sprites = new WeakMap<StillPiece, Cached>();
let generation = 0;
/** Room, preview and thumbnails ask for a few scales at once; past this a piece starts over. */
const MAX_CACHED = 24;
onCanvasReset(() => {
  generation++;
});

const FACING_AT: Record<LobbyFacing, number> = { down: 0, up: 1, left: 2, right: 3 };

function spriteFor(ctx: Ctx, p: StillPiece, view: View, facing: LobbyFacing, scale: number): Sprite | null {
  let cache = sprites.get(p);
  if (!cache) sprites.set(p, (cache = new Map()));
  const key = (generation * 16 + scale * 2) * 16 + VIEW_AT[view] * 4 + FACING_AT[facing];
  let sprite = cache.get(key);
  if (sprite === undefined) {
    if (cache.size >= MAX_CACHED) cache.clear();
    sprite = paintSprite(ctx, p.box, scale, (c) => {
      p.paint(c, view);
      if (p.flat) return;
      // The figure's one light, upper left on the screen: mirrored in the sprite of a left-facing piece.
      const { x, y, w, h } = p.box;
      const lx = facing === "left" ? x + w * 0.62 : x + w * 0.38;
      lightPass(c, x, y, w, h, lx, y + h * 0.32, w * 0.56, h * 0.62);
    });
    cache.set(key, sprite);
  }
  return sprite;
}

/** Draws one piece round its anchor (the origin is already there, mirrored when facing left). */
function drawPiece(ctx: Ctx, p: Piece, view: View, facing: LobbyFacing, m: Motion, slotDir: number) {
  const swing = p.swing ? swingOf(m, view, p.at === "hand" || p.at === "off", slotDir) * p.swing : 0;
  const drop = p.bounce ? bounceOf(m) * p.bounce : 0;
  const moved = swing !== 0 || drop !== 0;
  if (moved) {
    ctx.save();
    const px = p.pivot?.[0] ?? 0;
    const py = p.pivot?.[1] ?? 0;
    ctx.translate(px, py + drop);
    if (swing !== 0) ctx.rotate(swing);
    ctx.translate(-px, -py);
  }
  if ("live" in p) p.live(ctx, view, m);
  else {
    const scale = spriteScale(pixelScale(ctx));
    const sprite = scale > 0 ? spriteFor(ctx, p, view, facing, scale) : null;
    if (sprite) drawSprite(ctx, sprite);
    else p.paint(ctx, view);
  }
  if (moved) ctx.restore();
}

/** Every torso and head piece of `worn` on `layer`. The context is in figure space, body offset not applied. */
export function drawWornLayer(ctx: Ctx, worn: Worn, layer: WornLayer, m: Motion) {
  const a = bodyAnchors;
  const view = viewOf(a.facing, worn.left === true);
  const at = VIEW_AT[view];
  for (const p of worn.pieces) {
    if ((p.at !== "torso" && p.at !== "head") || p.layer?.[at] !== layer) continue;
    ctx.save();
    ctx.translate(0, p.at === "head" ? a.headY : a.neckY);
    if (a.facing === "left") ctx.scale(-1, 1);
    drawPiece(ctx, p, view, a.facing, m, 1);
    ctx.restore();
  }
}

/**
 * What the hand in `slot` holds, `put` 0 held .. 1 put away (the hands are busy with something else).
 * `over` draws the pieces that cover the hand, else those inside its grip.
 */
export function drawWornHand(ctx: Ctx, worn: Worn, slot: 0 | 1, m: Motion, put: number, over: boolean) {
  if (put >= 1) return;
  const a = bodyAnchors;
  const right = handSlot(a.facing, "right") === slot;
  const view = viewOf(a.facing, !right);
  const hand = a.hands[slot];
  if (!hand.shown) return;
  for (const p of worn.pieces) {
    if (p.at !== (right ? "hand" : "off")) continue;
    // From the inside (its far side, or from behind) even a shield is behind the hand.
    if ((p.over === true && (view === "front" || view === "near")) !== over) continue;
    ctx.save();
    ctx.translate(hand.x, hand.y);
    if (a.facing === "left") ctx.scale(-1, 1);
    // From the front each hand's piece is written for the right hand; the left one mirrors it.
    if ((a.facing === "down" && slot === 1) || (a.facing === "up" && slot === 0)) ctx.scale(-1, 1);
    if (put > 0) ctx.scale(1 - put, 1 - put);
    drawPiece(ctx, p, view, a.facing, m, slot === 0 ? -1 : 1);
    ctx.restore();
  }
}

/** True when the hand in `slot` holds something, and how. */
export function gripOf(worn: Worn | null, facing: LobbyFacing, slot: 0 | 1): Grip | null {
  if (!worn) return null;
  return (handSlot(facing, "right") === slot ? worn.grip : worn.off) ?? null;
}

/** A flap's phase: slow at rest, quick while walking. For wings. */
export const flapOf = (m: Motion, restMs = 900, walkRate = 2): number =>
  m.t === 0
    ? 0
    : lerpAngle(Math.sin((m.t / restMs) * TAU + m.seed), Math.sin(m.phase * walkRate), Math.min(1, m.stride));
const lerpAngle = (a: number, b: number, k: number) => a + (b - a) * k;
