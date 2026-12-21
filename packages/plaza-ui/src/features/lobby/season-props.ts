import { mix, rgba, shade } from "./room-art-kit";

/**
 * The seasonal props, drawn in the style of the painted rooms: round shapes, gradient shading lit
 * from the upper left, soft contact shadows and small specular glints. Every painter works in lobby
 * units around its anchor (the hook for things on the wall, the floor contact for things that
 * stand), and season-decor.ts places, scales and composes them.
 *
 * A prop has up to three parts:
 *
 * - `still`: painted once into the room's cached layer (a tree's boughs, a gift pile).
 * - `body` and `motion`: a part that moves as a whole (a lantern swaying on its cord). The body is
 *   painted once into a small sprite at the screen's scale and drawn moved each frame.
 * - `live` and `lights`: small things drawn every frame (candle flames, twinkling bulbs), and the
 *   points that glow after the lights-off tint so they still shine in the dark.
 */

export type C = CanvasRenderingContext2D;
export type Box = { x: number; y: number; w: number; h: number };
/** A point of light: `mode` says how it changes over time (season-decor.ts `lightLevel`). */
export type Light = {
  x: number;
  y: number;
  r: number;
  colour: string;
  a: number;
  mode: "steady" | "flicker" | "twinkle";
};
export type Motion = { dx: number; dy: number; rot: number };

export type PropDef = {
  /** What the prop covers, relative to its anchor, at scale 1. */
  bounds: Box;
  /** Floor it stands on (floor props), relative to the anchor. */
  foot?: Box;
  still?: (c: C, variant: number) => void;
  body?: (c: C, variant: number) => void;
  /** How the body moves at `t` seconds; the pivot is the anchor. */
  motion?: (t: number, seed: number) => Motion;
  live?: (c: C, t: number, seed: number, variant: number) => void;
  lights?: (variant: number) => readonly Light[];
  /** How many looks the prop has (colours); the variant is the item's seed modulo this. */
  variants?: number;
};

const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------
// Drawing helpers, all in lobby units
// ---------------------------------------------------------------------------------------------

type Stops = readonly string[];

function lin(c: C, x0: number, y0: number, x1: number, y1: number, stops: Stops): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(stops.length === 1 ? 0 : i / (stops.length - 1), s));
  return g;
}

/** A ball lit from the upper left: highlight, body, rim. */
function ballFill(c: C, cx: number, cy: number, r: number, colour: string, light = 0.28): CanvasGradient {
  const g = c.createRadialGradient(cx - r * 0.38, cy - r * 0.42, r * 0.08, cx, cy, r * 1.05);
  g.addColorStop(0, shade(colour, light));
  g.addColorStop(0.45, colour);
  g.addColorStop(1, shade(colour, -0.22));
  return g;
}

function ell(c: C, cx: number, cy: number, rx: number, ry: number, fill: string | CanvasGradient, rot = 0) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(cx, cy, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU);
  c.fill();
}

function ball(c: C, cx: number, cy: number, r: number, colour: string) {
  ell(c, cx, cy, r, r, ballFill(c, cx, cy, r, colour));
}

function rr(c: C, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  c.fill();
}

function path(c: C, fill: string | CanvasGradient, draw: (c: C) => void) {
  c.fillStyle = fill;
  c.beginPath();
  draw(c);
  c.fill();
}

function line(c: C, colour: string, width: number, draw: (c: C) => void) {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  draw(c);
  c.stroke();
}

/** A small white catch-light. */
function glint(c: C, x: number, y: number, rx: number, ry = rx * 0.7, a = 0.75) {
  ell(c, x, y, rx, ry, `rgba(255,255,255,${a})`, -0.5);
}

/** A soft dark blob where a thing meets the floor. */
export function contact(c: C, cx: number, cy: number, rx: number, ry: number, a = 0.3) {
  c.save();
  c.translate(cx, cy);
  c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(30,18,10,${a})`);
  g.addColorStop(0.6, `rgba(30,18,10,${a * 0.45})`);
  g.addColorStop(1, "rgba(30,18,10,0)");
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, rx, 0, TAU);
  c.fill();
  c.restore();
}

/** A cord from the hook down to `y`. */
function cord(c: C, y: number, colour = "rgba(70,50,35,0.75)") {
  line(c, colour, 0.9, (p) => {
    p.moveTo(0, -2);
    p.lineTo(0, y);
  });
  ell(c, 0, -2, 1.4, 1.4, "#8a7a5a");
}

/** A five-pointed star centred on `cx`, `cy`. */
function starPath(p: C, cx: number, cy: number, r: number, inner = 0.45, turn = 0) {
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + turn + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * inner;
    if (i === 0) p.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    else p.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  p.closePath();
}

function heartPath(p: C, cx: number, cy: number, s: number) {
  p.moveTo(cx, cy + s * 0.95);
  p.bezierCurveTo(cx - s * 1.25, cy + s * 0.1, cx - s * 0.95, cy - s * 0.95, cx, cy - s * 0.35);
  p.bezierCurveTo(cx + s * 0.95, cy - s * 0.95, cx + s * 1.25, cy + s * 0.1, cx, cy + s * 0.95);
  p.closePath();
}

/** A flame: a teardrop, warm core to orange edge. `f` (about 1) stretches it as it flickers. */
export function flame(c: C, x: number, y: number, size: number, f = 1, lean = 0) {
  const h = size * 2.2 * f;
  const g = c.createRadialGradient(x, y - h * 0.25, 0, x, y - h * 0.3, h * 0.75);
  g.addColorStop(0, "#fffbe6");
  g.addColorStop(0.35, "#ffe27a");
  g.addColorStop(0.75, "#ff9d2e");
  g.addColorStop(1, "rgba(255,120,30,0)");
  path(c, g, (p) => {
    p.moveTo(x, y);
    p.quadraticCurveTo(x - size, y - h * 0.35, x + lean * size, y - h);
    p.quadraticCurveTo(x + size, y - h * 0.35, x, y);
  });
}

// ---------------------------------------------------------------------------------------------
// Motion (pure; `t` in seconds, `seed` 0..1)
// ---------------------------------------------------------------------------------------------

const ease = (v: number) => v * v * (3 - 2 * v);

/** A pendulum sway in radians: two slow sines so it never looks mechanical. */
export const swing = (t: number, seed: number, amp: number, speed = 1.1): number =>
  amp * (Math.sin(t * speed + seed * TAU) * 0.75 + Math.sin(t * speed * 1.73 + seed * 9) * 0.25);

/** A smooth twinkle between `lo` and 1. */
export const twinkle = (t: number, seed: number, lo = 0.35): number =>
  lo + (1 - lo) * ease(0.5 + 0.5 * Math.sin(t * (1.1 + seed * 0.9) + seed * 40));

/** Candle flicker around 1. */
export const flicker = (t: number, seed: number): number =>
  0.9 + 0.07 * Math.sin(t * 11 + seed * 31) + 0.05 * Math.sin(t * 23.7 + seed * 7) + 0.03 * Math.sin(t * 5.3);

const swayMotion =
  (amp: number, speed = 1.1) =>
  (t: number, seed: number): Motion => ({ dx: 0, dy: 0, rot: swing(t, seed, amp, speed) });

const bobMotion =
  (amp: number, speed = 0.9, rock = 0.04) =>
  (t: number, seed: number): Motion => ({
    dx: Math.sin(t * speed * 0.6 + seed * 11) * amp * 0.4,
    dy: Math.sin(t * speed + seed * TAU) * amp,
    rot: Math.sin(t * speed * 0.8 + seed * 5) * rock,
  });

// ---------------------------------------------------------------------------------------------
// Christmas
// ---------------------------------------------------------------------------------------------

const TREE_TIERS = [
  { y: -30, w: 70, h: 30 },
  { y: -50, w: 58, h: 28 },
  { y: -70, w: 46, h: 26 },
  { y: -88, w: 34, h: 24 },
  { y: -104, w: 22, h: 20 },
] as const;
const BAUBLES = ["#d23a3a", "#e8b53a", "#3a78c9", "#d23a3a", "#c0c7d0", "#e8b53a"];
const BULBS = ["#ffd66b", "#ff8a6b", "#9fe0ff", "#fff3c4", "#ffb0e0"];

/** Where the tree's fairy lights sit, in its own units. */
const TREE_LIGHTS: readonly Light[] = TREE_TIERS.flatMap((tier, i) => {
  const out: Light[] = [];
  const n = Math.max(2, Math.round(tier.w / 13));
  for (let j = 0; j < n; j++) {
    const u = (j + 0.5) / n;
    out.push({
      x: (u - 0.5) * tier.w * 0.82,
      y: tier.y + tier.h * (0.55 + 0.25 * Math.sin(u * Math.PI)),
      r: 9,
      colour: BULBS[(i * 3 + j) % BULBS.length]!,
      a: 0.55,
      mode: "twinkle",
    });
  }
  return out;
});

function bough(c: C, cx: number, top: number, w: number, h: number) {
  const left = cx - w / 2;
  const scallops = Math.max(3, Math.round(w / 12));
  const shapeOf = (p: C, inset: number) => {
    p.moveTo(cx, top - 4 + inset);
    p.quadraticCurveTo(cx - w * 0.18, top + h * 0.4, left + inset, top + h - inset);
    for (let s = 0; s < scallops; s++) {
      const x0 = left + inset + ((w - inset * 2) * s) / scallops;
      const x1 = left + inset + ((w - inset * 2) * (s + 1)) / scallops;
      p.quadraticCurveTo((x0 + x1) / 2, top + h + 5 - inset, x1, top + h - inset);
    }
    p.quadraticCurveTo(cx + w * 0.18, top + h * 0.4, cx, top - 4 + inset);
    p.closePath();
  };
  // The shade the tier above casts, then the needles, lit from the left.
  path(c, "rgba(8,30,16,0.45)", (p) => shapeOf(p, -1.5));
  path(c, lin(c, left, 0, left + w, 0, ["#2a7a45", "#3a9a5a", "#226a3b", "#154a29"]), (p) => shapeOf(p, 0));
  path(c, lin(c, 0, top, 0, top + h, ["rgba(170,230,170,0.22)", "rgba(170,230,170,0)"]), (p) => shapeOf(p, 3));
  // Needle strokes along the bottom edge.
  line(c, "rgba(10,40,20,0.35)", 0.9, (p) => {
    for (let s = 0; s < scallops * 2; s++) {
      const x = left + 4 + ((w - 8) * s) / (scallops * 2 - 1);
      p.moveTo(x, top + h - 6 + (s % 2) * 2);
      p.lineTo(x + (x < cx ? -2 : 2), top + h + 1);
    }
  });
}

const xmasTree: PropDef = {
  bounds: { x: -40, y: -128, w: 80, h: 134 },
  foot: { x: -32, y: -14, w: 64, h: 18 },
  still: (c) => {
    contact(c, 0, 0, 38, 7, 0.34);
    // A woven basket for the trunk.
    path(c, lin(c, -14, 0, 14, 0, ["#7a4a24", "#b8834f", "#6d3f1d"]), (p) => {
      p.moveTo(-15, -14);
      p.lineTo(15, -14);
      p.lineTo(12, 0);
      p.quadraticCurveTo(0, 2, -12, 0);
      p.closePath();
    });
    line(c, "rgba(60,30,10,0.4)", 0.8, (p) => {
      for (const y of [-10, -5]) {
        p.moveTo(-13, y);
        p.lineTo(13, y);
      }
    });
    rr(c, -16, -16, 32, 4, 2, "#c9925a");
    rr(c, -3, -24, 6, 10, 1, "#5a3a1e");
    for (const tier of TREE_TIERS) bough(c, 0, tier.y, tier.w, tier.h);
    // Gold tinsel swags across the tiers.
    for (let i = 0; i < 4; i++) {
      const tier = TREE_TIERS[i]!;
      const y = tier.y + tier.h * 0.62;
      line(c, "rgba(240,200,90,0.85)", 1.4, (p) => {
        p.moveTo(-tier.w * 0.4, y - 3);
        p.quadraticCurveTo(0, y + 6, tier.w * 0.4, y - 6);
      });
    }
    // Baubles with a catch-light each.
    let b = 0;
    for (let i = 0; i < TREE_TIERS.length - 1; i++) {
      const tier = TREE_TIERS[i]!;
      const n = Math.max(2, Math.round(tier.w / 20));
      for (let j = 0; j < n; j++) {
        const u = (j + 0.5) / n;
        const x = (u - 0.5) * tier.w * 0.7 + (i % 2 ? 4 : -2);
        const y = tier.y + tier.h * 0.82;
        const r = 3.4 - i * 0.25;
        line(c, "rgba(200,170,90,0.7)", 0.6, (p) => {
          p.moveTo(x, y - r - 2);
          p.lineTo(x, y - r);
        });
        ball(c, x, y, r, BAUBLES[b++ % BAUBLES.length]!);
        glint(c, x - r * 0.35, y - r * 0.4, r * 0.32);
      }
    }
    // Unlit bulbs (the live layer lights them).
    for (const l of TREE_LIGHTS) {
      ell(c, l.x, l.y, 1.6, 2, shade(l.colour, -0.25));
    }
    // The star.
    const sy = -112;
    path(c, lin(c, -9, sy - 9, 9, sy + 9, ["#fff3b0", "#f2c94c", "#c8901e"]), (p) => starPath(p, 0, sy, 9.5));
    line(c, "rgba(150,100,20,0.6)", 0.7, (p) => starPath(p, 0, sy, 9.5));
    glint(c, -2.5, sy - 3, 2.2);
  },
  live: (c, t) => {
    for (let i = 0; i < TREE_LIGHTS.length; i++) {
      const l = TREE_LIGHTS[i]!;
      const v = twinkle(t, (i * 0.618) % 1, 0.25);
      ell(c, l.x, l.y, 1.7, 2.1, mix(shade(l.colour, -0.3), "#ffffff", v * 0.55));
      c.globalAlpha = v * 0.5;
      ell(c, l.x, l.y, 3.6, 3.6, l.colour);
      c.globalAlpha = 1;
    }
  },
  lights: () => [...TREE_LIGHTS, { x: 0, y: -112, r: 30, colour: "#ffe08a", a: 0.6, mode: "flicker" }],
};

function bow(c: C, x: number, y: number, s: number, colour: string) {
  const dark = shade(colour, -0.2);
  for (const side of [-1, 1]) {
    path(c, lin(c, x, y - s, x + side * s * 1.6, y + s, [shade(colour, 0.15), dark]), (p) => {
      p.moveTo(x, y);
      p.bezierCurveTo(
        x + side * s * 0.4,
        y - s * 1.3,
        x + side * s * 1.8,
        y - s * 1.1,
        x + side * s * 1.4,
        y + s * 0.1,
      );
      p.quadraticCurveTo(x + side * s * 0.8, y + s * 0.5, x, y);
    });
    path(c, dark, (p) => {
      p.moveTo(x, y);
      p.lineTo(x + side * s * 0.9, y + s * 1.6);
      p.lineTo(x + side * s * 0.45, y + s * 1.5);
      p.lineTo(x + side * s * 0.25, y + s * 1.75);
      p.closePath();
    });
  }
  ell(c, x, y, s * 0.38, s * 0.34, shade(colour, 0.05));
}

function gift(c: C, x: number, y: number, w: number, h: number, colour: string, ribbon: string) {
  // y is the bottom. Box, lid, ribbons, bow.
  rr(c, x, y - h, w, h, 2, lin(c, x, 0, x + w, 0, [shade(colour, 0.1), colour, shade(colour, -0.18)]));
  rr(
    c,
    x - 1.5,
    y - h - 2,
    w + 3,
    6,
    2,
    lin(c, 0, y - h - 2, 0, y - h + 4, [shade(colour, 0.2), shade(colour, -0.05)]),
  );
  rr(
    c,
    x + w / 2 - 2,
    y - h - 2,
    4,
    h + 2,
    1,
    lin(c, x + w / 2 - 2, 0, x + w / 2 + 2, 0, [ribbon, shade(ribbon, 0.25), ribbon]),
  );
  c.fillStyle = rgba(ribbon.startsWith("#") ? ribbon : "#ffffff", 0.9);
  c.fillRect(x, y - h * 0.55, w, 3.2);
  c.fillStyle = "rgba(0,0,0,0.1)";
  c.fillRect(x, y - h + 4, w, 1.2);
  bow(c, x + w / 2, y - h - 3, Math.min(5, w / 5), ribbon);
}

const gifts: PropDef = {
  bounds: { x: -36, y: -46, w: 72, h: 50 },
  foot: { x: -34, y: -16, w: 68, h: 20 },
  still: (c) => {
    contact(c, 0, 0, 38, 6, 0.3);
    gift(c, -32, 0, 26, 22, "#c0392b", "#f2c94c");
    gift(c, -2, 0, 30, 28, "#2a8a55", "#f4efe6");
    gift(c, -20, -21, 19, 15, "#2e6fb5", "#e74c3c");
    gift(c, 18, 2, 14, 12, "#f2c94c", "#c0392b");
  },
};

function pottedBase(c: C, w: number, h: number, colour: string, band?: string) {
  contact(c, 0, 0, w * 0.9, 4.5, 0.3);
  path(c, lin(c, -w / 2, 0, w / 2, 0, [shade(colour, -0.15), shade(colour, 0.12), shade(colour, -0.2)]), (p) => {
    p.moveTo(-w / 2, -h);
    p.lineTo(w / 2, -h);
    p.lineTo(w * 0.36, 0);
    p.quadraticCurveTo(0, 1.5, -w * 0.36, 0);
    p.closePath();
  });
  rr(c, -w / 2 - 1.5, -h - 1, w + 3, 4.5, 2, shade(colour, 0.12));
  if (band) {
    c.fillStyle = band;
    c.fillRect(-w * 0.44, -h * 0.55, w * 0.88, 2.2);
  }
}

/** A pointed leaf from the origin out to angle `a`, `len` long. */
function leaf(c: C, x: number, y: number, a: number, len: number, width: number, fill: string | CanvasGradient) {
  const tx = x + Math.cos(a) * len;
  const ty = y + Math.sin(a) * len;
  const nx = -Math.sin(a) * width;
  const ny = Math.cos(a) * width;
  const mx = x + Math.cos(a) * len * 0.5;
  const my = y + Math.sin(a) * len * 0.5;
  path(c, fill, (p) => {
    p.moveTo(x, y);
    p.quadraticCurveTo(mx + nx, my + ny, tx, ty);
    p.quadraticCurveTo(mx - nx, my - ny, x, y);
  });
}

const poinsettia: PropDef = {
  bounds: { x: -22, y: -46, w: 44, h: 50 },
  foot: { x: -14, y: -10, w: 28, h: 12 },
  still: (c) => {
    pottedBase(c, 20, 16, "#c9a227", "#9a1f1f");
    const cy = -26;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.3;
      leaf(c, 0, cy + 6, a, 15, 4.5, i % 2 ? "#2f7d4a" : "#3f8f5a");
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      leaf(c, 0, cy, a, 14, 4.6, lin(c, 0, cy - 14, 0, cy + 14, ["#e8414a", "#b3121f"]));
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.6;
      leaf(c, 0, cy, a, 9, 3.4, lin(c, 0, cy - 9, 0, cy + 9, ["#ff6a6a", "#c8202c"]));
    }
    for (let i = 0; i < 5; i++) ball(c, Math.cos(i * 1.3) * 2, cy + Math.sin(i * 1.3) * 2, 1.2, "#f2c94c");
  },
};

/** Pillar candles on a brass tray. `variant` 0 cream, 1 black and purple (Halloween), 2 red (Valentine). */
const CANDLE_SETS = [
  ["#f6ecd6", "#efe0c0", "#f6ecd6"],
  ["#2b2233", "#5b2f7a", "#2b2233"],
  ["#d0304a", "#f4dfe4", "#e0457b"],
] as const;
const CANDLES = [
  { x: -8, h: 22, w: 8 },
  { x: 2, h: 30, w: 9 },
  { x: 10, h: 16, w: 7 },
] as const;
const candles: PropDef = {
  bounds: { x: -18, y: -46, w: 36, h: 50 },
  foot: { x: -16, y: -8, w: 32, h: 10 },
  variants: 3,
  still: (c, v) => {
    const set = CANDLE_SETS[v % 3]!;
    contact(c, 0, 0, 18, 4, 0.3);
    ell(c, 0, -1.5, 16, 4, lin(c, -16, 0, 16, 0, ["#8a6420", "#e0b65a", "#7a5418"]));
    ell(c, 0, -2.5, 14, 2.8, "#c9963a");
    CANDLES.forEach((k, i) => {
      const colour = set[i]!;
      const top = -3 - k.h;
      rr(
        c,
        k.x - k.w / 2,
        top,
        k.w,
        k.h,
        1.5,
        lin(c, k.x - k.w / 2, 0, k.x + k.w / 2, 0, [shade(colour, 0.08), colour, shade(colour, -0.16)]),
      );
      ell(c, k.x, top + 0.5, k.w / 2, 1.4, shade(colour, 0.12));
      // A drip down the side.
      path(c, shade(colour, 0.06), (p) => {
        p.moveTo(k.x + k.w / 2 - 2.5, top + 1);
        p.lineTo(k.x + k.w / 2 - 0.5, top + 1);
        p.quadraticCurveTo(k.x + k.w / 2 - 0.4, top + 6, k.x + k.w / 2 - 1.5, top + 7);
        p.quadraticCurveTo(k.x + k.w / 2 - 2.6, top + 5, k.x + k.w / 2 - 2.5, top + 1);
      });
      line(c, "#3a2a1a", 0.7, (p) => {
        p.moveTo(k.x, top);
        p.lineTo(k.x, top - 2);
      });
    });
  },
  live: (c, t, seed) => {
    CANDLES.forEach((k, i) => {
      const f = flicker(t, seed + i * 0.31);
      flame(c, k.x, -5 - k.h, 2.1, f, Math.sin(t * 2 + i) * 0.25);
    });
  },
  lights: () =>
    CANDLES.map((k) => ({ x: k.x, y: -9 - k.h, r: 18, colour: "#ffc46b", a: 0.55, mode: "flicker" as const })),
};

/** A wreath of fir with berries, two pine cones and a red bow; hook at the anchor. */
const wreath: PropDef = {
  bounds: { x: -19, y: -3, w: 38, h: 48 },
  still: (c) => {
    cord(c, 6);
    const cy = 20;
    ell(c, 1.5, cy + 2.5, 15.5, 15.5, "rgba(20,10,30,0.18)");
    c.save();
    c.beginPath();
    c.arc(0, cy, 15.5, 0, TAU);
    c.arc(0, cy, 8, 0, TAU, true);
    c.fillStyle = ballFill(c, 0, cy, 15.5, "#2a7a45", 0.15);
    c.fill();
    c.restore();
    // Needle tufts round the ring, two greens.
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU;
      const r = 11.8 + (i % 3) - 1;
      const x = Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      leaf(c, x - Math.cos(a + 1.2) * 3, y - Math.sin(a + 1.2) * 3, a + 1.2, 7, 2, i % 2 ? "#3a9a5a" : "#1f6b3a");
    }
    for (const [a, r] of [
      [0.5, 12],
      [2.4, 11],
      [3.6, 12.5],
      [5.0, 11.5],
    ] as const) {
      const x = Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      for (const [dx, dy] of [
        [0, 0],
        [2.4, 1],
        [0.8, 2.6],
      ] as const) {
        ball(c, x + dx, y + dy, 1.7, "#d62a35");
        glint(c, x + dx - 0.5, y + dy - 0.6, 0.5);
      }
    }
    for (const [x, y, a] of [
      [-10, cy - 6, -0.6],
      [9, cy - 9, 0.5],
    ] as const)
      ell(c, x, y, 2.6, 4, lin(c, x, y - 4, x, y + 4, ["#a0703f", "#5e3a1c"]), a);
    bow(c, 0, cy + 13, 5, "#d0202f");
  },
};

/** A Christmas stocking with a fluffy cuff. */
const stocking: PropDef = {
  bounds: { x: -12, y: -3, w: 26, h: 44 },
  variants: 2,
  still: (c, v) => {
    const red = v === 0 ? "#c8202e" : "#2a7a45";
    const patch = v === 0 ? "#2a7a45" : "#c8202e";
    cord(c, 6);
    const shape = (p: C) => {
      p.moveTo(-6, 9);
      p.lineTo(5, 9);
      p.lineTo(5, 26);
      p.quadraticCurveTo(5.5, 31, 10, 32);
      p.quadraticCurveTo(14, 34, 12, 38);
      p.quadraticCurveTo(10, 41, 3, 39.5);
      p.quadraticCurveTo(-6, 38, -6, 30);
      p.closePath();
    };
    c.save();
    c.translate(1.2, 1.6);
    path(c, "rgba(20,10,30,0.16)", shape);
    c.restore();
    path(c, lin(c, -6, 0, 13, 0, [shade(red, 0.12), red, shade(red, -0.2)]), shape);
    // Heel and toe patches.
    path(c, patch, (p) => {
      p.moveTo(-6, 30);
      p.quadraticCurveTo(-6, 38, 2, 39.4);
      p.quadraticCurveTo(-1, 34, -6, 30);
    });
    path(c, patch, (p) => {
      p.moveTo(9, 32);
      p.quadraticCurveTo(14, 34, 12, 38);
      p.quadraticCurveTo(10, 35, 9, 32);
    });
    line(c, "rgba(255,255,255,0.35)", 0.6, (p) => {
      for (let y = 15; y < 30; y += 4) {
        p.moveTo(-4, y);
        p.lineTo(3, y + 1);
      }
    });
    // Cuff: a soft white roll with a scalloped edge.
    rr(c, -8, 4, 15, 8, 3.5, lin(c, 0, 4, 0, 12, ["#ffffff", "#e4e0dc"]));
    for (let i = 0; i < 5; i++) ell(c, -6.5 + i * 3.2, 11.5, 2, 1.6, "#ece8e4");
    glint(c, -4.5, 6, 2.5, 1.2, 0.8);
  },
};

// ---------------------------------------------------------------------------------------------
// Imlek
// ---------------------------------------------------------------------------------------------

function goldCap(c: C, x: number, y: number, w: number, h: number) {
  rr(c, x - w / 2, y, w, h, Math.min(2, h / 2), lin(c, x - w / 2, 0, x + w / 2, 0, ["#9a6a12", "#f2cf63", "#a8781a"]));
}

/** The round red lantern's body, centred 22 below the hook. */
function roundLanternBody(c: C, big = 1) {
  cord(c, 9 * big);
  const cy = 22 * big;
  const rx = 13 * big;
  const ry = 11 * big;
  goldCap(c, 0, cy - ry - 2.5 * big, 12 * big, 4 * big);
  const g = c.createRadialGradient(-rx * 0.25, cy - ry * 0.2, rx * 0.1, 0, cy, rx * 1.05);
  g.addColorStop(0, "#ff8a4a");
  g.addColorStop(0.45, "#e0262f");
  g.addColorStop(1, "#8e0f1a");
  ell(c, 0, cy, rx, ry, g);
  // Ribs of the paper.
  line(c, "rgba(110,10,20,0.45)", 0.8 * big, (p) => {
    for (const k of [-0.7, -0.35, 0, 0.35, 0.7]) {
      p.moveTo(0, cy - ry + 0.5);
      p.quadraticCurveTo(k * rx * 1.6, cy, 0, cy + ry - 0.5);
    }
  });
  line(c, "rgba(242,207,99,0.55)", 0.7 * big, (p) => {
    p.ellipse(0, cy, rx * 0.98, ry * 0.18, 0, 0, TAU);
  });
  goldCap(c, 0, cy + ry - 1.5 * big, 12 * big, 4 * big);
  glint(c, -rx * 0.45, cy - ry * 0.45, 2.6 * big, 1.6 * big, 0.45);
}

/** The tassel, drawn live so it trails the lantern's swing. */
function tassel(c: C, x: number, y: number, len: number, lag: number) {
  c.save();
  c.translate(x, y);
  c.rotate(lag);
  rr(c, -1.6, 0, 3.2, 3, 1, "#f2c94c");
  line(c, "#d4a017", 0.7, (p) => {
    for (let i = -2; i <= 2; i++) {
      p.moveTo(i * 0.5, 3);
      p.lineTo(i * 1.1, len);
    }
  });
  line(c, "#ffe08a", 0.5, (p) => {
    p.moveTo(0, 3);
    p.lineTo(0.4, len - 1);
  });
  c.restore();
}

const roundLantern: PropDef = {
  bounds: { x: -15, y: -3, w: 30, h: 54 },
  body: (c) => roundLanternBody(c),
  motion: swayMotion(0.07, 1.0),
  live: (c, t, seed) => tassel(c, 0, 34.5, 14, swing(t - 0.35, seed, 0.11, 1.0)),
  lights: () => [{ x: 0, y: 22, r: 34, colour: "#ff7a3a", a: 0.42, mode: "flicker" }],
};

/** A small lantern for the lantern string. */
const smallLantern: PropDef = {
  bounds: { x: -10, y: -3, w: 20, h: 38 },
  body: (c) => roundLanternBody(c, 0.68),
  motion: swayMotion(0.09, 1.2),
  live: (c, t, seed) => tassel(c, 0, 23.5, 9, swing(t - 0.3, seed, 0.12, 1.2)),
  lights: () => [{ x: 0, y: 15, r: 22, colour: "#ff7a3a", a: 0.36, mode: "flicker" }],
};

/** A paper-cut diamond with a flower cut out, and a knot and tassel under it. */
const paperCut: PropDef = {
  bounds: { x: -15, y: -3, w: 30, h: 50 },
  still: (c) => {
    cord(c, 4);
    const cy = 17;
    const r = 13;
    const diamond = (p: C, k: number) => {
      p.moveTo(0, cy - r * k);
      p.lineTo(r * k, cy);
      p.lineTo(0, cy + r * k);
      p.lineTo(-r * k, cy);
      p.closePath();
    };
    c.save();
    c.translate(1, 1.5);
    path(c, "rgba(20,10,30,0.18)", (p) => diamond(p, 1));
    c.restore();
    path(c, lin(c, -r, cy - r, r, cy + r, ["#f2cf63", "#b8861c"]), (p) => diamond(p, 1));
    path(c, lin(c, -r, cy - r, r, cy + r, ["#e8333c", "#a3101c"]), (p) => diamond(p, 0.86));
    // The cut: an eight-petal flower and four corner swirls, in the wall colour behind (dark red).
    c.save();
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      c.moveTo(Math.cos(a) * 1.5, cy + Math.sin(a) * 1.5);
      c.ellipse(Math.cos(a) * 4.6, cy + Math.sin(a) * 4.6, 3, 1.4, a, 0, TAU);
    }
    c.fillStyle = "#7d0c16";
    c.fill();
    c.restore();
    ball(c, 0, cy, 2, "#f2c94c");
    for (const [dx, dy] of [
      [0, -8],
      [8, 0],
      [0, 8],
      [-8, 0],
    ] as const)
      ell(c, dx, cy + dy, 1.4, 1.4, "#7d0c16");
    line(c, "rgba(255,220,140,0.5)", 0.6, (p) => diamond(p, 0.7));
    // Knot and tassel.
    ell(c, 0, cy + r + 3, 2.4, 2.4, "#c8202e");
    line(c, "#d4a017", 0.7, (p) => {
      for (let i = -2; i <= 2; i++) {
        p.moveTo(0, cy + r + 5);
        p.lineTo(i * 1.1, cy + r + 16);
      }
    });
  },
};

function envelope(c: C, x: number, y: number, rot: number) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  rr(c, -6, 0, 12, 17, 1.5, lin(c, -6, 0, 6, 0, ["#e8333c", "#c8202e", "#9e1420"]));
  path(c, "#b3121f", (p) => {
    p.moveTo(-6, 1);
    p.lineTo(0, 6);
    p.lineTo(6, 1);
    p.closePath();
  });
  ell(c, 0, 9.5, 3, 3, lin(c, -3, 6.5, 3, 12.5, ["#ffe08a", "#c8901e"]));
  ell(c, 0, 9.5, 1.6, 1.6, "#c8202e");
  c.restore();
}

/** A fan of red envelopes on a gold cord. */
const angpao: PropDef = {
  bounds: { x: -17, y: -3, w: 34, h: 40 },
  still: (c) => {
    cord(c, 6, "#d4a017");
    line(c, "#d4a017", 0.8, (p) => {
      p.moveTo(-10, 12);
      p.quadraticCurveTo(0, 6, 10, 12);
    });
    envelope(c, -8, 10, -0.28);
    envelope(c, 8, 10, 0.28);
    envelope(c, 0, 8, 0);
    bow(c, 0, 8, 3.2, "#f2c94c");
  },
};

/** A string of firecrackers. */
const firecrackers: PropDef = {
  bounds: { x: -11, y: -3, w: 22, h: 58 },
  still: (c) => {
    cord(c, 50, "#b3121f");
    for (let i = 0; i < 8; i++) {
      const y = 8 + i * 5.4;
      for (const side of [-1, 1]) {
        c.save();
        c.translate(side * 1.5, y);
        c.rotate(side * 0.55);
        rr(c, side > 0 ? 0 : -9, -1.6, 9, 3.4, 1.2, lin(c, 0, -1.6, 0, 1.8, ["#ff4a4a", "#c8202e", "#8e0f1a"]));
        c.fillStyle = "#f2c94c";
        c.fillRect(side > 0 ? 6.4 : -7.4, -1.6, 1, 3.4);
        c.restore();
      }
    }
    ball(c, 0, 52, 2.6, "#c8202e");
    line(c, "#d4a017", 0.7, (p) => {
      for (let i = -1; i <= 1; i++) {
        p.moveTo(0, 54);
        p.lineTo(i * 1.4, 58);
      }
    });
  },
};

/** A lion-dance banner: a red cloth on a rod with a lion's head on it. Anchor at the rod's middle. */
const lionBanner: PropDef = {
  bounds: { x: -50, y: -4, w: 100, h: 60 },
  still: (c) => {
    // Rod and finials.
    rr(c, -48, -1.5, 96, 3.4, 1.7, lin(c, 0, -1.5, 0, 2, ["#f2cf63", "#9a6a12"]));
    ball(c, -49, 0, 3, "#d4a017");
    ball(c, 49, 0, 3, "#d4a017");
    const cloth = (p: C) => {
      p.moveTo(-42, 1);
      p.lineTo(42, 1);
      p.lineTo(42, 46);
      p.lineTo(30, 52);
      p.lineTo(18, 46);
      p.lineTo(6, 52);
      p.lineTo(-6, 46);
      p.lineTo(-18, 52);
      p.lineTo(-30, 46);
      p.lineTo(-42, 52);
      p.closePath();
    };
    c.save();
    c.translate(1.5, 2);
    path(c, "rgba(20,10,30,0.2)", cloth);
    c.restore();
    path(c, lin(c, -42, 0, 42, 0, ["#a3101c", "#d8222e", "#b3121f", "#8e0f1a"]), cloth);
    line(c, "#e8b53a", 1.2, (p) => {
      p.rect(-38, 4, 76, 38);
    });
    // The lion: mane, face, brows, eyes, nose, mouth, horn.
    const cy = 24;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      ell(c, Math.cos(a) * 15, cy + Math.sin(a) * 13, 4.5, 3.5, i % 2 ? "#f2c94c" : "#2fa35a", a);
    }
    ell(c, 0, cy, 14, 12.5, ballFill(c, 0, cy, 14, "#f2913a", 0.25));
    ell(c, 0, cy - 9, 6, 3, "#f4efe6");
    for (const s of [-1, 1]) {
      ell(c, s * 6, cy - 4.5, 5.5, 2.2, "#ffffff", s * 0.2);
      ell(c, s * 5.5, cy - 1, 3.6, 3.6, "#ffffff");
      ell(c, s * 5.5, cy - 0.6, 2.1, 2.1, "#1d1724");
      glint(c, s * 5.5 - 0.7, cy - 1.6, 0.7);
    }
    ell(c, 0, cy + 3, 3.4, 2.4, "#c8202e");
    path(c, "#7d0c16", (p) => {
      p.moveTo(-8, cy + 6);
      p.quadraticCurveTo(0, cy + 13, 8, cy + 6);
      p.quadraticCurveTo(0, cy + 9, -8, cy + 6);
    });
    c.fillStyle = "#ffffff";
    for (let i = -3; i <= 3; i++) c.fillRect(i * 2 - 0.6, cy + 6.6, 1.2, 1.4);
    path(c, lin(c, 0, cy - 22, 0, cy - 12, ["#ffe08a", "#c8901e"]), (p) => {
      p.moveTo(-2.5, cy - 12);
      p.quadraticCurveTo(0, cy - 22, 2.5, cy - 12);
      p.closePath();
    });
    glint(c, -7, cy - 7, 3, 1.6, 0.35);
    // Gold tassels at the points.
    for (const x of [-42, -18, 6, 30]) {
      line(c, "#d4a017", 0.7, (p) => {
        p.moveTo(x, 52);
        p.lineTo(x, 56);
      });
    }
  },
};

/** A kumquat tree in a red pot with a gold band. */
const kumquat: PropDef = {
  bounds: { x: -30, y: -76, w: 60, h: 80 },
  foot: { x: -20, y: -12, w: 40, h: 14 },
  still: (c) => {
    contact(c, 0, 0, 24, 5, 0.32);
    path(c, lin(c, -16, 0, 16, 0, ["#8e0f1a", "#d8222e", "#7d0c16"]), (p) => {
      p.moveTo(-16, -20);
      p.lineTo(16, -20);
      p.quadraticCurveTo(15, -6, 11, 0);
      p.quadraticCurveTo(0, 2, -11, 0);
      p.quadraticCurveTo(-15, -6, -16, -20);
      p.closePath();
    });
    rr(c, -17.5, -22, 35, 4.5, 2, lin(c, -17, 0, 17, 0, ["#9a6a12", "#f2cf63", "#a8781a"]));
    ell(c, 0, -10, 4.5, 4.5, lin(c, -4, -14, 4, -6, ["#ffe08a", "#c8901e"]));
    ell(c, 0, -10, 2.6, 2.6, "#b3121f");
    rr(c, -1.5, -32, 3, 12, 1, "#6b4423");
    // The canopy: clusters of leaves, dark at the back, light at the front.
    const clusters: [number, number, number][] = [
      [0, -50, 22],
      [-13, -44, 13],
      [13, -45, 13],
      [-6, -62, 12],
      [8, -60, 12],
      [0, -38, 12],
    ];
    for (const [x, y, r] of clusters) ell(c, x + 1.5, y + 2, r, r * 0.9, "rgba(10,40,20,0.3)");
    for (const [x, y, r] of clusters) ell(c, x, y, r, r * 0.88, ballFill(c, x, y, r, "#2f7d4a", 0.2));
    for (let i = 0; i < 26; i++) {
      const a = i * 2.399;
      const d = 6 + (i % 5) * 3.4;
      leaf(c, Math.cos(a) * d * 0.9, -50 + Math.sin(a) * d * 0.8, a + 1, 5.5, 1.8, i % 3 ? "#4fa66b" : "#3a8f55");
    }
    const fruit: [number, number][] = [
      [-12, -52],
      [6, -58],
      [14, -44],
      [-4, -40],
      [-17, -40],
      [2, -48],
      [10, -32],
      [-9, -63],
      [17, -54],
      [-1, -66],
    ];
    for (const [x, y] of fruit) {
      ball(c, x, y, 2.9, "#f39c12");
      glint(c, x - 0.9, y - 1, 0.8);
    }
    // Two small red envelopes hung in the branches.
    for (const [x, y] of [
      [-10, -36],
      [12, -64],
    ] as const) {
      rr(c, x - 2.6, y, 5.2, 7.4, 0.8, "#d8222e");
      ell(c, x, y + 4, 1.2, 1.2, "#f2c94c");
    }
  },
};

// ---------------------------------------------------------------------------------------------
// Ramadan, Idulfitri, Iduladha
// ---------------------------------------------------------------------------------------------

const BRASS: Stops = ["#7a5418", "#e8c26a", "#b8861c", "#6d4a12"];

/** A Ramadan lantern (fanous): dome, glass panels with a cut-out frame, cone. Hook at the origin; `k` its size. */
function fanousBody(c: C, k = 1) {
  cord(c, 5 * k);
  c.save();
  c.scale(k, k);
  ell(c, 0, 4.5, 2.2, 2.2, "#b8861c");
  // Dome.
  path(c, lin(c, -9, 0, 9, 0, BRASS), (p) => {
    p.moveTo(-9, 15);
    p.quadraticCurveTo(-8, 7, 0, 6);
    p.quadraticCurveTo(8, 7, 9, 15);
    p.closePath();
  });
  rr(c, -10.5, 14, 21, 3, 1.4, lin(c, -10, 0, 10, 0, BRASS));
  // Glass: three panels seen, the middle one lit.
  const glass = c.createLinearGradient(-9, 0, 9, 0);
  glass.addColorStop(0, "#b8862a");
  glass.addColorStop(0.3, "#ffd77a");
  glass.addColorStop(0.5, "#fff2c4");
  glass.addColorStop(0.7, "#ffd77a");
  glass.addColorStop(1, "#b8862a");
  path(c, glass, (p) => {
    p.moveTo(-9, 17);
    p.lineTo(9, 17);
    p.lineTo(7, 33);
    p.lineTo(-7, 33);
    p.closePath();
  });
  // The frame: panel edges and a pointed-arch fretwork.
  line(c, "#7a5418", 1, (p) => {
    p.moveTo(-3.2, 17);
    p.lineTo(-2.6, 33);
    p.moveTo(3.2, 17);
    p.lineTo(2.6, 33);
  });
  line(c, "rgba(122,84,24,0.85)", 0.7, (p) => {
    for (const x of [-6, 0, 6]) {
      p.moveTo(x - 2, 25);
      p.quadraticCurveTo(x - 2, 20, x, 19);
      p.quadraticCurveTo(x + 2, 20, x + 2, 25);
    }
    p.moveTo(-8, 28);
    p.lineTo(8, 28);
  });
  rr(c, -8.5, 32.5, 17, 3, 1.4, lin(c, -8, 0, 8, 0, BRASS));
  path(c, lin(c, -6, 0, 6, 0, BRASS), (p) => {
    p.moveTo(-6, 35.5);
    p.lineTo(6, 35.5);
    p.lineTo(0, 42);
    p.closePath();
  });
  ell(c, 0, 42.5, 1.4, 1.4, "#b8861c");
  glint(c, -5.5, 10, 1.8, 1, 0.55);
  c.restore();
}

const fanous: PropDef = {
  bounds: { x: -12, y: -3, w: 24, h: 50 },
  body: (c) => fanousBody(c),
  motion: swayMotion(0.06, 0.9),
  live: (c, t, seed) => {
    c.globalAlpha = 0.35 + 0.25 * flicker(t, seed);
    ell(c, 0, 25, 3.2, 5, "#fff6d0");
    c.globalAlpha = 1;
  },
  lights: () => [{ x: 0, y: 25, r: 30, colour: "#ffc46b", a: 0.5, mode: "flicker" }],
};

/** A crescent with a star hanging in its arms. */
const crescentStar: PropDef = {
  bounds: { x: -17, y: -3, w: 34, h: 42 },
  body: (c) => {
    cord(c, 6, "rgba(160,130,60,0.8)");
    const cy = 20;
    c.save();
    c.beginPath();
    c.arc(0, cy, 13, 0, TAU);
    c.arc(5.5, cy - 3.5, 11, 0, TAU, true);
    c.fillStyle = lin(c, -13, cy - 13, 8, cy + 13, ["#fff3b0", "#f2c94c", "#b8861c"]);
    c.fill("nonzero");
    c.restore();
    line(c, "rgba(160,110,20,0.5)", 0.6, (p) => {
      p.arc(0, cy, 13, 0.9, 5.2);
    });
    line(c, "rgba(200,160,60,0.8)", 0.6, (p) => {
      p.moveTo(6, cy - 10);
      p.lineTo(6, cy - 2);
    });
    path(c, lin(c, 1, cy - 2, 11, cy + 8, ["#fff3b0", "#e8b53a"]), (p) => starPath(p, 6, cy + 2.5, 4.6));
    glint(c, -8, cy - 5, 2, 1.1, 0.6);
  },
  motion: swayMotion(0.06, 0.8),
  lights: () => [{ x: 0, y: 20, r: 24, colour: "#ffe08a", a: 0.3, mode: "steady" }],
};

/** A banner with a mosque at dusk. `variant` 0 night blue (Ramadan), 1 green (Idulfitri, Iduladha). */
const mosqueBanner: PropDef = {
  bounds: { x: -58, y: -4, w: 116, h: 60 },
  variants: 2,
  still: (c, v) => {
    const sky = v === 0 ? ["#1b2550", "#36508f", "#6a6fae"] : ["#0f4a36", "#1f8a5b", "#58b78a"];
    rr(c, -56, -1.5, 112, 3.4, 1.7, lin(c, 0, -1.5, 0, 2, ["#f2cf63", "#9a6a12"]));
    ball(c, -57, 0, 3, "#d4a017");
    ball(c, 57, 0, 3, "#d4a017");
    const cloth = (p: C) => {
      p.moveTo(-50, 1);
      p.lineTo(50, 1);
      p.lineTo(50, 44);
      for (let i = 0; i < 10; i++) {
        const x0 = 50 - i * 10;
        p.quadraticCurveTo(x0 - 5, 52, x0 - 10, 44);
      }
      p.closePath();
    };
    c.save();
    c.translate(1.5, 2);
    path(c, "rgba(20,10,30,0.22)", cloth);
    c.restore();
    path(c, lin(c, 0, 1, 0, 48, sky), cloth);
    // Stars and a crescent moon.
    for (let i = 0; i < 12; i++) ell(c, -44 + ((i * 37) % 88), 6 + ((i * 13) % 14), 0.7, 0.7, "rgba(255,246,210,0.85)");
    c.save();
    c.beginPath();
    c.arc(36, 12, 5, 0, TAU);
    c.arc(38.5, 10.5, 4.2, 0, TAU, true);
    c.fillStyle = "#ffe9a8";
    c.fill();
    c.restore();
    // The mosque in silhouette, lit windows.
    const ink = v === 0 ? "#141a36" : "#0b3326";
    path(c, ink, (p) => {
      p.moveTo(-46, 44);
      p.lineTo(-46, 22);
      p.lineTo(-44.5, 16);
      p.lineTo(-43, 22);
      p.lineTo(-43, 32);
      p.lineTo(-30, 32);
      p.quadraticCurveTo(-30, 24, -22, 22);
      p.quadraticCurveTo(-14, 24, -14, 32);
      p.lineTo(-12, 32);
      p.lineTo(-12, 26);
      p.bezierCurveTo(-12, 14, 0, 14, 0, 6);
      p.bezierCurveTo(0, 14, 12, 14, 12, 26);
      p.lineTo(12, 32);
      p.lineTo(14, 32);
      p.quadraticCurveTo(14, 24, 22, 22);
      p.quadraticCurveTo(30, 24, 30, 32);
      p.lineTo(43, 32);
      p.lineTo(43, 22);
      p.lineTo(44.5, 16);
      p.lineTo(46, 22);
      p.lineTo(46, 44);
      p.closePath();
    });
    line(c, ink, 0.8, (p) => {
      p.moveTo(0, 6);
      p.lineTo(0, 2.5);
    });
    ell(c, 0, 2.2, 1.2, 1.2, "#f2c94c");
    c.fillStyle = "#ffd77a";
    for (const x of [-38, -22, -6, 6, 22, 38]) {
      c.beginPath();
      c.moveTo(x - 1.6, 40);
      c.lineTo(x - 1.6, 36);
      c.quadraticCurveTo(x, 33.5, x + 1.6, 36);
      c.lineTo(x + 1.6, 40);
      c.fill();
    }
    line(c, "#e8b53a", 1.1, (p) => p.rect(-47, 3.5, 94, 40));
  },
};

/** Three ketupat on palm-leaf tails, woven green. */
function ketupatOne(c: C, x: number, y: number, s: number) {
  const r = 7 * s;
  const diamond = (p: C) => {
    p.moveTo(x, y - r);
    p.lineTo(x + r, y);
    p.lineTo(x, y + r);
    p.lineTo(x - r, y);
    p.closePath();
  };
  c.save();
  c.translate(1, 1.2);
  path(c, "rgba(20,10,30,0.18)", diamond);
  c.restore();
  path(c, lin(c, x - r, y - r, x + r, y + r, ["#cfe07a", "#8fb43a", "#5f8a22"]), diamond);
  c.save();
  c.beginPath();
  diamond(c);
  c.clip();
  // The weave: strips crossing on the diagonals, alternately lit.
  for (let i = -3; i <= 3; i++) {
    c.fillStyle = i % 2 ? "rgba(255,255,200,0.28)" : "rgba(40,70,10,0.22)";
    c.save();
    c.translate(x, y);
    c.rotate(Math.PI / 4);
    c.fillRect(i * r * 0.32 - r * 0.14, -r * 1.5, r * 0.28, r * 3);
    c.restore();
  }
  c.restore();
  line(c, "rgba(60,90,20,0.6)", 0.6, diamond);
  for (const side of [-1, 1])
    path(c, lin(c, x, y + r, x + side * 4, y + r + 10, ["#9fc24a", "#5f8a22"]), (p) => {
      p.moveTo(x - 0.8, y + r - 1);
      p.quadraticCurveTo(x + side * 3, y + r + 5, x + side * 2.5, y + r + 11 * s);
      p.quadraticCurveTo(x + side * 1.2, y + r + 5, x + 0.8, y + r - 1);
    });
  glint(c, x - r * 0.35, y - r * 0.3, 1.4 * s, 0.9 * s, 0.4);
}

const ketupat: PropDef = {
  bounds: { x: -19, y: -3, w: 38, h: 52 },
  still: (c) => {
    line(c, "rgba(120,140,60,0.9)", 0.8, (p) => {
      p.moveTo(0, -2);
      p.lineTo(-10, 12);
      p.moveTo(0, -2);
      p.lineTo(0, 22);
      p.moveTo(0, -2);
      p.lineTo(10, 10);
    });
    ell(c, 0, -2, 1.4, 1.4, "#8a7a5a");
    ketupatOne(c, -10, 18, 0.9);
    ketupatOne(c, 10, 16, 0.9);
    ketupatOne(c, 0, 30, 1.05);
  },
};

/** A floor lantern: a big fanous on the floor with a small one beside it. */
const floorLantern: PropDef = {
  bounds: { x: -24, y: -62, w: 48, h: 66 },
  foot: { x: -20, y: -8, w: 40, h: 10 },
  still: (c) => {
    contact(c, 0, 0, 22, 4.5, 0.3);
    c.save();
    c.translate(-4, -62);
    fanousBody(c, 1.4);
    c.restore();
    c.save();
    c.translate(14, -28);
    fanousBody(c, 0.68);
    c.restore();
  },
  live: (c, t, seed) => {
    c.globalAlpha = 0.4 + 0.25 * flicker(t, seed);
    ell(c, -4, -62 + 25 * 1.4, 4.4, 6.6, "#fff6d0");
    ell(c, 14, -28 + 25 * 0.68, 2.2, 3.4, "#fff6d0");
    c.globalAlpha = 1;
  },
  lights: () => [
    { x: -4, y: -27, r: 40, colour: "#ffc46b", a: 0.5, mode: "flicker" },
    { x: 14, y: -11, r: 20, colour: "#ffc46b", a: 0.4, mode: "flicker" },
  ],
};

/** A bedug: the big mosque drum on its wooden stand, beaten for takbiran. */
const bedug: PropDef = {
  bounds: { x: -32, y: -54, w: 64, h: 58 },
  foot: { x: -28, y: -10, w: 56, h: 12 },
  still: (c) => {
    contact(c, 0, 0, 30, 5, 0.32);
    // Stand legs.
    for (const s of [-1, 1]) {
      rr(c, s * 20 - 2.5, -26, 5, 26, 1.5, lin(c, 0, -26, 0, 0, ["#8a5a2b", "#5e3a1c"]));
    }
    rr(c, -24, -8, 48, 3.5, 1.5, "#6d4423");
    // The barrel, lying on its side, its skin facing left.
    rr(c, -22, -50, 44, 30, 9, lin(c, 0, -50, 0, -20, ["#c48a4f", "#9a6536", "#6d4423"]));
    line(c, "rgba(60,30,10,0.45)", 1.2, (p) => {
      for (const x of [-12, 0, 12]) {
        p.moveTo(x, -49);
        p.quadraticCurveTo(x + 2, -35, x, -21);
      }
    });
    c.fillStyle = "#d4a017";
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.arc(-17, -46 + i * 4.8, 0.9, 0, TAU);
      c.fill();
    }
    ell(c, -22, -35, 6.5, 15, lin(c, -28, 0, -16, 0, ["#d9c19a", "#efe2c4", "#c9ae82"]));
    line(c, "rgba(90,60,30,0.5)", 0.8, (p) => p.ellipse(-22, -35, 6.5, 15, 0, 0, TAU));
    glint(c, -24, -42, 1.6, 3.4, 0.35);
    // A beater resting against it.
    line(c, "#5e3a1c", 2.2, (p) => {
      p.moveTo(14, -6);
      p.lineTo(26, -30);
    });
    ell(c, 26.5, -31, 3.2, 3.2, "#7a4a24");
  },
};

// ---------------------------------------------------------------------------------------------
// Easter, Kartini, Waisak
// ---------------------------------------------------------------------------------------------

const PASTELS = ["#f7b2d9", "#9fd8f5", "#fff08a", "#b8f2b0", "#d6b8ff"];

function egg(c: C, x: number, y: number, s: number, colour: string, pattern: number) {
  const rx = 4.4 * s;
  const ry = 5.6 * s;
  ell(c, x, y, rx, ry, ballFill(c, x, y, ry, colour, 0.22));
  c.save();
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.clip();
  const band = mix(colour, "#ffffff", 0.65);
  if (pattern === 0) {
    c.fillStyle = band;
    c.fillRect(x - rx, y - 1 * s, rx * 2, 2 * s);
  } else if (pattern === 1) {
    line(c, band, 1.1 * s, (p) => {
      p.moveTo(x - rx, y);
      for (let i = 0; i < 5; i++) p.lineTo(x - rx + (i + 0.5) * ((rx * 2) / 5), y + (i % 2 ? -1.6 : 1.6) * s);
    });
  } else {
    c.fillStyle = band;
    for (const [dx, dy] of [
      [-1.6, -2.2],
      [1.8, -0.4],
      [-1, 2],
      [2, 3],
    ] as const) {
      c.beginPath();
      c.arc(x + dx * s, y + dy * s, 0.9 * s, 0, TAU);
      c.fill();
    }
  }
  c.restore();
  glint(c, x - rx * 0.4, y - ry * 0.45, 1.2 * s);
}

const eggBasket: PropDef = {
  bounds: { x: -25, y: -42, w: 50, h: 46 },
  foot: { x: -22, y: -10, w: 44, h: 12 },
  still: (c) => {
    contact(c, 0, 0, 24, 4.5, 0.3);
    // Handle behind.
    line(c, "#8a5a2b", 2.6, (p) => {
      p.moveTo(-17, -16);
      p.bezierCurveTo(-17, -46, 17, -46, 17, -16);
    });
    line(c, "#b07b4f", 1.2, (p) => {
      p.moveTo(-17, -17);
      p.bezierCurveTo(-17, -45, 17, -45, 17, -17);
    });
    // Grass and eggs.
    for (let i = 0; i < 9; i++)
      leaf(c, -15 + i * 3.8, -16, -Math.PI / 2 + ((i % 3) - 1) * 0.5, 7, 1.2, i % 2 ? "#7cc26a" : "#5fa84f");
    egg(c, -10, -20, 1, PASTELS[0]!, 1);
    egg(c, 10, -21, 1, PASTELS[2]!, 2);
    egg(c, 0, -23, 1.05, PASTELS[1]!, 0);
    egg(c, -3, -17, 0.9, PASTELS[4]!, 2);
    // Woven basket.
    path(c, lin(c, -20, 0, 20, 0, ["#8a5a2b", "#c99a68", "#7a4a24"]), (p) => {
      p.moveTo(-21, -17);
      p.lineTo(21, -17);
      p.quadraticCurveTo(19, -2, 14, 0);
      p.quadraticCurveTo(0, 2, -14, 0);
      p.quadraticCurveTo(-19, -2, -21, -17);
      p.closePath();
    });
    line(c, "rgba(70,40,15,0.4)", 0.8, (p) => {
      for (const y of [-12, -7, -3]) {
        p.moveTo(-19, y);
        p.quadraticCurveTo(0, y + 2, 19, y);
      }
      for (let x = -16; x <= 16; x += 4) {
        p.moveTo(x, -16);
        p.lineTo(x * 0.8, -1);
      }
    });
    rr(c, -22, -19, 44, 4, 2, lin(c, 0, -19, 0, -15, ["#d4a776", "#a0703f"]));
    bow(c, 15, -15, 3.2, "#e0457b");
  },
};

const bunny: PropDef = {
  bounds: { x: -17, y: -48, w: 34, h: 52 },
  foot: { x: -14, y: -8, w: 28, h: 10 },
  variants: 2,
  still: (c, v) => {
    const fur = v === 0 ? "#f4f1ea" : "#c9b39a";
    contact(c, 0, 0, 15, 3.5, 0.3);
    ell(c, 10, -10, 4, 4, "#ffffff");
    ell(c, 0, -12, 12, 11, ballFill(c, 0, -12, 12, fur, 0.1));
    ell(c, -5, -1.5, 5, 2.4, shade(fur, -0.06));
    ell(c, 5, -1.5, 5, 2.4, shade(fur, -0.06));
    // Head and ears.
    for (const s of [-1, 1]) {
      c.save();
      c.translate(s * 3.5, -30);
      c.rotate(s * 0.18);
      ell(c, 0, -9, 3.4, 10, ballFill(c, 0, -9, 10, fur, 0.1));
      ell(c, 0, -9, 1.7, 7.5, "#f4b6c6");
      c.restore();
    }
    ell(c, 0, -27, 9, 8, ballFill(c, 0, -27, 9, fur, 0.12));
    for (const s of [-1, 1]) {
      ell(c, s * 3.3, -28, 1.4, 1.7, "#2b2233");
      glint(c, s * 3.3 - 0.4, -28.6, 0.45);
      ell(c, s * 5.2, -24.5, 1.8, 1.1, "rgba(244,150,170,0.5)");
    }
    ell(c, 0, -25, 1.3, 0.9, "#e58aa0");
    line(c, "rgba(90,70,60,0.6)", 0.5, (p) => {
      p.moveTo(0, -24.2);
      p.lineTo(0, -23);
      for (const s of [-1, 1]) {
        p.moveTo(s * 1.5, -24.5);
        p.lineTo(s * 7, -25.5);
        p.moveTo(s * 1.5, -24);
        p.lineTo(s * 7, -23);
      }
    });
  },
};

const tulips: PropDef = {
  bounds: { x: -17, y: -50, w: 34, h: 54 },
  foot: { x: -12, y: -9, w: 24, h: 11 },
  variants: 2,
  still: (c, v) => {
    pottedBase(c, 18, 14, v === 0 ? "#6fa8dc" : "#e8e2d4");
    const stems = [
      [-9, -40, "#f7b2d9"],
      [-3, -46, "#e0457b"],
      [3, -43, "#fff08a"],
      [9, -38, "#d6b8ff"],
      [0, -34, "#ff8a5a"],
    ] as const;
    for (const [x, y] of stems)
      line(c, "#4e8b3a", 1.1, (p) => {
        p.moveTo(x * 0.4, -14);
        p.quadraticCurveTo(x * 0.7, (y - 14) / 2, x, y + 4);
      });
    leaf(c, -2, -14, -2.0, 16, 3, "#5f9e4a");
    leaf(c, 2, -14, -1.1, 15, 3, "#4e8b3a");
    for (const [x, y, colour] of stems) {
      path(c, lin(c, x - 4, y - 5, x + 4, y + 5, [shade(colour, 0.15), colour, shade(colour, -0.2)]), (p) => {
        p.moveTo(x - 4, y - 4);
        p.lineTo(x - 2, y - 1);
        p.lineTo(x, y - 5);
        p.lineTo(x + 2, y - 1);
        p.lineTo(x + 4, y - 4);
        p.quadraticCurveTo(x + 4.5, y + 4, x, y + 5);
        p.quadraticCurveTo(x - 4.5, y + 4, x - 4, y - 4);
        p.closePath();
      });
    }
  },
};

/** A ring of leaves and flowers; pastel for Easter, jasmine and roses for Kartini. */
const flowerWreath: PropDef = {
  bounds: { x: -17, y: -3, w: 34, h: 40 },
  variants: 2,
  still: (c, v) => {
    cord(c, 6);
    const cy = 19;
    c.save();
    c.beginPath();
    c.arc(0, cy, 13, 0, TAU);
    c.arc(0, cy, 7.5, 0, TAU, true);
    c.fillStyle = ballFill(c, 0, cy, 13, "#5b8c3a", 0.12);
    c.fill();
    c.restore();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      leaf(c, Math.cos(a) * 10, cy + Math.sin(a) * 10, a + 1.4, 6, 1.8, i % 2 ? "#6fa84f" : "#4e8b3a");
    }
    const flowers =
      v === 0
        ? ["#f7b2d9", "#ffffff", "#fff08a", "#9fd8f5", "#d6b8ff", "#ffffff"]
        : ["#ffffff", "#c8204a", "#ffffff", "#e0457b", "#ffffff", "#c8204a"];
    flowers.forEach((colour, i) => {
      const a = (i / flowers.length) * TAU + 0.3;
      const x = Math.cos(a) * 10.2;
      const y = cy + Math.sin(a) * 10.2;
      for (let j = 0; j < 5; j++) {
        const b = (j / 5) * TAU + a;
        ell(
          c,
          x + Math.cos(b) * 2,
          y + Math.sin(b) * 2,
          1.8,
          1.8,
          ballFill(c, x + Math.cos(b) * 2, y + Math.sin(b) * 2, 1.8, colour, 0.12),
        );
      }
      ell(c, x, y, 1.2, 1.2, "#f2c94c");
    });
    bow(c, 0, cy + 12, 3.6, v === 0 ? "#9fd8f5" : "#b5487a");
  },
};

/** A vase of flowers; Kartini's jasmine and roses. */
const vase: PropDef = {
  bounds: { x: -15, y: -58, w: 30, h: 62 },
  foot: { x: -11, y: -8, w: 22, h: 10 },
  still: (c) => {
    contact(c, 0, 0, 12, 3.5, 0.3);
    for (const [x, y] of [
      [-7, -44],
      [0, -52],
      [7, -46],
      [-3, -38],
      [5, -36],
    ] as const)
      line(c, "#4e8b3a", 1, (p) => {
        p.moveTo(0, -22);
        p.quadraticCurveTo(x * 0.5, (y - 22) / 2 - 10, x, y);
      });
    leaf(c, 0, -26, -2.3, 12, 2.6, "#5f9e4a");
    leaf(c, 0, -26, -0.8, 12, 2.6, "#4e8b3a");
    for (const [x, y, colour] of [
      [-7, -44, "#ffffff"],
      [0, -52, "#c8204a"],
      [7, -46, "#ffffff"],
      [-3, -38, "#e0457b"],
      [5, -36, "#ffffff"],
    ] as const) {
      for (let j = 0; j < 5; j++) {
        const b = (j / 5) * TAU;
        ell(c, x + Math.cos(b) * 2.4, y + Math.sin(b) * 2.4, 2.2, 2.2, ballFill(c, x, y, 3, colour, 0.15));
      }
      ell(c, x, y, 1.4, 1.4, colour === "#ffffff" ? "#f2c94c" : shade(colour, -0.2));
    }
    // A glazed blue-and-white vase.
    path(c, lin(c, -10, 0, 10, 0, ["#2c5486", "#5b8fd0", "#24406a"]), (p) => {
      p.moveTo(-4, -24);
      p.lineTo(4, -24);
      p.quadraticCurveTo(4, -19, 9, -14);
      p.quadraticCurveTo(12, -6, 6, 0);
      p.lineTo(-6, 0);
      p.quadraticCurveTo(-12, -6, -9, -14);
      p.quadraticCurveTo(-4, -19, -4, -24);
      p.closePath();
    });
    line(c, "rgba(255,255,255,0.6)", 0.8, (p) => {
      p.moveTo(-8, -10);
      p.quadraticCurveTo(0, -6, 8, -10);
    });
    rr(c, -5, -26, 10, 3, 1.4, "#5b8fd0");
    glint(c, -5, -14, 1.3, 3.5, 0.45);
  },
};

/** A batik cloth hung from a bamboo rod: kawung circles in sogan brown and indigo. */
const batikBanner: PropDef = {
  bounds: { x: -44, y: -4, w: 88, h: 58 },
  still: (c) => {
    rr(c, -44, -2, 88, 4, 2, lin(c, 0, -2, 0, 2, ["#e2c27a", "#a8823a"]));
    line(c, "rgba(120,90,40,0.6)", 0.6, (p) => {
      for (const x of [-26, 0, 26]) {
        p.moveTo(x, -2);
        p.lineTo(x, 2);
      }
    });
    const cloth = (p: C) => {
      p.moveTo(-38, 1);
      p.lineTo(38, 1);
      p.quadraticCurveTo(39, 26, 38, 50);
      p.lineTo(-38, 50);
      p.quadraticCurveTo(-39, 26, -38, 1);
      p.closePath();
    };
    c.save();
    c.translate(1.5, 2);
    path(c, "rgba(20,10,30,0.2)", cloth);
    c.restore();
    path(c, lin(c, -38, 0, 38, 0, ["#6e4424", "#8a5a30", "#6e4424"]), cloth);
    c.save();
    c.beginPath();
    cloth(c);
    c.clip();
    for (let gy = 0; gy < 6; gy++)
      for (let gx = 0; gx < 9; gx++) {
        const x = -36 + gx * 9 + (gy % 2) * 4.5;
        const y = 6 + gy * 8.6;
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU + Math.PI / 4;
          ell(c, x + Math.cos(a) * 2.4, y + Math.sin(a) * 2.4, 2.4, 1.3, i % 2 ? "#e9d3a6" : "#d9bd84", a);
        }
        ell(c, x, y, 0.9, 0.9, "#2b3f6a");
      }
    c.restore();
    c.fillStyle = "#2b3f6a";
    c.fillRect(-38, 44, 76, 4);
    c.fillStyle = "#e9d3a6";
    for (let x = -36; x < 38; x += 4) c.fillRect(x, 45.4, 2, 1.2);
    line(c, "rgba(255,240,200,0.2)", 2, (p) => {
      p.moveTo(-30, 4);
      p.lineTo(-30, 48);
    });
  },
};

/** A hanging lotus lantern, pink petals round a warm light. */
const lotusLantern: PropDef = {
  bounds: { x: -16, y: -3, w: 32, h: 42 },
  body: (c) => {
    cord(c, 10, "rgba(160,130,60,0.8)");
    const cy = 24;
    // Back petals, then front petals, each a pointed leaf with a pink to white gradient.
    for (const [a, len, colour] of [
      [-2.2, 13, "#f7a8cf"],
      [-0.95, 13, "#f7a8cf"],
      [-1.57, 14, "#fbc4dd"],
      [-2.7, 11, "#f290bf"],
      [-0.45, 11, "#f290bf"],
    ] as const)
      leaf(
        c,
        0,
        cy + 6,
        a,
        len,
        4.2,
        lin(c, 0, cy + 6, Math.cos(a) * len, cy + 6 + Math.sin(a) * len, [shade(colour, -0.1), "#fff3f8"]),
      );
    ell(c, 0, cy + 6.5, 10, 3.4, lin(c, -10, 0, 10, 0, ["#5f9e4a", "#8fc46a", "#4e8b3a"]));
    for (const [a, len] of [
      [-2.0, 10],
      [-1.15, 10],
    ] as const)
      leaf(c, 0, cy + 6, a, len, 3.6, lin(c, 0, cy + 6, 0, cy - 4, ["#f290bf", "#fff6fa"]));
    rr(c, -1.6, cy + 9, 3.2, 4, 1, "#d4a017");
    line(c, "#d4a017", 0.6, (p) => {
      p.moveTo(0, cy + 12);
      p.lineTo(0, cy + 16);
    });
  },
  motion: bobMotion(2, 0.7, 0.05),
  lights: () => [{ x: 0, y: 26, r: 28, colour: "#ffd27a", a: 0.45, mode: "flicker" }],
};

/** A lotus lamp: a brass bowl, a lotus and a small flame. */
const lotusLamp: PropDef = {
  bounds: { x: -17, y: -36, w: 34, h: 40 },
  foot: { x: -14, y: -8, w: 28, h: 10 },
  still: (c) => {
    contact(c, 0, 0, 15, 3.5, 0.3);
    path(c, lin(c, -13, 0, 13, 0, BRASS), (p) => {
      p.moveTo(-13, -8);
      p.lineTo(13, -8);
      p.quadraticCurveTo(10, 0, 0, 0);
      p.quadraticCurveTo(-10, 0, -13, -8);
      p.closePath();
    });
    ell(c, 0, -8, 13, 2.6, "#e8c26a");
    for (const [a, len, colour] of [
      [-2.6, 11, "#f290bf"],
      [-0.55, 11, "#f290bf"],
      [-2.1, 13, "#f7a8cf"],
      [-1.05, 13, "#f7a8cf"],
      [-1.57, 12, "#fbc4dd"],
    ] as const)
      leaf(
        c,
        0,
        -9,
        a,
        len,
        4,
        lin(c, 0, -9, Math.cos(a) * len, -9 + Math.sin(a) * len, [shade(colour, -0.08), "#fff6fa"]),
      );
    rr(c, -2.2, -20, 4.4, 6, 1.4, "#f6ecd6");
  },
  live: (c, t, seed) => flame(c, 0, -20.5, 2.2, flicker(t, seed), Math.sin(t * 1.7) * 0.2),
  lights: () => [{ x: 0, y: -24, r: 26, colour: "#ffc46b", a: 0.55, mode: "flicker" }],
};

// ---------------------------------------------------------------------------------------------
// Valentine, New Year
// ---------------------------------------------------------------------------------------------

/** A glossy hanging heart. `variant` picks the red. */
const HEART_REDS = ["#e0457b", "#c8102e", "#ff7aa8"];
const heart: PropDef = {
  bounds: { x: -14, y: -3, w: 28, h: 36 },
  variants: 3,
  body: (c, v) => {
    const colour = HEART_REDS[v % 3]!;
    cord(c, 10, "rgba(200,120,150,0.8)");
    c.save();
    c.translate(1, 1.5);
    path(c, "rgba(40,10,20,0.18)", (p) => heartPath(p, 0, 20, 11));
    c.restore();
    path(c, ballFill(c, 0, 18, 13, colour, 0.25), (p) => heartPath(p, 0, 20, 11));
    line(c, rgba(shade(colour, -0.25), 0.6), 0.6, (p) => heartPath(p, 0, 20, 11));
    glint(c, -5, 15, 2.6, 1.5, 0.6);
    glint(c, 5.5, 14.5, 1, 0.7, 0.5);
  },
  motion: (t, seed) => ({ dx: 0, dy: 0, rot: swing(t, seed, 0.1, 0.9) }),
};

function balloonOn(c: C, x: number, y: number, r: number, colour: string, heartShaped: boolean) {
  if (heartShaped) {
    path(c, ballFill(c, x, y - 2, r * 1.2, colour, 0.3), (p) => heartPath(p, x, y, r * 0.95));
    glint(c, x - r * 0.45, y - r * 0.35, r * 0.25, r * 0.16, 0.6);
  } else {
    ell(c, x, y, r * 0.88, r, ballFill(c, x, y, r, colour, 0.32));
    glint(c, x - r * 0.35, y - r * 0.45, r * 0.24, r * 0.32, 0.6);
  }
  path(c, shade(colour, -0.15), (p) => {
    p.moveTo(x - 1.4, y + r + 1.6);
    p.lineTo(x + 1.4, y + r + 1.6);
    p.lineTo(x, y + r - 0.5);
    p.closePath();
  });
}

/** A bunch of balloons tied to a weight. Variant 0 round (New Year), 1 hearts (Valentine). */
const BALLOON_SETS = [
  [
    [-12, -84, "#f2c94c"],
    [1, -98, "#c0c7d0"],
    [13, -86, "#3c64b1"],
    [-4, -72, "#e8b53a"],
  ],
  [
    [-10, -84, "#e0457b"],
    [9, -96, "#c8102e"],
    [3, -72, "#ff9ec0"],
  ],
] as const;
function balloonBunch(c: C, v: number) {
  const set = BALLOON_SETS[v % 2]!;
  line(c, "rgba(120,120,130,0.8)", 0.6, (p) => {
    for (const [dx, dy] of set) {
      p.moveTo(0, -7);
      p.quadraticCurveTo(dx * 0.2 + 3, dy * 0.5, dx, dy + 11);
    }
  });
  for (const [dx, dy, colour] of set) balloonOn(c, dx, dy, 10, colour, v === 1);
}
const balloons: PropDef = {
  bounds: { x: -26, y: -112, w: 52, h: 116 },
  foot: { x: -10, y: -8, w: 20, h: 10 },
  variants: 2,
  still: (c) => {
    contact(c, 0, 0, 10, 3, 0.3);
    rr(c, -6, -7, 12, 7, 2.5, lin(c, -6, 0, 6, 0, ["#6b7178", "#b9c0c8", "#5b6168"]));
    bow(c, 0, -7, 2.6, "#e0457b");
  },
  body: (c, v) => balloonBunch(c, v),
  motion: (t, seed) => ({
    dx: Math.sin(t * 0.6 + seed * 9) * 1.5,
    dy: Math.sin(t * 0.9 + seed * TAU) * 1.5,
    rot: swing(t, seed, 0.03, 0.7),
  }),
  lights: () => [],
};

const star: PropDef = {
  bounds: { x: -15, y: -3, w: 30, h: 36 },
  variants: 2,
  body: (c, v) => {
    const stops = v === 0 ? ["#fff3b0", "#f2c94c", "#b8861c"] : ["#ffffff", "#c0c7d0", "#7f8a96"];
    cord(c, 8, "rgba(160,150,120,0.8)");
    path(c, lin(c, -11, 9, 11, 31, stops), (p) => starPath(p, 0, 20, 11.5, 0.46));
    line(c, "rgba(90,70,20,0.35)", 0.6, (p) => starPath(p, 0, 20, 11.5, 0.46));
    // Bevel: lighter facets on the upper-left arms.
    c.fillStyle = "rgba(255,255,255,0.25)";
    c.beginPath();
    c.moveTo(0, 20);
    c.lineTo(0, 8.5);
    c.lineTo(-3.1, 15.5);
    c.closePath();
    c.moveTo(0, 20);
    c.lineTo(-10.9, 16.4);
    c.lineTo(-5.1, 21.6);
    c.closePath();
    c.fill();
    glint(c, -2.5, 15, 1.6);
  },
  motion: swayMotion(0.12, 0.9),
  lights: () => [{ x: 0, y: 20, r: 20, colour: "#fff0b0", a: 0.22, mode: "twinkle" }],
};

/** A mirror ball turning slowly; its facets catch the light. */
const discoBall: PropDef = {
  bounds: { x: -15, y: -3, w: 30, h: 42 },
  still: (c) => cord(c, 12, "rgba(150,150,160,0.8)"),
  live: (c, t) => {
    const cy = 25;
    const r = 11;
    ell(c, 0, cy, r, r, ballFill(c, 0, cy, r, "#9aa3ad", 0.35));
    c.save();
    c.beginPath();
    c.arc(0, cy, r, 0, TAU);
    c.clip();
    const turn = (t * 0.6) % 1;
    for (let row = -4; row <= 4; row++) {
      const y = cy + row * 2.6;
      const half = Math.sqrt(Math.max(0, r * r - (row * 2.6) ** 2));
      for (let col = 0; col < 10; col++) {
        const u = ((col + turn) / 10) * Math.PI;
        const x = -Math.cos(u) * half;
        const lit = 0.5 + 0.5 * Math.sin(u * 3 + row * 1.3 + t * 2);
        c.fillStyle = `rgba(255,255,255,${0.15 + 0.55 * lit * Math.sin(u)})`;
        c.fillRect(x - 1, y - 1, 2 * Math.max(0.3, Math.sin(u)), 2);
      }
    }
    c.restore();
    rr(c, -2, cy - r - 2.5, 4, 3, 1, "#9aa3ad");
  },
  lights: () => [
    { x: -5, y: 21, r: 10, colour: "#ffffff", a: 0.4, mode: "twinkle" },
    { x: 4, y: 28, r: 8, colour: "#cfe6ff", a: 0.35, mode: "twinkle" },
  ],
};

const roses: PropDef = {
  bounds: { x: -15, y: -64, w: 30, h: 68 },
  foot: { x: -10, y: -8, w: 20, h: 10 },
  still: (c) => {
    contact(c, 0, 0, 11, 3.2, 0.3);
    const heads = [
      [-6, -50],
      [1, -58],
      [7, -49],
      [-1, -44],
    ] as const;
    for (const [x, y] of heads)
      line(c, "#3f7a35", 1, (p) => {
        p.moveTo(0, -24);
        p.quadraticCurveTo(x * 0.4, (y - 24) / 2 - 8, x, y);
      });
    leaf(c, -1, -34, -2.5, 9, 2.4, "#4e8b3a");
    leaf(c, 1, -38, -0.6, 9, 2.4, "#3f7a35");
    for (const [x, y] of heads) {
      ell(c, x, y, 4.2, 3.8, ballFill(c, x, y, 4.2, "#c8102e", 0.25));
      line(c, "rgba(90,0,20,0.55)", 0.6, (p) => {
        p.arc(x, y - 0.2, 2.4, 0.4, 3.9);
        p.moveTo(x + 1.4, y - 0.6);
        p.arc(x, y, 1.2, 0, 4.5);
      });
      glint(c, x - 1.6, y - 1.8, 0.9);
    }
    // A clear glass vase with water.
    rr(c, -7, -24, 14, 24, 4, "rgba(220,235,245,0.45)");
    rr(c, -6, -14, 12, 13, 3, "rgba(150,200,230,0.35)");
    line(c, "rgba(255,255,255,0.7)", 0.8, (p) => {
      p.moveTo(-4.5, -21);
      p.lineTo(-4.5, -5);
    });
    line(c, "rgba(120,140,160,0.5)", 0.6, (p) => p.roundRect(-7, -24, 14, 24, 4));
    rr(c, -8, -15, 16, 3, 1.2, "#e0457b");
  },
};

// ---------------------------------------------------------------------------------------------
// Merdeka
// ---------------------------------------------------------------------------------------------

/** A red-and-white cloth waving from `x0` (its staff) over `w` units. */
function wavingFlag(c: C, x0: number, y0: number, w: number, h: number, t: number, seed: number, amp = 1) {
  const n = 8;
  const wave = (u: number) => Math.sin(u * 5 - t * 4 - seed * 10) * u * 1.8 * amp;
  const top: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    top.push([x0 + u * w, y0 + wave(u)]);
  }
  for (const [half, colour] of [
    [0, "#d8202e"],
    [1, "#f7f5f2"],
  ] as const) {
    c.fillStyle = colour;
    c.beginPath();
    top.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y + half * (h / 2)) : c.lineTo(x, y + half * (h / 2))));
    for (let i = n; i >= 0; i--) {
      const [x, y] = top[i]!;
      c.lineTo(x, y + (half + 1) * (h / 2));
    }
    c.closePath();
    c.fill();
  }
  // Shading in the folds.
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    const slope = Math.cos(u * 5 - t * 4 - seed * 10);
    const [x, y] = top[i]!;
    c.fillStyle = slope > 0 ? `rgba(255,255,255,${slope * 0.16})` : `rgba(40,10,20,${-slope * 0.18})`;
    c.fillRect(x, y, w / n + 0.3, h);
  }
}

const flag: PropDef = {
  bounds: { x: -3, y: -3, w: 32, h: 30 },
  still: (c) => {
    cord(c, 3);
    line(c, "#c0b8a8", 1.4, (p) => {
      p.moveTo(0, 2);
      p.lineTo(0, 26);
    });
    ell(c, 0, 2, 1.8, 1.8, "#e8b53a");
  },
  live: (c, t, seed) => wavingFlag(c, 0.6, 4, 26, 16, t, seed, 0.8),
};

/** A paper fan rosette in red and white. */
const rosette: PropDef = {
  bounds: { x: -15, y: -3, w: 30, h: 38 },
  still: (c) => {
    cord(c, 4);
    const cy = 18;
    for (let i = 0; i < 16; i++) {
      const a0 = (i / 16) * TAU;
      const a1 = ((i + 1) / 16) * TAU;
      path(c, i % 2 ? "#f7f5f2" : "#d8202e", (p) => {
        p.moveTo(0, cy);
        p.lineTo(Math.cos(a0) * 13, cy + Math.sin(a0) * 13);
        p.lineTo(Math.cos(a1) * 12, cy + Math.sin(a1) * 12);
        p.closePath();
      });
    }
    const shadeG = c.createRadialGradient(-4, cy - 4, 2, 0, cy, 13.5);
    shadeG.addColorStop(0, "rgba(255,255,255,0.18)");
    shadeG.addColorStop(1, "rgba(40,10,20,0.22)");
    ell(c, 0, cy, 13, 13, shadeG);
    ell(c, 0, cy, 4, 4, ballFill(c, 0, cy, 4, "#e8b53a", 0.3));
    for (const s of [-1, 1])
      path(c, s < 0 ? "#d8202e" : "#f7f5f2", (p) => {
        p.moveTo(s * 2, cy + 10);
        p.lineTo(s * 5, cy + 19);
        p.lineTo(s * 2.5, cy + 17.5);
        p.lineTo(s * 0.5, cy + 19.5);
        p.closePath();
      });
  },
};

const flagPole: PropDef = {
  bounds: { x: -8, y: -104, w: 42, h: 108 },
  foot: { x: -9, y: -8, w: 18, h: 10 },
  still: (c) => {
    contact(c, 0, 0, 11, 3, 0.32);
    rr(c, -8, -7, 16, 7, 2.5, lin(c, -8, 0, 8, 0, ["#6b7178", "#b9c0c8", "#5b6168"]));
    rr(c, -1.6, -98, 3.2, 92, 1.6, lin(c, -1.6, 0, 1.6, 0, ["#e4e8ec", "#9aa3ab"]));
    ball(c, 0, -100, 2.8, "#e8b53a");
  },
  live: (c, t, seed) => wavingFlag(c, 1.6, -96, 30, 20, t, seed),
};

/** Umbul-umbul: a tall bamboo pole with a long red-and-white streamer curling from its top. */
const umbul: PropDef = {
  bounds: { x: -6, y: -116, w: 32, h: 120 },
  foot: { x: -7, y: -8, w: 14, h: 10 },
  still: (c) => {
    contact(c, 0, 0, 9, 2.8, 0.32);
    rr(c, -1.8, -112, 3.6, 112, 1.8, lin(c, -2, 0, 2, 0, ["#c9a868", "#ecd59e", "#a8863e"]));
    line(c, "rgba(120,90,40,0.5)", 0.6, (p) => {
      for (let y = -100; y < 0; y += 18) {
        p.moveTo(-1.8, y);
        p.lineTo(1.8, y);
      }
    });
  },
  live: (c, t, seed) => {
    // The streamer: a band from the pole top, its free end curling with the breeze.
    const n = 14;
    const pts: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const bend = swing(t - u * 0.8, seed, 0.25, 1.1) * u;
      pts.push([1.8 + Math.sin(bend) * 70 * u + u * 6, -110 + u * 70 * Math.cos(bend)]);
    }
    for (const [half, colour] of [
      [0, "#d8202e"],
      [1, "#f7f5f2"],
    ] as const) {
      c.fillStyle = colour;
      c.beginPath();
      pts.forEach(([x, y], i) => {
        const wdt = 9 * (1 - (i / n) * 0.6);
        const xx = x + half * (wdt / 2);
        if (i === 0) c.moveTo(xx, y);
        else c.lineTo(xx, y);
      });
      for (let i = n; i >= 0; i--) {
        const [x, y] = pts[i]!;
        const wdt = 9 * (1 - (i / n) * 0.6);
        c.lineTo(x + (half + 1) * (wdt / 2), y);
      }
      c.closePath();
      c.fill();
    }
    line(c, "rgba(40,10,20,0.15)", 0.6, (p) =>
      pts.forEach(([x, y], i) => (i ? p.lineTo(x + 4, y) : p.moveTo(x + 4, y))),
    );
  },
};

// ---------------------------------------------------------------------------------------------
// Halloween
// ---------------------------------------------------------------------------------------------

function pumpkinShape(c: C, x: number, y: number, r: number, face: boolean) {
  // y is the bottom. Ribs: overlapping lobes, outer ones darker.
  const cy = y - r * 0.85;
  const lobes = [-0.62, 0.62, -0.32, 0.32, 0];
  for (const k of lobes) {
    const lx = x + k * r;
    ell(
      c,
      lx,
      cy,
      r * 0.52,
      r * 0.85,
      ballFill(
        c,
        lx - r * 0.1,
        cy,
        r * 0.85,
        Math.abs(k) > 0.5 ? "#d9661a" : Math.abs(k) > 0.2 ? "#e8771f" : "#f08a2a",
        0.18,
      ),
    );
  }
  path(c, "#5a6b2a", (p) => {
    p.moveTo(x - 1.5, cy - r * 0.78);
    p.quadraticCurveTo(x - 1, cy - r * 1.15, x + 2.5, cy - r * 1.25);
    p.lineTo(x + 3, cy - r * 1.1);
    p.quadraticCurveTo(x + 1, cy - r * 1, x + 1.5, cy - r * 0.78);
    p.closePath();
  });
  glint(c, x - r * 0.4, cy - r * 0.45, r * 0.16, r * 0.24, 0.35);
  if (!face) return;
  const ink = "#3a1d08";
  path(c, ink, (p) => {
    for (const s of [-1, 1]) {
      p.moveTo(x + s * r * 0.48, cy - r * 0.1);
      p.lineTo(x + s * r * 0.2, cy - r * 0.1);
      p.lineTo(x + s * r * 0.34, cy - r * 0.38);
      p.closePath();
    }
    p.moveTo(x - r * 0.5, cy + r * 0.2);
    p.quadraticCurveTo(x, cy + r * 0.62, x + r * 0.5, cy + r * 0.2);
    p.lineTo(x + r * 0.28, cy + r * 0.3);
    p.lineTo(x + r * 0.16, cy + r * 0.2);
    p.lineTo(x, cy + r * 0.32);
    p.lineTo(x - r * 0.16, cy + r * 0.2);
    p.lineTo(x - r * 0.28, cy + r * 0.3);
    p.closePath();
  });
}

/** The carved face lit from inside, drawn live so the candle flickers. */
function pumpkinGlow(c: C, x: number, y: number, r: number, f: number) {
  const cy = y - r * 0.85;
  const g = c.createRadialGradient(x, cy + r * 0.1, 0, x, cy + r * 0.1, r * 0.7);
  g.addColorStop(0, `rgba(255,236,150,${0.95 * f})`);
  g.addColorStop(1, `rgba(255,140,30,${0.75 * f})`);
  path(c, g, (p) => {
    for (const s of [-1, 1]) {
      p.moveTo(x + s * r * 0.44, cy - r * 0.13);
      p.lineTo(x + s * r * 0.23, cy - r * 0.13);
      p.lineTo(x + s * r * 0.34, cy - r * 0.33);
      p.closePath();
    }
    p.moveTo(x - r * 0.44, cy + r * 0.23);
    p.quadraticCurveTo(x, cy + r * 0.56, x + r * 0.44, cy + r * 0.23);
    p.lineTo(x + r * 0.28, cy + r * 0.27);
    p.lineTo(x + r * 0.16, cy + r * 0.17);
    p.lineTo(x, cy + r * 0.28);
    p.lineTo(x - r * 0.16, cy + r * 0.17);
    p.lineTo(x - r * 0.28, cy + r * 0.27);
    p.closePath();
  });
}

const PUMPKINS = [
  { x: -13, r: 13, face: true },
  { x: 14, r: 9.5, face: true },
  { x: 2, r: 7, face: false, dy: 3 },
] as const;
const pumpkins: PropDef = {
  bounds: { x: -30, y: -40, w: 60, h: 44 },
  foot: { x: -28, y: -12, w: 56, h: 15 },
  still: (c) => {
    contact(c, 0, 0, 30, 5, 0.34);
    for (const k of PUMPKINS) pumpkinShape(c, k.x, "dy" in k ? k.dy : 0, k.r, k.face);
  },
  live: (c, t, seed) => {
    for (const k of PUMPKINS) if (k.face) pumpkinGlow(c, k.x, 0, k.r, flicker(t, seed + k.x * 0.01));
  },
  lights: () =>
    PUMPKINS.filter((k) => k.face).map((k) => ({
      x: k.x,
      y: -k.r * 0.8,
      r: k.r * 2.6,
      colour: "#ff9a3a",
      a: 0.5,
      mode: "flicker" as const,
    })),
};

/** A bat flitting round a spot high on the wall. */
const bat: PropDef = {
  bounds: { x: -16, y: -14, w: 32, h: 26 },
  live: (c, t, seed) => {
    const x = Math.sin(t * 0.7 + seed * 20) * 9 + Math.sin(t * 1.9 + seed * 4) * 3;
    const y = Math.sin(t * 1.1 + seed * 13) * 4;
    const flap = Math.sin(t * 9 + seed * 30);
    c.save();
    c.translate(x, y);
    c.rotate(Math.cos(t * 0.7 + seed * 20) * 0.18);
    const wing = (s: number) => {
      const lift = flap * 5;
      path(c, "#2b2233", (p) => {
        p.moveTo(s * 2, -1);
        p.quadraticCurveTo(s * 8, -4 - lift, s * 14, -2 - lift * 1.2);
        p.quadraticCurveTo(s * 11.5, 0 - lift * 0.4, s * 12, 2 - lift * 0.3);
        p.quadraticCurveTo(s * 9, 0.5, s * 8, 3);
        p.quadraticCurveTo(s * 5.5, 1, s * 4.5, 3.5);
        p.quadraticCurveTo(s * 3, 1, s * 2, 2);
        p.closePath();
      });
    };
    wing(-1);
    wing(1);
    ell(c, 0, 0.5, 3, 3.6, "#3a2e44");
    path(c, "#3a2e44", (p) => {
      p.moveTo(-2.6, -2);
      p.lineTo(-1.8, -5.2);
      p.lineTo(-0.6, -2.6);
      p.moveTo(2.6, -2);
      p.lineTo(1.8, -5.2);
      p.lineTo(0.6, -2.6);
    });
    ell(c, -1, -0.6, 0.6, 0.6, "#ffd447");
    ell(c, 1, -0.6, 0.6, 0.6, "#ffd447");
    c.restore();
  },
};

/** A little sheet ghost that bobs and sways. */
const ghost: PropDef = {
  bounds: { x: -14, y: -20, w: 28, h: 36 },
  body: (c) => {
    const g = c.createLinearGradient(-10, -16, 10, 14);
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(1, "rgba(214,220,236,0.88)");
    path(c, g, (p) => {
      p.moveTo(-10, 10);
      p.lineTo(-10, -4);
      p.bezierCurveTo(-10, -18, 10, -18, 10, -4);
      p.lineTo(10, 10);
      p.quadraticCurveTo(8.3, 13, 6.7, 10);
      p.quadraticCurveTo(5, 7, 3.3, 10);
      p.quadraticCurveTo(1.7, 13, 0, 10);
      p.quadraticCurveTo(-1.7, 7, -3.3, 10);
      p.quadraticCurveTo(-5, 13, -6.7, 10);
      p.quadraticCurveTo(-8.3, 7, -10, 10);
      p.closePath();
    });
    ell(c, -3.4, -5, 1.8, 2.5, "#2b2233");
    ell(c, 3.4, -5, 1.8, 2.5, "#2b2233");
    ell(c, 0, 0.5, 1.6, 2, "#4a3b55");
    ell(c, -6.5, -1.5, 1.6, 1, "rgba(255,150,180,0.35)");
    ell(c, 6.5, -1.5, 1.6, 1, "rgba(255,150,180,0.35)");
    glint(c, -5, -11, 2.6, 1.4, 0.7);
  },
  motion: bobMotion(3.5, 1.1, 0.08),
  lights: () => [{ x: 0, y: 0, r: 22, colour: "#cfe0ff", a: 0.18, mode: "steady" }],
};

/** A cauldron with a green brew that bubbles. */
const cauldron: PropDef = {
  bounds: { x: -24, y: -44, w: 48, h: 48 },
  foot: { x: -20, y: -10, w: 40, h: 12 },
  still: (c) => {
    contact(c, 0, 0, 22, 4.5, 0.36);
    for (const s of [-1, 0, 1]) rr(c, s * 12 - 1.6, -8, 3.2, 8, 1, "#2b2233");
    ell(c, 0, -17, 18, 14, ballFill(c, 0, -17, 18, "#3a3540", 0.18));
    ell(c, 0, -28, 17, 4.4, lin(c, -17, 0, 17, 0, ["#2b2233", "#5a5464", "#2b2233"]));
    ell(c, 0, -28.4, 14.5, 3.2, "#5fd16a");
    ell(c, -3, -29, 7, 1.4, "rgba(220,255,200,0.5)");
    glint(c, -9, -21, 2.6, 4, 0.18);
  },
  live: (c, t, seed) => {
    for (let i = 0; i < 4; i++) {
      const u = (t * 0.6 + i / 4 + seed) % 1;
      const x = Math.sin(i * 2.4 + seed * 9) * 8;
      const r = 1.2 + u * 1.8;
      c.globalAlpha = 1 - u;
      ell(c, x, -29 - u * 10, r, r, "#8ff59a");
      c.globalAlpha = 1;
    }
  },
  lights: () => [{ x: 0, y: -30, r: 26, colour: "#7dff8a", a: 0.35, mode: "flicker" }],
};

// ---------------------------------------------------------------------------------------------
// Scatter: small things on the floor
// ---------------------------------------------------------------------------------------------

const scatterEgg: PropDef = {
  bounds: { x: -6, y: -13, w: 12, h: 14 },
  variants: 15,
  still: (c, v) => {
    contact(c, 0, 0, 6, 2, 0.3);
    egg(c, 0, -5.6, 1, PASTELS[v % 5]!, Math.floor(v / 5) % 3);
  },
};

const scatterPumpkin: PropDef = {
  bounds: { x: -9, y: -16, w: 18, h: 18 },
  still: (c) => {
    contact(c, 0, 0, 8, 2.4, 0.32);
    pumpkinShape(c, 0, 0, 7, false);
  },
};

const CONFETTI = ["#f2c94c", "#e0457b", "#3c64b1", "#2f9e6e", "#c0c7d0", "#ff8a5a"];
const scatterConfetti: PropDef = {
  bounds: { x: -8, y: -6, w: 16, h: 10 },
  variants: 12,
  still: (c, v) => {
    for (let i = 0; i < 4; i++) {
      const a = (v * 1.7 + i * 2.1) % TAU;
      c.save();
      c.translate(Math.cos(a * 3) * 5, Math.sin(a * 2) * 2.5);
      c.rotate(a);
      rr(c, -1.6, -0.7, 3.2, 1.4, 0.5, CONFETTI[(v + i) % CONFETTI.length]!);
      c.restore();
    }
    line(c, CONFETTI[(v + 2) % CONFETTI.length]!, 0.7, (p) => {
      p.moveTo(-4, 2);
      p.bezierCurveTo(-2, -1, 0, 4, 3, 1);
    });
  },
};

const scatterPetals: PropDef = {
  bounds: { x: -8, y: -5, w: 16, h: 9 },
  variants: 6,
  still: (c, v) => {
    const colours = v % 2 ? ["#ff9ec0", "#ffc4d8", "#e0457b"] : ["#c8102e", "#ff9ec0", "#ffffff"];
    for (let i = 0; i < 3; i++) {
      const a = v * 1.3 + i * 2.2;
      ell(c, Math.cos(a) * 4, Math.sin(a) * 1.8, 2.4, 1.4, colours[i]!, a);
    }
  },
};

/** Golden-ratio spread so placements never line up. */
export const spread = (i: number, salt: number): number => (((i * 0.6180339887 + salt * 0.7548776662) % 1) + 1) % 1;

export const PROPS = {
  tree: xmasTree,
  gifts,
  poinsettia,
  candles,
  wreath,
  stocking,
  roundLantern,
  smallLantern,
  paperCut,
  angpao,
  firecrackers,
  lionBanner,
  kumquat,
  fanous,
  crescentStar,
  mosqueBanner,
  ketupat,
  floorLantern,
  bedug,
  eggBasket,
  bunny,
  tulips,
  flowerWreath,
  vase,
  batikBanner,
  lotusLantern,
  lotusLamp,
  heart,
  balloons,
  star,
  discoBall,
  roses,
  flag,
  rosette,
  flagPole,
  umbul,
  pumpkins,
  bat,
  ghost,
  cauldron,
  scatterEgg,
  scatterPumpkin,
  scatterConfetti,
  scatterPetals,
} as const satisfies Record<string, PropDef>;

export type PropKind = keyof typeof PROPS;

// ---------------------------------------------------------------------------------------------
// Lines along the top of the wall: bunting, a fir garland, string lights, a lantern string
// ---------------------------------------------------------------------------------------------

/** One swag of a line, hung from two nails at the top of the wall. */
export type Swag = { x0: number; x1: number; y: number; sag: number };

/** A point on a swag at `u` (0..1). */
export const swagAt = (s: Swag, u: number): { x: number; y: number } => ({
  x: s.x0 + (s.x1 - s.x0) * u,
  y: s.y + Math.sin(u * Math.PI) * s.sag,
});

/** Pennant positions along a swag, about every `step` units. */
export function swagPoints(s: Swag, step: number): { x: number; y: number; u: number }[] {
  const n = Math.max(1, Math.round((s.x1 - s.x0) / step));
  const out: { x: number; y: number; u: number }[] = [];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    out.push({ ...swagAt(s, u), u });
  }
  return out;
}

export function swagCord(c: C, s: Swag, colour: string, width: number) {
  line(c, colour, width, (p) => {
    p.moveTo(s.x0, s.y);
    p.quadraticCurveTo((s.x0 + s.x1) / 2, s.y + s.sag * 2, s.x1, s.y);
  });
}

/** A nail with a little rosette, where swags meet. */
export function swagNail(c: C, x: number, y: number, colour: string) {
  ell(c, x, y, 2.2, 2.2, ballFill(c, x, y, 2.2, colour, 0.3));
}

/** One pennant hanging from (0, 0): a soft triangle or a heart. */
export function pennant(c: C, colour: string, shape: "flag" | "heart") {
  if (shape === "heart") {
    path(c, ballFill(c, 0, 6, 7, colour, 0.22), (p) => heartPath(p, 0, 6.5, 5.2));
    glint(c, -2.2, 4.6, 1.2, 0.8, 0.5);
    return;
  }
  const g = c.createLinearGradient(-6, 0, 6, 0);
  g.addColorStop(0, shade(colour, 0.06));
  g.addColorStop(0.55, colour);
  g.addColorStop(1, shade(colour, -0.16));
  path(c, g, (p) => {
    p.moveTo(-6.5, 0);
    p.lineTo(6.5, 0);
    p.quadraticCurveTo(2, 7, 0.4, 13);
    p.quadraticCurveTo(0, 13.6, -0.4, 13);
    p.quadraticCurveTo(-2, 7, -6.5, 0);
    p.closePath();
  });
  c.fillStyle = "rgba(0,0,0,0.12)";
  c.fillRect(-6, 0, 12, 1.2);
  line(c, "rgba(255,255,255,0.35)", 0.4, (p) => {
    p.moveTo(-4.5, 1.8);
    p.lineTo(4.5, 1.8);
  });
}

/** A fir rope along a swag with a bow at each nail: painted once. */
export function garlandStill(c: C, s: Swag) {
  const n = Math.max(6, Math.round((s.x1 - s.x0) / 3));
  swagCord(c, { ...s, y: s.y + 1.5 }, "rgba(10,30,15,0.35)", 7);
  swagCord(c, s, "#1f5e36", 6);
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const { x, y } = swagAt(s, u);
    const a = (i * 2.399) % TAU;
    leaf(
      c,
      x - Math.cos(a) * 2.5,
      y - Math.sin(a) * 2,
      a,
      5.5,
      1.6,
      i % 3 === 0 ? "#3a9a5a" : i % 3 === 1 ? "#2a7a45" : "#1f6b3a",
    );
  }
  swagCord(c, { ...s, y: s.y - 1.5, sag: s.sag * 0.98 }, "rgba(170,230,170,0.18)", 1.6);
}

export function garlandBow(c: C, x: number, y: number) {
  ell(c, x - 3, y + 4, 2.4, 3.4, lin(c, x - 5, y, x, y + 8, ["#a0703f", "#5e3a1c"]), 0.3);
  bow(c, x, y, 3.6, "#c8202e");
}

/** A small glass bulb with a cap, unlit; `on` 0..1 adds its light. */
export function bulb(c: C, x: number, y: number, colour: string, on: number) {
  rr(c, x - 1, y - 1.6, 2, 2, 0.6, "#3a3a3a");
  ell(c, x, y + 2, 1.7, 2.3, on > 0 ? mix(shade(colour, -0.35), "#ffffff", on * 0.6) : shade(colour, -0.3));
  if (on > 0) {
    c.globalAlpha = on * 0.45;
    ell(c, x, y + 2, 4, 4, colour);
    c.globalAlpha = 1;
  }
}
