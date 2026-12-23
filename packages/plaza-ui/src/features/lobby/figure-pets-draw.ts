import type { LobbyPet } from "@plaza/contracts";
import { onCanvasReset } from "./canvas-reset";
import { celShade, drawSprite, lighten, paintSprite, shade, spriteScale, type Sprite } from "./figure-kit";
import type { Coat } from "./figure-pets-coats";
import { lerp } from "./procedural";

/**
 * How each companion is drawn, facing +x with its feet on y = 0, in the figure's cel look: flat bright
 * colour, chunky rounded volumes, one hard shade step to the lower right. All motion comes in as a
 * `PetPose` (`figure-pets.ts`): numbers that blend, so nothing here pops from one state to another.
 *
 * Four-legged pets share one rig (`quad`): a hip and a shoulder that move with sitting, stretching and
 * napping, a body hung between them, legs that bend to where the feet are planted, and a head carried
 * on the shoulder. A species is a row of proportions plus its own marks. Everything else (birds,
 * blobs, machines) has a drawer of its own. Each returns its `Mount`: where the head, neck, eyes and
 * back ended up, for what the pet wears.
 */

type Ctx = CanvasRenderingContext2D;
type Species = Exclude<LobbyPet, "none">;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const INK = "#241f26";

export type PetPose = {
  /** The clock in ms, 0 when motion is off. */
  t: number;
  seed: number;
  /** Going 0..1 and the gait's phase in radians. */
  walk: number;
  phase: number;
  sit: number;
  nap: number;
  /** About -1..1. */
  breath: number;
  /** Eyes: 0 open .. 1 shut. */
  shut: number;
  /** An ear flick 0..1. */
  ear: number;
  /** The head turned up and about, -1..1. */
  look: number;
  sniff: number;
  scratch: number;
  stretch: number;
  yawn: number;
  /** How far loose parts trail behind the body, about 0..1, with overshoot as it stops. */
  drag: number;
  /** Up and down follow-through, about -1..1. */
  bounce: number;
  /** It wears something on its crown. */
  hat: boolean;
};

/** Where things worn go, in the pet's own space. One shared object, valid until the next pet. */
export type Mount = {
  hx: number;
  hy: number;
  /** The head's radius and tilt. */
  hr: number;
  rot: number;
  /** The neck: a collar's centre, half width and tilt. */
  nx: number;
  ny: number;
  nr: number;
  nrot: number;
  /** The back's middle, its size and tilt. */
  bx: number;
  by: number;
  br: number;
  brot: number;
  /** Between the eyes, and half the gap. */
  ex: number;
  ey: number;
  eg: number;
};
const mount: Mount = {
  hx: 0,
  hy: 0,
  hr: 1,
  rot: 0,
  nx: 0,
  ny: 0,
  nr: 1,
  nrot: 0,
  bx: 0,
  by: 0,
  br: 1,
  brot: 0,
  ex: 0,
  ey: 0,
  eg: 1,
};
function setMount(
  hx: number,
  hy: number,
  hr: number,
  rot: number,
  nx: number,
  ny: number,
  nr: number,
  nrot = 0,
): Mount {
  mount.hx = hx;
  mount.hy = hy;
  mount.hr = hr;
  mount.rot = rot;
  mount.nx = nx;
  mount.ny = ny;
  mount.nr = nr;
  mount.nrot = nrot;
  return mount;
}
function setBack(bx: number, by: number, br: number, brot = 0): Mount {
  mount.bx = bx;
  mount.by = by;
  mount.br = br;
  mount.brot = brot;
  return mount;
}
function setEyes(ex: number, ey: number, eg: number): Mount {
  mount.ex = ex;
  mount.ey = ey;
  mount.eg = eg;
  return mount;
}

export type PetArt = {
  /** Half the contact shadow. */
  width: number;
  /** How far off the floor it is, for the shadow. */
  lift?: (p: PetPose) => number;
  draw: (c: Ctx, p: PetPose, co: Coat) => Mount;
};

// ---------------------------------------------------------------------------------------------
// Shapes

export function oval(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU);
  c.fill();
}

/** An oval with its hard shade crescent on the lower right. */
export function vol(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  oval(c, x, y, rx, ry, celShade(fill, 0.24), rot);
  oval(c, x - rx * 0.08, y - ry * 0.13, rx * 0.91, ry * 0.87, fill, rot);
}

export function stroke(c: Ctx, colour: string, w: number, ...pts: number[]) {
  c.strokeStyle = colour;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
  c.stroke();
}

function arc3(
  c: Ctx,
  colour: string,
  w: number,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
) {
  c.strokeStyle = colour;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x0, y0);
  c.quadraticCurveTo(cx, cy, x1, y1);
  c.stroke();
}

function poly(c: Ctx, fill: string, ...pts: number[]) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
  c.closePath();
  c.fill();
}

/** The hull of two circles: a body between a hip and a shoulder. */
function hull(c: Ctx, x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const d = Math.max(0.01, Math.hypot(dx, dy));
  const a = Math.atan2(dy, dx);
  const b = Math.acos(Math.max(-1, Math.min(1, (r0 - r1) / d)));
  c.beginPath();
  c.arc(x0, y0, r0, a + b, a - b + TAU);
  c.arc(x1, y1, r1, a - b, a + b);
  c.closePath();
}

/** An eye: a tall dark bead with a glint, squashing to a soft lid line as it shuts. */
export function eye(c: Ctx, x: number, y: number, r: number, shut: number, ink = INK) {
  if (shut > 0.72) {
    // Shut, a small smile of a lid.
    c.strokeStyle = ink;
    c.lineWidth = r * 0.62;
    c.beginPath();
    c.arc(x, y - r * 0.35, r * 0.95, 0.35, Math.PI - 0.35);
    c.stroke();
    return;
  }
  const ry = r * 1.18 * (1 - shut);
  oval(c, x, y, r, ry, ink);
  if (shut < 0.4) oval(c, x + r * 0.3, y - ry * 0.4, r * 0.36, ry * 0.32, "#ffffff");
}

/** A small mouth under the nose: a w, opening for a yawn. */
function mouth(c: Ctx, x: number, y: number, w: number, open: number, colour = INK) {
  if (open > 0.08) {
    oval(c, x, y + w * 0.5 * open, w * 0.62, w * (0.2 + open), "#7a2436");
    oval(c, x, y + w * (0.4 + open), w * 0.42, w * 0.5 * open, "#f27c92");
    return;
  }
  c.strokeStyle = colour;
  c.lineWidth = 0.5;
  c.beginPath();
  c.moveTo(x - w, y);
  c.quadraticCurveTo(x - w * 0.5, y + w * 0.62, x, y);
  c.quadraticCurveTo(x + w * 0.5, y + w * 0.62, x + w, y);
  c.stroke();
}

// ---------------------------------------------------------------------------------------------
// The four-legged rig

type Ear = "point" | "tall" | "bat" | "round" | "tiny" | "flop" | "long" | "side" | "none";
type Tail = "curl" | "whip" | "wag" | "bush" | "ring" | "puff" | "stub" | "rudder" | "lizard" | "fin" | "none";
type Quad = {
  /** Hip to shoulder, the two body radii, leg length and width. */
  len: number;
  rh: number;
  rs: number;
  leg: number;
  lw: number;
  /** The head: radius, how much flatter it is, and where it sits from the shoulder. */
  hr: number;
  flat?: number;
  hx: number;
  hy: number;
  ear: Ear;
  tail: Tail;
  /** Bounds along instead of trotting. */
  hops?: boolean;
  /** Which colour the paws and the lower legs take. */
  paw?: keyof Coat;
  legs?: keyof Coat;
  /** The muzzle's size in head radii (0 for none), how far a long snout runs out, its colour, and the nose's. */
  muzzle?: number;
  long?: number;
  snout?: keyof Coat;
  nose?: string;
  /** Marks on the body, clipped to it: hip and shoulder are given. */
  hide?: (c: Ctx, co: Coat, hx: number, hy: number, sx: number, sy: number) => void;
  /** Marks on the face, in head radii with the face's middle at (0.3, 0), clipped to the skull. */
  mask?: (c: Ctx, co: Coat) => void;
  /** Over everything: horns, spines, wings, a fringe. */
  over?: (c: Ctx, p: PetPose, co: Coat, m: Mount) => void;
  under?: (c: Ctx, p: PetPose, co: Coat, hx: number, hy: number, sx: number, sy: number) => void;
};

const foot = { x: 0, y: 0 };
/** A foot through its step: planted sliding back, then lifted forward. */
function step(base: number, u: number, walk: number, reach: number, high: number) {
  foot.x = base - Math.cos(u) * reach * walk;
  foot.y = -Math.max(0, Math.sin(u)) * high * walk;
}

/** One leg from the body to the foot, bending `bend` (+x forward), and its paw. */
function leg(c: Ctx, x: number, y: number, fx: number, fy: number, w: number, bend: number, fill: string, paw: string) {
  const len = Math.hypot(fx - x, fy - y);
  const mx = (x + fx) / 2 + bend;
  const my = (y + fy) / 2 - Math.abs(bend) * 0.2;
  c.strokeStyle = fill;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(mx, my, fx, fy - w * 0.4);
  c.stroke();
  if (len > 0) oval(c, fx + w * 0.22, fy - w * 0.34, w * 0.76, w * 0.46, paw);
}

/** The tail from the rump, live: each point swings a beat after the one before it. */
function tail(c: Ctx, kind: Tail, p: PetPose, co: Coat, x: number, y: number, rh: number) {
  if (kind === "none") return;
  if (kind === "puff" || kind === "stub") {
    const s = kind === "puff" ? 2 : 1.5;
    const w = p.t ? Math.sin(p.t / 95) * (kind === "stub" ? 0.5 : 0.12) * (1 - p.nap) : 0;
    vol(c, x - rh * 0.8, y - rh * 0.2 + w - p.bounce * 0.4, s, s * 0.92, kind === "puff" ? co.belly : co.body);
    return;
  }
  const fast = kind === "wag" ? (p.walk > 0.3 ? 70 : 105) : kind === "curl" ? 640 : 760;
  const awake = 1 - p.nap;
  const wave = (lag: number) =>
    p.t === 0 ? 0 : Math.sin(p.t / fast - lag) * (kind === "wag" ? 0.42 : 0.2) * (0.15 + awake * 0.85);
  // The rest line: how the tail lifts off the rump (angle from straight back, up positive) and curls on.
  const shape = {
    curl: { len: 10, up: 0.7, on: 1.15, w0: 1.9, w1: 1.5 },
    whip: { len: 8, up: 0.2, on: 0.7, w0: 1.7, w1: 0.9 },
    wag: { len: 6.4, up: 0.95, on: 0.5, w0: 2.3, w1: 1.5 },
    bush: { len: 9.4, up: 0.15, on: 0.75, w0: 2, w1: 5 },
    ring: { len: 9.8, up: 0.3, on: 0.8, w0: 2.8, w1: 4.2 },
    rudder: { len: 9, up: -0.25, on: 0.25, w0: 3.4, w1: 1.4 },
    lizard: { len: 13, up: -0.2, on: 0.25, w0: 4.2, w1: 1.1 },
    fin: { len: 6.6, up: 0.15, on: 0.3, w0: 3.4, w1: 4 },
  }[kind];
  // Trailing out on the move, dropped round the body asleep.
  const up = lerp(shape.up, kind === "wag" ? 0.8 : 0.05, Math.min(1, Math.max(0, p.drag)) * 0.7) * awake - p.nap * 0.35;
  const on = lerp(shape.on, shape.on * 0.35, Math.min(1, Math.max(0, p.drag))) * (1 - p.nap * 1.4);
  const n = 13;
  const px = x - rh * 0.62;
  const py = y - rh * 0.1;
  const a = Math.PI + up + p.stretch * 0.7 + p.sit * (kind === "curl" || kind === "whip" ? -0.35 : -0.1);
  const seg = shape.len / n;
  const plump = kind === "bush" || kind === "ring";
  /** A run of beads along the tail, from `from` to `to` of its length. */
  const trace = (fill: string, grow: number, dx: number, dy: number, from: number, to: number) => {
    let qx = px;
    let qy = py;
    c.fillStyle = fill;
    c.beginPath();
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      if (k >= from - 0.001 && k <= to + 0.001) {
        const fat = plump ? Math.sin(Math.min(1, k * 1.15) * Math.PI * 0.8) : k;
        const w = lerp(shape.w0, shape.w1, fat) * 0.5 * grow;
        c.moveTo(qx + dx + w, qy + dy);
        c.arc(qx + dx, qy + dy, w, 0, TAU);
      }
      const b = a + on * k * 1.6 + wave(k * 3.4) * (0.4 + k * 1.4);
      qx += Math.cos(b) * seg;
      qy = Math.min(-0.8, qy + Math.sin(b) * seg);
    }
    c.fill();
  };
  const base = kind === "fin" ? shade(co.body, -0.03) : co.body;
  trace(celShade(base, 0.26), 1.08, 0.35, 0.4, 0, 1);
  trace(base, 1, 0, 0, 0, 1);
  // Rings, root to tip: each run covers the end of the one before, so what shows of it is a clean band.
  if (kind === "ring")
    for (let i = 0; i < 6; i++) trace(i % 2 ? co.dark : base, 1, 0, 0, 0.16 + i * 0.16, 0.16 + (i + 1) * 0.16);
  if (kind === "bush") trace(co.belly, 0.98, 0, 0, 0.8, 1);
}

/** The ears on the crown, in head space; `e` -1 the rear one, 1 the front one. */
function ear(c: Ctx, kind: Ear, e: -1 | 1, r: number, p: PetPose, co: Coat, dark: boolean) {
  const flick = e < 0 ? p.ear : 0;
  const back = Math.max(-0.3, Math.min(1, p.drag)) * 0.36 + p.nap * 0.25;
  const x = r * (0.16 + e * 0.6);
  c.save();
  c.translate(x, -r * 0.62);
  c.rotate(e * 0.22 - back + flick * 0.4 - p.bounce * 0.06);
  const fill = dark ? co.dark : co.body;
  switch (kind) {
    case "point":
    case "bat":
    case "tall": {
      const h = r * (kind === "point" ? 0.86 : kind === "bat" ? 1.02 : 1.16);
      const w = r * (kind === "bat" ? 0.5 : 0.42);
      for (const [k, f] of [
        [1, fill],
        [0.56, "#f4a8b8"],
      ] as const) {
        c.fillStyle = f;
        c.beginPath();
        c.moveTo(-w * k, r * 0.16);
        c.quadraticCurveTo(-w * 0.7 * k, -h * 0.55 * k, 0, -h * k);
        c.quadraticCurveTo(w * 0.7 * k, -h * 0.55 * k, w * k, r * 0.16);
        c.fill();
      }
      break;
    }
    case "round":
    case "tiny": {
      const s = r * (kind === "round" ? 0.42 : 0.3);
      oval(c, 0, -s * 0.5, s, s, fill);
      oval(c, 0, -s * 0.4, s * 0.55, s * 0.55, dark ? shade(co.dark, 0.14) : "#f4a8b8");
      break;
    }
    case "flop":
      c.rotate(e * 0.5 + p.bounce * 0.22);
      oval(c, e * r * 0.12, r * 0.38, r * 0.3, r * 0.62, celShade(co.dark, 0.14));
      oval(c, e * r * 0.08, r * 0.33, r * 0.26, r * 0.55, co.dark);
      break;
    case "side":
      c.translate(e * r * 0.3, r * 0.5);
      c.rotate(e * (1.1 + p.bounce * 0.2));
      oval(c, 0, -r * 0.3, r * 0.2, r * 0.42, fill);
      oval(c, 0, -r * 0.28, r * 0.1, r * 0.26, "#f4a8b8");
      break;
    case "long": {
      // Two joints: the tip folds back a beat after the root.
      const tip = back * 1.6 + flick * 0.5 + p.bounce * 0.18;
      stroke(c, fill, r * 0.44, 0, 0, -r * 0.06 * e, -r * 0.62);
      stroke(c, "#f4a8b8", r * 0.18, 0, -r * 0.1, -r * 0.06 * e, -r * 0.6);
      c.translate(-r * 0.06 * e, -r * 0.62);
      c.rotate(-tip);
      stroke(c, fill, r * 0.42, 0, 0, 0, -r * 0.62);
      stroke(c, "#f4a8b8", r * 0.16, 0, 0, 0, -r * 0.5);
      break;
    }
    case "none":
      break;
  }
  c.restore();
}

/** The skull with its marks and muzzle: the one part of a quad that never changes shape. */
function paintSkull(c: Ctx, sp: Quad, co: Coat) {
  const { hr } = sp;
  const flat = sp.flat ?? 0.92;
  c.fillStyle = celShade(co.body, 0.24);
  c.beginPath();
  c.ellipse(0, 0, hr, hr * flat, 0, 0, TAU);
  c.fill();
  c.save();
  c.clip();
  oval(c, -hr * 0.1, -hr * 0.12, hr * 0.94, hr * flat * 0.92, co.body);
  if (sp.mask) {
    c.save();
    c.scale(hr, hr);
    sp.mask(c, co);
    c.restore();
  }
  c.restore();
  const m = sp.muzzle ?? 0.46;
  const snout = co[sp.snout ?? "belly"] as string;
  const long = (sp.long ?? 0) * hr;
  if (long > 0) {
    // A long snout: the coat runs out over a pale jaw.
    oval(c, hr * 0.5 + long * 0.6, hr * 0.36, hr * 0.5 + long * 0.7, hr * m * 0.62, snout);
    oval(c, hr * 0.46 + long * 0.6, hr * 0.12, hr * 0.5 + long * 0.7, hr * m * 0.62, co.body);
  } else if (m > 0) oval(c, hr * 0.46, hr * 0.4, hr * m, hr * m * 0.72, snout);
}

const skulls = new WeakMap<Coat, Map<number, Sprite | null>>();
let resets = 0;
onCanvasReset(() => {
  resets++;
});

/** The skull as a sprite, painted once per coat (a coat belongs to one species) and scale. */
function skullSprite(c: Ctx, sp: Quad, co: Coat): Sprite | null {
  const m = typeof c.getTransform === "function" ? c.getTransform() : null;
  // The vertical scale: the horizontal one shrinks while the pet turns round.
  const scale = m && typeof m.d === "number" ? spriteScale(Math.hypot(m.c, m.d)) : 0;
  if (scale === 0) return null;
  let cache = skulls.get(co);
  if (!cache) skulls.set(co, (cache = new Map()));
  const key = resets * 100 + scale;
  let sprite = cache.get(key);
  if (sprite === undefined) {
    if (cache.size > 6) cache.clear();
    const r = sp.hr;
    const w = r * (2.4 + (sp.long ?? 0) * 1.6);
    sprite = paintSprite(c, { x: -r * 1.1, y: -r * 1.1, w, h: r * 2.2 }, scale, (to) => {
      to.lineCap = "round";
      paintSkull(to, sp, co);
    });
    cache.set(key, sprite);
  }
  return sprite;
}

function quad(c: Ctx, sp: Quad, p: PetPose, co: Coat): Mount {
  const { walk, sit, nap, stretch } = p;
  const ph = sp.hops ? p.phase * 0.62 : p.phase;
  const hop = sp.hops ? Math.max(0, Math.sin(ph)) * 3.6 * walk : 0;
  const bob = sp.hops ? hop : (0.5 - 0.5 * Math.cos(ph * 2)) * 0.8 * walk;
  const roll = sp.hops ? Math.cos(ph) * 0.9 * walk : Math.sin(ph * 2) * 0.35 * walk;

  // Where the hip and the shoulder are: standing, sitting, stretched, asleep.
  let hx = -sp.len / 2;
  let hy = -sp.leg - sp.rh * 0.5 - bob + roll;
  let sx = sp.len / 2;
  let sy = -sp.leg - sp.rs * 0.55 - bob - roll;
  hx += (hx * -0.14 - 0.1) * sit;
  hy = lerp(hy, -sp.rh * 0.94, sit);
  sx = lerp(sx, sp.len * 0.36, sit);
  sy = lerp(sy, -sp.leg - sp.rs * 1.02, sit);
  hy = lerp(hy, -sp.leg - sp.rh * 0.95, stretch);
  sx = lerp(sx, sp.len / 2 + 0.9, stretch);
  sy = lerp(sy, -sp.rs * 1.02, stretch);
  hy = lerp(hy, -sp.rh * 0.86, nap);
  sy = lerp(sy, -sp.rs * 0.84, nap);
  const rh = sp.rh * (1 + p.breath * 0.022);
  const rs = sp.rs * (1 + p.breath * 0.03);

  sp.under?.(c, p, co, hx, hy, sx, sy);
  tail(c, sp.tail, p, co, hx, hy, rh);

  const legs = co[sp.legs ?? "body"] as string;
  const paw = co[sp.paw ?? sp.legs ?? "body"] as string;
  const farLeg = celShade(legs, 0.3);
  const farPaw = celShade(paw, 0.22);
  const reach = Math.min(3.6, 1.7 + sp.leg * 0.45);
  const high = Math.min(2.4, 1 + sp.leg * 0.35);
  const up = 1 - Math.max(sit, nap);
  /** One leg, near or far, fore or hind. */
  const drawLeg = (fore: boolean, near: boolean) => {
    const dx = near ? 0 : 0.9;
    const bx = (fore ? sp.len / 2 - 0.2 : -sp.len / 2 + 0.2) + dx;
    const u = sp.hops ? ph + (fore ? 0.7 : 0) : ph + (fore === near ? 0 : Math.PI);
    step(bx, u, walk, reach, high);
    let fx = foot.x;
    let fy = foot.y - hop * 0.7;
    if (fore) {
      fx = lerp(fx, sx - 0.1 + dx, sit);
      fx = lerp(fx, sx + 3.4 + dx, stretch);
      fx = lerp(fx, sx + sp.hr * 0.5 + dx, nap);
      fy *= 1 - sit;
    } else {
      fx = lerp(fx, hx + sp.rh * 0.95 + dx, sit);
      fx = lerp(fx, hx + sp.rh * 0.8 + dx, nap);
      fy *= 1 - sit;
    }
    if (!fore && near && p.scratch > 0) {
      // Up behind the ear, drumming.
      const drum = Math.sin(p.t / 34);
      fx = lerp(fx, sx - 0.2 + drum * 0.5, p.scratch);
      fy = lerp(fy, sy - 0.6 + drum * 1.3, p.scratch);
    }
    const x = (fore ? sx : hx) + dx * 0.6;
    const y = (fore ? sy : hy) + (fore ? rs : rh) * 0.3;
    leg(c, x, y, fx, fy, sp.lw, fore ? -0.3 * up : -0.9 * up - 0.4, near ? legs : farLeg, near ? paw : farPaw);
  };
  drawLeg(true, false);
  drawLeg(false, false);

  // The body: a shade step under, then the coat, its belly and marks clipped to it.
  c.fillStyle = celShade(co.body, 0.26);
  hull(c, hx, hy, rh, sx, sy, rs);
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = co.body;
  hull(c, hx - rh * 0.1, hy - rh * 0.2, rh * 0.98, sx - rs * 0.1, sy - rs * 0.2, rs * 0.98);
  c.fill();
  if (co.belly !== co.body) {
    c.fillStyle = co.belly;
    hull(c, hx + rh * 0.5, hy + rh * 0.78, rh * 0.42, sx + rs * 0.42, sy + rs * lerp(0.7, 0.3, sit), rs * 0.6);
    c.fill();
  }
  sp.hide?.(c, co, hx, hy, sx, sy);
  c.restore();

  // Near legs over the body; sitting, the hind one folds into a haunch.
  const fold = Math.max(sit, nap);
  if (fold > 0.02 && p.scratch < 0.6)
    vol(
      c,
      hx + rh * 0.34,
      hy + rh * 0.3,
      rh * (0.5 + fold * 0.32),
      rh * (0.5 + fold * 0.28),
      legs === co.body ? co.body : legs,
    );
  drawLeg(false, true);
  drawLeg(true, true);

  // The head, carried on the shoulder.
  const hr = sp.hr;
  const nod = p.t ? Math.sin(p.t / 170) : 0;
  let x = sx + sp.hx + p.look * 0.5 + p.drag * 0.3;
  let y = sy + sp.hy - p.bounce * 0.5 - Math.abs(p.look) * 0.3;
  let rot = -p.look * 0.2 + p.bounce * 0.05 + p.drag * 0.05;
  x = lerp(x, sx + sp.hx + 1.5, p.sniff);
  y = lerp(y, -hr * 0.86 + nod * 0.35, p.sniff);
  rot = lerp(rot, 0.3 + nod * 0.05, p.sniff);
  x = lerp(x, sx + sp.hx + 0.6, stretch);
  y = lerp(y, sy + sp.hy * 0.62, stretch);
  rot = lerp(rot, -0.24 * p.yawn, stretch);
  x = lerp(x, sx + sp.hx - 0.6, p.scratch);
  rot = lerp(rot, -0.34 + Math.sin(p.t / 34) * 0.05, p.scratch);
  x = lerp(x, sx + sp.hx * 0.9 + 0.4, nap);
  y = lerp(y, -hr * 0.8 + p.breath * 0.12, nap);
  rot = lerp(rot, 0.1, nap);
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  const darkEar = sp.ear === "round" && (sp.legs === "dark" || sp.paw === "dark") && sp.tail !== "ring";
  if (sp.ear !== "flop" && sp.ear !== "side") {
    ear(c, sp.ear, 1, hr, p, co, darkEar);
    ear(c, sp.ear, -1, hr, p, co, darkEar);
  }
  const skull = skullSprite(c, sp, co);
  if (skull) drawSprite(c, skull);
  else paintSkull(c, sp, co);
  const long = (sp.long ?? 0) * hr;
  if (sp.ear === "flop" || sp.ear === "side") {
    ear(c, sp.ear, 1, hr, p, co, false);
    ear(c, sp.ear, -1, hr, p, co, false);
  }
  const gap = hr * 0.36;
  const eyeY = hr * 0.02;
  // Rosy cheeks, the eyes, the nose and the mouth.
  for (const e of SIDES) oval(c, hr * 0.42 + e * hr * 0.58, hr * 0.36, hr * 0.15, hr * 0.1, "rgba(255,110,130,0.38)");
  for (const e of SIDES) eye(c, hr * 0.42 + e * gap, eyeY, Math.max(0.62, hr * 0.17), p.shut);
  if (long > 0) {
    oval(c, hr * 0.8 + long * 1.1, hr * 0.02, hr * 0.07, hr * 0.06, sp.nose ?? INK);
    if (p.yawn > 0.08) mouth(c, hr * 0.7 + long * 0.7, hr * 0.42, hr * 0.24, p.yawn);
    else
      arc3(
        c,
        celShade(co.dark, 0.2),
        0.5,
        hr * 0.96 + long * 1.1,
        hr * 0.32,
        hr * 0.7 + long * 0.4,
        hr * 0.56,
        hr * 0.42,
        hr * 0.42,
      );
  } else {
    oval(c, hr * 0.47, hr * 0.24, hr * 0.13, hr * 0.09, sp.nose ?? INK);
    mouth(c, hr * 0.47, hr * 0.4, hr * 0.17, p.yawn);
  }
  c.restore();

  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  const down = Math.atan2(y - sy, x - sx);
  setMount(x, y, hr, rot, lerp(sx, x, 0.42) - 0.1, lerp(sy, y, 0.42) + hr * 0.42, rs * 0.8, down + Math.PI / 2);
  setBack((hx + sx) / 2 - 0.3, (hy + sy) / 2 - Math.max(rh, rs) * 0.6, (rh + rs) / 2, Math.atan2(sy - hy, sx - hx));
  setEyes(x + hr * 0.42 * cs - eyeY * sn, y + hr * 0.42 * sn + eyeY * cs, gap);
  sp.over?.(c, p, co, mount);
  return mount;
}

/** A quad's row as `PetArt`. */
const four = (sp: Quad): PetArt => ({
  width: sp.len / 2 + sp.rh + 0.8,
  lift: (p) => (sp.hops ? Math.max(0, Math.sin(p.phase * 0.62)) * 3.6 * p.walk : 0),
  draw: (c, p, co) => quad(c, sp, p, co),
});

/** Spots scattered on a body. */
const spots = (c: Ctx, fill: string, hx: number, hy: number, sx: number, sy: number, list: readonly number[]) => {
  for (let i = 0; i < list.length; i += 3) {
    const k = list[i]!;
    oval(c, lerp(hx, sx, k), lerp(hy, sy, k) + list[i + 1]!, list[i + 2]!, list[i + 2]! * 0.85, fill);
  }
};

// ---------------------------------------------------------------------------------------------
// Four-legged species

const cat = four({
  len: 6.4,
  rh: 2.9,
  rs: 2.7,
  leg: 3.4,
  lw: 1.7,
  hr: 4.3,
  hx: 1.8,
  hy: -4.6,
  ear: "point",
  tail: "curl",
  muzzle: 0.36,
  nose: "#e8708a",
  hide(c, co, hx, hy, sx, sy) {
    for (const k of [-0.05, 0.3, 0.64]) {
      const x = lerp(hx, sx, k);
      const y = lerp(hy, sy, k) - 3.4;
      arc3(c, co.dark, 1, x - 0.3, y, x + 0.8, y + 1.4, x + 0.1, y + 2.9);
    }
  },
  mask(c, co) {
    for (const x of [0.12, 0.4, 0.68]) poly(c, co.dark, x - 0.07, -1, x + 0.09, -1, x + 0.02, -0.5);
  },
  over(c, p, _co, m) {
    // Whiskers.
    c.save();
    c.translate(m.hx, m.hy);
    c.rotate(m.rot + p.ear * 0.05);
    c.strokeStyle = "rgba(255,255,255,0.8)";
    c.lineWidth = 0.35;
    c.beginPath();
    for (const y of [0.3, 0.46]) {
      c.moveTo(m.hr * 0.82, m.hr * y);
      c.lineTo(m.hr * 1.36, m.hr * (y - 0.08));
      c.moveTo(m.hr * 0.06, m.hr * y);
      c.lineTo(-m.hr * 0.46, m.hr * (y - 0.06));
    }
    c.stroke();
    c.restore();
  },
});

const dog = four({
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
  muzzle: 0.52,
  hide(c, co, hx, hy, sx, sy) {
    if (co.dark === "#33313d")
      spots(c, co.dark, hx, hy, sx, sy, [0.05, -1.4, 0.9, 0.42, 0.2, 0.7, 0.62, -1.6, 0.8, 0.9, 0.2, 0.6]);
    else oval(c, lerp(hx, sx, 0.3), hy - 2.2, 2.6, 1.6, co.dark);
  },
  over(c, p, _co, m) {
    // A happy tongue while it trots or sits waiting.
    const out = Math.max(p.walk, p.sit * (p.t ? (Math.sin(p.t / 900 + p.seed) > 0.2 ? 1 : 0) : 0)) * (1 - p.nap);
    if (out < 0.5 || p.yawn > 0.1) return;
    const pant = p.t ? Math.sin(p.t / 90) * 0.25 : 0;
    c.save();
    c.translate(m.hx, m.hy);
    c.rotate(m.rot);
    oval(c, m.hr * 0.5, m.hr * 0.62 + pant, 0.85, 1.25 + pant, "#f27c92");
    c.restore();
  },
});

const corgi = four({
  len: 8.4,
  rh: 3.2,
  rs: 3.2,
  leg: 1.7,
  lw: 1.9,
  hr: 4.4,
  hx: 1.7,
  hy: -4.4,
  ear: "tall",
  tail: "stub",
  paw: "belly",
  muzzle: 0.48,
  hide(c, co, hx, hy, sx, sy) {
    // The white chest and collar.
    oval(c, sx + 1.6, sy + 0.6, 2.4, 3.6, co.belly);
    if (co.accent === "#d98a45") oval(c, hx + 0.6, hy + 1.6, 2, 1.4, co.accent);
  },
  mask(c, co) {
    // A white blaze up the middle of the face.
    c.fillStyle = co.belly;
    c.beginPath();
    c.moveTo(0.36, -1.1);
    c.quadraticCurveTo(0.3, -0.2, -0.06, 0.4);
    c.lineTo(0.9, 0.44);
    c.quadraticCurveTo(0.6, -0.2, 0.56, -1.1);
    c.fill();
  },
});

const fox = four({
  len: 6.8,
  rh: 2.7,
  rs: 2.8,
  leg: 3.7,
  lw: 1.6,
  hr: 4.2,
  hx: 1.8,
  hy: -4.4,
  ear: "tall",
  tail: "bush",
  legs: "dark",
  muzzle: 0.4,
  mask(c, co) {
    // White cheeks sweeping up either side of the snout.
    c.fillStyle = co.belly;
    c.beginPath();
    c.moveTo(-0.5, 0.2);
    c.quadraticCurveTo(0.1, 0.1, 0.44, -0.16);
    c.quadraticCurveTo(0.76, 0.1, 1.1, 0.16);
    c.lineTo(1.1, 1.1);
    c.lineTo(-0.5, 1.1);
    c.fill();
  },
});

const rabbit = four({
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
  muzzle: 0.34,
  nose: "#ef7f98",
});

const lamb = four({
  len: 5.8,
  rh: 3.3,
  rs: 3.2,
  leg: 3.2,
  lw: 1.6,
  hr: 3.7,
  hx: 2.4,
  hy: -3.6,
  ear: "side",
  tail: "stub",
  legs: "dark",
  muzzle: 0,
  nose: "#2b2932",
  mask(c, co) {
    // A dark smooth face under the wool.
    oval(c, 0.42, 0.24, 0.66, 0.82, co.dark === "#e8d5bd" ? co.dark : lighten(co.dark, 0.72));
  },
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
    // Curls over the back and a woolly fringe.
    c.fillStyle = co.body;
    c.beginPath();
    for (const [x, y, r] of [
      [-2.6, 0.6, 1.8],
      [-0.6, -0.4, 1.9],
      [1.5, 0.2, 1.7],
      [-1.6, 2.4, 1.6],
      [0.8, 2.2, 1.6],
    ] as const) {
      const cx = m.bx + x;
      const cy = m.by + 0.9 + y - p.bounce * 0.3;
      c.moveTo(cx + r, cy);
      c.arc(cx, cy, r, 0, TAU);
    }
    c.fill();
    c.save();
    c.translate(m.hx, m.hy);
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
  len: 6.4,
  rh: 3.2,
  rs: 2.9,
  leg: 2.8,
  lw: 1.7,
  hr: 4.4,
  hx: 1.7,
  hy: -4.4,
  ear: "round",
  tail: "ring",
  paw: "dark",
  muzzle: 0.4,
  mask(c, co) {
    // The burglar's mask between two pale brows.
    oval(c, 0.42, -0.36, 1.1, 0.3, co.belly);
    c.fillStyle = co.dark;
    c.beginPath();
    c.moveTo(-0.7, 0.3);
    c.quadraticCurveTo(-0.1, -0.4, 0.44, -0.08);
    c.quadraticCurveTo(0.96, -0.4, 1.3, 0.3);
    c.quadraticCurveTo(0.9, 0.42, 0.46, 0.16);
    c.quadraticCurveTo(0, 0.44, -0.7, 0.3);
    c.fill();
  },
});

const redPanda = four({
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
  muzzle: 0.42,
  mask(c, co) {
    // White brows, cheeks and a tear mark.
    for (const [x, y, rx, ry] of [
      [0.02, -0.36, 0.2, 0.14],
      [0.82, -0.36, 0.2, 0.14],
      [-0.3, 0.34, 0.34, 0.26],
      [1.14, 0.34, 0.3, 0.26],
    ] as const)
      oval(c, x, y, rx, ry, co.belly);
    for (const x of [0.02, 0.84]) stroke(c, celShade(co.dark, 0), 0.12, x, 0.22, x - 0.06, 0.56);
  },
});

const panda = four({
  len: 6,
  rh: 3.6,
  rs: 3.2,
  leg: 2.6,
  lw: 2.3,
  hr: 4.7,
  hx: 1.6,
  hy: -4.7,
  ear: "round",
  tail: "puff",
  legs: "dark",
  muzzle: 0.36,
  hide(c, co, _hx, _hy, sx, sy) {
    c.save();
    c.translate(sx, sy);
    c.rotate(0.2);
    c.fillStyle = co.dark;
    c.fillRect(-1.4, -6, 3.4, 12);
    c.restore();
  },
  mask(c, co) {
    oval(c, 0.04, 0.06, 0.25, 0.32, co.dark, 0.5);
    oval(c, 0.8, 0.06, 0.25, 0.32, co.dark, -0.5);
  },
  over(c, p, _co, m) {
    // The eyes sit in dark patches, so they get a white ring.
    if (p.shut > 0.6) {
      c.save();
      c.translate(m.hx, m.hy);
      c.rotate(m.rot);
      for (const x of [0.06, 0.78])
        arc3(c, "#ffffff", 0.5, m.hr * (x - 0.13), 0, m.hr * x, m.hr * 0.12, m.hr * (x + 0.13), 0);
      c.restore();
      return;
    }
    c.save();
    c.translate(m.hx, m.hy);
    c.rotate(m.rot);
    for (const x of [0.06, 0.78]) {
      oval(c, m.hr * x, m.hr * 0.02, 0.86, 1 * (1 - p.shut), "#ffffff");
      oval(c, m.hr * x + 0.1, m.hr * 0.03, 0.58, 0.74 * (1 - p.shut), INK);
      oval(c, m.hr * x + 0.3, -0.16, 0.24, 0.24, "#ffffff");
    }
    c.restore();
  },
});

const otter = four({
  len: 8,
  rh: 2.6,
  rs: 2.7,
  leg: 1.7,
  lw: 1.8,
  hr: 4,
  hx: 1.7,
  hy: -4,
  ear: "tiny",
  tail: "rudder",
  muzzle: 0.56,
  over(c, p, co, m) {
    c.save();
    c.translate(m.hx, m.hy);
    c.rotate(m.rot);
    c.strokeStyle = "rgba(60,40,30,0.6)";
    c.lineWidth = 0.35;
    c.beginPath();
    for (const y of [0.36, 0.52]) {
      c.moveTo(m.hr * 0.9, m.hr * y);
      c.lineTo(m.hr * 1.3, m.hr * (y - 0.04));
      c.moveTo(m.hr * 0.04, m.hr * y);
      c.lineTo(-m.hr * 0.34, m.hr * (y - 0.02));
    }
    c.stroke();
    c.restore();
    if (p.sit < 0.5) return;
    // Sitting up, it turns its favourite pebble over in its paws.
    const roll = p.t ? Math.sin(p.t / 520 + p.seed) : 0;
    vol(c, m.nx + 2.2 + roll * 0.3, m.ny + 2.6 + Math.abs(roll) * 0.3, 1.5, 1.2, co.accent, roll * 0.5);
  },
});

const capybara = four({
  len: 8,
  rh: 3.7,
  rs: 3.5,
  leg: 2.4,
  lw: 1.9,
  hr: 3.9,
  flat: 0.86,
  hx: 2.8,
  hy: -3.8,
  ear: "tiny",
  tail: "none",
  paw: "dark",
  muzzle: 0.62,
  nose: "#4b3324",
  over(c, p, co, m) {
    // The fruit it balances, a beat behind its head. It stays on through everything but a hat.
    if (p.hat) return;
    c.save();
    c.translate(m.hx, m.hy);
    c.rotate(m.rot * 0.4);
    c.translate(m.hr * 0.12 - p.drag * 0.3, -m.hr * 0.98 - Math.max(0, p.bounce) * 0.8);
    vol(c, 0, -1.2, 1.9, 1.7, co.accent);
    stroke(c, "#4c8a34", 0.6, 0, -2.8, 0.2, -3.4);
    oval(c, 0.9, -3.3, 0.9, 0.42, "#5fae45", -0.4);
    c.restore();
  },
});

const hamster = four({
  len: 3.4,
  rh: 3.7,
  rs: 3.4,
  leg: 0.9,
  lw: 1.4,
  hr: 4.1,
  flat: 0.88,
  hx: 1.6,
  hy: -2.6,
  ear: "round",
  tail: "none",
  paw: "accent",
  muzzle: 0.5,
  nose: "#e8708a",
  hide(c, co, hx, hy) {
    oval(c, hx - 0.8, hy - 2.4, 2.8, 1.5, co.dark);
  },
  mask(c, co) {
    // Cheeks packed full.
    oval(c, -0.26, 0.5, 0.42, 0.36, co.belly);
    oval(c, 1.06, 0.5, 0.4, 0.36, co.belly);
  },
  over(c, p, co, m) {
    if (p.sit < 0.5 || p.nap > 0.2) return;
    // Nibbling a seed held in both paws.
    const nib = p.t ? Math.abs(Math.sin(p.t / 110)) * 0.4 : 0;
    c.save();
    c.translate(m.hx + m.hr * 0.46, m.hy + m.hr * 0.78 - nib);
    oval(c, 0, 0, 0.8, 1.25, "#5a4634");
    oval(c, -0.15, -0.1, 0.3, 0.8, "#cdb490");
    for (const e of SIDES) oval(c, e * 0.95, 0.4, 0.66, 0.55, co.accent);
    c.restore();
  },
});

const hedgehog = four({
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
  muzzle: 0.44,
  under(c, p, co, hx, hy, sx, sy) {
    // Spines: two rows of points that settle flat asleep and bristle as it sniffs.
    const x = (hx + sx) / 2 - 0.6;
    const y = (hy + sy) / 2 + 0.4;
    const long = 1 + p.sniff * 0.1 - p.nap * 0.06 + p.breath * 0.012;
    for (const [rad, n, fill] of [
      [6.4, 13, celShade(co.dark, 0.3)],
      [5.6, 11, co.dark],
    ] as const) {
      c.fillStyle = fill;
      c.beginPath();
      for (let i = 0; i <= n * 2; i++) {
        const a = Math.PI * (0.86 + (i / (n * 2)) * 1.12);
        const r = (i % 2 ? rad * long : rad * 0.8) * (1 + (i % 2) * p.bounce * 0.02);
        const px = x + Math.cos(a + (i % 2) * -0.09) * r;
        const py = y + Math.sin(a + (i % 2) * -0.09) * r * 0.92;
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.lineTo(sx + 1.4, sy + 2);
      c.lineTo(hx - 2.6, hy + 2);
      c.closePath();
      c.fill();
    }
  },
  over(c, _p, co, m) {
    // The spines come forward over the brow and hide the back of the body.
    c.fillStyle = co.dark;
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
  },
});

const turtle: PetArt = {
  width: 8,
  draw(c, p, co) {
    const u = p.phase * 0.7;
    const tuck = p.nap;
    const y = -3.6 + p.nap * 1 - Math.abs(Math.sin(u)) * 0.4 * p.walk;
    const skin = co.body;
    // Tail, far feet, near feet: diagonal pairs, slow and deliberate.
    poly(c, skin, -6.4, y + 1, -8.6 + tuck * 2, y + 1.8, -6, y + 2.4);
    for (const [bx, near, at] of [
      [-3.6, false, 0],
      [4.2, false, Math.PI],
      [-4.6, true, Math.PI],
      [3.2, true, 0],
    ] as const) {
      step(bx, u + at, p.walk, 1.6, 1);
      const f = near ? skin : celShade(skin, 0.28);
      const fx = lerp(foot.x, bx * 0.7, tuck);
      stroke(c, f, 2.4, bx * 0.86, y + 1.4, fx, foot.y - 1.1);
      oval(c, fx + 0.4, foot.y - 0.8, 1.5, 0.9, f);
    }
    // The head on its neck, drawn right in to sleep.
    const reach = (p.look * 0.9 + p.sniff * 1.4) * (1 - tuck);
    const hx = 7.6 + reach - tuck * 4.4 - p.sit * 0.8;
    const hy = lerp(y - 3 - p.look * 0.8, -2.8, Math.max(p.sniff * 0.9, tuck));
    stroke(c, celShade(skin, 0.2), 2.6, 3.6, y + 0.4, hx - 1, hy + 0.8);
    const face = () => {
      vol(c, hx, hy, 3, 2.7, skin);
      for (const e of SIDES) oval(c, hx + 0.9 + e * 1.7, hy + 0.9, 0.5, 0.34, "rgba(255,110,130,0.4)");
      for (const e of SIDES) eye(c, hx + 0.9 + e * 1.1, hy - 0.2, 0.66, p.shut);
      mouth(c, hx + 1, hy + 1, 0.6, p.yawn);
    };
    if (tuck < 0.5) face();
    // The shell: a dome with chunky plates and a pale rim.
    c.fillStyle = celShade(co.dark, 0.3);
    c.beginPath();
    c.ellipse(-0.4, y + 1.4, 6.8, 7 + p.breath * 0.08, 0, Math.PI, 0);
    c.fill();
    c.save();
    c.clip();
    oval(c, -1.2, y + 0.9, 6.6, 6.9, co.dark);
    for (const [x, dy, r] of [
      [-0.8, -3.6, 1.9],
      [-4.4, -1.4, 1.5],
      [2.8, -1.6, 1.5],
      [-0.8, -0.2, 1.3],
    ] as const)
      oval(c, x, y + dy, r, r * 0.86, co.accent);
    c.restore();
    oval(c, -0.4, y + 1.5, 7.2, 1.2, lighten(co.accent, 0.2));
    if (tuck >= 0.5) face();
    setMount(hx, hy, 2.9, 0, hx - 1.7, hy + 1.9, 1.7, 0.5);
    setBack(-0.6, y - 4.2, 4.4);
    return setEyes(hx + 0.9, hy - 0.2, 1.1);
  },
};

const komodo = four({
  len: 9.4,
  rh: 2.8,
  rs: 2.7,
  leg: 1.5,
  lw: 1.9,
  hr: 3.2,
  flat: 0.78,
  hx: 3.2,
  hy: -2.2,
  ear: "none",
  tail: "lizard",
  paw: "dark",
  muzzle: 0.72,
  long: 0.7,
  nose: "#3d3c2a",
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
    if (out > 0.05) {
      const x = m.hr * 1.66;
      const l = 3.4 * out;
      const y = m.hr * 0.34;
      stroke(c, co.accent, 0.7, x, y, x + l, y + 0.3);
      stroke(c, co.accent, 0.55, x + l, y + 0.3, x + l + 1, y - 0.4);
      stroke(c, co.accent, 0.55, x + l, y + 0.3, x + l + 1, y + 0.9);
    }
    c.restore();
    // A low crest down the spine.
    for (let i = 0; i < 5; i++) {
      const k = (i - 2) * 1.7;
      const px = m.bx + k * Math.cos(m.brot);
      const py = m.by - 0.6 + k * Math.sin(m.brot);
      poly(c, co.dark, px - 0.8, py + 0.6, px - 0.2, py - 1, px + 0.8, py + 0.6);
    }
  },
});

const axolotl = four({
  len: 6.6,
  rh: 2.3,
  rs: 2.5,
  leg: 1.1,
  lw: 1.4,
  hr: 4.4,
  flat: 0.78,
  hx: 2.2,
  hy: -2.6,
  ear: "none",
  tail: "fin",
  muzzle: 0,
  nose: "rgba(0,0,0,0)",
  under(c, p, co, _hx, _hy, sx, sy) {
    // Frilled gills, three a side, waving out of step.
    const x = sx + 2.2;
    const y = sy - 2.6;
    for (const e of SIDES)
      for (let i = 0; i < 3; i++) {
        const w = p.t ? Math.sin(p.t / 260 + i * 0.8 + e) * 0.12 : 0;
        const a = -Math.PI / 2 + e * (0.62 + i * 0.42) + w - p.drag * 0.3;
        const x0 = x + e * 3;
        const y0 = y - 0.6 + i * 0.7;
        const x1 = x0 + Math.cos(a) * 4;
        const y1 = y0 + Math.sin(a) * 4;
        stroke(c, co.accent, 1.5, x0, y0, x1, y1);
        for (const k of [0.45, 0.75, 1]) oval(c, lerp(x0, x1, k) + e * 0.3, lerp(y0, y1, k), 0.9, 0.6, co.accent, a);
      }
  },
  hide(c, co, hx, hy, sx, sy) {
    spots(c, co.dark, hx, hy, sx, sy, [0.1, -1.2, 0.5, 0.5, -1, 0.4, 0.8, -1.4, 0.45]);
  },
});

const dragon = four({
  len: 5.4,
  rh: 3.2,
  rs: 2.9,
  leg: 2.4,
  lw: 1.9,
  hr: 4.2,
  hx: 1.9,
  hy: -4.6,
  ear: "none",
  tail: "whip",
  muzzle: 0.5,
  nose: "#5b1f24",
  over(c, p, co, m) {
    // Horns, a crest, and a wing that flaps on the move and folds to sleep.
    c.save();
    c.translate(m.hx, m.hy);
    c.rotate(m.rot);
    for (const e of SIDES) {
      const x = m.hr * (0.18 + e * 0.5);
      c.fillStyle = "#fff0cc";
      c.beginPath();
      c.moveTo(x - 0.9, -m.hr * 0.72);
      c.quadraticCurveTo(x - 0.8 - p.drag * 0.4, -m.hr * 1.3, x - 1.3 + e * 0.5, -m.hr * 1.56);
      c.quadraticCurveTo(x + 0.5, -m.hr * 1.3, x + 0.8, -m.hr * 0.7);
      c.fill();
    }
    for (const [x, y] of [
      [-0.9, -0.42],
      [-1.02, 0.06],
    ] as const)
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
    const flap = p.t ? Math.sin(p.t / (p.walk > 0.3 ? 85 : 420)) * (0.16 + p.walk * 0.42) * (1 - p.nap) : 0;
    c.save();
    c.translate(m.bx - 0.4, m.by + 0.6);
    c.rotate(-0.25 + flap + p.nap * -0.7);
    c.scale(1 - p.nap * 0.25, 1);
    const web = celShade(co.dark, 0.1);
    c.fillStyle = web;
    c.beginPath();
    c.moveTo(1, 0.6);
    c.quadraticCurveTo(-0.4, -6, -4.2, -8);
    c.quadraticCurveTo(-7.6, -6.6, -8.6, -3.4);
    c.quadraticCurveTo(-6.4, -3.6, -5.6, -1.2);
    c.quadraticCurveTo(-3.6, -2, -2.4, 0.6);
    c.fill();
    arc3(c, co.body, 1.2, 0.8, 0.2, -0.6, -6, -4.2, -7.8);
    arc3(c, co.body, 0.8, -4.2, -7.8, -5.4, -4.4, -5.5, -1.6);
    c.restore();
  },
});

// ---------------------------------------------------------------------------------------------
// Birds

/** Two webbed or clawed feet under a waddling body. */
function birdFeet(c: Ctx, p: PetPose, x: number, gap: number, fill: string, w = 1.9) {
  if (p.nap > 0.6) return;
  const hide = p.sit * 0.6;
  for (const e of SIDES) {
    step(x + e * gap, p.phase + (e > 0 ? Math.PI : 0), p.walk, 1.7, 1.3);
    oval(c, foot.x + 0.5, foot.y - 0.45 + hide * 0.2, w, 0.75, e < 0 ? celShade(fill, 0.2) : fill);
  }
}

type Bird = {
  /** Body half sizes and centre height; the head's radius and place (0 radius: the body is the head). */
  bw: number;
  bh: number;
  by: number;
  hr: number;
  hx: number;
  hy: number;
  beak: number;
  /** A wing's length, in body half widths. */
  wing: number;
  feet: number;
};

/** A round-bodied bird: it waddles, bobs its head a beat ahead, shakes its wings and tucks in to sleep. */
function bird(
  c: Ctx,
  b: Bird,
  p: PetPose,
  co: Coat,
  marks?: (stage: "under" | "body" | "head" | "over") => void,
): Mount {
  const rock = Math.sin(p.phase) * 0.11 * p.walk;
  const low = Math.max(p.sit * 0.55, p.nap);
  const bob = Math.abs(Math.sin(p.phase)) * 0.7 * p.walk;
  const y = b.by + low * 1.6 - bob;
  birdFeet(c, p, 0, b.bw * 0.34, co.accent, b.feet);
  c.save();
  c.rotate(rock);
  marks?.("under");
  // Tail tuft, wagging after a stop.
  const wag = p.t ? Math.sin(p.t / 120) * (p.ear * 0.5 + p.drag * 0.2) : 0;
  poly(
    c,
    co.dark,
    -b.bw * 0.7,
    y - b.bh * 0.3,
    -b.bw * 1.42,
    y - b.bh * 0.75 + wag,
    -b.bw * 1.2,
    y + b.bh * 0.05,
    -b.bw * 0.6,
    y + b.bh * 0.3,
  );
  vol(c, 0, y, b.bw * (1 + p.breath * 0.012), b.bh * (1 + p.breath * 0.022), co.body);
  oval(c, b.bw * 0.34, y + b.bh * 0.22, b.bw * 0.6, b.bh * 0.66, co.belly);
  marks?.("body");
  // The wing: shaken out while it stretches, held in on the waddle.
  const flap = p.stretch * (0.7 + 0.5 * Math.sin(p.t / 60)) + p.walk * Math.sin(p.phase * 2) * 0.14 + p.scratch * 0.3;
  c.save();
  c.translate(-b.bw * 0.14, y - b.bh * 0.34);
  c.rotate(0.32 + flap);
  oval(c, -b.bw * b.wing * 0.42, b.bh * 0.3, b.bw * b.wing * 0.56, b.bh * 0.44, celShade(co.dark, 0.08), 0.18);
  c.restore();
  // The head: pecks when it sniffs, turns onto its back to sleep.
  const peck = p.sniff * (0.7 + 0.3 * Math.sin(p.t / 90));
  const thrust = Math.cos(p.phase * 2) * 0.5 * p.walk;
  let hx = b.hx + thrust + p.look * 0.4;
  let hy = y + b.hy - p.look * 0.4;
  hx = lerp(hx, b.hx + 1.4, peck);
  hy = lerp(hy, Math.min(-b.hr * 0.9, y + b.hy * 0.1), peck);
  hx = lerp(hx, b.hx * 0.6, p.nap);
  hy = lerp(hy, y + b.hy * 0.62, p.nap);
  const rot = peck * 0.5 - p.look * 0.18 - p.yawn * 0.3;
  c.save();
  c.translate(hx, hy);
  c.rotate(rot);
  if (b.hr > 0) vol(c, 0, 0, b.hr, b.hr * 0.95, co.body);
  marks?.("head");
  const open = p.yawn * 1.2;
  const bx = b.hr * 0.72;
  for (const e of SIDES)
    oval(c, b.hr * 0.4 + e * b.hr * 0.62, b.hr * 0.34, b.hr * 0.16, b.hr * 0.11, "rgba(255,110,130,0.4)");
  for (const e of SIDES) eye(c, b.hr * 0.36 + e * b.hr * 0.38, -b.hr * 0.06, Math.max(0.6, b.hr * 0.17), p.shut);
  oval(c, bx, b.hr * 0.3 + open * 0.7, b.beak * 0.85, b.beak * 0.36, shade(co.accent, -0.14), open * 0.25);
  oval(c, bx + b.beak * 0.12, b.hr * 0.2 - open * 0.2, b.beak, b.beak * 0.4, co.accent, -open * 0.2);
  c.restore();
  marks?.("over");
  c.restore();
  setMount(hx, hy, b.hr, rot, hx * 0.7, hy + b.hr * 0.86, b.hr * 0.72, 0.12);
  setBack(-b.bw * 0.4, y - b.bh * 0.62, b.bw * 0.8, -0.2);
  return setEyes(hx + b.hr * 0.36, hy - b.hr * 0.06, b.hr * 0.38);
}

const duck: PetArt = {
  width: 6.4,
  draw: (c, p, co) =>
    bird(
      c,
      { bw: 5.3, bh: 3.9, by: -4.6, hr: 3.7, hx: 2.8, hy: -5.4, beak: 2.2, wing: 1.1, feet: 1.9 },
      p,
      co,
      (stage) => {
        if (stage === "head" && co.dark === "#2f8a5b") {
          // A mallard's green head and white ring.
          vol(c, 0, 0, 3.7, 3.5, co.dark);
        }
      },
    ),
};

const chick: PetArt = {
  width: 4.8,
  draw(c, p, co) {
    const y = -4.6;
    const m = bird(c, { bw: 4.2, bh: 3.9, by: y, hr: 3.6, hx: 1.2, hy: -3.4, beak: 1.2, wing: 0.8, feet: 1.4 }, p, co);
    // The tuft springs a beat late.
    const s = p.bounce * 0.5 + p.drag * 0.6;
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

const penguin: PetArt = {
  width: 5.4,
  draw(c, p, co) {
    // Upright, flippers out for balance: a proper side-to-side waddle.
    const rock = Math.sin(p.phase) * 0.17 * p.walk;
    const low = Math.max(p.sit * 0.3, p.nap * 0.9);
    const y = -6.6 + low * 1.4 - Math.abs(Math.sin(p.phase)) * 0.6 * p.walk;
    birdFeet(c, p, 0.4, 1.7, co.accent, 1.8);
    c.save();
    c.rotate(rock);
    const out =
      0.24 + p.walk * 0.5 + p.stretch * 1.1 + (p.t ? Math.sin(p.t / 90) * (p.stretch * 0.4 + p.walk * 0.12) : 0);
    const flipper = (x: number, dir: number, fill: string) => {
      c.save();
      c.translate(x, y - 2.4);
      c.rotate(dir * out);
      oval(c, 0, 3.2, 1.3, 3.7, fill);
      c.restore();
    };
    flipper(4, -1, celShade(co.dark, 0.1));
    vol(c, 0, y, 4.9, 6.3 + p.breath * 0.1, co.body);
    oval(c, 1, y + 1, 3.4, 4.7, co.belly);
    flipper(-4.1, 1, co.dark);
    const hx = 0.9 + p.look * 0.5;
    const hy = y - 5 + p.sniff * 1.4 + p.nap * 1.2 - p.look * 0.3;
    c.save();
    c.translate(hx, hy);
    c.rotate(p.sniff * 0.35 + p.nap * 0.2 - p.yawn * 0.3);
    vol(c, 0, 0, 4.2, 3.8, co.body);
    // The white face, heart shaped, and an emperor's gold cheeks.
    for (const e of SIDES) oval(c, 1 + e * 1.3, 0.4, 1.7, 2, co.belly);
    if (co.accent === "#ffc93c") oval(c, -2.6, 1.3, 1, 1.5, co.accent, 0.3);
    for (const e of SIDES) oval(c, 1.1 + e * 2, 1.4, 0.55, 0.38, "rgba(255,110,130,0.45)");
    for (const e of SIDES) eye(c, 1.1 + e * 1.25, 0.1, 0.72, p.shut);
    oval(c, 1.3, 1.5 + p.yawn * 0.8, 1, 0.5, shade(co.accent, -0.14));
    oval(c, 1.4, 1.2, 1.2, 0.62, co.accent);
    c.restore();
    c.restore();
    setMount(hx, hy, 4, 0, 0.6, y - 1.8, 3.8, 0);
    setBack(-2.4, y - 1, 3.4, -0.9);
    return setEyes(hx + 1.1, hy + 0.1, 1.25);
  },
};

const owl: PetArt = {
  width: 5,
  lift: (p) => p.walk * 5,
  draw(c, p, co) {
    // It flies when its person walks and perches when they stop.
    const fly = p.walk;
    const lift = fly * 5 + (p.t ? Math.sin(p.t / 160) * fly * 0.8 : 0);
    const y = -6.2 - lift + p.nap * 0.8;
    const flap = p.t ? Math.sin(p.t / 72) * fly : 0;
    c.save();
    c.translate(0, y);
    c.rotate(fly * 0.14);
    const wing = (e: -1 | 1) => {
      c.save();
      c.translate(e * 3.6, -1);
      c.rotate(e * (-0.12 - fly * 1.1 - flap * 0.8 - p.stretch * 0.9));
      oval(c, e * 0.6, 2.7 + fly * 0.8, 1.9 + fly * 0.4, 4.4 + fly * 1.2, e > 0 ? celShade(co.dark, 0.1) : co.dark);
      c.restore();
    };
    wing(1);
    for (const x of [-1.4, 1.6]) oval(c, x, 5.9 + fly * 0.6, 1.3, 0.7, "#f2933a");
    vol(c, 0, 0, 5, 6 + p.breath * 0.1, co.body);
    oval(c, 0.5, 2, 3.2, 3.4, co.belly);
    for (const [x, dy] of [
      [-0.8, 0.8],
      [1.6, 0.8],
      [0.4, 2.4],
      [-1, 3.6],
      [1.9, 3.6],
    ] as const)
      arc3(c, co.dark, 0.6, x - 0.6, dy, x, dy + 0.6, x + 0.6, dy);
    wing(-1);
    // The head turns a long way round, as owls do.
    c.translate(0.2, -3.2);
    c.rotate(p.look * 0.26 + p.sniff * 0.16);
    for (const e of SIDES) poly(c, co.dark, e * 4.5, 0, e * (4.4 - p.ear * 0.6), -5.2 + p.nap, e * 0.8, -2.2);
    for (const e of SIDES) {
      const x = 0.5 + p.look * 0.6 + e * 2;
      oval(c, x, 0, 2.3, 2.4, co.belly);
      if (p.shut < 0.72) oval(c, x, 0, 1.6, 1.7 * (1 - p.shut * 0.8), co.accent === "#33313d" ? "#5a5666" : co.accent);
      eye(c, x + 0.1, 0.1, 0.95, p.shut);
    }
    poly(c, "#f2933a", -0.3 + p.look * 0.6, 0.9, 1.4 + p.look * 0.6, 0.9, 0.55 + p.look * 0.6, 2.8);
    c.restore();
    setMount(0.2, y - 3.6, 4.4, p.look * 0.26, 0.2, y + 0.2, 4, 0);
    setBack(-2, y - 0.6, 3.6, -0.6);
    return setEyes(0.7 + p.look * 0.6, y - 3.2, 2);
  },
};

const phoenix: PetArt = {
  width: 5.4,
  lift: (p) => 1.6 + p.walk * 4,
  draw(c, p, co) {
    const hover = (1.4 + p.walk * 3.6 + (p.t ? Math.sin(p.t / 380) * 0.8 : 0)) * (1 - p.nap * 0.9);
    const y = -5.4 - hover;
    const flap = p.t ? Math.sin(p.t / (p.walk > 0.3 ? 74 : 210)) * (1 - p.nap) : 0;
    // Three tail plumes, licking like flame.
    for (const [k, len, fill] of [
      [-0.5, 9, co.dark],
      [0.5, 9.4, co.belly],
      [0, 11, co.body],
    ] as const) {
      const w = p.t ? Math.sin(p.t / 230 + k * 3) * 1.1 : 0;
      const ex = -3 - len + p.sit * 2.6;
      const ey = y + 3 + k * 5 + w + p.sit * 2;
      c.fillStyle = fill;
      c.beginPath();
      c.moveTo(-2, y - 0.8);
      c.quadraticCurveTo(-6, y - 1 + k * 3 + w * 0.4, ex, ey);
      c.quadraticCurveTo(-6, y + 2.6 + k * 2.4 + w * 0.4, -1.6, y + 2);
      c.fill();
      oval(c, ex + 1, ey - 0.2, 1.1, 0.9, co.accent);
    }
    for (const x of [-0.6, 1.6]) stroke(c, co.accent, 0.9, x, y + 2.8, x + 0.2, y + 4.6);
    vol(c, 0, y, 4.3, 3.7, co.body);
    oval(c, 1.1, y + 0.9, 2.6, 2.4, co.belly);
    c.save();
    c.translate(-0.6, y - 1.4);
    c.rotate(0.3 - flap * 0.75 - p.nap * 1.1 - p.sit * (1 - p.stretch) * 0.35);
    for (const [k, fill] of [
      [1, co.dark],
      [0.72, co.body],
      [0.42, co.accent],
    ] as const) {
      c.fillStyle = fill;
      c.beginPath();
      c.moveTo(1.4, 0.6);
      c.quadraticCurveTo(-1, -5 * k, -6.4 * k, -6.4 * k);
      c.quadraticCurveTo(-6 * k, -2.4 * k, -3.4 * k, 1.4);
      c.fill();
    }
    c.restore();
    const hx = 3 + p.look * 0.4;
    const hy = y - 4.6 + p.sniff * 2 + p.nap * 1.6 - p.look * 0.3;
    c.save();
    c.translate(hx, hy);
    c.rotate(p.sniff * 0.4 + p.nap * 0.3);
    // A crest of flame.
    for (const [x, h] of [
      [-1.4, 3.4],
      [-0.2, 4.6],
      [1, 3.6],
    ] as const) {
      const w = p.t ? Math.sin(p.t / 140 + x * 2) * 0.5 : 0;
      c.fillStyle = co.accent;
      c.beginPath();
      c.moveTo(x - 0.9, -2.2);
      c.quadraticCurveTo(x - 1 + w, -2.4 - h * 0.6, x - 0.8 + w - p.drag, -2.4 - h);
      c.quadraticCurveTo(x + 0.9 + w * 0.5, -2.4 - h * 0.5, x + 0.9, -2.2);
      c.fill();
    }
    vol(c, 0, 0, 3.4, 3.2, co.body);
    for (const e of SIDES) oval(c, 1.2 + e * 1.9, 1, 0.5, 0.36, "rgba(255,240,200,0.6)");
    for (const e of SIDES) eye(c, 1.2 + e * 1.15, -0.1, 0.66, p.shut);
    poly(c, co.accent, 1.8, 0.4, 4.6, 1.2 + p.yawn * 0.4, 1.8, 1.9);
    c.restore();
    // Embers drifting off it.
    if (p.t)
      for (let i = 0; i < 4; i++) {
        const k = (p.t / 1500 + i * 0.25) % 1;
        oval(
          c,
          -6 - k * 5 + Math.sin(k * 7 + i) * 1.2,
          y + 3 - k * 8,
          0.75 * Math.sin(k * Math.PI),
          0.75 * Math.sin(k * Math.PI),
          co.accent,
        );
      }
    setMount(hx, hy, 3.3, 0, hx - 1, hy + 2.8, 2.4, 0.4);
    setBack(-1, y - 2.4, 3.4, -0.3);
    return setEyes(hx + 1.2, hy - 0.1, 1.15);
  },
};

/** Cenderawasih, the bird of paradise: long golden plumes that open like a fan when it dances. */
const paradiseBird: PetArt = {
  width: 5.2,
  draw(c, p, co) {
    const hopping = Math.max(0, Math.sin(p.phase * 0.7)) * 2.6 * p.walk;
    // At rest it shows off now and then: the fan opens on the stretch and the look.
    const show = Math.min(1, p.stretch + Math.max(0, p.look) * 0.6) * (1 - p.nap);
    const y = -5.8 - hopping + p.sit * 0.8 + p.nap * 1.2;
    const sway = p.t ? Math.sin(p.t / 540) : 0;
    const shimmer = show * (p.t ? Math.sin(p.t / 46) * 0.05 : 0);
    // Two wire feathers with little discs.
    for (const e of SIDES) {
      const ex = -11 - p.drag * 2 + e * 0.8;
      const ey = y + 2.6 + e * 2.2 + sway * 1.2 - p.walk * 1.4;
      arc3(c, co.dark, 0.5, -3, y + 0.6, -8, y + 4 + e * 2 + sway, ex, ey);
      oval(c, ex, ey, 0.9, 0.9, co.accent);
    }
    // The plumes: soft, layered, spreading.
    for (let i = 0; i < 6; i++) {
      const k = i / 5 - 0.5;
      const a =
        Math.PI * (0.94 + show * 0.2) + k * (0.5 + show * 1.3) + sway * 0.05 * (i - 2) + shimmer * (i % 2 ? 1 : -1);
      const l = 9.6 - Math.abs(k) * 2.4 + show * 1.6;
      c.save();
      c.translate(-1.8, y + 0.2);
      c.rotate(a - p.drag * 0.12);
      oval(c, l * 0.55, 0, l * 0.55, 1.25, i % 2 ? co.belly : lighten(co.belly, 0.36));
      oval(c, l * 0.96, 0, 1.2, 0.7, "#fffbe8");
      c.restore();
    }
    birdFeet(c, p, 0.4, 1.3, "#e89a5a", 1.3);
    if (hopping > 0 || p.sit < 1)
      for (const x of [-0.6, 1.4]) stroke(c, "#e89a5a", 0.9, x, y + 2.4, x, Math.min(-0.8, y + 5));
    vol(c, 0, y, 4.1, 3.5, co.body);
    c.save();
    c.translate(-0.4, y - 0.8);
    c.rotate(0.3 + show * 0.5 + p.walk * Math.sin(p.phase * 1.4) * 0.3);
    oval(c, -2, 0.8, 3, 1.7, co.dark, 0.1);
    c.restore();
    const hx = 2.8 + p.look * 0.5 + Math.cos(p.phase * 1.4) * 0.4 * p.walk;
    const hy = y - 4.2 + p.sniff * 2.6 + p.nap * 1.8 - show * 0.6;
    c.save();
    c.translate(hx, hy);
    c.rotate(p.sniff * 0.5 - show * 0.2 + p.nap * 0.3);
    vol(c, 0, 0, 3.3, 3.1, "#ffd84e");
    // An emerald throat.
    c.save();
    c.beginPath();
    c.ellipse(0, 0, 3.3, 3.1, 0, 0, TAU);
    c.clip();
    oval(c, 1.4, 2.6, 3.2, 2.1, co.accent === "#ffd447" ? "#1f9a68" : co.accent);
    c.restore();
    for (const e of SIDES) eye(c, 1.1 + e * 1.1, -0.2, 0.64, p.shut);
    poly(c, "#9fc4d8", 1.9, 0.2, 5, 1.2 + p.yawn * 0.5, 1.9, 1.7);
    c.restore();
    setMount(hx, hy, 3.2, 0, hx - 1, hy + 2.6, 2.3, 0.4);
    setBack(-1, y - 2.2, 3.2, -0.25);
    return setEyes(hx + 1.1, hy - 0.2, 1.1);
  },
};

// ---------------------------------------------------------------------------------------------
// Everything else

const frog: PetArt = {
  width: 6.4,
  lift: (p) => Math.max(0, Math.sin(p.phase * 0.5)) * 5 * p.walk,
  draw(c, p, co) {
    // Real leaps: a crouch, a stretch into the air, a soft landing.
    const u = p.phase * 0.5;
    const air = Math.max(0, Math.sin(u)) * p.walk;
    const crouch = Math.max(0, -Math.sin(u)) * p.walk;
    const y = -4.4 - air * 5 + crouch * 0.9 + p.nap * 0.9;
    const tilt = -Math.cos(u) * 0.24 * p.walk * (air > 0 ? 1 : 0);
    const throat = (p.t ? Math.max(0, Math.sin(p.t / 300)) : 0) * (1 - p.walk);
    c.save();
    c.translate(0, y);
    c.rotate(tilt);
    // Hind legs: folded springs that kick out behind.
    const kick = air * 4.4;
    stroke(c, celShade(co.body, 0.24), 2.6, -2.8, 1, -5 - kick * 0.4, 1.4 + kick * 0.2, -4.4 - kick, 3.4 + air * 1.6);
    oval(c, -3.8 - kick, 3.8 + air * 1.6, 2.3, 0.85, co.dark, air * 0.6);
    vol(c, 0, 0, 5.8, 4 - crouch * 0.4, co.body);
    c.fillStyle = co.belly;
    c.beginPath();
    c.ellipse(1.2, 1.3, 4, 2.4 + throat * 0.5, 0, 0, TAU);
    c.fill();
    vol(c, -3, 1.1, 2.4 - kick * 0.1, 2.3, co.body);
    // Front feet, reaching to land.
    for (const [x, near] of [
      [3.6, false],
      [2.2, true],
    ] as const) {
      const f = near ? co.body : celShade(co.body, 0.24);
      stroke(c, f, 1.5, x - 0.6, 1.8, x + air * 1.8, 3.8 - air * 0.6);
      oval(c, x + 0.4 + air * 1.8, 4 - air * 0.6, 1.5, 0.62, near ? co.dark : celShade(co.dark, 0.2));
    }
    for (const e of SIDES) {
      const x = 1.3 + e * 2.4 + p.look * 0.4;
      const ey = -3.6 - p.look * 0.2 + p.nap * 0.4;
      vol(c, x, ey, 2, 2, co.body);
      if (p.shut < 0.72) oval(c, x + 0.2, ey - 0.1, 1.4, 1.5 * (1 - p.shut * 0.8), "#ffffff");
      eye(c, x + 0.3, ey, 0.9, p.shut);
    }
    for (const e of SIDES) oval(c, 1.4 + e * 3.6, -0.8, 0.8, 0.5, co.accent);
    if (p.yawn > 0.1) mouth(c, 1.6, -0.9, 1.1, p.yawn);
    else arc3(c, celShade(co.dark, 0.3), 0.7, -1, -1, 1.6, 0.7, 4.2, -1);
    c.restore();
    setMount(1, y - 2.6, 4, tilt, 1.4, y + 1.6, 4, 0);
    setBack(-3.8, y - 1.4, 3, tilt - 0.1);
    return setEyes(1.6, y - 3.5, 2.4);
  },
};

const slime: PetArt = {
  width: 6.8,
  lift: (p) => Math.max(0, Math.sin(p.phase * 0.55)) * 3.4 * p.walk,
  draw(c, p, co) {
    // A jelly dome: squash on landing, stretch in the air, a wobble that runs on after a stop.
    const u = p.phase * 0.55;
    const air = Math.max(0, Math.sin(u)) * p.walk;
    const land = Math.max(0, -Math.sin(u)) * p.walk;
    const wob = p.t ? Math.sin(p.t / 260) * 0.05 * (1 - p.walk) : 0;
    const flat = land * 0.2 + p.nap * 0.3 + p.sit * 0.06 - air * 0.16 + wob - p.stretch * 0.24;
    const w = 6.2 * (1 + flat * 0.7);
    const h = 8.6 * (1 - flat);
    const y = -air * 3.4;
    const lean = p.drag * -0.9;
    const dome = (dx: number, k: number) => {
      c.beginPath();
      c.moveTo(-w * k + dx, y);
      c.bezierCurveTo(-w * 1.16 * k + dx, y - h * 0.62 * k, -w * 0.7 * k + lean + dx, y - h * k, lean + dx, y - h * k);
      c.bezierCurveTo(w * 0.7 * k + lean + dx, y - h * k, w * 1.16 * k + dx, y - h * 0.62 * k, w * k + dx, y);
      c.quadraticCurveTo(dx, y + 1.1 * k, -w * k + dx, y);
      c.closePath();
    };
    c.fillStyle = celShade(co.body, 0.26);
    dome(0, 1);
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = co.body;
    dome(-0.9, 0.96);
    c.fill();
    // Two bubbles rising through it.
    for (let i = 0; i < 2; i++) {
      const k = p.t ? (p.t / 2600 + i * 0.5) % 1 : 0.3 + i * 0.4;
      oval(c, -2.6 + i * 1.8 + Math.sin(k * 6) * 0.4, y - 0.6 - k * h * 0.8, 0.8 - i * 0.2, 0.8 - i * 0.2, co.belly);
    }
    c.restore();
    oval(c, -w * 0.44 + lean * 0.6, y - h * 0.72, 1.4, 0.8, co.belly, -0.6);
    const ey = y - h * 0.46 - p.look * 0.4;
    const ex = 1.2 + p.look * 0.4;
    for (const e of SIDES) oval(c, ex + e * 3.1, ey + 1.3, 0.7, 0.45, "rgba(255,110,130,0.45)");
    for (const e of SIDES) eye(c, ex + e * 1.8, ey, 0.92, p.shut, co.accent);
    mouth(c, ex, ey + 1.3, 0.8, p.yawn, co.accent);
    setMount(lean * 0.8, y - h * 0.56, h * 0.46, 0, 0.4, y - h * 0.2, w * 0.86, 0);
    setBack(-w * 0.4, y - h * 0.6, 3.4, -0.4);
    return setEyes(ex, ey, 1.8);
  },
};

const ghost: PetArt = {
  width: 4.6,
  lift: () => 3,
  draw(c, p, co) {
    const float = 2.8 + (p.t ? Math.sin(p.t / 520) * 1.1 : 0) - p.nap * 1.6;
    const y = -float;
    const h = 12.6 * (1 - p.nap * 0.2 + p.stretch * 0.1);
    const drag = p.drag * 2.6;
    const sheet = (dx: number, dy: number) => {
      c.beginPath();
      c.moveTo(-5 + dx - drag, y - 1 + dy);
      c.quadraticCurveTo(-6.2 + dx, y - h + dy, 0.4 + dx, y - h + dy);
      c.quadraticCurveTo(6.6 + dx, y - h + dy, 5.6 + dx - drag * 0.6, y - 1 + dy);
      for (let i = 0; i < 4; i++) {
        const k = (i + 1) / 4;
        const x = lerp(5.6 - drag * 0.6, -5 - drag, k);
        const px = lerp(5.6 - drag * 0.6, -5 - drag, k - 0.125);
        const w = p.t ? Math.sin(p.t / 210 + i * 1.3) * 0.7 : 0;
        c.quadraticCurveTo(px + dx, y + dy + (i % 2 ? -2.4 : 1.7) + w, x + dx, y - 1 + dy);
      }
      c.closePath();
    };
    c.fillStyle = co.dark;
    sheet(0, 0);
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = co.body;
    sheet(-1.3, -0.9);
    c.fill();
    c.restore();
    // Little arms, up for a boo when it stretches.
    const up = p.stretch * 3.4 + p.look * 0.8;
    vol(c, 5.4 - drag * 0.3, y - 5.6 - up, 1.6, 1.2, co.body, -0.5);
    vol(c, -4.8 - drag * 0.3, y - 5.2 - up, 1.6, 1.2, co.body, 0.5);
    const ex = 1.7 + p.look * 0.5;
    const ey = y - h * 0.62 - p.look * 0.3;
    for (const e of SIDES) oval(c, ex + e * 2.8, ey + 1.7, 0.9, 0.55, co.accent);
    for (const e of SIDES) eye(c, ex + e * 1.6, ey, 1, p.shut);
    oval(c, ex, ey + 2.4, 0.7 + p.stretch * 0.5, 0.8 + p.stretch * 0.8 + p.yawn * 0.6, INK);
    setMount(0.4, y - h * 0.66, 4.6, 0, 0.6, y - h * 0.34, 4.8, 0);
    setBack(-3, y - h * 0.5, 3.6, -0.5);
    return setEyes(ex, ey, 1.6);
  },
};

const jellyfish: PetArt = {
  width: 4.2,
  lift: () => 5,
  draw(c, p, co) {
    // It swims: a squeeze lifts it, then it drifts down with its arms trailing.
    const beat = p.t / (p.walk > 0.3 ? 210 : 420);
    const squeeze = p.t ? Math.max(0, Math.sin(beat)) : 0;
    const late = p.t ? Math.sin(beat - 1) : 0;
    const y = -(6.4 + (p.t ? Math.sin(beat - 0.7) * 1.3 : 0) - p.nap * 0.6);
    const w = 5.4 - squeeze * 0.9;
    const h = 5.8 + squeeze * 0.8;
    c.save();
    c.translate(0, y);
    c.rotate(p.drag * 0.2);
    for (let i = 0; i < 5; i++) {
      const x = -3.2 + i * 1.6;
      const s = p.t ? Math.sin(p.t / 330 + i * 1.1) * 1.1 : 0;
      const l = 5.6 + (i % 2) * 1.6 - late * 0.8;
      c.strokeStyle = i % 2 ? co.accent : co.dark;
      c.lineWidth = i % 2 ? 1.5 : 1;
      c.beginPath();
      c.moveTo(x, -0.4);
      c.bezierCurveTo(x + s - p.drag * 1.2, l * 0.35, x - s - p.drag * 2.4, l * 0.7, x + s * 0.5 - p.drag * 3.6, l);
      c.stroke();
    }
    const bell = (dx: number, dy: number, k: number) => {
      c.beginPath();
      c.ellipse(dx, dy - 0.6, w * k, h * k, 0, Math.PI, 0);
      for (let i = 0; i < 4; i++) {
        const x = dx + w * k * (1 - (i + 1) / 2);
        c.quadraticCurveTo(x + w * k * 0.25, dy + 1.5, x, dy - 0.6);
      }
      c.closePath();
    };
    c.fillStyle = co.dark;
    bell(0, 0, 1);
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = co.body;
    bell(-1, -0.8, 0.98);
    c.fill();
    for (const x of [-2.6, 1.2]) oval(c, x, -4.6, 1, 0.7, co.belly, -0.3);
    c.restore();
    for (const e of SIDES) oval(c, 1 + e * 2.6, -1, 0.65, 0.42, "rgba(255,110,150,0.45)");
    for (const e of SIDES) eye(c, 1 + e * 1.6, -2.2, 0.82, p.shut);
    mouth(c, 1, -1, 0.7, p.yawn);
    c.restore();
    setMount(0, y - 2.6, 4, 0, 0, y + 0.2, 4.6, 0);
    setBack(-2.4, y - 3, 3.4, -0.5);
    return setEyes(1, y - 2.2, 1.6);
  },
};

const bot: PetArt = {
  width: 5.6,
  lift: (p) => 1 + p.walk,
  draw(c, p, co) {
    const hover = (p.t ? Math.sin(p.t / 380) * 0.6 + 1.3 : 1.2) * (1 - p.sit * 0.45) * (1 - p.nap) + p.walk * 0.6;
    const y = -5.6 - hover + p.nap * 0.4;
    // A cushion of light instead of legs.
    if (p.nap < 0.9) {
      const k = p.t ? 0.8 + 0.2 * Math.sin(p.t / 90) : 1;
      oval(c, 0, -0.7 - hover * 0.3, 3.4 * k, 0.9, `rgba(90,200,255,${0.4 * (1 - p.nap)})`);
    }
    c.save();
    c.translate(0, y);
    c.rotate(p.walk * 0.12 + p.look * -0.1 + p.bounce * 0.04);
    // The aerial whips on a stop; its lamp breathes.
    const whip = p.drag * -2 + (p.t ? Math.sin(p.t / 640) * 0.4 : 0);
    arc3(c, co.dark, 0.9, -0.4, -4.6, -0.4, -6.8, 0.2 + whip, -8.4);
    const lit = p.nap > 0.5 ? 0.3 : p.t ? 0.6 + 0.4 * Math.sin(p.t / 300) : 1;
    oval(c, 0.2 + whip, -8.8, 1.3, 1.3, lit > 0.6 ? "#ff6a5a" : "#a8443a");
    // Arms on ball joints: a wave when it stretches.
    const wave = p.stretch * (1.8 + Math.sin(p.t / 90) * 0.35);
    for (const e of SIDES) {
      c.save();
      c.translate(e * 5, 0.8);
      c.rotate(e * -(0.24 + p.walk * 0.4 + (e > 0 ? wave : 0)));
      stroke(c, co.dark, 1.5, 0, 0, e * 0.5, 3);
      oval(c, e * 0.6, 3.5, 1.2, 1.1, e > 0 ? celShade(co.body, 0.2) : co.body);
      c.restore();
    }
    const shell = (dx: number, dy: number, k: number, fill: string) => {
      c.fillStyle = fill;
      c.beginPath();
      c.roundRect(-5.4 * k + dx, -4.6 * k + dy, 10.8 * k, 9.4 * k, 4 * k);
      c.fill();
    };
    shell(0, 0, 1, celShade(co.body, 0.28));
    shell(-0.4, -0.5, 0.94, co.body);
    c.fillStyle = "#1c2230";
    c.beginPath();
    c.roundRect(-3.4, -3.2, 8, 5.4, 2.2);
    c.fill();
    // A face of light: eyes that blink, sweep, and dim to dashes asleep.
    const ex = 0.6 + p.look * 1;
    for (const e of SIDES) {
      const s = 1 - Math.min(0.86, p.shut);
      c.fillStyle = co.accent;
      c.beginPath();
      c.roundRect(ex + e * 1.9 - 0.8, -0.8 - 1.2 * s, 1.6, 2.4 * s, 0.7 * s);
      c.fill();
    }
    if (p.nap < 0.5) arc3(c, co.accent, 0.6, ex - 0.8, 0.9, ex, 1.5 + p.yawn, ex + 0.8, 0.9);
    for (const x of [-2.6, -1.2]) oval(c, x, 3.4, 0.5, 0.5, x < -2 ? "#ffc93c" : co.dark);
    c.restore();
    setMount(0, y - 0.6, 4.6, 0, 0.2, y + 4, 4.2, 0);
    setBack(-3, y - 1.6, 3.6, -0.4);
    return setEyes(ex, y - 0.8, 1.9);
  },
};

const snail: PetArt = {
  width: 7.4,
  draw(c, p, co) {
    // The foot creeps in waves; the shell sways after it.
    const wave = Math.sin(p.phase * 0.5) * p.walk;
    const long = 1 + wave * 0.09;
    const tuck = p.nap;
    c.fillStyle = celShade(co.body, 0.2);
    c.beginPath();
    c.moveTo(-7.4 * long, 0);
    c.quadraticCurveTo(-7 * long, -2.6, -2, -3);
    c.lineTo(3.6, -3.2);
    c.quadraticCurveTo(5.4, -3.6, 5.6 * long, -6.4);
    c.quadraticCurveTo(9.4 * long, -5.4, 8.4 * long, -0.8);
    c.quadraticCurveTo(8 * long, 0, 6.6 * long, 0);
    c.closePath();
    c.fill();
    c.save();
    c.clip();
    oval(c, 0, -2.6, 9.6, 2.4, co.body);
    oval(c, 6.4, -4.4, 2.6, 3.6, co.body);
    c.restore();
    const hx = lerp(6.6 * long + p.look * 0.4, 4.6, tuck);
    const hy = lerp(-5.4 + p.sniff * 1.6, -2.4, tuck);
    // Stalks: each eye wanders on its own, drawn in when it sleeps.
    const stalk = (e: -1 | 1) => {
      const w = p.t ? Math.sin(p.t / 700 + e * 1.4) * 0.5 : 0;
      const l = (4.4 + p.look * 0.6) * (1 - tuck * 0.8);
      const x = hx + e * 1.2 + w - p.drag * 1.4;
      const y = hy - 1 - l;
      arc3(c, e < 0 ? co.body : celShade(co.body, 0.2), 1.4, hx + e * 0.8, hy, hx + e * 1.1, hy - l * 0.6, x, y);
      oval(c, x, y, 1.3, 1.3, "#ffffff");
      eye(c, x + 0.25, y + 0.05, 0.8, p.shut);
      return x;
    };
    vol(c, hx, hy, 2.9, 2.6, co.body);
    stalk(1);
    stalk(-1);
    for (const e of SIDES) oval(c, hx + 0.7 + e * 1.4, hy + 0.7, 0.6, 0.38, "rgba(255,110,130,0.45)");
    mouth(c, hx + 0.8, hy + 0.9, 0.6, p.yawn);
    // The shell, its spiral one fat band.
    c.save();
    c.translate(-1.6, -7 - Math.abs(wave) * 0.3);
    c.rotate(-0.12 - wave * 0.05 + p.drag * -0.06);
    vol(c, 0, 0, 5.9, 5.6, co.dark);
    c.strokeStyle = co.accent;
    c.lineWidth = 1.5;
    c.beginPath();
    for (let i = 0; i <= 26; i++) {
      const a = i * 0.42 + 0.4;
      const r = 0.5 + i * 0.155;
      c.lineTo(Math.cos(a) * r - 0.2, Math.sin(a) * r - 0.2);
    }
    c.stroke();
    c.restore();
    setMount(-1.4, -9.6, 3.6, -0.1, hx - 0.2, hy + 1.8, 2.2, 0);
    setBack(-2.4, -10.6, 4, -0.2);
    return setEyes(hx, hy - 1 - 4.4 * (1 - tuck * 0.8), 1.2);
  },
};

const bee: PetArt = {
  width: 4.4,
  lift: (p) => 6 * (1 - p.nap),
  draw(c, p, co) {
    // It hovers in a lazy figure of eight, lands to sleep.
    const t = p.t / 1000;
    const air = 1 - p.nap;
    const y = -3.6 - (4.6 + (p.t ? Math.sin(t * 3.4) * 1 : 0) + p.walk * 1.4) * air;
    const x = p.t ? Math.sin(t * 1.7) * 1.5 * air * (1 - p.walk) : 0;
    c.save();
    c.translate(x, y);
    c.rotate(p.walk * 0.18 + (p.t ? Math.sin(t * 1.7 + 1) * 0.06 : 0) - p.look * 0.12);
    // Wings a blur of two beats; folded on the ground.
    const buzz = p.t ? Math.sin(p.t / 17) : 0.4;
    const wing = (dx: number, k: number, fill: string) => {
      c.save();
      c.translate(dx, -3);
      c.rotate(-0.55 - buzz * 0.42 * air + p.nap * -0.7);
      oval(c, -1.2, -3.6 * k, 2.1 * k, 4 * k, fill, -0.12);
      c.restore();
    };
    wing(0.8, 0.9, "rgba(205,228,245,0.75)");
    // The sting, the fat striped body, clipped bands.
    poly(c, co.dark, -5.6, -0.6, -7.6, 0.2 + p.bounce * 0.2, -5.4, 1.2);
    c.fillStyle = celShade(co.body, 0.26);
    c.beginPath();
    c.ellipse(-0.4, 0, 5.7, 4.1 + p.breath * 0.06, 0, 0, TAU);
    c.fill();
    c.save();
    c.clip();
    oval(c, -0.8, -0.6, 5.4, 3.8, co.body);
    for (const bx of [-4.4, -1.4]) {
      c.fillStyle = co.dark;
      c.beginPath();
      c.ellipse(bx, 0, 1.05, 4.6, 0.06, 0, TAU);
      c.fill();
    }
    c.restore();
    wing(-0.4, 1, "rgba(236,246,255,0.92)");
    // Fluffy collar, face, springy feelers.
    for (const dy of [-2.2, 0, 2.2]) oval(c, 1.2, dy, 1.1, 1.3, co.belly);
    vol(c, 3.4, -0.4, 3.4, 3.3, co.body);
    for (const e of SIDES) {
      const b = p.bounce * 0.5 + (p.t ? Math.sin(t * 5 + e) * 0.2 : 0);
      arc3(c, co.dark, 0.7, 3.4 + e * 1, -3.2, 3.6 + e * 1.4, -5.2, 4.2 + e * 1.8 - p.drag, -6 + b);
      oval(c, 4.2 + e * 1.8 - p.drag, -6 + b, 0.8, 0.8, co.dark);
    }
    for (const e of SIDES) oval(c, 4.2 + e * 2, 0.8, 0.6, 0.4, "rgba(255,110,110,0.5)");
    for (const e of SIDES) eye(c, 4.2 + e * 1.25, -0.6, 0.78, p.shut);
    mouth(c, 4.2, 0.7, 0.6, p.yawn);
    for (const lx of [-2, 0.2, 2]) stroke(c, co.dark, 0.8, lx, 3.6, lx - 0.5 - p.drag * 0.8, 4.8);
    c.restore();
    setMount(x + 3.4, y - 0.4, 3.3, 0, x + 1.4, y + 0.4, 3.2, 1.4);
    setBack(x - 1.6, y - 2.6, 3.6, 0);
    return setEyes(x + 4.2, y - 0.6, 1.25);
  },
};

const forklift: PetArt = {
  width: 8,
  draw(c, p, co) {
    // A warehouse truck the size of a cat: wheels that roll, a mast that lifts, a face in the cab.
    const roll = p.phase * 0.9;
    const shake = p.walk * (p.t ? Math.sin(p.t / 28) * 0.18 : 0) - p.bounce * 0.25;
    const idle = p.t && p.nap < 0.5 ? Math.sin(p.t / 60) * 0.06 : 0;
    // The forks: up while it stretches or shows its crate, low on the move.
    const raise = Math.min(1, p.stretch + Math.max(0, p.look) * 0.7) * 6 + p.walk * 0.8;
    c.save();
    c.translate(0, shake + idle);
    // Mast, carriage, forks and the crate.
    for (const x of [5.4, 6.9]) stroke(c, co.dark, 1.2, x, -1.6, x, -13.6);
    stroke(c, co.dark, 1, 5.4, -13.4, 6.9, -13.4);
    const fy = -1.7 - raise;
    stroke(c, "#6a7384", 1.4, 7.6, fy - 3.6, 7.6, fy);
    stroke(c, "#6a7384", 1.2, 7.4, fy, 12.6, fy);
    c.fillStyle = celShade("#d9a05e", 0.28);
    c.fillRect(8.4, fy - 4.6, 4.4, 4);
    c.fillStyle = "#d9a05e";
    c.fillRect(8.4, fy - 4.6, 3.6, 3.3);
    c.fillStyle = "#f2dcb4";
    c.fillRect(9.8, fy - 4.6, 0.9, 3.3);
    // Counterweight and body.
    const hood = (dx: number, dy: number, fill: string) => {
      c.fillStyle = fill;
      c.beginPath();
      c.roundRect(-7 + dx, -7.6 + dy, 12.2, 6, [3, 1.6, 1.4, 1.8]);
      c.fill();
    };
    hood(0, 0, celShade(co.body, 0.3));
    hood(-0.4, -0.5, co.body);
    c.fillStyle = co.dark;
    c.beginPath();
    c.roundRect(-7, -3.2, 12.2, 1.6, 0.6);
    c.fill();
    // The overhead guard and a lamp on it.
    stroke(c, co.dark, 1.1, -4.6, -7.6, -3.6, -14, 3.4, -14, 4.4, -7.8);
    const blink = p.nap > 0.5 ? 0 : p.t ? (Math.sin(p.t / 190) > 0 ? 1 : 0) : 1;
    oval(c, -0.4, -15, 1.2, 0.9, blink ? "#ffb02e" : "#a8651c");
    if (blink) oval(c, -0.4, -15, 2.2, 1.7, "rgba(255,176,46,0.25)");
    // The driver is the truck: a round screen face in the cab.
    const hy = -10.2 - p.look * 0.2 + p.nap * 0.7;
    vol(c, 0, hy, 3.9, 3.3, "#eef2f7");
    oval(c, 0.5, hy + 0.1, 3, 2.3, "#1c2230");
    const ex = 0.7 + p.look * 0.6;
    for (const e of SIDES) {
      const s = 1 - Math.min(0.86, p.shut);
      c.fillStyle = "#7df0c0";
      c.beginPath();
      c.roundRect(ex + e * 1.2 - 0.55, hy - 0.2 - 0.9 * s, 1.1, 1.8 * s, 0.5 * s);
      c.fill();
    }
    arc3(c, "#7df0c0", 0.5, ex - 0.6, hy + 1.1, ex, hy + 1.6, ex + 0.6, hy + 1.1);
    c.restore();
    // Wheels, turning with the ground.
    for (const [x, r] of [
      [-4.2, 2.3],
      [3.2, 2.7],
    ] as const) {
      oval(c, x, -r, r, r, "#23262f");
      oval(c, x, -r, r * 0.52, r * 0.52, co.accent);
      for (let i = 0; i < 3; i++) {
        const a = roll + (i * TAU) / 3;
        stroke(c, "#23262f", 0.6, x, -r, x + Math.cos(a) * r * 0.5, -r + Math.sin(a) * r * 0.5);
      }
    }
    setMount(0, -10.8, 3.8, 0, 0.2, -7.4, 3.4, 0);
    setBack(-5, -9.4, 3.2, 0);
    return setEyes(ex, hy - 0.2, 1.2);
  },
};

export const PETS: Record<Species, PetArt> = {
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
};
