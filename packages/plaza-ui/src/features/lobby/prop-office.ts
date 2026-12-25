import type { LobbyFacing } from "@plaza/contracts";
import { celShade } from "./cel";
import { hash, rgba, shade, type Box, type Paint, type PathPen } from "./room-art-kit";

/**
 * Pieces of the real office for the work floors: its woven carpets, the light curve that sweeps through the desk
 * hall, glass with rows of colored dots, the canteen's hatch and floor number, and the terrace's garden furniture.
 */

/** A carpet woven in short dashes of several colors on a dark ground. */
export function dashCarpet(p: Paint, { x, y, w, h }: Box, ground: string, dashes: readonly string[], step = 7) {
  p.box(x - 0.6, y + 1.2, w + 2, h + 2, "rgba(36,22,60,0.22)", 4);
  p.box(x, y, w, h, celShade(ground, 0.3), 4);
  p.box(x + 2, y + 2, w - 4, h - 4, ground, 3);
  if (!p.rich) return;
  dashes.forEach((colour, k) =>
    p.stroke(colour, step * 0.36, (c) => {
      for (let gy = y + 7, j = 0; gy < y + h - 5; gy += step, j++)
        for (let gx = x + 6 + hash(j, 3) * 10, i = 0; gx < x + w - 14; i++) {
          const long = 5 + hash(i, j + 7) * 9;
          if (Math.floor(hash(i + 31, j + 5) * (dashes.length + 1)) === k) {
            c.moveTo(gx, gy);
            c.lineTo(Math.min(x + w - 6, gx + long), gy);
          }
          gx += long + 5;
        }
    }),
  );
}

/** Loop-pile carpet over a whole floor: one gray with a fine fleck, no squares. */
export function loopPile(p: Paint, area: Box, wool: string) {
  p.rect(area.x, area.y, area.w, area.h, wool);
  for (const [colour, seed] of [
    [rgba(shade(wool, 0.14), 0.42), 3],
    [rgba(shade(wool, -0.16), 0.3), 9],
  ] as const)
    p.stroke(colour, 1.1, (c) => {
      for (let y = area.y + 5, j = 0; y < area.y + area.h; y += 9, j++)
        for (let x = area.x + hash(j, seed) * 22; x < area.x + area.w; x += 20 + hash(j, seed + 1) * 9) {
          c.moveTo(x, y);
          c.lineTo(x + 4, y);
        }
    });
}

/** The light band cut into the carpet along `path`, `w` wide: the same pile in a paler wool, flat. */
export function carpetBand(p: Paint, w: number, path: (c: PathPen) => void) {
  p.stroke("rgba(70,64,62,0.16)", w + 1.6, path);
  p.stroke("#cfcbc4", w, path);
}

/** A wall of clear glass with rows of colored dots on it, a steel post at each joint. */
export function dottedGlass(p: Paint, { x, y, w, h }: Box) {
  p.box(x, y, w, h, "#9fb3b5", 1);
  p.rect(x + 1.4, y + 1.4, w - 2.8, h - 2.8, "#c4d6d5");
  p.shape({ x, y, w, h }, "rgba(255,255,255,0.34)", (c) => {
    for (let i = 0; i < w / 60; i++) {
      const sx = x + 16 + i * 60;
      c.moveTo(sx + 12, y + 1.4);
      c.lineTo(sx + 24, y + 1.4);
      c.lineTo(sx + 8, y + h - 1.4);
      c.lineTo(sx - 4, y + h - 1.4);
      c.closePath();
    }
  });
  const rows = Math.floor((h - 8) / 8);
  ["#7d5aa6", "#4f9d6b", "#2f8f94"].forEach((colour, k) =>
    p.shape({ x, y, w, h }, colour, (c) => {
      for (let j = k; j < rows; j += 3)
        for (let i = 0; i < (w - 10) / 9; i++) {
          const dx = x + 7 + i * 9;
          const dy = y + 7 + j * 8;
          const r = 1.5 + 1.1 * Math.abs(Math.sin(i * 0.5 + j));
          c.moveTo(dx + r, dy);
          c.arc(dx, dy, r, 0, Math.PI * 2);
        }
    }),
  );
  for (let px = x + w / 2; px < x + w - 4; px += w / 2) p.rect(px - 1, y, 2, h, "#dfe4e6");
  p.rect(x, y + h - 2, w, 2, "#8e959c");
}

/** The red fire hose box on the wall. */
export function hoseBox(p: Paint, x: number, y: number) {
  p.box(x + 1, y + 2, 26, 38, "rgba(36,22,60,0.2)", 2);
  p.box(x, y, 26, 38, celShade("#cf3a32", 0.24), 2);
  p.box(x, y, 24.6, 36.6, "#cf3a32", 2);
  p.box(x + 3, y + 3, 18, 17, "#f6f3ee", 1.4);
  p.ellipse(x + 12, y + 11.4, 6, 6, "#cf3a32");
  p.ellipse(x + 12, y + 11.4, 3.6, 3.6, "#f6f3ee");
  p.ellipse(x + 12, y + 11.4, 1.6, 1.6, "#cf3a32");
  p.rect(x + 3, y + 24, 18, 1.4, "rgba(255,255,255,0.75)");
  p.box(x + 18.6, y + 27, 2.4, 6, "#d8dde2", 1);
}

/** The canteen's serving hatch: a steel frame, the lit kitchen behind it and a counter with trays. */
export function servingHatch(p: Paint, { x, y, w, h }: Box) {
  p.box(x, y, w, h, "#aab3ba", 2);
  p.box(x + 2.4, y + 2.4, w - 4.8, h - 4.8, "#4b4741", 1.4);
  p.rect(x + 2.4, y + 2.4, w - 4.8, (h - 4.8) * 0.5, "#6f6659");
  // Pans and pots on the shelf, plates below.
  for (let i = 0; i * 17 < w - 24; i++) {
    const cx = x + 13 + i * 17;
    p.box(cx - 5, y + 8, 10, 6, i % 2 ? "#c7ced4" : "#d98b3f", 1.4);
    p.rect(cx - 6, y + 7.4, 12, 1.2, "#eef1f3");
  }
  p.rect(x + 2.4, y + 14.4, w - 4.8, 1.4, "#b9c1c7");
  for (let i = 0; i * 21 < w - 28; i++) {
    const cx = x + 15 + i * 21;
    for (let k = 0; k < 3; k++) p.ellipse(cx, y + h - 6 - k * 1.5, 7, 2, k % 2 ? "#dfe5e8" : "#ffffff");
  }
  p.box(x - 3, y + h - 4, w + 6, 5, "#dfe4e8", 1);
  p.rect(x - 3, y + h - 0.6, w + 6, 1.4, "#8b949c");
  p.glow(x + w / 2, y + h / 2, w * 0.5, "#ffe2ae", 0.3, 0.6);
}

/** A panel of pale wood with the floor's number, big and orange, and what is on it. */
export function floorNumber(p: Paint, { x, y, w, h }: Box, level: string) {
  p.box(x, y, w, h, celShade("#caa06c", 0.24), 1.4);
  p.box(x, y, w - 1.4, h - 1.4, "#d2ab7a", 1.4);
  p.text?.(level, x + w / 2 - 0.6, y + h * 0.36, h * 0.6, "#e8762c", { weight: 900 });
  p.stroke("rgba(74,50,30,0.7)", 1, (c) => {
    for (let i = 0; i < 4; i++) {
      c.moveTo(x + 6, y + h * 0.7 + i * 3.4);
      c.lineTo(x + w - (i % 2 ? 14 : 8), y + h * 0.7 + i * 3.4);
    }
  });
}

/** A low table of pale slats with a small plant. */
export function slatTable(p: Paint, x: number, y: number, w: number, h: number) {
  const wood = "#e0c9a2";
  p.contact(x + w / 2, y + h + 9, w * 0.5, 6, 0.3);
  for (const lx of [x + 6, x + w - 12]) p.box(lx, y + h, 6, 10, celShade(wood, 0.3), 1);
  p.box(x, y, w, h + 4, celShade(wood, 0.26), 2);
  const n = Math.round(h / 8);
  for (let i = 0; i < n; i++) p.rect(x + 1, y + (h * i) / n, w - 2, h / n - 1.4, shade(wood, i % 2 ? 0.02 : -0.01));
}

/** A low framed screen of wood slats set close together, its front foot at `y`: it closes a corner off. */
export function slatScreen(p: Paint, x: number, y: number, w: number) {
  const tall = 60;
  const wood = "#d3ae7c";
  p.contact(x + w / 2, y, w * 0.52, 6, 0.28);
  p.box(x, y - tall, w, tall, celShade(wood, 0.42), 2, 5);
  const inner = { x: x + 4, y: y - tall + 4, w: w - 8, h: tall - 9 };
  const n = Math.round(inner.h / 7);
  const rows = Array.from({ length: n }, (_, i) => inner.y + (i * inner.h) / n);
  p.shape(inner, wood, (c) => rows.forEach((sy) => c.rect(inner.x, sy, inner.w, inner.h / n - 1.6)));
  p.shape(inner, "rgba(255,255,255,0.26)", (c) => rows.forEach((sy) => c.rect(inner.x, sy, inner.w, 0.9)));
  // The frame round it.
  p.stroke(shade(wood, 0.05), 4, (c) => c.roundRect(x + 2, y - tall + 2, w - 4, tall - 5, 1.6));
  p.rect(x, y - 3, w, 3, celShade(wood, 0.34));
}

// ---------------------------------------------------------------------------------------------
// The terrace
// ---------------------------------------------------------------------------------------------

/** The terrace's black metal chair with its slatted back (a seat, prop-seats.ts). `front`: what is before its sitter. */
export function slatChair(p: Paint, x: number, y: number, facing: LobbyFacing, part: "body" | "front") {
  const iron = "#3b3a40";
  const back = (by: number) => {
    for (const px of [x - 11.8, x + 10]) p.box(px, by, 1.8, 19, iron, 0.8);
    for (let i = 0; i < 5; i++) p.box(x - 11, by + i * 4.2, 22, 1.9, iron, 0.6);
  };
  if (part === "front") return void (facing === "up" && back(y - 17));
  p.contact(x, y + 12, 13, 4, 0.28);
  p.stroke(iron, 2, (c) => {
    for (const s of [-1, 1]) {
      c.moveTo(x + s * 9, y);
      c.lineTo(x + s * 10, y + 13);
    }
  });
  p.box(x - 11, y - 5, 22, 9, celShade(iron, 0.3), 2);
  p.box(x - 11, y - 6, 22, 8, "#55545b", 2);
  if (facing === "left" || facing === "right") {
    const bx = facing === "left" ? x + 8 : x - 12;
    p.box(bx, y - 22, 4, 20, iron, 1.4);
    return;
  }
  back(facing === "down" ? y - 25 : y - 17);
}

/** A round wooden table with a pot of flowers. The black slatted chairs round it are seats. */
export function terraceTable(p: Paint, x: number, y: number) {
  p.contact(x, y + 21, 22, 7, 0.3);
  p.box(x - 2.5, y, 5, 20, "#3b3a40", 1);
  const wood = "#8a5c3b";
  p.ellipse(x, y + 3, 25, 14, celShade(wood, 0.3));
  p.ellipse(x, y, 25, 14, wood);
  p.clip(
    (c) => c.ellipse(x, y, 25, 14, 0, 0, Math.PI * 2),
    () =>
      p.stroke("rgba(40,24,18,0.4)", 0.9, (c) => {
        for (let i = -3; i <= 3; i++) {
          c.moveTo(x - 26, y + i * 4);
          c.lineTo(x + 26, y + i * 4);
        }
      }),
  );
  p.box(x - 4, y - 6, 8, 6, "#f4f2ec", 1.4);
  for (const [dx, dy, colour] of [
    [-4, -10, "#ffffff"],
    [0, -13, "#f3d35c"],
    [4, -10, "#ffffff"],
  ] as const) {
    p.ellipse(x + dx, y + dy + 1.6, 3.4, 2.4, "#4f9a55");
    p.ellipse(x + dx, y + dy, 2.4, 2, colour);
  }
}

/** An umbrella's still part: the foot, the pole and the crank's housing. Its cloth is drawn live (umbrella.ts). */
export function umbrellaPole(p: Paint, x: number, y: number) {
  p.contact(x, y + 2, 13, 5, 0.32);
  p.ellipse(x, y + 0.8, 11, 4.6, "#35353b");
  p.ellipse(x, y - 0.6, 11, 4.4, "#54545b");
  p.box(x - 3, y - 7, 6, 6, "#3b3a40", 1);
  p.rect(x - 1.5, y - 92, 3, 90, "#bfb9ad");
  p.rect(x - 1.5, y - 92, 1.3, 90, "#ece8df");
  p.box(x - 3.4, y - 36, 6.8, 9, "#4a4a50", 1.4);
}
