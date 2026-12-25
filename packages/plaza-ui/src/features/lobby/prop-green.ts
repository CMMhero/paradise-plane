import { celShade } from "./cel";
import { onCanvasReset } from "./canvas-reset";
import { drawSoft } from "./prop-sway";
import { sharpScale } from "./sharp-scale";
import { BUNCH, FLOWER_GAP } from "./flower-row";
import { EDGE, SEAM, slab, under } from "./prop-kit";
import { hash, mix, rgba, richPaint, shade, stamp, type Box, type Paint, type PathPen } from "./room-art-kit";

/**
 * Everything that grows, and the pond. Foliage comes in two layers: the still one (pot, trunk and the
 * darker leaves at the back) is painted with the room, and the front leaves are sprites that
 * `drawFoliage` leans from their root every frame, so a plant sways as one body instead of having a
 * few loose leaves waving over it. Both layers come from the same painters, so they always match.
 *
 * A painter marks where it stood (`Paint.mark`), and `drawFoliage` reads those marks: move a plant in
 * a room's decor and its leaves move with it.
 */

const TAU = Math.PI * 2;
/** Leaf greens from the shade to the light. */
const GREEN = ["#25623f", "#2f7a4b", "#3f9159", "#55a967", "#74bf74"] as const;

// ---------------------------------------------------------------------------------------------
// Leaves
// ---------------------------------------------------------------------------------------------

type Leaf = { x: number; y: number; angle: number; len: number; width: number; colour: string };
/** A point `along` a leaf (0 stem .. 1 tip) and `out` to its side, with the leaf bent by `bend`. */
const leafPoint = (l: Leaf, along: number, out: number, bend: number) => {
  const a = l.angle + bend * along;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return [l.x + cos * l.len * along - sin * out, l.y + sin * l.len * along + cos * out] as const;
};
const leafBox = (l: Leaf): Box => {
  const r = l.len + l.width;
  return { x: l.x - r, y: l.y - r, w: r * 2, h: r * 2 };
};

/** A simple pointed leaf: the lit half, the shaded half and the rib between. */
function bladeLeaf(p: Paint, l: Leaf, bend = 0) {
  const half = (side: number) => (c: PathPen) => {
    const [tx, ty] = leafPoint(l, 1, 0, bend);
    const [ax, ay] = leafPoint(l, 0.34, side * l.width * 0.72, bend);
    const [bx, by] = leafPoint(l, 0.74, side * l.width * 0.56, bend);
    const [mx, my] = leafPoint(l, 0.5, 0, bend);
    c.moveTo(l.x, l.y);
    c.bezierCurveTo(ax, ay, bx, by, tx, ty);
    c.quadraticCurveTo(mx, my, l.x, l.y);
    c.closePath();
  };
  // The side turned down and right is in the shade.
  const down = Math.cos(l.angle) * 0.8 - Math.sin(l.angle) * 0.6 > 0 ? 1 : -1;
  const box = leafBox(l);
  p.shape(box, l.colour, half(-down));
  p.shape(box, celShade(l.colour, 0.24), half(down));
}

/** A split leaf, broad and notched like a monstera's. */
function splitLeaf(p: Paint, l: Leaf, bend = 0) {
  const LOBES = [
    [0.16, 0.86],
    [0.42, 1],
    [0.66, 0.78],
    [0.86, 0.44],
  ] as const;
  const half = (side: number) => (c: PathPen) => {
    c.moveTo(l.x, l.y);
    const [hx, hy] = leafPoint(l, -0.12, side * l.width * 0.34, bend);
    let first = true;
    for (const [along, out] of LOBES) {
      const [ox, oy] = leafPoint(l, along, side * l.width * 0.5 * out, bend);
      const [nx, ny] = leafPoint(l, along + 0.09, side * l.width * 0.5 * out * 0.5, bend);
      if (first) c.quadraticCurveTo(hx, hy, ox, oy);
      else c.lineTo(ox, oy);
      c.lineTo(nx, ny);
      first = false;
    }
    const [tx, ty] = leafPoint(l, 1, 0, bend);
    const [mx, my] = leafPoint(l, 0.5, 0, bend);
    c.lineTo(tx, ty);
    c.quadraticCurveTo(mx, my, l.x, l.y);
    c.closePath();
  };
  const down = Math.cos(l.angle) * 0.8 - Math.sin(l.angle) * 0.6 > 0 ? 1 : -1;
  const box = leafBox(l);
  p.shape(box, l.colour, half(-down));
  p.shape(box, celShade(l.colour, 0.22), half(down));
  const [tx, ty] = leafPoint(l, 0.9, 0, bend);
  const [mx, my] = leafPoint(l, 0.5, 0, bend);
  p.stroke(shade(l.colour, 0.16), 0.7, (c) => {
    c.moveTo(l.x, l.y);
    c.quadraticCurveTo(mx, my, tx, ty);
  });
}

/** A leaf stalk. */
function stalk(p: Paint, x0: number, y0: number, x1: number, y1: number, width = 1.2) {
  p.stroke("#4b7d45", width, (c) => {
    c.moveTo(x0, y0);
    c.quadraticCurveTo(x0 + (x1 - x0) * 0.2, y0 + (y1 - y0) * 0.7, x1, y1);
  });
}

/** One arching palm frond: the rib and its paired leaflets in one path. */
function frond(p: Paint, x: number, y: number, dx: number, rise: number, colour: string, droop: number) {
  const at = (t: number) => {
    const u = 1 - t;
    return [x + 2 * u * t * dx * 0.42 + t * t * dx, y - 2 * u * t * rise * 1.18 - t * t * (rise - droop)] as const;
  };
  const size = Math.hypot(dx, rise) * 0.33;
  const box = { x: x - Math.abs(dx) - 14, y: y - rise - 14, w: Math.abs(dx) * 2 + 28, h: rise + 40 };
  for (const [side, tone] of [
    [-1, colour],
    [1, celShade(colour, 0.24)],
  ] as const)
    p.shape(box, tone, (c) => {
      for (let i = 0; i < 11; i++) {
        const t = 0.2 + (i / 10) * 0.8;
        const [rx, ry] = at(t);
        const [qx, qy] = at(Math.min(1, t + 0.05));
        const a = Math.atan2(qy - ry, qx - rx) + side * (1.05 - t * 0.5);
        const len = size * Math.sin(Math.PI * (0.18 + t * 0.74));
        const nx = Math.cos(a) * len;
        const ny = Math.sin(a) * len + len * 0.22;
        c.moveTo(rx - 0.8, ry);
        c.quadraticCurveTo(rx + nx * 0.5 - ny * 0.13, ry + ny * 0.5 + nx * 0.13, rx + nx, ry + ny);
        c.quadraticCurveTo(rx + nx * 0.5 + ny * 0.1, ry + ny * 0.5 - nx * 0.1, rx + 0.8, ry);
        c.closePath();
      }
    });
  p.stroke(shade(colour, 0.12), 1, (c) => {
    c.moveTo(x, y);
    const [mx, my] = at(0.5);
    const [tx, ty] = at(1);
    c.quadraticCurveTo(mx * 2 - (x + tx) / 2, my * 2 - (y + ty) / 2, tx, ty);
  });
}

// ---------------------------------------------------------------------------------------------
// Potted plants
// ---------------------------------------------------------------------------------------------

const POTS = [
  { body: "#c87b49", band: "#dc9360" },
  { body: "#ece7dc", band: "#ffffff" },
  { body: "#b98b56", band: "#d0a56e", woven: true },
  { body: "#5c636c", band: "#747c86" },
] as const;

/** A pot standing at `y + height`, its rim at `y`, soil inside. */
export function pot(p: Paint, x: number, y: number, half: number, height: number, style: number) {
  const { body, band, ...rest } = POTS[style % POTS.length]!;
  p.contact(x, y + height, half * 1.6, 5, 0.32);
  const sides = (right: number) => (c: PathPen) => {
    c.moveTo(x - half, y + 1);
    c.lineTo(x + half * right, y + 1);
    c.lineTo(x + half * 0.74 * right, y + height - 1);
    c.quadraticCurveTo(x + half * 0.3 * (right - 1), y + height + 2.4, x - half * 0.74, y + height - 1);
    c.closePath();
  };
  const box = { x: x - half, y, w: half * 2, h: height + 2 };
  p.shape(box, under(body, 0.24), sides(1));
  p.shape(box, body, sides(0.42));
  if ("woven" in rest)
    p.stroke(rgba(shade(body, -0.2), 0.6), 0.8, (c) => {
      for (let r = 1; r < 5; r++) {
        const ry = y + 3 + (r * (height - 4)) / 5;
        c.moveTo(x - half * (1 - 0.05 * r) + 1, ry);
        c.quadraticCurveTo(x, ry + 2, x + half * (1 - 0.05 * r) - 1, ry);
      }
    });
  // The rolled rim, its opening and the soil.
  p.box(x - half - 1.4, y - 1, half * 2 + 2.8, 5, under(band), 2.4);
  p.box(x - half - 1.4, y - 1.6, half * 2 + 2, 4.6, band, 2.3);
  p.ellipse(x, y + 0.2, half - 0.6, 2.2, celShade(body, 0.55));
  p.ellipse(x, y + 0.6, half - 1.8, 1.5, "#4a3022");
}

type Layer = "back" | "front";
type Species = "monstera" | "rubber" | "snake" | "bush" | "palm" | "fig";
const SMALL: readonly Species[] = ["monstera", "rubber", "bush", "snake"];
const BIG: readonly Species[] = ["palm", "fig", "monstera"];

/** Which plant stands at a spot: the same one every paint, and neighbours differ. */
const seedAt = (x: number, y: number) => Math.floor(hash(Math.round(x), Math.round(y)) * 997);

/** One layer of a plant's leaves, rooted at (`x`, `y`) in the soil. */
function leavesOf(p: Paint, species: Species, x: number, y: number, size: number, seed: number, layer: Layer) {
  const front = layer === "front";
  const tone = (i: number) => (front ? GREEN[2 + (i % 3)]! : GREEN[i % 2]!);
  switch (species) {
    case "monstera": {
      const n = front ? 5 : 6;
      for (let i = 0; i < n; i++) {
        const spread = (i / (n - 1) - 0.5) * (front ? 2 : 2.7);
        const reach = size * (front ? 0.42 + hash(i, seed) * 0.16 : 0.62 + hash(seed, i) * 0.22);
        const ex = x + Math.sin(spread) * reach;
        const ey = y - Math.cos(spread) * reach * 0.95 - size * (front ? 0.06 : 0.1);
        stalk(p, x + spread * 2, y, ex, ey);
        const len = size * (0.4 + hash(i, seed + 2) * 0.1);
        splitLeaf(
          p,
          { x: ex, y: ey, angle: -Math.PI / 2 + spread * 1.15, len, width: len * 0.86, colour: tone(i + seed) },
          0.25 * Math.sign(spread || 1),
        );
      }
      return;
    }
    case "rubber": {
      const n = front ? 5 : 5;
      stalk(p, x, y, x + 1, y - size * 0.86, 2);
      for (let i = n - 1; i >= 0; i--) {
        const side = (i + (front ? 0 : 1)) % 2 ? 1 : -1;
        const h = size * (0.12 + (i / n) * 0.74);
        const len = size * (0.5 - i * 0.045);
        const colour = tone(i + (front ? 0 : 1));
        bladeLeaf(
          p,
          {
            x: x + side * 0.6,
            y: y - h,
            angle: -Math.PI / 2 + side * (1.12 - i * 0.12),
            len,
            width: len * 0.62,
            colour,
          },
          side * 0.3,
        );
      }
      if (front)
        bladeLeaf(p, {
          x: x + 1,
          y: y - size * 0.8,
          angle: -Math.PI / 2 + 0.12,
          len: size * 0.32,
          width: 5,
          colour: GREEN[4],
        });
      return;
    }
    case "snake": {
      const n = front ? 5 : 6;
      for (let i = 0; i < n; i++) {
        const bx = x + (i / (n - 1) - 0.5) * size * (front ? 0.34 : 0.46);
        const h = size * (front ? 0.66 + hash(i, seed) * 0.26 : 0.94 + hash(seed, i) * 0.26);
        snakeBlade(
          p,
          bx,
          y + (front ? 1 : 0),
          h,
          (bx - x) * 0.5 + (hash(seed + i, 3) - 0.5) * 3,
          front ? "#4a9558" : "#2f7046",
          size * 0.085,
        );
      }
      return;
    }
    case "bush": {
      // A full round head of leaves over the pot: a dark ring behind, lit leaves from the rim up.
      const n = front ? 17 : 12;
      const r = size * 0.42;
      const cy = y - size * 0.36;
      for (let i = 0; i < n; i++) {
        const a = front ? hash(i, seed + 4) * TAU : -Math.PI * 1.2 + (i / (n - 1)) * Math.PI * 1.4;
        const d = r * (front ? Math.sqrt((n - i) / n) * 0.72 : 0.9);
        const ex = x + Math.cos(a) * d;
        const ey = cy + Math.sin(a) * d * 0.82;
        const len = size * (0.27 + hash(i + 3, seed) * 0.07);
        const angle = Math.atan2(ey - cy - size * 0.1, ex - x);
        const from = { x: ex - Math.cos(angle) * len * 0.5, y: ey - Math.sin(angle) * len * 0.5 };
        bladeLeaf(p, { ...from, angle, len, width: len * 1.05, colour: tone(i * 2 + seed) });
      }
      // Two trailing stems over the rim.
      if (front)
        for (const side of [-1, 1])
          for (let i = 0; i < 3; i++)
            bladeLeaf(p, {
              x: x + side * (size * 0.24 + i * 0.8),
              y: y - 1 + i * 4,
              angle: Math.PI / 2 - side * 0.6,
              len: 6.6,
              width: 6,
              colour: tone(i + 1),
            });
      return;
    }
    case "palm": {
      const spans = front ? [-0.62, 0.7, -0.24, 0.3, 0.02] : [-0.95, 0.98, -0.5, 0.52, 0.14];
      spans.forEach((s, i) =>
        frond(
          p,
          x + s * 3,
          y,
          s * size * 0.86,
          size * (front ? 0.78 : 0.98) * (1.08 - Math.abs(s) * 0.36),
          front ? GREEN[2 + (i % 2)]! : GREEN[i % 2]!,
          size * Math.abs(s) * 0.42,
        ),
      );
      return;
    }
    case "fig": {
      if (!front) {
        p.stroke("#7a5a3c", 3, (c) => {
          c.moveTo(x, y + 1);
          c.quadraticCurveTo(x - 2, y - size * 0.3, x + 1, y - size * 0.62);
          c.moveTo(x - 0.6, y - size * 0.34);
          c.lineTo(x - size * 0.16, y - size * 0.58);
        });
        p.stroke("#96714e", 1, (c) => {
          c.moveTo(x - 0.8, y + 1);
          c.quadraticCurveTo(x - 2.8, y - size * 0.3, x + 0.2, y - size * 0.62);
        });
      }
      if (!front) p.ellipse(x, y - size * 0.74, size * 0.24, size * 0.21, GREEN[0]);
      // Leaves fan out from the crown's heart: a dark outer ring behind, lit ones filling the middle.
      const n = front ? 14 : 10;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI * 0.5 + (front ? (hash(i, seed + 1) - 0.5) * 4.6 : (i / (n - 1) - 0.5) * 4.8);
        const d = size * (front ? 0.02 + (1 - i / n) * 0.16 : 0.15);
        const ex = x + Math.cos(a) * d;
        const ey = y - size * 0.72 + Math.sin(a) * d * 0.9;
        const len = size * (front ? 0.25 : 0.34);
        bladeLeaf(p, { x: ex, y: ey, angle: a, len, width: len * 0.82, colour: tone(i * 2 + seed) }, 0.15);
      }
    }
  }
}

/** A stiff upright blade with pale edges and faint cross bands. */
function snakeBlade(p: Paint, x: number, y: number, h: number, lean: number, colour: string, half: number) {
  const blade = (k: number) => (c: PathPen) => {
    c.moveTo(x - half * 0.7 * k, y);
    c.quadraticCurveTo(x - half * 1.2 * k + lean * 0.3, y - h * 0.5, x + lean, y - h + (1 - k) * 4);
    c.quadraticCurveTo(x + half * 1.2 * k + lean * 0.3, y - h * 0.5, x + half * 0.7 * k, y);
    c.closePath();
  };
  const box = { x: x - 10, y: y - h, w: 20, h };
  p.shape(box, "#cfd07c", blade(1));
  p.shape(box, colour, blade(0.68));
  p.stroke(rgba(shade(colour, 0.12), 0.75), 0.8, (c) => {
    for (let i = 1; i < 5; i++) {
      const by = y - (h * i) / 5.4;
      const bx = x + lean * 0.3 * (i / 3);
      c.moveTo(bx - half * 0.55, by + 0.8);
      c.quadraticCurveTo(bx, by - 0.8, bx + half * 0.5, by + 0.6);
    }
  });
}

type Rooted = { species: Species; size: number; rootY: number };
const plantAt = (x: number, y: number, big: boolean): Rooted & { seed: number } => {
  const seed = seedAt(x, y);
  const species = BIG[seed % BIG.length]!;
  return big
    ? { species, size: species === "monstera" ? 50 : 60, rootY: y + 4, seed }
    : { species: SMALL[seed % SMALL.length]!, size: 34, rootY: y + 2, seed };
};

/** A plant in a pot, about knee high; its base stands at `y + 19`. */
export function plant(p: Paint, x: number, y: number) {
  if (!p.rich) {
    p(x - 10, y + 4, 20, 14, "#a0603a");
    p(x - 14, y - 16, 28, 20, "#3f8f5a");
    p(x - 8, y - 24, 16, 12, "#4fa66b");
    return;
  }
  const { species, size, rootY, seed } = plantAt(x, y, false);
  pot(p, x, rootY, 10.5, 17, seed >> 2);
  leavesOf(p, species, x, rootY, size, seed, "back");
  p.mark?.("plant", x, y);
}

/** A tall leafy plant in a floor pot, for corners. */
export function bigPlant(p: Paint, x: number, y: number) {
  if (!p.rich) {
    p(x - 12, y + 6, 24, 18, "#8a5a2b");
    p(x - 20, y - 22, 40, 26, "#2f7d4a");
    p(x - 8, y - 40, 16, 34, "#4fa66b");
    return;
  }
  const { species, size, rootY, seed } = plantAt(x, y, true);
  pot(p, x, rootY, 14, 21, seed >> 2);
  leavesOf(p, species, x, rootY, size, seed, "back");
  p.mark?.("bigPlant", x, y);
}

/** A long trough of snake plants. */
export function snakePlanter(p: Paint, x: number, y: number, w: number) {
  p.shadow(x, y - 6, w, 34, 6);
  p.contact(x + w / 2, y + 30, w * 0.55, 6, 0.3);
  if (p.rich)
    for (const back of [true, false])
      for (let i = 0, lx = x + (back ? 8 : 13); lx < x + w - 6; lx += 10, i++) {
        const h = (back ? 40 : 26) + hash(i, x + (back ? 0 : 7)) * 14;
        snakeBlade(p, lx, y + 4, h, (hash(x, i) - 0.5) * 8, back ? "#2f7046" : i % 3 ? "#4a9558" : "#3c8450", 3);
      }
  slab(p, x, y, w, 7, 21, "#f4f1ea", 4, "#d9d3c7");
  p.box(x + 4, y + 2, w - 8, 3.4, "#4a3022", 1.6);
  p.rect(x + 5, y + 22, w - 10, 1, "rgba(60,50,60,0.14)");
}

// ---------------------------------------------------------------------------------------------
// Trees and shrubs
// ---------------------------------------------------------------------------------------------

/** A leafy outline: an oval whose edge is a ring of uneven scallops. */
function scallop(c: PathPen, cx: number, cy: number, rx: number, ry: number, bumps: number, seed: number) {
  const at = (i: number) => {
    const a = (i / bumps) * TAU + seed;
    const k = 0.94 + hash(i % bumps, seed) * 0.1;
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k] as const;
  };
  const [sx, sy] = at(0);
  c.moveTo(sx, sy);
  for (let i = 0; i < bumps; i++) {
    const [ex, ey] = at(i + 1);
    const a = ((i + 0.5) / bumps) * TAU + seed;
    const k = 1.2 + hash(i, seed + 5) * 0.12;
    c.quadraticCurveTo(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k, ex, ey);
  }
  c.closePath();
}

/** Loose single leaves over an oval, in one path. */
function scatter(
  p: Paint,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  n: number,
  size: number,
  colour: string,
  seed: number,
) {
  p.shape({ x: cx - rx, y: cy - ry, w: rx * 2, h: ry * 2 }, colour, (c) => {
    for (let i = 0; i < n; i++) {
      const a = hash(i, seed) * TAU;
      const d = Math.sqrt(hash(seed, i)) * 0.92;
      const x = cx + Math.cos(a) * rx * d;
      const y = cy + Math.sin(a) * ry * d;
      const t = -0.9 + hash(i + 9, seed) * 1.8;
      const dx = Math.cos(t) * size;
      const dy = Math.sin(t) * size;
      c.moveTo(x - dx, y - dy);
      c.quadraticCurveTo(x - dy * 0.8, y + dx * 0.8, x + dx, y + dy);
      c.quadraticCurveTo(x + dy * 0.8, y - dx * 0.8, x - dx, y - dy);
      c.closePath();
    }
  });
}

/** One rounded mass of leaves: its shaded underside, the lit crown and leaves catching the light. */
function clump(p: Paint, cx: number, cy: number, rx: number, ry: number, colour: string, seed: number, leaf = 2.6) {
  const box = { x: cx - rx * 1.2, y: cy - ry * 1.2, w: rx * 2.4, h: ry * 2.4 };
  const bumps = Math.max(7, Math.round((rx + ry) / 4.6));
  p.shape(box, celShade(colour, 0.26), (c) => scallop(c, cx, cy, rx, ry, bumps, seed));
  p.shape(box, colour, (c) => scallop(c, cx - rx * 0.08, cy - ry * 0.14, rx * 0.9, ry * 0.84, bumps, seed + 0.4));
  const n = Math.round((rx * ry) / 46);
  scatter(p, cx + rx * 0.22, cy + ry * 0.34, rx * 0.66, ry * 0.4, n, leaf, celShade(colour, 0.2), seed + 11);
  scatter(p, cx - rx * 0.24, cy - ry * 0.38, rx * 0.56, ry * 0.42, n, leaf, shade(colour, 0.09), seed + 3);
}

/** A tree's masses of leaves round its crown's middle: offset, size and how light. */
const CROWN = {
  back: [
    [-34, 12, 24, 20, 0],
    [34, 10, 25, 20, 0],
    [-20, -14, 28, 24, 0],
    [22, -16, 27, 23, 0],
    [0, 18, 32, 18, 1],
    [-27, 0, 23, 19, 1],
    [27, -2, 23, 19, 1],
  ],
  front: [
    [1, 2, 26, 21, 2],
    [-13, -22, 23, 18, 3],
    [15, -23, 20, 16, 2],
  ],
} as const;
/** How far a tree's crown hangs above the trunk's top corner point, and how high it is lifted. */
const CROWN_RISE = 56;
const TREE_TINTS = ["#4fa05f", "#6cae52", "#3f9468"] as const;

/** Six different crowns, however many trees: each is one sprite. */
const treeSeed = (x: number, y: number) => seedAt(x, y) % 6;

const crownColour = (seed: number, tone: number) => {
  const base = TREE_TINTS[seed % TREE_TINTS.length]!;
  return tone >= 3 ? shade(base, 0.05) : tone === 2 ? base : mix(base, "#1f5a3c", tone === 1 ? 0.28 : 0.52);
};

function crown(p: Paint, cx: number, cy: number, seed: number, layer: Layer) {
  for (const [i, [ox, oy, rx, ry, tone]] of CROWN[layer].entries())
    clump(p, cx + ox, cy + oy, rx, ry, crownColour(seed, tone), i + seed * 0.7, 3);
}

/** A tree: a flared trunk with bark and boughs, and a crown whose front leaves sway (`drawFoliage`). */
export function tree(p: Paint, trunkX: number, trunkY: number) {
  const cx = trunkX + 12;
  if (!p.rich) {
    p(cx - 30, trunkY + 10, 60, 12, "rgba(0,0,0,0.18)");
    p(trunkX + 4, trunkY - 20, 16, 38, "#7a5434");
    p(trunkX + 6, trunkY - 20, 4, 38, "#94673f");
    p(cx - 46, trunkY - 78, 92, 60, "#2f7d4a");
    p(cx - 36, trunkY - 96, 72, 30, "#3f8f5a");
    p(cx - 54, trunkY - 60, 24, 30, "#357a4c");
    p(cx + 30, trunkY - 64, 24, 34, "#357a4c");
    return;
  }
  const seed = treeSeed(trunkX, trunkY);
  const base = trunkY + 17;
  const top = trunkY - 38;
  // The room's light throws the crown's shadow; without one the tree keeps a pool of shade.
  if (p.crown) p.crown(cx, base - 3, 62, 50, 26);
  else p.contact(cx + 2, base, 50, 15, 0.3);
  p.contact(cx, base, 21, 6, 0.3);
  const bark = "#8c6242";
  const trunk = (k: number) => (c: PathPen) => {
    // The roots flare at the foot; the trunk narrows and forks under the leaves.
    c.moveTo(cx - 16, base + 1);
    c.quadraticCurveTo(cx - 8, base - 3, cx - 7, base - 14);
    c.lineTo(cx - 6, top + 14);
    c.lineTo(cx - 20, top - 8);
    c.lineTo(cx - 13, top - 10);
    c.lineTo(cx - 1, top + 5);
    c.lineTo(cx + 12 * k, top - 10);
    c.lineTo(cx + 18 * k, top - 7);
    c.lineTo(cx + 6 * k, top + 14);
    c.lineTo(cx + 7 * k, base - 14);
    c.quadraticCurveTo(cx + 8 * k, base - 3, cx + 17 * k, base + 1);
    c.quadraticCurveTo(cx + 10 * k, base + 1.4, cx + 6 * k, base + 3.6);
    c.quadraticCurveTo(cx + 2 * k, base, cx - 4, base + 4);
    c.quadraticCurveTo(cx - 8, base, cx - 16, base + 1);
    c.closePath();
  };
  const box = { x: cx - 20, y: top - 10, w: 40, h: base - top + 14 };
  p.shape(box, celShade(bark, 0.26), trunk(1));
  p.shape(box, bark, trunk(0.3));
  p.stroke(rgba("#4a2f22", 0.5), 1, (c) => {
    for (const [bx, by, len] of [
      [-4, 4, 11],
      [0, 16, 9],
      [3.4, 6, 12],
      [-3, 26, 8],
      [2.6, 31, 7],
    ] as const) {
      c.moveTo(cx + bx, top + 12 + by);
      c.quadraticCurveTo(cx + bx - 1.2, top + 12 + by + len / 2, cx + bx + 0.4, top + 12 + by + len);
    }
  });
  // Grass growing up round the roots.
  p.stroke("#5f9a45", 1.2, (c) => {
    for (let i = 0; i < 9; i++) {
      const gx = cx - 17 + i * 4.3;
      const h = 4 + hash(i, seed) * 4;
      c.moveTo(gx, base + 4);
      c.quadraticCurveTo(gx + 0.4, base + 4 - h * 0.6, gx + (hash(seed, i) - 0.5) * 4, base + 4 - h);
    }
  });
  stamp(p, `crown-${seed}`, cx - 62, trunkY - CROWN_RISE - 48, 124, 90, (q, ox, oy) =>
    crown(q, ox + 62, oy + 48, seed, "back"),
  );
  p.mark?.("tree", trunkX, trunkY);
}

/** A low round shrub of three leafy masses, blossoming. */
export function shrub(p: Paint, x: number, y: number) {
  p.shadow(x - 24, y - 12, 48, 26, 5);
  p.contact(x, y + 14, 28, 6, 0.3);
  // Five of them, however many shrubs: each is one sprite.
  const seed = seedAt(x, y) % 5;
  const base = ["#4a9c62", "#5ea64f", "#3f8f68"][seed % 3]!;
  clump(p, x - 13, y + 2, 14, 11.5, mix(base, "#1f5a3c", 0.4), seed, 2.2);
  clump(p, x + 13, y + 3, 14, 11, mix(base, "#1f5a3c", 0.4), seed + 2, 2.2);
  if (p.rich) p.mark?.(`shrub:${seed % 5}`, x, y);
  else clump(p, x, y - 3, 17, 14, base, seed + 4, 2.3);
}

/** The shrub's near mass and its blossom: the part that sways (prop-sway.ts). */
export function shrubTop(p: Paint, x: number, y: number, seed: number) {
  const base = ["#4a9c62", "#5ea64f", "#3f8f68"][seed % 3]!;
  clump(p, x, y - 3, 17, 14, base, seed + 4, 2.3);
  const bloom = ["#f2a0c4", "#ffffff", "#f6c453"][(seed * 2) % 3]!;
  for (let i = 0; i < 7; i++) {
    const bx = x - 20 + hash(i, seed) * 40;
    const by = y - 10 + hash(seed, i) * 17;
    blossom(p, bx, by, 1.5, bloom);
  }
}

/** Five round petals and an eye. */
function blossom(p: Paint, x: number, y: number, r: number, colour: string) {
  p.shape({ x: x - r * 2, y: y - r * 2, w: r * 4, h: r * 4 }, colour, (c) => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - Math.PI / 2;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r * 0.86;
      c.moveTo(px + r * 0.8, py);
      c.arc(px, py, r * 0.8, 0, TAU);
    }
  });
  p.ellipse(x, y, r * 0.6, r * 0.55, colour === "#f6c453" ? "#a8622a" : "#f6c453");
}

/** A clipped hedge: a leafy lit top with a scalloped edge over its darker face. */
export function hedge(p: Paint, x: number, y: number, w: number, h: number, colour: string) {
  const dark = celShade(colour, 0.3);
  p.box(x, y, w, h, dark, 7, 4);
  const tall = h > w;
  const topH = tall ? h - 8 : Math.min(h * 0.62, 24);
  const topW = tall ? w - 4 : w;
  const seed = seedAt(x + w, y + h);
  // The top's near edge breaks into leaves over the face.
  p.shape({ x, y, w, h }, colour, (c) => {
    c.moveTo(x, y + 6);
    c.quadraticCurveTo(x, y, x + 6, y);
    c.lineTo(x + topW - 6, y);
    c.quadraticCurveTo(x + topW, y, x + topW, y + 6);
    if (tall) {
      const n = Math.max(2, Math.round((topH - 8) / 13));
      for (let i = 0; i < n; i++) {
        const y0 = y + 6 + (i * (topH - 8)) / n;
        const y1 = y + 6 + ((i + 1) * (topH - 8)) / n;
        c.quadraticCurveTo(x + topW + 4, (y0 + y1) / 2, x + topW, y1);
      }
      c.lineTo(x, y + topH);
    } else {
      c.lineTo(x + topW, y + topH - 4);
      const n = Math.max(2, Math.round(topW / 14));
      for (let i = n; i > 0; i--) {
        const x0 = x + ((i - 1) * topW) / n;
        const x1 = x + (i * topW) / n;
        c.quadraticCurveTo((x0 + x1) / 2, y + topH + 3 + hash(i, seed) * 5, x0, y + topH - 4);
      }
    }
    c.closePath();
  });
  // Leaves: light ones on top, dark ones in the face; one path each.
  const many = Math.round((w * h) / 260);
  const sprinkle = (x0: number, y0: number, ww: number, hh: number, tone: string, n: number, salt: number) =>
    p.shape({ x: x0, y: y0, w: ww, h: hh }, tone, (c) => {
      for (let i = 0; i < n; i++) {
        const lx = x0 + 3 + hash(i, salt) * (ww - 6);
        const ly = y0 + 2 + hash(salt, i) * (hh - 4);
        const s = hash(i, salt + 3) > 0.5 ? 1 : -1;
        c.moveTo(lx - 3, ly + s);
        c.quadraticCurveTo(lx, ly - 2.6, lx + 3, ly - s);
        c.quadraticCurveTo(lx, ly + 2.2, lx - 3, ly + s);
        c.closePath();
      }
    });
  sprinkle(x, y, topW, topH - 4, shade(colour, 0.08), many, seed + 1);
  sprinkle(x, y, topW, topH - 4, celShade(colour, 0.16), many, seed + 2);
  // Loose sprigs along the edge that faces us, for the wind.
  if (p.rich && w > 120 && y > 100)
    for (let sx = x + 30, i = 0; sx < x + w - 20; sx += 58 + hash(i, seed) * 26, i++)
      p.mark?.(`sprig:${i % 4}`, sx, y + 3 + hash(seed, i) * 3);
  if (!tall && h - topH > 6)
    sprinkle(x, y + topH + 2, w, h - topH - 2, shade(dark, 0.05), Math.round(many * 0.5), seed + 4);
}

// ---------------------------------------------------------------------------------------------
// Flower beds and stones
// ---------------------------------------------------------------------------------------------

export type Bloom = "tulip" | "daisy" | "lavender";

/** One flower in a 14 by 22 box, its stem's foot at (7, 21). */
export function flower(p: Paint, ox: number, oy: number, kind: Bloom, colour: string) {
  const x = ox + 7;
  const foot = oy + 21;
  const head = oy + (kind === "daisy" ? 8 : 7);
  p.stroke("#3f8f5a", 1.3, (c) => {
    c.moveTo(x, foot);
    c.quadraticCurveTo(x - 0.8, foot - 6, x, head + 2);
  });
  bladeLeaf(p, { x, y: foot, angle: -2.3, len: 9, width: 4.4, colour: GREEN[3] }, 0.3);
  bladeLeaf(p, { x, y: foot, angle: -0.85, len: 8.4, width: 4.4, colour: GREEN[2] }, -0.3);
  if (kind === "daisy") return blossom(p, x, head, 2.1, colour);
  if (kind === "lavender") {
    for (let i = 0; i < 4; i++)
      p.ellipse(
        x + (i % 2 ? 0.7 : -0.7),
        head + 4 - i * 2.6,
        2 - i * 0.25,
        1.7,
        i % 2 ? colour : celShade(colour, 0.16),
      );
    return;
  }
  const cup = (k: number) => (c: PathPen) => {
    c.moveTo(x - 3.4, head - 2.6);
    c.quadraticCurveTo(x - 1.8, head - 1.4, x - 0.6, head - 4.4);
    c.quadraticCurveTo(x + 1.2 * k, head - 1.6, x + 3.4 * k, head - 2.8);
    c.quadraticCurveTo(x + 4 * k, head + 3.4, x, head + 3.4);
    c.quadraticCurveTo(x - 4, head + 3.4, x - 3.4, head - 2.6);
    c.closePath();
  };
  const box = { x: x - 4, y: head - 5, w: 8, h: 9 };
  p.shape(box, celShade(colour, 0.22), cup(1));
  p.shape(box, colour, cup(0.35));
}

/** A raised timber bed: soil between boards, three staggered rows of flowers. */
export function flowerBed(p: Paint, x: number, y: number, w: number, colours: readonly string[]) {
  p.shadow(x, y, w, 47, 3);
  const wood = "#a5744a";
  p.contact(x + w / 2, y + 47, w * 0.55, 6, 0.28);
  slab(p, x, y + 30, w, 5, 12, wood, 2.5);
  p.box(x, y, w, 36, wood, 3);
  p.box(x + 4, y + 4, w - 8, 29, "#4d3425", 2);
  p.rect(x + 4, y + 4, w - 8, 3.4, "#38251b");
  p.rect(x + 3, y + 0.8, w - 6, 0.9, EDGE);
  p.shape({ x, y, w, h: 36 }, "#6a4a35", (c) => {
    for (let i = 0; i < w / 9; i++) c.rect(x + 7 + hash(i, x) * (w - 16), y + 9 + hash(x, i) * 20, 2, 1.2);
  });
  // Board joints and their screws.
  p.stroke(SEAM, 0.9, (c) => {
    c.moveTo(x + 3, y + 41.4);
    c.lineTo(x + w - 4, y + 41.4);
    for (let sx = x + w / 3; sx < x + w - 10; sx += w / 3) {
      c.moveTo(sx, y + 36);
      c.lineTo(sx, y + 46);
    }
  });
  const kinds: readonly Bloom[] = ["tulip", "daisy", "lavender"];
  for (const row of [0, 1, 2]) {
    let i = row * 5;
    let bunch: string[] = [];
    for (let fx = x + 3 + (row % 2) * 6.5; fx + 14 <= x + w - 2; fx += FLOWER_GAP, i++) {
      const colour = colours[(i + row) % colours.length]!;
      const kind = kinds[Math.floor((fx - x) / (w / 3)) % 3]!;
      const top = y - 11 + row * 10.5;
      const fy = top + Math.round(hash(i, row) * 2);
      // The back row stands in the lee of the others; those two move, a bunch at a time (prop-sway.ts).
      if (row > 0 && p.rich) {
        bunch.push(`${kind},${colour},${fy - top}`);
        if (bunch.length < BUNCH && fx + FLOWER_GAP + 14 <= x + w - 2) continue;
        p.mark?.(`flowers:${bunch.join(";")}`, fx - (bunch.length - 1) * FLOWER_GAP, top);
        bunch = [];
      } else stamp(p, `flower-${kind}-${colour}`, fx, fy, 14, 22, (q, ox, oy) => flower(q, ox, oy, kind, colour));
    }
  }
}

/** An uneven flat stone, thick at its near edge. */
export function fieldStone(
  p: Paint,
  x: number,
  y: number,
  rx: number,
  ry: number,
  colour: string,
  seed: number,
  thick = 3,
) {
  const form = (dy: number, k: number) => (c: PathPen) => {
    const n = 7;
    const at = (i: number) => {
      const a = (i / n) * TAU + seed;
      const r = k * (0.86 + hash(i % n, seed) * 0.26);
      return [x + Math.cos(a) * rx * r, y + dy + Math.sin(a) * ry * r] as const;
    };
    const mid = (i: number) => {
      const [ax, ay] = at(i);
      const [bx, by] = at(i + 1);
      return [(ax + bx) / 2, (ay + by) / 2] as const;
    };
    const [sx, sy] = mid(0);
    c.moveTo(sx, sy);
    for (let i = 1; i <= n; i++) {
      const [cx, cy] = at(i);
      const [ex, ey] = mid(i);
      c.quadraticCurveTo(cx, cy, ex, ey);
    }
    c.closePath();
  };
  const box = { x: x - rx * 1.2, y: y - ry * 1.2, w: rx * 2.4, h: ry * 2.4 + thick };
  p.shape(box, celShade(colour, 0.32), form(thick, 1));
  p.shape(box, colour, form(0, 1));
  p.shape(box, shade(colour, 0.06), form(-ry * 0.1, 0.74));
}

const STONES = ["#cbbfa5", "#bcb29d", "#d3c9b2", "#b3ab9c"] as const;

/** Stepping stones let into the lawn from one point to another. */
export function stonePath(p: Paint, from: { x: number; y: number }, to: { x: number; y: number }) {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 36);
  for (let i = 0; i <= steps; i++) {
    const t = i / Math.max(1, steps);
    const x = from.x + (to.x - from.x) * t + (p.rich ? (hash(i, 3) - 0.5) * 5 : 0);
    const y = from.y + (to.y - from.y) * t + (p.rich ? (hash(3, i) - 0.5) * 5 : 0);
    if (!p.rich) {
      p(x - 14, y - 9, 28, 18, "#b3a98f");
      continue;
    }
    p.ellipse(x, y + 1.6, 17, 11, "rgba(70,120,50,0.45)");
    fieldStone(p, x, y, 14 + hash(i, x) * 2, 9, STONES[i % STONES.length]!, i * 1.7, 2.2);
    p.stroke("#6aa64c", 1.1, (c) => {
      for (const k of [-0.8, 0.5]) {
        const gx = x + k * 13;
        c.moveTo(gx, y + 10);
        c.lineTo(gx - 1.6, y + 5.6);
        c.moveTo(gx + 1.6, y + 10);
        c.lineTo(gx + 2.8, y + 6.2);
      }
    });
  }
}

// ---------------------------------------------------------------------------------------------
// The pond
// ---------------------------------------------------------------------------------------------

/** The pond's middle and the oval its shore wanders round; its fish, ducks and frogs keep inside it. */
export const POND_SHAPE = { cx: 760, cy: 490, rx: 160, ry: 80 } as const;
/** Clumps of reeds on the shore: x, y and how many blades. They sway (`drawFoliage`). */
const REEDS = [
  [616, 452, 9],
  [642, 548, 8],
  [896, 536, 10],
  [872, 432, 7],
] as const;

/** The shore at `k` times its size: a wandering closed curve, always a little outside the plain oval. */
function shore(c: PathPen, k: number, dy = 0) {
  const { cx, cy, rx, ry } = POND_SHAPE;
  const n = 14;
  const at = (i: number) => {
    const a = (i / n) * TAU;
    const wobble = 1.015 + 0.035 * Math.sin(a * 3 + 0.8) + 0.028 * Math.sin(a * 5 + 2.1);
    return [cx + Math.cos(a) * rx * wobble * k, cy + dy + Math.sin(a) * ry * wobble * k] as const;
  };
  const [ax, ay] = at(0);
  const [bx, by] = at(1);
  c.moveTo((ax + bx) / 2, (ay + by) / 2);
  for (let i = 1; i <= n; i++) {
    const [px, py] = at(i);
    const [qx, qy] = at(i + 1);
    c.quadraticCurveTo(px, py, (px + qx) / 2, (py + qy) / 2);
  }
  c.closePath();
}

/** A lily pad with its notch, a shaded rim and pale veins. */
function lilyPad(p: Paint, x: number, y: number, r: number, turn: number, colour: string) {
  const pad = (o: number) => (c: PathPen) => {
    c.moveTo(x, y + o);
    c.ellipse(x, y + o, r, r * 0.62, 0, turn + 0.32, turn + TAU - 0.12);
    c.closePath();
  };
  const box = { x: x - r, y: y - r, w: r * 2, h: r * 2 };
  p.shape(box, "rgba(16,58,92,0.35)", (c) => {
    c.ellipse(x + 1, y + 2.6, r, r * 0.62, 0, 0, TAU);
  });
  p.shape(box, celShade(colour, 0.24), pad(1));
  p.shape(box, colour, pad(0));
  p.stroke(rgba(shade(colour, 0.16), 0.8), 0.7, (c) => {
    for (let i = 1; i < 7; i++) {
      const a = turn + (i / 7) * TAU;
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * r * 0.74, y + Math.sin(a) * r * 0.46);
    }
  });
}

/** A water lily: two rings of pointed petals round a gold heart. */
function lotus(p: Paint, x: number, y: number, r: number) {
  for (const [n, k, colour, dy] of [
    [8, 1, "#e58ab5", 0.6],
    [6, 0.68, "#f8c3da", -0.8],
  ] as const)
    p.shape({ x: x - r, y: y - r, w: r * 2, h: r * 2 }, colour, (c) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + k;
        const tx = x + Math.cos(a) * r * k;
        const ty = y + dy + Math.sin(a) * r * k * 0.66 - 1;
        const nx = -Math.sin(a) * r * 0.3;
        const ny = Math.cos(a) * r * 0.22;
        c.moveTo(x, y + dy);
        c.quadraticCurveTo((x + tx) / 2 + nx * 1.4, (y + dy + ty) / 2 + ny * 1.4, tx, ty);
        c.quadraticCurveTo((x + tx) / 2 - nx * 1.4, (y + dy + ty) / 2 - ny * 1.4, x, y + dy);
        c.closePath();
      }
    });
  p.ellipse(x, y - 1, r * 0.24, r * 0.2, "#f6c453");
}

/** A clump of reeds rooted at (`x`, `y`): long bent blades and a few brown cattails. */
function reeds(p: Paint, x: number, y: number, n: number, layer: Layer) {
  const front = layer === "front";
  for (let i = 0; i < n; i++) {
    const bx = x + (i - n / 2) * 2.6;
    const h = (front ? 24 : 32) + hash(i, x) * 14;
    const lean = (bx - x) * 0.55 + (hash(x, i) - 0.5) * 8;
    bladeLeaf(
      p,
      {
        x: bx,
        y,
        angle: -Math.PI / 2 + lean / h,
        len: h,
        width: 4,
        colour: front ? GREEN[2 + (i % 2)]! : GREEN[i % 2]!,
      },
      lean * 0.02,
    );
    if (i % 3 !== 1) continue;
    const tx = bx + lean * 0.7 + 2;
    const ty = y - h - 3;
    p.stroke("#6f8f4a", 1.1, (c) => {
      c.moveTo(bx + 1, y);
      c.quadraticCurveTo(bx + 1.6, y - h * 0.5, tx, ty);
    });
    p.box(tx - 1.9, ty - 2, 3.8, 9.4, celShade("#8a5a34", 0.2), 1.9);
    p.box(tx - 1.9, ty - 2, 2.7, 8.8, "#8a5a34", 1.4);
    p.stroke("#c9a56e", 0.7, (c) => {
      c.moveTo(tx, ty - 2);
      c.lineTo(tx + 0.3, ty - 5.4);
    });
  }
}

/** The pond: a wandering shore set with stones, water that deepens towards the middle, lilies, reeds. */
export function pond(p: Paint) {
  const { cx, cy, rx, ry } = POND_SHAPE;
  if (!p.rich) {
    p(600, 404, 320, 172, "#a8a49a");
    p(588, 420, 344, 140, "#a8a49a");
    p(612, 414, 296, 152, "#4f9fd6");
    p(600, 430, 320, 120, "#4f9fd6");
    p(650, 450, 220, 80, "#3d84bb");
    return;
  }
  const box = { x: cx - rx * 1.2, y: cy - ry * 1.25, w: rx * 2.4, h: ry * 2.5 };
  // The damp bank, then the water from the shallows in: hard steps of depth.
  p.shape(box, "#6f9f4e", (c) => shore(c, 1.13));
  p.shape(box, "#a08a63", (c) => shore(c, 1.055));
  p.shape(box, "#8ed0d6", (c) => shore(c, 1));
  const water = (c: PathPen) => shore(c, 1);
  p.clip(water, () => {
    // Pebbles under the shallows.
    p.shape(box, "rgba(120,140,120,0.55)", (c) => {
      for (let i = 0; i < 46; i++) {
        const a = hash(i, 71) * TAU;
        const d = 0.9 + hash(71, i) * 0.09;
        const px = cx + Math.cos(a) * rx * d;
        const py = cy + Math.sin(a) * ry * d;
        c.moveTo(px + 3, py);
        c.ellipse(px, py, 2 + hash(i, 72) * 2, 1.4, 0, 0, TAU);
      }
    });
    p.shape(box, "#5fb3cd", (c) => shore(c, 0.9, 3));
    p.shape(box, "#4396bf", (c) => shore(c, 0.76, 5));
    p.shape(box, "#357fae", (c) => shore(c, 0.54, 7));
    // The far bank's shade on the water, and the sky lying on it in pale bands.
    p.shape(box, "rgba(24,62,92,0.34)", (c) => {
      shore(c, 1);
      shore(c, 1, 9);
    });
    p.shape(box, "rgba(255,255,255,0.2)", (c) => {
      for (const [sx, sy, w, h] of [
        [-88, -34, 52, 5],
        [-52, -25, 30, 3],
        [58, -40, 44, 4],
        [84, 20, 34, 4],
        [-104, 28, 26, 3],
      ] as const) {
        c.moveTo(cx + sx - w / 2, cy + sy);
        c.quadraticCurveTo(cx + sx, cy + sy - h, cx + sx + w / 2, cy + sy);
        c.quadraticCurveTo(cx + sx, cy + sy + h, cx + sx - w / 2, cy + sy);
        c.closePath();
      }
    });
  });
  // Stones round the shore, small and large, the far ones first; gaps leave the grass to the water.
  const ring = Array.from({ length: 38 }, (_, i) => {
    const a = (i / 38) * TAU + hash(i, 81) * 0.09;
    const wobble = 1.05 + 0.035 * Math.sin(a * 3 + 0.8) + 0.028 * Math.sin(a * 5 + 2.1);
    return { i, x: cx + Math.cos(a) * rx * wobble, y: cy + Math.sin(a) * ry * wobble * 1.02 };
  }).sort((a, b) => a.y - b.y);
  for (const { i, x, y } of ring) {
    if (hash(i, 82) < 0.1) continue;
    const r = 8 + hash(i, 83) * 7;
    fieldStone(p, x, y, r, r * 0.62, ["#b9b4aa", "#a7a39b", "#c8c3b7", "#9c9a96"][i % 4]!, i * 2.3, 4);
  }
  for (const [x, y, r, turn, tone] of [
    [668, 478, 13, 0.4, 3],
    [686, 492, 9, 2.4, 2],
    [656, 494, 7, 4.2, 3],
    [852, 450, 12, 1.2, 3],
    [834, 440, 8, 3.4, 2],
    [780, 522, 11, 5.4, 2],
    [800, 530, 8, 0.9, 3],
  ] as const)
    lilyPad(p, x, y, r, turn, GREEN[tone]!);
  lotus(p, 851, 446, 7.5);
  lotus(p, 667, 474, 6.5);
  for (const [x, y, n] of REEDS) {
    p.ellipse(x, y + 1, n * 1.9, 3.4, "rgba(40,80,40,0.4)");
    reeds(p, x, y, n, "back");
    p.mark?.("reeds", x, y);
  }
}

// ---------------------------------------------------------------------------------------------
// What sways
// ---------------------------------------------------------------------------------------------

export type GreenMark = { kind: string; x: number; y: number };

/** A kind's front leaves: the box they need round the root, and their painter. */
type Swaying = {
  /** Where the leaves are rooted, from the mark. */
  root(x: number, y: number): { x: number; y: number };
  reach: { side: number; up: number; down: number };
  key(x: number, y: number): string;
  paint(p: Paint, x: number, y: number, mark: GreenMark): void;
  /** How much of a breeze it takes, against a potted plant's. */
  give: number;
};
const potted = (big: boolean): Swaying => ({
  root: (x, y) => ({ x, y: plantAt(x, y, big).rootY }),
  reach: big ? { side: 60, up: 78, down: 16 } : { side: 36, up: 48, down: 18 },
  key: (x, y) => {
    const { species, seed } = plantAt(x, y, big);
    return `${species}-${big}-${seed}`;
  },
  paint: (p, x, y, mark) => {
    const { species, size, seed } = plantAt(mark.x, mark.y, big);
    leavesOf(p, species, x, y, size, seed, "front");
  },
  give: big ? 0.8 : 1,
});
const SWAYING: Record<string, Swaying> = {
  plant: potted(false),
  bigPlant: potted(true),
  tree: {
    root: (x, y) => ({ x: x + 12, y: y - 20 }),
    reach: { side: 46, up: 84, down: 0 },
    key: (x, y) => `tree-${treeSeed(x, y)}`,
    paint: (p, x, y, mark) => crown(p, x, y + 20 - CROWN_RISE, treeSeed(mark.x, mark.y), "front"),
    give: 0.42,
  },
  reeds: {
    root: (x, y) => ({ x, y }),
    reach: { side: 30, up: 54, down: 2 },
    key: (x, y) => `reeds-${x}-${y}`,
    paint: (p, x, y, mark) => reeds(p, x, y, 6 + (mark.x % 3), "front"),
    give: 1.1,
  },
};

/** Front leaves painted once and cut to what they cover, `x`, `y`, `w`, `h` from their root in units. */
type LeafSprite = Box & { image: HTMLCanvasElement };
const sprites = new Map<string, LeafSprite>();
onCanvasReset(() => sprites.clear());

/** Finding the leaves' edges reads the canvas back, which is slow for a big one: up close a small one tells. */
const TRIM_SCALE = 6;

function leafSprite(kind: Swaying, mark: GreenMark, scale: number): LeafSprite | null {
  if (scale > TRIM_SCALE) {
    const small = leafSprite(kind, mark, TRIM_SCALE / 2);
    const image = document.createElement("canvas");
    const g = small && image.getContext("2d");
    if (!small || !g) return null;
    const pad = 1;
    image.width = Math.ceil((small.w + pad * 2) * scale);
    image.height = Math.ceil((small.h + pad * 2) * scale);
    g.setTransform(scale, 0, 0, scale, (pad - small.x) * scale, (pad - small.y) * scale);
    kind.paint(richPaint(g, { scale }).p, 0, 0, mark);
    return { image, x: small.x - pad, y: small.y - pad, w: image.width / scale, h: image.height / scale };
  }
  const { side, up, down } = kind.reach;
  const w = side * 2 * scale;
  const h = (up + down) * scale;
  const whole = document.createElement("canvas");
  whole.width = w;
  whole.height = h;
  const g = whole.getContext("2d", { willReadFrequently: true });
  const image = document.createElement("canvas");
  if (!g) return null;
  g.setTransform(scale, 0, 0, scale, side * scale, up * scale);
  kind.paint(richPaint(g, { scale }).p, 0, 0, mark);
  // Every frame copies these: the empty margin round the leaves would cost as much as the leaves.
  const { data } = g.getImageData(0, 0, w, h);
  let [x0, y0, x1, y1] = [w, h, 0, 0];
  for (let i = 3, n = 0; i < data.length; i += 4, n++) {
    if (!data[i]) continue;
    const px = n % w;
    const py = (n - px) / w;
    if (px < x0) x0 = px;
    if (px > x1) x1 = px;
    if (py < y0) y0 = py;
    if (py > y1) y1 = py;
  }
  if (x1 < x0) return null;
  image.width = x1 - x0 + 1;
  image.height = y1 - y0 + 1;
  const out = image.getContext("2d");
  if (!out) return null;
  out.drawImage(whole, -x0, -y0);
  return { image, x: x0 / scale - side, y: y0 / scale - up, w: image.width / scale, h: image.height / scale };
}

/**
 * Draws the front leaves standing at `mark`, leaned by `angle` radians from their root (a shear, so
 * the root stays put and the tips travel). `k`: device pixels per unit on screen.
 */
export function drawFoliage(ctx: CanvasRenderingContext2D, mark: GreenMark, angle: number, k: number): void {
  if (drawSoft(ctx, mark, angle, k)) return;
  const kind = SWAYING[mark.kind];
  if (!kind || typeof document === "undefined") return;
  const reach = (kind.reach.up + kind.reach.down) * kind.reach.side * 2;
  const scale = sharpScale(k, reach, 1, 6_500_000);
  const key = `${kind.key(mark.x, mark.y)}@${scale}`;
  let sprite = sprites.get(key);
  if (!sprite) {
    const made = leafSprite(kind, mark, scale);
    if (!made) return;
    if (sprites.size > (scale > TRIM_SCALE ? 10 : 40)) sprites.clear();
    sprites.set(key, (sprite = made));
  }
  const { x, y } = kind.root(mark.x, mark.y);
  const lean = Math.max(-0.4, Math.min(0.4, angle * kind.give));
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.transform(1, 0, -lean, 1 - Math.abs(lean) * 0.12, x, y);
  ctx.drawImage(sprite.image, sprite.x, sprite.y, sprite.w, sprite.h);
  ctx.restore();
}
