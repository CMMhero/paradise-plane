import { drawParadiseMark, MARK_RED } from "./paradise-mark.ts";
import type { LobbyRoomDef } from "@plaza/contracts";
import { celShade } from "./cel";
import { boxInView, type ViewBox } from "./cull";
import { softOval } from "./light-cast";
import { canvasFont, FALLBACK_FONT } from "./lobby-font";
import { clamp01, lerp } from "./procedural";
import { bundleEnds, bundleSize } from "./prop-yard";
import { rgba, shade, type Box, type Paint } from "./room-art-kit";
import { putSprite, spriteScale, vehicleSprite } from "./vehicles-draw";

/**
 * The warehouse's 3 tonne bridge crane: a yellow girder across the hall, high over everyone, its
 * trolley carrying a bundle of pipe from one end to the other now and then. Where it is comes from
 * the clock alone, so everybody sees the same. It is drawn over people, so near anyone it turns
 * see-through; with reduced motion it stands still. Its parts are sprites, copied each frame.
 */

type Ctx = CanvasRenderingContext2D;
type Point = { x: number; y: number };

/** The girder: its top edge, height, and the hall's width it spans. It hangs clear of the stock terminal and the racks. */
export const GIRDER = { y: 217, h: 27, x0: 8, x1: 1592 } as const;
/** Where the trolley waits: over the forklift's lane, and over the free floor on the left. */
export const TROLLEY = { right: 1356, left: 222 } as const;
const RIDE_S = 58;
const WAIT_S = 92;
export const CRANE_CYCLE_S = (RIDE_S + WAIT_S) * 2;

const YELLOW = "#f0b51c";
const CELL = 44;
const HOOK_DROP = 40;
const LOAD = { w: 150, side: 2, r: 4.4 } as const;

export type CranePose = {
  /** The trolley's middle. */
  x: number;
  /** Its speed, units a second. */
  v: number;
  /** The load's swing behind it, radians. */
  swing: number;
};
/** One smooth ride of `RIDE_S`, 0..1 at `s`: away gently, steady, and gently to a stop. */
const ride = (s: number) => {
  const k = clamp01(s / RIDE_S);
  const a = 0.16;
  // Speeding up, steady and slowing down, the three joined without a jerk.
  if (k < a) return (k * k) / (2 * a * (1 - a));
  if (k > 1 - a) return 1 - ((1 - k) * (1 - k)) / (2 * a * (1 - a));
  return (k - a / 2) / (1 - a);
};
export function craneAt(now: number, still: boolean): CranePose {
  if (still) return { x: TROLLEY.right, v: 0, swing: 0 };
  const s = (((now / 1000) % CRANE_CYCLE_S) + CRANE_CYCLE_S) % CRANE_CYCLE_S;
  const out = s < CRANE_CYCLE_S / 2;
  const at = (t: number) => (out ? ride(t) : 1 - ride(t));
  const t = (out ? s : s - CRANE_CYCLE_S / 2) - WAIT_S;
  const x = lerp(TROLLEY.right, TROLLEY.left, at(t));
  const v = t <= 0 || t >= RIDE_S ? 0 : ((at(t + 0.05) - at(t - 0.05)) / 0.1) * (TROLLEY.left - TROLLEY.right);
  // It hangs back as the trolley pulls away, and rocks out once it has stopped.
  const since = t - RIDE_S;
  const rock = since > 0 && since < 14 ? Math.sin(since * 1.7) * 0.05 * Math.exp(-since / 4) * (out ? -1 : 1) : 0;
  return { x, v, swing: t > 0 && t < RIDE_S ? Math.sin(t * 1.7) * 0.012 + v * 0.0011 * Math.exp(-t / 9) : rock };
}

/** How solid the crane is at (`x`, `y`): a ghost right over someone, whole a few steps away. */
export function craneAlpha(x: number, y: number, people: readonly Point[]): number {
  let near = Infinity;
  for (const p of people) {
    // Figures stand up from their spot, so the middle of one is above it.
    const d = Math.hypot(p.x - x, (p.y - 18 - y) * 1.2);
    if (d < near) near = d;
  }
  const k = clamp01((near - 46) / 70);
  return 0.24 + 0.76 * k * k * (3 - 2 * k);
}

// ---------------------------------------------------------------------------------------------
// Parts, painted once per zoom
// ---------------------------------------------------------------------------------------------

/** One length of girder from its top left corner: a box beam, its flanges, a stiffener, the cable under it. */
function paintCell(p: Paint) {
  const { h } = GIRDER;
  p.rect(0, 0, CELL, h, celShade(YELLOW, 0.24));
  p.rect(0, 3, CELL, h - 10, YELLOW);
  p.rect(0, 0, CELL, 4, shade(YELLOW, 0.14));
  p.rect(0, 0, CELL, 1, "rgba(255,255,255,0.6)");
  p.rect(0, 4, CELL, 1, rgba(shade(YELLOW, -0.4), 0.45));
  p.rect(0, h - 4.4, CELL, 4.4, shade(YELLOW, -0.18));
  p.rect(0, h - 4.4, CELL, 0.9, rgba("#ffffff", 0.36));
  p.rect(CELL / 2, 5, 1, h - 10, rgba(shade(YELLOW, -0.4), 0.35));
  for (const y of [7, h - 8]) p.ellipse(CELL / 2 + 0.5, y, 1, 1, rgba(shade(YELLOW, -0.45), 0.6));
}
/** The end carriage on its rail, middle at the origin. */
function paintCarriage(p: Paint) {
  p.box(-9, -24, 18, 48, "rgba(20,16,34,0.2)", 3);
  p.box(-9, -26, 18, 48, celShade(YELLOW, 0.3), 3);
  p.box(-9, -26, 14, 47, YELLOW, 3);
  for (const y of [-19, 14]) {
    p.box(-6, y - 5, 12, 10, "#3a414b", 2);
    p.box(-6, y - 5, 12, 3, "#5c6671", 2);
  }
  p.box(-4, -7, 8, 9, "#d5323a", 1.4);
}
/** The trolley and hoist under the girder's middle: origin on its top edge. */
function paintTrolley(p: Paint) {
  const { h } = GIRDER;
  p.box(-24, -5, 48, 9, celShade("#4b5560", 0.3), 2);
  p.box(-24, -5, 48, 5.6, "#5c6772", 2);
  for (const x of [-17, 17]) p.ellipse(x, -4.6, 4, 4, "#2b3038");
  p.box(-19, 4, 38, h + 5, celShade("#d5323a", 0.3), 3);
  p.box(-19, 4, 32, h + 2, "#d5323a", 3);
  p.box(-19, 4, 32, 2.4, "#ee7a70", [3, 3, 0, 0]);
  // The drum and its rope.
  p.box(-13, h - 7, 26, 10, "#2b3038", 2);
  p.stroke("#aab3bb", 1, (c) => {
    for (let x = -10; x <= 10; x += 3) {
      c.moveTo(x, h - 6);
      c.lineTo(x + 1.4, h + 2);
    }
  });
}
/** The hook block, origin at its top, and the pipe slung under it. */
function paintLoad(p: Paint) {
  p.box(-7, 0, 14, 11, celShade(YELLOW, 0.3), 2.4);
  p.box(-7, 0, 11, 8.6, YELLOW, 2.4);
  p.ellipse(0, 4.6, 2.4, 2.4, "#3a414b");
  p.stroke("#3a414b", 3, (c) => {
    c.moveTo(0, 11);
    c.lineTo(0, 13);
    c.arc(0, 16, 3, -Math.PI / 2, Math.PI * 0.8);
  });
  const { w, side, r } = LOAD;
  const { w: bw, h } = bundleSize(side, r);
  const top = 34;
  // Two slings from the hook, round the bundle.
  p.stroke("#d9a03a", 1.8, (c) => {
    for (const s of [-1, 1]) {
      c.moveTo(0, 18);
      c.lineTo(s * w * 0.3, top + 1);
    }
  });
  const rows = side * 2 - 1;
  for (let i = 0; i < rows; i++) {
    const y = top + (i * h) / rows;
    p.rect(-w / 2, y, w, h / rows + 0.4, "#25292f");
    p.rect(-w / 2, y, w, (h / rows) * 0.62, i === 0 ? "#4a515a" : "#383e46");
    p.rect(-w / 2, y + 1, w, 1, "rgba(214,224,236,0.34)");
  }
  // Its near end turned a little to us: the caps, on the dark of the bundle.
  const cx = w / 2 + bw * 0.12;
  p.box(w / 2 - 6, top + 0.6, bw * 0.62, h - 0.4, "#25292f", 3);
  for (const [x, y] of bundleEnds(cx, top + h + 0.6, side, r)) {
    p.ellipse(x, y, r * 0.8, r, "#1b1e24");
    p.ellipse(x, y, r * 0.66, r * 0.86, "#1a6fba");
    p.ellipse(x - 0.4, y - 0.4, r * 0.5, r * 0.68, "#2b93e6");
  }
  for (let i = 0; i < rows; i++) p.box(-w / 2 - 3, top + (i * h) / rows, 5, h / rows - 0.4, "#1f86dc", 1.6);
  for (const s of [-1, 1]) p.box(s * w * 0.3 - 1.6, top - 1, 3.2, h + 2.6, "#d9a03a", 1);
  p.box(-30, top + 4, 7, 9, "#fbf8ef", 0.8);
  p.rect(-28.6, top + 7, 4, 0.9, "#7a828b");
  p.rect(-28.6, top + 9.4, 4, 0.9, "#7a828b");
}

const PARTS = {
  cell: { box: { x: 0, y: 0, w: CELL, h: GIRDER.h }, paint: paintCell },
  carriage: { box: { x: -11, y: -28, w: 22, h: 54 }, paint: paintCarriage },
  trolley: { box: { x: -26, y: -10, w: 52, h: GIRDER.h + 22 }, paint: paintTrolley },
  load: { box: { x: -80, y: -1, w: 176, h: 66 }, paint: paintLoad },
} satisfies Record<string, { box: Box; paint: (p: Paint) => void }>;
const part = (name: keyof typeof PARTS, scale: number) =>
  vehicleSprite(`crane-${name}`, PARTS[name].box, scale, 1, PARTS[name].paint);

/** What is written on the girder: "3 t" in its middle, the company at a third. Once per zoom, like the rest. */
const WORDS = { x: -84, y: 0, w: 168, h: GIRDER.h } as const;
const words = (key: string, scale: number, write: (ctx: Ctx) => void) =>
  vehicleSprite(`crane-${key}`, WORDS, scale, 1, () => {}, write);
const inked =
  (text: string, px: number, dx = 0) =>
  (ctx: Ctx) => {
    ctx.font = canvasFont(FALLBACK_FONT, px, 700);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#23272e";
    ctx.fillText(text, dx, GIRDER.h / 2 + 0.4);
  };
const SIGNS = [
  { x: 800, key: "rating", write: inked("3 t", 17) },
  {
    x: 520,
    key: "name",
    write: (ctx: Ctx) => {
      inked("PARADISE PERKASA", 10.5, 10)(ctx);
      drawParadiseMark(ctx, -62, GIRDER.h / 2, 13, MARK_RED);
    },
  },
] as const;

// ---------------------------------------------------------------------------------------------
// Each frame
// ---------------------------------------------------------------------------------------------

/** The load's shade on the floor, under people. The girder's own is in the room's layer. */
export function drawCraneShadow(ctx: Ctx, room: LobbyRoomDef, now: number, still: boolean, seen: ViewBox) {
  if (room.id !== "warehouse") return;
  const { x } = craneAt(now, still);
  const y = GIRDER.y + 122;
  if (boxInView(seen, { x: x - 100, y: y - 20, w: 200, h: 40 })) softOval(ctx, x + 6, y, LOAD.w * 0.56, 12, 0.2);
}

export function drawCrane(
  ctx: Ctx,
  room: LobbyRoomDef,
  people: readonly Point[],
  now: number,
  still: boolean,
  seen: ViewBox,
) {
  if (room.id !== "warehouse") return;
  const { y, h, x0, x1 } = GIRDER;
  if (!boxInView(seen, { x: x0, y: y - 30, w: x1 - x0, h: h + HOOK_DROP + 90 })) return;
  const scale = spriteScale(ctx);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  const mid = y + h / 2;
  const cell = part("cell", scale);
  const first = Math.max(0, Math.floor((seen.x0 - x0) / CELL));
  const last = Math.min(Math.ceil((x1 - x0) / CELL), Math.ceil((seen.x1 - x0) / CELL));
  if (cell)
    for (let i = first; i < last; i++) {
      const cx = x0 + i * CELL;
      // Whole where nobody is near; in narrow slices where it fades, so the fade has no visible steps.
      const near = craneAlpha(cx + CELL / 2, mid, people) < 1;
      const n = near ? 8 : 1;
      const w = CELL / n;
      for (let q = 0; q < n; q++) {
        const px = cx + q * w;
        ctx.globalAlpha = near ? craneAlpha(px + w / 2, mid, people) : 1;
        ctx.drawImage(cell.image, (cell.image.width / n) * q, 0, cell.image.width / n, cell.image.height, px, y, w, h);
      }
    }
  const put = (name: keyof typeof PARTS, x: number, py: number, alpha: number) => {
    ctx.globalAlpha = alpha;
    ctx.translate(x, py);
    putSprite(ctx, part(name, scale));
    ctx.translate(-x, -py);
  };
  for (const sign of SIGNS) {
    if (!boxInView(seen, { x: sign.x + WORDS.x, y, w: WORDS.w, h })) continue;
    ctx.globalAlpha = craneAlpha(sign.x, mid, people);
    ctx.translate(sign.x, y);
    putSprite(ctx, words(sign.key, scale, sign.write));
    ctx.translate(-sign.x, -y);
  }
  for (const x of [x0, x1]) put("carriage", x, mid, craneAlpha(x, mid, people));
  const { x, swing } = craneAt(now, still);
  if (boxInView(seen, { x: x - 110, y: y - 10, w: 220, h: 150 })) {
    const drop = y + h + 5;
    const alpha = Math.min(
      craneAlpha(x - 45, drop + 62, people),
      craneAlpha(x + 45, drop + 62, people),
      craneAlpha(x, mid, people),
    );
    // Rope and load swing together from the drum.
    ctx.translate(x, drop);
    ctx.rotate(swing);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = "#2f353d";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const dx of [-3, 3]) {
      ctx.moveTo(dx, 0);
      ctx.lineTo(dx, HOOK_DROP - 12);
    }
    ctx.stroke();
    ctx.translate(0, HOOK_DROP - 12);
    putSprite(ctx, part("load", scale));
    ctx.translate(0, 12 - HOOK_DROP);
    ctx.rotate(-swing);
    ctx.translate(-x, -drop);
    put("trolley", x, y, craneAlpha(x, mid, people));
  }
  ctx.restore();
}
