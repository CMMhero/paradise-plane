/**
 * What every room painter shares: the paint calls, a room's palette, the colour maths and the small
 * props drawn in more than one room. room-art.ts paints the original rooms, room-art-world.ts the
 * newer ones; both import from here so neither imports the other.
 *
 * Every painter speaks lobby units. A `Paint` comes in two builds:
 *
 * - rich (`richPaint`): the room as people see it, painted once into a canvas at the display scale,
 *   in the cel look (cel.ts) the figures share: flat bright colour, one hard shade step away from
 *   a light at the upper left, chunky rounded volumes, no soft gradients, gloss or grain. The plain
 *   `p(x, y, w, h, colour)` call of the decor tables becomes a rounded block with its shade rim,
 *   `SHADOW` a cast shadow, and a gradient fill `{ v }` / `{ h }` is read as "this is a
 *   volume": it paints as one flat lit colour with its shade step, or as hard bands when its stops
 *   are different colours. The contact and shadow calls (`SHADOW` blocks and lifts too) go to the
 *   room's light (light-bake.ts), or are small soft shades without one; `glow` is a soft pool.
 * - flat (`flatPaint`): the old one-pixel-per-`UNIT` blocks in solid colours. Nobody sees it; the
 *   seasonal decor reads its pixels to find bare floor and wall (season-decor.ts).
 */

import { celPair, celShade, rimOf, type CelFill } from "./cel";
import { onCanvasReset } from "./canvas-reset";
import { softOval } from "./light-cast";

export type Palette = {
  floorA: string;
  floorB: string;
  wall: string;
  wallTrim: string;
  window: string;
};

export const SHADOW = "rgba(0,0,0,0.16)";

// ---------------------------------------------------------------------------------------------
// Colour and geometry maths (pure)
// ---------------------------------------------------------------------------------------------

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const isHex = (colour: string): boolean => /^#[0-9a-f]{6}$/i.test(colour);

/** Lightens (amount > 0) or darkens a `#rrggbb` colour by `amount` of full scale. */
export function shade(hex: string, amount: number): string {
  if (!isHex(hex)) return hex;
  const n = Number.parseInt(hex.slice(1), 16);
  const f = (c: number) => clamp(Math.round(c + amount * 255), 0, 255);
  return `#${((f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, "0")}`;
}

/** Blends two `#rrggbb` colours, `t` 0 (all `a`) to 1 (all `b`). */
export function mix(a: string, b: string, t: number): string {
  const x = Number.parseInt(a.slice(1), 16);
  const y = Number.parseInt(b.slice(1), 16);
  const k = clamp(t, 0, 1);
  const ch = (s: number) => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}

/** `#rrggbb` at an alpha, as `rgba(...)`. */
export function rgba(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** A stable 0..1 value per integer pair, so wood grain and tile wear look the same every paint. */
export function hash(i: number, j = 0): number {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Corner radius a plain block gets: chunky, but never more than a third of its short side. */
export const autoRadius = (w: number, h: number): number => (Math.min(w, h) < 4 ? 0 : Math.min(5, w / 3, h / 3));

/** A fill: one colour, or a gradient across the shape's box (`v` top to bottom, `h` left to right). */
export type Fill = string | { readonly v: readonly string[] } | { readonly h: readonly string[] };
export type Radius = number | readonly [number, number, number, number];
export type Box = { x: number; y: number; w: number; h: number };

/** The colour a fill shows in the flat build (its middle stop). */
export function solidOf(fill: Fill): string {
  if (typeof fill === "string") return fill;
  const stops = "v" in fill ? fill.v : fill.h;
  return stops[Math.floor((stops.length - 1) / 2)] ?? "#000000";
}

/** A block lit from above: a touch lighter at the top, darker at the bottom. Non-hex colours stay flat. */
export const topLit = (colour: string, amount = 0.06): Fill =>
  isHex(colour) ? { v: [shade(colour, amount), colour, shade(colour, -amount)] } : colour;

/** Where the light comes from, as the offset a shadow takes per unit of lift (y down). */
export type Light = { dx: number; dy: number; strength: number };
export const OVERHEAD: Light = { dx: 0, dy: 0.9, strength: 1 };

/**
 * A hard cast shadow: the box itself, moved by the light's offset for `lift` units of height and a
 * touch wider the higher it stands, one flat tone (fainter under a weak sun). No blur, no rings.
 */
export function castShadow(box: Box, lift: number, light: Light, alpha = 0.16): Box & { a: number; r: number } {
  const g = lift * 0.15;
  return {
    x: box.x + light.dx * lift - g,
    y: box.y + light.dy * lift - g,
    w: box.w + g * 2,
    h: box.h + g * 2,
    a: alpha * (0.55 + 0.45 * light.strength) * 0.8,
    r: 4 + g,
  };
}

/** Rounds a length in lobby units to whole device pixels at `scale` pixels per unit, so edges land crisp. */
export const snap = (v: number, scale: number): number => Math.round(v * scale) / scale;

/** The plank grid every wood floor shares: row height and plank length in lobby units. */
export type PlankGrid = { rowH: number; length: number };
export const PLANKS: PlankGrid = { rowH: 24, length: 168 };

/** One plank (or the part of it inside the asked area). `row` and `col` name it in the room-wide grid. */
export type Plank = {
  row: number;
  col: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** The plank's real left end is inside the area (false when the area's edge cut it). */
  joint: boolean;
  /** Shade offset and the floorA..floorB mix, the same wherever the plank is painted from. */
  tone: number;
  mixT: number;
};

const dist01 = (a: number, b: number) => {
  const d = Math.abs(a - b) % 1;
  return Math.min(d, 1 - d);
};

/**
 * Where each row's end joints fall, as a fraction of a plank, for rows `0..rows-1` of the grid
 * (row 0 starts at y = 0). Each row moves on by 0.3 to 0.7 of a plank, so a joint is never within a
 * quarter plank of the row above, and it keeps clear of the row two above, so no ladder shows.
 */
export function plankStaggers(rows: number): number[] {
  const out: number[] = [];
  for (let r = 0; r < rows; r++) {
    if (r === 0) {
      out.push(hash(0, 41));
      continue;
    }
    const prev = out[r - 1]!;
    const before = r > 1 ? out[r - 2]! : -1;
    let pick = 0;
    for (let k = 0; k < 4; k++) {
      const s = prev + 0.3 + 0.4 * hash(r, 41 + k);
      pick = s - Math.floor(s);
      if (before < 0 || dist01(pick, before) >= 0.18) break;
    }
    out.push(pick);
  }
  return out;
}

/**
 * The planks inside an area, cut to it. The grid is room-wide (rows from y = 0, joints from x = 0),
 * so two areas that touch share their planks exactly and a plank keeps its tone wherever it is
 * painted from: no seam where one area meets the next.
 */
export function plankLayout(area: Box, grid: PlankGrid = PLANKS): Plank[] {
  const { rowH, length } = grid;
  const x1 = area.x + area.w;
  const y1 = area.y + area.h;
  const first = Math.floor(area.y / rowH);
  const last = Math.ceil(y1 / rowH) - 1;
  const staggers = plankStaggers(Math.max(0, last + 1));
  const out: Plank[] = [];
  for (let row = Math.max(0, first); row <= last; row++) {
    const top = Math.max(area.y, row * rowH);
    const bottom = Math.min(y1, (row + 1) * rowH);
    if (bottom <= top) continue;
    const offset = staggers[row]! * length;
    for (let col = Math.floor((area.x + offset) / length); col * length - offset < x1; col++) {
      const start = col * length - offset;
      const left = Math.max(area.x, start);
      const right = Math.min(x1, start + length);
      if (right <= left) continue;
      out.push({
        row,
        col,
        x: left,
        y: top,
        w: right - left,
        h: bottom - top,
        joint: start >= area.x,
        tone: (hash(row * 7 + 3, col) - 0.5) * 0.07,
        mixT: hash(col * 3 + 1, row + 9),
      });
    }
  }
  return out;
}

export type WoodColours = { a: string; b: string };

/**
 * A wood floor over an area: the room-wide plank grid, each plank a clean flat rectangle on whole
 * device pixels with its own tone and a hard shade step low down, and thin dark joints.
 * Painting two touching areas gives the same floor as one big one.
 */
export function woodFloor(p: Paint, area: Box, colours: WoodColours, grid: PlankGrid = PLANKS) {
  const planks = plankLayout(area, grid);
  if (!p.rich) {
    for (const plank of planks) p.rect(plank.x, plank.y, plank.w, plank.h, mix(colours.a, colours.b, plank.mixT));
    return;
  }
  const s = p.scale;
  const line = Math.max(1, Math.round(0.8 * s)) / s;
  const gap = shade(colours.b, -0.2);
  const X = (v: number) => snap(v, s);
  for (const plank of planks) {
    const x0 = X(plank.x);
    const y0 = X(plank.y);
    const w = X(plank.x + plank.w) - x0;
    const h = X(plank.y + plank.h) - y0;
    const base = shade(mix(colours.a, colours.b, plank.mixT), plank.tone);
    p.rect(x0, y0, w, h, base);
    // The board's shade step: a hard lower band, so each board reads as a chunky slat.
    const lowY = X(plank.row * grid.rowH + grid.rowH * 0.7);
    if (lowY > y0 && lowY < y0 + h) p.rect(x0, lowY, w, y0 + h - lowY, celShade(base, 0.12));
  }
  // Joints: one dark line along the top of every row, a pale bevel under it, and the end joints.
  for (let row = Math.ceil(area.y / grid.rowH); row * grid.rowH < area.y + area.h; row++) {
    const y = X(row * grid.rowH);
    p.rect(X(area.x), y, X(area.x + area.w) - X(area.x), line, gap);
  }
  for (const plank of planks)
    if (plank.joint) {
      const x = X(plank.x);
      p.rect(x, X(plank.y), line, X(plank.y + plank.h) - X(plank.y), gap);
    }
}

/**
 * Bricks laid in courses inside `area`: each course offset by half a brick, the end bricks cut to
 * the area's edges, so no brick ever reaches past it. Returns nothing; draw mortar under it first.
 */
export function brickCourses(area: Box, brickW: number, brickH: number): Box[] {
  const out: Box[] = [];
  const x1 = area.x + area.w;
  const y1 = area.y + area.h;
  for (let y = area.y, row = 0; y < y1 - 0.5; y += brickH, row++) {
    const h = Math.min(brickH, y1 - y);
    const start = area.x - (row % 2 ? brickW / 2 : 0);
    for (let x = start; x < x1 - 0.5; x += brickW) {
      const left = Math.max(area.x, x);
      const right = Math.min(x1, x + brickW);
      if (right - left >= 1) out.push({ x: left, y, w: right - left, h });
    }
  }
  return out;
}

/** A brick face: mortar, then bricks with a tone each, a lit top edge and a little soot low down. */
export function brickFace(p: Paint, area: Box, base: string, mortar: string, brickW = 18, brickH = 8) {
  p.rect(area.x, area.y, area.w, area.h, mortar);
  const m = 1.1;
  for (const [i, b] of brickCourses(area, brickW, brickH).entries()) {
    const tone = (hash(i, 23) - 0.5) * 0.12 + (hash(b.x, b.y) > 0.92 ? -0.08 : 0);
    // Mortar shows on the inner sides only: a cut brick runs flush to the area's edge.
    const left = b.x > area.x + 0.01 ? m / 2 : 0;
    const right = b.x + b.w < area.x + area.w - 0.01 ? m / 2 : 0;
    const top = b.y > area.y + 0.01 ? m / 2 : 0;
    const bottom = b.y + b.h < area.y + area.h - 0.01 ? m / 2 : 0;
    const colour = shade(base, tone);
    p.box(b.x + left, b.y + top, b.w - left - right, b.h - top - bottom, colour, 1.2);
  }
}

// ---------------------------------------------------------------------------------------------
// The painter
// ---------------------------------------------------------------------------------------------

/** The subset of a canvas path a `shape` draws with. */
export type PathPen = Pick<
  CanvasPath,
  "moveTo" | "lineTo" | "quadraticCurveTo" | "bezierCurveTo" | "arc" | "ellipse" | "closePath" | "roundRect" | "rect"
>;

export type Paint = {
  /** A block: in the rich build a chunky rounded volume with its shade rim; `SHADOW` a hard cast shadow. */
  (x: number, y: number, w: number, h: number, fill: Fill): void;
  /** A sharp flat rectangle, for grids and things that tile. */
  rect(x: number, y: number, w: number, h: number, fill: Fill): void;
  /** A rounded box, with a hard cast shadow under it when `lift` (its height in units) is given. */
  box(x: number, y: number, w: number, h: number, fill: Fill, r?: Radius, lift?: number): void;
  ellipse(cx: number, cy: number, rx: number, ry: number, fill: Fill, lift?: number): void;
  /** A free shape inside `box` (which also aims its gradient and stands in for it in the flat build). */
  shape(box: Box, fill: Fill, draw: (path: PathPen) => void, lift?: number): void;
  /** Lines: grain, seams, stitching. Rich build only. */
  stroke(colour: string, width: number, draw: (path: PathPen) => void, dash?: readonly number[]): void;
  /** A soft dark oval where a thing meets the floor. Rich build only. */
  contact(cx: number, cy: number, rx: number, ry: number, alpha?: number): void;
  /** The shadow of a box standing `lift` units high. */
  shadow(x: number, y: number, w: number, h: number, lift?: number): void;
  /** The shadow of something round held up `height` over the floor on a trunk at (`cx`, `footY`): a tree's crown. */
  crown?(cx: number, footY: number, height: number, rx: number, ry: number): void;
  /** A pool of lamp light, added after the room's colour grade so it stays warm. Rich build, lamps on. */
  glow(cx: number, cy: number, r: number, colour: string, alpha: number, squash?: number): void;
  /** Paints `body` clipped to the path `draw` traces (rich build); other builds just paint it. */
  clip(draw: (path: PathPen) => void, body: () => void): void;
  /** Rich build only: paints `draw` once into a cached sprite and copies it (see `stamp`). */
  sprite?(key: string, x: number, y: number, w: number, h: number, draw: SpriteDraw, zoom?: number): void;
  /** Notes where something with live parts was painted, for whoever draws those parts (prop-green.ts). Recording build only. */
  mark?(kind: string, x: number, y: number): void;
  readonly rich: boolean;
  /** Device pixels per lobby unit, for snapping edges to whole pixels. */
  readonly scale: number;
  readonly light: Light;
  /** Lamps are lit: dusk to dawn, or always in a room without windows. */
  readonly lampsOn: boolean;
};

/**
 * Where a room's shadows go when its light is known (light-bake.ts `stillShadows`). `box` says
 * whether it took the shadow; if not (a thing on the wall, a part of a thing) it is a small soft drop.
 */
export type ShadowHook = {
  box(box: Box, lift: number, round: boolean): boolean;
  contact(cx: number, cy: number, rx: number, ry: number, alpha: number): void;
  crown: (cx: number, footY: number, height: number, rx: number, ry: number) => void;
};

/** Paints a sprite with its top-left corner at (`ox`, `oy`). */
export type SpriteDraw = (p: Paint, ox: number, oy: number) => void;

/**
 * Paints a repeated item (a parked motorbike, a chair) at `x`, `y` in a `w` by `h` box. The rich
 * build paints it once per key and scale into a small canvas and copies that, so a row of thirty
 * costs thirty `drawImage` calls instead of thirty times its paths; other builds just paint it.
 * The sprite is lit from straight above, whatever the room's sun. `zoom` draws it that many times
 * its own size (painted sharp at that size); other builds then see a plain box of the zoomed size.
 */
export function stamp(p: Paint, key: string, x: number, y: number, w: number, h: number, draw: SpriteDraw, zoom = 1) {
  if (p.sprite) p.sprite(key, x, y, w, h, draw, zoom);
  else if (zoom === 1) draw(p, x, y);
  else p.box(x, y + h * zoom * 0.3, w * zoom, h * zoom * 0.7, "#5f6870");
}

/** Margin round a sprite for its contact shadow. */
const SPRITE_PAD = 8;
const sprites = new Map<string, HTMLCanvasElement>();
// A GPU reset wipes them blank (canvas-reset.ts): the next room paint makes them again.
onCanvasReset(() => {
  sprites.clear();
});

/** The cached sprite, or null when no canvas could be made (never cached: the next paint tries again). */
function spriteOf(key: string, scale: number, w: number, h: number, draw: SpriteDraw): HTMLCanvasElement | null {
  const id = `${key}@${scale}`;
  const cached = sprites.get(id);
  if (cached) return cached;
  // One zoom is in use at a time; drop the old scale's sprites rather than grow without end.
  if (sprites.size > 96) sprites.clear();
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil((w + SPRITE_PAD * 2) * scale));
  canvas.height = Math.max(1, Math.ceil((h + SPRITE_PAD * 2) * scale));
  const ctx = canvas.getContext("2d");
  // Cached blank, a failed sprite left the item out of every room painted after it.
  if (!ctx) return null;
  ctx.setTransform(scale, 0, 0, scale, SPRITE_PAD * scale, SPRITE_PAD * scale);
  draw(richPaint(ctx, { scale }).p, 0, 0);
  sprites.set(id, canvas);
  return canvas;
}

/** One-pixel-per-unit painter in the old solid style (flat build). */
export function flatPaint(ctx: CanvasRenderingContext2D, unit: number): Paint {
  const rect = (x: number, y: number, w: number, h: number, fill: Fill) => {
    ctx.fillStyle = solidOf(fill);
    ctx.fillRect(
      Math.round(x / unit),
      Math.round(y / unit),
      Math.max(1, Math.round(w / unit)),
      Math.max(1, Math.round(h / unit)),
    );
  };
  const none = () => {};
  return Object.assign(rect, {
    rect,
    box: (x: number, y: number, w: number, h: number, fill: Fill) => rect(x, y, w, h, fill),
    ellipse: (cx: number, cy: number, rx: number, ry: number, fill: Fill) =>
      rect(cx - rx * 0.8, cy - ry * 0.8, rx * 1.6, ry * 1.6, fill),
    shape: (box: Box, fill: Fill) => rect(box.x, box.y, box.w, box.h, fill),
    stroke: none,
    contact: none,
    shadow: (x: number, y: number, w: number, h: number) => rect(x + 3, y + 4, w, h, SHADOW),
    glow: none,
    clip: (_draw: (path: PathPen) => void, body: () => void) => body(),
    rich: false,
    scale: 1 / unit,
    light: OVERHEAD,
    lampsOn: false,
  });
}

/** What a recording painter saw, for tests: the call and its box in units. */
export type PaintCall = { op: string; x: number; y: number; w: number; h: number; fill: string };

/** A painter that records boxes instead of drawing; `mark` hears what the painters note (see `Paint.mark`). */
export function recordingPaint(out: PaintCall[], rich = true, mark?: Paint["mark"]): Paint {
  const at = (op: string) => (x: number, y: number, w: number, h: number, fill: Fill) =>
    out.push({ op, x, y, w, h, fill: solidOf(fill) });
  return Object.assign(at("p"), {
    rect: at("rect"),
    box: at("box"),
    ellipse: (cx: number, cy: number, rx: number, ry: number, fill: Fill) =>
      out.push({ op: "ellipse", x: cx - rx, y: cy - ry, w: rx * 2, h: ry * 2, fill: solidOf(fill) }),
    shape: (box: Box, fill: Fill) => out.push({ op: "shape", ...box, fill: solidOf(fill) }),
    stroke: () => {},
    contact: (cx: number, cy: number, rx: number, ry: number) =>
      out.push({ op: "contact", x: cx - rx, y: cy - ry, w: rx * 2, h: ry * 2, fill: SHADOW }),
    shadow: (x: number, y: number, w: number, h: number) => out.push({ op: "contact", x, y, w, h, fill: SHADOW }),
    glow: (cx: number, cy: number, r: number, colour: string) =>
      out.push({ op: "glow", x: cx - r, y: cy - r, w: r * 2, h: r * 2, fill: colour }),
    clip: (_draw: (path: PathPen) => void, body: () => void) => body(),
    mark,
    rich,
    scale: 1,
    light: OVERHEAD,
    lampsOn: true,
  });
}

/** A translucent white at most 0.35 alpha: what the old painters used for gloss spots. */
const GLOSS = /^rgba\(255,\s*255,\s*255,\s*0?\.(?:[0-2]\d*|3[0-5]?)\)$/;

export type RichOptions = {
  /** Device pixels per lobby unit; the context is already scaled by it. */
  scale: number;
  light?: Light;
  lampsOn?: boolean;
  /** Takes the shadows (light-bake.ts); without it they are small soft drops. */
  shadows?: ShadowHook;
};

/** A rich painter and `flush`, which paints the queued lamp light (call it after the colour grade). */
export function richPaint(ctx: CanvasRenderingContext2D, options: RichOptions): { p: Paint; flush: () => void } {
  const light = options.light ?? OVERHEAD;
  const glows: (() => void)[] = [];

  /** The cel reading of a fill (see cel.ts), cached per fill object or colour. */
  const cels = new Map<Fill, CelFill>();
  const celOf = (fill: Fill): CelFill => {
    let c = cels.get(fill);
    if (!c) {
      c = celPair(typeof fill === "string" ? [fill] : "v" in fill ? fill.v : fill.h);
      if (cels.size > 512) cels.clear();
      cels.set(fill, c);
    }
    return c;
  };
  const across = (fill: Fill) => typeof fill !== "string" && "h" in fill;

  /**
   * A flat paint for a fill over a box, no blending: a colour as it is; a gradient as its lit
   * colour with the shade step as a hard band (bottom, or right for `h`) when `band`, or as hard
   * bands of its colours. A hard-stop gradient is just two solid areas.
   */
  const style = (fill: Fill, x: number, y: number, w: number, h: number, band: boolean): string | CanvasGradient => {
    if (typeof fill === "string") return fill;
    const c = celOf(fill);
    const vertical = "v" in fill;
    const stops = c.kind === "bands" ? c.bands : band && c.dark ? [c.lit, c.dark] : null;
    if (!stops) return (c as { lit: string }).lit;
    const g = vertical ? ctx.createLinearGradient(0, y, 0, y + h) : ctx.createLinearGradient(x, 0, x + w, 0);
    // A step: the shade takes the far 30%. Bands: equal shares.
    const cuts = c.kind === "bands" ? stops.map((_, i) => i / stops.length) : [0, 0.7];
    stops.forEach((stop, i) => {
      g.addColorStop(cuts[i]!, stop);
      g.addColorStop(i + 1 < stops.length ? cuts[i + 1]! : 1, stop);
    });
    return g;
  };

  /** The lit and shade colours of a volume's fill, or null when it paints flat (translucent, bands). */
  const stepOf = (fill: Fill, plainToo: boolean): { lit: string; dark: string } | null => {
    if (typeof fill === "string" && !plainToo) return null;
    if (typeof fill === "string" && !isHex(fill)) return null;
    const c = celOf(fill);
    return c.kind === "step" && c.dark ? { lit: c.lit, dark: c.dark } : null;
  };

  const { shadows } = options;
  const shadow = (x: number, y: number, w: number, h: number, lift = 4, round = false, r: Radius = 4) => {
    if (shadows?.box({ x, y, w, h }, lift, round)) return;
    // In a lit room what is left hangs on the wall or is part of something: a short drop.
    const s = castShadow({ x, y, w, h }, shadows ? Math.min(lift, 3) : lift, shadows ? OVERHEAD : light);
    ctx.fillStyle = `rgba(36,22,60,${s.a * 0.36})`;
    const corner = typeof r === "number" ? Math.max(s.r, r) : s.r;
    // Three faint steps outwards: a soft edge without a blur.
    for (const d of [-0.8, 0.4, 1.6]) {
      ctx.beginPath();
      const sw = Math.max(0, s.w + d * 2);
      const sh = Math.max(0, s.h + d * 2);
      ctx.roundRect(s.x - d, s.y - d, sw, sh, Math.min(corner + d, sw / 2, sh / 2));
      ctx.fill();
    }
  };

  const roundPath = (x: number, y: number, w: number, h: number, r: Radius) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, typeof r === "number" ? Math.min(r, w / 2, h / 2) : [...r]);
  };

  /** A rounded box. A volume (a gradient fill, or `plain` for a block) gets its shade rim. */
  const volume = (x: number, y: number, w: number, h: number, fill: Fill, r: Radius, plain: boolean) => {
    const step = Math.min(w, h) >= 3 ? stepOf(fill, plain) : null;
    if (!step) {
      ctx.fillStyle = style(fill, x, y, w, h, false);
      roundPath(x, y, w, h, r);
      ctx.fill();
      return;
    }
    // The shade colour fills the box, the lit colour a box pulled in from the right and bottom:
    // a hard rim on the side away from the light, two plain fills and no clip.
    const { sx, sy } = rimOf(w, h, across(fill));
    ctx.fillStyle = step.dark;
    roundPath(x, y, w, h, r);
    ctx.fill();
    ctx.fillStyle = step.lit;
    const rr: Radius = typeof r === "number" ? Math.min(r, (w - sx) / 2, (h - sy) / 2) : r;
    roundPath(x, y, w - sx, h - sy, rr);
    ctx.fill();
  };

  const box = (x: number, y: number, w: number, h: number, fill: Fill, r: Radius = autoRadius(w, h), lift?: number) => {
    if (w <= 0 || h <= 0) return;
    if (lift) shadow(x, y, w, h, lift, false, r);
    volume(x, y, w, h, fill, r, false);
  };

  const block = (x: number, y: number, w: number, h: number, fill: Fill) => {
    if (fill === SHADOW) {
      // The old offset shadow rectangle: the thing sits 3-4 units up-left of it.
      shadow(x - 3, y - 4, w, h, 5);
      return;
    }
    if (w <= 0 || h <= 0) return;
    // A block is a chunky volume: flat colour with its hard shade rim once it is big enough to show one.
    volume(x, y, w, h, fill, autoRadius(w, h), Math.min(w, h) >= 6);
  };

  const p: Paint = Object.assign(block, {
    rect: (x: number, y: number, w: number, h: number, fill: Fill) => {
      ctx.fillStyle = style(fill, x, y, w, h, true);
      ctx.fillRect(x, y, w, h);
    },
    box,
    ellipse: (cx: number, cy: number, rx: number, ry: number, fill: Fill, lift?: number) => {
      // A faint white oval is a gloss highlight; the cel look has none.
      if (typeof fill === "string" && GLOSS.test(fill)) return;
      if (lift) shadow(cx - rx, cy - ry, rx * 2, ry * 2, lift, true);
      const step = Math.min(rx, ry) >= 1.5 ? stepOf(fill, false) : null;
      ctx.fillStyle = step ? step.dark : style(fill, cx - rx, cy - ry, rx * 2, ry * 2, false);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!step) return;
      // The lit part: the same oval pulled up and left, leaving a hard crescent of shade.
      const { sx, sy } = rimOf(rx * 2, ry * 2, across(fill));
      ctx.fillStyle = step.lit;
      ctx.beginPath();
      ctx.ellipse(cx - sx / 2, cy - sy / 2, rx - sx / 2, ry - sy / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    },
    shape: (b: Box, fill: Fill, draw: (path: PathPen) => void, lift?: number) => {
      if (lift) shadow(b.x, b.y, b.w, b.h, lift);
      const step = Math.min(b.w, b.h) >= 3 ? stepOf(fill, false) : null;
      ctx.fillStyle = step ? step.dark : style(fill, b.x, b.y, b.w, b.h, false);
      ctx.beginPath();
      draw(ctx);
      ctx.fill();
      if (!step) return;
      // The lit part: the shape again, nudged up and left, inside itself; the rim left is the shade.
      const { sx, sy } = rimOf(b.w, b.h, across(fill));
      ctx.save();
      ctx.clip();
      ctx.translate(-sx, -sy);
      ctx.fillStyle = step.lit;
      ctx.beginPath();
      draw(ctx);
      ctx.fill();
      ctx.restore();
    },
    stroke: (colour: string, width: number, draw: (path: PathPen) => void, dash?: readonly number[]) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      if (dash) ctx.setLineDash([...dash]);
      ctx.beginPath();
      draw(ctx);
      ctx.stroke();
      if (dash) ctx.setLineDash([]);
    },
    contact: (cx: number, cy: number, rx: number, ry: number, alpha = 0.28) => {
      shadows?.contact(cx, cy, rx, ry, alpha);
      softOval(ctx, cx, cy, rx * 0.8, ry * 0.8, alpha * 0.85);
    },
    crown: shadows?.crown,
    shadow: (x: number, y: number, w: number, h: number, lift = 4) => shadow(x, y, w, h, lift),
    glow: (cx: number, cy: number, r: number, colour: string, alpha: number, squash = 0.6) => {
      // By day a lamp hardly shows beside the windows.
      const a = alpha * (options.lampsOn ? 0.55 : 0.16);
      glows.push(() => {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.translate(cx, cy);
        ctx.scale(1, squash);
        const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        pool.addColorStop(0, rgba(colour, a));
        pool.addColorStop(0.4, rgba(colour, a * 0.45));
        pool.addColorStop(1, rgba(colour, 0));
        ctx.fillStyle = pool;
        ctx.fillRect(-r, -r, r * 2, r * 2);
        ctx.restore();
      });
    },
    clip: (draw: (path: PathPen) => void, body: () => void) => {
      ctx.save();
      ctx.beginPath();
      draw(ctx);
      ctx.clip();
      body();
      ctx.restore();
    },
    sprite: (key: string, x: number, y: number, w: number, h: number, draw: SpriteDraw, zoom = 1) => {
      const s = options.scale * zoom;
      const img = spriteOf(key, s, w, h, draw);
      if (!img) {
        // No sprite: paint the item straight into the room instead.
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(zoom, zoom);
        draw(p, 0, 0);
        ctx.restore();
        return;
      }
      // On whole device pixels, so the copy is not resampled soft.
      const pad = SPRITE_PAD * zoom;
      const S = options.scale;
      ctx.drawImage(img, snap(x - pad, S), snap(y - pad, S), img.width / S, img.height / S);
    },
    rich: true,
    scale: options.scale,
    light,
    lampsOn: options.lampsOn ?? false,
  });
  return {
    p,
    flush: () => {
      for (const draw of glows) draw();
      glows.length = 0;
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Shared props
// ---------------------------------------------------------------------------------------------

/** Potted plants live with the rest of the greenery (prop-green.ts); every room asks for them here. */
export { bigPlant, plant } from "./prop-green";

/**
 * A rug: a border, a field and a centre in `colours[0..2]`, with dashed stitching in `colours[3]`
 * and a soft edge shadow. The flat build keeps the same three layers in solid colour.
 */
export function rug(p: Paint, x: number, y: number, w: number, h: number, colours: readonly string[], r = 14) {
  const [edge = "#8e3f3a", field = edge, centre = field, stitch = "#ffffff"] = colours;
  if (!p.rich) {
    p(x, y, w, h, edge);
    p(x + 8, y + 8, w - 16, h - 16, field);
    p(x + 20, y + 20, w - 40, h - 40, centre);
    return;
  }
  // Its thickness, with the rug's own round corners.
  p.box(x - 0.6, y + 1, w + 1.8, h + 1.8, "rgba(36,22,60,0.2)", r);
  p.box(x, y, w, h, edge, r);
  p.box(x + 7, y + 7, w - 14, h - 14, field, Math.max(2, r - 4));
  p.box(x + 16, y + 16, w - 32, h - 32, { v: [shade(centre, 0.03), shade(centre, -0.03)] }, Math.max(2, r - 8));
  p.stroke(
    rgba(isHex(stitch) ? stitch : "#ffffff", 0.35),
    1.5,
    (c) => c.roundRect(x + 11, y + 11, w - 22, h - 22, Math.max(2, r - 6)),
    [5, 4],
  );
}

/** A nailed crate: its planked lid on top, the braced front below. */
export function crate(p: Paint, x: number, y: number, w = 40, h = 32) {
  p.shadow(x, y, w, h, 6);
  const wood = "#c39460";
  const d = Math.min(11, h * 0.34);
  const front = celShade(wood, 0.16);
  p.box(x, y, w, h, front, 1.6);
  p.box(x + w - 2, y + d, 2, h - d, celShade(front, 0.24), 1);
  // Front planks, posts and the brace.
  p.stroke(rgba(shade(front, -0.26), 0.7), 0.9, (c) => {
    for (let i = 1; i < 3; i++) {
      const py = y + d + ((h - d) * i) / 3;
      c.moveTo(x + 2, py);
      c.lineTo(x + w - 2, py);
    }
  });
  p.shape({ x, y: y + d, w, h: h - d }, celShade(front, 0.12), (c) => {
    c.moveTo(x + 5, y + h - 3);
    c.lineTo(x + w - 10, y + d + 3);
    c.lineTo(x + w - 5, y + d + 3);
    c.lineTo(x + 10, y + h - 3);
    c.closePath();
  });
  for (const px of [x, x + w - 5]) {
    p.box(px, y + d, 5, h - d, shade(front, 0.05), 0.8);
    for (const ny of [y + d + 3, y + h - 3]) p.ellipse(px + 2.5, ny, 0.7, 0.7, "#6b4a30");
  }
  p.rect(x, y + h - 3, w, 3, shade(front, 0.02));
  // The lid.
  p.box(x - 1, y, w + 2, d + 1.4, celShade(wood, 0.3), 1.4);
  p.box(x - 1, y, w + 2, d, shade(wood, 0.06), 1.4);
  p.stroke(rgba(shade(wood, -0.24), 0.6), 0.8, (c) => {
    for (let i = 1; i < 4; i++) {
      c.moveTo(x + (w * i) / 4, y + 0.8);
      c.lineTo(x + (w * i) / 4, y + d - 0.8);
    }
  });
  p.rect(x + 1, y + 0.5, w - 2, 0.8, "rgba(255,255,255,0.38)");
}

/** The pipe-shop parts the lobby's posters show. */
export type PartPoster = "pipe" | "flange" | "fitting" | "valve";

/** Poster size in lobby units, so a room can space them. */
export const POSTER_SIZE = { w: 52, h: 62 } as const;

/**
 * A framed wall poster of a piping part with a caption strip: a pipe, a flange, an elbow fitting
 * or a gate valve, with metal shading in the rich build.
 */
export function partPoster(p: Paint, kind: PartPoster, x: number, y: number) {
  const steel = "#8c97a3";
  const light = "#d7dee5";
  const dark = "#4e5864";
  const metal: Fill = { v: [light, steel, dark] };
  p.box(x, y, POSTER_SIZE.w, POSTER_SIZE.h, "#5b4636", 3, 2);
  p.box(x + 3, y + 3, POSTER_SIZE.w - 6, POSTER_SIZE.h - 6, "#efe6d2", 2);
  const art = { x: x + 6, y: y + 6, w: POSTER_SIZE.w - 12, h: 36 };
  p.box(art.x, art.y, art.w, art.h, { v: ["#dcebf3", "#b9d2e0"] }, 2);
  const cx = art.x + art.w / 2;
  const cy = art.y + art.h / 2;
  switch (kind) {
    case "pipe":
      // A length of pipe on its side, with its open end.
      p.box(cx - 17, cy - 8, 34, 16, metal, 3);
      p.ellipse(cx - 15, cy, 3, 7.5, dark);
      p.ellipse(cx - 15, cy, 1.6, 5, "#2c333b");
      p.rect(cx + 3, cy - 8, 2, 16, dark);
      break;
    case "flange":
      // A round flange face on: the disc, eight bolt holes and the bore.
      p.ellipse(cx, cy, 15, 15, metal);
      p.ellipse(cx, cy, 5.5, 5.5, "#2c333b");
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        p.ellipse(cx + Math.cos(a) * 10.5, cy + Math.sin(a) * 10.5, 1.7, 1.7, dark);
      }
      break;
    case "fitting":
      // A 90 degree elbow: two pipes meeting at a rounded corner.
      p.box(cx - 16, cy + 1, 20, 11, metal, 3);
      p.box(cx + 1, cy - 16, 11, 20, metal, 3);
      p.ellipse(cx + 3, cy + 3, 9, 9, metal);
      p.rect(cx - 16, cy + 1, 2, 11, dark);
      p.rect(cx + 1, cy - 16, 11, 2, dark);
      break;
    case "valve":
      // A gate valve: body, bonnet, stem and handwheel.
      p.box(cx - 16, cy + 3, 32, 11, metal, 3);
      p.box(cx - 6, cy - 5, 12, 10, dark, 2);
      p.rect(cx - 1, cy - 12, 2, 8, light);
      p.box(cx - 10, cy - 15, 20, 4, "#c0392b", 2);
      break;
  }
  // The caption: a title bar and two lines of small print.
  p.box(x + 8, y + 46, 32, 4, "#2b2b2b", 2);
  p.box(x + 8, y + 53, 36, 2, "#8a8071", 1);
  p.box(x + 8, y + 57, 24, 2, "#8a8071", 1);
}

/** A glass glint across a screen or window: one hard-edged pale diagonal band. Rich build only. */
export function sheen(p: Paint, x: number, y: number, w: number, h: number, alpha = 0.1) {
  if (!p.rich) return;
  p.shape({ x, y, w, h }, `rgba(255,255,255,${alpha})`, (c) => {
    c.moveTo(x + w * 0.12, y);
    c.lineTo(x + w * 0.42, y);
    c.lineTo(x + w * 0.2, y + h);
    c.lineTo(x, y + h);
    c.lineTo(x, y + h * 0.4);
    c.closePath();
  });
}

// ---------------------------------------------------------------------------------------------
// The lounge fireplace
// ---------------------------------------------------------------------------------------------

/** The fireplace's whole footprint in the lounge (chimney breast to the hearth's front lip). */
export const FIREPLACE: Box = { x: 596, y: 0, w: 168, h: 122 };
/**
 * The firebox opening. The live flames, glow and sparks (world-ambient.ts) are clipped to it and
 * stand on `FIRE_BED`, the top of the logs.
 */
export const FIREBOX: Box = { x: 642, y: 62, w: 76, h: 44 };
export const FIRE_BED = { x0: 654, x1: 706, y: 103 } as const;

const BRICK = "#a65a3e";
const MORTAR = "#cdbfa9";
const STONE = "#b9b0a2";

/**
 * A brick fireplace against the wall: a chimney breast with a painting, a wooden mantel with decor,
 * a brick surround with a stone arch round the firebox, the firebox with its back wall, logs and
 * embers (clipped to the opening), and a stone hearth. Every brick ends at the edge it belongs to.
 */
export function fireplace(p: Paint) {
  const F = FIREPLACE;
  const O = FIREBOX;
  if (!p.rich) {
    p(F.x + 14, F.y, F.w - 28, 112, "#8f5a44");
    p(O.x, O.y, O.w, O.h, "#1a110c");
    p(F.x, 106, F.w, 14, STONE);
    return;
  }
  const breast: Box = { x: 616, y: 0, w: 128, h: 38 };
  const surround: Box = { x: 608, y: 47, w: 144, h: 59 };
  // Shadows first: the whole piece stands out from the wall onto the floor.
  p.shadow(surround.x, surround.y + 20, surround.w, surround.h - 14, 5);
  p.contact(F.x + F.w / 2, 121, F.w * 0.6, 7, 0.3);
  // Chimney breast with its side returns, then a painting on it.
  brickFace(p, breast, shade(BRICK, -0.03), MORTAR);
  p.rect(breast.x, breast.y, 3, breast.h, "rgba(20,10,10,0.18)");
  p.rect(breast.x + breast.w - 3, breast.y, 3, breast.h, "rgba(20,10,10,0.22)");
  p.box(662, 6, 36, 24, { v: ["#b48a4a", "#7a5428"] }, 2, 2);
  p.box(665, 9, 30, 18, { v: ["#f6c48a", "#e58b5a", "#8a4f6e"] }, 1);
  p.shape({ x: 665, y: 16, w: 30, h: 11 }, "#4a3a5e", (c) => {
    c.moveTo(665, 27);
    c.lineTo(665, 21);
    c.quadraticCurveTo(674, 15, 681, 20);
    c.quadraticCurveTo(688, 16, 695, 19);
    c.lineTo(695, 27);
    c.closePath();
  });
  p.ellipse(688, 14, 2.6, 2.6, "#fff1c4");
  // Surround: brick with a soot shadow over the opening, a stone arch and keystone.
  brickFace(p, surround, BRICK, MORTAR);
  p.rect(surround.x, surround.y, 3, surround.h, "rgba(255,230,200,0.12)");
  p.rect(surround.x + surround.w - 3, surround.y, 3, surround.h, "rgba(20,10,10,0.2)");
  const arch = { x: O.x - 6, y: O.y - 6, w: O.w + 12, h: O.h + 6 };
  p.box(arch.x, arch.y, arch.w, arch.h, { v: [shade(STONE, 0.06), STONE, shade(STONE, -0.08)] }, [30, 30, 0, 0]);
  p.stroke("rgba(80,70,60,0.35)", 0.8, (c) => {
    // Voussoir joints fanning round the arch.
    const cx = O.x + O.w / 2;
    const cy = O.y + 26;
    for (let i = 1; i < 8; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      c.moveTo(cx + Math.cos(a) * 30, cy + Math.sin(a) * 26);
      c.lineTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 38);
    }
  });
  p.box(O.x + O.w / 2 - 6, arch.y - 2, 12, 9, shade(STONE, 0.1), 1.5);
  // The firebox, clipped to its arched opening: back wall, side walls, ash bed, logs and embers.
  const opening = (c: PathPen) => c.roundRect(O.x, O.y, O.w, O.h, [24, 24, 0, 0]);
  p.clip(opening, () => {
    p.rect(O.x, O.y, O.w, O.h, { v: ["#0e0907", "#2a1710", "#4a2414"] });
    for (const [i, b] of brickCourses({ x: O.x + 10, y: O.y + 6, w: O.w - 20, h: O.h - 12 }, 14, 7).entries())
      p.rect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, `rgba(120,60,40,${0.12 + hash(i, 5) * 0.08})`);
    for (const left of [true, false]) {
      const x0 = left ? O.x : O.x + O.w;
      const x1 = left ? O.x + 10 : O.x + O.w - 10;
      p.shape({ x: Math.min(x0, x1), y: O.y, w: 10, h: O.h }, "rgba(0,0,0,0.35)", (c) => {
        c.moveTo(x0, O.y);
        c.lineTo(x1, O.y + 8);
        c.lineTo(x1, O.y + O.h - 6);
        c.lineTo(x0, O.y + O.h);
        c.closePath();
      });
    }
    const bed = O.y + O.h - 6;
    p.rect(O.x, bed, O.w, 6, { v: ["#3a2a22", "#241812"] });
    p.ellipse(O.x + O.w / 2, bed + 2, O.w * 0.4, 4, { v: ["#ff9a3c", "#c2410c"] });
    // Two logs crossed on the grate, with their cut ends.
    p.box(651, 97, 40, 7, { v: ["#7a4a2a", "#4a2a16"] }, 3.5);
    p.box(669, 95, 40, 7, { v: ["#8a5632", "#55311a"] }, 3.5);
    p.ellipse(653, 100.5, 2.6, 3.4, "#c89a6a");
    p.ellipse(707, 98.5, 2.6, 3.4, "#c89a6a");
    p.rect(660, 103, 40, 1.5, "rgba(255,170,80,0.7)");
    p.rect(O.x + 6, bed + 4, O.w - 12, 1.4, "#3b3b3b");
  });
  // Mantel: a deep shelf with a lit top face, a front edge and two corbels.
  p.box(612, 47, 8, 8, { v: ["#6a4a32", "#4a3222"] }, [0, 0, 3, 3]);
  p.box(740, 47, 8, 8, { v: ["#6a4a32", "#4a3222"] }, [0, 0, 3, 3]);
  p.box(600, 37, 160, 6, { v: ["#9a7254", "#80593e"] }, [2, 2, 0, 0], 3);
  p.box(600, 42, 160, 6, { v: ["#5e412c", "#46301f"] }, [0, 0, 2, 2]);
  p.rect(602, 37.6, 156, 0.8, "rgba(255,235,210,0.35)");
  // On the mantel: candles, a photo, a vase of flowers and a little clock.
  for (const cx of [610, 750]) {
    p.box(cx - 3, 27, 6, 12, { h: ["#e9e0cf", "#fbf6ec", "#d9cfbd"] }, 1.5);
    p.ellipse(cx, 24.5, 1.6, 2.8, "#ffcf6b");
    p.glow(cx, 25, 22, "#ffcf7a", 0.35, 1);
  }
  p.box(628, 26, 16, 13, "#3e5f86", 1.5);
  p.box(630.5, 28.5, 11, 8, { v: ["#bfe3f5", "#e8c07a"] }, 1);
  p.box(718, 28, 9, 11, { h: ["#2f7d6b", "#4fa68e", "#2a6a5a"] }, [2, 2, 3, 3]);
  for (const [fx, fy, colour] of [
    [719, 23, "#f2a0b4"],
    [723, 21, "#f6d06b"],
    [727, 24, "#f2a0b4"],
  ] as const) {
    p.stroke("#3f8f5a", 0.8, (c) => {
      c.moveTo(722.5, 28);
      c.lineTo(fx, fy);
    });
    p.ellipse(fx, fy, 2.2, 2.2, colour);
  }
  p.box(736, 30, 9, 9, "#c9a227", 4.5);
  p.ellipse(740.5, 34.5, 3, 3, "#f8f1df");
  // Hearth: a stone slab in two pieces with a lit top and a front lip.
  p.box(F.x, 106, F.w, 11, { v: [shade(STONE, 0.08), STONE] }, [2, 2, 0, 0]);
  p.box(F.x, 116, F.w, 6, { v: [shade(STONE, -0.12), shade(STONE, -0.2)] }, [0, 0, 2, 2]);
  p.rect(F.x + F.w / 2, 106, 0.8, 11, "rgba(80,70,60,0.35)");
  p.rect(F.x + 2, 106.4, F.w - 4, 0.8, "rgba(255,255,255,0.3)");
  // The fire lights the hearth and the floor in front of it at night.
  p.glow(O.x + O.w / 2, 104, 34, "#ff9a3c", 0.55, 0.6);
  p.glow(O.x + O.w / 2, 140, 96, "#ff9a3c", 0.32, 0.5);
}
