import { celShade } from "./cel";
import { PINE } from "./prop-kit";
import { stockItem } from "./prop-store";
import { hash, rgba, shade, type Paint, type PathPen } from "./room-art-kit";

/**
 * What the company's own warehouse is full of (v2.48): yellow cantilever racks with sloping arms,
 * blue and orange pallet racks under crates and cartons, black pipe with bright caps in six-sided bundles, big pipe in rows with timber between, paper tags.
 * Same view as the rest of the furniture (prop-kit.ts): from the front, a little from above.
 */

type Box = { x: number; y: number; w: number; h: number };
type Pt = readonly [x: number, y: number];

const RACK = "#f0c21c";
const PIPE = "#33383f";
const UPRIGHT = "#2f66b4";
const BEAM = "#ee7a24";
const YELLOW_FOOT = "#e4802f";
const BLUE = "#1f86dc";
const TEAL = "#1fb3bd";
const ORANGE = "#ee6a2c";
const RED = "#dc3f36";
const SUN = "#f3d02e";
const TAG = "#fbf8ef";
/** What a rack's plate says, by its bind. */
export const RACK_NAMES: Partial<Record<string, string>> = {
  pipes: "PIPES",
  flanges: "FLANGES",
  elbows: "ELBOWS",
  fittings: "FITTINGS",
  valves: "VALVES",
  gaskets: "GASKETS & BOLTS",
};

/** A paper tag tied on, hanging a little askew. */
function tag(p: Paint, x: number, y: number, s: number, seed: number) {
  const a = (hash(seed, 3) - 0.5) * 0.7;
  const at = (dx: number, dy: number): Pt => [
    x + dx * Math.cos(a) - dy * Math.sin(a),
    y + dx * Math.sin(a) + dy * Math.cos(a),
  ];
  const box = { x: x - s, y: y - s, w: s * 2, h: s * 2.4 };
  p.shape(box, TAG, (c) => {
    [at(-s * 0.6, -s * 0.8), at(s * 0.6, -s * 0.8), at(s * 0.6, s), at(-s * 0.6, s)].forEach(([px, py], i) =>
      i ? c.lineTo(px, py) : c.moveTo(px, py),
    );
    c.closePath();
  });
  p.stroke("rgba(50,60,76,0.6)", s * 0.16, (c) => {
    for (const v of [-0.2, 0.3]) {
      c.moveTo(...at(-s * 0.36, s * v));
      c.lineTo(...at(s * 0.36, s * v));
    }
  });
}

/** Pipe ends facing us, all of one colour: the pipe's rim, its cap, the light on it, a grip slot on big ones. */
function caps(p: Paint, box: Box, ends: readonly Pt[], r: number, colour: string) {
  const rounds = (c: PathPen, k: number, dx = 0, dy = 0) => {
    for (const [x, y] of ends) {
      c.moveTo(x + dx + r * k, y + dy);
      c.arc(x + dx, y + dy, r * k, 0, Math.PI * 2);
    }
  };
  p.shape(box, "#1b1e24", (c) => rounds(c, 1));
  p.shape(box, shade(colour, -0.13), (c) => rounds(c, 0.86));
  p.shape(box, colour, (c) => rounds(c, 0.7, -r * 0.08, -r * 0.1));
  p.shape(box, rgba(shade(colour, 0.26), 0.8), (c) => rounds(c, 0.2, -r * 0.3, -r * 0.34));
  if (r < 5) return;
  p.stroke(shade(colour, -0.32), r * 0.17, (c) => {
    ends.forEach(([x, y], i) => {
      const a = hash(i, Math.round(box.x)) * Math.PI;
      c.moveTo(x - Math.cos(a) * r * 0.32, y - Math.sin(a) * r * 0.32);
      c.lineTo(x + Math.cos(a) * r * 0.32, y + Math.sin(a) * r * 0.32);
    });
  });
}

/** How big a bundle of `side` pipes to an edge is, pipes of radius `r`. */
export const bundleSize = (side: number, r: number) => ({
  w: (side * 2 - 1) * r * 2,
  h: (side * 2 - 2) * r * Math.sqrt(3) + r * 2,
});
/** The pipe ends of a six-sided bundle standing on `base`, middle at `cx`. */
export function bundleEnds(cx: number, base: number, side: number, r: number): Pt[] {
  const rows = side * 2 - 1;
  const ends: Pt[] = [];
  for (let j = 0; j < rows; j++) {
    const n = rows - Math.abs(j - side + 1);
    for (let i = 0; i < n; i++) ends.push([cx + (i - (n - 1) / 2) * r * 2, base - r - j * r * Math.sqrt(3)]);
  }
  return ends;
}
/** One strapped bundle, end on. */
function bundle(p: Paint, cx: number, base: number, side: number, r: number, colour: string, seed: number) {
  const { w, h } = bundleSize(side, r);
  const box = { x: cx - w / 2, y: base - h, w, h };
  const outline = (c: PathPen) => {
    const q = side * r;
    c.moveTo(cx - q, base);
    c.lineTo(cx + q, base);
    c.lineTo(cx + w / 2 + 0.6, base - h / 2);
    c.lineTo(cx + q, base - h);
    c.lineTo(cx - q, base - h);
    c.lineTo(cx - w / 2 - 0.6, base - h / 2);
    c.closePath();
  };
  p.shape(box, "#17191e", outline);
  caps(p, box, bundleEnds(cx, base, side, r), r, colour);
  p.stroke("rgba(206,214,222,0.7)", 0.7, outline);
  if (hash(seed, 9) > 0.35) tag(p, cx + (hash(seed, 5) - 0.5) * w * 0.5, base - h * 0.5, r * 1.5, seed);
}

/** The tops of the pipes going back from a stack's upper edge at `y`: dark lengths, a strap over them. */
function going(p: Paint, x: number, y: number, w: number, d: number, pitch: number) {
  p.rect(x, y - d, w, d + 2, shade(PIPE, -0.06));
  p.stroke(shade(PIPE, 0.1), pitch * 0.3, (c) => {
    for (let v = x + pitch / 2; v < x + w; v += pitch) {
      c.moveTo(v, y - d + 1);
      c.lineTo(v, y);
    }
  });
  p.rect(x, y - d * 0.62, w, 1.2, "rgba(206,214,222,0.6)");
}
const timber = (p: Paint, x: number, y: number, w: number, h: number) => {
  p.box(x, y, w, h, celShade(PINE, 0.3), 0.6);
  p.box(x, y, w, h * 0.6, PINE, 0.6);
};
/** A yellow stanchion that keeps a stack in its place. */
function stanchion(p: Paint, x: number, top: number, floor: number) {
  p.rect(x, top, 8, floor - top, celShade(RACK, 0.26));
  p.rect(x, top, 5.4, floor - top, RACK);
  p.rect(x + 0.8, top, 1, floor - top, "rgba(255,255,255,0.5)");
  p.box(x - 3, floor - 3, 14, 4, celShade(RACK, 0.34), 0.8);
}

/**
 * A stack `w` wide seen end on, on timbers on the `floor`: two tiers of six-sided bundles, or with
 * `big` three rows of large pipe with timber between. Mostly blue caps, some teal, red and orange lots, yellow on the biggest.
 */
export function pipeStack(p: Paint, x: number, floor: number, w: number, big: boolean) {
  const inner = { x: x + 9, w: w - 18 };
  const foot = floor - 5;
  p.shadow(x + 4, floor - 58, w - 8, 58, 8);
  p.contact(x + w / 2, floor + 2, w * 0.51, 7, 0.36);
  if (big) {
    const r = 7.6;
    const rows = 3;
    const step = r * 2 + 2.6;
    const n = Math.floor(inner.w / (r * 2 + 0.6));
    const pitch = inner.w / n;
    going(p, inner.x, foot - rows * step + 4, inner.w, 11, pitch);
    p.rect(inner.x, foot - rows * step + 2, inner.w, rows * step - 2, "#17191e");
    const lots: Record<string, Pt[]> = { [BLUE]: [], [TEAL]: [], [SUN]: [] };
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < n; i++) {
        const colour = i >= n - 4 && j < 2 ? SUN : i >= n - 8 ? TEAL : BLUE;
        lots[colour]!.push([inner.x + (i + 0.5) * pitch, foot - r - j * step]);
      }
    const box = { x: inner.x, y: foot - rows * step, w: inner.w, h: rows * step };
    for (const [colour, ends] of Object.entries(lots)) caps(p, box, ends, r, colour);
    for (let j = 1; j < rows; j++)
      for (const k of [0.06, 0.36, 0.64, 0.9]) timber(p, inner.x + inner.w * k, foot - j * step - 1, 15, 3);
    for (const [i, k] of [0.2, 0.47, 0.8].entries())
      tag(p, inner.x + inner.w * k, foot - step * (i % 2 ? 1.5 : 0.6), 5, i + 40);
  } else {
    const side = 3;
    const r = 3.05;
    const { w: bw, h } = bundleSize(side, r);
    const n = Math.floor(inner.w / (bw - 1));
    const pitch = inner.w / n;
    going(p, inner.x, foot - h * 2 - 2, inner.w, 9, 6);
    p.rect(inner.x, foot - h * 2 - 3, inner.w, h * 2 + 3, "#17191e");
    for (let j = 0; j < 2; j++) {
      const base = foot - j * (h + 3.4);
      if (j) for (const k of [0.02, 0.3, 0.6, 0.88]) timber(p, inner.x + inner.w * k, base, 30, 3.4);
      for (let i = 0; i < n; i++) {
        const colour = i === 6 ? (j ? ORANGE : RED) : i === 7 && j ? RED : i < 2 ? TEAL : BLUE;
        bundle(p, inner.x + (i + 0.5) * pitch, base, side, r, colour, i * 3 + j);
      }
    }
  }
  for (const k of [0.12, 0.5, 0.84]) timber(p, x + w * k - 6, foot, 24, 6);
  for (const sx of [x, x + w - 8]) stanchion(p, sx, floor - 72, floor + 1);
}

/** Pipes lying along a rack, `n` on each other from `base` up, `d` thick: black, or a bright one in its wrap. */
function lengths(p: Paint, x: number, base: number, w: number, n: number, d: number, seed: number) {
  for (let k = 0; k < n; k++) {
    const y = base - (k + 1) * d;
    // Not all of a length: some stand out further than the next.
    const x0 = x + hash(k, seed) * 9;
    const x1 = x + w - hash(k, seed + 1) * 9;
    const wrapped = hash(k, seed + 2) > 0.74;
    const body = wrapped ? "#b3bcc4" : PIPE;
    p.rect(x0, y, x1 - x0, d + 0.2, shade(body, wrapped ? -0.16 : -0.1));
    p.rect(x0, y, x1 - x0, d * 0.6, body);
    p.rect(x0, y + d * 0.14, x1 - x0, d * 0.16, wrapped ? "rgba(255,255,255,0.75)" : "rgba(214,224,236,0.36)");
    const cap = hash(k, seed + 4) > 0.86 ? ORANGE : hash(k, seed + 5) > 0.76 ? TEAL : BLUE;
    for (const ex of [x0 - 2, x1 - 2.6]) {
      p.box(ex, y - 0.3, 4.6, d + 0.2, shade(cap, -0.16), 1.2);
      p.box(ex, y - 0.3, 4.6, d * 0.62, cap, 1.2);
    }
  }
}

/** A rack's arm pair at a post: out to both sides, thick at the post, thin and turned up at the tips. */
function arms(p: Paint, cx: number, y: number, reach: number) {
  const draw = (c: PathPen, t: number) => {
    c.moveTo(cx - reach, y - 4.4);
    c.lineTo(cx - reach + 2.2, y - 4.4);
    c.lineTo(cx - reach + 2.2, y - 0.8);
    c.lineTo(cx, y);
    c.lineTo(cx + reach - 2.2, y - 0.8);
    c.lineTo(cx + reach - 2.2, y - 4.4);
    c.lineTo(cx + reach, y - 4.4);
    c.lineTo(cx + reach, y + 1.4 * t);
    c.lineTo(cx, y + 6.4 * t);
    c.lineTo(cx - reach, y + 1.4 * t);
    c.closePath();
  };
  const box = { x: cx - reach, y: y - 5, w: reach * 2, h: 12 };
  p.shape(box, celShade(RACK, 0.34), (c) => draw(c, 1));
  p.shape(box, RACK, (c) => draw(c, 0.56));
}

/** A rack's name plate, its lower edge at `foot`. */
function plate(p: Paint, cx: number, foot: number, kind: string) {
  const name = RACK_NAMES[kind];
  const pw = 62;
  const left = cx - pw / 2;
  p.box(left, foot - 12, pw, 11.6, "rgba(20,14,30,0.4)", 1.4);
  p.box(left, foot - 13.4, pw, 11.6, "#f8f5ec", 1.4);
  p.rect(left, foot - 13.4, 3, 11.6, "#d2453b");
  if (name) p.text?.(name, cx + 1, foot - 7.4, 6.4, "#24344a", { width: pw - 10 });
}

/** What stands on a rack's top: a slatted crate, brown cartons, or a load in stretch wrap, on its pallet. */
function topLoad(p: Paint, cx: number, base: number, w: number, h: number, seed: number) {
  const what = seed % 3;
  const x = cx - w / 2;
  const y = base - 2 - h;
  timber(p, x - 1, base - 2.4, w + 2, 2.6);
  if (what === 0) {
    const wood = "#b9835a";
    p.box(x, y, w, h, celShade(wood, 0.26), 0.8);
    p.box(x, y, w - 1.6, h * 0.3, shade(wood, 0.1), 0.8);
    p.stroke(shade(wood, 0.08), 1.8, (c) => {
      for (const k of [0.1, 0.5, 0.9]) {
        c.moveTo(x + w * k, y + h * 0.32);
        c.lineTo(x + w * k, base - 3);
      }
      c.moveTo(x + 2, y + h * 0.66);
      c.lineTo(x + w - 2, y + h * 0.66);
    });
    tag(p, cx + w * 0.22, y + h * 0.62, 2.8, seed);
    return;
  }
  p.box(x, y, w, h, celShade("#c69a66", 0.24), 1);
  p.box(x, y, w - 1.6, h * 0.34, "#ddb687", 1);
  p.stroke("rgba(110,76,42,0.5)", 0.7, (c) => {
    c.moveTo(cx, y + 1);
    c.lineTo(cx, base - 3);
    c.moveTo(x + 1, y + h * 0.66);
    c.lineTo(x + w - 2, y + h * 0.66);
  });
  if (what === 1) return tag(p, cx - w * 0.24, y + h * 0.62, 2.8, seed);
  p.box(x - 0.6, y - 0.6, w + 1.2, h + 0.6, "rgba(230,240,246,0.56)", 2.4);
  p.stroke("rgba(255,255,255,0.85)", 0.8, (c) => {
    c.moveTo(cx - w * 0.36, y + 2);
    c.lineTo(cx - w * 0.44, base - 4);
    c.moveTo(cx + w * 0.3, y + 1.6);
    c.lineTo(cx + w * 0.2, base - 4);
  });
}

/** A stock label on a beam: white, with its little square code. */
function beamLabel(p: Paint, x: number, y: number) {
  p.rect(x, y, 9, 3.6, "#fbf8ef");
  p.shape({ x, y, w: 9, h: 4 }, "#23272e", (c) => {
    for (const [dx, dy] of [
      [0.8, 0.6],
      [2, 0.6],
      [0.8, 1.9],
      [2.6, 2.1],
    ] as const)
      c.rect(x + dx, y + dy, 0.9, 0.9);
    c.rect(x + 4.4, y + 0.9, 3.6, 0.6);
    c.rect(x + 4.4, y + 2.2, 2.6, 0.6);
  });
}

/**
 * A pallet rack from the green aisle: blue uprights, labelled orange beams, two levels of `kind`,
 * crates, cartons and wrapped loads on top. Valves stand before a red wall panel.
 */
export function palletRack(p: Paint, { x, y, w, h }: Box, kind: string) {
  p.shadow(x, y, w, h, 14);
  p.contact(x + w / 2, y + h + 1, w * 0.51, 6, 0.34);
  p.rect(x + 2, y + 8, w - 4, h - 10, kind === "valves" ? "#8e3b34" : "#30363f");
  if (kind === "valves")
    p.shape({ x, y, w, h }, "rgba(40,10,14,0.24)", (c) => {
      for (let v = x + 8; v < x + w - 6; v += 8) c.rect(v, y + 12, 2.4, h - 14);
    });
  const beam = (by: number) => {
    p.rect(x, by, w, 4.6, celShade(BEAM, 0.3));
    p.rect(x, by, w, 3, BEAM);
    p.rect(x, by, w, 0.7, "rgba(255,255,255,0.45)");
  };
  const bay = w / 4;
  // The top level: the live crates (warehouse-draw.ts) stand at its ends.
  p.rect(x, y + 4, w, 6, "#8a6a48");
  p.rect(x, y + 4, w, 1, "#c79a68");
  for (const [i, k] of [0.24, 0.32, 0.41, 0.49, 0.57, 0.66, 0.74].entries())
    topLoad(p, x + w * k, y + 9, 25, 11 + ((i * 5) % 7), i + Math.round(x / 100) + Math.round(y / 100));
  beam(y + 9);
  const level = (h - 14) / 2;
  for (let i = 0; i < 2; i++) {
    const base = y + 14 + (i + 1) * level - 4;
    const room = level - 5.4;
    p.rect(x + 2, base - room - 1.4, w - 4, 3, "rgba(18,14,30,0.34)");
    const step = kind === "elbows" || kind === "fittings" ? bay / 2 : bay / 4;
    for (let b = 0; b < 4; b++)
      for (let sx = step / 2, k = 0; sx < bay; sx += step, k++) {
        // Kept clear of the posts between bays.
        const cx = x + b * bay + 3 + (sx / bay) * (bay - 6);
        stockItem(p, kind, cx, base, room, b * 4 + k + i);
      }
    beam(base);
    for (let b = 0; b < 4; b++) beamLabel(p, x + b * bay + 18 + ((b * 23 + i * 37) % 46), base + 0.4);
  }
  for (let b = 0; b <= 4; b++) {
    const px = Math.min(x + w - 6.4, x + b * bay - (b === 0 || b === 4 ? 0 : 3.2));
    p.rect(px, y - 8, 6.4, h + 9, celShade(UPRIGHT, 0.3));
    p.rect(px, y - 8, 4.4, h + 9, UPRIGHT);
    p.rect(px + 0.5, y - 8, 0.8, h + 9, "rgba(255,255,255,0.4)");
    for (let py = y - 4; py < y + h - 4; py += 6) p.rect(px + 1.7, py, 1.3, 2.4, "#1c4179");
    p.box(px - 1.4, y + h - 2.4, 9.2, 3.4, celShade(YELLOW_FOOT, 0.1), 0.8);
  }
  plate(p, x + w / 2, y + h, kind);
}

/** Long narrow crates of orange-brown timber lying in a row, one over the other, `n` high from `floor`. */
export function longCrates(p: Paint, x: number, floor: number, w: number, n: number) {
  const h = 19;
  const wood = "#c9743c";
  p.shadow(x, floor - n * h, w, n * h, 8);
  p.contact(x + w / 2, floor + 1, w * 0.53, 6, 0.32);
  for (let i = 0; i < n; i++) {
    const y = floor - (i + 1) * h;
    const dx = (hash(i, 61) - 0.5) * 8;
    // On timbers, and timbers between them.
    for (const k of [0.12, 0.78]) timber(p, x + w * k, y + h - 3, 13, 3.4);
    p.box(x + dx, y, w, h - 2.4, celShade(wood, 0.28), 0.8);
    p.box(x + dx, y, w, 6, shade(wood, 0.12), 0.8);
    p.box(x + dx, y + 6, w - 1.6, h - 11, wood, 0.4);
    p.rect(x + dx + 1, y + 11.4, w - 3, 0.8, shade(wood, -0.24));
    for (const k of [0.06, 0.34, 0.63, 0.91]) p.rect(x + dx + w * k - 2.4, y + 0.6, 4.8, h - 3.6, shade(wood, -0.1));
    tag(p, x + dx + w * (i % 2 ? 0.76 : 0.2), y + 10, 3.4, i + 71);
  }
}

/** Brown cartons stacked on a pallet standing on `floor`, `cols` by `rows`, a band of film round them. */
export function cartonPallet(p: Paint, x: number, floor: number, cols: number, rows: number) {
  const [cw, ch] = [17, 12];
  const w = cols * cw;
  p.shadow(x, floor - rows * ch - 4, w, rows * ch + 4, 8);
  p.contact(x + w / 2, floor + 1, w * 0.6, 5, 0.32);
  timber(p, x - 2, floor - 5, w + 4, 5);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const kraft = ["#c69a66", "#cfa474", "#bb8d5a"][(i + j * 2) % 3]!;
      const y = floor - 5 - (j + 1) * ch;
      p.box(x + i * cw, y, cw - 0.6, ch, celShade(kraft, 0.24), 0.8);
      p.box(x + i * cw, y, cw - 1.8, ch - 1.6, kraft, 0.8);
      p.rect(x + i * cw + cw * 0.42, y, 2.4, ch - 1, rgba("#f2dfb8", 0.7));
    }
  const top = floor - 5 - rows * ch;
  p.box(x, top - 4, w - 0.6, 5, shade("#cfa474", 0.08), 0.8);
  p.box(x - 0.6, top + ch * 0.6, w + 0.6, (rows - 1.2) * ch, "rgba(230,240,246,0.34)", 1);
  tag(p, x + w * 0.7, top + ch * 1.4, 3.6, cols + rows);
}

/**
 * A cantilever rack from its aisle: thick yellow posts on wide feet, braces between them, sloping
 * arms, tagged lengths of pipe on every level and along the top, its name on a plate at the foot.
 */
export function cantileverRack(p: Paint, { x, y, w, h }: Box) {
  p.shadow(x, y, w, h, 14);
  p.contact(x + w / 2, y + h + 1, w * 0.51, 6, 0.34);
  const bays = 4;
  const post = (b: number) => x + 5 + (b * (w - 10)) / bays;
  p.rect(x + 3, y + 9, w - 6, h - 12, "#2f343c");
  // Braces behind the goods, in every other bay.
  p.stroke(rgba(shade(RACK, -0.22), 0.85), 2, (c) => {
    for (const b of [0, 3]) {
      c.moveTo(post(b), y + 10);
      c.lineTo(post(b + 1), y + h - 6);
      c.moveTo(post(b + 1), y + 10);
      c.lineTo(post(b), y + h - 6);
    }
  });
  const level = (h - 13) / 2;
  const bases = [y + 11, y + 12 + level, y + 11 + level * 2] as const;
  for (const i of [0, 1]) {
    const base = bases[i + 1]!;
    const room = level - 5;
    lengths(p, x + 9, base, w - 18, 4, room / 4, 20 + i * 7);
  }
  // Pipe on the top arms, seen from above.
  lengths(p, x + 6, bases[0], w - 12, 3, 4.2, x + y);
  for (let b = 0; b <= bays; b++) {
    const cx = post(b);
    for (const base of bases) arms(p, cx, base, b === 0 || b === bays ? 13 : 19);
    p.rect(cx - 4.6, y - 9, 9.2, h + 9, celShade(RACK, 0.3));
    p.rect(cx - 4.6, y - 9, 6.6, h + 9, RACK);
    p.rect(cx - 3.8, y - 9, 1.1, h + 9, "rgba(255,255,255,0.55)");
    p.rect(cx + 0.6, y - 8, 0.8, h + 8, rgba(shade(RACK, -0.4), 0.5));
    p.shape({ x: cx - 1, y, w: 2, h }, rgba(shade(RACK, -0.5), 0.75), (c) => {
      for (let v = y - 5; v < y + h - 6; v += 6.4) c.rect(cx - 1.4, v, 1.4, 1.6);
    });
    p.box(cx - 9, y + h - 4.4, 18, 5.4, celShade(RACK, 0.34), 1);
    p.box(cx - 9, y + h - 4.4, 18, 3, RACK, 1);
  }
  for (const [i, k] of [0.18, 0.4, 0.7, 0.86].entries()) tag(p, x + w * k, y + 27 + (i % 2) * 24, 4.4, i + 3);
  plate(p, x + w / 2, y + h, "pipes");
}

/** The tall rack down a side wall, seen end on: bays of tagged crates and of bundles by turns. */
export function sideRack(p: Paint, { x, y, w, h }: Box) {
  p.shadow(x, y, w, h, 12);
  p.rect(x, y, w, h, "#2f343c");
  const n = Math.round(h / 60);
  const bay = h / n;
  for (let i = 0; i < n; i++) {
    const base = y + (i + 1) * bay - 7;
    if (i % 2) {
      const r = 3.1;
      const { w: bw, h: bh } = bundleSize(3, r);
      for (const [k, cx] of [x + 7 + bw / 2, x + w - 7 - bw / 2].entries()) {
        bundle(p, cx, base, 3, r, i === 1 && k ? TEAL : BLUE, i * 5 + k);
        // What lies on it: loose lengths, a board.
        timber(p, cx - 11, base - bh - 3, 22, 3);
      }
      caps(
        p,
        { x: x + 8, y: base - bh - 18, w: w - 16, h: 16 },
        [0, 1, 2, 3].map((k): Pt => [x + 15 + k * 14, base - bh - 9.4]),
        6.2,
        BLUE,
      );
    } else
      for (let k = 0; k < 2; k++) {
        const cw = w / 2 - 8;
        const ch = bay - 15;
        const cx = x + 7 + k * (cw + 2);
        const cy = base - ch;
        const wood = ["#c79a68", "#b98a58", "#cfa679"][(i + k) % 3]!;
        p.box(cx, cy, cw, ch, celShade(wood, 0.24), 1.2);
        p.box(cx, cy, cw - 1, ch * 0.32, shade(wood, 0.07), 1.2);
        p.box(cx, cy + ch * 0.32, cw - 1, ch * 0.64, wood, 0.6);
        p.stroke(rgba(shade(wood, -0.26), 0.55), 0.8, (c) => {
          for (const v of [0.5, 0.68, 0.84]) {
            c.moveTo(cx + 1.4, cy + ch * v);
            c.lineTo(cx + cw - 2, cy + ch * v);
          }
        });
        tag(p, cx + cw * 0.5, cy + ch * 0.6, 5.4, i * 7 + k);
      }
    p.rect(x, base, w, 5, celShade(RACK, 0.32));
    p.rect(x, base, w, 3.2, RACK);
  }
  for (const px of [x, x + w - 6]) {
    p.rect(px, y - 5, 6, h + 5, celShade(RACK, 0.28));
    p.rect(px, y - 5, 4, h + 5, RACK);
    p.rect(px + 0.7, y - 5, 0.9, h + 5, "rgba(255,255,255,0.5)");
  }
}

/** A yellow frame of spare parts, three shelves deep: belts, filters, tins, a box of rags. */
export function partsRack(p: Paint, x: number, y: number, w: number, h: number) {
  p.shadow(x, y, w, h, 10);
  p.contact(x + w / 2, y + h, w * 0.54, 6, 0.32);
  p.rect(x + 3, y + 4, w - 6, h - 8, "#343a43");
  const shelf = (h - 6) / 3;
  const colours = ["#d2453b", "#8f99a3", "#f0c33a", "#3f7dc0", "#2b3038", "#c69a66"];
  for (let i = 0; i < 3; i++) {
    const base = y + 3 + (i + 1) * shelf;
    for (let k = 0; k < 6; k++) {
      const cx = x + 14 + k * ((w - 26) / 5);
      const colour = colours[(k * 2 + i * 3 + (k > 2 ? 1 : 0)) % colours.length]!;
      const ph = 11 + hash(k, i + 5) * (shelf - 17);
      if ((k + i) % 3 === 1) {
        // A belt or a small tyre hung on its edge.
        p.ellipse(cx, base - 8.4, 7.6, 7.6, "#17191d");
        p.ellipse(cx, base - 8.4, 6, 6, "#363c45");
        p.ellipse(cx, base - 8.4, 3, 3, "#8f99a3");
      } else {
        p.box(cx - 7.6, base - ph, 15.2, ph, celShade(colour, 0.28), 1.4);
        p.box(cx - 7.6, base - ph, 12, ph * 0.9, colour, 1.4);
        p.rect(cx - 6, base - ph * 0.62, 8, 3, "rgba(255,255,255,0.72)");
      }
    }
    p.rect(x, base, w, 4, celShade(RACK, 0.3));
    p.rect(x, base, w, 2.6, RACK);
  }
  p.rect(x, y, w, 4, celShade(RACK, 0.3));
  p.rect(x, y, w, 2.8, RACK);
  for (const px of [x, x + w / 2 - 2.6, x + w - 5.2]) {
    p.rect(px, y - 4, 5.2, h + 5, celShade(RACK, 0.3));
    p.rect(px, y - 4, 3.4, h + 5, RACK);
    p.rect(px + 0.6, y - 4, 0.8, h + 5, "rgba(255,255,255,0.5)");
  }
}

/** The generator in its box: yellow over black, louvres, a small panel, an exhaust. Its near lower left at (`x`, `floor`). */
export function generator(p: Paint, x: number, floor: number, w: number, h: number) {
  const y = floor - h;
  const yellow = "#f0b91f";
  p.shadow(x, y, w, h, 12);
  p.contact(x + w / 2, floor + 1, w * 0.55, 7, 0.36);
  p.box(x + w - 25, y - 9, 7, 13, "#4b545e", 2);
  p.box(x + w - 27, y - 11, 11, 3.4, "#2b3038", 1.4);
  p.box(x + 3, floor - 9, w - 6, 9, "#1f2329", 1.4);
  p.box(x, y, w, h - 7, celShade(yellow, 0.28), 3);
  p.box(x, y, w - 3, 20, shade(yellow, 0.1), 3);
  p.box(x, y + 18, w - 3, h - 27, yellow, 1);
  p.rect(x + 1, y + 18, w - 5, 1, rgba(shade(yellow, -0.4), 0.5));
  p.rect(x + 2, y + 0.8, w - 8, 1, "rgba(255,255,255,0.6)");
  // The black lower half with its louvres, a door line, the panel.
  p.rect(x, floor - 32, w - 3, 23, "#24282f");
  p.stroke("#59626d", 1.3, (c) => {
    for (let k = 0; k < 5; k++) {
      c.moveTo(x + 8, floor - 28 + k * 3.8);
      c.lineTo(x + 44, floor - 28 + k * 3.8);
    }
  });
  p.stroke(rgba(shade(yellow, -0.5), 0.6), 1, (c) => {
    c.moveTo(x + 54, y + 20);
    c.lineTo(x + 54, floor - 10);
  });
  p.box(x + 64, y + 25, 27, 15, "#2b3038", 1.6);
  p.box(x + 67, y + 28, 12, 6, "#9fe3c4", 0.8);
  for (const [i, colour] of ["#4fce82", "#f0563f"].entries()) p.ellipse(x + 84, y + 29 + i * 5.6, 1.7, 1.7, colour);
  p.shape({ x: x + 22, y: y + 23, w: 14, h: 14 }, "#23272e", (c) => {
    c.moveTo(x + 29, y + 23);
    c.lineTo(x + 36.4, y + 36);
    c.lineTo(x + 21.6, y + 36);
    c.closePath();
  });
  p.shape({ x: x + 26, y: y + 26, w: 6, h: 9 }, yellow, (c) => {
    c.moveTo(x + 30, y + 26.4);
    c.lineTo(x + 26.6, y + 31.6);
    c.lineTo(x + 28.8, y + 31.6);
    c.lineTo(x + 28, y + 35);
    c.lineTo(x + 31.6, y + 30.2);
    c.lineTo(x + 29.4, y + 30.2);
    c.closePath();
  });
}
