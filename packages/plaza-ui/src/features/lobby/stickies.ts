/**
 * The sticky note pads' pure logic (v2.35): each pad's colours and resting curl, and how its top
 * sheet moves when its panel opens. world-stickies.tsx holds the state and draws; the still art is
 * in room-art-stickies.ts; placements are in contracts `lobby-stickies.ts`.
 */

/**
 * Paper colours, a little deeper than Space's sticky backgrounds so they read on the canvas at
 * desk size: yellow (the pad default), pink, mint, blue, orange, lilac.
 */
export const STICKY_PAPERS = ["#fde68a", "#f9b4cf", "#9fe3c7", "#a9d8f5", "#ffc999", "#cdbcf8"] as const;

export type PadLook = {
  /** The pad's own paper (the stack and its top sheet). */
  paper: string;
  /** The two loose notes tucked under it, from other colours. */
  loose: readonly [string, string];
  /** How far the top sheet's corner curls up at rest, 0 to 1. */
  curl: number;
};

/**
 * The key a pad's look is picked by: its id and corner. The still art only sees the object, not
 * its room, and ids repeat across rooms ("stickies"), so the corner tells them apart.
 */
export const padKey = (o: { id: string; x: number; y: number }) => `${o.id}@${o.x},${o.y}`;

/** A small stable hash of `id` (FNV-1a), so each pad keeps its look across frames and builds. */
function hash(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * The look of the pad `key` (`padKey`): most pads are yellow, the rest take another paper; the
 * loose notes are two other colours; about half the pads curl a little at rest.
 */
export function padLook(key: string): PadLook {
  const h = hash(key);
  const n = STICKY_PAPERS.length;
  const paper = h % 3 === 0 ? STICKY_PAPERS[1 + ((h >>> 4) % (n - 1))]! : STICKY_PAPERS[0];
  const others = STICKY_PAPERS.filter((colour) => colour !== paper);
  const a = (h >>> 8) % others.length;
  const b = (a + 1 + ((h >>> 12) % (others.length - 1))) % others.length;
  return { paper, loose: [others[a]!, others[b]!], curl: (h >>> 16) % 2 === 0 ? 0.25 + ((h >>> 20) % 4) * 0.1 : 0 };
}

/** The flutter when a pad's panel opens lasts this long, then the sheet stays lifted. */
export const FLUTTER_MS = 1_400;
/** The top sheet takes this long to settle back after the panel closes. */
export const SETTLE_MS = 320;
/** How far an open pad's sheet stays curled once the flutter is over. */
export const OPEN_CURL = 0.7;

export type StickyMotion = {
  /** How far the top sheet's corner is curled up, 0 (flat) to 1 (curled right back). */
  curl: number;
  /** The sheet's free edge lifting and dropping, in room units (positive is up). */
  wave: number;
};

const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

/**
 * The top sheet at `now`. `open`: this pad's panel is open. `since`: when `open` last changed.
 * `rest`: the pad's resting curl (`padLook`). Opening lifts the corner and flutters it a few times,
 * dying away, as if a draught caught it, then it stays lifted while the panel is open; closing lays
 * it back down. Reduced motion (`still`) skips the flutter and the easing.
 */
export function stickyMotion(open: boolean, since: number, now: number, rest: number, still: boolean): StickyMotion {
  const held = Math.max(rest, OPEN_CURL);
  const elapsed = Math.max(0, now - since);
  if (still) return { curl: open ? held : rest, wave: 0 };
  if (!open) {
    const t = ease(elapsed / SETTLE_MS);
    return { curl: held + (rest - held) * t, wave: 0 };
  }
  if (elapsed >= FLUTTER_MS) return { curl: held, wave: 0 };
  const t = elapsed / FLUTTER_MS;
  const lift = ease(elapsed / 180);
  const decay = (1 - t) ** 2;
  // About four flutters, quick then slower as it settles.
  const flutter = Math.sin(t * Math.PI * 8 * (1 - t * 0.35));
  return {
    curl: Math.min(1, Math.max(0, rest + (held - rest) * lift + flutter * 0.22 * decay)),
    wave: Math.abs(flutter) * 1.6 * decay,
  };
}
