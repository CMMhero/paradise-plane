import type { RoomObject } from "@plaza/contracts";
import { facesAway } from "./desk-side";
import { shade, type Paint } from "./room-art-kit";
import { padKey, padLook } from "./stickies";

/**
 * Still art of the sticky note pads (v2.35), painted once with the room and spread into
 * room-art-props.ts's painters by `bind`: two loose notes tucked under the pad at an angle (one
 * with its corner curling up), and the pad itself, a thick square block with its page edges
 * showing along the front and right. The top sheet is drawn live by world-stickies.tsx
 * (`drawStickyPad`), so it can curl and flutter when the pad is opened.
 */

type Painter = (p: Paint, o: RoomObject) => void;

/** The pad's top face, relative to the object's corner; world-stickies.tsx draws the top sheet there. */
export const PAD = { x: 3, y: 1.5, w: 12, h: 9.5 } as const;
/** The block's depth: how far the page edges show under the top face. */
const DEPTH = 1.6;

/** A square note `size` across centred on `cx`, `cy`, turned by `turn`, its far corner curled by `curl` (units). */
function looseNote(p: Paint, cx: number, cy: number, size: number, turn: number, paper: string, curl: number) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const half = size / 2;
  // Corners clockwise from top left, turned about the centre.
  const at = (dx: number, dy: number) => [cx + dx * c - dy * s, cy + dx * s + dy * c] as const;
  const [ax, ay] = at(-half, -half);
  const [bx, by] = at(half, -half);
  const [ex, ey] = at(half, half - curl);
  const [fx, fy] = at(half - curl, half);
  const [dx, dy] = at(-half, half);
  const box = { x: cx - size, y: cy - size, w: size * 2, h: size * 2 };
  p.shape(box, { v: [shade(paper, 0.04), shade(paper, -0.05)] }, (pen) => {
    pen.moveTo(ax, ay);
    pen.lineTo(bx, by);
    pen.lineTo(ex, ey);
    pen.lineTo(fx, fy);
    pen.lineTo(dx, dy);
    pen.closePath();
  });
  if (curl <= 0) return;
  // The curled corner: its paler underside folded back over the note.
  const [gx, gy] = at(half - curl * 1.25, half - curl * 1.25);
  p.shape(box, shade(paper, 0.12), (pen) => {
    pen.moveTo(ex, ey);
    pen.quadraticCurveTo(gx, gy, fx, fy);
    pen.closePath();
  });
}

const stickyPad: Painter = (p, o) => {
  const { x, y } = o;
  const look = padLook(padKey(o));
  p.contact(x + o.w / 2, y + o.h - 1, o.w * 0.5, 2, 0.26);
  // Two loose notes under the pad: one out to the lower left, one peeking out top right.
  looseNote(p, x + 4.5, y + 9.5, 8, -0.28, look.loose[0], 2);
  looseNote(p, x + 14.5, y + 4, 7, 0.34, look.loose[1], 0);
  // The block: its page edges (a darker side with a few paler lines) under the top face.
  const { x: px, y: py, w, h } = PAD;
  p.box(x + px, y + py + DEPTH, w, h, shade(look.paper, -0.16), 1, 0.6);
  if (p.rich)
    for (let i = 1; i <= 2; i++) {
      p.rect(x + px + 0.6, y + py + h + DEPTH - i * 0.55, w - 1.2, 0.25, shade(look.paper, 0.05));
      p.rect(x + px + w - i * 0.55, y + py + 1.2, 0.25, h - 1, shade(look.paper, 0.02));
    }
  // The sheet under the top one, a shade darker (seen when the top sheet curls up).
  p.box(x + px, y + py, w, h, shade(look.paper, -0.06), 0.8);
  // The glue strip along its top edge: the near one, on a desk whose sitter faces us.
  if (p.rich) p.rect(x + px + 0.4, y + py + (facesAway(o) ? h - 1.9 : 0.3), w - 0.8, 1.6, shade(look.paper, -0.1));
};

/** The pads' painters by `bind`, spread into room-art-props.ts's table. */
export const STICKY_ART: Record<string, Painter> = { stickypad: stickyPad };
