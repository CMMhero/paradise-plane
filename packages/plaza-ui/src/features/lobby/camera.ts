/**
 * The lobby's zoom: a multiplier on the camera's own fit-to-stage scale (see `cameraFor`). It is a
 * view transform only. World coordinates, prediction and the netcode never see it; hit tests go
 * through the same camera (`screenToRoom`), so they stay right at any zoom.
 */

export const ZOOM_MIN = 0.6;
export const ZOOM_MAX = 2.5;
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
  subscribe: (listener: () => void) => () => void;
};

export function createZoomStore(initial = 1, save: (zoom: number) => void = saveZoom, saveDelayMs = 300): ZoomStore {
  let zoom = clampZoom(initial);
  let instant = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  return {
    get: () => zoom,
    set: (next, options) => {
      const value = clampZoom(next);
      if (options?.instant) instant = true;
      if (value === zoom) return;
      zoom = value;
      clearTimeout(timer);
      timer = setTimeout(() => save(zoom), saveDelayMs);
      for (const listener of listeners) listener();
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
