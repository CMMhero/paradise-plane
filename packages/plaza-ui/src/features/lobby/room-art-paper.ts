import type { RoomObject } from "@plaza/contracts";
import { shade, type Paint } from "./room-art-kit";

/**
 * Still art of the paper stacks (v2.36), painted once with the room and spread into
 * room-art-props.ts's painters by `bind`: a contact shadow and the lower sheets, each a little
 * turned and shifted. The top sheet, and the scribble on it when you wrote something, are drawn
 * live by world-paper.tsx (`drawPaperStack`), so they appear and vanish without repainting the room.
 */

type Painter = (p: Paint, o: RoomObject) => void;

const PAPER = "#f6f3ea";

/** How the three lower sheets sit under the top one: offset (units) and turn (radians), bottom first. */
export const SHEETS = [
  { dx: 1.6, dy: 1.2, turn: 0.05 },
  { dx: -0.6, dy: 0.7, turn: -0.04 },
  { dx: 0.5, dy: 0.2, turn: 0.02 },
] as const;

const paperStack: Painter = (p, o) => {
  p.contact(o.x + o.w / 2, o.y + o.h - 0.5, o.w * 0.55, 2, 0.24);
  SHEETS.forEach((sheet, i) => {
    const cx = o.x + o.w / 2 + sheet.dx;
    const cy = o.y + o.h / 2 + sheet.dy;
    const c = Math.cos(sheet.turn);
    const s = Math.sin(sheet.turn);
    const hw = (o.w - 1.5) / 2;
    const hh = (o.h - 1.5) / 2;
    const at = (x: number, y: number) => [cx + x * c - y * s, cy + x * s + y * c] as const;
    const corners = [at(-hw, -hh), at(hw, -hh), at(hw, hh), at(-hw, hh)] as const;
    p.shape(
      { x: cx - hw - 2, y: cy - hh - 2, w: hw * 2 + 4, h: hh * 2 + 4 },
      shade(PAPER, -0.05 - (2 - i) * 0.025),
      (pen) => {
        pen.moveTo(...corners[0]);
        for (const corner of corners.slice(1)) pen.lineTo(...corner);
        pen.closePath();
      },
    );
  });
};

/** The stacks' painters by `bind`, spread into room-art-props.ts's table. */
export const PAPER_ART: Record<string, Painter> = { paperstack: paperStack };
