/**
 * Where the thumb stick goes and how big it is, from the stage size. Pure, so portrait, landscape
 * and the action bar's width can be tested without a phone.
 *
 * Mobile-game placement: bottom left, inset from both edges and from the safe area (home
 * indicator, notch, rounded corners), never glued to the bottom. It sits beside the action bar
 * when the centred bar leaves room on its left (phones held sideways, tablets), or beside the bar
 * pushed to the right when that makes room; otherwise (phones held upright) above it.
 */

export type JoystickLayout = {
  /** Diameter of the base, CSS pixels. */
  size: number;
  /** Diameter of the thumb knob. */
  knob: number;
  /** Gap from the left edge, before the safe-area inset. */
  left: number;
  /** Gap from the bottom edge, before the safe-area inset; includes the bar when it sits above it. */
  bottom: number;
  /** Above the action bar (true) or beside it (false). */
  aboveBar: boolean;
  /** Where the action bar goes: centred, or pushed right so the stick fits beside it. */
  barAlign: "center" | "end";
  /** CSS for `left` and `bottom`, with the safe-area insets added. */
  css: { left: string; bottom: string };
  /** How far from the left the HUD's buttons start so they never sit under the stick (CSS length). */
  clearLeft: string;
};

export type StageSize = { width: number; height: number };

/** The action bar's height above the safe area, CSS pixels (`BAR_SPACE` in the page, without the env part). */
export const BAR_HEIGHT = 68;

/**
 * `fullscreen` on a touch screen gets the big game stick (base 140 to 160 with the screen's short
 * side, knob about 64); the lobby inside a page keeps its small stick above the bar.
 * `barWidth` is the measured width of the action bar (0 when unknown: assume it is in the way).
 */
export function joystickLayout(stage: StageSize, barWidth: number, fullscreen: boolean): JoystickLayout {
  if (!fullscreen) return place(EMBEDDED_SIZE, 12, BAR_HEIGHT, true, "center");
  const short = Math.max(1, Math.min(stage.width, stage.height));
  const size = clamp(Math.round(short * 0.4), 140, 160);
  const landscape = stage.width > stage.height;
  const left = landscape ? 32 : 24;
  const lift = landscape ? 28 : 36;
  const clear = left + size + 12;
  if (barWidth <= 0) return place(size, left, BAR_HEIGHT + 20, true, "center");
  // Beside the centred bar when the stick's right edge clears the bar's left edge.
  if (clear <= (stage.width - barWidth) / 2) return place(size, left, lift, false, "center");
  // Beside the bar pushed right (a small phone on its side).
  if (clear + barWidth + 8 <= stage.width) return place(size, left, lift, false, "end");
  return place(size, left, BAR_HEIGHT + 20, true, "center");
}

/** The stick inside a page (not full screen): small, as before, just above the bar. */
const EMBEDDED_SIZE = 104;

function place(
  size: number,
  left: number,
  bottom: number,
  aboveBar: boolean,
  barAlign: JoystickLayout["barAlign"],
): JoystickLayout {
  return {
    size,
    knob: Math.round(size * 0.42),
    left,
    bottom,
    aboveBar,
    barAlign,
    css: {
      left: `calc(${left}px + env(safe-area-inset-left, 0px))`,
      bottom: `calc(${bottom}px + env(safe-area-inset-bottom, 0px))`,
    },
    clearLeft: `calc(${left + size + 12}px + env(safe-area-inset-left, 0px))`,
  };
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export type ActionsLayout = {
  /** Diameter of the main button (use, wave, sit), and of the ones round it. */
  main: number;
  side: number;
  /** The cluster's box, bottom right of the stage. */
  width: number;
  height: number;
  /** Gaps from the stage's right and bottom edges, before the safe-area insets. */
  right: number;
  bottom: number;
  css: { right: string; bottom: string };
  /** How far up the stick and the buttons reach: chips and docks sit above it (CSS length). */
  clearBottom: string;
};

/**
 * The action buttons under the right thumb: the main one in the corner, the others in an arc round
 * it, as phone games have them. On the stick's line, so both thumbs rest at one height; above the
 * bar when the bar reaches under them.
 */
export function actionsLayout(stick: JoystickLayout, fullscreen: boolean): ActionsLayout {
  const main = fullscreen ? 80 : 64;
  const side = fullscreen ? 54 : 46;
  const extent = main + side + 6;
  const underBar = stick.aboveBar || stick.barAlign === "end";
  const bottom = underBar ? Math.max(stick.aboveBar ? stick.bottom : 0, BAR_HEIGHT + 4) : stick.bottom;
  const right = fullscreen ? 20 : 12;
  const top = Math.max(bottom + extent, stick.bottom + stick.size);
  return {
    main,
    side,
    width: extent,
    height: extent,
    right,
    bottom,
    css: {
      right: `calc(${right}px + env(safe-area-inset-right, 0px))`,
      bottom: `calc(${bottom}px + env(safe-area-inset-bottom, 0px))`,
    },
    clearBottom: `calc(${top + 8}px + env(safe-area-inset-bottom, 0px))`,
  };
}

// ---------------------------------------------------------------------------------------------
// The bubble over the main button while it is held
// ---------------------------------------------------------------------------------------------

export type HoldMenuLayout = {
  /** Choices shown; more than fit are left out (the list comes nearest first). */
  count: number;
  /** Choices per column, from the thumb up; a second column goes to the left. */
  rows: number;
  cols: number;
  colWidth: number;
  width: number;
  height: number;
};

/** One choice: a fingertip high, with a hair between them. */
export const HOLD_ROW = 48;
export const HOLD_PAD = 6;
/** Between the main button and the bubble over it. */
export const HOLD_GAP = 10;
/** Sliding this far off the bubble lets go of every choice: releasing there does nothing. */
export const HOLD_SLACK = 36;
const COL_MAX = 216;
const COL_MIN = 140;

/** How `wanted` choices are laid out over the main button so that all of it stays on the stage. */
export function holdMenuLayout(wanted: number, stage: StageSize, actions: ActionsLayout): HoldMenuLayout {
  const above = stage.height - actions.bottom - actions.main - HOLD_GAP - HOLD_PAD * 2 - 8;
  const fit = Math.max(1, Math.floor(above / HOLD_ROW));
  const wide = stage.width - actions.right - 8 - HOLD_PAD * 2;
  const maxCols = Math.max(1, Math.min(2, Math.floor(wide / COL_MIN)));
  const cols = Math.min(maxCols, Math.max(1, Math.ceil(wanted / fit)));
  const count = Math.min(wanted, fit * cols);
  const rows = Math.min(fit, Math.max(1, Math.ceil(count / cols)));
  const colWidth = Math.min(COL_MAX, Math.floor(wide / cols));
  return { count, rows, cols, colWidth, width: colWidth * cols + HOLD_PAD * 2, height: rows * HOLD_ROW + HOLD_PAD * 2 };
}

/**
 * The choice under the thumb, or null when it slid away. `left` is how far the thumb is left of the
 * bubble's right edge and `up` how far above its bottom edge, CSS pixels. Resting on the button
 * itself is the first choice, so press, hold and let go does the main thing.
 */
export function choiceAt(layout: HoldMenuLayout, main: number, left: number, up: number): number | null {
  if (up < 0) {
    const onButton = left >= -HOLD_SLACK && left <= main + HOLD_SLACK && up >= -(HOLD_GAP + main + HOLD_SLACK);
    return onButton && layout.count > 0 ? 0 : null;
  }
  if (up > layout.height + HOLD_SLACK || left < -HOLD_SLACK || left > layout.width + HOLD_SLACK) return null;
  const row = clamp(Math.floor((up - HOLD_PAD) / HOLD_ROW), 0, layout.rows - 1);
  const col = clamp(Math.floor((left - HOLD_PAD) / layout.colWidth), 0, layout.cols - 1);
  const index = col * layout.rows + row;
  return index < layout.count ? index : null;
}
