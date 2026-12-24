/**
 * The phone sheet's geometry and gesture rules, apart from the DOM (lobby-sheet.tsx). Everything is
 * measured as `visible`: how many pixels of the sheet show, 0 when shut. The same maths runs the
 * bottom sheet (pixels up) and the sideways drawer of a phone on its side (pixels from the right).
 */

export type Snap = "half" | "full";
export type Stops = { half: number; full: number };

/** What stays of the room above a full sheet, so there is always something to tap or pull from. */
const TOP_GAP = 12;
/** Room between half and full worth a stop of its own. */
const MIN_STEP = 96;
/** Shorter than this a half sheet cannot hold a header, a line or two and a text field. */
const MIN_HALF = 340;
/** A phone on its side: too short for a sheet from below, so the panel slides in from the right. */
const DRAWER_MAX_HEIGHT = 520;
/** An on-screen keyboard takes at least this much; less is the browser's own bar moving. */
export const KEYBOARD_MIN = 120;

/** Whether the panel comes in as a drawer from the right instead of a sheet from below. */
export const isDrawer = (width: number, height: number) => height < DRAWER_MAX_HEIGHT && width > height * 1.2;

/** The stops of a bottom sheet in a visible area this tall. One stop when there is no room for two. */
export function sheetStops(height: number): Stops {
  const full = Math.max(0, Math.round(height - TOP_GAP));
  const half = Math.round(Math.max(MIN_HALF, height * 0.56));
  return full - half < MIN_STEP ? { half: full, full } : { half, full };
}

/** A drawer has one stop: a little over half the width, never wider than its content needs. */
export function drawerStops(width: number): Stops {
  const full = Math.round(Math.min(width - 56, Math.max(360, width * 0.58), 560));
  return { half: full, full };
}

/** How far a flick carries on after the finger lets go, in ms of its speed. */
const CARRY_MS = 160;
/** Pixels per ms that count as a flick: it goes one stop on, however short the drag. */
const FLICK = 0.45;

/**
 * Where a let-go sheet settles: `velocity` in px/ms, positive opening. A flick goes to the next stop
 * its way, a slow drag to the nearest one from where it would coast to.
 */
export function settle(visible: number, velocity: number, { half, full }: Stops): Snap | "shut" {
  if (velocity <= -FLICK) return visible > half + 24 && half < full ? "half" : "shut";
  if (velocity >= FLICK) return visible < half - 24 && half < full ? "half" : "full";
  const at = visible + velocity * CARRY_MS;
  if (at < half / 2) return "shut";
  return at < (half + full) / 2 && half < full ? "half" : "full";
}

/** Past the full stop the sheet gives a little and holds back, like a rubber band. */
export const stretch = (visible: number, full: number): number =>
  visible <= full ? Math.max(0, visible) : full + (1 - 1 / ((visible - full) / 90 + 1)) * 36;

/**
 * Whether a finger that starts to move on the content takes the sheet with it instead of scrolling.
 * `dx`, `dy` since it went down (positive right and down), `scrollTop` of what it would scroll, or
 * null when nothing under it scrolls. A pull down takes the sheet only from the top of the list; a
 * push up only while the sheet can still grow. Sideways moves belong to tabs and carousels.
 */
export function takesDrag(dx: number, dy: number, scrollTop: number | null, canGrow: boolean): boolean {
  if (Math.abs(dx) > Math.abs(dy)) return false;
  if (scrollTop === null) return true;
  return dy > 0 ? scrollTop <= 0 : canGrow;
}

/** A spring that never overshoots, in closed form: the same path at 30 and 120 frames a second. */
export function glideTo(from: number, target: number, velocity: number, ms: number, stiffness = 0.017): number {
  const d = from - target;
  return target + (d + (velocity + stiffness * d) * ms) * Math.exp(-stiffness * ms);
}
