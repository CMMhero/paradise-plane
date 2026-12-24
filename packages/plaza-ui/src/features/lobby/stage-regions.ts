import { BAR_HEIGHT } from "./touch-layout";

/**
 * Who gets which part of the lobby, worked out in one place: a row of cards, all the same height. The
 * canvas card with the room (and its own bar, chips, zoom and minimap), then the map, then the side
 * panel. Nothing ever lies over the canvas: opening a panel makes the canvas narrower. Pure: the
 * row's size and what is open in, rectangles out (CSS pixels from the row's top left, before the
 * safe-area insets).
 */

export type Rect = { x: number; y: number; width: number; height: number };

/** What a panel is for decides how wide it starts and how narrow it may get. */
export type PanelGroup = "talk" | "app" | "work";

export const PANEL_SIZE: Readonly<Record<PanelGroup, { start: number; min: number }>> = {
  /** Chat, messages, people, and the things in the room. */
  talk: { start: 352, min: 300 },
  /** Plaza's apps, the look editor, the inventory. */
  app: { start: 480, min: 360 },
  /** The work board, the create form, the wiki library. */
  work: { start: 736, min: 440 },
};

/** Between the cards. */
export const CARD_GAP = 12;
/** The canvas never gets narrower than this beside the panels. */
export const CANVAS_MIN = 520;
/** The docked map: under this its rooms are too small to tell apart or hit. */
export const MAP_MIN = 340;
export const MAP_MAX_START = 560;
/** Map over panel in one column: the least either is any use at. */
export const STACK_MAP_MIN = 210;
export const STACK_PANEL_MIN = 250;

export type Wish = {
  /** The width this person dragged it to, or null for the usual one. */
  width: number | null;
  /** As wide as the canvas allows. */
  expanded: boolean;
};

export type StageAsk = {
  width: number;
  height: number;
  /** Kept free all round: full screen has no page around the cards. */
  margin: number;
  /** Panels dock at the side (use-stage-layout.ts); false: they are sheets and dialogs over the canvas. */
  side: boolean;
  panel: (Wish & { group: PanelGroup }) | null;
  map: Wish | null;
};

export type Limits = { min: number; max: number };

export type StageRegions = {
  /** The card the room is drawn in. */
  canvas: Rect;
  panel: Rect | null;
  /** The docked map: left of the panel, or on top of it in the same column. Null when it is closed or a dialog. */
  map: Rect | null;
  /** `beside`: next to the panel (or alone). `stacked`: over the panel. `dialog`: no room for both, it opens over the page. */
  mapAs: "beside" | "stacked" | "dialog" | null;
  /** How far each may be dragged now. */
  panelLimits: Limits;
  mapLimits: Limits;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(value)));

const wanted = (wish: Wish, start: number, limits: Limits) =>
  wish.expanded ? limits.max : clamp(wish.width ?? start, limits.min, limits.max);

export function stageRegions(ask: StageAsk): StageRegions {
  const { panel, map, margin } = ask;
  const none: Limits = { min: 0, max: 0 };
  const width = Math.max(0, ask.width - margin * 2);
  const height = Math.max(0, ask.height - margin * 2);
  const right = margin + width;
  /** A column of `w` that ends at `end`. */
  const column = (w: number, end = right): Rect => ({ x: end - w, y: margin, width: w, height });
  /** The canvas, up to the first column. */
  const upTo = (first: Rect | null): Rect => ({
    x: margin,
    y: margin,
    width: first ? Math.max(0, first.x - CARD_GAP - margin) : width,
    height,
  });
  const closed: StageRegions = {
    canvas: upTo(null),
    panel: null,
    map: null,
    mapAs: null,
    panelLimits: none,
    mapLimits: none,
  };
  if (!ask.side) return { ...closed, mapAs: map && "dialog" };

  /** What the columns may take from the canvas. */
  const room = Math.max(0, width - CANVAS_MIN - CARD_GAP);
  const size = PANEL_SIZE[panel?.group ?? "talk"];
  const mapStart = clamp(width * 0.32, MAP_MIN, MAP_MAX_START);
  const alone = (min: number): Limits => ({ min: Math.min(min, room), max: room });

  if (!map) {
    if (!panel) return closed;
    const panelLimits = alone(size.min);
    const rect = column(wanted(panel, size.start, panelLimits));
    return { ...closed, canvas: upTo(rect), panel: rect, panelLimits };
  }
  if (!panel) {
    const mapLimits = alone(MAP_MIN);
    const rect = column(wanted(map, mapStart, mapLimits));
    return { ...closed, canvas: upTo(rect), map: rect, mapAs: "beside", mapLimits };
  }

  // Three cards: the panel keeps its width as far as the map can spare it, the map takes what it wants of the rest.
  if (room - CARD_GAP >= size.min + MAP_MIN) {
    const panelLimits = { min: size.min, max: room - CARD_GAP - MAP_MIN };
    const side = column(wanted(panel, size.start, panelLimits));
    const mapLimits = { min: MAP_MIN, max: room - CARD_GAP - side.width };
    const rect = column(wanted(map, mapStart, mapLimits), side.x - CARD_GAP);
    return { canvas: upTo(rect), panel: side, map: rect, mapAs: "beside", panelLimits, mapLimits };
  }

  // One column: the map on top, the panel under it.
  if (height >= STACK_MAP_MIN + CARD_GAP + STACK_PANEL_MIN) {
    const limits = alone(Math.max(size.min, MAP_MIN));
    const whole = column(wanted(panel, Math.max(size.start, MAP_MIN), limits));
    const top = clamp((height - CARD_GAP) * 0.46, STACK_MAP_MIN, height - CARD_GAP - STACK_PANEL_MIN);
    return {
      canvas: upTo(whole),
      map: { ...whole, height: top },
      panel: { ...whole, y: whole.y + top + CARD_GAP, height: height - top - CARD_GAP },
      mapAs: "stacked",
      panelLimits: limits,
      mapLimits: limits,
    };
  }

  const panelLimits = alone(size.min);
  const rect = column(wanted(panel, size.start, panelLimits));
  return { ...closed, canvas: upTo(rect), panel: rect, mapAs: "dialog", panelLimits };
}

/** CSS for a box centred on the canvas and no wider or taller than it, standing on the action bar's edge. */
export function overBar(canvas: { width: number; height: number }, width: number) {
  const fit = Math.min(width, Math.max(0, canvas.width - 16));
  return {
    left: Math.round((canvas.width - fit) / 2),
    width: fit,
    bottom: `calc(${BAR_HEIGHT}px + env(safe-area-inset-bottom, 0px))`,
    maxHeight: `calc(${Math.max(0, canvas.height - BAR_HEIGHT - 8)}px - env(safe-area-inset-bottom, 0px))`,
  };
}

// ---------------------------------------------------------------------------------------------
// Dragged widths, per person
// ---------------------------------------------------------------------------------------------

export type SizedPart = PanelGroup | "map";
export type Widths = Partial<Record<SizedPart, number>>;

const keyOf = (sub: string) => `plaza-lobby:${sub}:widths`;

type Store = Pick<Storage, "getItem" | "setItem">;
function safeStorage(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readWidths(sub: string | null, storage: Store | null = safeStorage()): Widths {
  if (!sub) return {};
  try {
    const raw: unknown = JSON.parse(storage?.getItem(keyOf(sub)) ?? "{}");
    if (typeof raw !== "object" || raw === null) return {};
    const out: Widths = {};
    for (const part of ["talk", "app", "work", "map"] as const) {
      const value = (raw as Record<string, unknown>)[part];
      if (typeof value === "number" && Number.isFinite(value) && value > 0) out[part] = value;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveWidths(sub: string | null, widths: Widths, storage: Store | null = safeStorage()): void {
  if (!sub) return;
  try {
    storage?.setItem(keyOf(sub), JSON.stringify(widths));
  } catch {
    // Only a convenience.
  }
}
