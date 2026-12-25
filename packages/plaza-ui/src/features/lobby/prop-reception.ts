import type { RoomObject } from "@plaza/contracts";
import { celShade } from "./cel";
import { mirrorBands } from "./prop-atrium";
import { MARK_RED, paintParadiseMark } from "./paradise-mark.ts";
import { monitorBack } from "./prop-desk";
import { CHROME, IRON, rod } from "./prop-kit";
import { BOARD_CHAIR, taskChair } from "./prop-seats";
import { hash, rgba, shade, type Paint, type PathPen } from "./room-art-kit";

/**
 * The lobby's front: the backlit logo wall, the curved
 * reception counter with its two work places, and the access gates' posts. The receptionist is drawn
 * live behind the counter (reception-draw.ts): the counter's top must stay at `COUNTER` and its middle
 * free of tall things.
 */

const WALNUT = "#7c543a";
/** The desk's front: polished black, as the real one. */
const EBONY = "#2b272d";
const STONE = "#ece8e1";
const LED = "#ffd99a";

/** The logo wall: bands of mirror round a dark stone panel, the mark and the name lit from behind. */
export function logoWall(p: Paint, x: number, y: number, w: number, h: number) {
  p.shadow(x, y, w, h, 3);
  // The mirror-striped wall it stands on.
  mirrorBands(p, x, y, w, h);
  // The stone panel stands off the wall with light all round it.
  const px = x + w * 0.16;
  const pw = w * 0.68;
  const py = y + 8;
  const ph = h - 16;
  p.box(px - 3, py - 3, pw + 6, ph + 6, rgba(LED, 0.55), 4);
  p.box(px - 1.4, py - 1.4, pw + 2.8, ph + 2.8, "#fff0cf", 3);
  p.box(px, py, pw, ph, "#1e242d", 2);
  p.box(px, py, pw - 1.4, ph - 1.4, "#333b47", 2);
  p.clip(
    (c) => c.rect(px, py, pw, ph),
    () =>
      p.stroke("rgba(214,224,236,0.12)", 0.8, (c) => {
        for (let i = 0; i < 6; i++) {
          const sx = px + pw * (0.02 + i * 0.18);
          c.moveTo(sx, py);
          c.bezierCurveTo(sx + 14, py + ph * 0.3, sx - 6, py + ph * 0.6, sx + 22, py + ph);
        }
      }),
  );
  const cx = x + w / 2;
  const my = py + ph * 0.3;
  // The halo behind the mark and the letters: three steps, no blur.
  for (const [grow, a] of [
    [9, 0.1],
    [5.4, 0.14],
    [2.6, 0.22],
  ] as const) {
    p.ellipse(cx, my, 17 + grow, 13 + grow, rgba(LED, a));
    p.box(cx - 78 - grow, py + ph * 0.7 - 7 - grow / 2, 156 + grow * 2, 14 + grow, rgba(LED, a * 0.7), 9);
  }
  paintParadiseMark(p, cx, my, 29, "#ffffff", "#ffffff");
  paintParadiseMark(p, cx, my, 26, MARK_RED, "#fff6ea");
  p.text?.("PARADISE PERKASA", cx + 0.6, py + ph * 0.7 + 0.9, 14, "rgba(10,12,18,0.7)", { weight: 800, spacing: 1.1 });
  p.text?.("PARADISE PERKASA", cx, py + ph * 0.7, 14, "#fffaf0", { weight: 800, spacing: 1.1 });
  p.text?.("PIPES  ·  FLANGES  ·  FITTINGS", cx, py + ph * 0.9, 4.8, "#d9b26a", { weight: 700, spacing: 0.9 });
  p.glow(cx, y + h * 0.5, w * 0.42, LED, 0.34, 0.5);
}

/** The counter's curves, `t` 0 at its left end and 1 at its right: heights from the object's lower edge. */
const bow = (t: number, end: number, middle: number) => end * ((1 - t) ** 2 + t * t) + middle * 2 * t * (1 - t);
const OUTER = [-70, -6] as const;
const INNER = [-92, -30] as const;
/** The front's foot. */
const FOOT = [-36, 30] as const;
/** How thick the stone is, and how far the front stands back under it. */
const SLAB = 5;

/**
 * The reception counter: a thick pale stone top on a bowed front of black panels with a red spine,
 * light under the stone and along the floor. On it, two screens seen from behind, the visitors' book,
 * the bell, a vase and her name plate; behind it, the second chair. The phone, the sweets and the
 * notes are objects of their own and stand on the same top.
 */
export function receptionDesk(p: Paint, o: RoomObject) {
  const { x, w } = o;
  const front = o.y + o.h;
  const cx = x + w / 2;
  const xAt = (t: number) => x + w * t;
  const yAt = (t: number, [end, mid]: readonly [number, number]) => front + bow(t, end, mid);
  const curve = (c: PathPen, [end, mid]: readonly [number, number], d = 0, inset = 0) =>
    c.quadraticCurveTo(cx, front + mid + d, x + w - inset, front + end + d);
  const band = (c: PathPen, a: readonly [number, number], da: number, b: readonly [number, number], db: number) => {
    c.moveTo(x, front + a[0] + da);
    curve(c, a, da);
    c.lineTo(x + w, front + b[0] + db);
    c.quadraticCurveTo(cx, front + b[1] + db, x, front + b[0] + db);
    c.closePath();
  };
  const face = { x, y: front - 74, w, h: 80 };
  // The second work place's chair, waiting behind the counter.
  taskChair(p, cx + 62, front - 84, "down", BOARD_CHAIR, "body");
  p.shadow(x + 46, front - 58, w - 92, 40, 7);
  p.contact(cx, front - 5, w * 0.36, 12, 0.34);
  for (const s of [-1, 1]) p.contact(cx + s * w * 0.4, front - 26, w * 0.14, 9, 0.26);

  // The front: the plinth in shadow with light spilling out over the floor, then the battens.
  p.shape(face, "#2b2430", (c) => band(c, OUTER, SLAB, FOOT, 0));
  p.stroke(LED, 1.8, (c) => {
    c.moveTo(x + 3, front + FOOT[0] - 1.4);
    curve(c, FOOT, -1.4, 3);
  });
  const lift = 5;
  const n = 46;
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const b = (i + 0.78) / n;
    const mid = (a + b) / 2;
    // The bow turns from the light at its left end to the shade at its right.
    const spine = Math.abs(mid - 0.5) < 0.075;
    const lit = 0.09 - mid * 0.2 + (hash(i, 7) - 0.5) * 0.04;
    const body = spine ? "#c8322d" : EBONY;
    p.shape(face, shade(body, lit), (c) => {
      c.moveTo(xAt(a), yAt(a, OUTER) + SLAB);
      c.lineTo(xAt(b), yAt(b, OUTER) + SLAB);
      c.lineTo(xAt(b), yAt(b, FOOT) - lift);
      c.lineTo(xAt(a), yAt(a, FOOT) - lift);
      c.closePath();
    });
  }
  // Under the stone: the lamp strip and what it lights.
  p.shape(face, rgba(LED, 0.3), (c) => band(c, OUTER, SLAB, OUTER, SLAB + 9));
  p.stroke("#fff3d6", 1.6, (c) => {
    c.moveTo(x + 2, front + OUTER[0] + SLAB + 1);
    curve(c, OUTER, SLAB + 1, 2);
  });

  // The stone: its thick edge, then the top with faint veins.
  p.shape(face, celShade(STONE, 0.3), (c) => band(c, OUTER, 0, OUTER, SLAB));
  p.stroke("rgba(255,255,255,0.55)", 0.9, (c) => {
    c.moveTo(x + 1, front + OUTER[0] + 0.6);
    curve(c, OUTER, 0.6, 1);
  });
  const top = (c: PathPen) => {
    c.moveTo(x, front + OUTER[0]);
    curve(c, OUTER);
    c.lineTo(x + w - 22, front + INNER[0]);
    c.quadraticCurveTo(cx, front + INNER[1], x + 22, front + INNER[0]);
    c.closePath();
  };
  const slabBox = { x, y: front - 92, w, h: 58 };
  p.shape(slabBox, STONE, top);
  p.clip(top, () => {
    p.stroke("rgba(130,128,140,0.26)", 1, (c) => {
      for (let i = 0; i < 9; i++) {
        const vx = x + 14 + i * 36;
        const t = (vx - x) / w;
        const y0 = yAt(Math.min(0.98, t), INNER);
        c.moveTo(vx, y0 - 4);
        c.bezierCurveTo(vx + 12, y0 + 8, vx + 4, y0 + 14, vx + 22, y0 + 30);
      }
    });
    // The staff side is lower: a walnut lip along the far edge.
    p.stroke(celShade(WALNUT, 0.1), 3.6, (c) => {
      c.moveTo(x + 22, front + INNER[0]);
      c.quadraticCurveTo(cx, front + INNER[1], x + w - 22, front + INNER[0]);
    });
  });

  // Two work places, their screens' backs to the hall.
  monitorBack(p, cx - 43, front - 62, 36);
  monitorBack(p, cx + 47, front - 62.6, 36);
  vase(p, cx + 84, front - 66);
  visitorBook(p, cx + 136, front - 70);
  bell(p, cx + 15, front - 52);
  // Her name plate: a brass bar on the stone's edge. The name is live.
  p.box(cx - 22, front - 47.4, 44, 9.4, celShade("#d9b26a", 0.34), 1.6);
  p.box(cx - 22, front - 47.4, 43, 8.4, "#e6c480", 1.6);
  p.rect(cx - 20, front - 46.8, 39, 0.8, "rgba(255,255,255,0.6)");
  // The mark on the red spine.
  paintParadiseMark(p, cx, front - 21, 15, "#ffffff", "#c8322d");
  p.glow(cx, front - 6, w * 0.5, LED, 0.42, 0.3);
}

/** The flowers: a glass vase, five stems. */
function vase(p: Paint, x: number, base: number) {
  p.box(x - 7, base - 1.6, 15, 2.6, "rgba(60,50,80,0.2)", 1.2);
  for (const [dx, dy, r, colour] of [
    [-8, -25, 4.4, "#f2f0fb"],
    [8, -24, 4.2, "#ee7f9f"],
    [0, -32, 4.8, "#e2473f"],
    [-3, -22, 3.8, "#f3cf5c"],
    [5, -19, 3.6, "#ffffff"],
  ] as const) {
    p.stroke("#3f8a55", 1.2, (c) => {
      c.moveTo(x, base - 8);
      c.quadraticCurveTo(x + dx * 0.2, base + dy * 0.6, x + dx, base + dy);
    });
    p.ellipse(x + dx, base + dy, r, r * 0.92, celShade(colour, 0.2));
    p.ellipse(x + dx - 0.6, base + dy - 0.6, r * 0.8, r * 0.72, colour);
    p.ellipse(x + dx - 0.2, base + dy, r * 0.3, r * 0.28, "#c98a34");
  }
  for (const [dx, dy] of [
    [-6, -16],
    [7, -15],
  ] as const)
    p.shape({ x: x + Math.min(0, dx), y: base + dy, w: Math.abs(dx), h: 8 }, "#4fa368", (c) => {
      c.moveTo(x, base - 10);
      c.quadraticCurveTo(x + dx * 0.4, base + dy - 4, x + dx, base + dy);
      c.quadraticCurveTo(x + dx * 0.7, base + dy + 5, x, base - 10);
      c.closePath();
    });
  p.box(x - 5.4, base - 14, 10.8, 14, "#a9cfe0", [1.6, 1.6, 4, 4]);
  p.box(x - 5.4, base - 14, 7.4, 13.6, "#d3ebf5", [1.6, 1, 2, 4]);
  p.rect(x - 4.8, base - 8, 9.4, 1, "#8fc0d6");
}

/** The visitors' book, open, a pen across it. */
function visitorBook(p: Paint, x: number, y: number) {
  p.box(x - 12.6, y - 6, 26, 13.6, "rgba(60,50,80,0.22)", 1.4);
  p.box(x - 13, y - 7, 26, 13.4, "#7e2f33", 1.4);
  for (const s of [-1, 1]) {
    p.box(s < 0 ? x - 12 : x + 0.3, y - 6.8, 11.7, 11.8, s < 0 ? "#fdfaf1" : "#efe9db", 0.8);
    p.stroke("#a9b2bd", 0.6, (c) => {
      for (let i = 0; i < 4; i++) {
        c.moveTo(x + s * 2, y - 4 + i * 2.4);
        c.lineTo(x + s * 10, y - 4 + i * 2.4);
      }
    });
  }
  rod(p, x + 4, y + 3.6, x + 12.6, y - 3, 1.3, "#2f62ab");
}

/** The counter bell. */
function bell(p: Paint, x: number, y: number) {
  p.ellipse(x, y + 1, 7, 2.4, celShade(IRON, 0.2));
  p.shape({ x: x - 6, y: y - 6, w: 12, h: 7 }, "#b98d2e", (c) => {
    c.arc(x, y, 5.8, Math.PI, 0);
    c.closePath();
  });
  p.shape({ x: x - 6, y: y - 6, w: 9, h: 7 }, "#f0cc6c", (c) => {
    c.arc(x - 0.8, y - 0.2, 4.8, Math.PI, 0);
    c.closePath();
  });
  p.box(x - 1.1, y - 7.6, 2.2, 2.2, "#fff0bd", 1);
}

/** A gate's post: brushed steel with a glass head, the lane's light and a card reader. The flaps are live. */
export function gatePost(p: Paint, x: number, foot: number) {
  const steel = "#c6ced6";
  p.shadow(x - 8, foot - 50, 16, 50, 6);
  p.contact(x, foot, 13, 5, 0.32);
  p.box(x - 9, foot - 4, 18, 4, celShade(IRON, 0.2), 1.4);
  p.box(x - 8, foot - 46, 16, 43, celShade(steel, 0.28), 2);
  p.box(x - 8, foot - 46, 12.6, 43, steel, 2);
  p.rect(x - 6, foot - 40, 1.6, 34, "rgba(255,255,255,0.55)");
  p.rect(x - 1, foot - 40, 2.6, 34, "rgba(255,255,255,0.2)");
  p.box(x - 8.6, foot - 51, 17.2, 9, "#14181f", 3);
  p.box(x - 8.6, foot - 51, 17.2, 6.6, IRON, 3);
  p.box(x - 6.4, foot - 49.6, 12.8, 3.6, "#10151c", 1.4);
  p.box(x - 4.6, foot - 48.8, 9.2, 2, "#5fe39a", 1);
  p.box(x - 4.4, foot - 34, 8, 9, IRON, 1.4);
  p.ellipse(x - 0.4, foot - 29.4, 2.4, 2.4, "#2f74bd");
  p.box(x - 6, foot - 12, 10, 1.4, CHROME, 0.6);
}

/** The glass front along the bottom of the hall: panes in slim posts, and the clear pair in the middle where people come in. */
export function glassFront(p: Paint, width: number, height: number, from: number, to: number) {
  const y = height - 26;
  p.rect(0, y, width, 26, "#547488");
  p.rect(0, y + 17, width, 9, "#41596b");
  for (let x = 0; x < width; x += 120) {
    p.shape({ x, y, w: 120, h: 26 }, "rgba(226,242,250,0.18)", (c) => {
      c.moveTo(x + 24, y);
      c.lineTo(x + 58, y);
      c.lineTo(x + 36, y + 26);
      c.lineTo(x + 2, y + 26);
      c.closePath();
    });
    p.rect(x, y, 4, 26, celShade(CHROME, 0.24));
    p.rect(x, y, 2.4, 26, CHROME);
  }
  p.rect(0, y - 2, width, 3, celShade(CHROME, 0.18));
  p.rect(0, y - 2, width, 1.4, "#dfe5ea");
  const w = to - from;
  p.rect(from, y - 2, w, 28, "#cfe6ef");
  p.rect(from, y + 15, w, 11, "#b2d2de");
  for (const x of [from, from + w / 2 - 1.5, to - 3]) {
    p.rect(x, y - 2, 3, 28, celShade(CHROME, 0.2));
    p.rect(x, y - 2, 1.8, 28, "#eef2f5");
  }
  p.stroke("rgba(255,255,255,0.7)", 1.4, (c) => {
    for (const x of [from + w * 0.14, from + w * 0.64]) {
      c.moveTo(x + 10, y + 1);
      c.lineTo(x, y + 22);
    }
  });
  // The doormat where the runner ends.
  const mat = "#474d57";
  const mx = from + w * 0.1;
  p.box(mx, y - 40, w * 0.8, 34, celShade(mat, 0.26), 2.4);
  p.box(mx, y - 40, w * 0.8, 32.6, mat, 2.4);
  p.stroke("rgba(255,255,255,0.1)", 1.2, (c) => {
    for (let gx = mx + 6; gx < mx + w * 0.8 - 4; gx += 5) {
      c.moveTo(gx, y - 36);
      c.lineTo(gx, y - 11);
    }
  });
  p.text?.("WELCOME", from + w / 2, y - 23.4, 11, "#e9e2d0", { weight: 800, spacing: 2 });
}
