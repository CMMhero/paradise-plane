import { CURVED_DESK, curveTop, type LobbyRoomId } from "@plaza/contracts";
import { celShade } from "./cel";
import { CHROME, EDGE, IRON, OAK, RUBBER, SEAM, glint, grain, slab, under } from "./prop-kit";
import { hash, rgba, shade, type Fill, type Paint, type PathPen } from "./room-art-kit";

/**
 * Desks and what stands on them. A monitor stands on its foot at `base` (the desk's surface), so its
 * panel rises up the screen from there: 16:9, a thin bezel, and its back or its picture depending on
 * which way it faces.
 */

const SHELL = "#2c3038";

/** The height of a 16:9 panel `w` wide. */
const panelH = (w: number) => (w * 9) / 16;

function monitorFoot(p: Paint, cx: number, base: number, w: number, neck: number) {
  p.ellipse(cx, base - 0.6, w * 0.2, 2.6, celShade(IRON, 0.35));
  p.ellipse(cx, base - 1.4, w * 0.2, 2.4, shade(IRON, 0.08));
  p.box(cx - 1.7, base - neck - 3, 3.4, neck + 2, shade(IRON, -0.02), 1);
  p.rect(cx - 1.1, base - neck - 2, 0.9, neck + 0.4, shade(IRON, 0.22));
}

/** A monitor seen from behind: the shell, the swell of its electronics, the mount and a cable. */
export function monitorBack(p: Paint, cx: number, base: number, w = 30, glow = "#a8d8ff") {
  const h = panelH(w);
  const x = cx - w / 2;
  const y = base - 5 - h;
  // Its picture lights the desk on the far side.
  p.ellipse(cx, y + 1.5, w * 0.5, 4.5, rgba(glow, 0.3));
  p.stroke("#23262c", 1, (c) => {
    c.moveTo(cx + 3, y + h - 2);
    c.quadraticCurveTo(cx + 9, base - 1, cx + 6, base + 1.5);
  });
  p.box(x, y, w, h, celShade(SHELL, 0.3), 1.8);
  p.box(x, y, w - 1, h - 1.4, SHELL, 1.8);
  p.rect(x + 1.4, y + 0.1, w - 2.8, 0.8, rgba(glow, 0.75));
  p.box(cx - w * 0.29, y + h * 0.26, w * 0.58, h * 0.62, celShade(SHELL, 0.25), 2);
  p.box(cx - w * 0.29, y + h * 0.26, w * 0.56, h * 0.54, shade(SHELL, 0.06), 2);
  p.ellipse(cx, y + h * 0.16, 1.2, 0.9, "#8d96a1");
  p.stroke("rgba(0,0,0,0.35)", 0.6, (c) => {
    for (let i = -3; i <= 3; i++) {
      c.moveTo(cx + i * 1.7, y + h * 0.36);
      c.lineTo(cx + i * 1.7, y + h * 0.46);
    }
  });
  monitorFoot(p, cx, base, w, 5 + h * 0.34);
  p.box(cx - 2.8, y + h * 0.54, 5.6, 4, shade(IRON, 0.1), 1);
}

export type Picture = "sheet" | "code" | "map" | "chart";

/** What is on a screen: a few hard shapes that read as an app at the lobby's zoom. */
export function screenPicture(p: Paint, x: number, y: number, w: number, h: number, kind: Picture, seed = 0) {
  const line = Math.max(0.8, h * 0.07);
  if (kind === "sheet") {
    p.rect(x, y, w, h, "#f3f7f5");
    p.rect(x, y, w, h * 0.17, "#2f9e6e");
    p.rect(x, y + h * 0.17, w * 0.13, h * 0.83, "#dfe9e4");
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < 4; c++) {
        if (hash(r + seed, c) < 0.22) continue;
        const colour = hash(c + seed, r + 5) > 0.82 ? "#f0a35e" : "#a9bcc9";
        p.rect(
          x + w * (0.18 + c * 0.2),
          y + h * (0.27 + r * 0.14),
          w * (0.08 + hash(c, r + seed) * 0.08),
          line,
          colour,
        );
      }
    return;
  }
  p.rect(x, y, w, h, kind === "code" ? "#151a26" : "#12304a");
  if (kind === "code") {
    p.rect(x, y, w * 0.2, h, "#1f2738");
    for (let r = 0; r < 6; r++) {
      const at = x + w * (0.26 + (r % 3) * 0.05);
      p.rect(at, y + h * (0.12 + r * 0.14), w * 0.14, line, ["#e879a8", "#7ee0ff", "#f2c94c"][r % 3]!);
      p.rect(at + w * 0.17, y + h * (0.12 + r * 0.14), w * (0.12 + hash(r, seed) * 0.26), line, "#a9b8d6");
    }
    return;
  }
  if (kind === "map") {
    p.stroke("#2f7fae", line * 0.8, (c) => {
      for (let i = 1; i < 4; i++) {
        c.moveTo(x, y + (h * i) / 4);
        c.lineTo(x + w, y + (h * i) / 4 - h * 0.08);
      }
      c.moveTo(x + w * 0.35, y);
      c.lineTo(x + w * 0.45, y + h);
    });
    for (let i = 0; i < 4; i++)
      p.ellipse(
        x + w * (0.15 + i * 0.22),
        y + h * (0.25 + hash(i, seed) * 0.5),
        1.3,
        1.3,
        i % 2 ? "#f2c94c" : "#5fd6a4",
      );
    return;
  }
  p.rect(x + w * 0.07, y + h * 0.1, w * 0.34, line, "#7ee0ff");
  for (let i = 0; i < 6; i++) {
    const bar = h * (0.16 + hash(i, seed + 3) * 0.44);
    p.rect(x + w * (0.08 + i * 0.085), y + h * 0.9 - bar, w * 0.055, bar, i === 4 ? "#f2c94c" : "#4cc592");
  }
  p.rect(x + w * 0.64, y + h * 0.14, w * 0.29, h * 0.32, "#1f4e6b");
  p.stroke("#7ee0ff", line * 0.7, (c) => {
    c.moveTo(x + w * 0.66, y + h * 0.4);
    c.lineTo(x + w * 0.74, y + h * 0.28);
    c.lineTo(x + w * 0.82, y + h * 0.34);
    c.lineTo(x + w * 0.91, y + h * 0.2);
  });
  for (let r = 0; r < 3; r++) p.rect(x + w * 0.64, y + h * (0.58 + r * 0.12), w * (0.26 - r * 0.06), line, "#6d93ad");
}

/** A thin panel facing us: bezel, picture, glint, a power light. Its box is the given one. */
export function flatPanel(p: Paint, x: number, y: number, w: number, h: number, kind: Picture, seed = 0) {
  const b = Math.max(1, Math.min(w, h) * 0.05);
  p.box(x, y, w, h, celShade(SHELL, 0.4), Math.max(1.5, b * 1.4));
  p.box(x, y, w - 0.8, h - 1, SHELL, Math.max(1.5, b * 1.4));
  p.rect(x + 1.6, y + 0.2, w - 3.2, 0.7, "rgba(255,255,255,0.28)");
  screenPicture(p, x + b, y + b, w - b * 2, h - b * 2.6, kind, seed);
  // Where the picture is, for what moves on it (screens-live.ts).
  p.panel?.({ x: x + b, y: y + b, w: w - b * 2, h: h - b * 2.6, kind, seed });
  glint(p, x + b, y + b, w - b * 2, h - b * 2.6, 0.1);
  p.ellipse(x + w - b * 2.2, y + h - b * 0.85, 0.7, 0.6, "#5fe39a");
}

/** A monitor facing us on its stand. */
export function monitorFront(p: Paint, cx: number, base: number, w: number, kind: Picture, seed = 0) {
  const h = panelH(w);
  monitorFoot(p, cx, base, w, 6);
  flatPanel(p, cx - w / 2, base - 5 - h, w, h, kind, seed);
  p.ellipse(cx, base + 2.4, w * 0.42, 2.6, "rgba(168,216,255,0.22)");
}

/** A low keyboard: the slab, rows of keys, the space bar. */
export function keyboard(p: Paint, x: number, y: number, w: number, h: number, colour = "#e8ebee") {
  p.box(x, y + 0.9, w, h, under(colour, 0.35), 1.4);
  p.box(x, y, w, h - 0.2, colour, 1.4);
  const dark = Number.parseInt(colour.slice(1, 3), 16) < 128;
  const key = shade(colour, dark ? 0.16 : -0.15);
  const row = (h - 1.4) / 4;
  p.stroke(
    key,
    row * 0.62,
    (c) => {
      for (let r = 0; r < 3; r++) {
        c.moveTo(x + 1.6 + r * 0.3, y + 1.1 + r * row);
        c.lineTo(x + w - 1.6, y + 1.1 + r * row);
      }
      c.moveTo(x + w * 0.3, y + 1.1 + 3 * row);
      c.lineTo(x + w * 0.68, y + 1.1 + 3 * row);
    },
    [1.1, 1],
  );
}

/** A mouse from above: two buttons, the wheel. */
export function mouse(p: Paint, x: number, y: number, colour = "#e8ebee") {
  p.ellipse(x, y + 0.8, 2.2, 3, under(colour, 0.35));
  p.ellipse(x, y, 2.1, 2.9, colour);
  p.rect(x - 0.35, y - 2.4, 0.7, 1.8, celShade(colour, 0.5));
}

/** A mug from above: handle (on our right, or our left: `hand`), rim, coffee. */
export function deskMug(p: Paint, x: number, y: number, colour: string, r = 3, hand: 1 | -1 = 1) {
  if (hand > 0) p.stroke(under(colour), 1.2, (c) => c.arc(x + r, y + r * 0.6, r * 0.6, -1.2, 1.4));
  else p.stroke(under(colour, 0.1), 1.2, (c) => c.arc(x - r, y + r * 0.6, r * 0.6, Math.PI - 1.4, Math.PI + 1.2));
  p.box(x - r, y, r * 2, r * 1.5, under(colour), [0, 0, r * 0.8, r * 0.8]);
  p.box(x - r, y, r * 1.5, r * 1.4, colour, [0, 0, r * 0.4, r * 0.8]);
  p.ellipse(x, y, r, r * 0.55, shade(colour, 0.08));
  p.ellipse(x, y + 0.1, r * 0.76, r * 0.36, "#5a3018");
}

/** An articulated desk lamp: a weighted foot, two arms and a cone leaning over the desk. */
export function deskLamp(p: Paint, x: number, base: number, colour = "#e9b94c", dir: 1 | -1 = -1) {
  p.ellipse(x, base, 4.6, 2.2, celShade(IRON, 0.3));
  p.ellipse(x, base - 0.9, 4.6, 2, IRON);
  p.stroke("#737b85", 1.4, (c) => {
    c.moveTo(x, base - 1.4);
    c.lineTo(x - dir * 2.6, base - 10);
    c.lineTo(x + dir * 2.4, base - 17.5);
  });
  p.ellipse(x - dir * 2.6, base - 10, 1.3, 1.3, IRON);
  const tip = x + dir * 3;
  p.ellipse(tip + dir * 2.4, base - 11.6, 5, 1.7, "#fff3c4");
  p.shape({ x: tip - 6, y: base - 21, w: 14, h: 10 }, { v: [shade(colour, 0.05), shade(colour, -0.06)] }, (c) => {
    c.moveTo(tip - dir * 2, base - 20);
    c.quadraticCurveTo(tip, base - 21.4, tip + dir * 2.4, base - 19.6);
    c.lineTo(tip + dir * 7.6, base - 11.8);
    c.quadraticCurveTo(tip + dir * 2.4, base - 9.6, tip - dir * 2.8, base - 12);
    c.closePath();
  });
}

/** A drawer pedestal's front. */
function pedestal(p: Paint, x: number, y: number, w: number, h: number, wood: string) {
  const front = under(wood, 0.12);
  p.box(x, y, w, h, celShade(front, 0.25), [0, 0, 2, 2]);
  p.box(x, y, w - 1.6, h, front, [0, 0, 1.5, 1.5]);
  for (let i = 0; i < 2; i++) {
    const dy = y + 1 + i * (h / 2 - 0.4);
    p.box(x + 1, dy, w - 3.6, h / 2 - 1.2, shade(front, 0.05), 1);
    p.box(x + w / 2 - 3.6, dy + h * 0.18, 6, 1.3, "#8d959c", 0.6);
  }
}

export const DESK = { w: 68, d: 29, lip: 3.4, h: 47 } as const;

/** A desk's top and what holds it up, its upper edge at `t`. `run`: it stands in a bench run that paints the top. */
function deskBody(p: Paint, x: number, t: number, wood: string, run: boolean) {
  const { w, d, lip, h } = DESK;
  const x0 = x - w / 2;
  if (!run) {
    // Side panels and the recessed back panel, in the shade of the top.
    p.box(x0 + 5, t + d, w - 10, h - d - 5, celShade(under(wood), 0.24), 1);
    p.box(x0 + 2, t + d, 5, h - d, under(wood, 0.26), [0, 0, 1.5, 1.5]);
  }
  // White drawer units under the office's benches.
  pedestal(p, x0 + w - 21, t + d + 1, 19, h - d - 1, run ? "#eceae6" : wood);
  if (run) {
    // The bench's top runs through: only its near edge is laid over the pedestal.
    p.rect(x0 + w - 23, t + d - 0.4, 23, lip + 0.4, under(wood));
    return;
  }
  slab(p, x0, t, w, d, lip, wood, 3);
  grain(p, x0 + 3, t + 2, w - 8, d - 4, wood, 4);
}

const EDGE_STEP = 12;
/** Along the curved desk from `from` to `to`, `down` below its far edge. */
function alongCurve(c: PathPen, from: number, to: number, down: number, start = false) {
  const n = Math.max(1, Math.round(Math.abs(to - from) / EDGE_STEP));
  for (let i = 0; i <= n; i++) {
    const x = from + ((to - from) * i) / n;
    if (i === 0 && start) c.moveTo(x, curveTop(x) + down);
    else c.lineTo(x, curveTop(x) + down);
  }
}
/** The desk between `x0` and `x1`, from `a` to `b` below its far edge. */
const curvedStrip =
  (x0: number, x1: number, a: number, b: number) =>
  (c: PathPen): void => {
    alongCurve(c, x0, x1, a, true);
    alongCurve(c, x1, x0, b);
    c.closePath();
  };

/** The desk hall's long curved desk: one pale top on white legs, a drawer unit under each place. */
export function curvedDesk(p: Paint, places: readonly number[]) {
  const { x0, x1, low, sag } = CURVED_DESK;
  const { d, lip, h } = DESK;
  const box = { x: x0, y: low - sag, w: x1 - x0, h: sag + h + 6 };
  const WHITE = "#eceae6";
  if (!p.rich) {
    for (let x = x0; x < x1; x += 24) p(x, curveTop(x + 12), Math.min(24, x1 - x), 32, "#c79a62");
    return;
  }
  p.shape({ ...box, y: box.y + h - 6, h: sag + 14 }, "rgba(36,22,60,0.2)", curvedStrip(x0 - 4, x1 + 4, h - 7, h + 5));
  // The shade under the top, the legs, the drawer units.
  p.shape(box, "rgba(40,36,48,0.42)", curvedStrip(x0 + 6, x1 - 6, d, h - 8));
  for (let i = 0; i <= places.length; i++) {
    const x = i === 0 ? x0 + 5 : i === places.length ? x1 - 10 : (places[i - 1]! + places[i]!) / 2 - 2;
    const y = curveTop(x) + d;
    p.box(x, y, 5, h - d, WHITE, 1.2);
    p.rect(x + 3.4, y, 1.6, h - d - 1, celShade(WHITE, 0.3));
    p.box(x - 1, y + h - d - 2, 7, 2.4, RUBBER, 1);
  }
  for (const x of places) pedestal(p, x + 13, curveTop(x + 22) + d + 1, 19, h - d - 1, WHITE);
  // The top.
  p.shape(box, celShade(OAK, 0.3), curvedStrip(x0, x1, 3, d + lip));
  p.shape(box, OAK, curvedStrip(x0, x1, 0, d));
  p.stroke(rgba(shade(OAK, -0.16), 0.4), 0.8, (c) => {
    for (const down of [6, 12, 19, 25])
      for (let x = x0 + 14 + down * 3; x < x1 - 110; x += 150)
        alongCurve(c, x, x + 84 + hash(x, down) * 40, down, true);
  });
  p.stroke(EDGE, 1, (c) => alongCurve(c, x0 + 3, x1 - 3, 0.8, true));
  p.stroke(SEAM, 0.9, (c) => {
    for (let i = 1; i < places.length; i++) {
      const x = (places[i - 1]! + places[i]!) / 2;
      c.moveTo(x, curveTop(x) + 1);
      c.lineTo(x, curveTop(x) + d);
    }
  });
}

/** The white divider before one place of the curved desk: a low screen on the near edge, clipped to it. */
function curvedDivider(p: Paint, x: number) {
  const { d } = DESK;
  const [a, b] = [x - 36, x + 36];
  const box = {
    x: a,
    y: Math.min(curveTop(a), curveTop(b)) + d - 13,
    w: b - a,
    h: Math.abs(curveTop(a) - curveTop(b)) + 24,
  };
  p.shape(box, "#b9bfc3", curvedStrip(a, b, d - 9, d + 3));
  p.shape(box, "#f6f7f6", curvedStrip(a, b - 1.4, d - 10, d + 1.4));
  p.stroke("#ffffff", 1, (c) => alongCurve(c, a + 1, b - 2, d - 9.4, true));
  for (const cx of [a + 12, b - 14]) p.box(cx, curveTop(cx) + d - 1, 3.4, 4.6, CHROME, 0.8);
}

/** Where the hands of a sitter facing us go, from their middle and the desk's far edge: their right is on our left. */
export const FAR_KEYS = { x: 0.8, y: 2.6 } as const;
export const FAR_MOUSE = { x: -13.6, y: 3.2 } as const;

/** The mat, keyboard and mouse of a sitter facing us, along the desk's far edge (`top` gives its y). */
function farKit(p: Paint, x: number, colour: string, mat: string, top: (x: number) => number) {
  /** A strip that follows the edge, `a` to `b` below it. */
  const strip = (x0: number, x1: number, a: number, b: number, fill: string) =>
    p.shape(
      { x: x0, y: Math.min(top(x0), top(x1)) + a, w: x1 - x0, h: Math.abs(top(x1) - top(x0)) + b - a },
      fill,
      (c) => {
        c.moveTo(x0 + 1.2, top(x0 + 1.2) + a);
        c.lineTo(x1 - 1.2, top(x1 - 1.2) + a);
        c.quadraticCurveTo(x1, top(x1) + a, x1, top(x1) + a + 1.2);
        c.lineTo(x1, top(x1) + b - 1.2);
        c.quadraticCurveTo(x1, top(x1) + b, x1 - 1.2, top(x1 - 1.2) + b);
        c.lineTo(x0 + 1.2, top(x0 + 1.2) + b);
        c.quadraticCurveTo(x0, top(x0) + b, x0, top(x0) + b - 1.2);
        c.lineTo(x0, top(x0) + a + 1.2);
        c.quadraticCurveTo(x0, top(x0) + a, x0 + 1.2, top(x0 + 1.2) + a);
        c.closePath();
      },
    );
  strip(x - 17.4, x + 13, 0.7, 9.4, mat);
  const [k0, k1] = [x + FAR_KEYS.x - 9.8, x + FAR_KEYS.x + 9.8];
  strip(k0, k1, 1.9, 6.9, under(colour, 0.35));
  strip(k0, k1, 1.1, 5.9, colour);
  const dark = Number.parseInt(colour.slice(1, 3), 16) < 128;
  p.stroke(
    shade(colour, dark ? 0.16 : -0.15),
    0.62,
    (c) => {
      // The space bar is on their side, away from us.
      for (const [from, to, down] of [
        [k0 + 6, k1 - 6, 2],
        [k0 + 1.4, k1 - 1.4, 3],
        [k0 + 1.4, k1 - 1.4, 4],
        [k0 + 1.4, k1 - 1.4, 5],
      ] as const) {
        c.moveTo(from, top(from) + down);
        c.lineTo(to, top(to) + down);
      }
    },
    [1.1, 0.55],
  );
  // The mouse points away from the hand, toward us: its cable goes off under the monitor, buttons and wheel are on
  // the near end.
  const mx = x + FAR_MOUSE.x;
  const my = top(mx) + FAR_MOUSE.y + 0.5;
  p.stroke(under(colour, 0.3), 0.7, (c) => {
    c.moveTo(mx, my + 2.4);
    c.quadraticCurveTo(mx + 0.4, my + 6, mx + 6, my + 6.4);
  });
  p.ellipse(mx, my + 0.8, 2.2, 3, under(colour, 0.35));
  p.ellipse(mx, my, 2.1, 2.9, dark ? shade(colour, 0.14) : colour);
  p.stroke(celShade(colour, 0.35), 0.4, (c) => {
    c.moveTo(mx - 1.9, my + 0.3);
    c.quadraticCurveTo(mx, my + 0.9, mx + 1.9, my + 0.3);
  });
  p.rect(mx - 0.35, my + 0.9, 0.7, 1.6, celShade(colour, 0.5));
}

/** One place on the curved desk: the machine and its owner's mug, the divider before them. */
export function curvedPlaceKit(p: Paint, x: number, t: number, seed: number) {
  farKit(p, x, "#3b4048", "#5f6b78", curveTop);
  monitorBack(p, x, t + 27, 28);
  deskMug(p, x + 25, curveTop(x + 25) + 12, ["#f4f1ea", "#e5533d", "#4f9fd6", "#e9b824"][seed % 4]!, 2.8, -1);
  curvedDivider(p, x);
}

/** One workplace: the desk, a monitor, keyboard, mouse and a few of its owner's things. */
export function workDesk(p: Paint, x: number, t: number, front: boolean, room: LobbyRoomId, seed: number) {
  const office = room === "office";
  const wood = office ? OAK : "#b27a48";
  // In a run the bench has one shadow for the row.
  if (!office) p.contact(x, t + DESK.h, 40, 6, 0.28);
  deskBody(p, x, t, wood, office);
  const kit = office ? "#3b4048" : "#eceef0";
  if (front) {
    // The sitter is beyond the desk: their keyboard lies on the far side, the monitor's back is to us.
    farKit(p, x, kit, office ? "#5f6b78" : "#7b4a3a", () => t);
    monitorBack(p, x, t + 27, 28);
  } else {
    monitorFront(p, x, t + 16, 30, office ? (["sheet", "chart", "map"] as const)[seed % 3]! : "code", seed);
    p.box(x - 16, t + 18, 34, 9.4, office ? "#5f6b78" : "#7b4a3a", 1.5);
    // Seen over their shoulder: the mouse by their right hand, on our right too.
    keyboard(p, x - 13, t + 19.6, 20, 6, kit);
    mouse(p, x + 13, t + 23, kit);
  }
  if (office) {
    deskMug(p, x + 23, t + 19, ["#f4f1ea", "#e5533d", "#4f9fd6", "#e9b824"][seed % 4]!, 2.8, front ? -1 : 1);
  } else {
    deskLamp(p, x + 24, t + 21);
    p.glow(x + 20, t + 12, 40, "#ffcf7a", 0.32);
    p.box(x + 17.4, t + 23, 13, 3.6, "#7f3d33", 0.8);
    p.box(x + 18, t + 22.4, 12, 2.4, "#f4f1ea", 0.5);
    p.box(x + 17.4, t + 21.4, 12.6, 2, "#c0503f", 0.8);
  }
}

/** The bench a row of desks shares: one long top from `x0` to `x1`, its frosted front screen and steel legs. */
export function benchRun(p: Paint, x0: number, x1: number, t: number) {
  const { d, lip, h } = DESK;
  const w = x1 - x0;
  p.contact(x0 + w / 2, t + h, w * 0.56, 7, 0.3);
  // Legs, the modesty screen hung between them.
  for (const lx of [x0 + 5, x1 - 9]) {
    p.box(lx, t + d, 4, h - d, CHROME, 1.2);
    p.rect(lx + 2.6, t + d, 1.4, h - d - 1, celShade(CHROME, 0.3));
    p.box(lx - 1.4, t + h - 2, 6.8, 2.4, RUBBER, 1);
  }
  const glass: Fill = "rgba(238,246,248,0.9)";
  p.box(x0 + 12, t + d, w - 24, 13, glass, [0, 0, 2, 2]);
  p.rect(x0 + 12, t + d + 11.8, w - 24, 1.2, "#aab6bd");
  for (let sx = x0 + 60; sx < x1 - 30; sx += 96) p.rect(sx, t + d + 2, 1.2, 10, "rgba(110,130,142,0.55)");
  slab(p, x0, t, w, d, lip, OAK, 7);
  p.rect(x0 + 7, t + d + lip - 0.4, w - 14, 1.4, SEAM);
  p.rect(x0 + 8, t + d - 0.9, w - 16, 0.9, EDGE);
  for (let i = 0; i * 90 < w - 60; i++) grain(p, x0 + 10 + i * 90, t + 2, 70, d - 4, OAK, 4);
}

/** An open laptop facing someone beyond it: the back of its lid, a strip of the base past the hinge. */
export function laptopBack(p: Paint, x: number, y: number, w: number, h: number) {
  const alu = "#cfd5da";
  // The base runs away from us behind the lid: its far edge, where their wrists are.
  p.box(x + 0.8, y + 0.4, w - 1.6, 4, under(alu, 0.3), 1);
  p.box(x + 0.8, y, w - 1.6, 3.6, alu, 1);
  p.rect(x + w * 0.38, y + 0.8, w * 0.24, 1.1, shade(alu, -0.1));
  const top = y + 2.8;
  const tall = h - 3.4;
  const lid = (c: PathPen) => {
    c.moveTo(x + 1.6, top);
    c.lineTo(x + w - 1.6, top);
    c.quadraticCurveTo(x + w - 0.6, top, x + w - 0.5, top + 1.2);
    c.lineTo(x + w, top + tall);
    c.lineTo(x, top + tall);
    c.lineTo(x + 0.5, top + 1.2);
    c.quadraticCurveTo(x + 0.6, top, x + 1.6, top);
    c.closePath();
  };
  const box = { x, y: top, w, h: tall };
  p.shape(box, celShade(alu, 0.2), lid);
  p.clip(lid, () => p.rect(x, top, w - 1.4, tall - 1.4, shade(alu, -0.06)));
  p.rect(x + 1.6, top + 0.2, w - 3.2, 0.6, "rgba(255,255,255,0.7)");
  p.box(x + 2, top + tall - 0.4, w - 4, 1.4, "#7d858d", 0.6);
  p.ellipse(x + w / 2, top + tall * 0.48, 1.7, 1.7, shade(alu, 0.1));
}

/** An open laptop facing us: the lid with its lit screen, the hinge, keys and trackpad on the base. */
export function openLaptop(p: Paint, x: number, y: number, w: number, h: number, kind: Picture | null, seed = 0) {
  const lid = h * 0.62;
  const alu = "#cfd5da";
  const base = (c: Parameters<Parameters<Paint["shape"]>[2]>[0], dy: number) => {
    c.moveTo(x + w * 0.05, y + lid + dy);
    c.lineTo(x + w * 0.95, y + lid + dy);
    c.lineTo(x + w, y + h - 1.4 + dy);
    c.quadraticCurveTo(x + w, y + h - 0.6 + dy, x + w - 1, y + h - 0.6 + dy);
    c.lineTo(x + 1, y + h - 0.6 + dy);
    c.quadraticCurveTo(x, y + h - 0.6 + dy, x, y + h - 1.4 + dy);
    c.closePath();
  };
  const box = { x, y: y + lid, w, h: h - lid + 1 };
  p.shape(box, under(alu, 0.4), (c) => base(c, 0.9));
  p.shape(box, alu, (c) => base(c, -0.2));
  p.stroke(
    "#4b515a",
    Math.max(0.6, h * 0.05),
    (c) => {
      for (let r = 0; r < 3; r++) {
        const ky = y + lid + (h - lid) * (0.16 + r * 0.17);
        c.moveTo(x + w * (0.14 - r * 0.014), ky);
        c.lineTo(x + w * (0.86 + r * 0.014), ky);
      }
    },
    [1, 0.7],
  );
  p.box(x + w * 0.38, y + lid + (h - lid) * 0.66, w * 0.24, (h - lid) * 0.2, shade(alu, -0.1), 0.5);
  p.box(x + w * 0.04, y, w * 0.92, lid, celShade("#3a3f47", 0.3), 1.6);
  p.box(x + w * 0.04, y, w * 0.9, lid, "#30353d", 1.6);
  if (kind) {
    screenPicture(p, x + w * 0.08, y + lid * 0.1, w * 0.83, lid * 0.78, kind, seed);
    glint(p, x + w * 0.08, y + lid * 0.1, w * 0.83, lid * 0.78, 0.12);
  }
}
