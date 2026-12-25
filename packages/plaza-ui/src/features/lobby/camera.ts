import type { Edges } from "./room-edges";
import type { Point } from "@plaza/contracts";
import { damp } from "./interp";

/**
 * The lobby's zoom: a multiplier on the camera's own fit-to-stage scale (see `cameraFor`). It is a
 * view transform only. World coordinates, prediction and the netcode never see it; hit tests go
 * through the same camera (`screenToRoom`), so they stay right at any zoom.
 */

export const ZOOM_MIN = 0.6;
/**
 * Six times the fit-to-stage scale. People, props and labels are drawn live, so they stay sharp at
 * any zoom; only the cached still layer (room-layer.ts, capped in pixels so a phone never holds a
 * giant canvas) is scaled up past its cap, which looks soft rather than costing memory or repaints.
 * Eight steps of `ZOOM_STEP` from 1 land on this.
 */
export const ZOOM_MAX = 6;
/** One press of + or −, or one button tap. */
export const ZOOM_STEP = 1.25;
/** How fast the shown zoom catches up with the asked one, as an exponential time constant. */
const EASE_MS = 90;
/** Under this gap the shown zoom snaps onto the target. */
const SNAP = 0.002;

export const clampZoom = (zoom: number): number =>
  Number.isFinite(zoom) ? Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom)) : 1;

/** One step in (`direction` 1) or out (-1), landing exactly on 1 when a step crosses it. */
export function stepZoom(zoom: number, direction: 1 | -1): number {
  const next = clampZoom(direction > 0 ? zoom * ZOOM_STEP : zoom / ZOOM_STEP);
  if ((zoom < 1 && next > 1) || (zoom > 1 && next < 1)) return 1;
  return next;
}

/**
 * A wheel event as a new zoom. `deltaMode` 1 is lines (Firefox mouse wheels), 2 pages. A trackpad
 * pinch arrives as a wheel with Ctrl held and small deltas, so it gets a stronger factor.
 */
export function wheelZoom(zoom: number, deltaY: number, deltaMode: number, pinch: boolean): number {
  const px = deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 400 : deltaY;
  const limited = Math.max(-120, Math.min(120, px));
  return clampZoom(zoom * Math.exp(-limited * (pinch ? 0.01 : 0.0025)));
}

/** Two fingers that started `startDistance` apart and are now `distance` apart. */
export function pinchZoom(startZoom: number, startDistance: number, distance: number): number {
  if (startDistance <= 0 || distance <= 0) return clampZoom(startZoom);
  return clampZoom(startZoom * (distance / startDistance));
}

/** The shown zoom one frame of `dtMs` later. Reduced motion snaps straight to the target. */
export function easeZoom(shown: number, target: number, dtMs: number, reducedMotion: boolean): number {
  if (reducedMotion || Math.abs(target - shown) < SNAP) return target;
  return shown + (target - shown) * (1 - Math.exp(-Math.max(0, dtMs) / EASE_MS));
}

/** The camera aims this many seconds of walking ahead of you... */
const LEAD_S = 0.3;
/** ...but never more than this many room units. */
const LEAD_MAX = 64;
/** How stiffly the camera follows, per second (see `damp`). With the lead it settles a little ahead of you. */
const FOLLOW_RATE = 5;
/** How quickly the measured walking speed reacts, per second: smooths the frame-to-frame steps. */
const VELOCITY_RATE = 10;
/** A jump this far in one frame (a seat, a door, a fresh room) cuts instead of gliding. */
const CUT = 160;

/** The camera's follow state: where it looks, and how fast you were going. One per room, mutated per frame. */
export type Follow = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  lastX: number;
  lastY: number;
  ready: boolean;
};

export const createFollow = (): Follow => ({ x: 0, y: 0, vx: 0, vy: 0, lastX: 0, lastY: 0, ready: false });

const clampLead = (v: number, max: number) => Math.max(-max, Math.min(max, v * LEAD_S));

/** Share of the shorter view side the camera may lead you by, so you never walk out of frame. */
const LEAD_VIEW_SHARE = 0.15;

/**
 * The most the camera may aim ahead of you, in room units. Zoomed far in the view spans only a few
 * dozen units (a phone at 6x shows about 65), so the fixed 64 would push you off screen.
 */
export const leadLimit = (view: { width: number; height: number }, insetBottom: number, scale: number): number =>
  scale > 0 && Number.isFinite(scale)
    ? Math.min(LEAD_MAX, (Math.min(view.width, Math.max(1, view.height - insetBottom)) * LEAD_VIEW_SHARE) / scale)
    : LEAD_MAX;

/**
 * Where the camera looks this frame, for `cameraFor`: eased towards `target` (you) plus a little of
 * where you are heading, so walking feels smooth and you see more of the way ahead. A jump cuts.
 * Reduced motion looks straight at you, as before. Returns `f` itself (it is a point), so a frame
 * allocates nothing. The camera it feeds is the one taps go through, so hit tests stay exact.
 */
export function follow(
  f: Follow,
  target: Point | null,
  dtMs: number,
  reducedMotion: boolean,
  maxLead = LEAD_MAX,
): Point | null {
  if (!target) {
    f.ready = false;
    return null;
  }
  const cut = !f.ready || Math.hypot(target.x - f.lastX, target.y - f.lastY) > CUT;
  if (cut) {
    f.vx = 0;
    f.vy = 0;
  } else {
    const dt = Math.max(1, dtMs) / 1000;
    f.vx = damp(f.vx, (target.x - f.lastX) / dt, VELOCITY_RATE, dtMs);
    f.vy = damp(f.vy, (target.y - f.lastY) / dt, VELOCITY_RATE, dtMs);
  }
  f.lastX = target.x;
  f.lastY = target.y;
  f.ready = true;
  if (cut || reducedMotion) {
    f.x = target.x;
    f.y = target.y;
  } else {
    f.x = damp(f.x, target.x + clampLead(f.vx, maxLead), FOLLOW_RATE, dtMs);
    f.y = damp(f.y, target.y + clampLead(f.vy, maxLead), FOLLOW_RATE, dtMs);
  }
  return f;
}

const STORAGE_KEY = "plaza-lobby:zoom";

/** The zoom this device used last; 1 when none was saved or storage is blocked. */
export function readZoom(storage: Pick<Storage, "getItem"> | null = safeStorage()): number {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    return raw ? clampZoom(Number(raw)) : 1;
  } catch {
    return 1;
  }
}

export function saveZoom(zoom: number, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, String(Math.round(clampZoom(zoom) * 1000) / 1000));
  } catch {
    // Only a convenience.
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/**
 * The asked zoom, shared by the canvas (which eases towards it every frame), the wheel, pinch, the
 * keys and the HUD buttons. Kept outside React so a pinch does not re-render the page per frame;
 * the buttons subscribe with `useSyncExternalStore`.
 */
export type ZoomStore = {
  get: () => number;
  /** `instant` skips the easing once, for a pinch that tracks the fingers. */
  set: (zoom: number, options?: { instant?: boolean }) => void;
  /** True once after an instant `set`; the canvas reads it to snap. */
  takeInstant: () => boolean;
  /**
   * A zoom of its own for a while (a round of mini golf): starts at `start`, the person changes it as
   * usual, nothing of it is saved. The function it returns puts the zoom from before back.
   */
  borrow: (start: number) => () => void;
  subscribe: (listener: () => void) => () => void;
};

export function createZoomStore(initial = 1, save: (zoom: number) => void = saveZoom, saveDelayMs = 300): ZoomStore {
  let zoom = clampZoom(initial);
  let instant = false;
  let borrowed = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  const change = (next: number) => {
    const value = clampZoom(next);
    if (value === zoom) return false;
    zoom = value;
    for (const listener of listeners) listener();
    return true;
  };
  return {
    get: () => zoom,
    set: (next, options) => {
      if (options?.instant) instant = true;
      if (!change(next) || borrowed > 0) return;
      clearTimeout(timer);
      timer = setTimeout(() => save(zoom), saveDelayMs);
    },
    borrow: (start) => {
      const before = zoom;
      // A change still waiting to be saved is the one to come back to.
      if (timer !== undefined && borrowed === 0) {
        clearTimeout(timer);
        timer = undefined;
        save(before);
      }
      borrowed += 1;
      change(start);
      let done = false;
      return () => {
        if (done) return;
        done = true;
        borrowed -= 1;
        change(before);
      };
    },
    takeInstant: () => {
      const was = instant;
      instant = false;
      return was;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Drag to pan
// ---------------------------------------------------------------------------------------------

/**
 * Dragging the map looks around the room without walking. While panned the camera looks at a
 * fixed room point (the "look") instead of following you; walking by key or stick, the Recenter
 * button (C) or a new room clears it, and the camera glides back to you. Taps still go through
 * the same camera, so hit tests stay exact.
 */

/** CSS pixels a left press (or a finger) travels before it counts as a drag rather than a tap. */
export const PAN_THRESHOLD = 6;
/** How long a flick keeps gliding after release, as an exponential time constant. */
const GLIDE_MS = 220;
/** Under this speed (CSS px per ms) the glide stops. */
const GLIDE_STOP = 0.01;
/** A release this long after the last move is a hold, not a flick: no glide. */
export const GLIDE_HOLD_MS = 80;

export const pastPanThreshold = (start: Point, at: Point): boolean =>
  Math.hypot(at.x - start.x, at.y - start.y) > PAN_THRESHOLD;

type View = { width: number; height: number };
type Cam = { scale: number; x: number; y: number };

/** The room point at the middle of what the camera shows (above the bar inset): where a pan starts. */
export function cameraCentre(camera: Cam, view: View, insetBottom = 0): Point {
  const shown = Math.max(1, view.height - insetBottom);
  return { x: camera.x + view.width / 2 / camera.scale, y: camera.y + shown / 2 / camera.scale };
}

/**
 * Keeps a look point where the camera can actually centre on it at `scale`, so dragging past a
 * wall does nothing and dragging back answers at once. A room smaller than the view centres.
 */
export function clampLook(
  { size, ...room }: { size: View } & Partial<{ edges: Edges }>,
  view: View,
  scale: number,
  insetBottom: number,
  look: Point,
): Point {
  const { left, right, top } = room.edges ?? { left: 0, right: 0, top: 0 };
  const axis = (viewPx: number, length: number, centre: number, before: number, after: number) => {
    const span = viewPx / scale;
    if (span >= length) return length / 2;
    return Math.min(length + after - span / 2, Math.max(span / 2 - before, centre));
  };
  return {
    x: axis(view.width, size.width, look.x, left, right),
    y: axis(Math.max(1, view.height - insetBottom), size.height, look.y, top, 0),
  };
}

/** A drag of `dx`, `dy` CSS pixels moves the look the other way: the room follows the finger. */
export const dragLook = (look: Point, dx: number, dy: number, scale: number): Point => ({
  x: look.x - dx / scale,
  y: look.y - dy / scale,
});

/** A flick's velocity (CSS px per ms) one frame later; zero once it is too slow to see. */
export function decayGlide(v: Point, dtMs: number): Point {
  const k = Math.exp(-Math.max(0, dtMs) / GLIDE_MS);
  const x = v.x * k;
  const y = v.y * k;
  return Math.hypot(x, y) < GLIDE_STOP ? { x: 0, y: 0 } : { x, y };
}

/** The look while panned, or null while the camera follows you. Kept outside React like the zoom. */
export type PanStore = {
  get: () => Point | null;
  set: (look: Point) => void;
  /** Back to following you (Recenter, walking by hand, a new room). */
  clear: () => void;
  /** Listeners hear only the switch between following and panned, not every drag step. */
  subscribe: (listener: () => void) => () => void;
};

export function createPanStore(): PanStore {
  let look: Point | null = null;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  return {
    get: () => look,
    set: (next) => {
      if (!Number.isFinite(next.x) || !Number.isFinite(next.y)) return;
      const was = look;
      look = { x: next.x, y: next.y };
      if (was === null) notify();
    },
    clear: () => {
      if (look === null) return;
      look = null;
      notify();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
