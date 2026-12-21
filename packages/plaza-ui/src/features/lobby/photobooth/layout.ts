import { photoSpots, PHOTO_MAX_PEOPLE, type PhotoFrame, type PhotoLayout } from "@plaza/contracts";

/** Every photo is composed this many pixels wide, whatever the screen's pixel ratio. */
export const PHOTO_WIDTH = 1080;
/** Room for the caption line under the pictures. */
export const CAPTION_H = 132;
const GAP = 24;

export type Rect = { x: number; y: number; w: number; h: number };

/** The frame's border widths: left/right, top, and bottom (the polaroid's chin). */
export function frameInsets(frame: PhotoFrame): { side: number; top: number; bottom: number } {
  switch (frame) {
    case "none":
      return { side: 0, top: 0, bottom: 0 };
    case "classic":
      return { side: 36, top: 36, bottom: 0 };
    case "polaroid":
      return { side: 56, top: 56, bottom: 0 };
    case "film":
      return { side: 92, top: 36, bottom: 0 };
    case "neon":
    case "pixel":
    case "comic":
      return { side: 40, top: 40, bottom: 0 };
    case "gold":
      return { side: 48, top: 48, bottom: 0 };
    case "season":
      return { side: 52, top: 52, bottom: 0 };
  }
}

export type Plan = {
  width: number;
  height: number;
  /** One rectangle per shot, in shot order. */
  cells: Rect[];
  /** The caption's box, under the cells. */
  caption: Rect;
};

/** Cell shapes (width over height) by layout. */
const ASPECT: Record<PhotoLayout, number> = { single: 1, wide: 16 / 10, grid4: 1, vertical4: 3 / 2 };

/**
 * Where each shot goes on the 1080-wide sheet. Single and wide take one cell, a 2x2 strip four in a
 * grid, a vertical strip four in a column, all inside the frame's border, with the caption last.
 */
export function planLayout(layout: PhotoLayout, frame: PhotoFrame): Plan {
  const { side, top } = frameInsets(frame);
  const inner = PHOTO_WIDTH - 2 * side;
  const cells: Rect[] = [];
  let y = top;
  if (layout === "grid4") {
    const w = (inner - GAP) / 2;
    const h = w / ASPECT.grid4;
    for (let i = 0; i < 4; i++)
      cells.push({ x: side + (i % 2) * (w + GAP), y: top + Math.floor(i / 2) * (h + GAP), w, h });
    y = top + 2 * h + GAP;
  } else if (layout === "vertical4") {
    // A classic booth strip is narrow: the cells take the middle of the sheet.
    const w = Math.round(inner * 0.86);
    const h = w / ASPECT.vertical4;
    for (let i = 0; i < 4; i++) cells.push({ x: (PHOTO_WIDTH - w) / 2, y: top + i * (h + GAP), w, h });
    y = top + 4 * h + 3 * GAP;
  } else {
    const h = inner / ASPECT[layout];
    cells.push({ x: side, y: top, w: inner, h });
    y = top + h;
  }
  const caption = { x: side, y: y + GAP / 2, w: inner, h: CAPTION_H - GAP / 2 };
  return {
    width: PHOTO_WIDTH,
    height: Math.round(caption.y + caption.h + Math.max(top * 0.6, 16)),
    cells: cells.map(roundRect),
    caption: roundRect(caption),
  };
}

const roundRect = (r: Rect): Rect => ({
  x: Math.round(r.x),
  y: Math.round(r.y),
  w: Math.round(r.w),
  h: Math.round(r.h),
});

export type Placed = {
  /** Index in join order. */
  index: number;
  /** Feet position in the cell, pixels. */
  x: number;
  y: number;
  row: 0 | 1;
  /** The side of the nearest neighbour on the row (-1 left, 1 right), for leaning. */
  towards: -1 | 1;
};

/** Photo spacing is tighter than the room's spots so a group fills the frame. */
const SPREAD_X = 0.62;
const SPREAD_Y = 0.9;
/** A figure's extent above its feet (head and a hat) and half its width, in figure units. */
const ABOVE = 46;
const HALF_W = 14;
const MAX_SCALE = 7.5;

/**
 * Where `count` people stand inside `cell` and at what scale (pixels per figure unit): the spots of
 * `photoSpots` squeezed together, fitted to the cell with a margin, the back row first so the front
 * row is drawn over it.
 */
export function placeFigures(cell: Rect, count: number): { scale: number; people: Placed[] } {
  const n = Math.min(PHOTO_MAX_PEOPLE, Math.max(0, count));
  const spots = photoSpots(n);
  if (n === 0) return { scale: 1, people: [] };
  const xs = spots.map((s) => s.dx * SPREAD_X);
  const ys = spots.map((s) => s.dy * SPREAD_Y);
  const halfSpan = Math.max(...xs.map(Math.abs)) + HALF_W;
  const top = Math.min(...ys) - ABOVE;
  const bottom = Math.max(...ys) + 6;
  const scale = Math.min((cell.w * 0.92) / (2 * halfSpan), (cell.h * 0.84) / (bottom - top), MAX_SCALE);
  // The group's box sits centred horizontally, low in the cell (floor at 8% from the bottom).
  const baseY = cell.y + cell.h * 0.92 - bottom * scale;
  const cx = cell.x + cell.w / 2;
  const people = spots.map((spot, i): Placed => {
    const x = xs[i]!;
    let towards: -1 | 1 = x > 0 ? -1 : 1;
    let best = Infinity;
    spots.forEach((other, j) => {
      if (j === i || other.row !== spot.row) return;
      const d = Math.abs(xs[j]! - x);
      if (d < best) {
        best = d;
        towards = xs[j]! < x ? -1 : 1;
      }
    });
    return { index: i, x: cx + x * scale, y: baseY + ys[i]! * scale, row: spot.row, towards };
  });
  // Back row first.
  people.sort((a, b) => a.row - b.row || a.y - b.y);
  return { scale, people };
}

/** The output size for `layout`, for the capture-size tests and the canvas allocation. */
export const captureSize = (layout: PhotoLayout, frame: PhotoFrame): { width: number; height: number } => {
  const { width, height } = planLayout(layout, frame);
  return { width, height };
};
