import { onCanvasReset } from "./canvas-reset";
import { drawSprite, paintSprite, pixelScale, spriteScale, type Box, type Sprite } from "./figure-kit";

/**
 * The small animals as pictures. Up close each is some thirty shapes, and a garden holds two dozen of them; a phone
 * should not fill all those paths every frame. So what an animal looks like is painted once for each step of its
 * pose and each step of the scale it is shown at (`spriteScale`, the same as everything else in the room), and a
 * frame copies it. Where it is and how it leans stay smooth: only the pose goes in steps.
 *
 * Only a pose that comes back is worth a picture: a wing beat, a duck at rest. One on its way from here to there is
 * seen once or twice and never again, and painting it off screen first would cost more than drawing it. So a pose is
 * drawn live until it was asked for `COMES_BACK` times.
 *
 * Whoever draws one rounds its pose first (`steps`) and names it by those numbers. Shown very large there are few
 * on screen and a step would show, so they are drawn live.
 */

type Ctx = CanvasRenderingContext2D;

/** Over this many pixels a unit they are drawn live. */
const LIVE_FROM = 6.5;
/** All pictures together, pixels; and how many may be painted in one frame (the rest are drawn live meanwhile). */
const MOST = 5_000_000;
const PER_FRAME = 3;
/** Asked for this often a pose gets its picture; and how many poses are counted before the count starts over. */
const COMES_BACK = 4;
const COUNTED = 3_000;

type Stamp = Sprite & { px: number };
const stamps = new Map<string, Stamp | null>();
const asked = new Map<string, number>();
let held = 0;
let painted = 0;
/** Drops every picture (a GPU reset; tests). */
export function clearStamps(): void {
  stamps.clear();
  asked.clear();
  held = 0;
  painted = 0;
}
onCanvasReset(clearStamps);

/** A new frame begins: a few more may be painted. */
export const stampFrame = (): void => void (painted = 0);
export const stampsHeld = (): number => held;

/** Whether an animal drawn on `ctx` now is a picture (so its pose goes in steps). */
export const stamping = (ctx: Ctx): boolean => {
  const px = pixelScale(ctx);
  return px > 0 && px <= LIVE_FROM;
};

/** `v` to the nearest of `n` steps a unit. */
export const steps = (v: number, n: number): number => Math.round(v * n) / n;

/**
 * Draws the picture `key`, which fills `box` in the units of `ctx`; `paint` draws it the first time. The caller has
 * asked `stamping` and put its pose in steps.
 */
export function stamp(ctx: Ctx, key: string, box: Box, paint: (c: Ctx) => void): void {
  const scale = spriteScale(pixelScale(ctx));
  const id = `${key}@${scale}`;
  let s = stamps.get(id);
  if (s === undefined) {
    const times = (asked.get(id) ?? 0) + 1;
    if (times < COMES_BACK || painted >= PER_FRAME) {
      if (asked.size >= COUNTED) asked.clear();
      asked.set(id, times);
      return paint(ctx);
    }
    asked.delete(id);
    painted += 1;
    // At the size it is shown, like the live one: nobody sees it change over.
    const sprite = paintSprite(ctx, box, scale, paint, false);
    s = sprite && { ...sprite, px: sprite.w * sprite.h * scale * scale };
    stamps.set(id, s);
    if (s) {
      held += s.px;
      // The ones shown longest ago are at the front.
      for (const [k, old] of stamps) {
        if (held <= MOST || k === id) break;
        stamps.delete(k);
        held -= old?.px ?? 0;
      }
    }
  } else if (stamps.size > 60) {
    stamps.delete(id);
    stamps.set(id, s);
  }
  if (!s) return paint(ctx);
  drawSprite(ctx, s);
}
