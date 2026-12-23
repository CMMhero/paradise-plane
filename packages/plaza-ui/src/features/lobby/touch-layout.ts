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
  const top = Math.max(bottom + extent, stick.bottom + stick.size);
  return {
    main,
    side,
    width: extent,
    height: extent,
    css: {
      right: `calc(${fullscreen ? 20 : 12}px + env(safe-area-inset-right, 0px))`,
      bottom: `calc(${bottom}px + env(safe-area-inset-bottom, 0px))`,
    },
    clearBottom: `calc(${top + 8}px + env(safe-area-inset-bottom, 0px))`,
  };
}
