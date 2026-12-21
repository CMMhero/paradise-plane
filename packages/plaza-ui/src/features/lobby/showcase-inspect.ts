import { useSyncExternalStore } from "react";

/**
 * Whose showcase the inspect popover shows, or null. A tiny store outside React so the interaction
 * prompt (interact-*.ts), the person card and the page all open the same popover
 * (`ShowcaseInspector` in showcase-popover.tsx reads it).
 */
let inspecting: string | null = null;
const listeners = new Set<() => void>();

const set = (next: string | null) => {
  if (next === inspecting) return;
  inspecting = next;
  for (const listener of listeners) listener();
};

/** Opens the popover on `sub`'s pinned items. */
export const openShowcaseInspect = (sub: string): void => set(sub);
export const closeShowcaseInspect = (): void => set(null);
export const inspectedShowcase = (): string | null => inspecting;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** The inspected person's sub for React. */
export const useShowcaseInspect = (): string | null => useSyncExternalStore(subscribe, inspectedShowcase, () => null);
