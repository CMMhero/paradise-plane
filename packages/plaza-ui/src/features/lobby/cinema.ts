import { isFrame, type FrameId } from "./cinema-frame";
import { stopWatch } from "./camera-watch";

/**
 * Cinematic mode: everything over the room goes away for a recording or a picture. One module-level
 * store, like follow.ts, read by the canvas each frame (`cinemaNow`), by the page and by the small
 * control (cinema-control.tsx). Nothing of it leaves this browser.
 */

export type CinemaChoices = {
  /** What stays in the shot. */
  tags: boolean;
  bubbles: boolean;
  status: boolean;
  signs: boolean;
  frame: FrameId;
  /** A slower, softer camera. */
  smooth: boolean;
  /** Pictures at twice the screen's resolution. */
  double: boolean;
};

export const DEFAULT_CHOICES: CinemaChoices = {
  tags: false,
  bubbles: true,
  status: false,
  signs: false,
  frame: "off",
  smooth: true,
  double: false,
};

const keyOf = (sub: string) => `plaza-lobby:${sub}:cinema`;

/** Saved choices over the defaults; anything it does not know is dropped. */
export function parseChoices(raw: string | null): CinemaChoices {
  const out = { ...DEFAULT_CHOICES };
  try {
    const saved: unknown = JSON.parse(raw ?? "null");
    if (typeof saved !== "object" || saved === null) return out;
    const from = saved as Record<string, unknown>;
    for (const key of ["tags", "bubbles", "status", "signs", "smooth", "double"] as const)
      if (typeof from[key] === "boolean") out[key] = from[key];
    if (isFrame(from["frame"])) out.frame = from["frame"];
  } catch {
    // Something else wrote there: the defaults.
  }
  return out;
}

export type CinemaState = {
  on: boolean;
  choices: CinemaChoices;
  /** The free camera moves by itself. */ drift: boolean;
};

let state: CinemaState = { on: false, choices: DEFAULT_CHOICES, drift: false };
let owner: string | null = null;
const listeners = new Set<() => void>();
const set = (next: Partial<CinemaState>) => {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
};

export const cinemaState = (): CinemaState => state;
/** The choices while the mode is on, else null: the canvas asks every frame. */
export const cinemaNow = (): CinemaChoices | null => (state.on ? state.choices : null);
export const subscribeCinema = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Whose choices these are: loads what this person picked last on this device. */
export function loadCinema(sub: string | null): void {
  if (!sub || sub === owner) return;
  owner = sub;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(keyOf(sub));
  } catch {
    // Storage is blocked: the defaults.
  }
  set({ choices: parseChoices(raw) });
}

export function chooseCinema(change: Partial<CinemaChoices>): void {
  set({ choices: { ...state.choices, ...change } });
  if (!owner) return;
  try {
    window.localStorage.setItem(keyOf(owner), JSON.stringify(state.choices));
  } catch {
    // Only a convenience.
  }
}

export const enterCinema = () => {
  if (!state.on) set({ on: true, drift: false });
};
/** False when it was not on. */
export function leaveCinema(): boolean {
  if (!state.on) return false;
  panKeys.clear();
  set({ on: false, drift: false });
  return true;
}
export const toggleCinema = () => {
  if (!leaveCinema()) enterCinema();
};
export const setDrift = (drift: boolean) => {
  if (state.on && state.drift !== drift) set({ drift });
};

/**
 * Esc, once nothing is open over the room: cinematic mode ends first, then the camera comes back
 * from whoever it followed. False when there was neither, and full screen is next.
 */
export const closeCamera = (): boolean => leaveCinema() || stopWatch("asked");

// ---------------------------------------------------------------------------------------------
// The arrow keys on the free camera
// ---------------------------------------------------------------------------------------------

const ARROWS: Readonly<Record<string, { x: number; y: number }>> = {
  arrowleft: { x: -1, y: 0 },
  arrowright: { x: 1, y: 0 },
  arrowup: { x: 0, y: -1 },
  arrowdown: { x: 0, y: 1 },
};
const panKeys = new Set<string>();
const held = { x: 0, y: 0 };

/** Takes an arrow key for the camera while it is free in cinematic mode; false: it walks, as ever. */
export function pressPanKey(key: string, free: boolean): boolean {
  if (!state.on || !free || !ARROWS[key]) return false;
  panKeys.add(key);
  return true;
}
export const releasePanKey = (key: string) => void panKeys.delete(key);
export const releasePanKeys = () => panKeys.clear();
/** Where the arrows push the camera, each axis -1 to 1. One object, reused. */
export function panPush(): { readonly x: number; readonly y: number } {
  held.x = 0;
  held.y = 0;
  for (const key of panKeys) {
    held.x += ARROWS[key]!.x;
    held.y += ARROWS[key]!.y;
  }
  return held;
}
