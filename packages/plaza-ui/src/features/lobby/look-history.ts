/** The look editor's undo and redo: every draft since the panel opened, newest edits last. */
export type History<T> = { past: readonly T[]; now: T; future: readonly T[]; tag: string | null; at: number };

const KEEP = 60;
/** Edits of the same thing this close together are one step: a hue slider on the move. */
const SAME_EDIT_MS = 600;

export const startHistory = <T>(now: T): History<T> => ({ past: [], now, future: [], tag: null, at: 0 });

/** `next` as a new step. With the same `tag` right after the last edit it replaces that step instead. */
export function edit<T>(h: History<T>, next: T, tag: string | null = null, at = Date.now()): History<T> {
  const joins = tag !== null && tag === h.tag && at - h.at < SAME_EDIT_MS;
  return { past: joins ? h.past : [...h.past, h.now].slice(-KEEP), now: next, future: [], tag, at };
}

export function undo<T>(h: History<T>): History<T> {
  if (h.past.length === 0) return h;
  return { past: h.past.slice(0, -1), now: h.past[h.past.length - 1]!, future: [h.now, ...h.future], tag: null, at: 0 };
}

export function redo<T>(h: History<T>): History<T> {
  if (h.future.length === 0) return h;
  return { past: [...h.past, h.now], now: h.future[0]!, future: h.future.slice(1), tag: null, at: 0 };
}
