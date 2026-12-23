import { AVATAR_RADIUS } from "@plaza/contracts";
import type { Camera, Point } from "./lobby-state";

/** The part of the room on screen, in room units. */
export type ViewBox = { x0: number; y0: number; x1: number; y1: number };

export function viewBox(camera: Camera, view: { width: number; height: number }): ViewBox {
  return {
    x0: camera.x,
    y0: camera.y,
    x1: camera.x + view.width / camera.scale,
    y1: camera.y + view.height / camera.scale,
  };
}

const R = AVATAR_RADIUS;
/** How far a figure draws from its feet: what it carries, a companion beside it, a machine it is on. */
const FIGURE = { side: R * 7, up: R * 9, down: R * 4 };
/** How far a name tag, a chat bubble (four lines) and an emote reach from the feet, in CSS pixels. */
const LABEL = { side: 130, up: 190, down: 40 };

/** Whether anything of someone standing at `pos` can be on screen. Generous: a miss would pop in at the edge. */
export const figureInView = (v: ViewBox, pos: Point): boolean =>
  pos.x > v.x0 - FIGURE.side && pos.x < v.x1 + FIGURE.side && pos.y > v.y0 - FIGURE.down && pos.y < v.y1 + FIGURE.up;

/** The same for what floats over them, which keeps its size on screen whatever the zoom (`scale`). */
export function labelInView(v: ViewBox, pos: Point, scale: number): boolean {
  const side = R * 3 + LABEL.side / scale;
  return (
    pos.x > v.x0 - side &&
    pos.x < v.x1 + side &&
    pos.y > v.y0 - R * 2 - LABEL.down / scale &&
    pos.y < v.y1 + R * 5 + LABEL.up / scale
  );
}

export const boxInView = (v: ViewBox, box: { x: number; y: number; w: number; h: number }, margin = 0): boolean =>
  box.x <= v.x1 + margin && box.y <= v.y1 + margin && box.x + box.w >= v.x0 - margin && box.y + box.h >= v.y0 - margin;
