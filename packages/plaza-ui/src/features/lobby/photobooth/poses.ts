import { PHOTO_EXPRESSIONS, PHOTO_POSES, type PhotoExpression, type PhotoPose } from "@plaza/contracts";
import { restPose, type FigureMood, type FigurePose, type GestureKind } from "../figure-draw";

/**
 * The photo studio's poses and expressions as data. A pose is a set of hand targets (figure space,
 * feet at the origin, `l*` the hand on the screen's left from the front), an optional arm gesture,
 * a sit, and a few whole-body numbers (lean, jump). `figurePoseOf` turns one into the
 * `FigurePose` the room's own `drawFigure` takes, so a posed figure is drawn by the same code as
 * everyone in the lobby; nothing in the figure renderer was changed for this.
 *
 * Figure geometry (radius 18): shoulders at y -3.1, x ±8.6; resting hands at (±11.3, 4.7); head
 * centre at y -16.2. Arms reach about 12 units from the shoulder.
 */

type Hands = { lx: number; ly: number; rx: number; ry: number };
const REST_L = { lx: -11.3, ly: 4.7 };
const REST_R = { rx: 11.3, ry: 4.7 };

export type PoseDef = {
  name: string;
  emoji: string;
  /** Hand targets; omitted: the arms rest. */
  hands?: Hands;
  /** An arm gesture the figure renderer already knows (a wave, a salute). Drawn instead of `hands`. */
  gesture?: GestureKind;
  /** 1: sitting cross-legged on the floor. */
  sit?: boolean;
  /** Radians of lean (positive to the figure's right, the screen's right). */
  lean?: number;
  /** The figure jumps: this many units at the top of the hop. */
  jump?: number;
  /** Leans onto the neighbour on `towards` and rests a hand on their shoulder. */
  neighbour?: boolean;
  /** A small drawn extra on the chest (heart hands). */
  heart?: boolean;
  /** Squat this much with the knees bent, when not standing tall (the front row's stance). */
  crouch?: number;
};

export const POSES: Readonly<Record<PhotoPose, PoseDef>> = {
  stand: { name: "Relaxed", emoji: "🙂" },
  peace: { name: "Peace sign", emoji: "✌️", hands: { ...REST_L, rx: 12.5, ry: -17.5 } },
  wave: { name: "Wave", emoji: "👋", gesture: "wave" },
  crossed: { name: "Arms crossed", emoji: "🙅", hands: { lx: 5.5, ly: -2.2, rx: -5.5, ry: -2.2 } },
  hips: { name: "Hands on hips", emoji: "🦸", hands: { lx: -10, ly: 0.2, rx: 10, ry: 0.2 } },
  thumbs: { name: "Thumbs up", emoji: "👍", hands: { ...REST_L, rx: 12.4, ry: -8.5 } },
  heart: { name: "Heart hands", emoji: "🫶", hands: { lx: -2.4, ly: -6.5, rx: 2.4, ry: -6.5 }, heart: true },
  shy: { name: "Shy", emoji: "🥺", hands: { lx: -2.8, ly: 2.2, rx: 2.8, ry: 2.2 }, lean: -0.05 },
  cheer: { name: "Cheer", emoji: "🙌", hands: { lx: -11.5, ly: -14.5, rx: 11.5, ry: -14.5 } },
  point: { name: "Point", emoji: "👉", hands: { lx: -10, ly: 0.2, rx: 14, ry: -8 } },
  dab: { name: "Dab", emoji: "😤", hands: { lx: -3.6, ly: -14, rx: 13, ry: -12 }, lean: 0.1 },
  salute: { name: "Salute", emoji: "🫡", gesture: "salute" },
  sit: { name: "Sit cross-legged", emoji: "🧘", sit: true, hands: { lx: -8.5, ly: 5, rx: 8.5, ry: 5 } },
  lean: { name: "Lean on a shoulder", emoji: "🤝", neighbour: true, lean: 0.17 },
  jump: { name: "Jump", emoji: "🤸", jump: 13, hands: { lx: -11.5, ly: -14, rx: 11.5, ry: -14 } },
};

export type ExpressionDef = {
  name: string;
  emoji: string;
  /** The face the figure draws (drawn faces only). */
  mood: FigureMood | null;
  /** Something drawn over the face: sunglasses, a winking eye, a tongue. */
  overlay: "wink" | "shades" | "tongue" | null;
};

export const EXPRESSIONS: Readonly<Record<PhotoExpression, ExpressionDef>> = {
  smile: { name: "Smile", emoji: "🙂", mood: "happy", overlay: null },
  grin: { name: "Big grin", emoji: "😁", mood: "laugh", overlay: null },
  wink: { name: "Wink", emoji: "😉", mood: "happy", overlay: "wink" },
  surprise: { name: "Surprised", emoji: "😮", mood: "surprised", overlay: null },
  cool: { name: "Cool", emoji: "😎", mood: "happy", overlay: "shades" },
  silly: { name: "Silly", emoji: "🤪", mood: "laugh", overlay: "tongue" },
};

/** Standing figures in the front row drop into this squat unless the pose already sits or jumps. */
export const FRONT_ROW_CROUCH = 4.4;

export type PosedFigure = {
  pose: FigurePose;
  seated: boolean;
  /** Whole-figure lean, radians. */
  lean: number;
  /** How far the figure is off the floor, units (a jump). */
  lift: number;
  heart: boolean;
  mood: FigureMood | null;
  overlay: ExpressionDef["overlay"];
};

/**
 * The figure's pose for a photo. `row` 1 crouches (front row), `towards` is the side of the
 * neighbour a leaning figure rests on (-1 left, 1 right), `now` drives the jump's hop only.
 */
export function figurePoseOf(
  pose: PhotoPose,
  expression: PhotoExpression,
  row: 0 | 1,
  towards: -1 | 1,
  now: number,
  reducedMotion = false,
): PosedFigure {
  const def = POSES[pose];
  const out = restPose();
  let hands: Hands | null = def.hands ? { ...def.hands } : null;
  if (def.neighbour) {
    // The hand on the neighbour's side reaches out and down onto their shoulder.
    const reach = { x: towards * 14.5, y: -3.5 };
    hands = {
      lx: towards < 0 ? reach.x : REST_L.lx,
      ly: towards < 0 ? reach.y : REST_L.ly,
      rx: towards > 0 ? reach.x : REST_R.rx,
      ry: towards > 0 ? reach.y : REST_R.ry,
    };
  }
  if (def.gesture) {
    out.gesture = def.gesture;
    out.gestureK = 1;
    out.gestureMs = 400;
  } else if (hands) {
    out.reach = 1;
    out.lx = hands.lx;
    out.ly = hands.ly;
    out.rx = hands.rx;
    out.ry = hands.ry;
  }
  const seated = def.sit === true;
  out.sit = seated ? 1 : 0;
  const crouches = row === 1 && !seated && def.jump === undefined;
  out.crouch = crouches ? (def.crouch ?? FRONT_ROW_CROUCH) : 0;
  const hop = def.jump && !reducedMotion ? Math.abs(Math.sin(now / 380)) : def.jump ? 0.6 : 0;
  const lean = def.neighbour ? Math.abs(def.lean ?? 0) * towards : (def.lean ?? 0);
  const look = EXPRESSIONS[expression];
  return {
    pose: out,
    seated,
    lean,
    lift: (def.jump ?? 0) * hop,
    heart: def.heart === true,
    mood: look.mood,
    overlay: look.overlay,
  };
}

/** Every pose and expression id has a definition, and nothing else does. Checked by the tests. */
export const poseIds = (): readonly PhotoPose[] => PHOTO_POSES;
export const expressionIds = (): readonly PhotoExpression[] => PHOTO_EXPRESSIONS;
