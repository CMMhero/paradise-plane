import type { LobbyAvatar, LobbyEmote, LobbyFaceMask, LobbyFacing } from "@plaza/contracts";
import { alpha, celShade, lighten, lum, shade } from "./figure-kit";
import type { Motion } from "./figure-worn";
import { drawParadiseMark } from "./paradise-mark";
import { smoothstep } from "./procedural";

/**
 * Face masks (v2.47), a slot of their own between the face and the glasses. Everything is in head radii about
 * the head's centre (y down): `u` runs across the mask (0 its middle seam), `v` down it.
 *
 * Head on, u is x. Side on, the seam moves to the way they look and the far half is foreshortened (`Cut.x`), so one
 * outline and one pattern serve every side. From behind only the loops or straps show.
 *
 * The cloth is one sprite, moved as a whole over the still head (`maskMove`): the jaw stretches it while they talk
 * or laugh, and eating or drinking pulls it under the chin. The loops belong to the head's sprite, under the hair;
 * they follow the pull in `HOLD_STEPS` small steps, their ends tucked under the cloth. Lights and glints (`liveMask`) go over the cloth, never clipped:
 * they are cut to the outline by its own table.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;

export type WornMask = { id: Exclude<LobbyFaceMask, "none">; colour: string | null };

/** The surgical mask everyone could wear as an extra before 2.47: still what `extra: "mask"` means. */
const OLD_MASK: WornMask = { id: "surgical", colour: null };
const worn = new WeakMap<LobbyAvatar, WornMask | null>();

/** The mask they wear, from the slot or else from the old extra. Kept per look, so a frame makes nothing. */
export function maskOf(a: LobbyAvatar): WornMask | null {
  let mask = worn.get(a);
  if (mask === undefined) {
    mask =
      a.face_mask !== "none" ? { id: a.face_mask, colour: a.face_mask_color } : a.extra === "mask" ? OLD_MASK : null;
    worn.set(a, mask);
  }
  return mask;
}

/** A look with the old extra moved to the mask slot, for editing: the extra is free again and None takes the mask off. */
export const maskInSlot = (a: LobbyAvatar): LobbyAvatar =>
  a.extra === "mask"
    ? { ...a, extra: "none", ...(a.face_mask === "none" ? { face_mask: OLD_MASK.id, face_mask_color: null } : {}) }
    : a;

// ---------------------------------------------------------------------------------------------
// The cut

/** A mask outline from the nose to the chin down the right half: a start height, then quadratic `cu, cv, u, v`. */
type Outline = { from: number; half: readonly number[]; /** The loops' corners. */ top: Corner; low: Corner };
type Corner = readonly [u: number, v: number];

/** Pleated paper: square corners, a level hem. */
const PAPER: Outline = {
  from: 0.1,
  half: [0.13, 0.1, 0.24, 0.17, 0.44, 0.27, 0.7, 0.27, 0.75, 0.5, 0.67, 0.72, 0.42, 0.97, 0, 0.97],
  top: [0.68, 0.32],
  low: [0.64, 0.7],
};
/** Sewn cloth: a dip under each eye, round over the chin. */
const SEWN: Outline = {
  from: 0.07,
  half: [0.13, 0.08, 0.24, 0.18, 0.42, 0.31, 0.73, 0.22, 0.8, 0.52, 0.6, 0.78, 0.34, 1.03, 0, 1.03],
  top: [0.71, 0.28],
  low: [0.66, 0.66],
};
/** The boat fold: three panels meeting in a point at each cheek. */
const BOAT: Outline = {
  from: 0.05,
  half: [0.16, 0.05, 0.3, 0.15, 0.52, 0.27, 0.76, 0.4, 0.8, 0.46, 0.76, 0.53, 0.52, 1.0, 0, 1.02],
  top: [0.74, 0.42],
  low: [0.72, 0.56],
};
/** The duckbill: a wide flat pouch with a level lip. */
const BILL: Outline = {
  from: 0.08,
  half: [
    0.13, 0.08, 0.24, 0.17, 0.46, 0.3, 0.72, 0.3, 0.78, 0.5, 0.7, 0.62, 0.62, 0.95, 0.44, 0.96, 0.22, 0.98, 0, 0.98,
  ],
  top: [0.7, 0.36],
  low: [0.68, 0.6],
};

/** The top and the bottom edge of an outline at evenly spaced u from 0 to its widest, for cutting live light to it. */
type Edges = { wide: number; top: Float64Array; low: Float64Array };
const EDGE_N = 16;
const edges = new Map<Outline, Edges>();
function edgesOf(o: Outline): Edges {
  const known = edges.get(o);
  if (known) return known;
  const pts: number[] = [];
  let [x0, y0] = [0, o.from];
  for (let i = 0; i < o.half.length; i += 4) {
    const [cx, cy, x1, y1] = o.half.slice(i, i + 4) as [number, number, number, number];
    for (let k = 0; k < 24; k++) {
      const t = k / 24;
      const n = 1 - t;
      pts.push(n * n * x0 + 2 * n * t * cx + t * t * x1, n * n * y0 + 2 * n * t * cy + t * t * y1);
    }
    [x0, y0] = [x1, y1];
  }
  pts.push(x0, y0);
  let widest = 0;
  for (let i = 0; i < pts.length; i += 2) if (pts[i]! > pts[widest]!) widest = i;
  const wide = pts[widest]!;
  const top = new Float64Array(EDGE_N + 1);
  const low = new Float64Array(EDGE_N + 1);
  for (let k = 0; k <= EDGE_N; k++) {
    const u = (k / EDGE_N) * wide;
    let i = 0;
    while (i < widest && pts[i]! < u) i += 2;
    let j = pts.length - 2;
    while (j > widest && pts[j]! < u) j -= 2;
    top[k] = pts[i + 1]!;
    low[k] = pts[j + 1]!;
  }
  const made = { wide, top, low };
  edges.set(o, made);
  return made;
}
const edgeAt = (table: Float64Array, wide: number, u: number): number => {
  const k = Math.min(EDGE_N, (Math.abs(u) / wide) * EDGE_N);
  const i = Math.min(EDGE_N - 1, Math.floor(k));
  return table[i]! + (table[i + 1]! - table[i]!) * (k - i);
};

/** Where the seam goes and how wide the near and the far half look, side on. */
const SEAM = 0.27;
const NEAR = 0.98;
const FAR = 0.8;

/** A mask being painted: the context, and u, v on the canvas. */
class Cut {
  c!: Ctx;
  r = 1;
  /** -1 or 1 looking left or right, 0 head on. */
  side = 0;
  o: Outline = PAPER;
  set(c: Ctx, r: number, facing: LobbyFacing, o: Outline): this {
    this.c = c;
    this.r = r;
    this.side = facing === "left" ? -1 : facing === "right" ? 1 : 0;
    this.o = o;
    return this;
  }
  x(u: number): number {
    if (this.side === 0) return u * this.r;
    return (this.side * SEAM + u * (u * this.side > 0 ? FAR : NEAR)) * this.r;
  }
  y(v: number): number {
    return v * this.r;
  }
  path() {
    const { c, o } = this;
    c.beginPath();
    c.moveTo(this.x(0), this.y(o.from));
    const h = o.half;
    for (let i = 0; i < h.length; i += 4)
      c.quadraticCurveTo(this.x(h[i]!), this.y(h[i + 1]!), this.x(h[i + 2]!), this.y(h[i + 3]!));
    // Back up the other half.
    for (let i = h.length - 4; i >= 0; i -= 4) {
      const u = i === 0 ? 0 : h[i - 2]!;
      const v = i === 0 ? o.from : h[i - 1]!;
      c.quadraticCurveTo(this.x(-h[i]!), this.y(h[i + 1]!), this.x(-u), this.y(v));
    }
    c.closePath();
  }
  dot(u: number, v: number, r: number, fill: string) {
    const { c } = this;
    c.fillStyle = fill;
    c.beginPath();
    c.arc(this.x(u), this.y(v), r * this.r, 0, TAU);
    c.fill();
  }
  /** A smooth line through points `u, v` (quadratics through the midpoints). */
  line(colour: string, width: number, pts: readonly number[], cap: CanvasLineCap = "round") {
    const { c } = this;
    c.strokeStyle = colour;
    c.lineWidth = width * this.r;
    c.lineCap = cap;
    c.beginPath();
    c.moveTo(this.x(pts[0]!), this.y(pts[1]!));
    const last = pts.length - 2;
    for (let i = 2; i < last; i += 2) {
      const end = i === last - 2;
      const [u, v] = end
        ? [pts[last]!, pts[last + 1]!]
        : [(pts[i]! + pts[i + 2]!) / 2, (pts[i + 1]! + pts[i + 3]!) / 2];
      c.quadraticCurveTo(this.x(pts[i]!), this.y(pts[i + 1]!), this.x(u), this.y(v));
    }
    if (last === 2) c.lineTo(this.x(pts[2]!), this.y(pts[3]!));
    c.stroke();
    c.lineCap = "butt";
  }
  /** A filled shape through straight `u, v` points. */
  poly(fill: string, ...pts: number[]) {
    const { c } = this;
    c.fillStyle = fill;
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) c.lineTo(this.x(pts[i]!), this.y(pts[i + 1]!));
    c.closePath();
    c.fill();
  }
}
const cut = new Cut();

// ---------------------------------------------------------------------------------------------
// The styles

type Style = {
  cut: Outline;
  /** Its own colour; a picked colour takes its place. */
  own: string;
  /** Loops go to the ears; one or two straps run round the back of the head. */
  hold: "loops" | "strap" | "straps";
  /** The loops' or straps' colour; the cloth's own when missing. */
  cord?: string;
  /** Prints and seams, cut to the outline. */
  print?: (m: Cut, base: string) => void;
  /** Over the outline: studs, a scalloped edge, a valve. */
  trim?: (m: Cut, base: string) => void;
  /** No folds of its own (a hard or a printed face would only get dirty lines). */
  flat?: boolean;
  /** Lights and glints that move, over the cloth's sprite. `jaw` 0..1 is how open the mouth is under it. */
  live?: (m: Cut, motion: Motion, jaw: number) => void;
};

/** A shade that shows on a light and on a dark cloth. */
const mark = (hex: string, k = 0.2) => (lum(hex) < 0.22 ? lighten(hex, k * 0.8) : celShade(hex, k * 1.5));
const CREAM = "#f6f1e6";
const INK = "#1c1b22";
/** The second colour of a print: cream, or a deeper shade of a cloth too pale for it. */
const second = (hex: string) => (lum(hex) > 0.72 ? shade(hex, -0.32) : CREAM);

/** Pleats: each fold is a shade line with a lit lip under it, bowed over the face. */
function pleats(m: Cut, base: string) {
  const lip = lighten(base, lum(base) < 0.25 ? 0.16 : 0.34);
  for (const v of [0.38, 0.55, 0.72]) {
    const w = v > 0.7 ? 0.56 : 0.7;
    m.line(lip, 0.055, [-w, v + 0.075, 0, v + 0.055, w, v + 0.075]);
    m.line(mark(base, 0.26), 0.055, [-w, v + 0.02, 0, v, w, v + 0.02]);
  }
}
const seam = (m: Cut, base: string) => m.line(mark(base, 0.22), 0.05, [0, m.o.from, 0, 0.5, 0, 1.03]);

const threadOf = (hex: string) => (lum(hex) > 0.72 ? shade(hex, -0.26) : lighten(hex, 0.66));

/** A four-petal kawung at `u, v`. */
function kawung(m: Cut, u: number, v: number, s: number, fill: string, heart: string) {
  const { c, r } = m;
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(
      m.x(u) + Math.cos(a) * s * r * 0.6,
      m.y(v) + Math.sin(a) * s * r * 0.6,
      s * r * 0.54,
      s * r * 0.3,
      a,
      0,
      TAU,
    );
    c.fill();
  }
  m.dot(u, v, s * 0.2, heart);
}
function flower(m: Cut, u: number, v: number, s: number, fill: string, heart: string) {
  for (let i = 0; i < 5; i++) {
    const a = (i * TAU) / 5 - Math.PI / 2;
    const { c, r } = m;
    c.fillStyle = fill;
    c.beginPath();
    c.arc(m.x(u) + Math.cos(a) * s * r * 0.62, m.y(v) + Math.sin(a) * s * r * 0.62, s * r * 0.48, 0, TAU);
    c.fill();
  }
  m.dot(u, v, s * 0.36, heart);
}

/** The hues of the holographic foil, one after another round the loop. */
const FOIL = [
  "#ff9fd6",
  "#ffb6bb",
  "#ffd59a",
  "#e2ea9f",
  "#a7f0bd",
  "#98e6e0",
  "#8fd4ff",
  "#a7bcff",
  "#c6a8ff",
  "#e4a3ee",
] as const;

/** How far a band of light leans over its height. */
const SLANT = 0.55;
/** One end of a slanted line on the outline's edge: `u` where it crosses, its height from the edge table. */
function crossing(m: Cut, table: Float64Array, wide: number, at: number, inset: number) {
  let u = at;
  let v = 0.5;
  for (let i = 0; i < 4; i++) {
    v = edgeAt(table, wide, u);
    u = Math.max(-wide, Math.min(wide, at - (v - 0.55) * SLANT));
  }
  m.c.lineTo(m.x(u), m.y(v + inset));
}
/** A slanted band of light from `u0` to `u1`, cut to the outline: no clip, so it costs one small fill. */
function sheet(m: Cut, u0: number, u1: number, fill: string) {
  const { wide, top, low } = edgesOf(m.o);
  const { c } = m;
  c.fillStyle = fill;
  c.beginPath();
  for (let i = 0; i <= 6; i++) crossing(m, top, wide, u0 + ((u1 - u0) * i) / 6, 0.01);
  for (let i = 6; i >= 0; i--) crossing(m, low, wide, u0 + ((u1 - u0) * i) / 6, -0.01);
  c.closePath();
  c.fill();
}

/** A four-point glint. */
function glint(m: Cut, u: number, v: number, s: number, fill: string) {
  if (s < 0.01) return;
  const { c } = m;
  const x = m.x(u);
  const y = m.y(v);
  const o = s * m.r;
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(x, y - o);
  c.quadraticCurveTo(x, y, x + o * 0.8, y);
  c.quadraticCurveTo(x, y, x, y + o);
  c.quadraticCurveTo(x, y, x - o * 0.8, y);
  c.quadraticCurveTo(x, y, x, y - o);
  c.fill();
}

const BARS = 7;
const LED = ["#2fe3a0", "#ffd447", "#ff5d8f"] as const;

const BREATH = [
  [1, "#ef5a2a"],
  [0.72, "#ffab3a"],
  [0.4, "#fff0a8"],
] as const;
const STYLES: Record<WornMask["id"], Style> = {
  dragon: {
    cut: SEWN,
    own: "#2f8f5b",
    hold: "strap",
    print(m, base) {
      // Rows of scales, a pale snout, a mouth full of teeth.
      const deep = celShade(base, 0.34);
      for (let row = 6; row >= 0; row--)
        for (let i = -5; i <= 5; i++) {
          const u = (i + (row % 2) * 0.5) * 0.18;
          m.dot(u, 0.12 + row * 0.15, 0.105, deep);
          m.dot(u, 0.1 + row * 0.15, 0.085, base);
        }
      m.poly(lighten(base, 0.42), -0.3, 0.26, 0.3, 0.26, 0.42, 0.56, -0.42, 0.56);
      for (const e of SIDES) m.dot(e * 0.13, 0.4, 0.055, "#17301f");
      m.poly("#3a1420", -0.5, 0.64, 0.5, 0.64, 0.36, 0.88, -0.36, 0.88);
      for (let i = -3; i <= 3; i++) m.poly("#fdfaf0", i * 0.13 - 0.06, 0.63, i * 0.13 + 0.06, 0.63, i * 0.13, 0.76);
    },
    live(m, motion, jaw) {
      const { wave = 0, talk = 0 } = motion.cue ?? {};
      const { c, r } = m;
      if (!motion.t) return;
      const base = c.globalAlpha;
      const way = m.side;
      const smoke = Math.max(talk, Math.min(1, jaw), wave);
      // Smoke from both nostrils with every word.
      for (let i = 0; smoke > 0.05 && i < 4; i++) {
        const p = (motion.t / 1_000 + i / 4) % 1;
        const e = way === 0 ? (i % 2 ? 1 : -1) : way;
        c.globalAlpha = base * smoke * Math.sin(p * Math.PI) * 0.85;
        c.fillStyle = i % 2 ? "#ffffff" : "#cfd6de";
        c.beginPath();
        c.arc(m.x(e * 0.13) + e * r * p * 0.85, m.y(0.4 - p * 0.35), r * (0.09 + p * 0.2), 0, TAU);
        c.fill();
      }
      // A wave gets a breath of fire: toward us and down head on, ahead of them side on.
      if (wave > 0.05) {
        const puff = 0.75 + 0.25 * Math.sin(motion.t / 60);
        for (const [k, fill] of BREATH) {
          const long = r * 1.5 * wave * puff * k;
          const wide = r * 0.36 * k * wave;
          const x = m.x(0);
          const y = m.y(0.74);
          c.globalAlpha = base * 0.95;
          c.fillStyle = fill;
          c.beginPath();
          if (way === 0) {
            c.moveTo(x - r * 0.1, y);
            c.quadraticCurveTo(x - wide * 1.6, y + long * 0.6, x, y + long);
            c.quadraticCurveTo(x + wide * 1.6, y + long * 0.6, x + r * 0.1, y);
          } else {
            c.moveTo(x, y - r * 0.1);
            c.quadraticCurveTo(x + way * long * 0.6, y - wide * 1.4, x + way * long, y);
            c.quadraticCurveTo(x + way * long * 0.6, y + wide * 1.4, x, y + r * 0.1);
          }
          c.fill();
        }
      }
      c.globalAlpha = base;
    },
  },
  surgical: { cut: PAPER, own: "#a9d8f0", hold: "loops", cord: "#eef3f8", print: pleats },
  cloth: { cut: SEWN, own: "#5f9c8a", hold: "loops", print: seam },
  street: {
    cut: SEWN,
    own: "#23242c",
    hold: "loops",
    print(m, base) {
      // Cut from two panels: a curved seam down each side of the nose.
      for (const e of SIDES) m.line(mark(base, 0.3), 0.05, [e * 0.14, 0.08, e * 0.44, 0.44, e * 0.3, 1.0]);
      const { c } = m;
      c.fillStyle = "#f4f1ea";
      c.fillRect(m.x(0.5) - m.r * 0.08, m.y(0.62), m.r * 0.16, m.r * 0.07);
    },
  },
  boat: {
    cut: BOAT,
    own: "#f5f4ef",
    hold: "loops",
    print(m, base) {
      const { c } = m;
      // The middle panel stands forward of the two folded over and under it.
      c.fillStyle = mark(base, 0.07);
      c.beginPath();
      c.moveTo(m.x(-0.8), 0);
      c.lineTo(m.x(-0.78), m.y(0.43));
      c.quadraticCurveTo(m.x(0), m.y(0.29), m.x(0.78), m.y(0.43));
      c.lineTo(m.x(0.8), 0);
      c.closePath();
      c.fill();
      c.beginPath();
      c.moveTo(m.x(-0.8), m.y(1.1));
      c.lineTo(m.x(-0.78), m.y(0.5));
      c.quadraticCurveTo(m.x(0), m.y(0.88), m.x(0.78), m.y(0.5));
      c.lineTo(m.x(0.8), m.y(1.1));
      c.closePath();
      c.fill();
      m.line(mark(base, 0.2), 0.04, [-0.76, 0.42, 0, 0.29, 0.76, 0.42]);
      m.line(mark(base, 0.2), 0.04, [-0.76, 0.51, 0, 0.88, 0.76, 0.51]);
    },
  },
  stripes: {
    cut: SEWN,
    own: "#2b4a86",
    hold: "loops",
    print(m, base) {
      for (const v of [0.24, 0.45, 0.66, 0.87])
        m.line(second(base), 0.1, [-0.8, v + 0.05, 0, v - 0.05, 0.8, v + 0.05], "butt");
    },
  },
  gingham: {
    cut: SEWN,
    own: "#d9483b",
    hold: "loops",
    flat: true,
    print(m, base) {
      const { c, r } = m;
      c.fillStyle = CREAM;
      c.fillRect(-r * 1.2, 0, r * 2.4, r * 1.1);
      c.fillStyle = alpha(lum(base) > 0.72 ? second(base) : base, 0.55);
      for (let i = -3; i <= 3; i++) {
        const a = m.x(i * 0.26 - 0.065);
        c.fillRect(a, 0, m.x(i * 0.26 + 0.065) - a, r * 1.1);
      }
      for (let i = 0; i < 5; i++) c.fillRect(-r * 1.2, r * (0.08 + i * 0.24), r * 2.4, r * 0.12);
    },
  },
  duckbill: {
    cut: BILL,
    own: "#eef1ee",
    hold: "straps",
    cord: "#f2c230",
    print(m, base) {
      // The lip of the pouch, and the shade under it.
      m.poly(mark(base, 0.16), -0.8, 0.6, 0.8, 0.6, 0.6, 1.1, -0.6, 1.1);
      m.line(mark(base, 0.34), 0.06, [-0.74, 0.6, 0, 0.56, 0.74, 0.6]);
      m.line(lighten(base, 0.5), 0.045, [-0.6, 0.53, 0, 0.49, 0.6, 0.53]);
      m.line(mark(base, 0.22), 0.045, [-0.42, 0.95, 0, 0.9, 0.42, 0.95]);
    },
  },
  denim: {
    cut: SEWN,
    own: "#4a72a8",
    hold: "loops",
    print(m, base) {
      // Twill, then the double orange stitch.
      const pale = alpha(lighten(base, 0.4), 0.55);
      for (let i = -5; i <= 5; i++) m.line(pale, 0.03, [i * 0.17 - 0.1, 1.05, i * 0.17 + 0.3, 0.1]);
      m.line(mark(base, 0.3), 0.06, [0, 0.05, 0, 0.5, 0, 1.03]);
      const { c } = m;
      c.setLineDash([m.r * 0.09, m.r * 0.06]);
      for (const e of SIDES) m.line("#f2a03d", 0.045, [e * 0.08, 0.12, e * 0.08, 0.5, e * 0.08, 1.0], "butt");
      c.setLineDash([]);
    },
    trim(m) {
      for (const e of SIDES) m.dot(e * 0.6, 0.38, 0.05, "#d98a2b");
    },
  },
  smile: {
    cut: SEWN,
    own: "#ffd23f",
    hold: "loops",
    flat: true,
    print(m, base) {
      const { c } = m;
      const ink = lum(base) < 0.25 ? CREAM : INK;
      c.fillStyle = ink;
      c.beginPath();
      c.moveTo(m.x(-0.46), m.y(0.44));
      c.quadraticCurveTo(m.x(0), m.y(0.58), m.x(0.46), m.y(0.44));
      c.quadraticCurveTo(m.x(0.36), m.y(0.88), m.x(0), m.y(0.88));
      c.quadraticCurveTo(m.x(-0.36), m.y(0.88), m.x(-0.46), m.y(0.44));
      c.fill();
      c.fillStyle = "#ff6f7d";
      c.beginPath();
      c.ellipse(m.x(0), m.y(0.82), m.r * 0.16, m.r * 0.075, 0, 0, TAU);
      c.fill();
      for (const e of SIDES) m.line(ink, 0.06, [e * 0.53, 0.39, e * 0.47, 0.44, e * 0.42, 0.48]);
    },
  },
  floral: {
    cut: SEWN,
    own: "#2f6f66",
    hold: "loops",
    flat: true,
    print(m, base) {
      const leaf = mark(base, 0.42);
      for (const [u, v] of [
        [-0.3, 0.72],
        [0.36, 0.42],
        [-0.02, 0.86],
        [0.62, 0.7],
      ] as const)
        m.dot(u, v, 0.075, leaf);
      flower(m, -0.42, 0.44, 0.17, "#ffb3cd", "#ffd447");
      flower(m, 0.16, 0.6, 0.2, "#fff4ea", "#ff9f43");
      flower(m, 0.56, 0.5, 0.12, "#ffb3cd", "#ffd447");
      flower(m, -0.22, 0.94, 0.13, "#ffb3cd", "#ffd447");
      flower(m, -0.04, 0.22, 0.1, "#fff4ea", "#ff9f43");
      flower(m, -0.66, 0.74, 0.12, "#fff4ea", "#ff9f43");
      flower(m, 0.4, 0.86, 0.12, "#ffb3cd", "#ffd447");
    },
  },
  sport: {
    cut: SEWN,
    own: "#2c3850",
    hold: "loops",
    print(m, base) {
      // Lighter mesh sides on a dark middle.
      const side = lum(base) > 0.72 ? shade(base, -0.16) : lighten(base, 0.3);
      for (const e of SIDES) {
        m.poly(side, e * 0.38, 0, e * 0.9, 0, e * 0.9, 1.1, e * 0.24, 1.1, e * 0.4, 0.62);
        for (let i = 0; i < 3; i++) m.line(base, 0.045, [e * 0.52, 0.42 + i * 0.13, e * 0.68, 0.38 + i * 0.13]);
      }
    },
    trim(m, base) {
      // The valves, one a side.
      for (const e of SIDES) {
        m.dot(e * 0.3, 0.66, 0.155, lum(base) > 0.6 ? "#3b4454" : "#e9eef5");
        m.dot(e * 0.3, 0.66, 0.11, celShade(base, 0.1));
        m.line("#3fe08f", 0.05, [e * 0.3 - 0.06, 0.66, e * 0.3 + 0.06, 0.66]);
      }
    },
  },
  batik: {
    cut: SEWN,
    own: "#5a2f1b",
    hold: "loops",
    flat: true,
    print(m, base) {
      const motif = lum(base) > 0.6 ? shade(base, -0.42) : "#eccf97";
      for (let row = 0; row < 4; row++)
        for (let i = -3; i <= 3; i++) {
          const u = i * 0.36 + (row % 2) * 0.18;
          if (Math.abs(u) < 0.95) kawung(m, u, 0.16 + row * 0.27, 0.145, motif, "#c8752e");
        }
    },
  },
  cat: {
    cut: SEWN,
    own: "#f8f3ec",
    hold: "loops",
    flat: true,
    print(m, base) {
      const ink = lum(base) < 0.25 ? CREAM : "#3a2d2d";
      m.poly("#ff8fab", -0.11, 0.38, 0.11, 0.38, 0.05, 0.48, -0.05, 0.48);
      m.dot(0, 0.41, 0.085, "#ff8fab");
      for (const e of SIDES) {
        m.line(ink, 0.055, [0, 0.52, e * 0.03, 0.68, e * 0.17, 0.7, e * 0.27, 0.58]);
        m.dot(e * 0.46, 0.72, 0.1, "rgba(255,143,171,0.5)");
        m.line(ink, 0.04, [e * 0.42, 0.5, e * 0.68, 0.44]);
        m.line(ink, 0.04, [e * 0.42, 0.6, e * 0.7, 0.6]);
      }
    },
  },
  fangs: {
    cut: SEWN,
    own: "#1d1c24",
    hold: "loops",
    flat: true,
    print(m, base) {
      const { c } = m;
      // A wide red mouth full of teeth, the two long ones in front.
      c.fillStyle = lum(base) > 0.75 ? INK : "#c2202f";
      c.beginPath();
      c.moveTo(m.x(-0.6), m.y(0.4));
      c.quadraticCurveTo(m.x(0), m.y(0.52), m.x(0.6), m.y(0.4));
      c.quadraticCurveTo(m.x(0.42), m.y(0.92), m.x(0), m.y(0.93));
      c.quadraticCurveTo(m.x(-0.42), m.y(0.92), m.x(-0.6), m.y(0.4));
      c.fill();
      const lip = (u: number) => 0.4 + 0.06 * (1 - (u / 0.6) ** 2);
      const chin = (u: number) => 0.4 + 0.52 * (1 - (Math.abs(u) / 0.6) ** 2.2);
      for (let i = -3; i < 3; i++) {
        const a = i * 0.17;
        const b = a + 0.17;
        const long = i === -2 || i === 1;
        m.poly("#fdfaf0", a, lip(a), b, lip(b), (a + b) / 2, lip(a) + (long ? 0.34 : 0.17));
      }
      for (let i = -2; i < 2; i++) {
        const a = i * 0.17;
        const b = a + 0.17;
        m.poly("#fdfaf0", a, chin(a), b, chin(b), (a + b) / 2, Math.min(chin(a), chin(b)) - 0.16);
      }
    },
  },
  lace: {
    cut: SEWN,
    own: "#2b2431",
    hold: "loops",
    flat: true,
    print(m, base) {
      const thread = threadOf(base);
      const { c, r } = m;
      // A net of thread under a few open flowers.
      const net = alpha(thread, 0.28);
      for (let i = -6; i <= 6; i++) {
        m.line(net, 0.028, [i * 0.2 - 0.45, 1.05, i * 0.2 + 0.45, 0.05]);
        m.line(net, 0.028, [i * 0.2 + 0.45, 1.05, i * 0.2 - 0.45, 0.05]);
      }
      c.strokeStyle = thread;
      c.lineWidth = r * 0.04;
      for (const [u, v, s] of [
        [0, 0.58, 0.23],
        [-0.5, 0.5, 0.17],
        [0.5, 0.5, 0.17],
      ] as const) {
        c.beginPath();
        for (let k = 0; k < 5; k++) {
          const a = (k * TAU) / 5 - Math.PI / 2;
          const px = m.x(u) + Math.cos(a) * s * r * 0.58;
          const py = m.y(v) + Math.sin(a) * s * r * 0.58;
          c.moveTo(px + s * r * 0.36, py);
          c.arc(px, py, s * r * 0.36, 0, TAU);
        }
        c.stroke();
        m.dot(u, v, s * 0.24, thread);
      }
    },
    trim(m, base) {
      // Scallops along the hem and under the eyes.
      const thread = threadOf(base);
      const { wide, low, top } = edgesOf(m.o);
      for (let i = -4; i <= 4; i++) {
        const u = i * 0.145;
        m.dot(u, edgeAt(low, wide, u) - 0.02, 0.085, base);
        m.dot(u, edgeAt(low, wide, u) - 0.02, 0.035, thread);
        const t = i * 0.17;
        if (Math.abs(i) > 0) m.dot(t, edgeAt(top, wide, t) + 0.05, 0.03, thread);
      }
    },
  },
  paradise: {
    cut: SEWN,
    own: "#ed1c24",
    hold: "loops",
    cord: "#ffffff",
    print(m, base) {
      m.line("#ffffff", 0.07, [-0.76, 0.86, 0, 1.0, 0.76, 0.86]);
      seam(m, base);
    },
    trim(m) {
      // The mark on the cheek: on the near one, side on.
      drawParadiseMark(m.c, m.x(m.side === 0 ? 0.4 : -m.side * 0.32), m.y(0.58), m.r * 0.3, "#ffffff");
    },
  },
  sequin: {
    cut: SEWN,
    own: "#b8247f",
    hold: "loops",
    flat: true,
    print(m, base) {
      // Overlapping discs from the hem up, each lit a little differently.
      const tones = [lighten(base, 0.2), base, lighten(base, 0.42), celShade(base, 0.34), lighten(base, 0.1)];
      const step = 0.155;
      for (let row = 7; row >= 0; row--)
        for (let i = -6; i <= 6; i++) {
          const u = (i + (row % 2) * 0.5) * step;
          if (Math.abs(u) > 0.85) continue;
          const v = 0.08 + row * 0.135;
          m.dot(u, v + 0.012, 0.09, celShade(base, 0.5));
          m.dot(u, v, 0.08, tones[(((i * 3 + row * 2) % 5) + 5) % 5]!);
        }
    },
    live(m, motion) {
      for (let i = 0; i < 4; i++) {
        const p = motion.t ? (motion.t / 1150 + i * 0.27 + motion.seed * 0.13) % 1 : 0.5;
        const slot = motion.t ? Math.floor(motion.t / 1150 + i * 0.27 + motion.seed * 0.13) * 7 + i * 5 : i * 5;
        const u = (((slot * 37) % 11) / 10 - 0.5) * 1.05;
        const v = 0.34 + ((slot * 53) % 7) * 0.085;
        glint(m, u, v, 0.17 * Math.sin(p * Math.PI), "#fff6fc");
      }
    },
  },
  leather: {
    cut: SEWN,
    own: "#332a2b",
    hold: "strap",
    print(m, base) {
      const line = mark(base, 0.4);
      for (const e of SIDES) m.line(line, 0.045, [e * 0.16, 0.1, e * 0.4, 0.44, e * 0.26, 1.0]);
      // The zip down the middle.
      m.line("#8d949e", 0.1, [0, 0.36, 0, 0.94], "butt");
      const { c } = m;
      c.setLineDash([m.r * 0.045, m.r * 0.045]);
      m.line("#e3e8ee", 0.1, [0, 0.36, 0, 0.94], "butt");
      c.setLineDash([]);
    },
    trim(m) {
      const { wide, low, top } = edgesOf(m.o);
      const stud = (u: number, v: number) => {
        m.dot(u, v, 0.062, "#8b929c");
        m.dot(u - 0.014, v - 0.018, 0.04, "#eef2f6");
      };
      for (const e of SIDES) {
        for (const u of [0.2, 0.38, 0.55]) stud(e * u, edgeAt(low, wide, u) - 0.09);
        for (const u of [0.38, 0.56]) stud(e * u, edgeAt(top, wide, u) + 0.1);
      }
    },
  },
  equaliser: {
    cut: SEWN,
    own: "#191a2b",
    hold: "strap",
    flat: true,
    print(m, base) {
      const { c } = m;
      // The dark screen, framed.
      c.fillStyle = lighten(base, lum(base) < 0.3 ? 0.24 : 0.4);
      c.beginPath();
      c.roundRect(m.x(-0.58), m.y(0.32), m.x(0.58) - m.x(-0.58), m.r * 0.56, m.r * 0.14);
      c.fill();
      c.fillStyle = "#0b0c16";
      c.beginPath();
      c.roundRect(m.x(-0.54), m.y(0.36), m.x(0.54) - m.x(-0.54), m.r * 0.48, m.r * 0.1);
      c.fill();
    },
    live(m, motion, jaw) {
      // Bars out from the middle line, like a voice; louder while they talk.
      const { c, r } = m;
      const t = motion.t / 1000;
      for (let i = 0; i < BARS; i++) {
        const u = (i - (BARS - 1) / 2) * 0.145;
        const near = 1 - (Math.abs(i - (BARS - 1) / 2) / BARS) * 0.8;
        const wave = motion.t
          ? 0.5 + 0.3 * Math.sin(t * 5.3 + i * 1.7 + motion.seed) + 0.2 * Math.sin(t * 8.9 + i * 0.8)
          : 0.45 + ((i * 5) % 4) * 0.14;
        const beat = motion.cue ? motion.cue.music * 0.7 * Math.abs(Math.sin(t * 9 + i * 1.9)) : 0;
        const k = Math.min(1, near * (wave * (1 + jaw * 0.5) + beat));
        const h = r * (0.07 + 0.33 * k);
        const w = (m.x(u + 0.052) - m.x(u - 0.052)) * 1;
        c.fillStyle = LED[k > 0.62 ? 2 : k > 0.4 ? 1 : 0];
        c.beginPath();
        c.roundRect(m.x(u) - w / 2, r * 0.6 - h / 2, w, h, w * 0.4);
        c.fill();
      }
    },
  },
  holo: {
    cut: SEWN,
    own: "#cfd6f5",
    hold: "loops",
    cord: "#e8e4ff",
    flat: true,
    live(m, motion) {
      // Foil: the hues slide across it, wide and slow, and a narrow bright edge runs quicker.
      const go = motion.t ? (motion.t / 5200 + motion.seed * 0.07) % 1 : 0.2;
      const step = 0.24;
      const loop = step * FOIL.length;
      for (let i = 0; i < FOIL.length; i++) {
        const at = ((i * step + go * loop) % loop) - 1.2;
        sheet(m, at, at + step + 0.02, FOIL[i]!);
      }
      const flash = motion.t ? ((motion.t / 2600 + motion.seed * 0.11) % 1) * 2.6 - 1.3 : 0.3;
      sheet(m, flash, flash + 0.09, "rgba(255,255,255,0.85)");
      sheet(m, flash + 0.13, flash + 0.17, "rgba(255,255,255,0.6)");
    },
  },
};

/** Whether a picked colour changes this mask: the foil shows its own light whatever is under it. */
export const maskTakesColour = (id: LobbyFaceMask): boolean => id !== "none" && id !== "holo" && id !== "paradise";
const clothOf = (w: WornMask) => (maskTakesColour(w.id) ? w.colour : null) ?? STYLES[w.id].own;

/** A still sprite's paint: the whole mask but its loops. Nothing from behind. */
export function paintMask(c: Ctx, w: WornMask, r: number, facing: LobbyFacing) {
  if (facing === "up") return;
  const style = STYLES[w.id];
  const base = clothOf(w);
  const m = cut.set(c, r, facing, style.cut);
  c.fillStyle = base;
  m.path();
  c.fill();
  c.save();
  m.path();
  c.clip();
  style.print?.(m, base);
  if (!style.flat) {
    // Soft creases where the cloth pulls to the ears, and the turn under the chin.
    for (const e of SIDES) m.line(mark(base, 0.16), 0.045, [e * 0.72, 0.42, e * 0.56, 0.46, e * 0.46, 0.44]);
  }
  c.strokeStyle = celShade(base, 0.24);
  c.globalAlpha = 0.55;
  c.lineWidth = r * 0.13;
  c.beginPath();
  c.moveTo(m.x(-0.62), m.y(0.86));
  c.quadraticCurveTo(m.x(-0.3), m.y(1.08), m.x(0), m.y(1.07));
  c.quadraticCurveTo(m.x(0.3), m.y(1.08), m.x(0.62), m.y(0.86));
  c.stroke();
  c.globalAlpha = 1;
  c.restore();
  // The bound edge, so it stands off a face of nearly its own colour.
  c.strokeStyle = mark(base, 0.3);
  c.lineWidth = r * 0.055;
  m.path();
  c.stroke();
  // The wire over the nose.
  m.line(lighten(base, lum(base) < 0.25 ? 0.3 : 0.55), 0.06, [
    -0.16,
    style.cut.from + 0.1,
    0,
    style.cut.from + 0.05,
    0.16,
    style.cut.from + 0.1,
  ]);
  style.trim?.(m, base);
}

export const maskIsLive = (w: WornMask): boolean => STYLES[w.id].live !== undefined;
/** What moves on it by itself, over its sprite. */
export function liveMask(c: Ctx, w: WornMask, r: number, facing: LobbyFacing, motion: Motion, jaw: number) {
  if (facing === "up") return;
  const style = STYLES[w.id];
  style.live?.(cut.set(c, r, facing, style.cut), motion, jaw);
}

// ---------------------------------------------------------------------------------------------
// Loops and straps

/** The near ear side on (`profileEar`), and the edge of a head without one. */
export const EAR_AT = -0.62;
export const NO_EAR = -0.97;

/**
 * The loops round the ears, or the straps round the head. `at` "skin" is under the hair (loops), "hair" over it
 * (straps). `move` is where the cloth's corners are now; `edge` is how far out the hair takes the head's outline,
 * `ear` where the near ear is side on: a head without one shows the loop running on round the side.
 */
export function paintMaskHold(
  c: Ctx,
  w: WornMask,
  r: number,
  facing: LobbyFacing,
  at: "skin" | "hair",
  move: MaskMove,
  edge = 0.98,
  ear = EAR_AT,
) {
  const style = STYLES[w.id];
  if ((style.hold === "loops") !== (at === "skin")) return;
  const base = clothOf(w);
  const m = cut.set(c, r, facing, style.cut);
  c.strokeStyle = style.cord ?? mark(base, 0.12);
  c.lineCap = "round";
  c.lineWidth = r * (style.hold === "loops" ? 0.075 : 0.095);
  c.beginPath();
  const { top, low } = style.cut;
  const vOf = (v: number) => (MASK_PIVOT + move.dy + (v - MASK_PIVOT) * move.sy) * r;
  const uOf = (u: number) => u * move.sx;
  if (style.hold === "loops") {
    if (facing === "up") {
      // Round the back of each ear: a short bow at the edge of the head.
      for (const e of SIDES) {
        c.moveTo(e * r * 0.96, -r * 0.1);
        c.quadraticCurveTo(e * r * 1.1, r * 0.12, e * r * 0.93, r * 0.36);
      }
    } else
      for (const e of SIDES) {
        if (m.side !== 0 && e === m.side) continue;
        const end = m.side === 0 ? e * 0.965 : m.side * ear;
        // Over the top of the ear, and back under it.
        c.moveTo(m.x(uOf(e * (top[0] - 0.04))), vOf(top[1]));
        c.quadraticCurveTo((m.x(uOf(e * top[0])) + end * r) / 2, vOf(top[1]) * 0.5 - r * 0.04, end * r, -r * 0.08);
        c.moveTo(m.x(uOf(e * (low[0] - 0.04))), vOf(low[1]));
        c.quadraticCurveTo((m.x(uOf(e * low[0])) + end * r) / 2, vOf(low[1]) * 0.82, end * r, r * 0.34);
      }
  } else {
    const rows = style.hold === "straps" ? [-0.2, 0.3] : [0.14];
    rows.forEach((v, i) => {
      const from = rows.length === 1 ? ([(top[0] + low[0]) / 2, (top[1] + low[1]) / 2] as const) : i === 0 ? top : low;
      if (facing === "up") {
        c.moveTo(-r * edge, r * v);
        c.quadraticCurveTo(0, r * (v + 0.16), r * edge, r * v);
        return;
      }
      for (const e of SIDES) {
        if (m.side !== 0 && e === m.side) continue;
        const end = m.side === 0 ? e * edge : -m.side * edge;
        c.moveTo(m.x(uOf(e * (from[0] - 0.05))), vOf(from[1]));
        c.quadraticCurveTo(
          (m.x(uOf(e * from[0])) + end * r) / 2,
          (vOf(from[1]) + r * v) / 2 + r * 0.03,
          end * r,
          r * v,
        );
      }
    });
  }
  c.stroke();
  c.lineCap = "butt";
  if (facing === "up" && w.id === "leather") {
    // The buckle.
    c.fillStyle = "#c9d0d8";
    c.beginPath();
    c.roundRect(-r * 0.12, r * 0.12, r * 0.24, r * 0.2, r * 0.05);
    c.fill();
    c.fillStyle = base;
    c.fillRect(-r * 0.06, r * 0.18, r * 0.12, r * 0.08);
  }
}

// ---------------------------------------------------------------------------------------------
// How it moves

/** The bridge of the nose: the mask hangs from it. */
export const MASK_PIVOT = 0.1;
/** The cloth's place this frame, about the pivot: shifted down `dy` radii and scaled. */
export type MaskMove = { dy: number; sx: number; sy: number };
/** Pulled right down it sits folded under the chin, the mouth free. */
const DOWN = { dy: 0.6, sx: 0.8, sy: 0.44 };

/** The loops' places on the way down, each a head sprite of its own (painted when first needed). */
export const HOLD_STEPS = 4;
const HOLDS: readonly MaskMove[] = Array.from({ length: HOLD_STEPS + 1 }, (_, i) =>
  maskMove(0, i / HOLD_STEPS, 0, 0, { dy: 0, sx: 1, sy: 1 }),
);
export const holdAt = (step: number): MaskMove => HOLDS[step]!;

/** How open the mouth is under the mask, 0..1: words in little bursts, a laugh in quick big ones. `moodK` fades the mood. */
export function jawOf(talk: number, mood: string | null | undefined, t: number, seed: number, moodK = 1): number {
  if (t === 0) return 0;
  const k = seed % 7;
  const word = 0.5 + 0.5 * Math.sin(t / 58 + k);
  const phrase = 0.55 + 0.45 * Math.sin(t / 390 + k * 2);
  const laugh = mood === "laugh" ? 0.45 + 0.55 * Math.abs(Math.sin(t / 105)) : 0;
  // A yawn or a gasp holds it stretched.
  const held = mood === "surprised" ? 0.8 : mood === "sleep" ? 0.12 : 0;
  return Math.max(talk * word * phrase, laugh * moodK, held * moodK);
}

/** The cloth's place for a jaw, a pull to the chin and a breath, written into `out`. */
export function maskMove(jaw: number, down: number, t: number, seed: number, out: MaskMove): MaskMove {
  const k = smoothstep(down);
  // Breathing sucks it in and lets it out, just seen close up.
  const breath = t === 0 ? 0 : Math.sin(t / 760 + seed) * 0.012 * (1 - k);
  const open = jaw * (1 - k);
  out.dy = DOWN.dy * k + open * 0.012;
  out.sx = 1 + (DOWN.sx - 1) * k - open * 0.025 + breath;
  out.sy = 1 + (DOWN.sy - 1) * k + open * 0.085 + breath;
  return out;
}

/** Emotes with something to eat or drink in them. */
const AT_TABLE: ReadonlySet<LobbyEmote> = new Set(["coffee", "break", "lunch"]);
const PULL_MS = 260;

/** How far an emote pulls the mask down at `age` of its `ms`: a tug down, held, and up again before it ends. */
export function emoteMaskDown(emote: LobbyEmote | null | undefined, age: number, ms: number): number {
  if (!emote || !AT_TABLE.has(emote)) return 0;
  return Math.max(0, Math.min(1, age / PULL_MS, (ms - age) / PULL_MS));
}

/** An emote's expression easing onto the jaw and off it, so the cloth never jumps. */
export const moodEase = (age: number, ms: number): number => Math.max(0, Math.min(1, age / 140, (ms - age) / 220));

/** How much they are talking `age` ms after saying `text`: about as long as it takes to say, easing out. */
export function talkOf(text: string | null | undefined, age: number): number {
  if (!text || age < 0) return 0;
  const ms = Math.min(3_200, 350 + text.length * 55);
  return Math.max(0, Math.min(1, age / 90, (ms - age) / 260));
}
