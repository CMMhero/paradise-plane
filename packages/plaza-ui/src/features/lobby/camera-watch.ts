/**
 * The camera on someone else (`/watch`, "Follow with camera"): you stay where you are, only your view
 * goes with them. Not `/follow` (follow.ts), which walks you behind them. Only people drawn in your
 * own room can be watched, from what this browser already has; nobody is told and nothing is sent.
 *
 * One module-level store, read by the canvas each frame.
 */

type Point = { x: number; y: number };
export type Watched = { sub: string; name: string };
/** `left`: they went out of the room; `golf`: a round needs the camera. The rest is your own doing. */
export type WatchStop = "asked" | "moved" | "looked" | "left" | "golf";

/** They can be missing this long (a reconnect sends the room again) before it counts as leaving. */
export const GONE_MS = 700;

let current: Watched | null = null;
let gone: (Watched & { at: number }) | null = null;
/** The last place they were drawn at, and when. */
let last: { pos: Point | null; at: number } = { pos: null, at: 0 };
const listeners = new Set<() => void>();
const emit = () => {
  for (const listener of listeners) listener();
};

export const watchNow = (): Watched | null => current;
/** Who walked out of the shot last, for the offer to go after them; null once dismissed. */
export const watchGone = () => gone;
export const subscribeWatch = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function startWatch(sub: string, name: string, now = Date.now()): void {
  current = { sub, name };
  gone = null;
  last = { pos: null, at: now };
  emit();
}

/** The camera comes back to you; false when it already was. */
export function stopWatch(reason: WatchStop, now = Date.now()): boolean {
  if (!current) return false;
  gone = reason === "left" ? { ...current, at: now } : null;
  current = null;
  last = { pos: null, at: 0 };
  emit();
  return true;
}

export function dismissGone(): void {
  if (!gone) return;
  gone = null;
  emit();
}

/** Where the camera looks this frame: where they are drawn, their last place while briefly missing, or (gone) null. */
export function watchedAt(pos: Point | null, now: number): Point | null {
  if (!current) return null;
  if (pos) {
    last.pos = pos;
    last.at = now;
    return pos;
  }
  if (now - last.at < GONE_MS) return last.pos;
  stopWatch("left", now);
  return null;
}

/** The next (or previous) one to watch: you (null), then everyone here by name, round and round. */
export function nextWatched(people: readonly Watched[], now: string | null, dir: 1 | -1): Watched | null {
  const line = [null, ...[...people].sort((a, b) => a.name.localeCompare(b.name) || a.sub.localeCompare(b.sub))];
  const at = Math.max(
    0,
    line.findIndex((one) => (one?.sub ?? null) === now),
  );
  return line[(at + dir + line.length) % line.length] ?? null;
}
