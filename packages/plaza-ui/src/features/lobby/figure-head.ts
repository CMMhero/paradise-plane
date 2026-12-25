import type {
  LobbyAvatar,
  LobbyBeard,
  LobbyBrows,
  LobbyCheeks,
  LobbyEars,
  LobbyEyes,
  LobbyFacing,
  LobbyHair,
  LobbyMouth,
  LobbyNose,
} from "@plaza/contracts";
import { alpha, ball, lighten, lum, shade } from "./figure-kit";
import { PACK_BROWS, PACK_CHEEKS, PACK_EYES, PACK_HAIR, PACK_MOUTHS } from "./figure-head-packs";
import { LIVE_HAIR_STILL } from "./figure-livelooks";
import { MORE_HAIR } from "./figure-more";
import { LOOK46_HAIR } from "./figure-more-looks";
import { OFFICE_BROWS, OFFICE_CHEEKS, OFFICE_EYES, OFFICE_HAIR, OFFICE_MOUTHS, officeBeards } from "./figure-office";

/**
 * The head's own parts for the character model (`figure-draw.ts`): hair, the drawn face (eyes,
 * irises, brows, nose, mouth, face extras, facial hair) and ears. Everything here is painted into
 * the head sprite once per look, facing and blink, so it may use gradients and clips freely; none
 * of it runs per frame.
 *
 * Hair (phase 3): every style is a hairline plus pieces. The hairline is a smoothed curve in head
 * radii, one for the front and one for the profile, and the hair over the skull is the head grown
 * by the style's volume with everything below that curve cut away. So the hair always follows the
 * head (round or blob) and the hairline sits where a real one would: high on a slick-back, down to
 * the brows under a fringe, framing the cheeks for long hair. On top of the fill go a soft shadow
 * on the skin under the hairline, strands that flow from the parting, a layered sheen and a thin
 * darker rim, so the hair reads as soft volume, not a plastic helmet. Pieces (`back`, `top`,
 * `front`) add the hanging hair, buns, crests and locks.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;

export function dot(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

// ---------------------------------------------------------------------------------------------
// Hair

/** One head's hair, worked out once per sprite. */
export type Hair = {
  r: number;
  shape: LobbyAvatar["shape"];
  facing: LobbyFacing;
  /** -1 facing left, 1 otherwise: profiles are written facing right and mirrored by this. */
  side: number;
  sideways: boolean;
  /** A hat covers the crown: what sticks up through it is left out. */
  capped: boolean;
  base: string;
  light: string;
  dark: string;
  deep: string;
  /** The layered highlight. */
  sheen: string;
  /** Strand lines (see-through in the chunky cel look: hair has no thin lines). */
  strand: string;
  /** The flat shade that splits hair into big locks. */
  lock: string;
  /**
   * The second flat tone, kept close to the hair colour (a touch lighter on dark hair, darker on
   * light hair): it marks where locks part at the tips, never a pale patch.
   */
  tone: string;
  /** The skull cap's fill: lit from the upper left. */
  fill: CanvasGradient | string;
  /** Hanging hair behind the head: a shade deeper toward the ends. */
  hang: CanvasGradient | string;
  /** Soft shadow the hair throws on the skin. */
  shadow: string;
  /** The skin under it, where a style shows the scalp. */
  skin: string;
};

type Texture = "straight" | "wavy" | "curly" | "coily" | "buzz" | "locs" | "rows" | "slick";

export type HairStyle = {
  /** Front hairline, viewer's right temple to left temple, as x, y pairs in head radii. */
  line: readonly number[];
  /** Side-on hairline facing right, forehead to nape; worked out from `line` when left out. */
  profile?: readonly number[];
  /** How far down the back of the head the hair reaches, seen from behind. */
  nape: number;
  /** How far the hair stands off the skull, in head radii. */
  vol: number;
  texture: Texture;
  /** Where the strands part (x in head radii); 0 is a middle parting. */
  part?: number;
  /** The hairline is cut in points (spikes, pixie wisps), not smoothed. */
  sharp?: boolean;
  /** The skull hair is a thin layer the skin shows through (buzz cuts, shaved sides). */
  thin?: boolean;
  /** Behind the head; seen from behind it hangs over the head instead when `overFromBehind`. */
  back?: (c: Ctx, h: Hair) => void;
  overFromBehind?: boolean;
  /** Sticks up above the skull; left out under a covering hat. */
  top?: (c: Ctx, h: Hair) => void;
  /** Over the forehead and cheeks, after the cap (not from behind). */
  front?: (c: Ctx, h: Hair) => void;
};

/** A mirrored hairline from half of one: right temple to the middle, then the same back out. */
export function sym(...half: number[]): number[] {
  const out = half.slice();
  for (let i = half.length - 4; i >= 0; i -= 2) out.push(-half[i]!, half[i + 1]!);
  return out;
}

/** Moves to (or lines to) the first point and runs a soft curve through the rest (midpoint quadratics). */
function smooth(c: Ctx, pts: readonly number[], r: number, mx: number, sharp: boolean, start: boolean, locks = false) {
  const n = pts.length / 2;
  if (start) c.moveTo(pts[0]! * r * mx, pts[1]! * r);
  else c.lineTo(pts[0]! * r * mx, pts[1]! * r);
  if (locks && !sharp && n >= 3) {
    // A fringe of chunky locks: each stretch of the hairline bulges down into a rounded lock,
    // the locks meeting in small notches.
    for (let i = 1; i < n; i++) {
      const x0 = pts[(i - 1) * 2]! * r * mx;
      const y0 = pts[(i - 1) * 2 + 1]! * r;
      const x1 = pts[i * 2]! * r * mx;
      const y1 = pts[i * 2 + 1]! * r;
      const len = Math.hypot(x1 - x0, y1 - y0);
      const dip = Math.min(r * 0.16, len * 0.42);
      c.quadraticCurveTo((x0 + x1) / 2 + (x1 - x0) * 0.12, (y0 + y1) / 2 + dip, x1, y1);
    }
    return;
  }
  if (sharp || n < 3) {
    for (let i = 1; i < n; i++) c.lineTo(pts[i * 2]! * r * mx, pts[i * 2 + 1]! * r);
    return;
  }
  for (let i = 1; i < n - 1; i++) {
    const x = pts[i * 2]! * r * mx;
    const y = pts[i * 2 + 1]! * r;
    const nx = pts[i * 2 + 2]! * r * mx;
    const ny = pts[i * 2 + 3]! * r;
    c.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  c.lineTo(pts[(n - 1) * 2]! * r * mx, pts[(n - 1) * 2 + 1]! * r);
}

/** The skull grown by `vol`: the outer edge of the hair over it. */
function outerPath(c: Ctx, h: Hair, vol: number) {
  const { r } = h;
  const g = r * (1 + vol);
  c.beginPath();
  if (h.shape === "blob") c.roundRect(-g, -g - r * vol * 0.4, g * 2, g * 2, g * 0.62);
  else c.arc(0, -r * vol * 0.4, g, 0, TAU);
}

const profiles = new WeakMap<HairStyle, readonly number[]>();

/**
 * The side-on hairline from the front one. Side on the face only turns a little (both eyes still
 * show), so the front hairline slides toward the face and narrows, and the hair then runs round
 * the back of the head, behind the ear, down to the nape.
 */
export function profileOf(st: HairStyle): readonly number[] {
  if (st.profile) return st.profile;
  let out = profiles.get(st);
  if (out) return out;
  const pts: number[] = [];
  for (let i = 0; i < st.line.length; i += 2) pts.push(st.line[i]! * 0.72 + 0.24, st.line[i + 1]!);
  const ly = st.line[st.line.length - 1]!;
  const low = Math.max(ly, st.nape * 0.55);
  pts.push(-0.62, Math.max(low, 0.18), -0.86, Math.max(st.nape, low + 0.1), -1.05, st.nape + 0.05);
  out = pts;
  profiles.set(st, out);
  return out;
}

/** The hairline's points and mirror for this view. */
function lineOf(st: HairStyle, h: Hair): { pts: readonly number[]; mx: number } {
  return h.sideways ? { pts: profileOf(st), mx: h.side } : { pts: st.line, mx: 1 };
}

/** Styles whose hairline is cut into chunky fringe locks (not buzz cuts, rows or slicked hair). */
const locky = (st: HairStyle) => !st.thin && st.texture !== "buzz" && st.texture !== "rows" && st.texture !== "slick";

/** Everything above and behind the hairline, as one closed path (to fill or clip). */
function hairRegion(c: Ctx, st: HairStyle, h: Hair, dy = 0) {
  const { r } = h;
  const { pts, mx } = lineOf(st, h);
  const n = pts.length / 2;
  const fx = pts[0]! * mx;
  const lx = pts[(n - 1) * 2]! * mx;
  const ly = pts[(n - 1) * 2 + 1]!;
  c.beginPath();
  c.moveTo(fx * r * 3, pts[1]! * r + dy);
  c.save();
  c.translate(0, dy);
  smooth(c, pts, r, mx, st.sharp === true, false, locky(st));
  c.restore();
  // A profile closes round the back of the head; a front view round the far temple.
  const ex = h.sideways ? -mx * r * 3 : lx * r * 3;
  c.lineTo(ex, ly * r + dy);
  c.lineTo(ex, -r * 3);
  c.lineTo(fx * r * 3, -r * 3);
  c.closePath();
}

/** The strands on the skull cap, from the parting out to the hairline. */
function strands(c: Ctx, st: HairStyle, h: Hair) {
  const { r } = h;
  const { pts, mx } = lineOf(st, h);
  const n = pts.length / 2;
  const px = h.sideways ? -h.side * 0.15 * r : (st.part ?? 0) * r;
  const py = -r * 1.02;
  if (st.texture === "buzz" || st.texture === "rows") return;
  c.fillStyle = h.lock;
  if (st.texture === "curly" || st.texture === "coily") {
    // Curls read from the bumpy outline (`curlRim`), not from spots on the cap.
    return;
  }
  // Big locks: two or three angular wedges of shade fanning from the parting to the hairline,
  // splitting the cap into a few chunky sculpted pieces.
  const wave = st.texture === "wavy" ? r * 0.08 : 0;
  c.beginPath();
  for (const t of LOCK_AT) {
    const i = Math.min(n - 1, Math.max(1, Math.round(t * (n - 1))));
    const tx = pts[i * 2]! * r * mx;
    const ty = pts[i * 2 + 1]! * r;
    const nx = pts[(i - 1) * 2]! * r * mx;
    const ny = pts[(i - 1) * 2 + 1]! * r;
    const bx = (tx + nx) / 2;
    const by = (ty + ny) / 2;
    const cx = (px + bx) / 2 + (bx - px) * 0.2 + wave;
    const cy = Math.min(py, by) - r * 0.02;
    c.moveTo(px + (bx - px) * 0.18, py + (by - py) * 0.18);
    c.quadraticCurveTo(cx, cy, bx - r * 0.09, by + r * 0.02);
    c.lineTo(bx + r * 0.09, by + r * 0.02);
    c.quadraticCurveTo(cx + r * 0.06, cy + r * 0.04, px + (bx - px) * 0.18, py + (by - py) * 0.18);
  }
  c.fill();
}

/** Where the locks part at the nape seen from behind, x in head radii. */
const BACK_TIPS = [-0.5, -0.05, 0.42] as const;

/** Where along the hairline the lock wedges land (0 one temple, 1 the other). */
const LOCK_AT = [0.3, 0.55, 0.8] as const;

/** Bumps round the crown of curly hair, in radians from the viewer's left round the top. */
const CURL_RIM = [3.3, 3.75, 4.2, 4.65, 5.1, 5.55, 6.0] as const;

/** Curly hair's outline: a few bumps in the hair colour round the crown, under the cap's edge. */
function curlRim(c: Ctx, st: HairStyle, h: Hair) {
  const { r } = h;
  const g = r * (1 + st.vol) - r * 0.06;
  const cy = -r * st.vol * 0.4;
  c.fillStyle = h.fill;
  c.beginPath();
  for (const a of CURL_RIM) {
    const x = Math.cos(a) * g;
    const y = cy + Math.sin(a) * g;
    c.moveTo(x + r * 0.2, y);
    c.arc(x, y, r * 0.2, 0, TAU);
  }
  c.fill();
}

/**
 * Where locks part at the tips: short wedges up from the hair's lower edge at `xs`, `len` tall and
 * `w` wide at the base, in the second tone. Adds to the current path.
 */
function tipParts(c: Ctx, xs: readonly number[], bottom: number, len: number, w: number) {
  for (const x of xs) {
    c.moveTo(x - w / 2, bottom);
    c.quadraticCurveTo(x - w * 0.1, bottom - len * 0.5, x + w * 0.15, bottom - len);
    c.quadraticCurveTo(x + w * 0.1, bottom - len * 0.45, x + w / 2, bottom);
    c.closePath();
  }
}

/** Stipple for buzz cuts and shaved sides, in head radii. */
const STIPPLE = [
  -0.7, -0.3, -0.5, -0.55, -0.2, -0.7, 0.1, -0.72, 0.4, -0.62, 0.65, -0.38, -0.85, 0.05, 0.85, 0.02, -0.35, -0.35, 0,
  -0.48, 0.32, -0.4, -0.6, -0.08, 0.6, -0.12,
] as const;

/** The cel highlight: one flat, chunky lit band on the crown, no gloss streaks. */
function sheen(c: Ctx, h: Hair, cx: number, cy: number, rad: number, a0: number, a1: number) {
  c.lineCap = "round";
  c.strokeStyle = alpha(h.sheen, 0.22);
  c.lineWidth = h.r * 0.16;
  c.beginPath();
  c.arc(cx, cy, rad, a0, a1);
  c.stroke();
}

/** The hair over the skull: shadow on the skin, the fill, strands, sheen and rim. */
function capHair(c: Ctx, st: HairStyle, h: Hair) {
  const { r } = h;
  c.save();
  outerPath(c, h, st.vol);
  c.clip();
  if (h.facing === "up") {
    // From behind: the whole back of the head, down to the nape, with a whorl at the crown.
    const y = st.nape * r;
    c.beginPath();
    // Short hair is cut higher by the ears and lowest in the middle; long hair falls level.
    const up = st.nape < 0.7 ? 0.3 : 0;
    c.moveTo(-r * 3, y - r * up);
    c.lineTo(-r * 1.1, y - r * up);
    c.quadraticCurveTo(-r * 0.55, y + r * 0.2, 0, y + r * 0.2);
    c.quadraticCurveTo(r * 0.55, y + r * 0.2, r * 1.1, y - r * up);
    c.lineTo(r * 3, y - r * up);
    c.lineTo(r * 3, -r * 3);
    c.lineTo(-r * 3, -r * 3);
    c.closePath();
    if (st.thin) c.globalAlpha = 0.85;
    c.fillStyle = h.fill;
    c.fill();
    c.globalAlpha = 1;
    c.clip();
    if (st.texture === "rows") rows(c, h, true);
    else if (st.texture === "buzz" || st.thin) stipple(c, h);
    else if (st.texture === "curly" || st.texture === "coily") strands(c, st, h);
    else {
      // From behind: one plain mass flowing down from the crown, parted into locks only at its
      // tips by a few short wedges a touch off the hair colour.
      c.fillStyle = h.tone;
      c.beginPath();
      tipParts(
        c,
        BACK_TIPS.map((x) => x * r),
        y + r * 0.2,
        r * 0.55,
        r * 0.22,
      );
      c.fill();
    }
    c.restore();
    return;
  }
  // The hair's soft shadow on the forehead, just under the hairline.
  hairRegion(c, st, h, r * 0.07);
  c.fillStyle = h.shadow;
  c.fill();
  hairRegion(c, st, h);
  if (st.thin) c.globalAlpha = 0.82;
  c.fillStyle = h.fill;
  c.fill();
  c.globalAlpha = 1;
  c.clip();
  if (st.texture === "buzz" || st.thin) stipple(c, h);
  if (st.texture === "rows") rows(c, h, false);
  else strands(c, st, h);
  if (!st.thin) {
    const tilt = h.sideways ? -h.side * r * 0.12 : -r * 0.05;
    sheen(c, h, tilt, -r * 0.05, r * 0.78, Math.PI * 1.1, Math.PI * 1.46);
  }
  // A crisp hairline: a thin deeper edge just inside it, no rim round the outside.
  c.strokeStyle = alpha(h.deep, 0.35);
  c.lineWidth = 0.7;
  c.beginPath();
  const { pts, mx } = lineOf(st, h);
  smooth(c, pts, r, mx, st.sharp === true, true, locky(st));
  c.stroke();
  c.restore();
}

function stipple(c: Ctx, h: Hair) {
  c.fillStyle = alpha(h.deep, 0.35);
  for (let i = 0; i < STIPPLE.length; i += 2) {
    c.fillRect(STIPPLE[i]! * h.r - 0.3, STIPPLE[i + 1]! * h.r - 0.3, 0.6, 0.6);
  }
}

/** Cornrows: rows of little plaits from the hairline back. */
function rows(c: Ctx, h: Hair, fromBehind: boolean) {
  const { r } = h;
  c.lineCap = "round";
  for (let i = -3; i <= 3; i++) {
    const x0 = i * r * (fromBehind ? 0.22 : 0.24);
    c.strokeStyle = alpha(h.deep, 0.6);
    c.lineWidth = 0.6;
    c.beginPath();
    c.moveTo(x0 * 1.1, fromBehind ? -r * 0.9 : -r * 0.55);
    c.quadraticCurveTo(x0 * 1.35, -r * 0.2, x0 * (fromBehind ? 0.55 : 1.4), fromBehind ? r * 0.5 : -r * 1.2);
    c.stroke();
    c.strokeStyle = alpha(h.light, 0.55);
    c.lineWidth = 0.5;
    for (let k = 0; k < 5; k++) {
      const t = k / 5;
      const y = fromBehind ? -r * 0.85 + t * r * 1.3 : -r * 0.6 - t * r * 0.55;
      const x = x0 * (fromBehind ? 1.1 - t * 0.5 : 1.1 + t * 0.3) + r * 0.09;
      c.beginPath();
      c.moveTo(x - r * 0.08, y - 0.5);
      c.lineTo(x, y + 0.3);
      c.stroke();
    }
  }
}

/** Where the partings of a crest start, seen head on or from behind. */
const crestRoot = (view: "front" | "side" | "back") => (view === "back" ? 0.2 : -0.6);

/** Where the hanging locks part at their tips, across the hair's width (0 one side, 1 the other). */
const HANG_TIPS = [0.3, 0.52, 0.72] as const;
const HANG_TIPS_FRONT = [0.12, 0.88] as const;

/** Paints a closed path as hanging hair: a flat fill split into three chunky locks by wedges of shade. */
function hangPaint(c: Ctx, h: Hair, x0: number, x1: number, y0: number, y1: number) {
  c.fillStyle = h.hang;
  c.fill();
  c.save();
  c.clip();
  // The locks part only at the ends: a few short wedges up from the tips, a touch off the hair
  // colour. Head on, the body hides the middle, so they sit at the edges that show.
  c.fillStyle = h.tone;
  c.beginPath();
  const w = x1 - x0;
  const len = Math.min((y1 - y0) * 0.32, h.r * 0.6);
  tipParts(
    c,
    (h.facing === "down" ? HANG_TIPS_FRONT : HANG_TIPS).map((k) => x0 + w * k),
    y1 + 1,
    len,
    w * 0.09,
  );
  c.fill();
  c.restore();
}

/**
 * Hair hanging behind the head from the crown down to `bottom`, `width` radii either side, its
 * ends cut `ends` ("blunt", "soft" round, "wavy", "points" for layers).
 */
export function hang(c: Ctx, h: Hair, bottom: number, width: number, ends: "blunt" | "soft" | "wavy" | "points") {
  const { r } = h;
  const shift = h.sideways ? -h.side * r * 0.22 : 0;
  const w = width * r;
  const b = bottom * r;
  c.beginPath();
  c.moveTo(shift - w, -r * 0.1);
  c.arc(shift, -r * 0.1, w, Math.PI, TAU);
  c.lineTo(shift + w * (ends === "wavy" ? 1.04 : 1), b - r * 0.3);
  if (ends === "blunt") {
    c.quadraticCurveTo(shift + w, b, shift + w - r * 0.25, b);
    c.lineTo(shift - w + r * 0.25, b);
    c.quadraticCurveTo(shift - w, b, shift - w, b - r * 0.3);
  } else if (ends === "soft") {
    c.quadraticCurveTo(shift + w * 0.9, b + r * 0.08, shift, b + r * 0.1);
    c.quadraticCurveTo(shift - w * 0.9, b + r * 0.08, shift - w, b - r * 0.3);
  } else {
    const k = ends === "wavy" ? 6 : 7;
    for (let i = 0; i <= k; i++) {
      const x = shift + w - (2 * w * i) / k;
      const y = b + (i % 2 === 0 ? 0 : ends === "wavy" ? -r * 0.12 : -r * 0.2);
      if (ends === "wavy") c.quadraticCurveTo(x + w / k, y + r * 0.14, x, y);
      else c.lineTo(x, y);
    }
    c.lineTo(shift - w, b - r * 0.3);
  }
  c.closePath();
  hangPaint(c, h, shift - w, shift + w, -r * 0.2, b);
}

/** A round mass of hair (bun, pom, curl): fill, a swirl and a glint. */
export function knot(c: Ctx, h: Hair, x: number, y: number, rad: number) {
  c.beginPath();
  c.arc(x, y, rad, 0, TAU);
  c.fillStyle = h.fill;
  c.fill();
  // One chunky fold: a flat wedge in the second tone wrapping round the lower right.
  c.fillStyle = h.tone;
  c.beginPath();
  c.arc(x, y, rad, Math.PI * -0.1, Math.PI * 0.75);
  c.quadraticCurveTo(x + rad * 0.25, y + rad * 0.2, x + rad * 0.98, y - rad * 0.1);
  c.fill();
}

/** A hair tie: a small band in an accent colour. */
export function tie(c: Ctx, x: number, y: number, w: number, rot: number) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.fillStyle = "#e5533d";
  c.beginPath();
  c.roundRect(-w / 2, -1, w, 2, 1);
  c.fill();
  c.fillStyle = "rgba(255,255,255,0.45)";
  c.fillRect(-w / 2 + 0.4, -0.8, w * 0.4, 0.6);
  c.restore();
}

/** A tail of hair (ponytail, pigtail) hanging from (x, y), `len` long, swinging `rot`. */
export function tail(c: Ctx, h: Hair, x: number, y: number, len: number, w: number, rot: number) {
  const { r } = h;
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.beginPath();
  c.moveTo(-w * 0.45, 0);
  c.bezierCurveTo(-w * 1.15, len * 0.35, -w * 0.7, len * 0.8, 0, len);
  c.bezierCurveTo(w * 0.7, len * 0.8, w * 1.15, len * 0.35, w * 0.45, 0);
  c.closePath();
  hangPaint(c, h, -w, w, 0, len);
  c.restore();
  void r;
}

/** A plait: alternating lobes down from (x, y). */
export function braid(c: Ctx, h: Hair, x: number, y: number, len: number, w: number) {
  const n = 5;
  const step = len / n;
  for (let i = 0; i < n; i++) {
    const yy = y + i * step + step / 2;
    const off = (i % 2 === 0 ? -1 : 1) * w * 0.12;
    c.beginPath();
    c.ellipse(x + off, yy, w * (0.5 - i * 0.04), step * 0.62, off * 0.08, 0, TAU);
    c.fillStyle = h.fill;
    c.fill();
    c.strokeStyle = alpha(h.deep, 0.55);
    c.lineWidth = 0.6;
    c.stroke();
    c.strokeStyle = alpha(h.sheen, 0.6);
    c.lineWidth = 0.6;
    c.beginPath();
    c.moveTo(x + off - w * 0.2, yy - step * 0.25);
    c.lineTo(x + off + w * 0.05, yy + step * 0.1);
    c.stroke();
  }
  tie(c, x, y + len + 0.6, w * 0.7, 0);
}

/** Spiky tufts round the crown. */
export function spikes(c: Ctx, h: Hair, angles: readonly number[], reach: number, base: number) {
  const { r } = h;
  const tilt = h.sideways ? -h.side * 0.35 : 0;
  c.beginPath();
  for (const a0 of angles) {
    const a = a0 + tilt;
    c.moveTo(Math.cos(a - 0.32) * r * base, Math.sin(a - 0.32) * r * base);
    c.quadraticCurveTo(
      Math.cos(a - 0.08) * r * reach * 0.85,
      Math.sin(a - 0.08) * r * reach * 0.85,
      Math.cos(a) * r * reach,
      Math.sin(a) * r * reach,
    );
    c.quadraticCurveTo(
      Math.cos(a + 0.1) * r * reach * 0.82,
      Math.sin(a + 0.1) * r * reach * 0.82,
      Math.cos(a + 0.32) * r * base,
      Math.sin(a + 0.32) * r * base,
    );
  }
  c.fillStyle = h.fill;
  c.fill();
  c.strokeStyle = alpha(h.deep, 0.45);
  c.lineWidth = 0.7;
  c.stroke();
}

const SPIKE_ANGLES = [-2.7, -2.2, -1.75, -1.3, -0.85, -0.4] as const;
const CURL_RING = [-2.95, -2.55, -2.15, -1.78, -1.4, -1.02, -0.62, -0.22] as const;
const AFRO_RING = [-3.0, -2.35, -1.7, -1.05, -0.4, 0.25, 0.9, 2.25] as const;

/** Lumpy round mass (curls, afro): circles round a ring, then the middle filled. */
export function puff(c: Ctx, h: Hair, cy: number, ring: number, bump: number, angles: readonly number[]) {
  const { r } = h;
  c.beginPath();
  for (const a of angles) {
    const x = Math.cos(a) * r * ring;
    const y = cy + Math.sin(a) * r * ring;
    c.moveTo(x + r * bump, y);
    c.arc(x, y, r * bump, 0, TAU);
  }
  c.moveTo(r * ring, cy);
  c.arc(0, cy, r * ring, 0, TAU);
  c.fillStyle = h.hang;
  c.fill();
}

const HAIRLINE_SHORT = sym(0.97, 0.06, 0.88, -0.26, 0.66, -0.4, 0.44, -0.38, 0.24, -0.47, 0, -0.44);
const SLEEK = sym(0.96, 0.02, 0.82, -0.36, 0.55, -0.55, 0.26, -0.62, 0, -0.62);
const HIGH = sym(0.95, -0.06, 0.76, -0.46, 0.45, -0.64, 0.15, -0.7, 0, -0.7);

/** A plait laid over the crown from ear to ear: fat strands crossing left over right, each lit on its upper side. */
function haloBraid(c: Ctx, h: Hair) {
  const { r } = h;
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * (1.03 + (i / n) * 0.94);
    const s = i % 2 ? 1 : -1;
    // Fattest over the crown, tucked away thin behind the ears.
    const k = r * (0.8 + 0.3 * Math.sin((i / n) * Math.PI));
    c.save();
    c.translate(Math.cos(a) * r * 0.99, Math.sin(a) * r * 0.99);
    c.rotate(a + Math.PI / 2 + s * 0.5);
    c.beginPath();
    c.ellipse(0, 0, k * 0.27, k * 0.165, 0, 0, TAU);
    c.fillStyle = shade(h.base, -0.12);
    c.fill();
    c.beginPath();
    c.ellipse(-k * 0.02, -k * 0.03, k * 0.235, k * 0.125, 0, 0, TAU);
    c.fillStyle = i % 2 ? h.fill : h.tone;
    c.fill();
    c.beginPath();
    c.ellipse(-k * 0.06, -k * 0.07, k * 0.1, k * 0.03, 0, 0, TAU);
    c.fillStyle = alpha(h.sheen, 0.45);
    c.fill();
    c.restore();
  }
}

/** Cropped ends: short tapered tufts of shade from `x0` to `x1`, so a brush of hair is not a plain block. */
function bristles(c: Ctx, h: Hair, x0: number, x1: number, y: number, len: number) {
  c.fillStyle = h.lock;
  c.beginPath();
  for (let i = 0; i <= 6; i++) {
    const x = x0 + ((x1 - x0) * i) / 6;
    const foot = y + len * (i % 2 ? 0.9 : 0.4);
    c.moveTo(x, y - len);
    c.quadraticCurveTo(x + len * 0.55, y - len * 0.2, x + len * 0.1, foot);
    c.quadraticCurveTo(x - len * 0.05, y - len * 0.3, x, y - len);
  }
  c.fill();
}

/** A piece laid over the skull cap, seen from every side (the cap would otherwise hide it). */
export function overCap(draw: (c: Ctx, h: Hair) => void): Pick<HairStyle, "front" | "back" | "overFromBehind"> {
  return {
    front: draw,
    overFromBehind: true,
    back(c, h) {
      if (h.facing === "up") draw(c, h);
    },
  };
}

/** The short sides of a fade, shared by the cuts that keep their length on top. */
const FADE = sym(0.95, -0.12, 0.8, -0.44, 0.42, -0.6, 0, -0.62);

/**
 * Draws in head radii, the side views mirrored so that +x is always the face. Pieces built this way
 * are one filled shape from the hairline to the top, so nothing floats above or behind the skull.
 */
export function inHeadUnits(c: Ctx, h: Hair, draw: (view: "front" | "side" | "back") => void) {
  c.save();
  c.scale(h.sideways ? h.side * h.r : h.r, h.r);
  draw(h.sideways ? "side" : h.facing === "up" ? "back" : "front");
  c.restore();
}

/** Fills the current path (in head radii) as hair. No rim: no other hair or hat has one. */
export function fillHair(c: Ctx, h: Hair) {
  c.closePath();
  c.save();
  c.scale(1 / (h.sideways ? h.side * h.r : h.r), 1 / h.r);
  c.fillStyle = h.fill;
  c.fill();
  c.restore();
}

/**
 * Where a cut parts into locks: each curve (from, control, to, in head radii) is a tapered wedge of shade, wide in
 * its middle and gone at both ends, with a lit edge on the light's side. Without them a crop is one plain block.
 */
export function combLines(
  c: Ctx,
  h: Hair,
  ...curves: readonly (readonly [number, number, number, number, number, number])[]
) {
  for (const [fill, shift, wide] of [
    [alpha(h.sheen, 0.2), -0.07, 0.075],
    [h.lock, 0, 0.06],
  ] as const) {
    c.fillStyle = fill;
    c.beginPath();
    for (const [x0, y0, cx, cy, x1, y1] of curves) {
      c.moveTo(x0 + shift, y0);
      c.quadraticCurveTo(cx + shift - wide, cy, x1 + shift, y1);
      c.quadraticCurveTo(cx + shift + wide, cy, x0 + shift, y0);
    }
    c.fill();
  }
}

/** Small round curls packed into one mass: the outline is the outer arc of each. */
function curlMass(c: Ctx, h: Hair) {
  inHeadUnits(c, h, (view) => {
    const low = view === "back" ? -0.05 : -0.5;
    c.beginPath();
    c.moveTo(-0.96, view === "front" ? -0.3 : 0);
    for (const [cx, cy, x, y] of [
      [-1.2, -0.55, -0.9, -0.74],
      [-1.02, -1.12, -0.56, -1.06],
      [-0.48, -1.46, -0.1, -1.2],
      [0.18, -1.5, 0.46, -1.12],
      [0.98, -1.24, 0.88, -0.76],
      [1.2, -0.56, 0.96, view === "front" ? -0.3 : view === "side" ? -0.45 : 0],
    ] as const)
      c.quadraticCurveTo(cx, cy, x, y);
    // The ragged lower edge, curl by curl.
    for (let i = 1; i <= 6; i++) c.quadraticCurveTo(0.96 - (i - 0.5) * 0.32, low + 0.16, 0.96 - i * 0.32, low);
    fillHair(c, h);
  });
}

/** A low rounded brush on top, narrower than the skull so the short sides show. */
function crewTop(c: Ctx, h: Hair) {
  inHeadUnits(c, h, (view) => {
    c.beginPath();
    if (view === "side") {
      c.moveTo(-0.92, -0.35);
      c.bezierCurveTo(-0.98, -0.95, -0.4, -1.12, 0.2, -1.14);
      c.bezierCurveTo(0.7, -1.24, 0.98, -0.95, 0.88, -0.6);
      c.quadraticCurveTo(0.2, -0.7, -0.92, -0.35);
    } else {
      c.moveTo(-0.88, -0.5);
      c.bezierCurveTo(-0.92, -1.0, -0.55, -1.16, 0, -1.17);
      c.bezierCurveTo(0.55, -1.16, 0.92, -1.0, 0.88, -0.5);
      c.quadraticCurveTo(0, view === "back" ? -0.1 : -0.76, -0.88, -0.5);
    }
    fillHair(c, h);
    combLines(
      c,
      h,
      [-0.5, -0.86, -0.5, -0.96, -0.46, -1.02],
      [-0.2, -0.9, -0.2, -1.0, -0.16, -1.06],
      [0.1, -0.9, 0.1, -1.0, 0.14, -1.06],
      [0.4, -0.86, 0.4, -0.96, 0.44, -1.02],
    );
  });
}

/** A crisp, squared-off line-up: straight hairline, hard corners, pointed sideburns. */
function lineUp(c: Ctx, h: Hair) {
  inHeadUnits(c, h, (view) => {
    c.beginPath();
    if (view === "front") {
      c.moveTo(-0.98, 0.14);
      c.bezierCurveTo(-1.12, -0.7, -0.75, -1.1, 0, -1.11);
      c.bezierCurveTo(0.75, -1.1, 1.12, -0.7, 0.98, 0.14);
      c.lineTo(0.8, -0.2);
      c.lineTo(0.72, -0.66);
      c.lineTo(-0.72, -0.66);
      c.lineTo(-0.8, -0.2);
    } else if (view === "side") {
      c.moveTo(-0.92, 0.36);
      c.bezierCurveTo(-1.18, -0.5, -0.8, -1.1, 0, -1.11);
      c.bezierCurveTo(0.5, -1.11, 0.82, -0.95, 0.9, -0.66);
      c.lineTo(-0.3, -0.64);
      c.lineTo(-0.36, 0.18);
      c.lineTo(-0.52, 0.08);
      c.lineTo(-0.56, -0.32);
      c.lineTo(-0.7, -0.26);
      c.lineTo(-0.78, 0.36);
    } else {
      c.moveTo(-0.84, 0.46);
      c.lineTo(-0.96, 0.1);
      c.bezierCurveTo(-1.12, -0.7, -0.75, -1.1, 0, -1.11);
      c.bezierCurveTo(0.75, -1.1, 1.12, -0.7, 0.96, 0.1);
      c.lineTo(0.84, 0.46);
      c.lineTo(0.5, 0.32);
      c.lineTo(-0.5, 0.32);
    }
    fillHair(c, h);
    if (view !== "back")
      combLines(
        c,
        h,
        [-0.5, -0.7, -0.52, -0.9, -0.36, -1.04],
        [-0.1, -0.7, -0.1, -0.9, 0, -1.08],
        [0.32, -0.7, 0.36, -0.88, 0.36, -1.02],
      );
  });
}

/** 360 waves: ripples lying flat on the scalp, clipped to the hair so no edge floats. */
function waves(c: Ctx, h: Hair) {
  inHeadUnits(c, h, (view) => {
    c.beginPath();
    c.arc(0, 0, 0.99, Math.PI, 0);
    if (view === "back") {
      c.lineTo(0.9, 0.36);
      c.lineTo(-0.9, 0.36);
    } else c.quadraticCurveTo(0, -1.16, -0.99, 0);
    c.clip();
    c.lineCap = "round";
    const cy = view === "back" ? -0.55 : -1.08;
    // Three broad ripples in the second tone: they read at lobby size where fine rings blur.
    c.strokeStyle = h.tone;
    c.lineWidth = 0.13;
    for (let ring = 1; ring <= 3; ring++) {
      c.beginPath();
      for (let k = 0; k <= 48; k++) {
        const a = (k / 48) * Math.PI * 2;
        const rad = ring * 0.36 + Math.sin(k * 1.7) * 0.03;
        c.lineTo(Math.cos(a) * rad * 1.2, cy + Math.sin(a) * rad * 0.8);
      }
      c.stroke();
    }
  });
}

/** A jagged ridge running from the forehead over the crown and down the back. */
function fauxHawk(c: Ctx, h: Hair) {
  if (h.capped) return;
  inHeadUnits(c, h, (view) => {
    c.beginPath();
    if (view === "side") {
      c.moveTo(0.88, -0.56);
      for (const [x, y] of [
        [1.04, -1.34],
        [0.62, -1.18],
        [0.5, -1.56],
        [0.14, -1.24],
        [-0.14, -1.52],
        [-0.38, -1.14],
        [-0.72, -1.28],
        [-0.8, -0.9],
        [-1.1, -0.8],
        [-0.98, -0.45],
        [-1.12, -0.1],
        [-0.9, 0.05],
      ] as const)
        c.lineTo(x, y);
      c.bezierCurveTo(-0.95, -0.55, -0.5, -0.92, 0.1, -0.94);
      c.quadraticCurveTo(0.55, -0.92, 0.88, -0.56);
    } else {
      // Head on (or from behind) the ridge is a crest of curved tufts, leaning in to its peak and fading into the crop.
      const foot = view === "back" ? 0.42 : -0.5;
      c.moveTo(-0.44, foot - 0.12);
      c.quadraticCurveTo(-0.62, -0.86, -0.66, -1.24);
      c.quadraticCurveTo(-0.46, -1.2, -0.38, -1.12);
      c.quadraticCurveTo(-0.4, -1.4, -0.3, -1.6);
      c.quadraticCurveTo(-0.14, -1.5, -0.08, -1.38);
      c.quadraticCurveTo(0, -1.62, 0.2, -1.78);
      c.quadraticCurveTo(0.24, -1.52, 0.24, -1.38);
      c.quadraticCurveTo(0.38, -1.44, 0.54, -1.42);
      c.quadraticCurveTo(0.46, -1.24, 0.46, -1.1);
      c.quadraticCurveTo(0.58, -1.1, 0.7, -1.02);
      c.quadraticCurveTo(0.6, -0.8, 0.44, foot - 0.12);
      c.quadraticCurveTo(0, foot + 0.12, -0.44, foot - 0.12);
    }
    fillHair(c, h);
    if (view === "side") {
      combLines(
        c,
        h,
        [0.6, -0.9, 0.7, -1.1, 0.88, -1.18],
        [0.1, -1.04, 0.2, -1.24, 0.38, -1.34],
        [-0.4, -0.96, -0.36, -1.14, -0.22, -1.3],
      );
    } else
      combLines(
        c,
        h,
        [-0.2, -0.62, -0.32, -0.96, -0.26, -1.34],
        [0.04, -0.6, 0, -1.0, 0.1, -1.46],
        [0.26, -0.62, 0.32, -0.9, 0.36, -1.16],
      );
  });
}

/** One roll swept up off the forehead and back over the crown. */
function pompadour(c: Ctx, h: Hair) {
  if (h.capped) return;
  inHeadUnits(c, h, (view) => {
    c.beginPath();
    if (view === "side") {
      c.moveTo(-0.9, 0.3);
      c.bezierCurveTo(-1.2, -0.55, -0.95, -1.12, -0.35, -1.26);
      c.bezierCurveTo(0.25, -1.75, 1.3, -1.8, 1.28, -1.12);
      c.quadraticCurveTo(1.24, -0.76, 0.88, -0.58);
      c.bezierCurveTo(0.4, -0.72, -0.1, -0.6, -0.3, -0.2);
      c.quadraticCurveTo(-0.55, 0.3, -0.9, 0.3);
    } else if (view === "back") {
      c.moveTo(-0.98, 0.2);
      c.bezierCurveTo(-1.16, -0.8, -0.72, -1.58, 0, -1.58);
      c.bezierCurveTo(0.72, -1.58, 1.16, -0.8, 0.98, 0.2);
      c.quadraticCurveTo(0, 0.7, -0.98, 0.2);
    } else {
      // The roll stands highest over one eye and falls away to the other side; the sides are combed flat.
      c.moveTo(-0.98, -0.1);
      c.bezierCurveTo(-1.08, -0.5, -1.06, -0.78, -0.94, -0.94);
      c.bezierCurveTo(-1.12, -1.44, -0.5, -1.82, 0.12, -1.72);
      c.bezierCurveTo(0.72, -1.64, 1.08, -1.32, 0.96, -0.92);
      c.bezierCurveTo(1.06, -0.74, 1.08, -0.5, 0.98, -0.1);
      c.quadraticCurveTo(0.86, -0.56, 0.6, -0.62);
      c.quadraticCurveTo(0, -0.74, -0.6, -0.62);
      c.quadraticCurveTo(-0.86, -0.56, -0.98, -0.1);
    }
    fillHair(c, h);
    if (view === "side") {
      combLines(
        c,
        h,
        [0.86, -0.74, 1.14, -1.5, 0.35, -1.46],
        [0.5, -0.8, 0.55, -1.3, -0.3, -1.1],
        [0, -0.75, -0.2, -1.05, -0.75, -0.8],
      );
    } else if (view === "back") {
      combLines(
        c,
        h,
        [-0.5, -1.35, -0.75, -0.6, -0.4, 0.2],
        [0, -1.45, 0, -0.6, 0, 0.3],
        [0.5, -1.35, 0.75, -0.6, 0.4, 0.2],
      );
    } else {
      combLines(
        c,
        h,
        [-0.62, -0.68, -0.98, -1.3, -0.3, -1.52],
        [-0.2, -0.74, -0.56, -1.3, 0.16, -1.5],
        [0.24, -0.74, 0, -1.2, 0.56, -1.36],
        [0.62, -0.66, 0.5, -1.0, 0.86, -1.1],
      );
    }
  });
}

export const HAIR: Record<Exclude<LobbyHair, "none">, HairStyle> = {
  ...PACK_HAIR,
  ...MORE_HAIR,
  ...LOOK46_HAIR,
  ...OFFICE_HAIR,
  ...LIVE_HAIR_STILL,
  buzz: {
    line: sym(0.95, -0.12, 0.78, -0.46, 0.4, -0.62, 0, -0.64),
    nape: 0.42,
    vol: 0.01,
    texture: "buzz",
    thin: true,
  },
  short: { line: HAIRLINE_SHORT, nape: 0.5, vol: 0.07, texture: "straight", part: 0.25 },
  side: {
    line: [
      0.97, 0.05, 0.86, -0.36, 0.6, -0.6, 0.4, -0.7, 0.2, -0.5, -0.15, -0.36, -0.55, -0.24, -0.86, -0.02, -0.97, 0.1,
    ],
    nape: 0.5,
    vol: 0.08,
    texture: "straight",
    part: 0.42,
  },
  spiky: {
    line: [
      0.96, -0.02, 0.8, -0.32, 0.6, -0.26, 0.42, -0.5, 0.2, -0.3, 0, -0.52, -0.2, -0.3, -0.42, -0.5, -0.6, -0.26, -0.8,
      -0.32, -0.96, -0.02,
    ],
    nape: 0.45,
    vol: 0.08,
    texture: "straight",
    sharp: true,
    top(c, h) {
      spikes(c, h, SPIKE_ANGLES, 1.42, 0.82);
    },
  },
  curly: {
    line: sym(0.98, 0.2, 0.9, -0.12, 0.78, -0.3, 0.6, -0.36, 0.42, -0.3, 0.24, -0.4, 0, -0.34),
    nape: 0.65,
    vol: 0.14,
    texture: "curly",
    back(c, h) {
      puff(c, h, -h.r * 0.16, 0.98, 0.27, CURL_RING);
    },
  },
  long: {
    line: sym(0.86, 0.95, 0.8, 0.3, 0.74, -0.12, 0.54, -0.42, 0.22, -0.56, 0.05, -0.62, 0, -0.56),
    nape: 1.1,
    vol: 0.08,
    texture: "straight",
    overFromBehind: true,
    back(c, h) {
      hang(c, h, h.facing === "up" ? 1.75 : 1.5, 1.12, "soft");
    },
  },
  bob: {
    line: sym(0.86, 0.62, 0.8, 0.0, 0.74, -0.22, 0.5, -0.24, 0.25, -0.28, 0, -0.26),
    nape: 0.8,
    vol: 0.1,
    texture: "straight",
    overFromBehind: true,
    back(c, h) {
      hang(c, h, 0.82, 1.16, "blunt");
    },
  },
  ponytail: {
    line: SLEEK,
    nape: 0.55,
    vol: 0.04,
    texture: "straight",
    overFromBehind: true,
    back(c, h) {
      const { r } = h;
      if (h.facing === "up") {
        tail(c, h, 0, r * 0.15, r * 1.35, r * 0.42, 0);
        tie(c, 0, r * 0.2, r * 0.38, 0);
      } else if (h.facing === "down") {
        tail(c, h, r * 0.55, -r * 0.35, r * 1.25, r * 0.34, -0.3);
      } else {
        tail(c, h, -h.side * r * 0.8, -r * 0.3, r * 1.3, r * 0.36, h.side * 0.3);
        tie(c, -h.side * r * 0.8, -r * 0.27, r * 0.3, h.side * 0.3);
      }
    },
  },
  bun: {
    line: SLEEK,
    nape: 0.5,
    vol: 0.04,
    texture: "straight",
    top(c, h) {
      const { r } = h;
      knot(c, h, h.sideways ? -h.side * r * 0.3 : 0, -r * 1.02, r * 0.42);
    },
  },
  afro: {
    line: sym(0.94, 0.4, 0.86, 0.02, 0.74, -0.28, 0.5, -0.4, 0.22, -0.36, 0, -0.42),
    nape: 0.85,
    vol: 0.2,
    texture: "coily",
    back(c, h) {
      const { r } = h;
      puff(c, h, -r * 0.25, 1.2, 0.42, AFRO_RING);
    },
  },
  mohawk: {
    line: sym(0.95, -0.2, 0.78, -0.5, 0.4, -0.66, 0, -0.68),
    nape: 0.4,
    vol: 0.0,
    texture: "buzz",
    thin: true,
    ...overCap((c, h) => {
      if (h.capped) return;
      inHeadUnits(c, h, (view) => {
        c.beginPath();
        if (view === "side") {
          // A fan of plumes from the forehead to the nape, raked back.
          c.moveTo(0.72, -0.66);
          c.quadraticCurveTo(0.98, -1.1, 0.78, -1.62);
          c.quadraticCurveTo(0.56, -1.5, 0.44, -1.36);
          c.quadraticCurveTo(0.44, -1.66, 0.2, -1.9);
          c.quadraticCurveTo(0.04, -1.72, -0.04, -1.5);
          c.quadraticCurveTo(-0.16, -1.74, -0.46, -1.84);
          c.quadraticCurveTo(-0.5, -1.6, -0.48, -1.38);
          c.quadraticCurveTo(-0.72, -1.5, -1.02, -1.46);
          c.quadraticCurveTo(-0.96, -1.22, -0.84, -1.04);
          c.quadraticCurveTo(-1.08, -1.02, -1.32, -0.86);
          c.quadraticCurveTo(-1.16, -0.7, -1.02, -0.56);
          c.quadraticCurveTo(-1.2, -0.42, -1.3, -0.16);
          c.quadraticCurveTo(-1.08, -0.06, -0.92, 0.1);
          c.bezierCurveTo(-0.92, -0.5, -0.5, -0.9, 0.72, -0.66);
        } else {
          const foot = view === "back" ? 0.5 : -0.46;
          c.moveTo(-0.24, foot - 0.1);
          c.bezierCurveTo(-0.36, -0.9, -0.42, -1.2, -0.38, -1.52);
          c.quadraticCurveTo(-0.24, -1.5, -0.16, -1.42);
          c.quadraticCurveTo(-0.14, -1.72, 0.06, -1.98);
          c.quadraticCurveTo(0.18, -1.72, 0.18, -1.46);
          c.quadraticCurveTo(0.28, -1.54, 0.4, -1.56);
          c.bezierCurveTo(0.42, -1.2, 0.36, -0.9, 0.24, foot - 0.1);
          c.quadraticCurveTo(0, foot + 0.16, -0.24, foot - 0.1);
        }
        fillHair(c, h);
        if (view === "side")
          combLines(
            c,
            h,
            [0.4, -0.8, 0.5, -1.1, 0.42, -1.4],
            [0.02, -0.84, 0.04, -1.2, -0.05, -1.54],
            [-0.32, -0.78, -0.4, -1.1, -0.48, -1.4],
            [-0.6, -0.62, -0.76, -0.84, -0.86, -1.06],
          );
        else
          combLines(
            c,
            h,
            [-0.1, crestRoot(view), -0.16, -1.0, -0.16, -1.46],
            [0.12, crestRoot(view), 0.16, -1.0, 0.18, -1.5],
          );
      });
    }),
  },
  fringe: {
    line: sym(0.98, 0.3, 0.9, -0.12, 0.78, -0.2, 0.55, -0.18, 0.4, -0.22, 0.2, -0.17, 0, -0.21),
    nape: 0.6,
    vol: 0.09,
    texture: "straight",
    overFromBehind: true,
    back(c, h) {
      hang(c, h, 0.7, 1.12, "blunt");
    },
  },
  wavy: {
    line: sym(0.88, 0.9, 0.84, 0.25, 0.76, -0.12, 0.55, -0.38, 0.25, -0.5, 0.06, -0.6, 0, -0.54),
    nape: 1.0,
    vol: 0.12,
    texture: "wavy",
    overFromBehind: true,
    back(c, h) {
      hang(c, h, h.facing === "up" ? 1.45 : 1.25, 1.2, "wavy");
    },
  },
  pigtails: {
    line: sym(0.96, 0.05, 0.84, -0.3, 0.6, -0.4, 0.3, -0.48, 0.06, -0.62, 0, -0.55),
    nape: 0.55,
    vol: 0.06,
    texture: "straight",
    back(c, h) {
      const { r } = h;
      for (const s of SIDES) {
        if (h.sideways && s === h.side) continue;
        const x = h.sideways ? -h.side * r * 0.6 : s * r * 0.98;
        tail(c, h, x, r * 0.05, r * 1.05, r * 0.36, h.sideways ? h.side * 0.35 : -s * 0.32);
        tie(c, x, r * 0.08, r * 0.3, h.sideways ? h.side * 0.35 : -s * 0.32);
      }
    },
  },
  braids: {
    line: sym(0.96, 0.08, 0.84, -0.32, 0.6, -0.44, 0.3, -0.52, 0.05, -0.64, 0, -0.56),
    nape: 0.55,
    vol: 0.06,
    texture: "straight",
    back(c, h) {
      const { r } = h;
      for (const s of SIDES) {
        if (h.sideways && s === h.side) continue;
        const x = h.sideways ? -h.side * r * 0.55 : s * r * 0.9;
        braid(c, h, x, r * 0.2, r * 1.25, r * 0.36);
      }
    },
  },
  locs: {
    line: sym(0.94, 0.3, 0.86, -0.08, 0.7, -0.32, 0.45, -0.42, 0.2, -0.46, 0, -0.5),
    nape: 0.9,
    vol: 0.12,
    texture: "locs",
    overFromBehind: true,
    back(c, h) {
      const { r } = h;
      const shift = h.sideways ? -h.side * r * 0.22 : 0;
      c.lineCap = "round";
      for (let i = 0; i < LOCS.length; i++) {
        const x = shift + LOCS[i]! * r;
        const len = r * (h.facing === "up" ? 1.25 : 1.05) + (i % 3) * r * 0.08;
        c.strokeStyle = h.deep;
        c.lineWidth = r * 0.26;
        c.beginPath();
        c.moveTo(x * 0.8, -r * 0.4);
        c.quadraticCurveTo(x * 1.08, r * 0.2, x * 1.05, len);
        c.stroke();
        c.strokeStyle = h.base;
        c.lineWidth = r * 0.19;
        c.stroke();
        c.strokeStyle = alpha(h.sheen, 0.45);
        c.lineWidth = r * 0.05;
        c.beginPath();
        c.moveTo(x * 0.8 - r * 0.04, -r * 0.2);
        c.quadraticCurveTo(x * 1.08 - r * 0.04, r * 0.2, x * 1.05 - r * 0.04, len * 0.7);
        c.stroke();
      }
    },
  },
  cornrows: {
    line: HIGH,
    nape: 0.5,
    vol: 0.03,
    texture: "rows",
  },
  undercut: {
    line: sym(0.95, -0.15, 0.78, -0.46, 0.4, -0.62, 0, -0.64),
    nape: 0.42,
    vol: 0.01,
    texture: "buzz",
    thin: true,
    front(c, h) {
      const { r } = h;
      const s = h.sideways ? h.side : 1;
      c.beginPath();
      c.moveTo(-s * r * 0.8, -r * 0.5);
      c.quadraticCurveTo(-s * r * 0.75, -r * 1.12, s * r * 0.05, -r * 1.1);
      c.quadraticCurveTo(s * r * 0.75, -r * 1.02, s * r * 0.92, -r * 0.38);
      c.quadraticCurveTo(s * r * 0.6, -r * 0.5, s * r * 0.3, -r * 0.42);
      c.quadraticCurveTo(-s * r * 0.2, -r * 0.62, -s * r * 0.8, -r * 0.5);
      c.closePath();
      lockPaint(c, h);
      sheen(c, h, 0, -r * 0.2, r * 0.75, Math.PI * 1.2, Math.PI * 1.5);
    },
  },
  pixie: {
    line: [
      0.96, 0.05, 0.82, -0.28, 0.6, -0.4, 0.4, -0.3, 0.2, -0.36, 0, -0.2, -0.25, -0.24, -0.5, -0.12, -0.72, -0.22, -0.9,
      -0.04, -0.97, 0.12,
    ],
    nape: 0.5,
    vol: 0.08,
    texture: "straight",
    part: 0.45,
    sharp: true,
  },
  curtains: {
    line: [
      0.98, 0.42, 0.9, 0.02, 0.7, -0.24, 0.4, -0.44, 0.12, -0.62, 0.02, -0.66, -0.02, -0.66, -0.12, -0.62, -0.4, -0.44,
      -0.7, -0.24, -0.9, 0.02, -0.98, 0.42,
    ],
    nape: 0.6,
    vol: 0.09,
    texture: "straight",
  },
  "space-buns": {
    line: sym(0.96, 0.05, 0.84, -0.3, 0.58, -0.48, 0.28, -0.56, 0.05, -0.66, 0, -0.58),
    nape: 0.5,
    vol: 0.04,
    texture: "straight",
    top(c, h) {
      const { r } = h;
      for (const s of SIDES) {
        if (h.sideways && s === h.side) continue;
        knot(c, h, h.sideways ? -h.side * r * 0.25 : s * r * 0.62, -r * 0.92, r * 0.34);
      }
    },
  },
  quiff: {
    line: HIGH,
    nape: 0.45,
    vol: 0.06,
    texture: "slick",
    top(c, h) {
      const { r } = h;
      const s = h.sideways ? h.side : 1;
      c.beginPath();
      c.moveTo(-s * r * 0.55, -r * 0.78);
      c.quadraticCurveTo(-s * r * 0.2, -r * 1.42, s * r * 0.48, -r * 1.24);
      c.quadraticCurveTo(s * r * 0.78, -r * 1.1, s * r * 0.62, -r * 0.62);
      c.quadraticCurveTo(s * r * 0.1, -r * 0.9, -s * r * 0.55, -r * 0.78);
      c.closePath();
      lockPaint(c, h);
    },
  },
  slick: { line: HIGH, nape: 0.48, vol: 0.03, texture: "slick" },
  // Looks pack (p243).
  bowl: {
    line: sym(0.99, -0.02, 0.8, -0.12, 0.5, -0.14, 0.2, -0.15, 0, -0.15),
    nape: 0.3,
    vol: 0.16,
    texture: "straight",
  },
  mullet: {
    line: HAIRLINE_SHORT,
    nape: 0.9,
    vol: 0.08,
    texture: "straight",
    overFromBehind: true,
    back(c, h) {
      const { r } = h;
      for (const s of SIDES) {
        if (h.sideways && s === h.side) continue;
        const x = h.sideways ? -h.side * r * 0.75 : s * r * 0.85;
        const out = h.sideways ? -h.side : s;
        for (let i = 0; i < 3; i++)
          tail(c, h, x, r * (0.1 + i * 0.12), r * (1.2 - i * 0.2), r * 0.3, -out * (0.2 + i * 0.35));
      }
      if (h.facing === "up") hang(c, h, 1.6, 0.7, "points");
    },
  },
  shag: {
    line: sym(0.97, 0.45, 0.86, 0.0, 0.74, -0.14, 0.56, -0.26, 0.4, -0.14, 0.2, -0.32, 0, -0.2),
    nape: 0.85,
    vol: 0.16,
    texture: "wavy",
    sharp: true,
    overFromBehind: true,
    back(c, h) {
      hang(c, h, 1.05, 1.3, "points");
    },
  },
  "low-bun": {
    line: sym(0.96, 0.12, 0.84, -0.3, 0.5, -0.5, 0.2, -0.56, 0, -0.7),
    nape: 0.55,
    vol: 0.04,
    texture: "straight",
    overFromBehind: true,
    back(c, h) {
      const { r } = h;
      if (h.sideways) knot(c, h, -h.side * r * 1.05, r * 0.45, r * 0.45);
      else if (h.facing === "up") knot(c, h, 0, r * 0.55, r * 0.5);
      else for (const s of SIDES) knot(c, h, s * r * 0.82, r * 0.68, r * 0.3);
    },
  },
  "half-up": {
    line: sym(0.86, 0.95, 0.8, 0.3, 0.74, -0.12, 0.54, -0.44, 0.22, -0.6, 0, -0.66),
    nape: 1.1,
    vol: 0.08,
    texture: "straight",
    overFromBehind: true,
    back(c, h) {
      hang(c, h, h.facing === "up" ? 1.6 : 1.35, 1.14, "soft");
    },
    top(c, h) {
      const { r } = h;
      const x = h.sideways ? -h.side * r * 0.45 : 0;
      knot(c, h, x, -r * 1.05, r * 0.28);
      tie(c, x, -r * 0.84, r * 0.34, 0);
    },
  },
  "side-ponytail": {
    line: [0.96, 0.05, 0.82, -0.34, 0.5, -0.56, 0.3, -0.6, 0, -0.36, -0.4, -0.26, -0.7, -0.24, -0.96, 0.1],
    nape: 0.55,
    vol: 0.05,
    texture: "straight",
    back(c, h) {
      const { r } = h;
      const x = h.sideways ? -h.side * r * 0.55 : r * 1.02;
      tail(c, h, x, -r * 0.05, r * 1.55, r * 0.5, h.sideways ? h.side * 0.15 : -0.22);
      tie(c, x, -r * 0.02, r * 0.4, 0);
    },
  },
  "flat-top": {
    line: HIGH,
    nape: 0.42,
    vol: 0.05,
    texture: "buzz",
    top(c, h) {
      const { r } = h;
      // Grows out of the sides of the skull: rounded corners, a nearly level top.
      c.beginPath();
      c.moveTo(-r * 1.02, -r * 0.2);
      c.bezierCurveTo(-r * 1.08, -r * 0.75, -r * 1.02, -r * 1.02, -r * 0.92, -r * 1.14);
      c.quadraticCurveTo(-r * 0.8, -r * 1.3, -r * 0.55, -r * 1.3);
      c.quadraticCurveTo(0, -r * 1.34, r * 0.55, -r * 1.3);
      c.quadraticCurveTo(r * 0.8, -r * 1.3, r * 0.92, -r * 1.14);
      c.bezierCurveTo(r * 1.02, -r * 1.02, r * 1.08, -r * 0.75, r * 1.02, -r * 0.2);
      // From behind the block runs down into the crop, so no seam crosses the back of the head.
      c.quadraticCurveTo(0, h.facing === "up" ? r * 0.35 : -r * 0.95, -r * 1.02, -r * 0.2);
      c.closePath();
      // No rim from behind: its lower edge would read as a line across the head.
      if (h.facing === "up") {
        c.fillStyle = h.fill;
        c.fill();
      } else lockPaint(c, h);
      bristles(c, h, -r * 0.62, r * 0.62, -r * 1.13, r * 0.14);
      sheen(c, h, 0, -r * 0.35, r * 0.8, Math.PI * 1.22, Math.PI * 1.45);
    },
  },
  swoop: {
    line: [0.97, 0.3, 0.9, -0.2, 0.7, -0.42, 0.45, -0.6, 0.3, -0.66, -0.1, -0.2, -0.45, 0.12, -0.8, 0.28, -0.98, 0.45],
    nape: 0.6,
    vol: 0.11,
    texture: "straight",
    part: 0.3,
  },
  hime: {
    line: sym(0.9, 0.62, 0.6, 0.62, 0.57, -0.2, 0.38, -0.2, 0.2, -0.2, 0, -0.2),
    nape: 1.1,
    vol: 0.09,
    texture: "straight",
    overFromBehind: true,
    back(c, h) {
      hang(c, h, h.facing === "up" ? 1.85 : 1.65, 1.14, "blunt");
    },
  },
  "halo-braid": {
    line: SLEEK,
    nape: 0.55,
    vol: 0.04,
    texture: "straight",
    front: haloBraid,
    overFromBehind: true,
    back(c, h) {
      if (h.facing === "up") haloBraid(c, h);
    },
  },
  ringlets: {
    line: sym(0.94, 0.2, 0.84, -0.2, 0.6, -0.36, 0.3, -0.44, 0, -0.5),
    nape: 0.8,
    vol: 0.12,
    texture: "curly",
    back(c, h) {
      const { r } = h;
      for (const s of SIDES) {
        if (h.sideways && s === h.side) continue;
        const x = h.sideways ? -h.side * r * 0.7 : s * r * 1.05;
        // A corkscrew: overlapping coils that narrow toward the end.
        // Five fat coils, alternating the two flat tones: chunky, no outlines.
        for (let i = 0; i < 5; i++) {
          const rad = r * (0.4 - i * 0.035);
          c.beginPath();
          c.ellipse(x + (i % 2 ? 1 : -1) * r * 0.08, r * (-0.1 + i * 0.3), rad, rad * 0.72, i % 2 ? 0.5 : -0.5, 0, TAU);
          c.fillStyle = i % 2 ? h.tone : h.fill;
          c.fill();
        }
      }
    },
  },
  liberty: {
    line: HIGH,
    nape: 0.42,
    vol: 0.03,
    texture: "slick",
    top(c, h) {
      spikes(c, h, [-2.75, -2.2, -1.57, -0.94, -0.39], 1.95, 0.8);
    },
  },
  "crew-cut": {
    line: sym(0.95, -0.1, 0.82, -0.3, 0.76, -0.62, 0, -0.62),
    nape: 0.4,
    vol: 0.02,
    texture: "buzz",
    thin: true,
    ...overCap(crewTop),
  },
  "french-crop": {
    line: FADE,
    nape: 0.42,
    vol: 0.01,
    texture: "buzz",
    thin: true,
    ...overCap((c, h) => {
      const { r } = h;
      // Forward onto the forehead and cut straight across.
      c.beginPath();
      c.moveTo(-r * 0.78, -r * 0.38);
      c.quadraticCurveTo(-r * 0.98, -r * 1.14, 0, -r * 1.12);
      c.quadraticCurveTo(r * 0.98, -r * 1.14, r * 0.78, -r * 0.38);
      for (let i = 4; i >= -5; i--)
        c.quadraticCurveTo((i + 0.75) * r * 0.156, -r * 0.3, i * r * 0.156, -r * (i % 2 ? 0.5 : 0.44));
      c.closePath();
      lockPaint(c, h);
      bristles(c, h, -r * 0.55, r * 0.55, -r * 0.72, r * 0.2);
    }),
  },
  "textured-fringe": {
    line: FADE,
    nape: 0.45,
    vol: 0.02,
    texture: "buzz",
    thin: true,
    ...overCap((c, h) => {
      const { r } = h;
      const s = h.sideways ? h.side : 1;
      // Heavy, choppy locks swept down over one eyebrow.
      c.beginPath();
      c.moveTo(-s * r * 0.9, -r * 0.5);
      c.quadraticCurveTo(-s * r * 0.95, -r * 1.22, -s * r * 0.2, -r * 1.24);
      c.lineTo(s * r * 0.05, -r * 1.36);
      c.lineTo(s * r * 0.25, -r * 1.18);
      c.quadraticCurveTo(s * r * 1.05, -r * 1.12, s * r * 0.98, -r * 0.3);
      c.lineTo(s * r * 0.72, -r * 0.5);
      c.lineTo(s * r * 0.66, -r * 0.14);
      c.lineTo(s * r * 0.4, -r * 0.5);
      c.lineTo(s * r * 0.2, -r * 0.24);
      c.lineTo(0, -r * 0.6);
      c.lineTo(-s * r * 0.24, -r * 0.42);
      c.lineTo(-s * r * 0.4, -r * 0.68);
      c.closePath();
      lockPaint(c, h);
      sheen(c, h, 0, -r * 0.3, r * 0.75, Math.PI * 1.25, Math.PI * 1.6);
    }),
  },
  "fade-curls": {
    line: FADE,
    nape: 0.42,
    vol: 0.01,
    texture: "buzz",
    thin: true,
    ...overCap(curlMass),
  },
  twists: {
    line: FADE,
    nape: 0.42,
    vol: 0.01,
    texture: "buzz",
    thin: true,
    ...overCap((c, h) => {
      const { r } = h;
      // Fat short twists packed over the crown, each a stack of two knuckles.
      for (const [a, reach] of [
        [-2.72, 1.04],
        [-2.3, 1.1],
        [-1.9, 1.14],
        [-1.5, 1.16],
        [-1.1, 1.12],
        [-0.7, 1.08],
        [-0.36, 1.02],
        [-2.1, 0.76],
        [-1.6, 0.8],
        [-1.05, 0.76],
      ] as const) {
        for (const [k, rad] of [
          [reach - 0.1, 0.17],
          [reach + 0.09, 0.14],
        ] as const) {
          c.beginPath();
          c.arc(Math.cos(a) * r * k, Math.sin(a) * r * k, r * rad, 0, TAU);
          lockPaint(c, h);
        }
        dot(c, Math.cos(a) * r * (reach + 0.1) - 0.6, Math.sin(a) * r * (reach + 0.1) - 0.6, r * 0.05, h.sheen);
      }
    }),
  },
  "line-up": {
    line: sym(0.93, -0.4, 0.78, -0.58, 0.6, -0.66, 0, -0.66),
    // Side on, the cap follows the same square temple and single sideburn.
    profile: [0.9, -0.66, -0.3, -0.64, -0.36, 0.18, -0.52, 0.08, -0.56, -0.32, -0.7, -0.26, -0.78, 0.36, -1.05, 0.47],
    nape: 0.42,
    vol: 0.01,
    texture: "buzz",
    thin: true,
    sharp: true,
    ...overCap(lineUp),
  },
  bedhead: {
    line: HAIRLINE_SHORT,
    nape: 0.55,
    vol: 0.11,
    texture: "wavy",
    top(c, h) {
      const { r } = h;
      // Tufts that each went their own way overnight.
      for (const [x, y, tx, ty] of [
        [-0.78, -0.62, -1.38, -1.08],
        [-0.55, -0.85, -0.7, -1.55],
        [-0.1, -0.98, 0.3, -1.6],
        [0.4, -0.9, 0.55, -1.25],
        [0.75, -0.65, 1.42, -1.05],
      ] as const) {
        c.beginPath();
        c.moveTo((x - 0.24) * r, (y + 0.1) * r);
        c.quadraticCurveTo(x * r, ty * r, tx * r, ty * r);
        c.quadraticCurveTo((x + 0.2) * r, (y - 0.1) * r, (x + 0.26) * r, (y + 0.1) * r);
        c.closePath();
        lockPaint(c, h);
      }
    },
  },
  "waves-360": {
    line: sym(0.95, -0.12, 0.8, -0.3, 0.72, -0.6, 0, -0.6),
    nape: 0.42,
    vol: 0.01,
    texture: "buzz",
    thin: true,
    ...overCap(waves),
  },
  "faux-hawk": {
    line: FADE,
    nape: 0.42,
    vol: 0.01,
    texture: "buzz",
    thin: true,
    ...overCap(fauxHawk),
  },
  pompadour: {
    line: HIGH,
    nape: 0.45,
    vol: 0.04,
    texture: "slick",
    ...overCap(pompadour),
  },
  topknot: {
    line: sym(0.95, -0.15, 0.78, -0.46, 0.4, -0.62, 0, -0.64),
    nape: 0.42,
    vol: 0.03,
    texture: "slick",
    top(c, h) {
      const { r } = h;
      const x = h.sideways ? -h.side * r * 0.35 : 0;
      knot(c, h, x, -r * 1.08, r * 0.3);
      tie(c, x, -r * 0.82, r * 0.3, 0);
    },
  },
};

/** Loc positions across the back, in head radii. */
const LOCS = [-0.95, -0.7, -0.45, -0.2, 0.05, 0.3, 0.55, 0.8, 1.0] as const;

/** A piece over the skull (quiff, undercut top): the cap fill, a soft rim and a few strands. */
function lockPaint(c: Ctx, h: Hair) {
  c.fillStyle = h.fill;
  c.fill();
  c.strokeStyle = alpha(h.deep, 0.22);
  c.lineWidth = 0.7;
  c.stroke();
}

/** Hair as a few chunky sculpted pieces: no thin strand lines anywhere. */
const CHUNKY = true;

/** The colours for one head of hair (`_c` stays for callers; the cel look needs no gradients). */
export function hairOf(
  _c: Ctx,
  colour: string,
  shape: LobbyAvatar["shape"],
  facing: LobbyFacing,
  capped: boolean,
  skin: string,
): Hair {
  const r = 12.96;
  const l = lum(colour);
  const light = lighten(colour, l < 0.2 ? 0.3 : 0.38);
  // Hair is a solid sculpted volume in the cel look: flat fills, the head sprite's light pass
  // adding the one shade step. Very dark hair is lifted a touch so its shapes still read.
  const fill = l < 0.1 ? lighten(colour, 0.15) : colour;
  const hang = shade(fill, -0.05);
  return {
    r,
    shape,
    facing,
    side: facing === "left" ? -1 : 1,
    sideways: facing === "left" || facing === "right",
    capped,
    base: colour,
    light,
    dark: shade(colour, -0.16),
    deep: shade(colour, l > 0.6 ? -0.42 : -0.3),
    sheen: lighten(colour, l < 0.15 ? 0.42 : 0.55),
    strand: CHUNKY ? "rgba(0,0,0,0)" : alpha(shade(colour, l > 0.6 ? -0.34 : -0.22), 0.3),
    lock: alpha(shade(fill, l > 0.6 ? -0.3 : l < 0.15 ? -0.17 : -0.2), 0.9),
    tone: l < 0.42 ? lighten(fill, l < 0.15 ? 0.12 : 0.08) : shade(fill, -0.09),
    fill,
    hang,
    shadow: alpha(shade(skin, -0.35), 0.35),
    skin,
  };
}

/** Behind the head (or, seen from behind, over it for styles that hang down). */
export function hairBack(c: Ctx, st: HairStyle, h: Hair) {
  if (st.back && !(h.facing === "up" && st.overFromBehind)) st.back(c, h);
}

/** Over the head: the skull cap, what sticks up, the front pieces; from behind, hanging hair over all. */
export function hairFront(c: Ctx, st: HairStyle, h: Hair) {
  if (st.top && !h.capped && h.facing !== "up") st.top(c, h);
  if (!h.capped && (st.texture === "curly" || st.texture === "coily")) curlRim(c, st, h);
  capHair(c, st, h);
  if (h.facing === "up") {
    if (st.top && !h.capped) st.top(c, h);
    if (st.overFromBehind) st.back?.(c, h);
    return;
  }
  st.front?.(c, h);
}

// ---------------------------------------------------------------------------------------------
// Ears

/** Human ears on round and blob heads: at the sides from the front, one on the head side on. */
export function humanEars(c: Ctx, shape: LobbyAvatar["shape"], kind: LobbyEars, facing: LobbyFacing, head: string) {
  if ((shape !== "circle" && shape !== "blob") || facing === "up" || kind === "none") return;
  const r = 12.96;
  const sideways = facing === "left" || facing === "right";
  if (sideways) return;
  const x = shape === "blob" ? r * 1.0 : r * 0.95;
  for (const e of SIDES) ear(c, e * x, r * 0.12, e, EAR_SIZE[kind] ?? 1, kind, head);
}

/** The near ear seen side on, on the head (drawn after the head, before the hair). */
export function profileEar(c: Ctx, shape: LobbyAvatar["shape"], kind: LobbyEars, facing: LobbyFacing, head: string) {
  if ((shape !== "circle" && shape !== "blob") || kind === "none") return;
  if (facing !== "left" && facing !== "right") return;
  const r = 12.96;
  const s = facing === "left" ? -1 : 1;
  ear(c, -s * r * 0.62, r * 0.1, -s, (EAR_SIZE[kind] ?? 1) * 0.92, kind, head);
}

const EAR_SIZE: Partial<Record<LobbyEars, number>> = { small: 0.8, big: 1.3, wing: 1.2, goblin: 1.15 };

function ear(c: Ctx, x: number, y: number, e: number, size: number, kind: LobbyEars, head: string) {
  const r = 12.96 * size;
  c.fillStyle = shade(head, -0.05);
  c.beginPath();
  if (kind === "elf" || kind === "goblin") {
    // Long and swept: up and back for an elf, straight out and drooping for a goblin.
    const [tx, ty] = kind === "elf" ? [0.72, -0.72] : [0.95, -0.08];
    c.moveTo(x - e * r * 0.08, y - r * 0.24);
    c.quadraticCurveTo(x + e * r * tx * 0.6, y + r * (ty * 0.8 - 0.06), x + e * r * tx, y + r * ty);
    c.quadraticCurveTo(x + e * r * tx * 0.62, y + r * (ty * 0.2 + 0.24), x + e * r * 0.02, y + r * 0.28);
    c.closePath();
  } else if (kind === "wing") {
    c.ellipse(x + e * r * 0.1, y - r * 0.02, r * 0.27, r * 0.25, e * 0.4, 0, TAU);
  } else if (kind === "lobes") {
    c.ellipse(x, y - r * 0.02, r * 0.2, r * 0.23, e * 0.15, 0, TAU);
    c.ellipse(x + e * r * 0.02, y + r * 0.26, r * 0.12, r * 0.2, 0, 0, TAU);
  } else if (kind === "pointy") {
    c.moveTo(x - e * r * 0.08, y - r * 0.2);
    c.quadraticCurveTo(x + e * r * 0.3, y - r * 0.3, x + e * r * 0.42, y - r * 0.58);
    c.quadraticCurveTo(x + e * r * 0.32, y + r * 0.1, x + e * r * 0.02, y + r * 0.26);
    c.closePath();
  } else c.ellipse(x, y, r * 0.2, r * 0.25, e * 0.15, 0, TAU);
  c.fill();
  // The inner fold: one flat darker shape, no rim.
  ball(c, x + e * r * 0.03, y + r * 0.03, r * 0.09, r * 0.13, alpha(shade(head, -0.22), 0.55), null);
  if (kind === "studs") dot(c, x + e * r * 0.04, y + r * 0.22, r * 0.07, "#e9f2fb");
  if (kind === "hoops") {
    c.strokeStyle = "#e0a526";
    c.lineWidth = 1;
    c.beginPath();
    c.arc(x + e * r * 0.05, y + r * 0.36, r * 0.14, 0, TAU);
    c.stroke();
  }
}

// ---------------------------------------------------------------------------------------------
// The drawn face

/** Colours for one drawn face. */
export type Face = {
  r: number;
  dx: number;
  /** Lines: dark on a light head, light on a deep skin tone. */
  ink: string;
  /** Deep skin: features get a light edge so they still read. */
  deep: boolean;
  head: string;
  brow: string;
  hair: string;
  /** The iris: the person's eye colour, or the classic near-black. */
  iris: string;
  /** The iris was picked (not the classic dark eye): draw its ring and lower glow. */
  tinted: boolean;
  /** Mouth lines: the ink, or light over a dark beard. */
  lips: string;
  /** How shut the eyes are mid-blink, 0 (open) to 1. */
  blink: number;
  /** A blob head: its jaw is square, so a beard runs out to the corners. */
  square: boolean;
};

export const PUPIL = "#1a0f0a";
const MOUTH = "#6b1d2a";
const TONGUE = "#f2788f";
const WHITE = "#fdfbf7";

/** Eyes set wide apart, the chibi look. */
export function eyeX(fc: Face, side: number) {
  return fc.dx * 1.15 + side * fc.r * (fc.dx === 0 ? 0.42 : 0.35);
}
const EYE_Y = 0.04;
export const BROW_Y = -0.36;

/** The colours of a drawn face for a head tone, hair and eye colour. */
export function faceOf(a: LobbyAvatar, head: string, dx: number, blink: number): Face {
  const r = 12.96;
  const deep = lum(head) < 0.36;
  const ink = deep ? "#fbeee2" : "#2b1b14";
  const iris = a.eye_color ?? PUPIL;
  return {
    r,
    dx,
    ink,
    deep,
    head,
    brow: Math.abs(lum(a.hair_color) - lum(head)) > 0.25 ? shade(a.hair_color, -0.05) : deep ? PUPIL : ink,
    hair: a.hair_color,
    iris,
    tinted: a.eye_color !== null,
    lips: BEARD_OVER_MOUTH.has(a.beard) && lum(a.hair_color) < 0.35 ? "#fbeee2" : ink,
    blink,
    square: a.shape === "blob",
  };
}

/** Facial hair that covers the upper lip: the mouth line goes light on dark hair. */
const BEARD_OVER_MOUTH: ReadonlySet<LobbyBeard> = new Set([
  "beard",
  "long-beard",
  "walrus",
  "handlebar",
  "moustache",
  "goatee",
  "mutton-chops",
  "braided-beard",
  "wizard-beard",
  "boxed",
]);

/** Eyes drawn already shut or as lines: a blink would change nothing. */
const NO_BLINK: ReadonlySet<LobbyEyes> = new Set([
  "happy",
  "sleepy",
  "calm",
  "squint",
  "cross",
  "spiral",
  "tired",
  "glow",
]);

/** The classic eye: a simple solid dark oval (in the iris colour when one is picked), one tiny catch-light. */
function glossy(c: Ctx, fc: Face, x: number, y: number, s: number) {
  const k = fc.deep ? 1.1 : 1;
  const w = s * 0.78 * k;
  const h = s * 1.12 * k;
  c.fillStyle = fc.tinted ? fc.iris : PUPIL;
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, TAU);
  c.fill();
  if (fc.tinted) {
    c.strokeStyle = shade(fc.iris, -0.35);
    c.lineWidth = w * 0.3;
    c.stroke();
    c.fillStyle = alpha(lighten(fc.iris, 0.45), 0.5);
    c.beginPath();
    c.ellipse(x, y + h * 0.42, w * 0.6, h * 0.3, 0, 0, TAU);
    c.fill();
    c.fillStyle = PUPIL;
    c.beginPath();
    c.ellipse(x, y - h * 0.05, w * 0.48, h * 0.5, 0, 0, TAU);
    c.fill();
  }
  dot(c, x + s * 0.26, y - s * 0.42, s * 0.22, "rgba(255,255,255,0.9)");
}

/** An almond eye shape: corners at ±w, upper lid height `top`, lower `bot`, the outer corner lifted `lift`. */
function almondPath(c: Ctx, x: number, y: number, w: number, top: number, bot: number, side: number, lift: number) {
  const ox = x + side * w;
  const ix = x - side * w;
  c.beginPath();
  c.moveTo(ix, y + bot * 0.1);
  c.bezierCurveTo(ix + side * w * 0.3, y - top, ox - side * w * 0.35, y - top * 1.02 - lift, ox, y - lift);
  c.bezierCurveTo(ox - side * w * 0.3, y + bot - lift * 0.4, ix + side * w * 0.35, y + bot, ix, y + bot * 0.1);
  c.closePath();
}

/** An eye with a white, an iris and an upper lid line; `lash` adds flicks at the outer corner. */
export function openEye(
  c: Ctx,
  fc: Face,
  x: number,
  y: number,
  s: number,
  side: number,
  o: {
    w: number;
    top: number;
    bot: number;
    lift: number;
    iris: number;
    lid: number;
    lash: number;
    wing?: boolean;
    hood?: number;
  },
) {
  // Simple cel eyes: the eye's shape filled solid dark (or in the picked iris colour), one small
  // catch-light; the shapes, lids and lashes keep each style its own.
  const w = s * o.w * 0.82;
  almondPath(c, x, y, w, s * o.top * 0.85, s * o.bot * 0.85, side, s * o.lift);
  c.fillStyle = fc.tinted ? fc.iris : PUPIL;
  c.fill();
  c.save();
  c.clip();
  if (fc.tinted) dot(c, x + fc.dx * 0.1, y + s * 0.1, s * o.iris * 0.5, PUPIL);
  dot(c, x + s * 0.3, y - s * 0.35, s * 0.26, "rgba(255,255,255,0.9)");
  if (o.hood) {
    // A heavy lid: skin over the top of the eye.
    c.fillStyle = shade(fc.head, -0.06);
    c.fillRect(x - w * 1.5, y - s * 3, w * 3, s * 3 - s * o.top * (1 - o.hood) * 0.9);
  }
  c.restore();
  // The upper lid line, thicker toward the outer corner.
  c.strokeStyle = fc.deep ? PUPIL : fc.ink;
  c.lineCap = "round";
  c.lineWidth = s * o.lid * 0.8;
  const ox = x + side * w;
  const ix = x - side * w;
  const ty = o.hood ? y - s * o.top * (1 - o.hood) * 0.95 : y - s * o.top;
  c.beginPath();
  c.moveTo(ix, y + s * o.bot * 0.1);
  c.bezierCurveTo(ix + side * w * 0.3, ty, ox - side * w * 0.35, ty - s * o.lift, ox, y - s * o.lift);
  c.stroke();
  if (o.wing) {
    c.beginPath();
    c.moveTo(ox - side * w * 0.1, y - s * o.lift);
    c.lineTo(ox + side * s * 0.75, y - s * o.lift - s * 0.65);
    c.stroke();
  }
  if (o.lash > 0) {
    c.lineWidth = s * 0.22;
    c.beginPath();
    for (let i = 0; i < o.lash; i++) {
      const t = 0.55 + i * 0.2;
      const lx = ix + (ox - ix) * t;
      const ly = ty + (y - s * o.lift - ty) * t * t - s * 0.05;
      c.moveTo(lx, ly);
      c.lineTo(lx + side * s * 0.45, ly - s * 0.55);
    }
    c.stroke();
  }
  c.lineCap = "butt";
}

function lidArc(c: Ctx, fc: Face, x: number, y: number, s: number, down: boolean, lash = false) {
  c.strokeStyle = fc.ink;
  c.lineWidth = 1.3;
  c.lineCap = "round";
  c.beginPath();
  if (down) c.arc(x, y - s * 0.6, s * 1.1, Math.PI * 0.15, Math.PI * 0.85);
  else c.arc(x, y + s * 0.6, s * 1.1, Math.PI * 1.15, Math.PI * 1.85);
  c.stroke();
  if (lash) {
    c.lineWidth = 0.8;
    c.beginPath();
    for (const k of [-1, 1]) {
      const a = Math.PI * (0.5 + k * 0.3);
      const px = x + Math.cos(a) * s * 1.1;
      const py = y - s * 0.6 + Math.sin(a) * s * 1.1;
      c.moveTo(px, py);
      c.lineTo(px + k * s * 0.35, py + s * 0.45);
    }
    c.stroke();
  }
  c.lineCap = "butt";
}

/** One eye at (x, y); `side` is -1 for the left eye. `s` is the eye's radius. */
/** A short open stroke through `pts` (x, y pairs) in the face's ink. */
export function inkLine(c: Ctx, colour: string, width: number, ...pts: number[]) {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
  c.stroke();
  c.lineCap = "butt";
}

const EYES: Record<LobbyEyes, (c: Ctx, fc: Face, x: number, y: number, s: number, side: number) => void> = {
  ...PACK_EYES,
  ...OFFICE_EYES,
  squint(c, fc, x, y, s, side) {
    inkLine(c, fc.ink, 1.3, x + side * s, y - s * 0.95, x - side * s * 0.8, y, x + side * s, y + s * 0.95);
  },
  cross(c, fc, x, y, s) {
    inkLine(c, fc.ink, 1.3, x - s, y - s, x + s, y + s);
    inkLine(c, fc.ink, 1.3, x + s, y - s, x - s, y + s);
  },
  pixel(c, fc, x, y, s) {
    c.fillStyle = fc.deep ? "#fbf5ee" : PUPIL;
    c.fillRect(x - s, y - s * 1.3, s * 2, s * 2.6);
    c.fillStyle = fc.tinted ? fc.iris : "#38bdf8";
    c.fillRect(x - s * 0.5, y - s * 0.7, s, s * 1.4);
    c.fillStyle = "#ffffff";
    c.fillRect(x, y - s * 0.7, s * 0.5, s * 0.5);
  },
  hearts(c, _fc, x, y, s) {
    heart(c, x, y, s * 1.5, "#e11d5a");
    dot(c, x - s * 0.55, y - s * 0.35, s * 0.3, "rgba(255,255,255,0.8)");
  },
  spiral(c, fc, x, y, s) {
    c.strokeStyle = fc.ink;
    c.lineWidth = 0.75;
    c.beginPath();
    for (let k = 0; k <= 28; k++) {
      const a = k * 0.5;
      const rad = (s * 1.45 * k) / 28;
      c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    c.stroke();
  },
  dots(c, fc, x, y, s) {
    glossy(c, fc, x, y, s);
  },
  round(c, fc, x, y, s, side) {
    openEye(c, fc, x, y, s, side, { w: 1.4, top: 1.45, bot: 1.4, lift: 0, iris: 1.0, lid: 0.45, lash: 0 });
  },
  happy(c, fc, x, y, s) {
    lidArc(c, fc, x, y, s, false);
  },
  sleepy(c, fc, x, y, s, side) {
    openEye(c, fc, x, y + s * 0.2, s, side, {
      w: 1.3,
      top: 0.7,
      bot: 0.85,
      lift: 0,
      iris: 0.95,
      lid: 0.55,
      lash: 0,
      hood: 0.15,
    });
  },
  wink(c, fc, x, y, s, side) {
    if (side > 0) lidArc(c, fc, x, y, s, false);
    else glossy(c, fc, x, y, s);
  },
  lashes(c, fc, x, y, s, side) {
    glossy(c, fc, x, y, s);
    c.strokeStyle = fc.deep ? PUPIL : fc.ink;
    c.lineWidth = 0.8;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(x + side * s * 0.55, y - s * 0.95);
    c.quadraticCurveTo(x + side * s * 1.2, y - s * 1.3, x + side * s * 1.5, y - s * 1.65);
    c.moveTo(x + side * s * 0.9, y - s * 0.4);
    c.quadraticCurveTo(x + side * s * 1.5, y - s * 0.55, x + side * s * 1.85, y - s * 0.85);
    c.moveTo(x + side * s * 0.05, y - s * 1.3);
    c.lineTo(x + side * s * 0.25, y - s * 1.85);
    c.stroke();
    c.lineCap = "butt";
  },
  wide(c, fc, x, y, s, side) {
    openEye(c, fc, x, y, s, side, { w: 1.6, top: 1.75, bot: 1.7, lift: 0, iris: 0.78, lid: 0.4, lash: 0 });
  },
  star(c, fc, x, y, s) {
    const o = s * 1.6;
    const i = s * 0.55;
    c.fillStyle = "#f2b705";
    c.strokeStyle = fc.deep ? "#fbf5ee" : "#8a5a00";
    c.lineWidth = 0.6;
    c.beginPath();
    c.moveTo(x, y - o);
    c.lineTo(x + i, y - i);
    c.lineTo(x + o, y);
    c.lineTo(x + i, y + i);
    c.lineTo(x, y + o);
    c.lineTo(x - i, y + i);
    c.lineTo(x - o, y);
    c.lineTo(x - i, y - i);
    c.closePath();
    c.fill();
    c.stroke();
    dot(c, x - s * 0.3, y - s * 0.35, s * 0.3, "rgba(255,255,255,0.8)");
  },
  almond(c, fc, x, y, s, side) {
    openEye(c, fc, x, y, s, side, { w: 1.55, top: 1.15, bot: 0.95, lift: 0.15, iris: 0.95, lid: 0.5, lash: 0 });
  },
  sharp(c, fc, x, y, s, side) {
    openEye(c, fc, x, y, s, side, { w: 1.6, top: 0.95, bot: 0.7, lift: 0.4, iris: 0.85, lid: 0.6, lash: 0 });
  },
  cat(c, fc, x, y, s, side) {
    openEye(c, fc, x, y, s, side, {
      w: 1.5,
      top: 1.15,
      bot: 0.85,
      lift: 0.45,
      iris: 0.92,
      lid: 0.55,
      lash: 0,
      wing: true,
    });
  },
  doe(c, fc, x, y, s, side) {
    openEye(c, fc, x, y, s, side, { w: 1.45, top: 1.6, bot: 1.4, lift: 0, iris: 1.22, lid: 0.55, lash: 3 });
  },
  hooded(c, fc, x, y, s, side) {
    openEye(c, fc, x, y, s, side, {
      w: 1.5,
      top: 1.15,
      bot: 0.95,
      lift: 0.05,
      iris: 0.95,
      lid: 0.5,
      lash: 0,
      hood: 0.42,
    });
  },
  sparkle(c, fc, x, y, s, side) {
    openEye(c, fc, x, y, s, side, { w: 1.45, top: 1.65, bot: 1.45, lift: 0.05, iris: 1.3, lid: 0.55, lash: 2 });
    dot(c, x - s * 0.35, y - s * 0.05, s * 0.22, "#ffffff");
    c.fillStyle = "#ffffff";
    c.beginPath();
    const sx = x + s * 0.35;
    const sy = y + s * 0.55;
    const k = s * 0.42;
    c.moveTo(sx, sy - k);
    c.lineTo(sx + k * 0.25, sy - k * 0.25);
    c.lineTo(sx + k, sy);
    c.lineTo(sx + k * 0.25, sy + k * 0.25);
    c.lineTo(sx, sy + k);
    c.lineTo(sx - k * 0.25, sy + k * 0.25);
    c.lineTo(sx - k, sy);
    c.lineTo(sx - k * 0.25, sy - k * 0.25);
    c.closePath();
    c.fill();
  },
  calm(c, fc, x, y, s) {
    lidArc(c, fc, x, y - s * 0.3, s, true, true);
  },
};

/** One eye mid-blink: squeezed shut around its centre, then a soft closed lid. */
function blinkingEye(c: Ctx, fc: Face, eyes: LobbyEyes, x: number, y: number, s: number, side: number) {
  if (fc.blink > 0.6) {
    lidArc(c, fc, x, y - s * 0.3, s, true);
    return;
  }
  c.save();
  c.translate(0, y);
  c.scale(1, 1 - fc.blink);
  c.translate(0, -y);
  EYES[eyes](c, fc, x, y, s, side);
  c.restore();
}

/** A tapered brow: thick at the inner end, `arch` up in the middle, `tilt` lifting the inner end. */
export function brow(
  c: Ctx,
  fc: Face,
  x: number,
  y: number,
  side: number,
  len: number,
  thick: number,
  arch: number,
  tilt: number,
) {
  const r = fc.r;
  const ix = x - side * len * r * 0.5;
  const ox = x + side * len * r * 0.5;
  const iy = y - tilt * r * 0.1;
  const oy = y + tilt * r * 0.06;
  const my = (iy + oy) / 2 - arch * r * 0.1;
  c.fillStyle = fc.brow;
  c.beginPath();
  c.moveTo(ix, iy - thick * 0.5);
  c.quadraticCurveTo(x, my - thick * 0.55, ox, oy - thick * 0.1);
  c.quadraticCurveTo(x, my + thick * 0.3, ix, iy + thick * 0.5);
  c.closePath();
  c.fill();
}

const BROWS: Record<Exclude<LobbyBrows, "none">, (c: Ctx, fc: Face, x: number, y: number, side: number) => void> = {
  ...PACK_BROWS,
  ...OFFICE_BROWS,
  // v2.45.
  block(c, fc, x, y, side) {
    inkLine(c, fc.brow, 2.2, x - side * fc.r * 0.15, y, x + side * fc.r * 0.15, y);
  },
  comma(c, fc, x, y, side) {
    brow(c, fc, x - side * fc.r * 0.05, y - 0.4, side, 0.22, 2, 0.5, 0.2);
  },
  feather(c, fc, x, y, side) {
    // Brushed-up hairs along a light brow.
    brow(c, fc, x, y, side, 0.38, 1.1, 0.5, 0);
    for (let i = -2; i <= 2; i++) {
      const bx = x + i * fc.r * 0.075;
      inkLine(c, fc.brow, 0.55, bx, y + 0.3, bx + side * 0.7, y - 1.5 + Math.abs(i) * 0.2);
    }
  },
  sleek(c, fc, x, y, side) {
    // Long and sharp, sweeping up at the end.
    brow(c, fc, x + side * fc.r * 0.03, y - 0.3, side, 0.48, 1.5, 0.2, -1);
  },
  unibrow(c, fc, x, y, side) {
    const mid = (eyeX(fc, -1) + eyeX(fc, 1)) / 2;
    inkLine(c, fc.brow, 2, x + side * fc.r * 0.2, y + 0.3, x, y - 0.7, mid, y + 0.2);
  },
  quirk(c, fc, x, y, side) {
    if (side < 0) brow(c, fc, x, y + 0.5, side, 0.36, 1.6, 0, -0.5);
    else brow(c, fc, x, y - 2, side, 0.38, 1.4, 1.8, 0);
  },
  wavy(c, fc, x, y) {
    const w = fc.r * 0.18;
    inkLine(c, fc.brow, 1.3, x - w, y, x - w * 0.5, y - 1.2, x, y, x + w * 0.5, y + 0.7, x + w, y - 0.6);
  },
  slit(c, fc, x, y, side) {
    brow(c, fc, x, y, side, 0.4, 2.2, 0.4, 0);
    // The shaved notch, near the outer end.
    inkLine(c, fc.head, 1.2, x + side * fc.r * 0.11, y - 2, x + side * fc.r * 0.05, y + 1.4);
  },
  bolt(c, fc, x, y, side) {
    const w = fc.r * 0.2;
    inkLine(c, fc.brow, 1.4, x - side * w, y + 1.3, x, y - 1.4, x - side * w * 0.1, y + 0.3, x + side * w, y - 1.9);
  },
  soft(c, fc, x, y, side) {
    brow(c, fc, x, y, side, 0.36, 1.2, 0.6, 0);
  },
  thick(c, fc, x, y, side) {
    brow(c, fc, x, y, side, 0.38, 2.2, 0.2, 0);
  },
  angry(c, fc, x, y, side) {
    brow(c, fc, x, y + 0.4, side, 0.36, 1.8, 0, -1.4);
  },
  raised(c, fc, x, y, side) {
    brow(c, fc, x, y - 1.2, side, 0.34, 1.2, 1.2, 0.3);
  },
  thin(c, fc, x, y, side) {
    brow(c, fc, x, y, side, 0.36, 0.7, 0.6, 0);
  },
  arched(c, fc, x, y, side) {
    brow(c, fc, x, y - 0.4, side, 0.38, 1.1, 1.6, -0.2);
  },
  straight(c, fc, x, y, side) {
    brow(c, fc, x, y, side, 0.38, 1.4, 0, 0);
  },
  bushy(c, fc, x, y, side) {
    brow(c, fc, x, y, side, 0.42, 2.4, 0.4, 0);
    c.strokeStyle = shade(fc.brow, 0.12);
    c.lineWidth = 0.45;
    c.beginPath();
    for (let i = -2; i <= 2; i++) {
      const bx = x + i * fc.r * 0.07;
      c.moveTo(bx - side * 0.4, y + 0.6);
      c.lineTo(bx + side * 0.5, y - 1.1);
    }
    c.stroke();
  },
  worried(c, fc, x, y, side) {
    brow(c, fc, x, y - 0.5, side, 0.34, 1.2, 0.2, 1.3);
  },
  dots(c, fc, x, y, side) {
    c.fillStyle = fc.brow;
    c.beginPath();
    c.ellipse(x - side * fc.r * 0.08, y - 0.4, fc.r * 0.08, fc.r * 0.055, side * 0.2, 0, TAU);
    c.fill();
  },
};

const NOSES: Record<Exclude<LobbyNose, "none">, (c: Ctx, fc: Face, x: number, y: number) => void> = {
  // v2.45.
  round(c, fc, x, y) {
    dot(c, x, y + 0.2, fc.r * 0.16, shade(fc.head, -0.12));
    dot(c, x - 0.7, y - 0.5, fc.r * 0.055, alpha(lighten(fc.head, 0.5), 0.85));
  },
  roman(c, fc, x, y) {
    // A long straight bridge from the brow to a firm tip.
    const dir = fc.dx < 0 ? -1 : 1;
    inkLine(
      c,
      shade(fc.head, -0.28),
      0.9,
      x - dir * 0.3,
      y - 3.4,
      x + dir * 1.1,
      y - 0.2,
      x + dir * 1.1,
      y + 0.8,
      x - dir * 0.7,
      y + 1,
    );
  },
  nostrils(c, fc, x, y) {
    for (const s of SIDES) dot(c, x + s * fc.r * 0.07, y + 0.3, 0.6, shade(fc.head, -0.4));
  },
  triangle(c, fc, x, y) {
    c.fillStyle = shade(fc.head, -0.16);
    c.beginPath();
    c.moveTo(x, y - 1.7);
    c.lineTo(x + fc.r * 0.13, y + 0.9);
    c.lineTo(x - fc.r * 0.13, y + 0.9);
    c.closePath();
    c.fill();
  },
  hook(c, fc, x, y) {
    const dir = fc.dx < 0 ? -1 : 1;
    c.strokeStyle = shade(fc.head, -0.32);
    c.lineWidth = 1;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(x - dir * 0.5, y - 2.6);
    c.quadraticCurveTo(x + dir * 2.4, y - 1.4, x + dir * 1.2, y + 1);
    c.quadraticCurveTo(x + dir * 0.6, y + 1.2, x - dir * 0.2, y + 0.7);
    c.stroke();
    c.lineCap = "butt";
  },
  "cat-nose"(c, _fc, x, y) {
    // A small pink wedge with the line down to the mouth.
    c.fillStyle = "#e8788c";
    c.beginPath();
    c.moveTo(x - 1.4, y - 0.6);
    c.quadraticCurveTo(x, y - 1, x + 1.4, y - 0.6);
    c.quadraticCurveTo(x + 0.7, y + 0.8, x, y + 0.9);
    c.quadraticCurveTo(x - 0.7, y + 0.8, x - 1.4, y - 0.6);
    c.fill();
    inkLine(c, "#b8566a", 0.6, x, y + 0.8, x, y + 2);
  },
  "heart-nose"(c, _fc, x, y) {
    heart(c, x, y, 1.5, "#ef5b7b");
  },
  clown(c, fc, x, y) {
    dot(c, x, y, fc.r * 0.19, "#e0303a");
    dot(c, x - fc.r * 0.06, y - fc.r * 0.07, fc.r * 0.05, "rgba(255,255,255,0.85)");
  },
  dot(c, fc, x, y) {
    c.fillStyle = shade(fc.head, -0.25);
    c.beginPath();
    c.ellipse(x, y, 0.85, 0.65, 0, 0, TAU);
    c.fill();
  },
  button(c, fc, x, y) {
    dot(c, x, y, fc.r * 0.11, shade(fc.head, -0.1));
    dot(c, x - 0.5, y - 0.5, fc.r * 0.05, alpha(lighten(fc.head, 0.4), 0.8));
  },
  pointy(c, fc, x, y) {
    const dir = fc.dx < 0 ? -1 : 1;
    c.strokeStyle = shade(fc.head, -0.32);
    c.lineWidth = 0.9;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(x, y - 2.2);
    c.quadraticCurveTo(x + dir * 1.6, y + 0.4, x + dir * 0.9, y + 0.9);
    c.lineTo(x - dir * 0.5, y + 0.9);
    c.stroke();
    c.lineCap = "butt";
  },
  line(c, fc, x, y) {
    const dir = fc.dx < 0 ? -1 : 1;
    c.strokeStyle = shade(fc.head, -0.28);
    c.lineWidth = 0.8;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(x - dir * 0.2, y - 1.4);
    c.quadraticCurveTo(x + dir * 0.9, y + 0.2, x, y + 0.7);
    c.stroke();
    c.lineCap = "butt";
  },
  wide(c, fc, x, y) {
    c.fillStyle = alpha(shade(fc.head, -0.12), 0.8);
    c.beginPath();
    c.ellipse(x, y + 0.2, fc.r * 0.16, fc.r * 0.09, 0, 0, TAU);
    c.fill();
    dot(c, x - fc.r * 0.08, y + 0.6, 0.55, shade(fc.head, -0.34));
    dot(c, x + fc.r * 0.08, y + 0.6, 0.55, shade(fc.head, -0.34));
    dot(c, x - 0.4, y - 0.5, 0.6, alpha(lighten(fc.head, 0.45), 0.7));
  },
  snub(c, fc, x, y) {
    c.fillStyle = alpha(shade(fc.head, -0.08), 0.9);
    c.beginPath();
    c.ellipse(x, y, fc.r * 0.1, fc.r * 0.08, 0, 0, TAU);
    c.fill();
    dot(c, x - fc.r * 0.045, y + 0.35, 0.45, shade(fc.head, -0.36));
    dot(c, x + fc.r * 0.045, y + 0.35, 0.45, shade(fc.head, -0.36));
  },
};

/** Lips with some colour: the skin pulled toward rose. */
const lipTone = (head: string) => (lum(head) > 0.45 ? "#d9707c" : shade(head, -0.12));

export function smileArc(c: Ctx, fc: Face, x: number, y: number, w: number, lw = 1.3) {
  c.strokeStyle = fc.lips;
  c.lineWidth = lw;
  c.lineCap = "round";
  c.beginPath();
  c.arc(x, y - w * 0.6, w, Math.PI * 0.22, Math.PI * 0.78);
  c.stroke();
  c.lineCap = "butt";
}

const MOUTHS: Record<LobbyMouth, (c: Ctx, fc: Face, x: number, y: number, w: number) => void> = {
  ...PACK_MOUTHS,
  ...OFFICE_MOUTHS,
  buck(c, fc, x, y, w) {
    smileArc(c, fc, x, y, w);
    c.fillStyle = WHITE;
    c.strokeStyle = fc.lips;
    c.lineWidth = 0.5;
    for (const k of [-0.42, 0.02]) {
      c.beginPath();
      c.rect(x + w * k, y + w * 0.28, w * 0.4, w * 0.6);
      c.fill();
      c.stroke();
    }
  },
  wavy(c, fc, x, y, w) {
    inkLine(c, fc.lips, 1.2, x - w, y, x - w * 0.5, y - w * 0.3, x, y, x + w * 0.5, y + w * 0.3, x + w, y);
  },
  kiss(c, fc, x, y, w) {
    c.strokeStyle = lipTone(fc.head);
    c.lineWidth = 1.5;
    c.lineCap = "round";
    c.beginPath();
    c.arc(x - w * 0.1, y - w * 0.28, w * 0.3, -Math.PI * 0.6, Math.PI * 0.5);
    c.arc(x - w * 0.1, y + w * 0.3, w * 0.3, -Math.PI * 0.5, Math.PI * 0.6);
    c.stroke();
    c.lineCap = "butt";
    heart(c, x + w * 1.1, y - w * 0.45, w * 0.36, "#ef5a7a");
  },
  braces(c, _fc, x, y, w) {
    c.fillStyle = WHITE;
    c.strokeStyle = MOUTH;
    c.lineWidth = 0.9;
    c.beginPath();
    c.roundRect(x - w, y - w * 0.42, w * 2, w * 0.95, w * 0.4);
    c.fill();
    c.stroke();
    inkLine(c, "#6b7280", 0.7, x - w * 0.9, y + w * 0.05, x + w * 0.9, y + w * 0.05);
    c.fillStyle = "#38a3d8";
    for (const k of [-0.6, -0.2, 0.2, 0.6]) c.fillRect(x + w * k - 0.55, y + w * 0.05 - 0.55, 1.1, 1.1);
  },
  zip(c, fc, x, y, w) {
    inkLine(c, fc.lips, 1.2, x - w, y, x + w * 0.9, y);
    for (let i = 0; i < 6; i++) {
      const tx = x - w * 0.85 + i * w * 0.32;
      inkLine(c, fc.lips, 0.6, tx, y - w * 0.26, tx, y + w * 0.26);
    }
    c.fillStyle = "#aab2bd";
    c.fillRect(x + w * 0.9, y - 0.4, 1.4, 3);
  },
  smile(c, fc, x, y, w) {
    smileArc(c, fc, x, y, w);
  },
  grin(c, _fc, x, y, w) {
    c.fillStyle = MOUTH;
    c.beginPath();
    c.arc(x, y - w * 0.35, w * 1.05, 0, Math.PI);
    c.closePath();
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = WHITE;
    c.fillRect(x - w * 1.1, y - w * 0.4, w * 2.2, w * 0.4);
    c.fillStyle = TONGUE;
    c.beginPath();
    c.ellipse(x, y + w * 0.75, w * 0.6, w * 0.35, 0, 0, TAU);
    c.fill();
    c.restore();
  },
  open(c, _fc, x, y, w) {
    c.fillStyle = MOUTH;
    c.beginPath();
    c.ellipse(x, y, w * 0.6, w * 0.72, 0, 0, TAU);
    c.fill();
    c.fillStyle = TONGUE;
    c.beginPath();
    c.ellipse(x, y + w * 0.35, w * 0.4, w * 0.28, 0, 0, TAU);
    c.fill();
  },
  flat(c, fc, x, y, w) {
    c.strokeStyle = fc.lips;
    c.lineWidth = 1.2;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(x - w * 0.6, y);
    c.quadraticCurveTo(x, y + 0.3, x + w * 0.6, y);
    c.stroke();
    c.lineCap = "butt";
  },
  smirk(c, fc, x, y, w) {
    c.strokeStyle = fc.lips;
    c.lineWidth = 1.3;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(x - w * 0.8, y);
    c.quadraticCurveTo(x + w * 0.2, y + w * 0.45, x + w * 0.9, y - w * 0.45);
    c.stroke();
    c.lineCap = "butt";
  },
  tongue(c, fc, x, y, w) {
    c.fillStyle = TONGUE;
    c.beginPath();
    c.roundRect(x - w * 0.35, y, w * 0.7, w * 0.75, w * 0.3);
    c.fill();
    c.strokeStyle = shade(TONGUE, -0.2);
    c.lineWidth = 0.5;
    c.beginPath();
    c.moveTo(x, y + w * 0.15);
    c.lineTo(x, y + w * 0.5);
    c.stroke();
    smileArc(c, fc, x, y, w);
  },
  oh(c, fc, x, y, w) {
    c.fillStyle = MOUTH;
    c.strokeStyle = fc.lips;
    c.lineWidth = 0.8;
    c.beginPath();
    c.ellipse(x, y + 0.3, w * 0.4, w * 0.48, 0, 0, TAU);
    c.fill();
    c.stroke();
  },
  teeth(c, fc, x, y, w) {
    c.fillStyle = MOUTH;
    c.beginPath();
    c.moveTo(x - w * 1.0, y - w * 0.3);
    c.quadraticCurveTo(x, y - w * 0.05, x + w * 1.0, y - w * 0.3);
    c.quadraticCurveTo(x, y + w * 1.0, x - w * 1.0, y - w * 0.3);
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = WHITE;
    c.fillRect(x - w, y - w * 0.4, w * 2, w * 0.5);
    c.strokeStyle = "rgba(120,90,80,0.35)";
    c.lineWidth = 0.35;
    c.beginPath();
    c.moveTo(x, y - w * 0.3);
    c.lineTo(x, y + w * 0.1);
    c.stroke();
    c.restore();
    c.strokeStyle = fc.lips;
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(x - w * 1.0, y - w * 0.3);
    c.quadraticCurveTo(x, y + w * 1.0, x + w * 1.0, y - w * 0.3);
    c.stroke();
  },
  cat(c, fc, x, y, w) {
    c.strokeStyle = fc.lips;
    c.lineWidth = 1.1;
    c.lineCap = "round";
    c.beginPath();
    c.arc(x - w * 0.36, y - w * 0.1, w * 0.36, 0.1, Math.PI - 0.2);
    c.arc(x + w * 0.36, y - w * 0.1, w * 0.36, 0.2, Math.PI - 0.1);
    c.stroke();
    c.lineCap = "butt";
  },
  pout(c, fc, x, y, w) {
    c.fillStyle = lipTone(fc.head);
    c.beginPath();
    c.ellipse(x, y + 0.1, w * 0.36, w * 0.3, 0, 0, TAU);
    c.fill();
    c.strokeStyle = shade(lipTone(fc.head), -0.3);
    c.lineWidth = 0.55;
    c.beginPath();
    c.moveTo(x - w * 0.25, y + 0.1);
    c.lineTo(x + w * 0.25, y + 0.1);
    c.stroke();
    dot(c, x - w * 0.1, y - w * 0.08, w * 0.08, "rgba(255,255,255,0.55)");
  },
  fang(c, fc, x, y, w) {
    smileArc(c, fc, x, y, w);
    c.fillStyle = WHITE;
    c.beginPath();
    c.moveTo(x + w * 0.25, y + w * 0.28);
    c.lineTo(x + w * 0.5, y + w * 0.25);
    c.lineTo(x + w * 0.4, y + w * 0.62);
    c.closePath();
    c.fill();
    c.strokeStyle = fc.lips;
    c.lineWidth = 0.35;
    c.stroke();
  },
  lips(c, fc, x, y, w) {
    const tone = lipTone(fc.head);
    c.fillStyle = tone;
    c.beginPath();
    c.moveTo(x - w * 0.75, y);
    c.quadraticCurveTo(x - w * 0.35, y - w * 0.45, x, y - w * 0.22);
    c.quadraticCurveTo(x + w * 0.35, y - w * 0.45, x + w * 0.75, y);
    c.quadraticCurveTo(x, y + w * 0.62, x - w * 0.75, y);
    c.fill();
    c.strokeStyle = shade(tone, -0.35);
    c.lineWidth = 0.55;
    c.beginPath();
    c.moveTo(x - w * 0.72, y);
    c.quadraticCurveTo(x, y + w * 0.12, x + w * 0.72, y);
    c.stroke();
    dot(c, x - w * 0.15, y + w * 0.25, w * 0.1, "rgba(255,255,255,0.5)");
  },
  small(c, fc, x, y, w) {
    smileArc(c, fc, x, y + w * 0.1, w * 0.55, 1.1);
  },
};

const FRECKLES = [-0.16, -0.05, -0.04, -0.09, 0.08, -0.02, -0.1, 0.06, 0.04, 0.05, 0.14, 0.08] as const;

function heart(c: Ctx, x: number, y: number, s: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(x, y + s * 0.9);
  c.bezierCurveTo(x - s * 1.4, y - s * 0.1, x - s * 0.5, y - s * 1.1, x, y - s * 0.35);
  c.bezierCurveTo(x + s * 0.5, y - s * 1.1, x + s * 1.4, y - s * 0.1, x, y + s * 0.9);
  c.fill();
}

function star(c: Ctx, x: number, y: number, o: number, fill: string) {
  const i = o * 0.42;
  c.fillStyle = fill;
  c.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rad = k % 2 === 0 ? o : i;
    c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  c.closePath();
  c.fill();
}

/** A face extra: under the eyes (blush, paint) and/or over them (liner, patch). `hides` keeps one eye shut under a patch. */
export type Extra = {
  under?: (c: Ctx, fc: Face, x: number, y: number, side: number) => void;
  over?: (c: Ctx, fc: Face, x: number, y: number, side: number) => void;
  hides?: number;
};

/** Rosy cheeks: a flat, hard-edged oval, stronger than the everyday warmth (`skinShading`). */
export function blush(c: Ctx, fc: Face, x: number, y: number) {
  c.fillStyle = fc.deep ? "rgba(214,84,104,0.42)" : "rgba(240,102,124,0.42)";
  c.beginPath();
  c.ellipse(x, y, fc.r * 0.24, fc.r * 0.16, 0, 0, TAU);
  c.fill();
}

function freckles(c: Ctx, fc: Face, x: number, y: number) {
  c.fillStyle = alpha(shade(fc.head, fc.deep ? -0.15 : -0.3), 0.8);
  for (let i = 0; i + 1 < FRECKLES.length; i += 2) {
    c.beginPath();
    c.arc(x + FRECKLES[i]! * fc.r * 1.6, y + FRECKLES[i + 1]! * fc.r * 1.6, 0.42 + (i % 4) * 0.06, 0, TAU);
    c.fill();
  }
}

const CHEEKS: Record<Exclude<LobbyCheeks, "none">, Extra> = {
  ...PACK_CHEEKS,
  ...OFFICE_CHEEKS,
  blush: { under: (c, fc, x, y) => blush(c, fc, x, y) },
  freckles: { under: (c, fc, x, y) => freckles(c, fc, x, y) },
  "blush-freckles": {
    under(c, fc, x, y) {
      blush(c, fc, x, y);
      freckles(c, fc, x, y);
    },
  },
  mole: {
    under(c, fc, x, y, side) {
      if (side > 0) dot(c, x + fc.r * 0.02, y + fc.r * 0.12, 0.6, shade(fc.head, -0.45));
    },
  },
  "beauty-mark": {
    under(c, fc, x, _y, side) {
      if (side > 0) dot(c, x - fc.r * 0.32, fc.r * 0.4, 0.55, shade(fc.head, -0.5));
    },
  },
  scar: {
    under(c, fc, x, y, side) {
      if (side > 0) return;
      c.strokeStyle = fc.deep ? alpha(lighten(fc.head, 0.25), 0.9) : alpha(shade(fc.head, -0.22), 0.9);
      c.lineWidth = 0.7;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(x - fc.r * 0.12, y - fc.r * 0.14);
      c.lineTo(x + fc.r * 0.1, y + fc.r * 0.08);
      c.moveTo(x - fc.r * 0.07, y - fc.r * 0.01);
      c.lineTo(x - fc.r * 0.01, y - fc.r * 0.07);
      c.moveTo(x, y + fc.r * 0.06);
      c.lineTo(x + fc.r * 0.05, y + fc.r * 0.01);
      c.stroke();
      c.lineCap = "butt";
    },
  },
  eyeshadow: {
    under(c, fc, x, _y, side) {
      const ey = fc.r * EYE_Y;
      const g = c.createRadialGradient(x, ey - fc.r * 0.14, 0, x, ey - fc.r * 0.14, fc.r * 0.26);
      g.addColorStop(0, "rgba(150,90,200,0.55)");
      g.addColorStop(1, "rgba(150,90,200,0)");
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(
        x - side * 0.6 + side * fc.r * 0.25 - side * fc.r * 0.2,
        ey - fc.r * 0.12,
        fc.r * 0.26,
        fc.r * 0.17,
        0,
        0,
        TAU,
      );
      c.fill();
    },
  },
  liner: {
    over(c, fc, x, _y, side) {
      const ey = fc.r * EYE_Y;
      const s = fc.r * 0.13;
      c.strokeStyle = PUPIL;
      c.lineWidth = 0.9;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(x - side * s * 1.2, ey - s * 0.9);
      c.quadraticCurveTo(x + side * s * 0.4, ey - s * 1.5, x + side * s * 1.4, ey - s * 0.6);
      c.lineTo(x + side * s * 2.1, ey - s * 1.25);
      c.stroke();
      c.lineCap = "butt";
    },
  },
  facepaint: {
    under(c, fc, x, y) {
      c.fillStyle = "rgba(229,83,61,0.85)";
      c.fillRect(x - fc.r * 0.17, y - fc.r * 0.07, fc.r * 0.34, fc.r * 0.055);
      c.fillStyle = "rgba(56,163,216,0.85)";
      c.fillRect(x - fc.r * 0.17, y + fc.r * 0.03, fc.r * 0.34, fc.r * 0.055);
    },
  },
  hearts: { under: (c, fc, x, y) => heart(c, x, y, fc.r * 0.08, "#ef5a7a") },
  stars: { under: (c, fc, x, y) => star(c, x, y, fc.r * 0.1, "#f2b705") },
  bandage: {
    under(c, fc, x, y, side) {
      if (side < 0) return;
      c.save();
      c.translate(x, y - fc.r * 0.02);
      c.rotate(-0.5);
      c.fillStyle = "#f3d6b4";
      c.beginPath();
      c.roundRect(-fc.r * 0.2, -fc.r * 0.065, fc.r * 0.4, fc.r * 0.13, fc.r * 0.06);
      c.fill();
      c.fillStyle = "#e2b98c";
      c.fillRect(-fc.r * 0.06, -fc.r * 0.065, fc.r * 0.12, fc.r * 0.13);
      c.restore();
    },
  },
  eyepatch: {
    hides: -1,
    over(c, fc, x, _y, side) {
      if (side > 0) return;
      const ey = fc.r * EYE_Y;
      c.strokeStyle = "#1d1a1a";
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(-fc.r, ey - fc.r * 0.5);
      c.lineTo(fc.r, ey - fc.r * 0.62);
      c.stroke();
      c.fillStyle = "#1d1a1a";
      c.beginPath();
      c.ellipse(x, ey + 0.2, fc.r * 0.21, fc.r * 0.19, 0, 0, TAU);
      c.fill();
      c.fillStyle = "rgba(255,255,255,0.18)";
      c.beginPath();
      c.ellipse(x - fc.r * 0.06, ey - fc.r * 0.06, fc.r * 0.07, fc.r * 0.04, -0.4, 0, TAU);
      c.fill();
    },
  },
  whiskers: {
    under(c, fc, x, y, side) {
      c.strokeStyle = alpha(fc.ink, 0.7);
      c.lineWidth = 0.55;
      c.lineCap = "round";
      c.beginPath();
      for (let i = -1; i <= 1; i++) {
        c.moveTo(x - side * fc.r * 0.08, y + fc.r * 0.06 + i * 1.1);
        c.lineTo(x + side * fc.r * 0.2, y + fc.r * 0.02 + i * 1.6);
      }
      c.stroke();
      c.lineCap = "butt";
    },
  },
};

const STUBBLE = [
  -0.62, 0.42, -0.5, 0.58, -0.34, 0.7, -0.16, 0.78, 0, 0.8, 0.16, 0.78, 0.34, 0.7, 0.5, 0.58, 0.62, 0.42, -0.42, 0.5,
  -0.24, 0.62, 0.24, 0.62, 0.42, 0.5, -0.08, 0.68, 0.08, 0.68, -0.7, 0.25, 0.7, 0.25, -0.55, 0.35, 0.55, 0.35,
] as const;

/** A tone of the facial hair, a little softer than the hair itself. */
function beardFill(_c: Ctx, fc: Face, _y0: number, _y1: number): string {
  return shade(fc.hair, -0.04);
}

function moustacheShape(c: Ctx, fc: Face, x: number, w: number, h: number, curl: number, droop: number) {
  const r = fc.r;
  const y = r * 0.35;
  c.fillStyle = beardFill(c, fc, y - h * r, y + h * r);
  c.beginPath();
  c.moveTo(x, y - h * r * 0.6);
  c.quadraticCurveTo(x + w * r * 0.6, y - h * r * 1.1, x + w * r, y + droop * r);
  if (curl > 0) c.quadraticCurveTo(x + w * r * 1.25, y - curl * r, x + w * r * 1.05, y - curl * r * 1.3);
  c.quadraticCurveTo(x + w * r * 0.5, y + h * r * 0.5, x, y + h * r * 0.25);
  c.quadraticCurveTo(x - w * r * 0.5, y + h * r * 0.5, x - w * r * 1.05, y - curl * r * 1.3);
  if (curl > 0) c.quadraticCurveTo(x - w * r * 1.25, y - curl * r, x - w * r, y + droop * r);
  c.quadraticCurveTo(x - w * r * 0.6, y - h * r * 1.1, x, y - h * r * 0.6);
  c.closePath();
  c.fill();
  c.strokeStyle = alpha(shade(fc.hair, -0.3), 0.5);
  c.lineWidth = 0.4;
  c.stroke();
}

/**
 * A full beard: from the sideburns (at `top`) round the jaw to `depth` past the chin, its upper edge
 * curving in under the cheeks to the moustache, with the mouth left open (`inner` radii wide).
 */
function jawBeard(c: Ctx, fc: Face, depth: number, top: number, inner: number) {
  const r = fc.r;
  const x = fc.dx * 1.15;
  const chin = r * (0.99 + depth);
  const wide = Math.sqrt(1 - Math.min(0.99, top) ** 2) * r * 1.01;
  c.fillStyle = beardFill(c, fc, r * top, chin);
  c.beginPath();
  c.moveTo(-wide, r * top);
  if (fc.square) {
    // Round the box: down the sides, the corners, along the flat jaw.
    c.lineTo(-r * 1.01, r * 0.42);
    c.bezierCurveTo(-r * 1.02, chin * 0.92, -r * 0.8, chin * 1.02, x, chin * 1.03);
    c.bezierCurveTo(r * 0.8, chin * 1.02, r * 1.02, chin * 0.92, r * 1.01, r * 0.42);
    c.lineTo(wide, r * top);
  } else {
    c.bezierCurveTo(-r * 0.98, r * 0.66, x - r * 0.56, chin, x, chin);
    c.bezierCurveTo(x + r * 0.56, chin, r * 0.98, r * 0.66, wide, r * top);
  }
  c.bezierCurveTo(r * 0.82, r * 0.44, x + r * 0.62, r * 0.42, x + r * 0.32, r * 0.36);
  c.lineTo(x - r * 0.32, r * 0.36);
  c.bezierCurveTo(x - r * 0.62, r * 0.42, -r * 0.82, r * 0.44, -wide, r * top);
  c.closePath();
  if (inner > 0) {
    // Cut out round the mouth.
    c.moveTo(x + r * inner, r * 0.5);
    c.ellipse(x, r * 0.5, r * inner, r * inner * 0.62, 0, 0, TAU, true);
  }
  c.fill("evenodd");
}

/** A pointed tuft on the chin, `w` radii either side, down to `tip`. */
function chinPoint(c: Ctx, fc: Face, w: number, tip: number) {
  const x = fc.dx * 1.15;
  const r = fc.r;
  c.fillStyle = fc.hair;
  c.beginPath();
  c.moveTo(x - r * w, r * 0.68);
  c.quadraticCurveTo(x, r * 0.62, x + r * w, r * 0.68);
  c.quadraticCurveTo(x + r * w, r * 0.92, x, r * tip);
  c.quadraticCurveTo(x - r * w, r * 0.92, x - r * w, r * 0.68);
  c.fill();
}

/** In the hair colour. */
const BEARDS: Record<Exclude<LobbyBeard, "none">, (c: Ctx, fc: Face) => void> = {
  ...officeBeards({ jaw: jawBeard, moustache: moustacheShape }),
  // v2.45.
  "van-dyke"(c, fc) {
    // A curled moustache, clear of a pointed chin beard.
    moustacheShape(c, fc, fc.dx * 1.15, 0.34, 0.08, 0.1, 0);
    chinPoint(c, fc, 0.13, 1.16);
  },
  "mutton-chops"(c, fc) {
    // Full cheeks joined by the moustache, the chin bare.
    const r = fc.r;
    c.fillStyle = fc.hair;
    for (const s of SIDES) {
      if (fc.dx !== 0 && s === Math.sign(fc.dx)) continue;
      c.beginPath();
      c.moveTo(s * r * 0.99, -r * 0.16);
      c.quadraticCurveTo(s * r * 1.04, r * 0.5, s * r * 0.72, r * 0.76);
      c.quadraticCurveTo(s * r * 0.4, r * 0.7, fc.dx * 1.15 + s * r * 0.3, r * 0.42);
      c.quadraticCurveTo(s * r * 0.66, r * 0.4, s * r * 0.82, -r * 0.16);
      c.closePath();
      c.fill();
    }
    moustacheShape(c, fc, fc.dx * 1.15, 0.38, 0.09, 0, 0.1);
  },
  anchor(c, fc) {
    // A line along the jaw rising to the lip, under a thin moustache.
    const x = fc.dx * 1.15;
    const r = fc.r;
    moustacheShape(c, fc, x, 0.3, 0.06, 0, 0.03);
    c.strokeStyle = fc.hair;
    c.lineWidth = r * 0.12;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(x - r * 0.4, r * 0.74);
    c.quadraticCurveTo(x, r * 1.02, x + r * 0.4, r * 0.74);
    c.moveTo(x, r * 0.68);
    c.lineTo(x, r * 0.88);
    c.stroke();
    c.lineCap = "butt";
  },
  "fu-manchu"(c, fc) {
    // Two long tips hanging past the chin.
    const x = fc.dx * 1.15;
    const r = fc.r;
    moustacheShape(c, fc, x, 0.3, 0.07, 0, 0.05);
    c.fillStyle = fc.hair;
    for (const s of SIDES) {
      c.beginPath();
      c.moveTo(x + s * r * 0.22, r * 0.34);
      c.quadraticCurveTo(x + s * r * 0.5, r * 0.5, x + s * r * 0.36, r * 1.22);
      c.quadraticCurveTo(x + s * r * 0.34, r * 0.6, x + s * r * 0.16, r * 0.42);
      c.fill();
    }
  },
  "braided-beard"(c, fc) {
    jawBeard(c, fc, 0.08, 0.12, 0.2);
    moustacheShape(c, fc, fc.dx * 1.15, 0.38, 0.1, 0, 0.1);
    const x = fc.dx * 1.15;
    const r = fc.r;
    for (let i = 0; i < 3; i++) {
      dot(c, x, r * (1.02 + i * 0.2), r * (0.17 - i * 0.02), i % 2 === 0 ? fc.hair : shade(fc.hair, -0.16));
    }
    dot(c, x, r * 1.6, r * 0.09, "#e0a526");
  },
  "wizard-beard"(c, fc) {
    // Down over the chest, waving to a point.
    const x = fc.dx * 1.15;
    const r = fc.r;
    jawBeard(c, fc, 0.3, 0.06, 0.2);
    c.fillStyle = fc.hair;
    c.beginPath();
    c.moveTo(x - r * 0.62, r * 0.78);
    c.bezierCurveTo(x - r * 0.6, r * 1.3, x - r * 0.3, r * 1.5, x - r * 0.06, r * 1.86);
    c.bezierCurveTo(x + r * 0.24, r * 1.5, x + r * 0.6, r * 1.34, x + r * 0.62, r * 0.78);
    c.closePath();
    c.fill();
    const part = shade(fc.hair, lum(fc.hair) > 0.5 ? -0.14 : 0.1);
    inkLine(c, part, 0.7, x - r * 0.2, r * 0.96, x - r * 0.12, r * 1.44);
    inkLine(c, part, 0.7, x + r * 0.2, r * 0.96, x + r * 0.1, r * 1.4);
    moustacheShape(c, fc, x, 0.44, 0.12, 0, 0.16);
  },
  stubble(c, fc) {
    c.fillStyle = alpha(fc.hair, 0.16);
    c.beginPath();
    c.arc(0, 0, fc.r * 0.99, 0.25, Math.PI - 0.25);
    c.quadraticCurveTo(fc.dx, fc.r * 0.2, fc.r * 0.95, fc.r * 0.25);
    c.fill();
    c.fillStyle = alpha(fc.hair, 0.6);
    for (let i = 0; i + 1 < STUBBLE.length; i += 2)
      c.fillRect(fc.dx * 0.8 + STUBBLE[i]! * fc.r - 0.35, STUBBLE[i + 1]! * fc.r - 0.35, 0.7, 0.7);
  },
  moustache(c, fc) {
    moustacheShape(c, fc, fc.dx * 1.15, 0.36, 0.1, 0, 0.06);
  },
  goatee(c, fc) {
    const x = fc.dx * 1.15;
    moustacheShape(c, fc, x, 0.3, 0.09, 0, 0.08);
    c.fillStyle = beardFill(c, fc, fc.r * 0.62, fc.r * 0.98);
    c.beginPath();
    c.moveTo(x - fc.r * 0.2, fc.r * 0.66);
    c.quadraticCurveTo(x, fc.r * 0.6, x + fc.r * 0.2, fc.r * 0.66);
    c.quadraticCurveTo(x + fc.r * 0.18, fc.r * 0.92, x, fc.r * 1.0);
    c.quadraticCurveTo(x - fc.r * 0.18, fc.r * 0.92, x - fc.r * 0.2, fc.r * 0.66);
    c.fill();
  },
  beard(c, fc) {
    jawBeard(c, fc, 0.12, 0.12, 0.2);
    moustacheShape(c, fc, fc.dx * 1.15, 0.36, 0.1, 0, 0.08);
  },
  "short-beard"(c, fc) {
    c.globalAlpha = 0.85;
    jawBeard(c, fc, -0.04, 0.3, 0.22);
    c.globalAlpha = 1;
    moustacheShape(c, fc, fc.dx * 1.15, 0.32, 0.08, 0, 0.05);
  },
  "long-beard"(c, fc) {
    jawBeard(c, fc, 0.55, 0.1, 0.2);
    moustacheShape(c, fc, fc.dx * 1.15, 0.4, 0.11, 0, 0.12);
  },
  chinstrap(c, fc) {
    const r = fc.r;
    c.strokeStyle = fc.hair;
    c.lineWidth = r * 0.1;
    c.lineCap = "round";
    c.beginPath();
    c.arc(fc.dx * 0.4, 0, r * 0.93, 0.15, Math.PI - 0.15);
    c.stroke();
    c.lineCap = "butt";
  },
  handlebar(c, fc) {
    moustacheShape(c, fc, fc.dx * 1.15, 0.42, 0.09, 0.14, -0.02);
  },
  pencil(c, fc) {
    const x = fc.dx * 1.15;
    c.strokeStyle = fc.hair;
    c.lineWidth = 0.8;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(x - fc.r * 0.3, fc.r * 0.36);
    c.quadraticCurveTo(x, fc.r * 0.3, x + fc.r * 0.3, fc.r * 0.36);
    c.stroke();
    c.lineCap = "butt";
  },
  walrus(c, fc) {
    moustacheShape(c, fc, fc.dx * 1.15, 0.42, 0.17, 0, 0.2);
    c.strokeStyle = alpha(shade(fc.hair, -0.3), 0.5);
    c.lineWidth = 0.4;
    c.beginPath();
    for (let i = -3; i <= 3; i++) {
      const x = fc.dx * 1.15 + i * fc.r * 0.1;
      c.moveTo(x, fc.r * 0.32);
      c.lineTo(x + i * 0.1, fc.r * 0.52);
    }
    c.stroke();
  },
  sideburns(c, fc) {
    const r = fc.r;
    c.fillStyle = beardFill(c, fc, -r * 0.2, r * 0.5);
    for (const s of SIDES) {
      if (fc.dx !== 0 && s === Math.sign(fc.dx)) continue;
      c.beginPath();
      c.moveTo(s * r * 0.98, -r * 0.2);
      c.lineTo(s * r * 0.82, -r * 0.2);
      c.quadraticCurveTo(s * r * 0.78, r * 0.2, s * r * 0.84, r * 0.48);
      c.quadraticCurveTo(s * r * 0.93, r * 0.42, s * r * 0.99, r * 0.15);
      c.closePath();
      c.fill();
    }
  },
  "soul-patch"(c, fc) {
    const x = fc.dx * 1.15;
    c.fillStyle = fc.hair;
    c.beginPath();
    c.moveTo(x - fc.r * 0.06, fc.r * 0.66);
    c.lineTo(x + fc.r * 0.06, fc.r * 0.66);
    c.lineTo(x, fc.r * 0.82);
    c.closePath();
    c.fill();
  },
};

/** A passing expression from an emote (or sleep), shown on a drawn face. */
export type FigureMood =
  | "happy"
  | "laugh"
  | "surprised"
  | "sad"
  | "angry"
  | "sleep"
  /** A mouthful: the cheek full and the mouth shut, the jaw open, and how good it was. */
  | "chew"
  | "munch"
  | "enjoy";

/** The face parts a mood swaps in for a moment; the rest of the face stays the person's own. */
function withMood(a: LobbyAvatar, mood: FigureMood): LobbyAvatar {
  switch (mood) {
    case "happy":
      return { ...a, mouth: "grin" };
    case "laugh":
      return { ...a, eyes: "happy", mouth: "open" };
    case "surprised":
      return { ...a, eyes: "wide", brows: "raised", mouth: "oh" };
    case "sad":
      return { ...a, brows: "worried", mouth: "flat" };
    case "angry":
      return { ...a, brows: "angry", mouth: "flat" };
    case "sleep":
      return { ...a, eyes: "calm", mouth: "flat" };
    case "chew":
      return { ...a, mouth: "flat" };
    case "munch":
      return { ...a, mouth: "oh" };
    case "enjoy":
      return { ...a, eyes: "happy", mouth: "smile" };
  }
}

/**
 * The everyday nose of the cel look: a small flat wedge of shade, its lit side open, so every
 * drawn face has one even without a nose picked.
 */
function wedgeNose(c: Ctx, fc: Face, x: number, y: number) {
  const dir = fc.dx < 0 ? -1 : 1;
  const k = fc.r * 0.09;
  c.fillStyle = alpha(shade(fc.head, fc.deep ? -0.16 : -0.24), 0.8);
  c.beginPath();
  c.moveTo(x + dir * k * 0.15, y - k * 1.3);
  c.quadraticCurveTo(x + dir * k * 1.1, y + k * 0.4, x + dir * k * 0.55, y + k * 0.85);
  c.lineTo(x - dir * k * 0.55, y + k * 0.85);
  c.quadraticCurveTo(x + dir * k * 0.2, y + k * 0.3, x + dir * k * 0.15, y - k * 1.3);
  c.fill();
}

/** A frown, for the sad mood. */
function frown(c: Ctx, fc: Face, x: number, y: number, w: number) {
  c.strokeStyle = fc.lips;
  c.lineWidth = 1.3;
  c.lineCap = "round";
  c.beginPath();
  c.arc(x, y + w * 0.9, w * 0.8, Math.PI * 1.25, Math.PI * 1.75);
  c.stroke();
  c.lineCap = "butt";
}

/** A mouthful tucked in one cheek: a round bulge with its shade under it. */
function fullCheek(c: Ctx, fc: Face, dx: number, r: number) {
  const x = dx * 1.2 + (fc.dx < 0 ? -1 : 1) * r * 0.36;
  const y = r * 0.47;
  c.fillStyle = shade(fc.head, fc.deep ? -0.07 : -0.1);
  c.beginPath();
  c.ellipse(x + r * 0.02, y + r * 0.04, r * 0.2, r * 0.17, 0, 0, TAU);
  c.fill();
  c.fillStyle = shade(fc.head, 0.03);
  c.beginPath();
  c.ellipse(x - r * 0.02, y, r * 0.18, r * 0.145, 0, 0, TAU);
  c.fill();
}

/** Everyday rosy cheeks: small flat pink ovals under the eyes, hard edged like the rest of the cel look. */
function skinShading(c: Ctx, fc: Face) {
  const { r } = fc;
  c.fillStyle = fc.deep ? "rgba(206,86,96,0.2)" : "rgba(238,110,118,0.24)";
  c.beginPath();
  for (const side of SIDES) {
    const x = eyeX(fc, side) + side * r * 0.1;
    c.moveTo(x + r * 0.17, r * 0.33);
    c.ellipse(x, r * 0.33, r * 0.17, r * 0.1, 0, 0, TAU);
  }
  c.fill();
}

/** The whole drawn face, back to front: shading, extras under, facial hair, eyes, brows, nose, mouth, extras over. */
export function drawDrawnFace(c: Ctx, own: LobbyAvatar, fc: Face, mood: FigureMood | null) {
  const a = mood ? withMood(own, mood) : own;
  const { r, dx } = fc;
  const s = r * 0.13;
  const ey = r * EYE_Y;
  skinShading(c, fc);
  const extra = a.cheeks === "none" ? null : CHEEKS[a.cheeks];
  if (extra?.under) for (const side of SIDES) extra.under(c, fc, eyeX(fc, side) + side * r * 0.2, r * 0.32, side);
  if (a.beard !== "none") BEARDS[a.beard](c, fc);
  const blinking = fc.blink > 0 && !NO_BLINK.has(a.eyes);
  for (const side of SIDES) {
    if (extra?.hides === side) continue;
    // A wink keeps its closed eye; only the open one blinks.
    if (blinking && !(a.eyes === "wink" && side > 0)) blinkingEye(c, fc, a.eyes, eyeX(fc, side), ey, s, side);
    else EYES[a.eyes](c, fc, eyeX(fc, side), ey, s, side);
  }
  if (a.brows !== "none") for (const side of SIDES) BROWS[a.brows](c, fc, eyeX(fc, side), r * BROW_Y, side);
  if (a.nose !== "none") NOSES[a.nose](c, fc, dx * 1.3, r * 0.24);
  else wedgeNose(c, fc, dx * 1.3, r * 0.22);
  if (mood === "chew") fullCheek(c, fc, dx, r);
  if (mood === "sad") frown(c, fc, dx * 1.2, r * 0.5, r * 0.26);
  else MOUTHS[a.mouth](c, fc, dx * 1.2, r * 0.5, r * 0.26);
  if (extra?.over) for (const side of SIDES) extra.over(c, fc, eyeX(fc, side), r * 0.32, side);
}
