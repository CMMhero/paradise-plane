import { FocusPreset, hasLongBreak, type FocusSettings } from "@plaza/contracts";
import { useCallback, useSyncExternalStore } from "react";
import { z } from "zod";

/** At most this many presets of your own, so the picker stays a picker. */
export const MAX_CUSTOM_PRESETS = 6;

type Store = Pick<Storage, "getItem" | "setItem"> | null;

const storage = (): Store => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
};

/** Per person and per browser, like the radio's last room: `plaza-focus:<sub>:presets`. */
export const customPresetsKey = (sub: string) => `plaza-focus:${sub}:presets`;

/** Your saved presets; anything unreadable or out of bounds is dropped rather than shown. */
export function readCustomPresets(sub: string, store: Store = storage()): FocusPreset[] {
  let saved: unknown = null;
  try {
    saved = JSON.parse(store?.getItem(customPresetsKey(sub)) ?? "null");
  } catch {
    return [];
  }
  if (!Array.isArray(saved)) return [];
  return saved.flatMap((entry) => {
    const parsed = FocusPreset.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
}

export function writeCustomPresets(sub: string, presets: readonly FocusPreset[], store: Store = storage()): boolean {
  try {
    store?.setItem(customPresetsKey(sub), JSON.stringify(presets.slice(0, MAX_CUSTOM_PRESETS)));
    return store !== null;
  } catch {
    return false;
  }
}

/** A new preset named `name` (or a name made from its lengths), put first; one with the same name is replaced. */
export function addCustomPreset(
  presets: readonly FocusPreset[],
  name: string,
  settings: FocusSettings,
  id = `custom-${Date.now().toString(36)}`,
): FocusPreset[] {
  const label = z.string().trim().min(1).max(40).safeParse(name).data ?? lengthsText(settings);
  const preset: FocusPreset = { id, name: label, description: "Your own preset.", settings };
  const rest = presets.filter((p) => p.name.toLowerCase() !== label.toLowerCase());
  return [preset, ...rest].slice(0, MAX_CUSTOM_PRESETS);
}

/** "25/5 min · 15 min long break after 4", the line under a preset's name. */
export function lengthsText(settings: FocusSettings): string {
  const base = `${settings.focus_min}/${settings.break_min} min`;
  return hasLongBreak(settings) ? `${base} · ${settings.long_break_min} min long break after ${settings.rounds}` : base;
}

// Every component showing the presets re-reads them when one saves, and when another tab does.
const listeners = new Set<() => void>();
const snapshots = new Map<string, { raw: string | null; presets: FocusPreset[] }>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key?.startsWith("plaza-focus:")) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function snapshotFor(sub: string): FocusPreset[] {
  let raw: string | null = null;
  try {
    raw = storage()?.getItem(customPresetsKey(sub)) ?? null;
  } catch {
    raw = null;
  }
  const cached = snapshots.get(sub);
  if (cached && cached.raw === raw) return cached.presets;
  const presets = readCustomPresets(sub);
  snapshots.set(sub, { raw, presets });
  return presets;
}

const NONE: FocusPreset[] = [];

/** Your saved presets, with save and remove. Nothing is kept for a person not known yet. */
export function useCustomPresets(sub: string | undefined) {
  const presets = useSyncExternalStore(
    subscribe,
    () => (sub ? snapshotFor(sub) : NONE),
    () => NONE,
  );
  const update = useCallback(
    (next: FocusPreset[]) => {
      if (!sub) return false;
      const ok = writeCustomPresets(sub, next);
      for (const listener of listeners) listener();
      return ok;
    },
    [sub],
  );
  const save = useCallback(
    (name: string, settings: FocusSettings) => update(addCustomPreset(presets, name, settings)),
    [presets, update],
  );
  const remove = useCallback((id: string) => update(presets.filter((p) => p.id !== id)), [presets, update]);
  return { presets, save, remove, full: presets.length >= MAX_CUSTOM_PRESETS };
}
