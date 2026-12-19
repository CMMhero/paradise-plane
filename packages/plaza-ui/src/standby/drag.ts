/**
 * The pure half of dragging a tile on a widget board: where the drag is aiming (with hysteresis so
 * tiles don't flip-flop on a cell boundary), how fast to scroll near a viewport edge, and the FLIP
 * inversion between two boxes. `widget-board.tsx` wires these to pointer events.
 */

export type Cell = { x: number; y: number };
export type Box = { left: number; top: number; width: number; height: number };

/** How far past the halfway line into a neighbouring cell the tile must go before it retargets at once (0.4 = 40%). */
export const RETARGET_MARGIN = 0.4;
/** How long the tile must rest past the halfway line before it retargets anyway, in ms. */
export const RETARGET_DWELL = 150;
/** How long a finger must rest on a tile before it lifts, in ms. Touch only. */
export const HOLD_MS = 250;
/** How far a finger may wander during the hold, in px, before it counts as a scroll. */
export const HOLD_SLOP = 8;
/** Height of the band at the top and bottom of the viewport that scrolls the page, in px. */
export const EDGE_ZONE = 56;
/** Fastest edge scroll, in px per frame. */
export const EDGE_SPEED = 18;

/** Where a drag is aiming, and the cell it's resting toward but hasn't committed to yet. */
export type Aim = { target: Cell; pending: { cell: Cell; since: number } | null };

const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;

/**
 * The next aim for a tile whose top-left corner sits at the fractional cell `at`. An axis
 * retargets at once when the corner is more than `margin` past the halfway line into the next
 * cell (|at - target| > 0.5 + margin); short of that, the rounded cell must hold for `dwell` ms.
 * Coming back needs the same margin, so a boundary has a dead band of 2 × margin where nothing flips.
 */
export function aim(prev: Aim, at: Cell, now: number, margin = RETARGET_MARGIN, dwell = RETARGET_DWELL): Aim {
  const want = { x: Math.round(at.x), y: Math.round(at.y) };
  if (same(want, prev.target)) return { target: prev.target, pending: null };
  const strong = (axis: "x" | "y") => Math.abs(at[axis] - prev.target[axis]) > 0.5 + margin;
  const target = {
    x: strong("x") ? want.x : prev.target.x,
    y: strong("y") ? want.y : prev.target.y,
  };
  if (same(target, want)) return { target, pending: null };
  if (prev.pending && same(prev.pending.cell, want)) {
    if (now - prev.pending.since >= dwell) return { target: want, pending: null };
    return { target, pending: prev.pending };
  }
  return { target, pending: { cell: want, since: now } };
}

/** Clamp a number into [min, max]; max below min collapses to min. */
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(Math.max(min, max), value));

/**
 * Pixels to scroll this frame for a pointer at `y` in a scroller showing `top`..`bottom`:
 * negative up, positive down, 0 outside the edge bands. Speed grows toward the edge.
 */
export function edgeScroll(y: number, top: number, bottom: number, zone = EDGE_ZONE, speed = EDGE_SPEED): number {
  const band = Math.min(zone, (bottom - top) / 4);
  if (band <= 0) return 0;
  if (y < top + band) return -Math.ceil(speed * Math.min(1, (top + band - y) / band));
  if (y > bottom - band) return Math.ceil(speed * Math.min(1, (y - (bottom - band)) / band));
  return 0;
}

/** The transform that makes a box laid out at `last` look like it's still at `first` (the I of FLIP). */
export function invert(first: Box, last: Box): { dx: number; dy: number; sx: number; sy: number } {
  return {
    dx: first.left - last.left,
    dy: first.top - last.top,
    sx: last.width > 0 ? first.width / last.width : 1,
    sy: last.height > 0 ? first.height / last.height : 1,
  };
}

/** True when the inversion is too small to see. */
export const negligible = (t: { dx: number; dy: number; sx: number; sy: number }) =>
  Math.abs(t.dx) < 0.5 && Math.abs(t.dy) < 0.5 && Math.abs(t.sx - 1) < 0.005 && Math.abs(t.sy - 1) < 0.005;

/** Motion is off: the OS asks for less, or Space's own "Gerak: kurangi" setting on <html>. */
export function motionReduced(): boolean {
  if (typeof document !== "undefined" && document.documentElement?.getAttribute("data-gerak") === "kurangi")
    return true;
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

/** Easing and timing for every board animation. */
export const MOTION = {
  /** Tiles making room, and resize edges. */
  shift: { duration: 200, easing: "cubic-bezier(0.2, 0, 0, 1)" },
  /** The dropped tile settling into its cell: a short spring with a touch of overshoot. */
  drop: { duration: 280, easing: "cubic-bezier(0.34, 1.32, 0.64, 1)" },
} as const;
