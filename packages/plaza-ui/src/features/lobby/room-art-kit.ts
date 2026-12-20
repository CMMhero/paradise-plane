/**
 * What every room painter shares: the paint call, a room's palette and the small props drawn in
 * more than one room. room-art.ts paints the original rooms, room-art-world.ts the newer ones;
 * both import from here so neither imports the other.
 */

/** Fills a rectangle, in lobby units; the painter snaps it to the room's pixel grid. */
export type Paint = (x: number, y: number, w: number, h: number, color: string) => void;

export type Palette = {
  floorA: string;
  floorB: string;
  wall: string;
  wallTrim: string;
  window: string;
};

export const SHADOW = "rgba(0,0,0,0.16)";

export function plant(p: Paint, x: number, y: number) {
  p(x - 10, y + 4, 20, 14, "#a0603a");
  p(x - 8, y + 2, 16, 4, "#b8743f");
  p(x - 14, y - 16, 28, 20, "#3f8f5a");
  p(x - 8, y - 24, 16, 12, "#4fa66b");
  p(x - 18, y - 8, 8, 8, "#357a4c");
}

/** A tall leafy plant in a pot, for corners. */
export function bigPlant(p: Paint, x: number, y: number) {
  p(x - 12, y + 6, 24, 18, "#8a5a2b");
  p(x - 10, y + 4, 20, 4, "#a0703f");
  p(x - 20, y - 22, 16, 26, "#2f7d4a");
  p(x + 4, y - 26, 16, 30, "#3f8f5a");
  p(x - 8, y - 40, 16, 34, "#4fa66b");
  p(x - 2, y - 46, 8, 10, "#6cc287");
}

/** A round wall clock. */
export function wallClock(p: Paint, x: number, y: number) {
  p(x - 12, y - 10, 24, 20, "#3a3a3a");
  p(x - 10, y - 8, 20, 16, "#f4f1ea");
  p(x - 1, y - 6, 2, 7, "#2b2b2b");
  p(x, y, 6, 2, "#c81e2c");
}

/** A little stack of wooden crates. */
export function crate(p: Paint, x: number, y: number, w = 40, h = 32) {
  p(x + 3, y + 4, w, h, SHADOW);
  p(x, y, w, h, "#b07b4f");
  p(x, y, w, 6, "#c99a68");
  p(x + 2, y + 8, w - 4, 2, "#8a5a2b");
  p(x + 2, y + h - 8, w - 4, 2, "#8a5a2b");
  p(x + 4, y + 8, 3, h - 12, "#8a5a2b");
  p(x + w - 7, y + 8, 3, h - 12, "#8a5a2b");
}
