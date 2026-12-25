import type { LobbyPet } from "@plaza/contracts";
import { onCanvasReset } from "./canvas-reset";
import { drawSprite, paintSprite, spriteScale, type Sprite } from "./figure-kit";
import type { Coat } from "./figure-pets-coats";
import { HEADS } from "./figure-pets-head-table";
import {
  atHead,
  drawHead,
  eyesAt,
  headSeen,
  headSide,
  paintStillHead,
  snapHead,
  turnHead,
  type Head,
} from "./figure-pets-heads";
import {
  arc3,
  celShade,
  cheekOn,
  eye,
  facesUs,
  hull,
  INK,
  lighten,
  lite,
  mount,
  mouth,
  on,
  oval,
  poly,
  ratio,
  seen,
  setBack,
  setEyes,
  setMount,
  shade,
  SIDES,
  stroke,
  TAU,
  turnFace,
  vol,
  type Mount,
  type PetArt,
  type PetPose,
} from "./figure-pets-kit";
import { clawOf, coatMarks, fleece, legOf, ribbon, ribX, ribY, soft, trunk, type Foot } from "./figure-pets-shapes";
import { beating, feathered, onFlank, perchedWing, skinned, veined, type Skin, type Wing } from "./figure-pets-wings";
import { FLOOR } from "./pets-motion";
import { clamp, clamp01, lerp } from "./procedural";

/**
 * How each companion is drawn, pointing right with its feet on y = 0, in the figure's cel look: flat bright
 * colour, chunky rounded volumes, one hard shade step to the lower right. All motion comes in as a
 * `PetPose` (`figure-pets.ts`): numbers that blend, so nothing here pops from one state to another.
 *
 * Four-legged pets share one rig (`quad`): a hip and a shoulder that move with sitting, stretching and
 * napping, a body hung between them, legs that bend to where the feet are planted, and a head carried
 * on the shoulder. A species is a row of proportions plus its own marks. Everything else (birds,
 * blobs, machines) has a drawer of its own. Each returns its `Mount`: where the head, neck, eyes and
 * back ended up, for what the pet wears.
 *
 * Turning is real, not a flip: `f` is how much of its side we see and `e` whether it points at us or
 * away. Lengths along the body shorten with `f`, and the features of a face slide round the head
 * (`turnFace`, `on`, `out`), so at `f` 0 everything is the same left and right and the caller can
 * mirror it there unseen. Side on (`f` 1, `e` 0, `head` 0) all of that changes nothing.
 */

type Ctx = CanvasRenderingContext2D;
type Species = Exclude<LobbyPet, "none">;

export * from "./figure-pets-kit";

// ---------------------------------------------------------------------------------------------
// The four-legged rig

type Ear = "cup" | "leaf" | "fold" | "point" | "tall" | "bat" | "round" | "tiny" | "flop" | "long" | "side" | "none";
type Tail =
  | "long"
  | "pig"
  | "spiral"
  | "curl"
  | "whip"
  | "wag"
  | "bush"
  | "ring"
  | "puff"
  | "stub"
  | "rudder"
  | "lizard"
  | "fin"
  | "none";
export type Quad = {
  /** Hip to shoulder, the two body radii, leg length and width. */
  len: number;
  rh: number;
  rs: number;
  leg: number;
  lw: number;
  /** The head: its radius, and where it sits from the shoulder. */
  hr: number;
  hx: number;
  hy: number;
  ear: Ear;
  tail: Tail | TailShape;
  /** For joy it stands up on its hind legs. */
  rears?: boolean;
  /** Bounds along instead of trotting. */
  hops?: boolean;
  /** Swims off the floor when it goes, its legs trailing. */
  swims?: boolean;
  /** Has wings: it takes off once it is quick, galloping on the air. */
  flies?: boolean;
  /** How much higher the shoulder stands than the leg makes it: long arms. */
  high?: number;
  /** Bounces with all four feet together flat out, or never leaves the floor at all. */
  pronks?: boolean;
  plods?: boolean;
  /** How high a bound goes (a glider's goes far). */
  leap?: number;
  /** Has hands: it scratches its side with one, sitting up. */
  hands?: boolean;
  /** Flops over on its side to lie down. */
  flops?: boolean;
  /** Sways to and fro as it creeps, a leaf in the wind. */
  rocks?: boolean;
  /** How high the shoulder rides sitting, in the usual height: under 1 it settles low instead of sitting up. */
  chest?: number;
  /** Its head, part by part (`figure-pets-head-table.ts`), or one painted whole: see `OwnHead`. */
  face?: Head;
  head?: OwnHead;
  /** Which colour the paws and the lower legs take. */
  paw?: keyof Coat;
  legs?: keyof Coat;
  /** The colour of its legs goes only to the elbow and the hock, as a fox's does. */
  socks?: boolean;
  /** What it stands on (paws), how far its belly is drawn up (a little), what its coat is (fur). */
  foot?: Foot;
  tuck?: number;
  skin?: "fur" | "scales" | "bare";
  darkEars?: boolean;
  /** How big its ears are for its head, 1 the usual. */
  earSize?: number;
  /** A neck between shoulder and head: its half width at either end. */
  neck?: readonly [number, number];
  /** Its marks are what it is known by: they stay when it is small. */
  marked?: boolean;
  /** A fleece: how far its locks stand off the body, and how many. */
  wool?: readonly [deep: number, locks: number];
  /** Sitting, it stands up on its hind legs instead to look out, its shoulder this much higher. */
  sentry?: number;
  /** Marks on the body, clipped to it: hip and shoulder are given. */
  hide?: (c: Ctx, co: Coat, hx: number, hy: number, sx: number, sy: number, f: number) => void;
  /** Over everything: horns, spines, wings, a fringe. */
  over?: (c: Ctx, p: PetPose, co: Coat, m: Mount) => void;
  /** Just before the head, over the neck: a mane, a ruff (`J` says where all is). */
  nape?: (c: Ctx, p: PetPose, co: Coat) => void;
  under?: (c: Ctx, p: PetPose, co: Coat, hx: number, hy: number, sx: number, sy: number) => void;
};

/**
 * A head parts cannot make. `skull` is the part that never changes, kept as a sprite; `face`
 * is what moves, drawn over it. `front` and `jaw` are how far it reaches ahead and below, so it stays
 * off the floor.
 */
type OwnHead = {
  skull: (c: Ctx, co: Coat) => void;
  face: (c: Ctx, p: PetPose, co: Coat) => void;
  /** The whole head seen from the front, or (`away`) from behind. */
  round: (c: Ctx, p: PetPose, co: Coat, away: boolean) => void;
  front: number;
  jaw: number;
};

/** One leg from the body to the foot, bending `bend` (+x forward), and its paw. */

/** The tail's rest line: how it lifts off the rump (from straight back, up positive) and curls on, and its beat, ms. */
export type TailShape = {
  len: number;
  up: number;
  on: number;
  w0: number;
  w1: number;
  beat: number;
  /** Closes in a smooth round end, not a brush. */
  round?: boolean;
  /** Thickest past its middle; its colour if not the coat's; banded; a last part of another colour. */
  plump?: boolean;
  tone?: keyof Coat;
  rings?: boolean;
  tip?: keyof Coat;
};
const TAILS: Partial<Record<Tail, TailShape>> = {
  long: { len: 14, up: 0.55, on: 1.25, w0: 1.6, w1: 1.1, beat: 700 },
  pig: { len: 4.6, up: 0.9, on: 3.4, w0: 1.3, w1: 0.8, beat: 240 },
  spiral: { len: 11, up: -0.1, on: 3.1, w0: 2.6, w1: 0.9, beat: 1400 },
  curl: { len: 10, up: 0.7, on: 1.15, w0: 1.9, w1: 1.5, beat: 640 },
  whip: { len: 8, up: 0.2, on: 0.7, w0: 1.7, w1: 0.9, beat: 760 },
  wag: { len: 6.4, up: 0.95, on: 0.5, w0: 2.3, w1: 1.5, beat: 82 },
  bush: { len: 9.4, up: 0.15, on: 0.75, w0: 2, w1: 5, beat: 760 },
  ring: { len: 9.8, up: 0.3, on: 0.8, w0: 2.8, w1: 4.2, beat: 760 },
  rudder: { len: 9, up: -0.25, on: 0.25, w0: 3.4, w1: 1.4, beat: 760 },
  lizard: { len: 13, up: -0.2, on: 0.25, w0: 4.2, w1: 1.1, beat: 760 },
  fin: { len: 6.6, up: 0.15, on: 0.3, w0: 3.4, w1: 4, beat: 760 },
};
const BEADS = 11;

let shapeNow: TailShape = TAILS.long!;
let plumpNow = false;
/** Half a tail's width along it: a plump one fills past the middle and comes to a brush, a bare one tapers. */
function tailWide(k: number): number {
  const { w0, w1 } = shapeNow;
  if (shapeNow.round) {
    const wide = lerp(w0, w1, plumpNow ? Math.sin(Math.min(0.5, k * 0.85) * Math.PI) : k);
    return wide * 0.5 * (k > 0.66 ? 1 - ((k - 0.66) / 0.34) ** 2 * (plumpNow ? 0.26 : 0.4) : 1);
  }
  if (!plumpNow) return lerp(w0, w1, k) * 0.5;
  const fat = Math.sin(Math.min(1, k * 1.15) * Math.PI * 0.8);
  return lerp(w0, w1, fat) * 0.5 * (k > 0.8 ? 1 - ((k - 0.8) / 0.2) ** 1.6 * 0.72 : 1);
}

/** The tail from the rump, live: each point swings a beat after the one before it. */
function tail(c: Ctx, kind: Tail | TailShape, p: PetPose, co: Coat, x: number, y: number, rh: number) {
  if (kind === "none") return;
  if (kind === "puff" || kind === "stub") {
    const s = kind === "puff" ? 2 : 1.5;
    const fast = kind === "stub" ? 0.2 + p.wag * 0.6 : 0.12;
    const w = p.t ? Math.sin(p.t / 95) * fast * (1 - p.nap) : 0;
    vol(
      c,
      x - rh * 0.8 * p.f + w * (1 - p.f) * 1.6,
      y - rh * 0.2 + w * p.f - p.bounce * 0.4 - Math.max(0, p.e) * 1.4 + Math.max(0, -p.e) * 0.8,
      s,
      s * 0.92,
      kind === "puff" ? co.belly : co.body,
    );
    return;
  }
  const sh = typeof kind === "string" ? TAILS[kind]! : kind;
  const awake = 1 - p.nap;
  const pull = clamp01(p.drag);
  // Wagging from side to side is a swing toward us and away: side on it shows as a lift, from behind in full.
  const strong = (kind === "wag" ? 0.1 + p.wag * 0.55 : 0.14 + p.wag * 0.12) * (0.15 + awake * 0.85);
  // Trailing out on the move, dropped round the body asleep.
  const up =
    lerp(sh.up, kind === "wag" ? 0.8 : 0.05, pull * 0.7) * awake -
    p.nap * 0.35 +
    p.pat * 0.5 +
    p.tip * 0.25 +
    (p.walk > 0 ? Math.sin(p.phase - 1.2) * 0.12 * p.walk * (1 + p.run) : 0);
  const curl = lerp(sh.on, sh.on * 0.35, pull) * (1 - p.nap * 1.4);
  const seg = sh.len / BEADS;
  const plump = sh.plump ?? (kind === "bush" || kind === "ring");
  const a0 = Math.PI + up + p.stretch * 0.7 + p.sit * (kind === "curl" || kind === "whip" ? -0.35 : -0.1);
  // Swimming, the whole of it drives.
  const swim = p.air * (kind === "fin" ? 1 : 0);
  let qx = x - rh * 0.62 * p.f;
  let qy = y - rh * 0.1;
  const beat = kind === "wag" ? lerp(130, 74, p.wag) : sh.beat;
  for (let i = 0; i <= BEADS; i++) {
    ribX[i] = qx;
    ribY[i] = qy;
    const k = i / BEADS;
    const wave = p.t === 0 ? 0 : Math.sin(p.t / beat - k * 3.4) * strong * (0.4 + k * 1.4);
    const drive = swim > 0 ? Math.sin(p.flap * 1.6 - k * 3) * swim * 0.7 * (0.3 + k) : 0;
    const b = a0 + curl * k * 1.6 - p.bounce * 0.1 * k + (wave + drive) * (0.35 + 0.65 * p.f);
    const along = Math.cos(b) * seg;
    qx += along * p.f + (wave + drive) * seg * 1.5 * (1 - p.f);
    // Pointing at us the tail is behind it, up the floor; pointing away it hangs our way.
    qy = Math.min(-0.8, qy + Math.sin(b) * seg + along * p.e * FLOOR);
  }
  const tone = kind === "fin" ? shade(co.body, -0.03) : (co[sh.tone ?? "body"] as string);
  shapeNow = sh;
  plumpNow = plump;
  if (!lite) ribbon(c, celShade(tone, 0.26), BEADS + 1, tailWide, 0, 1, 0.55);
  ribbon(c, tone, BEADS + 1, tailWide);
  // Bands, each a slice of the same ribbon.
  if (kind === "ring" || sh.rings)
    for (let i = 1; i < BEADS; i += 2) ribbon(c, co.dark, BEADS + 1, tailWide, i / BEADS, (i + 1) / BEADS);
  const tip = kind === "bush" ? "belly" : sh.tip;
  if (tip && plump) ribbon(c, co[tip] as string, BEADS + 1, tailWide, 0.74, 1);
  else if (tip) {
    // A brush of hair at the end of a bare one.
    const x = ribX[BEADS]!;
    const y = ribY[BEADS]!;
    const dx = (x - ribX[BEADS - 1]!) * 1.1;
    const dy = (y - ribY[BEADS - 1]!) * 1.1;
    c.fillStyle = co[tip] as string;
    c.beginPath();
    c.moveTo(x - dx * 1.1, y - dy * 1.1);
    c.quadraticCurveTo(x - dy * 1.1, y + dx * 1.1, x + dx * 1.7, y + dy * 1.7);
    c.quadraticCurveTo(x + dy * 1.1, y - dx * 1.1, x - dx * 1.1, y - dy * 1.1);
    c.fill();
  }
}

/** The ears on the crown, in head space; `e` -1 the rear one, 1 the front one. */
/** An ear cupped forward, one like a leaf, one hanging: their outlines, for the right side of the head. */
const HAUNCH = [-0.9, 0.5, -1.05, -0.3, -0.42, -1.12, 0.6, -0.92, 1.16, -0.1, 0.94, 0.72, 0.1, 1.06] as const;
const CUP = [-0.7, 0.8, -0.98, 0.1, -0.74, -0.8, 0.12, -1.08, 0.94, -0.72, 1.04, 0.14, 0.5, 0.92] as const;
const LEAF = [-0.36, 0.16, -0.95, -0.36, -0.72, -0.78, 0.16, -1.08, 0.86, -0.64, 0.9, -0.24, 0.42, 0.18] as const;
const FLAP = [-0.66, -0.24, 0.24, -0.34, 1, 0.12, 1.1, 0.72, 0.56, 1.12, -0.12, 0.98, -0.42, 0.5] as const;

export function ear(
  c: Ctx,
  kind: Ear,
  e: -1 | 1,
  r: number,
  p: PetPose,
  co: Coat,
  dark: boolean,
  at: NonNullable<Head["ears"]>,
  size = 1,
) {
  const flick = e < 0 ? p.ear : 0;
  const back = Math.max(-0.3, Math.min(1, p.drag)) * 0.36 + p.nap * 0.25;
  const x = r * atHead(at[1], e * at[0]);
  c.save();
  c.translate(x, -r * at[2]);
  c.scale(size, size);
  c.rotate(e * 0.22 - back + flick * 0.4 - p.bounce * 0.06 - p.shake * e * Math.sin(p.t / 26) * 0.5);
  // From behind we see the backs of them.
  const pink = headSeen() && !lite;
  const fill = dark ? co.dark : co.body;
  switch (kind) {
    case "point":
    case "bat":
    case "tall": {
      const h = r * (kind === "point" ? 0.86 : kind === "bat" ? 1.02 : 1.16);
      const w = r * (kind === "bat" ? 0.5 : 0.42);
      // The back of it shows as a rim round the open front, which has a fold down it.
      const n = kind === "bat" ? 0.62 : 0.5;
      for (let i = 0; i < (pink ? (e < 0 ? 3 : 2) : 1); i++) {
        const k = i === 0 ? 1 : i === 1 ? 0.66 : 0.4;
        const dx = i === 0 ? 0 : -e * w * 0.06;
        c.fillStyle = i === 0 ? fill : i === 1 ? "#f4a8b8" : "#dd8298";
        c.beginPath();
        c.moveTo(dx - w * k, r * (i === 0 ? 0.18 : 0.12));
        c.bezierCurveTo(dx - w * 1.08 * k, -h * 0.34 * k, dx - w * n * k, -h * 0.8 * k, dx + e * w * 0.1 * k, -h * k);
        c.bezierCurveTo(
          dx + w * n * k,
          -h * 0.76 * k,
          dx + w * 1.12 * k,
          -h * 0.3 * k,
          dx + w * k,
          r * (i === 0 ? 0.18 : 0.12),
        );
        c.fill();
      }
      break;
    }
    case "cup": {
      // Low on the sides of the head, open to the front.
      soft(c, fill, CUP, 0, 0, e * r * 0.36, r * 0.4);
      if (pink) {
        soft(c, "#f4a8b8", CUP, -e * r * 0.02, r * 0.02, e * r * 0.23, r * 0.27);
        arc3(c, "#dd8298", r * 0.07, -e * r * 0.02, -r * 0.13, e * r * 0.12, r * 0.02, -e * r * 0.04, r * 0.14);
      }
      break;
    }
    case "leaf": {
      // A long soft leaf, turning on its stalk.
      c.rotate(e * 0.42 + flick * 0.5);
      soft(c, fill, LEAF, 0, 0, r * 0.3, r);
      if (pink) soft(c, "#f4a8b8", LEAF, r * 0.02, -r * 0.08, r * 0.17, r * 0.8);
      break;
    }
    case "fold": {
      // A triangle flopping forward over the brow, bouncing.
      c.rotate(e * 0.3 + p.bounce * 0.16);
      c.fillStyle = fill;
      c.beginPath();
      c.moveTo(-r * 0.3, r * 0.2);
      c.quadraticCurveTo(-r * 0.36, -r * 0.5, r * 0.06, -r * 0.46);
      c.quadraticCurveTo(r * 0.44, -r * 0.3, r * 0.42, r * 0.28);
      c.quadraticCurveTo(r * 0.1, r * 0.06, -r * 0.3, r * 0.2);
      c.fill();
      if (pink) {
        c.fillStyle = celShade(co.body, 0.16);
        c.beginPath();
        c.moveTo(-r * 0.06, -r * 0.1);
        c.quadraticCurveTo(r * 0.3, -r * 0.2, r * 0.42, r * 0.28);
        c.quadraticCurveTo(r * 0.18, r * 0.02, -r * 0.06, -r * 0.1);
        c.fill();
      }
      break;
    }
    case "round":
    case "tiny": {
      const s = r * (kind === "round" ? 0.42 : 0.3);
      soft(c, fill, CUP, 0, -s * 0.44, e * s * 1.1, s * 1.12);
      if (pink) {
        const inner = dark ? shade(co.dark, 0.14) : "#f4a8b8";
        soft(c, inner, CUP, e * s * 0.02, -s * 0.34, e * s * 0.66, s * 0.7);
        arc3(c, celShade(inner, 0.2), s * 0.16, -e * s * 0.1, -s * 0.72, e * s * 0.36, -s * 0.44, -e * s * 0.02, 0);
      }
      break;
    }
    case "flop":
      // Hung from the corner of the skull, swinging out as it bounds.
      c.rotate(-e * (0.4 + p.bounce * 0.2 + p.drag * 0.12));
      soft(c, celShade(co.dark, 0.16), FLAP, e * r * 0.05, 0, e * r * 0.42, r);
      soft(c, co.dark, FLAP, 0, -r * 0.03, e * r * 0.38, r * 0.93);
      break;
    case "side":
      c.rotate(e * (1.1 + p.bounce * 0.2));
      soft(c, fill, LEAF, 0, 0, r * 0.26, r * 0.82);
      if (pink) soft(c, "#f4a8b8", LEAF, 0, -r * 0.08, r * 0.14, r * 0.62);
      break;
    case "long": {
      // Two joints: the tip folds back a beat after the root.
      const tip = back * 1.6 + flick * 0.5 + p.bounce * 0.18;
      stroke(c, fill, r * 0.44, 0, 0, -r * 0.06 * e, -r * 0.62);
      if (pink) stroke(c, "#f4a8b8", r * 0.18, 0, -r * 0.1, -r * 0.06 * e, -r * 0.6);
      c.translate(-r * 0.06 * e, -r * 0.62);
      c.rotate(-tip);
      stroke(c, fill, r * 0.42, 0, 0, 0, -r * 0.62);
      if (pink) stroke(c, "#f4a8b8", r * 0.16, 0, 0, 0, -r * 0.5);
      break;
    }
    case "none":
      break;
  }
  c.restore();
}

const skulls = new WeakMap<Coat, Map<number, Sprite | null>>();
let resets = 0;
onCanvasReset(() => {
  resets++;
});

/** A head's still parts as a sprite, painted once per coat (a coat belongs to one species) and scale. */
function skullSprite(c: Ctx, face: Head, r: number, co: Coat): Sprite | null {
  const m = typeof c.getTransform === "function" ? c.getTransform() : null;
  // The vertical scale: the horizontal one shrinks while the pet turns round.
  const px = m && typeof m.d === "number" ? Math.hypot(m.c, m.d) : 0;
  const scale = spriteScale(px);
  // A big animal (the lobby's corgi) right up close is past the sharpest sprite: painted live.
  if (scale < px || scale === 0) return null;
  let cache = skulls.get(co);
  if (!cache) skulls.set(co, (cache = new Map()));
  const key = resets * 200 + scale + (lite ? 100 : 0);
  let sprite = cache.get(key);
  if (sprite === undefined) {
    if (cache.size > 6 || scale > 6) cache.clear();
    sprite = paintSprite(c, { x: -r * 1.4, y: -r * 1.2, w: r * 3.5, h: r * 2.4 }, scale, (to) => {
      to.lineCap = "round";
      paintStillHead(to, face, co, r);
    });
    cache.set(key, sprite);
  }
  return sprite;
}

/** A head from the table about 0, 0, `r` in radius: its still parts, then its face. The ears are the caller's. */
export function tableHead(c: Ctx, face: Head, p: PetPose, co: Coat, r: number): void {
  turnHead(p, face);
  // The sprite holds the side view; a head on its way round is painted as it goes.
  const still = snapHead(face) ? skullSprite(c, face, r, co) : null;
  if (still) drawSprite(c, still);
  else paintStillHead(c, face, co, r);
  drawHead(c, face, p, co, r, p.look);
}

/** The skeleton of the quad being drawn: hip and shoulder (forward of its middle, then on screen), radii, head. */
export const J = {
  skin: "",
  e: 0,
  wave: 0,
  rear: 0,
  hf: 0,
  sf: 0,
  hx: 0,
  hy: 0,
  sx: 0,
  sy: 0,
  rh: 0,
  rs: 0,
  x: 0,
  y: 0,
  rot: 0,
  rise: 0,
  /** How far it sits, and has stood up to look out. */
  sit: 0,
  post: 0,
};
/** When in the stride the hind feet bear it, as a share of the stride. */
const BEARS = 0.16 * TAU;
/** How much of a body's length shows as height when it points up or down the room: less than the floor, it is round. */
const DEEP = 0.42;

/** One leg: `i` as in `PetPose.feet`. */
function quadLeg(c: Ctx, sp: Quad, p: PetPose, i: number, near: boolean, fill: string, paw: string) {
  const fore = i < 2;
  const { f, e, nap, lie, stretch } = p;
  const { sit } = J;
  const { sf, hf, sx, hx, sy, hy, rs, rh } = J;
  // The two of a pair stand apart: behind each other side on, beside each other from the front.
  const apart = near ? -e * 1.7 : e * 1.7 + 0.6 * f;
  const deep = near ? 0 : -1.1 * f;
  const low = Math.max(nap, lie);
  let fx = p.feet[i * 3]!;
  let fy = p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]!;
  if (p.hop > 0) {
    // Off the floor: front paws tucked up, hind legs hanging back.
    fx += (fore ? 0.7 : -1.6) * p.hop * f;
    fy -= (fore ? 1.7 : 0.2) * p.hop;
  }
  const spread = sp.leap ? Math.max(p.glide, J.rise) : 0;
  if (spread > 0) {
    // Arms and legs flung wide, the skin between them.
    fx = lerp(fx, (fore ? sf + 3 : hf - 3) * f + apart * 1.6, spread);
    fy = lerp(fy, (sy + hy) / 2 + (near ? 4.2 : -2.8) * (0.4 + 0.6 * f) + (fore ? sf : hf) * e * DEEP, spread);
  }
  if (sp.swims) {
    // Paddling gently, trailing back as it goes.
    const at = (fore ? sp.len / 2 - 0.2 : 0.2 - sp.len / 2) - p.air * (2.2 + Math.sin(p.flap * 0.8 + i * 1.7) * 0.8);
    fx = at * f + apart;
    fy = at * e * FLOOR + deep - p.air * (3.6 + Math.cos(p.flap * 0.8 + i * 1.7) * 0.5);
  }
  if (sp.flies && p.air > 0) {
    const reach = Math.sin(p.flap * 0.4 + i * 1.6) * 0.9;
    fx = lerp(fx, (fore ? sf + 1.8 + reach : hf - 2.2 + reach) * f + apart, p.air);
    fy = lerp(fy, (fore ? sy + 4.4 : hy + 5) + (fore ? sf : hf) * e * DEEP + deep, p.air);
  }
  if (fore) {
    fx = lerp(fx, (sf - 0.1) * f + apart, sit);
    fy = lerp(fy, sf * e * FLOOR + deep, sit);
    fx = lerp(fx, (sf + 3.4) * f + apart, stretch);
    fx = lerp(fx, (sf + lerp(2.4, sp.hr * 0.5, nap)) * f + apart, low);
    if (sp.hands && near && p.scratch > 0) {
      // Fingers at its ribs.
      const drum = Math.sin(p.t / 40);
      fx = lerp(fx, lerp(hx, sx, 0.35) + (1.8 + drum * 0.5) * f, p.scratch);
      fy = lerp(fy, lerp(hy, sy, 0.45) + drum * 1.1, p.scratch);
    } else if (sp.hands && !near && p.scratch > 0) {
      fx = lerp(fx, sx + 2.6 * f + apart, p.scratch);
      fy = lerp(fy, sy - sp.hr * 1.6, p.scratch);
    }
    if (near && p.groom > 0) {
      // A paw to the mouth.
      const lick = p.t ? Math.sin(p.t / 85) * 0.5 : 0;
      fx = lerp(fx, J.x + sp.hr * 0.52 * f, p.groom);
      fy = lerp(fy, J.y + sp.hr * 0.95 + lick, p.groom);
    }
  } else {
    fx = lerp(fx, (hf + rh * 0.95) * f + apart, sit);
    fy = lerp(fy, hf * e * FLOOR + deep, sit);
    fx = lerp(fx, (hf + rh * 0.8) * f + apart, low);
    if (near && p.scratch > 0 && !sp.hands) {
      // Up behind the ear, drumming.
      const drum = Math.sin(p.t / 34);
      fx = lerp(fx, sx - (0.2 - drum * 0.5) * f, p.scratch);
      fy = lerp(fy, sy - 0.6 + drum * 1.3, p.scratch);
    }
  }
  if (fore && J.rear > 0) {
    // Pawing the air.
    const paw = Math.sin(p.t / 130 + i * 1.9);
    fx = lerp(fx, sx + (3.2 + paw * 0.8) * f + apart, J.rear);
    fy = lerp(fy, sy + 3.6 - paw * 1.1, J.rear);
  }
  if (fore && J.post > 0) {
    // Hands hung before its chest.
    fx = lerp(fx, sx + (near ? 2.1 : 2.7) * f + apart * 0.7, J.post);
    fy = lerp(fy, sy + 3.4 - p.groom * 3, J.post);
  }
  if (sp.flops && low > 0) {
    // Over on its side, legs out toward us.
    fx = lerp(fx, ((fore ? sf : hf) + 1.6) * f + (near ? 1.1 : 0.2) * f + apart, low);
    fy = lerp(fy, (fore ? sf : hf) * e * DEEP + (near ? 1.5 : 0.4), low);
  }
  const up = 1 - Math.max(sit, low);
  const x = (fore ? sx : hx) + apart * 0.6;
  const y = (fore ? sy : hy) + (fore ? rs : rh) * 0.3 + deep * 0.4;
  const long = (sp.leg + (fore ? (sp.high ?? 0) + rs * 0.3 : rh * 0.24)) * lerp(0.7, 1.06, up);
  legOf(
    c,
    fore,
    x,
    y,
    fx,
    fy,
    long,
    sp.lw,
    f,
    sp.socks ? (near ? J.skin : celShade(J.skin, 0.3)) : fill,
    paw,
    sp.foot ?? "paw",
    sp.socks ? fill : undefined,
    !near,
  );
}

/** Table heads are drawn this much over their radius: a young animal's, big for its body. */
const BABY = 1.07;

/** The head on its neck: `J.x`, `J.y`, turned by `J.rot`. */
function quadHead(c: Ctx, sp: Quad, p: PetPose, co: Coat) {
  const { hr } = sp;
  if (sp.neck) {
    const [low, high] = sp.neck;
    c.fillStyle = lite ? co.body : celShade(co.body, 0.26);
    hull(c, J.sx, J.sy, low, J.x, J.y, high);
    c.fill();
    if (!lite) {
      c.fillStyle = co.body;
      hull(c, J.sx - 0.3, J.sy - 0.3, low * 0.9, J.x - 0.3, J.y, high * 0.86);
      c.fill();
    }
  }
  sp.nape?.(c, p, co);
  c.save();
  c.translate(J.x, J.y);
  c.rotate(J.rot);
  if (sp.head) {
    c.scale(hr, hr);
    // A long head shortens as it comes round, then we see it end on.
    const side = Math.abs(Math.cos(p.head));
    if (side < 0.5) sp.head.round(c, p, co, p.head < 0);
    else {
      c.scale(lerp(0.62, 1, (side - 0.5) * 2) * (Math.cos(p.head) < 0 ? -1 : 1), 1);
      sp.head.skull(c, co);
      sp.head.face(c, p, co);
    }
    c.restore();
    return;
  }
  const face = sp.face!;
  turnHead(p, face);
  snapHead(face);
  const darkEar =
    sp.darkEars ?? (sp.ear === "round" && (sp.legs === "dark" || sp.paw === "dark") && sp.tail !== "ring");
  const at = face.ears;
  const er = hr * BABY;
  const es = sp.earSize ?? 1;
  const over = sp.ear === "flop" || sp.ear === "side";
  if (at && !over) {
    ear(c, sp.ear, 1, er, p, co, darkEar, at, es);
    ear(c, sp.ear, -1, er, p, co, darkEar, at, es);
  }
  // Hanging ears lie over the head, but for the one on its far side.
  const both = Math.abs(headSide()) < 0.35;
  if (at && over && !both) ear(c, sp.ear, headSide() > 0 ? 1 : -1, er, p, co, false, at, es);
  tableHead(c, face, p, co, hr * BABY);
  if (at && over) {
    if (both) ear(c, sp.ear, 1, er, p, co, false, at, es);
    ear(c, sp.ear, both || headSide() > 0 ? -1 : 1, er, p, co, false, at, es);
  }
  c.restore();
}

function quad(c: Ctx, sp: Quad, p: PetPose, co: Coat): Mount {
  const { walk, nap, lie, stretch, f, e } = p;
  // A lookout is up on its hind legs whenever others sit.
  const post = sp.sentry ? p.sit * (1 - p.sniff * 0.8) * (1 - p.scratch) : 0;
  const sit = sp.sentry ? p.sit - post : p.sit;
  J.sit = sit;
  J.post = post;
  turnFace(p, 0.42);
  const ph = p.phase;
  // Trotting it bobs twice a stride, level; flat out it rocks from its hind legs to its front ones and
  // its spine folds and opens, with a moment off the floor after each.
  const run = (sp.hops ? 1 : sp.plods ? 0 : p.run) * walk;
  const amp = Math.min(1.25, 0.45 + sp.leg * 0.22);
  const bob = Math.cos(ph * 2 - 0.5) * 0.34 * amp * (walk - run);
  const rock = Math.cos(ph - BEARS) * (sp.pronks ? 0.35 : 1.1) * amp * run;
  const off = sp.pronks
    ? Math.max(0, Math.sin(((ph / TAU - 0.24) / 0.76) * Math.PI)) * (ph / TAU > 0.24 ? 1 : 0)
    : sp.leap
      ? Math.max(0, Math.sin(((ph / TAU - 0.16) / 0.72) * Math.PI)) * (ph / TAU > 0.16 && ph / TAU < 0.88 ? 1 : 0)
      : 0;
  J.rise = sp.leap ? off * walk : 0;
  const leap = sp.pronks
    ? off * 5.4 * run
    : sp.leap
      ? off * sp.leap * walk
      : sp.hops
        ? Math.max(0, Math.sin(((ph / TAU - 0.17) / 0.38) * Math.PI)) * (ph / TAU < 0.6 ? 3.6 : 0) * walk
        : Math.max(0, -Math.cos((ph - BEARS) * 2)) * 1.4 * amp * run;
  const swim = sp.swims ? p.air * (4 + Math.sin(p.flap * 0.8) * 0.8) : 0;
  const soar = sp.flies ? p.air * (9 + Math.sin(p.flap - 0.6) * (0.4 + p.beat * 0.8)) : 0;
  const rise = leap + swim + soar;
  const len = sp.len * (1 - Math.cos(ph - 0.92 * TAU) * 0.13 * run + p.tip * 0.04);
  const low = Math.max(nap, lie);

  // Where the hip and the shoulder are: standing, sitting, stretched, lying.
  let hf = -len / 2;
  let hy = -sp.leg - sp.rh * 0.5 + bob + rock - rise + p.tip * 0.8 + p.hop * 0.8;
  let sf = len / 2;
  let sy = -sp.leg - (sp.high ?? 0) - sp.rs * 0.55 + bob - rock - rise - p.tip * 0.9 - p.hop * 0.7;
  const rear = sp.rears && p.t ? clamp01((p.wag - 0.62) * 4) * (1 - walk) * (1 - low) * (1 - p.pat) : 0;
  J.rear = rear;
  hf += (hf * -0.14 - 0.1) * sit;
  hy = lerp(hy, -sp.rh * 0.94, sit);
  sf = lerp(sf, sp.len * 0.36, sit);
  sy = lerp(sy, (-sp.leg - sp.rs * 1.02) * (sp.chest ?? 1), sit);
  hy = lerp(hy, -sp.leg - sp.rh * 0.95, stretch);
  sf = lerp(sf, sp.len / 2 + 0.9, stretch);
  sy = lerp(sy, -sp.rs * 1.02, stretch);
  hy = lerp(hy, -sp.rh * 0.86, low);
  sy = lerp(sy, -sp.rs * 0.84, low);
  sf = lerp(sf, sp.len * 0.24, rear);
  sy = lerp(sy, sy - 5.4, rear);
  hy = lerp(hy, -sp.leg - sp.rh * 0.5, rear);
  if (post > 0) {
    hf = lerp(hf, -0.5, post);
    hy = lerp(hy, -sp.leg - sp.rh * 0.4, post);
    sf = lerp(sf, 0.3 + p.look * 0.4, post);
    sy = lerp(sy, -sp.leg - sp.rh * 0.4 - sp.sentry! - p.breath * 0.1, post);
  }
  const rh = sp.rh * (1 + p.breath * 0.022);
  const rs = sp.rs * (1 + p.breath * 0.03);
  hy += hf * e * DEEP;
  sy += sf * e * DEEP;
  // A creeper leans to and fro over its feet before each one lands.
  const lean = sp.rocks && p.t ? Math.sin(p.t / 150) * (0.7 + p.look * 0.3) * (1 - low) * (1 - p.run * walk) : 0;
  const hx = (hf + lean) * f;
  const sx = (sf + lean) * f;
  J.skin = co.body;
  J.e = e;
  J.hf = hf;
  J.sf = sf;
  J.hx = hx;
  J.hy = hy;
  J.sx = sx;
  J.sy = sy;
  J.rh = rh;
  J.rs = rs;

  // The head, carried on the shoulder: it stays level by giving against the body, a beat late.
  const hr = sp.hr;
  const nod = p.t ? Math.sin(p.t / 170) : 0;
  const rub = p.pat > 0 ? Math.sin(p.t / 210) * p.pat : 0;
  const lick = p.t ? Math.sin(p.t / 85) : 0;
  let ahead = sp.hx + p.look * 0.5 + p.drag * 0.5 + Math.sin(ph * 2) * 0.2 * walk;
  let y = sy + sp.hy - p.bounce * 0.4 - Math.abs(p.look) * 0.3 + rock * 0.5 - bob * 0.5 + p.drag * 0.5;
  let rot = -p.look * 0.2 + p.bounce * 0.04 + p.drag * 0.05 - rock * 0.05;
  ahead = lerp(ahead, sp.hx + 1.5, p.sniff);
  y = lerp(y, -hr * 0.86 + nod * 0.35, p.sniff);
  rot = lerp(rot, 0.3 + nod * 0.05, p.sniff);
  ahead = lerp(ahead, sp.hx + 0.6, stretch);
  y = lerp(y, sy + sp.hy * 0.62, stretch);
  rot = lerp(rot, -0.24 * p.yawn, stretch);
  ahead = lerp(ahead, sp.hx - 0.6, p.scratch);
  rot = lerp(rot, -0.34 + Math.sin(p.t / 34) * 0.05, p.scratch);
  y = lerp(y, y + 1.1 + lick * 0.2, p.groom);
  rot = lerp(rot, 0.24 + lick * 0.05, p.groom);
  y -= p.pat * 0.5 + p.howl * 2;
  rot -= p.howl * 0.86;
  rot = lerp(rot, -0.12 + rub * 0.16, p.pat);
  y = lerp(y, sy + sp.hy * (sp.flops ? 0.3 : 0.8), lie);
  ahead = lerp(ahead, sp.hx * 0.9 + 0.4, nap);
  y = lerp(y, -hr * 0.8 + p.breath * 0.12, nap);
  rot = lerp(rot, 0.1, nap);
  y += ahead * e * DEEP * 0.7 + Math.max(0, -e) * hr * 0.55;
  rot *= 0.35 + 0.65 * f;
  const x = sx + ahead * f;
  if (sp.head) y = Math.min(y, -hr * (sp.head.jaw + sp.head.front * Math.max(0, Math.sin(rot))));
  J.x = x;
  J.y = y;
  J.rot = rot;

  // Pointing away from us its head is beyond its body and its tail on our side.
  const beyond = e < -0.34;
  if (!sp.swims || !beyond) sp.under?.(c, p, co, hx, hy, sx, sy);
  if (e >= -0.2) tail(c, sp.tail, p, co, hx, hy, rh);
  const legs = co[sp.legs ?? "body"] as string;
  const paw = co[sp.paw ?? sp.legs ?? "body"] as string;
  const farLeg = celShade(legs, 0.3);
  const farPaw = celShade(paw, 0.22);
  const far = 1 - p.near;
  if (beyond) quadHead(c, sp, p, co);
  quadLeg(c, sp, p, far, false, farLeg, farPaw);
  quadLeg(c, sp, p, 2 + far, false, farLeg, farPaw);
  if (e < -0.5) quadLeg(c, sp, p, p.near, true, legs, paw);

  // The body: a shade step under, then the coat, its belly and marks clipped to it.
  c.fillStyle = lite ? co.body : celShade(co.body, 0.26);
  const tuck = (sp.tuck ?? 0.16) * (1 - Math.max(sit, low));
  if (sp.wool) fleece(c, hx, hy, rh, sx, sy, rs, sp.wool[0], sp.wool[1], p.drag * 0.5 * f, p.bounce * 0.25);
  else trunk(c, hx, hy, rh, sx, sy, rs, tuck, f);
  c.fill();
  if (!lite || sp.marked) {
    c.save();
    c.clip();
    c.fillStyle = co.body;
    if (sp.wool)
      fleece(
        c,
        hx - rh * 0.12,
        hy - rh * 0.24,
        rh * 0.97,
        sx - rs * 0.12,
        sy - rs * 0.24,
        rs * 0.97,
        sp.wool[0],
        sp.wool[1],
        p.drag * 0.5 * f,
        p.bounce * 0.25,
      );
    else trunk(c, hx - rh * 0.1, hy - rh * 0.2, rh * 0.98, sx - rs * 0.1, sy - rs * 0.2, rs * 0.98, tuck, f);
    c.fill();
    if (co.belly !== co.body && e > -0.5) {
      c.fillStyle = co.belly;
      hull(
        c,
        hx + rh * 0.5 * f,
        hy + rh * 0.78,
        rh * 0.42,
        sx + rs * 0.42 * f,
        sy + rs * lerp(0.7, 0.3, Math.max(sit, e)),
        rs * 0.6,
      );
      c.fill();
    }
    sp.hide?.(c, co, hx, hy, sx, sy, f);
    if (!lite && sp.skin !== "bare") coatMarks(c, sp.skin ?? "fur", co.body, hx, hy, rh, sx, sy, f);
    c.restore();
  }

  // Near legs over the body; sitting, the hind one folds into a haunch.
  const fold = Math.max(sit, low);
  if (fold > 0.02 && p.scratch < 0.6)
    soft(
      c,
      sp.socks || legs === co.body ? celShade(co.body, 0.07) : legs,
      HAUNCH,
      hx + rh * 0.34 * f,
      hy + rh * 0.3,
      rh * (0.5 + fold * 0.32) * lerp(0.8, 1, f),
      rh * (0.5 + fold * 0.3),
    );
  quadLeg(c, sp, p, 2 + p.near, true, legs, paw);
  if (e >= -0.5) quadLeg(c, sp, p, p.near, true, legs, paw);
  if (e < -0.2) tail(c, sp.tail, p, co, hx, hy, rh);
  if (!beyond) quadHead(c, sp, p, co);

  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  const down = Math.atan2(y - sy, ahead);
  setMount(
    x,
    y,
    hr,
    rot,
    lerp(sx, x, 0.42) - 0.1 * f,
    lerp(sy, y, 0.42) + hr * 0.42,
    rs * 0.8,
    (down + Math.PI / 2) * f,
  );
  setBack(
    (hx + sx) / 2 - 0.3 * f,
    (hy + sy) / 2 - Math.max(rh, rs) * 0.6,
    (rh + rs) / 2,
    Math.atan2(sf - hf > 0 ? sy - hy - (sf - hf) * e * DEEP : 0, sf - hf) * f,
  );
  if (sp.face) headMount(x, y, cs, sn);
  mount.f = f;
  sp.over?.(c, p, co, mount);
  return mount;
}

/** Glasses go where a table head's eyes are, turned with it about (x, y). */
export function headMount(x: number, y: number, cs = 1, sn = 0): Mount {
  setEyes(x + eyesAt.x * cs - eyesAt.y * sn, y + eyesAt.x * sn + eyesAt.y * cs, eyesAt.gap);
  mount.er = eyesAt.lens;
  mount.side = eyesAt.one;
  mount.front = eyesAt.seen;
  return mount;
}

/** A quad's row as `PetArt`. */
export const four = (sp: Quad): PetArt => ({
  width: sp.len / 2 + sp.rh + 0.8,
  lift: (p) => (sp.swims ? p.air * 4.4 : sp.flies ? p.air * 9 : 0),
  draw: (c, p, co) => quad(c, sp, p, co),
});

/** Spots scattered on a body. */
export const spots = (
  c: Ctx,
  fill: string,
  hx: number,
  hy: number,
  sx: number,
  sy: number,
  list: readonly number[],
) => {
  for (let i = 0; i < list.length; i += 3) {
    const k = list[i]!;
    oval(c, lerp(hx, sx, k), lerp(hy, sy, k) + list[i + 1]!, list[i + 2]!, list[i + 2]! * 0.85, fill);
  }
};

// ---------------------------------------------------------------------------------------------
// Four-legged species

const cat = four({
  face: HEADS.cat,
  len: 6.4,
  rh: 2.9,
  rs: 2.7,
  leg: 3.4,
  tuck: 0.2,
  lw: 1.7,
  hr: 4.3,
  hx: 1.8,
  hy: -4.6,
  ear: "point",
  tail: "curl",
  hide(c, co, hx, hy, sx, sy) {
    for (const k of [-0.05, 0.3, 0.64]) {
      const x = lerp(hx, sx, k);
      const y = lerp(hy, sy, k) - 3.4;
      arc3(c, co.dark, 1, x - 0.3, y, x + 0.8, y + 1.4, x + 0.1, y + 2.9);
    }
  },
});

const dog = four({
  face: HEADS.dog,
  len: 7,
  rh: 3,
  rs: 3.1,
  leg: 3.8,
  lw: 1.9,
  hr: 4.3,
  hx: 1.9,
  hy: -4.6,
  ear: "flop",
  tail: "wag",
  paw: "belly",
  hide(c, co, hx, hy, sx, sy) {
    if (co.dark === "#33313d")
      spots(c, co.dark, hx, hy, sx, sy, [0.05, -1.4, 0.9, 0.42, 0.2, 0.7, 0.62, -1.6, 0.8, 0.9, 0.2, 0.6]);
    else oval(c, lerp(hx, sx, 0.3), hy - 2.2, 2.6, 1.6, co.dark);
  },
  over(c, p, _co, m) {
    // A happy tongue while it trots or sits waiting.
    const out = Math.max(p.walk, p.sit * (p.t ? (Math.sin(p.t / 900 + p.seed) > 0.2 ? 1 : 0) : 0)) * (1 - p.nap);
    if (out < 0.5 || p.yawn > 0.1 || p.groom > 0.1 || !headSeen()) return;
    const pant = p.t ? Math.sin(p.t / 90) * 0.25 : 0;
    c.save();
    c.translate(m.hx, m.hy);
    c.rotate(m.rot);
    oval(c, m.hr * atHead(1.2, 0.1), m.hr * 0.66 + pant, 0.85, 1.25 + pant, "#f27c92");
    c.restore();
  },
});

const corgi = four({
  face: HEADS.corgi,
  len: 8.4,
  rh: 3,
  rs: 3.2,
  leg: 2.5,
  foot: "paw",
  lw: 1.9,
  hr: 4.4,
  hx: 1.7,
  hy: -4.4,
  ear: "tall",
  tail: "stub",
  paw: "belly",
  hide(c, co, hx, hy, sx, sy, f) {
    // The white chest and collar.
    if (sy > hy - 2 || f > 0.8) oval(c, sx + 1.6 * f, sy + 0.6, 2.4, 3.6, co.belly);
    if (co.accent === "#d98a45") oval(c, hx + 0.6 * f, hy + 1.6, 2, 1.4, co.accent);
  },
});

const fox = four({
  face: HEADS.fox,
  len: 6.8,
  rh: 2.7,
  rs: 2.8,
  leg: 3.7,
  socks: true,
  tuck: 0.24,
  lw: 1.6,
  hr: 4.2,
  hx: 1.8,
  hy: -4.4,
  ear: "tall",
  tail: "bush",
  legs: "dark",
});

const rabbit = four({
  face: HEADS.rabbit,
  len: 4.8,
  rh: 3.3,
  rs: 2.6,
  leg: 1.8,
  lw: 1.7,
  hr: 4,
  hx: 1.7,
  hy: -4.2,
  ear: "long",
  tail: "puff",
  hops: true,
});

const NO_CURLS: readonly (readonly [number, number, number])[] = [];

const lamb = four({
  face: HEADS.lamb,
  len: 5.8,
  rh: 3.3,
  rs: 3.2,
  leg: 3.2,
  foot: "cloven",
  lw: 1.6,
  hr: 3.7,
  hx: 2.4,
  hy: -3.6,
  ear: "side",
  tail: "stub",
  legs: "dark",
  under(c, p, co, hx, hy, sx, sy) {
    // The fleece: curls round the outline, jiggling a beat late.
    const j = p.bounce * 0.35;
    const wool = celShade(co.body, 0.16);
    c.fillStyle = wool;
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI * (0.92 + (i / 9) * 1.2);
      const k = i / 9;
      const x = lerp(hx, sx, k) + Math.cos(a) * 3.1;
      const y = lerp(hy, sy, k) + Math.sin(a) * 3.1 - j;
      c.moveTo(x + 1.5, y);
      c.arc(x, y, 1.5, 0, TAU);
    }
    c.fill();
  },
  over(c, p, co, m) {
    // Curls over the back (behind its head when it points at us) and a woolly fringe.
    c.fillStyle = co.body;
    c.beginPath();
    for (const [x, y, r] of p.e > 0.4
      ? NO_CURLS
      : ([
          [-2.6, 0.6, 1.8],
          [-0.6, -0.4, 1.9],
          [1.5, 0.2, 1.7],
          [-1.6, 2.4, 1.6],
          [0.8, 2.2, 1.6],
        ] as const)) {
      const cx = m.bx + x;
      const cy = m.by + 0.9 + y - p.bounce * 0.3;
      c.moveTo(cx + r, cy);
      c.arc(cx, cy, r, 0, TAU);
    }
    c.fill();
    c.save();
    c.translate(m.hx - (0.3 - atHead(0.1)) * m.hr, m.hy);
    c.rotate(m.rot);
    c.beginPath();
    for (const [x, y, r] of [
      [-0.5, -0.62, 0.42],
      [-0.02, -0.92, 0.46],
      [0.5, -0.86, 0.42],
      [0.24, -0.56, 0.36],
      [-0.82, -0.12, 0.36],
    ] as const) {
      c.moveTo((x + r) * m.hr, y * m.hr);
      c.arc(x * m.hr, y * m.hr - p.bounce * 0.2, r * m.hr, 0, TAU);
    }
    c.fill();
    c.restore();
  },
});

const raccoon = four({
  face: HEADS.raccoon,
  len: 6.4,
  rh: 3.2,
  rs: 2.9,
  leg: 2.8,
  foot: "hand",
  lw: 1.7,
  hr: 4.4,
  hx: 1.7,
  hy: -4.4,
  ear: "round",
  tail: "ring",
  paw: "dark",
});

const redPanda = four({
  face: HEADS["red-panda"],
  len: 6.6,
  rh: 3.1,
  rs: 2.9,
  leg: 2.8,
  lw: 1.9,
  hr: 4.4,
  hx: 1.7,
  hy: -4.4,
  ear: "point",
  tail: "ring",
  legs: "dark",
});

const panda = four({
  face: HEADS.panda,
  len: 6,
  rh: 3.4,
  rs: 3.2,
  leg: 3.4,
  foot: "claws",
  tuck: 0.04,
  lw: 2.3,
  hr: 4.7,
  hx: 1.6,
  hy: -4.7,
  ear: "round",
  tail: "puff",
  legs: "dark",
  hide(c, co, _hx, _hy, sx, sy, f) {
    c.save();
    c.translate(sx, sy);
    c.rotate(0.2 * f);
    c.fillStyle = co.dark;
    c.fillRect(-1.4 - (1 - f) * 2.4, -6, 3.4 + (1 - f) * 4.4, 12);
    c.restore();
  },
});

const otter = four({
  face: HEADS.otter,
  len: 8,
  rh: 2.6,
  rs: 2.7,
  leg: 1.7,
  foot: "hand",
  lw: 1.8,
  hr: 4,
  hx: 1.7,
  hy: -4,
  ear: "tiny",
  tail: "rudder",
  over(c, p, co, m) {
    if (p.sit < 0.5 || p.groom > 0.3 || p.e < -0.3) return;
    // Sitting up, it turns its favourite pebble over in its paws.
    const roll = p.t ? Math.sin(p.t / 520 + p.seed) : 0;
    vol(c, m.nx + 2.2 * p.f + roll * 0.3, m.ny + 2.6 + Math.abs(roll) * 0.3, 1.5, 1.2, co.accent, roll * 0.5);
  },
});

/** The capybara's head from the side, in head radii: a flat crown running out to a tall, blunt snout. */
function capyHead(c: Ctx) {
  c.beginPath();
  c.moveTo(-1, 0.1);
  c.quadraticCurveTo(-1.02, -0.74, -0.36, -0.8);
  c.lineTo(1.46, -0.7);
  c.quadraticCurveTo(1.92, -0.68, 1.96, -0.24);
  c.lineTo(2, 0.34);
  c.quadraticCurveTo(2, 0.84, 1.52, 0.86);
  c.lineTo(-0.1, 0.94);
  c.quadraticCurveTo(-0.98, 0.94, -1, 0.1);
  c.closePath();
}

/** A capybara's small round ear, its root at 0, 0. */
function capyEar(c: Ctx, rim: string, inside: string) {
  oval(c, 0, -0.14, 0.25, 0.29, rim, -0.2);
  oval(c, 0.04, -0.1, 0.13, 0.17, inside, -0.2);
}

const capybaraRow: Quad = {
  len: 8.4,
  rh: 4.9,
  rs: 4.2,
  leg: 3.4,
  lw: 2.6,
  hr: 4.3,
  hx: 3,
  hy: -3,
  chest: 0.8,
  ear: "none",
  tail: "none",
  paw: "dark",
  hide(c, co, hx, hy, sx, sy, f) {
    // A heavy shoulder, over the pale belly.
    oval(c, sx - 0.8 * f, sy + 0.2, 2.8, 3.2, co.body);
    // Coarse fur: a darker back and short bristles lying along it.
    const back = celShade(co.body, 0.12);
    c.strokeStyle = back;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(hx, hy, 4.6, Math.PI * 0.95, Math.PI * 1.5);
    c.lineTo(sx, sy - 4.1);
    c.stroke();
    c.strokeStyle = celShade(co.body, 0.24);
    c.lineWidth = 0.45;
    c.beginPath();
    for (const [k, y] of [
      [-0.32, -1.4],
      [-0.1, -2.5],
      [0.12, -0.9],
      [0.34, -2.2],
      [0.56, -1],
    ] as const) {
      const x = lerp(hx, sx, k);
      const at = lerp(hy, sy, k) + y;
      c.moveTo(x, at);
      c.lineTo(x - 1.1, at + 0.35);
    }
    c.stroke();
  },
  head: {
    front: 2,
    jaw: 0.9,
    skull(c, co) {
      c.save();
      c.translate(-0.3, -0.66);
      capyEar(c, celShade(co.dark, 0.2), celShade(co.dark, 0.4));
      c.restore();
      c.fillStyle = celShade(co.body, 0.24);
      capyHead(c);
      c.fill();
      c.save();
      c.clip();
      c.translate(-0.06, -0.13);
      c.fillStyle = co.body;
      capyHead(c);
      c.fill();
      // A pale cheek and jaw, a darker brow, and the dark blunt end of the snout.
      oval(c, 0.74, 0.8, 1.06, 0.42, co.belly);
      c.fillStyle = co.dark;
      c.beginPath();
      c.moveTo(1.38, -1);
      c.quadraticCurveTo(1.42, -0.1, 1.7, 0.34);
      c.lineTo(2.3, 0.4);
      c.lineTo(2.3, -1);
      c.fill();
      c.restore();
    },
    face(c, p, co) {
      // The near ear, set far back.
      c.save();
      c.translate(-0.66, -0.62);
      c.rotate(-0.2 - p.ear * 0.5 - p.nap * 0.2);
      capyEar(c, co.dark, celShade(co.dark, 0.3));
      c.restore();
      // A slow chew, all in the jaw.
      const chew = p.t ? Math.max(0, Math.sin(p.t / 2600 + p.seed)) * Math.sin(p.t / 190) * 0.05 * (1 - p.nap) : 0;
      if (p.yawn > 0.08) {
        oval(c, 1.54, 0.52 + p.yawn * 0.1, 0.3, 0.08 + p.yawn * 0.24, "#7a2436");
        oval(c, 1.5, 0.6 + p.yawn * 0.18, 0.18, p.yawn * 0.12, "#f27c92");
      } else arc3(c, celShade(co.dark, 0.35), 0.11, 1.86, 0.42 + chew, 1.56, 0.58 + chew, 1.22, 0.38 - chew);
      oval(c, 1.72, -0.34, 0.11, 0.16, INK, 0.5);
      oval(c, 0.42, 0.3, 0.2, 0.12, "rgba(255,110,130,0.3)");
      // A small sleepy eye, high and far back, under a heavy lid.
      const slow = p.t ? Math.max(0, Math.sin(p.t / 1200 + p.seed * 2) * 14 - 13) : 0;
      const shut = Math.max(p.shut, slow);
      c.save();
      c.translate(0.3, -0.3);
      if (shut > 0.72) arc3(c, INK, 0.12, -0.22, 0.04, 0, 0.2, 0.22, 0.02);
      else {
        oval(c, 0, 0.02, 0.23, 0.25, INK);
        oval(c, 0.08, 0.02, 0.07, 0.07, "#ffffff");
        // The lid hangs lower at the back, which is sleepy; lower at the nose would be cross.
        const lid = lerp(-0.03, 0.1, shut);
        c.fillStyle = co.body;
        c.beginPath();
        c.moveTo(-0.27, lid + 0.12);
        c.quadraticCurveTo(-0.02, lid - 0.12, 0.27, lid);
        c.lineTo(0.27, -0.32);
        c.lineTo(-0.27, -0.32);
        c.fill();
        arc3(c, celShade(co.dark, 0.3), 0.08, -0.25, lid + 0.13, -0.02, lid - 0.12, 0.23, lid);
      }
      c.restore();
    },
    round(c, p, co, away) {
      // End on: a tall blunt block of a head, a small ear at each corner.
      for (const e of SIDES) {
        c.save();
        c.translate(e * 0.56, -0.66);
        c.scale(e, 1);
        c.rotate(0.3 - (e < 0 ? p.ear * 0.5 : 0));
        capyEar(c, celShade(co.dark, away ? 0 : 0.12), away ? co.dark : celShade(co.dark, 0.4));
        c.restore();
      }
      for (let n = 0; n < 2; n++) {
        c.fillStyle = n === 0 ? celShade(co.body, 0.24) : co.body;
        c.beginPath();
        c.roundRect(-0.76 - n * 0.02, -0.8 - n * 0.03, 1.52 - n * 0.1, 1.72 - n * 0.14, 0.52);
        c.fill();
      }
      if (away) return;
      oval(c, 0, 0.62, 0.54, 0.24, co.belly);
      oval(c, 0, 0.12, 0.46, 0.42, co.dark);
      for (const e of SIDES) oval(c, e * 0.16, 0.06, 0.08, 0.12, INK, e * 0.4);
      arc3(c, celShade(co.dark, 0.35), 0.1, -0.24, 0.5, 0, 0.66 + p.yawn * 0.2, 0.24, 0.5);
      for (const e of SIDES) {
        if (p.shut > 0.6) arc3(c, INK, 0.12, e * 0.56 - 0.14, -0.28, e * 0.56, -0.16, e * 0.56 + 0.14, -0.28);
        else oval(c, e * 0.56, -0.26, 0.13, 0.2 * (1 - p.shut), INK);
      }
    },
  },
  over(c, p, co, m) {
    const way = Math.cos(p.head);
    const cs = Math.cos(m.rot);
    const sn = Math.sin(m.rot);
    m.ex = m.hx + (0.3 * way * cs + 0.28 * sn) * m.hr;
    m.ey = m.hy + (0.3 * sn - 0.28 * cs) * m.hr;
    m.eg = m.hr * 0.36;
    m.side = Math.abs(way) >= 0.5;
    if (!m.side) m.eg = m.hr * 0.56;
    m.front = p.head > -0.9;
    m.nx -= 1.3 * p.f;
    m.nr = 2.7;
    // The fruit it balances, a beat behind its head. It stays on through everything but a hat.
    if (p.hat) return;
    c.save();
    c.translate(m.hx, m.hy);
    c.rotate(m.rot);
    c.translate(m.hr * 0.46 * way - p.drag * 0.2 * p.f, -m.hr * 0.74 - Math.max(0, p.bounce) * 0.3);
    c.rotate(-m.rot * 0.5);
    vol(c, 0, -1.5, 1.9, 1.7, co.accent);
    stroke(c, "#4c8a34", 0.6, 0, -3.1, 0.2, -3.7);
    oval(c, 0.9, -3.6, 0.9, 0.42, "#5fae45", -0.4);
    c.restore();
  },
};
/** Nothing hurries it: the bob and the glances come through at a fraction. */
const calm = {} as PetPose;
const capybara: PetArt = {
  ...four(capybaraRow),
  back: 3.4,
  draw(c, p, co) {
    Object.assign(calm, p);
    calm.run *= 0.6;
    calm.bounce *= 0.4;
    calm.look *= 0.6;
    return quad(c, capybaraRow, calm, co);
  },
};

const hamster = four({
  face: HEADS.hamster,
  len: 3.4,
  rh: 3.7,
  rs: 3.4,
  leg: 0.9,
  lw: 1.4,
  hr: 4.1,
  hx: 1.6,
  hy: -2.6,
  ear: "round",
  tail: "none",
  paw: "accent",
  hide(c, co, hx, hy, _sx, _sy, f) {
    oval(c, hx - 0.8 * f, hy - 2.4, 2.8, 1.5, co.dark);
  },
  over(c, p, co, m) {
    if (p.sit < 0.5 || p.nap > 0.2 || p.groom > 0.3 || !headSeen()) return;
    // Nibbling a seed held in both paws.
    const nib = p.t ? Math.abs(Math.sin(p.t / 110)) * 0.4 : 0;
    c.save();
    c.translate(m.hx + m.hr * atHead(1), m.hy + m.hr * 0.8 - nib);
    oval(c, 0, 0, 0.8, 1.25, "#5a4634");
    oval(c, -0.15, -0.1, 0.3, 0.8, "#cdb490");
    for (const e of SIDES) oval(c, e * 0.95, 0.4, 0.66, 0.55, co.accent);
    c.restore();
  },
});

const hedgehog = four({
  face: HEADS.hedgehog,
  len: 4.6,
  rh: 3,
  rs: 2.6,
  leg: 1.2,
  lw: 1.4,
  hr: 3.3,
  hx: 2.3,
  hy: -1.6,
  ear: "tiny",
  tail: "none",
  under(c, p, co, hx, hy, sx, sy) {
    // Spines: two rows of points that settle flat asleep and bristle as it sniffs.
    const x = (hx + sx) / 2 - 0.6 * p.f;
    const y = (hy + sy) / 2 + 0.4;
    const long = 1 + p.sniff * 0.1 + p.shake * 0.12 - p.nap * 0.06 + p.breath * 0.012;
    const back = 0.86 + (1 - p.f) * 0.08;
    for (const [rad, n, fill] of [
      [6.4, 13, celShade(co.dark, 0.3)],
      [5.6, 11, co.dark],
    ] as const) {
      c.fillStyle = fill;
      c.beginPath();
      for (let i = 0; i <= n * 2; i++) {
        const a = Math.PI * (back + (i / (n * 2)) * 1.12);
        const r = (i % 2 ? rad * long : rad * 0.8) * (1 + (i % 2) * p.bounce * 0.02);
        const px = x + Math.cos(a + (i % 2) * -0.09) * r;
        const py = y + Math.sin(a + (i % 2) * -0.09) * r * 0.92;
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.lineTo(sx + lerp(2.6, 1.4, p.f), sy + 2);
      c.lineTo(hx - 2.6, hy + 2);
      c.closePath();
      c.fill();
    }
  },
  over(c, p, co, m) {
    // The spines come forward over the brow and hide the back of the body; from behind it is all spines.
    c.fillStyle = co.dark;
    if (p.e < -0.3) oval(c, m.bx, m.by + 1.8, 5, 4.6, co.dark);
    if (p.e > 0.6) return;
    c.save();
    c.translate(m.bx, 0);
    c.scale(Math.max(0.1, p.f), 1);
    c.translate(-m.bx, 0);
    c.beginPath();
    const x = m.bx - 0.9;
    const y = m.by + 2.2;
    c.moveTo(x - 4.6, y + 2.4);
    c.quadraticCurveTo(x - 5.6, y - 4.6, x + 0.6, y - 5);
    c.quadraticCurveTo(x + 2.6, y - 5, m.hx - 0.2, m.hy - 3);
    c.quadraticCurveTo(m.hx - 1.8, m.hy - 0.6, m.hx - 2.4, m.hy + 2);
    c.quadraticCurveTo(x, y + 3.6, x - 4.6, y + 2.4);
    c.fill();
    const light = shade(co.dark, 0.14);
    for (const [dx, dy] of [
      [-3, -1.4],
      [-1, -3],
      [-1.4, 0.2],
      [1.2, -2],
      [0.8, 0.8],
      [-3.2, 1],
    ] as const)
      stroke(c, light, 0.7, x + dx, y + dy, x + dx - 0.9, y + dy - 0.9);
    c.restore();
  },
});

const TURTLE_PLATES = [
  [-0.8, -3.6, 1.9],
  [-4.4, -1.4, 1.5],
  [2.8, -1.6, 1.5],
  [-0.8, -0.2, 1.3],
] as const;

const SCUTE = [
  -1.12, 0, -0.98, -0.2, -0.6, -1, -0.36, -1.12, 0.36, -1.12, 0.6, -1, 0.98, -0.2, 1.12, 0, 0.98, 0.2, 0.6, 1, 0.36,
  1.12, -0.36, 1.12, -0.6, 1, -0.98, 0.2,
] as const;
const turtle: PetArt = {
  width: 8,
  draw(c, p, co) {
    const { f, e } = p;
    const tuck = p.nap;
    const low = Math.max(p.sit, p.lie, p.nap);
    // The shell rocks over whichever pair of feet bears it.
    const y = -3.6 + low * 0.9 - Math.abs(Math.sin(p.phase)) * 0.7 * p.walk;
    const skin = co.body;
    const wide = lerp(0.82, 1, f);
    if (e > -0.3)
      poly(c, skin, -6.4 * f, y + 1 - e * 3, (-8.6 + tuck * 2) * f, y + 1.8 - e * 4, -6 * f, y + 2.4 - e * 3);
    // Far feet, near feet.
    for (let n = 0; n < 4; n++) {
      const near = n > 1;
      const i = (n % 2) * 2 + (near ? p.near : 1 - p.near);
      const bx = p.feet[i * 3]!;
      const fx = lerp(bx, bx * 0.7, tuck);
      const fy = p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]!;
      const fill = near ? skin : celShade(skin, 0.28);
      const root = ((i < 2 ? 4 : -4) * f + (near ? -e : e) * 3.4) * 0.86;
      stroke(c, fill, 2.4, root, y + 1.4, fx, fy - 1.1);
      oval(c, fx + 0.4 * f, fy - 0.8, 1.5, 0.9, fill);
    }
    // The head on its neck, drawn right in to sleep.
    const reach = (p.look * 0.9 + p.sniff * 1.4 + p.drag * 1.2) * (1 - tuck);
    const hx = (7.6 + reach - tuck * 4.4 - low * 0.8) * f;
    const hy =
      lerp(y - 3 - p.look * 0.8 - p.pat, -2.8, Math.max(p.sniff * 0.9, tuck)) +
      e * (3 - tuck * 2) +
      Math.sin(p.phase * 2 - 0.7) * 0.4 * p.walk;
    const beyond = e < -0.3;
    if (beyond) turtleHead(c, p, co, hx, hy);
    stroke(c, celShade(skin, 0.2), 2.6, 3.6 * f, y + 0.4 + e, hx - 1 * f, hy + 0.8);
    if (tuck < 0.5 && !beyond && f > 0.45) turtleHead(c, p, co, hx, hy);
    // The shell: a dome with chunky plates and a pale rim, tipping as it sets off and as it shakes.
    c.save();
    c.translate(0, y + 1.4);
    c.rotate((Math.sin(p.phase) * 0.05 * p.walk - p.tip * 0.09) * f);
    c.scale(wide, 1);
    c.fillStyle = celShade(co.dark, 0.3);
    c.beginPath();
    c.ellipse(-0.4 * f, 0, 6.8, 7 + p.breath * 0.08, 0, Math.PI, 0);
    c.fill();
    if (!lite) {
      c.save();
      c.clip();
      oval(c, -1.2, -0.5, 6.6, 6.9, co.dark);
      for (const [x, dy, r] of TURTLE_PLATES) {
        // Scutes: six-sided, each with a lighter middle ring grown into it.
        const px = (x + 0.8) * lerp(0.9, 1, f) - 0.8 * f;
        soft(c, co.accent, SCUTE, px, dy - 1.4, r * 1.14, r);
        soft(c, lighten(co.accent, 0.16), SCUTE, px - r * 0.06, dy - 1.4 - r * 0.08, r * 0.66, r * 0.58);
      }
      c.restore();
    }
    oval(c, -0.4 * f, 0.1, 7.2, 1.2, lighten(co.accent, 0.2));
    c.restore();
    if (!beyond && (tuck >= 0.5 || f <= 0.45)) turtleHead(c, p, co, hx, hy);
    setMount(hx, hy, 2.9, 0, hx - 1.7 * f, hy + 1.9, 1.7, 0.5 * f);
    setBack(-0.6 * f, y - 4.2, 4.4);
    return headMount(hx, hy);
  },
};

function turtleHead(c: Ctx, p: PetPose, co: Coat, x: number, y: number) {
  c.save();
  c.translate(x, y);
  tableHead(c, HEADS.turtle, p, co, 3.1);
  c.restore();
}

const komodo = four({
  face: HEADS.komodo,
  len: 9.4,
  rh: 2.5,
  rs: 2.4,
  leg: 2.4,
  foot: "claws",
  skin: "scales",
  lw: 1.9,
  hr: 3.2,
  hx: 3.2,
  hy: -2.2,
  ear: "none",
  tail: "lizard",
  paw: "dark",
  hide(c, co, hx, hy, sx, sy) {
    spots(
      c,
      co.dark,
      hx,
      hy,
      sx,
      sy,
      [0, -1.6, 0.7, 0.24, -1.9, 0.8, 0.5, -1.7, 0.7, 0.76, -1.9, 0.8, 0.38, -0.3, 0.5],
    );
  },
  over(c, p, co, m) {
    // The tongue: a quick forked flick, more often while it sniffs.
    const beat = p.t ? (p.t / 1000 + p.seed) % (p.sniff > 0.3 ? 0.7 : 2.6) : 9;
    const out = beat < 0.36 && p.nap < 0.2 ? Math.sin((beat / 0.36) * Math.PI) : 0;
    c.save();
    c.translate(m.hx, m.hy);
    c.rotate(m.rot);
    if (out > 0.05 && headSide() > 0.3) {
      const x = m.hr * atHead(1.72);
      const l = 3.4 * out;
      const y = m.hr * 0.18;
      stroke(c, co.accent, 0.7, x, y, x + l, y + 0.3);
      stroke(c, co.accent, 0.55, x + l, y + 0.3, x + l + 1, y - 0.4);
      stroke(c, co.accent, 0.55, x + l, y + 0.3, x + l + 1, y + 0.9);
    }
    c.restore();
    // A low crest down the spine.
    for (let i = 0; i < 5; i++) {
      const k = (i - 2) * 1.7;
      const px = m.bx + k * Math.cos(m.brot) * p.f;
      const py = m.by - 0.6 + k * Math.sin(m.brot) + k * p.e * FLOOR * 0.8;
      poly(c, co.dark, px - 0.8, py + 0.6, px - 0.2, py - 1, px + 0.8, py + 0.6);
    }
  },
});

const axolotl = four({
  face: HEADS.axolotl,
  len: 6.6,
  rh: 2.3,
  rs: 2.5,
  leg: 1.1,
  foot: "pads",
  skin: "bare",
  lw: 1.4,
  hr: 4.4,
  hx: 2.2,
  hy: -2.6,
  ear: "none",
  tail: "fin",
  swims: true,
  under(c, p, co, _hx, _hy, sx, sy) {
    // Frilled gills, three a side, waving out of step.
    const x = sx + 2.2 * p.f;
    const y = sy - 2.6 + 2.2 * p.e * FLOOR;
    for (const e of SIDES)
      for (let i = 0; i < 3; i++) {
        const w = p.t ? Math.sin(p.t / 260 + i * 0.8 + e) * 0.12 : 0;
        const way = -Math.PI / 2 + e * (0.62 + i * 0.42) + w - p.drag * 0.3 * p.f - p.bounce * 0.1;
        const x0 = x + e * 3;
        const y0 = y - 0.6 + i * 0.7;
        const x1 = x0 + Math.cos(way) * 4;
        const y1 = y0 + Math.sin(way) * 4;
        stroke(c, co.accent, 1.5, x0, y0, x1, y1);
        for (const k of [0.45, 0.75, 1]) oval(c, lerp(x0, x1, k) + e * 0.3, lerp(y0, y1, k), 0.9, 0.6, co.accent, way);
      }
  },
  hide(c, co, hx, hy, sx, sy) {
    spots(c, co.dark, hx, hy, sx, sy, [0.1, -1.2, 0.5, 0.5, -1, 0.4, 0.8, -1.4, 0.45]);
  },
});

const dragon = four({
  face: HEADS.dragon,
  len: 5.4,
  rh: 3.2,
  rs: 2.9,
  leg: 2.4,
  foot: "claws",
  skin: "scales",
  lw: 1.9,
  hr: 4.2,
  hx: 1.9,
  hy: -4.6,
  ear: "none",
  tail: "whip",
  over(c, p, co, m) {
    // Horns, a crest, and a wing that flaps on the move and folds to sleep.
    c.save();
    c.translate(m.hx, m.hy);
    c.rotate(m.rot);
    for (const e of SIDES) {
      const x = m.hr * (0.18 * Math.cos(p.head) + e * 0.5);
      c.fillStyle = "#fff0cc";
      c.beginPath();
      c.moveTo(x - 0.9, -m.hr * 0.72);
      c.quadraticCurveTo(x - 0.8 * p.f - p.drag * 0.4, -m.hr * 1.3, x - 1.3 * p.f + e * 0.5, -m.hr * 1.56);
      c.quadraticCurveTo(x + 0.5, -m.hr * 1.3, x + 0.8, -m.hr * 0.7);
      c.fill();
    }
    for (const [x, y] of [
      [-0.9, -0.42],
      [-1.02, 0.06],
    ] as const)
      if (p.f > 0.5)
        poly(
          c,
          co.accent,
          x * m.hr + 0.6,
          y * m.hr - 0.8,
          x * m.hr - 1.6,
          y * m.hr - 0.5,
          x * m.hr + 0.6,
          y * m.hr + 0.9,
        );
    c.restore();
    if (p.f >= 0.5) dragonWings(c, p, co, m.bx - 0.4 * p.f, m.by + 0.6);
  },
  under(c, p, co, hx, hy, sx, sy) {
    // End on, both wings show, behind it.
    if (p.f < 0.5) dragonWings(c, p, co, (hx + sx) / 2, (hy + sy) / 2 - 1.6);
  },
});

const DRAGON: Skin = {
  arm: 3.4,
  fore: 5.4,
  hand: 0.6,
  fingers: [6.4, 6.6, 5.4],
  rest: 0.42,
  high: 1.05,
  root: [5, 1.4],
};
/** The dragon's wings, near and far: half shut on the walk, beating as it runs, folded asleep. */
function dragonWings(c: Ctx, p: PetPose, co: Coat, x: number, y: number) {
  // End on it holds them higher, clear of its face.
  const open =
    clamp01(
      0.42 +
        (1 - p.f) * 0.5 +
        p.walk * 0.3 +
        p.run * 0.3 +
        p.stretch * 0.6 +
        p.hop +
        (p.t ? Math.sin(p.t / 900) * 0.08 : 0),
    ) *
    (1 - p.nap);
  for (const s of p.f >= 0.5 ? ONE_WING : SIDES)
    onFlank(c, s, p.f, open, x - s * -1.6 * (1 - p.f), y, 0.92, () =>
      skinned(
        c,
        DRAGON,
        beating(open, p.walk > 0.3 ? p.phase * 2 : p.t / 420, 0.2 + p.walk * 0.7 + p.hop),
        s > 0 && !lite ? celShade(co.accent, 0.2) : co.accent,
        s > 0 ? celShade(co.dark, 0.1) : co.dark,
      ),
    );
}
const ONE_WING = [-1] as const;

// ---------------------------------------------------------------------------------------------
// Birds

/** Two webbed or clawed feet where they stand, under legs down from the body at `y` (0 for none). */
export function birdFeet(c: Ctx, p: PetPose, fill: string, w = 1.9, y = 0, web = false) {
  if (p.nap > 0.6) return;
  const hide = Math.max(p.sit, p.lie) * 0.6;
  for (let n = 0; n < 2; n++) {
    const i = n === 0 ? 1 - p.near : p.near;
    const x = p.feet[i * 3]!;
    const z = p.feet[i * 3 + 2]!;
    const fy = p.feet[i * 3 + 1]! - z;
    const colour = n === 0 ? celShade(fill, 0.2) : fill;
    if (y < 0) stroke(c, colour, 1, x * 0.4, y, x * 0.8 - 0.5 * p.f - z * 0.2 * p.f, (y + fy) / 2 + 0.3, x, fy - 0.6);
    // Toes hang as it swings.
    clawOf(c, colour, x, fy - 0.15 + hide * 0.2, w, p.f, Math.min(1.2, z * 0.4) * p.f, web);
  }
}

/** How far a waddler rolls over the foot that bears it, and how high it comes between steps. */
export const waddle = (p: PetPose): number => Math.sin(p.phase + 0.6) * p.walk;
export const spring2 = (p: PetPose): number => (0.5 - 0.5 * Math.cos(2 * p.phase - 1.1)) * p.walk;

/** A bird's body from the side: a full breast before, the back running down to the rump behind. */
export const BIRD = [
  -1.24, -0.42, -1.02, 0.44, -0.4, 1.02, 0.5, 1.12, 1.06, 0.5, 1.02, -0.42, 0.5, -1.02, -0.36, -1,
] as const;

export type Bird = {
  /** Body half sizes and centre height; the head's radius and place (0 radius: the body is the head). */
  bw: number;
  bh: number;
  by: number;
  hr: number;
  hx: number;
  hy: number;
  /** Its wing, drawn for a body five wide; a colour of its own on its flight feathers. */
  wing: Wing;
  flight?: string;
  /** The colour of its long feathers and tail, where that is not the coat's dark one. */
  quill?: string;
  /** The colour of its breast, where that is not the belly's. */
  breast?: string;
  feet: number;
  face: Head;
  /** A broad bill, not a pointed beak. */
  bill?: boolean;
  /** Its own tail and what stands on its head, at the head's radius. */
  rump?: (c: Ctx, p: PetPose, co: Coat, x: number, y: number) => void;
  crown?: (c: Ctx, p: PetPose, co: Coat, r: number) => void;
  /** Feathers down its neck. */
  hackle?: (c: Ctx, p: PetPose, co: Coat, x: number, y: number) => void;
  /** A mallard's green head. */
  hood?: boolean;
};

/** A round-bodied bird: it waddles, holds its head still between thrusts, runs on open wings and tucks in to sleep. */
export function bird(c: Ctx, b: Bird, p: PetPose, co: Coat): Mount {
  const { f, e } = p;
  const rock = waddle(p) * 0.13;
  const low = Math.max(p.sit * 0.55, p.lie * 0.8, p.nap);
  const y = b.by + low * 1.6 - spring2(p) * 1.1;
  birdFeet(c, p, co.accent, b.feet, y + b.bh * 0.6, b.bill);
  c.save();
  c.rotate(rock + (p.tip * 0.12 + p.drag * 0.05) * f);
  const back = -e * 1.4;
  // Tail tuft, wagging after a stop.
  const quill = b.quill ?? co.dark;
  const wag = p.t ? Math.sin(p.t / 90) * (p.ear * 0.5 + p.wag * 0.35 * (1 - p.walk)) : 0;
  const tuft = () => {
    if (b.rump) return b.rump(c, p, co, -b.bw * 0.7 * f, y - b.bh * 0.3 + back * 0.6);
    poly(
      c,
      quill,
      -b.bw * 0.7 * f - b.bw * 0.3 * (1 - f),
      y - b.bh * 0.3 + back * 0.6,
      -b.bw * 1.42 * f + wag * (1 - f),
      y - b.bh * 0.75 + wag * f + back,
      -b.bw * 1.2 * f + (wag + b.bw * 0.2) * (1 - f),
      y + b.bh * 0.05 + back,
      -b.bw * 0.6 * f + b.bw * 0.3 * (1 - f),
      y + b.bh * 0.3 + back * 0.4,
    );
  };
  const beyond = e < -0.3;
  if (beyond) birdHead(c, b, p, co, y);
  else tuft();
  const wide = b.bw * lerp(0.86, 1, f) * (1 + p.breath * 0.012);
  const tall = b.bh * (1 + p.breath * 0.022);
  if (!lite) soft(c, celShade(co.body, 0.24), BIRD, 0, y, wide, tall);
  soft(c, co.body, BIRD, -wide * 0.06, y - tall * 0.1, wide * 0.94, tall * 0.9);
  if (!beyond) oval(c, b.bw * 0.34 * f, y + b.bh * 0.22, b.bw * 0.6, b.bh * 0.66, b.breast ?? co.belly);
  // The wings: shaken out while it stretches, open and beating on the run, held in on the waddle.
  const flap =
    p.stretch * (0.7 + 0.5 * Math.sin(p.t / 60)) +
    p.walk * (0.3 + p.run * 0.35 + Math.sin(p.phase * 2) * (0.14 + p.run * 0.3)) +
    p.shake * 0.5 +
    p.hop * 0.9 +
    p.scratch * 0.3;
  for (const side of SIDES) {
    // The far wing only shows as it comes round.
    const show = side < 0 ? 1 : 1 - f * 1.4;
    if (show <= 0.05) continue;
    onFlank(c, side, f, flap, side * b.bw * 0.72 * (1 - f) + b.bw * 0.3 * f, y - b.bh * 0.36, b.bw / 5, () =>
      feathered(
        c,
        b.wing,
        beating(flap, p.walk > 0.3 ? p.phase * 2 : p.t / 60, clamp01(flap)),
        b.flight ?? quill,
        quill,
        celShade(co.body, 0.2),
        celShade(co.body, 0.12),
      ),
    );
  }
  if (beyond) tuft();
  else birdHead(c, b, p, co, y);
  const m = mount;
  // What it wears goes where the body has rolled to.
  c.restore();
  setMount(m.hx, m.hy, b.hr, m.rot, m.hx * 0.7, m.hy + b.hr * 0.86, b.hr * 0.72, 0.12 * f);
  setBack(-b.bw * 0.4 * f, y - b.bh * 0.62, b.bw * 0.8, -0.2 * f);
  return headMount(m.hx, m.hy);
}

/** A bird's head: thrust forward and held as the body catches up, pecking, preening, or turned onto its back asleep. */
const hoods = new WeakMap<Coat, Coat>();
function hooded(co: Coat): Coat {
  let out = hoods.get(co);
  if (!out) hoods.set(co, (out = { ...co, body: co.dark }));
  return out;
}

/** A duck's broad bill, flat as a spoon with nostrils on top; a chick's plain point. Both halves open. */
function beakOf(c: Ctx, b: Bird, p: PetPose, co: Coat) {
  const { hr } = b;
  const gape = p.yawn * 1.2;
  const low = shade(co.accent, -0.14);
  if (b.bill) {
    const x = atHead(1.12) * hr;
    const w = hr * (0.34 + 0.3 * Math.abs(headSide()));
    // Upturned at the tip, high where it joins the face.
    oval(c, x - 0.1 * hr * headSide(), hr * 0.3 + gape * 0.8, w * 0.86, hr * 0.12, low, gape * 0.2 * headSide());
    c.fillStyle = co.accent;
    c.beginPath();
    c.moveTo(x - w, -hr * 0.12);
    c.quadraticCurveTo(x, hr * lerp(-0.2, 0.1, Math.abs(headSide())), x + w, hr * 0.04);
    c.quadraticCurveTo(x + w * 1.1, hr * 0.26, x + w * 0.6, hr * 0.28);
    c.quadraticCurveTo(x, hr * 0.42, x - w, hr * 0.26);
    c.closePath();
    c.fill();
    if (!lite) {
      oval(c, x - w * 0.36 * headSide(), hr * 0.02, hr * 0.05, hr * 0.035, celShade(co.accent, 0.4));
      arc3(c, celShade(co.accent, 0.3), hr * 0.06, x - w * 0.94, hr * 0.2, x, hr * 0.32, x + w * 0.94, hr * 0.2);
    }
    return;
  }
  const x0 = atHead(0.86) * hr;
  const x1 = atHead(1.42) * hr;
  const w = hr * 0.17 * (1 - Math.abs(headSide()) * 0.4);
  poly(c, low, x0 - w, hr * 0.14, x0 + w, hr * 0.14, x1, hr * 0.28 + gape * 1.4);
  poly(c, co.accent, x0 - w, -hr * 0.06, x0 + w, -hr * 0.06, x1, hr * 0.2, x0, hr * 0.22);
}

function birdHead(c: Ctx, b: Bird, p: PetPose, co: Coat, y: number) {
  const { f, e } = p;
  const peck = p.sniff * (0.7 + 0.3 * Math.sin(p.t / 90));
  // Quick forward, slow back.
  const u = p.phase * 2;
  const thrust = (Math.cos(u) + 0.35 * Math.cos(u * 2 - 0.8)) * 0.55 * p.walk;
  const preen = p.groom * (0.85 + 0.15 * (p.t ? Math.sin(p.t / 110) : 0));
  let hx = b.hx + thrust + p.look * 0.4 + p.drag * 0.5;
  let hy = y + b.hy - p.look * 0.4 - p.pat * 0.4 + spring2(p) * 0.6;
  hx = lerp(hx, b.hx + 1.4, peck);
  hy = lerp(hy, Math.min(-b.hr * 0.9, y + b.hy * 0.1), peck);
  hx = lerp(hx, b.hx * 0.2 - 0.6, preen);
  hy = lerp(hy, y + b.hy * 0.7, preen);
  hx = lerp(hx, b.hx * 0.6, p.nap);
  hy = lerp(hy, y + b.hy * 0.62, p.nap);
  hy += hx * e * FLOOR;
  hx *= f;
  const rot = (peck * 0.5 + preen * 0.6 - p.look * 0.18 - p.yawn * 0.3) * (0.3 + 0.7 * f) - waddle(p) * 0.08;
  b.hackle?.(c, p, co, hx, hy);
  c.save();
  c.translate(hx, hy);
  c.rotate(rot);
  b.crown?.(c, p, co, b.hr);
  // A mallard's head is all one green: his coat with the hood's colour for a body.
  const skin = b.hood ? hooded(co) : co;
  turnHead(p, b.face);
  if (!headSeen() || atHead(1) < -0.2) beakOf(c, b, p, co);
  tableHead(c, b.face, p, skin, b.hr);
  if (headSeen() && atHead(1) >= -0.2) beakOf(c, b, p, co);
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
  mount.rot = rot;
}

const DUCK: Bird = {
  bw: 5.3,
  bh: 3.9,
  by: -4.6,
  hr: 3.7,
  hx: 2.8,
  hy: -5.4,
  wing: {
    arm: 2.2,
    fore: 2.9,
    hand: 1.6,
    prim: [6, 6.2, 1],
    sec: [6, 4.8, 1.05],
    thick: 1.35,
    rest: -0.08,
    high: 0.78,
  },
  feet: 1.9,
  face: HEADS.duck,
  bill: true,
};
const MALLARD: Bird = { ...DUCK, hood: true, quill: "#74665b", breast: "#8a5640" };
const duck: PetArt = {
  width: 6.4,
  draw: (c, p, co) => bird(c, co.dark === "#2f8a5b" ? MALLARD : DUCK, p, co),
};

const STUB: Wing = {
  arm: 1.7,
  fore: 2,
  hand: 1,
  prim: [5, 4, 0.9],
  sec: [5, 3.6, 0.95],
  thick: 1.3,
  rest: -0.24,
  high: 0.7,
};
const CHICK: Bird = {
  bw: 4.2,
  bh: 3.9,
  by: -4.6,
  hr: 3.6,
  hx: 1.2,
  hy: -3.4,
  wing: STUB,
  feet: 1.4,
  face: HEADS.chick,
};
const chick: PetArt = {
  width: 4.8,
  draw(c, p, co) {
    const m = bird(c, CHICK, p, co);
    // The tuft springs a beat late.
    const s = (p.bounce * 0.5 + p.drag * 0.6) * p.f;
    for (const k of [-0.5, 0.2, 0.9])
      arc3(
        c,
        co.dark,
        0.9,
        m.hx + k * 0.6,
        m.hy - 3.1,
        m.hx + k * 0.6 - s * 0.4,
        m.hy - 4.4,
        m.hx + k * 1.4 - s,
        m.hy - 5 + s * 0.3,
      );
    return m;
  },
};

/** A body that stands up: narrow shoulders, its weight low. */
export const PEAR = [
  -0.62, -0.98, -0.94, -0.3, -1.12, 0.46, -0.76, 1.04, 0, 1.12, 0.76, 1.04, 1.12, 0.46, 0.94, -0.3, 0.62, -0.98, 0,
  -1.1,
] as const;
const penguin: PetArt = {
  width: 5.4,
  draw(c, p, co) {
    // Upright, flippers out for balance: a proper side-to-side waddle, leaning into a run.
    const { f, e } = p;
    const low = Math.max(p.sit * 0.3, p.lie * 0.6, p.nap * 0.9);
    const y = -6.6 + low * 1.4 - spring2(p) * 0.8;
    birdFeet(c, p, co.accent, 1.8, 0, true);
    c.save();
    c.rotate(waddle(p) * 0.2 + (p.tip * 0.14 + p.drag * 0.12 + p.sniff * 0.12) * f);
    const beat = p.t ? Math.sin(p.t / 90) * (p.stretch * 0.4 + p.wag * 0.12 * (1 - p.nap)) : 0;
    const open = 0.24 + p.walk * (0.5 + p.run * 0.35) + p.stretch * 1.1 + p.shake * 0.7 + p.hop + beat;
    const beyond = e < -0.3;
    penguinFlipper(c, 4, y - 2.4, -open + waddle(p) * 0.2, celShade(co.dark, 0.1));
    if (beyond) penguinHead(c, p, co, y);
    const tall = 6.3 + p.breath * 0.1;
    // A stub of a tail, props it up behind.
    if (f > 0.2) poly(c, co.dark, -2.4 * f, y + 4, -6.4 * f, y + 6.3, -1.4 * f, y + 6);
    if (!lite) soft(c, celShade(co.body, 0.24), PEAR, 0, y, 4.9, tall);
    soft(c, co.body, PEAR, -0.3, y - 0.5, 4.6, tall * 0.93);
    if (!beyond) soft(c, co.belly, PEAR, 1 * f, y + 0.9, 3.5, 4.9);
    penguinFlipper(c, -4.1, y - 2.4, open + waddle(p) * 0.2, f > 0.4 ? co.dark : celShade(co.dark, 0.1));
    if (!beyond) penguinHead(c, p, co, y);
    c.restore();
    const { hx, hy } = mount;
    setMount(hx, hy, 4, 0, 0.6 * f, y - 1.8, 3.8, 0);
    setBack(-2.4 * f, y - 1, 3.4, -0.9 * f);
    return headMount(hx, hy);
  },
};

/** A flipper: a stiff blade, broad past the elbow, its trailing edge pale. */
const FLIPPER = [-0.5, -0.1, 0.5, -0.12, 0.98, 0.34, 0.86, 0.72, 0.16, 1.1, -0.3, 0.98, -0.72, 0.5] as const;
function penguinFlipper(c: Ctx, x: number, y: number, turn: number, fill: string) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  const s = x < 0 ? -1 : 1;
  if (!lite) soft(c, lighten(fill, 0.36), FLIPPER, -s * 0.24, 0.1, s * 1.5, 7);
  soft(c, fill, FLIPPER, 0, 0, s * 1.42, 6.9);
  c.restore();
}

const cheeks = new WeakMap<Coat, Coat>();
/** Its cheeks in the white of its front, as a coat for the head alone. */
function cheeked(co: Coat): Coat {
  let out = cheeks.get(co);
  if (!out) cheeks.set(co, (out = { ...co, accent: co.belly }));
  return out;
}

function penguinHead(c: Ctx, p: PetPose, co: Coat, y: number) {
  const hx = (0.9 + p.look * 0.5) * p.f;
  const hy = y - 5 + (p.sniff + p.groom * 0.8) * 1.4 + p.nap * 1.2 - p.look * 0.3 - p.pat * 0.4 + p.e * 0.5;
  c.save();
  c.translate(hx, hy);
  c.rotate((p.sniff * 0.35 + p.groom * 0.4 + p.nap * 0.2 - p.yawn * 0.3) * p.f - waddle(p) * 0.12);
  turnHead(p, HEADS.penguin);
  // White comes round behind the eye from its front; an emperor's is gold.
  tableHead(c, HEADS.penguin, p, co.accent === "#ffc93c" ? co : cheeked(co), 4.5);
  if (headSeen()) {
    // A short stout beak, the upper half over the lower.
    const x0 = atHead(0.86) * 4.5;
    const x1 = atHead(1.3) * 4.5;
    const w = 1.15 * (1 - Math.abs(headSide()) * 0.4);
    poly(c, shade(co.accent, -0.16), x0 - w * 0.8, 1.3, x0 + w * 0.8, 1.3, x1, 2 + p.yawn * 1.2);
    c.fillStyle = co.accent;
    c.beginPath();
    c.moveTo(x0 - w, 0.7);
    c.quadraticCurveTo((x0 + x1) / 2, 0, x1 + 0.2 * headSide(), 1.3);
    c.quadraticCurveTo((x0 + x1) / 2, 2.2 - Math.abs(headSide()) * 0.4, x0 - w, 1.5);
    c.quadraticCurveTo(x0 - w * 1.2, 1.1, x0 - w, 0.7);
    c.fill();
  }
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
}

const OWL_FLECKS = [
  [-0.8, 0.8],
  [1.6, 0.8],
  [0.4, 2.4],
  [-1, 3.6],
  [1.9, 3.6],
] as const;

const owl: PetArt = {
  width: 5,
  lift: (p) => p.air * 7,
  draw(c, p, co) {
    // It flies when its person walks and perches when they stop: a few strong beats, then a glide.
    const { f, e } = p;
    turnFace(p, 0.16);
    const fly = p.air;
    // Each downstroke lifts it.
    const y = -6.2 - fly * 7 - Math.cos(p.flap + 0.5) * p.beat * fly * 1.1 + Math.max(p.nap, p.lie * 0.6) * 0.8;
    c.save();
    c.translate(0, y);
    c.rotate((fly * 0.24 + p.tip * 0.28) * f);
    const spread = fly + p.stretch * 0.8 + p.shake * 0.3 + p.hop;
    owlWing(c, p, co, 1, spread, e >= 0);
    // Feet tucked up as it flies, reaching for the floor as it comes down.
    const reach = fly * (1 - fly) * 5;
    for (const x of [-1.4, 1.6])
      clawOf(
        c,
        "#f2933a",
        x * f + (1 - f) * Math.sign(x) * 1.5 - fly * 1.4 * f,
        6.2 - fly * 0.7 + reach,
        1.5,
        f,
        fly * 1.2,
        false,
      );
    const beyond = e < -0.3;
    if (beyond) owlHead(c, p, co);
    if (!lite) soft(c, celShade(co.body, 0.24), PEAR, 0, 0, 5, 6 + p.breath * 0.1);
    soft(c, co.body, PEAR, -0.3, -0.5, 4.7, 5.6 + p.breath * 0.1);
    if (!beyond) {
      oval(c, 0.5 * f, 2, 3.2, 3.4, co.belly);
      if (!lite)
        for (const [x, dy] of OWL_FLECKS) arc3(c, co.dark, 0.6, x * f - 0.6, dy, x * f, dy + 0.6, x * f + 0.6, dy);
    }
    owlWing(c, p, co, -1, spread, false);
    if (!beyond) owlHead(c, p, co);
    c.restore();
    setMount(0.2 * f, y - 3.6, 4.4, p.look * 0.26 * f, 0.2 * f, y + 0.2, 4, 0);
    setBack(-2 * f, y - 0.6, 3.6, -0.6 * f);
    return setEyes(4.5 * on(0.16), y - 3.2, 2 * seen(0.16));
  },
};

/** Broad and rounded, for flying without a sound. */
const OWL: Wing = {
  arm: 2.2,
  fore: 3.2,
  hand: 2,
  prim: [7, 5.7, 1.15],
  sec: [6, 5.2, 1.2],
  slots: 0.55,
  thick: 1.5,
  rest: -1.18,
  high: 0.42,
};
function owlWing(c: Ctx, p: PetPose, co: Coat, e: -1 | 1, spread: number, far: boolean) {
  perchedWing(c, e, 0, 0, e * 3.7, -2.6, 1, () =>
    feathered(
      c,
      OWL,
      beating(spread, p.flap, p.beat * p.air),
      far ? celShade(co.dark, 0.16) : co.dark,
      far ? celShade(co.dark, 0.08) : lighten(co.dark, 0.1),
      lighten(co.dark, 0.22),
      far ? co.dark : lighten(co.dark, 0.14),
    ),
  );
}

function owlHead(c: Ctx, p: PetPose, co: Coat) {
  // The head turns a long way round, as owls do.
  c.save();
  c.translate(0.2 * p.f, -3.2 + p.groom * 1.2);
  c.rotate((p.look * 0.26 + p.sniff * 0.16 + p.groom * 0.4) * p.f - (p.air * 0.24 + p.tip * 0.2) * p.f);
  for (const e of SIDES)
    poly(c, co.dark, e * 4.5, 0, e * (4.4 - p.ear * 0.6), -5.2 + p.nap + p.drag * 0.6, e * 0.8, -2.2);
  if (!facesUs()) {
    oval(c, 0, -0.6, 4.6, 3.2, co.body);
    c.restore();
    return;
  }
  for (const e of SIDES) {
    const x0 = 0.5 + p.look * 0.6 + e * 2;
    const k = Math.min(1, seen(x0 / 4.5));
    if (k < 0.15) continue;
    const x = 4.5 * on(x0 / 4.5);
    oval(c, x, 0, 2.3 * k, 2.4, co.belly);
    if (p.shut < 0.72)
      oval(c, x, 0, 1.6 * k, 1.7 * (1 - p.shut * 0.8), co.accent === "#33313d" ? "#5a5666" : co.accent);
    eye(c, x + 0.1, 0.1, 0.95, p.shut, INK, k);
  }
  const bx = 4.5 * on((0.55 + p.look * 0.6) / 4.5);
  poly(c, "#f2933a", bx - 0.85, 0.9, bx + 0.85, 0.9, bx, 2.8);
  c.restore();
}

const PLUME = [-0.05, 0, 0.42, -0.56, 0.86, -1.02, 0.98, -0.34, 1.14, -0.1, 0.96, 0.3, 0.84, 0.94, 0.4, 0.5] as const;
const PLUMES = [-0.5, 0.5, 0] as const;
const CREST = [-1.4, -0.2, 1] as const;

const phoenix: PetArt = {
  width: 5.4,
  lift: (p) => (1.6 + p.air * 6) * (1 - p.nap * 0.9),
  draw(c, p, co) {
    const { f, e } = p;
    const fly = p.air;
    const strong = lerp(0.6, p.beat, fly) * (1 - p.nap);
    const hover =
      (1.4 + fly * 5.4 + (p.t ? Math.sin(p.t / 380) * 0.8 : 0) - Math.cos(p.flap + 0.5) * strong) * (1 - p.nap * 0.9);
    const y = -5.4 - hover;
    c.save();
    c.translate(0, y);
    c.rotate((fly * 0.12 + p.tip * 0.24) * f);
    const beyond = e < -0.3;
    if (!beyond) phoenixTail(c, p, co);
    for (const x of [-0.6, 1.6]) {
      const tx = (x - 0.5) * lerp(0.9, 1, f) + 0.5 * f - fly * 2 * f;
      stroke(c, co.accent, 0.9, x * f, 2.8, tx, 4.6 - fly * 1);
    }
    if (beyond) phoenixHead(c, p, co);
    if (f < 0.6) phoenixWing(c, p, co, 1);
    soft(c, celShade(co.body, 0.24), BIRD, 0, 0, 4.3 * lerp(0.9, 1, f), 3.7);
    soft(c, co.body, BIRD, -0.2, -0.35, 4 * lerp(0.9, 1, f), 3.4);
    if (!beyond) oval(c, 1.1 * f, 0.9, 2.6, 2.4, co.belly);
    if (beyond) phoenixTail(c, p, co);
    phoenixWing(c, p, co, -1);
    if (!beyond) phoenixHead(c, p, co);
    // Embers drifting off it.
    if (p.t && !lite)
      for (let i = 0; i < 4; i++) {
        const k = (p.t / 1500 + i * 0.25) % 1;
        const r = 0.75 * Math.sin(k * Math.PI);
        oval(c, (-6 - k * 5 - fly * 4) * f + Math.sin(k * 7 + i) * 1.2, 3 - k * 8, r, r, co.accent);
      }
    c.restore();
    const { hx, hy } = mount;
    setMount(hx, hy + y, 3.3, 0, hx - 1 * f, hy + y + 2.8, 2.4, 0.4 * f);
    setBack(-1 * f, y - 2.4, 3.4, -0.3 * f);
    return headMount(hx, hy + y);
  },
};

/** Three tail plumes, licking like flame. */
function phoenixTail(c: Ctx, p: PetPose, co: Coat) {
  const { f, e } = p;
  const rest = Math.max(p.sit, p.lie);
  for (let i = 0; i < 3; i++) {
    const k = PLUMES[i]!;
    const w = p.t ? Math.sin(p.t / 230 + k * 3) * 1.1 + Math.sin(p.flap - 1.4 - i * 0.4) * p.air * p.beat : 0;
    const len = i === 0 ? 9 : i === 1 ? 9.4 : 11;
    const ex = (-3 - len + rest * 2.6) * f + k * 7 * (1 - f) + w * 0.6 * (1 - f);
    const ey = 3 + k * 5 * f + w - p.drag * 1.4 * f + rest * 2 - e * (e > 0 ? 7 : 4);
    c.fillStyle = i === 0 ? co.dark : i === 1 ? co.belly : co.body;
    c.beginPath();
    c.moveTo(-2 * f - (1 - f) * 1.2, -0.8);
    c.quadraticCurveTo(-6 * f + k * 4 * (1 - f) - (1 - f), (-1 + k * 3 + w * 0.4) * f + ey * 0.5 * (1 - f), ex, ey);
    c.quadraticCurveTo(
      -6 * f + k * 4 * (1 - f) + (1 - f),
      (2.6 + k * 2.4 + w * 0.4) * f + ey * 0.5 * (1 - f),
      -1.6 * f + (1 - f) * 1.2,
      2 * f,
    );
    c.fill();
    oval(c, ex + 1 * f, ey - 0.2, 1.1, 0.9, co.accent);
  }
}

/** Long, its last feathers loose like flames. */
const FLAME: Wing = {
  arm: 3.2,
  fore: 5,
  hand: 3.2,
  prim: [8, 9.4, 1.35],
  sec: [7, 7, 1.35],
  slots: 0.8,
  flames: true,
  thick: 1.4,
  rest: 0.06,
  high: 0.92,
};
function phoenixWing(c: Ctx, p: PetPose, co: Coat, side: -1 | 1) {
  const f = p.f;
  // Half open at rest, it never quite settles.
  const open = clamp01(0.4 + p.air + p.stretch * 0.6 + p.hop - Math.max(p.sit, p.lie) * 0.16) * (1 - p.nap);
  onFlank(c, side, f, open, 0.8 * f + side * 2 * (1 - f), -1.6, 0.94, () =>
    feathered(
      c,
      FLAME,
      beating(open, p.flap, lerp(0.3, p.beat, p.air) * (1 - p.nap)),
      side > 0 ? celShade(co.dark, 0.12) : co.dark,
      co.body,
      co.accent,
      side > 0 ? celShade(co.body, 0.16) : co.body,
    ),
  );
}

/** A bird of prey's beak: deep where it leaves the face, hooked over at the end. */
export function hookedBeak(c: Ctx, fill: string, r: number, open: number, size: number) {
  const x0 = atHead(0.82) * r;
  const k = headSide();
  const l = size * r;
  poly(
    c,
    celShade(fill, 0.3),
    x0 - l * 0.2 * (1 - Math.abs(k)) - l * 0.1,
    r * 0.2,
    x0 + l * 0.6 * k + l * 0.16 * (1 - Math.abs(k)),
    r * 0.34 + open,
    x0 - l * 0.04,
    r * 0.52 + open * 0.8,
  );
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(x0 - l * 0.26 * (1 - Math.abs(k) * 0.4), -r * 0.16);
  c.quadraticCurveTo(x0 + l * 0.5 * k, -r * 0.34, x0 + l * 0.82 * k + l * 0.22 * (1 - Math.abs(k)), r * 0.04);
  c.quadraticCurveTo(x0 + l * 0.94 * k, r * 0.3, x0 + l * 0.76 * k, r * 0.62);
  c.quadraticCurveTo(
    x0 + l * 0.6 * k - l * 0.12 * (1 - Math.abs(k)),
    r * 0.34,
    x0 - l * 0.26 * (1 - Math.abs(k) * 0.4),
    r * 0.3,
  );
  c.closePath();
  c.fill();
  if (!lite) oval(c, x0 + l * 0.2 * k, -r * 0.04, r * 0.05, r * 0.04, celShade(fill, 0.5));
}

function phoenixHead(c: Ctx, p: PetPose, co: Coat) {
  const hx = (3 + p.look * 0.4 - p.groom * 2) * p.f;
  const hy =
    -4.6 +
    (p.sniff + p.groom) * 2 +
    p.nap * 1.6 -
    p.look * 0.3 +
    p.e * 1.4 +
    Math.cos(p.flap + 0.5) * p.beat * p.air * 0.6;
  c.save();
  c.translate(hx, hy);
  c.rotate((p.sniff * 0.4 + p.groom * 0.5 + p.nap * 0.3 - p.air * 0.1) * p.f);
  // A crest of flame.
  for (let i = 0; i < 3; i++) {
    const x = CREST[i]! + 0.2 * (1 - p.f);
    const h = i === 1 ? 4.6 : 3.5;
    const w = p.t ? Math.sin(p.t / 140 + x * 2) * 0.5 : 0;
    const trail = p.drag * 1.6 * p.f;
    c.fillStyle = co.accent;
    c.beginPath();
    c.moveTo(x - 0.9, -2.2);
    c.quadraticCurveTo(x - 1 * p.f + w, -2.4 - h * 0.6, x - 0.8 * p.f + w - trail, -2.4 - h + trail * 0.4);
    c.quadraticCurveTo(x + 0.9 + w * 0.5, -2.4 - h * 0.5, x + 0.9, -2.2);
    c.fill();
  }
  tableHead(c, HEADS.phoenix, p, co, 3.5);
  if (headSeen()) hookedBeak(c, co.accent, 3.5, p.yawn, 0.92);
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
}

/** Cenderawasih, the bird of paradise: long golden plumes that open like a fan when it dances. */
const PLUMED: Wing = {
  arm: 2.2,
  fore: 3,
  hand: 1.6,
  prim: [6, 6, 1.05],
  sec: [6, 4.8, 1.05],
  thick: 1.3,
  rest: -0.06,
  high: 0.8,
};
const paradiseBird: PetArt = {
  width: 5.2,
  draw(c, p, co) {
    const { f, e } = p;
    // At rest it shows off now and then: the fan opens on the stretch and the look.
    const rest = Math.max(p.sit, p.lie);
    const show = clamp01(p.stretch + Math.max(0, p.look) * 0.6 + p.shake + p.hop) * (1 - p.nap);
    const y = -5.8 + p.crouch * 1.2 + rest * 0.8 + p.nap * 1.2;
    const sway = p.t ? Math.sin(p.t / 540) : 0;
    const shimmer = show * (p.t ? Math.sin(p.t / 46) * 0.05 : 0);
    const climb = p.air > 0 ? -Math.cos(p.phase) * p.air : 0;
    const beyond = e < -0.3;
    c.save();
    c.translate(0, y);
    c.rotate(climb * 0.2 * f);
    const plumes = () => {
      // Two wire feathers with little discs.
      for (const s of SIDES) {
        const ex = (-11 - p.drag * 2 + s * 0.8) * f + s * 5 * (1 - f);
        const ey = 2.6 + s * 2.2 * f + sway * 1.2 - p.walk * 1.4 + climb * 2 - e * 5;
        arc3(c, co.dark, 0.5, -3 * f, 0.6, -8 * f + s * 3 * (1 - f), (4 + s * 2 + sway) * f - e * 2, ex, ey);
        oval(c, ex, ey, 0.9, 0.9, co.accent);
      }
      // The plumes: soft, layered, spreading.
      for (let i = 0; i < 6; i++) {
        const k = i / 5 - 0.5;
        const way =
          Math.PI * (0.94 + show * 0.2) +
          k * (0.5 + show * 1.3) +
          sway * 0.05 * (i - 2) +
          shimmer * (i % 2 ? 1 : -1) -
          climb * 0.14;
        const l = 9.6 - Math.abs(k) * 2.4 + show * 1.6;
        c.save();
        c.translate(-1.8 * f, 0.2);
        // End on they stand up behind it, or hang down our side of it.
        c.rotate(lerp(e > 0 ? Math.PI * 1.5 + k * 1.6 : Math.PI * 0.5 + k * 1.2, way - p.drag * 0.12, smoothOpen(f)));
        const r = l * lerp(0.75, 1, f);
        // A plume: fine at the root, loose and full toward its end, frayed.
        soft(c, i % 2 ? co.belly : lighten(co.belly, 0.36), PLUME, 0, 0, r * 1.12, 1.5);
        soft(c, "#fffbe8", PLUME, r * 0.62, 0, r * 0.52, 0.72);
        c.restore();
      }
    };
    if (!beyond) plumes();
    // Legs folding in the air and reaching to land.
    const drop = Math.max(0.6, -y - 0.8) - p.air * 1.6;
    for (const x of [-0.6, 1.4]) {
      const at = (x - 0.4) * lerp(1.1, 1, f) + 0.4 * f;
      const tx = at + climb * 1.8 * f;
      if (rest < 1) stroke(c, "#e89a5a", 0.9, at, 2.4, tx, drop);
      oval(c, tx + 0.5 * f, drop + 0.35, 1.3, 0.6, "#e89a5a");
    }
    if (beyond) paradiseHead(c, p, co, show);
    soft(c, celShade(co.body, 0.24), BIRD, 0, 0, 4.1, 3.5);
    soft(c, co.body, BIRD, -0.2, -0.35, 3.85, 3.2);
    const open = show * 0.5 + p.air * (0.9 + Math.sin(p.phase * 3) * 0.7);
    for (const s of SIDES) {
      if (s < 0 && f > 0.6) continue;
      const side = s < 0 ? 1 : -1;
      onFlank(c, side, f, open, 0.6 * f + side * 2.4 * (1 - f), -1, 0.78, () =>
        feathered(
          c,
          PLUMED,
          beating(open, p.phase * 3, p.air),
          celShade(co.dark, 0.14),
          co.dark,
          lighten(co.dark, 0.16),
          co.dark,
        ),
      );
    }
    if (beyond) plumes();
    else paradiseHead(c, p, co, show);
    c.restore();
    const { hx, hy } = mount;
    setMount(hx, hy + y, 3.2, 0, hx - 1 * f, hy + y + 2.6, 2.3, 0.4 * f);
    setBack(-1 * f, y - 2.2, 3.2, -0.25 * f);
    return headMount(hx, hy + y);
  },
};
const smoothOpen = (f: number): number => clamp01(f * 1.5) ** 2 * (3 - 2 * clamp01(f * 1.5));

const PARADISE: Head = {
  ...HEADS["paradise-bird"],
  patches: [
    [0, -34, 0.9, 0.62, 0, "accent"],
    [58, -30, 0.62, 0.5, 0, "accent"],
  ],
};
const crowns = new WeakMap<Coat, Coat>();
/** Its yellow cap and its throat, as a coat for the head alone. */
function crowned(co: Coat, throat: string): Coat {
  let out = crowns.get(co);
  if (!out) crowns.set(co, (out = { ...co, body: "#ffd84e", accent: throat }));
  return out;
}

function paradiseHead(c: Ctx, p: PetPose, co: Coat, show: number) {
  const hx = (2.8 + p.look * 0.5 - p.groom * 1.8) * p.f;
  const hy = -4.2 + (p.sniff + p.groom * 0.7) * 2.6 + p.nap * 1.8 - show * 0.6 + p.crouch * 0.5 + p.e * 1.2;
  c.save();
  c.translate(hx, hy);
  c.rotate((p.sniff * 0.5 + p.groom * 0.5 - show * 0.2 + p.nap * 0.3) * p.f);
  turnHead(p, PARADISE);
  // An emerald throat like velvet, up over the face to its eye.
  const throat = co.accent === "#ffd447" ? "#1f9a68" : co.accent;
  tableHead(c, PARADISE, p, crowned(co, throat), 3.4);
  if (headSeen()) {
    const x0 = atHead(0.8) * 3.4;
    const x1 = atHead(2.1) * 3.4;
    const w = 0.6 * (1 - Math.abs(headSide()) * 0.4);
    poly(c, "#7ea6bc", x0 - w, 0.9, x0 + w, 0.8, x1 - 0.4, 1.4 + p.yawn);
    c.fillStyle = "#b9d6e4";
    c.beginPath();
    c.moveTo(x0 - w, -0.2);
    c.quadraticCurveTo((x0 + x1) / 2, -0.1, x1, 1.3);
    c.quadraticCurveTo((x0 + x1) / 2, 0.9, x0 - w, 0.9);
    c.fill();
  }
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
}

// ---------------------------------------------------------------------------------------------
// Everything else

const frog: PetArt = {
  width: 6.4,
  draw(c, p, co) {
    // Real leaps: gathered on its haunches, a stretch into the air, front feet down first.
    const { f, e } = p;
    turnFace(p, 0.3);
    const { air, crouch } = p;
    const u = p.phase;
    const y = -4.4 + crouch * 0.9 + Math.max(p.nap, p.lie * 0.5) * 0.9;
    const tilt = (air > 0 ? -Math.cos(u) * 0.42 * Math.min(1, air * 2.4) : -p.tip * 0.1) * f;
    const throat = (p.t ? Math.max(0, Math.sin(p.t / 300)) : 0) * (1 - p.walk);
    const beyond = e < -0.3;
    const wide = lerp(0.9, 1, f);
    c.save();
    c.translate(0, y);
    c.rotate(tilt);
    // Hind legs: folded springs that kick out behind as it leaves, and fold again as it comes down.
    const kick = air > 0 ? Math.sin(Math.min(1, u / 2.1) * Math.PI) * 5.2 : 0;
    const legs = () => {
      stroke(
        c,
        celShade(co.body, 0.24),
        2.6,
        -2.8 * f - 2.6 * (1 - f),
        1,
        (-5 - kick * 0.4) * f - 4.4 * (1 - f),
        1.4 + kick * 0.2,
        (-4.4 - kick) * f - 4.6 * (1 - f),
        3.4 + kick * 0.3 * f,
      );
      oval(
        c,
        (-3.8 - kick) * f - 4.6 * (1 - f),
        3.8 + kick * 0.34 * f + kick * 0.4 * (1 - f),
        2.3,
        0.85,
        co.dark,
        kick * 0.1 * f,
      );
      if (f > 0.6) return;
      // The other one, as it comes round.
      stroke(c, celShade(co.body, 0.24), 2.6, 2.6 * (1 - f), 1, 4.6 * (1 - f), 3.4);
      oval(c, 4.6 * (1 - f), 3.8 + kick * 0.4 * (1 - f), 2.3 * (1 - f), 0.85, co.dark);
    };
    if (!beyond) legs();
    vol(c, 0, 0, 5.8 * wide, 4 - crouch * 0.4, co.body);
    if (!beyond) oval(c, 1.2 * f, 1.3, 4, 2.4 + throat * 0.5, co.belly);
    if (f > 0.35) vol(c, -3 * f, 1.1, 2.4 - kick * 0.1, 2.3, co.body);
    // Front feet, tucked back, then reaching to land.
    const reach = air > 0 ? -Math.cos(u) * 2.6 * Math.min(1, air * 2) : 0;
    for (let n = 0; n < 2; n++) {
      const near = n === 1;
      const x = (near ? 2.2 : 3.6) * f + (near ? -2.4 : 2.4) * (1 - f);
      const skin = near ? co.body : celShade(co.body, 0.24);
      const fx = x + reach * f;
      stroke(c, skin, 1.5, x - 0.6 * f, 1.8, fx, 3.8 - air * 0.6);
      oval(c, fx + 0.4 * f, 4 - air * 0.6, 1.5, 0.62, near ? co.dark : celShade(co.dark, 0.2));
    }
    if (beyond) legs();
    for (const s of SIDES) {
      const x = 5.8 * on((1.3 + s * 2.4 + p.look * 0.4) / 5.8) * (beyond ? 0.5 : 1) + (beyond ? s * 2.2 : 0);
      const ey = -3.6 - p.look * 0.2 + p.nap * 0.4 + crouch * 0.3;
      vol(c, x, ey, 2, 2, co.body);
      if (!facesUs()) continue;
      // A gold ring and a pupil lying flat; the lid comes up from below.
      if (p.shut < 0.72) {
        const o = 1 - p.shut;
        oval(c, x + 0.25 * f, ey - 0.1, 1.42, 1.5 * o, INK);
        oval(c, x + 0.25 * f, ey - 0.1, 1.18, 1.26 * o, "#f2c53d");
        c.fillStyle = INK;
        c.beginPath();
        c.roundRect(x + 0.25 * f - 0.86 + p.look * 0.2, ey - 0.1 - 0.56 * o, 1.72, 1.14 * o, 0.54 * o);
        c.fill();
        if (!lite) oval(c, x + 0.7 * f + 0.1, ey - 0.62 * o, 0.26, 0.26 * o, "#ffffff");
      } else arc3(c, celShade(co.dark, 0.3), 0.6, x - 1.1, ey + 0.1, x + 0.2 * f, ey - 0.8, x + 1.3, ey + 0.1);
    }
    if (facesUs()) {
      // Nostrils high up, and the widest mouth of them all.
      for (const s of SIDES) oval(c, 1.6 * ratio + s * 0.55, -1.7, 0.2, 0.16, celShade(co.dark, 0.3));
      const mx = 1.6 * ratio;
      if (p.yawn > 0.1) mouth(c, mx, -0.9, 1.1, p.yawn);
      else arc3(c, celShade(co.dark, 0.3), 0.7, mx - 4.4 + 0.6 * f, -1.2, mx, 1.5, mx + 3.6, -1.2);
    }
    c.restore();
    setMount(1 * f, y - 2.6, 4, tilt, 1.4 * f, y + 1.6, 4, 0);
    setBack(-3.8 * f, y - 1.4, 3, tilt - 0.1 * f);
    return setEyes(1.6 * ratio, y - 3.5, 2.4);
  },
};

const slime: PetArt = {
  width: 6.8,
  draw(c, p, co) {
    // A jelly dome: squash on landing, stretch in the air, a wobble that runs on after a stop.
    const { f } = p;
    turnFace(p, 0.2);
    const wob = p.t ? Math.sin(p.t / 260) * 0.05 * (1 - p.walk) : 0;
    const flat =
      p.crouch * 0.22 +
      p.nap * 0.3 +
      Math.max(p.sit, p.lie * 2.4) * 0.06 -
      p.air * 0.2 +
      wob -
      p.stretch * 0.24 -
      p.hop * 0.2 -
      p.bounce * 0.05 +
      p.pat * 0.08;
    const w = 6.2 * (1 + flat * 0.7);
    const h = 8.6 * (1 - flat);
    // The top trails the way it goes, and runs on when it stops.
    const lean = (p.drag * -1.5 + p.tip * -1.6) * f + p.shake * Math.sin(p.t / 40) * 1.6;
    c.fillStyle = lite ? co.body : celShade(co.body, 0.26);
    slimeDome(c, 0, w, h, lean);
    c.fill();
    if (!lite) {
      c.save();
      c.clip();
      c.fillStyle = co.body;
      slimeDome(c, -0.9, w * 0.96, h * 0.96, lean);
      c.fill();
      // Two bubbles rising through it.
      for (let i = 0; i < 2; i++) {
        const k = p.t ? (p.t / 2600 + i * 0.5) % 1 : 0.3 + i * 0.4;
        oval(c, -2.6 * f + i * 1.8 + Math.sin(k * 6) * 0.4, -0.6 - k * h * 0.8, 0.8 - i * 0.2, 0.8 - i * 0.2, co.belly);
      }
      c.restore();
      oval(c, -w * 0.44 + lean * 0.6, -h * 0.72, 1.4, 0.8, co.belly, -0.6);
    }
    const ey = -h * 0.46 - p.look * 0.4;
    const ex = 1.2 + p.look * 0.4;
    c.save();
    c.translate(lean * 0.4, 0);
    if (facesUs()) {
      // A happy face of darker jelly set in the lighter: it wobbles a beat behind the rest.
      const late = p.t ? Math.sin(p.t / 260 - 1.1) * 0.12 : 0;
      for (const e of SIDES) {
        const at = (ex + e * 1.9) / 6;
        const k = Math.min(1, seen(at));
        if (k < 0.2) continue;
        const x = 6 * on(at);
        const y = ey + late * e;
        cheekOn(c, ex + e * 3.4, ey + 1.5 + late, 0.95, 0.55, 6, celShade(co.body, 0.2));
        if (p.shut > 0.7) arc3(c, co.accent, 0.75, x - k, y - 0.1, x, y + 1, x + k, y - 0.1);
        else {
          oval(c, x, y, 1.02 * k, 1.28 * (1 - p.shut), co.accent);
          if (!lite) oval(c, x + 0.32 * k, y - 0.45, 0.38 * k, 0.4, "#ffffff");
        }
      }
      const mx = 6 * on(ex / 6);
      if (p.yawn > 0.1 || p.wag > 0.75) oval(c, mx, ey + 1.7, 0.85, 0.55 + p.yawn * 0.6, co.accent);
      else arc3(c, co.accent, 0.62, mx - 1, ey + 1.2 + late, mx, ey + 2.4, mx + 1, ey + 1.2 - late);
    }
    c.restore();
    setMount(lean * 0.8, -h * 0.56, h * 0.46, 0, 0.4 * f, -h * 0.2, w * 0.86, 0);
    setBack(-w * 0.4 * f, -h * 0.6, 3.4, -0.4 * f);
    return setEyes(6 * on(ex / 6) + lean * 0.4, ey, 1.8 * seen(ex / 6));
  },
};

function slimeDome(c: Ctx, dx: number, w: number, h: number, lean: number) {
  c.beginPath();
  c.moveTo(-w + dx, 0);
  c.bezierCurveTo(-w * 1.16 + dx, -h * 0.62, -w * 0.7 + lean + dx, -h, lean + dx, -h);
  c.bezierCurveTo(w * 0.7 + lean + dx, -h, w * 1.16 + dx, -h * 0.62, w + dx, 0);
  c.quadraticCurveTo(dx, 1.1, -w + dx, 0);
  c.closePath();
}

const ghost: PetArt = {
  width: 4.6,
  lift: (p) => 3 + p.air * 2,
  draw(c, p, co) {
    const { f } = p;
    turnFace(p, 0.3);
    const float =
      2.8 + p.air * 2 + (p.t ? Math.sin(p.t / 520) * 1.1 + Math.sin(p.flap * 0.5) * 0.7 * p.air : 0) - p.nap * 1.6;
    const y = -float;
    const h = 12.6 * (1 - p.nap * 0.2 + p.stretch * 0.1 - p.lie * 0.08);
    // The hem streams out behind, a beat after the rest of it.
    const drag = (p.drag * 3.6 - p.bounce * 0.2) * f;
    const lean = p.tip * 0.16 * f + p.air * 0.1 * f;
    c.save();
    c.translate(0, y);
    c.rotate(lean);
    c.fillStyle = lite ? co.body : co.dark;
    ghostSheet(c, p, 0, 0, h, drag);
    c.fill();
    if (!lite) {
      c.save();
      c.clip();
      c.fillStyle = co.body;
      ghostSheet(c, p, -1.3, -0.9, h, drag);
      c.fill();
      c.restore();
    }
    // Little arms, up for a boo when it stretches, out behind when it flies.
    const up = p.stretch * 3.4 + p.look * 0.8 + p.hop * 3 + p.groom * 1.6 - p.air * 0.6;
    const ax = lerp(5, 5.4, f);
    vol(c, ax - drag * 0.3, -5.6 - up, 1.6, 1.2, co.body, -0.5);
    vol(c, -ax + 0.6 * f - drag * 0.3, -5.2 - up, 1.6, 1.2, co.body, 0.5);
    const ex = 1.7 + p.look * 0.5;
    const ey = -h * 0.62 - p.look * 0.3;
    if (facesUs()) {
      // Holes in a sheet: tall, empty, a little lopsided, with nothing in them to shine.
      for (const e of SIDES) {
        const k = seen((ex + e * 1.75) / 5.6);
        if (k < 0.2) continue;
        const o = 1 - Math.min(0.88, p.shut);
        oval(c, 5.6 * on((ex + e * 1.75) / 5.6), ey + e * 0.12, 0.92 * Math.min(1, k), 1.62 * o, INK, e * 0.05);
      }
      const k = seen(ex / 5.6);
      if (k > 0.3)
        oval(
          c,
          5.6 * on(ex / 5.6),
          ey + 2.4,
          (0.7 + p.stretch * 0.5) * Math.min(1, k),
          0.8 + p.stretch * 0.8 + p.yawn * 0.6,
          INK,
        );
    }
    c.restore();
    setMount(0.4 * f, y - h * 0.66, 4.6, lean, 0.6 * f, y - h * 0.34, 4.8, 0);
    setBack(-3 * f, y - h * 0.5, 3.6, -0.5 * f);
    return setEyes(5.6 * on(ex / 5.6), y + ey, 1.6 * seen(ex / 5.6));
  },
};

function ghostSheet(c: Ctx, p: PetPose, dx: number, dy: number, h: number, drag: number) {
  const l = -5.3 + 0.3 * p.f;
  const r = 5.3 + 0.3 * p.f;
  c.beginPath();
  c.moveTo(l + dx - drag, -1 + dy);
  c.quadraticCurveTo(-6.4 + 0.2 * p.f + dx, -h + dy, 0.4 * p.f + dx, -h + dy);
  c.quadraticCurveTo(6.4 + 0.2 * p.f + dx, -h + dy, r + dx - drag * 0.6, -1 + dy);
  for (let i = 0; i < 4; i++) {
    const k = (i + 1) / 4;
    const x = lerp(r - drag * 0.6, l - drag, k);
    const px = lerp(r - drag * 0.6, l - drag, k - 0.125);
    const w = p.t ? Math.sin(p.t / 210 + i * 1.3) * (0.7 + p.air * 0.5) : 0;
    c.quadraticCurveTo(px + dx, dy + (i % 2 ? -2.4 : 1.7) + w, x + dx, -1 + dy);
  }
  c.closePath();
}

const jellyfish: PetArt = {
  width: 4.2,
  lift: (p) => 5 + p.air * 2,
  draw(c, p, co) {
    // It swims: a squeeze drives it on, then it drifts with its arms trailing.
    const { f } = p;
    turnFace(p, 0.2);
    const beat = p.flap;
    const s = Math.sin(beat);
    // Quick in, slow out.
    const squeeze = p.t ? Math.max(0, s) ** 0.7 * (1 - p.nap * 0.6) : 0;
    const late = p.t ? Math.sin(beat - 1) : 0;
    const y = -(6.4 + p.air * 2.4 + (p.t ? Math.sin(beat - 0.9) * 1.3 : 0) - p.nap * 0.6 + p.hop * 2);
    const w = 5.4 - squeeze * 0.9 + p.stretch * 0.5;
    const h = 5.8 + squeeze * 0.8;
    c.save();
    c.translate(0, y);
    c.rotate((p.air * 0.42 + p.tip * 0.2) * f);
    const back = p.drag * f;
    for (let i = 0; i < (lite ? 3 : 5); i++) {
      const n = lite ? i * 2 : i;
      const x = -3.2 + n * 1.6;
      const wave = p.t ? Math.sin(p.t / 330 + n * 1.1) * 1.1 : 0;
      const l = 5.6 + (n % 2) * 1.6 - late * 0.9 + p.air * 1.2;
      c.strokeStyle = n % 2 ? co.accent : co.dark;
      c.lineWidth = n % 2 ? 1.5 : 1;
      c.beginPath();
      c.moveTo(x * (1 - squeeze * 0.14), -0.4);
      c.bezierCurveTo(
        x + wave - back * 0.8,
        l * 0.35,
        x - wave - back * 1.8,
        l * 0.7,
        x + wave * 0.5 - back * 3 + late * 0.6,
        l,
      );
      c.stroke();
    }
    c.fillStyle = lite ? co.body : co.dark;
    jellyBell(c, 0, 0, w, h);
    c.fill();
    if (!lite) {
      c.save();
      c.clip();
      c.fillStyle = co.body;
      jellyBell(c, -1, -0.8, w * 0.98, h * 0.98);
      c.fill();
      for (const x of [-2.6, 1.2]) oval(c, x, -4.6, 1, 0.7, co.belly, -0.3);
      c.restore();
    }
    if (facesUs()) {
      // Barely a face: two pinpricks low on the bell and the curve between them.
      for (const e of SIDES) {
        const k = seen((1 + e * 2.3) / 5);
        if (k < 0.2) continue;
        const x = 5 * on((1 + e * 2.3) / 5);
        if (p.shut > 0.7) arc3(c, INK, 0.45, x - 0.6, -1.5, x, -1.1, x + 0.6, -1.5);
        else oval(c, x, -1.5, 0.46 * Math.min(1, k), 0.56, INK);
      }
      const mx = 5 * on(0.2);
      if (p.yawn > 0.1) mouth(c, mx, -1.2, 0.7, p.yawn);
      else arc3(c, INK, 0.42, mx - 0.6, -1.1, mx, -0.6, mx + 0.6, -1.1);
    }
    c.restore();
    setMount(0, y - 2.6, 4, (p.air * 0.42 + p.tip * 0.2) * f, 0, y + 0.2, 4.6, 0);
    setBack(-2.4 * f, y - 3, 3.4, -0.5 * f);
    return setEyes(5 * on(0.2), y - 2.2, 1.6 * seen(0.2));
  },
};

function jellyBell(c: Ctx, dx: number, dy: number, w: number, h: number) {
  c.beginPath();
  c.ellipse(dx, dy - 0.6, w, h, 0, Math.PI, 0);
  for (let i = 0; i < 4; i++) {
    const x = dx + w * (1 - (i + 1) / 2);
    c.quadraticCurveTo(x + w * 0.25, dy + 1.5, x, dy - 0.6);
  }
  c.closePath();
}

const bot: PetArt = {
  width: 5.6,
  lift: (p) => 1 + p.air,
  draw(c, p, co) {
    const { f } = p;
    turnFace(p, 0.12);
    const rest = Math.max(p.sit, p.lie);
    const hover = (p.t ? Math.sin(p.t / 380) * 0.6 + 1.3 : 1.2) * (1 - rest * 0.45) * (1 - p.nap) + p.air * 1.2;
    const y = -5.6 - hover + p.nap * 0.4;
    // A cushion of light instead of legs, brighter as it pushes off.
    if (p.nap < 0.9) {
      const k = (p.t ? 0.8 + 0.2 * Math.sin(p.t / 90) : 1) + Math.abs(p.tip) * 0.3;
      const alpha = c.globalAlpha;
      c.globalAlpha = alpha * 0.4 * (1 - p.nap);
      oval(c, -p.tip * 1.6 * f, -0.7 - hover * 0.3, 3.4 * k, 0.9, "#5ac8ff");
      c.globalAlpha = alpha;
    }
    c.save();
    c.translate(0, y);
    // It leans into its way, and back to brake.
    c.rotate((p.air * 0.1 + p.tip * 0.3 + p.look * -0.1 + p.bounce * 0.04) * f);
    // The aerial whips on a stop; its lamp breathes.
    const whip =
      (p.drag * -2 - p.tip * 2.4) * f + (p.t ? Math.sin(p.t / 640) * 0.4 : 0) + p.shake * Math.sin(p.t / 30) * 2;
    arc3(c, co.dark, 0.9, -0.4 * f, -4.6, -0.4 * f, -6.8, 0.2 * f + whip, -8.4);
    const lit = p.nap > 0.5 ? 0.3 : p.t ? 0.6 + 0.4 * Math.sin(p.t / 300) : 1;
    oval(c, 0.2 * f + whip, -8.8, 1.3, 1.3, lit > 0.6 ? "#ff6a5a" : "#a8443a");
    // Arms on ball joints: a wave when it stretches, trailing as it goes.
    const wave = p.stretch * (1.8 + Math.sin(p.t / 90) * 0.35) + p.hop * 2;
    for (const s of SIDES) {
      c.save();
      c.translate(s * 5, 0.8);
      c.rotate(s * -(0.24 + p.air * 0.3 + (s > 0 ? wave : p.hop * 2)) + p.drag * 0.4 * f);
      stroke(c, co.dark, 1.5, 0, 0, s * 0.5, 3);
      oval(c, s * 0.6, 3.5, 1.2, 1.1, s > 0 ? celShade(co.body, 0.2) : co.body);
      c.restore();
    }
    botShell(c, 0, 0, 1, celShade(co.body, 0.28));
    if (!lite) botShell(c, -0.4, -0.5, 0.94, co.body);
    if (facesUs()) {
      const k = Math.min(1, seen(0.12));
      const px = 5 * on(0.12);
      c.fillStyle = "#1c2230";
      c.beginPath();
      c.roundRect(px - 4 * k, -3.2, 8 * k, 5.4, 2.2 * k);
      c.fill();
      // A face of light: eyes that blink, sweep, and dim to dashes asleep.
      const ex = px + p.look * 1 * f;
      for (const s of SIDES) {
        const open = 1 - Math.min(0.86, p.shut);
        c.fillStyle = co.accent;
        c.beginPath();
        c.roundRect(ex + (s * 1.9 - 0.8) * k, -0.8 - 1.2 * open, 1.6 * k, 2.4 * open, 0.7 * open * k);
        c.fill();
      }
      if (p.nap < 0.5) arc3(c, co.accent, 0.6, ex - 0.8 * k, 0.9, ex, 1.5 + p.yawn, ex + 0.8 * k, 0.9);
      if (!lite)
        for (const x of [-2.6, -1.2]) {
          const at = x * f - 0.5 * (1 - f) + (x + 1.9) * (1 - f);
          oval(c, at, 3.4, 0.5, 0.5, x < -2 ? "#ffc93c" : co.dark);
        }
    } else if (!lite) {
      // Its back: a hatch with two vents.
      for (const vy of [-1.4, 0.2]) stroke(c, co.dark, 0.7, -2, vy, 2, vy);
    }
    c.restore();
    setMount(0, y - 0.6, 4.6, 0, 0.2 * f, y + 4, 4.2, 0);
    setBack(-3 * f, y - 1.6, 3.6, -0.4 * f);
    return setEyes(5 * on(0.12) + p.look * f, y - 0.8, 1.9 * seen(0.12));
  },
};

function botShell(c: Ctx, dx: number, dy: number, k: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(-5.4 * k + dx, -4.6 * k + dy, 10.8 * k, 9.4 * k, 4 * k);
  c.fill();
}

const snail: PetArt = {
  width: 7.4,
  draw(c, p, co) {
    // It creeps like an inchworm: the front reaches while the tail holds, then the tail catches up.
    const { f, e } = p;
    turnFace(p, 0.24);
    const front = clamp(f > 0.2 ? lerp(1, p.feet[0]! / (5 * f), p.walk) : 1, 0.7, 1.4);
    const rear = clamp(f > 0.2 ? lerp(1, p.feet[3]! / (-5 * f), p.walk) : 1, 0.7, 1.4);
    // Bunched up, it stands taller.
    const tall = 1 + (2 - front - rear) * 0.5 * p.walk;
    const wave = Math.sin(p.phase) * p.walk;
    const tuck = p.nap;
    const dy = e * 2.4;
    const beyond = e < -0.3;
    // Side on a long foot with the neck at its end; end on an even mound under the head.
    const to = (side: number, end: number) => lerp(end, side, f);
    c.fillStyle = lite ? co.body : celShade(co.body, 0.2);
    c.beginPath();
    c.moveTo(to(-7.4 * rear, -2.8), -Math.max(0, dy) * f);
    c.quadraticCurveTo(to(-7 * rear, -3), -2.6 * tall, to(-2, -2.2), -3 * tall);
    c.lineTo(to(3.6 * front, -1.9), -3.2 * tall);
    c.quadraticCurveTo(to(5.4 * front, -1.8), -3.6, to(5.6 * front, -1.6), -6.4);
    c.quadraticCurveTo(to(9.4 * front, 2.4), -5.4, to(8.4 * front, 2.8), -0.8);
    c.quadraticCurveTo(to(8 * front, 2.8), 0, to(6.6 * front, 2.4), 0);
    c.closePath();
    c.fill();
    if (!lite) {
      c.save();
      c.clip();
      oval(c, 0, -2.6 * tall, 9.6, 2.4, co.body);
      oval(c, 6.4 * front * f, -4.4, 2.6, 3.6, co.body);
      c.restore();
    }
    const hx = lerp(6.6 * front + p.look * 0.4, 4.6, tuck) * f;
    const hy = lerp(-5.4 + (p.sniff + p.groom * 0.5) * 1.6 - p.pat * 0.4, -2.4, tuck) + dy * (beyond ? 1.9 : 0.6);
    if (beyond) snailHead(c, p, co, hx, hy);
    // The shell, its spiral one fat band, riding on after the foot.
    c.save();
    c.translate(
      -1.6 * f - p.tip * 1.1 * f + (front - rear) * 1.2 * f,
      -7 * (0.85 + 0.15 * tall) - Math.abs(wave) * 0.3 + p.lie * 0.4,
    );
    c.rotate((-0.12 - wave * 0.06 + p.drag * -0.08 - p.tip * 0.12) * f);
    c.scale(lerp(0.8, 1, f), 1);
    vol(c, 0, 0, 5.9, 5.6, co.dark);
    c.strokeStyle = co.accent;
    c.lineWidth = 1.5;
    c.beginPath();
    for (let i = 0; i <= 26; i += lite ? 2 : 1) {
      const at = i * 0.42 + 0.4;
      const r = 0.5 + i * 0.155;
      c.lineTo((Math.cos(at) * r - 0.2) * Math.max(0.3, f), Math.sin(at) * r - 0.2);
    }
    c.stroke();
    c.restore();
    if (!beyond) snailHead(c, p, co, hx, hy);
    setMount(-1.4 * f, -9.6, 3.6, -0.1 * f, hx - 0.2 * f, hy + 1.8, 2.2, 0);
    setBack(-2.4 * f, -10.6, 4, -0.2 * f);
    return setEyes(hx, hy - 1 - 4.4 * (1 - tuck * 0.8), 1.2);
  },
};

function snailHead(c: Ctx, p: PetPose, co: Coat, hx: number, hy: number) {
  c.save();
  c.translate(hx, hy);
  // Stalks: each eye wanders on its own, trails as it goes, drawn in when it sleeps.
  const l = (4.4 + p.look * 0.6) * (1 - p.nap * 0.8);
  const front = facesUs();
  vol(c, 0, 0, 2.9, 2.6, co.body);
  for (let n = 0; n < 2; n++) {
    const e = n === 0 ? 1 : -1;
    const w = p.t ? Math.sin(p.t / 700 + e * 1.4) * 0.5 : 0;
    const lag = (p.drag * 1.7 + p.tip * 1.2) * p.f;
    const x = e * 1.2 + w - lag;
    const y = -1 - l + Math.abs(lag) * 0.3 + p.bounce * 0.2;
    arc3(c, e < 0 ? co.body : celShade(co.body, 0.2), 1.4, e * 0.8, 0, e * 1.1, -l * 0.6, x, y);
    // A snail's eye is a dark bead at the very tip.
    oval(c, x, y, 1.15, 1.15, e < 0 ? lighten(co.body, 0.2) : co.body);
    if (front && p.shut < 0.72) {
      oval(c, x + 0.2 * p.f, y - 0.25, 0.72, 0.72 * (1 - p.shut), INK);
      if (!lite) oval(c, x + 0.45 * p.f, y - 0.5, 0.22, 0.22, "#ffffff");
    } else if (front) arc3(c, INK, 0.45, x - 0.6, y - 0.2, x, y + 0.2, x + 0.6, y - 0.2);
  }
  if (front) {
    // Two short feelers under a small soft mouth.
    for (const e of SIDES)
      if (seen((1 + e * 0.9) / 2.9) > 0.3)
        stroke(
          c,
          celShade(co.body, 0.16),
          0.8,
          2.9 * on((1 + e * 0.9) / 2.9),
          1.2,
          2.9 * on((1 + e * 0.9) / 2.9) + 0.7 * ratio,
          2.3,
        );
    const mx = 2.9 * on(0.3);
    if (p.yawn > 0.1) mouth(c, mx, 0.6, 0.6, p.yawn);
    else arc3(c, celShade(co.body, 0.5), 0.45, mx - 0.8, 0.7, mx, 1.2, mx + 0.8, 0.7);
  }
  c.restore();
}

const bee: PetArt = {
  width: 4.4,
  lift: (p) => 6 * (1 - p.nap),
  draw(c, p, co) {
    // It hovers in a lazy figure of eight, tilts into its flight and lands to sleep.
    const { f, e } = p;
    turnFace(p, 0.24);
    const t = p.t / 1000;
    const up = 1 - p.nap;
    const y = -3.6 - (4.6 + (p.t ? Math.sin(t * 3.4) * 1 : 0) + p.air * 2.4 - p.lie * 1.4) * up;
    const x = p.t ? Math.sin(t * 1.7) * 1.5 * up * (1 - p.air) : 0;
    const slim = lerp(0.72, 1, f);
    c.save();
    c.translate(x * f, y);
    c.rotate((p.air * 0.26 + p.tip * 0.32 + (p.t ? Math.sin(t * 1.7 + 1) * 0.06 : 0) - p.look * 0.12) * f);
    // Wings a blur of two beats; folded on the ground.
    const buzz = p.t ? Math.sin(p.t / 17) : 0.4;
    const beyond = e < -0.3;
    beeWing(c, 0.8 * f + 2 * (1 - f), 0.9, f < 0.6 ? -1 : 1, buzz, p, "rgba(205,228,245,0.75)");
    if (beyond) beeHead(c, p, co);
    // The sting, the fat striped body, clipped bands.
    if (f > 0.3) poly(c, co.dark, -5.6 * f, -0.6, -7.6 * f, 0.2 + p.bounce * 0.2, -5.4 * f, 1.2);
    c.fillStyle = lite ? co.body : celShade(co.body, 0.26);
    c.beginPath();
    c.ellipse(-0.4 * f, 0, 5.7 * slim, 4.1 + p.breath * 0.06, 0, 0, TAU);
    c.fill();
    c.save();
    c.clip();
    if (!lite) oval(c, -0.8, -0.6, 5.4 * slim, 3.8, co.body);
    for (const bx of [-4.4, -1.4]) {
      c.fillStyle = co.dark;
      c.beginPath();
      // End on, the bands ring it.
      c.ellipse(
        bx * f,
        (1 - f) * (bx + 2.4) * (e < 0 ? -1 : 1) * 0.8,
        lerp(4.6, 1.05, f),
        lerp(1, 4.6, f),
        0.06 * f,
        0,
        TAU,
      );
      c.fill();
    }
    c.restore();
    beeWing(c, -0.4 * f - 2 * (1 - f), 1, 1, buzz, p, "rgba(236,246,255,0.92)");
    if (!beyond) beeHead(c, p, co);
    if (!lite)
      for (const lx of [-2, 0.2, 2])
        stroke(c, co.dark, 0.8, lx * f, 3.6, (lx - 0.5 - p.drag * 1.2 - p.tip * 0.8) * f, 4.8);
    c.restore();
    const mx = mount.hx + x * f;
    setMount(mx, y - 0.4, 3.3, 0, mx - 2 * f, y + 0.4, 3.2, 1.4 * f);
    setBack((x - 1.6) * f, y - 2.6, 3.6, 0);
    return headMount(mx, y - 0.4);
  },
};

/** Its two wings a side, hooked together, a blur of beats; laid back along it asleep. */
function beeWing(c: Ctx, x: number, k: number, side: -1 | 1, buzz: number, p: PetPose, fill: string) {
  const up = 1 - p.nap;
  c.save();
  c.translate(x, -2.6);
  c.scale(side, 1);
  const a = lerp(0.2, 1.2 + buzz * 0.42, up) + p.drag * -0.2 * p.f;
  veined(c, a - 0.5, 5 * k, 2.1 * k, fill, "rgba(120,140,170,0.6)");
  veined(c, a, 7.6 * k, 2.7 * k, fill, "rgba(120,140,170,0.7)");
  c.restore();
}

function beeHead(c: Ctx, p: PetPose, co: Coat) {
  const { f, e } = p;
  const t = p.t / 1000;
  const hx = 3.4 * f;
  // Fluffy collar, face, springy feelers.
  if (!lite)
    for (const dy of [-2.2, 0, 2.2]) oval(c, 1.2 * f + dy * 0.8 * (1 - f), dy * f - 1.6 * (1 - f), 1.1, 1.3, co.belly);
  c.save();
  c.translate(hx, -0.4 + e * 0.8);
  const lag = p.drag * 1.5 * f + p.tip * f;
  for (const s of SIDES) {
    const b = p.bounce * 0.5 + (p.t ? Math.sin(t * 5 + s) * 0.2 : 0) + Math.abs(lag) * 0.4;
    arc3(c, co.dark, 0.7, s * 1, -2.8, 0.2 * f + s * 1.4, -4.8, 0.8 * f + s * 1.8 - lag, -5.6 + b);
    oval(c, 0.8 * f + s * 1.8 - lag, -5.6 + b, 0.8, 0.8, co.dark);
  }
  tableHead(c, HEADS.bee, p, co, 3.6);
  c.restore();
  mount.hx = hx;
}

const WHEELS = [
  [-4.2, 2.3],
  [3.2, 2.7],
] as const;
const CRATE = "#d9a05e";

const forklift: PetArt = {
  width: 8,
  draw(c, p, co) {
    // A warehouse truck the size of a cat: wheels that roll, a mast that lifts, a face in the cab.
    const { f, e } = p;
    turnFace(p, 0.15);
    const idle = p.t && p.nap < 0.5 ? Math.sin(p.t / 60) * 0.06 : 0;
    // On its springs: it squats as it sets off, dips as it brakes, and jolts over the joints in the floor.
    const jolt = Math.max(0, Math.sin(p.roll / 9)) ** 12 * 0.8 * p.walk;
    const beyond = e < -0.3;
    c.save();
    c.translate(0, idle - jolt + p.shake * Math.sin(p.t / 30) * 0.5);
    c.rotate((-p.tip * 0.1 + p.shake * Math.sin(p.t / 34) * 0.05) * f);
    if (beyond || f > 0.5) forks(c, p, co);
    // Counterweight and body.
    const w = lerp(8.6, 12.2, f);
    const mid = -0.9 * f;
    for (let n = 0; n < (lite ? 1 : 2); n++) {
      c.fillStyle = n === 0 && !lite ? celShade(co.body, 0.3) : co.body;
      c.beginPath();
      c.roundRect(mid - w / 2 - n * 0.4, -7.6 - n * 0.5, w, 6, 2);
      c.fill();
    }
    c.fillStyle = co.dark;
    c.beginPath();
    c.roundRect(mid - w / 2, -3.2, w, 1.6, 0.6);
    c.fill();
    // The overhead guard and a lamp on it.
    stroke(c, co.dark, 1.1, -4.6 * f - 3.8 * (1 - f), -7.6, -3.6, -14, 3.5, -14, 4.4 * f + 3.8 * (1 - f), -7.8);
    const blink = p.nap > 0.5 ? 0 : p.t ? (Math.sin(p.t / 190) > 0 ? 1 : 0) : 1;
    oval(c, -0.4 * f, -15, 1.2, 0.9, blink ? "#ffb02e" : "#a8651c");
    if (blink) oval(c, -0.4 * f, -15, 2.2, 1.7, "rgba(255,176,46,0.25)");
    // The driver is the truck: a round screen face in the cab.
    const hy = -10.2 - p.look * 0.2 + p.nap * 0.7 + p.tip * 0.5;
    vol(c, 0, hy, 3.9, 3.3, "#eef2f7");
    const front = facesUs();
    const ex = 3.9 * on(0.15) + p.look * 0.6 * f;
    if (front) {
      const k = Math.min(1, seen(0.15));
      oval(c, 0.5 * ratio, hy + 0.1, 3 * k, 2.3, "#1c2230");
      for (const s of SIDES) {
        const open = 1 - Math.min(0.86, p.shut);
        c.fillStyle = "#7df0c0";
        c.beginPath();
        c.roundRect(ex + (s * 1.2 - 0.55) * k, hy - 0.2 - 0.9 * open, 1.1 * k, 1.8 * open, 0.5 * open * k);
        c.fill();
      }
      arc3(c, "#7df0c0", 0.5, ex - 0.6 * k, hy + 1.1, ex, hy + 1.6, ex + 0.6 * k, hy + 1.1);
    }
    c.restore();
    // Wheels, turning with the ground.
    for (const [x0, r] of WHEELS) {
      const x = x0 * lerp(0.95, 1, f) + (1 - f) * 0.6;
      const thin = lerp(0.45, 1, f);
      oval(c, x, -r, r * thin, r, "#23262f");
      oval(c, x, -r, r * 0.52 * thin, r * 0.52, co.accent);
      if (lite) continue;
      for (let i = 0; i < 3; i++) {
        const at = p.roll / r + (i * TAU) / 3;
        stroke(c, "#23262f", 0.6, x, -r, x + Math.cos(at) * r * 0.5 * thin, -r + Math.sin(at) * r * 0.5);
      }
    }
    if (!beyond && f <= 0.5) forks(c, p, co);
    setMount(0, -10.8, 3.8, 0, 0.2 * f, -7.4, 3.4, 0);
    setBack(-5 * f, -9.4, 3.2, 0);
    return setEyes(ex, hy - 0.2, 1.2);
  },
};

/** Mast, carriage, forks and the crate, up while it stretches or shows its crate, low on the move. */
function forks(c: Ctx, p: PetPose, co: Coat) {
  const { f, e } = p;
  const raise = Math.min(1, p.stretch + Math.max(0, p.look) * 0.7 + p.hop) * 6 + p.walk * 0.8;
  const deep = e * 2;
  const mast = f > 0.5 ? 0 : 1;
  for (const s of SIDES) {
    const x = 6.15 * f + s * (0.75 * f + 2.6 * (1 - f));
    stroke(c, co.dark, 1.2, x, -1.6 + deep, x, mast ? -8 : -13.6);
  }
  if (!mast) stroke(c, co.dark, 1, 6.15 * f - 0.75, -13.4, 6.15 * f + 0.75, -13.4);
  // The load jumps a little on the forks.
  const y = -1.7 - raise + deep;
  stroke(c, "#6a7384", 1.4, 7.6 * f, y - 3.6, 7.6 * f, y);
  stroke(c, "#6a7384", 1.2, 7.4 * f - 1.6 * (1 - f), y, 12.6 * f + 1.6 * (1 - f), y);
  const x = 10.6 * f - 2.2;
  const by = y - 4.6 - Math.max(0, -p.bounce) * 0.5;
  c.fillStyle = celShade(CRATE, 0.28);
  c.fillRect(x, by, 4.4, 4);
  c.fillStyle = CRATE;
  c.fillRect(x, by, 3.6, 3.3);
  c.fillStyle = "#f2dcb4";
  c.fillRect(x + 1.4, by, 0.9, 3.3);
}

/** The kinds up to 2.47; `figure-pets-all.ts` has every one. */
export const FIRST_PETS = {
  cat,
  dog,
  duck,
  bot,
  rabbit,
  fox,
  penguin,
  slime,
  frog,
  turtle,
  owl,
  ghost,
  dragon,
  snail,
  chick,
  hamster,
  hedgehog,
  capybara,
  axolotl,
  jellyfish,
  phoenix,
  corgi,
  lamb,
  raccoon,
  "red-panda": redPanda,
  panda,
  otter,
  bee,
  komodo,
  forklift,
  "paradise-bird": paradiseBird,
} satisfies Partial<Record<Species, PetArt>>;
