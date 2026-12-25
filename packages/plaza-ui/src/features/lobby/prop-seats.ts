import { isMeetingRoom, type LobbyFacing, type LobbyRoomDef, type LobbyRoomId, type Seat } from "@plaza/contracts";
import { celShade } from "./cel";
import { onCanvasReset } from "./canvas-reset";
import { sharpStep } from "./sharp-scale";
import { CHROME, EDGE, IRON, PINE, RUBBER, SEAM, grain, rod, slab, under, WALNUT } from "./prop-kit";
import { slatChair } from "./prop-office";
import { rgba, richPaint, shade, stamp, type Paint, type PathPen } from "./room-art-kit";

/**
 * Everything people sit on, drawn round the seat's point: a sitter's hips are about 4 units below it
 * and their feet stand at `FLOOR`. Each piece knows all four facings. Parts that stand between the
 * viewer and the sitter (the back of a chair seen from behind) are painted in the room like the rest
 * and once more over whoever sits there (`drawSeatFront`), so people sit in a chair, not on its back.
 */

/** Where a seat's feet and castors stand, below the seat point. */
const FLOOR = 19;

/** `body`: the whole piece. `front`: only what covers a sitter. */
type Part = "body" | "front";

const side = (facing: LobbyFacing) => facing === "left" || facing === "right";

/** A closed soft shape through the four corners of a cushion, its sides bowed out by `bow`. */
function cushion(c: PathPen, x0: number, y0: number, x1: number, y1: number, inset = 0, bow = 1.5) {
  const r = Math.min(4, (y1 - y0) / 2);
  c.moveTo(x0 + inset + r, y0);
  c.quadraticCurveTo((x0 + x1) / 2, y0 - bow, x1 - inset - r, y0);
  c.quadraticCurveTo(x1 - inset, y0, x1 - inset * 0.5, y0 + r);
  c.quadraticCurveTo(x1 + bow * 0.4, (y0 + y1) / 2, x1, y1 - r);
  c.quadraticCurveTo(x1, y1, x1 - r, y1);
  c.quadraticCurveTo((x0 + x1) / 2, y1 + bow, x0 + r, y1);
  c.quadraticCurveTo(x0, y1, x0, y1 - r);
  c.quadraticCurveTo(x0 - bow * 0.4, (y0 + y1) / 2, x0 + inset * 0.5, y0 + r);
  c.quadraticCurveTo(x0 + inset, y0, x0 + inset + r, y0);
  c.closePath();
}
const boxOf = (x0: number, y0: number, x1: number, y1: number) => ({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });

// ---------------------------------------------------------------------------------------------
// Chairs on castors
// ---------------------------------------------------------------------------------------------

export type TaskChairLook = {
  /** The seat's and the back's upholstery. */
  fabric: string;
  /** Frame, armrests and base. */
  frame: string;
  /** Mesh back: the frame shows round a see-through weave. */
  mesh?: boolean;
  /** A taller, padded back. */
  tall?: boolean;
};

export const LIME_CHAIR: TaskChairLook = { fabric: "#a5d238", frame: IRON, mesh: true };
export const LEATHER_CHAIR: TaskChairLook = { fabric: "#7a573f", frame: "#4a3a30" };
export const BOARD_CHAIR: TaskChairLook = { fabric: "#525a68", frame: "#2f343c", tall: true };
/** The meeting rooms': white mesh on polished aluminium. */
export const MEETING_CHAIR: TaskChairLook = { fabric: "#eceeec", frame: "#a9b2ba", mesh: true, tall: true };

/** The five-star base on castors, and the gas lift up to the seat's underside at `top`. */
function starBase(p: Paint, x: number, y: number, top: number, frame: string) {
  const cy = y + FLOOR - 5;
  const spokes = [-0.35, 0.92, 2.22, 3.5, 4.71] as const;
  // Far castors, then the spokes, then the near ones, so each stands where it should.
  const at = (a: number) => [x + Math.cos(a) * 13, cy + Math.sin(a) * 5.4] as const;
  const wheel = (a: number) => {
    const [wx, wy] = at(a);
    p.ellipse(wx, wy + 1.4, 2.2, 1.9, RUBBER);
    p.ellipse(wx - 0.5, wy + 0.9, 0.9, 0.8, "#6b727b");
  };
  for (const a of spokes) if (Math.sin(a) < 0) wheel(a);
  for (const a of spokes) {
    const [wx, wy] = at(a);
    p.stroke(frame, 2.6, (c) => {
      c.moveTo(x, cy - 1);
      c.lineTo(wx, wy);
    });
    p.stroke(shade(frame, 0.16), 0.8, (c) => {
      c.moveTo(x, cy - 1.8);
      c.lineTo(wx, wy - 0.8);
    });
  }
  for (const a of spokes) if (Math.sin(a) >= 0) wheel(a);
  p.box(x - 1.8, top, 3.6, cy - top, CHROME, 1);
  p.rect(x + 0.6, top, 1.2, cy - top, celShade(CHROME));
  p.ellipse(x, cy - 1, 3.4, 2, shade(frame, 0.06));
}

/** An armrest seen end on: its post down to the seat and the soft pad on top. */
function armrest(p: Paint, x: number, y: number, dir: 1 | -1, frame: string) {
  p.stroke(shade(frame, 0.05), 2, (c) => {
    c.moveTo(x, y - 3);
    c.quadraticCurveTo(x + dir * 0.5, y + 5, x - dir * 3.5, y + 6);
  });
  p.box(x - 2.4, y - 7, 4.8, 8, under(frame), 2);
  p.box(x - 2.4, y - 7, 4.8, 6, shade(frame, 0.1), 2);
}

/** The chair's back as one curved panel between `y0` and `y1`, in its frame. */
function chairBack(p: Paint, x: number, y0: number, y1: number, half: number, look: TaskChairLook, behind: boolean) {
  const { fabric, frame } = look;
  const shell = (c: PathPen) => cushion(c, x - half, y0, x + half, y1, look.tall ? 2.5 : 1.5, 2.4);
  const inner = (c: PathPen) => cushion(c, x - half + 2, y0 + 2, x + half - 2, y1 - 2, look.tall ? 2.3 : 1.4, 2);
  if (behind) {
    // Seen from behind: the shell, its spine down to the seat, and the weave between.
    p.shape(boxOf(x - half, y0, x + half, y1), { v: [shade(frame, 0.12), shade(frame, 0.02)] }, shell);
    if (look.mesh) {
      p.shape(boxOf(x - half + 2, y0 + 2, x + half - 2, y1 - 2), shade(fabric, -0.1), inner);
      p.clip(inner, () => weave(p, x, y0, y1, half, fabric));
    } else {
      p.stroke(rgba(shade(frame, 0.3), 0.55), 0.8, (c) => {
        cushion(c, x - half + 3, y0 + 3, x + half - 3, y1 - 3, 2, 1.8);
      });
    }
    p.box(x - 2.2, y0 + (y1 - y0) * 0.45, 4.4, (y1 - y0) * 0.6, frame, 1.6);
    p.rect(x - 1.6, y0 + (y1 - y0) * 0.5, 1, (y1 - y0) * 0.45, shade(frame, 0.2));
    return;
  }
  p.shape(boxOf(x - half, y0, x + half, y1), look.mesh ? frame : under(fabric), shell);
  p.shape(boxOf(x - half + 2, y0 + 2, x + half - 2, y1 - 2), { v: [fabric, shade(fabric, -0.08)] }, inner);
  if (look.mesh) p.clip(inner, () => weave(p, x, y0, y1, half, fabric));
  else {
    // A headrest seam and the lumbar roll on a padded back.
    p.stroke(SEAM, 0.8, (c) => {
      const s = y0 + (y1 - y0) * (look.tall ? 0.36 : 0.5);
      c.moveTo(x - half + 3.2, s);
      c.quadraticCurveTo(x, s + 1.8, x + half - 3.6, s);
    });
    p.stroke(EDGE, 0.9, (c) => {
      c.moveTo(x - half + 5, y0 + 3);
      c.quadraticCurveTo(x - 1, y0 + 1.2, x + half - 9, y0 + 2.6);
    });
  }
}

/** The mesh: a fine lattice and the lumbar band. */
function weave(p: Paint, x: number, y0: number, y1: number, half: number, fabric: string) {
  p.stroke(rgba(shade(fabric, -0.3), 0.35), 0.5, (c) => {
    for (let i = -half + 3; i < half; i += 2.4) {
      c.moveTo(x + i, y0);
      c.lineTo(x + i, y1);
    }
    for (let ly = y0 + 3; ly < y1; ly += 2.4) {
      c.moveTo(x - half, ly);
      c.lineTo(x + half, ly);
    }
  });
  p.rect(x - half, y0 + (y1 - y0) * 0.6, half * 2, 2.4, rgba(shade(fabric, -0.22), 0.55));
}

/** An office chair: five castors, gas lift, padded seat, curved back, armrests. */
export function taskChair(p: Paint, x: number, y: number, facing: LobbyFacing, look: TaskChairLook, part: Part) {
  const { fabric, frame } = look;
  const high = look.tall ? 6 : 0;
  if (part === "body") starBase(p, x, y, y + 7, frame);
  if (side(facing)) {
    if (part === "front") return;
    const d = facing === "right" ? 1 : -1;
    // Side on: far arm, seat, the back's curved edge, near arm.
    p.box(x - 5, y - 5.5, 10, 2.6, celShade(frame, 0.1), 1.3);
    p.shape(boxOf(x - 13, y - 2, x + 13, y + 9), under(fabric), (c) => cushion(c, x - 12, y - 1, x + 13, y + 9, 1));
    p.shape(boxOf(x - 13, y - 2, x + 13, y + 6), fabric, (c) => cushion(c, x - 12, y - 1, x + 12.5, y + 5.5, 1));
    const bx = x - d * 12;
    p.shape(boxOf(bx - 6, y - 25 - high, bx + 6, y + 6), look.mesh ? frame : under(fabric), (c) => {
      c.moveTo(bx + d * 1, y + 5);
      c.quadraticCurveTo(bx + d * 2.5, y - 8, bx - d * 2.5, y - 23 - high);
      c.quadraticCurveTo(bx - d * 4, y - 25 - high, bx - d * 6, y - 22.5 - high);
      c.quadraticCurveTo(bx - d * 3.4, y - 8, bx - d * 4, y + 4);
      c.quadraticCurveTo(bx - d * 2, y + 7, bx + d * 1, y + 5);
      c.closePath();
    });
    p.shape(boxOf(bx - 4, y - 22 - high, bx + 5, y + 2), fabric, (c) => {
      c.moveTo(bx + d * 1.6, y + 2);
      c.quadraticCurveTo(bx + d * 3.4, y - 8, bx - d * 2.2, y - 22 - high);
      c.quadraticCurveTo(bx - d * 3.4, y - 21 - high, bx - d * 3, y - 19 - high);
      c.quadraticCurveTo(bx - d * 0.6, y - 8, bx - d * 1, y + 1);
      c.closePath();
    });
    p.stroke(shade(frame, 0.05), 2, (c) => {
      c.moveTo(x - d * 4, y - 2);
      c.lineTo(x - d * 3, y + 6);
    });
    slab(p, x - 7, y - 4.5, 14, 2.6, 1.8, shade(frame, 0.12), 1.6);
    return;
  }
  if (facing === "down") {
    if (part === "front") return;
    chairBack(p, x, y - 24 - high, y + 1, look.tall ? 15 : 14, look, false);
    // The seat: its thick front lip, then the top.
    p.shape(boxOf(x - 14, y - 3, x + 14, y + 10), under(fabric), (c) =>
      cushion(c, x - 13.5, y - 2, x + 13.5, y + 10, 2),
    );
    p.shape(boxOf(x - 14, y - 3, x + 14, y + 7), fabric, (c) => cushion(c, x - 13.5, y - 2, x + 13.5, y + 6, 2));
    p.stroke(EDGE, 0.8, (c) => {
      c.moveTo(x - 10, y + 4.6);
      c.quadraticCurveTo(x, y + 6, x + 7, y + 4.8);
    });
    armrest(p, x - 15.5, y + 1, -1, frame);
    armrest(p, x + 15.5, y + 1, 1, frame);
    return;
  }
  if (part === "body") {
    p.shape(boxOf(x - 14, y - 9, x + 14, y + 7), under(fabric), (c) => cushion(c, x - 13, y - 8, x + 13, y + 7, 1.5));
    p.shape(boxOf(x - 14, y - 9, x + 14, y + 4), fabric, (c) => cushion(c, x - 13, y - 8, x + 13, y + 4, 1.5));
  }
  armrest(p, x - 15.5, y, -1, frame);
  armrest(p, x + 15.5, y, 1, frame);
  chairBack(p, x, y - 8 - high * 0.4, y + 10, look.tall ? 14.5 : 13.5, look, true);
}

// ---------------------------------------------------------------------------------------------
// Chairs on legs
// ---------------------------------------------------------------------------------------------

const SEAT_RED = "#c22f43";

/** The training room's chair: red pads on a chrome frame, a writing tablet on its right arm. */
export function trainingChair(p: Paint, x: number, y: number, facing: LobbyFacing, part: Part) {
  const red = SEAT_RED;
  if (part === "body") {
    // Legs: the far pair short, the near pair to the floor, a rail between.
    for (const [dx, y1] of [
      [-10, FLOOR - 5],
      [10, FLOOR - 5],
      [-12, FLOOR + 1],
      [12, FLOOR + 1],
    ] as const)
      rod(p, x + dx * 0.86, y + 5, x + dx, y + y1, 1.9, CHROME);
    p.stroke(celShade(CHROME), 1.3, (c) => {
      c.moveTo(x - 11.4, y + FLOOR - 4);
      c.lineTo(x + 11.4, y + FLOOR - 4);
    });
    for (const dx of [-12, 12]) p.ellipse(x + dx, y + FLOOR + 1.4, 1.6, 1, RUBBER);
  }
  if (facing === "down" || side(facing)) {
    if (part === "front") return;
    if (side(facing)) {
      const bx = x - (facing === "right" ? 11 : -11);
      p.box(bx - 3, y - 20, 6, 26, under(red), 3);
      p.box(bx - 3, y - 20, 4.4, 24, red, 2.6);
    } else {
      p.box(x - 13, y - 21, 26, 17, under(red), 5);
      p.box(x - 13, y - 21, 24.5, 14.5, red, 5);
      p.rect(x - 8, y - 19.6, 12, 0.9, EDGE);
    }
    p.box(x - 13, y - 2, 26, 11, under(red), 4.5);
    p.box(x - 13, y - 2, 26, 7.5, red, 4.5);
    tablet(p, facing === "left" ? x + 13 : x - 13, y - 6, -1);
    return;
  }
  // Seen from behind: the tablet beyond, the seat, and the back's shell nearest us.
  if (part === "body") {
    p.box(x - 12, y - 7, 24, 13, under(red), 4.5);
    p.box(x - 12, y - 7, 24, 10, red, 4.5);
    tablet(p, x + 13, y - 7, 1);
  }
  rod(p, x - 9, y + 4, x - 9.5, y + 13, 2, CHROME);
  rod(p, x + 9, y + 4, x + 9.5, y + 13, 2, CHROME);
  const shell = (o: number) => (c: PathPen) =>
    cushion(c, x - 13.5 + o * 0.2, y - 7.5 + o, x + 13.5 - o, y + 9 - o * 1.3, 2.6, 2.6);
  const box = boxOf(x - 14, y - 12, x + 14, y + 11);
  p.shape(box, celShade(red, 0.3), shell(0));
  p.shape(box, shade(red, -0.05), shell(1.4));
  p.stroke(shade(red, 0.1), 1.3, (c) => {
    c.moveTo(x - 9, y - 6.1);
    c.quadraticCurveTo(x - 1, y - 8.5, x + 7, y - 6.7);
  });
  p.stroke("rgba(60,8,20,0.35)", 0.8, (c) => {
    c.moveTo(x - 10.5, y + 3.4);
    c.quadraticCurveTo(x, y + 5.6, x + 10, y + 3.4);
  });
}

/** The writing tablet on its bent arm, off to one side. */
function tablet(p: Paint, x: number, y: number, dir: 1 | -1) {
  p.stroke(CHROME, 1.8, (c) => {
    c.moveTo(x - dir * 1, y + 12);
    c.quadraticCurveTo(x + dir * 2, y + 6, x + dir * 2, y);
  });
  const form = (dy: number) => (c: PathPen) => {
    c.moveTo(x - dir * 4, y - 6 + dy);
    c.quadraticCurveTo(x + dir * 4, y - 9 + dy, x + dir * 11, y - 5 + dy);
    c.quadraticCurveTo(x + dir * 12.5, y + dy, x + dir * 8, y + 2.6 + dy);
    c.quadraticCurveTo(x, y + 2 + dy, x - dir * 4, y - 1 + dy);
    c.closePath();
  };
  const box = boxOf(Math.min(x - dir * 4, x + dir * 12), y - 8, Math.max(x - dir * 4, x + dir * 12), y + 4);
  p.shape(box, "#b9bfc7", form(1.5));
  p.shape(box, "#f7f8f9", form(0));
}

/** A moulded chair's shell and legs. */
export type ShellLook = { shell: string; leg: string };
const CAFE_CHAIR: ShellLook = { shell: "#94dac1", leg: "#c39a68" };
/** The archive's orange chair. */
const ORANGE_CHAIR: TaskChairLook = { fabric: "#ee8a3c", frame: "#3a3f47" };

/** A moulded chair: one shell, seat and back in a single bend, on splayed legs. */
export function shellChair(
  p: Paint,
  x: number,
  y: number,
  facing: LobbyFacing,
  part: Part,
  { shell, leg }: ShellLook = CAFE_CHAIR,
) {
  if (part === "body") {
    for (const dx of [-7, 7]) rod(p, x + dx * 0.7, y + 6, x + dx, y + FLOOR - 5, 1.8, celShade(leg));
    for (const dx of [-10, 10]) rod(p, x + dx * 0.7, y + 7, x + dx, y + FLOOR, 2.2, leg);
  }
  if (side(facing)) {
    if (part === "front") return;
    const d = facing === "right" ? 1 : -1;
    const bend = (o: number) => (c: PathPen) => {
      c.moveTo(x - d * (15 - o), y - 17 + o);
      c.quadraticCurveTo(x - d * (11 - o), y - 21 + o, x - d * (9.5 - o), y - 15);
      c.quadraticCurveTo(x - d * 8, y - 4, x - d * 3, y - 2.5);
      c.lineTo(x + d * (11 - o), y - 3 + o);
      c.quadraticCurveTo(x + d * (15 - o), y - 1, x + d * (13 - o), y + 5 - o * 1.6);
      c.quadraticCurveTo(x + d * 9, y + 9 - o * 1.7, x, y + 9 - o * 1.7);
      c.quadraticCurveTo(x - d * (13 - o), y + 9 - o * 1.6, x - d * (14 - o), y);
      c.closePath();
    };
    p.shape(boxOf(x - 15, y - 20, x + 15, y + 9), under(shell), bend(0));
    p.shape(boxOf(x - 15, y - 20, x + 15, y + 9), shell, bend(1.4));
    p.stroke(rgba(shade(shell, -0.2), 0.7), 0.9, (c) => {
      c.moveTo(x - d * 10, y - 12);
      c.quadraticCurveTo(x - d * 9, y + 1, x + d * 1, y + 2);
      c.lineTo(x + d * 10, y + 1.6);
    });
    return;
  }
  if (facing === "down") {
    if (part === "front") return;
    p.shape(boxOf(x - 14, y - 20, x + 14, y + 3), under(shell), (c) =>
      cushion(c, x - 13, y - 19, x + 13, y + 3, 2.5, 3),
    );
    p.shape(boxOf(x - 14, y - 20, x + 14, y + 1), shade(shell, -0.03), (c) =>
      cushion(c, x - 11.6, y - 17.4, x + 11.6, y + 1, 2.5, 2),
    );
    p.shape(boxOf(x - 14, y - 3, x + 14, y + 9), under(shell), (c) => cushion(c, x - 13, y - 3, x + 13, y + 9, 1, 2));
    p.shape(boxOf(x - 14, y - 3, x + 14, y + 6), shell, (c) => cushion(c, x - 13, y - 3, x + 13, y + 6, 1, 1.5));
    return;
  }
  if (part === "body")
    p.shape(boxOf(x - 14, y - 9, x + 14, y + 4), shell, (c) => cushion(c, x - 12.5, y - 8, x + 12.5, y + 4, 1, 1.5));
  p.shape(boxOf(x - 14, y - 8, x + 14, y + 10), under(shell), (c) => cushion(c, x - 13, y - 8, x + 13, y + 10, 2, 3));
  p.shape(boxOf(x - 14, y - 8, x + 13, y + 7), shade(shell, -0.05), (c) =>
    cushion(c, x - 13, y - 8, x + 11.6, y + 7.6, 2, 3),
  );
}

// ---------------------------------------------------------------------------------------------
// Stools and benches
// ---------------------------------------------------------------------------------------------

/** A round stool: a padded top on four splayed legs with a foot ring. */
export function stool(p: Paint, x: number, y: number, colour = "#cf4636") {
  const leg = "#5b4231";
  for (const dx of [-5.5, 5.5]) rod(p, x + dx, y + 5, x + dx * 1.3, y + FLOOR - 5, 2, celShade(leg));
  p.stroke(CHROME, 1.3, (c) => c.ellipse(x, y + 12.6, 8.4, 2.8, 0, 0, Math.PI * 2));
  for (const dx of [-8.4, 8.4]) rod(p, x + dx, y + 5, x + dx * 1.24, y + FLOOR, 2.4, leg);
  p.ellipse(x, y + 5, 13, 7, under(colour, 0.26));
  p.rect(x - 13, y + 1.4, 26, 3.6, under(colour, 0.26));
  p.ellipse(x, y + 1.4, 13, 7, under(colour));
  p.ellipse(x, y + 0.6, 12.4, 6.4, colour);
  p.stroke(rgba(shade(colour, 0.2), 0.8), 1, (c) =>
    c.ellipse(x - 0.6, y + 0.4, 9.6, 4.5, 0, Math.PI * 0.95, Math.PI * 1.62),
  );
  p.ellipse(x, y + 0.8, 1.3, 0.8, celShade(colour, 0.22));
}

/** A slatted park bench on cast iron ends. */
export function parkBench(p: Paint, x: number, y: number, facing: LobbyFacing, wood: string, part: Part) {
  const half = 34;
  if (facing === "down" || facing === "up") {
    const from = facing === "down";
    const back = from ? y - 23 : y - 3;
    const backrest = () => {
      for (const lx of [x - half + 3, x + half - 7]) p.box(lx, back - 1, 4, from ? 24 : 21, IRON, 1.6);
      for (const [i, sy] of [back, back + 7].entries()) {
        slab(p, x - half, sy, half * 2, 1.8, 4, shade(wood, i ? -0.01 : 0.03), 1.6);
      }
      for (const lx of [x - half + 5, x + half - 5])
        for (const sy of [back + 3.6, back + 10.6]) p.ellipse(lx, sy, 0.9, 0.9, "#d9b26a");
    };
    if (part === "front") {
      if (!from) backrest();
      return;
    }
    if (from) backrest();
    const seat = from ? y - 4 : y - 9;
    // Iron ends: legs with a foot, and the arm curling over the seat.
    for (const lx of [x - half + 3, x + half - 7]) {
      p.box(lx, seat + 9, 4, y + FLOOR - seat - 10, IRON, 1.4);
      p.box(lx - 1.6, y + FLOOR - 3, 7.2, 2.6, shade(IRON, -0.05), 1.2);
    }
    for (let i = 0; i < 3; i++) p.box(x - half, seat + i * 4.4, half * 2, 3.9, shade(wood, 0.05 - i * 0.015), 1.4);
    p.box(x - half, seat + 13, half * 2, 3.2, under(wood), [0, 0, 1.6, 1.6]);
    grain(p, x - half + 3, seat, half * 2 - 8, 12, wood, 3);
    for (const lx of [x - half + 1, x + half - 5]) {
      p.box(lx, seat - 6, 4, 16, shade(IRON, 0.05), 2);
      p.box(lx, seat - 6, 4, 3, shade(IRON, 0.2), 2);
    }
    if (!from) backrest();
    return;
  }
  if (part === "front") return;
  // Side on: the seat runs away from us, so its slats run up the screen and its near end shows.
  const d = facing === "right" ? 1 : -1;
  const x0 = facing === "right" ? x - 11 : x - 12;
  const top = y - 30;
  const bottom = y + 22;
  for (const lx of [x0 + 1, x0 + 18]) p.box(lx, bottom - 2, 4, 9, IRON, 1.4);
  for (let i = 0; i < 3; i++) {
    p.box(x0 + i * 7.8, top, 7, bottom - top + 3, under(wood), 1.6);
    p.box(x0 + i * 7.8, top, 7, bottom - top, shade(wood, 0.04 - i * 0.02), 1.6);
    p.rect(x0 + i * 7.8 + 1, top + 1, 0.9, bottom - top - 2, "rgba(255,240,220,0.3)");
  }
  const bx = facing === "right" ? x0 - 7 : x0 + 24;
  p.box(bx, top - 9, 6, bottom - top + 12, celShade(wood, 0.24), 2);
  p.box(bx, top - 9, 6, bottom - top + 5, shade(wood, -0.03), 2);
  p.rect(bx + 1, top - 7, 0.9, bottom - top + 1, "rgba(255,240,220,0.35)");
  for (const ly of [top + 4, bottom - 8]) p.box(Math.min(bx + 1, bx + d * 4), ly, 11, 3.4, IRON, 1.4);
}

// ---------------------------------------------------------------------------------------------
// Sofas
// ---------------------------------------------------------------------------------------------

/**
 * Which neighbours continue this seat's sofa, the seat before it (left or above) and after it: half
 * the way to each, or null where the sofa ends in an armrest.
 */
export type SofaJoin = { before: number | null; after: number | null };
/** Two sofa seats at most this far apart in a line are one sofa. */
const SOFA_STEP = 84;

/** The seats of one sofa stand in a line, facing the same way: they share cushions, not armrests. */
export function sofaJoin(seats: readonly Seat[], seat: Seat): SofaJoin {
  const along = side(seat.facing) ? "y" : "x";
  const across = along === "x" ? "y" : "x";
  const near = (dir: 1 | -1) => {
    let gap = SOFA_STEP + 1;
    for (const other of seats) {
      if (other.kind !== "sofa" || other.facing !== seat.facing || other[across] !== seat[across]) continue;
      if (other.id.startsWith("beanbag")) continue;
      const d = (other[along] - seat[along]) * dir;
      if (d > 0 && d < gap) gap = d;
    }
    return gap > SOFA_STEP ? null : gap / 2;
  };
  return { before: near(-1), after: near(1) };
}

/** How far a sofa runs on from its first seat, to the last one's point. */
function sofaLength(seats: readonly Seat[], first: Seat): number {
  const along = side(first.facing) ? "y" : "x";
  const across = along === "x" ? "y" : "x";
  let end = first[along];
  for (const seat of seats.filter((s) => s.kind === "sofa" && s.facing === first.facing && s[across] === first[across]))
    if (seat[along] > end && seat[along] - end <= SOFA_STEP) end = seat[along];
  return end - first[along];
}

/** Half the length of a seat towards an end of its sofa. */
const SEAT_HALF = 28.5;
const ARM = 9;

/** One seat of a sofa, joined to its neighbours: a padded back, a loose cushion, rolled arms, feet. */
export function sofaSeat(
  p: Paint,
  x: number,
  y: number,
  facing: LobbyFacing,
  colour: string,
  join: SofaJoin,
  part: Part,
) {
  const [first, last] = [join.before === null, join.after === null];
  // A hair over the middle, so two halves never show a seam of floor.
  const back = join.before === null ? SEAT_HALF : join.before + 0.3;
  const fore = join.after === null ? SEAT_HALF : join.after + 0.3;
  const lit = shade(colour, 0.07);
  const front = under(colour);
  const deep = celShade(front, 0.16);
  const foot = "#4a3226";
  if (facing === "down") {
    if (part === "front") return;
    const x0 = x - back + (first ? 1 : 0);
    const x1 = x + fore - (last ? 1 : 0);
    const l = join.before ? 0 : 8;
    const r = join.after ? 0 : 8;
    if (first) p.box(x0 - 4, y + 15, 4, 5, foot, 1);
    if (last) p.box(x1, y + 15, 4, 5, foot, 1);
    // The back: its padded top, then the face behind the sitter.
    p.box(x0 - (first ? 4 : 0), y - 30, x1 - x0 + (first ? 4 : 0) + (last ? 4 : 0), 26, front, [l, r, 0, 0]);
    p.box(x0 - (first ? 4 : 0), y - 30, x1 - x0 + (first ? 4 : 0) + (last ? 4 : 0), 8, lit, [l, r, 0, 0]);
    p.box(x0 + 0.6, y - 23, x1 - x0 - 1.2, 21, front, 5);
    p.box(x0 + 0.6, y - 23, x1 - x0 - 2.4, 19, shade(colour, -0.02), 5);
    p.rect(x0 + 6, y - 22.2, x1 - x0 - 18, 0.8, EDGE);
    p.stroke(SEAM, 0.8, (c) => {
      c.moveTo(x - 15, y - 12);
      c.quadraticCurveTo(x, y - 10, x + 15, y - 12);
    });
    // The base's front and the loose seat cushion with its thick lip.
    p.box(x0, y - 8, x1 - x0, 25, deep, 1);
    p.box(x0 + 0.6, y - 7, x1 - x0 - 1.2, 18, front, 4);
    p.box(x0 + 0.6, y - 7, x1 - x0 - 1.2, 12, lit, 4);
    p.rect(x0 + 5, y - 6.2, x1 - x0 - 16, 0.9, EDGE);
    for (const [on, ax] of [
      [first, x0 - 5],
      [last, x1 - ARM + 5],
    ] as const) {
      if (!on) continue;
      p.box(ax, y - 19, ARM, 36, front, 4);
      p.box(ax, y - 19, ARM, 25, colour, 4);
      p.box(ax + 1, y - 18.4, ARM - 3.5, 22, lit, 3);
      p.ellipse(ax + ARM / 2, y + 7.4, ARM / 2 - 1, 3.4, colour);
      p.ellipse(ax + ARM / 2, y + 7.4, 1.2, 1, deep);
    }
    return;
  }
  if (facing === "up") {
    const x0 = x - back - (first ? 4 : 0);
    const x1 = x + fore + (last ? 4 : 0);
    if (part === "body") {
      if (first) p.box(x0 + 2, y + 18, 4, 5, foot, 1);
      if (last) p.box(x1 - 6, y + 18, 4, 5, foot, 1);
      p.box(x - back, y - 18, back + fore, 20, lit, 4);
      p.rect(x - back + 4, y - 17, back + fore - 14, 0.9, EDGE);
      for (const [on, ax] of [
        [first, x0],
        [last, x1 - ARM],
      ] as const)
        if (on) {
          p.box(ax, y - 19, ARM, 26, colour, 4);
          p.box(ax + 1, y - 18.4, ARM - 3.5, 20, lit, 3);
        }
    }
    // The back, nearest us: a padded top edge and the plain cover down to the floor.
    p.box(x0, y - 4, x1 - x0, 24, front, [
      join.before ? 0 : 6,
      join.after ? 0 : 6,
      join.after ? 0 : 4,
      join.before ? 0 : 4,
    ]);
    p.box(x0, y - 4, x1 - x0, 7, lit, [join.before ? 0 : 6, join.after ? 0 : 6, 2, 2]);
    p.rect(x0 + (first ? 3 : 0), y + 16, x1 - x0 - (first ? 3 : 0) - (last ? 3 : 0), 1, deep);
    if (join.after) p.rect(x1 - 0.5, y + 3, 1, 15, SEAM);
    return;
  }
  if (part === "front") return;
  // Side on: the back stands along the far side, the seat runs up the screen, the near arm faces us.
  const right = facing === "right";
  const y0 = y - back - (first ? 3 : 0);
  const y1 = y + fore - (last ? 6 : 0);
  const X = (v: number, w: number) => (right ? x + v : x - v - w);
  if (last) for (const fx of [X(-22, 4), X(15, 4)]) p.box(fx, y1 + 12, 4, 5, foot, 1);
  // Seat, front lip towards where it faces.
  p.box(X(-14, 36), y0, 36, y1 - y0 + (last ? 12 : 0), front, join.after ? 0 : [0, 0, 4, 4]);
  p.box(X(-12, 32), y0 + (first ? 8 : 0.6), 32, y1 - y0 - (first ? 8 : 1.2), colour, 5);
  p.box(X(-10, 27), y0 + (first ? 9.4 : 2), 27, y1 - y0 - (first ? 13 : 6), shade(colour, 0.045), 5);
  if (join.after) p.rect(X(-12, 32), y1 - 0.6, 32, 1.2, SEAM);
  // The back: its top face runs the whole length, its inner face shows as a darker band.
  p.box(X(-15, 7), y0, 7, y1 - y0 + 4, front, 0);
  const cap = [join.before ? 0 : 7, join.before ? 0 : 7, 0, 0] as const;
  p.box(X(-25, 12), y0 - (first ? 6 : 0), 12, y1 - y0 + (first ? 6 : 0) + (last ? 12 : 0), colour, cap);
  p.box(X(-24, 8), y0 - (first ? 5 : 0), 8, y1 - y0 + (first ? 5 : 0), shade(colour, 0.11), cap);
  if (first) {
    p.box(X(-23, 44), y0 - 5, 44, 12, front, 5);
    p.box(X(-23, 44), y0 - 6, 44, 9, lit, 4.5);
  }
  if (join.after) return;
  p.box(X(-25, 47), y1 - 5, 47, 21, front, [5, 5, 4, 4]);
  p.box(X(-25, 47), y1 - 5, 47, 10, lit, 5);
  p.rect(X(-21, 38), y1 - 4.2, 38, 0.9, EDGE);
  p.rect(X(-22, 41), y1 + 13, 41, 1, deep);
}

/** A bean bag: a slumped sack, the hollow where you sit, seams running up to the tuft. */
export function beanBag(p: Paint, x: number, y: number, colour: string) {
  const sack = (o: number) => (c: PathPen) => {
    c.moveTo(x - 28 + o, y + 11 - o);
    c.bezierCurveTo(x - 36 + o, y - 4, x - 24 + o, y - 27 + o, x - 2, y - 27 + o);
    c.bezierCurveTo(x + 20 - o, y - 28 + o, x + 36 - o * 2, y - 5, x + 28 - o * 2, y + 11 - o * 1.6);
    c.bezierCurveTo(x + 18, y + 20 - o * 2.2, x - 18, y + 20 - o * 2.2, x - 28 + o, y + 11 - o);
    c.closePath();
  };
  p.shape(boxOf(x - 32, y - 27, x + 32, y + 19), under(colour, 0.24), sack(0));
  p.shape(boxOf(x - 32, y - 27, x + 32, y + 19), colour, sack(1.4));
  p.stroke(rgba(shade(colour, -0.25), 0.5), 0.9, (c) => {
    c.moveTo(x - 3, y - 24);
    c.quadraticCurveTo(x - 20, y - 14, x - 23, y + 10);
    c.moveTo(x + 1, y - 24);
    c.quadraticCurveTo(x + 20, y - 14, x + 21, y + 10);
  });
  p.ellipse(x, y + 2, 17, 8.5, under(colour));
  p.ellipse(x, y + 3.4, 15.5, 7, shade(colour, -0.04));
  p.ellipse(x - 1, y - 24.5, 3, 1.8, under(colour));
  p.stroke(EDGE, 1.2, (c) => {
    c.moveTo(x - 24, y - 7);
    c.quadraticCurveTo(x - 20, y - 18, x - 10, y - 22.5);
  });
}

// ---------------------------------------------------------------------------------------------
// By seat
// ---------------------------------------------------------------------------------------------

const BEAN_BAGS = ["#e2b04a", "#e07a5f", "#6fae8a", "#8b7fe0", "#4f9fd6"];
const SOFA_COLOURS: Partial<Record<LobbyRoomId, string>> = {
  // Black leather, as by the real stairs; navy in the office.
  lounge: "#3a3d46",
  library: "#a85a57",
  office: "#3d4a68",
};

const lookOf = (room: LobbyRoomId): TaskChairLook =>
  room === "office" ? LIME_CHAIR : room === "library" ? LEATHER_CHAIR : BOARD_CHAIR;

/** The number a seat's id ends in, for picking a colour. */
const numberOf = (seat: Seat, fallback: number) =>
  Number.parseInt(seat.id.slice(seat.id.lastIndexOf("-") + 1), 10) || fallback;

/** Paints a seat's furniture (rich build), or just what covers its sitter. False for kinds painted elsewhere (beds, hammocks, the podium). */
export function paintSeat(
  p: Paint,
  room: Pick<LobbyRoomDef, "id" | "seats">,
  seat: Seat,
  part: Part = "body",
): boolean {
  const { x, y, facing } = seat;
  const body = part === "body";
  const chair = (key: string, draw: (q: Paint, cx: number, cy: number) => void) => {
    if (!body) return draw(p, x, y);
    p.contact(x, y + FLOOR - 3, 17, 6.5, 0.3);
    // Rows of the same chair are one sprite each way it faces.
    stamp(p, `seat-${key}-${facing}`, x - 28, y - 34, 56, 58, (q, ox, oy) => draw(q, ox + 28, oy + 34));
  };
  switch (seat.kind) {
    case "desk":
      chair(`task-${room.id}`, (q, cx, cy) => taskChair(q, cx, cy, facing, lookOf(room.id), part));
      return true;
    case "chair":
      if (room.id === "garden" || room.id === "cafe") chair("patio", (q, cx, cy) => slatChair(q, cx, cy, facing, part));
      else if (room.id === "archive") chair("orange", (q, cx, cy) => taskChair(q, cx, cy, facing, ORANGE_CHAIR, part));
      else if (room.id !== "training") {
        const look = isMeetingRoom(room.id) ? MEETING_CHAIR : BOARD_CHAIR;
        chair(look === MEETING_CHAIR ? "meeting" : "board", (q, cx, cy) => taskChair(q, cx, cy, facing, look, part));
      } else chair("training", (q, cx, cy) => trainingChair(q, cx, cy, facing, part));
      return true;
    case "stool":
      if (room.id === "cafe" && !seat.id.startsWith("stool"))
        chair("shell", (q, cx, cy) => shellChair(q, cx, cy, facing, part));
      else if (body) chair("stool", (q, cx, cy) => stool(q, cx, cy));
      return true;
    case "bench":
      if (body) p.contact(x, y + FLOOR - 1, side(facing) ? 20 : 42, side(facing) ? 9 : 6, 0.3);
      parkBench(p, x, y, facing, room.id === "garden" ? PINE : WALNUT, part);
      return true;
    case "sofa": {
      if (seat.id.startsWith("beanbag")) {
        if (!body) return true;
        p.contact(x, y + 14, 37, 9, 0.32);
        beanBag(p, x, y, BEAN_BAGS[(numberOf(seat, 1) - 1) % BEAN_BAGS.length]!);
        return true;
      }
      const join = sofaJoin(room.seats, seat);
      if (body && side(facing) && join.after === null) p.contact(x, y + 37, 29, 6, 0.3);
      if (body && !side(facing) && join.before === null) {
        // One shadow under the whole sofa.
        const run = sofaLength(room.seats, seat);
        p.contact(x + run / 2, y + 18, 42 + run * 0.62, 7, 0.3);
      }
      sofaSeat(p, x, y, facing, SOFA_COLOURS[room.id] ?? "#47908a", join, part);
      return true;
    }
    default:
      return false;
  }
}

/** Seats whose back stands between the viewer and whoever sits there. */
export const hasSeatFront = (room: Pick<LobbyRoomDef, "id">, seat: Seat): boolean =>
  seat.facing === "up" &&
  room.id !== "musholla" &&
  (seat.kind === "desk" ||
    seat.kind === "chair" ||
    seat.kind === "bench" ||
    (seat.kind === "sofa" && !seat.id.startsWith("beanbag")) ||
    (seat.kind === "stool" && room.id === "cafe" && !seat.id.startsWith("stool")));

/** The fronts as sprites, by room, seat and scale. */
const fronts = new Map<string, HTMLCanvasElement>();
onCanvasReset(() => fronts.clear());
const FRONT = { x: 40, y: 30, w: 80, h: 60 } as const;

/** Draws what covers the sitter over them; `shown` (0 to 1) is how far they have sat down. `k`: device pixels per unit. */
export function drawSeatFront(
  ctx: CanvasRenderingContext2D,
  room: LobbyRoomDef,
  seat: Seat,
  shown: number,
  k: number,
): void {
  if (shown <= 0 || !hasSeatFront(room, seat) || typeof document === "undefined") return;
  const scale = sharpStep(k) || 1;
  const key = `${room.id}|${seat.id}|${scale}`;
  let sprite = fronts.get(key);
  if (!sprite) {
    sprite = document.createElement("canvas");
    sprite.width = FRONT.w * scale;
    sprite.height = FRONT.h * scale;
    const g = sprite.getContext("2d");
    if (!g) return;
    g.setTransform(scale, 0, 0, scale, (FRONT.x - seat.x) * scale, (FRONT.y - seat.y) * scale);
    paintSeat(richPaint(g, { scale }).p, room, seat, "front");
    if (fronts.size > (scale > 6 ? 6 : 48)) fronts.clear();
    fronts.set(key, sprite);
  }
  const alpha = ctx.globalAlpha;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.globalAlpha = alpha * Math.min(1, shown);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(sprite, seat.x - FRONT.x, seat.y - FRONT.y, FRONT.w, FRONT.h);
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = smooth;
}

/** Seats someone just got up from: the cushion comes back up with a little bounce. */
const springs = new Map<string, { seat: Seat; at: number }>();
const SPRING_MS = 420;
export function noteSeatLeft(seat: Seat, now: number) {
  if (seat.kind === "sofa" && seat.facing === "down") springs.set(seat.id, { seat, at: now });
}
/** Call once the room is painted and before the people are: it stretches the cushion that is there, light and all. */
export function drawSeatSprings(ctx: CanvasRenderingContext2D, room: LobbyRoomDef, now: number) {
  for (const [id, { seat, at }] of springs) {
    const age = now - at;
    if (age < 0 || age > SPRING_MS || !room.seats.includes(seat)) {
      springs.delete(id);
      continue;
    }
    const rise = 2.4 * Math.sin((age / SPRING_MS) * Math.PI) * (1 - age / SPRING_MS);
    if (rise < 0.05 || !ctx.canvas) continue;
    const { a, d, e, f } = ctx.getTransform();
    const w = 46;
    const x = seat.x - w / 2;
    const y = seat.y - 4;
    const h = 14;
    const sx = x * a + e;
    const sy = y * d + f;
    if (sx < 0 || sy < 0 || sx + w * a > ctx.canvas.width || sy + h * d > ctx.canvas.height) continue;
    ctx.drawImage(ctx.canvas, sx, sy, w * a, h * d, x, y - rise, w, h + rise);
  }
}
