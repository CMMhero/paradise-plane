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

/** The pipe-shop parts the lobby's posters show. */
export type PartPoster = "pipe" | "flange" | "fitting" | "valve";

/** Poster size in lobby units, so a room can space them. */
export const POSTER_SIZE = { w: 52, h: 62 } as const;

/**
 * A framed wall poster of a piping part with a caption strip: a pipe, a flange, an elbow fitting
 * or a gate valve, drawn from a few rectangles like the rest of the room art.
 */
export function partPoster(p: Paint, kind: PartPoster, x: number, y: number) {
  const steel = "#8c97a3";
  const light = "#c3ccd5";
  const dark = "#4e5864";
  p(x, y, POSTER_SIZE.w, POSTER_SIZE.h, "#5b4636");
  p(x + 3, y + 3, POSTER_SIZE.w - 6, POSTER_SIZE.h - 6, "#efe6d2");
  const art = { x: x + 6, y: y + 6, w: POSTER_SIZE.w - 12, h: 36 };
  p(art.x, art.y, art.w, art.h, "#cfe0ea");
  switch (kind) {
    case "pipe":
      // A length of pipe on its side, with a bevelled end and a weld seam.
      p(art.x + 2, art.y + 10, art.w - 4, 16, steel);
      p(art.x + 2, art.y + 10, art.w - 4, 4, light);
      p(art.x + 2, art.y + 22, art.w - 4, 4, dark);
      p(art.x + 2, art.y + 8, 5, 20, dark);
      p(art.x + 22, art.y + 10, 3, 16, dark);
      break;
    case "flange":
      // A round flange seen face on: the disc, eight bolt holes and the bore.
      p(art.x + 8, art.y + 3, 24, 30, steel);
      p(art.x + 5, art.y + 6, 30, 24, steel);
      p(art.x + 12, art.y + 11, 16, 14, "#cfe0ea");
      p(art.x + 15, art.y + 14, 10, 8, dark);
      for (const [dx, dy] of [
        [8, 7],
        [30, 7],
        [8, 26],
        [30, 26],
        [18, 4],
        [18, 29],
      ] as const)
        p(art.x + dx - 1, art.y + dy - 1, 3, 3, dark);
      break;
    case "fitting":
      // A 90 degree elbow: two pipes meeting at a rounded corner.
      p(art.x + 4, art.y + 14, 22, 12, steel);
      p(art.x + 14, art.y + 4, 12, 22, steel);
      p(art.x + 12, art.y + 12, 16, 16, steel);
      p(art.x + 4, art.y + 14, 22, 3, light);
      p(art.x + 14, art.y + 4, 3, 22, light);
      p(art.x + 2, art.y + 12, 3, 16, dark);
      p(art.x + 12, art.y + 2, 16, 3, dark);
      break;
    case "valve":
      // A gate valve: body, bonnet, stem and handwheel.
      p(art.x + 4, art.y + 20, 32, 12, steel);
      p(art.x + 14, art.y + 12, 12, 10, dark);
      p(art.x + 19, art.y + 5, 3, 9, light);
      p(art.x + 10, art.y + 3, 20, 3, "#c0392b");
      p(art.x + 2, art.y + 18, 4, 16, dark);
      p(art.x + 34, art.y + 18, 4, 16, dark);
      break;
  }
  // The caption: a title bar and two lines of small print.
  p(x + 8, y + 46, 32, 4, "#2b2b2b");
  p(x + 8, y + 53, 36, 2, "#8a8071");
  p(x + 8, y + 57, 24, 2, "#8a8071");
}
