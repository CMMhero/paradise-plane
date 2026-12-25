import { softDot } from "./light-cast";
import {
  apart,
  boundsOf,
  FAINT,
  hull,
  patchOf,
  shadowParts,
  type Cast,
  type Caster,
  type Lamp,
  type Pane,
  type Sun,
} from "./light";
import type { ShadowHook } from "./room-art-kit";

/**
 * Still light, painted once: the shadows of the furniture (into the room layer, as each piece is
 * painted, so they lie on the rug under it and not on the sofa in front), the sun through the
 * windows and the pools round lamps in a dark room (two small see-through layers, light-frame.ts).
 */

type Ctx = CanvasRenderingContext2D;
type Box = { x: number; y: number; w: number; h: number };
const INK = "36,22,60";

function trace(ctx: Ctx, points: readonly number[]) {
  ctx.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
  ctx.closePath();
}

/** A convex outline grown by `d` all round (or shrunk, d < 0, towards its middle). */
export function grown(points: readonly number[], d: number): number[] {
  if (d >= 0) {
    const out: number[] = [];
    for (let i = 0; i < points.length; i += 2)
      for (let a = 0; a < 8; a++)
        out.push(points[i]! + Math.cos((a * Math.PI) / 4) * d, points[i + 1]! + Math.sin((a * Math.PI) / 4) * d);
    return hull(out);
  }
  let cx = 0;
  let cy = 0;
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < points.length; i += 2) {
    x0 = Math.min(x0, points[i]!);
    x1 = Math.max(x1, points[i]!);
    y0 = Math.min(y0, points[i + 1]!);
    y1 = Math.max(y1, points[i + 1]!);
  }
  cx = (x0 + x1) / 2;
  cy = (y0 + y1) / 2;
  const kx = Math.max(0, 1 + (d * 2) / Math.max(1, x1 - x0));
  const ky = Math.max(0, 1 + (d * 2) / Math.max(1, y1 - y0));
  return points.map((v, i) => (i % 2 ? cy + (v - cy) * ky : cx + (v - cx) * kx));
}

/** Fills convex outlines, as one shape, in `rgb` with a soft edge `soft` units wide: a few faint steps, no blur. `a` is its full strength. */
export function softFill(ctx: Ctx, shapes: readonly (readonly number[])[], rgb: string, a: number, soft: number) {
  const steps = 6;
  // Each step adds the same share, so the middle ends at exactly `a`.
  ctx.fillStyle = `rgba(${rgb},${1 - (1 - a) ** (1 / steps)})`;
  for (let i = 0; i < steps; i++) {
    ctx.beginPath();
    // Every outline runs the same way round, so where two overlap the path is filled once.
    const by = soft * (0.5 - i / (steps - 1));
    // (`grown` outwards is a hull already.)
    for (const points of shapes) trace(ctx, by >= 0 ? grown(points, by) : hull(grown(points, by)));
    ctx.fill();
  }
}

export type StillLight = {
  /** Where a shadow falls at a spot, per unit of height. */
  at: (x: number, y: number, out: Cast) => Cast;
  /** Above this line is wall: nothing standing has its foot there. */
  wall: number;
  /** The floor's box, which shadows keep to. */
  floor: Box;
  /** How dark a full shadow is, and how soft its edge. */
  shade: number;
  soft: number;
};

/** Everywhere `caster`'s shadow can fall, its soft edge included; null where there is too little light for one. */
export function castBox(light: StillLight, c: Caster): Box | null {
  const v = light.at(c.base.x + c.base.w / 2, c.base.y + c.base.h / 2, { x: 0, y: 0, strength: 0 });
  if (v.strength <= FAINT) return null;
  const by = 24;
  const dx = v.x * c.height;
  const dy = v.y * c.height;
  return {
    x: Math.min(c.box.x, c.base.x) + Math.min(0, dx) - by,
    y: Math.min(c.box.y, c.base.y) + Math.min(0, dy) - by,
    w: Math.max(c.box.w, c.base.w) + Math.abs(dx) + by * 2,
    h: Math.max(c.box.h, c.base.h) + Math.abs(dy) + by * 2,
  };
}

/** Paints the furniture's shadows into the room layer. `item` runs a painter whose shadow is already cast from its footprint. */
export function stillShadows(
  ctx: Ctx,
  light: StillLight,
): ShadowHook & { cast(c: Caster): void; item(body: () => void): void } {
  const v: Cast = { x: 0, y: 0, strength: 0 };
  let inItem = false;
  const cast = (c: Caster) => {
    light.at(c.base.x + c.base.w / 2, c.base.y + c.base.h / 2, v);
    if (v.strength <= FAINT) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(light.floor.x, light.floor.y, light.floor.w, light.floor.h);
    ctx.clip();
    // The further a shadow is thrown, the softer its edge.
    const soft = light.soft + Math.min(7, Math.hypot(v.x, v.y) * c.height * 0.16);
    softFill(ctx, shadowParts(c, v), INK, light.shade * v.strength, soft);
    ctx.restore();
  };
  return {
    cast,
    item: (body) => {
      inItem = true;
      try {
        body();
      } finally {
        inItem = false;
      }
    },
    box: (box, lift, round) => {
      // Barely off the floor (a mat, a rug, decking): an edge, not a shadow.
      if (inItem || lift < FLAT || box.y + box.h <= light.wall + 3) return false;
      const caster = decorCaster(box, lift, round, light.wall === -Infinity);
      cast(caster);
      return true;
    },
    contact: (cx, cy, rx, ry, alpha) => {
      // A pot, a lamp's foot: thin things with no box of their own still throw a shadow. A faint
      // contact is something flat, like a stepping stone.
      if (inItem || rx > 21 || alpha < 0.25 || cy <= light.wall + 3) return;
      cast({ box: { x: cx - rx, y: cy - ry, w: rx * 2, h: ry * 2 }, ...footCaster(cx, cy, rx, ry) });
    },
    crown: (cx, footY, height, rx, ry) => {
      light.at(cx, footY, v);
      if (v.strength <= FAINT) return;
      // Held up over the floor: it lies where its own height throws it, joined to the foot by the trunk.
      // A crown is deep, so its shadow runs from its lowest boughs to its top.
      const x = cx + v.x * height * 0.6;
      const y = footY + v.y * height * 0.6;
      const oval: number[] = [];
      for (const [k, r] of [
        [0.4, 0.8],
        [0.75, 1],
        [1.15, 0.7],
      ] as const)
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          oval.push(cx + v.x * height * k + Math.cos(a) * rx * r, footY + v.y * height * k + Math.sin(a) * ry * r);
        }
      const trunk = rx * 0.12;
      softFill(
        ctx,
        [hull([cx - trunk, footY, cx + trunk, footY, x - trunk, y, x + trunk, y])],
        INK,
        light.shade * v.strength * 0.8,
        3,
      );
      softFill(ctx, [hull(oval)], INK, light.shade * v.strength, light.soft * 2.4);
    },
  };
}

/** What a painter's own `lift` says about height: it was drawn in quarter units. */
const LIFT_H = 4.5;
/** Painted with less lift than this, a thing is flat on the floor. */
export const FLAT = 3;

/** The garden's own tables (glass, picnic) stand on legs in the open; indoors a wide box is a counter or a cabinet. */
export function decorCaster(box: Box, lift: number, round: boolean, outdoor: boolean): Caster {
  const height = lift * LIFT_H;
  const depth = Math.min(box.h, Math.max(6, box.h - height));
  return {
    box,
    base: { x: box.x, y: box.y + box.h - depth, w: box.w, h: depth },
    height,
    round,
    form: outdoor && !round && box.w > 30 && box.h > 30 ? "table" : "solid",
  };
}
const footCaster = (cx: number, cy: number, rx: number, ry: number) => ({
  base: { x: cx - rx * 0.7, y: cy - ry * 0.7, w: rx * 1.4, h: ry * 1.4 },
  height: Math.max(8, rx * 1.7),
  round: true,
});

const rgbOf = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
};

/** How strong the sun lies on the floor, and the beam it falls through, at full sun. */
const PATCH = 0.5;
const BEAM = 0.1;

/**
 * The sun through the windows, onto a see-through canvas whose context is scaled to room units:
 * each pane's patch on the floor, cut by the shadows of what stands in it, climbing onto the tops
 * of tables; then the faint beam in the air between glass and floor.
 */
export function paintSunlight(
  ctx: Ctx,
  panes: readonly Pane[],
  casters: readonly Caster[],
  floor: number,
  sun: Sun,
  gloss: boolean,
) {
  const rgb = rgbOf(sun.colour);
  const patches = panes.map((pane) => patchOf(pane, floor, sun));
  const soft = 5;
  if (gloss)
    // A window mirrored in a polished floor: a pale streak below the wall, straight down whatever the sun does.
    for (let i = 0; i + 1 < panes.length; i += 2) {
      const x0 = panes[i]!.x0 + 8;
      const x1 = panes[i + 1]!.x1 - 8;
      softFill(ctx, [[x0, floor + 4, x1, floor + 4, x1 - 3, floor + 58, x0 + 3, floor + 58]], "255,255,255", 0.16, 10);
    }
  const paint = (dx: number, dy: number) => {
    for (const patch of patches) softFill(ctx, [patch.map((v, i) => v + (i % 2 ? dy : dx))], rgb, PATCH, soft);
  };
  paint(0, 0);
  const far = Math.max(...patches.map((p) => p[5]!)) + 10;
  const near = casters.filter((c) => c.box.w >= 14 && c.height >= 5 && c.box.y < far);
  ctx.globalCompositeOperation = "destination-out";
  for (const c of near) softFill(ctx, shadowParts(c, sun), "0,0,0", 0.96, 4);
  ctx.fillStyle = "#000";
  for (const { box } of near) {
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, box.h, 4);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";
  for (const { box, height } of near) {
    const top = box.h - height;
    if (top < 6) continue;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, top, 4);
    ctx.clip();
    paint(-sun.x * height, -sun.y * height - height);
    ctx.restore();
  }
  for (const [i, pane] of panes.entries()) {
    const glass = [
      pane.x0,
      floor - pane.hi,
      pane.x1,
      floor - pane.hi,
      pane.x0,
      floor - pane.lo,
      pane.x1,
      floor - pane.lo,
    ];
    softFill(ctx, [hull([...glass, ...patches[i]!])], rgb, BEAM, 7);
  }
}

/** The night tint of a room with its lights off. */
export const NIGHT = "8,12,32";

/** How far a lamp's pool reaches in the dark, as shares of its `r`: wide, and flattened by the floor. */
const POOL = 2.1;
const POOL_FLAT = 0.68;
/** The parts of the floor `paintNight` paints anything but the flat tint on. */
export function litBoxes(lamps: readonly Lamp[], patches: readonly (readonly number[])[]): Box[] {
  return apart([
    ...lamps
      .filter((lamp) => !lamp.ceiling)
      .map((lamp) => {
        const w = lamp.r * POOL;
        const h = w * POOL_FLAT;
        return { x: lamp.x - w, y: lamp.y - h, w: w * 2, h: h * 2 };
      }),
    ...patches.map((patch) => boundsOf(patch, 10)),
  ]);
}

/**
 * A room with its lights off, onto a see-through canvas scaled to room units: the night tint, worn
 * thin round every lamp and lit screen and in the sun's patches, with a little of the lamp's colour.
 */
export function paintNight(
  ctx: Ctx,
  size: { width: number; height: number },
  dark: number,
  lamps: readonly Lamp[],
  sun: { panes: readonly Pane[]; floor: number; sun: Sun; level: number } | null,
) {
  ctx.fillStyle = `rgba(${NIGHT},${dark})`;
  ctx.fillRect(0, 0, size.width, size.height);
  ctx.globalCompositeOperation = "destination-out";
  if (sun && sun.level > FAINT)
    for (const pane of sun.panes) softFill(ctx, [patchOf(pane, sun.floor, sun.sun)], "0,0,0", 0.75 * sun.level, 14);
  const dot = softDot();
  const pool = (lamp: Lamp, grow: number, a: number) => {
    const r = lamp.r * grow;
    ctx.globalAlpha = Math.min(0.85, a);
    if (dot) ctx.drawImage(dot, lamp.x - r, lamp.y - r * POOL_FLAT, r * 2, r * 2 * POOL_FLAT);
  };
  for (const lamp of lamps) {
    if (lamp.ceiling) continue;
    pool(lamp, POOL, 0.2 + lamp.power * 0.5);
    pool(lamp, 1.1, 0.2 + lamp.power * 0.6);
  }
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  for (const lamp of lamps) {
    if (lamp.ceiling) continue;
    const r = lamp.r * 1.9;
    const rgb = rgbOf(lamp.colour);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, `rgba(${rgb},${0.1 + lamp.power * 0.3})`);
    g.addColorStop(0.45, `rgba(${rgb},${0.04 + lamp.power * 0.12})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.save();
    ctx.translate(lamp.x, lamp.y);
    ctx.scale(1, POOL_FLAT);
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }
}
