/*
 * A name style as a canvas fill, for the lobby's name tags (the canvas cannot use CSS classes).
 * Tags sit on a dark pill, so these are the dark-theme colours of `cosmetics.css`, in the same flat
 * cel look: `stops` are hard bands of colour across the text (never a blend) and the shadow is a
 * hard offset copy of the text, not a blurred glow.
 */

export type NameCanvasFill = {
  /** Solid text colour, used when there are no `stops`. */
  color: string;
  /** Left-to-right hard bands of colour across the text, equal shares. */
  stops?: readonly string[];
  /** A hard drop shadow behind the text, offset by `offset` px down and right (no blur). */
  shadow?: { color: string; offset: number };
  /** The bands scroll with time (shimmer, rainbow, lava): the caller may offset them by its clock. */
  animated?: true;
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
  ember: { color: "#ff9a52", shadow: { color: "#b8360a", offset: 1.5 } },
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
  glitch: {
    color: "#ffffff",
    stops: ["#ff9ab8", "#ffffff", "#ffffff", "#9aeaff"],
    shadow: { color: "#00d5ff", offset: 1 },
    animated: true,
  },
  // Packs (p244).
  handwritten: { color: "#7fb2ff" },
  typewriter: { color: "#f1ece0" },
  bubble: { color: WHITE, shadow: { color: "#db2777", offset: 1 } },
  frost: { color: "#e0f2fe", shadow: { color: "#0369a1", offset: 1 } },
  lava: { color: "#f97316", stops: ["#b91c1c", "#f97316", "#fde047", "#f97316", "#b91c1c"], animated: true },
  hologram: {
    color: "#a78bfa",
    stops: ["#22d3ee", "#a78bfa", "#f472b6", "#a3e635", "#22d3ee"],
    animated: true,
  },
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

/**
 * Sets `ctx.fillStyle` (and the glow) for a tag whose text is centred on `x` and `width` wide.
 * Call `clearNameFill(ctx)` after drawing so the glow does not leak into later shapes.
 * Returns false and touches nothing for `plain` and unknown ids.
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
    // Hard bands: each colour starts where the last one stops (two stops at one offset). Animated
    // styles scroll them, one sweep every 4 s; still under reduced motion.
    const stops = fill.stops;
    const shift = fill.animated && !reducedMotion ? ((now % 4000) / 4000) * width : 0;
    const gradient = ctx.createLinearGradient(x - width / 2 - shift, 0, x + width / 2 + width - shift, 0);
    // The band run covers two text widths (so it can scroll): the colours repeat once.
    const run = [...stops, ...stops];
    run.forEach((stop, index) => {
      gradient.addColorStop(index / run.length, stop);
      gradient.addColorStop((index + 1) / run.length, stop);
    });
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
