import { outlined } from "./interact-outline";
import { CEL_CONTACT, celOval, celShade } from "./cel";
import { shade } from "./figure-draw";
import { castBelow, softOval } from "./light-cast";
import { canvasFont } from "./lobby-font";
import type { Scene } from "./lobby-draw";
import { clamp01, lerp, smoothstep } from "./procedural";
import type { PetDraw, PetFrame } from "./pets-layer";
import type { PetAccessory, PetSpot, RoomPet } from "./pets";
import { FLOOR, petClock, petSeed, restingFeet } from "./pets-motion";
import { buildOf, createRig, poseInto, R, yarnAt, type PetBuild, type Rig } from "./pets-rig";

/**
 * The resident cats and dogs, drawn from their rig (pets-rig.ts) at any heading: hips, shoulders,
 * head, feet and tail are points on the floor plan with a height, and each is drawn where that lands
 * on screen. So a pet turns by turning: side, three quarters, front and back are one drawing seen
 * from different sides, never a sprite swapped for another.
 *
 * The look is the world's cel look (cel.ts): chunky round volumes in flat colour with one hard shade
 * crescent on the lower right, over a hard contact shadow. A coat's marks sit on the body's surface
 * and go round it as it turns. A season adds a small accessory on the head or neck
 * (`PET_SEASON_ACCESSORY`). Reduced motion draws a still rig (the layer passes phase 0).
 *
 * Cheap: some forty flat fills and strokes a pet, no clips or gradients, nothing allocated per
 * frame; a coat's colours are worked out once.
 */

type Ctx = CanvasRenderingContext2D;

const TAU = Math.PI * 2;
const PINK = "#e99aa6";
const TONGUE = "#e86a7e";
const INK = "#1d1a1c";
/** Height on screen of a unit of height on a round body (seen a little from above). */
const RISE = 0.86;

const tri = (ctx: Ctx, ax: number, ay: number, bx: number, by: number, cx: number, cy: number, colour: string) => {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.lineTo(cx, cy);
  ctx.closePath();
  ctx.fill();
};
const box = (ctx: Ctx, x: number, y: number, w: number, h: number, colour: string) => {
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w, h);
};
const oval = (ctx: Ctx, x: number, y: number, rx: number, ry: number, colour: string, rot = 0) => {
  if (rx <= 0.05 || ry <= 0.05) return;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
};

/** The colours of each part of a coat, lit and in shade. */
type Coat = {
  body: string;
  bodyDark: string;
  /** The underside: the belly where the pattern has one, else the body in shade. */
  under: string;
  chest: string | null;
  head: string;
  headDark: string;
  face: string | null;
  muzzle: string;
  muzzleDark: string;
  ear: string;
  earDark: string;
  tail: string;
  tailTip: string | null;
  /** Legs and paws from the light into the shade behind the body. */
  legs: readonly string[];
  paws: readonly string[];
  mark: string;
  mark2: string;
};
/** `SHADES` steps from a colour to its shade. */
function intoShade(colour: string): string[] {
  const channels = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
  const lit = channels(colour);
  const dark = channels(celShade(colour));
  return Array.from({ length: SHADES }, (_, i) => {
    const k = (i / (SHADES - 1)) * 1.1;
    return `rgb(${lit.map((v, n) => Math.max(0, Math.round(v + (dark[n]! - v) * k))).join(",")})`;
  });
}
const coats = new Map<string, Coat>();
function coatOf(pet: RoomPet): Coat {
  const known = coats.get(pet.id);
  if (known) return known;
  const { coat } = pet;
  const points = coat.pattern === "points";
  const cat = pet.species === "cat";
  const white = coat.pattern === "tuxedo" || coat.pattern === "socks" || coat.pattern === "patch" || points;
  const head = points && cat ? shade(coat.base, -0.05) : coat.base;
  const ear = points || coat.pattern === "calico" ? coat.accent : coat.base;
  const earShown = cat || pet.build === "corgi" ? ear : shade(ear, -0.18);
  const leg = points ? coat.accent : coat.base;
  const paw = coat.pattern === "socks" || coat.pattern === "tuxedo" ? coat.belly : leg;
  const muzzle = cat
    ? points
      ? coat.accent
      : white || coat.pattern === "calico"
        ? coat.belly
        : shade(coat.base, 0.14)
    : points || coat.pattern === "patch"
      ? coat.belly
      : shade(coat.base, 0.14);
  const made: Coat = {
    body: coat.base,
    bodyDark: celShade(coat.base),
    under: white ? celShade(coat.belly) : celShade(coat.base),
    chest: white ? coat.belly : shade(coat.base, 0.1),
    head,
    headDark: celShade(head),
    face: points && cat ? coat.accent : null,
    muzzle,
    muzzleDark: celShade(muzzle),
    ear: earShown,
    earDark: celShade(earShown),
    tail: points || coat.pattern === "tabby" ? coat.accent : coat.base,
    tailTip:
      coat.pattern === "socks" || coat.pattern === "tuxedo"
        ? coat.belly
        : coat.pattern === "tabby"
          ? shade(coat.accent, -0.25)
          : null,
    legs: intoShade(leg),
    paws: intoShade(paw),
    mark: coat.accent === coat.base ? shade(coat.base, -0.2) : coat.accent,
    mark2: "#3b3029",
  };
  coats.set(pet.id, made);
  return made;
}

/** Where the head and neck ended up, for the accessory. */
type Anchor = {
  /** Middle of the head, its radius, how far it faces the viewer (-1 back, 1 front) and right. */
  x: number;
  y: number;
  r: number;
  toward: number;
  right: number;
  roll: number;
  neckX: number;
  neckY: number;
  earX: number;
  earY: number;
};
const anchor: Anchor = {
  x: 0,
  y: 0,
  r: 4,
  toward: 0,
  right: 1,
  roll: 0,
  neckX: 0,
  neckY: 0,
  earX: 0,
  earY: 0,
};

// ---------------------------------------------------------------------------------------------
// The body

/** The body's joints on the floor plan and on screen, worked out once a pet. */
const J = { hx: 0, hy: 0, hz: 0, sx: 0, sy: 0, sz: 0, mx: 0, my: 0, mz: 0, hh: 0, sh: 0 };

function joints(b: PetBuild, rig: Rig, heading: number) {
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  const half = b.half * rig[R.len]!;
  const shift = rig[R.shift]!;
  J.sh = heading + rig[R.bend]!;
  J.hh = heading - rig[R.bend]!;
  J.mx = c * shift;
  J.my = s * shift;
  J.sx = J.mx + Math.cos(J.sh) * half;
  J.sy = J.my + Math.sin(J.sh) * half;
  J.hx = J.mx - Math.cos(J.hh) * half - s * rig[R.sway]!;
  J.hy = J.my - Math.sin(J.hh) * half + c * rig[R.sway]!;
  // Bent, the ends come round and the middle bulges out.
  const curl = rig[R.curl]!;
  J.hz = rig[R.hipZ]! + rig[R.lift]!;
  J.sz = rig[R.shoZ]! + rig[R.lift]!;
  J.mz = (J.hz + J.sz) / 2 + curl * 0.8;
}

/** The outline of the trunk, hips to shoulders round the middle, as one path to fill. */
function trunk(ctx: Ctx, r0: number, r1: number, dx: number, dy: number, flat: number, neck: number) {
  const x0 = J.hx + dx;
  const y0 = J.hy * FLOOR - J.hz + dy;
  const x1 = J.sx + dx;
  const y1 = J.sy * FLOOR - J.sz + dy;
  // The curve through the middle has its control point as far again past it.
  const cx = (J.mx + dx) * 2 - (x0 + x1) / 2;
  const cy = (J.my * FLOOR - J.mz + dy) * 2 - (y0 + y1) / 2;
  const ax = cx - x0;
  const ay = cy - y0;
  const al = Math.hypot(ax, ay) || 1;
  const bx = x1 - cx;
  const by = y1 - cy;
  const bl = Math.hypot(bx, by) || 1;
  const r = ((r0 + r1) / 2) * 0.97;
  const nx = (-ay / al) * r;
  const ny = (ax / al) * r * flat;
  const ox = (-by / bl) * r;
  const oy = (bx / bl) * r * flat;
  ctx.beginPath();
  ctx.moveTo(x0 + nx, y0 + ny);
  ctx.quadraticCurveTo(cx + (nx + ox) / 2, cy + (ny + oy) / 2, x1 + ox, y1 + oy);
  ctx.lineTo(x1 - ox, y1 - oy);
  ctx.quadraticCurveTo(cx - (nx + ox) / 2, cy - (ny + oy) / 2, x0 - nx, y0 - ny);
  ctx.closePath();
  // Both ends round, the same way round as the sides so nothing is left out where they overlap.
  ctx.moveTo(x0 + r0, y0);
  ctx.ellipse(x0, y0, r0, r0 * flat, 0, TAU, 0, true);
  ctx.moveTo(x1 + r1, y1);
  ctx.ellipse(x1, y1, r1, r1 * flat, 0, TAU, 0, true);
  // The neck, in the same coat: fills the gap to the head wherever that is held.
  if (neck > 0) {
    const nx = H.x - H.cy * neck * 0.2;
    const ny = H.y + neck * 0.3;
    limbPath(ctx, x1, y1, (x1 + nx) / 2, (y1 + ny) / 2, nx, ny, neck * 0.62, neck * 0.58);
  }
  ctx.fill("nonzero");
}

function torso(ctx: Ctx, b: PetBuild, rig: Rig, c: Coat) {
  const swell = 1 + rig[R.breath]!;
  const hipR = b.hipR * swell * (1 + rig[R.curl]! * 0.2);
  const shoR = b.shoR * swell;
  // The shade side first, then the lit side a step up and left: one hard crescent, no clip.
  const k = 0.17;
  ctx.fillStyle = c.under;
  trunk(ctx, hipR, shoR, 0, 0, 1, 0);
  ctx.fillStyle = c.body;
  trunk(ctx, hipR * (1 - k * 0.6), shoR * (1 - k * 0.6), -hipR * 0.06, -hipR * k, 1 - k * 0.4, b.headR);
}

/**
 * A patch on the body's surface: `u` along the spine (-1 hips, 1 shoulders), `turn` round it from the
 * top (positive on its right side). It narrows toward the edge and is gone on the far side.
 */
function patch(ctx: Ctx, r: number, heading: number, u: number, turn: number, a: number, b: number, colour: string) {
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  const n = Math.sin(turn);
  const up = Math.cos(turn);
  const seen = clamp01((c * n * 0.8 + up * 0.6 - s * u * 0.25 + 0.1) * 1.5);
  if (seen <= 0.02) return;
  const k = u * 0.5 + 0.5;
  const x = lerp(J.hx, J.sx, k) - s * n * r * 0.86;
  const y = lerp(J.hy, J.sy, k) * FLOOR - lerp(J.hz, J.sz, k) + c * n * r * 0.5 - up * r * 0.6;
  const along = Math.hypot(c, s * FLOOR);
  oval(ctx, x, y, Math.max(a * along, b * 0.7 * Math.abs(s)) * seen ** 0.4, b * seen, colour, Math.atan2(s * FLOOR, c));
}

function marks(ctx: Ctx, pet: RoomPet, b: PetBuild, c: Coat, heading: number) {
  const r = (b.hipR + b.shoR) / 2;
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  switch (pet.coat.pattern) {
    case "tabby": {
      // Stripes over the back, each a short arc across the spine.
      ctx.strokeStyle = c.mark;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const k = 0.05 + i * 0.27;
        const x = lerp(J.hx, J.sx, k) + (0.5 - Math.abs(k - 0.5)) * (J.mx * 2 - J.hx - J.sx);
        const y =
          (lerp(J.hy, J.sy, k) + (0.5 - Math.abs(k - 0.5)) * (J.my * 2 - J.hy - J.sy)) * FLOOR - lerp(J.hz, J.sz, k);
        const wx = -sin * r * 0.8;
        const wy = cos * r * 0.42;
        ctx.moveTo(x - wx, y - wy - r * 0.42);
        ctx.quadraticCurveTo(x, y - r * 1.25, x + wx, y + wy - r * 0.42);
      }
      ctx.stroke();
      return;
    }
    case "calico":
      patch(ctx, r, heading, -0.75, 0.75, 2.6, 1.9, c.mark);
      patch(ctx, r, heading, 0.25, 0.5, 2, 1.5, c.mark2);
      patch(ctx, r, heading, -0.3, -0.8, 2.8, 1.8, c.mark);
      patch(ctx, r, heading, 0.7, -0.7, 1.8, 1.4, c.mark2);
      return;
    case "patch":
      patch(ctx, r, heading, -0.25, 0.55, 3, 1.8, c.mark);
      patch(ctx, r, heading, 0.05, -0.75, 2.6, 1.7, c.mark);
      return;
    default:
  }
}

/** The bib: on the front of the chest, wide seen from ahead, a sliver from the side, gone from behind. */
function chest(ctx: Ctx, b: PetBuild, c: Coat) {
  if (!c.chest) return;
  const s = Math.sin(J.sh);
  const cos = Math.cos(J.sh);
  const seen = clamp01(s * 1.1 + 0.55);
  if (seen <= 0.03) return;
  const r = b.shoR;
  oval(
    ctx,
    J.sx + cos * r * 0.62,
    J.sy * FLOOR - J.sz + r * 0.2 + s * r * 0.12,
    r * (0.3 + 0.3 * Math.max(0, s)) * seen,
    r * 0.66 * seen,
    c.chest,
  );
}

/**
 * Adds a limb to the current path as an outline to fill: from (x0, y0) bent through (cx, cy) to (x1, y1),
 * `w` half as wide at its root and `t` at its end. Filling an outline is far cheaper than a wide stroke.
 */
function limbPath(
  ctx: Ctx,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  w: number,
  t: number,
) {
  const al = Math.hypot(cx - x0, cy - y0) || 1;
  const bl = Math.hypot(x1 - cx, y1 - cy) || 1;
  const nx = -(cy - y0) / al;
  const ny = (cx - x0) / al;
  const ox = -(y1 - cy) / bl;
  const oy = (x1 - cx) / bl;
  // At the bend the sides stand off by the mitre, so a sharp knee does not pinch.
  const m = (w + t) / 2 / Math.max(0.7, 1 + nx * ox + ny * oy);
  ctx.moveTo(x0 + nx * w, y0 + ny * w);
  ctx.quadraticCurveTo(cx + (nx + ox) * m, cy + (ny + oy) * m, x1 + ox * t, y1 + oy * t);
  ctx.lineTo(x1 - ox * t, y1 - oy * t);
  ctx.quadraticCurveTo(cx - (nx + ox) * m, cy - (ny + oy) * m, x0 - nx * w, y0 - ny * w);
  ctx.closePath();
}

/** Shades between a leg in the light and one behind the body. */
const SHADES = 4;

/**
 * The legs on one side of the body (`near`: this side), each from its joint to its foot, bending the way
 * that leg bends. One fill for all of them and one for their paws; a raised paw is drawn on its own.
 */
function legs(ctx: Ctx, b: PetBuild, rig: Rig, c: Coat, feet: Float64Array, heading: number, near: boolean) {
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  const curl = rig[R.curl]!;
  const right = rig[R.hand]! >= 0;
  let count = 0;
  let deep = 0;
  let single = -1;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const at = legDepth(b, i, cos, sin);
    if (curl > 0.5 ? near : at > 0 !== near) continue;
    const up = i === (right ? 1 : 0) ? rig[R.paw]! : i === (right ? 3 : 2) ? rig[R.kick]! : 0;
    reachLeg(b, rig, feet, i, cos, sin, up);
    if (up > 0.2 && curl < 0.5) {
      single = i;
      continue;
    }
    limbPath(ctx, L.jx, L.jy, L.kx, L.ky, L.fx, L.fy - 0.8, b.legW * 0.56, b.legW * 0.52);
    PAWS[count * 2] = L.fx;
    PAWS[count * 2 + 1] = L.fy;
    count++;
    deep += Math.max(0, -at);
  }
  if (count > 0) {
    // The far legs sink into shade as they pass behind.
    const shade = near ? 0 : Math.round(clamp01((deep / count) * 0.35) * (SHADES - 1));
    ctx.fillStyle = c.legs[shade]!;
    ctx.fill();
    ctx.fillStyle = c.paws[shade]!;
    ctx.beginPath();
    for (let n = 0; n < count; n++) pawPath(ctx, b, PAWS[n * 2]!, PAWS[n * 2 + 1]!, cos, sin);
    ctx.fill();
  }
  if (single < 0) return;
  // Raised in front of its own body: a rim of shade keeps it apart from the coat behind.
  reachLeg(b, rig, feet, single, cos, sin, single < 2 ? rig[R.paw]! : rig[R.kick]!);
  ctx.beginPath();
  ctx.moveTo(L.jx, L.jy);
  ctx.quadraticCurveTo(L.kx, L.ky, L.fx, L.fy - 1);
  ctx.strokeStyle = c.legs[SHADES - 1]!;
  ctx.lineWidth = b.legW + 0.9;
  ctx.stroke();
  ctx.strokeStyle = c.legs[0]!;
  ctx.lineWidth = b.legW;
  ctx.stroke();
  ctx.fillStyle = c.paws[0]!;
  ctx.beginPath();
  pawPath(ctx, b, L.fx, L.fy, cos, sin);
  ctx.fill();
}
const PAWS = new Float64Array(8);
/** The leg last worked out: joint, bend and foot on screen. */
const L = { jx: 0, jy: 0, kx: 0, ky: 0, fx: 0, fy: 0 };

/** A paw, pointing where the pet does. */
function pawPath(ctx: Ctx, b: PetBuild, x: number, y: number, cos: number, sin: number) {
  const px = x + cos * 0.55;
  const rx = b.legW * (0.55 + 0.18 * Math.abs(cos));
  ctx.moveTo(px + rx, y - 0.95 + sin * 0.25);
  ctx.ellipse(px, y - 0.95 + sin * 0.25, rx, 1, 0, 0, TAU);
}

function reachLeg(b: PetBuild, rig: Rig, feet: Float64Array, i: number, c0: number, s0: number, up: number) {
  const front = i < 2;
  const side = i % 2 === 0 ? -1 : 1;
  const curl = rig[R.curl]!;
  const hx = front ? J.sx : J.hx;
  const hy = front ? J.sy : J.hy;
  const hz = (front ? J.sz : J.hz) - (front ? b.shoR : b.hipR) * 0.45;
  const h = front ? J.sh : J.hh;
  const w = b.stance * 0.92 * side;
  const jx = hx - Math.sin(h) * w;
  const jy = (hy + Math.cos(h) * w) * FLOOR - Math.max(1.2, hz);
  let fx = feet[i * 3]!;
  let fy = feet[i * 3 + 1]! - feet[i * 3 + 2]! - rig[R.lift]! * 0.8;
  // The raised paw, in front (washing, batting) or behind (scratching).
  if (up > 0) {
    const f = front ? rig[R.pawF]! : rig[R.kickF]!;
    const z = front ? rig[R.pawZ]! : rig[R.kickZ]!;
    const n = b.stance * (front ? 0.35 : 1.25) * side;
    const k = Math.min(1, up);
    fx = lerp(fx, c0 * f - s0 * n, k);
    fy = lerp(fy, (s0 * f + c0 * n) * FLOOR - z - rig[R.lift]!, k);
  }
  if (curl > 0) {
    const k = curl * (1 - (up > 0 ? Math.min(1, up) * 0.7 : 0));
    fx = lerp(fx, jx * 0.8, k);
    fy = lerp(fy, jy * 0.5 - 0.6, k);
  }
  const long = (front ? b.shoZ : b.hipZ) - (front ? b.shoR : b.hipR) * 0.3;
  const slack = Math.max(0, long - Math.hypot(fx - jx, fy - jy)) * 0.75;
  // Elbows bend back, knees forward.
  const bend = (front ? -1 : 1) * slack;
  L.jx = jx;
  L.jy = jy;
  L.kx = (jx + fx) / 2 + c0 * bend;
  L.ky = (jy + fy) / 2 + s0 * bend * FLOOR;
  L.fx = fx;
  L.fy = fy;
}

/** Folded thighs, once the rump is down: a round haunch on each side the viewer sees. */
function haunches(ctx: Ctx, b: PetBuild, rig: Rig, c: Coat, down: number) {
  if (down <= 0.05) return;
  const cos = Math.cos(J.hh);
  const sin = Math.sin(J.hh);
  const r = b.hipR * 0.82 * down;
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    for (const side of SIDES) {
      if (cos * side < -0.35) continue;
      const w = b.stance * 1.1 * side;
      const x = J.hx - sin * w + cos * 1.5 - (pass ? r * 0.06 : 0);
      const y = (J.hy + cos * w + sin * 1.5) * FLOOR - b.hipR * 0.72 - rig[R.lift]! - (pass ? r * 0.15 : 0);
      const rx = r * (pass ? 0.98 : 1.05);
      ctx.moveTo(x + rx, y);
      ctx.ellipse(x, y, rx, r * (pass ? 0.78 : 0.92), 0, 0, TAU);
    }
    ctx.fillStyle = pass ? c.body : c.bodyDark;
    ctx.fill();
  }
}

const TX = new Float64Array(7);
const TY = new Float64Array(7);
/** The tail: a chain swung from its root, each joint a moment behind the one before. */
function tail(ctx: Ctx, pet: RoomPet, b: PetBuild, rig: Rig, c: Coat, t: number) {
  const cat = pet.species === "cat";
  const n = cat ? 6 : 4;
  const seg = b.tailLen / n;
  const slow = rig[R.tailSway]!;
  const wag = rig[R.tailWag]!;
  const floor = b.tailW * 0.45;
  let x = J.hx - Math.cos(J.hh) * b.hipR * 0.72;
  let y = J.hy - Math.sin(J.hh) * b.hipR * 0.72;
  let z = J.hz + b.hipR * 0.35;
  TX[0] = x;
  TY[0] = y * FLOOR - z;
  for (let j = 1; j <= n; j++) {
    const k = j / n;
    let yaw = J.hh + Math.PI + rig[R.tailYaw]! * (0.35 + 0.65 * k);
    let pitch = rig[R.tailUp]! + rig[R.tailCurl]! * k * k;
    if (t > 0) {
      yaw += slow * 0.55 * k * Math.sin(t / 640 - j * 0.55) + wag * (0.55 + 0.35 * k) * Math.sin(t / 82 - j * 0.45);
      pitch += slow * 0.32 * k * k * Math.sin(t / 470 - j * 0.8);
    }
    const flat = Math.cos(pitch) * seg;
    x += Math.cos(yaw) * flat;
    y += Math.sin(yaw) * flat;
    z = Math.max(floor, z + Math.sin(pitch) * seg);
    TX[j] = x;
    TY[j] = y * FLOOR - z;
  }
  // Its outline there and back, as wide all along, with a round end.
  const w = b.tailW / 2;
  for (let j = 0; j <= n; j++) {
    const a = j === 0 ? 0 : j - 1;
    const z1 = j === n ? n : j + 1;
    const dx = TX[z1]! - TX[a]!;
    const dy = TY[z1]! - TY[a]!;
    const l = Math.hypot(dx, dy) || 1;
    NX[j] = (-dy / l) * w;
    NY[j] = (dx / l) * w;
  }
  tailPath(ctx, 0, n);
  ctx.fillStyle = c.tail;
  ctx.fill();
  if (c.tailTip) {
    tailPath(ctx, n - 1, n);
    ctx.fillStyle = c.tailTip;
    ctx.fill();
  }
}
const NX = new Float64Array(7);
const NY = new Float64Array(7);
function tailPath(ctx: Ctx, from: number, n: number) {
  ctx.beginPath();
  ctx.moveTo(TX[from]! + NX[from]!, TY[from]! + NY[from]!);
  for (let j = from + 1; j < n; j++) {
    const x = TX[j]! + NX[j]!;
    const y = TY[j]! + NY[j]!;
    ctx.quadraticCurveTo(x, y, (x + TX[j + 1]! + NX[j + 1]!) / 2, (y + TY[j + 1]! + NY[j + 1]!) / 2);
  }
  ctx.lineTo(TX[n]! + NX[n]!, TY[n]! + NY[n]!);
  const ex = NY[n]! * 1.3;
  const ey = -NX[n]! * 1.3;
  ctx.bezierCurveTo(
    TX[n]! + NX[n]! + ex,
    TY[n]! + NY[n]! + ey,
    TX[n]! - NX[n]! + ex,
    TY[n]! - NY[n]! + ey,
    TX[n]! - NX[n]!,
    TY[n]! - NY[n]!,
  );
  for (let j = n - 1; j > from; j--) {
    const x = TX[j]! - NX[j]!;
    const y = TY[j]! - NY[j]!;
    ctx.quadraticCurveTo(x, y, (x + TX[j - 1]! - NX[j - 1]!) / 2, (y + TY[j - 1]! - NY[j - 1]!) / 2);
  }
  ctx.lineTo(TX[from]! - NX[from]!, TY[from]! - NY[from]!);
  ctx.closePath();
}

// ---------------------------------------------------------------------------------------------
// The head

/** The head's frame: a point (forward, right, up) in head radii lands at `px`, `py`, `depth` toward the viewer. */
const H = { x: 0, y: 0, r: 0, cp: 1, sp: 0, cr: 1, sr: 0, cy: 1, sy: 0 };
let px = 0;
let py = 0;
let depth = 0;
function at(f: number, s: number, u: number) {
  const s1 = s * H.cr - u * H.sr;
  const u1 = s * H.sr + u * H.cr;
  const f2 = f * H.cp - u1 * H.sp;
  const u2 = f * H.sp + u1 * H.cp;
  const gx = f2 * H.cy - s1 * H.sy;
  const gy = f2 * H.sy + s1 * H.cy;
  px = H.x + gx * H.r;
  py = H.y + (gy * FLOOR * 0.7 - u2 * RISE) * H.r;
  depth = gy * 0.85 + u2 * 0.3;
}

function pointedEar(ctx: Ctx, side: number, c: Coat, rig: Rig, tall: number, wide: number, inner: boolean) {
  const back = rig[R.ear]!;
  const flick = side > 0 ? rig[R.flick]! : 0;
  at(-0.12, side * 0.5, 0.62);
  const bx = px;
  const by = py;
  at(-0.1 - back * 0.55, side * (0.72 + back * 0.35 + flick * 0.3), 0.62 + tall * (1 - back * 0.35 - flick * 0.25));
  const dx = px - bx;
  const dy = py - by;
  const len = Math.hypot(dx, dy) || 1;
  const w = wide * H.r;
  const nx = (-dy / len) * w;
  const ny = (dx / len) * w;
  const far = depth < -0.05 && Math.abs(H.cy) > 0.3 && side * H.cy < 0;
  tri(ctx, bx - nx, by - ny, px, py, bx + nx, by + ny, far ? c.earDark : c.ear);
  const seen = clamp01(H.sy * 1.2 + 0.55);
  if (!inner || seen < 0.1 || far) return;
  const k = 0.55 * seen;
  tri(ctx, bx - nx * k, by - ny * k, bx + dx * 0.68, by + dy * 0.68, bx + nx * k, by + ny * k, PINK);
}

/** A floppy ear: hangs from the side of the head and swings behind its motion. */
function floppyEar(ctx: Ctx, side: number, c: Coat, rig: Rig) {
  const lift = rig[R.ear]! * 0.5 + (side > 0 ? rig[R.flick]! * 0.4 : 0);
  at(-0.1, side * 0.86, 0.5);
  const x = px;
  const y = py;
  at(-0.12 - lift * 0.4, side * (1.05 + lift * 0.35), -0.45 + lift * 0.7);
  ctx.strokeStyle = side * H.cy < -0.3 ? c.earDark : c.ear;
  ctx.lineWidth = H.r * 0.56;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(px, py);
  ctx.stroke();
}

/** Both eyes, those the viewer can see: one fill for each colour of them. */
function eyes(ctx: Ctx, pet: RoomPet, open: number) {
  const cat = pet.species === "cat";
  let seen = 0;
  for (const side of SIDES) {
    at(0.72, side * 0.48, 0.12);
    const s = smoothstep((depth + 0.02) * 3.2);
    if (s <= 0.05) continue;
    EYES[seen * 3] = px;
    EYES[seen * 3 + 1] = py;
    EYES[seen * 3 + 2] = H.r * (cat ? 0.215 : 0.19) * (0.55 + 0.45 * s);
    seen++;
  }
  if (seen === 0) return;
  ctx.beginPath();
  if (open < 0.22) {
    // Shut: small contented curves.
    for (let i = 0; i < seen; i++) {
      const x = EYES[i * 3]!;
      const y = EYES[i * 3 + 1]!;
      const w = EYES[i * 3 + 2]! * 1.1;
      ctx.moveTo(x - w, y);
      ctx.quadraticCurveTo(x, y + H.r * 0.17, x + w, y);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.6;
    ctx.stroke();
    return;
  }
  const h = H.r * 0.265 * open;
  const disc = (i: number, dx: number, kx: number, ky: number) => {
    const w = EYES[i * 3 + 2]!;
    const x = EYES[i * 3]! + dx * w;
    ctx.moveTo(x + w * kx, EYES[i * 3 + 1]!);
    ctx.ellipse(x, EYES[i * 3 + 1]!, w * kx, h * ky, 0, 0, TAU);
  };
  if (cat) {
    for (let i = 0; i < seen; i++) disc(i, 0, 1.12, 1);
    ctx.fillStyle = pet.coat.eyes;
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < seen; i++) disc(i, H.cy * 0.3, 0.5, 0.92);
  } else for (let i = 0; i < seen; i++) disc(i, 0, 1, 1);
  ctx.fillStyle = INK;
  ctx.fill();
  if (open <= 0.6) return;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (let i = 0; i < seen; i++)
    ctx.fillRect(EYES[i * 3]! - EYES[i * 3 + 2]! * 0.5, EYES[i * 3 + 1]! - h * 0.62, H.r * 0.11, H.r * 0.11);
}
const SIDES = [-1, 1] as const;
const EYES = new Float64Array(6);

/** The muzzle, nose, mouth and tongue. */
function muzzle(ctx: Ctx, pet: RoomPet, rig: Rig, c: Coat) {
  const open = rig[R.pant]!;
  if (pet.species === "cat") {
    at(0.8, 0, -0.34);
    if (depth < -0.12) return;
    const seen = clamp01(depth * 1.5 + 0.55);
    const x = px;
    const y = py;
    const turned = 0.62 + 0.38 * Math.max(0, H.sy);
    if (open > 0.08) oval(ctx, x, y + H.r * 0.2, H.r * 0.16 * turned, H.r * 0.3 * open, TONGUE);
    oval(ctx, x, y, H.r * 0.44 * turned * seen, H.r * 0.27 * seen, c.muzzle);
    at(0.99, 0, -0.14);
    oval(ctx, px, py, H.r * 0.14 * turned, H.r * 0.095, PINK);
    return;
  }
  at(1, 0, -0.28);
  const x = px;
  const y = py;
  if (open > 0.08) {
    at(1.12, 0, -0.55 - open * 0.3);
    ctx.strokeStyle = TONGUE;
    ctx.lineWidth = H.r * 0.3;
    ctx.beginPath();
    ctx.moveTo(x, y + H.r * 0.1);
    ctx.lineTo(px, py);
    ctx.stroke();
  }
  oval(ctx, x, y, H.r * 0.5, H.r * 0.39, c.muzzleDark);
  oval(ctx, x - H.r * 0.03, y - H.r * 0.06, H.r * 0.47, H.r * 0.33, c.muzzle);
  at(1.42, 0, -0.08);
  oval(ctx, px, py, H.r * 0.2, H.r * 0.15, INK);
}

/** Marks on the front of the head: a mask, stripes, a blaze, a patch over one ear. */
function faceMarks(ctx: Ctx, pet: RoomPet, c: Coat) {
  const r = H.r;
  const front = clamp01(H.sy * 1.3 + 0.35);
  switch (pet.coat.pattern) {
    case "points":
      if (!c.face) return;
      at(0.62, 0, -0.08);
      if (depth > -0.1) oval(ctx, px, py, r * (0.36 + 0.24 * Math.max(0, H.sy)), r * 0.62, c.face);
      return;
    case "tabby":
      if (front <= 0) return;
      ctx.strokeStyle = c.mark;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      for (let i = -1; i <= 1; i++) {
        at(0.45, i * 0.3, 0.86);
        ctx.moveTo(px, py);
        at(0.78, i * 0.22, 0.86 - 0.36 * front);
        ctx.lineTo(px, py);
      }
      ctx.stroke();
      return;
    case "calico":
      at(0.25, -0.5, 0.62);
      if (depth > -0.35) oval(ctx, px, py, r * 0.46, r * 0.36, c.mark, -0.4);
      at(-0.5, 0.5, 0.5);
      if (depth > -0.2) oval(ctx, px, py, r * 0.36, r * 0.3, c.mark2, 0.4);
      return;
    case "tuxedo":
    case "socks":
    case "patch":
      // A blaze up from the muzzle.
      if (front <= 0.05) return;
      at(0.95, 0, -0.3);
      ctx.strokeStyle = pet.coat.belly;
      ctx.lineWidth = r * (pet.species === "cat" ? 0.26 : 0.34) * (0.5 + front * 0.5);
      ctx.beginPath();
      ctx.moveTo(px, py);
      at(0.86, 0, pet.species === "cat" ? 0.28 : 0.55);
      ctx.lineTo(px, py);
      ctx.stroke();
      return;
    default:
  }
}

/** Puts the head where the rig holds it: `at` measures from here. */
function headFrame(b: PetBuild, rig: Rig) {
  // Side on, the face is cheated a little toward the viewer, as a cartoonist would.
  const yaw = J.sh + rig[R.headYaw]! + Math.cos(J.sh) * 0.3;
  const f = rig[R.headF]!;
  H.x = J.sx + Math.cos(J.sh) * f;
  H.y = (J.sy + Math.sin(J.sh) * f) * FLOOR - J.sz - rig[R.headZ]!;
  H.r = b.headR;
  H.cp = Math.cos(rig[R.headPitch]!);
  H.sp = Math.sin(rig[R.headPitch]!);
  H.cr = Math.cos(rig[R.headRoll]!);
  H.sr = Math.sin(rig[R.headRoll]!);
  H.cy = Math.cos(yaw);
  H.sy = Math.sin(yaw);
}

function head(ctx: Ctx, pet: RoomPet, b: PetBuild, rig: Rig, c: Coat) {
  const cat = pet.species === "cat";
  const r = H.r;
  const away = H.sy < -0.12;
  const nearSide = H.cy >= 0 ? 1 : -1;
  if (pet.build === "retriever") floppyEar(ctx, -nearSide, c, rig);
  else {
    const tall = cat ? 0.82 : pet.build === "corgi" ? 1.05 : 0.6;
    const wide = cat ? 0.36 : pet.build === "corgi" ? 0.38 : 0.4;
    pointedEar(ctx, -nearSide, c, rig, tall, wide, cat || pet.build === "corgi");
    if (away) pointedEar(ctx, nearSide, c, rig, tall, wide, false);
  }
  if (away && !cat) muzzle(ctx, pet, rig, c);
  oval(ctx, H.x, H.y, r * 1.03, r * 0.95, c.headDark);
  oval(ctx, H.x - r * 0.08, H.y - r * 0.12, r * 0.95, r * 0.83, c.head);
  faceMarks(ctx, pet, c);
  if (!away || cat) {
    eyes(ctx, pet, rig[R.eye]!);
    muzzle(ctx, pet, rig, c);
  }
  if (pet.build === "retriever") floppyEar(ctx, nearSide, c, rig);
  else if (!away) {
    const tall = cat ? 0.82 : pet.build === "corgi" ? 1.05 : 0.6;
    const wide = cat ? 0.36 : pet.build === "corgi" ? 0.38 : 0.4;
    pointedEar(ctx, nearSide, c, rig, tall, wide, cat || pet.build === "corgi");
  }
  anchor.x = H.x;
  anchor.y = H.y;
  anchor.r = r;
  anchor.toward = H.sy;
  anchor.right = H.cy;
  anchor.roll = rig[R.headRoll]! * H.sy;
  at(-0.05, nearSide * 0.5, 0.8);
  anchor.earX = px;
  anchor.earY = py;
  anchor.neckX = J.sx + Math.cos(J.sh) * (b.shoR * 0.55 + rig[R.headF]! * 0.25);
  anchor.neckY = (J.sy + Math.sin(J.sh) * b.shoR * 0.6) * FLOOR - J.sz - b.shoR * 0.55;
}

// ---------------------------------------------------------------------------------------------
// Accessories

function accessory(ctx: Ctx, kind: PetAccessory, a: Anchor) {
  const { r } = a;
  ctx.save();
  if (kind.kind === "bandana") ctx.translate(a.neckX, a.neckY);
  else if (kind.kind === "bow" || kind.kind === "flower") ctx.translate(a.earX, a.earY);
  else {
    ctx.translate(a.x, a.y);
    ctx.rotate(a.roll);
    ctx.translate(-a.right * r * 0.12, -r * 0.72);
  }
  // Below, the crown of the head is y 0 and half its width `w`.
  const w = r * 0.82;
  const lean = -a.right * 3;
  switch (kind.kind) {
    case "santa-hat":
      tri(ctx, -w, 0.6, lean, -7.6, w, 0.6, "#d62f2f");
      ctx.strokeStyle = "#f6f3ee";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-w, 0.4);
      ctx.lineTo(w, 0.4);
      ctx.stroke();
      oval(ctx, lean, -7.6, 1.5, 1.5, "#f6f3ee");
      break;
    case "party-hat":
      tri(ctx, -3, 0.6, 0, -8, 3, 0.6, kind.colour);
      box(ctx, -1.6, -3.5, 3.2, 1, "#ffd23f");
      oval(ctx, 0, -8.4, 1, 1, "#ffd23f");
      break;
    case "witch-hat":
      oval(ctx, 0, 0.3, w + 2.2, 1.1, "#2c2238");
      tri(ctx, -3, 0.2, 1.5, -9, 3, 0.2, "#2c2238");
      box(ctx, -2.8, -1.8, 5.5, 1.2, "#f28c28");
      break;
    case "bow":
      tri(ctx, -3, -2, 0, 0, -3, 2, kind.colour);
      tri(ctx, 3, -2, 0, 0, 3, 2, kind.colour);
      oval(ctx, 0, 0, 0.9, 0.9, shade(kind.colour, -0.25));
      break;
    case "bandana":
      tri(ctx, -3.5, -0.5, 3.5, -0.5, 0, 4, kind.colour);
      box(ctx, -3.5, -0.8, 7, 1.2, kind.stripe);
      break;
    case "bunny-ears":
      for (const dx of [-2, 2]) {
        oval(ctx, dx, -4.2, 1.6, 4.5, "#f7f4f0", dx * 0.08);
        oval(ctx, dx, -4, 0.7, 3, PINK, dx * 0.08);
      }
      break;
    case "peci":
      box(ctx, -w * 0.9, -2.4, w * 1.8, 3, "#1f1d22");
      box(ctx, -w * 0.9, -0.3, w * 1.8, 0.8, "#3a3740");
      break;
    case "flower":
      for (let i = 0; i < 5; i++)
        oval(ctx, Math.cos((i / 5) * TAU) * 1.5, Math.sin((i / 5) * TAU) * 1.5, 1.1, 1.1, kind.colour);
      oval(ctx, 0, 0, 0.7, 0.7, "#fff3b0");
      break;
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// One pet, the floor layer and the overlays

function drawBall(ctx: Ctx, x: number, y: number, turn = 0) {
  oval(ctx, x, y - 2.4, 2.4, 2.4, "#cbe14a");
  ctx.strokeStyle = "#f8f8ea";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.arc(x + Math.cos(turn) * 1.2, y - 2.4 + Math.sin(turn) * 1.2, 1.6, turn + Math.PI - 1, turn + Math.PI + 1);
  ctx.stroke();
}

/** A dog's ball between the floor in front of it (`held` 0) and its mouth (1). */
function mouthBall(ctx: Ctx, b: PetBuild, rig: Rig, heading: number, held: number) {
  joints(b, rig, heading);
  headFrame(b, rig);
  at(1.25, 0, -0.62);
  const reach = b.half + 6;
  drawBall(ctx, lerp(Math.cos(heading) * reach, px, held), lerp(Math.sin(heading) * reach * FLOOR, py + 2.4, held));
}

const yarn = { f: 0, z: 0, turn: 0 };
function drawYarn(ctx: Ctx, b: PetBuild, heading: number, tau: number, there: number) {
  if (there <= 0.02) return;
  yarnAt(b, tau, yarn);
  // It rolls in from further off, and away again when the game is over.
  yarn.f += (1 - there) * 13;
  yarn.turn += (1 - there) * 5.4;
  ctx.globalAlpha = Math.min(1, there * 2);
  const x = Math.cos(heading) * yarn.f;
  const y = Math.sin(heading) * yarn.f * FLOOR;
  oval(ctx, x, y + 0.2, 2.6, 1, CEL_CONTACT(0.2));
  // The loose end trails back over the floor.
  ctx.strokeStyle = "#f3a1bd";
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(x, y - 0.4);
  ctx.quadraticCurveTo(x + 3, y + 1.4, x + 5.5, y + 0.4 + Math.sin(yarn.turn) * 0.8);
  ctx.stroke();
  celOval(ctx, x, y - 2.7 - yarn.z, 2.8, 2.8, "#d94f7a");
  ctx.strokeStyle = "#f3a1bd";
  ctx.beginPath();
  ctx.arc(x, y - 2.7 - yarn.z, 1.7, yarn.turn, yarn.turn + 2.3);
  ctx.moveTo(x + Math.cos(yarn.turn + 3.6) * 0.9, y - 2.7 - yarn.z + Math.sin(yarn.turn + 3.6) * 0.9);
  ctx.arc(x, y - 2.7 - yarn.z, 0.9, yarn.turn + 3.6, yarn.turn + 5.6);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

const HEADINGS = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 } as const;
/** The rig of a pet the layer gave no motion (a still picture of a pose). */
const stillRig = createRig();
const stillFeet = new Float64Array(12);

function paintPet(
  ctx: Ctx,
  d: PetDraw,
  rig: Rig,
  feet: Float64Array,
  heading: number,
  t: number,
  worn: PetAccessory | null,
) {
  const { pet } = d;
  const b = buildOf(pet);
  const c = coatOf(pet);
  joints(b, rig, heading);
  headFrame(b, rig);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // Back to front: what is further up the floor first. The head swaps over the body when it points away.
  const headBehind = Math.sin(J.sh) < -0.3 && rig[R.curl]! < 0.5;
  const tailBehind = Math.sin(J.hh) > -0.08 && rig[R.curl]! < 0.5;
  const down = smoothstep((b.hipZ * 0.86 - rig[R.hipZ]!) / (b.hipZ * 0.4));
  if (tailBehind) tail(ctx, pet, b, rig, c, t);
  if (headBehind) head(ctx, pet, b, rig, c);
  legs(ctx, b, rig, c, feet, heading, false);
  torso(ctx, b, rig, c);
  marks(ctx, pet, b, c, heading);
  chest(ctx, b, c);
  if (rig[R.curl]! < 0.9) {
    const shown = down * (1 - rig[R.curl]!);
    haunches(ctx, b, rig, c, shown);
  }
  legs(ctx, b, rig, c, feet, heading, true);
  if (!headBehind) head(ctx, pet, b, rig, c);
  if (!tailBehind) tail(ctx, pet, b, rig, c, t);
  if (worn) accessory(ctx, worn, anchor);
}

/** How far toward the viewer a leg stands of the body's middle. */
const legDepth = (b: PetBuild, i: number, cos: number, sin: number): number =>
  (i < 2 ? b.half : -b.half) * sin * 0.5 + (i % 2 === 0 ? -1 : 1) * b.stance * cos;

/** One pet at its spot: shadow, body (its edge lit when it is the one picked) in its pose, accessory, its toys. */
export function drawPet(
  ctx: Ctx,
  d: PetDraw,
  frame: Pick<PetFrame, "accessory" | "reducedMotion" | "outlined" | "dpr">,
  accent: string,
) {
  const { pet } = d;
  const b = buildOf(pet);
  const heading = d.motion ? d.motion.heading : HEADINGS[d.facing];
  const t = frame.reducedMotion ? 0 : (d.clock ?? petClock(pet, d.phase));
  let rig = stillRig;
  let feet: Float64Array = stillFeet;
  if (d.motion) {
    rig = d.motion.rig;
    feet = d.motion.feet;
  } else {
    poseInto(rig, pet, d.pose, frame.reducedMotion ? 0 : d.phase, t, petSeed(pet));
    restingFeet(pet, rig, heading, feet);
  }
  const s = b.size;
  // The ball is out in front of the dog, on the floor or in its mouth (`ballHeld`), wherever it points.
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  const held = d.ball === "carried" ? 1 : d.ball === "lying" ? (d.ballHeld ?? 1) : 0;
  const reach = (b.half + 6) * s;
  if (d.ball === "rolling") {
    oval(ctx, d.ballX + cos * reach, d.ballY + sin * reach * FLOOR + 0.3, 2.4, 0.9, CEL_CONTACT(0.2));
    drawBall(ctx, d.ballX + cos * reach, d.ballY + sin * reach * FLOOR - (d.ballZ ?? 0), (d.ballX + d.ballY) / 2.4);
  }
  ctx.save();
  // Not snapped to pixels, so a walking pet glides.
  ctx.translate(d.x, d.y);
  ctx.scale(s, s);
  // Its shadow: the light's, and an oval lying the way the body does, smaller when it is off the floor.
  const up = 1 - Math.min(0.35, rig[R.lift]! * 0.07);
  const long = b.half * rig[R.len]! + b.shoR * 0.8;
  castBelow(ctx, 0, 0.3, b.half * 0.8, b.half * 1.9, rig[R.lift]!);
  softOval(
    ctx,
    cos * rig[R.shift]!,
    0.3 + sin * rig[R.shift]! * FLOOR,
    Math.hypot(long * cos, (b.stance + 2.4) * sin) * up,
    Math.hypot(long * sin * FLOOR, (b.stance + 1) * cos * 0.75) * up,
    0.25,
  );
  const toy = d.motion ? d.motion.toy : d.pose === "play" && pet.species === "cat" ? 1 : 0;
  const toyAt = d.motion ? d.motion.toyAt : d.phase;
  // Pointing up the screen, what is in front of it is behind it for the viewer.
  const ahead = sin > -0.3;
  if (!ahead) {
    drawYarn(ctx, b, heading, toyAt, toy);
    if (d.ball === "carried" || d.ball === "lying") mouthBall(ctx, b, rig, heading, held);
  }
  const paint = (c: Ctx) => paintPet(c, d, rig, feet, heading, t, frame.accessory);
  if (frame.outlined === pet.id) outlined(ctx, accent, frame.dpr ?? 1, 40, paint);
  else paint(ctx);
  if (ahead) {
    drawYarn(ctx, b, heading, toyAt, toy);
    if (d.ball === "carried" || d.ball === "lying") mouthBall(ctx, b, rig, heading, held);
  }
  ctx.restore();
}

/** A small per-pet offset so two pets in a room do not animate in step. */
const hashPhase = (id: string) => (id.charCodeAt(0) * 97 + id.length * 331) % 1_000;

/** Pet cushions on the floor, under everyone: drawn whether or not a pet is on them. */
export function drawPetFloor(ctx: Ctx, cushions: readonly PetSpot[]) {
  for (const spot of cushions) {
    ctx.fillStyle = CEL_CONTACT(0.2);
    ctx.beginPath();
    ctx.ellipse(spot.x, spot.y + 1, 17, 6, 0, 0, TAU);
    ctx.fill();
    celOval(ctx, spot.x, spot.y - 1, 16, 6, "#b0638b");
    ctx.fillStyle = "#c9789f";
    ctx.beginPath();
    ctx.ellipse(spot.x, spot.y - 1.5, 11, 3.8, 0, 0, TAU);
    ctx.fill();
  }
}

/**
 * Draws the pets in `frame.items` from index `from` while their `y` is at most `maxY`, and
 * returns the next index. lobby-draw.ts calls it before each person (sorted by `y`), so pets and
 * people overlap correctly. Pets off screen are skipped.
 */
export function drawPetsUntil(ctx: Ctx, frame: PetFrame, from: number, maxY: number, accent: string): number {
  let i = from;
  const items = frame.items;
  while (i < items.length && items[i]!.y <= maxY) {
    const d = items[i]!;
    if (d.visible) drawPet(ctx, d, frame, accent);
    i++;
  }
  return i;
}

const screenUnits = (px: number, scene: Pick<Scene, "camera" | "dpr">) =>
  Math.round(px * scene.dpr) / scene.dpr / scene.camera.scale;

function heartPath(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.7, y - r * 1.4, x, y - r * 0.5);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.4, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
  ctx.closePath();
}

/** Over the pets: a heart after a pat, a snub's puff, sleepy z's, and the name while it reacts. */
export function drawPetOverlays(ctx: Ctx, frame: PetFrame, scene: Pick<Scene, "camera" | "dpr" | "font" | "now">) {
  for (const d of frame.items) {
    if (!d.visible) continue;
    const top = d.y - 24 * buildOf(d.pet).size;
    if (d.heart >= 0) {
      const rise = frame.reducedMotion ? 4 : d.heart * 16;
      ctx.globalAlpha = frame.reducedMotion ? 1 : 1 - Math.max(0, d.heart - 0.7) / 0.3;
      ctx.fillStyle = "#e8455f";
      heartPath(ctx, d.x + 6, top - rise, 6);
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (d.refused) {
      // A grey huff and a little cross mark: not today.
      ctx.fillStyle = "rgba(230,230,235,0.9)";
      for (const [dx, dy, r] of [
        [-9, -2, 2.6],
        [-13, -5, 2],
        [-16, -8, 1.4],
      ] as const) {
        ctx.beginPath();
        ctx.arc(d.x + (d.facing === "left" ? -dx : dx), top + 10 + dy, r, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = "#d8343f";
      ctx.lineWidth = 1.4;
      const mx = d.x + 7;
      const my = top - 2;
      ctx.beginPath();
      ctx.moveTo(mx - 3, my - 1);
      ctx.lineTo(mx - 1, my - 1);
      ctx.lineTo(mx - 1, my - 3);
      ctx.moveTo(mx + 3, my - 1);
      ctx.lineTo(mx + 1, my - 1);
      ctx.lineTo(mx + 1, my - 3);
      ctx.moveTo(mx - 3, my + 1);
      ctx.lineTo(mx - 1, my + 1);
      ctx.lineTo(mx - 1, my + 3);
      ctx.moveTo(mx + 3, my + 1);
      ctx.lineTo(mx + 1, my + 1);
      ctx.lineTo(mx + 1, my + 3);
      ctx.stroke();
    }
    if (d.pose === "sleep" && !d.tag) {
      // Three z's float up, sway, grow and fade, one after another.
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      for (let i = 0; i < (frame.reducedMotion ? 1 : 3); i++) {
        const k = frame.reducedMotion ? 0.3 : ((((scene.now + hashPhase(d.pet.id) * 7) / 2_600 + i / 3) % 1) + 1) % 1;
        ctx.globalAlpha = frame.reducedMotion ? 0.9 : Math.sin(k * Math.PI) * 0.9;
        // Quarter steps: a new size every frame is a new font for the browser to look up and rasterise.
        ctx.font = canvasFont(scene.font, Math.round((5 + k * 4) * 4) / 4, 700);
        ctx.fillText("z", d.x + 6 + k * 6 + Math.sin(k * 6 + i) * 2, d.y - 10 - k * 18);
      }
      ctx.globalAlpha = 1;
    }
    if (d.tag) {
      const size = screenUnits(10, scene);
      ctx.font = canvasFont(scene.font, size, 600);
      const label = `${d.pet.species === "cat" ? "🐱" : "🐶"} ${d.pet.name}`;
      const w = ctx.measureText(label).width + size * 1.1;
      const h = size * 1.55;
      const y = d.y + 6;
      ctx.fillStyle = "rgba(22,24,32,0.72)";
      ctx.beginPath();
      ctx.roundRect(d.x - w / 2, y, w, h, h / 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, d.x, y + h / 2 + size * 0.05);
    }
  }
}
