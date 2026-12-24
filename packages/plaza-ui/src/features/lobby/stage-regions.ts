import { BAR_HEIGHT } from "./touch-layout";

/**
 * Who gets which part of the lobby's stage, worked out in one place: the side panel, the map docked
 * beside it, and the free area that is left for the room, where the camera centres you and where the
 * chips, the minimap, the emote picker and the shortcuts go. Pure: the stage's size and what is
 * open in, rectangles out (CSS pixels from the stage's top left, before the safe-area insets).
 *
 * The rules: nothing lies under or over anything else, the action bar keeps its strip along the
 * bottom, and the room always keeps at least `ROOM_MIN` pixels of width, so you stay in view.
 */

export type Rect = { x: number; y: number; width: number; height: number };

/** What a panel is for decides how wide it starts and how narrow it may get. */
export type PanelGroup = "talk" | "app" | "work";

export const PANEL_SIZE: Readonly<Record<PanelGroup, { start: number; min: number }>> = {
  /** Chat, messages, people, and the things in the room. */
  talk: { start: 352, min: 300 },
  /** Plaza's apps, the look editor, the inventory. */
  app: { start: 480, min: 380 },
  /** The work board, the create form, the wiki library. */
  work: { start: 736, min: 440 },
};

/** Between the edge of the stage, the panels and each other. */
export const STAGE_GAP = 8;
/** The room never gets narrower than this beside the panels. */
export const ROOM_MIN = 420;
/** The docked map: under this its rooms are too small to tell apart or hit. */
export const MAP_MIN = 340;
export const MAP_MAX_START = 620;
/** Map over panel in one column: the least either is any use at. */
export const STACK_MAP_MIN = 210;
export const STACK_PANEL_MIN = 250;

export type Wish = {
  /** The width this person dragged it to, or null for the usual one. */
  width: number | null;
  /** As wide as the room allows. */
  expanded: boolean;
};

export type StageAsk = {
  width: number;
  height: number;
  /** Panels dock at the side (use-stage-layout.ts); false: they are sheets and dialogs over the room. */
  side: boolean;
  panel: (Wish & { group: PanelGroup }) | null;
  map: Wish | null;
};

export type Limits = { min: number; max: number };

export type StageRegions = {
  panel: Rect | null;
  /** The docked map: left of the panel, or on top of it in the same column. Null when it is closed or a dialog. */
  map: Rect | null;
  /** `beside`: next to the panel (or alone). `stacked`: over the panel. `dialog`: no room for both, the map covers the stage. */
  mapAs: "beside" | "stacked" | "dialog" | null;
  /** What is left of the room, above the action bar. */
  free: Rect;
  /** How far each may be dragged now. */
  panelLimits: Limits;
  mapLimits: Limits;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(value)));

const wanted = (wish: Wish, start: number, limits: Limits) =>
  wish.expanded ? limits.max : clamp(wish.width ?? start, limits.min, limits.max);

export function stageRegions(ask: StageAsk): StageRegions {
  const { width, panel, map } = ask;
  const bottom = Math.max(0, ask.height - BAR_HEIGHT);
  const none: Limits = { min: 0, max: 0 };
  if (!ask.side)
    return {
      panel: null,
      map: null,
      mapAs: map && "dialog",
      free: { x: 0, y: 0, width, height: bottom },
      panelLimits: none,
      mapLimits: none,
    };

  /** What the panels and their gaps may take from the room. */
  const room = Math.max(0, width - ROOM_MIN - STAGE_GAP * 2);
  const size = PANEL_SIZE[panel?.group ?? "talk"];
  const y = STAGE_GAP;
  const height = Math.max(0, bottom - STAGE_GAP);
  const right = width - STAGE_GAP;
  const column = (w: number, end = right): Rect => ({ x: end - w, y, width: w, height });
  const free = (left: number): Rect => ({ x: 0, y: 0, width: Math.max(0, left - STAGE_GAP), height: bottom });
  const mapStart = clamp(width * 0.36, MAP_MIN, MAP_MAX_START);
  const alone = (min: number): Limits => ({ min: Math.min(min, room), max: room });

  if (!map) {
    const panelLimits = alone(size.min);
    const rect = panel && column(wanted(panel, size.start, panelLimits));
    return {
      panel: rect,
      map: null,
      mapAs: null,
      free: rect ? free(rect.x) : { x: 0, y: 0, width, height: bottom },
      panelLimits,
      mapLimits: none,
    };
  }

  if (!panel) {
    const mapLimits = alone(MAP_MIN);
    const rect = column(wanted(map, mapStart, mapLimits));
    return { panel: null, map: rect, mapAs: "beside", free: free(rect.x), panelLimits: none, mapLimits };
  }

  // Side by side: the panel keeps its width as far as the map can spare it, the map takes what it wants of the rest.
  if (room - STAGE_GAP >= size.min + MAP_MIN) {
    const panelLimits = { min: size.min, max: room - STAGE_GAP - MAP_MIN };
    const side = column(wanted(panel, size.start, panelLimits));
    const mapLimits = { min: MAP_MIN, max: room - STAGE_GAP - side.width };
    const rect = column(wanted(map, mapStart, mapLimits), side.x - STAGE_GAP);
    return { panel: side, map: rect, mapAs: "beside", free: free(rect.x), panelLimits, mapLimits };
  }

  // One column: the map on top, the panel under it.
  const limits = alone(Math.max(size.min, MAP_MIN));
  if (height >= STACK_MAP_MIN + STAGE_GAP + STACK_PANEL_MIN) {
    const whole = column(wanted(panel, Math.max(size.start, MAP_MIN), limits));
    const top = clamp((height - STAGE_GAP) * 0.46, STACK_MAP_MIN, height - STAGE_GAP - STACK_PANEL_MIN);
    return {
      map: { ...whole, height: top },
      panel: { ...whole, y: whole.y + top + STAGE_GAP, height: whole.height - top - STAGE_GAP },
      mapAs: "stacked",
      free: free(whole.x),
      panelLimits: limits,
      mapLimits: limits,
    };
  }

  const rect = column(wanted(panel, size.start, alone(size.min)));
  return {
    panel: rect,
    map: null,
    mapAs: "dialog",
    free: free(rect.x),
    panelLimits: alone(size.min),
    mapLimits: none,
  };
}

/** CSS edges for a rectangle on the stage, moved in by the safe area where it touches the stage's edge. */
export function edgesOf(rect: Rect, stage: { width: number; height: number }) {
  return {
    top: `calc(${rect.y}px + env(safe-area-inset-top, 0px))`,
    right: `calc(${stage.width - rect.x - rect.width}px + env(safe-area-inset-right, 0px))`,
    bottom: `calc(${stage.height - rect.y - rect.height}px + env(safe-area-inset-bottom, 0px))`,
    width: rect.width,
  };
}

/** CSS for a box centred in the free area and no wider or taller than it, standing on the action bar's edge. */
export function overFree(free: Rect, width: number) {
  const fit = Math.min(width, Math.max(0, free.width - STAGE_GAP * 2));
  return {
    left: Math.round(free.x + (free.width - fit) / 2),
    width: fit,
    bottom: `calc(${BAR_HEIGHT}px + env(safe-area-inset-bottom, 0px))`,
    maxHeight: `calc(${Math.max(0, free.height - STAGE_GAP)}px - env(safe-area-inset-bottom, 0px))`,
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
