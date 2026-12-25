import { BAR_HEIGHT } from "./touch-layout";

/**
 * Who gets which part of the lobby, worked out in one place: a row of two cards, the same height: the
 * canvas card with the room (and its own bar, chips, zoom and minimap), then the side panel, which
 * shows one thing at a time (chat, an app, the map). Nothing ever lies over the canvas: opening a panel makes the canvas narrower. Pure: the
 * row's size and what is open in, rectangles out (CSS pixels from the row's top left, before the
 * safe-area insets).
 */

export type Rect = { x: number; y: number; width: number; height: number };

/** What a panel is for decides how wide it starts and how narrow it may get. */
export type PanelGroup = "talk" | "app" | "work" | "page";

export const PANEL_SIZE: Readonly<Record<PanelGroup, { start: number; min: number }>> = {
  /** Chat, messages, people, and the things in the room. */
  talk: { start: 352, min: 300 },
  /** Plaza's apps, the look editor, the inventory, the map. */
  app: { start: 480, min: 360 },
  /** The work board, the create form, the wiki library. */
  work: { start: 736, min: 440 },
  /** A whole page of the host: all the row has beside a strip of the room. */
  page: { start: Infinity, min: 440 },
};

/** Between the cards. */
export const CARD_GAP = 12;
/** The canvas never gets narrower than this beside the panels. */
export const CANVAS_MIN = 520;
/** Beside a whole page the room is a strip: you, the people by you and the action bar. */
export const CANVAS_STRIP = 340;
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
};

export type Limits = { min: number; max: number };

export type StageRegions = {
  /** The card the room is drawn in. */
  canvas: Rect;
  panel: Rect | null;
  /** How far it may be dragged now. */
  panelLimits: Limits;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(value)));

const wanted = (wish: Wish, start: number, limits: Limits) =>
  wish.expanded ? limits.max : clamp(wish.width ?? start, limits.min, limits.max);

export function stageRegions(ask: StageAsk): StageRegions {
  const { panel, margin } = ask;
  const none: Limits = { min: 0, max: 0 };
  const width = Math.max(0, ask.width - margin * 2);
  const height = Math.max(0, ask.height - margin * 2);
  const right = margin + width;
  const whole: Rect = { x: margin, y: margin, width, height };
  if (!ask.side || !panel) return { canvas: whole, panel: null, panelLimits: none };

  const page = panel.group === "page";
  /** What the panel takes from the canvas at most; a page may be dragged, or made, as wide as the whole row. */
  const room = Math.max(0, width - (page ? CANVAS_STRIP : CANVAS_MIN) - CARD_GAP);
  const size = PANEL_SIZE[panel.group];
  const panelLimits: Limits = { min: Math.min(size.min, room), max: page ? width : room };
  const wide = wanted(panel, Math.min(size.start, room), panelLimits);
  const rect: Rect = { x: right - wide, y: margin, width: wide, height };
  const left = Math.max(0, rect.x - CARD_GAP - margin);
  // Under a page that covers the row the room keeps its strip, so it never lays itself out for no width.
  const canvas = { ...whole, width: page ? Math.max(left, Math.min(width, CANVAS_STRIP)) : left };
  return { canvas, panel: rect, panelLimits };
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

export type Widths = Partial<Record<PanelGroup, number>>;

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
    for (const part of ["talk", "app", "work", "page"] as const) {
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
