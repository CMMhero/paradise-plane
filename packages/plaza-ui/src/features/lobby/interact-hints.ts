import { useSyncExternalStore } from "react";

/**
 * Hints shown until they are learned, once per browser: that E uses the item in hand first (and how to
 * reach the rest), and that E can be held.
 */
export type HintId = "item-first" | "hold";

const KEY = "plaza.lobby.learned";
const listeners = new Set<() => void>();
let learned: string[] | null = null;

function read(): string[] {
  if (learned) return learned;
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    learned = Array.isArray(raw) ? raw.filter((id) => typeof id === "string") : [];
  } catch {
    // No storage here: learned for this visit.
    learned = [];
  }
  return learned;
}

export function learnHint(id: HintId): void {
  if (read().includes(id)) return;
  learned = [...read(), id];
  try {
    window.localStorage.setItem(KEY, JSON.stringify(learned));
  } catch {
    // As above.
  }
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useHintLearned = (id: HintId): boolean =>
  useSyncExternalStore(
    subscribe,
    () => read().includes(id),
    () => true,
  );

/** For tests. */
export const resetHints = () => {
  learned = [];
  for (const listener of listeners) listener();
};
