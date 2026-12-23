/*
 * A name style as a canvas fill, for the lobby's name tags (the canvas cannot use CSS classes).
 * Tags sit on a dark pill, so these are the dark-theme colours of `cosmetics.css`. Pure: the
 * caller turns `stops` into a gradient across the text width and sets the shadow fields on the context.
 */

export type NameCanvasFill = {
  /** Solid text colour, used when there are no `stops`. */
  color: string;
  /** Left-to-right gradient colours across the text. */
  stops?: readonly string[];
  /** Glow behind the text (`ctx.shadowColor` / `ctx.shadowBlur`). */
  shadow?: { color: string; blur: number };
  /** Gradient scrolls with time (shimmer, rainbow, ember): the caller may offset it by its clock. */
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
  neon: { color: "#5ff5d6", shadow: { color: "#5ff5d6", blur: 6 } },
  arcade: { color: "#7fb2ff" },
  shimmer: { color: "#c4b5fd", stops: ["#a78bfa", "#ffffff", "#a78bfa"], animated: true },
  ember: { color: "#ff9a52", shadow: { color: "#ff6a1a", blur: 6 }, animated: true },
  rainbow: {
    color: "#ff9ad5",
    stops: ["#ff6b9a", "#ffc46b", "#f6ff6b", "#6bffb8", "#6bd3ff", "#9a6bff"],
    animated: true,
  },
  marker: { color: "#fde047" },
  comic: { color: "#ffb26b", shadow: { color: "#1f2430", blur: 2 } },
  stencil: { color: "#6bff9a" },
  candy: { color: "#f472b6", stops: ["#f472b6", "#ffffff", "#f472b6", "#ffffff", "#f472b6"] },
  chrome: { color: "#e2e8f0", stops: ["#94a3b8", "#ffffff", "#64748b", "#ffffff"] },
  glitch: {
    color: "#ffffff",
    stops: ["#ff2d75", "#ffffff", "#ffffff", "#00d5ff"],
    shadow: { color: "#00d5ff", blur: 3 },
    animated: true,
  },
  "season-runner": { color: "#e3e6ea", stops: ["#aab2bd", "#ffffff", "#aab2bd"] },
  "season-champion": {
    color: "#f5c451",
    stops: ["#f0b94a", "#fff7d1", "#ffd45c"],
    shadow: { color: "#f0b94a", blur: 5 },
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
    // Scroll the gradient for animated styles: one sweep every 4 s, still under reduced motion.
    const shift = fill.animated && !reducedMotion ? ((now % 4000) / 4000) * width : 0;
    const gradient = ctx.createLinearGradient(x - width / 2 - shift, 0, x + width / 2 + width - shift, 0);
    fill.stops.forEach((stop, index) => gradient.addColorStop(index / (fill.stops!.length - 1), stop));
    ctx.fillStyle = gradient;
  } else {
    ctx.fillStyle = fill.color;
  }
  if (fill.shadow) {
    ctx.shadowColor = fill.shadow.color;
    ctx.shadowBlur = fill.shadow.blur;
  }
  return true;
}

export function clearNameFill(ctx: CanvasRenderingContext2D) {
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
}
