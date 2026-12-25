import { celShade } from "./cel";
import { CHROME, glint } from "./prop-kit";
import { shade, type Paint } from "./room-art-kit";

/**
 * Doorways seen from both of their rooms (v2.48, contracts lobby-plan.ts): what stands at a wall two rooms share is
 * painted by one painter, so a gate, its posts and its threshold go on from one screen into the next.
 */

/** Stone underfoot in an outdoor gate, the same slabs on both sides. */
const THRESHOLD = "#b9b5aa";
const POST = "#a8a49a";

/** An opening in a hedge or a low wall at the side of a garden: the threshold and a post either side, over `x` to `x + w`. */
export function gardenGate(p: Paint, x: number, y: number, w: number, h: number) {
  p.rect(x, y - 2, w, h + 4, THRESHOLD);
  const n = Math.max(2, Math.round(h / 30));
  for (let i = 0; i < n; i++) {
    const sy = y + (h * i) / n;
    p.rect(x, sy, w, h / n - 1.4, shade(THRESHOLD, i % 2 ? 0.05 : 0.02));
  }
  for (const py of [y - 20, y + h + 4]) {
    p.contact(x + w / 2, py + 18, w / 2 + 1, 4, 0.28);
    p.box(x, py, w, 18, celShade(POST, 0.2), 1.4);
    p.box(x, py, w - 1, 15, POST, 1.4);
    p.box(x + 1, py - 4, w - 2, 7, "#c9c5bb", 1.6);
  }
}

/** A gate in the net round the green: steel posts, the leaf folded back along the net, slabs underfoot. */
export function netGate(p: Paint, x: number, y: number, w: number, h: number) {
  p.rect(x, y - 2, w, h + 4, "#6f8a58");
  p.rect(x, y, w, h, THRESHOLD);
  const n = Math.max(2, Math.round(h / 30));
  for (let i = 0; i < n; i++) p.rect(x, y + (h * i) / n, w, h / n - 1.4, shade(THRESHOLD, i % 2 ? 0.05 : 0.02));
  const iron = "#33383c";
  for (const py of [y - 6, y + h]) {
    p.contact(x + w / 2, py + 7, w / 2, 3, 0.3);
    p.box(x, py, w, 6, celShade(iron, 0.3), 1);
    p.box(x, py, w - 1, 4.4, shade(iron, 0.08), 1);
  }
  p.box(x + 2, y + h + 6, 5, 42, iron, 1);
  p.rect(x + 3, y + h + 9, 1.2, 36, "rgba(255,255,255,0.24)");
}

/** The roof garden's way into the building: two glazed doors in the parapet, warm light behind them. */
export function roofDoors(p: Paint, x: number, w: number, bottom: number) {
  const frame = "#8b9197";
  p.shadow(x - 8, 0, w + 16, bottom, 3);
  p.box(x - 8, 0, w + 16, bottom, celShade(frame, 0.24), 1.6);
  p.box(x - 8, 0, w + 14.6, bottom - 1, frame, 1.6);
  p.rect(x, 4, w, bottom - 4, "#4b4257");
  p.rect(x, 4, w, bottom - 4, "rgba(255,214,150,0.5)");
  for (const s of [0, 1]) {
    const lx = x + s * (w / 2) + 1;
    p.box(lx, 5, w / 2 - 2, bottom - 5, "rgba(190,220,232,0.5)", 1);
    glint(p, lx, 5, w / 2 - 2, bottom - 6, 0.24);
    p.box(s ? lx + 3 : lx + w / 2 - 7, bottom - 22, 2.4, 10, CHROME, 1);
  }
  p.rect(x + w / 2 - 0.8, 4, 1.6, bottom - 4, celShade(frame, 0.2));
  p.rect(x, bottom - 1.4, w, 2.4, CHROME);
  p.box(x + 8, bottom + 3, w - 16, 14, "#3c4046", 2);
  p.box(x + 10, bottom + 4.6, w - 20, 10.6, "#4b5057", 1.4);
}

/** Two frameless glass doors in a glass wall, the round steel handles where they meet, where they lead over them. */
export function glassDoors(p: Paint, cx: number, w: number, top: number, bottom: number, to: string) {
  const x = cx - w / 2;
  const h = bottom - top;
  // Behind the clear leaves the hall is nearer and brighter.
  p.rect(x, top, w, h, "rgba(236,246,248,0.34)");
  p.rect(x, top, w, 15, "#e9eeee");
  p.text?.(to.toUpperCase(), cx, top + 7.8, 6, "#5b6670", { spacing: 0.8, width: w - 12 });
  p.rect(x, bottom - 7, w, 7, "rgba(205,212,214,0.9)");
  for (const lx of [x, cx]) glint(p, lx + 2, top + 16, w / 2 - 4, h - 24, 0.3);
  for (const [ex, dark] of [
    [x, 0.5],
    [cx - 0.6, 0.62],
    [x + w - 1, 0.5],
  ] as const) {
    p.rect(ex, top + 15, 1.2, h - 15, `rgba(38,52,66,${dark})`);
    p.rect(ex + 1.2, top + 15, 1, h - 15, "rgba(255,255,255,0.75)");
  }
  // Steel shoes at the hinges, and the ring: half of it on each leaf.
  for (const hx of [x + 2, x + w - 12]) for (const hy of [top + 15, bottom - 9]) p.box(hx, hy, 10, 3.4, CHROME, 1);
  const y = top + h * 0.62;
  p.ellipse(cx + 0.6, y + 1.2, 11, 11, celShade(CHROME, 0.44));
  p.ellipse(cx, y, 10.8, 10.8, CHROME);
  p.ellipse(cx, y + 0.4, 7.4, 7.4, "#a9bcc4");
  p.rect(cx - 0.6, y - 7, 1.2, 14, "rgba(38,52,66,0.62)");
  p.ellipse(cx - 4, y - 7.4, 3, 1.3, "#ffffff");
}
