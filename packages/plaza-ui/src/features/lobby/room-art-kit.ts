/**
 * What every room painter shares: the paint calls, a room's palette, the colour maths and the small
 * props drawn in more than one room. room-art.ts paints the original rooms, room-art-world.ts the
 * newer ones; both import from here so neither imports the other.
 *
 * Every painter speaks lobby units. A `Paint` comes in two builds:
 *
 * - rich (`richPaint`): the room as people see it, painted once into a canvas at the display scale.
 *   The plain `p(x, y, w, h, colour)` call of the decor tables becomes a softly rounded block lit
 *   from above, `SHADOW` becomes a soft shadow that falls away from the light, and the extra calls
 *   (`box`, `ellipse`, `shape`, `contact`, `glow`...) add curves, gradients and light.
 * - flat (`flatPaint`): the old one-pixel-per-`UNIT` blocks in solid colours. Nobody sees it; the
 *   seasonal decor reads its pixels to find bare floor and wall (season-decor.ts).
 */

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

/** Corner radius a plain block gets: soft, but never more than a quarter of its short side. */
export const autoRadius = (w: number, h: number): number => (Math.min(w, h) < 4 ? 0 : Math.min(3, w / 4, h / 4));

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
 * A soft shadow as stacked rounded boxes, each a bit larger and fainter: the light's offset for
 * `lift` units of height, spread wider the higher the thing stands. Cheaper than a blur at any scale.
 */
export function shadowRings(box: Box, lift: number, light: Light, alpha = 0.16): (Box & { a: number; r: number })[] {
  const ox = light.dx * lift;
  const oy = light.dy * lift;
  const spread = 1 + lift * 0.35;
  const a = (alpha * (0.55 + 0.45 * light.strength)) / 3;
  const out: (Box & { a: number; r: number })[] = [];
  for (let i = 0; i < 3; i++) {
    const g = i * spread;
    out.push({ x: box.x + ox - g, y: box.y + oy - g, w: box.w + g * 2, h: box.h + g * 2, a, r: 3 + g });
  }
  return out;
}

/** Floor planks for a band of floor: staggered rows of random lengths, each with a shade offset. */
export function plankRows(
  width: number,
  top: number,
  bottom: number,
  rowH = 32,
): { x: number; y: number; w: number; h: number; tone: number; mixT: number; seed: number }[] {
  const out: { x: number; y: number; w: number; h: number; tone: number; mixT: number; seed: number }[] = [];
  for (let y = top, row = 0; y < bottom; y += rowH, row++) {
    let x = -hash(row) * 160;
    for (let k = 0; x < width; k++) {
      const len = 110 + hash(row, k) * 120;
      out.push({
        x,
        y,
        w: len,
        h: rowH,
        tone: (hash(row + 3, k) - 0.5) * 0.06,
        mixT: hash(k, row + 9),
        seed: row * 97 + k,
      });
      x += len;
    }
  }
  return out;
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
  /** A block: in the rich build softly rounded and lit from above; `SHADOW` becomes a soft shadow. */
  (x: number, y: number, w: number, h: number, fill: Fill): void;
  /** A sharp flat rectangle, for grids and things that tile. */
  rect(x: number, y: number, w: number, h: number, fill: Fill): void;
  /** A rounded box, with a soft shadow under it when `lift` (its height in units) is given. */
  box(x: number, y: number, w: number, h: number, fill: Fill, r?: Radius, lift?: number): void;
  ellipse(cx: number, cy: number, rx: number, ry: number, fill: Fill, lift?: number): void;
  /** A free shape inside `box` (which also aims its gradient and stands in for it in the flat build). */
  shape(box: Box, fill: Fill, draw: (path: PathPen) => void, lift?: number): void;
  /** Lines: grain, seams, stitching. Rich build only. */
  stroke(colour: string, width: number, draw: (path: PathPen) => void, dash?: readonly number[]): void;
  /** A soft dark blob where a thing meets the floor (ambient occlusion). Rich build only. */
  contact(cx: number, cy: number, rx: number, ry: number, alpha?: number): void;
  /** A soft drop shadow for a box standing `lift` units high. */
  shadow(x: number, y: number, w: number, h: number, lift?: number): void;
  /** A pool of lamp light, added after the room's colour grade so it stays warm. Rich build, lamps on. */
  glow(cx: number, cy: number, r: number, colour: string, alpha: number, squash?: number): void;
  /** Fine grain over an area (carpet, plaster, concrete). Rich build only. */
  grain(x: number, y: number, w: number, h: number, alpha?: number): void;
  readonly rich: boolean;
  readonly light: Light;
  /** Lamps are lit: dusk to dawn, or always in a room without windows. */
  readonly lampsOn: boolean;
};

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
    grain: none,
    rich: false,
    light: OVERHEAD,
    lampsOn: false,
  });
}

/** What a recording painter saw, for tests: the call and its box in units. */
export type PaintCall = { op: string; x: number; y: number; w: number; h: number; fill: string };

/** A painter that records boxes instead of drawing, for tests. */
export function recordingPaint(out: PaintCall[], rich = true): Paint {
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
    grain: () => {},
    rich,
    light: OVERHEAD,
    lampsOn: true,
  });
}

let noiseTile: HTMLCanvasElement | null = null;
/** A small tile of light and dark speckle on transparent, made once. */
function noise(): HTMLCanvasElement {
  if (noiseTile) return noiseTile;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const img = ctx.createImageData(96, 96);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = hash(i, 7);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v > 0.5 ? 255 : 0;
      img.data[i + 3] = Math.abs(v - 0.5) * 2 * 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  noiseTile = canvas;
  return canvas;
}

export type RichOptions = {
  /** Device pixels per lobby unit; the context is already scaled by it. */
  scale: number;
  light?: Light;
  lampsOn?: boolean;
};

/** A rich painter and `flush`, which paints the queued lamp light (call it after the colour grade). */
export function richPaint(ctx: CanvasRenderingContext2D, options: RichOptions): { p: Paint; flush: () => void } {
  const light = options.light ?? OVERHEAD;
  const glows: (() => void)[] = [];
  let grainPattern: CanvasPattern | null | undefined;

  const style = (fill: Fill, x: number, y: number, w: number, h: number): string | CanvasGradient => {
    if (typeof fill === "string") return fill;
    const vertical = "v" in fill;
    const stops = vertical ? fill.v : fill.h;
    const g = vertical ? ctx.createLinearGradient(0, y, 0, y + h) : ctx.createLinearGradient(x, 0, x + w, 0);
    stops.forEach((stop, i) => g.addColorStop(stops.length === 1 ? 0 : i / (stops.length - 1), stop));
    return g;
  };

  const shadow = (x: number, y: number, w: number, h: number, lift = 4, alpha = 0.16) => {
    for (const ring of shadowRings({ x, y, w, h }, lift, light, alpha)) {
      ctx.fillStyle = `rgba(24,14,30,${ring.a})`;
      ctx.beginPath();
      ctx.roundRect(ring.x, ring.y, ring.w, ring.h, Math.min(ring.r, ring.w / 2, ring.h / 2));
      ctx.fill();
    }
  };

  const box = (x: number, y: number, w: number, h: number, fill: Fill, r: Radius = autoRadius(w, h), lift?: number) => {
    if (w <= 0 || h <= 0) return;
    if (lift) shadow(x, y, w, h, lift);
    ctx.fillStyle = style(fill, x, y, w, h);
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, typeof r === "number" ? Math.min(r, w / 2, h / 2) : [...r]);
    ctx.fill();
  };

  const block = (x: number, y: number, w: number, h: number, fill: Fill) => {
    if (fill === SHADOW) {
      // The old offset shadow rectangle: the thing sits 3-4 units up-left of it.
      shadow(x - 3, y - 4, w, h, 5);
      return;
    }
    box(x, y, w, h, fill);
    // Lit from above with two thin solid bands rather than a gradient: on a software canvas a
    // gradient per block costs several times a plain fill, and hundreds of blocks add up.
    if (typeof fill === "string" && isHex(fill) && Math.min(w, h) >= 6) {
      const inset = Math.min(3, w / 4);
      ctx.fillStyle = shade(fill, 0.06);
      ctx.fillRect(x + inset, y + 0.8, w - inset * 2, Math.max(1, h * 0.14));
      ctx.fillStyle = shade(fill, -0.06);
      ctx.fillRect(x + inset, y + h * 0.84, w - inset * 2, h * 0.16 - 0.6);
    }
  };

  const p: Paint = Object.assign(block, {
    rect: (x: number, y: number, w: number, h: number, fill: Fill) => {
      ctx.fillStyle = style(fill, x, y, w, h);
      ctx.fillRect(x, y, w, h);
    },
    box,
    ellipse: (cx: number, cy: number, rx: number, ry: number, fill: Fill, lift?: number) => {
      if (lift) shadow(cx - rx, cy - ry, rx * 2, ry * 2, lift);
      ctx.fillStyle = style(fill, cx - rx, cy - ry, rx * 2, ry * 2);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    },
    shape: (b: Box, fill: Fill, draw: (path: PathPen) => void, lift?: number) => {
      if (lift) shadow(b.x, b.y, b.w, b.h, lift);
      ctx.fillStyle = style(fill, b.x, b.y, b.w, b.h);
      ctx.beginPath();
      draw(ctx);
      ctx.fill();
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
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, `rgba(30,18,10,${alpha})`);
      g.addColorStop(0.6, `rgba(30,18,10,${alpha * 0.45})`);
      g.addColorStop(1, "rgba(30,18,10,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
    shadow: (x: number, y: number, w: number, h: number, lift = 4) => shadow(x, y, w, h, lift),
    glow: (cx: number, cy: number, r: number, colour: string, alpha: number, squash = 0.6) => {
      if (!options.lampsOn) return;
      glows.push(() => {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.translate(cx, cy);
        ctx.scale(1, squash);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, rgba(colour, alpha));
        g.addColorStop(0.45, rgba(colour, alpha * 0.45));
        g.addColorStop(1, rgba(colour, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    },
    grain: (x: number, y: number, w: number, h: number, alpha = 0.05) => {
      if (grainPattern === undefined) {
        grainPattern = ctx.createPattern(noise(), "repeat");
        // One speckle per device pixel, whatever the scale.
        grainPattern?.setTransform(new DOMMatrix().scale(1 / options.scale));
      }
      if (!grainPattern) return;
      // Plain alpha blending: an "overlay" blend looks a touch richer but costs three times as much.
      ctx.save();
      ctx.globalAlpha = alpha * 0.5;
      ctx.fillStyle = grainPattern;
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    },
    rich: true,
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

const LEAVES = ["#2f7d4a", "#3f8f5a", "#4fa66b", "#5cb878"];

/** Leaves fanned out from a pot's rim. */
function leaves(p: Paint, x: number, y: number, count: number, length: number, spread: number) {
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (i / (count - 1) - 0.5) * spread;
    const len = length * (0.75 + hash(i, x) * 0.4);
    const tipX = x + Math.cos(angle) * len;
    const tipY = y + Math.sin(angle) * len;
    const nx = -Math.sin(angle) * len * 0.22;
    const ny = Math.cos(angle) * len * 0.22;
    const midX = x + Math.cos(angle) * len * 0.5;
    const midY = y + Math.sin(angle) * len * 0.5;
    const colour = LEAVES[i % LEAVES.length]!;
    p.shape(
      { x: Math.min(x, tipX) - 6, y: Math.min(y, tipY), w: Math.abs(tipX - x) + 12, h: Math.abs(tipY - y) + 2 },
      { v: [shade(colour, 0.12), shade(colour, -0.1)] },
      (c) => {
        c.moveTo(x, y);
        c.quadraticCurveTo(midX + nx, midY + ny, tipX, tipY);
        c.quadraticCurveTo(midX - nx, midY - ny, x, y);
      },
    );
  }
}

/** A round terracotta pot whose rim sits at `y`. */
function pot(p: Paint, x: number, y: number, half: number, height: number) {
  p.contact(x, y + height, half * 1.5, 5, 0.32);
  p.shape({ x: x - half, y, w: half * 2, h: height }, { h: ["#8e4f2c", "#c27a48", "#7d4426"] }, (c) => {
    c.moveTo(x - half, y + 2);
    c.lineTo(x + half, y + 2);
    c.lineTo(x + half * 0.72, y + height);
    c.quadraticCurveTo(x, y + height + 2, x - half * 0.72, y + height);
    c.closePath();
  });
  p.box(x - half - 1.5, y, half * 2 + 3, 5, "#d08a55", 2.5);
  p.ellipse(x, y + 1.5, half - 1, 2, "#3a2618");
}

export function plant(p: Paint, x: number, y: number) {
  if (!p.rich) {
    p(x - 10, y + 4, 20, 14, "#a0603a");
    p(x - 14, y - 16, 28, 20, "#3f8f5a");
    p(x - 8, y - 24, 16, 12, "#4fa66b");
    return;
  }
  pot(p, x, y + 2, 11, 17);
  leaves(p, x, y + 3, 7, 24, 2.6);
}

/** A tall leafy plant in a pot, for corners. */
export function bigPlant(p: Paint, x: number, y: number) {
  if (!p.rich) {
    p(x - 12, y + 6, 24, 18, "#8a5a2b");
    p(x - 20, y - 22, 40, 26, "#2f7d4a");
    p(x - 8, y - 40, 16, 34, "#4fa66b");
    return;
  }
  pot(p, x, y + 4, 13, 20);
  leaves(p, x, y + 5, 9, 44, 2.2);
}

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
  p.box(x, y, w, h, edge, r, 1.5);
  p.box(x + 7, y + 7, w - 14, h - 14, field, Math.max(2, r - 4));
  p.box(x + 16, y + 16, w - 32, h - 32, { v: [shade(centre, 0.03), shade(centre, -0.03)] }, Math.max(2, r - 8));
  p.stroke(
    rgba(isHex(stitch) ? stitch : "#ffffff", 0.35),
    1.5,
    (c) => c.roundRect(x + 11, y + 11, w - 22, h - 22, Math.max(2, r - 6)),
    [5, 4],
  );
}

/** A little stack of wooden crates. */
export function crate(p: Paint, x: number, y: number, w = 40, h = 32) {
  p.box(x, y, w, h, { v: ["#c99a68", "#b07b4f", "#94643c"] }, 2, 4);
  p.box(x, y, w, 6, "#d4a776", [2, 2, 0, 0]);
  p.rect(x + 2, y + 8, w - 4, 2, "#8a5a2b");
  p.rect(x + 2, y + h - 8, w - 4, 2, "#8a5a2b");
  p.rect(x + 4, y + 8, 3, h - 12, "#8a5a2b");
  p.rect(x + w - 7, y + 8, 3, h - 12, "#8a5a2b");
  p.stroke("rgba(90,50,20,0.25)", 1.4, (c) => {
    c.moveTo(x + 7, y + 10);
    c.lineTo(x + w - 7, y + h - 10);
  });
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

/** A glass sheen across a screen or window: a pale diagonal band. Rich build only. */
export function sheen(p: Paint, x: number, y: number, w: number, h: number, alpha = 0.14) {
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
