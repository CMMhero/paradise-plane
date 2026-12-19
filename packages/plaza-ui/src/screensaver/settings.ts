import { useSyncExternalStore } from "react";

export const SCREENSAVER_KEY = "paradise.screensaver";
export const SCREENSAVER_MINUTES = [0, 5, 10, 15, 30, 60] as const;
export type ScreensaverMinutes = (typeof SCREENSAVER_MINUTES)[number];

/** Per device, never synced: a screensaver that suits a desk monitor annoys on a laptop. `enabled` and `minutes > 0` go together. */
export type ScreensaverSettings = { minutes: ScreensaverMinutes; enabled: boolean };

export const SCREENSAVER_OFF: ScreensaverSettings = { minutes: 0, enabled: false };

const isMinutes = (value: unknown): value is ScreensaverMinutes => SCREENSAVER_MINUTES.some((m) => m === value);

/** Anything that is not a well-formed setting means off: a bad write never turns the screensaver on. */
export function parseScreensaver(raw: string | null | undefined): ScreensaverSettings {
  if (!raw) return SCREENSAVER_OFF;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return SCREENSAVER_OFF;
  }
  if (typeof value !== "object" || value === null) return SCREENSAVER_OFF;
  const { minutes, enabled } = value as Record<string, unknown>;
  if (!isMinutes(minutes) || minutes === 0 || enabled !== true) return SCREENSAVER_OFF;
  return { minutes, enabled: true };
}

/** Quiet time before the screensaver shows, or `null` while it is off. */
export const idleMsOf = (settings: ScreensaverSettings): number | null =>
  settings.enabled && settings.minutes > 0 ? settings.minutes * 60_000 : null;

const CHANGED = "paradise:screensaver-settings";

function readRaw(): string | null {
  try {
    return localStorage.getItem(SCREENSAVER_KEY);
  } catch {
    return null;
  }
}

export const screensaverStore = {
  read: (): ScreensaverSettings => parseScreensaver(readRaw()),
  write(settings: ScreensaverSettings) {
    try {
      if (settings.enabled) localStorage.setItem(SCREENSAVER_KEY, JSON.stringify(settings));
      else localStorage.removeItem(SCREENSAVER_KEY);
    } catch {
      // Storage blocked: the choice lasts until reload through the event below.
    }
    window.dispatchEvent(new Event(CHANGED));
  },
  /** Other tabs arrive as `storage` events, this tab as our own. */
  subscribe(listener: () => void) {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === SCREENSAVER_KEY) listener();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(CHANGED, listener);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(CHANGED, listener);
    };
  },
};

let snapshot = { raw: null as string | null, settings: SCREENSAVER_OFF };
function getSnapshot(): ScreensaverSettings {
  const raw = readRaw();
  if (raw !== snapshot.raw) snapshot = { raw, settings: parseScreensaver(raw) };
  return snapshot.settings;
}

const subscribe = (listener: () => void) => screensaverStore.subscribe(listener);

export function useScreensaverSettings(): ScreensaverSettings {
  return useSyncExternalStore(
    (listener) => screensaverStore.subscribe(listener),
    getSnapshot,
    () => SCREENSAVER_OFF,
  );
}
