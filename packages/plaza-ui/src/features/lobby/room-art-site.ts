import { bin, glassTable } from "./prop-appliances";
import { benchRun } from "./prop-desk";
import { guardDesk } from "./prop-furniture";
import { PATIO_CHAIR, shellChair } from "./prop-seats";
import { hash, shade, stamp, type Paint } from "./room-art-kit";
import { celShade } from "./cel";
import { CHROME, glint, slab } from "./prop-kit";

/**
 * Still pieces taken from photos and CCTV grabs of the real office (v2.35 second art pass): the
 * lobby's security desk, the parking basement's motorbike rows, parked cars,
 * painted bays and hazard stripes, the warehouse's green aisles, crate racks, pipe stacks and
 * wrapped bundles, the roof terrace's crazy paving, red chairs and deck, and the open-plan office's
 * desk runs, slat dividers, blue bins, glass partitions and patterned carpet.
 *
 * All of it is painted into the cached room layer. Items that repeat (motorbikes, cars, terrace
 * chairs) go through `stamp`, so a row of them costs one small sprite and a copy per item.
 */

const YELLOW = "#e9b824";
const INK = "#22252a";

// ---------------------------------------------------------------------------------------------
// Ground-floor lobby
// ---------------------------------------------------------------------------------------------

/** The security desk by the gates. */
export function securityDesk(p: Paint, x: number, y: number, w: number) {
  guardDesk(p, x, y, w);
  p.glow(x + 34, y - 10, 50, "#cfe6ff", 0.2, 0.7);
}

export { snakePlanter } from "./prop-green";

/** Navy carpet, like the strip by the shoe rack at the office door: flat, with a paler inset border. */
export function navyCarpet(p: Paint, x: number, y: number, w: number, h: number) {
  p.box(x, y, w, h, { v: ["#2c3b5c", "#24314d"] }, 4);
  if (!p.rich) return;
  p.stroke("rgba(90,130,200,0.4)", 1.6, (c) => c.roundRect(x + 6, y + 6, w - 12, h - 18, 3));
}

// ---------------------------------------------------------------------------------------------
// Parking basement
// ---------------------------------------------------------------------------------------------

/** Yellow and black hazard stripes over a box: kerbs, column bases, the dock edge. */
export function hazard(p: Paint, x: number, y: number, w: number, h: number) {
  p.rect(x, y, w, h, YELLOW);
  if (!p.rich) return;
  p.clip(
    (c) => c.rect(x, y, w, h),
    () =>
      p.stroke(INK, Math.min(w, h, 14) * 0.5, (c) => {
        for (let d = -h; d < w + h; d += 14) {
          c.moveTo(x + d, y + h);
          c.lineTo(x + d + h, y);
        }
      }),
  );
}

/** The grey sliding gate, pushed open along the wall: a slatted leaf on a floor rail and wheels. */
export function slidingGate(p: Paint, x: number, y: number, w: number, h: number) {
  if (h > w) {
    // Along a side wall: seen from above, the leaf is a long strip with its slats across it.
    p.rect(x + w, y, 3, h, "#3a3f46");
    p.box(x, y, w, h, { h: ["#6b737a", "#9ba3aa", "#7f878e"] }, 2, 3);
    if (p.rich) for (let sy = y + 6; sy < y + h - 2; sy += 8) p.rect(x + 2, sy, w - 4, 2.4, "rgba(40,48,56,0.35)");
    for (const wy of [y + 10, y + h - 10]) p.ellipse(x + w, wy, 3, 3.5, "#2b2e33");
    return;
  }
  p.rect(x, y + h + 2, w, 3, "#3a3f46");
  p.box(x, y, w, h, { v: ["#9ba3aa", "#7f878e", "#6b737a"] }, 2, 3);
  if (p.rich) for (let sx = x + 6; sx < x + w - 2; sx += 8) p.rect(sx, y + 4, 2.4, h - 8, "rgba(40,48,56,0.35)");
  p.rect(x, y + 2, w, 3, "#b9c0c6");
  p.rect(x, y + h - 6, w, 3, "#b9c0c6");
  for (const wx of [x + 10, x + w - 10]) p.ellipse(wx, y + h + 2, 3.5, 3.5, "#2b2e33");
}

// ---------------------------------------------------------------------------------------------
// Warehouse
// ---------------------------------------------------------------------------------------------

// ---------------------------------------------------------------------------------------------
// Roof terrace
// ---------------------------------------------------------------------------------------------

/**
 * Crazy paving: irregular slate stones in dark mortar. Corners come from one jittered grid, so the
 * stones fit together without gaps or overlaps whatever the area.
 */
export function crazyPaving(p: Paint, x: number, y: number, w: number, h: number) {
  // A kerb of pale stone round the paving, then the mortar.
  p.box(x - 1, y - 5, w + 6, h + 10, "rgba(40,60,30,0.24)", 4);
  p.box(x, y - 5, w + 5, h + 9, celShade("#b9b5aa", 0.16), 3);
  p.box(x, y - 5, w + 4, h + 8, "#b9b5aa", 3);
  p.box(x, y, w, h, "#7d8080", 2);
  const step = 30;
  const cols = Math.ceil(w / step);
  const rows = Math.ceil(h / step);
  const corner = (i: number, j: number) => {
    const edgeX = i === 0 || i === cols;
    const edgeY = j === 0 || j === rows;
    return {
      x: x + Math.min(w, i * step) + (edgeX ? 0 : (hash(i, j + 40) - 0.5) * step * 0.6),
      y: y + Math.min(h, j * step) + (edgeY ? 0 : (hash(i + 40, j) - 0.5) * step * 0.6),
    };
  };
  const STONES = ["#9a9e9e", "#a4a7a5", "#939899", "#a19c92", "#989d9e", "#aaa9a2"];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = corner(i, j);
      const b = corner(i + 1, j);
      const c2 = corner(i + 1, j + 1);
      const d = corner(i, j + 1);
      // Each stone sits a little inside its corners, so the mortar shows between.
      const cx = (a.x + b.x + c2.x + d.x) / 4;
      const cy = (a.y + b.y + c2.y + d.y) / 4;
      const k = 0.9;
      const at = (q: { x: number; y: number }) => [cx + (q.x - cx) * k, cy + (q.y - cy) * k] as const;
      const colour = STONES[Math.floor(hash(i + 7, j + 3) * STONES.length)]!;
      const split = hash(i, j + 11) > 0.55;
      const pen = (c: Parameters<Parameters<Paint["shape"]>[2]>[0], pts: (readonly [number, number])[]) => {
        c.moveTo(pts[0]![0], pts[0]![1]);
        for (const pt of pts.slice(1)) c.lineTo(pt[0], pt[1]);
        c.closePath();
      };
      const box = { x: Math.min(a.x, d.x), y: Math.min(a.y, b.y), w: step * 1.4, h: step * 1.4 };
      if (split) {
        // Two triangular stones instead of one, for the broken look.
        p.shape(box, shade(colour, 0.02), (c) => pen(c, [at(a), at(b), at(d)]));
        p.shape(box, shade(colour, -0.02), (c) => pen(c, [at(b), at(c2), at(d)]));
      } else p.shape(box, colour, (c) => pen(c, [at(a), at(b), at(c2), at(d)]));
    }
}

/** A round glass patio table with a little potted plant, four red chairs round it. */
export function terraceSet(p: Paint, x: number, y: number) {
  const chair = (dx: number, dy: number, facing: "up" | "down" | "left" | "right") => {
    p.contact(x + dx, y + dy + 17, 15, 5, 0.3);
    stamp(p, `terrace-chair-${facing}`, x + dx - 20, y + dy - 26, 40, 50, (q, ox, oy) =>
      shellChair(q, ox + 20, oy + 26, facing, "body", PATIO_CHAIR),
    );
  };
  // Back to front, so the table hides what stands behind it and the near chair hides the table.
  chair(0, -28, "down");
  chair(-34, 2, "right");
  chair(34, 2, "left");
  glassTable(p, x, y);
  chair(0, 32, "up");
}

/** A walkway of reddish timber deck boards laid across its length, with edge boards. */
export function deckWalk(p: Paint, x: number, y: number, w: number, h: number) {
  const along = h > w;
  p.box(x, y, w, h, "#7a3f22", 3, 2);
  const n = Math.floor((along ? h : w) / 9);
  for (let i = 0; i < n; i++) {
    const tone = ["#c06a3e", "#b55f36", "#c97446", "#ad5a33"][Math.floor(hash(i, x) * 4)]!;
    if (along) p.box(x + 3, y + 1 + i * 9, w - 6, 7.6, { h: [shade(tone, 0.06), tone, shade(tone, -0.08)] }, 1.2);
    else p.box(x + 1 + i * 9, y + 3, 7.6, h - 6, { v: [shade(tone, 0.06), tone, shade(tone, -0.08)] }, 1.2);
  }
}

/** The orange fire-hose cabinet on a white column, as on the terrace walkway. */
export function hoseCabinet(p: Paint, x: number, y: number) {
  const white = "#eceae4";
  const red = "#dd4f33";
  p.shadow(x, y, 40, 98, 16);
  p.contact(x + 20, y + 98, 22, 6, 0.3);
  p.box(x - 1, y + 91, 42, 7, celShade(white, 0.4), 1.4);
  p.box(x, y + 6, 40, 87, celShade(white, 0.24), 1.6);
  p.box(x, y + 6, 36, 87, white, 1.6);
  slab(p, x - 2, y, 44, 7, 3, shade(white, 0.03), 2);
  p.box(x + 5, y + 20, 27, 42, celShade(red, 0.32), 1.8);
  p.box(x + 5, y + 20, 25.6, 40.4, red, 1.8);
  // The reel behind its glass, a pull, the words.
  p.box(x + 8, y + 23, 20, 20, "#6b1f1a", 1.2);
  p.ellipse(x + 18, y + 33, 8, 8, "#f1ece0");
  p.stroke("#c9bfa8", 0.9, (c) => {
    for (const r of [6.4, 4.6]) {
      c.moveTo(x + 18 + r, y + 33);
      c.arc(x + 18, y + 33, r, 0, Math.PI * 2);
    }
  });
  p.ellipse(x + 18, y + 33, 2.6, 2.6, red);
  glint(p, x + 8, y + 23, 20, 20, 0.2);
  p.box(x + 7.6, y + 47, 21, 7, "#fbf8ef", 0.8);
  p.text?.("FIRE HOSE", x + 18, y + 50.8, 3.8, "#8f2326", { width: 19 });
  p.box(x + 14, y + 56, 8, 2, CHROME, 1);
}

// ---------------------------------------------------------------------------------------------
// Open-plan office
// ---------------------------------------------------------------------------------------------

/**
 * A run of light-wood bench desk through a row of desks anchored on `y` (each desk paints its own
 * things on it): the chairs sit behind the run, facing the room (v2.43).
 */
export const deskRun = (p: Paint, x0: number, x1: number, y: number) => benchRun(p, x0, x1, y - 58);

/** A small round blue office bin with paper in it. */
export const blueBin = (p: Paint, x: number, y: number) => bin(p, x, y + 12, 15, 18, "#3a9bd0", false);

/** The red and grey patterned carpet by the stairs: flat grey pile with a sparse grid of red dashes. */
export function patternCarpet(p: Paint, x: number, y: number, w: number, h: number) {
  const wool = "#7b808a";
  p.box(x - 0.6, y + 1.2, w + 2, h + 2, "rgba(36,22,60,0.22)", 3);
  p.box(x, y, w, h, celShade(wool, 0.3), 3);
  p.box(x + 3, y + 3, w - 6, h - 6, wool, 2);
  if (!p.rich) return;
  p.stroke("rgba(236,226,204,0.5)", 1.2, (c) => c.roundRect(x + 8, y + 8, w - 16, h - 16, 2));
  // A woven field: staggered bars, every other one red, inside the border.
  const bars = (colour: string, width: number, red: boolean) =>
    p.stroke(colour, width, (c) => {
      for (let gy = y + 20, j = 0; gy < y + h - 14; gy += 14, j++)
        for (let gx = x + 18 + (j % 2) * 16, i = 0; gx < x + w - 26; gx += 32, i++) {
          if (((i + j) % 4 === 0) !== red) continue;
          c.moveTo(gx, gy);
          c.lineTo(gx + 12, gy);
        }
    });
  bars("rgba(44,48,58,0.4)", 3.4, false);
  bars("#c94a45", 3.4, true);
  bars("rgba(255,255,255,0.2)", 0.9, true);
}
