import { celShade } from "./cel";
import { CHROME, EDGE, IRON, OAK, PINE, RUBBER, WALNUT, glint, grain, panel, rod, slab } from "./prop-kit";
import { hash, rgba, shade, type Paint, type PathPen } from "./room-art-kit";

/**
 * Racks, stacks, boxes, cabinets and beds: what stores things, and people. Same view as the rest of
 * the furniture (prop-kit.ts): the top seen from above, the front under it.
 */

type Box = { x: number; y: number; w: number; h: number };

const STEEL = "#aab4be";
const POST = "#3f74b8";
const BEAM = "#e4802f";

// ---------------------------------------------------------------------------------------------
// The warehouse
// ---------------------------------------------------------------------------------------------

/** End-cap colours on racked pipe, as on the real yard's stacks. */
const CAPS = ["#2f74bd", "#d2453b", "#e9b93f"] as const;
export const RACK_NAMES: Partial<Record<string, string>> = {
  pipes: "PIPES",
  flanges: "FLANGES",
  elbows: "ELBOWS",
  fittings: "FITTINGS",
  valves: "VALVES",
  gaskets: "GASKETS & BOLTS",
};

/** One thing of stock standing on `base`, centred on `x`, `h` high at most. */
function stockItem(p: Paint, kind: string, x: number, base: number, h: number, i: number) {
  switch (kind) {
    case "flanges": {
      const r = h * 0.48;
      const cy = base - r;
      p.ellipse(x + 3, cy, r * 0.92, r, celShade(STEEL, 0.4));
      p.ellipse(x, cy, r * 0.92, r, celShade(STEEL, 0.12));
      p.ellipse(x - 0.4, cy - 0.4, r * 0.84, r * 0.92, shade(STEEL, 0.06));
      p.ellipse(x, cy, r * 0.42, r * 0.46, celShade(STEEL, 0.3));
      p.ellipse(x, cy, r * 0.3, r * 0.34, "#2a2f37");
      for (let b = 0; b < 6; b++) {
        const a = (b / 6) * Math.PI * 2 + 0.3;
        p.ellipse(x + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.7, 0.8, 0.9, "#4d5763");
      }
      return;
    }
    case "valves":
      p.box(x - 9, base - h * 0.44, 18, h * 0.42, celShade(STEEL, 0.28), 1.4);
      p.box(x - 9, base - h * 0.44, 18, h * 0.26, STEEL, 1.4);
      for (const s of [-10, 7.4]) p.box(x + s, base - h * 0.52, 2.6, h * 0.52, shade(STEEL, 0.08), 0.6);
      p.box(x - 3, base - h * 0.7, 6, h * 0.32, "#7d8995", 1);
      p.box(x - 7.4, base - h * 0.86, 14.8, 2.8, celShade("#d2453b", 0.26), 1.4);
      p.box(x - 7.4, base - h * 0.86, 14.8, 1.8, "#e8584a", 0.9);
      return;
    case "gaskets": {
      // Rings on their side in a pile, bolts in a yellow tub, turn about.
      if (i % 3 === 2) {
        p.box(x - 8, base - h * 0.62, 16, h * 0.62, celShade("#e9b93f", 0.28), 1.2);
        p.box(x - 8, base - h * 0.62, 14.6, h * 0.56, "#e9b93f", 1.2);
        p.ellipse(x - 0.6, base - h * 0.62, 6.6, 1.8, "#8a949e");
        for (const s of [-4, -1, 2.4]) p.ellipse(x + s, base - h * 0.66, 1.5, 1.1, "#c3cad1");
        return;
      }
      for (let k = 0; k < 3; k++) {
        const y = base - 2.4 - k * h * 0.22;
        p.ellipse(x, y + 1, 8.4, 3, "#15171b");
        p.ellipse(x, y, 8.4, 3, "#3a3f47");
      }
      p.ellipse(x, base - 2.4 - 2 * h * 0.22, 4.4, 1.5, "#8f9299");
      return;
    }
    default: {
      // Elbows and fittings, loose in an open pine box.
      const w = 19;
      p.box(x - w, base - h * 0.74, w * 2, h * 0.74, "#5b402b", 1);
      for (let k = 0; k < 4; k++) {
        const ex = x - 13.4 + k * 9;
        const ey = base - h * 0.62;
        if (kind === "elbows") {
          p.stroke(celShade(STEEL, 0.3), 5.4, (c) => {
            c.moveTo(ex - 2.4, ey + 6);
            c.quadraticCurveTo(ex - 2.4, ey - 1.6, ex + 3.4, ey - 1.6);
          });
          p.stroke(shade(STEEL, 0.08), 3, (c) => {
            c.moveTo(ex - 3.2, ey + 6);
            c.quadraticCurveTo(ex - 3.2, ey - 2.4, ex + 3.4, ey - 2.4);
          });
        } else {
          p.box(ex - 4, ey - 1.8, 8.4, 5.4, celShade(STEEL, 0.28), 1.2);
          p.box(ex - 4, ey - 1.8, 8.4, 3.2, shade(STEEL, 0.05), 1.2);
          p.box(ex - 1.9, ey - 4.4, 4.2, 5, STEEL, 1);
          p.ellipse(ex + 0.2, ey - 4.4, 2, 0.9, "#3a414b");
        }
      }
      const front = base - h * 0.42;
      p.box(x - w, front, w * 2, h * 0.42, celShade("#c08f5c", 0.24), 1);
      p.box(x - w, front, w * 2 - 1, h * 0.36, "#c08f5c", 1);
      p.stroke(rgba("#7a5434", 0.5), 0.7, (c) => {
        c.moveTo(x - w + 2, front + h * 0.19);
        c.lineTo(x + w - 2, front + h * 0.19);
      });
    }
  }
}

/** A pallet rack from the front aisle: two loaded levels between blue posts, a mesh deck on top, its name on a plate. */
export function palletRack(p: Paint, { x, y, w, h }: Box, kind: string) {
  p.shadow(x, y, w, h, 14);
  p.contact(x + w / 2, y + h + 1, w * 0.51, 6, 0.3);
  // The back, dim; the deck on top, seen from above.
  p.rect(x + 2, y + 10, w - 4, h - 12, "#3c434e");
  p.rect(x, y, w, 11, "#c6ced5");
  p.stroke("rgba(60,68,80,0.28)", 0.7, (c) => {
    for (let gx = x + 6; gx < x + w; gx += 6) {
      c.moveTo(gx, y + 1);
      c.lineTo(gx, y + 10);
    }
    c.moveTo(x, y + 5.4);
    c.lineTo(x + w, y + 5.4);
  });
  p.rect(x, y, w, 1, "rgba(255,255,255,0.6)");
  const beam = (by: number) => {
    p.rect(x, by, w, 4.4, celShade(BEAM, 0.3));
    p.rect(x, by, w, 2.8, BEAM);
    p.rect(x, by, w, 0.7, "rgba(255,255,255,0.4)");
  };
  beam(y + 10);
  const level = (h - 14) / 2;
  const bay = w / 4;
  for (let i = 0; i < 2; i++) {
    const base = y + 14 + (i + 1) * level - 4;
    const room = level - 5.4;
    p.rect(x + 2, base - room - 1.4, w - 4, 3, "rgba(18,14,30,0.34)");
    if (kind === "pipes") {
      // Three pipes lie along each level, their capped ends standing out a little.
      const d = room / 3;
      for (let k = 0; k < 3; k++) {
        const py = base - (k + 1) * d;
        p.rect(x + 9, py, w - 18, d - 0.5, celShade(STEEL, 0.32));
        p.rect(x + 9, py, w - 18, d * 0.62, shade(STEEL, 0.03));
        p.rect(x + 9, py + d * 0.14, w - 18, d * 0.16, "rgba(255,255,255,0.5)");
        const cap = CAPS[(k + i) % 3]!;
        for (const ex of [x + 7.4, x + w - 12]) p.box(ex, py - 0.2, 4.6, d, k % 2 ? cap : shade(cap, 0.05), 1);
      }
    } else {
      const step = kind === "elbows" || kind === "fittings" ? bay / 2 : bay / 4;
      for (let b = 0; b < 4; b++)
        for (let sx = step / 2, k = 0; sx < bay; sx += step, k++) {
          // Kept clear of the posts between bays.
          const cx = x + b * bay + 3 + (sx / bay) * (bay - 6);
          stockItem(p, kind, cx, base, room, b * 4 + k + i);
        }
    }
    beam(base);
  }
  for (let b = 0; b <= 4; b++) {
    const px = Math.min(x + w - 6.4, x + b * bay - (b === 0 ? 0 : b === 4 ? 0 : 3.2));
    p.rect(px, y - 2, 6.4, h + 3, celShade(POST, 0.28));
    p.rect(px, y - 2, 4.4, h + 3, POST);
    for (let py = y + 4; py < y + h - 4; py += 6) p.rect(px + 1.4, py, 1.4, 2.4, "#24476f");
    p.box(px - 1.4, y + h - 2.4, 9.2, 3.4, celShade(BEAM, 0.1), 0.8);
  }
  const name = RACK_NAMES[kind];
  const pw = 60;
  p.box(x + w / 2 - pw / 2, y + h - 12, pw, 11, "rgba(20,14,30,0.4)", 1.4);
  p.box(x + w / 2 - pw / 2, y + h - 13, pw, 11, "#f8f5ec", 1.4);
  p.rect(x + w / 2 - pw / 2, y + h - 13, 3, 11, "#d2453b");
  if (name) p.text?.(name, x + w / 2 + 1, y + h - 7.2, 6.2, "#24344a", { width: pw - 10 });
}

/** The tall rack of crates down a side wall, seen end on: posts, beams and two crates to a bay. */
export function crateTower(p: Paint, { x, y, w, h }: Box) {
  p.shadow(x, y, w, h, 12);
  p.rect(x, y, w, h, "#3c434e");
  const n = Math.round(h / 60);
  const bay = h / n;
  for (let i = 0; i < n; i++) {
    const by = y + i * bay;
    for (let k = 0; k < 2; k++) {
      const cw = w / 2 - 7;
      const cx = x + 6 + k * (cw + 2);
      const ch = bay - 15;
      const cy = by + 6;
      const wood = ["#c79a68", "#b98a58", "#cfa679"][(i * 2 + k) % 3]!;
      p.box(cx, cy, cw, ch, celShade(wood, 0.24), 1.2);
      p.box(cx, cy, cw - 1, ch * 0.32, shade(wood, 0.07), 1.2);
      p.box(cx, cy + ch * 0.32, cw - 1, ch * 0.64, wood, 0.6);
      p.stroke(rgba(shade(wood, -0.26), 0.55), 0.8, (c) => {
        for (const v of [0.5, 0.68, 0.84]) {
          c.moveTo(cx + 1.4, cy + ch * v);
          c.lineTo(cx + cw - 2, cy + ch * v);
        }
      });
      if ((i + k) % 2) p.box(cx + 5, cy + ch * 0.44, cw - 12, 9, "#f8f5ec", 0.8);
      else
        p.stroke("rgba(90,40,30,0.5)", 1.2, (c) => {
          c.moveTo(cx + cw / 2, cy + ch * 0.44);
          c.lineTo(cx + cw / 2, cy + ch * 0.72);
          c.moveTo(cx + cw / 2 - 3, cy + ch * 0.52);
          c.lineTo(cx + cw / 2, cy + ch * 0.44);
          c.lineTo(cx + cw / 2 + 3, cy + ch * 0.52);
        });
    }
    p.rect(x, by + bay - 7, w, 4.8, celShade(BEAM, 0.3));
    p.rect(x, by + bay - 7, w, 3, BEAM);
  }
  for (const px of [x, x + w - 5.4]) {
    p.rect(px, y - 2, 5.4, h + 2, celShade(POST, 0.28));
    p.rect(px, y - 2, 3.6, h + 2, POST);
    for (let py = y + 5; py < y + h - 4; py += 7) p.rect(px + 1.1, py, 1.3, 2.6, "#24476f");
  }
}

/** Steel pipe stacked in a pyramid between posts, seen from the side: long bright lengths, capped ends, two straps. */
export function pipePile(p: Paint, x: number, floor: number, length: number, caps: readonly string[]) {
  const d = 11;
  const rows = 4;
  p.shadow(x + 4, floor - rows * d, length - 8, rows * d, 8);
  p.contact(x + length / 2, floor + 6, length * 0.51, 7, 0.34);
  for (const bx of [x + 26, x + length - 44]) {
    p.box(bx, floor - 3, 18, 9, celShade(PINE, 0.34), 1.4);
    p.box(bx, floor - 3, 16.6, 6, PINE, 1.4);
  }
  for (let r = 0; r < rows; r++) {
    const px = x + r * 4;
    const len = length - r * 8;
    const y = floor - 3 - (r + 1) * (d - 0.8);
    p.rect(px + 3, y, len - 6, d, celShade(STEEL, 0.36));
    p.rect(px + 3, y, len - 6, d * 0.68, r % 2 ? STEEL : shade(STEEL, 0.035));
    p.rect(px + 3, y + d * 0.14, len - 6, d * 0.17, "rgba(255,255,255,0.55)");
    // The mill's print along each length.
    p.text?.("PARADISE PERKASA  SCH 40", px + len * (0.3 + r * 0.09), y + d * 0.52, 3.4, "rgba(40,48,60,0.55)", {
      weight: 600,
    });
    const cap = caps[r % caps.length]!;
    for (const ex of [px, px + len - 5]) {
      p.box(ex, y - 0.4, 5, d + 0.6, celShade(cap, 0.28), 1.6);
      p.box(ex, y - 0.4, 5, d * 0.68, cap, 1.6);
    }
  }
  // Posts that keep the pile together, and the straps over it.
  const top = floor - 3 - rows * (d - 0.8);
  for (const sx of [x + 40, x + length - 46]) {
    p.rect(sx, top - 1, 3.4, rows * (d - 0.8) + 3, celShade("#2b3038", 0.1));
    p.rect(sx, top - 1, 1.2, rows * (d - 0.8) + 3, "rgba(255,255,255,0.22)");
    p.box(sx - 1.6, top + 14, 6.6, 6, "#d9b26a", 1);
  }
}

// ---------------------------------------------------------------------------------------------
// The archive
// ---------------------------------------------------------------------------------------------

const KRAFT = ["#d3a874", "#c69a66", "#bb8e5b"] as const;

/** An archive box: its lid from above, a lip, the front with a label and a hand hole. */
export function archiveBox(p: Paint, x: number, y: number, w: number, h: number, seed: number) {
  const kraft = shade(KRAFT[seed % KRAFT.length]!, (hash(seed, 4) - 0.5) * 0.05);
  const lid = 9;
  const front = celShade(kraft, 0.14);
  p.box(x, y + lid - 1, w, h - lid + 1, celShade(front, 0.22), 1);
  p.box(x, y + lid - 1, w - 2.4, h - lid, front, 1);
  p.box(x - 1, y, w + 2, lid + 4, celShade(kraft, 0.3), 1.6);
  p.box(x - 1, y, w + 2, lid, shade(kraft, 0.07), 1.6);
  p.rect(x + 1, y + 0.6, w - 2, 0.8, EDGE);
  p.rect(x + w * 0.46, y + 0.4, 5, lid + 3, rgba("#f2dfb8", 0.55));
  // The label: a year, a code, now and then a red stripe (a closed year).
  const lx = x + w * 0.14;
  const ly = y + lid + 7;
  const lw = w * 0.52;
  const lh = h - lid - 11;
  p.box(lx, ly, lw, lh, "#fbf8ef", 0.8);
  if (hash(seed, 7) > 0.6) p.rect(lx, ly, 2.6, lh, "#d2453b");
  p.text?.(String(2008 + (seed % 17)), lx + lw / 2 + 1, ly + lh * 0.36, 6, "#3a3f4b");
  p.stroke("#a9a294", 0.8, (c) => {
    c.moveTo(lx + 5, ly + lh * 0.76);
    c.lineTo(lx + lw - 4, ly + lh * 0.76);
  });
  p.box(x + w * 0.76, ly + lh * 0.2, 8, 4.4, "#5a4026", 2.2);
  p.box(x + w * 0.76, ly + lh * 0.2 + 3, 8, 1.4, rgba("#f2dfb8", 0.5), 0.7);
}

/** A stack of archive boxes `cols` wide and `tiers` high standing on `floor`. */
export function boxStack(p: Paint, x: number, floor: number, cols: number, tiers: number, seed: number) {
  const bw = 52;
  const bh = 38;
  const rise = bh - 8;
  p.shadow(x, floor - tiers * rise, cols * bw, tiers * rise, 14);
  p.contact(x + (cols * bw) / 2, floor, (cols * bw) / 2 + 4, 6, 0.32);
  for (let t = 0; t < tiers; t++)
    for (let c = 0; c < cols; c++) {
      // The top row has gaps, lower ones are full: nothing floats.
      if (t === tiers - 1 && hash(seed + c, t) < 0.4) continue;
      const jitter = (hash(seed + c, t + 9) - 0.5) * 2.4;
      archiveBox(p, x + c * bw + jitter + 1, floor - (t + 1) * rise - 8, bw - 3, bh, seed + c * 7 + t * 31);
    }
}

/** A lever-arch folder lying flat, its spine towards us: a ring hole and a label. */
function folder(p: Paint, x: number, y: number, colour: string, seed: number) {
  const w = 36;
  const dx = (hash(seed, 2) - 0.5) * 5;
  p.box(x + dx, y + 13, w, 7, celShade(colour, 0.3), 1);
  p.box(x + dx, y, w, 14, shade(colour, 0.03), 1.2);
  p.rect(x + dx + 1.4, y + 0.6, w - 3, 0.8, EDGE);
  p.box(x + dx + 11, y + 14.4, 14, 4, "#fbf8ef", 0.6);
  p.ellipse(x + dx + 31, y + 16.4, 1.3, 1.3, CHROME);
}

/** A pile of `n` folders, the lowest one's near edge at `y`. */
export function folderPile(
  p: Paint,
  x: number,
  y: number,
  n: number,
  seed: number,
  colours: readonly [string, string],
) {
  p.box(x - 1, y - 2, 40, 4, "rgba(30,20,46,0.22)", 2);
  for (let i = 0; i < n; i++) folder(p, x, y - 20 - i * 6, colours[hash(seed, i) > 0.45 ? 0 : 1], seed + i);
}

/** The index desk: an oak desk with a card catalogue on it and a tray of cards; the terminal is an object. */
export function indexDesk(p: Paint, x: number, y: number, w: number) {
  p.shadow(x, y, w, 46, 6);
  p.contact(x + w / 2, y + 47, w * 0.53, 7, 0.32);
  p.box(x + 4, y + 32, w - 8, 14, celShade(OAK, 0.34), 1.4);
  for (const dx of [x + 7, x + w - 47]) {
    p.box(dx, y + 34, 40, 10, celShade(OAK, 0.2), 1);
    p.box(dx, y + 34, 39, 8.8, celShade(OAK, 0.08), 1);
    p.box(dx + 15, y + 37.4, 10, 2.2, "#d9b26a", 1);
  }
  slab(p, x, y, w, 30, 4, OAK, 2.5);
  grain(p, x + 6, y + 2, w - 12, 26, OAK, 4);
  // The card catalogue.
  const cat = "#96663f";
  slab(p, x + 4, y - 32, 38, 8, 2, shade(cat, 0.08), 1.6);
  p.box(x + 4, y - 23, 38, 32, celShade(cat, 0.26), 1.4);
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 2; c++) {
      const dx = x + 6.4 + c * 17.4;
      const dy = y - 21 + r * 9.8;
      p.box(dx, dy, 16, 8.4, cat, 0.8);
      p.box(dx + 3.4, dy + 1.6, 9, 3.2, "#fbf8ef", 0.5);
      p.ellipse(dx + 8, dy + 6.4, 1.3, 1, "#e2bd74");
    }
  // A tray of index cards.
  const tx = x + w - 42;
  p.box(tx, y + 7, 32, 18, celShade("#6f7a86", 0.26), 1.4);
  p.box(tx, y + 7, 31, 16.4, "#6f7a86", 1.4);
  for (let i = 0; i < 6; i++)
    p.box(tx + 3 + i * 4.2, y + 8.6 - (i % 3), 3.4, 13, ["#fbf8ef", "#f3e7c4", "#cfe3ea"][i % 3]!, 0.4);
}

/** A steel work table with a shelf under it. */
export function steelTable(p: Paint, x: number, y: number, w: number, h: number) {
  const top = "#b9c2ca";
  p.shadow(x, y, w, h, 5);
  p.contact(x + w / 2, y + h + 2, w * 0.54, 7, 0.32);
  for (const lx of [x + 4, x + w - 10]) {
    p.box(lx, y + h - 20, 6, 21, celShade(top, 0.44), 1);
    p.box(lx, y + h - 20, 3.6, 21, celShade(top, 0.16), 1);
  }
  p.box(x + 8, y + h - 7, w - 16, 4, celShade(top, 0.34), 1);
  slab(p, x, y, w, h - 19, 5, top, 2.4);
  for (const [k, a] of [
    [0.1, 0.2],
    [0.34, 0.12],
    [0.66, 0.16],
  ] as const)
    p.shape({ x, y, w, h: h - 19 }, `rgba(255,255,255,${a})`, (c) => {
      c.moveTo(x + w * k + 10, y + 1.4);
      c.lineTo(x + w * k + 24, y + 1.4);
      c.lineTo(x + w * k + 12, y + h - 19.6);
      c.lineTo(x + w * k - 2, y + h - 19.6);
      c.closePath();
    });
}

/** The archive's rails and plinth; the shelving units roll on them live. */
export function shelvingRails(p: Paint, { x, y, w, h }: Box) {
  const plate = "#a7afb6";
  p.shadow(x - 6, y - 2, w + 12, h + 4, 1.6);
  p.box(x - 6, y - 2, w + 12, h + 4, celShade(plate, 0.24), 3);
  p.box(x - 6, y - 2, w + 12, h + 2, plate, 3);
  p.stroke("rgba(255,255,255,0.16)", 1, (c) => {
    for (let gy = y + 8; gy < y + h - 4; gy += 12) {
      c.moveTo(x, gy);
      c.lineTo(x + w, gy);
    }
  });
  for (const ry of [y + 34, y + h * 0.48, y + h - 44]) {
    p.rect(x - 4, ry - 1, w + 8, 6, celShade(plate, 0.4));
    p.rect(x - 4, ry, w + 8, 3, CHROME);
    p.rect(x - 4, ry, w + 8, 0.9, "#ffffff");
  }
  for (const ex of [x - 11, x + w + 2]) {
    p.box(ex, y + 20, 9, h - 40, celShade(IRON, 0.34), 1.8);
    p.box(ex, y + 20, 6.8, h - 42, "#525b66", 1.8);
    for (const by of [y + 34, y + h - 40]) p.box(ex + 1, by, 5, 9, "#e9b93f", 0.8);
  }
}

// ---------------------------------------------------------------------------------------------
// The server room
// ---------------------------------------------------------------------------------------------

/** One server cabinet `w` by `h`: its roof with two fans (`top` deep), the glass door, seven units behind it. LEDs are live. */
export function serverCabinet(p: Paint, x: number, y: number, w: number, h: number, top: number) {
  const body = "#3a424e";
  const blue = "#4fb4ff";
  // The roof from above.
  p.box(x, y, w, top + 3, celShade(body, 0.2), [2.4, 2.4, 0, 0]);
  p.box(x, y, w, top, shade(body, 0.09), [2.4, 2.4, 0, 0]);
  p.rect(x + 2, y + 0.5, w - 4, 0.8, EDGE);
  for (const fx of [x + 13, x + 27]) {
    p.ellipse(fx, y + top / 2 + 0.4, 5.4, 3.2, "#1a1e24");
    p.stroke("rgba(200,214,226,0.4)", 0.7, (c) => {
      c.ellipse(fx, y + top / 2 + 0.4, 3.4, 2, 0, 0, Math.PI * 2);
      c.moveTo(fx - 5, y + top / 2 + 0.4);
      c.lineTo(fx + 5, y + top / 2 + 0.4);
    });
  }
  p.box(x + w - 17, y + 2.6, 11, 4.6, "#1a1e24", 1.4);
  for (let i = 0; i < 3; i++) p.box(x + w - 15.6 + i * 3, y + 2, 1.7, 4.6, ["#2f74bd", "#e9b93f", "#2f74bd"][i]!, 0.8);
  // The front: a frame, the units, tinted glass over them.
  const fy = y + top;
  const fh = h - top;
  p.box(x, fy, w, fh, celShade(body, 0.36), [0, 0, 2, 2]);
  p.box(x, fy, w - 1.8, fh - 1.6, body, [0, 0, 2, 2]);
  p.rect(x + 4, fy + 3, w - 8, fh - 8, "#12161c");
  const units = 7;
  const uh = (fh - 12) / units;
  for (let u = 0; u < units; u++) {
    const uy = fy + 5 + u * uh;
    if (hash(x + u, 3) < 0.14) {
      p.rect(x + 6, uy, w - 12, uh - 1.2, "#1c2129");
      continue;
    }
    p.rect(x + 6, uy, w - 12, uh - 1.2, "#2d3541");
    p.rect(x + 6, uy, w - 12, uh - 2.6, "#46515f");
    for (let b = 0; b < 4; b++) {
      p.rect(x + 8 + b * 6, uy + 1, 4.8, uh - 3.4, "#252c36");
      p.rect(x + 8 + b * 6, uy + 1, 4.8, 0.7, "rgba(255,255,255,0.2)");
    }
    p.box(x + w - 11, uy + 1, 3, uh - 3.2, CHROME, 0.8);
  }
  glint(p, x + 4, fy + 3, w - 8, fh - 8, 0.1);
  p.rect(x + 4, fy + 0.6, w - 8, 1.6, blue);
  p.box(x + w - 6, fy + fh / 2 - 7, 3.4, 14, celShade(CHROME, 0.3), 1.4);
  p.box(x + w - 6, fy + fh / 2 - 7, 2.2, 13, CHROME, 1.2);
  p.box(x + 5, fy + fh - 5.4, 20, 4.2, "#f8f5ec", 0.6);
  p.glow(x + w / 2, fy + fh / 2, 46, blue, 0.16, 1.4);
  p.glow(x + w / 2, y + h + 14, 44, blue, 0.22, 0.45);
}

/** A floor-standing cooling unit: a cream case, a display, two louvred doors, its feet. */
export function coolingUnit(p: Paint, x: number, y: number, w: number, h: number) {
  const cream = "#e2e6e4";
  p.shadow(x, y, w, h, 16);
  p.contact(x + w / 2, y + h, w * 0.6, 6, 0.36);
  p.box(x + 3, y + h - 5, w - 6, 5, RUBBER, 1);
  p.box(x, y + 12, w, h - 16, celShade(cream, 0.26), [0, 0, 2.4, 2.4]);
  p.box(x, y + 12, w - 3, h - 18, cream, [0, 0, 2.4, 2.4]);
  slab(p, x, y, w, 13, 2, shade(cream, 0.05), 3);
  p.stroke("rgba(50,60,74,0.4)", 1.2, (c) => {
    for (let gx = x + 10; gx < x + w - 8; gx += 5) {
      c.moveTo(gx, y + 3);
      c.lineTo(gx, y + 10);
    }
  });
  p.box(x + 8, y + 20, w - 20, 17, "#1c232c", 2);
  p.text?.("21.5°", x + 27, y + 28.8, 8, "#7ee0ff");
  p.ellipse(x + w - 21, y + 28.6, 3, 3, "#5fe39a");
  const dw = (w - 17) / 2;
  for (const dx of [x + 6, x + 7.6 + dw]) {
    p.box(dx, y + 43, dw, h - 56, celShade(cream, 0.18), 1.6);
    p.box(dx + 0.8, y + 44, dw - 1.6, h - 58, shade(cream, 0.02), 1.4);
    for (let gy = y + 49; gy < y + h - 20; gy += 5.4) {
      p.rect(dx + 4, gy, dw - 8, 2.8, "#7b8691");
      p.rect(dx + 4, gy + 1.9, dw - 8, 0.9, "#ffffff");
    }
  }
  p.box(x + 5 + dw - 5, y + h / 2 + 12, 2.6, 16, CHROME, 1.2);
  p.box(x + 9 + dw, y + h / 2 + 12, 2.6, 16, CHROME, 1.2);
}

/** The power backup: a squat dark cabinet with its charge on a bar. */
export function powerBackup(p: Paint, x: number, y: number, w = 60, h = 52) {
  const body = "#444c57";
  p.shadow(x, y, w, h, 8);
  p.contact(x + w / 2, y + h, w * 0.56, 5, 0.34);
  p.box(x + 2, y + h - 4, w - 4, 4, RUBBER, 1);
  p.box(x, y + 9, w, h - 12, celShade(body, 0.36), 2);
  p.box(x, y + 9, w - 2, h - 14, body, 2);
  slab(p, x, y, w, 10, 2, shade(body, 0.09), 2);
  p.box(x + 6, y + 15, w - 14, 12, "#12181f", 1.4);
  for (let i = 0; i < 5; i++) p.box(x + 8.6 + i * 5.4, y + 17.8, 4.2, 6.4, i < 4 ? "#5fe39a" : "#2a3a35", 0.8);
  p.text?.("98%", x + w - 17, y + 21.4, 5, "#cfe9d8");
  p.stroke("rgba(14,12,24,0.45)", 1.4, (c) => {
    for (let gy = y + 32; gy < y + h - 7; gy += 4) {
      c.moveTo(x + 8, gy);
      c.lineTo(x + w - 11, gy);
    }
  });
}

/** The gas bottle of the fire suppression system and its release panel, on the wall. */
export function gasRelease(p: Paint, panelX: number, bottleX: number, y: number) {
  const white = "#e9edf0";
  p.shadow(panelX, y, 46, 34, 2.6);
  panel(p, panelX, y, 46, 34, white, 1.6, 2);
  p.box(panelX + 5, y + 5, 34, 10, "#14222c", 1.2);
  p.text?.("FIRE GAS: READY", panelX + 22, y + 10.2, 4, "#5fe39a", { width: 31 });
  p.ellipse(panelX + 12, y + 24, 4, 4, celShade("#d2343c", 0.3));
  p.ellipse(panelX + 11.6, y + 23.6, 3.2, 3.2, "#e8584a");
  p.ellipse(panelX + 26, y + 24, 2, 2, "#5fe39a");
  p.ellipse(panelX + 34, y + 24, 2, 2, "#e9b93f");
  const red = "#cf3a37";
  const top = y - 8;
  rod(p, panelX + 46, y + 6, bottleX + 11, y - 2, 1.6, CHROME);
  p.shadow(bottleX, top + 6, 24, 48, 3);
  p.box(bottleX, top + 8, 24, 47, celShade(red, 0.32), [11, 11, 3, 3]);
  p.box(bottleX, top + 8, 19, 46, red, [10, 5, 1, 3]);
  p.rect(bottleX + 4, top + 16, 2.4, 32, "rgba(255,255,255,0.42)");
  p.box(bottleX + 8, top, 8, 9, "#8a949e", 1.4);
  p.box(bottleX + 5, top + 1.6, 14, 3, celShade("#d9b26a", 0.1), 1.2);
  p.box(bottleX + 2, top + 27, 18, 11, "#fbf8ef", 0.8);
  p.text?.("GAS", bottleX + 11, top + 32.8, 5.4, "#8f2326");
  p.rect(bottleX - 1, top + 22, 26, 2, "#6b747e");
  p.rect(bottleX - 1, top + 44, 26, 2, "#6b747e");
}

/** A round "no food or drink" sign on a white plate. */
export function noFoodSign(p: Paint, x: number, y: number, s: number) {
  p.shadow(x, y, s, s + 6, 2);
  p.box(x, y, s, s + 6, "#dfe3e4", 2);
  p.box(x, y, s - 1, s + 4.8, "#ffffff", 2);
  const cx = x + s / 2;
  const cy = y + s * 0.44;
  const r = s * 0.36;
  p.ellipse(cx, cy, r, r, "#d2343c");
  p.ellipse(cx, cy, r * 0.8, r * 0.8, "#ffffff");
  p.shape({ x: cx - 6, y: cy - 6, w: 12, h: 13 }, "#3a3f4b", (c) => {
    c.moveTo(cx - 4.4, cy - 4);
    c.lineTo(cx + 4.4, cy - 4);
    c.lineTo(cx + 3.2, cy + 6.6);
    c.lineTo(cx - 3.2, cy + 6.6);
    c.closePath();
  });
  p.stroke("#3a3f4b", 1.3, (c) => {
    c.moveTo(cx + 0.6, cy - 4);
    c.lineTo(cx + 2.6, cy - 9);
  });
  p.stroke("#d2343c", 2.6, (c) => {
    c.moveTo(cx - r * 0.64, cy - r * 0.64);
    c.lineTo(cx + r * 0.64, cy + r * 0.64);
  });
  p.text?.("NO DRINKS", cx, y + s + 1, 4.6, "#8f2326", { width: s - 5 });
}

// ---------------------------------------------------------------------------------------------
// Rest
// ---------------------------------------------------------------------------------------------

/** A single bed from its foot: a padded headboard, a plump pillow, the duvet turned down, a boxed footboard. */
export function singleBed(p: Paint, x: number, y: number, blanket: string) {
  p.contact(x, y + 58, 38, 6, 0.32);
  p.shadow(x - 32, y - 40, 64, 96, 6);
  // Headboard: three upholstered channels in a wooden frame.
  slab(p, x - 35, y - 51, 70, 5, 13, WALNUT, 3);
  for (let i = 0; i < 3; i++) {
    const hx = x - 32 + i * 21.6;
    p.box(hx, y - 45, 20.6, 11, celShade("#b9a58c", 0.24), 2);
    p.box(hx, y - 45, 19.6, 9.4, "#b9a58c", 2);
  }
  // Frame, mattress, sheet.
  p.box(x - 32, y - 36, 64, 92, celShade(WALNUT, 0.1), 3);
  p.box(x - 29, y - 36, 58, 88, "#d9d6d0", 3);
  p.box(x - 29, y - 36, 56.4, 87, "#fbf9f4", 3);
  // The pillow: a seam, a dent where a head goes.
  p.box(x - 21, y - 32, 43, 19, "rgba(60,50,80,0.18)", 7);
  p.box(x - 21, y - 33, 42, 18, "#e2dfe4", 7);
  p.box(x - 21, y - 33, 41, 16.4, "#ffffff", 7);
  p.stroke("rgba(120,112,140,0.34)", 0.9, (c) => {
    c.moveTo(x - 11, y - 25);
    c.quadraticCurveTo(x, y - 21.4, x + 11, y - 25);
    c.moveTo(x - 18, y - 29);
    c.lineTo(x - 14.6, y - 27);
    c.moveTo(x + 18, y - 29);
    c.lineTo(x + 14.6, y - 27);
  });
  // The duvet: the turned-down band, quilting, the drop over the sides.
  p.box(x - 30, y + 2, 60, 51, celShade(blanket, 0.3), [2, 2, 5, 5]);
  p.box(x - 30, y + 2, 57.6, 47.4, blanket, [2, 2, 4, 4]);
  p.stroke(rgba(shade(blanket, -0.2), 0.5), 0.9, (c) => {
    for (const qy of [y + 20, y + 32, y + 44]) {
      c.moveTo(x - 27, qy);
      c.quadraticCurveTo(x, qy + 2.4, x + 26, qy);
    }
    for (const qx of [x - 14, x + 1, x + 15]) {
      c.moveTo(qx, y + 11);
      c.quadraticCurveTo(qx + 1.6, y + 28, qx, y + 49);
    }
  });
  p.box(x - 30, y + 1, 60, 9, "#d9d6dd", 2.6);
  p.box(x - 30, y + 0.4, 59, 7.6, "#ffffff", 2.6);
  p.rect(x - 26, y + 6.2, 50, 1, rgba(blanket, 0.7));
  slab(p, x - 33, y + 50, 66, 3, 6, WALNUT, 2);
}

/** A hammock's posts, ropes and cloth sagging between them; without `posts` it hangs from the garden's trees. */
export function hammock(p: Paint, x: number, y: number, half: number, posts: boolean) {
  p.contact(x, y + 23, half - 14, 6, 0.24);
  if (posts)
    for (const s of [-1, 1]) {
      const px = x + s * half;
      p.contact(px, y + 27, 9, 3, 0.3);
      p.box(px - 8, y + 22, 16, 5, celShade(PINE, 0.36), 1.4);
      p.box(px - 8, y + 22, 15, 3.2, celShade(PINE, 0.1), 1.4);
      p.box(px - 4, y - 32, 8, 56, celShade(PINE, 0.26), 2);
      p.box(px - 4, y - 32, 5.6, 56, PINE, 2);
      p.ellipse(px - 0.4, y - 32, 3.8, 1.6, shade(PINE, 0.16));
      p.box(px - 4.6, y - 24, 9.2, 3, "#e9dcc0", 1);
    }
  // Ropes fanning out to the cloth's two ends.
  p.stroke("#d8c49c", 1.1, (c) => {
    for (const s of [-1, 1])
      for (const [ey, k] of [
        [-15, 0],
        [-10, 0.35],
        [-4, 0.7],
      ] as const) {
        c.moveTo(x + s * half, y - 22);
        c.quadraticCurveTo(x + s * (52 + k * 4), y - 19 + k * 5, x + s * 45, y + ey);
      }
  });
  const cloth = (c: PathPen, d = 0) => {
    c.moveTo(x - 46, y - 15 + d);
    c.quadraticCurveTo(x, y - 6 + d, x + 46, y - 15 + d);
    c.quadraticCurveTo(x + 42, y + 6 + d, x + 30, y + 14 + d);
    c.quadraticCurveTo(x, y + 22 + d, x - 30, y + 14 + d);
    c.quadraticCurveTo(x - 42, y + 6 + d, x - 46, y - 15 + d);
    c.closePath();
  };
  const box = { x: x - 46, y: y - 16, w: 92, h: 38 };
  p.shape(box, celShade("#dd5a45", 0.3), (c) => cloth(c));
  p.clip(
    (c) => cloth(c),
    () => {
      // The inside of the far edge, then the stripes following the sag.
      p.rect(x - 48, y - 16, 96, 40, "#dd5a45");
      const stripe = (dy: number, h: number, colour: string) =>
        p.shape({ x: x - 48, y: y - 16 + dy, w: 96, h: h + 9 }, colour, (c) => {
          c.moveTo(x - 48, y - 15 + dy);
          c.quadraticCurveTo(x, y - 5 + dy * 1.12, x + 48, y - 15 + dy);
          c.lineTo(x + 48, y - 15 + dy + h);
          c.quadraticCurveTo(x, y - 5 + dy * 1.12 + h, x - 48, y - 15 + dy + h);
          c.closePath();
        });
      stripe(3, 2.6, "#f7ead0");
      stripe(9, 3.4, "#edb843");
      stripe(15.6, 2.6, "#f7ead0");
      stripe(21, 3.4, "#3f8f8a");
      stripe(27, 2.6, "#f7ead0");
      p.shape(box, "rgba(60,14,30,0.2)", (c) => {
        c.moveTo(x - 46, y + 4);
        c.quadraticCurveTo(x, y + 15, x + 46, y + 4);
        c.lineTo(x + 46, y + 26);
        c.lineTo(x - 46, y + 26);
        c.closePath();
      });
    },
  );
  p.stroke("rgba(255,240,220,0.5)", 1.1, (c) => {
    c.moveTo(x - 45, y - 14.6);
    c.quadraticCurveTo(x, y - 5.6, x + 45, y - 14.6);
  });
}

// ---------------------------------------------------------------------------------------------
// Office and house
// ---------------------------------------------------------------------------------------------

/** A low oak cabinet of ring binders, open above and doors below. */
export function binderCabinet(p: Paint, x: number, y: number, w: number, h: number) {
  p.shadow(x, y, w, h, 7);
  p.contact(x + w / 2, y + h, w * 0.52, 5, 0.32);
  p.box(x, y + 4, w, h - 5, celShade(OAK, 0.3), 2);
  slab(p, x - 1, y - 4, w + 2, 9, 2.4, OAK, 2);
  grain(p, x + 6, y - 3, w - 12, 7, OAK, 2);
  const shelf = h * 0.56;
  p.box(x + 3, y + 8, w - 7, shelf - 8, "#4f4334", 1);
  let i = 0;
  for (let bx = x + 5; bx + 6 < x + w - 6; bx += 7.4, i++) {
    const colour = ["#2f5fa3", "#2f5fa3", "#c8433b", "#2f5fa3", "#2d8a58"][i % 5]!;
    const top = y + 9.4 + (hash(i, 5) > 0.8 ? 1 : 0);
    const bh = y + shelf - top;
    p.box(bx, top, 6.6, bh, celShade(colour, 0.28), 0.7);
    p.box(bx, top, 5.2, bh, colour, 0.7);
    p.box(bx + 1, top + 2, 3.2, bh * 0.42, "#f8f5ec", 0.3);
    p.ellipse(bx + 2.6, top + bh * 0.76, 0.9, 0.9, "#1c222b");
  }
  const dw = (w - 9) / 3;
  for (let d = 0; d < 3; d++) {
    const dx = x + 3 + d * (dw + 1);
    p.box(dx, y + shelf + 2.4, dw, h - shelf - 6, celShade(OAK, 0.2), 1.2);
    p.box(dx, y + shelf + 2.4, dw - 1, h - shelf - 7.2, celShade(OAK, 0.05), 1.2);
    p.box(dx + dw / 2 - 6, y + shelf + 4.6, 12, 1.8, "#8d97a1", 0.9);
  }
}

/** A lectern: a sloped top with a reading light and a mic, a panelled front with the mark's red band, a base. */
export function lectern(p: Paint, x: number, y: number, w: number, h: number) {
  const wood = PINE;
  const cx = x + w / 2;
  p.shadow(x + 2, y + 14, w - 4, h - 14, 8);
  p.contact(cx, y + h, w * 0.62, 4.4, 0.32);
  p.box(x, y + h - 6, w, 6, celShade(wood, 0.44), 1.4);
  p.box(x + 3, y + 14, w - 6, h - 19, celShade(wood, 0.3), 1.6);
  p.box(x + 3, y + 14, w - 8.4, h - 19, celShade(wood, 0.1), 1.6);
  p.box(x + 6.4, y + 20, w - 15.4, h - 31, wood, 1.2);
  grain(p, x + 7, y + 21, w - 17, h - 33, wood, 4);
  p.rect(x + 3, y + h - 12, w - 8.4, 3, "#d2453b");
  // The top leans away from the speaker: we see its underside edge and the lip.
  p.shape({ x: x - 1, y: y + 5, w: w + 2, h: 12 }, celShade(wood, 0.24), (c) => {
    c.moveTo(x + 2, y + 5);
    c.lineTo(x + w - 2, y + 5);
    c.lineTo(x + w + 1, y + 17);
    c.lineTo(x - 1, y + 17);
    c.closePath();
  });
  p.shape({ x: x - 1, y: y + 5, w: w + 2, h: 9 }, shade(wood, 0.09), (c) => {
    c.moveTo(x + 2, y + 5);
    c.lineTo(x + w - 2, y + 5);
    c.lineTo(x + w + 0.6, y + 14);
    c.lineTo(x - 0.6, y + 14);
    c.closePath();
  });
  p.box(x + 6, y + 3, w - 12, 8.4, "#1b2027", 1);
  p.box(x + 7, y + 4, w - 14, 6, "#3f79c4", 0.6);
  p.stroke("#2b3038", 1.3, (c) => {
    c.moveTo(x + w - 6, y + 10);
    c.quadraticCurveTo(x + w - 1, y + 1, x + w - 8, y - 2);
  });
  p.ellipse(x + w - 9, y - 2, 2, 1.6, "#3b424c");
}

/** A steel drawer cabinet with `n` drawers, each a card slot and a cup pull. */
export function drawerCabinet(p: Paint, { x, y, w, h }: Box, colour: string, n = 4) {
  p.shadow(x, y, w, h, 9);
  p.contact(x + w / 2, y + h + 1, w * 0.56, 4.6, 0.32);
  p.box(x + 2, y + h - 3, w - 4, 4, RUBBER, 1);
  p.box(x, y + 7, w, h - 9, celShade(colour, 0.3), 2);
  slab(p, x, y, w, 8, 2, shade(colour, 0.09), 2);
  const dh = (h - 14) / n;
  for (let i = 0; i < n; i++) {
    const dy = y + 11 + i * dh;
    p.box(x + 3, dy, w - 7, dh - 1.6, celShade(colour, 0.18), 1.4);
    p.box(x + 3, dy, w - 8, dh - 2.8, colour, 1.4);
    p.rect(x + 5, dy + 0.5, w - 13, 0.7, EDGE);
    p.box(x + w / 2 - 8, dy + 2.4, 15, 4, "#f8f5ec", 0.6);
    p.box(x + w / 2 - 7, dy + dh - 7, 13, 3, celShade(CHROME, 0.36), 1.5);
    p.box(x + w / 2 - 7, dy + dh - 7, 13, 1.7, CHROME, 0.9);
  }
}

/** A glass display case on a walnut base, a gold cup lit inside. */
export function trophyCase(p: Paint, { x, y, w, h }: Box) {
  p.shadow(x, y, w, h, 12);
  p.contact(x + w / 2, y + h + 1, w * 0.56, 5, 0.34);
  const base = y + h - 24;
  p.box(x + 1, base + 4, w - 2, 20, celShade(WALNUT, 0.32), 2);
  p.box(x + 1, base + 4, w - 4.4, 18.4, WALNUT, 2);
  p.box(x + w / 2 - 14, base + 9, 27, 8, celShade("#d9b26a", 0.24), 1);
  p.box(x + w / 2 - 14, base + 9, 27, 6.8, "#d9b26a", 1);
  p.text?.("CHAMPIONS", x + w / 2 - 0.4, base + 12.6, 4, "#4a3318", { width: 24 });
  slab(p, x - 1, base - 2, w + 2, 5, 2, shade(WALNUT, 0.08), 1.6);
  // The case: a lit back, glass sides, a walnut cap.
  p.rect(x + 2, y + 6, w - 4, base - y - 8, "#cfe3ea");
  p.rect(x + 2, y + 6, w - 4, 3, "#fff4cf");
  p.shape({ x: x + 6, y: y + 8, w: w - 12, h: base - y - 12 }, "rgba(255,244,207,0.6)", (c) => {
    c.moveTo(x + w / 2 - 8, y + 9);
    c.lineTo(x + w / 2 + 8, y + 9);
    c.lineTo(x + w - 7, base - 2);
    c.lineTo(x + 7, base - 2);
    c.closePath();
  });
  const cx = x + w / 2;
  const foot = base - 3;
  const gold = "#e3b341";
  p.box(cx - 9, foot - 5, 18, 5, "#3a3f47", 1);
  p.box(cx - 5.6, foot - 8, 11.2, 3.4, celShade(gold, 0.2), 1);
  p.rect(cx - 1.4, foot - 15, 2.8, 8, celShade(gold, 0.14));
  p.stroke(gold, 1.7, (c) => {
    c.moveTo(cx - 7, foot - 27);
    c.quadraticCurveTo(cx - 13.4, foot - 24, cx - 5, foot - 18.4);
    c.moveTo(cx + 7, foot - 27);
    c.quadraticCurveTo(cx + 13.4, foot - 24, cx + 5, foot - 18.4);
  });
  const bowl = (c: PathPen, k: number) => {
    c.moveTo(cx - 8, foot - 30);
    c.lineTo(cx - 8 + 16 * k, foot - 30);
    c.quadraticCurveTo(cx - 7 + 14 * k, foot - 16, cx, foot - 14.4);
    c.quadraticCurveTo(cx - 7, foot - 16, cx - 8, foot - 30);
    c.closePath();
  };
  p.shape({ x: cx - 8, y: foot - 30, w: 16, h: 16 }, celShade(gold, 0.28), (c) => bowl(c, 1));
  p.shape({ x: cx - 8, y: foot - 30, w: 12, h: 16 }, gold, (c) => bowl(c, 0.7));
  p.ellipse(cx, foot - 30, 8, 2, "#f8dc8c");
  p.rect(cx - 5, foot - 27, 1.4, 7, "rgba(255,255,255,0.7)");
  p.stroke("rgba(255,255,255,0.8)", 1.2, (c) => {
    c.moveTo(x + 9, y + 12);
    c.lineTo(x + 5, y + 30);
    c.moveTo(x + 14, y + 12);
    c.lineTo(x + 9, y + 34);
  });
  for (const px of [x, x + w - 3]) {
    p.rect(px, y + 5, 3, base - y - 6, celShade(CHROME, 0.2));
    p.rect(px, y + 5, 1.8, base - y - 6, CHROME);
  }
  slab(p, x - 1, y, w + 2, 5, 2, shade(WALNUT, 0.08), 1.6);
}

/** A pine crate on a stool with a foil card pack standing in it. */
export function packCrate(p: Paint, { x, y, w, h }: Box) {
  p.shadow(x, y + 14, w, h - 14, 7);
  p.contact(x + w / 2, y + h + 1, w * 0.56, 4.6, 0.32);
  const cx = x + w / 2;
  // Two packs, the near one bright foil.
  p.box(cx - 3, y - 1, 16, 22, celShade("#4b83c4", 0.2), 1.4);
  p.box(cx - 13, y, 17, 22, celShade("#d765b4", 0.24), 1.4);
  p.box(cx - 13, y, 15.4, 22, "#e77cc6", 1.4);
  p.box(cx - 13, y, 15.4, 3, "#fbd1ee", 1);
  p.shape({ x: cx - 13, y: y + 3, w: 15, h: 16 }, "rgba(255,255,255,0.4)", (c) => {
    c.moveTo(cx - 9, y + 3);
    c.lineTo(cx - 5, y + 3);
    c.lineTo(cx - 9.4, y + 19);
    c.lineTo(cx - 12.6, y + 19);
    c.closePath();
  });
  p.ellipse(cx - 5.4, y + 10.4, 3.4, 3.4, "#fff0a6");
  const wood = "#c39460";
  for (const lx of [x + 3, x + w - 7]) p.box(lx, y + h - 5, 4, 6, celShade(wood, 0.5), 0.8);
  const step = (h - 20) / 3;
  p.box(x, y + 14, w, h - 18, celShade(wood, 0.5), 1);
  for (let i = 0; i < 3; i++) {
    p.box(x, y + 15 + i * step, w, step - 1.4, celShade(wood, 0.26), 0.8);
    p.box(x, y + 15 + i * step, w - 1, step - 2.6, i % 2 ? wood : shade(wood, 0.03), 0.8);
  }
  for (const px of [x, x + w - 5.4]) p.box(px, y + 13, 5.4, h - 17, celShade(wood, 0.12), 0.8);
  p.text?.("PACKS", cx, y + 15 + step * 1.42, 6, "#6b4526", { spacing: 0.4 });
}
