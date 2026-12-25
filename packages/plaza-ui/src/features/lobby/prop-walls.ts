import { celShade } from "./cel";
import { MARK_RED, paintParadiseMark } from "./paradise-mark.ts";
import { CHROME, EDGE, IRON, RUBBER, WALNUT, glint, grain, rod } from "./prop-kit";
import { mix, rgba, shade, type Paint, type PathPen } from "./room-art-kit";

/**
 * What is built into a wall or hangs on it: panelling, doorways, the lift, air conditioning, switches,
 * frames and what is in them, boards and signs. One view for all of it, the furniture's (prop-kit.ts):
 * a thing on the wall shows its face, a thin lit top edge, a darker right side and a short drop shadow.
 * Words that never change are painted here with `Paint.text`, so they are crisp at every zoom.
 */

type Box = { x: number; y: number; w: number; h: number };

// ---------------------------------------------------------------------------------------------
// Walls and doors
// ---------------------------------------------------------------------------------------------

/** A room's back wall down to `bottom`: a plain face, a cornice, a panelled dado under a rail, the skirting. */
export function panelledWall(p: Paint, width: number, bottom: number, face: string, trim: string) {
  p.rect(0, 0, width, bottom, face);
  // A slow change of tone, broad and faint, so a long wall is not one dead field.
  for (let x = 0; x < width; x += 96) p.rect(x, 7, 48, bottom - 37, rgba(shade(face, 0.08), 0.16));
  p.rect(0, 0, width, 6, shade(trim, -0.02));
  p.rect(0, 5, width, 1, shade(trim, 0.16));
  p.rect(0, 6, width, 2.4, "rgba(30,20,46,0.16)");
  const top = bottom - 30;
  p.rect(0, top, width, 30, trim);
  // Raised panels: a lit field inside a shaded groove.
  const n = Math.max(1, Math.round(width / 76));
  const step = width / n;
  for (let i = 0; i < n; i++) {
    const x = i * step + 6;
    p.box(x, top + 6, step - 12, 16, celShade(trim, 0.16), 1.6);
    p.box(x + 1, top + 7.2, step - 13.4, 14.4, shade(trim, 0.045), 1.4);
  }
  p.rect(0, top - 1, width, 3, shade(trim, 0.12));
  p.rect(0, top + 2, width, 1.2, celShade(trim, 0.24));
  p.rect(0, bottom - 6, width, 6, celShade(trim, 0.12));
  p.rect(0, bottom - 6, width, 1, shade(trim, 0.1));
}

/** The two side walls seen edge on, from `top` down. */
export function sideWalls(p: Paint, width: number, top: number, height: number, trim: string) {
  for (const x of [0, width - 14]) {
    p.rect(x, top, 14, height, trim);
    p.rect(x, top, 14, 1, shade(trim, 0.14));
  }
  p.rect(12.6, top, 1.4, height, celShade(trim, 0.3));
  p.rect(width - 14, top, 1.4, height, shade(trim, 0.16));
}

/** A woven mat with a bound edge, along (`w` >= `h`) or up the floor. */
function entranceMat(p: Paint, x: number, y: number, w: number, h: number) {
  const mat = "#5a5f68";
  p.box(x - 0.5, y + 0.8, w + 1.6, h + 1.4, "rgba(36,22,60,0.2)", 2.4);
  p.box(x, y, w, h, celShade(mat, 0.26), 2.4);
  p.box(x + 1.8, y + 1.8, w - 3.6, h - 3.6, mat, 1.4);
  p.stroke("rgba(255,255,255,0.1)", 1.1, (c) => {
    if (w >= h)
      for (let i = x + 6; i < x + w - 4; i += 5) {
        c.moveTo(i, y + 4);
        c.lineTo(i, y + h - 4);
      }
    else
      for (let i = y + 6; i < y + h - 4; i += 5) {
        c.moveTo(x + 4, i);
        c.lineTo(x + w - 4, i);
      }
  });
}

/**
 * A doorway in the back wall with both glazed doors swung in, the lit passage behind and the room's
 * name over it. `x`, `w` are the opening's; the frame stands 10 outside it.
 */
export function topDoorway(p: Paint, x: number, w: number, bottom: number, trim: string, name: string) {
  const frame = mix(trim, "#ffffff", 0.16);
  // The opening starts under the name, which hangs clear of the pipe along the ceiling.
  // In a low wall (the cafe's) all of it is lower.
  const tall = Math.min(96, bottom - 1);
  const deep = tall - 24;
  const top = bottom - deep;
  p.shadow(x - 10, bottom - tall, w + 20, tall, 3);
  p.box(x - 10, bottom - tall, w + 20, tall, celShade(frame, 0.22), [3, 3, 0, 0]);
  p.box(x - 10, bottom - tall, w + 18, tall - 1, frame, [3, 3, 0, 0]);
  p.rect(x - 8, bottom - tall + 0.6, w + 14, 1, EDGE);
  // The passage: far wall, a ceiling light, the floor running away from us.
  p.rect(x, top, w, deep, "#4b4257");
  p.rect(x, top, w, deep * 0.28, "#393145");
  p.box(x + w / 2 - 16, top + deep * 0.11, 32, 4, "#fff1c9", 1.4);
  p.shape({ x, y: bottom - 26, w, h: 26 }, "#8a7a6c", (c) => {
    c.moveTo(x + 16, bottom - 26);
    c.lineTo(x + w - 16, bottom - 26);
    c.lineTo(x + w, bottom);
    c.lineTo(x, bottom);
    c.closePath();
  });
  p.glow(x + w / 2, bottom - 34, w * 0.5, "#ffdf9e", 0.34, 0.9);
  // The doors, folded back: a wooden leaf in perspective with a tall pane and a pull.
  const wood = "#8f6a4a";
  for (const s of [-1, 1] as const) {
    const hinge = s < 0 ? x : x + w;
    const at = (k: number) => hinge - s * 20 * k;
    const leaf = (c: PathPen, a: number, b: number, t: number, u: number) => {
      // Between `a` and `b` across the leaf, `t` and `u` down it (shares), narrowing away from the hinge.
      const y = (k: number, v: number) => top + 5 * k + (deep - 9 * k) * v;
      c.moveTo(at(a), y(a, t));
      c.lineTo(at(b), y(b, t));
      c.lineTo(at(b), y(b, u));
      c.lineTo(at(a), y(a, u));
      c.closePath();
    };
    const box = { x: Math.min(hinge, at(1)), y: top, w: 20, h: deep };
    p.shape(box, s < 0 ? wood : celShade(wood, 0.18), (c) => leaf(c, 0, 1, 0, 1));
    p.shape(box, s < 0 ? "#a9cddc" : "#8fb4c6", (c) => leaf(c, 0.22, 0.78, 0.1, 0.62));
    p.shape(box, "rgba(255,255,255,0.4)", (c) => leaf(c, 0.3, 0.44, 0.1, 0.62));
    p.shape(box, celShade(wood, 0.3), (c) => leaf(c, 0.22, 0.78, 0.7, 0.92));
    rod(p, at(0.88), top + deep * 0.44, at(0.88), top + deep * 0.64, 1.6, "#d9b26a");
  }
  // Lintel with the name of the room beyond.
  p.box(x + 4, bottom - tall + 12, w - 8, 10, celShade("#3a414b", 0.2), 1.6);
  p.box(x + 4, bottom - tall + 12, w - 9, 9, "#3a414b", 1.6);
  p.text?.(name.toUpperCase(), x + w / 2, bottom - tall + 16.8, 6.4, "#f4efe2", { spacing: 0.7, width: w - 26 });
  p.rect(x, bottom - 1.6, w, 2.4, CHROME);
  entranceMat(p, x + 8, bottom + 3, w - 16, 14);
}

/** A doorway in the bottom wall seen from inside: the head of its frame and the mat before it. */
export function bottomDoorway(p: Paint, x: number, w: number, height: number, trim: string) {
  const frame = mix(trim, "#ffffff", 0.16);
  p.box(x - 10, height - 15, w + 20, 15, celShade(frame, 0.22), [3, 3, 0, 0]);
  p.box(x - 10, height - 15, w + 18, 13, frame, [3, 3, 0, 0]);
  p.rect(x - 8, height - 14.4, w + 14, 1, EDGE);
  p.rect(x, height - 9, w, 9, "#4b4257");
  p.rect(x, height - 9, w, 2.2, "#393145");
  p.box(x + w / 2 - 26, height - 7, 52, 2, "#fff1c9", 1);
  entranceMat(p, x + 4, height - 32, w - 8, 15);
}

/** A doorway in a side wall: posts, the dark opening with its sill and the mat inside. `left`: which wall. */
export function sideDoorway(p: Paint, x: number, y: number, h: number, left: boolean, trim: string) {
  const frame = mix(trim, "#ffffff", 0.16);
  p.box(x - (left ? 0 : 2), y - 10, 16, h + 20, celShade(frame, 0.24), 2);
  p.box(x - (left ? 0 : 2), y - 10, 14.6, h + 18, frame, 2);
  p.rect(x, y, 14, h, "#4b4257");
  p.rect(x, y, 14, 9, "#393145");
  p.rect(left ? x : x + 9, y + 9, 5, h - 9, "#6f6580");
  p.rect(left ? x + 12.4 : x, y, 1.6, h, CHROME);
  entranceMat(p, left ? x + 16 : x - 18, y + 8, 16, h - 16);
}

/** The lift: a portal of brushed steel, its doors, the lit display over them and the call panel. The floor number is live. */
export function liftPortal(p: Paint, { x, y, w, h }: Box) {
  const steel = "#aab3bc";
  p.shadow(x - 10, y - 4, w + 20, h + 4, 4);
  p.box(x - 10, y - 4, w + 20, h + 6, celShade("#707a85", 0.2), [4, 4, 0, 0]);
  p.box(x - 10, y - 4, w + 18, h + 5, "#7d8893", [4, 4, 0, 0]);
  p.rect(x - 7, y - 3.4, w + 13, 1, EDGE);
  // The header with its display.
  p.box(x + w / 2 - 20, y + 1, 40, 14, celShade(IRON, 0.4), 2.4);
  p.box(x + w / 2 - 18, y + 2, 36, 12, "#14181f", 2);
  // A deep reveal round two doors that meet in the middle.
  p.box(x - 3, y + 15, w + 6, h - 13, "#454d57", [2, 2, 0, 0]);
  for (const s of [0, 1]) {
    const dx = x + (s * w) / 2;
    const dw = w / 2 - 0.7;
    p.rect(dx, y + 18, dw, h - 16, s ? celShade(steel, 0.08) : steel);
    // Brushed steel: soft upright bands and a crisp glint.
    for (const [k, bw, a] of [
      [0.08, 0.12, 0.22],
      [0.32, 0.05, 0.26],
      [0.58, 0.2, 0.12],
    ] as const)
      p.rect(dx + dw * k, y + 18, dw * bw, h - 16, `rgba(255,255,255,${a})`);
    p.rect(dx + dw * 0.86, y + 18, dw * 0.14, h - 16, "rgba(40,36,60,0.12)");
    p.rect(dx, y + h - 10, dw, 1, "rgba(40,36,60,0.2)");
  }
  p.rect(x + w / 2 - 0.8, y + 18, 1.6, h - 16, "#3b424b");
  p.rect(x, y + 18, w, 3, "rgba(24,18,38,0.3)");
  // Sill and landing plate.
  p.box(x - 4, y + h + 2, w + 8, 10, celShade("#8d97a1", 0.24), 1.6);
  p.box(x - 4, y + h + 2, w + 8, 7.6, "#9ba5af", 1.6);
  p.stroke("rgba(40,36,60,0.28)", 0.8, (c) => {
    for (const gy of [y + h + 4.6, y + h + 7]) {
      c.moveTo(x, gy);
      c.lineTo(x + w, gy);
    }
  });
  // The call panel: a steel plate, up lit, down waiting.
  const cx = x + w + 12;
  const cy = y + h * 0.45;
  p.box(cx, cy, 10, 18, celShade(CHROME, 0.3), 2);
  p.box(cx, cy, 8.8, 17, CHROME, 2);
  for (const [by, colour, up] of [
    [cy + 5.2, "#ffc94d", true],
    [cy + 12, "#8a949e", false],
  ] as const) {
    p.ellipse(cx + 4.6, by, 3, 3, celShade(IRON, 0.3));
    p.ellipse(cx + 4.6, by, 2.5, 2.5, colour);
    p.shape({ x: cx + 3.2, y: by - 1.2, w: 2.8, h: 2.4 }, "#2b3038", (c) => {
      const d = up ? -1 : 1;
      c.moveTo(cx + 3.2, by - d * 0.9);
      c.lineTo(cx + 6, by - d * 0.9);
      c.lineTo(cx + 4.6, by + d * 1.3);
      c.closePath();
    });
  }
}

// ---------------------------------------------------------------------------------------------
// Services
// ---------------------------------------------------------------------------------------------

/** The sprinkler main along the ceiling line: a red pipe in clips, a head every so often. */
export function sprinklerPipe(p: Paint, width: number) {
  const red = "#c94036";
  p.rect(0, 3, width, 5, celShade(red, 0.26));
  p.rect(0, 3, width, 3.2, red);
  p.rect(0, 3.6, width, 0.9, "rgba(255,255,255,0.34)");
  for (let x = 60; x < width; x += 160) {
    p.box(x - 2.4, 0, 4.8, 9, celShade(IRON, 0.1), 1);
    p.box(x - 2.4, 2.4, 4.8, 6, shade(red, -0.06), 1);
    p.box(x - 1, 8, 2, 2.4, CHROME, 0.5);
    p.box(x - 2.6, 10, 5.2, 1.2, CHROME, 0.6);
  }
}

/** A wall air conditioner 52 by 22, centred on `cx`: a rounded white case, its louvre open, a green light. */
export function airCon(p: Paint, cx: number, y = 10) {
  const white = "#f1f4f6";
  const x = cx - 26;
  p.shadow(x, y, 52, 22, 3);
  p.box(x, y, 52, 22, celShade(white, 0.2), [4, 4, 6, 6]);
  p.box(x, y, 50.4, 20, white, [4, 4, 5, 6]);
  p.box(x + 1.6, y + 0.8, 46, 1.2, "#ffffff", 0.6);
  p.rect(x + 2, y + 10.4, 47, 0.7, "rgba(60,70,90,0.18)");
  // The open louvre: a dark slot, two vanes across it.
  p.box(x + 4, y + 13, 43, 5.6, "#59626d", 1.6);
  p.box(x + 4, y + 13.6, 43, 1.4, "#c9d1d8", 0.6);
  p.box(x + 4, y + 16.2, 43, 1.4, "#dfe5ea", 0.6);
  p.ellipse(x + 44, y + 6.4, 1, 1, "#4fd08a");
  p.text?.("24°", x + 38, y + 6.5, 3.4, "#7c8894", { weight: 600 });
}

/** The light switch's plate; its rocker is live. */
export function switchPlate(p: Paint, { x, y, w, h }: Box) {
  const plate = "#f3efe6";
  p.shadow(x, y, w, h, 1.6);
  p.box(x, y, w, h, celShade(plate, 0.24), 2.2);
  p.box(x, y, w - 1, h - 1, plate, 2.2);
  p.box(x + w / 2 - 3.2, y + 3.2, 6.4, h - 6.4, celShade(plate, 0.16), 1.4);
}

/** The housing of a digital wall clock; the digits are live. */
export function ledHousing(p: Paint, { x, y, w, h }: Box) {
  p.shadow(x, y, w, h, 3);
  p.box(x, y, w, h, celShade(IRON, 0.36), 4);
  p.box(x, y, w - 1.6, h - 1.8, IRON, 4);
  p.rect(x + 4, y + 0.6, w - 10, 0.9, EDGE);
  p.box(x + 2.6, y + 2.8, w - 6, h - 6.2, "#100c12", 2.2);
  p.shape({ x: x + 3, y: y + 3, w: w - 7, h: h - 7 }, "rgba(255,255,255,0.05)", (c) => {
    c.moveTo(x + 8, y + 3);
    c.lineTo(x + w * 0.4, y + 3);
    c.lineTo(x + w * 0.26, y + h - 4);
    c.lineTo(x + 3, y + h - 4);
    c.closePath();
  });
}

/** A flat screen on the wall: a slim dark bezel, `inset` to the glass, a power light. */
export function wallScreen(p: Paint, { x, y, w, h }: Box, inset: number) {
  p.shadow(x, y, w, h, 4);
  p.box(x, y, w, h, "#15181e", 3.4);
  p.box(x, y, w - 1.4, h - 1.6, "#2c323b", 3.4);
  p.rect(x + 4, y + 0.6, w - 9, 0.9, EDGE);
  p.box(x + inset - 1.2, y + inset - 1.2, w - inset * 2 + 2.4, h - inset * 2 + 2.4, "#0e1116", 1.4);
  p.box(x + inset, y + inset, w - inset * 2, h - inset * 2, "#14212c", 1);
  glint(p, x + inset, y + inset, w - inset * 2, h - inset * 2, 0.05);
  p.ellipse(x + w - 7, y + h - 2.4, 0.9, 0.9, "#5fe39a");
}

/** A pull-down screen: its roller case on two brackets, the cloth with a black border, a weighted bar and its cord. */
export function projectorScreen(p: Paint, { x, y, w, h }: Box) {
  p.shadow(x, y + 5, w, h - 8, 3);
  p.rect(x, y + 6, w, h - 11, "#f1f3f4");
  p.rect(x + 3, y + 8, w - 6, h - 16, "#23282f");
  p.rect(x + 8, y + 12, w - 16, h - 24, "#e9f0f5");
  p.box(x - 6, y, w + 12, 9, celShade("#59636e", 0.32), 3);
  p.box(x - 6, y, w + 12, 6.4, "#6c7782", 3);
  p.rect(x - 3, y + 0.7, w + 6, 0.9, EDGE);
  for (const bx of [x + 8, x + w - 14]) p.box(bx, y - 1, 6, 11, celShade(IRON, 0.1), 1);
  p.box(x - 3, y + h - 7, w + 6, 5, celShade("#59636e", 0.32), 1.6);
  p.box(x - 3, y + h - 7, w + 6, 3.2, "#6c7782", 1.6);
  rod(p, x + w / 2, y + h - 2, x + w / 2, y + h + 1.6, 0.9, "#c9ced3");
  p.ellipse(x + w / 2, y + h + 2.4, 1.7, 1.7, "#d9b26a");
}

// ---------------------------------------------------------------------------------------------
// Frames and what is in them
// ---------------------------------------------------------------------------------------------

/** A picture frame with a mitred moulding and a mount; `inside` paints in the box it is given. */
export function framed(
  p: Paint,
  { x, y, w, h }: Box,
  inside: (box: Box) => void,
  { frame = WALNUT, mount = "#f5f0e4", edge = 3, margin = 3 } = {},
) {
  p.shadow(x, y, w, h, 3);
  p.box(x, y, w, h, celShade(frame, 0.24), 1.2);
  p.box(x, y, w - 1.2, h - 1.4, frame, 1.2);
  p.rect(x + 0.8, y + 0.5, w - 2.6, 0.9, EDGE);
  p.stroke(rgba(shade(frame, -0.3), 0.7), 0.6, (c) => {
    for (const [ax, ay, dx, dy] of [
      [x, y, 1, 1],
      [x + w, y, -1, 1],
      [x, y + h, 1, -1],
      [x + w, y + h, -1, -1],
    ] as const) {
      c.moveTo(ax + dx * 0.6, ay + dy * 0.6);
      c.lineTo(ax + dx * edge, ay + dy * edge);
    }
  });
  p.rect(x + edge, y + edge, w - edge * 2, h - edge * 2, celShade(mount, 0.26));
  p.rect(x + edge, y + edge + 0.8, w - edge * 2 - 0.4, h - edge * 2 - 0.8, mount);
  const m = edge + margin;
  const box = { x: x + m, y: y + m, w: w - m * 2, h: h - m * 2 };
  p.clip(
    (c) => c.rect(box.x, box.y, box.w, box.h),
    () => inside(box),
  );
  glint(p, x + edge, y + edge, w - edge * 2, h - edge * 2, 0.07);
}

const BLUEPRINT = "#24476b";
const INK_LINE = "#cfe4f5";
const CUT = "#e8584a";

/** The parts the company sells, drawn as cutaways: what is cut is hatched red, the bore is dark. */
export type Cutaway = "pipe" | "flange" | "fitting" | "valve";
const CUTAWAY_NAME: Record<Cutaway, string> = {
  pipe: "SEAMLESS PIPE",
  flange: "WELD NECK FLANGE",
  fitting: "90° ELBOW",
  valve: "GATE VALVE",
};

/** Short slanting strokes over what `draw` traces: a cut face. */
function hatched(p: Paint, box: Box, draw: (c: PathPen) => void) {
  p.shape(box, CUT, draw);
  p.clip(draw, () =>
    p.stroke("rgba(255,236,220,0.75)", 0.6, (c) => {
      for (let d = -box.h; d < box.w; d += 2.6) {
        c.moveTo(box.x + d, box.y + box.h);
        c.lineTo(box.x + d + box.h, box.y);
      }
    }),
  );
}

function cutaway(p: Paint, kind: Cutaway, b: Box) {
  const steel = "#b7c1cb";
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const u = Math.min(b.w / 40, b.h / 32);
  p.rect(b.x, b.y, b.w, b.h, BLUEPRINT);
  p.stroke("rgba(207,228,245,0.14)", 0.5, (c) => {
    for (let gx = b.x + 4; gx < b.x + b.w; gx += 4) {
      c.moveTo(gx, b.y);
      c.lineTo(gx, b.y + b.h);
    }
    for (let gy = b.y + 4; gy < b.y + b.h; gy += 4) {
      c.moveTo(b.x, gy);
      c.lineTo(b.x + b.w, gy);
    }
  });
  const rect = (x: number, y: number, w: number, h: number) => ({ x: cx + x * u, y: cy + y * u, w: w * u, h: h * u });
  const cut = (x: number, y: number, w: number, h: number) => {
    const r = rect(x, y, w, h);
    hatched(p, r, (c) => c.rect(r.x, r.y, r.w, r.h));
  };
  const solid = (x: number, y: number, w: number, h: number, colour: string, r = 0.8) => {
    const q = rect(x, y, w, h);
    p.box(q.x, q.y, q.w, q.h, celShade(colour, 0.24), r * u);
    p.box(q.x, q.y, q.w, q.h * 0.72, colour, r * u);
    p.rect(q.x + u, q.y + q.h * 0.14, q.w - u * 2, Math.max(0.5, q.h * 0.1), "rgba(255,255,255,0.4)");
  };
  switch (kind) {
    case "pipe":
      // The far half whole, the near half cut open along the bore.
      solid(-17, -8, 20, 16, steel);
      cut(3, -8, 14, 3);
      cut(3, 5, 14, 3);
      p.rect(cx + 3 * u, cy - 5 * u, 14 * u, 10 * u, "#16293d");
      p.rect(cx + 3 * u, cy - 5 * u, 14 * u, 2 * u, "#0e1c2b");
      break;
    case "flange":
      solid(-6, -13, 6, 26, steel);
      cut(0, -13, 4, 8);
      cut(0, 5, 4, 8);
      p.shape(rect(4, -9, 12, 18), steel, (c) => {
        c.moveTo(cx + 4 * u, cy - 9 * u);
        c.lineTo(cx + 16 * u, cy - 6 * u);
        c.lineTo(cx + 16 * u, cy + 6 * u);
        c.lineTo(cx + 4 * u, cy + 9 * u);
        c.closePath();
      });
      p.rect(cx, cy - 5 * u, 16 * u, 10 * u, "#16293d");
      for (const s of [-1, 1]) {
        solid(-9, s * 9.4 - 1.4, 15, 2.8, "#8d98a4", 0.6);
        solid(-10, s * 9.4 - 2.2, 3, 4.4, "#d9b26a", 0.6);
      }
      break;
    case "fitting": {
      const bend = (r0: number, r1: number) => (c: PathPen) => {
        c.arc(cx + 10 * u, cy - 10 * u, r1 * u, Math.PI / 2, Math.PI);
        c.arc(cx + 10 * u, cy - 10 * u, r0 * u, Math.PI, Math.PI / 2, true);
        c.closePath();
      };
      const box = rect(-13, -10, 24, 24);
      p.shape(box, steel, bend(6, 23));
      hatched(p, box, bend(20, 23));
      hatched(p, box, bend(6, 9));
      p.shape(box, "#16293d", bend(9, 20));
      p.stroke("rgba(255,255,255,0.3)", 0.8 * u, (c) =>
        c.arc(cx + 10 * u, cy - 10 * u, 18.6 * u, Math.PI * 0.55, Math.PI * 0.95),
      );
      break;
    }
    case "valve":
      solid(-16, 2, 32, 11, steel);
      p.rect(cx - 16 * u, cy + 5 * u, 32 * u, 5 * u, "#16293d");
      cut(-16, 2, 9, 3);
      cut(7, 2, 9, 3);
      solid(-6, -6, 12, 9, "#8d98a4");
      solid(-1.2, -13, 2.4, 17, "#d9b26a", 0.4);
      cut(-4, 4, 8, 6.4);
      solid(-9, -15, 18, 3.2, "#e8584a", 1.6);
      break;
  }
  // Centre line and one dimension.
  p.stroke(
    INK_LINE,
    0.5,
    (c) => {
      c.moveTo(b.x + 2, cy + (kind === "valve" ? 7.5 * u : 0));
      c.lineTo(b.x + b.w - 2, cy + (kind === "valve" ? 7.5 * u : 0));
    },
    [3, 1.2, 0.8, 1.2],
  );
  p.stroke(INK_LINE, 0.5, (c) => {
    const dy = b.y + b.h - 2.2;
    c.moveTo(cx - 14 * u, dy);
    c.lineTo(cx + 14 * u, dy);
    for (const s of [-1, 1]) {
      c.moveTo(cx + s * 14 * u, dy - 1.4);
      c.lineTo(cx + s * 14 * u, dy + 1.4);
    }
  });
}

/** A framed cutaway drawing of a part with its name under it. */
export function cutawayPrint(p: Paint, kind: Cutaway, box: Box) {
  framed(
    p,
    box,
    (b) => {
      cutaway(p, kind, { ...b, h: b.h - 9 });
      p.rect(b.x, b.y + b.h - 9, b.w, 9, "#f5f0e4");
      p.text?.(CUTAWAY_NAME[kind], b.x + b.w / 2, b.y + b.h - 4, 3.8, "#24344a", { width: b.w });
    },
    { frame: "#4b5361", margin: 1.4 },
  );
}

/** The pipe mill at first light: the long hall, its stacks, a yard of pipe in front. */
export function millPicture(p: Paint, box: Box, frame = WALNUT) {
  framed(
    p,
    box,
    ({ x, y, w, h }) => {
      const at = (kx: number, ky: number, kw: number, kh: number, colour: string) =>
        p.rect(x + w * kx, y + h * ky, w * kw, h * kh, colour);
      at(0, 0, 1, 0.3, "#f3b27a");
      at(0, 0.28, 1, 0.2, "#f8cf97");
      at(0, 0.46, 1, 0.16, "#fbe4b8");
      p.ellipse(x + w * 0.24, y + h * 0.4, h * 0.11, h * 0.11, "#fff6da");
      p.shape({ x, y: y + h * 0.42, w, h: h * 0.2 }, "#b58a86", (c) => {
        c.moveTo(x, y + h * 0.62);
        c.quadraticCurveTo(x + w * 0.2, y + h * 0.4, x + w * 0.42, y + h * 0.56);
        c.quadraticCurveTo(x + w * 0.7, y + h * 0.38, x + w, y + h * 0.58);
        c.lineTo(x + w, y + h * 0.64);
        c.lineTo(x, y + h * 0.64);
        c.closePath();
      });
      for (const [sx, top] of [
        [0.5, 0.14],
        [0.58, 0.2],
      ] as const) {
        at(sx, top, 0.035, 0.46, "#6b5a6e");
        at(sx, top + 0.05, 0.035, 0.04, "#e8584a");
      }
      p.ellipse(x + w * 0.56, y + h * 0.1, w * 0.07, h * 0.05, "rgba(255,255,255,0.5)");
      // The saw-tooth hall.
      p.shape({ x: x + w * 0.36, y: y + h * 0.4, w: w * 0.6, h: h * 0.34 }, "#4f5a72", (c) => {
        c.moveTo(x + w * 0.36, y + h * 0.74);
        for (let i = 0; i < 4; i++) {
          c.lineTo(x + w * (0.36 + i * 0.15), y + h * 0.42);
          c.lineTo(x + w * (0.51 + i * 0.15), y + h * 0.54);
        }
        c.lineTo(x + w * 0.96, y + h * 0.74);
        c.closePath();
      });
      for (let i = 0; i < 7; i++) at(0.4 + i * 0.075, 0.6, 0.04, 0.06, "#ffd98a");
      at(0, 0.72, 1, 0.28, "#8a7b70");
      // Pipe in the yard, ends towards us.
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < 5 - r; i++) {
          const px = x + w * (0.09 + r * 0.035 + i * 0.07);
          const py = y + h * (0.9 - r * 0.075);
          p.ellipse(px, py, h * 0.045, h * 0.045, "#c7ced6");
          p.ellipse(px, py, h * 0.024, h * 0.024, "#3a3f4b");
        }
      at(0.52, 0.84, 0.4, 0.035, "#c7ced6");
      at(0.55, 0.885, 0.36, 0.035, "#aab3bd");
    },
    { frame },
  );
}

/** Rough coastlines on a 100 by 50 sheet: the Americas, Greenland, Europe with Asia, Africa, Australia, the islands. */
const LANDS: readonly (readonly number[])[] = [
  [4, 9, 12, 5, 24, 6, 30, 11, 26, 15, 24, 20, 20, 21, 22, 25, 17, 22, 13, 17, 8, 13],
  [22, 26, 29, 27, 33, 32, 30, 38, 27, 45, 25, 46, 24, 38, 21, 31],
  [31, 3, 38, 2, 38, 7, 34, 10],
  [
    44, 13, 48, 7, 56, 5, 74, 4, 90, 7, 92, 11, 85, 14, 84, 19, 78, 22, 76, 28, 73, 22, 69, 27, 65, 20, 59, 20, 56, 16,
    50, 18, 45, 17,
  ],
  [45, 20, 54, 20, 59, 25, 61, 27, 56, 34, 53, 42, 50, 42, 48, 33, 44, 28, 43, 24],
  [81, 35, 88, 33, 92, 39, 88, 43, 81, 42],
  [73, 29, 77, 32, 76, 34, 72, 31],
  [79, 28, 82, 29, 81, 32, 78, 31],
  [84, 30, 90, 32, 86, 33],
];
const HOME = [76.6, 33.4] as const;
/** Where pipe comes from and goes to: Shanghai, Mumbai, Rotterdam, Dubai, Perth, Houston. */
const PORTS = [
  [81, 20.5],
  [68, 24],
  [48.6, 12.6],
  [62, 23],
  [81, 40.6],
  [19, 20],
] as const;

/** A framed map of the world with the sea lanes to and from home, which wears the company's red pin. */
export function tradeMap(p: Paint, box: Box, title = "WHERE OUR PIPE TRAVELS") {
  framed(
    p,
    box,
    (b) => {
      const head = title ? 9 : 0;
      const k = Math.min(b.w / 100, (b.h - head) / 50);
      const ox = b.x + (b.w - 100 * k) / 2;
      const oy = b.y + head + (b.h - head - 50 * k) / 2;
      p.rect(b.x, b.y, b.w, b.h, "#d7e6ee");
      p.stroke("rgba(70,110,140,0.2)", 0.4, (c) => {
        for (let i = 1; i < 8; i++) {
          c.moveTo(b.x + (b.w * i) / 8, b.y + head);
          c.lineTo(b.x + (b.w * i) / 8, b.y + b.h);
        }
        for (let i = 1; i < 4; i++) {
          c.moveTo(b.x, b.y + head + ((b.h - head) * i) / 4);
          c.lineTo(b.x + b.w, b.y + head + ((b.h - head) * i) / 4);
        }
      });
      LANDS.forEach((land, n) => {
        const trace = (d: number) => (c: PathPen) => {
          for (let i = 0; i < land.length; i += 2) {
            const px = ox + land[i]! * k;
            const py = oy + land[i + 1]! * k + d;
            if (i === 0) c.moveTo(px, py);
            else c.lineTo(px, py);
          }
          c.closePath();
        };
        const whole = { x: b.x, y: b.y, w: b.w, h: b.h };
        p.shape(whole, "rgba(50,80,100,0.28)", trace(0.8));
        p.shape(whole, n % 2 ? "#8fae86" : "#9dba92", trace(0));
      });
      const [hx, hy] = [ox + HOME[0] * k, oy + HOME[1] * k];
      for (const [px, py] of PORTS) {
        const [qx, qy] = [ox + px * k, oy + py * k];
        p.stroke(
          "#d2453b",
          0.8,
          (c) => {
            c.moveTo(hx, hy);
            c.quadraticCurveTo((hx + qx) / 2, Math.min(hy, qy) - Math.abs(hx - qx) * 0.12 + 5 * k, qx, qy);
          },
          [2.4, 1.4],
        );
        p.ellipse(qx, qy, 1.3, 1.3, "#ffffff");
        p.ellipse(qx, qy, 0.8, 0.8, "#24476b");
      }
      p.ellipse(hx, hy, 2.6, 2.6, "#ffffff");
      p.ellipse(hx, hy, 1.9, 1.9, MARK_RED);
      if (!title) return;
      p.rect(b.x, b.y, b.w, head, "#24476b");
      p.text?.(title, b.x + b.w / 2, b.y + head / 2 + 0.3, 4.6, "#f4efe2", { spacing: 0.4, width: b.w - 6 });
    },
    { frame: "#4b5361", margin: 1.4 },
  );
}

/** A certificate on cream paper: the mark, a title, two ruled lines, a ribboned seal. */
export function certificate(p: Paint, box: Box, title: string, seal = "#c9a03a") {
  framed(
    p,
    box,
    ({ x, y, w, h }) => {
      p.rect(x, y, w, h, "#fbf6e8");
      p.stroke(rgba(seal, 0.9), 0.6, (c) => c.rect(x + 1.6, y + 1.6, w - 3.2, h - 3.2));
      paintParadiseMark(p, x + w / 2, y + h * 0.2, h * 0.16, MARK_RED, "#fbf6e8");
      p.text?.(title, x + w / 2, y + h * 0.42, Math.min(4.2, h * 0.12), "#3a3340", { width: w - 6 });
      p.stroke("#a79f90", 0.6, (c) => {
        for (const [k, half] of [
          [0.56, 0.34],
          [0.66, 0.26],
        ] as const) {
          c.moveTo(x + w * (0.5 - half), y + h * k);
          c.lineTo(x + w * (0.5 + half), y + h * k);
        }
      });
      const [sx, sy, r] = [x + w * 0.76, y + h * 0.82, h * 0.085];
      p.box(sx - r * 0.7, sy, r * 0.6, r * 2, MARK_RED, 0);
      p.box(sx + r * 0.1, sy, r * 0.6, r * 2, MARK_RED, 0);
      p.ellipse(sx, sy, r * 1.2, r * 1.2, celShade(seal, 0.2));
      p.ellipse(sx - 0.2, sy - 0.2, r, r, seal);
    },
    { margin: 1.6 },
  );
}

/** A green safety board: what to wear past this point, and what to do. */
export function safetyBoard(p: Paint, { x, y, w, h }: Box) {
  const green = "#237a55";
  p.shadow(x, y, w, h, 2.6);
  p.box(x, y, w, h, celShade(green, 0.3), 2);
  p.box(x, y, w - 1.2, h - 1.4, green, 2);
  p.rect(x + 2, y + 0.6, w - 6, 0.8, EDGE);
  p.text?.("SAFETY FIRST", x + w / 2, y + 7, 5.4, "#ffffff", { width: w - 8, spacing: 0.3 });
  p.box(x + 3, y + 12.6, w - 7.2, h - 17, "#f7f8f4", 1.4);
  // Helmet, boots, gloves: white on blue discs.
  const step = (w - 7.2) / 3;
  const cy = y + 12.6 + (h - 17) * 0.4;
  const r = Math.min(step * 0.38, (h - 17) * 0.32);
  for (let i = 0; i < 3; i++) {
    const cx = x + 3 + step * (i + 0.5);
    p.ellipse(cx, cy, r, r, "#2566b0");
    if (i === 0) {
      p.shape({ x: cx - r * 0.6, y: cy - r * 0.5, w: r * 1.2, h: r }, "#ffffff", (c) => {
        c.arc(cx, cy + r * 0.2, r * 0.5, Math.PI, 0);
        c.closePath();
      });
      p.box(cx - r * 0.7, cy + r * 0.2, r * 1.4, r * 0.2, "#ffffff", 0.4);
    } else if (i === 1) {
      p.box(cx - r * 0.42, cy - r * 0.55, r * 0.5, r * 0.8, "#ffffff", 0.5);
      p.box(cx - r * 0.42, cy + r * 0.1, r * 0.95, r * 0.42, "#ffffff", 0.8);
    } else {
      p.box(cx - r * 0.34, cy - r * 0.15, r * 0.68, r * 0.7, "#ffffff", 0.8);
      for (let f = 0; f < 4; f++) p.box(cx - r * 0.34 + f * r * 0.18, cy - r * 0.6, r * 0.13, r * 0.6, "#ffffff", 0.3);
    }
  }
  p.text?.("WEAR HELMET, BOOTS AND GLOVES", x + w / 2, y + h - 6.6, 3.2, "#24344a", { width: w - 11 });
}

/** A cork board in an oak frame; `notes` pins a few slips to it for a board with nothing live on it. */
export function corkBoard(p: Paint, { x, y, w, h }: Box, notes: boolean) {
  const oak = "#a9743f";
  const cork = "#cfa36c";
  p.shadow(x, y, w, h, 3);
  p.box(x, y, w, h, celShade(oak, 0.26), 2);
  p.box(x, y, w - 1.4, h - 1.6, oak, 2);
  p.rect(x + 2, y + 0.6, w - 6, 0.9, EDGE);
  grain(p, x + 4, y + 0.6, w - 8, 3, oak, 1);
  p.rect(x + 4, y + 4, w - 8, h - 8, celShade(cork, 0.2));
  p.rect(x + 4, y + 5.4, w - 8.6, h - 9.4, cork);
  // Flecks, so it reads as cork and not as card.
  p.stroke(rgba(shade(cork, -0.2), 0.5), 0.9, (c) => {
    for (let i = 0; i < Math.round((w * h) / 90); i++) {
      const fx = x + 6 + ((i * 37.7) % (w - 14));
      const fy = y + 7 + ((i * 23.3) % (h - 14));
      c.moveTo(fx, fy);
      c.lineTo(fx + 0.7, fy + 0.3);
    }
  });
  if (!notes) return;
  const n = Math.max(2, Math.floor((w - 12) / 26));
  const step = (w - 12) / n;
  const nw = Math.min(21, step - 4);
  const nh = Math.min(h - 16, 25);
  for (let i = 0; i < n; i++) {
    const nx = x + 6 + i * step + (step - nw) / 2;
    const ny = y + 7 + ((i * 13) % 3) * ((h - 14 - nh) / 3);
    const paper = ["#fbf8ef", "#f7dd7a", "#f6b7b0", "#b5dcef", "#c6e6b4"][i % 5]!;
    p.box(nx + 0.8, ny + 1.2, nw, nh, "rgba(60,30,20,0.24)", 0.6);
    p.box(nx, ny, nw, nh, paper, 0.6);
    p.box(nx + 2.4, ny + 5, nw * 0.62, 1.8, "#4a4350", 0.6);
    p.stroke("rgba(74,67,80,0.45)", 0.7, (c) => {
      for (let l = 0; l < 3 && ny + 9.6 + l * 3 < ny + nh - 1; l++) {
        c.moveTo(nx + 2.6, ny + 9.6 + l * 3);
        c.lineTo(nx + nw - 2.6 - (l % 2) * 4, ny + 9.6 + l * 3);
      }
    });
    p.ellipse(nx + nw / 2, ny + 1.8, 1.6, 1.6, celShade("#d2343c", 0.3));
    p.ellipse(nx + nw / 2 - 0.3, ny + 1.4, 1.2, 1.2, "#e8584a");
  }
}

/** A whiteboard: an aluminium frame, a clean face, a tray with pens and an eraser. Upright ones stand on a wheeled easel. */
export function whiteboard(p: Paint, { x, y, w, h }: Box, notes: boolean) {
  const alu = "#c3cbd3";
  const stand = h > w;
  if (stand) {
    const foot = y + h + 20;
    p.contact(x + w / 2, foot, w * 0.56, 5, 0.3);
    rod(p, x + 14, y + h + 8, x + w - 14, y + h + 8, 2, celShade(alu, 0.2));
    for (const lx of [x + 10, x + w - 10]) {
      rod(p, lx, y + h - 8, lx, foot - 3, 3.4, "#9aa4ae");
      p.box(lx - 7, foot - 4.6, 14, 3, celShade("#9aa4ae", 0.24), 1.4);
      for (const s of [-5.4, 5.4]) p.ellipse(lx + s, foot - 0.8, 1.8, 1.8, RUBBER);
    }
  }
  p.shadow(x, y, w, h - 4, stand ? 6 : 3);
  p.box(x, y, w, h - 3, celShade(alu, 0.26), 2.6);
  p.box(x, y, w - 1.6, h - 4.6, alu, 2.6);
  p.rect(x + 3, y + 0.6, w - 8, 0.9, "rgba(255,255,255,0.6)");
  p.rect(x + 4, y + 4, w - 8, h - 13, "#dfe5ea");
  p.rect(x + 4, y + 5, w - 8.6, h - 14, "#fcfdfb");
  if (notes) {
    // Somebody's plan: a heading, three ticked lines, a small flow under them.
    p.stroke("#2f62ab", 1.5, (c) => {
      c.moveTo(x + 12, y + 14);
      c.lineTo(x + 12 + (w - 24) * 0.55, y + 13.4);
    });
    for (let i = 0; i < 3; i++) {
      const ly = y + 23 + i * 9;
      p.stroke("#2d8a58", 1.1, (c) => {
        c.moveTo(x + 11, ly);
        c.lineTo(x + 12.6, ly + 1.8);
        c.lineTo(x + 15.6, ly - 2.2);
      });
      p.stroke("#3c4452", 1, (c) => {
        c.moveTo(x + 19, ly);
        c.lineTo(x + 19 + (w - 32) * [0.8, 0.6, 0.72][i]!, ly - 0.4);
      });
    }
    if (h > 90) {
      const by = y + h * 0.56;
      const bw = (w - 34) / 2;
      p.stroke("#d2453b", 1.2, (c) => {
        c.roundRect(x + 11, by, bw, 14, 2);
        c.roundRect(x + w - 11 - bw, by, bw, 14, 2);
        c.moveTo(x + 11 + bw, by + 7);
        c.lineTo(x + w - 11 - bw, by + 7);
        c.moveTo(x + w - 14.6 - bw, by + 4.6);
        c.lineTo(x + w - 11.6 - bw, by + 7);
        c.lineTo(x + w - 14.6 - bw, by + 9.4);
      });
    }
  }
  glint(p, x + 4, y + 5, w - 9, h - 14, 0.12);
  penTray(p, x + 8, y + h - 8.4, w - 16);
}

/** The tray under a board: three pens and an eraser on it. */
export function penTray(p: Paint, x: number, y: number, w: number) {
  p.box(x, y, w, 4.6, celShade("#aab3bc", 0.3), 1.4);
  p.box(x, y, w, 3, "#aab3bc", 1.4);
  for (const [i, colour] of ["#d2453b", "#2f62ab", "#2b3038"].entries()) {
    p.box(x + 6 + i * 12, y - 1.8, 10, 2.6, celShade(colour, 0.2), 1);
    p.box(x + 6 + i * 12, y - 1.8, 7, 1.8, colour, 0.9);
  }
  p.box(x + w - 16, y - 3, 11, 4, celShade("#4b5563", 0.3), 0.8);
  p.box(x + w - 16, y - 3, 11, 2.4, "#4b5563", 0.8);
}

/** A tear-off calendar on a nail: a red head, rings, the sheets under the page. The date is live. */
export function tearCalendar(p: Paint, { x, y, w, h }: Box) {
  const red = "#d2343c";
  p.stroke("#8d97a1", 0.8, (c) => {
    c.moveTo(x + 8, y + 3);
    c.lineTo(x + w / 2, y);
    c.lineTo(x + w - 8, y + 3);
  });
  p.shadow(x, y + 2, w, h - 2, 2.6);
  p.box(x + 1.2, y + 4, w - 1.2, h - 4, "#cfc6b4", 1.4);
  p.box(x + 0.6, y + 3, w - 1.4, h - 4.4, "#e4dccb", 1.4);
  p.box(x, y + 2, w - 1.4, h - 5, "#fdfaf2", 1.4);
  p.box(x, y + 2, w - 1.4, 12, celShade(red, 0.24), [1.4, 1.4, 0, 0]);
  p.box(x, y + 2, w - 1.4, 11, red, [1.4, 1.4, 0, 0]);
  p.rect(x + 2, y + 2.6, w - 6, 0.8, EDGE);
  for (let rx = x + 5; rx < x + w - 4; rx += 5) {
    p.ellipse(rx, y + 4.6, 1.1, 1.1, celShade(red, 0.5));
    p.box(rx - 0.6, y + 0.6, 1.2, 4.2, CHROME, 0.6);
  }
  p.ellipse(x + w / 2, y + 0.4, 1.3, 1.3, IRON);
  // The week under the big date, today ringed by nobody: that part is live.
  p.stroke("rgba(74,67,80,0.3)", 0.6, (c) => {
    c.moveTo(x + 5, y + h - 11);
    c.lineTo(x + w - 7, y + h - 11);
  });
  for (let i = 0; i < 7; i++) p.ellipse(x + 6.5 + (i * (w - 14)) / 6, y + h - 7.4, 0.9, 0.9, i > 4 ? red : "#a59d90");
}

/** The floors on the directory by the lift, top floor first. */
const FLOORS = ["#8b7fe0", "#e98a3c", "#4678c8", "#35a878"] as const;

/** The building directory: a smoked glass sheet on steel standoffs, a chip and a band per floor. The names are live. */
export function directorySheet(p: Paint, { x, y, w, h }: Box) {
  p.shadow(x, y, w, h, 3.4);
  p.box(x, y, w, h, "#1d232c", 3);
  p.box(x, y, w - 1.4, h - 1.4, "#303844", 3);
  p.rect(x + 3, y + 0.6, w - 8, 0.8, EDGE);
  p.box(x + 4, y + 4, w - 8, 10, celShade("#d9b26a", 0.2), 1.4);
  p.box(x + 4, y + 4, w - 8, 9, "#d9b26a", 1.4);
  const row = (h - 22) / FLOORS.length;
  FLOORS.forEach((colour, i) => {
    const ry = y + 18 + i * row;
    p.box(x + 4, ry - 0.6, w - 8, row - 1.6, "rgba(255,255,255,0.06)", 1.4);
    p.box(x + 6, ry, 9, row - 3, celShade(colour, 0.24), 1.6);
    p.box(x + 6, ry, 8.2, row - 3.8, colour, 1.6);
  });
  for (const [sx, sy] of [
    [x + 2.4, y + 2.4],
    [x + w - 3.4, y + 2.4],
    [x + 2.4, y + h - 3.4],
    [x + w - 3.4, y + h - 3.4],
  ] as const)
    p.ellipse(sx, sy, 1.1, 1.1, CHROME);
}

/** A steel letter box with a brass slot and a glass window on what is inside. Its flag is live. */
export function letterBox(p: Paint, { x, y, w, h }: Box) {
  const red = "#c93a34";
  p.shadow(x, y, w, h, 3);
  p.box(x, y, w, h, celShade(red, 0.3), [w * 0.42, w * 0.42, 2.4, 2.4]);
  p.box(x, y, w - 2, h - 2, red, [w * 0.42, w * 0.42, 2.4, 2.4]);
  p.stroke("rgba(255,255,255,0.4)", 1, (c) =>
    c.arc(x + w / 2 - 1, y + w * 0.44, w * 0.42, Math.PI * 1.08, Math.PI * 1.5),
  );
  p.box(x + 4, y + 11, w - 9, 4.4, celShade("#d9b26a", 0.3), 1.2);
  p.box(x + 4, y + 11, w - 9, 3.4, "#d9b26a", 1.2);
  p.box(x + 6, y + 12, w - 13, 1.5, "#3a2323", 0.7);
  p.text?.("MAIL", x + w / 2 - 1, y + 20.4, 4.6, "#fff4e6", { spacing: 0.5 });
  p.box(x + 5, y + 25, w - 12, 9, "#5a1f22", 1.2);
  p.box(x + 7, y + 27, w - 17, 6.4, "#f6efe0", 0.6);
  p.stroke("rgba(90,60,40,0.5)", 0.6, (c) => {
    c.moveTo(x + 7, y + 27);
    c.lineTo(x + w / 2 - 1.4, y + 30.4);
    c.lineTo(x + w - 10, y + 27);
  });
  p.ellipse(x + w - 5, y + 22, 1.2, 1.2, "#e9cf8a");
}

/** A training poster: a bold ground, a figure mid-move, one line of plain advice. */
export function gymPoster(p: Paint, { x, y, w, h }: Box, colour: string, move: "stretch" | "lift", words: string) {
  framed(
    p,
    { x, y, w, h },
    (b) => {
      p.rect(b.x, b.y, b.w, b.h, colour);
      p.shape(b, shade(colour, -0.1), (c) => {
        c.moveTo(b.x, b.y + b.h * 0.62);
        c.lineTo(b.x + b.w, b.y + b.h * 0.34);
        c.lineTo(b.x + b.w, b.y + b.h);
        c.lineTo(b.x, b.y + b.h);
        c.closePath();
      });
      const cx = b.x + b.w / 2;
      const top = b.y + 7;
      const skin = "#f7ead6";
      p.ellipse(cx + (move === "stretch" ? -1 : 0), top + 3, 3.4, 3.4, skin);
      p.stroke(skin, 3.4, (c) => {
        if (move === "stretch") {
          c.moveTo(cx - 1, top + 9);
          c.quadraticCurveTo(cx + 2, top + 14, cx, top + 19);
          c.moveTo(cx - 0.6, top + 9.6);
          c.quadraticCurveTo(cx - 9, top + 6, cx - 8, top - 1);
          c.moveTo(cx - 0.6, top + 9.6);
          c.quadraticCurveTo(cx + 8, top + 8, cx + 9, top + 2);
          c.moveTo(cx, top + 19);
          c.lineTo(cx - 8, top + 29);
          c.moveTo(cx, top + 19);
          c.lineTo(cx + 8, top + 29);
        } else {
          c.moveTo(cx, top + 9);
          c.lineTo(cx, top + 18);
          c.moveTo(cx, top + 10);
          c.lineTo(cx - 8, top + 7);
          c.lineTo(cx - 9, top);
          c.moveTo(cx, top + 10);
          c.lineTo(cx + 8, top + 7);
          c.lineTo(cx + 9, top);
          c.moveTo(cx, top + 18);
          c.lineTo(cx - 6, top + 23);
          c.lineTo(cx - 5, top + 29);
          c.moveTo(cx, top + 18);
          c.lineTo(cx + 6, top + 23);
          c.lineTo(cx + 5, top + 29);
        }
      });
      if (move === "lift") {
        rod(p, b.x + 3, top - 1, b.x + b.w - 3, top - 1, 1.4, "#e4e8ec");
        for (const s of [b.x + 3, b.x + b.w - 6]) p.box(s, top - 6, 3, 10, "#2b2f36", 1);
      }
      p.text?.(words, cx, b.y + b.h - 5.4, 4.6, "#ffffff", { width: b.w - 3 });
    },
    { frame: IRON, margin: 0 },
  );
}

/** A printed notice: a coloured head with its title, the rules under it. */
export function notice(p: Paint, { x, y, w, h }: Box, title: string, lines: readonly string[], colour = "#c8433b") {
  p.shadow(x, y, w, h, 1.8);
  p.box(x, y, w, h, "#d8d5cb", 1.4);
  p.box(x, y, w - 1, h - 1.2, "#fdfcf7", 1.4);
  p.box(x, y, w - 1, 11, colour, [1.4, 1.4, 0, 0]);
  p.text?.(title, x + w / 2, y + 5.9, 5.2, "#ffffff", { width: w - 8, spacing: 0.3 });
  const step = (h - 15) / lines.length;
  lines.forEach((line, i) => {
    const ly = y + 13.4 + step * (i + 0.5);
    p.ellipse(x + 6, ly, 1, 1, colour);
    p.text?.(line, x + 10, ly + 0.3, 4.4, "#3a3f4b", { weight: 600, align: "left", width: w - 14 });
  });
  for (const cx of [x + 3, x + w - 4]) p.ellipse(cx, y + 2.6, 0.9, 0.9, CHROME);
}

/** The tip board: a lamp-lit card in a frame, a bulb on its left. The tip itself is live. */
export function tipBoard(p: Paint, { x, y, w, h }: Box) {
  framed(
    p,
    { x, y, w, h },
    (b) => {
      p.rect(b.x, b.y, b.w, b.h, "#fdf6df");
      p.rect(b.x, b.y, 15, b.h, "#f2c94c");
      const cy = b.y + b.h * 0.44;
      p.ellipse(b.x + 7.5, cy, 4, 4.2, "#fffbe8");
      p.box(b.x + 5.8, cy + 3.4, 3.4, 3.4, "#8a949e", 0.8);
      p.stroke("#b9892a", 0.8, (c) => {
        c.moveTo(b.x + 6, cy + 0.4);
        c.lineTo(b.x + 7.5, cy + 2.6);
        c.lineTo(b.x + 9, cy + 0.4);
      });
    },
    { frame: "#4b5679", mount: "#fdf6df", edge: 2.4, margin: 0.6 },
  );
}

/** A small enamel sign with two short lines, for by a door or over a shelf. */
export function plaque(p: Paint, { x, y, w, h }: Box, words: string, colour = "#31506f") {
  p.shadow(x, y, w, h, 1.8);
  p.box(x, y, w, h, celShade(colour, 0.3), 1.8);
  p.box(x, y, w - 1, h - 1.2, colour, 1.8);
  p.stroke("rgba(255,255,255,0.4)", 0.6, (c) => c.roundRect(x + 1.8, y + 1.8, w - 4.6, h - 4.8, 1));
  p.text?.(words, x + w / 2 - 0.4, y + h / 2, Math.min(h * 0.42, 6), "#fbf7ea", { width: w - 8 });
}
