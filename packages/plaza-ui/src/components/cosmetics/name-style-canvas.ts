/*
 * A name style as a canvas fill, for the lobby's name tags (the canvas cannot use CSS classes).
 * Tags sit on a dark pill, so these are the dark-theme colours of `cosmetics.css` and
 * `cosmetics-names.css`, in the same look: `stops` blend across the text
 * and the shadow is a hard offset copy of the text, not a blurred
 * glow. `fx` carries what a style does over time (a glint, a flicker, a wave, sparks); every effect
 * is a pure function of the clock, so everyone in the room sees the same frame, and it rests in its
 * clearest state under reduced motion.
 *
 * Nothing here allocates per frame in the common path: gradients are built once per width and
 * moved with the canvas transform, letter widths are cached.
 */

export type NameFx =
  /** Each letter rides a swell a beat after the last; letters alternate `alt` and the fill colour. */
  | { kind: "wave"; alt: string }
  /** A tube that stutters on during the first second of each cycle, then holds. */
  | { kind: "flicker" }
  /** A pale band that crosses the word once per `period` ms. */
  | { kind: "glint"; color: string; period: number }
  /** Clean text with a 200 ms burst of split colour every 2.6 s. */
  | { kind: "glitch" }
  /** A block cursor after the name, blinking. */
  | { kind: "caret"; color: string }
  /** Small stars winking round the name. */
  | { kind: "twinkle"; color: string; glint?: { color: string; period: number } }
  /** Sparks lifting off the top of the letters. */
  | { kind: "sparks"; color: string }
  /** A hand-redrawn wobble in three steps. */
  | { kind: "jitter" }
  /** A lightning flash every 5 s: the text turns `color` with a cold offset copy. */
  | { kind: "flash"; color: string }
  /** The colour breathes between `fill.color` and `to`. */
  | { kind: "breathe"; to: string };

export type NameCanvasFill = {
  /** Solid text colour, used when there are no `stops`. */
  color: string;
  /** Colours across the text from left to right, blended, at equal steps. */
  stops?: readonly string[];
  /** One run of the stops over two text widths, instead of a run per width. */
  smooth?: true;
  /** A hard drop shadow behind the text, offset by `offset` px down and right (no blur). */
  shadow?: { color: string; offset: number };
  /** The bands scroll with time (shimmer, rainbow, lava): the caller may offset them by its clock. */
  animated?: true;
  /** One scroll takes this many ms (default 4000). */
  cycle?: number;
  /** The band run is this many text widths wide (default 2: the stops twice). `smooth` runs use 2 and one period. */
  repeat?: number;
  fx?: NameFx;
};

const WHITE = "#ffffff";

const FILLS: Record<string, NameCanvasFill> = {
  accent: { color: "#7fb2ff" },
  outline: { color: WHITE },
  gold: { color: "#f5c451" },
  dusk: { color: "#a78bfa", stops: ["#a78bfa", "#f472b6"] },
  serif: { color: WHITE },
  terminal: { color: "#6bff9a" },
  aurora: { color: "#67e8f9", stops: ["#67e8f9", "#c4b5fd", "#6ee7b7"] },
  neon: { color: "#5ff5d6", shadow: { color: "#0a6f60", offset: 1.5 } },
  arcade: { color: "#7fb2ff" },
  shimmer: { color: "#c4b5fd", stops: ["#a78bfa", "#e4d8ff", "#a78bfa"], animated: true },
  ember: {
    color: "#ff9a52",
    shadow: { color: "#b8360a", offset: 1.5 },
    fx: { kind: "breathe", to: "#ffcf4a" },
  },
  rainbow: {
    color: "#ff9ad5",
    stops: ["#ff6b9a", "#ffc46b", "#f6ff6b", "#6bffb8", "#6bd3ff", "#9a6bff"],
    animated: true,
  },
  marker: { color: "#fde047" },
  comic: { color: "#ffb26b", shadow: { color: "#1f2430", offset: 1 } },
  stencil: { color: "#6bff9a" },
  candy: { color: "#f472b6", stops: ["#f472b6", "#fbcfe8", "#f472b6", "#fbcfe8", "#f472b6"] },
  chrome: { color: "#e2e8f0", shadow: { color: "#475569", offset: 1 } },
  glitch: { color: WHITE, fx: { kind: "glitch" } },
  // Packs (p244).
  handwritten: { color: "#7fb2ff" },
  typewriter: { color: "#f1ece0" },
  bubble: { color: WHITE, shadow: { color: "#db2777", offset: 1 } },
  frost: { color: "#bae6fd", fx: { kind: "glint", color: WHITE, period: 6500 } },
  lava: { color: "#f97316", stops: ["#b91c1c", "#f97316", "#fde047", "#f97316", "#b91c1c"], animated: true },
  hologram: {
    color: "#a78bfa",
    stops: ["#22d3ee", "#a78bfa", "#f472b6", "#a3e635", "#22d3ee"],
    animated: true,
  },
  // 2.46: the moving styles.
  sweep: {
    color: "#a78bfa",
    stops: ["#60a5fa", "#a78bfa", "#f472b6", "#a78bfa", "#60a5fa"],
    smooth: true,
    animated: true,
    cycle: 6000,
  },
  molten: {
    color: "#ffae2b",
    stops: ["#e8541a", "#ffae2b", "#fff0a0", "#ffae2b", "#e8541a", "#ffae2b"],
    animated: true,
    cycle: 5000,
  },
  flicker: { color: "#ff6be6", shadow: { color: "#7a2d70", offset: 1 }, fx: { kind: "flicker" } },
  phosphor: { color: "#ffb000", fx: { kind: "caret", color: "#ffb000" } },
  wave: { color: "#67e8f9", fx: { kind: "wave", alt: "#c4b5fd" } },
  foil: { color: "#f5c451", fx: { kind: "glint", color: "#fff6c8", period: 5000 } },
  ink: { color: "#dfe7ff", fx: { kind: "glint", color: WHITE, period: 7000 } },
  thread: {
    color: "#ffc46b",
    stops: ["#ff6b9a", "#ffc46b", "#f6ff6b", "#6bffb8", "#6bd3ff", "#c39bff"],
    animated: true,
    cycle: 3200,
    repeat: 4,
  },
  glacier: { color: "#e0f2fe", fx: { kind: "twinkle", color: WHITE, glint: { color: WHITE, period: 6000 } } },
  cinder: { color: "#ff9a52", shadow: { color: "#7a2308", offset: 1 }, fx: { kind: "sparks", color: "#ffb347" } },
  stardust: { color: "#e9d5ff", fx: { kind: "twinkle", color: "#ffe08a" } },
  chalk: { color: "#f3efe6", shadow: { color: "#6b685f", offset: 0.8 }, fx: { kind: "jitter" } },
  storm: { color: "#bfdbfe", fx: { kind: "flash", color: WHITE } },
  "season-runner": { color: "#e3e6ea", shadow: { color: "#6b7380", offset: 1 } },
  "season-champion": {
    color: "#f5c451",
    stops: ["#f0b94a", "#ffe08a", "#f0b94a", "#ffe08a"],
    shadow: { color: "#8a5d00", offset: 1 },
    animated: true,
  },
};

/** The canvas fill for a name style id; null for `plain` and unknown ids (keep the tag's white). */
export const nameStyleCanvas = (id: string): NameCanvasFill | null => FILLS[id] ?? null;

/*
 * The lobby canvas has no React tree to read styles from, so the people in the room are kept in
 * a small registry that `useLobbyNameStyles` fills and the tag drawing reads by sub.
 */
let registry: ReadonlyMap<string, string> = new Map();
let titles: ReadonlyMap<string, string> = new Map();

export const setLobbyNameStyles = (
  styles: ReadonlyMap<string, string>,
  worn: ReadonlyMap<string, string> = new Map(),
) => {
  registry = styles;
  titles = worn;
};

/** The words under this person's name in the room, or null. */
export const lobbyTitle = (sub: string): string | null => titles.get(sub) ?? null;

/** The name style id this person wears in the room (`plain` when unknown). */
export const lobbyNameStyle = (sub: string): string => registry.get(sub) ?? "plain";

/* ---------- time, as pure functions ---------- */

/** Where `t` (0..1) falls on a polyline of [time, value] keys, eased between keys like `ease-in-out`. */
export function keyframes(t: number, keys: readonly (readonly [number, number])[]): number {
  for (let i = 1; i < keys.length; i += 1) {
    const [t1, v1] = keys[i]!;
    if (t <= t1) {
      const [t0, v0] = keys[i - 1]!;
      const k = t1 === t0 ? 1 : (t - t0) / (t1 - t0);
      return v0 + (v1 - v0) * (0.5 - 0.5 * Math.cos(Math.PI * k));
    }
  }
  return keys[keys.length - 1]![1];
}

/** The wave's height for a letter, in em: the CSS `pz-n-wave` keyframes (up 0.22, a small dip, home). */
export const waveLift = (now: number, index: number): number => {
  const t = (((now / 1600 - index * 0.0625) % 1) + 1) % 1;
  return keyframes(t, [
    [0, 0],
    [0.4, -0.22],
    [0.7, 0.04],
    [1, 0],
  ]);
};

/** A tube's brightness 0..1: it stutters during the first 13% of each 8 s, then holds at 1. */
export const flickerAlpha = (now: number): number => {
  const t = (now % 8000) / 8000;
  if (t >= 0.13) return 1;
  const steps: readonly (readonly [number, number])[] = [
    [0, 1],
    [0.02, 0.35],
    [0.04, 1],
    [0.06, 0.55],
    [0.07, 0.3],
    [0.09, 1],
    [0.11, 0.7],
    [0.13, 1],
  ];
  return keyframes(t, steps);
};

/** Split-colour offset in px for the glitch burst (0 outside the burst): 2.6 s cycle, burst at 86..97%. */
export const glitchOffset = (now: number): number => {
  const t = (now % 2600) / 2600;
  if (t < 0.86 || t >= 0.97) return 0;
  const steps = [3, -2, 4, -3, 1, 1];
  return steps[Math.min(steps.length - 1, Math.floor((t - 0.86) / 0.02))]!;
};

/** The lightning flash 0..1 (5 s cycle, three beats between 91% and 98%). */
export const flashLevel = (now: number): number => {
  const t = (now % 5000) / 5000;
  if (t < 0.91 || t >= 0.98) return 0;
  if (t < 0.925) return 0;
  if (t < 0.94) return 1;
  if (t < 0.955) return 0.15;
  return 0.9;
};

/** A glint's position along the word: 0..1 while it crosses, null while it waits (45% of the cycle). */
export const glintAt = (now: number, period: number): number | null => {
  const t = (now % period) / period;
  return t < 0.55 ? null : (t - 0.55) / 0.45;
};

const blinkOn = (now: number) => now % 1050 < 525;
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** `a` mixed toward `b` by `k` (0..1), both `#rrggbb`. */
export function mixHex(a: string, b: string, k: number): string {
  const p = (s: string, at: number) => Number.parseInt(s.slice(at, at + 2), 16);
  const m = (at: number) => Math.round(p(a, at) + (p(b, at) - p(a, at)) * k);
  return `rgb(${m(1)},${m(3)},${m(5)})`;
}

/* ---------- drawing ---------- */

const gradients = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasGradient>>();

/**
 * A band or glint gradient in "image space" (x from 0 to `span * width`), built once per width and
 * moved by translating the canvas, so a walking, scrolling tag allocates nothing per frame.
 */
function imageGradient(
  ctx: CanvasRenderingContext2D,
  key: string,
  width: number,
  span: number,
  build: (gradient: CanvasGradient) => void,
): CanvasGradient {
  let byKey = gradients.get(ctx);
  if (!byKey) gradients.set(ctx, (byKey = new Map()));
  const id = `${key}|${Math.round(width)}`;
  let gradient = byKey.get(id);
  if (!gradient) {
    if (byKey.size > 96) byKey.clear();
    gradient = ctx.createLinearGradient(0, 0, width * span, 0);
    build(gradient);
    byKey.set(id, gradient);
  }
  return gradient;
}

/**
 * The colours blended along a gradient `span` text widths long (a hard band cut single letters in two). A
 * scrolling run repeats and ends on its first colour, so it loops without a seam; a still one spends all its
 * colours on the word itself.
 */
function blendStops(gradient: CanvasGradient, fill: NameCanvasFill, span: number) {
  const stops = fill.stops!;
  if (!fill.animated) {
    stops.forEach((stop, index) => gradient.addColorStop(index / (stops.length - 1) / span, stop));
    return;
  }
  const count = stops.length * span;
  for (let index = 0; index <= count; index += 1) gradient.addColorStop(index / count, stops[index % stops.length]!);
}

const bandGradient = (ctx: CanvasRenderingContext2D, id: string, fill: NameCanvasFill, width: number) => {
  const stops = fill.stops!;
  const span = fill.smooth ? 2 : (fill.repeat ?? 2);
  return imageGradient(ctx, `b:${id}`, width, span, (gradient) => {
    if (fill.smooth) {
      stops.forEach((stop, index) => gradient.addColorStop(index / (stops.length - 1), stop));
      return;
    }
    blendStops(gradient, fill, span);
  });
};

const glintGradient = (ctx: CanvasRenderingContext2D, color: string, base: string, width: number) =>
  imageGradient(ctx, `g:${base}:${color}`, width, 3, (gradient) => {
    gradient.addColorStop(0, base);
    gradient.addColorStop(0.46, base);
    gradient.addColorStop(0.47, color);
    gradient.addColorStop(0.53, color);
    gradient.addColorStop(0.54, base);
    gradient.addColorStop(1, base);
  });

const letterWidths = new Map<string, number>();
function letterWidth(ctx: CanvasRenderingContext2D, ch: string): number {
  const key = `${ctx.font}|${ch}`;
  let width = letterWidths.get(key);
  if (width === undefined) {
    if (letterWidths.size > 2000) letterWidths.clear();
    width = ctx.measureText(ch).width;
    letterWidths.set(key, width);
  }
  return width;
}

/** Text with a gradient that lives in image space: `left` is where the image's x = 0 lands on the canvas. */
function fillImageText(
  ctx: CanvasRenderingContext2D,
  gradient: CanvasGradient,
  left: number,
  text: string,
  x: number,
  y: number,
) {
  ctx.save();
  ctx.translate(left, 0);
  ctx.fillStyle = gradient;
  ctx.fillText(text, x - left, y);
  ctx.restore();
}

/**
 * Sets `ctx.fillStyle` (and the hard shadow) for a tag whose text is centred on `x` and `width` wide.
 * Call `clearNameFill(ctx)` after drawing so the shadow does not leak into later shapes.
 * Returns false and touches nothing for `plain` and unknown ids. Kept for callers that draw the
 * text themselves; the lobby uses `drawNameText`, which also does the timed effects.
 */
export function applyNameFill(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  width: number,
  now: number,
  reducedMotion: boolean,
): boolean {
  const fill = nameStyleCanvas(id);
  if (!fill) return false;
  if (fill.stops && fill.stops.length > 1) {
    // Animated styles scroll the bands: one sweep per `cycle`, still under reduced motion.
    const span = fill.smooth ? 2 : (fill.repeat ?? 2);
    const shift =
      fill.animated && !reducedMotion
        ? ((now % (fill.cycle ?? 4000)) / (fill.cycle ?? 4000)) * width * (fill.smooth ? 2 : 1)
        : 0;
    const gradient = ctx.createLinearGradient(x - width / 2 - shift, 0, x - width / 2 - shift + width * span, 0);
    if (fill.smooth) {
      fill.stops.forEach((stop, index) => gradient.addColorStop(index / (fill.stops!.length - 1), stop));
    } else {
      blendStops(gradient, fill, span);
    }
    ctx.fillStyle = gradient;
  } else {
    ctx.fillStyle = fill.color;
  }
  if (fill.shadow) {
    ctx.shadowColor = fill.shadow.color;
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = fill.shadow.offset;
    ctx.shadowOffsetY = fill.shadow.offset;
  }
  return true;
}

export function clearNameFill(ctx: CanvasRenderingContext2D) {
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

/**
 * Draws a tag's text in the style `id`, centred on `x` with its middle on `y` (the caller has set
 * the font and `textBaseline = "middle"`), `width` being the tag's text box and `size` the font
 * size in px. Returns false and draws nothing for `plain` and unknown ids, so the caller paints
 * its own white text. Leaves `textAlign`, the shadow and the alpha as it found them.
 */
export function drawNameText(
  ctx: CanvasRenderingContext2D,
  id: string,
  text: string,
  x: number,
  y: number,
  width: number,
  size: number,
  now: number,
  reducedMotion: boolean,
): boolean {
  const fill = nameStyleCanvas(id);
  if (!fill) return false;
  const moving = !reducedMotion;
  const alpha = ctx.globalAlpha;
  const fx = fill.fx;
  const left = x - width / 2;
  const shadow = fill.shadow;
  const setShadow = () => {
    if (!shadow) return;
    ctx.shadowColor = shadow.color;
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = shadow.offset;
    ctx.shadowOffsetY = shadow.offset;
  };

  if (fx?.kind === "wave") {
    // Letter by letter, left to right, centred as a whole.
    ctx.textAlign = "left";
    let total = 0;
    for (const ch of text) total += letterWidth(ctx, ch);
    let at = x - total / 2;
    let index = 0;
    setShadow();
    for (const ch of text) {
      ctx.fillStyle = index % 2 === 1 ? fx.alt : fill.color;
      ctx.fillText(ch, at, y + (moving ? waveLift(now, index) * size : 0));
      at += letterWidth(ctx, ch);
      if (ch !== " ") index += 1;
    }
    ctx.textAlign = "center";
    clearNameFill(ctx);
    return true;
  }

  if (fx?.kind === "glitch" && moving) {
    const g = glitchOffset(now);
    if (g !== 0) {
      ctx.fillStyle = "#ff2d75";
      ctx.fillText(text, x - g, y);
      ctx.fillStyle = "#00d5ff";
      ctx.fillText(text, x + g, y);
    }
  }
  if (fx?.kind === "flicker" && moving) ctx.globalAlpha = alpha * flickerAlpha(now);

  let jx = 0;
  let jy = 0;
  if (fx?.kind === "jitter" && moving) {
    const step = Math.floor((now % 900) / 300);
    jx = [0, 0.03, -0.03][step]! * size;
    jy = [0, -0.02, 0.02][step]! * size;
  }

  let caret = 0;
  if (fx?.kind === "caret") {
    caret = size * 0.62;
  }
  const cx = x + jx - caret / 2;
  const cy = y + jy;

  // The body.
  if (fill.stops && fill.stops.length > 1) {
    const cycle = fill.cycle ?? 4000;
    const shift = fill.animated && moving ? ((now % cycle) / cycle) * width * (fill.smooth ? 2 : 1) : 0;
    setShadow();
    fillImageText(ctx, bandGradient(ctx, id, fill, width), left - shift, text, cx, cy);
  } else {
    let color = fill.color;
    if (fx?.kind === "breathe" && moving) {
      const k = 0.6 * (0.5 - 0.5 * Math.cos((now / 2200) * Math.PI));
      color = mixHex(fill.color, fx.to, k);
    }
    if (fx?.kind === "flash" && moving) {
      const level = flashLevel(now);
      if (level > 0) {
        ctx.fillStyle = "#38bdf8";
        ctx.fillText(text, cx + level * size * 0.12, cy - level * size * 0.06);
        color = mixHex(fill.color, fx.color, level);
      }
    }
    setShadow();
    const glint = fx?.kind === "glint" ? fx : fx?.kind === "twinkle" ? fx.glint : undefined;
    const at = glint && moving ? glintAt(now, glint.period) : null;
    if (glint && at !== null) {
      // The glint's image is three words wide with the band in the middle; it travels from the
      // left of the word to the right of it.
      const gradient = glintGradient(ctx, glint.color, color, width);
      fillImageText(ctx, gradient, left - (2 - 2 * at) * width, text, cx, cy);
    } else {
      ctx.fillStyle = color;
      ctx.fillText(text, cx, cy);
    }
  }
  clearNameFill(ctx);
  ctx.globalAlpha = alpha;

  // Overlays.
  if (fx?.kind === "caret" && (!moving || blinkOn(now))) {
    const half = ctx.measureText(text).width / 2;
    ctx.fillStyle = fx.color;
    ctx.fillRect(cx + half + size * 0.12, y - size * 0.4, size * 0.5, size * 0.88);
  }
  if (fx?.kind === "twinkle") {
    ctx.fillStyle = fx.color;
    const half = Math.min(width, ctx.measureText(text).width + size) / 2;
    for (let i = 0; i < 5; i += 1) {
      const phase = moving ? (((now / 2600 + (i % 2) * 0.5 + i * 0.13) % 1) + 1) % 1 : 0.5;
      const on = keyframes(phase, [
        [0, 0],
        [0.45, 1],
        [0.55, 1],
        [1, 0],
      ]);
      if (on < 0.2) continue;
      const px = x + (hash(i + 1) * 2 - 1) * half;
      const py = y + (hash(i + 9) * 2 - 1) * size * 0.62;
      ctx.globalAlpha = alpha * on;
      ctx.fillRect(px - 0.8, py - 0.8, 1.8, 1.8);
    }
    ctx.globalAlpha = alpha;
  }
  if (fx?.kind === "sparks" && moving) {
    ctx.fillStyle = fx.color;
    const half = ctx.measureText(text).width / 2;
    for (let i = 0; i < 5; i += 1) {
      const t = (((now / 2400 + i * 0.2) % 1) + 1) % 1;
      const fade = t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75;
      ctx.globalAlpha = alpha * Math.max(0, fade);
      ctx.fillRect(x + (hash(i + 3) * 2 - 1) * half, y - size * 0.35 - t * size * 1.1, 1.6, 1.6);
    }
    ctx.globalAlpha = alpha;
  }
  return true;
}
